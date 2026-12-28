const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

// 1. Test parseLocalLeafletText unclearFindings and _draftOrigin
const assistCode = fs.readFileSync(path.join(ROOT, "js", "catalog-withdrawal-assist.js"), "utf8");
const assistCtx = vm.createContext({ console, URL, Blob });
vm.runInContext(assistCode, assistCtx);
const api = assistCtx.vetCatalogWithdrawalAssist;

{
  const pdfText = [
    "1. PAVADINIMAS",
    "TestVet injekcinis tirpalas",
    "4.11. Išlauka",
    "Galvijams: mėsa ir subproduktai – 14 parų. Draudžiama naudoti melžiamoms karvėms, kurių pienas skirtas žmonių maistui."
  ].join("\n");
  const { withdrawalDraft, unclearFindings } = api.parseLocalLeafletText(pdfText, { fileName: "test.pdf" });
  assert.ok(withdrawalDraft.length >= 2, "turi būti bent 2 vietinio skaitytuvo eilutės");
  assert.ok(withdrawalDraft.every((r) => r._draftOrigin === "local-pdf"), "visos vietinės eilutės pažymėtos local-pdf");
  assert.ok(unclearFindings.length >= 1, "draudimas pienui turi patekti į unclearFindings");
  assert.ok(unclearFindings[0].snippet.includes("Draudžiama"), "unclearFindings turi PDF ištrauką");
}

// 2. Test applyCatalogWithdrawalDraft replacement & preservation rules
const ledgersCode = fs.readFileSync(path.join(ROOT, "js", "medicine-ledgers.js"), "utf8");
const m = ledgersCode.match(/window\.applyCatalogWithdrawalDraft\s*=\s*function\([\s\S]*?\n\};/);
assert.ok(m, "applyCatalogWithdrawalDraft rastas");

const msgs = [];
let renderCount = 0;
let seq = 1;
const ledgerCtx = {
  window: {},
  medicineCardRules: [],
  medicineCardDirty: false,
  medicineCardRulesEditing: false,
  key: (v) => String(v || "").trim().toLowerCase(),
  uid: () => "id-" + (seq++),
  normalizeWithdrawalSpecies: (v) => String(v || "").trim().toLowerCase(),
  $: () => ({ textContent: "" }),
  msg: (_box, type, text) => msgs.push({ type, text }),
  renderMedicineCardRules: () => { renderCount++; }
};
vm.createContext(ledgerCtx);
vm.runInContext(m[0], ledgerCtx);
const applyDraft = ledgerCtx.window.applyCatalogWithdrawalDraft;

// Seed with one confirmed manual rule and one official registry rule
ledgerCtx.medicineCardRules = [
  { id: "m1", species: "Galvijas", route: "Į raumenis", production: "Mėsa", duration: "10", unit: "days", source: "manual" },
  { id: "r1", species: "Galvijas", route: "Į veną", production: "Pienas", duration: "48", unit: "hours", source: "registry" }
];

// Local reader adds an unclear/empty row and a guessed row
applyDraft([
  { species: "Galvijas", route: "", production: "Pienas", duration: null, unit: "days", registryNote: "Draudimas" },
  { species: "Galvijas", route: "Po oda", production: "Mėsa", duration: 7, unit: "days" }
], "nemokamo PDF skaitytuvo", { draftOrigin: "local-pdf" });

assert.equal(ledgerCtx.medicineCardRules.length, 4, "vietinis skaitytuvas pridėjo 2 eilutes");

// Failed AI call (empty array) must not touch the table
const snapshotBeforeFail = JSON.stringify(ledgerCtx.medicineCardRules);
applyDraft([], "Gemini", { replaceLocalDraft: true, draftOrigin: "ai" });
assert.equal(JSON.stringify(ledgerCtx.medicineCardRules), snapshotBeforeFail, "tuščias DI nekeičia lentelės");

