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
for(const f of ["app-core.js","invoices.js","upd-api-documents.js","catalog-withdrawal-assist.js"])vm.runInContext(fs.readFileSync(path.join(dir,f),"utf8"),ctx,{filename:f});
const run=code=>vm.runInContext(code,ctx);
(async()=>{
 await run(`(async()=>{
  localStorage.setItem(STORE_SUP,JSON.stringify([{id:"s1",name:"Bandomasis tiekėjas",company_code:"123"}]));
  const row={id:"600000096472",revision:"r1",code:"LT/2/02/1393 001-003",name:"Testapen, injekcinė suspensija",form:"Injekcinė suspensija",ingredients:"test",atcvet:"QJ01RA01",status:"Galioja",legal:"Parduodama tik su veterinariniu receptu",packs:"100 ml, 250 ml"};
  const snapshot={fetchedAt:"2026-12-24",source:"fixture",records:[row]};
  window.vetRegistryCatalog={getSnapshot:async()=>snapshot,search:()=>({data:[row]})};
  const expect=(condition,message)=>{if(!condition)throw Error(message);};
  async function prepare(no,pack,qty=1){
    startReview({supplier:"Bandomasis tiekėjas",invoice_number:no,invoice_date:"2026-12-26",totals:{net:qty*10},lines:[{name:"Testapen "+pack+" ml",code:"TEST-"+pack,serial:"TEST1",expiry:"2028-01-01",qty,unit:"vnt",unit_price:10,line_net:qty*10,kind_guess:"antibiotikas"}]});
    draft.supplier_id="s1";await invoiceRegistryLoad();
  }
  function commit(){ $("ok").checked=true;expect(checks()===0,$("invchecks").textContent);$("commit").onclick(); }
  await prepare("A",100,5);
  let pending=draft.lines[0];
  expect(pending._regBox.querySelectorAll("select")[0].value===row.id,"candidate is prefilled");
  expect(pending._regBox.textContent.includes("Siūlomas VMVT atitikmuo"),"candidate preview visible");
  expect(pending._regBox.textContent.includes("Antibiotikas / antimikrobinis")&&pending._regBox.textContent.includes("Receptinis"),"classification visible before approval");
  expect(!pending._registry&&checks()>0,"candidate remains unconfirmed");
  const alternatives=[{...row,id:"wrong",name:"Stenorol 2 mg/ml"},{...row,id:"right",name:"Stenorol CRYPTO 0,5 mg/ml"}];
  expect(invoiceRegistryCandidates({name:"STENOROL CRYPTO 0,5mg/ml 500ml"},alternatives)[0].id==="right","matching brand and strength ranked first");
  expect(invoiceRegistryCandidates({name:"ALBIOTÍC 10ml"},[{...row,name:"ALBIOTIC, intramaminis tirpalas"}]).length===1,"accent insensitive");
  expect(invoiceRegSelect(draft.lines[0],row,snapshot)==="","first match");commit();
  let db=loadM();expect(Object.keys(db.catalog).length===1,"one card");expect(Object.values(db.batches)[0].qty_left===500,"500ml");
  await prepare("B",250);expect(invoiceRegSelect(draft.lines[0],row,snapshot)==="","second match");commit();
  db=loadM();expect(Object.keys(db.catalog).length===1,"same card");expect(Object.keys(db.batches).length===2,"two packs");
  await prepare("C",100,2);expect(!!draft.lines[0]._registry,"remembered alias");commit();
  db=loadM();expect(Object.values(db.batches).map(x=>x.qty_left).sort((a,b)=>a-b).join(",")==="250,700","pack balances");
  await prepare("C",100);expect(checks()>0,"duplicate blocked");expect(loadM().movements.length===3,"no duplicate movements");
  const actual=Object.values(db.catalog)[0];const ident=vetCatalogWithdrawalAssist.confirmedCatalogIdentity(actual);expect(ident.id===row.id,"EMA identity");
  expect(!vetCatalogWithdrawalAssist.confirmedCatalogIdentity({...actual,leafletData:{registration_number:"LT/2/02/9999/001"}}),"conflicting document rejected");
  expect(vetCatalogWithdrawalAssist.findReusableCardMatches({old:{...actual,leafletData:{},registryId:"600000000000"}}, "new",actual).length===0,"no similar name reuse");
  expect(vetCatalogWithdrawalAssist.parseWithdrawalText("Galvijas – mėsa 999 dienos")[0].duration===null,"999 not a duration");
  row.revision="r2";row.legal="Atnaujintas receptinis statusas";
  await prepare("D",100);expect(invoiceRegSelect(draft.lines[0],row,snapshot)==="","changed VMVT match");commit();
  const updated=Object.values(loadM().catalog)[0];
  expect(updated.registryReview?.pending===true,"changed VMVT revision awaits review");
  expect(updated.registryReview.changes.some(c=>c.label==="Klasifikacija"),"changed fields shown before review");
 })()`);
 console.log("Invoice commit and EMA identity logic: passed (simulated DOM; no real browser or service).");
})().catch(err=>{console.error(err);process.exit(1)});

