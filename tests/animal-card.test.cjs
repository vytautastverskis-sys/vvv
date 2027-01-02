const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function makeStubEl() {
  return {
    value: "",
    textContent: "",
    innerHTML: "",
    disabled: false,
    checked: false,
    style: {},
    children: [],
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild(c) { this.children.push(c); return c; },
    querySelectorAll() { return []; },
    addEventListener() {},
    scrollIntoView() {}
  };
}

function loadContext() {
  const els = {};
  const $ = (id) => {
    if (!els[id]) els[id] = makeStubEl();
    return els[id];
  };
  const ctx = vm.createContext({
    console,
    Date,
    Math,
    Set,
    Map,
    Array,
    Object,
    JSON,
    Number,
    String,
    Boolean,
    RegExp,
    $,
    window: {},
    document: {
      createElement: () => makeStubEl(),
      createTextNode: (t) => ({ textContent: String(t) })
    },
    norm: (v) => String(v ?? "").trim(),
    el: (tag, txt, cls) => ({ tag, textContent: txt ?? "", className: cls || "", style: {}, children: [], appendChild(c) { this.children.push(c); return c; } }),
    msg: () => {},
    esc: (s) => String(s ?? ""),
    ageMonths: () => "",
    makeFarmId: (h, v) => `${h}::${v}`,
    STORE_A: "store_a",
    STORE_T: "store_t",
    STORE_M: "store_m",
    STORE_N: "store_n",
    VET_OWNER: "vet",
    loadA: () => ({ farms: {}, animals: {} }),
    loadT: () => ({ treatments: [] }),
    loadM: () => ({ catalog: {}, batches: {}, movements: [] }),
    loadN: () => ({ pending: [], withdrawals: [], corrections: [] }),
    privateBatchUnitCost: (_mDb, batch) => (batch && batch.unitCost != null && Number.isFinite(Number(batch.unitCost)) ? Number(batch.unitCost) : null),
    persist: () => {},
    persistMany: () => {},
    syncFarmSelectors: () => {},
    renderM: () => {},
    renderN: () => {},
    uid: () => "id1",
    fmtQ: (q) => String(q),
    tableOf: () => {},
    alert: () => {}
  });
  ctx.window = ctx;
  const animalsCode = fs.readFileSync(path.join(ROOT, "js", "animals.js"), "utf8");
  vm.runInContext(animalsCode, ctx, { filename: "js/animals.js" });

  // Extract markPriorRecentOpenTreatmentsAsOngoing cleanly from js/treatments.js
  const treatCode = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const m = treatCode.match(/function markPriorRecentOpenTreatmentsAsOngoing[\s\S]*?^window\.vetTreatmentOutcomes = Object\.freeze\(\{ markPriorRecentOpenTreatmentsAsOngoing \}\);/m);
  assert.ok(m, "markPriorRecentOpenTreatmentsAsOngoing turi būti apibrėžta js/treatments.js");
  vm.runInContext(m[0], ctx, { filename: "js/treatments.js#outcomes" });
  return ctx;
}

const ctx = loadContext();
const cards = ctx.window.vetAnimalCards;
const outcomes = ctx.window.vetTreatmentOutcomes;

// 1. treatmentsForAnimal: single + group treatments, farm scoping, newest-first sort
{
  const all = [
    { id: "t1", farm_id: "F1", animal_num: "LT000001", date: "2026-12-01", seq_no: 1 },
    { id: "t2", farm_id: "F1", animal_num: "LT000002, LT000001", date: "2026-12-10", seq_no: 5 },
    { id: "t3", farm_id: "F2", animal_num: "LT000001", date: "2026-12-12", seq_no: 9 },
    { id: "t4", farm_id: "F1", animal_num: "LT000099", date: "2026-12-15", seq_no: 10 }
  ];
  const res = cards.treatmentsForAnimal(all, { farm_id: "F1", number: "LT000001" });
  assert.deepEqual(Array.from(res.map((t) => t.id)), ["t2", "t1"]);
}

