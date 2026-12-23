"use strict";
/* Public reference catalogue. Separate IndexedDB; never touches accounting,
   user-specific data, cloud backups or localStorage. Loaded only on demand. */
(function(root){
  const SOURCE="https://data.gov.lt/datasets/5343/";
  const FIELDS=["rowId","revision","id","name","code","status","form","legal","packIds","packs","packQuantities","packUnits"];
  const UUID=/^[a-f0-9-]{36}$/i;
  const MAX_ROWS=10000,MAX_BYTES=8*1024*1024,PAGE_SIZE=500;
  const fold=s=>String(s??"").normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("lt");
  const compact=s=>fold(s).replace(/[^\p{L}\p{N}]+/gu,"");
  function safeRow(row){
    if(!row||!FIELDS.every(k=>typeof row[k]==="string"&&row[k].length<=32768)||!UUID.test(row.rowId)||!UUID.test(row.revision)||!/^\d{6,15}$/.test(row.id)||!row.name.trim()||!row.code.trim())throw Error("Netinkamas katalogo įrašas");
    return Object.fromEntries(FIELDS.map(k=>[k,row[k]]));
  }
  async function collect(invoke,progress=()=>{}){
    const records=[],seen=new Set();let bytes=0;
    for(let page=1;page<=20;page++){
      const part=await invoke({type:"catalog-page",page});
      if(!part||part.version!==1||part.source!==SOURCE||part.license!=="CC BY 4.0"||part.page!==page||!Array.isArray(part.data)||part.data.length>PAGE_SIZE||typeof part.next!=="boolean"||part.next!==(part.data.length===PAGE_SIZE))throw Error("Netinkamas katalogo atsakymas");
      for(const row of part.data){
        const clean=safeRow(row);
        if(seen.has(clean.rowId))throw Error("Katalogo puslapiai kartojasi");
        seen.add(clean.rowId);records.push(clean);
        bytes+=new TextEncoder().encode(JSON.stringify(clean)).length+1;
        if(bytes>MAX_BYTES||records.length>MAX_ROWS)throw Error("Katalogas per didelis");
      }
      progress(records.length);
      if(!part.next){
        if(!records.length)throw Error("Tuščias katalogas");
        return {version:1,source:SOURCE,license:"CC BY 4.0",fetchedAt:new Date().toISOString(),records};
      }
    }
    throw Error("Neatsiųsti visi katalogo puslapiai");
  }
  function search(records,query,limit=20){
    const q=fold(query).trim().replace(/\*+$/,"").trim(),key=compact(q);
    if(key.length<2||q.length>180)return {total:0,data:[]};
    const words=q.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const reg=/^(lt|eu)\s*\//i.test(q);
    const found=[];
    for(const row of records){
      const name=fold(row.name),code=compact(row.code),packs=compact(row.packIds);
      const exact=compact(name)===key||code===key;
      if(exact || (reg?code.includes(key)||packs.includes(key):words.every(w=>name.includes(w))||code.includes(key)||packs.includes(key)))
        found.push({row,score:exact?0:name.startsWith(q)?1:2});
    }
    found.sort((a,b)=>a.score-b.score||a.row.name.localeCompare(b.row.name,"lt"));
    return {total:found.length,data:found.slice(0,Math.min(100,Math.max(1,limit))).map(x=>x.row)};
  }
  async function database(){
    return new Promise((resolve,reject)=>{
      const req=root.indexedDB.open("vet_public_registry_catalog_v1",1);
      req.onupgradeneeded=()=>req.result.createObjectStore("catalog");
      req.onerror=()=>reject(Error("Vietinė katalogo saugykla neprieinama"));
      req.onblocked=()=>reject(Error("Uždaryk kitus programos skirtukus"));
      req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};
    });
  }
  async function transaction(mode,work){
    const db=await database();
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction("catalog",mode),req=work(tx.objectStore("catalog"));
      tx.oncomplete=()=>resolve(req.result);
      tx.onerror=tx.onabort=()=>reject(Error("Nepavyko pasiekti vietinės katalogo saugyklos"));
    });}finally{db.close();}
  }
  const read=()=>transaction("readonly",s=>s.get("current"));
  // Commit only a fully downloaded, validated snapshot, in one transaction.
  const write=snapshot=>transaction("readwrite",s=>s.put(snapshot,"current"));
  let refreshing=null;
  function refresh(invoke,progress){
    if(refreshing)return refreshing;
    refreshing=(async()=>{
      const snapshot=await collect(invoke,progress);
      const old=await read();
      if(old?.records?.length&&snapshot.records.length<old.records.length*0.75)throw Error("Katalogas netikėtai sumažėjo; ankstesnis išsaugotas");
      await write(snapshot);
      return {count:snapshot.records.length,fetchedAt:snapshot.fetchedAt};
    })().finally(()=>{refreshing=null;});
    return refreshing;
  }
  async function lookup(query,limit){
    const snapshot=await read();
    if(!snapshot?.records)return null;
    return {...search(snapshot.records,query,limit),fetchedAt:snapshot.fetchedAt};
  }
  root.vetRegistryCatalog=Object.freeze({lookup,refresh,collect,search});
  const doc=root.document;
  if(!doc)return;
  const byId=id=>doc.getElementById(id);
  const details=byId("registry-catalog-details"),button=byId("registry-catalog-refresh"),form=byId("registry-catalog-form"),status=byId("registry-catalog-status"),results=byId("registry-catalog-results");
  if(!details||!button||!form||!status||!results)return;
  const note=s=>status.textContent=s;
  function showInfo(s){
    note(s?.records?.length?s.records.length+" įrašų · atnaujinta "+new Date(s.fetchedAt).toLocaleString("lt-LT"):"Katalogas dar neatsiųstas.");
  }
  details.addEventListener("toggle",async()=>{
    if(!details.open){results.textContent="";return;}
    if(button.disabled)return;
    try{showInfo(await read());}catch{note("Vietinė katalogo saugykla neprieinama.");}
  });
  button.onclick=async()=>{
    if(button.disabled)return;
    if(!root.navigator.onLine){note("Nėra interneto. Anksčiau atsiųstame kataloge gali ieškoti.");return;}
    button.disabled=true;note("Atsiunčiamas katalogas…");
    try{
      const meta=await refresh(body=>prepOpenInvoke(body),n=>note("Atsiųsta "+n+" įrašų…"));
      note(meta.count+" įrašų · atnaujinta "+new Date(meta.fetchedAt).toLocaleString("lt-LT"));
      results.textContent="";
    }catch{note("Katalogo atnaujinti nepavyko. Ankstesnė kopija, jei buvo, palikta. Patikrink internetą ir prisijungimą.");}
    finally{button.disabled=false;}
  };
  let request=0;
  form.onsubmit=async ev=>{
    ev.preventDefault();const token=++request;results.textContent="";
    const q=byId("registry-catalog-query").value;
    if(compact(q).length<2){results.textContent="Įrašyk bent 2 raides arba skaitmenis.";return;}
    try{
      const found=await lookup(q);
      if(token!==request||!details.open)return;
      if(!found){results.textContent="Pirmą kartą atsisiųsk katalogą turėdamas internetą.";return;}
      const p=doc.createElement("p");p.textContent="Rasta: "+found.total+(found.total>found.data.length?" (rodomi pirmi "+found.data.length+")":"");results.appendChild(p);
      for(const row of found.data){
        const item=doc.createElement("p");
        item.textContent=[row.name,row.code,row.form,row.legal,row.status,row.packs,row.packIds].filter(Boolean).join(" • ");
        results.appendChild(item);
      }
    }catch{if(token===request)results.textContent="Katalogo perskaityti nepavyko.";}
  };
})(globalThis);
