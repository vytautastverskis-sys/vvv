const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const code = fs.readFileSync(path.join(__dirname, "../js/supabase.js"), "utf8");
const Q = "vet_sync_queue_v1";
const user = {id:crypto.randomUUID(),email:"test@example.invalid"};
const other = crypto.randomUUID();
const row = (table, record, user_id=user.id) => ({id:crypto.randomUUID(),table,record,user_id,queued_at:"2026-12-23T12:00:00.000Z"});
function create(items, {accept=true, offline=false}={}) {
  const values = new Map([[Q,JSON.stringify(items)]]);
  const records = new Map(), writes=[], alerts=[];
  let fail=null, hook=null;
  const sb = { auth:{getSession:async()=>({data:{session:{user}}}),onAuthStateChange:()=>{}},
    from(name) {
      assert.equal(name,"vet_sync_snapshots");
      return {
        async insert(payload) {
          writes.push(structuredClone(payload));
          if(hook){const run=hook;hook=null;run();}
          if(fail)return {error:fail};
          if(records.has(payload.id))return {error:{code:"23505",message:"duplicate"}};
          records.set(payload.id,structuredClone(payload));return {error:null};
        },
        select(fields) {
          let id, uid;
          return {eq(key,value){if(key==="id")id=value;else if(key==="user_id")uid=value;return this;},
            async maybeSingle(){const rec=records.get(id);return {data:rec?.user_id===uid?rec:null,error:null};}};
        }
      };
    }
  };
  const window={supabase:{createClient:()=>sb},addEventListener(){}};
  const context=vm.createContext({window,document:{readyState:"complete",querySelector:()=>null,getElementById:()=>null},
    localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v))},
    navigator:{onLine:!offline},crypto,console,confirm:()=>accept,alert:v=>alerts.push(v),
    setTimeout:()=>0,clearTimeout(){}});
  vm.runInContext(code,context);
  return {window,records,writes,alerts,queue:()=>JSON.parse(values.get(Q)),
    fail:e=>{fail=e},hook:f=>{hook=f}, ready:()=>new Promise(resolve=>setImmediate(resolve))};
}
(async()=>{
  const keys=["vet_gyvuliai_v1","vet_vaistai_v1","vet_gydymai_v1","vet_narkotiniai_v1","vet_tiekejai_v1"];
  const initial=keys.map((k,i)=>row(k,i===4?[{id:"synthetic"}]:{sample:i}));
  let e=create(initial);await e.ready();await e.window.vetSyncNow();
  assert.equal(e.queue().length,0);assert.equal(e.records.size,5);
  for(const item of initial){const r=e.records.get(item.id);assert.equal(r.user_id,user.id);assert.equal(r.store_key,item.table);assert.deepEqual(r.payload,item.record);}
  e=create([initial[0]]);await e.ready();e.fail({code:"PGRST205",message:"missing"});await e.window.vetSyncNow();assert.deepEqual(e.queue(),[initial[0]]);
  e.fail(null);await e.window.vetSyncNow();assert.equal(e.queue().length,0);
  e=create([initial[1]]);await e.ready();e.records.set(initial[1].id,{id:initial[1].id,user_id:user.id,store_key:initial[1].table,payload:initial[1].record,queued_at:initial[1].queued_at});await e.window.vetSyncNow();assert.equal(e.queue().length,0);assert.equal(e.records.size,1);
  e=create([initial[1]]);await e.ready();e.records.set(initial[1].id,{id:initial[1].id,user_id:user.id,store_key:initial[1].table,payload:{different:true},queued_at:initial[1].queued_at});await e.window.vetSyncNow();assert.equal(e.queue().length,1);assert.match(e.alerts[0],/konfliktas/);
  const old=row(keys[4],{"0":{id:"supplier"},updated_at:"old"},null);delete old.id;delete old.queued_at;
  const foreign=row(keys[0],{private:"other"},other);
  e=create([old,foreign]);await e.ready();await e.window.vetSyncNow();assert.equal(e.queue().length,1);assert.equal(e.queue()[0].user_id,other);assert.deepEqual(e.writes[0].payload,[{id:"supplier"}]);
  e=create([old],{accept:false});await e.ready();await e.window.vetSyncNow();assert.equal(e.writes.length,0);assert.equal(e.queue().length,1);
  e=create([initial[2]]);await e.ready();e.hook(()=>e.window.vetQueueSync(keys[2],{newer:true}));await e.window.vetSyncNow();assert.equal(e.queue().length,1);assert.equal(e.queue()[0].record.newer,true);
  e=create([initial[3]],{offline:true});await e.ready();await e.window.vetSyncNow();assert.equal(e.queue().length,1);assert.equal(e.records.size,0);
  console.log("PASS: 5 data stores, JSON arrays, failed upload retained, duplicate verified, conflict retained, account isolation, legacy queue approval, new queued write retained, offline.");
})().catch(err=>{console.error(err);process.exit(1)});