// 2. isTreatmentWithdrawalFinished: active vs expired, plannedLastDoseAt, and unknown status
{
  const nowMs = Date.parse("2026-12-28T12:00:00Z");
  const expired = {
    date: "2026-12-10",
    firstDoseAt: "2026-12-10T08:00:00Z",
    meds: [{ firstDoseAt: "2026-12-10T08:00:00Z", withdrawalRulesSnapshot: [{ duration: 5, unit: "days" }, { duration: 3, unit: "days" }] }]
  };
  assert.equal(cards.isTreatmentWithdrawalFinished(expired, nowMs), true);

  const active = {
    date: "2026-12-26",
    firstDoseAt: "2026-12-26T08:00:00Z",
    meds: [{ firstDoseAt: "2026-12-26T08:00:00Z", withdrawalRulesSnapshot: [{ duration: 10, unit: "days" }] }]
  };
  assert.equal(cards.isTreatmentWithdrawalFinished(active, nowMs), false);

  const multiDoseStillActive = {
    date: "2026-12-20",
    firstDoseAt: "2026-12-20T08:00:00Z",
    meds: [{ plannedLastDoseAt: "2026-12-26T08:00:00Z", withdrawalRulesSnapshot: [{ duration: 4, unit: "days" }] }]
  };
  assert.equal(cards.isTreatmentWithdrawalFinished(multiDoseStillActive, nowMs), false);

  const unknownStatus = {
    date: "2026-12-01",
    firstDoseAt: "2026-12-01T08:00:00Z",
    meds: [{ withdrawalStatus: "unknown", withdrawalRulesSnapshot: [] }]
  };
  assert.equal(cards.isTreatmentWithdrawalFinished(unknownStatus, nowMs), false);
}

// 3. evaluateFarmTreatmentOutcomesAfterImport: present+expired -> readyRecovered, missing -> missingBlocked
{
  const nowMs = Date.parse("2026-12-28T12:00:00Z");
  const importedNums = new Set(["LT000001", "LT000002"]);
  const treatments = [
    // Present, withdrawal finished, open -> readyRecovered
    { id: "r1", farm_id: "F1", animal_num: "LT000001", date: "2026-12-01", outcome: "", meds: [{ firstDoseAt: "2026-12-01T08:00:00Z", withdrawalRulesSnapshot: [{ duration: 7, unit: "days" }] }] },
    // Present, withdrawal still active, Gydoma -> stillActive
    { id: "r2", farm_id: "F1", animal_num: "LT000002", date: "2026-12-26", outcome: "Gydoma", meds: [{ firstDoseAt: "2026-12-26T08:00:00Z", withdrawalRulesSnapshot: [{ duration: 10, unit: "days" }] }] },
    // Missing from new VIC list, even though withdrawal expired -> missingBlocked (MUST NOT auto-mark Pasveiko)
    { id: "r3", farm_id: "F1", animal_num: "LT000003", date: "2026-12-01", outcome: "", meds: [{ firstDoseAt: "2026-12-01T08:00:00Z", withdrawalRulesSnapshot: [{ duration: 3, unit: "days" }] }] },
    // Already closed -> ignored
    { id: "r4", farm_id: "F1", animal_num: "LT000003", date: "2026-11-15", outcome: "Pasveiko", meds: [{ firstDoseAt: "2026-11-15T08:00:00Z", withdrawalRulesSnapshot: [{ duration: 3, unit: "days" }] }] },
    // Another farm -> ignored
    { id: "r5", farm_id: "F2", animal_num: "LT000003", date: "2026-12-01", outcome: "", meds: [{ firstDoseAt: "2026-12-01T08:00:00Z", withdrawalRulesSnapshot: [{ duration: 3, unit: "days" }] }] }
  ];
  const ev = cards.evaluateFarmTreatmentOutcomesAfterImport("F1", importedNums, treatments, nowMs);
  assert.deepEqual(Array.from(ev.readyRecovered.map((x) => x.treatment.id)), ["r1"]);
  assert.deepEqual(Array.from(ev.stillActive.map((x) => x.treatment.id)), ["r2"]);
  assert.deepEqual(Array.from(ev.missingBlocked.map((x) => x.treatment.id)), ["r3"]);
  assert.deepEqual(Array.from(ev.missingBlocked[0].missingNums), ["LT000003"]);
}

