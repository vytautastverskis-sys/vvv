"use strict";
/* Large public documents never enter localStorage or the accounting sync queue. */
function prepDocumentDB(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open("vet-preparation-documents-v1",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("documents",{keyPath:"key"});
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
async function prepDocumentGet(key){
  const db=await prepDocumentDB();
  try{return await new Promise((resolve,reject)=>{const r=db.transaction("documents").objectStore("documents").get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{db.close();}
}
async function prepDocumentPut(entry){
  const db=await prepDocumentDB();
  try{await new Promise((resolve,reject)=>{const tx=db.transaction("documents","readwrite");tx.objectStore("documents").put(entry);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}
}
function prepDocumentSections(text){
  // Keep the entire raw extraction, including text outside detectable headings.
  const sections=[];let current={heading:"Tekstas prieš pirmą atpažintą skyrių",text:""};
  for(const line of text.split("\n")){
    if(/^\s*(?:\d{1,2}(?:\.\d{1,2})*\.?)\s+\p{Lu}[\p{L}\s,()/–-]{4,150}$/u.test(line)){
      if(current.text.trim())sections.push(current);
      current={heading:line.trim(),text:""};
    }else current.text+=(current.text?"\n":"")+line;
  }
  if(current.text.trim()||sections.length)sections.push(current);
  return sections;
}
async function prepExtractPdf(blob){
  // Loaded only on demand; saving/viewing the PDF does not depend on this CDN.
  const pdfjs=await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc="https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";
  const pdf=await pdfjs.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false}).promise;
  try{
    if(pdf.numPages>250)throw Error("Per daug puslapių automatiniam nuskaitymui");
    const pages=[];
    for(let i=1;i<=pdf.numPages;i++){
      const page=await pdf.getPage(i),content=await page.getTextContent();
      const lines=[];let line="",prevY=null;
      for(const item of content.items){if(typeof item.str!=="string")continue;
        const y=item.transform?.[5];
        if(prevY!==null&&Math.abs(y-prevY)>2&&line){lines.push(line);line="";}
        line+=(line?" ":"")+item.str;prevY=y;
        if(item.hasEOL){lines.push(line);line="";prevY=null;}
      }
      if(line)lines.push(line);pages.push(lines.join("\n"));page.cleanup();
    }
    return pages.join("\n\n");
  }finally{await pdf.destroy();}
}
function prepDocumentKey(record,doc){return String(record.id)+":"+doc.id+":"+String(doc.date||"")+":"+String(doc.name||"");}
async function prepCacheDocument(record,doc,blob,source){
  if(!(blob instanceof Blob)||blob.size<5||blob.size>25*1024*1024||await blob.slice(0,5).text()!=="%PDF-")throw Error("Netinkamas PDF arba per didelis failas");
  const key=prepDocumentKey(record,doc), hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
  const old=await prepDocumentGet(key);
  const entry={key,recordId:String(record.id),docId:doc.id,date:doc.date||"",name:doc.name||"",hash,source,storedAt:new Date().toISOString(),blob:new Blob([blob],{type:"application/pdf"}),text:"",sections:[],textStatus:"Reikia nuskaityti"};
  if(old&&old.hash===hash&&old.text){entry.text=old.text;entry.sections=old.sections;entry.textStatus=old.textStatus;}
  if(old&&old.hash!==hash)await prepDocumentPut({...old,key:key+":"+old.hash});
  await prepDocumentPut(entry);
  if(old&&old.hash!==hash&&source==="registry"&&typeof prepInvalidateDocumentVersion==="function")prepInvalidateDocumentVersion(record,doc,hash);
  return entry;
}
async function prepAutoDownload(record){
  // Lithuanian documents only; all language records still remain available in the card.
  const docs=(record.documents||[]).filter(doc=>/^(lt|lit|lietuvių|lietuvių kalba)$/i.test(String(doc.lang||"").trim()));
  let saved=0,failed=0;
  for(const doc of docs){
    if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(doc.id||""))continue;
    try{
      const cached=await prepDocumentGet(prepDocumentKey(record,doc));
      if(cached?.source==="registry"){saved++;continue;}
      const blob=await prepFetch("document",{id:record.id,doc:doc.id});
      const entry=await prepCacheDocument(record,doc,blob,"registry");saved++;
      try{entry.text=await prepExtractPdf(entry.blob);entry.sections=prepDocumentSections(entry.text);entry.textStatus=entry.text.trim()?"Automatiškai išgautas tekstas – tikrinti originalų dokumentą.":"Teksto nerasta (galimas nuskaitytas vaizdas).";await prepDocumentPut(entry);}catch{}
    }catch{failed++;}
  }
  return {saved,failed};
}
function prepDocumentViewer(container,entry){
  const open=el("button","Atidaryti išsaugotą PDF","sec");open.type="button";
  open.onclick=()=>{const url=URL.createObjectURL(entry.blob);const a=el("a");a.href=url;a.download=entry.name||"preparato-aprasas.pdf";a.target="_blank";a.rel="noopener noreferrer";a.click();setTimeout(()=>URL.revokeObjectURL(url),120000);};
  container.appendChild(open);
  const scan=el("button",entry.text?"Nuskaityti tekstą iš naujo":"Nuskaityti PDF tekstą","sec");scan.type="button";
  const output=el("div");container.appendChild(scan);container.appendChild(output);
  const show=()=>{
    output.textContent="";output.appendChild(el("p",entry.textStatus,"mut"));
    if(!entry.text)return;
    const q=el("input");q.type="search";q.placeholder="Ieškoti išsaugotame tekste";output.appendChild(q);
    const list=el("div");output.appendChild(list);
    const render=()=>{list.textContent="";for(const s of entry.sections){if(q.value&&!((s.heading+" "+s.text).toLowerCase().includes(q.value.toLowerCase())))continue;
      const d=el("details"),h=el("summary",s.heading),p=el("p",s.text);p.style.whiteSpace="pre-wrap";d.appendChild(h);d.appendChild(p);list.appendChild(d);}
    };q.oninput=render;render();
    const raw=el("details");raw.appendChild(el("summary","Visas iš PDF išgautas tekstas"));const p=el("p",entry.text);p.style.whiteSpace="pre-wrap";raw.appendChild(p);output.appendChild(raw);
  };
  scan.onclick=async()=>{scan.disabled=true;output.textContent="Nuskaitoma…";try{entry.text=await prepExtractPdf(entry.blob);entry.sections=prepDocumentSections(entry.text);entry.textStatus=entry.text.trim()?"Automatiškai išgautas tekstas – tikrinti originalų dokumentą.":"Teksto nerasta (galimas nuskaitytas vaizdas).";await prepDocumentPut(entry);show();}catch(e){output.textContent="Teksto nuskaityti nepavyko; originalus PDF išsaugotas.";}finally{scan.disabled=false;}};
  show();
}
function prepRenderDocumentControls(container,record,doc){
  if(typeof indexedDB==="undefined")return;
  const box=el("div");container.appendChild(box);
  const draw=async()=>{
    box.textContent="";const entry=await prepDocumentGet(prepDocumentKey(record,doc));
    if(entry){box.appendChild(el("p","PDF išsaugotas šiame įrenginyje • "+entry.storedAt.slice(0,10),"mut"));prepDocumentViewer(box,entry);}
    else box.appendChild(el("p","PDF šiame įrenginyje dar nėra.","mut"));
    const b=el("button",entry?"Patikrinti ir atsisiųsti iš naujo":"Atsisiųsti PDF į įrenginį","sec");b.type="button";box.appendChild(b);
    const status=el("p","","mut");box.appendChild(status);
    b.onclick=async()=>{b.disabled=true;status.textContent="Atsiunčiama…";try{const blob=await prepFetch("document",{id:record.id,doc:doc.id});await prepCacheDocument(record,doc,blob,"registry");await draw();}catch(e){status.textContent="Tiesioginis PDF atsisiuntimas nepavyko. Galima atidaryti oficialią nuorodą ir įkelti išsaugotą PDF ranka.";}finally{b.disabled=false;}};
    const upload=el("input");upload.type="file";upload.accept="application/pdf,.pdf";upload.setAttribute("aria-label","Įkelti iš oficialaus registro atsisiųstą PDF");box.appendChild(upload);
    upload.onchange=async()=>{const file=upload.files?.[0];if(!file)return;if(!confirm("Patvirtini, kad šis PDF yra būtent pasirinkto preparato oficialus dokumentas?"))return;try{await prepCacheDocument(record,doc,file,"manual");await draw();}catch(e){status.textContent=e.message;}};
  };draw().catch(()=>{box.textContent="Vietinė dokumentų saugykla neprieinama.";});
}
