const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const code = fs.readFileSync(path.join(ROOT, "js", "dosage-calculator.js"), "utf8");
const ctx = vm.createContext({ console });
vm.runInContext(code, ctx);
const api = ctx.vetDosageCalculator;

// 1. Species & route filtering
{
  const card = {
    name: "TestAntibiotikas",
    leafletData: {
      dosing_rules: [
        { species: "Kiaulė", route: "Leisti į raumenis", dose_text: "1 ml / 10 kg", dose_per_kg: 0.1, dose_unit: "ml/kg" },
        { species: "Galvijas", route: "Leisti po oda", dose_text: "1 ml / 20 kg", dose_per_kg: 0.05, dose_unit: "ml/kg" },
        { species: "Galvijas", route: "Leisti į raumenis", dose_text: "1 ml / 10 kg", dose_per_kg: 0.1, dose_unit: "ml/kg" },
        { species: "Šuo", route: "Leisti į raumenis", dose_text: "1 ml / 10 kg", dose_per_kg: 0.1, dose_unit: "ml/kg" }
      ]
    }
  };
  const cowRules = api.getMatchingDosingRules(card, "Galvijas", "");
  assert.equal(cowRules.length, 2, "rodomos tik Galvijui tinkamos taisyklės");
  assert.ok(cowRules.every((r) => r.species === "Galvijas"));

  const cowIm = api.getMatchingDosingRules(card, "Galvijas", "Leisti į raumenis");
  assert.equal(cowIm[0].route, "Leisti į raumenis", "atitinkantis būdas pirmas");
}

// 2. Tablet dosing: vnt/kg (e.g., Trimerazin, even if older card saved dose_unit="ml/kg")
{
  const unit = api.inferDoseUnit({ dose_text: "1 tabletė 15 kg kūno svorio", dose_unit: "ml/kg" }, "vnt");
  assert.equal(unit, "vnt/kg");
  const calc = api.calculateDosage({
    weightKg: 500,
    animalCount: 2,
    dosePerKg: 0.02,
    doseUnit: "vnt/kg",
    courseDays: 3,
    intervalHours: 24
  });
  assert.ok(calc);
  assert.equal(calc.outputUnit, "vnt.");
  assert.equal(calc.perAnimalSingleDose, 10);
  assert.equal(calc.perAnimalCourseTotal, 30);
  assert.equal(calc.groupCourseTotal, 60);
  assert.ok(calc.formulaText.includes("vnt."));
}

// 3. Intramammary syringes / boluses: vnt/gyv without needing animal weight
{
  const unit = api.inferDoseUnit({ dose_text: "1 švirkštas į pažeistą spenį" }, "vnt.");
  assert.equal(unit, "vnt/gyv");
  const calc4 = api.calculateDosage({
    weightKg: "",
    animalCount: 2,
    dosePerKg: 4,
    doseUnit: "vnt/gyv",
    courseDays: "",
    intervalHours: ""
  });
  assert.ok(calc4, "vnt/gyv skaičiuoja ir be svorio");
  assert.equal(calc4.outputUnit, "vnt.");
  assert.equal(calc4.perAnimalSingleDose, 4);
  assert.equal(calc4.groupCourseTotal, 8);

  const calc1 = api.calculateDosage({
    weightKg: "",
    animalCount: 1,
    dosePerKg: 1,
    doseUnit: "vnt/gyv"
  });
  assert.equal(calc1.perAnimalSingleDose, 1);
  assert.equal(calc1.groupCourseTotal, 1);
}

// 4. Powder dosing: g/kg
{
  const unit = api.inferDoseUnit({ dose_unit: "g/kg" }, "g");
  assert.equal(unit, "g/kg");
  const calc = api.calculateDosage({ weightKg: 200, animalCount: 1, dosePerKg: 0.5, doseUnit: "g/kg" });
  assert.equal(calc.outputUnit, "g");
  assert.equal(calc.perAnimalSingleDose, 100);
}

// 5. Rounding in calculateDosage (0.5 and 1)
{
  const exact = api.calculateDosage({ weightKg: 600, animalCount: 1, dosePerKg: 0.0667, doseUnit: "vnt/kg" });
  assert.equal(exact.perAnimalSingleDose, 40.02);

  const r1 = api.calculateDosage({ weightKg: 600, animalCount: 1, dosePerKg: 0.0667, doseUnit: "vnt/kg", roundStep: 1, courseDays: 3, intervalHours: 24 });
  assert.equal(r1.perAnimalSingleDose, 40, "suapvalinta iki sveiko");
  assert.equal(r1.perAnimalCourseTotal, 120);

  const rHalf = api.calculateDosage({ weightKg: 215, animalCount: 1, dosePerKg: 0.0667, doseUnit: "vnt/kg", roundStep: 0.5 });
  assert.equal(rHalf.perAnimalSingleDose, 14.5, "14.34 suapvalinta iki 0.5 -> 14.5");
}

