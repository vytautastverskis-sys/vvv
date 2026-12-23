const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const root=path.join(__dirname,".."),html=fs.readFileSync(path.join(root,"vetas3.html"),"utf8"),code=fs.readFileSync(path.join(root,"js/preparation-descriptions.js"),"utf8");
class Element {
 constructor(tag="div",text=""){this.tag=tag;this.text=text;this.style={};this.children=[];this.value="";this.classList={add(){},remove(){}};}
 set textContent(v){this.text=v;this.children=[];}
 get textContent(){return this.text+this.children.map(c=>c.textContent).join("");}
 appendChild(c){this.children.push(c);return c;}
}
const els=new Map(),$=id=>{if(!els.has(id))els.set(id,new Element());return els.get(id);};
let db={catalog:{m:{name:"TEST",kind:"receptinis",withdrawalRules:[{duration:72,source:"manual"}]},n:{name:"Nepajamuotas",kind:"receptinis"},b:{name:"Biocidas",kind:"dezinfekcinis / biocidas"}},batches:{batch:{med_key:"m",qty_left:0},bio:{med_key:"b",qty_left:12}},movements:[]};
let fetchResponse;
const ctx=vm.createContext({$: $,el:(tag,text="")=>new Element(tag,text),norm:s=>String(s||"").trim(),key:s=>String(s||"").toLowerCase(),msg:(box,c,t)=>box.appendChild(new Element("div",t)),medicineCardKey:"m",medicineCardDirty:false,loadM:()=>structuredClone(db),persist:(k,v)=>db=structuredClone(v),STORE_M:"m",RX_OTC_KINDS:new Set(["receptinis"]),confirm:()=>true,URLSearchParams,AbortController,setTimeout,clearTimeout,fetch:async()=>fetchResponse,console});
ctx.renderMedicineCards=()=>vm.runInContext("renderMedicineCardDescription(loadM().catalog[medicineCardKey])",ctx);
vm.runInContext(code,ctx);
const raw={id:123456789,code:"LT/TEST",name:"TEST 100 mg/ml",routes:[{name:"Leisti į raumenis",code:1,species:[{name:"Galvijas",code:2,withdrawalPeriod:[{num:0,name:"valandos",tissue:{name:"Pienas",code:4}},{num:999,name:"paros",tissue:{name:"Skerdiena",code:5}},{num:2.5,name:"paros",tissue:{name:"Kita",code:6}},{num:3,name:"paros",descr:"Tik tam tikru atveju",tissue:{name:"Skerdiena ir subproduktai",code:7}}]}]}],documents:[{id:"00000000-0000-0000-0000-000000000001",name:"TEST.pdf",lang:"LT"}]};
ctx.raw=raw;
(async()=>{
 assert.equal(vm.runInContext("prepEligible(loadM(),'n')",ctx),false);
 assert.equal(vm.runInContext("prepEligible(loadM(),'b')",ctx),false);
 assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(prepMissing())",ctx)),["m"]);
 const rules=JSON.parse(vm.runInContext("JSON.stringify(prepRules(raw))",ctx));
 assert.equal(rules[0].duration,0);assert.equal(rules[0].unit,"hours");
 assert.equal(rules[1].duration,null);assert.match(rules[1].registryNote,/Draudžiama/);
 assert.equal(rules[2].duration,2.5);assert.equal(rules[3].duration,null);
 for(const id of code.matchAll(/\$\("([\w-]+)"\)/g))assert.ok(html.includes('id="'+id[1]+'"'),id[1]);
 $('prep-query').value='TEST';fetchResponse={ok:true,json:async()=>({data:[raw],total:1})};
 await vm.runInContext("prepSearch()",ctx);
 fetchResponse={ok:true,json:async()=>raw};
 await vm.runInContext("prepOpen(raw.id,prepRequest,medicineCardKey)",ctx);
 $('prep-accept').onclick();
 assert.equal(db.catalog.m.preparationDescription.record.id,raw.id);
 assert.equal(db.catalog.m.preparationDescription.history[0].withdrawalRules[0].duration,72);
 assert.equal(db.catalog.m.withdrawalRules[0].source,"registry");
 assert.equal(db.batches.batch.qty_left,0);
 assert.equal(db.catalog.n.preparationDescription,undefined);
 assert.equal(db.catalog.b.preparationDescription,undefined);
 assert.equal(vm.runInContext("prepMissing().length",ctx),0);
 fetchResponse={ok:false,status:403}; $('prep-query').value="TEST";await vm.runInContext("prepSearch()",ctx);
 assert.match($('prep-search-msg').textContent,/nepavyko gauti/);assert.equal(db.catalog.m.preparationDescription.record.id,raw.id);
 // Simulate Edge function errors. No real account data or authentication token is used.
 ctx.window={vetSupabase:{functions:{invoke:async()=>({data:null,error:{context:{status:401,json:async()=>({error:"Sign in required",secret:"NEVER_SHOW_THIS"})}}})}}};
 ctx.location={protocol:"https:"};
 fetchResponse={ok:false,status:403};
 $('prep-query').value='TEST';await vm.runInContext("prepSearch()",ctx);
 assert.match($('prep-search-msg').textContent,/Supabase HTTP 401/);
 assert.match($('prep-search-msg').textContent,/reikia prisijungti/);
 assert.doesNotMatch($('prep-search-msg').textContent,/NEVER_SHOW_THIS/);
 ctx.window.vetSupabase.functions.invoke=async()=>({data:null,error:{context:{status:502,json:async()=>({error:"Registry request failed"})}}});
 await vm.runInContext("prepSearch()",ctx);
 assert.match($('prep-search-msg').textContent,/Supabase HTTP 502/);
 ctx.window.vetSupabase.functions.invoke=async()=>({data:null,error:{context:{status:502,json:async()=>({error:"Registry upstream HTTP error",upstream_status:403,detail:"NEVER_SHOW_THIS"})}}});
 await vm.runInContext("prepSearch()",ctx);
 assert.match($('prep-search-msg').textContent,/VMVT HTTP 403/);
 assert.doesNotMatch($('prep-search-msg').textContent,/NEVER_SHOW_THIS/);
 ctx.window.vetSupabase.functions.invoke=async()=>({data:null,error:{context:{status:502,json:async()=>({error:"Registry upstream HTTP error",upstream_status:"NEVER_SHOW_THIS"})}}});
 await vm.runInContext("prepSearch()",ctx);
 assert.doesNotMatch($('prep-search-msg').textContent,/NEVER_SHOW_THIS/);
 ctx.window.vetSupabase.functions.invoke=async()=>({data:{data:[raw],total:1},error:null});
 await vm.runInContext("prepSearch()",ctx);
 assert.doesNotMatch($('prep-search-msg').textContent,/nepavyko gauti/);
 ctx.window.vetSupabase.functions.invoke=async(name,options)=>{
   assert.equal(name,"r2-registry-check");assert.equal(options.body.type,"check");
   return {data:{ok:true,write:true,read:true,cleanup:true},error:null};
 };
 await vm.runInContext("prepR2Check()",ctx);
 assert.match($('prep-r2-status').textContent,/Cloudflare R2 veikia/);
 ctx.window.vetSupabase.functions.invoke=async()=>({data:null,error:{context:{status:502,json:async()=>({error:"R2 connection test failed",stage:"write",r2_status:403,secret:"NEVER_SHOW_THIS"})}}});
 await vm.runInContext("prepR2Check()",ctx);
 assert.match($('prep-r2-status').textContent,/R2 HTTP 403/);
 assert.doesNotMatch($('prep-r2-status').textContent,/NEVER_SHOW_THIS/);
 delete ctx.window;delete ctx.location;
 const actualPath=process.argv[2];if(actualPath){
   ctx.actual=JSON.parse(fs.readFileSync(actualPath,"utf8"));
   assert.ok(vm.runInContext("prepValidRecord(actual,actual.id)",ctx));
   const observed=JSON.parse(vm.runInContext("JSON.stringify(prepRules(actual))",ctx));
   assert.ok(observed.length>0&&observed.every(r=>r.source==="registry"));
   assert.ok(vm.runInContext("prepDocLinks(actual).length",ctx)>0);
 }
 console.log("PASS: tik užpajamuotų vaistų atranka, nulinės/draudžiamos/sąlyginės išlaukos, peržiūra ir išsaugojimas, senų taisyklių kopija, API klaida, tikro atsakymo struktūra (jei pateikta).");
})().catch(err=>{console.error(err);process.exit(1)});
