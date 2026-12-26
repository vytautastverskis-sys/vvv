import { createClient } from "npm:@supabase/supabase-js@2";

// Owner-only EMA UPD public document retrieval. No direct stock, DB or R2 writes.
const BASE = "https://spor.azure-api.net/upd/public/v4/";
const PRODUCT_ID = /^\d{6,15}$/;
const SCOPE = "api://euema.onmicrosoft.com/upd-apim-secured/.default";
const ORIGIN = "https://vytautastverskis-sys.github.io";
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const TOKEN_URL = /^https:\/\/login\.microsoftonline\.com\/[a-f0-9-]{36}\/oauth2\/v2\.0\/token$/i;
const MIB = 1024 * 1024;
type Json = any;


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
const text=(v:unknown)=>typeof v==="string"?v:"";
const short=(v:unknown,max=240)=>text(v).slice(0,max);
const arr=(v:unknown):Json[]=>Array.isArray(v)?v:[];
function reg(v:unknown){
  // National marketing authorisation number and its explicitly indicated pack range.
  const s=text(v).trim().toUpperCase().replace(/\s*\/\s*/g,"/");
  const lt=s.match(/^(LT\/\d+\/\d+\/\d+)(?:(?:\s+|\/)\d{3}(?:\s*[-–]\s*\d{3})?)?$/);
  if(lt)return lt[1];
  return /^EU\/\d+\/\d+\/\d+(?:\/\d+)?$/.test(s)?s:"";
}
function registeredFor(bundle:Json,id:string,code:string){
  if(bundle?.resourceType!=="Bundle"||!Array.isArray(bundle.entry))return null;
  const rows=bundle.entry.map((e:Json)=>e?.resource);
  const product=rows.find((r:Json)=>r?.resourceType==="MedicinalProductDefinition"&&r.id===id);
  if(!product)return null;
  const auth=rows.filter((r:Json)=>r?.resourceType==="RegulatedAuthorization"&&
    (Array.isArray(r.subject)?r.subject:[r.subject]).some((s:Json)=>s?.reference==="MedicinalProductDefinition/"+id));
  const exact=auth.flatMap((r:Json)=>Array.isArray(r.identifier)?r.identifier:[r.identifier])
    .map((i:Json)=>text(i?.value)).find((v:string)=>reg(v)===code);
  if(!exact)return null;
  const name=arr(product.name).map(n=>short(n?.productName)).find(Boolean)||"";
  return {id,name,registration:exact};
}
function summary(d:Json){
  const a=attachments(d).find(lt);
  const type=short(d?.type?.text)||arr(d?.type?.coding).map(c=>short(c?.display)||short(c?.code)).filter(Boolean).join(" / ").slice(0,240);
  return {id:d.id,title:short(a?.title)||short(d.description)||type||"EMA dokumentas",
    type,date:short(a?.creation||d.date,32),version:short(d.meta?.versionId,80)};
}
let tokenCache:{value:string;until:number}|null=null;
let tokenPending:Promise<string>|null=null;
async function getToken(){
  if(tokenCache&&tokenCache.until>Date.now())return tokenCache.value;
  if(tokenPending)return tokenPending;
  tokenPending=(async()=>{
    const client=Deno.env.get("UPD_CLIENT_ID")?.trim()||"",secret=Deno.env.get("UPD_CLIENT_SECRET")||"",
      endpoint=Deno.env.get("UPD_TOKEN_ENDPOINT")?.trim()||"",scope=Deno.env.get("UPD_SCOPE")?.trim()||"";
    if(!UUID.test(client)||!secret||!TOKEN_URL.test(endpoint)||scope!==SCOPE)throw Error("configuration");
    const result=await json(endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:client,client_secret:secret,scope,grant_type:"client_credentials"})},64*1024);
    if(!result.value)throw Error("OAuth HTTP "+result.http);
    const access=result.value.access_token;
    if(typeof access!=="string"||access.length<20||access.length>16000)throw Error("invalid token");
    const seconds=Number(result.value.expires_in);
    if(Number.isFinite(seconds)&&seconds>120)tokenCache={value:access,until:Date.now()+Math.min(seconds-60,1800)*1000};
    return access;
  })();
  try{return await tokenPending;}finally{tokenPending=null;}
}
async function ema(path:string,token:string,limit:number){
  const result=await json(BASE+path,{headers:{Accept:"application/fhir+json",Authorization:"Bearer "+token}},limit);
  if(!result.value){if(result.http===401)tokenCache=null;throw Error("EMA HTTP "+result.http);}
  return result.value;
}
async function verifiedList(id:string,code:string,token:string){
  const bundle=await ema("MedicinalProductDefinition/"+id+"/$everything",token,6*MIB);
  const product=registeredFor(bundle,id,code);
  if(!product)throw Error("registration not verified");
  const url=new URLSearchParams({related:"MedicinalProductDefinition/"+id,_summary:"true"});
  const docs=await ema("DocumentReference?"+url,token,2*MIB);
  if(docs?.resourceType!=="Bundle"||(!Array.isArray(docs.entry)&&docs.total!==0))throw Error("invalid document list");
  const documents=arr(docs.entry).map(e=>e?.resource).filter(d=>d?.resourceType==="DocumentReference"&&UUID.test(d.id)&&d.status==="current"&&attachments(d).some(lt)).map(summary);
  return {product,documents,partial:arr(docs.link).some(l=>l?.relation==="next")};
}
Deno.serve(async req=>{
  const origin=req.headers.get("origin");
  const headers={"Access-Control-Allow-Origin":ORIGIN,"Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
  const reply=(status:number,body:unknown)=>Response.json(body,{status,headers});
  if(origin&&origin!==ORIGIN)return reply(403,{error:"origin"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{error:"method"});
  const bearer=req.headers.get("authorization")||"";
  if(!bearer.startsWith("Bearer "))return reply(401,{error:"signin"});
  try {
    const sb=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error}=await sb.auth.getUser(bearer.slice(7));
    if(error||!data.user)return reply(401,{error:"signin"});
    const owner=Deno.env.get("UPD_ALLOWED_USER_ID")?.trim()||"";
    if(!UUID.test(owner)||data.user.id!==owner)return reply(403,{error:"owner"});
    if(Number(req.headers.get("content-length")||0)>4096)return reply(413,{error:"request size"});
    const raw=await req.text();if(raw.length>4096)return reply(413,{error:"request size"});
    const body=JSON.parse(raw),id=text(body?.id),code=reg(body?.registration),type=text(body?.type);
    if(!PRODUCT_ID.test(id)||!code||!["list","pdf"].includes(type))return reply(400,{error:"invalid request"});
    if(type==="pdf"&&!UUID.test(text(body.doc)))return reply(400,{error:"invalid request"});
    const token=await getToken();
    const result=await verifiedList(id,code,token);
    if(type==="list")return reply(200,{ok:true,...result});
    const selected=result.documents.find(d=>d.id===body.doc);
    if(!selected||selected.version!==text(body.version)||selected.date!==text(body.date))return reply(409,{error:"document changed"});
    const doc=await ema("DocumentReference/"+selected.id,token,16*MIB);
    if(doc?.resourceType!=="DocumentReference"||doc.id!==selected.id||doc.status!=="current"||summary(doc).version!==selected.version||summary(doc).date!==selected.date)
      return reply(409,{error:"document changed"});
    const attachment=attachments(doc).find(a=>lt(a)&&a.contentType==="application/pdf"&&typeof a.data==="string");
    if(!attachment||attachment.data.length>Math.ceil(10*MIB/3)*4)return reply(422,{error:"no valid PDF"});
    const binary=atob(attachment.data);
    if(binary.length>10*MIB||!binary.startsWith("%PDF-"))return reply(422,{error:"no valid PDF"});
    const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
    return new Response(bytes,{headers:{...headers,"Content-Type":"application/pdf","X-Content-Type-Options":"nosniff"}});
  }catch(e){
    const reason=e instanceof Error?e.message:"";
    return reply(502,{error:/^(OAuth HTTP \d{3}|EMA HTTP \d{3}|registration not verified|invalid document list|configuration|size|invalid token)$/.test(reason)?reason:"connection or format"});
  }
});
