// Fixed public VMVT routes only. Never forwards user credentials to VMVT.
import { createClient } from "npm:@supabase/supabase-js@2";
const BASE = "https://vetvaistai.vmvt.lt";
const ID = /^\d{6,15}$/;
const DOC = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const allowed = origin === "https://vytautastverskis-sys.github.io" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers = {"Access-Control-Allow-Origin": allowed ? origin : "https://vytautastverskis-sys.github.io", "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Cache-Control":"no-store"};
  const reply=(status:number, error:string)=>Response.json({error},{status,headers});
  if(origin&&!allowed) return reply(403,"Origin not allowed");
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,"POST required");
  try {
    const auth=req.headers.get("authorization")||"";
    if(!auth.startsWith("Bearer "))return reply(401,"Sign in required");
    const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false}});
    const {data,error}=await client.auth.getUser(auth.slice(7));
    if(error||!data.user)return reply(401,"Sign in required");
    const {type,q,page,id,doc}=await req.json();
    let path:string;
    if(type==="search"&&typeof q==="string"&&q.trim().length>=2&&q.length<=180&&/^[1-9]\d{0,2}$/.test(String(page))) {
      path="/api/med?"+new URLSearchParams({q:q.trim(),page:String(page),limit:"7",lang:"lt"});
    } else if(type==="card"&&ID.test(String(id))) {
      path="/api/med/"+id+"?lang=lt";
    } else if(type==="document"&&ID.test(String(id))&&DOC.test(String(doc))) {
      path="/doc/"+id+"/"+doc+"?preview";
    } else return reply(400,"Invalid registry request");
    const pdf=type==="document",max=pdf?25*1024*1024:2*1024*1024;
    const upstream=await fetch(BASE+path,{redirect:"error",signal:AbortSignal.timeout(18000),headers:{Accept:pdf?"application/pdf":"application/json"}});
    if(!upstream.ok||Number(upstream.headers.get("content-length"))>max||!upstream.body)return reply(502,"Registry unavailable");
    const reader=upstream.body.getReader(), chunks:Uint8Array[]=[];let size=0;
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();return reply(502,"Registry response too large");}chunks.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
    if(pdf){
      if(new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")return reply(502,"Registry did not return PDF");
      return new Response(bytes,{headers:{...headers,"Content-Type":"application/pdf"}});
    }
    const json=JSON.parse(new TextDecoder().decode(bytes));
    return Response.json(json,{headers});
  }catch{return reply(502,"Registry request failed");}
});
