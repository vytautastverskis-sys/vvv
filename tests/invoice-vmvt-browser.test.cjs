const { chromium }=require("playwright");
const fs=require("node:fs"),assert=require("node:assert/strict"),path=require("node:path");
(async()=>{
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:["--no-sandbox"]});
 try{
 const page=await browser.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 const fixture=fs.readFileSync(process.env.TEST_HTML||"vetas3.html","utf8").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
 await page.route("**/*",route=>route.request().url()==="http://vet-test.local/"?route.fulfill({contentType:"text/html",body:fixture}):route.abort());
 await page.goto("http://vet-test.local/");
 for(const file of ["app-core.js","invoices.js"]) await page.addScriptTag({path:path.join(process.env.TEST_JS||"js",file)});
 await page.evaluate(()=>{
  localStorage.clear();localStorage.setItem(STORE_SUP,JSON.stringify([{id:"s1",name:"Bandomasis tiekėjas",company_code:"123"}]));
  window.renderM=()=>{};window.renderBio=()=>{};window.renderMedicineCards=()=>{};
  window.emaStarted=[];window.vetEmaReview={start:keys=>window.emaStarted.push(...keys)};
  window.vetRegistryCatalog={getSnapshot:async()=>({fetchedAt:"2026-12-24",source:"fixture",records:[{id:"600000096472",revision:"r1",code:"LT/2/02/1393 001-003",name:"Testapen, injekcinė suspensija",form:"Injekcinė suspensija",ingredients:"test",atcvet:"QJ01RA01",status:"Galioja",legal:"Parduodama tik su veterinariniu receptu",packs:"100 ml, 250 ml",packIds:"LT/2/02/1393/001, LT/2/02/1393/002"}]}),search:()=>({data:[]})};
 });
 async function prepare(no,pack,qty=1){
  await page.evaluate(({no,pack,qty})=>startReview({supplier:"Bandomasis tiekėjas",invoice_number:no,invoice_date:"2026-12-26",totals:{net:qty*10},lines:[{name:"Testapen "+pack+" ml",code:"TEST-"+pack,serial:"TEST1",expiry:"2028-01-01",qty,unit:"vnt",unit_price:10,line_net:qty*10,kind_guess:"antibiotikas"}]}),{no,pack,qty});
  await page.locator("#invoice-supplier").selectOption("s1");
 }
 async function confirmNew(){
  const td=page.locator("#rtable tbody tr td").filter({has:page.getByRole("button",{name:"Patvirtinti VMVT",exact:true})});
  assert.equal(await td.locator("select").inputValue(),"600000096472");assert.match(await td.innerText(),/Siūlomas VMVT atitikmuo/);assert.match(await td.innerText(),/Antibiotikas \/ antimikrobinis/);await td.locator("select").selectOption("600000096472");await td.getByRole("button",{name:"Patvirtinti VMVT",exact:true}).click();
 }
 async function commit(){await page.locator("#ok").check();assert.equal(await page.locator("#commit").isEnabled(),true,await page.locator("#invchecks").innerText());await page.locator("#commit").click();}
 await prepare("A",100,5);await confirmNew();await commit();
 await page.getByRole("button",{name:"Papildyti EMA PDF (1)"}).click();
 assert.equal((await page.evaluate(()=>window.emaStarted)).length,1);
 let db=await page.evaluate(()=>loadM());assert.equal(Object.keys(db.catalog).length,1);assert.equal(Object.values(db.batches)[0].qty_left,500);
 await prepare("B",250);await confirmNew();await commit();
 db=await page.evaluate(()=>loadM());assert.equal(Object.keys(db.catalog).length,1);assert.deepEqual(Object.values(db.batches).map(x=>x.qty_left).sort((a,b)=>a-b),[250,500]);
 await prepare("C",100,2);await page.getByText("VMVT patvirtinta • klinikinius duomenis tikrinti oficialiame PDF").waitFor();await commit();
 db=await page.evaluate(()=>loadM());assert.equal(Object.keys(db.catalog).length,1);assert.deepEqual(Object.values(db.batches).map(x=>x.qty_left).sort((a,b)=>a-b),[250,700]);assert.equal(db.movements.length,3);
 await prepare("C",100);await page.getByText("VMVT patvirtinta • klinikinius duomenis tikrinti oficialiame PDF").waitFor();await page.locator("#ok").check();assert.equal(await page.locator("#commit").isEnabled(),false);assert.match(await page.locator("#invchecks").innerText(),/jau įrašyta/);
 assert.deepEqual(errors,[]);
 console.log("Chromium: first import, separate packages, remembered supplier alias, duplicate invoice rejected.");
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exit(1)});
