const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const path = require("node:path");

const dir = process.env.TEST_JS || "js";

const ctx = vm.createContext({
  console,
  todayStr: () => "2026-12-27",
  VET_OWNER: "vet",
  VETSTORE: "vet_doctor_name",
  localStorage: { getItem: () => "Vet. gyd. Vardenis" },
  loadProviderProfile: () => ({
    providerName: "MB Vetpraktika",
    providerCode: "301234567",
    providerPhone: "+37060000000",
    providerLicense: "VPL-999"
  })
});
ctx.window = ctx;
ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(path.join(dir, "opened-vials.js"), "utf8"), ctx, { filename: "opened-vials.js" });
vm.runInContext(fs.readFileSync(path.join(dir, "medical-waste.js"), "utf8"), ctx, { filename: "medical-waste.js" });

const ov = ctx.vetOpenedVials;
const mw = ctx.vetMedicalWaste;

let seq = 1;
const uidFn = () => "id_" + (seq++);
const at = "2026-12-27T09:00:00.000Z";

// 1. Ordinary expired batch write-off -> waste entry (laukiama_perdavimo) -> transfer (perduota) -> destruction (sunaikinta)
{
  const db = { catalog: {}, batches: {}, movements: [], wasteLog: [] };
  const batch = {
    id: "b-ord", owner: "vet", med_key: "m-ord", name: "Penicilinas 100 ml",
    kind: "antibiotikas", serial: "SER-1", expiry: "2026-12-20",
    unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 100
  };
  const mv = ov.disposeExpiredBatch(batch, {}, { actor: "Vet. gyd. Vardenis", disposedAtIso: at, uidFn });
  db.movements.push(mv);
  assert.equal(batch.qty_left, 0);
  assert.equal(mv.med_key, "m-ord");

  const entry = mw.createWasteEntryFromLoss(db, mv, batch, {}, { uidFn });
  assert.equal(entry.status, "laukiama_perdavimo");
  assert.equal(entry.waste_code, "18 02 08");
  assert.equal(entry.hazardous, false);
  assert.equal(entry.transfer, null);
  assert.equal(entry.destruction, null);
  assert.equal(db.wasteLog.length, 1);

  // Deduplication by source_movement_id
  const dup = mw.createWasteEntryFromLoss(db, mv, batch, {}, { uidFn });
  assert.equal(dup.id, entry.id);
  assert.equal(db.wasteLog.length, 1);

  // Cannot skip transfer straight to destruction
  assert.throws(() => mw.recordWasteDestruction(db, entry.id, {
    date: "2026-12-27", act_number: "AKT-1", recorded_by: "Vet. gyd. Vardenis"
  }), /perdavimą atliekų tvarkytojui/);

  // Validation on transfer: missing weight / earlier date rejected
  assert.throws(() => mw.recordWasteTransfer(db, entry.id, {
    date: "2026-12-26", handler: "UAB Atliekos", doc_number: "SF-1", doc_date: "2026-12-26", weight_kg: 0.5, recorded_by: "Vet"
  }), /ankstesnė/);
  assert.throws(() => mw.recordWasteTransfer(db, entry.id, {
    date: "2026-12-27", handler: "UAB Atliekos", doc_number: "SF-1", doc_date: "2026-12-27", weight_kg: 0, recorded_by: "Vet"
  }), /svorį/);

  // Valid transfer (also reclassifying as 18 02 07 hazardous)
  const movCountBefore = db.movements.length;
  mw.recordWasteTransfer(db, entry.id, {
    waste_code: "18 02 07",
    hazardous: true,
    date: "2026-12-27",
    handler: "UAB Pavojingos atliekos",
    carrier: "UAB Vežėjas",
    doc_number: "ATL-2026-11",
    doc_date: "2026-12-27",
    weight_kg: 0.35,
    recorded_by: "Vet. gyd. Vardenis"
  });
  assert.equal(entry.status, "perduota");
  assert.equal(entry.waste_code, "18 02 07");
  assert.equal(entry.hazardous, true);
  assert.equal(entry.transfer.weight_kg, 0.35);
  assert.equal(entry.transfer.doc_number, "ATL-2026-11");
  assert.equal(db.movements.length, movCountBefore, "transfer never adds duplicate stock movements");

  // Double transfer blocked
  assert.throws(() => mw.recordWasteTransfer(db, entry.id, {
    date: "2026-12-27", handler: "UAB X", doc_number: "SF-2", doc_date: "2026-12-27", weight_kg: 0.35, recorded_by: "Vet"
  }));

  // Destruction before transfer date blocked
  assert.throws(() => mw.recordWasteDestruction(db, entry.id, {
    date: "2026-12-26", act_number: "SUN-1", recorded_by: "Vet"
  }), /ankstesnė/);

  // Valid destruction confirmation
  mw.recordWasteDestruction(db, entry.id, {
    date: "2026-12-28",
    act_number: "SUN-2026-55",
    notes: "Tvarkytojo sunaikinimo pažyma",
    recorded_by: "Vet. gyd. Vardenis"
  });
  assert.equal(entry.status, "sunaikinta");
  assert.equal(entry.destruction.act_number, "SUN-2026-55");

  // Double destruction blocked
  assert.throws(() => mw.recordWasteDestruction(db, entry.id, {
    date: "2026-12-29", act_number: "SUN-2", recorded_by: "Vet"
  }));

  // Print HTML includes B1-562 columns 42.1-42.10, provider header, doc no, destruction act, 5y/3y retention notes
  const html = mw.buildWasteJournalPrintHtml(db.wasteLog, { periodLabel: "2026-12" });
  assert.match(html, /42\.1\. Kodas/);
  assert.match(html, /42\.9\. Perdavimo dok/);
  assert.match(html, /42\.10\. Atsakingas asmuo/);
  assert.match(html, /MB Vetpraktika/);
  assert.match(html, /18 02 07\*/);
  assert.match(html, /ATL-2026-11/);
  assert.match(html, /SUN-2026-55/);
  assert.match(html, /5 metus/);
  assert.match(html, /3 metus/);
}

