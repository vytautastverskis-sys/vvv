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

// 8. Performed tests auto-fill (9. Tyrimai ir rezultatai)
{
  assert.equal(api.QUICK_TEST_CHIPS.length, 9);
  assert.ok(api.QUICK_TEST_CHIPS.includes("Išmatų koprologinis tyrimas"));
  assert.equal(api.suggestPerformedTests({ diag: "Vakcinacija" }).text, "Klinikinė apžiūra prieš procedūrą");
  assert.equal(api.suggestPerformedTests({ diag: "", medTexts: ["Butox pour-on"] }).text, "Klinikinė apžiūra prieš procedūrą");
  assert.equal(api.suggestPerformedTests({ diag: "Kairiojo ketvirčio mastitas" }).text, "Bendras klinikinis tyrimas, tešmens palpacija, pieno apžiūra");
  assert.equal(api.suggestPerformedTests({ diag: "Ūminis endometritas" }).text, "Bendras klinikinis tyrimas, rektinis tyrimas");
  assert.equal(api.suggestPerformedTests({ diag: "Klinikinė ketozė" }).text, "Bendras klinikinis tyrimas, ekspres tyrimas");
  assert.equal(api.suggestPerformedTests({ diag: "Veršelių bronchopneumonija" }).text, "Bendras klinikinis tyrimas, plaučių auskultacija");
  assert.equal(api.suggestPerformedTests({ diag: "Nedidelė trauma" }).text, "Bendras klinikinis tyrimas");
  // Niežai is NOT prophylaxis -> default clinical exam
  assert.equal(api.suggestPerformedTests({ diag: "Niežai", medTexts: ["Ivermectin"] }).text, "Bendras klinikinis tyrimas");
}

// 9. Group mode rules (isGroup: true) & splitQtyAcrossAnimals
{
  assert.equal(api.suggestAnimalCondition({ diag: "Vakcinacija", isGroup: true }).condition, "Kliniškai sveiki");
  assert.equal(api.suggestAnimalCondition({ diag: "", medTexts: ["Butox pour-on"], isGroup: true }).condition, "Kliniškai sveiki");
  assert.equal(api.suggestAnimalCondition({ diag: "Diarėja", isGroup: true }).condition, "Patenkinama");
  assert.equal(api.suggestAnimalCondition({ diag: "Ūminis mastitas", isGroup: true }).condition, "Patenkinama");

  assert.equal(api.suggestPerformedTests({ diag: "Dehelmintizacija", isGroup: true }).text, "Klinikinė grupės apžiūra prieš procedūrą");
  assert.equal(api.suggestPerformedTests({ diag: "Diarėja", isGroup: true }).text, "Bendras klinikinis grupės tyrimas");

  assert.deepEqual(Array.from(api.splitQtyAcrossAnimals(80, 4)), [20, 20, 20, 20]);
  const thirds = Array.from(api.splitQtyAcrossAnimals(10, 3));
  assert.deepEqual(thirds, [3.333, 3.333, 3.334]);
  assert.equal(Math.round(thirds.reduce((s, v) => s + v, 0) * 1000) / 1000, 10);
}

// 10. Quick Chips append without duplicates & temperature formatting in 9. Tyrimai
{
  assert.equal(api.appendTestChipText("Bendras klinikinis tyrimas", "CMT testas"), "Bendras klinikinis tyrimas, CMT testas");
  assert.equal(api.appendTestChipText("Bendras klinikinis tyrimas, CMT testas", "CMT testas"), "Bendras klinikinis tyrimas, CMT testas");
  assert.equal(api.appendTestChipText("Bendras klinikinis grupės tyrimas", "Išmatų koprologinis tyrimas"), "Bendras klinikinis grupės tyrimas, Išmatų koprologinis tyrimas");
  assert.equal(api.appendTestChipText("", "Kraujo tyrimas"), "Kraujo tyrimas");

  assert.equal(
    api.composePerformedTestsText("Bendras klinikinis tyrimas, tešmens palpacija", 40.1),
    "Bendras klinikinis tyrimas, tešmens palpacija (t° 40,1 °C)"
  );
  assert.equal(
    api.composePerformedTestsText("Bendras klinikinis tyrimas", null),
    "Bendras klinikinis tyrimas",
    "kai temp tuščia, skliausteliai nepridedami"
  );
}

// 11. vetas3.html wiring check
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="t-group-mode-box"'));
  assert.ok(html.includes('id="t-group-mode-single"'));
  assert.ok(html.includes('id="t-group-mode-split"'));
  assert.ok(html.includes('id="t-temp-wrap"'));
  assert.ok(html.includes('id="t-condition"'));
  assert.ok(html.includes('id="t-temp"'));
  assert.ok(html.includes('id="t-temp-norm"'));
  assert.ok(html.includes('id="t-tests-chips"'));
  assert.ok(html.includes('js/animals.js?v=20261229-drafts1'));
  assert.ok(html.includes('js/treatments.js?v=20261229-draftconfirm1'));
}

console.log("OK animal-condition");
