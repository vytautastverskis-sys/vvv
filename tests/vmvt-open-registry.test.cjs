const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),{stripTypeScriptTypes}=require("node:module"),crypto=require("node:crypto").webcrypto;
const source=fs.readFileSync(require("node:path").join(__dirname,"../supabase/functions/vmvt-open-registry/index.ts"),"utf8").replace(/^import .*;$/gm,"");
let handle, authenticated=true, objects=new Map(), forceWriteFailure=false,lastQuery="",rejectCard=false,indexReads=0,fullFailure=false;
const row={_id:"2073bb6b-c6ff-49e5-923d-2b64909ab1da",med_id:"600000096472",_revision:"3bb75d42-a7cd-4cfc-a237-989807b21411",medikamento_pavadinimas:"Shotapen",med_registracijos_numeris:"LT/2/02/1393 001-003",islauka:"Galvijas – 49 dienos, pienas 5 dienos",gyvunu_rusys:"Galvijas",naudojimo_budas:"Leisti į raumenis",pakuociu_id:"LT/2/02/1393/001",pakuociu_pavadinimai:"50 ml"};
const prefix="https://"+"a".repeat(32)+".eu.r2.cloudflarestorage.com/vet-registry/";
const env={R2_ENDPOINT:prefix.split("/vet-registry")[0],R2_REGISTRY_ACCESS_KEY_ID:"example",R2_REGISTRY_SECRET_ACCESS_KEY:"example"};
const ctx=vm.createContext({Deno:{serve:f=>handle=f,env:{get:k=>env[k]}},createClient:()=>({auth:{getUser:async()=>({data:{user:authenticated?{id:"33333333-3333-4333-8333-333333333333"}:null}})}}),AwsClient:class{async sign(url,init){return new Request(url,init)}},fetch:async (req,init)=>{
  if(typeof req==="string"){
    assert.ok(req.startsWith("https://get.data.gov.lt/"));assert.doesNotMatch(req,/%2f/i);
    lastQuery=decodeURIComponent(req);
    if(lastQuery.endsWith("/:format/json")){
      if(fullFailure)return new Response(null,{status:500});
      return Response.json({_data:Array.from({length:1001},(_,i)=>({...row,med_id:String(600000000000+i)}))});
    }
    if(lastQuery.includes("sort(_id)")){
      assert.match(lastQuery,/vaisto_klasifikacija/);
      assert.match(lastQuery,/pakuociu_kiekiai/);
      assert.match(lastQuery,/limit\(500\)/);
      return Response.json({_data:[{...row,vaisto_klasifikacija:"Receptinis",vaisto_forma:"Injekcinė suspensija",pakuociu_kiekiai:"100",pakuociu_vienetai:"ml"}]});
    }
    if(lastQuery.includes("select(")){indexReads++;return Response.json({_data:[row,{...row,med_id:"600000047448",medikamento_pavadinimas:"ENROTRON, 100 mg/ml"},{...row,med_id:"700000123818",medikamento_pavadinimas:"PENSTREP-400, injekcinė suspensija"}]});}
    if(lastQuery.includes("med_id=")&&rejectCard)return new Response(null,{status:400});
    if(lastQuery.includes("/"+row._id))return Response.json(row);
    return Response.json({_data:[row]})
  }
  assert.ok(req.url.startsWith(prefix));
  if(req.method==="PUT"){if(forceWriteFailure)return new Response(null,{status:403});objects.set(req.url,new Uint8Array(await req.arrayBuffer()));return new Response(null,{status:200});}
  return objects.has(req.url)?new Response(objects.get(req.url)):new Response(null,{status:404});
},Request,Response,Blob,File,FormData,AbortSignal,TextDecoder,Uint8Array,crypto,console});
vm.runInContext(stripTypeScriptTypes(source),ctx);
const request=body=>handle(new Request("https://example.test",{method:"POST",headers:{authorization:"Bearer test",origin:"https://vytautastverskis-sys.github.io",...(body instanceof FormData?{}:{"Content-Type":"application/json"})},body:body instanceof FormData?body:JSON.stringify(body)}));
(async()=>{
 let r=await request({type:"search",q:"SHOTAPEN*",page:"1"});assert.equal(r.status,200);assert.equal((await r.json()).data[0].id,row.med_id);assert.equal(objects.size,0);
 assert.match(lastQuery,/select\(_id,_revision,med_id/);assert.doesNotMatch(lastQuery,/SHOTAPEN/);
 for(const q of ["Shotapen","shotapen","sHoTaPeN"]){r=await request({type:"search",q,page:"1"});assert.equal(r.status,200);assert.equal((await r.json()).data[0].id,row.med_id);}
 r=await request({type:"search",q:"ENROTRON 100 mg/ml",page:"1"});assert.equal(r.status,200);assert.equal((await r.json()).data[0].id,"600000047448");
 r=await request({type:"search",q:"PENSTREP 400",page:"1"});assert.equal(r.status,200);assert.equal((await r.json()).data[0].id,"700000123818");
 r=await request({type:"search",q:"LT/2/02/1393/001",page:"1"});assert.equal(r.status,200);assert.equal((await r.json()).data[0].id,row.med_id);
 r=await request({type:"search",q:"600000096472",page:"1"});assert.equal(r.status,200);assert.equal((await r.json()).data[0].id,row.med_id);
 r=await request({type:"search",q:"SHOTAPNE",page:"1"});assert.equal(r.status,200);const suggestion=await r.json();assert.equal(suggestion.approximate,true);assert.equal(suggestion.data[0].id,row.med_id);
 assert.equal(indexReads,1);assert.equal(objects.size,0);
 r=await request({type:"catalog-full"});assert.equal(r.status,200);assert.equal((await r.json())._data.length,1001);assert.match(lastQuery,/\/:format\/json$/);assert.equal(objects.size,0);
 fullFailure=true;r=await request({type:"catalog-full"});assert.equal(r.status,502);assert.equal((await r.json()).error,"Open data HTTP 500");fullFailure=false;
 authenticated=false;r=await request({type:"catalog-full"});assert.equal(r.status,401);authenticated=true;
 r=await request({type:"catalog-page",page:1});assert.equal(r.status,200);const catalog=await r.json();assert.equal(catalog.next,false);assert.equal(catalog.data[0].packIds,row.pakuociu_id);assert.equal(catalog.data[0].legal,"Receptinis");assert.equal(catalog.data[0].form,"Injekcinė suspensija");assert.equal(catalog.data[0].islauka,undefined);assert.equal(objects.size,0);
 r=await request({type:"catalog-page",page:21});assert.equal(r.status,400);
 authenticated=false;r=await request({type:"catalog-page",page:1});assert.equal(r.status,401);authenticated=true;

 r=await request({type:"card",id:row.med_id}); const c=await r.json();assert.equal(c.openData.raw.islauka,row.islauka);assert.equal(c.routes.length,0);assert.equal(objects.size,0);
 rejectCard=true;r=await request({type:"card",id:row.med_id});assert.equal(r.status,200);assert.equal((await r.json()).id,row.med_id);assert.match(lastQuery,new RegExp(row._id));rejectCard=false;
 const ref={id:row.med_id,revision:row._revision};
 r=await request({type:"save",...ref,revision:"00000000-0000-0000-0000-000000000000"});assert.equal(r.status,409);assert.equal(objects.size,0);
 forceWriteFailure=true;r=await request({type:"save",...ref});assert.equal(r.status,502);assert.equal(objects.size,0);forceWriteFailure=false;
 r=await request({type:"save",...ref});assert.equal(r.status,200);assert.equal(objects.size,1);
 const form=new FormData();for(const [k,v] of Object.entries({type:"pdf-upload",...ref,confirmed:"yes"}))form.append(k,v);form.append("file",new File(["%PDF-test"],"test.pdf",{type:"application/pdf"}));
 r=await request(form);assert.equal(r.status,200);assert.equal(objects.size,3);
 r=await request({type:"pdf-download",...ref});assert.equal(r.status,200);assert.equal(await r.text(),"%PDF-test");assert.equal(r.headers.get("Content-Type"),"application/octet-stream");
 authenticated=false;r=await request({type:"pdf-download",...ref});assert.equal(r.status,401);
 console.log("PASS: public data mapping, no implicit cloud writes, revision mismatch, failed R2 writes, account-private verified PDF round trip, authorization");
})().catch(e=>{console.error(e);process.exit(1)});
