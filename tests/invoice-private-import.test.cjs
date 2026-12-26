const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const dir=process.env.TEST_JS||"js";
class Element{
 constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.style={};this._value="";this._text="";this.classList={add(){},remove(){},toggle(){},contains(){return false}};this.checked=false;this.disabled=false;}
 appendChild(el){this.children.push(el);return el;}
 set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(x=>x.textContent).join("");}
 set value(v){this._value=String(v);}get value(){return this._value;}
 get options(){return this.children;}getContext(){return {};}scrollIntoView(){}setAttribute(){}addEventListener(){}querySelectorAll(tag){return this.children.flatMap(c=>[...(c.tagName===tag.toUpperCase()?[c]:[]),...c.querySelectorAll(tag)]);}
}
const ids=new Map(),storage=new Map(),doc={createElement(tag){return new Element(tag,doc);},getElementById(id){if(!ids.has(id))ids.set(id,new Element("div",doc));return ids.get(id);}};
const ctx=vm.createContext({console,document:doc,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},confirm:()=>true,alert:()=>{},crypto:require("node:crypto").webcrypto,setTimeout,clearTimeout,URL,Blob,TextEncoder,TextDecoder,renderM(){},renderBio(){}});
ctx.window=ctx;
for(const f of ["app-core.js","invoices.js","opened-vials.js"])vm.runInContext(fs.readFileSync(path.join(dir,f),"utf8"),ctx,{filename:f});
const run=code=>vm.runInContext(code,ctx);
(async()=>{
 await run(`(async()=>{
  const expect=(cond,message)=>{if(!cond)throw Error(message);};
  localStorage.setItem(STORE_SUP,JSON.stringify([{id:"s1",name:"Bandomasis tiekėjas",company_code:"123"}]));
  const row={id:"ab01",revision:"r1",code:"LT/2/02/1393 001-003",name:"ALBIOTIC intramamarinis tirpalas",form:"Tirpalas",ingredients:"test",atcvet:"QJ51RV01",status:"Galioja",legal:"Parduodama tik su veterinariniu receptu",packs:"N24"};
  const snapshot={fetchedAt:"2026-12-24",source:"fixture",records:[row]};
  window.vetRegistryCatalog={getSnapshot:async()=>snapshot,search:()=>({data:[row]})};
  const raw="Tiekėjas: Bandomasis tiekėjas\\nSąskaitos Nr.: TEST-1\\nSąskaitos data: 2026.12.26\\nA01\\tALBIOTIC intram.tirp. 10 ml N24\\t2509188\\t2028.09.30\\t10 vnt 42,95 429,50\\nIš viso be PVM: 429,50";
  const parsed=invoiceParsePlainText(raw);
  expect(parsed.data.lines.length===1,"parsed row");expect(parsed.data.lines[0].serial==="2509188","serial");expect(parsed.data.totals.net===429.5,"decimal comma");
  parsed.data.lines[0].kind_guess="narkotinis";
  startReview(parsed.data);draft.supplier_id="s1";await invoiceRegistryLoad();
  const line=draft.lines[0];
  expect(!line.kind,"DI classification not applied");
  expect(line.qty===240&&line.unit==="vnt","240 individual syringes");
  expect(invoiceRegSelect(line,row,snapshot)==="","registry link");
  $("ok").checked=true;expect(checks()===0,$("invchecks").textContent);
  $("commit").onclick();
  const db=loadM(),batch=Object.values(db.batches)[0],card=Object.values(db.catalog)[0];
  expect(batch.stock_pack_mode==="individual","single-use pack mode");
  expect(card.pharmaGroup==="antimikrobinis"&&card.rxStatus==="receptinis","separate VMVT classification");
  expect(!privateCostsVisible,"prices hidden by default");
  expect(Math.abs(privateBatchUnitCost(db,batch)-429.5/240)<1e-10,"exact receipt cost");
  const estimate=privateTreatmentCost(db,[{batchId:batch.id,qty:3}]);
  expect(!estimate.unknown&&Math.abs(estimate.total-429.5/240*3)<1e-10,"treatment cost");
  expect(privateBatchUnitCost({...db,movements:[]},batch)===null,"unknown price not zero");
  expect(!vetOpenedVials.hasTrackablePack(batch),"individual syringes are not one open vial");
  const evalTimeMs=Date.parse("2026-12-26T12:00:00Z");
  const plan=vetOpenedVials.planVialConsumption(batch,card,1,{evalTimeMs});
  expect(plan.ok&&plan.allocations[0].type==="batch","one complete syringe");
  expect(!vetOpenedVials.planVialConsumption(batch,card,.5,{evalTimeMs}).ok,"half syringe rejected");
  vetOpenedVials.applyVialConsumption(batch,card,1,{evalTimeMs,openedAtIso:new Date(evalTimeMs).toISOString()});
  expect(batch.qty_left===239,"239 other syringes remain usable");
  expect(vetOpenedVials.evaluateBatchStock(batch,card,evalTimeMs).usableQty===239,"no 23-syringe expiry");
 })()`);
 const html=fs.readFileSync("vetas3.html","utf8");
 assert.match(html,/class="sec private-cost" id="stock-cost-toggle"/);
 assert.match(html,/class="sec private-cost" id="t-cost-toggle"/);
 assert.match(html,/@media print[^<]*private-cost[^<]*display:none/);
 assert.match(fs.readFileSync("invoice-reader.html","utf8"),/default-src 'none'/);
 console.log("Plain parser, VMVT classification, private cost, whole syringe consumption passed.");
})().catch(err=>{console.error(err);process.exit(1)});