// 6. formatTreatmentMeds: 'per kartą' and no 'kas ? val.'
{
  const tCode = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const mStrip = tCode.match(/function stripAnimalWeightForPrint\([\s\S]*?\n\}/);
  const mFmt = tCode.match(/function formatTreatmentMeds\([\s\S]*?\n\}/);
  assert.ok(mStrip && mFmt);
  const tCtx = vm.createContext({ fmtQ: (v) => String(v) });
  vm.runInContext(mStrip[0] + "\n" + mFmt[0], tCtx);

  const s1 = tCtx.formatTreatmentMeds([{
    name: "TRIMERAZIN, tabletės",
    serial: "020224",
    route: "Girdyti / sušerti",
    dose: "42 vnt.",
    courseDays: 3,
    intervalHours: 24,
    qty: 42,
    unit: "vnt"
  }], { omitWeight: true });
  assert.ok(s1.includes("14 vnt per kartą, 3 d., kas 24 val. (iš viso 42 vnt)"), "gauta: " + s1);

  const s2 = tCtx.formatTreatmentMeds([{
    name: "NAXCEL",
    serial: "7855PHQ",
    route: "",
    dose: "20 ml",
    courseDays: 1,
    intervalHours: "24",
    qty: 20,
    unit: "ml"
  }], { omitWeight: true });
  assert.ok(!s2.includes("val."), "vienkartinei dozei (1 d.) neturi būti valandų, gauta: " + s2);
  assert.ok(!s2.includes("1 d."), "vienkartinei dozei neturi būti 1 d., gauta: " + s2);
  assert.ok(s2.includes("20 ml vieną kartą"), "turi baigtis '20 ml vieną kartą', gauta: " + s2);
}

// 7. needsCowMilkWithdrawalWarning: warns for cows when only meat rule exists, silent for calves/bulls or when milk rule exists
{
  const tCode = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const mCow = tCode.match(/function needsCowMilkWithdrawalWarning\([\s\S]*?\n\}/);
  assert.ok(mCow);
  const tCtx = vm.createContext({});
  vm.runInContext(mCow[0], tCtx);
  const fn = tCtx.needsCowMilkWithdrawalWarning;

  assert.equal(fn("Galvijas, Karvė", [{ production: "Mėsa", duration: "15" }]), true, "karvei be pieno eilutės turi įspėti");
  assert.equal(fn("Ožka", [{ production: "Mėsa", duration: "15" }]), true, "ožkai be pieno eilutės turi įspėti");
  assert.equal(fn("Avis, Ėriavedė", [{ production: "Mėsa", duration: "15" }]), true, "aviai/ėriavedei be pieno eilutės turi įspėti");
  assert.equal(fn("Arklys, Kumelė", [{ production: "Mėsa", duration: "15" }]), true, "kumelei be pieno eilutės turi įspėti");
  assert.equal(fn("Galvijai, Karvė (2 gyv.)", [{ production: "Mėsa", duration: "15" }, { production: "Pienas", duration: "3" }]), false, "kai yra pieno eilutė – neįspėja");
  assert.equal(fn("Galvijas, Buliukas", [{ production: "Mėsa", duration: "15" }]), false, "buliukui neįspėja");
  assert.equal(fn("Galvijas, Telyčaitė", [{ production: "Mėsa", duration: "15" }]), false, "telyčaitei neįspėja");
  assert.equal(fn("Avis, Avinas", [{ production: "Mėsa", duration: "15" }]), false, "avinui neįspėja");
  assert.equal(fn("Ožka, Ožiukas", [{ production: "Mėsa", duration: "15" }]), false, "ožiukui neįspėja");
  assert.equal(fn("Galvijas, Karvė", []), false, "tuščiam sąrašui neįspėja (jau rodoma kita žinutė)");
}

