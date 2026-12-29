"use strict";
/* =====================================================================
   VAISTAI (sąskaita -> peržiūra -> žurnalas ir likučiai)
   ===================================================================== */
const nk=s=>norm(s).toLowerCase().replace(/^\*+/,"").replace(/[^\p{L}\p{N}% ]+/gu," ").replace(/\s+/g," ").trim();
function parsePack(name){
  let m, last=null; const re=/(\d+(?:[.,]\d+)?)\s*(ml|l|g|kg)\b/gi;
  while((m=re.exec(name||""))) last=m;
  return last?{size:+last[1].replace(",","."),unit:last[2].toLowerCase()}:{size:"",unit:""};
}
const isoDate=v=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v||"")) return "";
  const d=new Date(v+"T00:00:00");
  const [y,m,day]=v.split("-").map(Number);
  return !isNaN(d.getTime())&&d.getFullYear()===y&&d.getMonth()+1===m&&d.getDate()===day?v:"";
};

/* --- 1. failas + užtamsinimas --- */
let invoiceCommitBusy=false;
let inv={file:null,bitmap:null,rects:[],isPdf:false,mime:""};
const cv=$("cv"), ctx=cv.getContext("2d");
function invoiceFileDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open("vet-invoice-files-v1",1);r.onupgradeneeded=()=>r.result.createObjectStore("files",{keyPath:"id"});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function invoiceFilePut(entry){const db=await invoiceFileDb();try{return await new Promise((resolve,reject)=>{const tx=db.transaction("files","readwrite");tx.objectStore("files").put(entry);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}finally{db.close();}}
async function invoiceFileGet(id){const db=await invoiceFileDb();try{return await new Promise((resolve,reject)=>{const tx=db.transaction("files","readonly"),r=tx.objectStore("files").get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{db.close();}}
async function openInvoiceOriginal(meta){let entry=await invoiceFileGet(meta.id).catch(()=>null);if(!entry?.blob&&meta.hash&&typeof window.prepOpenInvoke==="function"){const blob=await window.prepOpenInvoke({type:"invoice-get",hash:meta.hash,mime:meta.mime});entry={blob:new Blob([blob],{type:meta.mime}),name:meta.name};}if(!entry?.blob)throw Error("Sąskaitos originalas nerastas.");const url=URL.createObjectURL(entry.blob);const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.click();setTimeout(()=>URL.revokeObjectURL(url),120000);}
window.openInvoiceOriginal=openInvoiceOriginal;
if($("invoice-export-zip"))$("invoice-export-zip").onclick=async()=>{const status=$("invoice-export-status");try{const from=$("invoice-export-from").value,to=$("invoice-export-to").value;if(from&&to&&from>to)throw Error("Pradžios data vėlesnė už pabaigą.");const rows=[...new Map(loadM().movements.filter(m=>m.type==="užpajamavimas"&&m.invoice?.file&&(!from||m.invoice.date>=from)&&(!to||m.invoice.date<=to)).map(m=>[m.invoice.file.id,m.invoice.file])).values()];if(!rows.length)throw Error("Pasirinktame intervale sąskaitų nėra.");const Zip=window.JSZip||(typeof window.loadJSZip==="function"?await window.loadJSZip():null);if(!Zip)throw Error("ZIP biblioteka nepasiekiama.");const zip=new Zip();for(const meta of rows){let e=await invoiceFileGet(meta.id).catch(()=>null);if(!e?.blob&&meta.hash){const blob=await window.prepOpenInvoke({type:"invoice-get",hash:meta.hash,mime:meta.mime});e={blob:new Blob([blob],{type:meta.mime}),name:meta.name};}if(e?.blob)zip.file(e.name||meta.name||meta.id,e.blob);}const out=URL.createObjectURL(await zip.generateAsync({type:"blob"}));const a=document.createElement("a");a.href=out;a.download=`saskaitos_${from||"pradzia"}_${to||"pabaiga"}.zip`;a.click();setTimeout(()=>URL.revokeObjectURL(out),60000);status.textContent=`Paruošta ${rows.length} sąskaitų.`;}catch(e){status.textContent=e.message||"Nepavyko paruošti ZIP.";}};
async function invoiceImageForStorage(file){if(!file||/pdf$/i.test(file.type)||/\.pdf$/i.test(file.name))return file;try{const bmp=await createImageBitmap(file),scale=Math.min(1,2400/Math.max(bmp.width,bmp.height));const c=document.createElement("canvas");c.width=Math.max(1,Math.round(bmp.width*scale));c.height=Math.max(1,Math.round(bmp.height*scale));c.getContext("2d").drawImage(bmp,0,0,c.width,c.height);const blob=await new Promise(r=>c.toBlob(r,"image/jpeg",.84));return new File([blob],file.name.replace(/\.[^.]+$/i,".jpg"),{type:"image/jpeg"});}catch{return file;}}
async function invoiceCloudPut(file){if(typeof window.prepOpenInvoke!=="function")throw Error("Debesies jungtis nepasiekiama.");const fd=new FormData();fd.append("type","invoice-put");fd.append("file",file,file.name||"saskaita.pdf");const r=await window.prepOpenInvoke(fd);if(!r?.ok||!/^[a-f0-9]{64}$/.test(r.hash))throw Error("Sąskaitos originalo R2 išsaugoti nepavyko.");return r;}
function redraw(extra){
  if(!inv.bitmap) return; ctx.drawImage(inv.bitmap,0,0,cv.width,cv.height); ctx.fillStyle="#000";
  for(const r of inv.rects) ctx.fillRect(r.x,r.y,r.w,r.h);
  if(extra){ ctx.fillStyle="rgba(0,0,0,.55)"; ctx.fillRect(extra.x,extra.y,extra.w,extra.h); }
}
$("inv").onchange = async e=>{
  const f=e.target.files[0]; if(!f) return;
  $("invname").textContent=f.name; $("invmsgs").textContent=""; $("review").classList.add("hidden");
  $("redwrap").classList.add("hidden"); $("pdfwrap").classList.add("hidden"); $("plain-reader")?.classList.add("hidden");
  inv={file:f,bitmap:null,rects:[],isPdf:/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name),mime:f.type};
  if(inv.isPdf){ $("pdfwrap").classList.remove("hidden"); return; }
  try{
    const bmp=await createImageBitmap(f); inv.bitmap=bmp;
    const k=Math.min(1,2000/Math.max(bmp.width,bmp.height)); cv.width=Math.round(bmp.width*k); cv.height=Math.round(bmp.height*k);
    redraw(); $("redwrap").classList.remove("hidden");
  }catch(err){ msg($("invmsgs"),"err","Nepavyko atidaryti paveikslo: "+err.message); }
};
let drag=null;
function pt(e){ const b=cv.getBoundingClientRect(); return {x:(e.clientX-b.left)*cv.width/b.width,y:(e.clientY-b.top)*cv.height/b.height}; }
cv.onpointerdown = e=>{ drag=pt(e); cv.setPointerCapture(e.pointerId); };
cv.onpointermove = e=>{ if(!drag) return; const p=pt(e); redraw({x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)}); };
cv.onpointerup = e=>{ if(!drag) return; const p=pt(e); const r={x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)}; drag=null; if(r.w>3&&r.h>3) inv.rects.push(r); redraw(); };
$("undo").onclick = ()=>{ inv.rects.pop(); redraw(); };

/* --- 2. skaitymas per DI --- */
const PROMPT = `Tai Lietuvos stambių gyvulių (galvijų) veterinarinių vaistų tiekėjo pardavimo sąskaita faktūra. Perskaityk ją ir grąžink TIK vieną JSON objektą, be jokio kito teksto ir be žymėjimo \`\`\`. Nieko nespėliok: jei reikšmės nematai, palik "" arba null.
Schema:
{"supplier":"pardavėjo pavadinimas (jei užtamsintas, \\"\\")","supplier_company_code":"pardavėjo įmonės kodas, jei aiškiai matomas, kitu atveju \\"\\"","invoice_number":"sąskaitos numeris (jei nematyti, \\"\\")","invoice_date":"YYYY-MM-DD","totals":{"net":skaičius arba null,"vat":skaičius arba null,"gross":skaičius arba null},
"lines":[{"code":"tiekėjo prekės kodas","registry_number":"oficialus registracijos numeris tik jei aiškiai matomas, kitaip tuščias","name":"tik prekės pavadinimas BE serijos","serial":"serija arba partijos numeris, jei nėra \\"\\"","manufacture_date":"pagaminimo data YYYY-MM-DD arba null, jei nenurodyta","expiry":"YYYY-MM-DD arba null (jei data yra 3999 ar panaši užpildo data, null)","qty":skaičius,"unit":"matavimo vnt. kaip parašyta","unit_price":skaičius arba null,"line_net":"suma be PVM skaičius arba null"}]}

Taisyklės: qty, unit ir unit_price perrašyk tiksliai kaip sąskaitoje; jokių pakuočių, tūrio ar kainos perskaičiavimų nedaryk. Pavadinime išsaugok N24, N270 ir talpos žymas. Kai pavadinimas ir serija parašyti vienoje eilutėje (pvz. "NEATOX inj.tirp. 500ml || 012043"), atskirk juos. Pagaminimo datą nurodyk tik jei ji aiškiai parašyta dokumente; nesupainiok jos su galiojimo data. Skaičius rašyk su tašku. Kiekvieną sąskaitos eilutę išvardink atskirai, jokių eilučių nesujunk. Datas pakeisk į YYYY-MM-DD.`;

const GEMINI_KEYSTORE = "vet_gemini_key_v1";
const GEMINI_MODEL = "gemini-3.5-flash-lite";
const b64=buf=>{ let s="",u=new Uint8Array(buf); for(let i=0;i<u.length;i+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000)); return btoa(s); };
async function callClaude(content,max){
  const k=localStorage.getItem(KEYSTORE); if(!k) throw new Error("Nėra Claude rakto. Įvesk jį skiltyje „Ūkiai ir nustatymai“.");
  let r;
  try{
    r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"content-type":"application/json","x-api-key":k,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},body:JSON.stringify({model:MODEL,max_tokens:max,messages:[{role:"user",content}]})});
  }catch(e){ throw new Error("Nepavyko pasiekti paslaugos. Patikrink interneto ryšį."); }
  let j; try{ j=await r.json(); }catch(e){ j=null; }
  if(!r.ok) throw new Error((j&&j.error&&j.error.message)?j.error.message:("Paslaugos klaida "+r.status));
  return (j.content||[]).filter(c=>c.type==="text").map(c=>c.text).join("");
}
async function callGemini(parts,max){
  const k=localStorage.getItem(GEMINI_KEYSTORE); if(!k) throw new Error("Nėra Gemini rakto. Įvesk jį skiltyje „Ūkiai ir nustatymai“.");
  let r;
  try{
    r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,{
      method:"POST",
      headers:{"content-type":"application/json","x-goog-api-key":k},
      body:JSON.stringify({contents:[{role:"user",parts}],generationConfig:{maxOutputTokens:max||4096}})
    });
  }catch(e){ throw new Error("Nepavyko pasiekti Google Gemini paslaugos. Patikrink interneto ryšį."); }
  let j; try{ j=await r.json(); }catch(e){ j=null; }
  if(!r.ok) throw new Error((j&&j.error&&j.error.message)?j.error.message:("Gemini klaida "+r.status));
  return (j?.candidates?.[0]?.content?.parts||[]).map(p=>p.text||"").join("");
}
async function readInvoice(){
  if(!inv.file)return;
  const current=inv;
  $("invmsgs").textContent=""; const info=inv.isPdf?$("readinfo2"):$("readinfo"); info.textContent="Skaitoma… tai gali užtrukti iki minutės.";
  const readButtons=["read","readpdf","read-plain","readpdf-plain"].map($).filter(Boolean);for(const b of readButtons)b.disabled=true;
  const provider=($("inv-ai-provider")&&$("inv-ai-provider").value)==="gemini"?"gemini":"claude";
  try{
    let text;
    if(provider==="gemini"){
      const mime=inv.isPdf?"application/pdf":"image/jpeg";
      const data64=inv.isPdf?b64(await inv.file.arrayBuffer()):cv.toDataURL("image/jpeg",0.92).split(",")[1];
      text=await callGemini([{inline_data:{mime_type:mime,data:data64}},{text:PROMPT}],8000);
    }else{
      let block;
      if(inv.isPdf) block={type:"document",source:{type:"base64",media_type:"application/pdf",data:b64(await inv.file.arrayBuffer())}};
      else block={type:"image",source:{type:"base64",media_type:"image/jpeg",data:cv.toDataURL("image/jpeg",0.92).split(",")[1]}};
      text=await callClaude([block,{type:"text",text:PROMPT}],8000);
    }
    function parseInvoiceJson(raw){
      let cleaned=raw.replace(/```(?:json)?/gi,"").replace(/```/g,"").trim();
      const candidates=[];
      for(let i=0;i<cleaned.length;i++){
        if(cleaned[i]!=="{") continue;
        let depth=0, inString=false, escaped=false;
        for(let j=i;j<cleaned.length;j++){
          const c=cleaned[j];
          if(inString){
            if(escaped) escaped=false;
            else if(c==="\\") escaped=true;
            else if(c==="\"") inString=false;
          }else{
            if(c==="\"") inString=true;
            else if(c==="{" ) depth++;
            else if(c==="}"){ depth--; if(depth===0){ candidates.push(cleaned.slice(i,j+1)); break; } }
          }
        }
      }
      candidates.push(cleaned);
      for(const candidate of candidates){
        try{
          const parsed=JSON.parse(candidate);
          if(parsed&&Array.isArray(parsed.lines)) return parsed;
        }catch(e){}
      }
      return null;
    }
    let data=parseInvoiceJson(text);
    if(!data){
      const repairPrompt=`Ankstesnis modelio atsakymas nebuvo teisingas JSON. Grąžink TIK vieną galiojantį JSON objektą pagal šią schemą, be paaiškinimų ir be Markdown: ${PROMPT}\n\nSugadintas atsakymas:\n${text.slice(0,12000)}`;
      const repair=provider==="gemini"
        ? await callGemini([{text:repairPrompt}],8000)
        : await callClaude([{type:"text",text:repairPrompt}],8000);
      data=parseInvoiceJson(repair);
    }
    if(!data) throw new Error("DI atsakymas nebuvo suprantamo JSON formato. Pabandyk dar kartą arba naudok aiškesnę PDF kopiją.");
    if(!Array.isArray(data.lines)||!data.lines.length) throw new Error("Sąskaitoje nerasta eilučių su vaistais.");
    if(inv===current)startReview(data); info.textContent="";
  }catch(err){ info.textContent=""; msg($("invmsgs"),"err","Nepavyko perskaityti: "+err.message); }
  finally{ for(const b of readButtons)b.disabled=false; }
}
$("read").onclick = readInvoice; $("readpdf").onclick = readInvoice;

