const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const code=fs.readFileSync("js/narcotics.js","utf8");
const nodes={};const el=(tag,text)=>({tag,text,value:"",children:[],classList:{remove(){}},appendChild(n){this.children.push(n);return n;}});
const $=id=>nodes[id]??(nodes[id]=el("div"));
$("narc-rep-type").value="quarter";$("narc-rep-month").value="2026-12";
let printed=0,alerts=[];
const ctx=vm.createContext({el,$,alert:s=>alerts.push(s),fmtQ:String,num:v=>+String(v).replace(",","."),todayStr:()=>"2026-12-27",loadM:()=>({batches:{b:{kind:"narkotinis",med_key:"m",name:"Test",unit:"ml"}}}),getNarcEntries:()=>[{accounting_id:JSON.stringify(["m","test","","ml","",""]),med_key:"m",name:"Test",unit:"ml",form:"",sortDate:"2026-12-01",qty_in:100,qty_out:15,qty_adjustment:0,balance:85}],localStorage:{getItem:()=>""},VETSTORE:"vet",esc:String,window:{print:()=>printed++}});
vm.runInContext('let narcReportState=null;\n'+code.slice(code.indexOf('function narcAccountingIdentity'),code.indexOf('function getNarcEntries'))+code.slice(code.indexOf("function buildNarcReport()"),code.indexOf("syncFarmSelectors();",code.indexOf("function buildNarcReport()"))),ctx);
vm.runInContext("buildNarcReport()",ctx);
const state=()=>vm.runInContext("narcReportState.rows[0]",ctx);
assert.equal(state().end,"85");assert.equal(state().fact,"");
const fields=$("narc-rep-tbl").children[1].children[0].children.map(td=>td.children[0]);
assert.equal(fields[6].readOnly,true);assert.equal(fields[7].readOnly,undefined);
$("narc-rep-print").onclick();assert.equal(printed,1);assert.match($("print-sheet").innerHTML,/Nepatikrinta/);
fields[7].value="0";fields[7].oninput();$("narc-rep-print").onclick();assert.equal(printed,2);assert.doesNotMatch($("print-sheet").innerHTML,/Nepatikrinta/);
fields[7].value="-2";fields[7].oninput();$("narc-rep-print").onclick();assert.equal(printed,2);assert.equal(alerts.length,1);
console.log("PASS: actual inventory remains unverified until explicitly entered; calculated figures are read-only.");

const accounting_id=JSON.stringify(["m","test","","ml","",""]);
const packs=[100,50];
ctx.loadM=()=>({batches:Object.fromEntries(packs.map(size=>[size,{kind:"narkotinis",med_key:"m",name:"Test",unit:"ml",pack_size:size,pack_unit:"ml"}]))});
ctx.getNarcEntries=()=>packs.flatMap(size=>[
 {accounting_id,package_id:JSON.stringify([size,"ml",null,""]),package_label:size+" ml",name:"Test",unit:"ml",form:"",sortDate:"2026-09-01",qty_in:size,qty_out:0,qty_adjustment:0,balance:150},
 {accounting_id,package_id:JSON.stringify([size,"ml",null,""]),package_label:size+" ml",name:"Test",unit:"ml",form:"",sortDate:"2026-12-01",qty_in:0,qty_out:size/10,qty_adjustment:0,balance:135}
]);
vm.runInContext("buildNarcReport()",ctx);
const rows=vm.runInContext("narcReportState.rows",ctx);
assert.equal(rows.length,2);
assert.equal(rows.find(r=>r.med.endsWith("100 ml")).start,"100");
assert.equal(rows.find(r=>r.med.endsWith("100 ml")).end,"90");
assert.equal(rows.find(r=>r.med.endsWith("50 ml")).start,"50");
assert.equal(rows.find(r=>r.med.endsWith("50 ml")).end,"45");
$("narc-rep-type").value="month";
vm.runInContext("buildNarcReport()",ctx);
assert.equal(vm.runInContext("narcReportState.rows.length",ctx),1);
assert.equal(state().start,"150");
assert.equal(state().end,"135");
console.log("PASS: quarterly draft separates known stock package sizes and recomputes opening balance per package; monthly check still groups by medicine.");