// 8. Bidirectional sync between qty, dose, courseDays, and intervalHours
{
  const tCode = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const f1 = tCode.match(/function calcTreatmentDosesCount\([\s\S]*?\n\}/);
  const f2 = tCode.match(/function parseSingleDoseFromText\([\s\S]*?\n\}/);
  const f3 = tCode.match(/function formatSingleDoseText\([\s\S]*?\n\}/);
  const f4 = tCode.match(/function syncTreatmentDoseAndQty\([\s\S]*?\n\}/);
  assert.ok(f1 && f2 && f3 && f4);
  const sCtx = vm.createContext({});
  vm.runInContext([f1[0], f2[0], f3[0], f4[0]].join("\n"), sCtx);

  const row = { qty: "42", dose: "14 vnt per kartą", courseDays: "3", intervalHours: "24" };

  // Change qty 42 -> 30 => dose becomes 10 vnt per kartą
  row.qty = "30";
  assert.equal(sCtx.syncTreatmentDoseAndQty(row, "qty", 1, "vnt"), true);
  assert.equal(row.dose, "10 vnt per kartą");

  // Change dose 10 -> 14 => qty becomes 42
  row.dose = "14 vnt per kartą";
  assert.equal(sCtx.syncTreatmentDoseAndQty(row, "dose", 1, "vnt"), true);
  assert.equal(row.qty, "42");

  // Change courseDays 3 -> 5 => qty becomes 70
  row.courseDays = "5";
  assert.equal(sCtx.syncTreatmentDoseAndQty(row, "course", 1, "vnt"), true);
  assert.equal(row.qty, "70");

  // Change intervalHours 24 -> 12 => qty becomes 140
  row.intervalHours = "12";
  assert.equal(sCtx.syncTreatmentDoseAndQty(row, "course", 1, "vnt"), true);
  assert.equal(row.qty, "140");

  // Change courseDays to 1 => clears intervalHours, sets qty to 14 and dose to '14 vnt vieną kartą'
  row.courseDays = "1";
  assert.equal(sCtx.syncTreatmentDoseAndQty(row, "course", 1, "vnt"), true);
  assert.equal(row.intervalHours, "");
  assert.equal(row.qty, "14");
  assert.equal(row.dose, "14 vnt vieną kartą");

  // Change courseDays to 0 => same single-dose behavior
  row.courseDays = "0";
  row.intervalHours = "24";
  assert.equal(sCtx.syncTreatmentDoseAndQty(row, "course", 1, "vnt"), true);
  assert.equal(row.intervalHours, "");
  assert.equal(row.dose, "14 vnt vieną kartą");

  // Group of 2 animals: change qty 80 (2 d., kas 12 val. = 4 dozės) => 10 vnt/gyv. per kartą (2 gyv.)
  const row2 = { qty: "80", dose: "", courseDays: "2", intervalHours: "12" };
  assert.equal(sCtx.syncTreatmentDoseAndQty(row2, "qty", 2, "vnt"), true);
  assert.equal(row2.dose, "10 vnt/gyv. per kartą (2 gyv.)");

  // Guard: weight-based rule text ("1 tabletė 15 kg kūno svorio") must not overwrite qty on course change
  const rowRule = { qty: "42", dose: "1 tabletė 15 kg kūno svorio", courseDays: "3", intervalHours: "24" };
  assert.equal(sCtx.syncTreatmentDoseAndQty(rowRule, "course", 1, "vnt"), false);
  assert.equal(rowRule.qty, "42");
}

// 9. Doses mode ('iš viso 3 kartus', kas 12 val.) for intramammary syringes + plannedLastDoseAt + journal 'kartus'
{
  const spec = api.parseCourseSpec("iš viso 3 kartus");
  assert.equal(spec.count, 3);
  assert.equal(spec.mode, "doses");

  const rule = {
    species: "Galvijas",
    route: "Intramaminis vartojimas",
    dose_text: "10 ml (vienas švirkštas) į kiekvieną pažeistą tešmens ketvirtį",
    frequency: "kas 12 val. tuoj po kiekvieno kito melžimo",
    duration_days: "iš viso 3 kartus"
  };
  const unit = api.inferDoseUnit(rule, "vnt");
  assert.equal(unit, "vnt/gyv");
  const dose = api.inferPerAnimalDose(rule, unit);
  assert.equal(dose, 1);

  const calc = api.calculateDosage({
    weightKg: "",
    animalCount: 1,
    dosePerKg: dose,
    doseUnit: unit,
    courseDays: spec.count,
    courseMode: spec.mode,
    intervalHours: api.parseFrequencyHours(rule.frequency)
  });
  assert.ok(calc);
  assert.equal(calc.dosesPerAnimal, 3, "3 kartai, o ne 6");
  assert.equal(calc.groupCourseTotal, 3);
  assert.equal(calc.outputUnit, "vnt.");

  // plannedLastDoseAt: 3 kartai kas 12 val. = +24 val.
  const wCode = fs.readFileSync(path.join(ROOT, "js", "withdrawals.js"), "utf8");
  const mLast = wCode.match(/function plannedLastDoseAt\([\s\S]*?\n\}/);
  assert.ok(mLast);
  const wCtx = vm.createContext({});
  vm.runInContext(mLast[0], wCtx);
  const lastIso = wCtx.plannedLastDoseAt("2026-12-28T08:00:00.000Z", 3, 12, "doses");
  assert.equal(lastIso, "2026-12-29T08:00:00.000Z", "3 kartai kas 12 val. baigiasi po 24 val.");

  // Journal wording: '3 kartus, kas 12 val.'
  const tCode = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const mStrip = tCode.match(/function stripAnimalWeightForPrint\([\s\S]*?\n\}/);
  const mFmt = tCode.match(/function formatTreatmentMeds\([\s\S]*?\n\}/);
  const tCtx = vm.createContext({ fmtQ: (v) => String(v) });
  vm.runInContext(mStrip[0] + "\n" + mFmt[0], tCtx);
  const txt = tCtx.formatTreatmentMeds([{
    name: "MASTITVET, intramaminė suspensija",
    serial: "S1",
    route: "Intramaminis vartojimas",
    dose: "1 vnt. per kartą",
    courseDays: 3,
    courseMode: "doses",
    intervalHours: 12,
    qty: 3,
    unit: "vnt"
  }], { omitWeight: true });
  assert.ok(txt.includes("1 vnt. per kartą, 3 kartus, kas 12 val. (iš viso 3 vnt)"), "gauta: " + txt);
}

console.log("PASS treatment-dosing-link");