/* --- Paprastas PDF / OCR skaitymas izoliuotame naršyklės lange. --- */
function invoicePlainDate(text){
  const m=String(text||"").match(/^(20\d{2})[-./](\d{2})[-./](\d{2})$/);
  return m?isoDate(m.slice(1).join("-")):"";
}
function invoiceParsePlainText(text){
  const data={supplier:"",supplier_company_code:"",invoice_number:"",invoice_date:"",totals:{net:null},lines:[]};
  const skipped=[];
  const amount="[+-]?\\d+(?:[.,]\\d+)?";
  const tail=new RegExp("^(.+?)\\s+("+amount+")\\s+(vnt\\.?|pak\\.?|dėž\\.?|but\\.?|flak\\.?|ml|l|g|kg)\\s+("+amount+")\\s+("+amount+")\\s*(?:EUR|€)?$","i");
  for(const raw of String(text||"").split(/\n/)){
    const line=raw.trim();if(!line)continue;
    let m=line.match(/^(?:Sąskaitos\s*(?:faktūros\s*)?(?:Nr\.?|numeris)|PVM sąskaita faktūra Nr\.?)\s*[: ]+(.+)$/i);
    if(m){data.invoice_number=m[1].trim();continue;}
    m=line.match(/^(?:Sąskaitos data|Data)\s*[: ]+(.+)$/i);if(m){data.invoice_date=invoicePlainDate(m[1].trim());continue;}
    m=line.match(/^(?:Tiekėjas|Pardavėjas)\s*[: ]+(.+)$/i);if(m){data.supplier=m[1].trim();continue;}
    m=line.match(/^(?:Suma be PVM|Iš viso be PVM)\s*[: ]+([\d.,]+)\s*(?:EUR|€)?$/i);
    if(m){data.totals.net=num(m[1]);continue;}
    m=line.match(tail);
    if(!m){skipped.push(line);continue;}
    let name=m[1].trim(),code="",serial="",expiry="";
    // Only extract code/serial where the document provides clear separators.
    const cols=name.split(/\t+|\s*\|\|\s*/).map(v=>v.trim()).filter(Boolean);
    if(cols.length>=2&&invoicePlainDate(cols.at(-1))){expiry=invoicePlainDate(cols.pop());if(cols.length>=2)serial=cols.pop();}
    if(cols.length===2&&/^[A-Z0-9._/-]+$/i.test(cols[0]))code=cols.shift();
    name=cols.join(" ");
    if(!/[\p{L}]/u.test(name)){skipped.push(line);continue;}
    data.lines.push({code,name,serial,expiry,qty:num(m[2]),unit:m[3],unit_price:num(m[4]),line_net:num(m[5])});
  }
  return {data,skipped};
}
function invoiceReadInSandbox(pdf,data,progress){
  return new Promise((resolve,reject)=>{
    const frame=document.createElement("iframe");frame.hidden=true;frame.setAttribute("sandbox","allow-scripts");frame.title="Vietinis sąskaitos skaitytuvas";
    const id=uid();let sent=false;
    const cleanup=()=>{clearTimeout(timer);window.removeEventListener("message",receive);frame.remove();};
    const receive=e=>{
      if(e.source!==frame.contentWindow)return;
      const m=e.data;if(m?.type==="invoice-reader-ready"&&!sent){sent=true;frame.contentWindow.postMessage({type:"invoice-read",id,pdf,data},"*");return;}
      if(m?.id!==id)return;
      if(m.type==="invoice-progress")progress(String(m.text||""));
      else if(m.type==="invoice-result"){cleanup();resolve(String(m.text||""));}
      else if(m.type==="invoice-error"){cleanup();reject(Error(String(m.text||"Nežinoma klaida")));}
    };
    const timer=setTimeout(()=>{cleanup();reject(Error("Skaitymas užtruko per ilgai."));},180000);
    window.addEventListener("message",receive);frame.src="invoice-reader.html";document.body.appendChild(frame);
  });
}
async function invoiceReadPlain(){
  if(!inv.file)return;
  const current=inv,info=$("plain-read-status");
  const buttons=["read","readpdf","read-plain","readpdf-plain"].map($).filter(Boolean);
  for(const b of buttons)b.disabled=true;
  $("plain-reader").classList.remove("hidden");$("plain-text").value="";
  info.textContent="Skaitoma naršyklėje; DI paslauga nenaudojama.";
  try{
    const data=inv.isPdf?await inv.file.arrayBuffer():cv.toDataURL("image/png");
    const text=await invoiceReadInSandbox(inv.isPdf,data,t=>{if(inv===current)info.textContent=t;});
    if(inv!==current)return;
    $("plain-text").value=text;info.textContent="Patikrink tekstą ir pasirink „Perkelti atpažintas eilutes“. Neatpažintus laukus galėsi įrašyti ranka.";
  }catch(e){if(inv===current)info.textContent="Nepavyko nuskaityti: "+e.message+". Gali įklijuoti tekstą arba rinktis DI.";}
  finally{for(const b of buttons)b.disabled=false;}
}
if($("read-plain"))$("read-plain").onclick=invoiceReadPlain;
if($("readpdf-plain"))$("readpdf-plain").onclick=invoiceReadPlain;
if($("plain-import"))$("plain-import").onclick=()=>{
  const parsed=invoiceParsePlainText($("plain-text").value);
  if(!parsed.data.lines.length)parsed.data.lines.push({name:"",qty:"",unit:"",unit_price:"",line_net:""});
  startReview(parsed.data);msg($("invmsgs"),"warn","Paprastas skaitymas: patikrink VISAS eilutes su dokumentu; neinterpretuotų teksto eilučių: "+parsed.skipped.length+". Originalus tekstas liko aukščiau.");
};
/* --- 3. peržiūra --- */
let draft=null;
/* Local VMVT invoice identity. No network, DI, or inventory writes during review. */
function invoiceRegBase(value){
  const m=String(value||"").toUpperCase().match(/\b(?:LT|EU)\s*\/\s*\d+\s*\/\s*\d+\s*\/\s*\d+/);
  return m?m[0].replace(/\s/g,""):"";
}
function invoiceStrengths(value){
  return [...new Set((String(value||"").toLowerCase().replace(/,/g,".").match(/\d+(?:\.\d+)?\s*(?:mg\s*\/\s*(?:ml|g)|[µμu]g\s*\/\s*ml|(?:tv|iu)\s*\/\s*ml|mg|%)/g)||[]).map(x=>x.replace(/\s/g,"").replace(/[µμ]/g,"u")))].sort();
}
function invoiceStrengthConflict(left,right){
  const a=invoiceStrengths(left),b=invoiceStrengths(right);
  return a.length>0&&b.length>0&&a.join("|")!==b.join("|");
}
// A confirmed registry match identifies a veterinary product, not merely a
// medicine used by a veterinarian. Preserve receipt-time data, not a live card.
function invoiceNarcProduct(line){
  if(line.kind!=="narkotinis")return null;
  const row=line._registry?.row;
  const verified=!!(row?.id&&invoiceRegBase(row.code));
  const name=norm(verified?row.name:line.name);
  return {name,form:verified?norm(row.form):"",strength:invoiceStrengths(name).join(" "),
    origin:verified?"VET":"",registryId:verified?String(row.id):"",regNumber:verified?String(row.code):""};
}
function invoiceRegAlias(line,supplierId){
  return JSON.stringify([supplierId||"",norm(line.code),norm(line.name).toLowerCase(),String(line.pack_size??""),norm(line.pack_unit).toLowerCase()]);
}
function invoiceRegSignature(row){return JSON.stringify([row.id,row.revision,row.code,row.name,row.form,row.ingredients,row.atcvet,row.status,row.legal]);}
function invoiceRegIdentity(card){
  return {id:String(card.registryId||card.preparationDescription?.record?.id||""),base:invoiceRegBase(card.regNumber||card.leafletData?.reg_number||card.preparationDescription?.record?.code),form:card.registryForm||card.leafletData?.pharmaceutical_form||card.preparationDescription?.record?.extension?.name||""};
}
function invoiceRegTarget(db,row,line){
  const base=invoiceRegBase(row.code),id=String(row.id||"");
  if(!base||!id)return {error:"Trūksta registro tapatybės."};
  const invoiceBase=invoiceRegBase(line.registry_number);if(invoiceBase&&invoiceBase!==base)return {error:"Sąskaitos registracijos numeris nesutampa."};
  if(invoiceStrengthConflict(line.name,row.name))return {error:"Nesutampa koncentracija; pasirink kitą preparatą."};
  const same=Object.entries(db.catalog).filter(([k,c])=>{
    const i=invoiceRegIdentity(c);return i.id===id||i.base===base;
  });
  const conflicts=same.filter(([k,c])=>{
    const i=invoiceRegIdentity(c);
    // Different registry IDs sharing a number are never merged without reconciliation.
    return (i.id&&i.id!==id)||(i.base&&i.base!==base);
  });
  if(conflicts.length||same.length>1)return {error:"Kelios arba nesutampančios registro kortelės; pirmiausia sutikrink jas kataloge."};
  const legacy=db.catalog[nk(line.name)],candidate=same[0]||(legacy?[nk(line.name),legacy]:null);
  if(candidate){
    const [key,c]=candidate,i=invoiceRegIdentity(c);
    if((i.id&&i.id!==id)||(i.base&&i.base!==base)||invoiceStrengthConflict(c.name+" "+(c.leafletData?.official_name||""),row.name)||invoiceStrengthConflict(c.registryInvoiceStrength||c.name,line.name)||(i.form&&row.form&&nk(i.form)!==nk(row.form)))return {error:"Esamos kortelės tapatybė, forma arba koncentracija nesutampa."};
    return {key,card:c};
  }
  return {key:"vmvt:"+id,card:null};
}
function invoiceRegFields(row){
  const atcvet=String(row.atcvet||"").trim().toUpperCase();
  const legal=String(row.legal||"").trim();
  const ind=typeof independentControlClassification==="function"
    ? independentControlClassification({registryLegal:legal},"","")
    : null;
  const fallbackRx=/tik\s+vet\.?\s*gydytoj/i.test(legal)?"tik_vet":rxStatusFromLegalText(legal);
  const composed=ind && typeof composeLegacyRxStatus==="function"
    ? composeLegacyRxStatus(ind.prescriptionStatus, ind.controlFlags)
    : null;
  const prescriptionStatus=composed&&!composed.error ? composed.prescriptionStatus : (ind?.prescriptionStatus||"");
  const controlFlags=composed&&!composed.error ? composed.controlFlags : (ind?.controlFlags||{narkotinis:null,psichotropinis:null,tik_vet:null});
  const rxStatus=composed&&!composed.error&&composed.rxStatus ? composed.rxStatus : fallbackRx;
  return {
    atcvet,
    rxStatus,
    prescriptionStatus,
    controlFlags,
    registryLegal:legal,
    classificationNeedsReview:!!(ind?.classificationNeedsReview||(composed&&composed.error)),
    pharmaGroup:pharmaGroupFromAtcvet(atcvet)||""
  };
}
function invoiceMergeControlFlags(baseFlags,overrideFlags){
  const normF=typeof normalizeControlFlags==="function"
    ? normalizeControlFlags
    : f=>({narkotinis:f?.narkotinis??null,psichotropinis:f?.psichotropinis??null,tik_vet:f?.tik_vet??null});
  const a=normF(baseFlags),b=normF(overrideFlags);
  return {
    narkotinis:b.narkotinis!==null?b.narkotinis:a.narkotinis,
    psichotropinis:b.psichotropinis!==null?b.psichotropinis:a.psichotropinis,
    tik_vet:b.tik_vet!==null?b.tik_vet:a.tik_vet
  };
}
function invoiceEffectiveClassification(line,row,card){
  const f=invoiceRegFields(row);
  const existingInd=card && typeof independentControlClassification==="function"
    ? independentControlClassification(card,card.kind,card.rxStatus)
    : null;
  let flags=existingInd ? invoiceMergeControlFlags(existingInd.controlFlags,null) : {narkotinis:null,psichotropinis:null,tik_vet:null};
  for(const k of ["narkotinis","psichotropinis","tik_vet"]){
    if(f.controlFlags[k]===true) flags[k]=true;
    else if(flags[k]===null && f.controlFlags[k]!==null) flags[k]=f.controlFlags[k];
  }
  const sel=line?._controlledSelection?.id===row.id ? line._controlledSelection : null;
  if(sel){
    if(sel.controlFlags) flags=invoiceMergeControlFlags(flags,sel.controlFlags);
    else if(sel.kind==="narkotinis"||sel.kind==="psichotropinis") flags[sel.kind]=true;
  }
  const hasControl=flags.narkotinis===true||flags.psichotropinis===true||flags.tik_vet===true;
  const basePrescription=hasControl
    ? (f.prescriptionStatus==="nereceptinis"||f.prescriptionStatus==="netaikoma" ? f.prescriptionStatus : "receptinis")
    : (f.prescriptionStatus || existingInd?.prescriptionStatus || "");
  const composed=typeof composeLegacyRxStatus==="function"
    ? composeLegacyRxStatus(basePrescription,flags)
    : {error:"",prescriptionStatus:basePrescription,controlFlags:flags,rxStatus:f.rxStatus};
  const rxStatus=!composed.error&&composed.rxStatus ? composed.rxStatus : f.rxStatus;
  const prescriptionStatus=!composed.error ? composed.prescriptionStatus : f.prescriptionStatus;
  const controlFlags=!composed.error ? composed.controlFlags : flags;
  const cl={
    pharmaGroup:f.pharmaGroup,
    pharmaLabel:typeof PHARMA_GROUP_MAP!=="undefined" ? (PHARMA_GROUP_MAP[f.pharmaGroup]||"") : "",
    rxStatus,
    rxLabel:typeof RX_STATUS_MAP!=="undefined" ? (RX_STATUS_MAP[rxStatus]||"") : "",
    prescriptionStatus,
    controlFlags,
    atcvet:f.atcvet,
    registryLegal:f.registryLegal,
    classificationNeedsReview:!!(f.classificationNeedsReview||composed.error||(existingInd?.classificationNeedsReview)),
    error:composed.error||""
  };
  cl.statusLabel=typeof formatClassificationStatus==="function" ? formatClassificationStatus(cl) : (cl.rxLabel||"");
  return cl;
}
function invoiceRegIssue(line,db){
  if(line._regManual===invoiceRegAlias(line,draft.supplier_id)&&line._manualFields?.pharmaGroup&&line._manualFields?.rxStatus)return "";
  const selection=line._registry;
  if(!selection||selection.alias!==invoiceRegAlias(line,draft.supplier_id))return "patvirtink VMVT atitikmenį arba rankinę klasifikaciją";
  const row=selection.row,target=invoiceRegTarget(db,row,line),fields=invoiceEffectiveClassification(line,row,target.card);
  if(nk(row.status)!=="galioja")return "registracijos būsena nepatvirtinta";
  if(fields.error)return fields.error;
  if(!fields.rxStatus)return "nežinomas receptinis statusas";
  if(!fields.pharmaGroup)return "nežinoma farmakologinė grupė";
  if(isPieceUnit(line.unit)&&!(Number(line.pack_size)>0))return "nurodyk pakuotės dydį (nepaversime nežinomo tūrio į kiekį)";
  return target.error||"";
}
// Keep supplier quantities and prices independent of stock quantities and costs.
function invoiceStockDefaults(name,rawUnit,card){
  const pk=parsePack(name), count=String(name).match(/\bN\s*(\d+)\b/i);
  const u=String(rawUnit||"").trim().toLowerCase();
  const integral=/intram|švirkšt|svirkst|tablet|kapsul|bolius/i.test(name);
  const explicitIndividual=/^(?:tab\.?|tablet[ėe]s?|švirkšt(?:as|ai)?\.?|svirkst(?:as|ai)?\.?)$/i.test(u);
  if((isPieceUnit(u)||explicitIndividual)&&count){
    const n=Number(count[1]);
    return {pack_size:n,pack_unit:"vnt",stock_factor:explicitIndividual?1:n,container_size:pk.size,container_unit:pk.unit};
  }
  if(explicitIndividual || (isPieceUnit(u)&&integral)){
    return {pack_size:1,pack_unit:"vnt",stock_factor:1,container_size:pk.size,container_unit:pk.unit};
  }
  let pack_size=pk.size!==""?pk.size:card?.pack_size??"";
  let pack_unit=pk.unit||card?.pack_unit||"";
  if(pack_unit==="kg"){pack_size=Number(pack_size)*1000;pack_unit="g";}
  if(pack_unit==="l"){pack_size=Number(pack_size)*1000;pack_unit="ml";}
  if(isPieceUnit(u)){
    if(pack_size>0&&pack_unit)return {pack_size,pack_unit,stock_factor:pack_size,container_size:"",container_unit:""};
    return {pack_size:"",pack_unit:"vnt",stock_factor:"",container_size:"",container_unit:""};
  }
  const factor=u==="kg"||u==="l"?1000:1;
  const stockUnit=u==="kg"?"g":u==="l"?"ml":u;
  return {pack_size:pack_size||(stockUnit==="vnt"?1:""),pack_unit:stockUnit,stock_factor:factor,container_size:"",container_unit:""};
}
function invoiceNormalizePackage(line){
  const q=num(line.invoice_qty), f=num(line.stock_factor), n=num(line.line_net), p=num(line.invoice_unit_price);
  const valid=Number.isFinite(q)&&q>0&&Number.isFinite(f)&&f>0;
  line.qty=valid?Number((q*f).toFixed(3)):"";
  line.unit=String(line.pack_unit||"").toLowerCase().trim();
  line.unit_price=valid?(Number.isFinite(n)?n/line.qty:Number.isFinite(p)?p/f:""):"";
  if(line._stockResult){
    line._stockResult.textContent=valid&&line.unit?
      fmtQ(q)+" × "+fmtQ(f)+" = "+fmtQ(line.qty)+" "+line.unit+
      (line.container_size&&line.container_unit?" (po "+line.container_size+" "+line.container_unit+")":""):
      "Patikslink kiekį ir perskaičiavimą";
  }
}
// Measured supplier units must use the same physical dimension in the warehouse.
function invoiceStockUnitIssue(line){
  const u=String(line.invoice_unit||"").trim().toLowerCase();
  const expected={ml:["ml",1],l:["ml",1000],g:["g",1],kg:["g",1000]}[u];
  if(!expected)return "";
  return line.unit===expected[0] && num(line.stock_factor)===expected[1] ? "" :
    "Sąskaitos matavimo vienetas ir sandėlio perskaičiavimas nesutampa";
}
function invoiceRegSelect(line,row,snapshot,manual=false){
  const target=invoiceRegTarget(loadM(),row,line);
  if(target.error)return target.error;
  const eff=invoiceEffectiveClassification(line,row,target.card);
  if(eff.error)return eff.error;
  if(nk(row.status)!=="galioja"||!eff.rxStatus||!eff.pharmaGroup)return "Registracija, grupė arba receptinis statusas nepatvirtintas.";
  const kind=syncLegacyKindFromClassification(eff.pharmaGroup,eff.rxStatus,line.kind);
  line._registry={row,alias:invoiceRegAlias(line,draft.supplier_id),signature:invoiceRegSignature(row),checkedAt:snapshot.fetchedAt,source:snapshot.source};
  line._regManual=null;line._manualFields=null;line.kind=kind;line.kind_src="VMVT";invoiceNormalizePackage(line);
  return "";
}
let invoiceRegistrySnapshot=null,invoiceRegistryRequest=0;
function invoiceRegFold(value){
  return nk(String(value||"").normalize("NFKD").replace(/\p{M}/gu,""));
}
function invoiceRegCandidateScore(line,row){
  const reg=invoiceRegBase(line.registry_number),name=invoiceRegFold(line.name),official=invoiceRegFold(row.name);
  const a=name.split(" "),b=official.split(" ");
  let prefix=0;while(prefix<a.length&&prefix<b.length&&a[prefix]===b[prefix])prefix++;
  const strength=invoiceStrengths(line.name),other=invoiceStrengths(row.name);
  const conflict=invoiceStrengthConflict(line.name,row.name);
  return (reg&&invoiceRegBase(row.code)===reg?1000:0)+(name===official?300:0)+prefix*20+
    (strength.length&&other.length&&!conflict?60:0)+(nk(row.status)==="galioja"?5:0)-(conflict?10000:0);
}
function invoiceRegistryCandidates(line,records){
  const reg=invoiceRegBase(line.registry_number),name=invoiceRegFold(line.name),first=name.split(" ")[0];
  if(!reg&&(!first||first.length<2))return [];
  return records.filter(r=>reg?invoiceRegBase(r.code)===reg:invoiceRegFold(r.name).split(" ")[0]===first)
    .sort((a,b)=>invoiceRegCandidateScore(line,b)-invoiceRegCandidateScore(line,a)).slice(0,40);
}
function invoiceRegistryPreview(line,row,db){
  const target=invoiceRegTarget(db,row,line);
  const f=invoiceEffectiveClassification(line,row,target.card);
  return {row,fields:f,error:target.error||f.error||
    (nk(row.status)!=="galioja"?"Registracija negalioja":!f.rxStatus?"Nežinomas receptinis statusas":!f.pharmaGroup?"Nežinoma farmakologinė grupė":"")};
}
function invoiceFormatControlFlags(flags){
  const f=typeof normalizeControlFlags==="function"?normalizeControlFlags(flags):(flags||{});
  const lab=v=>v===true?"Taip":v===false?"Ne":"Nenustatyta";
  return "Kontrolės požymiai: Tik vet. gydytojui: "+lab(f.tik_vet)+" • Narkotinis: "+lab(f.narkotinis)+" • Psichotropinis: "+lab(f.psichotropinis);
}
function invoiceRegistryDraw(line){
  const box=line._regBox;if(!box)return;box.textContent="";
  const db=loadM(),snapshot=invoiceRegistrySnapshot,alias=invoiceRegAlias(line,draft.supplier_id);
  if(line._registry?.alias!==alias)line._registry=null;
  if(line._regManual!==alias)line._regManual=null;
  if(!line._registry&&!line._regManual&&!line._regNoAuto&&draft.supplier_id&&snapshot){
    const remembered=Object.values(db.catalog).flatMap(c=>Array.isArray(c.invoiceAliases)?c.invoiceAliases:[]).filter(a=>a.key===alias);
    const ids=[...new Set(remembered.map(a=>a.id))];
    if(ids.length===1){
      const row=snapshot.records.find(r=>r.id===ids[0]&&remembered.some(a=>a.id===r.id&&a.signature===invoiceRegSignature(r)));
      if(row){const target=invoiceRegTarget(db,row,line),f=invoiceRegFields(row),c=target.card;
        const cCl=c&&typeof deriveClassification==="function"?deriveClassification(c.kind,c):null;
        if(!target.error&&c&&extractCardAtcvet(c)===f.atcvet&&c.pharmaGroup===f.pharmaGroup&&(!cCl?.prescriptionStatus||!f.prescriptionStatus||cCl.prescriptionStatus===f.prescriptionStatus)&&(c.rxStatus===f.rxStatus||["narkotinis","psichotropinis","tik_vet"].includes(c.rxStatus)))invoiceRegSelect(line,row,snapshot);
      }
    }
  }
  const flagChoices=[{id:"",label:"Nenustatyta"},{id:"true",label:"Taip"},{id:"false",label:"Ne"}];
  const flagToStr=v=>v===true?"true":v===false?"false":"";
  const makeFlagSelect=(parent,title,val)=>{const lab=el("label",title),sel=el("select");for(const c of flagChoices)sel.appendChild(el("option",c.label)).value=c.id;sel.value=flagToStr(val);lab.appendChild(sel);parent.appendChild(lab);return sel;};
  if(line._registry){
    const r=line._registry.row,target=invoiceRegTarget(db,r,line),eff=invoiceEffectiveClassification(line,r,target.card);
    box.appendChild(el("div",[r.name,r.code,r.atcvet,r.legal,r.status].filter(Boolean).join(" • "),"hint"));
    box.appendChild(el("div","VMVT patvirtinta • klinikinius duomenis tikrinti oficialiame PDF","hint"));
    box.appendChild(el("div",formatClassificationBadge(line.kind,{pharmaGroup:eff.pharmaGroup,rxStatus:eff.rxStatus,prescriptionStatus:eff.prescriptionStatus,controlFlags:eff.controlFlags,atcvet:eff.atcvet}),"hint"));
    box.appendChild(el("div",invoiceFormatControlFlags(eff.controlFlags),"hint"));
    const special=el("button","Patikslinti kontrolės požymius","sec");special.type="button";special.onclick=()=>{
      const panel=el("div");
      const sVet=makeFlagSelect(panel,"Tik veterinarijos gydytojui",eff.controlFlags.tik_vet);
      const sNarc=makeFlagSelect(panel,"Narkotinis (II sąr.)",eff.controlFlags.narkotinis);
      const sPsy=makeFlagSelect(panel,"Psichotropinis (III sąr.)",eff.controlFlags.psichotropinis);
      const apply=el("button","Patvirtinti požymius","sec");apply.type="button";apply.onclick=()=>{
        const nextFlags=normalizeControlFlags({tik_vet:sVet.value,narkotinis:sNarc.value,psichotropinis:sPsy.value});
        const prevCardFlags=target.card?independentControlClassification(target.card,target.card.kind,target.card.rxStatus).controlFlags:{};
        if(prevCardFlags.narkotinis===true&&nextFlags.narkotinis!==true){alert("Esamo narkotinio statuso čia nuimti negalima – koreguok vaisto kortelėje.");return;}
        if(prevCardFlags.psichotropinis===true&&nextFlags.psichotropinis!==true){alert("Esamo psichotropinio statuso čia nuimti negalima – koreguok vaisto kortelėje.");return;}
        const res=composeLegacyRxStatus(eff.prescriptionStatus||"receptinis",nextFlags);
        if(res.error){alert(res.error);return;}
        if(!confirm("Patvirtink kontrolės požymius pagal oficialų preparato aprašą."))return;
        line._controlledSelection={id:r.id,controlFlags:res.controlFlags,kind:res.rxStatus==="narkotinis"||res.rxStatus==="psichotropinis"?res.rxStatus:""};
        line.kind=syncLegacyKindFromClassification(eff.pharmaGroup,res.rxStatus,line.kind);
        invoiceRegistryDraw(line);checks();
      };
      panel.appendChild(apply);box.appendChild(panel);special.disabled=true;
    };box.appendChild(special);
    const edit=el("button","Keisti atitikmenį","sec");edit.type="button";edit.onclick=()=>{line._registry=null;line._regNoAuto=true;invoiceRegistryDraw(line);checks();};box.appendChild(edit);return;
  }
  if(line._regManual){
    if(typeof isBiocideKind==="function"&&isBiocideKind(line.kind)&&window.vetBiocideAssist){
      const existing=db.catalog[nk(line.name)];const prior=line._bioRegistry||existing?.biocideRegistry;
      if(prior)box.appendChild(el("div","NVSC: "+prior.authorization+" · "+(existing?.biocideProfile?.verified?"kortelėje yra patvirtinta instrukcija":"specialiąsias sąlygas reikia tikrinti"),"hint"));
      const input=el("input");input.placeholder="NVSC produkto pavadinimas / liudijimas";input.value=line.name;box.appendChild(input);const select=el("select"),options=new Map();const fill=()=>{select.textContent="";options.clear();select.appendChild(el("option","— pasirink NVSC liudijimą —")).value="";for(const r of window.vetBiocideAssist.catalogCandidates(input.value)){for(const a of r.authorizations||[]){if(a.active!=="1"||a.to<todayStr())continue;const id=r.id+"|"+a.number;options.set(id,{r,a});select.appendChild(el("option",r.name+" · "+a.number)).value=id;}}};const search=el("button","Ieškoti NVSC","sec");search.type="button";search.onclick=fill;box.appendChild(search);box.appendChild(select);fill();const apply=el("button","Susieti NVSC","sec");apply.type="button";apply.onclick=()=>{const hit=options.get(select.value);if(!hit||!confirm("Patikrink produkto tapatybę: "+hit.r.name+" · "+hit.a.number+"\n"+hit.r.description))return;if(existing?.biocideProfile?.registration&&existing.biocideProfile.registration!==hit.a.number){alert("Esama kortelė susieta su kitu liudijimu. Pirmiausia patikrink tapatybę kortelėje.");return;}line._bioRegistry={id:hit.r.id,authorization:hit.a.number,record:hit.r};invoiceRegistryDraw(line);$("ok").checked=false;checks();};box.appendChild(apply);
    }
    box.appendChild(el("div","Rankinė klasifikacija patvirtinta: "+formatClassificationBadge(line.kind,line._manualFields),"hint"));
    if(line._manualFields?.controlFlags)box.appendChild(el("div",invoiceFormatControlFlags(line._manualFields.controlFlags),"hint"));
    const edit=el("button","Ieškoti VMVT","sec");edit.type="button";edit.onclick=()=>{line._regManual=null;invoiceRegistryDraw(line);checks();};box.appendChild(edit);return;
  }
  if(!snapshot){
    box.appendChild(el("div","Vietinis katalogas kraunamas arba nepasiekiamas","hint"));
    const retry=el("button","Pakartoti katalogo paiešką","sec");retry.type="button";retry.onclick=()=>invoiceRegistryLoad();box.appendChild(retry);
  }
  else {
    const select=el("select");
    const preview=el("div","","msg warn");
    let available=[];
    const showPreview=()=>{
      const selected=available.find(r=>r.id===select.value);
      preview.textContent="";
      if(!selected){
        preview.appendChild(el("div",available.length?"Automatinio pasiūlymo nėra — pasirink atitikmenį ranka.":"VMVT kataloge pagal pavadinimą nerasta. Ieškok kitu pavadinimu arba klasifikuok ranka."));
        const prior=db.catalog[nk(line.name)];
        if(prior?.kind)preview.appendChild(el("div","Esamos kortelės informacija (dar nepatvirtinta): "+formatClassificationBadge(prior.kind,prior)));
        return;
      }
      const result=invoiceRegistryPreview(line,selected,db), f=result.fields;
      preview.appendChild(el("div",available.length>1?"Siūlomas VMVT atitikmuo • keli variantai, patikrink": "Siūlomas VMVT atitikmuo • patvirtink"));
      preview.appendChild(el("b",selected.name));
      preview.appendChild(el("div","Registracija: "+(selected.code||"—")+" • "+(selected.status||"nežinoma")));
      preview.appendChild(el("div","Paskirtis: "+(PHARMA_GROUP_MAP[f.pharmaGroup]||"nežinoma")+" • Statusas: "+(f.statusLabel||RX_STATUS_MAP[f.rxStatus]||"nežinomas")));
      preview.appendChild(el("div",invoiceFormatControlFlags(f.controlFlags)));
      if(selected.legal)preview.appendChild(el("div","Oficialus VMVT statuso tekstas: "+selected.legal));
      if(f.classificationNeedsReview)preview.appendChild(el("div","Pastaba: patikrink receptiškumą ir kontrolės požymius pagal oficialų preparato aprašą."));
      preview.appendChild(el("div","ATCvet: "+(f.atcvet||"—")+" • Forma: "+(selected.form||"—")));
      if(selected.packs)preview.appendChild(el("div","Registruotos pakuotės: "+selected.packs));
      if(result.error)preview.appendChild(el("div",result.error,"msg err"));
    };
    const fill=(rows,auto)=>{
      available=[...rows];
      select.textContent="";select.appendChild(el("option","— pasirink VMVT preparatą —")).value="";
      // Prefer confirmable rows, but never silently approve a new match.
      const good=available.filter(r=>!invoiceRegistryPreview(line,r,db).error);
      for(const r of available){const o=el("option",[r.name,r.code,r.form,r.legal,r.status].filter(Boolean).join(" • "));o.value=r.id;select.appendChild(o);}
      const suggested=good[0]||available.find(r=>!invoiceRegTarget(db,r,line).error);
      select.value=auto&&suggested?suggested.id:"";
      showPreview();
    };
    select.onchange=showPreview;
    box.appendChild(preview);box.appendChild(select);
    fill(invoiceRegistryCandidates(line,snapshot.records),true);
    const query=el("input");query.placeholder="Kitas pavadinimas / registracijos Nr.";box.appendChild(query);
    const search=el("button","Ieškoti","sec");search.type="button";search.onclick=()=>{const result=window.vetRegistryCatalog.search(snapshot.records,query.value,40);fill(result.data,true);};box.appendChild(search);
    const use=el("button","Patvirtinti VMVT","sec");use.type="button";use.onclick=()=>{
      const row=snapshot.records.find(r=>r.id===select.value);if(!row)return;
      const target=invoiceRegTarget(loadM(),row,line),eff=invoiceEffectiveClassification(line,row,target.card);
      if(target.error){alert(target.error);return;}
      if(eff.error){alert(eff.error);return;}
      const old=target.card,oldCl=old?deriveClassification(old.kind,old):null;
      const changes=old?["ATCvet: "+(extractCardAtcvet(old)||"—")+" → "+(eff.atcvet||"—"),"Statusas: "+(oldCl?.statusLabel||old.rxStatus||"—")+" → "+(eff.statusLabel||eff.rxStatus||"—"),"Grupė: "+(old.pharmaGroup||"—")+" → "+eff.pharmaGroup].join("\n"):"Nauja vaisto kortelė";
      if(!confirm("Patvirtink tikslų preparatą, koncentraciją, formą ir pakuotę:\n"+line.name+" → "+row.name+"\n"+row.code+"\n"+row.packs+"\n"+changes))return;
      const err=invoiceRegSelect(line,row,snapshot,true);if(err){alert(err);return;}invoiceRegistryDraw(line);checks();
    };box.appendChild(use);
  }
  const manual=el("button","Klasifikuoti ranka (be VMVT)","sec");manual.type="button";manual.onclick=()=>{
    manual.disabled=true;
    const panel=el("div"),prior=db.catalog[nk(line.name)],initial=prior?deriveClassification(prior.kind,prior):{};
    const makeSelect=(title,choices,value)=>{const label=el("label",title),sel=el("select");sel.appendChild(el("option","— pasirink —")).value="";for(const v of choices)sel.appendChild(el("option",v.label)).value=v.id;sel.value=value||"";label.appendChild(sel);panel.appendChild(label);return sel;};
    const group=makeSelect("Farmakologinė grupė / paskirtis",PHARMA_GROUPS,initial.pharmaGroup);
    const status=makeSelect("Receptiškumo statusas",PRESCRIPTION_STATUSES,initial.prescriptionStatus);
    const flagVet=makeFlagSelect(panel,"Tik veterinarijos gydytojui",initial.controlFlags?.tik_vet);
    const flagNarc=makeFlagSelect(panel,"Narkotinis (II sąr.)",initial.controlFlags?.narkotinis);
    const flagPsy=makeFlagSelect(panel,"Psichotropinis (III sąr.)",initial.controlFlags?.psichotropinis);
    const extras=["dezinfekcinis / biocidas","rodenticidas (nuo graužikų)","insekticidas (nuo vabzdžių)","nagų priežiūra","reprodukcija / sėklinimas","diagnostika / testai","ženklinimas","priemonė","įranga / instrumentas"];
    const subtype=makeSelect("Priemonės potipis (jei taikoma)",extras.map(k=>({id:k,label:k})),extras.includes(prior?.kind)?prior.kind:"");
    const apply=el("button","Patvirtinti rankinę klasifikaciją","sec");apply.type="button";apply.onclick=()=>{
      if(!group.value||!status.value){alert("Pasirink grupę ir receptiškumo statusą.");return;}
      const nextFlags=normalizeControlFlags({tik_vet:flagVet.value,narkotinis:flagNarc.value,psichotropinis:flagPsy.value});
      if(initial.controlFlags?.narkotinis===true&&nextFlags.narkotinis!==true){alert("Esamo narkotinio statuso čia nuimti negalima.");return;}
      if(initial.controlFlags?.psichotropinis===true&&nextFlags.psichotropinis!==true){alert("Esamo psichotropinio statuso čia nuimti negalima.");return;}
      const nonMed=["biocidas","priemone"].includes(group.value);
      if((nonMed&&status.value!=="netaikoma")||(!nonMed&&group.value!=="vitaminai_mineralai"&&status.value==="netaikoma")){alert("Grupė ir receptiškumo statusas nesuderinami.");return;}
      const composed=composeLegacyRxStatus(status.value,nextFlags);
      if(composed.error){alert(composed.error);return;}
      if(!confirm("VMVT tapatybė nepatvirtinta. Išsaugoti su rankine klasifikacija?"))return;
      line._manualFields={pharmaGroup:group.value,prescriptionStatus:composed.prescriptionStatus,controlFlags:composed.controlFlags,rxStatus:composed.rxStatus};
      line.kind=syncLegacyKindFromClassification(group.value,composed.rxStatus,subtype.value||prior?.kind||"");line.kind_src="patvirtinta";
      line._regManual=alias;line._registry=null;invoiceRegistryDraw(line);checks();
    };panel.appendChild(apply);box.appendChild(panel);
  };box.appendChild(manual);
}
async function invoiceRegistryLoad(){
  const current=draft,token=++invoiceRegistryRequest;
  try{const snapshot=await window.vetRegistryCatalog?.getSnapshot();if(draft!==current||token!==invoiceRegistryRequest)return;invoiceRegistrySnapshot=snapshot;}
  catch{if(draft!==current||token!==invoiceRegistryRequest)return;invoiceRegistrySnapshot=null;}
  if(current){current.lines.forEach(invoiceRegistryDraw);checks();}
}
function invoiceRegistryCard(old,line){
  if(!line._registry)return {};
  const {row,alias,signature,source,checkedAt}=line._registry,eff=invoiceEffectiveClassification(line,row,old);
  const aliases=(Array.isArray(old.invoiceAliases)?old.invoiceAliases:[]).filter(a=>a.key!==alias);
  const previousRevision=old.registryCatalog?.reviewedRevision||old.registryCatalog?.revision||"";
  const changed=Boolean(previousRevision&&previousRevision!==row.revision);
  const fields=[["Pavadinimas",old.registryOfficialName||old.name,row.name],["Registracijos nr.",old.regNumber,row.code],["Būsena",old.registryStatus,row.status],["Forma",old.registryForm,row.form],["Klasifikacija",old.registryLegal,row.legal],["ATCvet",old.registryCatalog?.atcvet||old.atcvet,row.atcvet]];
  const changes=changed?fields.filter(([,before,after])=>String(before||"")!==String(after||"")).map(([label,before,after])=>({label,before:String(before||"–"),after:String(after||"–")})):[];
  return {
    registryId:row.id,regNumber:row.code,registryStatus:row.status,registryForm:row.form,
    registryIndications:row.indications||"",registryOfficialName:row.name,registryLegal:row.legal||"",
    registryInvoiceStrength:old.registryInvoiceStrength||invoiceStrengths(line.name).join(" "),
    registryPackageIds:row.packIds||"",
    registryCatalog:{source,checkedAt,revision:row.revision,atcvet:row.atcvet,legal:row.legal,reviewedRevision:changed?previousRevision:(old.registryCatalog?.reviewedRevision||"")},
    registryReview:changed?{pending:true,revision:row.revision,changes}:old.registryReview?.pending?old.registryReview:null,
    atcvet:eff.atcvet,prescriptionStatus:eff.prescriptionStatus,controlFlags:eff.controlFlags,
    rxStatus:eff.rxStatus,pharmaGroup:eff.pharmaGroup,
    invoiceAliases:[...aliases,{key:alias,id:row.id,signature}]
  };
}

