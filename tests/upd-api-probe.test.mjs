import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import vm from "node:vm";
const source=readFileSync(new URL("../supabase/functions/upd-api-probe/index.ts",import.meta.url),"utf8").replace(/^import .*;\n/m,"");
const script=stripTypeScriptTypes(source);
const owner="11111111-1111-1111-1111-111111111111";
const docId="22222222-2222-2222-2222-222222222222";
const fakeSecret="user-secret-test";
const env={UPD_CLIENT_ID:owner,UPD_CLIENT_SECRET:fakeSecret,UPD_TOKEN_ENDPOINT:"https://login.microsoftonline.com/33333333-3333-3333-3333-333333333333/oauth2/v2.0/token",UPD_SCOPE:"api://euema.onmicrosoft.com/upd-apim-secured/.default",UPD_ALLOWED_USER_ID:owner};
const product={resourceType:"MedicinalProductDefinition",id:"600000100467"};
const doc={resourceType:"DocumentReference",id:docId,status:"current",content:[{attachment:{language:"lt",contentType:"application/pdf"}}]};
const attachment={...doc,content:[{attachment:{language:"lt",contentType:"application/pdf",data:btoa("%PDF-test")}}]};
const good=[{access_token:"test-access-token-123456789"},product,{resourceType:"Bundle",entry:[{resource:doc}]},attachment];
function setup(responses=good,opts={}){
 let handler;const calls=[];let i=0;
 const sandbox={Deno:{serve:h=>handler=h,env:{get:n=>({...env,...opts.env})[n]}},createClient:()=>({auth:{getUser:async()=>({data:{user:opts.user===null?null:{id:opts.user||owner}},error:null})}}),URL,URLSearchParams,Response,Request,AbortSignal,TextDecoder,Uint8Array,atob,fetch:async(url,init)=>{
   calls.push({url,init});
   const value=responses[i++];
   if(value instanceof Response)return value;
   return Response.json(value);
 }};
 vm.runInNewContext(script,sandbox);
 const call=(origin="https://vytautastverskis-sys.github.io",auth="Bearer test")=>handler(new Request("https://example.test",{method:"POST",headers:{origin,authorization:auth}}));
 return {call,calls};
}
test("owner gets a bounded read-only result; no raw document or credentials",async()=>{
 const {call,calls}=setup();
 const res=await call();const r=await res.json();
 assert.equal(r.ok,true);assert.equal(r.pdfBytes,9);assert.equal(r.language,"lt");assert.equal(calls.length,4);
 assert.equal(calls[0].init.body.get("client_secret"),fakeSecret);
 assert.equal(new URL(calls[0].url).hostname,"login.microsoftonline.com");
 for(const c of calls.slice(1)){assert.equal(new URL(c.url).hostname,"spor.azure-api.net");assert.equal(c.init.redirect,"error");assert.equal(c.init.headers.Authorization,"Bearer test-access-token-123456789");}
 assert.equal(new URL(calls[2].url).searchParams.get("related"),"MedicinalProductDefinition/600000100467");
 assert.equal(new URL(calls[2].url).searchParams.get("_summary"),"true");
 assert.ok(!JSON.stringify(r).includes(fakeSecret));assert.ok(!JSON.stringify(r).includes("test-access-token"));
 await call();assert.equal(calls.length,4);
});
test("missing owner denies all external requests",async()=>{const {call,calls}=setup(good,{env:{UPD_ALLOWED_USER_ID:""}});assert.equal((await (await call()).json()).stage,"owner_configuration");assert.equal(calls.length,0);});
test("other signed-in users cannot access EMA",async()=>{const {call,calls}=setup(good,{user:docId});assert.equal((await call()).status,403);assert.equal(calls.length,0);});
test("unsigned, untrusted origin and unsafe token host denied",async()=>{const a=setup(good,{user:null});assert.equal((await a.call()).status,401);assert.equal(a.calls.length,0);const b=setup();assert.equal((await b.call("https://other.example")).status,403);assert.equal(b.calls.length,0);const c=setup(good,{env:{UPD_TOKEN_ENDPOINT:"https://bad.example"}});assert.equal((await (await c.call()).json()).stage,"configuration");assert.equal(c.calls.length,0);});
test("OAuth HTTP failure is sanitized",async()=>{const {call,calls}=setup([new Response(fakeSecret,{status:401})]);const r=await (await call()).json();assert.equal(r.stage,"oauth");assert.equal(r.http,401);assert.equal(calls.length,1);assert.ok(!JSON.stringify(r).includes(fakeSecret));});
test("document endpoint failure is separately identified",async()=>{const {call,calls}=setup([...good.slice(0,2),new Response("error",{status:404})]);const r=await (await call()).json();assert.equal(r.stage,"documents");assert.equal(r.product,true);assert.equal(r.http,404);assert.equal(calls.length,3);});
test("no Lithuanian attachment is not silently translated",async()=>{const {call,calls}=setup([...good.slice(0,2),{resourceType:"Bundle",entry:[{resource:{...doc,content:[{attachment:{language:"en"}}]}}]}]);const r=await (await call()).json();assert.equal(r.ok,false);assert.equal(r.reason,"no_current_lt_document_on_page");assert.equal(calls.length,3);});
test("oversized or invalid PDF is rejected",async()=>{const {call}=setup([...good.slice(0,3),{...attachment,content:[{attachment:{language:"lt",contentType:"application/pdf",data:btoa("not a pdf")}}]}]);const r=await (await call()).json();assert.equal(r.ok,false);assert.equal(r.reason,"invalid_pdf");});
