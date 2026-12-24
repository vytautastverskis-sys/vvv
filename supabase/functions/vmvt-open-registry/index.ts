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
// The public nginx gateway rejects %2F even inside query strings. In quoted
// registry registration numbers, a literal slash is a valid query character.
const term=(v:string)=>encodeURIComponent(JSON.stringify(v)).replace(/%2F/gi,"/");
function registrationPrefix(q:string){
  return q.match(/^(?:LT|EU)\s*\/\s*\d+(?:\s*\/\s*\d+){2}/i)?.[0]
    ?.replace(/\s+/g,"").toUpperCase();
}
function brandToken(q:string){return q.match(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/u)?.[0]||"";}
function folded(q:string){return q.normalize("NFKD").replace(/\p{M}/gu,"").toLocaleLowerCase("lt");}
async function publicJson(url:string){
  const response=await fetch(url,{
    headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)throw Error("Open data HTTP "+response.status);
  if(Number(response.headers.get("content-length")||0)>2*1024*1024)throw Error("Open data response too large");
  const buffer=await response.arrayBuffer();
  if(buffer.byteLength>2*1024*1024)throw Error("Open data response too large");
  return JSON.parse(new TextDecoder().decode(buffer));
}
function validRow(r:Row){return r&&ID.test(txt(r.med_id))&&REV.test(txt(r._revision))&&txt(r.medikamento_pavadinimas)&&txt(r.med_registracijos_numeris);}
async function rows(query:string):Promise<Row[]>{
  const payload=await publicJson(SOURCE+"?"+query+"&format(json)");
  if(!Array.isArray(payload._data))throw Error("Invalid open data response");
  return payload._data.filter(validRow);
}
// Read-only, compact public name index. Loaded on demand for searching;
// never put the whole index into a user's account, R2 or device. It is at most
// two bounded requests and cached only in edge-worker memory for ten minutes.
let publicIndex:{expires:number;data:Row[]}|null=null;
let indexPending:Promise<Row[]>|null=null;
async function getIndex():Promise<Row[]>{
  if(publicIndex&&publicIndex.expires>Date.now())return publicIndex.data;
  if(indexPending)return indexPending;
  indexPending=(async()=>{
    const fields="select(_id,_revision,med_id,medikamento_pavadinimas,med_registracijos_numeris,med_registruotojas,registracijos_statusas)";
    const first=await rows(fields+"&limit(3000)");
    const second=first.length===3000?await rows(fields+"&limit(3000)&offset(3000)"):[];
    const data=[...first,...second];
    publicIndex={expires:Date.now()+10*60*1000,data};return data;
  })();
  try{return await indexPending;}finally{indexPending=null;}
}
function distance(a:string,b:string):number{
  // Optimal string alignment: substitution, insertion, deletion and adjacent swap.
  const d=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i===0?j:j===0?i:0));
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
    d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
    if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])d[i][j]=Math.min(d[i][j],d[i-2][j-2]+1);
  }
  return d[a.length][b.length];
}
async function indexSearch(q:string,page:number){
  const registration=registrationPrefix(q),brand=folded(brandToken(q)),index=await getIndex();
  const exact=index.filter(r=>registration?txt(r.med_registracijos_numeris).toUpperCase().includes(registration):
    ID.test(q)?r.med_id===q:brand&&folded(txt(r.medikamento_pavadinimas)).includes(brand));
  if(exact.length||page>1||registration||ID.test(q)||brand.length<4||brand.length>40)
    return {data:exact.slice((page-1)*7,page*7).map(summary),total:exact.length,approximate:false};
  const needle=brand.replace(/[-\d]+$/,""),threshold=needle.length>=6?2:1;
  if(needle.length<4)return {data:[],total:0,approximate:false};
  const close=index.map(r=>{
    const token=folded(brandToken(txt(r.medikamento_pavadinimas)));
    const root=token.replace(/[-\d]+$/,"");
    return {r,score:Math.min(distance(needle,token),distance(needle,root))};
  }).filter(x=>x.score<=threshold).sort((a,b)=>a.score-b.score||txt(a.r.medikamento_pavadinimas).localeCompare(txt(b.r.medikamento_pavadinimas),"lt")).slice(0,7);
  return {data:close.map(x=>summary(x.r)),total:close.length,approximate:close.length>0};
}
// A separate, read-only catalogue for local matching. Fetch bounded pages only
// when explicitly requested; do not extend the existing search index or R2 state.
const CATALOG_PAGE=500;
const CATALOG_FIELDS="_id,_revision,med_id,medikamento_pavadinimas,med_registracijos_numeris,registracijos_statusas,vaisto_forma,vaisto_klasifikacija,pakuociu_id,pakuociu_pavadinimai,pakuociu_kiekiai,pakuociu_vienetai";
async function catalogPage(page:number){
  const payload=await publicJson(SOURCE+"?select("+CATALOG_FIELDS+")&sort(_id)&limit("+CATALOG_PAGE+")&offset("+((page-1)*CATALOG_PAGE)+")&format(json)");
  if(!Array.isArray(payload._data)||payload._data.length>CATALOG_PAGE)throw Error("Invalid open data response");
  // Keep the source's flattened packaging fields separate; never guess relationships.
  const data=payload._data.map((r:Row)=>{
    if(!validRow(r)||!REV.test(txt(r._id)))throw Error("Invalid open data response");
    const field=(k:string)=>typeof r[k]==="number"?String(r[k]):txt(r[k]);
    return {rowId:r._id,revision:r._revision,id:r.med_id,name:r.medikamento_pavadinimas,code:r.med_registracijos_numeris,status:field("registracijos_statusas"),form:field("vaisto_forma"),legal:field("vaisto_klasifikacija"),packIds:field("pakuociu_id"),packs:field("pakuociu_pavadinimai"),packQuantities:field("pakuociu_kiekiai"),packUnits:field("pakuociu_vienetai")};
  });
  return {version:1,page,data,next:data.length===CATALOG_PAGE,source:"https://data.gov.lt/datasets/5343/",license:"CC BY 4.0"};
}
function summary(r:Row){return {id:r.med_id,name:r.medikamento_pavadinimas,code:r.med_registracijos_numeris,holder:r.med_registruotojas,status:r.registracijos_statusas};}
function card(r:Row){
  // The flattened source cannot safely associate tissue, route, species and duration.
  return {...summary(r),date:txt(r.med_registracijos_data),extension:{name:txt(r.vaisto_forma)},legal:{name:txt(r.vaisto_klasifikacija)},holder:{name:txt(r.med_registruotojas)},status:{name:txt(r.registracijos_statusas)},classif:[{value:txt(r.atcvet_kodas)}],ingredients:[{substance:{name:txt(r.veiklioji_medziaga)}}],indications:[{text:[txt(r.indikacijos)]}],packs:[{id:txt(r.pakuociu_id),name:txt(r.pakuociu_pavadinimai)}],routes:[],documents:[],openData:{revision:txt(r._revision),source:"https://data.gov.lt/datasets/5343/",license:"CC BY 4.0",raw:r}};
}
async function exact(id:string){
  try{
    const found=await rows("med_id="+term(id)+"&limit(2)");
    if(found.length!==1||found[0].med_id!==id)throw Error("Registry identity not uniquely found");
    return card(found[0]);
  }catch(e){
    if(!(e instanceof Error)||e.message!=="Open data HTTP 400")throw e;
    // The documented object GET uses the official UUID, without a text filter.
    const matches=(await getIndex()).filter(r=>r.med_id===id);
    if(matches.length!==1||!REV.test(txt(matches[0]._id)))throw Error("Registry identity not uniquely found");
    const result=await publicJson(SOURCE+"/"+txt(matches[0]._id)+"?format(json)");
    if(!validRow(result)||result.med_id!==id)throw Error("Registry identity not uniquely found");
    return card(result);
  }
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
      // No user-supplied name in the upstream URL: truly case-insensitive
      // matching and typo suggestions against a bounded public metadata index.
      return reply(200,await indexSearch(q,page));
    }
    if(type==="catalog-page"){
      const page=Number(body.page);
      if(!Number.isInteger(page)||page<1||page>20)return reply(400,{error:"Invalid registry request"});
      return reply(200,await catalogPage(page));
    }
    if(type.startsWith("bundle-")){
      const endpoint=(Deno.env.get("R2_ENDPOINT")||"").trim();
      const accessKeyId=(Deno.env.get("R2_REGISTRY_ACCESS_KEY_ID")||"").trim();
      const secretAccessKey=(Deno.env.get("R2_REGISTRY_SECRET_ACCESS_KEY")||"").trim();
      if(!/^https:\/\/[a-f0-9]{32}\.eu\.r2\.cloudflarestorage\.com\/?$/i.test(endpoint)||!accessKeyId||!secretAccessKey)throw Error("R2 configuration unavailable");
      const r2=new AwsClient({accessKeyId,secretAccessKey,service:"s3",region:"auto",retries:0});
      const bBase=endpoint.replace(/\/$/,"")+"/vet-registry/accounts/"+data.user.id+"/vmvt-bundle/";
      const bSend=async(method:string,key:string,payload?:Uint8Array|string,ct="application/json")=>{
        const signed=await r2.sign(bBase+key,{method,redirect:"error",...(payload===undefined?{}:{body:payload,headers:{"Content-Type":ct}})});
        return fetch(signed,{redirect:"error",signal:AbortSignal.timeout(20000)});
      };
      if(type==="bundle-index-get"){
        const get=await bSend("GET","index.json");
        if(get.status===404)return reply(404,{error:"Bundle not yet uploaded"});
        if(!get.ok)throw Error("R2 metadata read failed");
        return reply(200,await get.json());
      }
      if(type==="bundle-index-put"){
        const raw=file?await file.text():txt(body.payload);
        if(!raw||raw.length>2*1024*1024)return reply(400,{error:"Invalid bundle index"});
        const parsed=JSON.parse(raw);
        if(!parsed||typeof parsed!=="object"||!Array.isArray(parsed.items))return reply(400,{error:"Invalid bundle index"});
        const put=await bSend("PUT","index.json",raw);
        if(!put.ok)throw Error("R2 write failed");
        return reply(200,{ok:true,items:parsed.items.length});
      }
      if(!ID.test(id))return reply(400,{error:"Invalid registry request"});
      if(type==="bundle-card-put"){
        const raw=file?await file.text():txt(body.payload);
        if(!raw||raw.length>2*1024*1024)return reply(400,{error:"Invalid card payload"});
        JSON.parse(raw);
        const put=await bSend("PUT","cards/"+id+".json",raw);
        if(!put.ok)throw Error("R2 write failed");
        return reply(200,{ok:true,id});
      }
      if(type==="bundle-card-get"){
        const get=await bSend("GET","cards/"+id+".json");
        if(get.status===404)return reply(404,{error:"Card not found"});
        if(!get.ok)throw Error("R2 metadata read failed");
        return reply(200,await get.json());
      }
      const docId=txt(body.docId);
      if(!REV.test(docId))return reply(400,{error:"Invalid document ID"});
      if(type==="bundle-pdf-put"){
        if(!file||file.size<5||file.size>MAX_PDF||await file.slice(0,5).text()!=="%PDF-")return reply(400,{error:"Invalid PDF"});
        const bytes=new Uint8Array(await file.arrayBuffer()),hash=await digest(bytes);
        const put=await bSend("PUT","pdf/"+id+"_"+docId+".pdf",bytes,"application/pdf");
        if(!put.ok)throw Error("R2 write failed");
        const get=await bSend("GET","pdf/"+id+"_"+docId+".pdf");
        if(!get.ok||await digest(new Uint8Array(await get.arrayBuffer()))!==hash)throw Error("R2 verification failed");
        return reply(200,{ok:true,id,docId,hash,size:file.size});
      }
      if(type==="bundle-pdf-get"){
        const get=await bSend("GET","pdf/"+id+"_"+docId+".pdf");
        if(get.status===404)return reply(404,{error:"PDF not yet saved"});
        if(!get.ok)throw Error("R2 PDF read failed");
        const bytes=new Uint8Array(await get.arrayBuffer());
        return new Response(bytes,{headers:{...headers,"Content-Type":"application/octet-stream","X-Content-Type-Options":"nosniff"}});
      }
      return reply(400,{error:"Invalid registry request"});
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
