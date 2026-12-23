// R2 smoke test: authenticated, fixed bucket, no veterinary or customer data.
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1";
const BUCKET = "vet-registry";
const ENDPOINT = /^https:\/\/[a-f0-9]{32}\.eu\.r2\.cloudflarestorage\.com\/?$/i;
const TEST_TEXT = "Vet registry R2 connection test v1\n";
Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const allowed = origin === "https://vytautastverskis-sys.github.io" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers = {"Access-Control-Allow-Origin": allowed ? origin : "https://vytautastverskis-sys.github.io", "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Cache-Control":"no-store"};
  const reply=(status:number,body:Record<string,unknown>)=>Response.json(body,{status,headers});
  if(origin&&!allowed)return reply(403,{error:"Origin not allowed"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{error:"POST required"});
  try {
    const auth=req.headers.get("authorization")||"";
    if(!auth.startsWith("Bearer "))return reply(401,{error:"Sign in required"});
    const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false}});
    const {data,error}=await client.auth.getUser(auth.slice(7));
    if(error||!data.user)return reply(401,{error:"Sign in required"});
    let body;
    try{body=await req.json();}catch{return reply(400,{error:"Invalid R2 check request"});}
    if(!body||body.type!=="check"||Object.keys(body).length!==1)return reply(400,{error:"Invalid R2 check request"});
    const endpoint=(Deno.env.get("R2_ENDPOINT")||"").trim();
    const accessKeyId=(Deno.env.get("R2_REGISTRY_ACCESS_KEY_ID")||"").trim();
    const secretAccessKey=(Deno.env.get("R2_REGISTRY_SECRET_ACCESS_KEY")||"").trim();
    if(!endpoint||!accessKeyId||!secretAccessKey)return reply(503,{error:"R2 secrets missing"});
    // Restrict credentials to the EU R2 S3 API. No request-supplied URLs or object names.
    if(!ENDPOINT.test(endpoint))return reply(503,{error:"R2 endpoint invalid"});
    const r2=new AwsClient({accessKeyId,secretAccessKey,service:"s3",region:"auto",retries:0});
    const url=endpoint.replace(/\/$/,"")+"/"+BUCKET+"/_vet_diagnostics/"+crypto.randomUUID()+".txt";
    let created=false,readVerified=false,stage="write",status=0,cleanupStatus=0;
    async function send(method:string,body?:string){
      const signed=await r2.sign(url,{method,redirect:"error",...(body===undefined?{}:{body,headers:{"Content-Type":"text/plain; charset=utf-8"}})});
      return fetch(signed,{redirect:"error",signal:AbortSignal.timeout(10000)});
    }
    try {
      const put=await send("PUT",TEST_TEXT);
      status=put.status;
      if(put.ok){
        created=true;stage="read";
        const get=await send("GET");
        status=get.status;
        if(get.ok){
          // The object key is freshly generated and its content must match exactly.
          const content=await get.text();
          readVerified=content===TEST_TEXT;
          if(!readVerified)stage="verify";
        }
      }
    }catch{status=0;}
    finally {
      // Only remove this invocation's newly created, synthetic test object.
      if(created){
        try{const del=await send("DELETE");cleanupStatus=del.status;}
        catch{cleanupStatus=0;}
      }
    }
    const cleaned=cleanupStatus>=200&&cleanupStatus<300;
    if(readVerified&&cleaned)return reply(200,{ok:true,write:true,read:true,cleanup:true});
    // Fixed labels and numeric HTTP statuses only; no signed URLs, secrets or response bodies.
    return reply(502,{error:"R2 connection test failed",stage:readVerified?"cleanup":stage,r2_status:readVerified?cleanupStatus:status,cleanup:created?cleaned:null});
  }catch{return reply(502,{error:"R2 connection test failed",stage:"connection",r2_status:0});}
});
