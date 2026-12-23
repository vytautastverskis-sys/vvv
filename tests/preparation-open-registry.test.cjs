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

const raw={id:"600000096472",code:"LT/2/02/1393 001-003",name:"Shotapen",routes:[],documents:[],openData:{revision:"3bb75d42-a7cd-4cfc-a237-989807b21411",source:"https://data.gov.lt/datasets/5343/",raw:{islauka:"Galvijas – 49 dienos",gyvunu_rusys:"Galvijas",naudojimo_budas:"Į raumenis"}}};
ctx.raw=raw;
vm.runInContext(fs.readFileSync(path.join(root,"js/preparation-open-registry.js"),"utf8"),ctx);
let saved=false,failSave=true;
ctx.window={vetSupabase:{functions:{invoke:async(name,options)=>{
 assert.equal(name,"vmvt-open-registry");
 if(options.body.type==="search")return {data:{data:[raw],total:1}};
 if(options.body.type==="card")return {data:raw};
 if(options.body.type==="save"){if(failSave)return {error:{context:{status:502,json:async()=>({error:"R2 write failed"})}}};saved=true;return {data:{ok:true}};}
}}}};
(async()=>{
 $('prep-query').value='SHOTAPEN';
 await vm.runInContext("prepSearch()",ctx);
 await vm.runInContext("prepOpen(raw.id,prepRequest,medicineCardKey)",ctx);
 assert.equal(db.catalog.m.preparationDescription,undefined);
 assert.ok($('prep-preview').textContent.includes("Esamos išlaukų taisyklės nepakeičiamos"));
 await $('prep-accept').onclick();
 assert.equal(db.catalog.m.preparationDescription,undefined);
 failSave=false;
 await $('prep-accept').onclick();
 assert.equal(saved,true);
 assert.equal(db.catalog.m.preparationDescription.record.id,raw.id);
 assert.deepEqual(db.catalog.m.withdrawalRules,[{duration:72,source:"manual"}]);
 assert.equal(db.batches.batch.qty_left,0);
 assert.equal(db.catalog.n.preparationDescription,undefined);
 assert.equal(db.catalog.b.preparationDescription,undefined);
 console.log("PASS: confirmed eligible card only; cloud failure preserves local data and successful import preserves withdrawal rules and stock");
})().catch(err=>{console.error(err);process.exit(1)});
