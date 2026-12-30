"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");

// 1. Test dosage-calculator.js range parsers & stock-fit evaluator
{
  const ctx = { globalThis: null };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js/dosage-calculator.js"), "utf8"), ctx, { filename: "dosage-calculator.js" });
  const api = ctx.vetDosageCalculator;

  // parseCourseRange: structured fields
  const c1 = api.parseCourseRange({ course_min_days: 3, course_max_days: 5, duration_days: "3–5 d." });
  assert.strictEqual(c1.min, 3);
  assert.strictEqual(c1.max, 5);
  assert.strictEqual(c1.defaultCount, 3, "pagal nutylėjimą turi siūlyti min/standartinį kursą");
  assert.strictEqual(c1.mode, "days");

  // parseCourseRange: legacy text without structured fields
  const c2 = api.parseCourseRange({ duration_days: "3-5 dienos" });
  assert.strictEqual(c2.min, 3);
  assert.strictEqual(c2.max, 5);
  assert.strictEqual(c2.defaultCount, 3);

  const c3 = api.parseCourseRange({ duration_days: "iki 5 d." });
  assert.strictEqual(c3.min, 1);
  assert.strictEqual(c3.max, 5);

  const c4 = api.parseCourseRange({ duration_days: "2–3 kartus" });
  assert.strictEqual(c4.min, 2);
  assert.strictEqual(c4.max, 3);
  assert.strictEqual(c4.mode, "doses");

  // parseDoseRange: structured fields -> avg default
  const d1 = api.parseDoseRange({ dose_min_per_kg: 0.02, dose_max_per_kg: 0.04, dose_unit: "ml/kg" }, "ml/kg");
  assert.strictEqual(d1.min, 0.02);
  assert.strictEqual(d1.max, 0.04);
  assert.strictEqual(d1.avg, 0.03);
  assert.strictEqual(d1.defaultDose, 0.03);

  // parseDoseRange: legacy text "1–2 ml / 50 kg"
  const d2 = api.parseDoseRange({ dose_text: "1–2 ml / 50 kg kūno svorio", dose_unit: "ml/kg" }, "ml/kg");
  assert.strictEqual(d2.min, 0.02);
  assert.strictEqual(d2.max, 0.04);
  assert.strictEqual(d2.avg, 0.03);

  // evaluateCourseStockFit: 5d requested (100 ml), stock 70 ml, range 3–5d -> suggests 3d (60 ml)
  const fit1 = api.evaluateCourseStockFit({
    stockQty: 70,
    singleDoseGroup: 20,
    courseRange: { min: 3, max: 5 },
    currentCount: 5,
    courseMode: "days",
    intervalHours: 24
  });
  assert.strictEqual(fit1.fitsCurrent, false);
  assert.strictEqual(fit1.fitsMin, true);
  assert.strictEqual(fit1.suggestedCount, 3);

  // evaluateCourseStockFit: stock 40 ml < min 3d (60 ml) -> fitsMin false, never suggests below min
  const fit2 = api.evaluateCourseStockFit({
    stockQty: 40,
    singleDoseGroup: 20,
    courseRange: { min: 3, max: 5 },
    currentCount: 3,
    courseMode: "days",
    intervalHours: 24
  });
  assert.strictEqual(fit2.fitsMin, false);
  assert.strictEqual(fit2.suggestedCount, null);
}

// 2. Test catalog-withdrawal-assist.js AI dosing_rules min/max parsing
{
  const src = fs.readFileSync(path.join(ROOT, "js/catalog-withdrawal-assist.js"), "utf8");
  assert.ok(src.includes('"dose_min_per_kg"'), "AI prompt must include dose_min_per_kg");
  assert.ok(src.includes('"dose_max_per_kg"'), "AI prompt must include dose_max_per_kg");
  assert.ok(src.includes('"course_min_days"'), "AI prompt must include course_min_days");
  assert.ok(src.includes('"course_max_days"'), "AI prompt must include course_max_days");
}

