const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const code = fs.readFileSync(path.join(ROOT, "js/opened-vials.js"), "utf8");
const ctx = vm.createContext({ console });
vm.runInContext(code, ctx);
const ov = ctx.vetOpenedVials;

const T0 = Date.parse("2026-12-21T09:00:00.000Z");
const ISO_T0 = new Date(T0).toISOString();
const DAY = 24 * 3600 * 1000;
const HOUR = 3600 * 1000;

let seq = 1;
const uidFn = () => `id_${seq++}`;

const card28d = {
  name: "TestMed",
  leafletData: {
    shelf_life_after_opening_unit: "days",
    shelf_life_after_opening_value: 28
  }
};

// 1. 5 x 100 ml, take 15 ml -> 4 unopened, F1: 85 ml, total 485 ml, usable 485 ml, expired 0
{
  const batch = {
    id: "b1", name: "TestMed", serial: "S1", expiry: "2028-06-30",
    unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 500
  };
  const res = ov.applyVialConsumption(batch, card28d, 15, { openedAtIso: ISO_T0, evalTimeMs: T0, uidFn });
  assert.equal(batch.qty_left, 485);
  assert.equal(batch.openedVials.length, 1);
  assert.equal(batch.openedVials[0].code, "F1");
  assert.equal(batch.openedVials[0].qty_left, 85);
  assert.equal(res.allocations.length, 1);
  assert.equal(res.allocations[0].type, "new");
  const ev = ov.evaluateBatchStock(batch, card28d, T0 + HOUR);
  assert.equal(ev.totalPhysical, 485);
  assert.equal(ev.usableQty, 485);
  assert.equal(ev.expiredQty, 0);
  assert.equal(ev.unopenedFullPacks, 4);
  assert.equal(ev.openUsableVials.length, 1);
  assert.equal(ev.openUsableVials[0].qty_left, 85);
}

// 2. 2 x 10 tablets, take 3 -> 1 unopened, F1: 7, total 17
{
  const batch = {
    id: "b2", name: "TestTabs", serial: "T1", expiry: "2028-01-01",
    unit: "tabl.", pack_size: 10, pack_unit: "tabl.", qty_left: 20
  };
  ov.applyVialConsumption(batch, {}, 3, { openedAtIso: ISO_T0, evalTimeMs: T0, uidFn });
  const ev = ov.evaluateBatchStock(batch, {}, T0 + HOUR);
  assert.equal(ev.totalPhysical, 17);
  assert.equal(ev.unopenedFullPacks, 1);
  assert.equal(ev.openBlockedVials[0].qty_left, 7);
  assert.equal(ev.usableQty, 10);
  assert.equal(ev.blockedQty, 7);
}

// 3. Two opened vials (F1: 60 ml, F2: 40 ml, total 100 ml) -> 0 unopened full packs
{
  const batch = {
    id: "b3", name: "TestMed", serial: "S3", expiry: "2028-06-30",
    unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 100,
    openedVials: [
      { id: "v1", code: "F1", capacity: 100, qty_left: 60, opened_at: ISO_T0, status: "open" },
      { id: "v2", code: "F2", capacity: 100, qty_left: 40, opened_at: new Date(T0 + 2 * DAY).toISOString(), status: "open" }
    ]
  };
  const ev = ov.evaluateBatchStock(batch, card28d, T0 + 3 * DAY);
  assert.equal(ev.totalPhysical, 100);
  assert.equal(ev.unopenedFullPacks, 0);
  assert.equal(ev.openUsableVials.length, 2);
  const txt = ov.formatBatchStockCell(batch, card28d, T0 + 3 * DAY);
  assert.ok(txt.includes("0 piln."));
  assert.ok(txt.includes("F1: 60 ml"));
  assert.ok(txt.includes("F2: 40 ml"));
}

