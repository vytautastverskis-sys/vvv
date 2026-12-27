"use strict";
(function(root){
  // Retain only the last verified preview while the page is open.
  let lastPreview = null;
  const previewIdentity = (id, registration) => JSON.stringify([String(id), reg(registration)]);
  const hasPreview = (id, registration) => lastPreview?.identity === previewIdentity(id, registration);
  function reg(v){
    const s=String(v||"").trim().toUpperCase().replace(/\s*\/\s*/g,"/");
    const lt=s.match(/^(LT\/\d+\/\d+\/\d+)(?:(?:\s+|\/)\d{3}(?:\s*[-–]\s*\d{3})?)?$/);
    return lt?lt[1]:/^EU\/\d+\/\d+\/\d+(?:\/\d+)?$/.test(s)?s:"";
  }
  async function invoke(body){
    if(!root.vetSupabase)throw Error("Prisijunk prie debesies.");
    const {data:session}=await root.vetSupabase.auth.getSession();
    if(!session?.session?.user)throw Error("Prisijunk prie debesies.");
    const {data,error}=await root.vetSupabase.functions.invoke("upd-api-documents",{body});
    if(error){
      let payload;
      try{payload=await error.context?.clone().json();}catch{}
      const reason=payload?.error;
      const labels={"registration not verified":"EMA nepatvirtino tikslaus registracijos numerio. Dokumentas neimportuojamas.","document changed":"Dokumento versija pasikeitė. Atnaujink sąrašą.","owner":"Prieiga skirta savininko paskyrai.","configuration":"Patikrink EMA nustatymus.","signin":"Prisijunk prie debesies.","no valid PDF":"Tinkamo lietuviško PDF nerasta."};
      throw Error(labels[reason]||(/^(?:EMA|OAuth) HTTP \d{3}$/.test(reason||"")?reason:"EMA dokumentų gavimas nepavyko (HTTP "+(error.context?.status||"ryšio klaida")+")"));
    }
    return data;
  }
  function mount(container,{record,isCurrent,onImport,onReview,onSave,autoList=false,autoFirst=false}){
    const doc=container.ownerDocument;
    const node=(tag,text)=>{const e=doc.createElement(tag);if(text)e.textContent=text;return e;};
    const panel=node("details");panel.style.margin="8px 0";panel.dataset.emaDocuments="";
    panel.appendChild(node("summary","EMA UPD – oficialūs lietuviški PDF"));
    container.appendChild(panel);
    const status=node("p");status.className="mut";status.setAttribute("role","status");panel.appendChild(status);
    const id=String(record?.id||""), registration=String(record?.code||"");
    if(!/^\d{6,15}$/.test(id)||!reg(registration)){
      status.textContent="Pirmiausia patvirtink tikslų oficialų preparato aprašą (registracijos numerį ir ID).";return;
    }
    const label=node("p",record.name+" • "+registration);label.className="mut";panel.appendChild(label);
    const list=node("div");const search=node("button","Gauti EMA dokumentų sąrašą");search.type="button";search.className="sec";panel.appendChild(search);panel.appendChild(list);
    let seq=0;
    let reading = false;
    const previewUrls=new Map();
    const clearPreview=()=>{for(const url of previewUrls.values())root.URL.revokeObjectURL(url);previewUrls.clear();};
    search.onclick=async()=>{
      if(reading||!isCurrent())return;
      const request=++seq;const active=()=>request===seq&&isCurrent();
      search.disabled=true;clearPreview();list.textContent="";status.textContent="Tikrinamas registracijos numeris ir dokumentai…";
      try{
        const result=await invoke({type:"list",id,registration});
        if(!active())return;
        if(!result?.ok||result.product?.id!==id||reg(result.product.registration)!==reg(registration)||!Array.isArray(result.documents))throw Error("Netinkamas EMA atsakymas.");
        status.textContent="EMA patvirtino: "+(result.product.name||record.name)+" • "+result.product.registration+(result.partial?" • rodoma dalis dokumentų":"");
        if(!result.documents.length){list.appendChild(node("p","Galiojančio lietuviško dokumento šiame atsakyme nėra."));return;}
        let firstPdfButton=null;
        for(const d of result.documents){
          if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(d.id))continue;
          const row=node("div");row.style.margin="8px 0";row.appendChild(node("div",[d.title,d.type,d.date].filter(Boolean).join(" • ")));
          const open=node("button","Gauti PDF peržiūrai");open.type="button";open.className="sec";row.appendChild(open);list.appendChild(row);
          const preview=node("div");row.appendChild(preview);
          if(!firstPdfButton)firstPdfButton=open;
          open.onclick=async()=>{
            if(reading||!active())return;
            open.disabled=true;search.disabled=true;preview.textContent="Atsiunčiama…";
            try{
              const previewKey = JSON.stringify([id, reg(registration), d.id, d.version, d.date]);
              let blob = lastPreview?.key === previewKey ? lastPreview.blob : null;
              if (!blob) {
                blob = await invoke({type:"pdf",id,registration,doc:d.id,version:d.version,date:d.date});
                if(!active())return;
                if(!(blob instanceof root.Blob)||blob.size<5||blob.size>10*1024*1024||await blob.slice(0,5).text()!=="%PDF-")throw Error("Netinkamas PDF.");
                if(!active())return;
                lastPreview = { key: previewKey, identity: previewIdentity(id, registration), blob };
              }
              preview.textContent="";
              if(previewUrls.has(preview))root.URL.revokeObjectURL(previewUrls.get(preview));
              const previewUrl=root.URL.createObjectURL(blob);previewUrls.set(preview,previewUrl);
              const frame=node("iframe");frame.title="EMA PDF peržiūra";frame.src=previewUrl;
              frame.style.cssText="display:block;width:100%;height:min(70vh,700px);min-height:320px;border:1px solid #cbd5e1;margin:8px 0";
              preview.appendChild(frame);
              if(autoFirst)frame.scrollIntoView?.({block:"start"});
              const show=node("button","Atidaryti PDF ("+Math.round(blob.size/1024)+" KB)");show.type="button";show.className="sec";
              show.onclick=()=>{const a=node("a");a.href=previewUrl;a.target="_blank";a.rel="noopener noreferrer";a.click();};
              preview.appendChild(show);
              const reader=node("button","Atitinka – skaityti vietiniu skaitytuvu");reader.type="button";reader.className="sec";preview.appendChild(reader);
              const ai=node("button","Atitinka – skaityti su DI");ai.type="button";ai.className="sec";preview.appendChild(ai);
              const info=node("p","Šaltinis: European Medicines Agency (EMA), Union Product Database. Patikrink preparato formą ir stiprumą. Pasirinkdamas skaitymo būdą patvirtini, kad PDF atitinka. Pasirinkus DI, PDF perduodamas DI paslaugai.");info.className="mut";preview.appendChild(info);
              const reviewActions = node("div");
              preview.appendChild(reviewActions);
              const importSelected=async mode=>{
                if(reading||!active())return;
                reading = true;
                reader.disabled=ai.disabled=true;search.disabled=true;
                reviewActions.textContent = "";
                info.textContent = mode === "ai" ? "Nuskaitoma su DI…" : "Nuskaitoma vietiniu skaitytuvu…";
                try{
                  const file=new root.File([blob],"EMA-"+id+"-"+d.id+".pdf",{type:"application/pdf"});
                  const parsed=await onImport(file,{source:"EMA UPD",productId:id,documentId:d.id,registration:result.product.registration,documentDate:d.date||"",documentVersion:d.version||""},mode);
                  if (active()) {
                    info.textContent = parsed === false ? "Skaitytuvas nerado laukų. Gali bandyti DI arba įvesti duomenis ranka." : "Nuskaityti duomenys paruošti. Patikrink laukus prieš išsaugodamas kortelę.";
                    if (onReview) {
                      const review = node("button", "Peržiūrėti kortelės laukus");
                      review.type = "button";
                      review.className = "sec";
                      review.onclick = onReview;
                      reviewActions.appendChild(review);
                    }
                    if (parsed !== false && onSave) {
                      const save = node("button", "Išsaugoti preparato kortelę");
                      save.type = "button";
                      save.onclick = async () => {
                        if (!active()) return;
                        save.disabled = reader.disabled = ai.disabled = true;
                        info.textContent = "Saugoma kortelė ir EMA PDF…";
                        try {
                          const message = await onSave();
                          if (message && active()) info.textContent = message;
                        } catch (e) {
                          if (active()) info.textContent = e.message || "Nepavyko išsaugoti kortelės.";
                        } finally {
                          if (active()) save.disabled = reader.disabled = ai.disabled = false;
                        }
                      };
                      reviewActions.appendChild(save);
                    }
                  }
                }catch(e){if(active())info.textContent=e.message||"Nepavyko paruošti PDF.";}
                finally{
                  reading = false;
                  if(active()){reader.disabled=ai.disabled=false;search.disabled=false;}
                }
              };
              reader.onclick=()=>importSelected("reader");
              ai.onclick=()=>importSelected("ai");
            }catch(e){if(active())preview.textContent=e.message||"PDF negautas.";}
            finally{if(active()){open.disabled=false;search.disabled=false;}}
          };
        }
        if(autoFirst&&firstPdfButton&&active())firstPdfButton.click();
      }catch(e){if(active())status.textContent=e.message||"EMA jungties klaida.";}
      finally{if(active())search.disabled=false;}
    };
    if(autoList){let started=false;panel.addEventListener("toggle",()=>{if(panel.open&&!started&&isCurrent()){started=true;search.click();}});if(autoFirst){panel.open=true;started=true;search.click();}}
    if(typeof root.MutationObserver==="function"){
      const observer=new root.MutationObserver(()=>{if(!panel.isConnected){clearPreview();observer.disconnect();}});
      observer.observe(doc.body||container,{childList:true,subtree:true});
    }
  }
  root.vetEmaDocuments=Object.freeze({mount,reg,hasPreview});
})(globalThis);
