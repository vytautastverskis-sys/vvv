const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function loadStage2() {
  const code = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const start = code.indexOf("// ===== Automatinis „8. Sveikatos būklė“");
  assert.ok(start > 0);
  const slice = code.slice(start);
  const ctx = vm.createContext({
    console,
    Date,
    Number,
    String,
    Array,
    Object,
    RegExp,
    Math,
    Set,
    Map,
    norm: (v) => String(v ?? "").trim(),
    $: () => null,
    loadA: () => ({ animals: {} }),
    loadM: () => ({ batches: {}, catalog: {} }),
    loadT: () => ({ treatments: [] }),
    tSelectedAnimals: [],
    tMedRows: [],
    ageMonths: () => "",
    window: {}
  });
  ctx.window = ctx;
  vm.runInContext(slice, ctx, { filename: "js/treatments.js#stage2" });
  return { cond: ctx.window.vetAnimalCondition, s2: ctx.window.vetTreatmentStage2 };
}

const { cond, s2 } = loadStage2();

// 1. Antibiotic guard: never auto-select Kliniškai sveikas when antimicrobial is used
{
  assert.equal(
    cond.suggestAnimalCondition({ diag: "Profilaktinis užtrūkinimas", medTexts: ["Bovaclox DC"] }).condition,
    "Patenkinama",
    "antibiotikų saugiklis neleidžia parinkti Kliniškai sveikas"
  );
  assert.equal(
    cond.suggestAnimalCondition({ diag: "Užtrūkinimas", hasAntimicrobial: true, isGroup: true }).condition,
    "Patenkinama",
    "antibiotikų saugiklis veikia ir grupiniame režime"
  );
  // Critical signs still win over antibiotic guard
  assert.equal(
    cond.suggestAnimalCondition({ tempC: 40.6, diag: "Užtrūkinimas", hasAntimicrobial: true }).condition,
    "Sunki"
  );
  // Prophylaxis WITHOUT antibiotics -> Kliniškai sveikas / Kliniškai sveiki
  assert.equal(
    cond.suggestAnimalCondition({ diag: "Užtrūkinimas", medTexts: ["Orbeseal"] }).condition,
    "Kliniškai sveikas"
  );
  assert.equal(
    cond.suggestAnimalCondition({ diag: "Vakcinacija", isGroup: true }).condition,
    "Kliniškai sveiki"
  );
}

// 2. Recommended Quick Chips by diagnosis (and no auto-fill in #t-tests)
{
  const mastChips = cond.getRecommendedQuickChips({ diag: "Ūminis mastitas" });
  assert.ok(mastChips.includes("CMT testas"));
  assert.ok(mastChips.includes("Tešmens palpacija"));

  const reproChips = cond.getRecommendedQuickChips({ diag: "Endometritas" });
  assert.ok(reproChips.includes("Rektinis tyrimas"));
  assert.ok(reproChips.includes("Ultragarsinis tyrimas (UG)"));

  const metabChips = cond.getRecommendedQuickChips({ diag: "Ketozė" });
  assert.ok(metabChips.includes("Ketoninių kūnų testas"));
}

// 3. Chain grouping (parent_treatment_id: I <- II <- III) & 90d non-prophylaxis filter
{
  const nowMs = Date.parse("2026-12-28T12:00:00Z");
  const all = [
    // Chain A (3 stages, closed 20 days ago)
    { id: "a1", farm_id: "F1", animal_num: "LT0001", date: "2026-12-01", seq_no: 1, diag: "Kairiojo ketvirčio mastitas", outcome: "Gydymas tęsiamas", meds: [{ name: "Synulox" }] },
    { id: "a2", farm_id: "F1", animal_num: "LT0001", date: "2026-12-04", seq_no: 2, parent_treatment_id: "a1", diag: "Kairiojo ketvirčio mastitas", outcome: "Gydymas tęsiamas", meds: [{ name: "Naxcel" }] },
    { id: "a3", farm_id: "F1", animal_num: "LT0001", date: "2026-12-08", seq_no: 3, parent_treatment_id: "a2", diag: "Kairiojo ketvirčio mastitas", outcome: "Pasveiko", meds: [{ name: "Meloxicam" }] },
    // Chain B (active endometritis)
    { id: "b1", farm_id: "F1", animal_num: "LT0001", date: "2026-12-25", seq_no: 4, diag: "Endometritas", outcome: "Gydoma", meds: [{ name: "Metricure" }] },
    // Chain C (prophylaxis vaccination -> excluded from 90d disease history)
    { id: "c1", farm_id: "F1", animal_num: "LT0001", date: "2026-12-15", seq_no: 5, diag: "Vakcinacija", outcome: "Atlikta", meds: [{ name: "Bovilis" }] },
    // Chain D (old ketosis, 110 days ago -> excluded from 90d history)
    { id: "d1", farm_id: "F1", animal_num: "LT0001", date: "2026-09-01", seq_no: 6, diag: "Ketozė", outcome: "Pasveiko", meds: [{ name: "Propilenglikolis" }] },
    // Chain E (closed pneumonia 75 days ago -> in 90d history, but OUTSIDE 60d relapse window)
    { id: "e1", farm_id: "F1", animal_num: "LT0001", date: "2026-10-14", seq_no: 7, diag: "Bronchopneumonija", outcome: "Pasveiko", meds: [{ name: "Draxxin" }] }
  ];

  const recent = s2.getRecentTreatmentChains(all, "F1", "LT0001", nowMs, 90);
  assert.equal(recent.length, 3, "rodomos tik 90 d. neprofilaktinės grandinės (b1, a1..a3, e1)");

  const chainA = recent.find((c) => c.rootId === "a1");
  assert.ok(chainA);
  assert.equal(chainA.stages.length, 3);
  assert.equal(chainA.startDate, "2026-12-01");
  assert.equal(chainA.latestOutcome, "Pasveiko");
  assert.equal(chainA.isActive, false);
  assert.deepEqual(Array.from(chainA.allMeds), ["Synulox", "Naxcel", "Meloxicam"]);

  // 4. Relapse warning (60 days): closed mastitis matches new mastitis -> relapse
  const relMast = s2.detectRelapseWarning(recent, "Dešiniojo ketvirčio ūminis mastitas", nowMs, 60);
  assert.ok(relMast);
  assert.equal(relMast.type, "relapse");
  assert.ok(relMast.message.includes("⚠️ Galimas recidyvas"));

  // Active endometritis -> neutral 'active' info, NOT relapse warning
  const relEndo = s2.detectRelapseWarning(recent, "Endometritas", nowMs, 60);
  assert.ok(relEndo);
  assert.equal(relEndo.type, "active");
  assert.ok(!relEndo.message.includes("recidyvas"));

  // Closed pneumonia 75 days ago -> outside 60d window -> null
  assert.equal(s2.detectRelapseWarning(recent, "Bronchopneumonija", nowMs, 60), null);

  // Unrelated diagnosis -> null
  assert.equal(s2.detectRelapseWarning(recent, "Kojos trauma", nowMs, 60), null);
}

// 5. vetas3.html Stage 2 UI wiring
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="t-relapse-box"'));
  assert.ok(html.includes('id="t-relapse-warning"'));
  assert.ok(html.includes('id="t-relapse-history"'));
  assert.ok(html.includes('js/treatments.js?v=20261229-draftconfirm1'));
}

console.log("OK treatment-stage2");