// Successful AI call replaces local-pdf rows, preserves confirmed manual + registry, attaches _aiProposal on diffs
msgs.length = 0;
applyDraft([
  { species: "Galvijas", route: "Į raumenis", production: "Mėsa", duration: 14, unit: "days", quote: "Mėsa: 14 parų", page: 2 },
  { species: "Galvijas", route: "Į veną", production: "Pienas", duration: 72, unit: "hours" },
  { species: "Galvijas", route: "Į raumenis", production: "Pienas", duration: null, unit: "days", registryStatus: "prohibited", condition: "Melžiamoms karvėms", quote: "Draudžiama", page: 2 }
], "Gemini", { replaceLocalDraft: true, draftOrigin: "ai" });

// Local-pdf rows (route "" and route "Po oda") must be gone
assert.ok(!ledgerCtx.medicineCardRules.some((r) => r._draftOrigin === "local-pdf"), "vietinio skaitytuvo eilutės pašalintos");
assert.equal(ledgerCtx.medicineCardRules.length, 3, "liko 2 esamos + 1 nauja DI eilutė");

// Existing manual rule preserved with _aiProposal
const manualRule = ledgerCtx.medicineCardRules.find((r) => r.id === "m1");
assert.equal(manualRule.duration, "10", "ranka patvirtinta reikšmė neperrašyta");
assert.ok(manualRule._aiProposal, "uždėtas _aiProposal palyginimui");
assert.equal(manualRule._aiProposal.duration, "14");
assert.equal(manualRule._aiProposal.quote, "Mėsa: 14 parų");

// Existing registry rule preserved with _aiProposal
const regRule = ledgerCtx.medicineCardRules.find((r) => r.id === "r1");
assert.equal(regRule.duration, "48", "oficiali reikšmė neperrašyta");
assert.ok(regRule._aiProposal, "oficialiai eilutei irgi rodomas palyginimas");
assert.equal(regRule._aiProposal.duration, "72");

// New AI prohibited rule kept its extra fields
const newAiRule = ledgerCtx.medicineCardRules.find((r) => r.route === "Į raumenis" && r.production === "Pienas");
assert.ok(newAiRule, "nauja DI eilutė pridėta");
assert.equal(newAiRule.registryStatus, "prohibited");
assert.equal(newAiRule.condition, "Melžiamoms karvėms");
assert.equal(newAiRule.needsConfirmation, undefined, "draudžiama taisyklė negali turėti patvirtinimo varnelės");
assert.equal(newAiRule.quote, "Draudžiama");
assert.equal(newAiRule.page, 2);

assert.ok(msgs.some((x) => x.type === "warn" && x.text.includes("esama 10 par.") && x.text.includes("nauja 14 par.")), "įspėjimas rodo abi reikšmes");
assert.ok(renderCount > 0, "lentelė perpiešta");

// 3. Test route expansion in parseAiFullLeafletJson when route is omitted in withdrawal section
{
  const aiJson = JSON.stringify({
    routes: ["Leisti į raumenis", "Leisti po oda"],
    dosing_rules: [
      { species: "Galvijas", route: "Leisti į raumenis", dose_text: "1 ml / 10 kg" },
      { species: "Šuo", route: "Leisti į raumenis", dose_text: "1 ml / 10 kg" },
      { species: "Šuo", route: "Leisti po oda", dose_text: "1 ml / 10 kg" }
    ],
    rules: [
      { species: "Galvijas", route: "", production: "Mėsa", duration: 28, unit: "days" },
      { species: "Šuo", route: "", production: "Mėsa", duration: 0, unit: "days" }
    ]
  });
  const { withdrawalDraft } = api.parseAiFullLeafletJson(aiJson, { cattleOnly: false });
  const cowRows = withdrawalDraft.filter((r) => r.species === "Galvijas");
  const dogRows = withdrawalDraft.filter((r) => r.species === "Šuo");
  assert.equal(cowRows.length, 1);
  assert.equal(cowRows[0].route, "Leisti į raumenis", "vienintelis rūšies būdas paimamas iš dosing_rules");
  assert.equal(dogRows.length, 2, "bendra išlauka priskiriama visiems tos rūšies būdams");
  assert.deepEqual(Array.from(dogRows.map((r) => r.route)).sort(), ["Leisti po oda", "Leisti į raumenis"]);
  assert.ok(dogRows.every((r) => r.duration === 0 && r.unit === "days"), "visi būdai gauna tą pačią išlauką");
}

