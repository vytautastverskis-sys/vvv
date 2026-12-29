const { chromium }=require("playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
  try{
    const page=await browser.newPage(),errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("dialog",d=>d.accept());
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.hostname!=="biocides-test.local")return route.abort();
      const f=path.join(process.cwd(),url.pathname==="/"?"vetas3.html":decodeURIComponent(url.pathname));
      if(!fs.existsSync(f)||!fs.statSync(f).isFile())return route.abort();
      return route.fulfill({path:f,contentType:f.endsWith(".js")?"application/javascript":f.endsWith(".css")?"text/css":"text/html"});
    });
    const kind="dezinfekcinis / biocidas";
    const p={productName:"TEST biocidas",registration:"TEST42",source:"synthetic.pdf",version:"2026-01-01",validUntil:"2099-12-31",verified:false,scenarios:[{purpose:"TEST paviršiai",mode:"coverage",productUnit:"ml",min:20,max:40,per:10,basis:"l tirpalo",coverage:0.3,scopeUnit:"m²",page:1,quote:"Sintetinė norma – ne realiam naudojimui",conditions:"TEST"}]};
    await page.addInitScript(({kind,p})=>{
      localStorage.setItem("vet_doctor_name","TEST veterinaras");
      localStorage.setItem("vet_vaistai_v1",JSON.stringify({catalog:{test:{name:"TEST biocidas",kind,biocideProfile:p},other:{name:"TEST kitas",kind}},batches:{b1:{id:"b1",med_key:"test",name:"TEST biocidas",kind,owner:"vet",qty_left:500,qty_received:500,unit:"ml",expiry:"2099-12-31"},b2:{id:"b2",med_key:"other",name:"TEST kitas",kind,owner:"vet",qty_left:300,qty_received:300,unit:"ml",expiry:"2099-12-31"}},movements:[]}));
    },{kind,p});
    await page.goto("http://biocides-test.local/");
    await page.evaluate(()=>{document.getElementById("tab-biocides").classList.remove("hidden");renderBio();});
    await page.locator("#bio-batch").selectOption("b1");
    assert.equal(await page.locator("#bio-scenario option").count(),1,"unverified profile cannot calculate");
    await page.locator("#bio-assist summary").click();
    await page.locator("#bio-profile-confirm").check();
    await page.locator("#bio-profile-save").click();
    await page.locator("#bio-scenario").selectOption("0");
    await page.locator("#bio-place").fill("TEST vieta");
    await page.locator("#bio-calc-amount").fill("100");
    await page.locator("#bio-calc-rate").fill("20");
    await page.locator("#bio-calc-apply").click();
    assert.equal(await page.locator("#bio-purpose").inputValue(),"TEST paviršiai – TEST vieta");
    assert.equal(await page.locator("#bio-scope").inputValue(),"100 m²");
    assert.equal(await page.locator("#bio-qty").inputValue(),"60");
    assert.equal(await page.evaluate(()=>loadM().batches.b1.qty_left),500);
    await page.locator("#bio-batch").selectOption("b2");
    assert.equal(await page.locator("#bio-qty").inputValue(),"");
    await page.locator("#bio-batch").selectOption("b1");
    await page.locator("#bio-scenario").selectOption("0");
    await page.locator("#bio-place").fill("TEST vieta");
    await page.locator("#bio-calc-amount").fill("100");
    await page.locator("#bio-calc-rate").fill("20");
    await page.locator("#bio-calc-apply").click();
    await page.locator("#bio-ok").check();
    // Set actual time slightly in past to avoid clock edge.
    await page.evaluate(()=>{const d=new Date(Date.now()-120000);document.getElementById("bio-date").value=d.toLocaleDateString("sv-SE");document.getElementById("bio-time").value=d.toTimeString().slice(0,5);updateBioSave();});
    await page.locator("#bio-save").click();
    const db=await page.evaluate(()=>loadM());
    assert.equal(db.batches.b1.qty_left,440);
    assert.equal(db.movements.length,1);
    assert.equal(db.movements[0].bio_scope,"100 m²");
    assert.equal(db.movements[0].bio_purpose,"TEST paviršiai – TEST vieta");
    const xml='<produktai><produktas><pro_id>1</pro_id><pro_pav>TEST biocidas</pro_pav><pro_aprasymas>TEST</pro_aprasymas><liudijimai><liudijimas><liu_nr_pilnas>TEST42</liu_nr_pilnas><galioja>1</galioja><iki>2099-12-31</iki></liudijimas></liudijimai><pareiskejas>A\x02B</pareiskejas></produktas></produktai>';
    const parsed=await page.evaluate(x=>vetBiocideAssist.parseXML(x),xml);
    assert.equal(parsed.records.length,1);assert.equal(parsed.corrected,true);
    await page.locator("#bio-reg-file").setInputFiles({name:"test.xml",mimeType:"text/xml",buffer:Buffer.from(xml)});
    await page.waitForFunction(()=>document.getElementById("bio-reg-status").textContent.includes("1 produktų"));
    await page.locator("#bio-reg-file").setInputFiles({name:"bad.xml",mimeType:"text/xml",buffer:Buffer.from("<bad>")});
    await page.waitForFunction(()=>document.getElementById("bio-reg-status").textContent.includes("Ankstesnis katalogas"));
    await page.reload();
    await page.waitForFunction(()=>document.getElementById("bio-reg-status").textContent.includes("1 produktų"));
    assert.deepEqual(errors,[]);
    console.log("PASS: browser profile confirmation, journal suggestion, batch change guard, actual stock deduction, XML persistence and failed import preservation.");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
