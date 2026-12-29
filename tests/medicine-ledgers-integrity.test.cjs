const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function loadLedgerHelpers() {
  const coreSrc = fs.readFileSync(path.join(ROOT, "js/app-core.js"), "utf8");
  const ledgersSrc = fs.readFileSync(path.join(ROOT, "js/medicine-ledgers.js"), "utf8");

  const ctx = vm.createContext({
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    localStorage: { getItem: (k) => (k === "vet_doctor_name" ? "Dr. Test" : null) },
    document: { getElementById: () => null, createElement: () => ({ appendChild() {} }) }
  });

  // Load core constants & helpers (GROUPS, VET_OWNER, VETSTORE, norm, key, fmtQ, num)
  const coreCut = coreSrc.indexOf("/* ---------- skirtukai ---------- */");
  assert.ok(coreCut > 0);
  vm.runInContext(coreSrc.slice(0, coreCut), ctx);

  // Extract pure batch math helpers (usedBatchInMonth..buildReceiptLedgerMetrics)
  const mathStart = ledgersSrc.indexOf("function usedBatchInMonth(");
  const mathEnd = ledgersSrc.indexOf("let medicineCardKey =");
  assert.ok(mathStart >= 0 && mathEnd > mathStart, "Expected batch math helpers in medicine-ledgers.js");
  vm.runInContext(ledgersSrc.slice(mathStart, mathEnd), ctx);

  // Extract pure biocide ledger helpers (BIO_KINDS..bioRows)
  const bioStart = ledgersSrc.indexOf("const BIO_KINDS =");
  const bioEnd = ledgersSrc.indexOf("function updateBioSave(");
  assert.ok(bioStart >= 0 && bioEnd > bioStart, "Expected biocide ledger helpers in medicine-ledgers.js");
  vm.runInContext(ledgersSrc.slice(bioStart, bioEnd), ctx);

  return ctx;
}

const ctx = loadLedgerHelpers();

// 1. Biocide ledger shows loss (nuostolis) and correction (korekcija) as explicit traceable rows matching balance
{
  const db = {
    batches: {
      b1: { id: "b1", owner: "vet", med_key: "virkon", name: "Virkon S", kind: "dezinfekcinis / biocidas", serial: "S-01", manufacture_date: "2026-01-01", expiry: "2027-01-01", unit: "g", pack_size: 1000, pack_unit: "g" }
    },
    movements: [
      { id: "m1", type: "užpajamavimas", owner: "vet", received_at: "2026-02-01", at: "2026-02-01T08:00:00Z", batch: "b1", name: "Virkon S", kind: "dezinfekcinis / biocidas", serial: "S-01", qty: 1000, unit: "g", invoice: { number: "SF-1", date: "2026-02-01", supplier: "Tiekėjas" } },
      { id: "m2", type: "nurašymas", owner: "vet", received_at: "2026-02-10", at: "2026-02-10T09:00:00Z", batch: "b1", name: "Virkon S", kind: "dezinfekcinis / biocidas", qty: -300, unit: "g", bio_purpose: "Tvarto dezinfekcija", bio_scope: "100 m2", bio_user: "Dr. Vytas" },
      { id: "m3", type: "nuostolis", owner: "vet", received_at: "2026-02-20", at: "2026-02-20T10:00:00Z", batch: "b1", name: "Virkon S", kind: "dezinfekcinis / biocidas", serial: "S-01", vialCode: "F1", qty: -150, unit: "g", loss_reason: "Pažeista pakuotė (išbyrėjo)", vet: "Dr. Vytas" },
      { id: "m4", type: "korekcija", owner: "vet", received_at: "2026-02-28", at: "2026-02-28T11:00:00Z", batch: "b1", name: "Virkon S", kind: "dezinfekcinis / biocidas", qty: 10, unit: "g", reason: "Faktinis svėrimas", vet: "Dr. Vytas" }
    ]
  };

  const product = ctx.bioProducts(db, "vet")[0];
  assert.ok(product);
  const rows = ctx.bioRows(db, product, "", "");
  assert.equal(rows.length, 4, "Receipt, usage, loss, and correction must all appear as ledger rows");

  assert.equal(rows[0].type, "užpajamavimas");
  assert.equal(rows[1].type, "nurašymas");
  assert.equal(rows[1].cells[10], "700 g");

  assert.equal(rows[2].type, "nuostolis");
  assert.equal(rows[2].isLoss, true);
  assert.equal(rows[2].needsContext, false);
  assert.match(rows[2].cells[7], /Nuostolis \/ nurašymas: Pažeista pakuotė \(išbyrėjo\)/);
  assert.match(rows[2].cells[7], /ser\. S-01, pakuotė F1/);
  assert.equal(rows[2].cells[9], "150 g");
  assert.equal(rows[2].cells[10], "550 g");
  assert.match(rows[2].cells[11], /Dr\. Vytas/);

  assert.equal(rows[3].type, "korekcija");
  assert.equal(rows[3].isCorrection, true);
  assert.equal(rows[3].cells[9], "+10 g");
  assert.equal(rows[3].cells[10], "560 g");

  // Date-filtered view preserves carried-over balance after prior receipt + usage
  const lateRows = ctx.bioRows(db, product, "2026-02-15", "2026-02-28");
  assert.equal(lateRows.length, 2);
  assert.equal(lateRows[0].cells[10], "550 g");
  assert.equal(lateRows[1].cells[10], "560 g");
}

