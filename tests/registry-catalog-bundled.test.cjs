const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),crypto=require("node:crypto").webcrypto;
const root=path.join(__dirname,".."),code=fs.readFileSync(path.join(root,"js/registry-catalog.js"),"utf8");
const compressed=fs.readFileSync(path.join(root,"data/vmvt-catalog-2026-12-24.json.gz"));
const ctx=vm.createContext({TextEncoder,TextDecoder,Uint8Array,DecompressionStream,crypto,AbortController,setTimeout,clearTimeout,console});
vm.runInContext(code,ctx);
let saved,adds=0,fetches=0,race=null;
ctx.indexedDB={open(){
 const req={};queueMicrotask(()=>{
   req.result={close(){},transaction(){const tx={objectStore(){return {
     get(){const r={};queueMicrotask(()=>{r.result=saved;tx.oncomplete()});return r;},
     add(v){const r={};queueMicrotask(()=>{if(race){saved=race;race=null;}if(saved!==undefined){tx.onabort();return;}saved=structuredClone(v);adds++;tx.oncomplete()});return r;}
   }}};return tx;}};req.onsuccess();
 });return req;
}};
const fetchFn=async url=>{fetches++;assert.equal(url,"data/vmvt-catalog-2026-12-24.json.gz");return new Response(compressed)};
(async()=>{
 const api=ctx.vetRegistryCatalog;
 const initial=await api.ensureBundled(fetchFn);
 assert.equal(initial.records.length,2361);assert.equal(initial.catalogDate,"2026-12-24");assert.equal(initial.origin,"bundled");
 assert.equal(adds,1);assert.equal(fetches,1);
 assert.equal((await api.lookup("SHOTAPEN")).data[0].id,"600000096472");
 assert.equal((await api.getSnapshot()).catalogDate,"2026-12-24");
 assert.equal(api.shouldAutoRefresh(initial,Date.parse("2026-12-26"),-Infinity),true);
 await api.ensureBundled(fetchFn);assert.equal(fetches,1);assert.equal(adds,1);
 saved={records:[{name:"NEW"}],fetchedAt:"2026-12-26T00:00:00Z"};
 assert.equal((await api.ensureBundled(fetchFn)).records[0].name,"NEW");assert.equal(fetches,1);
 // Cross-tab import executes before atomic add. Existing data must win.
 race=saved;saved=undefined;
 assert.equal((await api.ensureBundled(fetchFn)).records[0].name,"NEW");assert.equal(adds,1);
 saved=undefined;
 await assert.rejects(api.ensureBundled(async()=>new Response(compressed.subarray(0,100))));
 assert.equal(saved,undefined);
 await assert.rejects(api.ensureBundled(async()=>new Response(null,{status:404})));
 assert.equal(saved,undefined);
 console.log("PASS: real 2361-row public gzip snapshot, preserved source date, no overwrite even with concurrent import, rejects corrupt or missing asset");
})().catch(err=>{console.error(err);process.exit(1)});