function startReview(d){
  invoiceRegistrySnapshot=null;
  const cat=loadM().catalog;
  const activeOwner = $("active-farm").value || VET_OWNER;
  draft={owner:activeOwner,fileName:inv.file?inv.file.name:"",supplier:d.supplier||"",supplier_code:d.supplier_company_code||"",supplier_id:"",number:d.invoice_number||"",invoice_date:d.invoice_date||"",received_at:todayStr(),totals:d.totals||{},paraiska_ids:[],
    lines:d.lines.map(l=>{
      const name=norm(l.name), c=cat[nk(name)];
      let kind="",src="";
      if(c&&c.kind){kind=c.kind;src="atsiminta";}
      const exp=/^3\d{3}-/.test(l.expiry||"")?"":(l.expiry||"");
      const rawUnit=l.unit||"";
       const line={code:norm(l.code),registry_number:norm(l.registry_number||""),name,serial:norm(l.serial),manufacture_date:isoDate(l.manufacture_date),expiry:exp,
         invoice_qty:l.qty,invoice_unit:rawUnit,invoice_unit_price:l.unit_price??"",line_net:l.line_net??"",
         invoice_original:{qty:l.qty,unit:l.unit||"",unit_price:l.unit_price??null,line_net:l.line_net??null},
         ...invoiceStockDefaults(name,rawUnit,c),kind,kind_src:src};
       invoiceNormalizePackage(line);return line;
    })};
  renderReview(); invoiceRegistryLoad(); $("review").classList.remove("hidden"); $("ok").checked=false; $("commit").disabled=true; $("commitinfo").textContent="";
  $("review").scrollIntoView({behavior:"smooth"});
}
function inputCell(tr,obj,field,cls,type){
  const td=el("td"), i=el("input"); i.type=type||"text"; if(cls) i.className=cls; i.value=obj[field]??"";
  i.oninput = ()=>{ const old=obj[field];obj[field]=i.value; if(field==="pack_size"&&num(old)===num(obj.stock_factor)){obj.stock_factor=i.value;if(obj._factorInput)obj._factorInput.value=i.value;} if(["code","name","pack_size","pack_unit"].includes(field)){obj._bioRegistry=null;obj._registry=null;obj._regManual=null;obj._regNoAuto=false;} checks(); }; if(["code","name","pack_size","pack_unit"].includes(field))i.onchange=()=>{invoiceRegistryDraw(obj);checks();}; td.appendChild(i); tr.appendChild(td); return i;
}
function renderReview(){
  const h=$("invhead"); h.textContent="";
  {
    const lab=el("label"); lab.appendChild(el("span","Kam priskirti vaistus (sandėlis)"));
    const s=el("select");
    s.appendChild(el("option","Mano (veterinaro) sandėlis")).value = VET_OWNER;
    for(const f of Object.values(loadA().farms)){
      const o=el("option","Ūkis: "+f.holder+(f.holding?" ("+f.holding+")":"")); o.value=f.id; s.appendChild(o);
    }
    s.value = draft.owner || VET_OWNER;
    s.onchange = ()=>{ draft.owner = s.value; checks(); };
    lab.appendChild(s); h.appendChild(lab);
  }
  if(window.vetParaiskos){
    const avail=(loadM().paraiskos||[]).filter(p=>p&&(p.lines||[]).some(l=>window.vetParaiskos.paraiskaLineRemainingPacks(l)!==0));
    if(avail.length){
      const wrap=el("div"); wrap.style.cssText="grid-column:1/-1;padding:8px 10px;border:1px solid var(--bd);border-radius:8px;background:#f8fafc;";
      wrap.appendChild(el("div","Susiejimas su VVAIS paraiška (B1-200 – galima pažymėti kelias, sandėlio papildomai nepajamuoja):","mut"));
      const row=el("div"); row.style.cssText="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;";
      if(!Array.isArray(draft.paraiska_ids)) draft.paraiska_ids=[];
      for(const p of avail){
        const lb=el("label"); lb.style.cssText="display:inline-flex;align-items:center;gap:5px;font-size:.86rem;";
        const cb=el("input"); cb.type="checkbox"; cb.checked=draft.paraiska_ids.includes(p.id);
        cb.onchange=()=>{
          if(cb.checked){ if(!draft.paraiska_ids.includes(p.id)) draft.paraiska_ids.push(p.id); }
          else draft.paraiska_ids=draft.paraiska_ids.filter(id=>id!==p.id);
          checks();
        };
        lb.appendChild(cb);
        lb.appendChild(el("span",`Nr. ${p.number} (${p.issue_date}, ${p.validity_days||"?"} d., ${(p.lines||[]).length} eil.)`));
        row.appendChild(lb);
      }
      wrap.appendChild(row); h.appendChild(wrap);
    }
  }
  {
    const lab=el("label"); lab.appendChild(el("span","Tiekėjas iš katalogo *"));
    const s=el("select"); s.id="invoice-supplier";
    s.appendChild(el("option","— pasirink tiekėją —")).value="";
    loadSuppliers().slice().sort((a,b)=>a.name.localeCompare(b.name)).forEach(item=>{
      const option=el("option",item.name+" (įm. k. "+item.company_code+")");
      option.value=item.id; s.appendChild(option);
    });
    s.value=draft.supplier_id||"";
    s.onchange=()=>{
      const selected=loadSuppliers().find(item=>item.id===s.value);
      draft.supplier_id=selected?selected.id:"";
      draft.supplier=selected?selected.name:"";
      draft.supplier_code=selected?selected.company_code:"";
      draft.lines.forEach(l=>{l._regNoAuto=false;invoiceRegistryDraw(l);}); checks();
    };
    lab.appendChild(s); h.appendChild(lab);
    h.appendChild(el("div",draft.supplier?`Sąskaitoje nuskaityta: ${draft.supplier}${draft.supplier_code?" (įm. k. "+draft.supplier_code+")":""}`:"Tiekėjas iš sąskaitos nenuskaitytas.","hint"));
    const add=el("button","Sukurti tiekėjo kortelę","sec"); add.type="button";
    const form=el("div"); form.className="hidden"; form.style.marginTop="8px";
    const fields=el("div"); fields.className="kv";
    const field=(id,label,value,type)=>{
      const wrapper=el("label"); wrapper.appendChild(el("span",label));
      const input=el("input"); input.id=id; input.value=value||""; if(type) input.type=type;
      wrapper.appendChild(input); fields.appendChild(wrapper);
    };
    field("invoice-supplier-name","Įmonės pavadinimas *",draft.supplier);
    field("invoice-supplier-code","Įmonės kodas *",draft.supplier_code);
    field("invoice-supplier-vat","PVM mokėtojo kodas","");
    field("invoice-supplier-address","Adresas","");
    field("invoice-supplier-phone","Telefono numeris","","tel");
    field("invoice-supplier-email","El. paštas","","email");
    field("invoice-supplier-notes","Kontaktinis asmuo / pastabos","");
    form.appendChild(fields);
    const buttons=el("div"); buttons.className="row"; buttons.style.marginTop="8px";
    const create=el("button","Išsaugoti ir pasirinkti tiekėją"); create.type="button";
    const close=el("button","Atšaukti","sec"); close.type="button";
    buttons.appendChild(create); buttons.appendChild(close); form.appendChild(buttons);
    add.onclick=()=>{ form.classList.toggle("hidden"); if(!form.classList.contains("hidden")) $("invoice-supplier-name").focus(); };
    close.onclick=()=>form.classList.add("hidden");
    create.onclick=()=>{
      const code=$("invoice-supplier-code").value;
      const existing=loadSuppliers().find(item=>supplierCodeKey(item.company_code)===supplierCodeKey(code));
      if(existing){
        msg($("invmsgs"),"warn",`Įmonės kodas jau priklauso tiekėjui „${existing.name}“. Pasirink šią kortelę tiekėjų sąraše.`);
        return;
      }
      try{
        const selected=saveSupplierRecord({
          name:$("invoice-supplier-name").value,company_code:code,
          vat_code:$("invoice-supplier-vat").value,address:$("invoice-supplier-address").value,
          phone:$("invoice-supplier-phone").value,email:$("invoice-supplier-email").value,
          notes:$("invoice-supplier-notes").value
        });
        draft.supplier_id=selected.id; draft.supplier=selected.name; draft.supplier_code=selected.company_code;
        renderReview();
        msg($("invmsgs"),"ok",`Tiekėjo kortelė „${selected.name}“ sukurta ir pasirinkta.`);
      }catch(e){ msg($("invmsgs"),"err","Nepavyko sukurti tiekėjo kortelės: "+e.message); }
    };
    h.appendChild(add); h.appendChild(form);
  }
  [["number","Sąskaitos Nr."],["invoice_date","Sąskaitos data","date"],["received_at","Gavimo (užpajamavimo) data","date"]].forEach(([f,l,t])=>{
    const lab=el("label"); lab.appendChild(el("span",l)); const i=el("input"); i.type=t||"text"; i.value=draft[f]||""; i.oninput = ()=>{draft[f]=i.value;checks();}; lab.appendChild(i); h.appendChild(lab);
  });
  { const lab=el("label"); lab.appendChild(el("span","Suma be PVM pagal sąskaitą (palik tuščią, jei nematyti)")); const i=el("input"); i.value=(draft.totals&&draft.totals.net)??""; i.oninput = ()=>{draft.totals=draft.totals||{}; draft.totals.net=i.value===""?null:num(i.value); checks();}; lab.appendChild(i); h.appendChild(lab); }
  const partial=el("label");const partialCb=el("input");partialCb.type="checkbox";partialCb.checked=draft._partial===true;partialCb.onchange=()=>{draft._partial=partialCb.checked;$("ok").checked=false;checks();};partial.appendChild(partialCb);partial.appendChild(el("span","Dalinis dokumentas (trūkstamas lapas ar eilutės)"));h.appendChild(partial);
  const filterRow=el("div");for(const [label,pred] of [["Visos eilutės",()=>true],["Tik vaistai",l=>!isBiocideKind(l.kind)&&!isInvoiceLineSupplyExpense(l)],["Tik biocidai",l=>isBiocideKind(l.kind)],["Tik išlaidos",l=>isInvoiceLineSupplyExpense(l)]]){const btn=el("button",label,"sec");btn.type="button";btn.onclick=()=>{draft.lines.forEach(l=>{l._receive=pred(l);});$("ok").checked=false;checks();};filterRow.appendChild(btn);}h.appendChild(filterRow);
  const t=$("rtable"); t.textContent="";
  const hr=el("tr"); ["Kodas","Pavadinimas","Serija","Pagaminimo data","Galioja iki","Sąsk. kiekis","Sąsk. vnt.","Pak. dydis","Sandėlio vnt.","Sąsk. vnt. kaina (be PVM)","Suma (be PVM)","Sandėlio vnt. už sąsk. vnt.","Vieneto talpa","Talpos vnt.","Užpajamuojamas kiekis","VMVT susiejimas ir klasifikacija","Pastabos",""].forEach(x=>hr.appendChild(el("th",x)));
  const th=el("thead"); th.appendChild(hr); t.appendChild(th);
  const tb=el("tbody"); t.appendChild(tb);
  draft.lines.forEach((L,idx)=>{
    const tr=el("tr"); L._tr=tr;
    inputCell(tr,L,"code"); inputCell(tr,L,"name","w-name"); inputCell(tr,L,"serial"); inputCell(tr,L,"manufacture_date",null,"date"); inputCell(tr,L,"expiry",null,"date");
    inputCell(tr,L,"invoice_qty","w-num"); inputCell(tr,L,"invoice_unit"); inputCell(tr,L,"pack_size","w-num"); inputCell(tr,L,"pack_unit");
     inputCell(tr,L,"invoice_unit_price","w-num"); inputCell(tr,L,"line_net","w-num");
     L._factorInput=inputCell(tr,L,"stock_factor","w-num");inputCell(tr,L,"container_size","w-num");inputCell(tr,L,"container_unit");
     L._stockResult=el("td","","hint");tr.appendChild(L._stockResult);invoiceNormalizePackage(L);
    const regTd=el("td");L._regBox=regTd;tr.appendChild(regTd);invoiceRegistryDraw(L);
    const tdh=el("td","", "hint"); tr.appendChild(tdh); L._hint=tdh;
    const tdRemove=el("td");
    const receiveLab=el("label"),receiveCb=el("input");receiveCb.type="checkbox";receiveCb.checked=L._receive!==false;receiveCb.onchange=()=>{L._receive=receiveCb.checked;$("ok").checked=false;checks();};L._receiveCb=receiveCb;receiveLab.appendChild(receiveCb);receiveLab.appendChild(el("span","Patvirtinti šią eilutę"));tdRemove.appendChild(receiveLab);
    const skipLbl=el("label");
    skipLbl.style.cssText="display:flex;align-items:center;gap:4px;font-size:.76rem;white-space:nowrap;margin:0 0 4px;cursor:pointer;";
    const skipCb=el("input");
    skipCb.type="checkbox";
    skipCb.style.width="auto";
    skipCb.checked=isInvoiceLineSupplyExpense(L);
    skipCb.onchange=()=>{ L.skipStock=skipCb.checked; checks(); };
    L._skipCb=skipCb;
    skipLbl.appendChild(skipCb);
    skipLbl.appendChild(el("span","Nepajamuoti (tik į išlaidas)"));
    tdRemove.appendChild(skipLbl);
    const remove=el("button","Pašalinti","sec");remove.type="button";remove.onclick=()=>{draft.lines.splice(idx,1);renderReview();};tdRemove.appendChild(remove);tr.appendChild(tdRemove);
    tb.appendChild(tr);
  });
  checks();
}
function isInvoiceLineSupplyExpense(L){
  if(!L) return false;
  if(L.skipStock === true) return true;
  if(L.skipStock === false) return false;
  return typeof isSupplyKind === "function" && isSupplyKind(L.kind, L._manualFields?.pharmaGroup);
}
function invoiceRecordedRows(db,supplierId,supplierName,number){
  const invoiceNumber=key(number); if(!invoiceNumber) return [];
  const selected=loadSuppliers().find(s=>s.id===supplierId), invoiceCode=selected?supplierCodeKey(selected.company_code):"", invoiceSupplier=key(supplierName);
  const matches=(i)=>{
    if(!i||key(i.number)!==invoiceNumber)return false;
    const code=supplierCodeKey(i.supplier_code||"");
    if(invoiceCode&&code)return invoiceCode===code;
    if(supplierId&&i.supplier_id)return supplierId===i.supplier_id;
    return !invoiceSupplier||!key(i.supplier)||invoiceSupplier===key(i.supplier);
  };
  const movements=(db.movements||[]).filter(m=>m.type==="užpajamavimas"&&matches(m.invoice)).map(m=>({name:m.invoice_name||m.name,code:m.invoice_line?.code||db.batches?.[m.batch]?.code,serial:m.serial,expiry:m.expiry,invoice_qty:m.invoice_qty,invoice_unit:m.invoice_unit,invoice_unit_price:m.invoice_unit_price,line_net:m.line_net,id:m.id,identity:m.invoice_line}));
  const expenses=(db.supplyExpenses||[]).filter(e=>matches({number:e.invoice_number,supplier_id:e.supplier_id,supplier:e.supplier,supplier_code:e.supplier_code})).map(e=>({name:e.name,code:e.invoice_line?.code,serial:e.invoice_line?.serial,expiry:e.invoice_line?.expiry,invoice_qty:e.qty,invoice_unit:e.unit,invoice_unit_price:e.unit_price_net,line_net:e.total_net,id:e.id,identity:e.invoice_line}));
  return [...movements,...expenses];
}
function invoiceAlreadyRecorded(db,supplierId,supplierName,number){return invoiceRecordedRows(db,supplierId,supplierName,number).length>0;}
function invoiceLineIdentity(l){
  const val=v=>v==null||String(v).trim()===""?null:Number.isFinite(num(v))?num(v):null;
  return {code:key(l.code||""),name:nk(l.name||""),serial:key(l.serial||""),expiry:l.expiry||"",quantity:val(l.invoice_qty),unit:nk(l.invoice_unit||""),price:val(l.invoice_unit_price),net:val(l.line_net)};
}
function invoiceReconcileLines(lines,recorded){
  const old=recorded.map(r=>r.identity||invoiceLineIdentity(r));
  const sameProduct=(a,b)=>a.name&&b.name&&(a.name===b.name||a.code&&b.code&&a.code===b.code);
  const sameBatch=(a,b)=>!(a.serial&&b.serial&&a.serial!==b.serial)&&!(a.expiry&&b.expiry&&a.expiry!==b.expiry);
  const exact=(a,b)=>sameProduct(a,b)&&a.serial===b.serial&&a.expiry===b.expiry&&a.quantity!==null&&a.quantity===b.quantity&&a.unit&&a.unit===b.unit&&a.price===b.price&&a.net===b.net;
  const ids=lines.map(invoiceLineIdentity),used=new Set();
  return ids.map((a,i)=>{
    const matches=old.map((b,j)=>exact(a,b)?j:-1).filter(j=>j>=0&&!used.has(j));
    if(matches.length){used.add(matches[0]);return "recorded";}
    if(old.some(b=>sameProduct(a,b)&&sameBatch(a,b))||ids.slice(0,i).some(b=>exact(a,b)))return "ambiguous";
    return "new";
  });
}
function invoiceSelectedLines(d,db){
  const old=invoiceRecordedRows(db,d.supplier_id,d.supplier,d.number),states=invoiceReconcileLines(d.lines,old);
  return {old,states,selected:d.lines.filter((l,i)=>states[i]==="new"&&(old.length?l._receive===true:l._receive!==false))};
}
function checks(){
  const box=$("invchecks"); box.textContent=""; let blockers=0;
  let sum=0, mismatch=[], hasNarc=false, supplySkipCount=0; const reviewDb=loadM();
  const reconciliation=invoiceSelectedLines(draft,reviewDb);
  if(!reconciliation.selected.length){msg(box,"err","Nėra naujų pasirinktų eilučių.");blockers++;}
  if(!draft.lines.length){msg(box,"err","Pridėk bent vieną sąskaitos eilutę.");blockers++;}
  draft.lines.forEach((L,i)=>{
    const state=reconciliation.states[i];
    if(L._receiveCb){L._receiveCb.disabled=state!=="new";L._receiveCb.checked=reconciliation.selected.includes(L);}
    if(state!=="new"||!reconciliation.selected.includes(L)){
      L._tr.className=state==="ambiguous"?"warn":"";L._hint.textContent=state==="recorded"?"Jau užpajamuota – nebus pridėta":state==="ambiguous"?"Galimas dublikatas arba pakeistas kiekis – būtina atsekama korekcija":"Atidėta";
      if(state==="ambiguous"){blockers++;msg(box,"err",`${i+1}. Galimas dublikatas. Sutikrink su ankstesne sąskaita; neaiški eilutė nepajamuojama.`);}
      if(!isNaN(num(L.line_net)))sum+=num(L.line_net);
      return;
    }
    const skipAsSupply = isInvoiceLineSupplyExpense(L);
    if(L._skipCb) L._skipCb.checked = skipAsSupply;
    const p=num(L.invoice_unit_price), iq=num(L.invoice_qty), n=num(L.line_net); let cls="", hint=[];
    if(skipAsSupply){
      supplySkipCount++;
      if(!norm(L.name)){hint.push("pavadinimas");cls="bad";blockers++;}
      if((norm(String(L.invoice_unit_price??""))&&(!Number.isFinite(p)||p<0))||(norm(String(L.line_net??""))&&(!Number.isFinite(n)||n<0))){hint.push("neteisinga kaina arba suma");cls="bad";blockers++;}
      if(Number.isFinite(iq)&&Number.isFinite(p)&&Number.isFinite(n)&&Math.abs(iq*p-n)>0.020000001){mismatch.push(`${i+1}. ${L.name}`);cls="bad";blockers++;hint.push("sąskaitos kiekis × sąskaitos kaina ≠ suma");}
      if(!cls) hint.push("nepajamuojama — įrašoma tik į ūkio priemonių išlaidas");
      if(L._stockResult) L._stockResult.textContent = "Tik į išlaidas";
      if(!isNaN(n)) sum+=n;
      L._tr.className=cls; L._hint.textContent=hint.join("; ");
      return;
    }
    invoiceNormalizePackage(L);
     const q=num(L.qty);
     if(!norm(L.invoice_unit)||!["ml","g","vnt"].includes(L.unit)||!(num(L.pack_size)>0)||!(q>0)|| (L.unit==="vnt"&&(!Number.isInteger(q)||!Number.isInteger(num(L.pack_size))))){hint.push("patikslink sąskaitos ir sandėlio vienetus bei pakuotę");cls="bad";blockers++;}
    const unitIssue=invoiceStockUnitIssue(L);if(unitIssue){hint.push(unitIssue);cls="bad";blockers++;}
    const regIssue=invoiceRegIssue(L,reviewDb);if(regIssue){hint.push(regIssue);cls="bad";blockers++;}
    if(!(q>0)){hint.push("kiekis");cls="bad";blockers++;}
    if((norm(String(L.invoice_unit_price??""))&&(!Number.isFinite(p)||p<0))||(norm(String(L.line_net??""))&&(!Number.isFinite(n)||n<0))){hint.push("neteisinga kaina arba suma");cls="bad";blockers++;}
    if(!norm(L.name)){hint.push("pavadinimas");cls="bad";blockers++;}
    if(!L.kind){hint.push("patvirtink klasifikaciją per VMVT arba ranka");cls="bad";blockers++;}
    else if(STRICT_KINDS.has(L.kind)&&(!norm(L.serial)||!L.expiry)){hint.push("trūksta serijos ar galiojimo");cls="bad";blockers++;}
    if(L.kind==="narkotinis"){ hasNarc=true; hint.push("VMVT: atskiras narkotinių preparatų žurnalas (1 priedas)"); if(!cls)cls="warn"; }
    if(Number.isFinite(iq)&&Number.isFinite(p)&&Number.isFinite(n)&&Math.abs(iq*p-n)>0.020000001){mismatch.push(`${i+1}. ${L.name}`);cls="bad";blockers++;hint.push("sąskaitos kiekis × sąskaitos kaina ≠ suma");}
    if(L.expiry&&L.expiry<todayStr()){ hint.push("galiojimas pasibaigęs"); if(!cls)cls="warn"; }
    if(!isNaN(n)) sum+=n;
    L._tr.className=cls; L._hint.textContent=hint.join("; ");
  });
  sum=Math.round(sum*100)/100;
  const net=draft.totals&&draft.totals.net;
  if(net!==null&&net!==undefined&&net!==""&&!isNaN(+net)){
    if(Math.abs(sum-net)<=0.02) msg(box,"ok",`Eilučių suma be PVM (${sum.toFixed(2)}) sutampa su sąskaitos pabaiga (${(+net).toFixed(2)}).`);
    else if(sum<net && draft._partial===true) msg(box,"warn","Dalinis užpajamavimas: išsaugomos tik patikrintos eilutės.");
    else { msg(box,"err",`Eilučių suma be PVM yra ${sum.toFixed(2)}, o sąskaitos pabaigoje ${(+net).toFixed(2)}. Greičiausiai kažkas perskaityta neteisingai, ištaisyk eilutes. Jei sąskaita tikrai tokia (pvz., yra nuolaida), ištaisyk sumą viršuje.`); blockers++; }
  } else msg(box,"warn","Sąskaitos pabaigos sumos nepavyko perskaityti, bendros sumos palyginti negaliu.");
  if(supplySkipCount) msg(box,"ok",`Ūkio priemonių eilutės (${supplySkipCount}) į sandėlio likučius nebus pajamuojamos — jų suma bus sukaupta prie pasirinkto ūkio išlaidų („Ūkiai ir nustatymai“).`);
  if(mismatch.length) msg(box,"err","Neatitinka kiekis × kaina = suma: "+mismatch.join("; "));
  if(hasNarc) msg(box,"warn","Dėmesio: sąskaitoje yra narkotinis preparatas. Jam privaloma vesti visiškai atskirą Narkotinių vaistinių preparatų apskaitos žurnalą (sunumeruotą, antspauduotą ir patvirtintą parašu).");
  const d=loadM();
  if(!draft.supplier_id||!loadSuppliers().some(s=>s.id===draft.supplier_id)){
    msg(box,"err","Pasirink tiekėją iš katalogo arba sukurk jo kortelę iš sąskaitos.");
    blockers++;
  }
  if(!norm(draft.number)){
    msg(box,"err","Įrašyk sąskaitos numerį – be jo sąskaitos patvirtinti negalima.");
    blockers++;
  }else if(draft.supplier_id&&invoiceAlreadyRecorded(d,draft.supplier_id,draft.supplier,draft.number)){
    msg(box,"warn","Sąskaita jau registruota. Sutikrink naujas eilutes su originalu ir pažymėk, kurias pridėti; atpažinti dublikatai nebus įrašyti.");
  }
  if(!draft.received_at){ msg(box,"err","Nurodyk gavimo datą."); blockers++; }
  if(draft.paraiska_ids?.length&&(reconciliation.selected.length!==draft.lines.length||reconciliation.old.length)){msg(box,"err","Daliniam papildymui paraiškos susiejimą atlik atskirai, kad nepakeistume jau įrašytų kiekių.");blockers++;}
  draft._paraiskaMatch = null;
  if(window.vetParaiskos && Array.isArray(draft.paraiska_ids) && draft.paraiska_ids.length){
    const selected=(d.paraiskos||[]).filter(p=>draft.paraiska_ids.includes(p.id));
    const pRes=window.vetParaiskos.matchInvoiceWithParaiskos(draft,selected,d.catalog);
    draft._paraiskaMatch=pRes;
    for(const e of pRes.errors){ msg(box,"err",e); blockers++; }
    for(const w of pRes.warnings){ msg(box,"warn",w); }
    if(pRes.ok && pRes.matches.length) msg(box,"ok",`VVAIS paraiškų sutikrinimas OK: susieta eilučių – ${pRes.matches.length}.`);
  }
  draft._blockers=blockers; $("commit").disabled=invoiceCommitBusy||!($("ok").checked&&blockers===0);
  return blockers;
}
if($("invoice-add-row"))$("invoice-add-row").onclick=()=>{
  if(!draft)return;draft.lines.push({name:"",code:"",serial:"",expiry:"",invoice_qty:"",invoice_unit:"",invoice_unit_price:"",line_net:"",pack_size:"",pack_unit:"",stock_factor:"",kind:"",kind_src:"",invoice_original:null});renderReview();
};
$("ok").onchange = ()=>{ if(draft) checks(); };
$("cancel").onclick = ()=>{ draft=null; $("review").classList.add("hidden"); };
$("commit").onclick = async ()=>{
  if(invoiceCommitBusy||!draft||checks()) return;
  invoiceCommitBusy=true;$("commit").disabled=true;
  const committingDraft=draft;
  const commitSnapshot=()=>JSON.stringify([draft.owner,draft.supplier_id,draft.number,draft.invoice_date,draft.received_at,draft.totals,draft.paraiska_ids,draft.lines.map(l=>[invoiceLineIdentity(l),l._receive,l.kind,l.qty,l.unit,l.pack_size,l.pack_unit,l._registry?.row?.id,l._manualFields,l.skipStock,l._bioRegistry])]);
  const confirmedSnapshot=commitSnapshot();
  try{
  const invoiceFileId=`${key(draft.supplier_id)}:${key(draft.number)}:${draft.invoice_date||draft.received_at}`;
  let storedInvoiceFile=null;
  if(inv.file){
    try{const stored=await invoiceImageForStorage(inv.file);const cloud=await invoiceCloudPut(stored);await invoiceFilePut({id:invoiceFileId+":"+cloud.hash,name:stored.name,mime:stored.type,blob:stored,hash:cloud.hash,storedAt:new Date().toISOString()});storedInvoiceFile={id:invoiceFileId+":"+cloud.hash,name:stored.name,mime:stored.type,hash:cloud.hash};}
    catch(e){msg($("invchecks"),"err","Sąskaitos originalo nepavyko išsaugoti; sąskaita neužpajamuota.");return;}
  }
  const db=loadM(), now=new Date().toISOString(); let nb=0,mb=0,ns=0,supplySum=0; const touched=new Set();
  const owner = draft.owner || VET_OWNER;
  if(!norm(draft.number)){
    msg($("invchecks"),"err","Įrašyk sąskaitos numerį – be jo sąskaitos patvirtinti negalima.");
    return;
  }
  if(draft!==committingDraft||commitSnapshot()!==confirmedSnapshot||!$("ok").checked||checks()){msg($("invchecks"),"err","Peržiūra pasikeitė. Patvirtink dar kartą.");return;}
  const chosen=invoiceSelectedLines(draft,db);
  if(chosen.states.includes("ambiguous")||!chosen.selected.length)return;
  const chosenSet=new Set(chosen.selected);
  if(!Array.isArray(db.supplyExpenses)) db.supplyExpenses = [];
  const movementByLineIdx = new Map();
  for(let lineIdx=0; lineIdx<draft.lines.length; lineIdx++){
    const L = draft.lines[lineIdx];
    if(!chosenSet.has(L))continue;
    if(isInvoiceLineSupplyExpense(L)){
      const iq = num(L.invoice_qty), ip = num(L.invoice_unit_price), ln = num(L.line_net);
      const totalNet = Number.isFinite(ln) ? Math.round(ln * 100) / 100
        : (Number.isFinite(iq) && Number.isFinite(ip) ? Math.round(iq * ip * 100) / 100 : null);
      db.supplyExpenses.push({
        id: uid(),
        at: now,
        date: draft.invoice_date || draft.received_at || todayStr(),
        received_at: draft.received_at || "",
        owner,
        supplier: draft.supplier || "",
        supplier_id: draft.supplier_id || "",
        supplier_code: draft.supplier_code || "",
        invoice_number: draft.number || "",
        invoice_line:invoiceLineIdentity(L), invoice_file:storedInvoiceFile,
        name: norm(L.name),
        kind: L.kind || "priemonė",
        qty: Number.isFinite(iq) ? iq : (Number.isFinite(num(L.qty)) ? num(L.qty) : null),
        unit: norm(L.invoice_unit || L.unit || "vnt."),
        unit_price_net: Number.isFinite(ip) ? ip : null,
        total_net: totalNet,
        source: "sąskaita: " + (draft.fileName || "")
      });
      ns++;
      if(Number.isFinite(totalNet)) supplySum += totalNet;
      continue;
    }
    const target=L._registry?invoiceRegTarget(db,L._registry.row,L):{key:nk(L.name)};
    if(target.error){msg($("invchecks"),"err",target.error);return;}
    const mk=target.key,q=num(L.qty),pkSignature=[String(L.pack_size||""),norm(L.pack_unit).toLowerCase(),norm(L.unit).toLowerCase()].join("|"),baseBk=[owner,mk,key(L.serial),L.expiry||""].join("|");
    const individual=L.unit==="vnt",accountingProduct=invoiceNarcProduct(L);
    const accountingSuffix=accountingProduct?"|accounting|"+encodeURIComponent(JSON.stringify(accountingProduct)):"";
    let bk=baseBk+"|pack|"+pkSignature+(individual?"|individual":"")+accountingSuffix;
    let b=db.batches[bk];
    if(!individual&&!b&&!accountingProduct){ const legacy=db.batches[baseBk]; if(legacy&&String(legacy.pack_size||"")===String(L.pack_size||"")&&norm(legacy.pack_unit).toLowerCase()===norm(L.pack_unit).toLowerCase()&&norm(legacy.unit).toLowerCase()===norm(L.unit).toLowerCase()){bk=baseBk;b=legacy;} }
    if(b && L.manufacture_date && b.manufacture_date && b.manufacture_date!==L.manufacture_date){
      bk=bk+"|"+L.manufacture_date;
      b=db.batches[bk];
    }
    touched.add(mk);
    const existingCard=db.catalog[mk]||{};
    const derivedCl = typeof deriveClassification === "function" ? deriveClassification(L.kind, existingCard) : null;
    const manualPatch = L._regManual && L._manualFields ? {
      pharmaGroup: L._manualFields.pharmaGroup,
      prescriptionStatus: L._manualFields.prescriptionStatus || "",
      controlFlags: typeof normalizeControlFlags === "function" ? normalizeControlFlags(L._manualFields.controlFlags) : (L._manualFields.controlFlags || {narkotinis:null,psichotropinis:null,tik_vet:null}),
      rxStatus: L._manualFields.rxStatus
    } : {};
    db.catalog[mk]={
      ...existingCard,
      name:existingCard.name||(L._registry?L._registry.row.name:L.name),kind:L.kind,pack_size:existingCard.pack_size??L.pack_size,pack_unit:existingCard.pack_unit||L.pack_unit,code:existingCard.code||L.code,
      pharmaGroup: existingCard.pharmaGroup || (derivedCl ? derivedCl.pharmaGroup : ""),
      prescriptionStatus: existingCard.prescriptionStatus || (derivedCl ? derivedCl.prescriptionStatus : ""),
      controlFlags: existingCard.controlFlags
        ? (typeof normalizeControlFlags === "function" ? normalizeControlFlags(existingCard.controlFlags) : existingCard.controlFlags)
        : (derivedCl && typeof normalizeControlFlags === "function" ? normalizeControlFlags(derivedCl.controlFlags) : {narkotinis:null,psichotropinis:null,tik_vet:null}),
      rxStatus: existingCard.rxStatus || (derivedCl ? derivedCl.rxStatus : ""),
      atcvet: existingCard.atcvet || (derivedCl ? derivedCl.atcvet : ""),
      withdrawalRules:Array.isArray(existingCard.withdrawalRules)?existingCard.withdrawalRules:[],
      ...manualPatch,
      ...invoiceRegistryCard(existingCard,L),
      ...(L._bioRegistry?{biocideRegistry:L._bioRegistry}:{}),
      updated_at:existingCard.updated_at||now
    };
    if(b){ if(!b.manufacture_date&&L.manufacture_date)b.manufacture_date=L.manufacture_date; b.qty_left=Math.round((b.qty_left+q)*1000)/1000; b.qty_received=Math.round((b.qty_received+q)*1000)/1000; mb++; }
    else{ db.batches[bk]=b={id:bk,owner,med_key:mk,...(accountingProduct?{accountingProduct}:{}),name:db.catalog[mk].name,code:L.code,kind:L.kind,serial:norm(L.serial),manufacture_date:L.manufacture_date||"",expiry:L.expiry||"",unit:L.unit,pack_size:L.pack_size,pack_unit:L.pack_unit,stock_pack_mode:individual?"individual":"measured",container_size:L.container_size||null,container_unit:L.container_unit||"",qty_received:q,qty_left:q,created_at:now}; nb++; }
    const mvObj = {id:uid(),at:now,type:"užpajamavimas",owner,received_at:draft.received_at,batch:bk,med_key:mk,...(accountingProduct?{accountingProduct}:{}),name:db.catalog[mk].name,invoice_name:L.name,kind:L.kind,serial:norm(L.serial),manufacture_date:L.manufacture_date||"",expiry:L.expiry||"",qty:q,unit:L.unit,
      unit_price:Number.isFinite(num(L.unit_price))?num(L.unit_price):null,line_net:Number.isFinite(num(L.line_net))?num(L.line_net):null,
       invoice_line:invoiceLineIdentity(L),invoice_original:L.invoice_original,invoice_qty:num(L.invoice_qty),invoice_unit:L.invoice_unit,invoice_unit_price:Number.isFinite(num(L.invoice_unit_price))?num(L.invoice_unit_price):null,stock_factor:num(L.stock_factor),container_size:L.container_size||null,container_unit:L.container_unit||"",invoice:{supplier:draft.supplier,supplier_id:draft.supplier_id,supplier_code:draft.supplier_code,number:draft.number,date:draft.invoice_date,file:storedInvoiceFile},source:"sąskaita: "+draft.fileName};
    db.movements.push(mvObj);
    movementByLineIdx.set(lineIdx, mvObj);
  }
  if(window.vetParaiskos && Array.isArray(draft.paraiska_ids) && draft.paraiska_ids.length){
    const selected=(db.paraiskos||[]).filter(p=>draft.paraiska_ids.includes(p.id));
    const pRes=window.vetParaiskos.matchInvoiceWithParaiskos(draft,selected,db.catalog);
    if(!pRes.ok){ msg($("invchecks"),"err",pRes.errors[0]||"Paraiškos sutikrinimo klaida."); return; }
    try{
      window.vetParaiskos.applyParaiskaInvoiceLinks(db,{supplier_id:draft.supplier_id,supplier:draft.supplier,number:draft.number,date:draft.invoice_date},pRes.matches);
      for(const m of pRes.matches){
        const mv=movementByLineIdx.get(m.invoice_line_index);
        if(mv){
          if(!Array.isArray(mv.paraiska_numbers)) mv.paraiska_numbers=[];
          if(!mv.paraiska_numbers.includes(m.paraiska_number)) mv.paraiska_numbers.push(m.paraiska_number);
        }
      }
    }catch(e){ msg($("invchecks"),"err",e.message||"Nepavyko susieti su VVAIS paraiška."); return; }
  }
  try{ persist(STORE_M,db); }catch(e){ msg($("invmsgs"),"err","Nepavyko išsaugoti: "+e.message); return; }
  const stockedCount = nb + mb;
  const remaining=draft.lines.some((l,i)=>chosen.states[i]==="new"&&!chosenSet.has(l));
  for(const l of chosen.selected)l._receive=false;
  if(!remaining){draft=null; $("review").classList.add("hidden");}else{$("ok").checked=false;checks();}
  const parts = [];
  if(stockedCount) parts.push(`užpajamuota į likučius: ${stockedCount} (naujos partijos ${nb}, papildytos ${mb})`);
  if(ns) parts.push(`ūkio priemonių išlaidos (nepajamuota): ${ns} įr. (${(Math.round(supplySum * 100) / 100).toFixed(2)} € be PVM)`);
  msg($("invmsgs"),"ok",`Išsaugota ūkiui „${ownerLabel(owner)}“: ${parts.join("; ")}.`); renderM();renderBio();
  if(typeof renderFarmsTable==="function") renderFarmsTable();
  const receiptRows = Array.from(movementByLineIdx.values());
  if (receiptRows.length && !receiptRows.some(movement => movement.paraiska_numbers?.length)) {
    msg($("invmsgs"), "warn", "Sąskaita užpajamuota. Jei jai taikoma VVAIS paraiška, patikrink susiejimą. Užpajamavimo žurnale ji pažymėta „Paraiška nesusieta“.");
  }
  if(typeof renderParaiskos==="function") renderParaiskos();
  const emaPending=[...touched].filter(k=>db.catalog[k]?.registryId&&(typeof prepEligible!=="function"||prepEligible(db,k))&&(!db.catalog[k].leafletPdf||db.catalog[k].registryReview?.pending));
  if(emaPending.length&&typeof renderMedicineCards==="function"){
    const button=el("button","Papildyti EMA PDF ("+emaPending.length+")","sec");button.type="button";
    button.onclick=()=>window.vetEmaReview?.start(emaPending);
    $("invmsgs").appendChild(button);
  }
  if(typeof prepMissing==="function"&&prepMissing(db).length){
    const button=el("button","Papildyti trūkstamus vaistų aprašus","sec");button.type="button";
    button.onclick=()=>{
      if($("medicine-card-details"))$("medicine-card-details").open=true;
      $("prep-details").open=true;
      $("medicine-card-section").scrollIntoView({block:"start"});
      $("prep-next").click();
    };
    $("invmsgs").appendChild(button);
  }
  }finally{invoiceCommitBusy=false;if(draft)checks();}
};





