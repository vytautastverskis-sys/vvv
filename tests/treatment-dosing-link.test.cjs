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

console.log("PASS treatment-dosing-link");