// 3. Test Cascade (EU Reg. 2019/6 Art. 113, 115) helpers & col. 12 formatter in js/treatments.js
{
  const src = fs.readFileSync(path.join(ROOT, "js/treatments.js"), "utf8");
  const start = src.indexOf("const CASCADE_EURLEX_URL =");
  const end = src.indexOf("function renderTreatmentWithdrawalRules(");
  assert.ok(start > 0 && end > start, "Cascade helpers must be declared above renderTreatmentWithdrawalRules");
  const fStart = src.indexOf("function formatMedicationWithhold(");
  const fEnd = src.indexOf("function formatTreatmentWithhold(");
  assert.ok(fStart > 0 && fEnd > fStart, "formatMedicationWithhold must exist");

  const ctx = {
    norm: (s) => String(s || "").trim(),
    $: () => ({ value: "Karvė" }),
    hasKnownWithdrawalDuration: (r) => r && r.duration !== null && r.duration !== undefined && r.duration !== "" && r.registryStatus !== "prohibited"
  };
  vm.createContext(ctx);
  vm.runInContext(src.slice(start, end) + "\n" + src.slice(fStart, fEnd), ctx, { filename: "treatments-cascade-slice.js" });

  // 4 d. milk -> 4 * 1.5 = 6 d.
  const m1 = ctx.computeCascadeMinimumForProduction([{ production: "Pienas", duration: 4, unit: "days" }], "milk");
  assert.strictEqual(m1.days, 6);
  assert.strictEqual(m1.hours, 144);

  // 3 d. milk -> 3 * 1.5 = 4.5 -> ceiling 5 d. (Art. 115(2))
  const m2 = ctx.computeCascadeMinimumForProduction([{ production: "Pienas", duration: 3, unit: "days" }], "milk");
  assert.strictEqual(m2.days, 5);

  // 72 hours milk (= 3 d.) -> ceiling 5 d. (hours <-> days conversion!)
  const m3 = ctx.computeCascadeMinimumForProduction([{ production: "Pienas", duration: 72, unit: "hours" }], "milk");
  assert.strictEqual(m3.days, 5);

  // 0 days SPC -> min 1 day (Art. 115(1))
  const m4 = ctx.computeCascadeMinimumForProduction([{ production: "Pienas", duration: 0, unit: "days" }], "milk");
  assert.strictEqual(m4.days, 1);

  // Missing SPC -> 7 d. milk / 28 d. meat / 10 d. eggs
  assert.strictEqual(ctx.computeCascadeMinimumForProduction([], "milk").days, 7);
  assert.strictEqual(ctx.computeCascadeMinimumForProduction([], "meat").days, 28);
  assert.strictEqual(ctx.computeCascadeMinimumForProduction([], "eggs").days, 10);

  // Takes longest across multiple species in card
  const m5 = ctx.computeCascadeMinimumForProduction([
    { species: "Kiaulė", production: "Mėsa", duration: 10, unit: "days" },
    { species: "Galvijas", production: "Mėsa", duration: 14, unit: "days" }
  ], "meat");
  assert.strictEqual(m5.days, 21);

  // applyCascadeToRowDraft: never unlocks prohibited, supports x15 and min728
  const row = {
    route: "i/m",
    withdrawalRulesDraft: [
      { production: "Mėsa", duration: "10", unit: "days", source: "registry" },
      { production: "Pienas", duration: "", unit: "days", source: "registry", registryStatus: "prohibited" }
    ]
  };
  const card = {
    withdrawalRules: [
      { species: "Galvijas", production: "Mėsa", duration: 10, unit: "days" },
      { species: "Galvijas", production: "Pienas", duration: null, unit: "days", registryStatus: "prohibited" }
    ]
  };
  ctx.applyCascadeToRowDraft(row, card, "Galvijas", "x15");
  assert.strictEqual(row.withdrawalRulesDraft[0].duration, "15");
  assert.strictEqual(row.withdrawalRulesDraft[1].duration, "", "DRAUDŽIAMA eilutė neturi būti atrakinta ar užpildyta");

  ctx.applyCascadeToRowDraft(row, card, "Galvijas", "min728");
  assert.strictEqual(row.withdrawalRulesDraft[0].duration, "28", "min728 turi pakelti mėsą iki min. 28 d.");

  // formatMedicationWithhold includes Cascade col. 12 tag
  const col12 = ctx.formatMedicationWithhold({
    name: "Pen-Strep",
    withdrawalRulesSnapshot: [{ production: "Pienas", duration: 6, unit: "days" }],
    cascade: { enabled: true, reason: "Pratęstas gydymo kursas", legalRef: "Regl. (ES) 2019/6 113, 115 str." }
  });
  assert.ok(col12.includes("Kaskada (Regl. (ES) 2019/6 113, 115 str.): Pratęstas gydymo kursas"));

  // Guard: cascade must never save back to catalog card
  assert.ok(src.includes('withdrawalRulesToSave: r.cascadeEnabled ? [] : withdrawalRules.filter'), "Cascade rules must not overwrite catalog card");
  // Version pins in vetas3.html
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('js/treatments.js?v=20261230-kaskada1'));
  assert.ok(html.includes('js/dosage-calculator.js?v=20261230-kaskada1'));
  assert.ok(html.includes('js/catalog-withdrawal-assist.js?v=20261230-kaskada1'));
}

console.log("cascade-and-minmax-dosing.test.cjs PASS");