// 4. Same batch, two vials opened at different times (28 d): F1 expires while F2 & unopened stay usable
{
  const batch = {
    id: "b4", name: "TestMed", serial: "S4", expiry: "2028-06-30",
    unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 250,
    openedVials: [
      { id: "v1", code: "F1", capacity: 100, qty_left: 85, opened_at: ISO_T0, status: "open" },
      { id: "v2", code: "F2", capacity: 100, qty_left: 65, opened_at: new Date(T0 + 10 * DAY).toISOString(), status: "open" }
    ]
  };
  // At day 30: F1 (opened day 0) expired, F2 (opened day 10) still valid until day 38, plus 1 unopened pack (100 ml)
  const checkMs = T0 + 30 * DAY;
  const ev = ov.evaluateBatchStock(batch, card28d, checkMs);
  assert.equal(ev.openExpiredVials.length, 1);
  assert.equal(ev.openExpiredVials[0].code, "F1");
  assert.equal(ev.openExpiredQty, 85);
  assert.equal(ev.openUsableVials.length, 1);
  assert.equal(ev.openUsableVials[0].code, "F2");
  assert.equal(ev.unopenedFullPacks, 1);
  assert.equal(ev.usableQty, 165);
  assert.equal(ev.expiredQty, 85);
  assert.equal(ov.planVialConsumption(batch, card28d, 10, { choice: "v1", evalTimeMs: checkMs }).ok, false);
  assert.equal(ov.planVialConsumption(batch, card28d, 170, { evalTimeMs: checkMs }).ok, false);
  assert.equal(ov.planVialConsumption(batch, card28d, 20, { choice: "v2", evalTimeMs: checkMs }).ok, true);
}

// 5. Manufacturer expiry earlier than opened_at + 28 d -> clamped to manufacturer expiry (never extended)
{
  const exp = ov.computeVialExpiry("2026-12-20T09:00:00.000Z", "2026-12-25", ov.getCardOpenShelfLife(card28d));
  assert.equal(exp.limitedBy, "manufacturer");
  assert.ok(new Date(exp.expiresAt).getFullYear() === 2026 && new Date(exp.expiresAt).getMonth() === 11 && new Date(exp.expiresAt).getDate() === 25);
}

// 6. Split across vials: F1: 15 ml + 1 x 100 ml unopened, take 20 ml -> F1 empty (15) + F2 new (5, 95 left)
{
  const batch = {
    id: "b6", name: "TestMed", serial: "S6", expiry: "2028-06-30",
    unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 115,
    openedVials: [
      { id: "v1", code: "F1", capacity: 100, qty_left: 15, opened_at: ISO_T0, status: "open" }
    ],
    nextVialSeq: 2
  };
  const res = ov.applyVialConsumption(batch, card28d, 20, { openedAtIso: new Date(T0 + DAY).toISOString(), evalTimeMs: T0 + DAY, uidFn });
  assert.equal(batch.qty_left, 95);
  assert.equal(res.allocations.length, 2);
  assert.equal(res.allocations[0].code, "F1");
  assert.equal(res.allocations[0].take, 15);
  assert.equal(res.allocations[1].code, "F2");
  assert.equal(res.allocations[1].take, 5);
  assert.equal(batch.openedVials[0].status, "empty");
  assert.equal(batch.openedVials[0].qty_left, 0);
  assert.equal(batch.openedVials[1].status, "open");
  assert.equal(batch.openedVials[1].qty_left, 95);
}

// 7. Explicit selection of F2 leaves F1 untouched
{
  const batch = {
    id: "b7", name: "TestMed", serial: "S7", expiry: "2028-06-30",
    unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 140,
    openedVials: [
      { id: "v1", code: "F1", capacity: 100, qty_left: 60, opened_at: ISO_T0, status: "open" },
      { id: "v2", code: "F2", capacity: 100, qty_left: 80, opened_at: new Date(T0 + DAY).toISOString(), status: "open" }
    ]
  };
  ov.applyVialConsumption(batch, card28d, 10, { choice: "v2", evalTimeMs: T0 + 2 * DAY, uidFn });
  assert.equal(batch.openedVials[0].qty_left, 60);
  assert.equal(batch.openedVials[1].qty_left, 70);
  assert.equal(batch.qty_left, 130);
}

