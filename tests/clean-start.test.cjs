const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function loadCleanStart() {
  const code = fs.readFileSync(path.join(ROOT, "js", "settings-backup.js"), "utf8");
  const start = code.indexOf("// Visiškas švarus startas:");
  assert.ok(start > 0, "clean start blokas turi būti js/settings-backup.js");
  const slice = code.slice(start);
  const ctx = vm.createContext({
    console,
    Object,
    JSON,
    $: () => null,
    window: {}
  });
  ctx.window = ctx;
  vm.runInContext(slice, ctx, { filename: "js/settings-backup.js#cleanStart" });
  return ctx.window.vetCleanStart;
}

const api = loadCleanStart();

// 1. buildCleanStartPayload clears all personal/accounting data but preserves neutral catalog cards & PDF links
{
  const currentM = {
    catalog: {
      synulox: {
        name: "Synulox",
        registryId: "LT/2/99/1234",
        pdfKey: "pdfs/synulox.pdf",
        withdrawalRules: [{ species: "Galvijas", product: "Pienas", duration: 60, unit: "hours" }],
        leafletData: { dosing_rules: [{ species: "Galvijas", dose_text: "1 ml / 20 kg" }] },
        lastUnitCost: 12.5,
        unitCost: 12.5,
        privateCost: 9.9
      }
    },
    batches: { b1: { id: "b1", qty_left: 50 } },
    movements: [{ id: "mv1", qty: 100 }],
    wasteLog: [{ id: "w1" }],
    paraiskos: [{ id: "p1" }],
    monthlyArchives: [{ id: "a1" }]
  };

  const payload = JSON.parse(JSON.stringify(api.buildCleanStartPayload(currentM)));

  // Cleared stores
  assert.deepEqual(payload.animals, { farms: {}, animals: {} });
  assert.deepEqual(payload.medicines.batches, {});
  assert.deepEqual(payload.medicines.movements, []);
  assert.deepEqual(payload.medicines.wasteLog, []);
  assert.deepEqual(payload.medicines.paraiskos, []);
  assert.deepEqual(payload.medicines.monthlyArchives, []);
  assert.deepEqual(payload.treatments, { treatments: [], prescriptions: [] });
  assert.deepEqual(payload.narcotics, { pending: [], rejected: [], corrections: [], dismissedAlerts: [], withdrawals: [] });
  assert.deepEqual(payload.suppliers, []);
  assert.deepEqual(payload.provider, { providerName: "", providerCode: "", providerPhone: "", providerLicense: "" });

  // Preserved neutral catalog card & PDF metadata, stripped private costs
  assert.ok(payload.medicines.catalog.synulox);
  assert.equal(payload.medicines.catalog.synulox.pdfKey, "pdfs/synulox.pdf");
  assert.equal(payload.medicines.catalog.synulox.withdrawalRules.length, 1);
  assert.equal(payload.medicines.catalog.synulox.leafletData.dosing_rules.length, 1);
  assert.equal(payload.medicines.catalog.synulox.lastUnitCost, undefined);
  assert.equal(payload.medicines.catalog.synulox.unitCost, undefined);
  assert.equal(payload.medicines.catalog.synulox.privateCost, undefined);
}

// 2. vetas3.html wiring check
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="wipe-clean-start"'));
  assert.ok(html.includes('id="wipe-clean-start-msg"'));
  assert.ok(html.includes('id="r2-storage-check"'));
  assert.ok(!html.includes('id="wipeA"'));
  assert.ok(!html.includes('id="wipeM"'));
  assert.ok(!html.includes('id="wipeT"'));
  assert.ok(!html.includes('id="wipe-test-accounting"'));
  assert.ok(html.includes('id="farms-cost-toggle"'));
  assert.ok(html.includes('id="farms-supply-expenses-panel"'));
  assert.ok(html.includes('js/app-core.js?v=20261228-supplies1'));
  assert.ok(html.includes('js/animals.js?v=20261228-shortnum1'));
  assert.ok(html.includes('js/treatments.js?v=20261228-active2'));
  assert.ok(html.includes('js/settings-backup.js?v=20261228-clean2'));
}

