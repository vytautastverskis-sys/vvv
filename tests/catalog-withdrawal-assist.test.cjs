const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const code = fs.readFileSync(path.join(ROOT, "js/catalog-withdrawal-assist.js"), "utf8");
const ctx = vm.createContext({ console });
vm.runInContext(code, ctx);
const api = ctx.vetCatalogWithdrawalAssist;

// 1. Clear Lithuanian meat (days) and milk (hours)
{
  const draft = api.buildCatalogWithdrawalDraft({
    id: "600000096472",
    species: "Kiaulė, Galvijas",
    routes: "Į raumenis, po oda",
    withdrawalText: "Galvijams: mėsa ir subproduktai – 28 paros. Pienas – 96 val."
  });
  assert.equal(draft.length, 2);
  const milk = draft.find(r => r.production === "Pienas");
  const meat = draft.find(r => r.production === "Mėsa");
  assert.equal(milk.species, "Galvijas", "Cattle should be prioritized as primary species");
  assert.equal(milk.route, "Į raumenis");
  assert.equal(milk.duration, 96);
  assert.equal(milk.unit, "hours");
  assert.equal(meat.duration, 28);
  assert.equal(meat.unit, "days");
}

// 2. Prohibition on milk must NEVER become 0
{
  const draft = api.buildCatalogWithdrawalDraft({
    id: "600000000002",
    species: "Galvijas",
    routes: "Po oda",
    withdrawalText: "Mėsa: 14 d. Draudžiama naudoti melžiamoms karvėms, kurių pienas skirtas žmonių maistui."
  });
  const milk = draft.find(r => r.production === "Pienas");
  const meat = draft.find(r => r.production === "Mėsa");
  assert.equal(meat.duration, 14);
  assert.equal(milk.duration, null, "Prohibited milk must remain null, never 0");
  assert.match(milk.registryNote, /draudim/i);
}

// 3. Explicit zero withdrawal is preserved as 0
{
  const draft = api.buildCatalogWithdrawalDraft({
    id: "600000000003",
    species: "Galvijas",
    routes: "Į veną",
    withdrawalText: "Mėsa ir subproduktai: 0 parų. Pienas: 0 val."
  });
  assert.equal(draft.find(r => r.production === "Mėsa").duration, 0);
  assert.equal(draft.find(r => r.production === "Pienas").duration, 0);
}

// 4. Unclear text stays unknown (null), never guessed as 0
{
  const draft = api.buildCatalogWithdrawalDraft({
    id: "600000000004",
    species: "Galvijas",
    routes: "Į raumenis",
    withdrawalText: "Žiūrėti pakuotės lapelį."
  });
  assert.equal(draft.length, 1);
  assert.equal(draft[0].duration, null);
}

// 5. HTML & medicine-ledgers wiring check
const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
assert.ok(html.includes('id="med-card-catalog-assist"'));
assert.ok(html.includes('src="js/catalog-withdrawal-assist.js"'));

console.log("PASS: catalog withdrawal pre-fill parses days/hours/0, keeps prohibitions and unclear text as null, prioritizes cattle, and wires cleanly into vetas3.html.");
