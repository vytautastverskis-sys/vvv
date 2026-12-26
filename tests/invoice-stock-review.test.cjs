const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const code=fs.readFileSync("js/invoices.js","utf8");
const ctx=vm.createContext({});vm.runInContext(
'const num=v=>v===""||v==null?NaN:+String(v).replace(",",".");const fmtQ=q=>String(Number((+q).toFixed(3)));const isPieceUnit=u=>/^(vnt|pak|dėž)$/i.test(u);'+
code.slice(code.indexOf("function parsePack"),code.indexOf("const isoDate"))+
code.slice(code.indexOf("function invoiceStockDefaults"),code.indexOf("function invoiceRegSelect")),ctx);
function line(name,invoice_qty,invoice_unit,invoice_unit_price,line_net){
  ctx.data={name,invoice_qty,invoice_unit,invoice_unit_price,line_net};
  return vm.runInContext("(()=>{const l={...data,...invoiceStockDefaults(data.name,data.invoice_unit)};invoiceNormalizePackage(l);return l;})()",ctx);
}
let a=line("ALBIOTIC intram.tirp. 10 ml N24",10,"vnt",42.95,429.5);
assert.equal(a.qty,240);assert.equal(a.unit,"vnt");assert.equal(a.pack_size,24);assert.equal(a.container_size,10);assert.equal(a.invoice_qty,10);assert.equal(a.invoice_unit_price,42.95);assert.equal(a.unit_price,429.5/240);
let t=line("tabletės N270",3,"vnt",19.82,59.46);assert.equal(t.qty,810);assert.equal(t.unit,"vnt");
let b=line("Stenorol CRYPTO 0,5mg/ml 500 ml",5,"vnt",52.79,263.95);assert.equal(b.qty,2500);assert.equal(b.unit_price,263.95/2500);
let z=line("TETANUSAN 500 ml",12,"vnt",8.12,97.44);assert.equal(z.qty,6000);assert.equal(z.unit_price,97.44/6000);
let g=line("milteliai 1 kg",6,"kg",18.6,111.6);assert.equal(g.qty,6000);assert.equal(g.unit,"g");
ctx.data={...a,invoice_qty:2};let changed=vm.runInContext("invoiceNormalizePackage(data);data",ctx);assert.equal(changed.qty,48);
let unknown=line("Neaiški pakuotė",10,"vnt",2,20);assert.equal(unknown.qty,"");
console.log("Invoice stock: N24, N270, bottle pricing, kg → g, review recalculation, unknown package passed.");