// 4. markPriorRecentOpenTreatmentsAsOngoing: marks prior open treatment within 7 days as Gydoma
{
  const list = [
    { id: "old_open", farm_id: "F1", animal_num: "LT000001", date: "2026-12-01", outcome: "" },
    { id: "recent_open", farm_id: "F1", animal_num: "LT000001", date: "2026-12-25", outcome: "" },
    { id: "recent_closed", farm_id: "F1", animal_num: "LT000001", date: "2026-12-24", outcome: "Pasveiko" },
    { id: "other_animal", farm_id: "F1", animal_num: "LT000002", date: "2026-12-26", outcome: "" },
    { id: "other_farm", farm_id: "F2", animal_num: "LT000001", date: "2026-12-26", outcome: "" }
  ];
  const newRec = { id: "new1", farm_id: "F1", animal_num: "LT000001", date: "2026-12-28", created_at: "2026-12-28T10:00:00Z" };
  const changed = outcomes.markPriorRecentOpenTreatmentsAsOngoing(list, newRec, 7);
  assert.equal(changed, 1);
  assert.equal(list.find((t) => t.id === "recent_open").outcome, "Gydoma");
  assert.equal(list.find((t) => t.id === "old_open").outcome, "", "senesnis nei 7 d. įrašas neliečiamas");
  assert.equal(list.find((t) => t.id === "recent_closed").outcome, "Pasveiko", "jau užbaigtas įrašas neperrašomas");
  assert.equal(list.find((t) => t.id === "other_animal").outcome, "");
  assert.equal(list.find((t) => t.id === "other_farm").outcome, "");
}

// 5. formatSelectedAnimalsAge: >1 animals all >= 24m -> "virš 2 metų", mixed or <24m -> months interval, 1 animal -> months
{
  const treatCode = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const fm = treatCode.match(/function formatSelectedAnimalsAge[\s\S]*?^window\.formatSelectedAnimalsAge = formatSelectedAnimalsAge;/m);
  assert.ok(fm, "formatSelectedAnimalsAge turi būti apibrėžta js/treatments.js");
  vm.runInContext(fm[0], ctx, { filename: "js/treatments.js#age" });
  const fmtAge = ctx.window.formatSelectedAnimalsAge;
  assert.equal(fmtAge([48]), "48 mėn.", "vienam gyvuliui lieka tikslus amžius mėnesiais");
  assert.equal(fmtAge([24, 60, 84]), "virš 2 metų", "keliems gyvuliams >= 24 mėn. rodoma virš 2 metų");
  assert.equal(fmtAge([25, 25]), "virš 2 metų");
  assert.equal(fmtAge([6, 14]), "6–14 mėn.", "jaunesniems nei 24 mėn. lieka intervalas");
  assert.equal(fmtAge([12, 48]), "12–48 mėn.", "mišriai grupei lieka intervalas");
  assert.equal(fmtAge([]), "");
}

// 6. Per-animal outcomes inside a single group treatment record
{
  const grp = {
    id: "g1",
    farm_id: "F1",
    animal_num: "LT0001, LT0002, LT0003, LT0004",
    date: "2026-12-01",
    outcome: "",
    meds: [{ firstDoseAt: "2026-12-01T08:00:00Z", withdrawalRulesSnapshot: [{ duration: 5, unit: "days" }] }]
  };
  // 1 cow missing from new VIC list, 3 present & withdrawal finished
  const imported = new Set(["LT0001", "LT0002", "LT0003"]);
  const ev = cards.evaluateFarmTreatmentOutcomesAfterImport("F1", imported, [grp], Date.parse("2026-12-28T12:00:00Z"));
  assert.equal(ev.missingBlocked.length, 1);
  assert.deepEqual(Array.from(ev.missingBlocked[0].missingNums), ["LT0004"]);
  assert.equal(ev.readyRecovered.length, 1);
  assert.deepEqual(Array.from(ev.readyRecovered[0].presentOpenNums), ["LT0001", "LT0002", "LT0003"]);

  // Mark LT0004 as slaughtered, others still open -> summary starts with Gydoma
  grp.animalOutcomes = { LT0004: "Išvežtas į skerdyklą" };
  grp.outcome = cards.summarizeGroupOutcomes(grp);
  assert.equal(grp.outcome, "Gydoma (LT0004: Išvežtas į skerdyklą)");
  assert.equal(cards.getTreatmentOutcomeForAnimal(grp, "LT0004"), "Išvežtas į skerdyklą");
  assert.equal(cards.isTreatmentOutcomeOpenForAnimal(grp, "LT0004"), false);
  assert.equal(cards.isTreatmentOutcomeOpenForAnimal(grp, "LT0001"), true);

  // Mark remaining 3 as Pasveiko -> clean summary
  grp.animalOutcomes.LT0001 = "Pasveiko";
  grp.animalOutcomes.LT0002 = "Pasveiko";
  grp.animalOutcomes.LT0003 = "Pasveiko";
  grp.outcome = cards.summarizeGroupOutcomes(grp);
  assert.equal(grp.outcome, "Pasveiko (LT0004: Išvežtas į skerdyklą)");
}

