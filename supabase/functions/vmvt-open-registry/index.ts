// Isolated integration with Lithuania's open VMVT dataset (CC BY 4.0).
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1";
const SOURCE="https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/Medikamentas";
const ID=/^\d{6,15}$/;
const REV=/^[a-f0-9-]{36}$/i;
const HASH=/^[a-f0-9]{64}$/;
const MAX_PDF=10*1024*1024;
type Row=Record<string,unknown>;
const txt=(v:unknown)=>typeof v==="string"?v:"";
const term=(v:string)=>encodeURIComponent(JSON.stringify(v));
async function rows(query:string):Promise<Row[]>{
  const response=await fetch(SOURCE+"?"+query+"&format(json)",{
    headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)throw Error("Open data HTTP "+response.status);
  const buffer=await response.arrayBuffer();
  if(buffer.byteLength>2*1024*1024)throw Error("Open data response too large");
  const payload=JSON.parse(new TextDecoder().decode(buffer));
  if(!Array.isArray(payload._data))throw Error("Invalid open data response");
  return payload._data.filter((r:Row)=>r&&ID.test(txt(r.med_id))&&REV.test(txt(r._revision))&&txt(r.medikamento_pavadinimas)&&txt(r.med_registracijos_numeris));
}
function summary(r:Row){return {id:r.med_id,name:r.medikamento_pavadinimas,code:r.med_registracijos_numeris,holder:r.med_registruotojas,status:r.registracijos_statusas};}
function card(r:Row){
  // The flattened source cannot safely associate tissue, route, species and duration.
  return {...summary(r),date:txt(r.med_registracijos_data),extension:{name:txt(r.vaisto_forma)},legal:{name:txt(r.vaisto_klasifikacija)},holder:{name:txt(r.med_registruotojas)},status:{name:txt(r.registracijos_statusas)},classif:[{value:txt(r.atcvet_kodas)}],ingredients:[{substance:{name:txt(r.veiklioji_medziaga)}}],indications:[{text:[txt(r.indikacijos)]}],packs:[{id:txt(r.pakuociu_id),name:txt(r.pakuociu_pavadinimai)}],routes:[],documents:[],openData:{revision:txt(r._revision),source:"https://data.gov.lt/datasets/5343/",license:"CC BY 4.0",raw:r}};
}
async function exact(id:string){
  const found=await rows("med_id="+term(id)+"&limit(2)");
  if(found.length!==1||found[0].med_id!==id)throw Error("Registry identity not uniquely found");
  return card(found[0]);
}
function r2store(user:string,id:string,revision:string){
  const endpoint=(Deno.env.get("R2_ENDPOINT")||"").trim();
  const accessKeyId=(Deno.env.get("R2_REGISTRY_ACCESS_KEY_ID")||"").trim();
  const secretAccessKey=(Deno.env.get("R2_REGISTRY_SECRET_ACCESS_KEY")||"").trim();
  if(!/^https:\/\/[a-f0-9]{32}\.eu\.r2\.cloudflarestorage\.com\/?$/i.test(endpoint)||!accessKeyId||!secretAccessKey)throw Error("R2 configuration unavailable");
  const client=new AwsClient({accessKeyId,secretAccessKey,service:"s3",region:"auto",retries:0});
  const base=endpoint.replace(/\/$/,"")+"/vet-registry/accounts/"+user+"/preparations/"+id+"/"+revision+"/";
  return async(method:string,key:string,body?:Uint8Array|string,type="application/json")=>{
    const signed=await client.sign(base+key,{method,redirect:"error",...(body===undefined?{}:{body,headers:{"Content-Type":type}})});
    return fetch(signed,{redirect:"error",signal:AbortSignal.timeout(20000)});
  };
}
async function digest(bytes:Uint8Array){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),n=>n.toString(16).padStart(2,"0")).join("");}
Deno.serve(async req=>{
  const origin=req.headers.get("origin")||"";
  const allowed=origin==="https://vytautastverskis-sys.github.io"||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers={"Access-Control-Allow-Origin":allowed?origin:"https://vytautastverskis-sys.github.io","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
  const reply=(status:number,body:unknown)=>Response.json(body,{status,headers});
  if(origin&&!allowed)return reply(403,{error:"Origin not allowed"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{error:"POST required"});
  try{
    const token=req.headers.get("authorization")||"";
    if(!token.startsWith("Bearer "))return reply(401,{error:"Sign in required"});
    const client=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_ANON_KEY")!,{auth:{persistSession:false}});
    const {data,error}=await client.auth.getUser(token.slice(7));
    if(error||!data.user||!REV.test(data.user.id))return reply(401,{error:"Sign in required"});
    const multipart=req.headers.get("content-type")?.startsWith("multipart/form-data");
    const declared=Number(req.headers.get("content-length")||0);
    if(declared>(multipart?MAX_PDF+65536:4096))return reply(413,{error:"Request too large"});
    let body:Row;let file:File|null=null;
    if(multipart){
      const reader=req.body?.getReader();if(!reader)return reply(400,{error:"Invalid PDF"});
      let size=0;const chunks:Uint8Array[]=[];
      try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_PDF+65536){await reader.cancel();return reply(413,{error:"Request too large"});}chunks.push(value);}}finally{reader.releaseLock();}
      const f=await new Response(new Blob(chunks),{headers:{"Content-Type":req.headers.get("content-type")!}}).formData();body=Object.fromEntries(f.entries());file=body.file instanceof File?body.file:null;
    }else{const raw=await req.text();if(raw.length>4096)return reply(413,{error:"Request too large"});body=JSON.parse(raw);}
    const type=txt(body.type),id=txt(body.id),revision=txt(body.revision);
    if(type==="search"){
      const q=txt(body.q).trim().replace(/\*+$/,"").trim(),page=Number(body.page||1);
      if(q.length<2||q.length>180||!Number.isInteger(page)||page<1||page>100)return reply(400,{error:"Invalid registry request"});
      const field=/^(LT|EU)\//i.test(q)?"med_registracijos_numeris":"medikamento_pavadinimas";
      const title=q[0].toLocaleUpperCase("lt")+q.slice(1).toLocaleLowerCase("lt");
      let found=await rows(field+".contains("+term(q)+")&limit(8)"+(page>1?"&offset("+((page-1)*7)+")":""));
      if(!found.length&&title!==q&&field==="medikamento_pavadinimas")found=await rows(field+".contains("+term(title)+")&limit(8)"+(page>1?"&offset("+((page-1)*7)+")":""));
      return reply(200,{data:found.slice(0,7).map(summary),total:(page-1)*7+found.length});
    }
    if(!ID.test(id))return reply(400,{error:"Invalid registry request"});
    if(type==="card")return reply(200,await exact(id));
    if(!REV.test(revision))return reply(400,{error:"Invalid registry revision"});
    const send=r2store(data.user.id,id,revision);
    if(type==="save"){
      const record=await exact(id);
      if(record.openData.revision!==revision)return reply(409,{error:"Registry changed; search again"});
      const raw=JSON.stringify(record);
      const put=await send("PUT","record.json",raw);
      if(!put.ok)throw Error("R2 write failed");
      const get=await send("GET","record.json");
      if(!get.ok||await get.text()!==raw)throw Error("R2 verification failed");
      return reply(200,{ok:true});
    }
    // A verified, previously selected record must exist before attaching any PDF.
    const exists=await send("GET","record.json");
    if(!exists.ok)return reply(409,{error:"Save registry card first"});
    if(type==="pdf-upload"){
      if(!file||body.confirmed!=="yes"||file.size<5||file.size>MAX_PDF||await file.slice(0,5).text()!=="%PDF-")return reply(400,{error:"Invalid PDF"});
      const bytes=new Uint8Array(await file.arrayBuffer()),hash=await digest(bytes);
      const put=await send("PUT","pdf/"+hash+".pdf",bytes,"application/pdf");
      if(!put.ok)throw Error("R2 write failed");
      const get=await send("GET","pdf/"+hash+".pdf");
      if(!get.ok||await digest(new Uint8Array(await get.arrayBuffer()))!==hash)throw Error("R2 verification failed");
      const manifest={hash,name:file.name.slice(0,180),size:file.size,source:"user-confirmed",storedAt:new Date().toISOString()};
      const pointer=await send("PUT","pdf/latest.json",JSON.stringify(manifest));
      if(!pointer.ok)throw Error("R2 PDF metadata write failed");
      return reply(200,manifest);
    }
    if(type==="pdf-download"){
      const pointer=await send("GET","pdf/latest.json");
      if(pointer.status===404)return reply(404,{error:"PDF not yet saved"});
      if(!pointer.ok)throw Error("R2 metadata read failed");
      const m=await pointer.json();
      if(!HASH.test(txt(m.hash))||!Number.isInteger(m.size)||m.size<5||m.size>MAX_PDF)throw Error("Invalid saved PDF metadata");
      const get=await send("GET","pdf/"+m.hash+".pdf");
      if(!get.ok)throw Error("R2 PDF read failed");
      const bytes=new Uint8Array(await get.arrayBuffer());
      if(bytes.length!==m.size||await digest(bytes)!==m.hash)throw Error("R2 verification failed");
      return new Response(bytes,{headers:{...headers,"Content-Type":"application/octet-stream","X-Content-Type-Options":"nosniff"}});
    }
    return reply(400,{error:"Invalid registry request"});
  }catch(e){
    const detail=e instanceof Error?e.message:"";
    return reply(502,{error:/^(Open data HTTP \d{3}|Open data response too large|Invalid open data response|Registry identity not uniquely found|R2 configuration unavailable|R2 (write|verification|PDF metadata write|metadata read|PDF read) failed|Invalid saved PDF metadata)$/.test(detail)?detail:"Registry request failed"});
  }
});
