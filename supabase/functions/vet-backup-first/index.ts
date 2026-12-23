// One immutable, full accounting backup per authenticated user. No automatic restore or deletion.
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1";
const BUCKET = "vet-backups", MAX = 5 * 1024 * 1024;
const ENDPOINT = /^https:\/\/[a-f0-9]{32}\.eu\.r2\.cloudflarestorage\.com\/?$/i;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const HASH = /^[a-f0-9]{64}$/;
const object = (v: any) => v !== null && typeof v === "object" && !Array.isArray(v);
const rows = (v: any) => Array.isArray(v) && v.every(object);
const records = (v: any) => object(v) && Object.values(v).every(object);
const exact = (v: any, keys: string[]) => object(v) && Object.keys(v).length === keys.length && keys.every(k=>Object.hasOwn(v,k));
function valid(b: any) {
  if (!exact(b,["gyvuliai","vaistai","gydymai","narkotiniai","tiekejai"])) return false;
  const a=b.gyvuliai,m=b.vaistai,t=b.gydymai,n=b.narkotiniai,s=b.tiekejai;
  if (!object(a)||!records(a.farms)||!records(a.animals)||!object(m)||!records(m.catalog)||!records(m.batches)||!rows(m.movements)||!object(t)||!rows(t.treatments)||!object(n)||!rows(n.pending)||!rows(n.rejected)||!rows(n.corrections)||!rows(s)) return false;
  if (n.withdrawals!==undefined&&!rows(n.withdrawals)||n.dismissedAlerts!==undefined&&!Array.isArray(n.dismissedAlerts)) return false;
  if (Object.values(a.animals).some((r:any)=>typeof r.number!=="string"||!r.number)) return false;
  if (Object.values(m.batches).some((r:any)=>typeof r.name!=="string"||typeof r.unit!=="string"||!Number.isFinite(Number(r.qty_left))||Number(r.qty_left)<0)) return false;
  if (t.treatments.some((r:any)=>r.meds!==undefined&&!rows(r.meds))||m.movements.some((r:any)=>r.qty!==undefined&&!Number.isFinite(Number(r.qty)))) return false;
  if (n.pending.some((r:any)=>!r.id||!r.treatment_id||!r.batchId||!Number.isFinite(Number(r.qty))||Number(r.qty)<=0)||n.corrections.some((r:any)=>r.qty!==undefined&&!Number.isFinite(Number(r.qty)))||n.withdrawals?.some((r:any)=>!r.id)) return false;
  return s.every((r:any)=>r.id&&r.name&&r.company_code);
}
async function limited(message: Request|Response, limit: number) {
  const len=Number(message.headers.get("content-length"));
  if (Number.isFinite(len)&&len>limit) throw new Error("too-large");
  const reader=message.body?.getReader();
  if (!reader) throw new Error("missing-body");
  const decoder=new TextDecoder("utf-8",{fatal:true});
  let total=0, text="";
  try {
    while (true) {
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>limit){await reader.cancel();throw new Error("too-large");}
      text+=decoder.decode(value,{stream:true});
    }
    return text+decoder.decode();
  } finally { reader.releaseLock(); }
}
async function sha(text:string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,"0")).join("");
}
Deno.serve(async (req:Request) => {
  const origin=req.headers.get("origin")||"";
  const allowed=origin==="https://vytautastverskis-sys.github.io"||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers={"Access-Control-Allow-Origin":allowed?origin:"https://vytautastverskis-sys.github.io","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
  const reply=(status:number,body:Record<string,unknown>)=>Response.json(body,{status,headers});
  if(origin&&!allowed)return reply(403,{error:"Origin not allowed"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{error:"POST required"});
  try {
    const auth=req.headers.get("authorization")||"";
    if(!auth.startsWith("Bearer "))return reply(401,{error:"Sign in required"});
    const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false}});
    const {data,error}=await client.auth.getUser(auth.slice(7));
    const user=data?.user;
    if(error||!user||!UUID.test(user.id))return reply(401,{error:"Sign in required"});
    let request;
    try { request=JSON.parse(await limited(req,MAX+1024)); }
    catch(e){return reply(e instanceof Error&&e.message==="too-large"?413:400,{error:e instanceof Error&&e.message==="too-large"?"Backup too large":"Invalid backup"});}
    const create=request?.action==="create", download=request?.action==="download";
    if(!(create&&exact(request,["action","backup"])||download&&exact(request,["action"])))return reply(400,{error:"Invalid backup"});
    const endpoint=(Deno.env.get("R2_ENDPOINT")||"").trim(),accessKeyId=(Deno.env.get("R2_BACKUPS_ACCESS_KEY_ID")||"").trim(),secretAccessKey=(Deno.env.get("R2_BACKUPS_SECRET_ACCESS_KEY")||"").trim();
    if(!ENDPOINT.test(endpoint)||!accessKeyId||!secretAccessKey)return reply(503,{error:"Backup configuration missing"});
    const r2=new AwsClient({accessKeyId,secretAccessKey,service:"s3",region:"auto",retries:0});
    // Fixed private bucket and server-derived account path, never a request-supplied path.
    const url=endpoint.replace(/\/$/,"")+"/"+BUCKET+"/account-backups/v1/"+user.id+"/first.json";
    async function send(method:string, body?:string, hash?:string) {
      const signed=await r2.sign(url,{method,redirect:"error",...(body===undefined?{}:{body,headers:{"Content-Type":"application/json","If-None-Match":"*","x-amz-meta-sha256":hash!}})});
      return fetch(signed,{redirect:"error",signal:AbortSignal.timeout(15000)});
    }
    let existing=false, expected="";
    if(create){
      if(!valid(request.backup))return reply(400,{error:"Invalid backup"});
      const text=JSON.stringify(request.backup);
      if(new TextEncoder().encode(text).length>MAX)return reply(413,{error:"Backup too large"});
      expected=await sha(text);
      const put=await send("PUT",text,expected);
      if(put.status===412)existing=true;
      else if(!put.ok)return reply(502,{error:"Backup storage unavailable",stage:"write",r2_status:put.status});
    }
    const get=await send("GET");
    if(get.status===404&&download)return reply(404,{error:"Backup not found"});
    if(!get.ok)return reply(502,{error:"Backup storage unavailable",stage:"read",r2_status:get.status});
    let text,backup;
    try { text=await limited(get,MAX);backup=JSON.parse(text); }
    catch {return reply(502,{error:"Backup integrity check failed"});}
    const hash=await sha(text),storedHash=get.headers.get("x-amz-meta-sha256")||"";
    if(!valid(backup)||!HASH.test(storedHash)||storedHash!==hash||(create&&!existing&&expected!==hash))return reply(502,{error:"Backup integrity check failed"});
    return reply(200,{ok:true,verified:true,existing,sha256:hash,...(download?{backup}:{})});
  }catch{return reply(502,{error:"Backup storage unavailable"});}
});
