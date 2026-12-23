const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const {stripTypeScriptTypes}=require("node:module"),{webcrypto,createHash}=require("node:crypto");
const root=path.join(__dirname,"..");
const code=stripTypeScriptTypes(fs.readFileSync(path.join(root,"supabase/functions/vet-backup-auto/index.ts"),"utf8").replace(/^import .*;\r?\n/gm,""));
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222",D="33333333-3333-4333-8333-333333333333",E="44444444-4444-4444-8444-444444444444";
const base={gyvuliai:{farms:{f:{id:"f"}},animals:{a:{number:"SYNTHETIC"}}},vaistai:{catalog:{},batches:{b:{name:"TEST",unit:"ml",qty_left:1}},movements:[{id:"m1",qty:1}]},gydymai:{treatments:[{id:"t1"}]},narkotiniai:{pending:[],rejected:[],corrections:[],withdrawals:[]},tiekejai:[]};
const endpoint="https://11111111111111111111111111111111.eu.r2.cloudflarestorage.com",prefix=endpoint+"/vet-backups/account-backups/v1/";
const hash=x=>createHash("sha256").update(x).digest("hex");
const first=JSON.stringify(base);
let objects=new Map([[prefix+A+"/first.json",{text:first,hash:hash(first)}]]),months=new Map(),rows=new Map(),calls=[],bucket=null,badRead=false,failWrite=false,handler,clock=Date.parse("2026-12-23T12:00:00Z");
class FakeDate extends Date{constructor(...a){super(...(a.length?a:[clock]));}static now(){return clock;}}
const nextDay=date=>{clock=Date.parse(date+"T12:00:00Z");calls=[];};
function query(){
  let mode="read",payload=null,filters={};
  const q={select(){return q;},eq(k,v){filters[k]=v;return q;},update(v){mode="update";payload=v;return q;},insert(v){mode="insert";payload=v;return q;},single:()=>q.maybeSingle(),
    async maybeSingle(){
      const key=filters.user_id||payload.user_id,old=rows.get(key);
      if(mode==="insert"){if(old)return {error:{}};const value={blocked:false,revision:0,lease_id:null,lease_until:null,...structuredClone(payload)};rows.set(key,value);return {data:structuredClone(value)};}
      if(!old||Object.entries(filters).some(([k,v])=>old[k]!==v))return {data:null};
      if(mode==="update")rows.set(key,{...old,...structuredClone(payload)});
      return {data:structuredClone(rows.get(key))};
    }
  };return q;
}
const db={from(name){assert.equal(name,"vet_backup_state_v1");return query();},storage:{
  getBucket:async name=>({data:bucket,error:bucket?null:{}}),
  createBucket:async(name,opts)=>{assert.equal(name,"vet-monthly-backups-v1");assert.equal(opts.public,false);bucket={public:false};return {data:bucket};},
  from(name){assert.equal(name,"vet-monthly-backups-v1");return {
    async upload(key,blob,opts){calls.push(["month","PUT",key]);assert.equal(opts.upsert,false);if(failWrite||months.has(key))return {error:{}};months.set(key,await blob.text());return {data:{}};},
    async download(key){calls.push(["month","GET",key]);return months.has(key)?{data:new Blob([months.get(key)])}:{error:{}};},
    async remove(keys){for(const key of keys){calls.push(["month","DELETE",key]);months.delete(key);}return {data:{}};}
  };}
}};
class AwsClient{async sign(url,opts){return new Request(url,opts);}}
const env={SUPABASE_URL:"https://example.invalid",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"service",R2_ENDPOINT:endpoint,R2_BACKUPS_ACCESS_KEY_ID:"example",R2_BACKUPS_SECRET_ACCESS_KEY:"example"};
const ctx={Deno:{serve:fn=>handler=fn,env:{get:k=>env[k]}},createClient:(url,key)=>key==="service"?db:{auth:{getUser:async token=>({data:{user:token===A||token===B?{id:token}:null}})}},AwsClient,Request,Response,Blob,TextEncoder,TextDecoder,crypto:webcrypto,AbortSignal,Date:FakeDate,Intl,structuredClone,fetch:async req=>{
  calls.push(["r2",req.method,req.url]);
  if(req.method==="PUT"){
    assert.equal(req.headers.get("if-none-match"),"*");
    if(failWrite)return new Response("",{status:403});
    if(objects.has(req.url))return new Response("",{status:412});
    objects.set(req.url,{text:await req.text(),hash:req.headers.get("x-amz-meta-sha256")});return new Response("",{status:200});
  }
  if(req.method==="DELETE"){assert.ok(!req.url.endsWith("/first.json"));objects.delete(req.url);return new Response(null,{status:204});}
  const o=objects.get(req.url);
  return o?new Response(badRead&&req.url.includes("/auto/")?o.text+" ":o.text,{headers:{"x-amz-meta-sha256":o.hash}}):new Response("",{status:404});
}};
vm.runInNewContext(code,ctx);
async function request(action,other={},uid=A,device=D){const res=await handler(new Request("https://example.invalid",{method:"POST",headers:{origin:"https://vytautastverskis-sys.github.io",authorization:"Bearer "+uid,"Content-Type":"application/json"},body:JSON.stringify({action,device,...other})}));return {status:res.status,...await res.json()};}
const run=b=>request("run",{backup:b});
(async()=>{
  assert.equal((await request("enable",{},B)).status,409);
  assert.equal((await request("enable",{},"bad")).status,401);
  assert.equal((await request("enable")).enabled,true);
  assert.equal((await request("enable",{},A,E)).status,409);
  calls=[];
  let r=await run(base);assert.equal(r.result,"monthly-saved");assert.equal(months.size,1);assert.ok(calls.every(x=>x[0]==="month"));
  calls=[];r=await run(base);assert.equal(r.result,"monthly-saved");assert.equal(calls.length,0);
  nextDay("2026-12-24");r=await run(base);assert.equal(r.result,"r2-saved");assert.equal(r.copies.length,3);assert.ok(calls.every(x=>x[0]==="r2"));
  assert.equal(objects.size,2);
  nextDay("2026-12-25");r=await run(base);assert.equal(r.result,"unchanged");assert.equal(calls.length,0);
  const updated=structuredClone(base);updated.gydymai.treatments.push({id:"t2"});
  nextDay("2026-12-26");r=await run(updated);assert.equal(r.result,"r2-saved");assert.equal(objects.size,3); // previous daily kept as weekly
  const updated2=structuredClone(updated);updated2.gydymai.treatments.push({id:"t3"});
  nextDay("2026-12-27");r=await run(updated2);assert.equal(r.result,"r2-saved");assert.equal(objects.size,3);assert.ok(calls.some(x=>x[1]==="DELETE"));
  const old=structuredClone(rows.get(A).state);
  nextDay("2026-12-28");badRead=true;const bad=structuredClone(updated2);bad.gydymai.treatments.push({id:"t4"});
  assert.equal((await run(bad)).status,502);assert.deepEqual(rows.get(A).state,old);assert.ok(!calls.some(x=>x[1]==="DELETE"));badRead=false;
  r=await run(bad);assert.equal(r.result,"r2-saved");assert.equal(r.copies.filter(x=>x.kind==="weekly").length,2);
  r=await request("download",{id:"daily"});assert.equal(r.verified,true);assert.equal(r.backup.gydymai.treatments.length,4);
  assert.equal((await request("download",{id:"daily"},B)).status,404);
  assert.equal((await request("run",{backup:bad},A,E)).status,409);
  for(const date of ["2027-01-06","2027-02-03","2027-03-03"]){
    bad.gydymai.treatments.push({id:date});
    nextDay(date);r=await run(bad);assert.equal(r.result,"monthly-saved");assert.ok(calls.every(x=>x[0]==="month"));
  }
  assert.equal(months.size,3);assert.equal(r.copies.filter(x=>x.kind==="monthly").length,3);
  assert.equal((await request("download",{id:"month:2026-12"})).status,404);
  r=await request("download",{id:"month:2027-03"});assert.equal(r.verified,true);
  assert.equal((await request("pause")).enabled,false);
  assert.equal((await request("enable")).enabled,true);
  nextDay("2027-03-04");r=await run(base);assert.equal(r.blocked,true);assert.equal(r.enabled,false);assert.ok(r.warning.includes("treatments"));assert.equal(calls.length,0);
  assert.equal((await request("enable")).blocked,true);
  assert.ok(objects.has(prefix+A+"/first.json"));
  // Retention and date calculations are pure; weekly cap is enforced even with 20 inputs.
  const pure=vm.runInNewContext(code.slice(0,code.indexOf("Deno.serve("))+"\n({keepHistory,dateInfo,suspicious})",{...ctx});
  assert.equal(pure.keepHistory(Array.from({length:20},(_,i)=>({day:"2027-03-03",slot:String(i)})),13,"2027-03-03").length,13);
  assert.equal(pure.dateInfo(new Date("2027-01-05T22:30:00Z")).day,"2027-01-06");
  const html=fs.readFileSync(path.join(root,"vetas3.html"),"utf8");
  for(const id of ["auto-backup-panel","auto-backup-enable","auto-backup-pause","auto-backup-run","auto-backup-status","auto-backup-version","auto-backup-download","cloud-backup-create","restore-apply"])assert.equal(html.split('id="'+id+'"').length,2);
  console.log("PASS: verified primary device, single daily destination, monthly catch-up, unchanged skip, immutable R2 daily/weekly, monthly history rotation, corrupted copy protection, exact download, account isolation, loss guard, pause.");
})().catch(err=>{console.error(err);process.exitCode=1;});
