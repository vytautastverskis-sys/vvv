const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const code = fs.readFileSync(path.join(ROOT, "js/dosage-calculator.js"), "utf8");
const ctx = vm.createContext({ console });
vm.runInContext(code, ctx);
const api = ctx.vetDosageCalculator;

// 1. Single cow ml/kg + 3-day course
{
  const res = api.calculateDosage({
    weightKg: 600,
    animalCount: 1,
    dosePerKg: 0.05,
    doseUnit: "ml/kg",
    courseDays: 3,
    intervalHours: 24,
    maxVolumePerSiteMl: 15
  });
  assert.equal(res.perAnimalSingleDose, 30);
  assert.equal(res.dosesPerAnimal, 3);
  assert.equal(res.perAnimalCourseTotal, 90);
  assert.equal(res.groupCourseTotal, 90);
  assert.equal(res.sitesPerAnimal, 2, "30 ml with max 15 ml/site requires 2 injection sites");
  assert.ok(res.formulaText.includes("600 kg"));
}

// 2. Group of 15 calves (80 kg each) with mg/kg + strength conversion (100 mg/ml)
{
  const res = api.calculateDosage({
    weightKg: 80,
    animalCount: 15,
    dosePerKg: 5,
    doseUnit: "mg/kg",
    strengthMgPerMl: 100,
    courseDays: 3,
    intervalHours: 24
  });
  // 80 * 5 / 100 = 4 ml per dose; 3 doses = 12 ml per calf; 15 calves = 180 ml total
  assert.equal(res.perAnimalSingleDose, 4);
  assert.equal(res.groupSingleDose, 60);
  assert.equal(res.perAnimalCourseTotal, 12);
  assert.equal(res.groupCourseTotal, 180);
  assert.equal(res.sitesPerAnimal, 1);
}

// 3. Missing strength for mg/kg MUST return null (never guess)
{
  const res = api.calculateDosage({
    weightKg: 500,
    animalCount: 1,
    dosePerKg: 5,
    doseUnit: "mg/kg"
  });
  assert.equal(res, null);
}

// 4. Zero or negative weight / count MUST return null
{
  assert.equal(api.calculateDosage({ weightKg: 0, dosePerKg: 0.05 }), null);
  assert.equal(api.calculateDosage({ weightKg: 500, animalCount: 0, dosePerKg: 0.05 }), null);
}

// 5. Strength extraction from card.leafletData.active_substances
{
  const s = api.parseStrengthMgPerMl({
    leafletData: { active_substances: [{ name: "Enrofloksacinas", strength: "100 mg/ml" }] }
  });
  assert.equal(s, 100);
}

// 6. Weight estimation by age, breed (dairy vs beef), and sex
{
  const dairyCow = api.estimateAnimalWeight({ species: "Galvijas", breed: "Holšteinai", sex: "patelė", ageMonths: 36 });
  const beefCow = api.estimateAnimalWeight({ species: "Galvijas", breed: "Limuzinai", sex: "patelė", ageMonths: 36 });
  const beefBull = api.estimateAnimalWeight({ species: "Galvijas", breed: "Šarolė", sex: "patinas", ageMonths: 24 });
  assert.equal(dairyCow.breedGroup, "pieninė");
  assert.equal(beefCow.breedGroup, "mėsinė");
  assert.ok(beefCow.weightKg > dairyCow.weightKg, "Beef cattle estimate should exceed dairy cattle at same age");
  assert.ok(beefBull.weightKg > beefCow.weightKg, "Beef bull estimate should exceed beef cow");
  assert.equal(api.estimateAnimalWeight({ species: "Šuo", ageMonths: 24 }), null, "Non-cattle should not guess weight");
}

// 7. HTML wiring check
const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
assert.match(html, /src="js\/dosage-calculator\.js\?v=[^"]+"/);
assert.ok(html.indexOf("js/dosage-calculator.js") < html.indexOf("js/treatments.js"));
assert.ok(html.includes('id="t-multi-animal-box"'));
assert.ok(html.includes('id="t-multi-age-min"'));
assert.ok(html.includes('id="t-multi-age-max"'));

console.log("PASS: dosage calculator computes ml/kg, mg/kg with strength, courses, group totals, weight estimation, injection sites, refuses incomplete inputs, and wires cleanly with multi-animal picker.");
