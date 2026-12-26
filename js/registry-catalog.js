"use strict";
/* Public reference catalogue. Separate IndexedDB; never touches accounting,
   user-specific data, cloud backups or localStorage. Refreshes at most daily in foreground. */
(function(root){
  const SOURCE="https://data.gov.lt/datasets/5343/";
  const PUBLIC_JSON_URL="https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/Medikamentas/:format/json";
  const BUNDLED_URL="data/vmvt-catalog-2026-12-24.json.gz";
  const BUNDLED_DATE="2026-12-24";
  const BUNDLED_HASH="caed479757e11877caf78965259e866c73a1248c2a11de169c193aecd054c092";
  const RAW_TYPE="datasets/gov/vmvt/medikamentai/Medikamentas";
  const RAW_FIELDS={rowId:"_id",revision:"_revision",id:"med_id",name:"medikamento_pavadinimas",code:"med_registracijos_numeris",status:"registracijos_statusas",form:"vaisto_forma",legal:"vaisto_klasifikacija",packIds:"pakuociu_id",packs:"pakuociu_pavadinimai",packQuantities:"pakuociu_kiekiai",packUnits:"pakuociu_vienetai",atcvet:"atcvet_kodas",ingredients:"veiklioji_medziaga",species:"gyvunu_rusys",indications:"indikacijos",routes:"naudojimo_budas",withdrawalText:"islauka",registrationDate:"med_registracijos_data",holder:"med_registruotojas",country:"med_reg_salis",countryCode:"med_reg_salies_kodas"};
  const SOURCE_FIELDS=Object.keys(RAW_FIELDS);
  const FIELDS=["rowId","revision","id","name","code","status","form","legal","packIds","packs","packQuantities","packUnits"];
  const OPTIONAL_FIELDS=SOURCE_FIELDS.filter(k=>!FIELDS.includes(k));
  const UUID=/^[a-f0-9-]{36}$/i;
  const MAX_ROWS=10000,MAX_BYTES=8*1024*1024,PAGE_SIZE=500;
  const DAY=24*60*60*1000, RETRY=60*60*1000;
  const fold=s=>String(s??"").normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("lt");
  const compact=s=>fold(s).replace(/[^\p{L}\p{N}]+/gu,"");
  function safeRow(row){
    if(!row||!FIELDS.every(k=>typeof row[k]==="string"&&row[k].length<=32768)||!UUID.test(row.rowId)||!UUID.test(row.revision)||!/^\d{6,15}$/.test(row.id)||!row.name.trim())throw Error("Netinkamas katalogo įrašas");
    const out=Object.fromEntries(FIELDS.map(k=>[k,row[k]]));
    for(const k of OPTIONAL_FIELDS){
      if(row[k]!==undefined){
        if(typeof row[k]!=="string"||row[k].length>32768)throw Error("Netinkamas katalogo įrašas");
        out[k]=row[k];
      }
    }
    return out;
  }
  async function collect(invoke,progress=()=>{}){
    const records=[],seen=new Set(),ids=new Set();let bytes=0;
    for(let page=1;page<=20;page++){
      const part=await invoke({type:"catalog-page",page});
      if(!part||part.version!==1||part.source!==SOURCE||part.license!=="CC BY 4.0"||part.page!==page||!Array.isArray(part.data)||part.data.length>PAGE_SIZE||typeof part.next!=="boolean"||part.next!==(part.data.length===PAGE_SIZE))throw Error("Netinkamas katalogo atsakymas");
      for(const row of part.data){
        const clean=safeRow(row);
        if(seen.has(clean.rowId)||ids.has(clean.id))throw Error("Katalogo puslapiai kartojasi");
        seen.add(clean.rowId);ids.add(clean.id);records.push(clean);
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
      const name=fold(row.name),cname=compact(name),code=compact(row.code),packs=compact(row.packIds);
      const exact=cname===key||code===key||row.id===key;
      if(exact || (reg?code.includes(key)||packs.includes(key):words.every(w=>name.includes(w))||cname.includes(key)||code.includes(key)||packs.includes(key)||row.id.includes(key)))
        found.push({row,score:exact?0:name.startsWith(q)?1:2});
    }
    found.sort((a,b)=>a.score-b.score||a.row.name.localeCompare(b.row.name,"lt"));
    return {total:found.length,data:found.slice(0,Math.min(100,Math.max(1,limit))).map(x=>x.row)};
  }
  // Import the original public JSON export, not inferred medicine rules.
  // Empty fields remain unknown; the source does not link withdrawal tissue to duration.
  function parsePublicJson(text){
    if(typeof text!=="string"||new TextEncoder().encode(text).length>MAX_BYTES)throw Error("Katalogas per didelis");
    let payload;
    try{payload=JSON.parse(text);}catch{throw Error("Netinkamas JSON failas");}
    if(!Array.isArray(payload?._data)||payload._data.length<1000||payload._data.length>MAX_ROWS)throw Error("Netinkamas arba nepilnas viešo katalogo failas");
    const rows=[],ids=new Set(),rowIds=new Set();
    for(const raw of payload._data){
      if(!raw||raw._type!==RAW_TYPE||!SOURCE_FIELDS.every(k=>Object.hasOwn(raw,RAW_FIELDS[k])))throw Error("Netinkama katalogo eilutė");
      const row={};
      for(const field of SOURCE_FIELDS){
        const value=raw[RAW_FIELDS[field]];
        if(value!==null&&typeof value!=="string"&&typeof value!=="number")throw Error("Netinkama katalogo reikšmė");
        row[field]=value==null?"":String(value);
        if(row[field].length>32768)throw Error("Katalogo laukelis per didelis");
      }
      safeRow(row);
      if(ids.has(row.id)||rowIds.has(row.rowId))throw Error("Kataloge pasikartojantis vaisto ID");
      ids.add(row.id);rowIds.add(row.rowId);rows.push(row);
    }
    return {version:2,source:SOURCE,license:"CC BY 4.0",fetchedAt:new Date().toISOString(),records:rows};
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
  // Initial public snapshot only: atomic add, never put/replace a catalogue
  // that already exists, including an import from another tab during download.
  let seedPending=null;
  function ensureBundled(fetchFn=root.fetch?.bind(root)){
    if(seedPending)return seedPending;
    seedPending=(async()=>{
      const saved=await read();
      if(saved!=null)return saved;
      if(typeof fetchFn!=="function"||typeof root.DecompressionStream!=="function"||!root.crypto?.subtle)return null;
      const ctrl=typeof root.AbortController==="function"?new root.AbortController():null;
      const timer=ctrl&&root.setTimeout?.(()=>ctrl.abort(),20000);
      try{
        const res=await fetchFn(BUNDLED_URL,ctrl?{signal:ctrl.signal}:{});
        if(!res?.ok||!res.body)throw Error("Pradinė katalogo kopija nepasiekiama");
        const reader=res.body.pipeThrough(new root.DecompressionStream("gzip")).getReader();
        const chunks=[];let total=0;
        try{
          while(true){
            const {done,value}=await reader.read();
            if(done)break;
            total+=value.length;
            if(total>MAX_BYTES){await reader.cancel();throw Error("Katalogas per didelis");}
            chunks.push(value);
          }
        }finally{reader.releaseLock();}
        if(total!==3518151)throw Error("Nepilna pradinė kopija");
        const bytes=new Uint8Array(total);let offset=0;
        for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
        const digest=Array.from(new Uint8Array(await root.crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("");
        if(digest!==BUNDLED_HASH)throw Error("Pradinės kopijos kontrolinė suma nesutampa");
        const snapshot=parsePublicJson(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
        if(snapshot.records.length!==2361)throw Error("Nepilna pradinė kopija");
        snapshot.fetchedAt=BUNDLED_DATE+"T00:00:00+02:00";
        snapshot.catalogDate=BUNDLED_DATE;snapshot.origin="bundled";
        try{await transaction("readwrite",s=>s.add(snapshot,"current"));}
        catch(err){const current=await read();if(current!=null)return current;throw err;}
        return snapshot;
      }finally{if(timer)root.clearTimeout?.(timer);}
    })().finally(()=>{seedPending=null;});
    return seedPending;
  }
  async function readOrSeed(){
    const saved=await read();
    if(saved!=null)return saved;
    try{return await ensureBundled();}catch{return null;}
  }
  let refreshing=null;
  async function storeSnapshot(snapshot){
    const old=await read();
    if(old?.records?.length&&snapshot.records.length<old.records.length*0.75)throw Error("Katalogas netikėtai sumažėjo; ankstesnis išsaugotas");
    await write(snapshot);
    return {count:snapshot.records.length,fetchedAt:snapshot.fetchedAt,missingCode:snapshot.records.filter(row=>!row.code.trim()).length};
  }
  function importFile(file){
    if(refreshing)return refreshing;
    refreshing=(async()=>{
      if(!file||!Number.isFinite(file.size)||file.size<=0||file.size>MAX_BYTES)throw Error("Leidžiamas JSON failas iki 8 MB");
      return storeSnapshot(parsePublicJson(await file.text()));
    })().finally(()=>{refreshing=null;});
    return refreshing;
  }
  function refresh(invoke,progress){
    if(refreshing)return refreshing;
    refreshing=(async()=>{
      const snapshot=await collect(invoke,progress);
      return storeSnapshot(snapshot);
    })().finally(()=>{refreshing=null;});
    return refreshing;
  }
  function refreshOnline({fetchFn,invokeFn,progress}={}){
    if(refreshing)return refreshing;
    refreshing=(async()=>{
      let directSnapshot=null,lastErr=null;
      if(typeof fetchFn==="function"){
        const ctrl=typeof root.AbortController==="function"?new root.AbortController():null;
        const timer=ctrl&&typeof root.setTimeout==="function"?root.setTimeout(()=>ctrl.abort(),25000):null;
        try{
          const opts=ctrl?{signal:ctrl.signal,headers:{Accept:"application/json"}}:{headers:{Accept:"application/json"}};
          const res=await fetchFn(PUBLIC_JSON_URL,opts);
          if(!res||!res.ok)throw Error("Serverio klaida ("+(res?.status||0)+")");
          directSnapshot=parsePublicJson(await res.text());
        }catch(err){
          lastErr=err;
        }finally{
          if(timer&&typeof root.clearTimeout==="function")root.clearTimeout(timer);
        }
      }
      if(directSnapshot){
        const meta=await storeSnapshot(directSnapshot);
        return {...meta,method:"direct"};
      }
      if(typeof invokeFn==="function"){
        // Server downloads the exact same public JSON, not a paginated reconstruction.
        const payload=await invokeFn({type:"catalog-full"});
        const snapshot=parsePublicJson(JSON.stringify(payload));
        progress?.(snapshot.records.length);
        const meta=await storeSnapshot(snapshot);
        return {...meta,method:"edge"};
      }
      throw lastErr||Error("Interneto ryšys arba katalogo šaltinis neprieinamas");
    })().finally(()=>{refreshing=null;});
    return refreshing;
  }
  // Pure decision: do not download on every opening or every reconnect.
  function shouldAutoRefresh(snapshot,now,lastAttempt,online=true,visible=true){
    if(!online||!visible||now-lastAttempt<RETRY)return false;
    const updated=Date.parse(snapshot?.fetchedAt||"");
    return !snapshot?.records?.length||!Number.isFinite(updated)||updated>now||now-updated>=DAY;
  }
  async function lookup(query,limit){
    const snapshot=await readOrSeed();
    if(!snapshot?.records)return null;
    return {...search(snapshot.records,query,limit),fetchedAt:snapshot.fetchedAt};
  }
  async function getSnapshot(){
    const snapshot=await readOrSeed();
    if(!snapshot?.records)return null;
    return {fetchedAt:snapshot.fetchedAt,source:snapshot.source||SOURCE,records:snapshot.records,...(snapshot.catalogDate?{catalogDate:snapshot.catalogDate,origin:snapshot.origin}:{})};
  }
  root.vetRegistryCatalog=Object.freeze({lookup,getSnapshot,refresh,refreshOnline,collect,search,parsePublicJson,importFile,shouldAutoRefresh,ensureBundled});
  const doc=root.document;
  if(!doc)return;
  const byId=id=>doc.getElementById(id);
  const details=byId("registry-catalog-details"),button=byId("registry-catalog-refresh"),fileInput=byId("registry-catalog-file"),form=byId("registry-catalog-form"),status=byId("registry-catalog-status"),results=byId("registry-catalog-results");
  if(!details||!button||!fileInput||!form||!status||!results)return;
  const note=s=>status.textContent=s;
  function showInfo(s){
    note(s?.records?.length?s.records.length+" įrašų · "+(s.origin==="bundled"?"pradinė kopija, duomenys "+s.catalogDate:new Date(s.fetchedAt).toLocaleString("lt-LT")):"Katalogas dar neatsiųstas.");
  }
  details.addEventListener("toggle",async()=>{
    if(!details.open){results.textContent="";return;}
    if(button.disabled)return;
    try{showInfo(await readOrSeed());}catch{note("Vietinė katalogo saugykla neprieinama.");}
  });
  button.onclick=()=>fileInput.click();
  fileInput.onchange=async()=>{
    const file=fileInput.files?.[0];
    if(!file||button.disabled)return;
    button.disabled=fileInput.disabled=true;note("Tikrinamas JSON katalogas…");
    try{
      const meta=await importFile(file);
      note(meta.count+" įrašų · įkelta "+new Date(meta.fetchedAt).toLocaleString("lt-LT")+(meta.missingCode?" · "+meta.missingCode+" be registracijos numerio":""));
      results.textContent="";
      if(typeof root.dispatchEvent==="function"&&typeof root.Event==="function"){
        root.dispatchEvent(new root.Event("vet-registry-catalog-updated"));
      }
    }catch{note("Katalogo įkelti nepavyko. Ankstesnė kopija, jei buvo, palikta. Pasirink pilną oficialų JSON failą.");}
    finally{button.disabled=fileInput.disabled=false;fileInput.value="";}
  };
  let request=0;
  form.onsubmit=async ev=>{
    ev.preventDefault();const token=++request;results.textContent="";
    const q=byId("registry-catalog-query").value;
    if(compact(q).length<2){results.textContent="Įrašyk bent 2 raides arba skaitmenis.";return;}
    try{
      const found=await lookup(q);
      if(token!==request||!details.open)return;
      if(!found){results.textContent="Pirmiausia įkelk oficialų JSON katalogą.";return;}
      const p=doc.createElement("p");p.textContent="Rasta: "+found.total+(found.total>found.data.length?" (rodomi pirmi "+found.data.length+")":"");results.appendChild(p);
      for(const row of found.data){
        const item=doc.createElement("p");
        item.textContent=[row.name,row.code||"Registracijos numeris nenurodytas",row.form,row.legal,row.status,row.packs,row.packIds].filter(Boolean).join(" • ");
        const link=doc.createElement("a");
        link.href="https://vetvaistai.vmvt.lt/vaistas/"+encodeURIComponent(row.id);link.target="_blank";link.rel="noopener noreferrer";link.textContent=" VMVT kortelė";
        item.appendChild(link);
        results.appendChild(item);
        if(row.ingredients||row.indications||row.withdrawalText){
          const extra=doc.createElement("details"), summary=doc.createElement("summary");
          summary.textContent="Kiti katalogo duomenys";extra.appendChild(summary);
          for(const [label,key] of [["Veikliosios medžiagos","ingredients"],["Gyvūnų rūšys","species"],["Indikacijos","indications"],["Vartojimo būdai","routes"],["Išlauka (šaltinio tekstas, tikrinti VMVT)","withdrawalText"],["ATCvet","atcvet"],["Registruotojas","holder"],["Šalis","country"],["Registracijos datos laukas","registrationDate"],["Pakuočių kiekiai","packQuantities"],["Pakuočių vienetai","packUnits"]]){
            if(row[key]){const p=doc.createElement("p");p.textContent=label+": "+row[key];extra.appendChild(p);}
          }
          results.appendChild(extra);
        }
      }
    }catch{if(token===request)results.textContent="Katalogo perskaityti nepavyko.";}
  };
  const onlineBtn=byId("registry-catalog-online-refresh");
  if(onlineBtn){
    let lastAttempt=-Infinity,checking=false;
    const runOnline=async()=>{
      if(onlineBtn.disabled||button.disabled)return;
      lastAttempt=Date.now();
      onlineBtn.disabled=button.disabled=fileInput.disabled=true;
      note("Siunčiamas naujausias VMVT katalogas internetu…");
      try{
        const meta=await refreshOnline({
          fetchFn:typeof root.fetch==="function"?root.fetch.bind(root):null,
          invokeFn:typeof root.prepOpenInvoke==="function"?root.prepOpenInvoke:null,
          progress:n=>note("Atsiunčiamas VMVT katalogas ("+n+")…")
        });
        note(meta.count+" įrašų · atnaujinta internetu "+new Date(meta.fetchedAt).toLocaleString("lt-LT")+(meta.missingCode?" · "+meta.missingCode+" be registracijos numerio":""));
        results.textContent="";
        if(typeof root.dispatchEvent==="function"&&typeof root.Event==="function"){
          root.dispatchEvent(new root.Event("vet-registry-catalog-updated"));
        }
      }catch(err){
        const detail=String(err?.prepDiagnostic||err?.message||"").match(/Open data HTTP \d{3}|Open data connection failed|Supabase HTTP \d{3}|Sign in required|reikia prisijungti|Pirmiausia prisijunk prie Supabase|netinkam[^.]{0,80}|nepiln[^.]{0,80}/i)?.[0];
        const why=detail?" ("+detail+")":"";
        let saved=null;
        try{saved=await read();}catch{}
        if(saved?.records?.length){
          note("Nepavyko atnaujinti internetu"+why+" — toliau naudojamas anksčiau išsaugotas katalogas ("+saved.records.length+" įrašų · "+(saved.origin==="bundled"?"pradinė kopija "+saved.catalogDate:new Date(saved.fetchedAt).toLocaleString("lt-LT"))+").");
        }else{
          note("Nepavyko atsiųsti katalogo internetu"+why+". Galite įkelti oficialų JSON failą rankiniu būdu.");
        }
      }finally{
        onlineBtn.disabled=button.disabled=fileInput.disabled=false;
      }
    };
    onlineBtn.onclick=runOnline;
    async function autoCheck(){
      if(checking||refreshing||onlineBtn.disabled||button.disabled||root.navigator?.onLine===false||doc.visibilityState==="hidden")return;
      checking=true;
      try{
        const saved=await readOrSeed();
        if(saved?.origin==="bundled")showInfo(saved);
        if(shouldAutoRefresh(saved,Date.now(),lastAttempt,root.navigator?.onLine!==false,doc.visibilityState!=="hidden"))await runOnline();
      }catch{ /* manual import remains available */ }
      finally{checking=false;}
    }
    // Wait until app startup finishes; no background requests when closed.
    if(typeof root.setTimeout==="function"&&typeof root.setInterval==="function"){
      root.setTimeout(autoCheck,15000);
      root.setInterval(autoCheck,RETRY);
      root.addEventListener?.("online",autoCheck);
      doc.addEventListener?.("visibilitychange",autoCheck);
    }
  }
})(globalThis);
