// No live network, database or credentials: execute the real Edge Function with mocked dependencies.
const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path"), vm=require("node:vm");
const {stripTypeScriptTypes}=require("node:module");
const source=fs.readFileSync(path.join(__dirname,"../supabase/functions/vmvt-registry/index.ts"),"utf8");
let handler,upstream,validAuth=true,calls=[],logs=[];
const ctx=vm.createContext({
  Deno:{serve:fn=>{handler=fn;},env:{get:()=>"synthetic"}},
  createClient:()=>({auth:{getUser:async()=>({data:{user:validAuth?{id:"synthetic"}:null},error:null})}}),
  fetch:async(url,options)=>{calls.push({url,options});if(upstream instanceof Error)throw upstream;return upstream;},
  Request,Response,URLSearchParams,AbortSignal,TextDecoder,Uint8Array,Error,
  console:{warn:(...args)=>logs.push(args)}
});
vm.runInContext(stripTypeScriptTypes(source.replace(/^import .*?;\n/m,"")),ctx);
const origin="https://vytautastverskis-sys.github.io";
const request=(body={type:"search",q:"TEST",page:1},headers={origin,authorization:"Bearer synthetic"})=>new Request("https://example.test/functions/v1/vmvt-registry",{method:"POST",headers,body:JSON.stringify(body)});
async function failure(status,error,upstreamStatus){
  const res=await handler(request());assert.equal(res.status,status);
  const out=await res.json();assert.equal(out.error,error);
  assert.equal(out.upstream_status,upstreamStatus);
  assert.doesNotMatch(JSON.stringify(out),/PRIVATE_UPSTREAM_BODY|synthetic/);
}
(async()=>{
  for(const s of [403,429,503]){
    upstream=new Response("PRIVATE_UPSTREAM_BODY",{status:s});await failure(502,"Registry upstream HTTP error",s);
  }
  upstream=new Response(null,{status:204});await failure(502,"Registry empty response",204);
  upstream=new Response("PRIVATE_UPSTREAM_BODY",{status:200});await failure(502,"Registry invalid JSON",200);
  upstream=new Response("{}",{headers:{"content-length":"3000000"}});await failure(502,"Registry response too large",200);
  upstream=Object.assign(new Error("PRIVATE_UPSTREAM_BODY"),{name:"TimeoutError"});await failure(502,"Registry request timed out",undefined);
  upstream=new Error("PRIVATE_UPSTREAM_BODY");await failure(502,"Registry request failed",undefined);
  upstream=Response.json({data:[{id:123456789}],total:1});const ok=await handler(request());assert.equal(ok.status,200);assert.equal((await ok.json()).total,1);
  assert.equal(calls.at(-1).url,"https://vetvaistai.vmvt.lt/api/med?q=TEST&page=1&limit=7&lang=lt");
  assert.equal(calls.at(-1).options.headers.Authorization,undefined);assert.equal(calls.at(-1).options.redirect,"error");
  const count=calls.length;
  assert.equal((await handler(request(undefined,{origin:"https://other.invalid",authorization:"Bearer synthetic"}))).status,403);
  validAuth=false;await failure(401,"Sign in required",undefined);assert.equal(calls.length,count);
  assert.doesNotMatch(JSON.stringify(logs),/PRIVATE_UPSTREAM_BODY|synthetic/);
  console.log("PASS: mock VMVT errors, safe HTTP diagnostics, valid response, origin/auth restrictions");
})().catch(err=>{console.error(err);process.exit(1)});
