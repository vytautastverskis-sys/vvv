// Mocked dependencies: test the actual Edge Function without cloud credentials or writes.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {stripTypeScriptTypes}=require("node:module"),{randomUUID}=require("node:crypto");
const source=fs.readFileSync(path.join(__dirname,"../supabase/functions/r2-registry-check/index.ts"),"utf8");
let handler,authenticated=true,mode="ok",calls=[],objects=new Map(),configs=[];
const env={R2_ENDPOINT:"https://0123456789abcdef0123456789abcdef.eu.r2.cloudflarestorage.com",R2_REGISTRY_ACCESS_KEY_ID:"MOCK_ACCESS",R2_REGISTRY_SECRET_ACCESS_KEY:"MOCK_SECRET"};
class MockAws{
 constructor(config){configs.push(config);}
 async sign(url,options){return new Request(url,options);}
}
const ctx=vm.createContext({
 Deno:{serve:fn=>handler=fn,env:{get:k=>env[k]||""}},
 createClient:()=>({auth:{getUser:async()=>({data:{user:authenticated?{id:"synthetic-user"}:null},error:null})}}),
 AwsClient:MockAws,Request,Response,AbortSignal,crypto:{randomUUID},
 fetch:async(req,opts)=>{
   calls.push({url:req.url,method:req.method,redirect:opts.redirect});
   assert.match(req.url,/^https:\/\/0123456789abcdef0123456789abcdef\.eu\.r2\.cloudflarestorage\.com\/vet-registry\/_vet_diagnostics\/[\da-f-]{36}\.txt$/);
   assert.equal(opts.redirect,"error");
   if(req.method==="PUT"){
     if(mode==="write403")return new Response("MOCK_SECRET",{status:403});
     objects.set(req.url,await req.text());return new Response("",{status:200});
   }
   if(req.method==="GET"){
     if(mode==="read403")return new Response("MOCK_SECRET",{status:403});
     if(mode==="wrong")return new Response("wrong");
     return new Response(objects.get(req.url));
   }
   if(req.method==="DELETE"){
     if(mode==="cleanup403")return new Response("MOCK_SECRET",{status:403});
     objects.delete(req.url);return new Response(null,{status:204});
   }
   throw Error("Unexpected request");
 }
});
vm.runInContext(stripTypeScriptTypes(source.replace(/^import .*?;\n/gm,"")),ctx);
const origin="https://vytautastverskis-sys.github.io";
const request=(body={type:"check"},headers={origin,authorization:"Bearer synthetic"})=>new Request("https://example.test/functions/v1/r2-registry-check",{method:"POST",headers,body:JSON.stringify(body)});
async function call(body,headers){const r=await handler(request(body,headers)); const data=await r.json();assert.doesNotMatch(JSON.stringify(data),/MOCK_ACCESS|MOCK_SECRET|synthetic-user|cloudflarestorage/);return {status:r.status,data};}
(async()=>{
  assert.deepEqual(await call(),{status:200,data:{ok:true,write:true,read:true,cleanup:true}});
  assert.deepEqual(calls.map(c=>c.method),["PUT","GET","DELETE"]);
  assert.equal(objects.size,0); assert.equal(configs[0].service,"s3");assert.equal(configs[0].region,"auto");
  const count=calls.length;
  assert.equal((await call({type:"check",bucket:"vet-backups"})).status,400);
  assert.equal((await call(undefined,{origin:"https://other.invalid",authorization:"Bearer synthetic"})).status,403);
  authenticated=false;assert.equal((await call()).status,401);authenticated=true;
  const endpoint=env.R2_ENDPOINT; env.R2_ENDPOINT="https://example.invalid";assert.equal((await call()).data.error,"R2 endpoint invalid");env.R2_ENDPOINT=endpoint;
  const secret=env.R2_REGISTRY_SECRET_ACCESS_KEY;env.R2_REGISTRY_SECRET_ACCESS_KEY="";assert.equal((await call()).data.error,"R2 secrets missing");env.R2_REGISTRY_SECRET_ACCESS_KEY=secret;
  assert.equal(calls.length,count);
  mode="write403";let result=await call();assert.equal(result.data.stage,"write");assert.equal(result.data.r2_status,403);assert.equal(calls.at(-1).method,"PUT");
  mode="read403";result=await call();assert.equal(result.data.stage,"read");assert.equal(result.data.r2_status,403);assert.equal(result.data.cleanup,true);assert.equal(objects.size,0);
  mode="wrong";result=await call();assert.equal(result.data.stage,"verify");assert.equal(result.data.cleanup,true);assert.equal(objects.size,0);
  mode="cleanup403";result=await call();assert.equal(result.data.stage,"cleanup");assert.equal(result.data.r2_status,403);assert.equal(result.data.cleanup,false);assert.equal(objects.size,1);
  console.log("PASS: R2 read/write/delete round trip, restrictive endpoint, private bucket, auth, safe errors");
})().catch(err=>{console.error(err);process.exit(1);});
