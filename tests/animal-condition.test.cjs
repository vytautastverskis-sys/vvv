const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function loadConditionModule() {
  const code = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const start = code.indexOf("// ===== Automatinis „8. Sveikatos būklė“");
  assert.ok(start > 0, "automatinės būklės blokas turi būti js/treatments.js");
  const slice = code.slice(start);
  const ctx = vm.createContext({
    console,
    Number,
    String,
    Array,
    Object,
    RegExp,
    norm: (v) => String(v ?? "").trim(),
    $: () => null,
    loadA: () => ({ animals: {} }),
    loadM: () => ({ batches: {}, catalog: {} }),
    tSelectedAnimals: [],
    tMedRows: [],
    ageMonths: () => "",
    window: {}
  });
  ctx.window = ctx;
  vm.runInContext(slice, ctx, { filename: "js/treatments.js#condition" });
  return ctx.window.vetAnimalCondition;
}

const api = loadConditionModule();

// 1. Critical rules (Sunki) have highest priority — even over prophylaxis
{
  assert.equal(api.suggestAnimalCondition({ tempC: 40.5, diag: "Nagų tvarkymas" }).condition, "Sunki");
  assert.equal(api.suggestAnimalCondition({ tempC: 37.5, diag: "Užtrūkinimas" }).condition, "Sunki");
  assert.equal(api.suggestAnimalCondition({ diag: "Poapsiveršiavimo parezė, guli" }).condition, "Sunki");
  assert.equal(api.suggestAnimalCondition({ comment: "nesikelia, apsinuodijimas" }).condition, "Sunki");
}

// 2. Fever & acute conditions -> Vidutinė
{
  assert.equal(api.suggestAnimalCondition({ tempC: 39.5 }).condition, "Vidutinė");
  assert.equal(api.suggestAnimalCondition({ tempC: 40.4 }).condition, "Vidutinė");
  assert.equal(api.suggestAnimalCondition({ diag: "Ūminis mastitas" }).condition, "Vidutinė");
  assert.equal(api.suggestAnimalCondition({ diag: "Veršelių bronchopneumonija" }).condition, "Vidutinė");
  assert.equal(api.suggestAnimalCondition({ diag: "Metritas" }).condition, "Vidutinė");
}

// 3. Prophylaxis & parasite control -> Kliniškai sveikas, EXCEPT parasitic disease with lesions -> Patenkinama
{
  assert.equal(api.suggestAnimalCondition({ diag: "Vakcinacija" }).condition, "Kliniškai sveikas");
  assert.equal(api.suggestAnimalCondition({ diag: "Dehelmintizacija" }).condition, "Kliniškai sveikas");
  assert.equal(api.suggestAnimalCondition({ diag: "Profilaktinis užtrūkinimas" }).condition, "Kliniškai sveikas");
  assert.equal(api.suggestAnimalCondition({ diag: "Ragų šalinimas" }).condition, "Kliniškai sveikas");
  assert.equal(api.suggestAnimalCondition({ diag: "Nagų tvarkymas" }).condition, "Kliniškai sveikas");
  assert.equal(api.suggestAnimalCondition({ diag: "", medTexts: ["Butox 7,5 pour-on", "Deltamethrin"] }).condition, "Kliniškai sveikas");
  assert.equal(api.suggestAnimalCondition({ diag: "", medTexts: ["Orbeseal DC"] }).condition, "Kliniškai sveikas");

  // Exception: niežai / demodekozė -> Patenkinama (NOT Kliniškai sveikas)
  assert.equal(api.suggestAnimalCondition({ diag: "Galvijų niežai", medTexts: ["Ivermectin"] }).condition, "Patenkinama");
  assert.equal(api.suggestAnimalCondition({ diag: "Demodekozė", medTexts: ["Ivermectin"] }).condition, "Patenkinama");
}

// 4. Default -> Patenkinama
{
  assert.equal(api.suggestAnimalCondition({ diag: "Subklinikinis mastitas", tempC: 38.7 }).condition, "Patenkinama");
  assert.equal(api.suggestAnimalCondition({ diag: "Nedidelė kojos trauma" }).condition, "Patenkinama");
  assert.equal(api.suggestAnimalCondition({}).condition, "Patenkinama");
}

// 5. Temperature parsing (dedicated field + fallback from text)
{
  assert.equal(api.parseBodyTemperature("39,8"), 39.8);
  assert.equal(api.parseBodyTemperature("40.5 °C"), 40.5);
  assert.equal(api.parseBodyTemperature("", "CMT +++, t 39,9"), 39.9);
  assert.equal(api.parseBodyTemperature("", "normos ribose"), null);
  assert.equal(api.parseBodyTemperature("12"), null, "nerealistiška temp. ignoruojama");
}

// 6. Cattle normal temperature ranges
{
  assert.equal(api.getNormalTemperatureRange({ species: "Galvijas", ageMonths: 3 }).group, "Veršelis");
  assert.equal(api.getNormalTemperatureRange({ species: "Galvijas", sex: "Patinas", ageMonths: 30 }).group, "Bulius");
  assert.equal(api.getNormalTemperatureRange({ species: "Galvijas", sex: "Patelė", ageMonths: 18 }).group, "Telyčia");
  assert.equal(api.getNormalTemperatureRange({ species: "Galvijas", breed: "Limuzinų", ageMonths: 48 }).group, "Suaugusi karvė (mėsinė)");
  assert.equal(api.getNormalTemperatureRange({ species: "Galvijas", breed: "Lietuvos juodmargiai", ageMonths: 48 }).group, "Suaugusi karvė (pieninė)");
}

// 7. State text composition (no fabricated temperature when null, no duplicate condition)
{
  assert.equal(api.composeTreatmentStateText("Patenkinama", "", null), "Patenkinama");
  assert.equal(api.composeTreatmentStateText("Vidutinė", "vangi", 39.8), "Vidutinė, t 39,8 °C, vangi");
  assert.equal(api.composeTreatmentStateText("Vidutinė", "Vidutinė, vangi", null), "Vidutinė, vangi");
  assert.equal(api.composeTreatmentStateText("Kliniškai sveikas", "", null), "Kliniškai sveikas");
}

// 8. vetas3.html wiring check
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="t-condition"'));
  assert.ok(html.includes('id="t-temp"'));
  assert.ok(html.includes('id="t-temp-norm"'));
  assert.ok(html.includes('js/treatments.js?v=20261228-cond1'));
}

console.log("OK animal-condition");
