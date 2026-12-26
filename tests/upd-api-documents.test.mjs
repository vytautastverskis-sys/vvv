import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import vm from "node:vm";
const script=stripTypeScriptTypes(readFileSync(new URL("../supabase/functions/upd-api-documents/index.ts",import.meta.url),"utf8").replace(/^import .*;\n/m,""));
const owner="11111111-1111-1111-1111-111111111111", docId="22222222-2222-2222-2222-222222222222",id="600000100467";
const env={UPD_CLIENT_ID:owner,UPD_CLIENT_SECRET:"test-only",UPD_TOKEN_ENDPOINT:"https://login.microsoftonline.com/33333333-3333-3333-3333-333333333333/oauth2/v2.0/token",UPD_SCOPE:"api://euema.onmicrosoft.com/upd-apim-secured/.default",UPD_ALLOWED_USER_ID:owner};
const product={resourceType:"MedicinalProductDefinition",id,name:[{productName:"MULTIVIT–MINERAL"}]};
const auth={resourceType:"RegulatedAuthorization",subject:[{reference:"MedicinalProductDefinition/"+id}],identifier:[{value:"LT/2/01/1219"}]};
const bundle={resourceType:"Bundle",entry:[{resource:product},{resource:auth}]};
const d={resourceType:"DocumentReference",id:docId,status:"current",meta:{versionId:"1"},content:[{attachment:{language:"lt",contentType:"application/pdf",creation:"2026-04-30"}}]};
const docs={resourceType:"Bundle",entry:[{resource:d}]};
const pdf={...d,content:[{attachment:{...d.content[0].attachment,data:btoa("%PDF-test")}}]};
const good=[{access_token:"test-access-token-123456789",expires_in:3600},bundle,docs,pdf];
function setup(responses=good,user=owner){
  let handler,i=0;const calls=[];
  vm.runInNewContext(script,{Deno:{serve:h=>handler=h,env:{get:n=>env[n]}},createClient:()=>({auth:{getUser:async()=>({data:{user:{id:user}},error:null})}}),URL,URLSearchParams,Response,Request,AbortSignal,TextDecoder,Uint8Array,atob,fetch:async(url,init)=>{calls.push({url,init});const v=responses[i++];return v instanceof Response?v:Response.json(v);}});
  const call=(extra={})=>handler(new Request("https://example.test",{method:"POST",headers:{origin:"https://vytautastverskis-sys.github.io",authorization:"Bearer test","Content-Type":"application/json"},body:JSON.stringify({type:"list",id,registration:"LT/2/01/1219 001-004",...extra})}));
  return {call,calls};
}
test("exact LT registration, explicit pack range, only current LT document summaries",async()=>{
 const {call,calls}=setup();const r=await(await call()).json();
 assert.equal(r.ok,true);assert.equal(r.product.registration,"LT/2/01/1219");assert.equal(r.documents.length,1);assert.equal(r.documents[0].id,docId);assert.equal(r.documents[0].version,"1");assert.equal(calls.length,3);assert.ok(calls[1].url.endsWith("/$everything"));assert.ok(!JSON.stringify(r).includes("test-access-token"));
});
test("PDF rechecks product, version, date and PDF signature",async()=>{
 const {call,calls}=setup();const r=await call({type:"pdf",doc:docId,version:"1",date:"2026-04-30"});assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"application/pdf");assert.equal(await r.text(),"%PDF-test");assert.equal(calls.length,4);
});
test("mismatched registration does not fetch document list",async()=>{
 const {call,calls}=setup();const r=await call({registration:"LT/2/01/1220"});assert.equal(r.status,502);assert.equal((await r.json()).error,"registration not verified");assert.equal(calls.length,2);
});
test("authorisation belongs to another product",async()=>{
 const {call,calls}=setup([good[0],{...bundle,entry:[{resource:product},{resource:{...auth,subject:[{reference:"MedicinalProductDefinition/123456789"}]}}]}]);assert.equal((await call()).status,502);assert.equal(calls.length,2);
});
test("unapproved user never calls EMA",async()=>{const {call,calls}=setup(good,docId);assert.equal((await call()).status,403);assert.equal(calls.length,0);});
test("updated version rejected without downloading content",async()=>{const {call,calls}=setup();assert.equal((await call({type:"pdf",doc:docId,version:"0",date:"2026-04-30"})).status,409);assert.equal(calls.length,3);});
test("foreign language and obsolete documents excluded",async()=>{const {call}=setup([good[0],bundle,{resourceType:"Bundle",entry:[{resource:{...d,status:"superseded"}},{resource:{...d,content:[{attachment:{language:"en"}}]}}]}]);assert.equal((await(await call()).json()).documents.length,0);});
test("non PDF content fails closed",async()=>{const {call}=setup([...good.slice(0,3),{...pdf,content:[{attachment:{...pdf.content[0].attachment,data:btoa("invalid")}}]}]);assert.equal((await call({type:"pdf",doc:docId,version:"1",date:"2026-04-30"})).status,422);});

test("saved LT registration with slash-separated packaging range",async()=>{const {call}=setup();const r=await(await call({registration:"LT/2/01/1219/001-004"})).json();assert.equal(r.ok,true);});
