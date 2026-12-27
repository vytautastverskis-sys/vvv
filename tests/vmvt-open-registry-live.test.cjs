// Explicit, read-only smoke test of real VMVT public data. No user login, R2 or accounting data.
if (!process.env.LIVE_VMVT_TEST && process.env.GITHUB_EVENT_NAME !== "workflow_dispatch") {
  console.log("SKIP: live data.gov.lt test skipped during normal updates (set LIVE_VMVT_TEST=1 to run manually).");
  process.exit(0);
}
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),{stripTypeScriptTypes}=require("node:module"),{execFile}=require("node:child_process"),{promisify}=require("node:util");
const curl=promisify(execFile);
const source=fs.readFileSync(require("node:path").join(__dirname,"../supabase/functions/vmvt-open-registry/index.ts"),"utf8").replace(/^import .*;$/gm,"");
let handle,indexReads=0;
const ctx=vm.createContext({
  Deno:{serve:f=>handle=f,env:{get:()=>undefined}},
  createClient:()=>({auth:{getUser:async()=>({data:{user:{id:"33333333-3333-4333-8333-333333333333"}}})}}),
  AwsClient:class{constructor(){throw Error("Live test must never write to R2");}},
  fetch:async(url)=>{
    assert.equal(typeof url,"string");assert.ok(url.startsWith("https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/Medikamentas"));
    if(url.includes("select(")&&!url.includes("sort(_id)"))indexReads++;
    const {stdout}=await curl("curl",["-sS","--max-time","20","-H","Accept: application/json","--write-out","\n%{http_code}",url],{maxBuffer:3*1024*1024});
    const i=stdout.lastIndexOf("\n");return new Response(stdout.slice(0,i),{status:Number(stdout.slice(i+1)),headers:{"Content-Type":"application/json"}});
  },Request,Response,Blob,File,FormData,AbortSignal,TextDecoder,Uint8Array,console
});
vm.runInContext(stripTypeScriptTypes(source),ctx);
async function request(body){
  const res=await handle(new Request("https://example.test",{method:"POST",headers:{authorization:"Bearer synthetic-mock","Content-Type":"application/json",origin:"https://vytautastverskis-sys.github.io"},body:JSON.stringify(body)}));
  const result=await res.json();assert.equal(res.status,200,JSON.stringify(result));return result;
}
(async()=>{
  const seen=new Set(), catalogue=[];
  for(let page=1;page<=20;page++){
    const result=await request({type:"catalog-page",page});
    assert.equal(result.page,page);assert.equal(result.source,"https://data.gov.lt/datasets/5343/");
    assert.ok(result.data.length<=500);
    for(const row of result.data){assert.ok(!seen.has(row.rowId));seen.add(row.rowId);catalogue.push(row);}
    if(!result.next)break;
    assert.ok(page<20,"Catalogue exceeded bound");
  }
  assert.ok(catalogue.length>1000);
  assert.ok(catalogue.some(r=>r.id==="600000096472"&&r.legal&&r.form&&r.packs));
  console.log("Public catalogue: "+catalogue.length+" rows, "+Buffer.byteLength(JSON.stringify(catalogue))+" bytes");

  const results=[];
  for(const name of ["SHOTAPEN","shotapen","sHoTaPeN","ENROTRON 100 mg/ml","PENSTREP 400","LT/2/02/1393/001","SHOTAPNE"]){
    const data=await request({type:"search",q:name,page:"1"});
    assert.ok(data.data.length,name);results.push(data);
    console.log(name+": "+data.data.length+" rezultatai"+(data.approximate?" (panašūs)":""));
  }
  assert.deepEqual(results[0].data,results[1].data);assert.deepEqual(results[0].data,results[2].data);
  assert.ok(results[3].data.some(r=>r.id==="600000047448"));
  assert.ok(results[4].data.some(r=>r.id==="700000123818"));
  assert.ok(results[5].data.some(r=>r.id==="600000096472"));
  assert.ok(results[6].approximate&&results[6].data.some(r=>r.id==="600000096472"));
  const c=await request({type:"card",id:"600000096472"});assert.equal(c.id,"600000096472");assert.ok(c.openData.raw.medikamento_pavadinimas.includes("Shotapen"));
  assert.equal(indexReads,1);
  console.log("PASS: actual official index, case-insensitive search, strength/punctuation, registration number, typo, and exact card.");
})().catch(e=>{console.error(e);process.exit(1)});
