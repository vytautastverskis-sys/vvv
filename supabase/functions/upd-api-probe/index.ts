import { createClient } from "npm:@supabase/supabase-js@2";

// Temporary, owner-only read-only EMA UPD diagnostic. No stock, DB or R2 access.
const BASE = "https://spor.azure-api.net/upd/public/v4/";
const PRODUCT = "600000100467";
const SCOPE = "api://euema.onmicrosoft.com/upd-apim-secured/.default";
const ORIGIN = "https://vytautastverskis-sys.github.io";
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const TOKEN_URL = /^https:\/\/login\.microsoftonline\.com\/[a-f0-9-]{36}\/oauth2\/v2\.0\/token$/i;
const MIB = 1024 * 1024;
type Json = any;
type Result = {ok:boolean; stage:string; reason?:string; http?:number; oauth?:boolean; product?:boolean; documents?:number; language?:string; pdfBytes?:number};
let previous: {at:number; result:Result}|null = null;
let pending: Promise<Result>|null = null;

async function json(url:string, options:RequestInit, limit:number) {
  const res = await fetch(url, {...options, redirect:"error", signal:AbortSignal.timeout(18000)});
  if (!res.ok) {
    await res.body?.cancel();
    return {http:res.status, value:null};
  }
  if (Number(res.headers.get("content-length")||0) > limit) { await res.body?.cancel(); throw Error("size"); }
  const reader = res.body?.getReader();
  if(!reader) throw Error("invalid");
  const chunks:Uint8Array[] = [];
  let length=0;
  try {
    while(true) {
      const {done,value} = await reader.read();
      if(done) break;
      length+=value.byteLength;
      if(length>limit) {await reader.cancel(); throw Error("size");}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  const raw=new Uint8Array(length);
  let offset=0;
  for(const chunk of chunks){raw.set(chunk,offset); offset+=chunk.byteLength;}
  return {http:res.status,value:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw))};
}
function lt(attachment:Json) {
  return typeof attachment?.language==="string" && /^lt(?:-LT)?$/i.test(attachment.language);
}
function attachments(doc:Json):Json[] {
  return Array.isArray(doc?.content) ? doc.content.map((c:Json)=>c?.attachment).filter(Boolean) : [];
}
async function probe(env:(name:string)=>string|undefined):Promise<Result> {
  const result:Result={ok:false,stage:"configuration"};
  const client=env("UPD_CLIENT_ID")?.trim()||"";
  const secret=env("UPD_CLIENT_SECRET")||"";
  const endpoint=env("UPD_TOKEN_ENDPOINT")?.trim()||"";
  const scope=env("UPD_SCOPE")?.trim()||"";
  if(!UUID.test(client)||!secret||!TOKEN_URL.test(endpoint)||scope!==SCOPE) return {...result,reason:"missing_or_invalid_configuration"};
  try {
    result.stage="oauth";
    const token=await json(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:client,client_secret:secret,scope,grant_type:"client_credentials"})},64*1024);
    if(!token.value) return {...result,http:token.http,reason:"upstream_http"};
    const access=token.value.access_token;
    if(typeof access!=="string"||access.length<20||access.length>16000) return {...result,reason:"invalid_token"};
    result.oauth=true;
    const headers={Accept:"application/fhir+json",Authorization:"Bearer "+access};
    result.stage="product";
    const product=await json(BASE+"MedicinalProductDefinition/"+PRODUCT,{headers},MIB);
    if(!product.value) return {...result,http:product.http,reason:"upstream_http"};
    if(product.value.resourceType!=="MedicinalProductDefinition"||product.value.id!==PRODUCT) return {...result,reason:"unexpected_product"};
    result.product=true;
    result.stage="documents";
    const url=new URL(BASE+"DocumentReference");
    url.searchParams.set("related","MedicinalProductDefinition/"+PRODUCT);
    url.searchParams.set("_summary","true");
    const docs=await json(url.href,{headers},2*MIB);
    if(!docs.value) return {...result,http:docs.http,reason:"upstream_http"};
    if(docs.value.resourceType!=="Bundle"||!Array.isArray(docs.value.entry)) return {...result,reason:"unexpected_bundle"};
    const rows=docs.value.entry.map((e:Json)=>e?.resource).filter((d:Json)=>d?.resourceType==="DocumentReference"&&UUID.test(d.id)&&d.status==="current");
    result.documents=rows.length;
    const chosen=rows.find((d:Json)=>attachments(d).some(lt));
    if(!chosen) return {...result,reason:"no_current_lt_document_on_page"};
    result.stage="pdf";
    const doc=await json(BASE+"DocumentReference/"+chosen.id,{headers},16*MIB);
    if(!doc.value) return {...result,http:doc.http,reason:"upstream_http"};
    if(doc.value.resourceType!=="DocumentReference"||doc.value.id!==chosen.id||doc.value.status!=="current") return {...result,reason:"unexpected_document"};
    const att=attachments(doc.value).find(a=>lt(a)&&a.contentType==="application/pdf"&&typeof a.data==="string");
    if(!att) return {...result,reason:"no_lt_pdf_attachment"};
    if(att.data.length>Math.ceil(10*MIB/3)*4) return {...result,reason:"size"};
    const data=atob(att.data);
    if(data.length>10*MIB||!data.startsWith("%PDF-")) return {...result,reason:"invalid_pdf"};
    return {...result,ok:true,language:"lt",pdfBytes:data.length};
  } catch(e) {
    // Never return raw upstream messages; these may contain credentials.
    return {...result,reason:e instanceof Error&&e.message==="size"?"size":"connection_or_format"};
  }
}

Deno.serve(async req=>{
  const origin=req.headers.get("origin");
  const headers={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
  const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
  if(origin&&origin!==ORIGIN)return reply(403,{ok:false,stage:"origin"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{ok:false,stage:"method"});
  const token=req.headers.get("authorization")||"";
  if(!token.startsWith("Bearer "))return reply(401,{ok:false,stage:"signin"});
  try {
    const sb=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await sb.auth.getUser(token.slice(7));
    if(error||!data.user)return reply(401,{ok:false,stage:"signin"});
    // An additional owner restriction is required because the app's sign-up is public.
    const owner=Deno.env.get("UPD_ALLOWED_USER_ID")?.trim()||"";
    if(!UUID.test(owner))return reply(200,{ok:false,stage:"owner_configuration"});
    if(data.user.id!==owner)return reply(403,{ok:false,stage:"owner"});
    if(previous&&Date.now()-previous.at<60000)return reply(200,previous.result);
    if(!pending) pending=probe(name=>Deno.env.get(name)).then(result=>{previous={at:Date.now(),result};return result;}).finally(()=>{pending=null;});
    return reply(200,await pending);
  } catch {return reply(500,{ok:false,stage:"server"});}
});