// 4. shortAnimalNumber & supply expenses helpers
{
  const coreSrc = fs.readFileSync(path.join(ROOT, "js", "app-core.js"), "utf8");
  const m = coreSrc.match(/function shortAnimalNumber\([\s\S]*?\n\}/);
  assert.ok(m, "shortAnimalNumber turi būti apibrėžta js/app-core.js");
  const mSup = coreSrc.match(/const SUPPLY_EXPENSE_KINDS = [\s\S]*?function summarizeSupplyExpensesByOwner\([\s\S]*?\n\}/);
  assert.ok(mSup, "isSupplyKind ir summarizeSupplyExpensesByOwner turi būti apibrėžtos js/app-core.js");
  const c2 = vm.createContext({ norm: v => String(v ?? "").trim(), VET_OWNER: "vet", Set, Map, Array, Number, Math, String });
  vm.runInContext(m[0] + "\n" + mSup[0], c2);
  assert.equal(c2.shortAnimalNumber("LT000012345678"), "12345678");
  assert.equal(c2.shortAnimalNumber("LT000001234567"), "01234567");
  assert.equal(c2.shortAnimalNumber("LT000012345678, LT000087654321"), "12345678, 87654321");
  assert.equal(c2.shortAnimalNumber("LT123456789012"), "LT123456789012");
  assert.equal(c2.shortAnimalNumber("Tvarto Nr. 2"), "Tvarto Nr. 2");

  assert.equal(c2.isSupplyKind("priemonė", ""), true);
  assert.equal(c2.isSupplyKind("įranga / instrumentas", ""), true);
  assert.equal(c2.isSupplyKind("", "priemone"), true);
  assert.equal(c2.isSupplyKind("receptinis", "antibiotikas"), false);
  const byOwner = c2.summarizeSupplyExpensesByOwner({
    supplyExpenses: [
      { id: "1", owner: "F1", date: "2026-12-20", name: "Pirštinės", total_net: 12.5 },
      { id: "2", owner: "F1", date: "2026-12-25", name: "Adatos", total_net: 7.3 },
      { id: "3", owner: "vet", date: "2026-12-26", name: "Švirkštai", total_net: null }
    ]
  });
  assert.equal(byOwner.get("F1").total, 19.8);
  assert.equal(byOwner.get("F1").count, 2);
  assert.equal(byOwner.get("F1").unknown, false);
  assert.equal(byOwner.get("vet").total, 0);
  assert.equal(byOwner.get("vet").unknown, true);
}

// 3. farmDisplayName & abbreviateBreed
{
  const coreCode = fs.readFileSync(path.join(ROOT, "js", "app-core.js"), "utf8");
  const m1 = coreCode.match(/function farmDisplayName\(f\)\{[\s\S]*?\n\}/);
  const m2 = coreCode.match(/function abbreviateBreed\(breed\)\{[\s\S]*?\n\}/);
  assert.ok(m1 && m2, "farmDisplayName ir abbreviateBreed turi būti js/app-core.js");
  const ctx = vm.createContext({ norm: (v) => String(v ?? "").trim() });
  vm.runInContext(m1[0] + "\n" + m2[0], ctx);
  assert.equal(ctx.farmDisplayName({ holder: "ŽŪB Labai Ilgas Oficialus Pavadinimas", holding: "LT123456", shortName: "Jono ūkis" }), "Jono ūkis");
  assert.equal(ctx.farmDisplayName({ holder: "ŽŪB Labai Ilgas Oficialus Pavadinimas", holding: "LT123456" }), "ŽŪB Labai Ilgas Oficialus Pavadinimas (LT123456)");

  assert.equal(ctx.abbreviateBreed("Lietuvos juodmargiai"), "LJ");
  assert.equal(ctx.abbreviateBreed("Lietuvos žalieji"), "LŽ");
  assert.equal(ctx.abbreviateBreed("Holšteinai"), "H");
  assert.equal(ctx.abbreviateBreed("Lietuvos juodmargiai x Holšteinai"), "LJH");
  assert.equal(ctx.abbreviateBreed("LJ"), "LJ");
  assert.equal(ctx.abbreviateBreed(""), "");
}

console.log("OK clean-start");
