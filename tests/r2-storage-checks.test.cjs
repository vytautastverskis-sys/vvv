const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const code = fs.readFileSync(path.join(__dirname, "../js/r2-storage-checks.js"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "../vetas3.html"), "utf8");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
for (const id of ["r2-storage-check", "r2-storage-status", "prep-r2-check", "prep-r2-status", "dl", "restore-file", "restore-apply"]) assert.equal(ids.filter(x=>x===id).length, 1, id);
const idxSupabase = html.search(/src="js\/supabase\.js(?:\?[^"]*)?"/);
const idxR2Checks = html.search(/src="js\/r2-storage-checks\.js(?:\?[^"]*)?"/);
assert.ok(idxSupabase >= 0 && idxR2Checks > idxSupabase, "supabase.js must load before r2-storage-checks.js");
assert.match(html, /src="js\/preparation-descriptions\.js(?:\?[^"]*)?"/);
const success = {data:{ok:true,write:true,read:true,cleanup:true},error:null};
function mount({responses=[success,success,success,success], signedIn=true, offline=false, missing=false, authThrows=false}={}) {
  const calls=[], messages=[];
  let authCalls=0;
  const button={disabled:false,textContent:"Patikrinti debesies saugyklas"};
  const box={set textContent(v){assert.equal(v,"");messages.length=0;}};
  const sb={
    auth:{getSession:async()=>{authCalls++;if(authThrows)throw Error("private secret");return {data:{session:signedIn?{user:{id:"synthetic"}}:null}};}},
    functions:{invoke:async(name,options)=>{assert.equal(JSON.stringify(options),'{"body":{"type":"check"}}'); const response=responses[calls.length];calls.push(name);if(response instanceof Error)throw response;return response;}}
  };
  vm.runInNewContext(code,{$:id=>id==="r2-storage-check"?button:box,msg:(target,type,text)=>{assert.equal(target,box);messages.push({type,text});},navigator:{onLine:!offline},window:missing?{}:{vetSupabase:sb}});
  return {button,messages,calls,authCalls:()=>authCalls};
}
(async()=>{
  let t=mount();
  assert.equal(t.calls.length,0); assert.equal(t.authCalls(),0);
  const pending=t.button.onclick();
  assert.equal(t.button.disabled,true);
  await t.button.onclick(); // no second request while running
  await pending;
  assert.deepEqual(t.calls,["r2-registry-check","r2-backups-check"]);
  assert.equal(t.messages.length,2);
  assert.ok(t.messages.every(x=>x.type==="ok"&&x.text.includes("veikia")));
  assert.equal(t.button.disabled,false);
  assert.equal(t.button.textContent,"Patikrinti debesies saugyklas");
  await t.button.onclick(); // explicit second check
  assert.equal(t.calls.length,4);
  assert.equal(t.messages.length,2);
  assert.ok(t.messages.every(x=>x.type==="ok"));
  t=mount({responses:[{error:{context:{status:502,json:async()=>({error:"R2 connection test failed",stage:"write",r2_status:403,cleanup:false,secret:"PRIVATE_SECRET"})}}},success]});
  await t.button.onclick();
  assert.equal(t.messages[0].type,"warn");
  assert.match(t.messages[0].text,/R2 HTTP 403/);
  assert.match(t.messages[0].text,/bandomasis failas/);
  assert.equal(t.messages[1].type,"ok");
  assert.ok(!JSON.stringify(t.messages).includes("PRIVATE_SECRET"));
  t=mount({responses:[new Error("PRIVATE_SECRET"),{data:{ok:true,write:true,read:true,cleanup:false}}]});
  await t.button.onclick();
  assert.equal(t.calls.length,2);
  assert.ok(t.messages.every(x=>x.type==="warn"));
  assert.ok(!JSON.stringify(t.messages).includes("PRIVATE_SECRET"));
  for (const opts of [{signedIn:false},{offline:true},{missing:true},{authThrows:true}]){
    t=mount(opts);await t.button.onclick();assert.equal(t.calls.length,0);assert.equal(t.messages[0].type,"warn");assert.equal(t.button.disabled,false);
  }
  t=mount({responses:[success,{error:{context:{status:404,json:async()=>({error:"PRIVATE_SECRET"})}}}]});
  await t.button.onclick();assert.equal(t.messages[0].type,"ok");assert.match(t.messages[1].text,/404.*funkcija dar neįdiegta/);
  console.log("R2 STORAGE UI TESTS PASSED");
})().catch(err=>{console.error(err);process.exitCode=1;});
