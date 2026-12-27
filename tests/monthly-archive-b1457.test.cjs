const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const path = require("node:path");

const dir = process.env.TEST_JS || "js";

const ctx = vm.createContext({
  console,
  todayStr: () => "2026-12-27",
  VETSTORE: "vet_doctor_name",
  localStorage: { getItem: () => "Vet. gyd. Vardenis" },
  loadProviderProfile: () => ({
    providerName: "MB Vetpraktika",
    providerCode: "301234567",
    providerLicense: "VPL-100"
  })
});
ctx.window = ctx;
ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(path.join(dir, "monthly-archive.js"), "utf8"), ctx, { filename: "monthly-archive.js" });

const ma = ctx.vetMonthlyArchive;

// 1. Previous calendar month & retention date calculations (B1-457 Annex 4 p. 4 & B1-562 p. 43)
assert.equal(ma.previousCalendarMonth("2026-12-27"), "2026-11");
assert.equal(ma.previousCalendarMonth("2027-01-03"), "2026-12");
assert.equal(ma.computeRetentionUntil("2026-11", 3), "2029-11-30");
assert.equal(ma.computeRetentionUntil("2026-11", 5), "2031-11-30");
assert.equal(ma.recommendedPdfFilename("2026-11", "medicines"), "2026-11_vaistu_zurnalas_B1-457.pdf");

// 2. Journal activity detection, archiving confirmation, deterministic fingerprint, and post-archive drift detection
{
  const mDb = {
    catalog: {},
    batches: {},
    movements: [
      { id: "m1", type: "užpajamavimas", received_at: "2026-11-05", owner: "vet", batch: "b1", name: "Penicilinas", kind: "antibiotikas", serial: "S1", qty: 100, unit: "ml", invoice: { number: "SF-1" } },
      { id: "m2", type: "užpajamavimas", received_at: "2026-11-10", owner: "vet", batch: "b2", name: "Dezinfekantas", kind: "dezinfekcinis / biocidas", serial: "B1", qty: 1000, unit: "ml", invoice: { number: "SF-2" } },
      { id: "m3", type: "nurašymas", received_at: "2026-11-12", owner: "vet", batch: "b3", name: "Ketaminas", kind: "narkotinis", serial: "N1", qty: -5, unit: "ml" }
    ],
    wasteLog: [
      { id: "w1", status: "laukiama_perdavimo", waste_code: "18 02 08", hazardous: false, name: "Pasibaigęs vaistas", generated_date: "2026-11-28", qty_text: "20 ml" }
    ],
    monthlyArchives: []
  };
  const tDb = {
    treatments: [
      { id: "t1", date: "2026-11-15", farm_id: "f1", animal_num: "LT0001", diagnosis: "Mastitas", outcome: "Pasveiko", vet: "Vet. gyd. Vardenis", meds: [{ name: "Penicilinas", batchId: "b1", qty: 20, unit: "ml" }] }
    ],
    prescriptions: []
  };
  const nDb = { pending: [], rejected: [], corrections: [], withdrawals: [] };
  const dbs = { mDb, tDb, nDb };

  // Initially all 5 journals have activity and 0 are archived
  const ev0 = ma.evaluateMonthArchiveStatus("2026-11", dbs, "2026-12-27");
  assert.equal(ev0.activeCount, 5);
  assert.equal(ev0.missingCount, 5);
  assert.equal(ev0.changedCount, 0);
  assert.equal(ev0.allComplete, false);

  // Confirming without doctor name throws
  assert.throws(() => ma.confirmMonthlyPdfArchived(mDb, { ym: "2026-11", journal_id: "medicines", archived_by: "" }, dbs), /gydytojo/);

  // Archive all 5 journals
  for (const j of ma.ARCHIVABLE_JOURNALS) {
    const rec = ma.confirmMonthlyPdfArchived(mDb, {
      ym: "2026-11",
      journal_id: j.id,
      archived_by: "Vet. gyd. Vardenis",
      folder_note: "Byla 2026/2026-11"
    }, dbs);
    assert.equal(rec.retention_years, j.retentionYears);
    assert.equal(rec.retention_until, j.retentionYears === 5 ? "2031-11-30" : "2029-11-30");
  }

  const ev1 = ma.evaluateMonthArchiveStatus("2026-11", dbs, "2026-12-27");
  assert.equal(ev1.savedCount, 5);
  assert.equal(ev1.missingCount, 0);
  assert.equal(ev1.changedCount, 0);
  assert.equal(ev1.allComplete, true);

  // Post-archive modification: adding a retroactive November medicine movement MUST flip medicines -> "pasikeite"!
  mDb.movements.push({
    id: "m4", type: "nurašymas", received_at: "2026-11-29", owner: "vet", batch: "b1", name: "Penicilinas", kind: "antibiotikas", serial: "S1", qty: -10, unit: "ml"
  });
  const ev2 = ma.evaluateMonthArchiveStatus("2026-11", dbs, "2026-12-27");
  assert.equal(ev2.changedCount, 1);
  assert.equal(ev2.allComplete, false);
  const medRow = ev2.rows.find(r => r.journal.id === "medicines");
  assert.equal(medRow.status, "pasikeite");
  assert.equal(ev2.rows.find(r => r.journal.id === "biocides").status, "issaugota", "other journals remain intact");

  // Re-archiving medicines updates fingerprint and preserves previous revision in audit history
  const updated = ma.confirmMonthlyPdfArchived(mDb, {
    ym: "2026-11",
    journal_id: "medicines",
    archived_by: "Vet. gyd. Vardenis",
    folder_note: "Byla 2026/2026-11 (v2)"
  }, dbs);
  assert.equal(updated.revisions.length, 1, "previous archive revision preserved in audit trail");
  assert.equal(ma.evaluateMonthArchiveStatus("2026-11", dbs, "2026-12-27").allComplete, true);

  // Printable cover HTML includes all 5 journals, fingerprints, provider header, 3y/5y retention rules
  const cover = ma.buildMonthlyArchiveCoverHtml("2026-11", ma.evaluateMonthArchiveStatus("2026-11", dbs, "2026-12-27"));
  assert.match(cover, /MĖNESIO PDF ŽURNALŲ ARCHYVO SUVESTINĖ/);
  assert.match(cover, /MB Vetpraktika/);
  assert.match(cover, /2031-11-30/);
  assert.match(cover, /2029-11-30/);
  assert.match(cover, /3 metus/);
  assert.match(cover, /5 metus/);
  assert.match(cover, new RegExp(updated.snapshot_fingerprint));

  // Known archive months includes 2026-11
  assert.ok(ma.collectKnownArchiveMonths(dbs, "2026-12-27").includes("2026-11"));
}

// 3. Static HTML & backup wiring checks
{
  const html = fs.readFileSync("vetas3.html", "utf8");
  assert.match(html, /id="monthly-archive-banner"/);
  assert.match(html, /id="monthly-archive-section"/);
  assert.match(html, /js\/monthly-archive\.js/);
  assert.match(fs.readFileSync("js/settings-backup.js", "utf8"), /m\.monthlyArchives/);
}

console.log("PASS: B1-457 / B1-562 monthly PDF archive control, 3y/5y retention, deterministic fingerprints, post-archive drift detection, revision trail, cover HTML and wiring.");