// 8. Separate serials stay separate batches
{
  const bA = { id: "sA", name: "TestMed", serial: "SER-A", expiry: "2028-06-30", unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 100 };
  const bB = { id: "sB", name: "TestMed", serial: "SER-B", expiry: "2028-06-30", unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 100 };
  ov.applyVialConsumption(bA, card28d, 25, { openedAtIso: ISO_T0, evalTimeMs: T0, uidFn });
  assert.equal(bA.qty_left, 75);
  assert.equal(bA.openedVials.length, 1);
  assert.equal(bB.qty_left, 100);
  assert.equal(bB.openedVials, undefined);
}

// 9. Explicit disposal of expired F1 (85 ml) from 485 ml -> qty_left = 400, expiredQty = 0, nuostolis -85; double disposal throws
{
  const batch = {
    id: "b9", name: "TestMed", owner: "vet", kind: "receptinis", serial: "S9", expiry: "2028-06-30",
    unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 485,
    openedVials: [
      { id: "v9", code: "F1", capacity: 100, qty_left: 85, opened_at: ISO_T0, status: "open" }
    ]
  };
  const mv = ov.disposeOpenedVial(batch, "v9", { reason: "Pasibaigė terminas po atidarymo", actor: "Vytas", disposedAtIso:new Date(T0+40*DAY).toISOString(), uidFn });
  assert.equal(batch.qty_left, 400);
  assert.equal(mv.type, "nuostolis");
  assert.equal(mv.qty, -85);
  assert.equal(mv.loss_reason, "Pasibaigė terminas po atidarymo");
  assert.equal(mv.vet, "Vytas");
  const ev = ov.evaluateBatchStock(batch, card28d, T0 + 40 * DAY);
  assert.equal(ev.expiredQty, 0);
  assert.equal(ev.usableQty, 400);
  assert.throws(() => ov.disposeOpenedVial(batch, "v9", { reason: "Again", actor: "Vytas", uidFn }));
}

// 10. "immediate", "none", and null (unknown) shelf-life behaviors
{
  const batch = {
    id: "b10", name: "Vax", serial: "V1", expiry: "2028-06-30",
    unit: "ml", pack_size: 50, pack_unit: "ml", qty_left: 40,
    openedVials: [{ id: "vi", code: "F1", capacity: 50, qty_left: 40, opened_at: ISO_T0, status: "open" }]
  };
  const cardImm = { openShelfLife: { unit: "immediate", value: null } };
  assert.equal(ov.evaluateBatchStock(batch, cardImm, T0 + 60000).openExpiredQty, 40);
  const cardNone = { openShelfLife: { unit: "none", value: null } };
  assert.equal(ov.evaluateBatchStock(batch, cardNone, T0 + 100 * DAY).openExpiredQty, 0);
  const evUnknown = ov.evaluateBatchStock(batch, {}, T0 + 100 * DAY);
  assert.equal(evUnknown.shelfLife.status, "unknown");
  assert.equal(evUnknown.openBlockedVials[0].openTermUnknown, true);
  assert.equal(evUnknown.usableQty, 0);
  assert.equal(evUnknown.openExpiredQty, 0);
}

// 11. Pre-opening a vial manually preserves batch.qty_left and decreases unopenedFullPacks by 1
{
  const batch = {
    id: "b11", name: "TestMed", serial: "S11", expiry: "2028-06-30",
    unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 300
  };
  const v = ov.openNewVialManually(batch, card28d, { openedAtIso: ISO_T0, capacity: 100, nowMs: T0 + HOUR, uidFn });
  assert.equal(batch.qty_left, 300);
  assert.equal(v.code, "F1");
  assert.equal(v.qty_left, 100);
  const ev = ov.evaluateBatchStock(batch, card28d, T0 + HOUR);
  assert.equal(ev.unopenedFullPacks, 2);
  assert.equal(ev.openUsableVials.length, 1);
}

// 12. Retroactive treatment time (09:00 opened, 2 h shelf-life -> 11:00): 10:00 allowed, 12:00 blocked
{
  const card2h = { openShelfLife: { unit: "hours", value: 2 } };
  const batch = {
    id: "b12", name: "Short", serial: "SH1", expiry: "2028-06-30",
    unit: "ml", pack_size: 50, pack_unit: "ml", qty_left: 30,
    openedVials: [{ id: "vs", code: "F1", capacity: 50, qty_left: 30, opened_at: ISO_T0, status: "open" }]
  };
  assert.equal(ov.planVialConsumption(batch, card2h, 10, { evalTimeMs: T0 + 1 * HOUR }).ok, true);
  assert.equal(ov.planVialConsumption(batch, card2h, 10, { evalTimeMs: T0 + 3 * HOUR }).ok, false);
}

