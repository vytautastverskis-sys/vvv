const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const {stripTypeScriptTypes}=require("node:module"),{webcrypto}=require("node:crypto");
const root=path.join(__dirname,"..");
const code=stripTypeScriptTypes(fs.readFileSync(path.join(root,"supabase/functions/vet-backup-first/index.ts"),"utf8").replace(/^import .*;\r?\n/gm,""));
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222",origin="https://vytautastverskis-sys.github.io";
const sample={gyvuliai:{farms:{f:{id:"f"}},animals:{a:{number:"SYNTHETIC"}}},vaistai:{catalog:{},batches:{b:{name:"TEST",unit:"ml",qty_left:1}},movements:[]},gydymai:{treatments:[]},narkotiniai:{pending:[],rejected:[],corrections:[],withdrawals:[]},tiekejai:[]};
let handler,objects=new Map(),calls=[],badRead=false,failWrite=false,badEnv=false;
class AwsClient {
  async sign(url,options){return new Request(url,options);}
}
const env={SUPABASE_URL:"https://example.invalid",SUPABASE_ANON_KEY:"mock",R2_ENDPOINT:"https://11111111111111111111111111111111.eu.r2.cloudflarestorage.com",R2_BACKUPS_ACCESS_KEY_ID:"example",R2_BACKUPS_SECRET_ACCESS_KEY:"example"};
vm.runInNewContext(code,{Deno:{serve:fn=>handler=fn,env:{get:k=>badEnv&&k==="R2_ENDPOINT"?"https://example.invalid":env[k]}},createClient:()=>({auth:{getUser:async token=>({data:{user:token===A||token===B?{id:token}:null},error:null})}}),AwsClient,Request,Response,TextEncoder,TextDecoder,crypto:webcrypto,AbortSignal,fetch:async req=>{
  calls.push({url:req.url,method:req.method,condition:req.headers.get("if-none-match")});
  if(req.method==="PUT"){
    if(failWrite)return new Response("",{status:403});
    assert.equal(req.headers.get("if-none-match"),"*");
    if(objects.has(req.url))return new Response("",{status:412});
    objects.set(req.url,{text:await req.text(),hash:req.headers.get("x-amz-meta-sha256")});
    return new Response("",{status:200});
  }
  assert.equal(req.method,"GET");
  const o=objects.get(req.url);
  if(!o)return new Response("",{status:404});
  return new Response(badRead?o.text+" ":o.text,{status:200,headers:{"x-amz-meta-sha256":o.hash}});
}});
const req=(body,token=A,host=origin)=>handler(new Request("https://example.invalid",{method:"POST",headers:{origin:host,authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)}));
(async()=>{
  assert.equal((await req({action:"download"})).status,404);
  assert.equal((await req({action:"create",backup:sample},"unauthorized")).status,401);
  assert.equal((await req({action:"create",backup:sample},A,"https://wrong.invalid")).status,403);
  let before=calls.length;
  assert.equal((await req({action:"create",backup:sample,path:"other"})).status,400);
  assert.equal((await req({action:"create",backup:{...sample,tiekejai:null}})).status,400);
  assert.equal((await req({action:"create",backup:{...sample,gydymai:undefined}})).status,400);
  assert.equal(calls.length,before);
  badEnv=true;assert.equal((await req({action:"create",backup:sample})).status,503);badEnv=false;
  failWrite=true;assert.equal((await req({action:"create",backup:sample})).status,502);failWrite=false;
  let result=await req({action:"create",backup:sample});
  assert.equal(result.status,200);let out=await result.json();assert.equal(out.verified,true);assert.equal(out.existing,false);assert.equal(out.backup,undefined);
  assert.equal(objects.size,1);
  const old=structuredClone([...objects.values()][0]);
  const different=structuredClone(sample);different.vaistai.batches.b.qty_left=0;
  result=await req({action:"create",backup:different});out=await result.json();assert.equal(out.existing,true);assert.deepEqual([...objects.values()][0],old);
  result=await req({action:"download"});out=await result.json();assert.deepEqual(out.backup,sample);assert.equal(out.sha256,old.hash);
  assert.equal((await req({action:"download"},B)).status,404);
  result=await req({action:"create",backup:different},B);assert.equal(result.status,200);assert.equal(objects.size,2);
  assert.ok(calls.some(x=>x.url.endsWith("/"+B+"/first.json")));
  badRead=true;assert.equal((await req({action:"download"})).status,502);assert.equal((await req({action:"create",backup:sample})).status,502);badRead=false;
  assert.deepEqual([...objects.values()][0],old);
  assert.equal((await req({action:"create",backup:{...sample,gyvuliai:{...sample.gyvuliai,tooBig:"a".repeat(5*1024*1024+2000)}}})).status,413);
  assert.ok(calls.every(x=>["PUT","GET"].includes(x.method)&&x.url.includes("/vet-backups/account-backups/v1/")));
  // Browser capture: actual existing validator, missing or broken raw keys stop all uploads.
  const ui=fs.readFileSync(path.join(root,"js/cloud-backup.js"),"utf8");
  const backupCode=fs.readFileSync(path.join(root,"js/settings-backup.js"),"utf8");
  const validation=backupCode.slice(backupCode.indexOf("function backupObject"),backupCode.indexOf("let restoreCandidate"));
  const names=["gyvuliai","vaistai","gydymai","narkotiniai","tiekejai"];
  const values=new Map(names.map((x,i)=>[String(i),JSON.stringify(sample[x])]));
  let messages=[],uiCalls=[],downloads=0,confirmYes=true,loggedIn=true;
  const makeButton=()=>({disabled:false}),create=makeButton(),download=makeButton(),box={set textContent(v){messages=[];}};
  const source={...sample};
  const expectedHash=old.hash;
  const context={...Object.fromEntries(["STORE_A","STORE_M","STORE_T","STORE_N","STORE_SUP"].map((x,i)=>[x,String(i)])),
    $:id=>({"cloud-backup-create":create,"cloud-backup-download":download,"cloud-backup-status":box}[id]),
    localStorage:{getItem:k=>values.has(k)?values.get(k):null},
    navigator:{onLine:true},TextEncoder,crypto:webcrypto,Blob,URL:{createObjectURL:()=>"blob:synthetic",revokeObjectURL:()=>{}},
    document:{createElement:()=>({click(){downloads++;}})},setTimeout:()=>{},confirm:()=>confirmYes,msg:(b,cls,text)=>messages.push({cls,text}),
    window:{vetSupabase:{auth:{getSession:async()=>({data:{session:loggedIn?{user:{id:A,email:"test@example.invalid"}}:null}})},functions:{invoke:async(name,options)=>{uiCalls.push({name,body:structuredClone(options.body)});return {data:{ok:true,verified:true,existing:false,sha256:expectedHash,...(options.body.action==="download"?{backup:source}:{})}};}}}}
  };
  vm.runInNewContext(validation+"\n"+ui,context);
  assert.equal(uiCalls.length,0);
  values.delete("4");await create.onclick();assert.equal(uiCalls.length,0);
  values.set("4","corrupt");await create.onclick();assert.equal(uiCalls.length,0);
  values.set("4","[]");confirmYes=false;await create.onclick();assert.equal(uiCalls.length,0);
  confirmYes=true;loggedIn=false;await create.onclick();assert.equal(uiCalls.length,0);
  loggedIn=true;await create.onclick();assert.equal(uiCalls.length,1);assert.deepEqual(uiCalls[0].body.backup,sample);assert.equal(messages[0].cls,"ok");
  await download.onclick();assert.equal(downloads,1);assert.equal(create.disabled,false);
  const html=fs.readFileSync(path.join(root,"vetas3.html"),"utf8");
  for(const id of ["cloud-backup-create","cloud-backup-download","cloud-backup-status","r2-storage-check","restore-apply"])assert.equal(html.split('id="'+id+'"').length,2);
  assert.ok(html.indexOf('src="js/supabase.js"')<html.indexOf('src="js/cloud-backup.js"'));
  console.log("PASS: authenticated immutable whole backup, account isolation, missing/malformed/oversized data, corrupted readback, permission failures, exact restore JSON, browser confirmation and download");
})().catch(err=>{console.error(err);process.exitCode=1;});