// 4. Test replaceManualDraft: re-reading with AI replaces all old manual rows, keeps registry rules
{
  msgs.length = 0;
  ledgerCtx.medicineCardRules = [
    { id: "old1", species: "Galvijas", route: "", production: "Mėsa", duration: "10", unit: "days", source: "manual" },
    { id: "old2", species: "Galvijas", route: "Leisti į raumenis", production: "Mėsa", duration: "10", unit: "days", source: "manual" },
    { id: "reg1", species: "Galvijas", route: "Į veną", production: "Pienas", duration: "48", unit: "hours", source: "registry" }
  ];
  applyDraft([
    { species: "Galvijas", route: "Leisti į raumenis", production: "Mėsa", duration: 14, unit: "days" },
    { species: "Galvijas", route: "Leisti į raumenis", production: "Pienas", duration: 3, unit: "days" }
  ], "Gemini", { replaceLocalDraft: true, replaceManualDraft: true, draftOrigin: "ai" });

  assert.equal(ledgerCtx.medicineCardRules.length, 3, "liko 1 registro + 2 naujos DI eilutės, senos rankinės pašalintos");
  assert.ok(!ledgerCtx.medicineCardRules.some((r) => r.id === "old1" || r.id === "old2"), "senos rankinės eilutės pašalintos");
  assert.ok(ledgerCtx.medicineCardRules.some((r) => r.id === "reg1"), "oficiali registro eilutė išliko");
  assert.ok(msgs.some((x) => x.type === "warn" && x.text.includes("buvo 10 par.") && x.text.includes("nauja 14 par.")), "pranešimas parodo skirtumą");
}

// 5. General '0 parų' without meat/milk split applies to both Mėsa and Pienas (never when prohibited)
{
  const localZero = api.parseLocalLeafletText("4.11. Išlauka\n0 parų.", { fileName: "vit.pdf" });
  assert.equal(localZero.withdrawalDraft.length, 2, "bendra 0 parų sukuria Mėsą ir Pieną");
  assert.deepEqual(Array.from(localZero.withdrawalDraft.map((r) => r.production)).sort(), ["Mėsa", "Pienas"]);
  assert.ok(localZero.withdrawalDraft.every((r) => r.duration === 0 && r.unit === "days"));

  const aiGenericZero = api.parseAiFullLeafletJson(JSON.stringify({
    routes: ["Leisti į raumenis"],
    rules: [{ species: "Galvijas", route: "", production: "Visa produkcija", duration: 0, unit: "days" }]
  }), { cattleOnly: false });
  assert.equal(aiGenericZero.withdrawalDraft.length, 2);
  assert.deepEqual(Array.from(aiGenericZero.withdrawalDraft.map((r) => r.production)).sort(), ["Mėsa", "Pienas"]);
  assert.ok(aiGenericZero.withdrawalDraft.every((r) => r.duration === 0 && r.route === "Leisti į raumenis"));
}

// 6. EU/ registration normalization with pack suffixes and ranges (e.g., NAXCEL EU/2/05/053/001-003)
{
  const updCode = fs.readFileSync(path.join(ROOT, "js", "upd-api-documents.js"), "utf8");
  const updCtx = vm.createContext({ console });
  vm.runInContext(updCode, updCtx);
  const reg = updCtx.vetEmaDocuments.reg;
  assert.equal(reg("EU/2/05/053/003"), "EU/2/05/053");
  assert.equal(reg("EU/2/05/053/001-003"), "EU/2/05/053");
  assert.equal(reg("EU/2/05/053/001–003"), "EU/2/05/053");
  assert.equal(reg("EU/2/05/053/001, EU/2/05/053/003"), "EU/2/05/053");
  assert.equal(reg("LT/2/07/1769/001-003"), "LT/2/07/1769");
  assert.equal(reg("netinkamas"), "");
}

console.log("PASS ai-replaces-local-draft");