// 13. Legacy partial batch is blocked until an actual opening date is recorded
{
  const batch = {
    id: "b13", name: "Legacy", serial: "L1", expiry: "2028-06-30",
    unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 90, openedVials: []
  };
  assert.equal(ov.planVialConsumption(batch,card28d,10,{evalTimeMs:T0}).ok,false);
  assert.equal(ov.evaluateBatchStock(batch,card28d,T0).blockedQty,90);
  assert.equal(batch.qty_left,90);
  const v=ov.openNewVialManually(batch,card28d,{openedAtIso:ISO_T0,capacity:90,fromUntracked:true,nowMs:T0,uidFn});
  assert.equal(v.capacity,100);
  ov.applyVialConsumption(batch,card28d,10,{evalTimeMs:T0+HOUR,uidFn});
  assert.equal(batch.qty_left,80);
  assert.equal(v.qty_left,80);
}

// 14. Static wiring checks
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  const idxOv = html.indexOf("js/opened-vials.js");
  const idxMl = html.indexOf("js/medicine-ledgers.js");
  const idxTr = html.indexOf("js/treatments.js");
  assert.ok(idxOv > 0 && idxOv < idxMl && idxMl < idxTr, "opened-vials.js must load before medicine-ledgers.js and treatments.js");
  assert.ok(html.includes('id="med-card-open-mode"'));
  assert.ok(html.includes('id="stock-expired-alert"'));
  assert.ok(html.includes('id="stock-vials-panel"'));
  const ledgers = fs.readFileSync(path.join(ROOT, "js/medicine-ledgers.js"), "utf8");
  assert.ok(!/\bsaveM\s*\(/.test(ledgers), "medicine-ledgers.js must not call undefined saveM()");
}

console.log("PASS: opened-vials tracks per-vial expiry, FEFO selection, clamping, splits, manual opening, loss disposal, retroactive checks, legacy remainders, and HTML/JS wiring.");

