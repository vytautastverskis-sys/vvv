const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const code=fs.readFileSync("js/narcotics.js","utf8");
const mk="same";
const batches=Object.fromEntries([
 ["a","Test 10 mg/ml","ml","Injekcinis tirpalas"],
 ["b","Test 10 mg/ml","vnt","Injekcinis tirpalas"],
 ["c","Test 20 mg/ml","ml","Injekcinis tirpalas"],
 ["d","Test 10 mg/ml","ml","Geriamasis tirpalas"]
].map(([id,name,unit,registryForm])=>[id,{id,med_key:mk,name,unit,registryForm,kind:"narkotinis"}]));
const db={batches,catalog:{},movements:[]};
function mov(batch,type,qty,day){
 const {name,unit,kind}=batches[batch];
 db.movements.push({batch,med_key:mk,name,unit,kind,type,qty,received_at:"2026-12-"+day,at:"",invoice:{supplier:"test"}});
}
mov("a","užpajamavimas",100,"01");mov("b","užpajamavimas",4,"01");
mov("c","užpajamavimas",50,"01");mov("d","užpajamavimas",75,"01");
mov("a","nurašymas",-10,"02");mov("b","nurašymas",-1,"02");mov("c","nuostolis",-5,"02");
const corrections=[{batchId:"d",med_key:mk,name:batches.d.name,unit:"ml",date:"2026-12-03",qty:-2}];
const ctx=vm.createContext({loadM:()=>db,loadN:()=>({corrections}),loadA:()=>({farms:{}}),key:v=>v,fmtQ:String});
vm.runInContext(code.slice(code.indexOf("function narcAccountingIdentity"),code.indexOf("function findPendingTreatmentMed")),ctx);
const all=vm.runInContext("getNarcEntries()",ctx);
const groups=vm.runInContext("narcAccountingGroups(loadM(),getNarcEntries())",ctx);
assert.equal(groups.size,4);
for(const [id,expected] of [["a",90],["b",3],["c",45],["d",73]]){
 const identity=vm.runInContext("narcAccountingIdentity(loadM(),loadM().batches["+JSON.stringify(id)+"])",ctx);
 const entries=all.filter(e=>e.accounting_id===identity.id);
 assert.equal(entries.at(-1).balance,expected);
 assert.equal(vm.runInContext("getNarcEntries("+JSON.stringify(identity.id)+")",ctx).at(-1).balance,expected);
}
console.log("PASS: same card key with different units, recorded strengths/names and known forms keeps separate balances, including corrections and losses.");
const invoice=fs.readFileSync("js/invoices.js","utf8");
const invoiceCtx=vm.createContext({norm:v=>String(v||"").trim()});
vm.runInContext(invoice.slice(invoice.indexOf("function invoiceRegBase"),invoice.indexOf("function invoiceRegAlias")),invoiceCtx);
const product=vm.runInContext('invoiceNarcProduct({kind:"narkotinis",name:"Test 10mg/ml",_registry:{row:{id:"reg1",code:"LT/2/02/1234",name:"Test 10 mg/ml",form:"Injekcinis tirpalas"}}})',invoiceCtx);
assert.equal(product.origin,"VET");assert.equal(product.strength,"10mg/ml");
const unknown=vm.runInContext('invoiceNarcProduct({kind:"narkotinis",name:"Test 10mg/ml"})',invoiceCtx);
assert.equal(unknown.origin,"");assert.equal(unknown.form,"");
assert.equal(vm.runInContext('invoiceNarcProduct({kind:"receptinis",name:"Test"})',invoiceCtx),null);
db.batches.a.accountingProduct=product;
db.catalog[mk]={name:"Changed name 20 mg/ml",registryForm:"Changed form"};
const snapBefore=vm.runInContext('narcAccountingIdentity(loadM(),loadM().batches.a)',ctx);
db.catalog[mk].registryForm="Changed again";
const snapAfter=vm.runInContext('narcAccountingIdentity(loadM(),loadM().batches.a)',ctx);
assert.equal(snapBefore.id,snapAfter.id);assert.equal(snapAfter.form,"Injekcinis tirpalas");assert.equal(snapAfter.origin,"VET");
const updatedEvents=vm.runInContext("getNarcEntries()",ctx);
assert.equal(updatedEvents.filter(e=>e.accounting_id===snapAfter.id).at(-1).balance,90);
assert.match(invoice,/else\{ db\.batches\[bk\]=b=\{id:bk,owner,med_key:mk,\.\.\.\(accountingProduct\?\{accountingProduct\}:\{\}\)/);
assert.match(invoice,/batch:bk,med_key:mk,\.\.\.\(accountingProduct\?\{accountingProduct\}:\{\}\)/);
console.log("PASS: confirmed VMVT identity is retained at receipt and later card edits cannot change the new batch's account group or VET marking. Manual origin stays unknown.");