// 7. calculateAnimalMedicineSpend: single-animal, group-split, and unknown batch cost
{
  const mDb = {
    batches: {
      B1: { unitCost: 2.0 },
      B2: { unitCost: 1.0 },
      B_UNK: { unitCost: null }
    }
  };
  const hist = [
    { id: "t1", animal_num: "LT0001", meds: [{ batchId: "B1", qty: 10 }] },
    { id: "t2", animal_num: "LT0001, LT0002, LT0003, LT0004", meds: [{ batchId: "B2", qty: 40 }] }
  ];
  const res = cards.calculateAnimalMedicineSpend(hist, mDb);
  assert.equal(res.total, 30, "10*2 + (40*1)/4 = 30.00 EUR");
  assert.equal(res.unknown, false);
  assert.equal(res.countWithMeds, 2);
  assert.equal(res.perTreatment.get("t1").total, 20);
  assert.equal(res.perTreatment.get("t2").total, 10);

  const histWithUnk = [
    ...hist,
    { id: "t3", animal_num: "LT0001", meds: [{ batchId: "B_UNK", qty: 5 }] },
    { id: "t4", animal_num: "LT0001", meds: [] }
  ];
  const res2 = cards.calculateAnimalMedicineSpend(histWithUnk, mDb);
  assert.equal(res2.total, 30, "žinoma dalis išlieka 30 EUR");
  assert.equal(res2.unknown, true, "nežinoma partijos kaina pažymima unknown=true");
  assert.equal(res2.countWithMeds, 3);
  assert.equal(res2.perTreatment.get("t3").unknown, true);
  assert.equal(res2.perTreatment.get("t4").selected, 0);

  // Cancelled-unused narcotic med must not count toward cost or active withdrawal
  const cancelledTr = {
    id: "t5",
    animal_num: "LT0001",
    outcome: "Atšaukta",
    meds: [{ batchId: "B1", qty: 5, narcoticStatus: "cancelled", narcoticActualUse: "unused", plannedLastDoseAt: "2099-01-01T12:00:00", withdrawalRulesSnapshot: [{ production: "Pienas", duration: 5, unit: "days" }] }]
  };
  const res3 = cards.calculateAnimalMedicineSpend([cancelledTr], mDb);
  assert.equal(res3.total, 0, "atšauktas nesuleistas narkotinis vaistas nesiskaičiuoja į savikainą");
  assert.equal(cards.isTreatmentWithdrawalFinished(cancelledTr, Date.parse("2026-12-29T12:00:00Z")), true, "atšauktas gydymas neturi aktyvios išlaukos");
  const legacyCancelled = {
    id: "t6",
    animal_num: "LT0001",
    outcome: "Gydoma",
    meds: [{ batchId: "B1", qty: 5, narcoticStatus: "cancelled", plannedLastDoseAt: "2099-01-01T12:00:00", withdrawalRulesSnapshot: [{ production: "Pienas", duration: 5, unit: "days" }] }]
  };
  assert.equal(cards.isTreatmentWithdrawalFinished(legacyCancelled, Date.parse("2026-12-29T12:00:00Z")), true, "senas atšauktas narkotinis įrašas taip pat neturi išlaukos");
}

// 8. vetas3.html wiring & cache-busting check
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="animal-card-section"'));
  assert.ok(html.includes('id="animal-outcome-review"'));
  assert.ok(html.includes('id="animal-card-cost-toggle"'));
  assert.ok(html.includes('id="animal-card-cost-summary"'));
  assert.ok(html.includes('js/app-core.js?v=20261230-daily4'));
  assert.ok(html.includes('js/animal-repro.js?v=20270102-card1'));
  assert.ok(html.includes('js/animals.js?v=20270102-card1'));
  assert.ok(html.includes('js/treatments.js?v=20261230-kaskada1'));
}

console.log("OK animal-card");
