const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('js/invoices.js','utf8');
const ctx=vm.createContext({key:s=>String(s||'').trim().toLowerCase().replace(/[|.]/g,''),nk:s=>String(s||'').trim().toLowerCase().replace(/[^\p{L}\p{N}% ]+/gu,' ').trim(),num:s=>s==null||s===''?NaN:Number(String(s).replace(',','.')),supplierCodeKey:s=>String(s||''),loadSuppliers:()=>[{id:'s',company_code:'123'}]});
vm.runInContext(src.slice(src.indexOf('function invoiceRecordedRows('),src.indexOf('function checks()')),ctx);
function go(s){return JSON.parse(JSON.stringify(vm.runInContext(s,ctx)));}
vm.runInContext(`const a={code:'X',name:'A',serial:'01',expiry:'2028-01-01',invoice_qty:2,invoice_unit:'vnt',invoice_unit_price:10,line_net:20}; const b={...a,code:'Y',name:'B'}; const old=[{identity:invoiceLineIdentity(a)}];`,ctx);
assert.deepEqual(go('invoiceReconcileLines([a,b],old)'),['recorded','new']);
assert.deepEqual(go('invoiceReconcileLines([a],old)'),['recorded']);
assert.deepEqual(go('invoiceReconcileLines([a,a],old)'),['recorded','ambiguous']);
assert.deepEqual(go('invoiceReconcileLines([{...a,invoice_qty:3}],old)'),['ambiguous']);
assert.deepEqual(go('invoiceReconcileLines([{...a,serial:"02"}],old)'),['new']);
assert.deepEqual(go('invoiceReconcileLines([b,b],[])'),['new','ambiguous']);
assert.deepEqual(go(`invoiceReconcileLines([a],invoiceRecordedRows({movements:[{type:'užpajamavimas',invoice:{number:'1',supplier_code:'123'},invoice_line:invoiceLineIdentity(a)}]},'s','S','1'))`),['recorded']);
assert.equal(go(`invoiceRecordedRows({supplyExpenses:[{invoice_number:'1',supplier_id:'s',invoice_line:invoiceLineIdentity(b)}]},'s','S','1').length`),1);
console.log('PASS: repeated invoice, missing page, ambiguous quantities, separate batch, supply expenses.');