// Regression tests: never use more than the physical balance.
const fresh = () => ({id:"safety",med_key:"med",name:"Synthetic",expiry:"2028-06-30",unit:"ml",pack_size:100,pack_unit:"ml",qty_left:100});
const use = (b,card,q,options={})=>ov.applyVialConsumption(b,card,q,{evalTimeMs:T0,openedAtIso:ISO_T0,uidFn,...options});
const twoHours={openShelfLife:{unit:"hours",value:2}};
{
  const b=fresh(); use(b,twoHours,10);
  assert.equal(ov.evaluateBatchStock(b,card28d,T0+3*HOUR).usableQty,0,"later card must not extend vial life");
  assert.equal(ov.evaluateBatchStock(b,{},T0+HOUR).usableQty,90,"stored known rule works if card unavailable");
  ov.preserveVialLimits({b},"med",twoHours,{openShelfLife:{unit:"hours",value:1}});
  ov.preserveVialLimits({b},"med",{openShelfLife:{unit:"hours",value:1}},card28d);
  assert.equal(ov.evaluateBatchStock(b,card28d,T0+2*HOUR).usableQty,0,"shortening persists after extension");
}
{
  const b=fresh();use(b,{},10);
  const e=ov.evaluateBatchStock(b,{},T0+HOUR);
  assert.equal(e.totalPhysical,90);assert.equal(e.usableQty,0);assert.equal(e.blockedQty,90);
  assert.equal(ov.planVialConsumption(b,{},1,{evalTimeMs:T0+HOUR}).ok,false);
  ov.preserveVialLimits({b},"med",{},twoHours);
  assert.equal(ov.evaluateBatchStock(b,twoHours,T0+HOUR).usableQty,90);
}
{
  const b=fresh();use(b,twoHours,10);b.qty_left=20;
  const snapshot=JSON.stringify(b);const e=ov.evaluateBatchStock(b,twoHours,T0+HOUR);
  assert.ok(e.integrityError);assert.equal(e.usableQty,0);assert.equal(e.blockedQty,20);
  assert.throws(()=>use(b,twoHours,1));assert.equal(JSON.stringify(b),snapshot);
}
{
  const b=fresh();const snapshot=JSON.stringify(b);
  for(const openedAtIso of ["","invalid",new Date(T0+HOUR).toISOString(),new Date(T0-3*HOUR).toISOString()]){
    assert.equal(ov.planVialConsumption(b,twoHours,10,{evalTimeMs:T0,openedAtIso}).ok,false);
  }
  assert.equal(JSON.stringify(b),snapshot);
  assert.throws(()=>ov.openNewVialManually(b,twoHours,{openedAtIso:new Date(T0+HOUR).toISOString(),nowMs:T0,capacity:100}));
  assert.throws(()=>ov.openNewVialManually(b,twoHours,{openedAtIso:ISO_T0,nowMs:T0,capacity:10}));
  assert.throws(()=>ov.openNewVialManually(b,twoHours,{openedAtIso:ISO_T0,nowMs:T0,capacity:100,reservedQty:5}));
}
{
  const b=fresh();use(b,twoHours,10,{evalTimeMs:T0+HOUR,openedAtIso:new Date(T0+HOUR).toISOString()});
  assert.equal(ov.evaluateBatchStock(b,twoHours,T0).usableQty,0);
  assert.equal(ov.evaluateBatchStock(b,twoHours,T0).blockedQty,90);
}
{
  const b=fresh(); const res=use(b,twoHours,10);const v=b.openedVials[0];
  const snapshot=JSON.stringify(b);
  assert.throws(()=>ov.disposeOpenedVial(b,v.id,{reason:"test",actor:"test",reservedQty:2}));
  assert.throws(()=>ov.correctBatchStock(b,-10,{}));
  assert.equal(JSON.stringify(b),snapshot);
  ov.correctBatchStock(b,-10,{vialId:v.id});
  assert.equal(b.qty_left,80);assert.equal(v.qty_left,80);
  ov.returnVialConsumption(b,{qty:-10,vialAllocations:res.allocations},ISO_T0);
  assert.equal(b.qty_left,90);assert.equal(v.qty_left,90);
  ov.disposeOpenedVial(b,v.id,{reason:"test",actor:"test",disposedAtIso:new Date(T0+HOUR).toISOString()});
  const after=JSON.stringify(b);
  assert.throws(()=>ov.returnVialConsumption(b,{qty:-10,vialAllocations:res.allocations},ISO_T0));
  assert.equal(JSON.stringify(b),after);
}
{
  const b=fresh();b.expiry="2028-02-31";
  assert.equal(ov.evaluateBatchStock(b,twoHours,T0).usableQty,0);
  assert.equal(ov.planVialConsumption(b,twoHours,1,{evalTimeMs:T0}).ok,false);
  assert.equal(ov.treatmentTimeMs({date:"2026-12-21"},{}),null);
  assert.equal(ov.treatmentTimeMs({firstDoseAt:ISO_T0},{}),T0);
  assert.ok(ov.laterStockMovement([{batch:"b",used_at:new Date(T0+HOUR).toISOString()}],"b",T0,"2026-12-21"));
  assert.equal(ov.laterStockMovement([{batch:"b",used_at:ISO_T0}],"b",T0,"2026-12-21"),null);
}
console.log("PASS: safety regressions — physical balance, immutable expiry limits, unknown stock, timestamps, reservations, disposal and returns.");