// 2. Special expired batches: narcotic (II), psychotropic (III), biocide
{
  const db = { catalog: {}, batches: {}, movements: [], wasteLog: [] };

  // 2a. Narcotic expired batch preserves accountingProduct, blocks reservations & category mismatch
  const narcCard = { rxStatus: "narkotinis", controlFlags: { narkotinis: true, psichotropinis: false, tik_vet: true } };
  const narcBatch = {
    id: "b-narc", owner: "vet", med_key: "vmvt:n1", name: "Ketaminas 100 mg/ml",
    kind: "narkotinis", serial: "NK-9", expiry: "2026-12-10",
    unit: "ml", pack_size: 10, pack_unit: "ml", qty_left: 20,
    accountingProduct: { name: "Ketaminas 100 mg/ml", form: "Injekcinis tirpalas", strength: "100mg/ml", origin: "VET" }
  };
  assert.throws(() => ov.disposeExpiredBatch(narcBatch, narcCard, { actor: "Vet", disposedAtIso: at, uidFn }));
  assert.throws(() => ov.disposeSpecialExpiredBatch(narcBatch, narcCard, { actor: "Vet", disposedAtIso: at, specialCategory: "biocidas", uidFn }));
  assert.throws(() => ov.disposeSpecialExpiredBatch(narcBatch, narcCard, { actor: "Vet", disposedAtIso: at, specialCategory: "narkotinis", reservedQty: 5, uidFn }), /rezervuotus/);
  const mvN = ov.disposeSpecialExpiredBatch(narcBatch, narcCard, { actor: "Vet", disposedAtIso: at, specialCategory: "narkotinis", reservedQty: 0, uidFn });
  assert.equal(mvN.type, "nuostolis");
  assert.equal(mvN.qty, -20);
  assert.equal(mvN.med_key, "vmvt:n1");
  assert.equal(mvN.accountingProduct.origin, "VET");
  assert.equal(mvN.special_category, "narkotinis");
  assert.equal(narcBatch.qty_left, 0);
  const wN = mw.createWasteEntryFromLoss(db, mvN, narcBatch, narcCard, { uidFn });
  assert.equal(wN.product_category, "narkotinis");
  assert.equal(wN.status, "laukiama_perdavimo");

  // 2b. Psychotropic (III) expired batch
  const psyCard = { rxStatus: "psichotropinis", controlFlags: { narkotinis: false, psichotropinis: true, tik_vet: null } };
  const psyBatch = {
    id: "b-psy", owner: "vet", med_key: "vmvt:p1", name: "Diazepamas 5 mg/ml",
    kind: "psichotropinis", serial: "PS-3", expiry: "2026-12-15",
    unit: "ml", pack_size: 10, pack_unit: "ml", qty_left: 10
  };
  const mvP = ov.disposeSpecialExpiredBatch(psyBatch, psyCard, { actor: "Vet", disposedAtIso: at, specialCategory: "psichotropinis", uidFn });
  assert.equal(mvP.special_category, "psichotropinis");
  assert.equal(psyBatch.qty_left, 0);
  const wP = mw.createWasteEntryFromLoss(db, mvP, psyBatch, psyCard, { uidFn });
  assert.equal(wP.product_category, "psichotropinis");

  // 2c. Biocide expired batch defaults to 18 02 05 (hazardous)
  const bioBatch = {
    id: "b-bio", owner: "vet", med_key: "bio-1", name: "Dezinfekantas X",
    kind: "dezinfekcinis / biocidas", serial: "BIO-7", expiry: "2026-12-01",
    unit: "ml", pack_size: 1000, pack_unit: "ml", qty_left: 500
  };
  const mvB = ov.disposeSpecialExpiredBatch(bioBatch, {}, { actor: "Vet", disposedAtIso: at, specialCategory: "biocidas", uidFn });
  assert.equal(mvB.special_category, "biocidas");
  assert.equal(bioBatch.qty_left, 0);
  const wB = mw.createWasteEntryFromLoss(db, mvB, bioBatch, {}, { uidFn });
  assert.equal(wB.waste_code, "18 02 05");
  assert.equal(wB.hazardous, true);
  assert.equal(wB.product_category, "biocidas");
}