// 2. Repeated receipts of the same batch never duplicate monthly or period sums
{
  const r1 = { id: "r1", type: "užpajamavimas", received_at: "2026-05-03", at: "2026-05-03T08:00:00Z", batch: "bA", qty: 100, unit: "ml" };
  const r2 = { id: "r2", type: "užpajamavimas", received_at: "2026-05-18", at: "2026-05-18T08:00:00Z", batch: "bA", qty: 100, unit: "ml" };
  const r3 = { id: "r3", type: "užpajamavimas", received_at: "2026-06-05", at: "2026-06-05T08:00:00Z", batch: "bA", qty: 50, unit: "ml" };
  const rOther = { id: "r4", type: "užpajamavimas", received_at: "2026-05-10", at: "2026-05-10T08:00:00Z", batch: "bB", qty: 80, unit: "ml" };

  const db = {
    movements: [
      r1,
      r2,
      r3,
      rOther,
      { id: "u1", type: "nurašymas", received_at: "2026-05-12", batch: "bA", qty: -25, unit: "ml" },
      { id: "u2", type: "nurašymas", received_at: "2026-05-25", batch: "bA", qty: -15, unit: "ml" },
      { id: "u3", type: "nurašymas", received_at: "2026-06-14", batch: "bA", qty: -20, unit: "ml" },
      { id: "u4", type: "nurašymas", received_at: "2026-05-20", batch: "bB", qty: -10, unit: "ml" }
    ]
  };

  // Month mode (ascending order, like #uzprint and #jprint)
  const mAsc = ctx.buildReceiptLedgerMetrics(db, [r1, r2, r3, rOther], "month");
  assert.equal(mAsc.get(r1).showSummary, false);
  assert.equal(mAsc.get(r1).used, 0);
  assert.equal(mAsc.get(r1).balance, null);

  assert.equal(mAsc.get(r2).showSummary, true);
  assert.equal(mAsc.get(r2).used, 40);
  assert.equal(mAsc.get(r2).balance, 160);

  assert.equal(mAsc.get(r3).showSummary, true);
  assert.equal(mAsc.get(r3).used, 20);
  assert.equal(mAsc.get(r3).balance, 190);

  assert.equal(mAsc.get(rOther).showSummary, true);
  assert.equal(mAsc.get(rOther).used, 10);
  assert.equal(mAsc.get(rOther).balance, 70);

  // Month mode (descending order, like #journal screen table) -> STILL only r2 shows May summary for bA!
  const mDesc = ctx.buildReceiptLedgerMetrics(db, [r3, r2, rOther, r1], "month");
  assert.equal(mDesc.get(r1).showSummary, false);
  assert.equal(mDesc.get(r2).showSummary, true);
  assert.equal(mDesc.get(r2).used, 40);

  // Summing displayed column 6 across all bA rows in May gives 40, never 80.
  const mayTotal = [r1, r2].reduce((acc, r) => acc + (mDesc.get(r).showSummary ? mDesc.get(r).used : 0), 0);
  assert.equal(mayTotal, 40);

  // Period mode (like #jdtable for 2026-05..2026-06) -> ONLY latest receipt r3 shows total 60 ml and balance 190 ml.
  const mPeriod = ctx.buildReceiptLedgerMetrics(db, [r1, r2, r3], "period", "2026-05", "2026-06");
  assert.equal(mPeriod.get(r1).showSummary, false);
  assert.equal(mPeriod.get(r2).showSummary, false);
  assert.equal(mPeriod.get(r3).showSummary, true);
  assert.equal(mPeriod.get(r3).used, 60);
  assert.equal(mPeriod.get(r3).balance, 190);
}

// 3. Narcotic withdrawal cancellation (returned unused to stock) restores ledger balance and net usage
{
  const rN = { id: "rN", type: "užpajamavimas", received_at: "2026-12-01", at: "2026-12-01T08:00:00Z", batch: "bNarc", kind: "narkotinis", qty: 20, unit: "ml" };
  const uN = { id: "uN", type: "nurašymas", received_at: "2026-12-10", at: "2026-12-10T10:00:00Z", batch: "bNarc", kind: "narkotinis", qty: -13, unit: "ml" };
  const db = { movements: [rN, uN] };

  ctx.loadN = () => ({ corrections: [] });
  assert.equal(ctx.usedBatchInMonth(db, "bNarc", "2026-12"), 13);
  assert.equal(ctx.batchBalanceUpToMonth(db, "bNarc", "2026-12"), 7);

  ctx.loadN = () => ({
    corrections: [
      { id: "c1", date: "2026-12-12", batchId: "bNarc", movement_id: "uN", qty: 13, unit: "ml", reason: "Atšauktas nurašymas Nr. 1: klaida" }
    ]
  });
  assert.equal(ctx.usedBatchInMonth(db, "bNarc", "2026-12"), 0);
  assert.equal(ctx.usedBatchInPeriod(db, "bNarc", "2026-12", "2026-12"), 0);
  assert.equal(ctx.batchBalanceUpToMonth(db, "bNarc", "2026-12"), 20);
  const mNarc = ctx.buildReceiptLedgerMetrics(db, [rN], "month");
  assert.equal(mNarc.get(rN).used, 0);
  assert.equal(mNarc.get(rN).balance, 20);
  delete ctx.loadN;
}

console.log("PASS: biocide loss/correction ledger rows, narcotic return corrections, and non-duplicated repeated-receipt monthly/period sums.");