// Individual packages: integer corrections only, and inconsistent legacy balances require inventory.
{
  const b={id:"individual-correction",unit:"vnt",pack_unit:"vnt",pack_size:24,stock_pack_mode:"individual",qty_left:24,expiry:"2028-06-30"};
  const original=JSON.stringify(b);
  for(const delta of [-0.5,0.5,-1.25,1.25]){
    assert.throws(()=>ov.correctBatchStock(b,delta),/sveikais vienetais/);
    assert.equal(JSON.stringify(b),original);
  }
  ov.correctBatchStock(b,-1);assert.equal(b.qty_left,23);
  ov.correctBatchStock(b,1);assert.equal(b.qty_left,24);
  b.qty_left=23.5;
  assert.ok(ov.evaluateBatchStock(b,{},T0).integrityError);
  assert.equal(ov.evaluateBatchStock(b,{},T0).usableQty,0);
  assert.equal(ov.planVialConsumption(b,{},1,{evalTimeMs:T0}).ok,false);
  assert.throws(()=>ov.correctBatchStock(b,0.5),/inventorizuoti/);
  const measured=fresh();use(measured,twoHours,10);
  ov.correctBatchStock(measured,-0.5,{vialId:measured.openedVials[0].id});
  assert.equal(measured.qty_left,89.5);
}
console.log("PASS: indivisible package corrections and fractional legacy balance safety.");

// Entire expired batch: one loss, no double decrement, no special-stock bypass.
{
  const b={id:"expiry",name:"Test",kind:"receptinis",unit:"ml",pack_unit:"ml",pack_size:100,qty_left:200,expiry:"2026-12-22"};
  ov.applyVialConsumption(b,card28d,15,{evalTimeMs:T0,openedAtIso:ISO_T0,uidFn});
  const at="2026-12-23T09:00:00.000Z", before=JSON.stringify(b);
  assert.throws(()=>ov.disposeExpiredBatch(b,card28d,{actor:"Test",disposedAtIso:ISO_T0,uidFn}));
  assert.throws(()=>ov.disposeExpiredBatch(b,card28d,{actor:"Test",disposedAtIso:at,reservedQty:1,uidFn}));
  assert.throws(()=>ov.disposeExpiredBatch(b,card28d,{actor:"Test",disposedAtIso:at,specialHandling:true,uidFn}));
  assert.throws(()=>ov.disposeExpiredBatch(b,{rxStatus:"narkotinis"},{actor:"Test",disposedAtIso:at,uidFn}));
  assert.equal(JSON.stringify(b),before);
  const m=ov.disposeExpiredBatch(b,card28d,{actor:"Test",disposedAtIso:at,uidFn});
  assert.equal(m.qty,-185);assert.equal(m.type,"nuostolis");assert.equal(m.unopened_qty,100);assert.equal(m.disposedVials[0].qty,85);
  assert.equal(b.qty_left,0);assert.equal(b.openedVials[0].qty_left,0);assert.equal(b.openedVials[0].status,"disposed");
  assert.throws(()=>ov.disposeExpiredBatch(b,card28d,{actor:"Test",disposedAtIso:at,uidFn}));
  const indiv={id:"i",kind:"nereceptinis",stock_pack_mode:"individual",unit:"vnt",pack_unit:"vnt",pack_size:24,qty_left:23,expiry:"2026-12-22"};
  assert.equal(ov.disposeExpiredBatch(indiv,{}, {actor:"Test",disposedAtIso:at}).qty,-23);assert.equal(indiv.qty_left,0);
}
console.log("PASS: entire expired ordinary batch, traceability, reservations and repeat protection.");

// Manufacturer expiry warnings use calendar-day thresholds; expiry date is still usable until end of day.
{
  const b={id:"warn",qty_left:100,unit:"ml",pack_unit:"ml",pack_size:100,expiry:"2026-12-31"};
  const when=(y,m,d,h=12)=>new Date(y,m-1,d,h).getTime();
  const at=(d)=>ov.evaluateBatchStock(b,card28d,d);
  assert.equal(at(when(2026,11,30)).mfgWarning,"");
  assert.equal(at(when(2026,12,1)).mfgWarning,"soon");
  assert.equal(at(when(2026,12,16)).mfgWarning,"soon");
  assert.equal(at(when(2026,12,17)).mfgWarning,"urgent");
  assert.equal(at(when(2026,12,31)).mfgDaysLeft,0);
  assert.equal(at(when(2026,12,31)).usableQty,100);
  assert.equal(at(when(2027,1,1)).mfgExpired,true);
  assert.equal(at(when(2027,1,1)).mfgWarning,"");
  assert.equal(at(when(2027,1,1)).usableQty,0);
}
console.log("PASS: manufacturer calendar expiry alert boundaries (30/14/0 days).");