// 3. Storage time limits (B1-562: 180 d hazardous / 365 d non-hazardous) & manual waste entry
{
  const db = { wasteLog: [] };
  const haz = mw.addManualWasteEntry(db, {
    waste_code: "18 02 02",
    name: "Infekcinės atliekos",
    generated_date: "2026-06-01",
    qty_text: "1 maišas",
    weight_kg: 1.5,
    actor: "Vet. gyd. Vardenis"
  }, { uidFn });
  const stOver = mw.evaluateWasteStorage(haz, "2026-12-27");
  assert.equal(stOver.limitDays, 180);
  assert.equal(stOver.overdue, true);

  const nonHaz = mw.addManualWasteEntry(db, {
    waste_code: "18 02 01",
    name: "Aštrūs daiktai (adatos)",
    generated_date: "2026-01-15",
    qty_text: "1 konteineris",
    actor: "Vet. gyd. Vardenis"
  }, { uidFn });
  const stWarn = mw.evaluateWasteStorage(nonHaz, "2026-12-27");
  assert.equal(stWarn.limitDays, 365);
  assert.equal(stWarn.warning, true);
  assert.equal(stWarn.overdue, false);

  // After transfer, storage timer stops
  mw.recordWasteTransfer(db, nonHaz.id, {
    date: "2026-12-27", handler: "UAB Tvarkytojas", doc_number: "D-1", doc_date: "2026-12-27", weight_kg: 0.8, recorded_by: "Vet"
  });
  assert.equal(mw.evaluateWasteStorage(nonHaz, "2028-01-01").active, false);
}

// 4. Static HTML and backup wiring checks
{
  const html = fs.readFileSync("vetas3.html", "utf8");
  assert.match(html, /id="medical-waste-section"/);
  assert.match(html, /id="waste-table"/);
  assert.match(html, /id="waste-print"/);
  const idxLedgers = html.indexOf("js/medicine-ledgers.js");
  const idxWaste = html.indexOf("js/medical-waste.js");
  assert.ok(idxLedgers > 0 && idxWaste > idxLedgers, "medical-waste.js must load after medicine-ledgers.js");
  const backupJs = fs.readFileSync("js/settings-backup.js", "utf8");
  assert.match(backupJs, /m\.wasteLog/);
}

console.log("PASS: VMVT B1-562 medical waste lifecycle (write-off -> transfer -> destruction), special expired batches (narcotic/psychotropic/biocide), storage limits, print HTML and wiring.");
