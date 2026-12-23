// Automatic full backups from one explicitly selected browser. Never writes accounting records.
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

const TABLE="vet_backup_state_v1", MONTHS="vet-monthly-backups-v1";
const DAY=/^\d{4}-\d{2}-\d{2}$/, MONTH=/^\d{4}-\d{2}$/;
function canonical(v:any):any {
  if(Array.isArray(v))return v.map(canonical);
  if(object(v))return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
  return v;
}
const encode=(b:any)=>JSON.stringify(canonical(b));
function counts(b:any) {
  return {farms:Object.keys(b.gyvuliai.farms).length,animals:Object.keys(b.gyvuliai.animals).length,catalog:Object.keys(b.vaistai.catalog).length,batches:Object.keys(b.vaistai.batches).length,movements:b.vaistai.movements.length,treatments:b.gydymai.treatments.length,withdrawals:b.narkotiniai.withdrawals?.length||0,corrections:b.narkotiniai.corrections.length,suppliers:b.tiekejai.length};
}
function suspicious(old:any,next:any) {
  const durable=["movements","treatments","withdrawals","corrections","suppliers"];
  return Object.keys(next).filter(k=>Number.isInteger(old?.[k]) && (durable.includes(k)?next[k]<old[k]:(next[k]<old[k]&&next[k]<=old[k]*0.75)));
}
function dateInfo(now=new Date()) {
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Vilnius",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now).filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));
  const day=parts.year+"-"+parts.month+"-"+parts.day,month=day.slice(0,7);
  const d=new Date(day+"T12:00:00Z");
  d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
  const week=d.toISOString().slice(0,10);
  const first=new Date(month+"-01T12:00:00Z");
  const firstWednesday=1+(3-first.getUTCDay()+7)%7;
  return {day,month,week,monthlyDue:Number(parts.day)>=firstWednesday};
}
function target(state:any,date:any) {
  if(state.lastDay===date.day)return "done";
  if(date.monthlyDue&&state.monthChecked!==date.month)return "monthly";
  return "r2";
}
function keepHistory(list:any[],limit:number,date:string) {
  const cutoff=new Date(date+"T12:00:00Z");cutoff.setUTCDate(cutoff.getUTCDate()-92);
  const min=cutoff.toISOString().slice(0,10);
  return list.filter((x,i)=>i===0||x.day>=min).slice(0,limit);
}
function initial(b:any,hash:string){return {version:1,counts:counts(b),hash,lastDay:"",monthChecked:"",weekChecked:"",daily:null,weekly:[],monthly:[],cleanup:[],result:"ready"};}
function view(row:any,device:string){
  if(!row)return {ok:true,enabled:false,blocked:false,primary:false,copies:[],result:"not-enabled"};
  const s=row.state;
  if(s?.version!==1||!Array.isArray(s.weekly)||!Array.isArray(s.monthly))throw Error("state");
  return {ok:true,enabled:row.enabled,blocked:row.blocked,primary:row.device_id===device,lastDay:s.lastDay,result:s.result,warning:s.warning||[],copies:[...(s.daily?[{id:"daily",day:s.daily.day,kind:"daily"}]:[]),...s.weekly.map((x:any)=>({id:"week:"+x.slot,day:x.day,kind:"weekly"})),...s.monthly.map((x:any)=>({id:"month:"+x.slot,day:x.day,kind:"monthly"}))]};
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("origin")||"";
  const allowed=origin==="https://vytautastverskis-sys.github.io"||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const headers={"Access-Control-Allow-Origin":allowed?origin:"https://vytautastverskis-sys.github.io","Access-Control-Allow-Headers":"authorization, apikey, x-client-info, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Cache-Control":"no-store"};
  const reply=(status:number,body:any)=>Response.json(body,{status,headers});
  if(origin&&!allowed)return reply(403,{error:"Origin not allowed"});
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
  if(req.method!=="POST")return reply(405,{error:"POST required"});
  let unlock:(()=>Promise<void>)|null=null;
  try {
    const auth=req.headers.get("authorization")||"",url=Deno.env.get("SUPABASE_URL")!,anon=Deno.env.get("SUPABASE_ANON_KEY")!;
    if(!auth.startsWith("Bearer "))return reply(401,{error:"Sign in required"});
    const client=createClient(url,anon,{auth:{persistSession:false}});
    const {data,error}=await client.auth.getUser(auth.slice(7));
    const uid=data?.user?.id;
    if(error||!UUID.test(uid||""))return reply(401,{error:"Sign in required"});
    let input:any;
    try{input=JSON.parse(await limited(req,MAX+2048));}catch(e){return reply(e instanceof Error&&e.message==="too-large"?413:400,{error:"Invalid backup request"});}
    const action=input?.action,device=input?.device;
    if(!UUID.test(device||"")||!((["status","enable","pause"].includes(action)&&exact(input,["action","device"]))||(action==="run"&&exact(input,["action","device","backup"]))||(action==="download"&&exact(input,["action","device","id"]))))return reply(400,{error:"Invalid backup request"});
    const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
    if(!secret)return reply(503,{error:"Backup configuration missing"});
    // Privileged database/storage access is scoped to the verified account ID, never a request-supplied user.
    const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
    async function read(){const {data,error}=await db.from(TABLE).select("*").eq("user_id",uid).maybeSingle();if(error)throw Error("db");return data;}
    const endpoint=(Deno.env.get("R2_ENDPOINT")||"").trim(),accessKeyId=(Deno.env.get("R2_BACKUPS_ACCESS_KEY_ID")||"").trim(),secretAccessKey=(Deno.env.get("R2_BACKUPS_SECRET_ACCESS_KEY")||"").trim();
    const prefix="account-backups/v1/"+uid+"/";
    const autoKey=(key:string)=>typeof key==="string"&&key.startsWith(prefix+"auto/")&&/^\d{4}-\d{2}-\d{2}-[a-f0-9]{64}\.json$/.test(key.slice((prefix+"auto/").length));
    const monthKey=(slot:string)=>uid+"/monthly/"+slot+".json";
    async function r2(method:string,key:string,content?:string,hash?:string){
      if(!ENDPOINT.test(endpoint)||!accessKeyId||!secretAccessKey||!(key===prefix+"first.json"||autoKey(key))||(key===prefix+"first.json"&&method!=="GET"))throw Error("r2");
      const r=new AwsClient({accessKeyId,secretAccessKey,service:"s3",region:"auto",retries:0});
      const signed=await r.sign(endpoint.replace(/\/$/,"")+"/"+BUCKET+"/"+key,{method,redirect:"error",...(content===undefined?{}:{body:content,headers:{"Content-Type":"application/json","If-None-Match":"*","x-amz-meta-sha256":hash!}})});
      return fetch(signed,{redirect:"error",signal:AbortSignal.timeout(10000)});
    }
    async function readR2(key:string,expected?:string){
      const res=await r2("GET",key);if(!res.ok)throw Error("r2-read");
      const text=await limited(res,MAX),b=JSON.parse(text),raw=await sha(text);
      if(!valid(b)||res.headers.get("x-amz-meta-sha256")!==raw||(expected&&expected!==raw))throw Error("integrity");
      return {backup:b,hash:await sha(encode(b))};
    }
    async function writeR2(key:string,text:string,hash:string){
      const put=await r2("PUT",key,text,hash);if(!put.ok&&put.status!==412)throw Error("r2-write");
      const verified=await readR2(key,hash);if(verified.hash!==hash)throw Error("integrity");
    }
    const storage=db.storage.from(MONTHS);
    async function ensureMonthBucket(){
      let result=await db.storage.getBucket(MONTHS);
      if(result.error||!result.data){
        await db.storage.createBucket(MONTHS,{public:false,fileSizeLimit:MAX+1024,allowedMimeTypes:["application/json"]});
        result=await db.storage.getBucket(MONTHS);
      }
      if(result.error||result.data?.public!==false)throw Error("monthly-bucket");
    }
    async function readMonth(slot:string,expected?:string){
      if(!MONTH.test(slot))throw Error("month");
      const bucket=await db.storage.getBucket(MONTHS);
      if(bucket.error||bucket.data?.public!==false)throw Error("monthly-bucket");
      const {data,error}=await storage.download(monthKey(slot));if(error||!data||data.size>MAX+1024)throw Error("monthly-read");
      const envelope=JSON.parse(await data.text());
      if(!exact(envelope,["sha256","backup"])||!valid(envelope.backup)||!HASH.test(envelope.sha256)||await sha(encode(envelope.backup))!==envelope.sha256||(expected&&envelope.sha256!==expected))throw Error("integrity");
      return {backup:envelope.backup,hash:envelope.sha256};
    }
    async function change(row:any,patch:any){
      const {data,error}=await db.from(TABLE).update({...patch,revision:row.revision+1}).eq("user_id",uid).eq("revision",row.revision).select("*").maybeSingle();
      if(error||!data)throw Error("concurrent");
      return data;
    }
    let row=await read();
    if(action==="status")return reply(200,view(row,device));
    if(action==="download"){
      if(!row)return reply(404,{error:"Backup not found"});
      const s=row.state,id=input.id;let ref=null,monthly=false;
      if(id==="daily")ref=s.daily;
      else if(typeof id==="string"&&id.startsWith("week:"))ref=s.weekly.find((x:any)=>"week:"+x.slot===id);
      else if(typeof id==="string"&&id.startsWith("month:")){ref=s.monthly.find((x:any)=>"month:"+x.slot===id);monthly=true;}
      if(!ref)return reply(404,{error:"Backup not found"});
      const result=monthly?await readMonth(ref.slot,ref.hash):await readR2(ref.key,ref.hash);
      // Canonical data makes the download hash reproducible after JSON serialization.
      return reply(200,{ok:true,verified:true,sha256:result.hash,backup:canonical(result.backup)});
    }
    if(!row&&action==="enable"){
      // A verified, previously created first copy is mandatory before enabling.
      let first;
      try{first=await readR2(prefix+"first.json");}catch{return reply(409,{error:"Verified first backup required"});}
      const {data,error}=await db.from(TABLE).insert({user_id:uid,device_id:device,enabled:true,state:initial(first.backup,first.hash)}).select("*").single();
      if(error||!data)throw Error("concurrent");
      return reply(200,view(data,device));
    }
    if(!row)return reply(409,{error:"Enable backup first"});
    if(row.device_id!==device)return reply(409,{error:"Different primary device"});
    if(row.lease_until&&Date.parse(row.lease_until)>Date.now())return reply(409,{error:"Backup already running"});
    if(action==="pause")return reply(200,view(await change(row,{enabled:false}),device));
    if(row.blocked)return reply(200,view(row,device));
    if(action==="enable")return reply(200,view(await change(row,{enabled:true}),device));
    if(!row.enabled)return reply(200,view(row,device));
    if(!valid(input.backup))return reply(400,{error:"Invalid backup"});
    const text=encode(input.backup);
    if(new TextEncoder().encode(text).length>MAX)return reply(413,{error:"Backup too large"});
    // CAS lease prevents multiple windows or retries from committing competing backups.
    const lease=crypto.randomUUID();
    row=await change(row,{lease_id:lease,lease_until:new Date(Date.now()+180000).toISOString()});
    const locked=row;
    unlock=async()=>{try{await change(locked,{lease_id:null,lease_until:null});}catch{}};
    const s=structuredClone(row.state);
    if(s.version!==1||!object(s.counts)||!Array.isArray(s.weekly)||!Array.isArray(s.monthly)||!Array.isArray(s.cleanup))throw Error("state");
    const date=dateInfo(),where=target(s,date),next=counts(input.backup),warning=suspicious(s.counts,next);
    const hash=await sha(text);
    async function finish(patch:any={}){
      const done=await change(locked,{state:s,lease_id:null,lease_until:null,...patch});unlock=null;return done;
    }
    // Guard even on a previously checked day; never rotate after a suspicious loss.
    if(warning.length){s.warning=warning;s.result="blocked";return reply(200,view(await finish({blocked:true,enabled:false}),device));}
    if(where==="done"){return reply(200,view(await finish(),device));}
    const oldR2=[...(s.daily?[s.daily]:[]),...s.weekly].map((x:any)=>x.key);
    const oldMonths=s.monthly.map((x:any)=>x.slot);
    let wrote=false,actualHash=hash,actualCounts=next;
    if(where==="monthly"){
      // First Wednesday of the month, or the next online day; no R2 data changes that day.
      const last=s.monthly[0];
      if(!last||last.hash!==hash){
        await ensureMonthBucket();
        const envelope=JSON.stringify({sha256:hash,backup:canonical(input.backup)});
        const {error}=await storage.upload(monthKey(date.month),new Blob([envelope],{type:"application/json"}),{contentType:"application/json",upsert:false});
        // A previous attempt may already have written the immutable month. Verify it; never replace it.
        const result=await readMonth(date.month);
        if(!error&&result.hash!==hash)throw Error("integrity");
        if(suspicious(s.counts,counts(result.backup)).length)throw Error("integrity");
        actualHash=result.hash;actualCounts=counts(result.backup);
        s.monthly=keepHistory([{slot:date.month,day:date.day,hash:result.hash},...s.monthly.filter((x:any)=>x.slot!==date.month)],3,date.day);
        wrote=true;
      }
      s.monthChecked=date.month;
    }else{
      const due=s.weekChecked!==date.week,weeklyChanged=due&&(!s.weekly[0]||s.weekly[0].hash!==hash);
      let ref=s.daily;
      if(!ref||ref.hash!==hash){
        const key=prefix+"auto/"+date.day+"-"+hash+".json";
        await writeR2(key,text,hash);
        ref={key,hash,day:date.day};
        s.daily=ref;wrote=true;
      }else if(weeklyChanged){await readR2(ref.key,ref.hash);}
      if(weeklyChanged){
        s.weekly=keepHistory([{...ref,slot:date.week,day:date.day},...s.weekly.filter((x:any)=>x.slot!==date.week)],13,date.day);
        wrote=true;
      }
      if(due)s.weekChecked=date.week;
    }
    s.lastDay=date.day;s.hash=actualHash;s.counts=actualCounts;s.warning=[];
    s.result=wrote?(where==="monthly"?"monthly-saved":"r2-saved"):"unchanged";
    // Deletion candidates are ONLY previously verified references that are no longer retained.
    const refs=new Set([...(s.daily?[s.daily]:[]),...s.weekly].map((x:any)=>x.key));
    const monthRefs=new Set(s.monthly.map((x:any)=>x.slot));
    const oldJobs=[...oldR2.filter((key:string)=>!refs.has(key)).map((key:string)=>({type:"r2",key})),...oldMonths.filter((slot:string)=>!monthRefs.has(slot)).map((slot:string)=>({type:"month",slot}))];
    if(wrote)s.cleanup=[...s.cleanup,...oldJobs].filter((j:any,i:number,a:any[])=>a.findIndex(x=>JSON.stringify(x)===JSON.stringify(j))===i);
    // Persist verified new references BEFORE deleting old files. Keep the exclusive lease during bounded cleanup.
    row=await change(locked,{state:s});unlock=async()=>{try{await change(row,{lease_id:null,lease_until:null});}catch{}};
    if(wrote){
      const remaining=[];
      let attempts=0;
      for(const j of s.cleanup){
        // Never mutate both backup services on the same calendar day.
        if(attempts>=5||(where==="monthly")!==(j.type==="month")){remaining.push(j);continue;}
        attempts++;
        try{
          if(j.type==="r2"&&autoKey(j.key)&&!refs.has(j.key)){
            const del=await r2("DELETE",j.key);if(!del.ok&&del.status!==404)remaining.push(j);
          }else if(j.type==="month"&&MONTH.test(j.slot)&&!monthRefs.has(j.slot)){
            const {error}=await storage.remove([monthKey(j.slot)]);if(error)remaining.push(j);
          }
        }catch{remaining.push(j);}
      }
      s.cleanup=remaining;
    }
    row=await change(row,{state:s,lease_id:null,lease_until:null});unlock=null;
    return reply(200,view(row,device));
  }catch{return reply(502,{error:"Backup operation failed"});}
  finally{if(unlock)await unlock();}
});
