const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),{webcrypto,createHash}=require("node:crypto");
const root=path.join(__dirname,".."),code=fs.readFileSync(path.join(root,"js/auto-backup.js"),"utf8");
const backupCode=fs.readFileSync(path.join(root,"js/settings-backup.js"),"utf8"),validate=backupCode.slice(backupCode.indexOf("function backupObject"),backupCode.indexOf("let restoreCandidate"));
const account="11111111-1111-4111-8111-111111111111";
const sample={gyvuliai:{farms:{},animals:{}},vaistai:{catalog:{},batches:{},movements:[]},gydymai:{treatments:[]},narkotiniai:{pending:[],rejected:[],corrections:[]},tiekejai:[]};
const names=Object.keys(sample),keys=names.map((x,i)=>String(i)),values=new Map(names.map((x,i)=>[keys[i],JSON.stringify(sample[x])]));
let calls=[],logs=[],enabled=false,allowed=true,downloads=0,localUser=account,background;
const options=[];
const elements={
  "auto-backup-panel":{addEventListener(){}},
  "auto-backup-status":{set textContent(v){logs=[];}},
  "auto-backup-version":{value:"",options,set textContent(v){options.length=0;},appendChild(o){options.push(o);}},
};
for(const id of ["enable","pause","run","download"])elements["auto-backup-"+id]={disabled:false};
const hash=createHash("sha256").update(JSON.stringify(sample)).digest("hex");
const ctx={...Object.fromEntries(["STORE_A","STORE_M","STORE_T","STORE_N","STORE_SUP"].map((n,i)=>[n,keys[i]])),$:id=>elements[id],el:(tag,text)=>({tag,text,value:""}),msg:(b,t,text)=>logs.push({t,text}),confirm:()=>allowed,alert:()=>{},localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},navigator:{onLine:true},crypto:webcrypto,TextEncoder,Blob,URL:{createObjectURL:()=>"blob:mock",revokeObjectURL:()=>{}},document:{createElement:()=>({click(){downloads++;}})},setTimeout:fn=>{background=fn;},setInterval:()=>{},window:{addEventListener(){},vetSupabase:{auth:{getSession:async()=>({data:{session:{user:{id:localUser,email:"synthetic@example.invalid"}}}})},functions:{invoke:async(name,opts)=>{
  assert.equal(name,"vet-backup-auto");const b=structuredClone(opts.body);calls.push(b);
  if(b.action==="enable")enabled=true;if(b.action==="pause")enabled=false;
  if(b.action==="download")return {data:{ok:true,verified:true,sha256:hash,backup:sample}};
  return {data:{ok:true,enabled,primary:true,blocked:false,lastDay:b.action==="run"?new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Vilnius",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()):"",result:b.action==="run"?"r2-saved":"ready",copies:[{id:"daily",day:"2026-12-23",kind:"daily"}]}};
}}}}};
vm.runInNewContext(validate+"\n"+code,ctx);
(async()=>{
  assert.equal(calls.length,0);await background();assert.equal(calls.length,0);
  allowed=false;await elements["auto-backup-enable"].onclick();assert.equal(calls.length,0);
  allowed=true;values.delete("4");await elements["auto-backup-enable"].onclick();assert.equal(calls.length,0);values.set("4","[]");
  await elements["auto-backup-enable"].onclick();assert.deepEqual(calls.map(x=>x.action),["enable","run"]);assert.deepEqual(calls[1].backup,sample);
  assert.ok(logs[0].text.includes("MiB"));
  await background();assert.equal(calls.length,2);
  elements["auto-backup-version"].value="daily";await elements["auto-backup-download"].onclick();assert.equal(downloads,1);
  await elements["auto-backup-pause"].onclick();assert.equal(enabled,false);
  const old=calls.length;await background();assert.equal(calls.length,old);
  localUser="22222222-2222-4222-8222-222222222222";await elements["auto-backup-enable"].onclick();assert.equal(calls.length,old);
  console.log("PASS: browser opt-in, no automatic transfer before enable, primary account protection, local validation, daily throttling, download and pause.");
})().catch(err=>{console.error(err);process.exitCode=1;});
