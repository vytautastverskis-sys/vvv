const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const root=path.join(__dirname,".."),code=fs.readFileSync(path.join(root,"js/registry-catalog.js"),"utf8");
const ctx=vm.createContext({TextEncoder,console});vm.runInContext(code,ctx);
const api=ctx.vetRegistryCatalog;
const mk=(n,name="SHOTAPEN")=>({rowId:"00000000-0000-0000-0000-"+String(n).padStart(12,"0"),revision:"11111111-1111-1111-1111-111111111111",id:String(600000000000+n),name,code:"LT/2/02/1393/"+n,status:"Galioja",form:"Injekcinė suspensija",legal:"Receptinis",packIds:"LT/2/02/1393/"+n+", 1",packs:"100 ml",packQuantities:"1",packUnits:"flakonas"});
const page=(page,data)=>({version:1,source:"https://data.gov.lt/datasets/5343/",license:"CC BY 4.0",page,data,next:data.length===500});
(async()=>{
 const first=Array.from({length:500},(_,i)=>mk(i+1,i===0?"SHOTAPEN":"TEST "+i));
 const last=[mk(501,"ENROTRON 100 mg/ml"),mk(502,"PENSTREP 400"),mk(503,"ŽĄSIS")];
 let calls=[];
 const full=await api.collect(async({page:p})=>{calls.push(p);return page(p,p===1?first:last)});
 assert.deepEqual(calls,[1,2]);assert.equal(full.records.length,503);
 for(const q of ["shotapen","SHOTAPEN","sHoTaPeN","SHOTAPEN*","LT/2/02/1393/1"])assert.equal(api.search(full.records,q).data[0].name,"SHOTAPEN");
 assert.equal(api.search(full.records,"enrotron 100 mg/ml").data[0].name,"ENROTRON 100 mg/ml");
 assert.equal(api.search(full.records,"ZASIS").total,1);
 assert.equal(api.search(full.records,"TEST").data.length,20);
 assert.equal(api.search(full.records,"unknown").total,0);
 await assert.rejects(api.collect(async({page:p})=>page(p,first)),/kartojasi/);
 await assert.rejects(api.collect(async()=>page(1,[])),/Tuščias/);
 await assert.rejects(api.collect(async()=>page(1,[{...mk(1),packIds:12}])),/Netinkamas/);
 await assert.rejects(api.collect(async({page:p})=>p===1?page(p,first):Promise.reject(Error("offline"))),/offline/);
 assert.equal(api.search(full.records,"SHOTAPEN").total,1);
 // Simulate IndexedDB request completion; assert that a failed download
 // cannot reach a write transaction and a failed transaction preserves data.
 let stored,writeCount=0,failWrite=false;
 ctx.indexedDB={open(){
   const req={};queueMicrotask(()=>{
     req.result={close(){},transaction(_name,mode){
       const tx={objectStore(){return {
         get(){const r={};queueMicrotask(()=>{r.result=stored;tx.oncomplete()});return r;},
         put(value){const r={};queueMicrotask(()=>{if(failWrite)tx.onabort();else{stored=structuredClone(value);writeCount++;tx.oncomplete()}});return r;}
       }}};
       return tx;
     }};
     req.onsuccess();
   });return req;
 }};
 await api.refresh(async({page:p})=>page(p,p===1?first:last));
 assert.equal(writeCount,1);
 assert.equal((await api.lookup("shotapen")).total,1);
 await assert.rejects(api.refresh(async({page:p})=>p===1?page(p,first):Promise.reject(Error("offline"))),/offline/);
 assert.equal(writeCount,1);
 await assert.rejects(api.refresh(async()=>page(1,[mk(1)])),/sumažėjo/);
 assert.equal(writeCount,1);
 failWrite=true;
 await assert.rejects(api.refresh(async({page:p})=>page(p,p===1?first:last)),/saugyklos/);
 assert.equal(writeCount,1);
 assert.equal((await api.lookup("shotapen")).total,1);
 const html=fs.readFileSync(path.join(root,"vetas3.html"),"utf8");
 for(const id of ["registry-catalog-details","registry-catalog-refresh","registry-catalog-status","registry-catalog-form","registry-catalog-query","registry-catalog-results"])assert.equal(html.split('id="'+id+'"').length,2);
 assert.ok(html.indexOf('src="js/preparation-open-registry.js"')<html.indexOf('src="js/registry-catalog.js?v=20261226b"'));
 assert.doesNotMatch(code.replace(/\/\*[\s\S]*?\*\//g,""),/localStorage\.|persist\(|loadM\(/);
 console.log("PASS: bounded complete catalogue, case/accent-insensitive search, pagination, duplicate/invalid/empty/interrupted data rejected, isolated UI");
})().catch(e=>{console.error(e);process.exit(1)});
