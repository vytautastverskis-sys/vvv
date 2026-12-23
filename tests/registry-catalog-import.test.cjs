const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const root=path.join(__dirname,".."),code=fs.readFileSync(path.join(root,"js/registry-catalog.js"),"utf8");
const ctx=vm.createContext({TextEncoder,console});vm.runInContext(code,ctx);
const api=ctx.vetRegistryCatalog;
const mk=(n)=>({_type:"datasets/gov/vmvt/medikamentai/Medikamentas",_id:"00000000-0000-0000-0000-"+String(n).padStart(12,"0"),_revision:"11111111-1111-1111-1111-111111111111",med_id:String(600000000000+n),medikamento_pavadinimas:n===1?"SHOTAPEN":("TEST "+n),med_registracijos_numeris:n===2?null:"LT/2/02/1393/"+n,registracijos_statusas:n===2?"Atsisakytas":"Galioja",vaisto_forma:"Injekcinė suspensija",vaisto_klasifikacija:"Receptinis",pakuociu_id:"LT/2/02/1393/"+n,pakuociu_pavadinimai:"100 ml",pakuociu_kiekiai:"1",pakuociu_vienetai:"Flakonas",atcvet_kodas:"QJ01RA01",veiklioji_medziaga:"TEST",gyvunu_rusys:"Galvijas",indikacijos:"TEST",naudojimo_budas:"Į raumenis",islauka:"Šaltinio tekstas – tikrinti",med_registracijos_data:"2026-01-01",med_registruotojas:"TEST",med_reg_salis:"Lietuva",med_reg_salies_kodas:"LT"});
const rows=Array.from({length:1001},(_,i)=>mk(i+1));
const source=JSON.stringify({_data:rows});
let stored,writes=0,failWrite=false;
ctx.indexedDB={open(){
 const req={};queueMicrotask(()=>{
   req.result={close(){},transaction(_name,mode){
     const tx={objectStore(){return {
       get(){const r={};queueMicrotask(()=>{r.result=stored;tx.oncomplete()});return r;},
       put(value){const r={};queueMicrotask(()=>{if(failWrite)tx.onabort();else{stored=structuredClone(value);writes++;tx.oncomplete()}});return r;}
     }}};
     return tx;
   }};
   req.onsuccess();
 });return req;
}};
const file=text=>({size:Buffer.byteLength(text),text:async()=>text});
(async()=>{
 const parsed=api.parsePublicJson(source);
 assert.equal(parsed.records.length,1001);
 assert.equal(parsed.records[1].code,"");assert.equal(parsed.records[1].status,"Atsisakytas");
 assert.equal(parsed.records[0].withdrawalText,"Šaltinio tekstas – tikrinti");
 assert.equal(api.search(parsed.records,"600000000001").data[0].name,"SHOTAPEN");
 let meta=await api.importFile(file(source));assert.equal(meta.count,1001);assert.equal(meta.missingCode,1);assert.equal(writes,1);
 await assert.rejects(api.importFile(file("invalid")),/JSON/);
 await assert.rejects(api.importFile(file(JSON.stringify({_data:rows.slice(0,20)}))),/nepilnas/);
 await assert.rejects(api.importFile(file(JSON.stringify({_data:[...rows.slice(0,-1),rows[0]]}))),/pasikartojantis/);
 const missing={...rows[0]};delete missing.islauka;
 await assert.rejects(api.importFile(file(JSON.stringify({_data:[missing,...rows.slice(1)]}))),/eilutė/);
 failWrite=true;await assert.rejects(api.importFile(file(source)),/saugyklos/);failWrite=false;
 assert.equal(writes,1);assert.equal((await api.lookup("SHOTAPEN")).total,1);
 const html=fs.readFileSync(path.join(root,"vetas3.html"),"utf8");assert.equal(html.split('id="registry-catalog-file"').length,2);
 assert.ok(html.includes('https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/Medikamentas/:format/json'));
 assert.doesNotMatch(code.slice(code.indexOf('button.onclick'),code.indexOf('let request=0')),/prepOpenInvoke|fetch\(/);
 if(process.env.VET_REGISTRY_JSON){
   const real=api.parsePublicJson(fs.readFileSync(process.env.VET_REGISTRY_JSON,"utf8"));
   assert.ok(real.records.length>1000);
   assert.equal(api.search(real.records,"SHOTAPEN").data[0].id,"600000096472");
   assert.equal(api.search(real.records,"700000123818").total,1);
   console.log("Validated actual public export:",real.records.length,"records,",real.records.filter(r=>!r.code).length,"without registration number");
 }
 console.log("PASS: verified local JSON import, preserves all public fields, rejects duplicates, incomplete exports and failed writes; no server needed");
})().catch(err=>{console.error(err);process.exit(1)});
