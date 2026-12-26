"use strict";
/* Open-data card and account-private PDF archive. Never queues binary data in accounting. */
async function prepOpenInvoke(body){
  if(!window.vetSupabase)throw prepFailure("Pirmiausia prisijunk prie Supabase");
  const {data,error}=await window.vetSupabase.functions.invoke("vmvt-open-registry",{body});
  if(error){
    let label="";
    try{
      const payload=await error.context?.clone().json();
      const names={"Open data connection failed":"Open data connection failed","Invalid open data response":"Netinkamas viešo katalogo atsakymas","Open data response too large":"Viešo katalogo atsakymas per didelis","Sign in required":"Sign in required","Registry changed; search again":"registro duomenys pasikeitė – peržiūrėk iš naujo","Registry identity not uniquely found":"registre nerasta vienareikšmė kortelė","Save registry card first":"pirma išsaugok registro kortelę","PDF not yet saved":"PDF šiai kortelės versijai dar neįkeltas","R2 configuration unavailable":"R2 konfigūracija nepasiekiama","R2 write failed":"R2 įrašymas nepavyko","R2 verification failed":"R2 duomenų patikra nepavyko","Invalid PDF":"netinkamas PDF arba per didelis failas","UPD medicine not found":"šio vaisto kortelė oficialioje ES UPD bazėje nerasta","UPD rate limited":"ES vaistų bazė paprašė trumpai palaukti – paspausk dar kartą po 10 sek.","Invalid UPD response":"ES vaistų bazė grąžino netikėtą atsakymo formatą","UPD response too large":"ES vaistų bazės atsakymas per didelis"};
      label=names[payload?.error]||(/^(?:Open data|UPD) HTTP \d{3}$/.test(payload?.error||"")?payload.error:"");
    }catch{}
    throw prepFailure(label||await prepEdgeFailure(error));
  }
  if(!data)throw prepFailure("Tuščias registro atsakymas");
  return data;
}
function prepOpenRegistryFetch(type,params){return prepOpenInvoke({type,...params});}
function prepOpenRegistrySave(record){return prepOpenInvoke({type:"save",id:String(record.id),revision:record.openData.revision});}
function prepPublicDocumentLink(record){return "https://medicines.health.europa.eu/veterinary/lt/"+encodeURIComponent(record.id);}
function prepRenderOpenDocuments(container,record){
  const box=el("div");container.appendChild(box);
  const doc={id:"upd-user-confirmed:"+record.openData.revision,name:"Preparato-aprasas.pdf",date:""};
  const draw=async()=>{
    box.textContent="";
    const entry=await prepDocumentGet(prepDocumentKey(record,doc));
    if(entry){box.appendChild(el("p","PDF šiame įrenginyje • "+entry.storedAt.slice(0,10)+" • patvirtintas naudotojo","mut"));prepDocumentViewer(box,entry);}
    else box.appendChild(el("p","PDF šiame įrenginyje dar nėra.","mut"));
    const help=el("p","Oficialioje ES kortelėje atsisiųsk lietuvišką dokumentą ir įkelk jį čia. Debesyje jis saugomas privačiai pagal preparato versiją (iki 10 MB).","mut");box.appendChild(help);
    const status=el("p","","mut");box.appendChild(status);
    const upload=el("input");upload.type="file";upload.accept="application/pdf,.pdf";upload.setAttribute("aria-label","Įkelti oficialų PDF");box.appendChild(upload);
    const download=el("button","Atsiųsti PDF iš debesies","sec");download.type="button";box.appendChild(download);
    const params={id:String(record.id),revision:record.openData.revision};
    upload.onchange=async()=>{
      const file=upload.files?.[0];if(!file)return;
      if(file.size>10*1024*1024||await file.slice(0,5).text()!=="%PDF-"){status.textContent="Leidžiamas PDF iki 10 MB.";upload.value="";return;}
      if(!confirm("Patvirtini, kad šis PDF atsisiųstas iš oficialaus registro ir tiksliai atitinka „"+record.name+"“ ("+record.code+")?")){upload.value="";return;}
      upload.disabled=download.disabled=true;status.textContent="Saugoma debesyje…";
      try{
        const f=new FormData();f.append("type","pdf-upload");f.append("id",params.id);f.append("revision",params.revision);f.append("confirmed","yes");f.append("file",file);
        await prepOpenInvoke(f);
        await prepCacheDocument(record,doc,file,"manual");
        await draw();
      }catch(e){status.textContent="PDF veiksmas nepavyko: "+prepSafeFailure(e);}
      finally{upload.disabled=download.disabled=false;upload.value="";}
    };
    download.onclick=async()=>{
      upload.disabled=download.disabled=true;status.textContent="Atsiunčiama…";
      try{const blob=await prepOpenInvoke({type:"pdf-download",...params});await prepCacheDocument(record,doc,blob,"manual");await draw();}
      catch(e){status.textContent="PDF nepavyko atsiųsti: "+prepSafeFailure(e);}
      finally{upload.disabled=download.disabled=false;}
    };
  };
  draw().catch(()=>{box.textContent="Vietinė dokumentų saugykla neprieinama.";});
}
