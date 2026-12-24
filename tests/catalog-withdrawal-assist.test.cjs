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

// 5. Empty withdrawalText still fills species & route with null duration (never 0)
{
  const draft = api.buildCatalogWithdrawalDraft({
    id: "600000000005",
    species: "Galvijas",
    routes: "Į raumenis",
    withdrawalText: ""
  });
  assert.equal(draft.length, 1);
  assert.equal(draft[0].species, "Galvijas");
  assert.equal(draft[0].route, "Į raumenis");
  assert.equal(draft[0].duration, null);
}

// 6. Multi-species withdrawal text prioritizes cattle segment over pig
{
  const draft = api.buildCatalogWithdrawalDraft({
    id: "600000000006",
    species: "Kiaulė, Galvijas",
    routes: "Į raumenis",
    withdrawalText: "Kiaulėms: mėsa 14 parų. Galvijams: mėsa 28 paros, pienas 4 paros."
  });
  const meat = draft.find(r => r.production === "Mėsa");
  const milk = draft.find(r => r.production === "Pienas");
  assert.equal(meat.duration, 28);
  assert.equal(milk.duration, 4);
}

// 7. Attached openData preparationDescription works even without IndexedDB catalog
{
  const row = api.rowFromPreparationDescription({
    name: "Shotapen 100 ml",
    preparationDescription: {
      record: {
        id: "600000096472",
        name: "SHOTAPEN",
        code: "LT/2/02/1393/001",
        openData: {
          raw: {
            gyvunu_rusys: "Galvijas",
            naudojimo_budas: "Į raumenis",
            islauka: "Galvijams: mėsa 49 dienos, pienas 5 dienos."
          }
        }
      }
    }
  });
  assert.ok(row);
  const draft = api.buildCatalogWithdrawalDraft(row);
  assert.equal(draft.find(r => r.production === "Mėsa").duration, 49);
  assert.equal(draft.find(r => r.production === "Pienas").duration, 5);
}

// 8. Attached structured VMVT routes record keeps prohibited (999) as null
{
  const row = api.rowFromPreparationDescription({
    name: "TestMed",
    preparationDescription: {
      record: {
        id: "600000000009",
        name: "TESTMED",
        code: "LT/2/00/0001/001",
        routes: [{
          name: "Į raumenis",
          species: [{
            name: "Galvijas",
            withdrawalPeriod: [
              { tissue: { name: "Mėsa ir subproduktai" }, num: 21, name: "paros" },
              { tissue: { name: "Pienas" }, num: 999, name: "paros" }
            ]
          }]
        }]
      }
    }
  });
  assert.ok(row);
  const draft = api.buildCatalogWithdrawalDraft(row);
  assert.equal(draft.length, 2);
  assert.equal(draft.find(r => r.production === "Mėsa ir subproduktai").duration, 21);
  assert.equal(draft.find(r => r.production === "Pienas").duration, null);
}

// 9. Smart candidate query extraction strips generic prefixes and dosage units
{
  const qs = Array.from(api.buildCandidateQueries("Vet. vaistas Shotapen 100 ml inj."));
  assert.ok(qs.includes("Shotapen"), "Should extract brand word ignoring 'Vet.', 'vaistas', '100 ml', 'inj.'");
}

// 10. Clean VMVT search term & direct/search URL builder
{
  assert.equal(api.cleanSearchTermForVmvt("*MULTIVIT-MINERAL, inj. tirp. 250 ml"), "MULTIVIT-MINERAL");
  const direct = api.buildVmvtUrl({ name: "Shotapen" }, { id: "600000096472" });
  assert.equal(direct.direct, true);
  assert.equal(direct.url, "https://vetvaistai.vmvt.lt/vaistas/600000096472");
  const search = api.buildVmvtUrl({ name: "*MULTIVIT-MINERAL, inj. tirp. 250 ml" }, null);
  assert.equal(search.direct, false);
  assert.equal(search.searchTerm, "MULTIVIT-MINERAL");
  assert.ok(search.url.includes("vetvaistai.vmvt.lt"));
}

// 11. AI JSON parser protects prohibitions as null, preserves explicit 0, and filters cattle-only
{
  const rawAi = '```json\n{"rules":[{"species":"Galvijai","route":"Leisti į raumenis","production":"Mėsa","duration":28,"unit":"days","prohibited":false,"note":""},{"species":"Galvijai","route":"Leisti į raumenis","production":"Pienas","duration":0,"unit":"hours","prohibited":true,"note":"Draudžiama melžiamoms karvėms"},{"species":"Galvijas","route":"Leisti po oda","production":"Pienas","duration":0,"unit":"days","prohibited":false,"note":"0 parų"},{"species":"Kiaulė","route":"Leisti į raumenis","production":"Mėsa","duration":14,"unit":"days","prohibited":false,"note":""}]}\n```';
  const cattleOnly = Array.from(api.parseAiWithdrawalJson(rawAi, { cattleOnly: true }));
  assert.equal(cattleOnly.length, 3);
  assert.equal(cattleOnly[0].species, "Galvijas");
  assert.equal(cattleOnly[0].duration, 28);
  assert.equal(cattleOnly[1].duration, null, "Prohibited milk must NEVER become 0 even if AI returned 0");
  assert.equal(cattleOnly[2].duration, 0, "Explicit non-prohibited 0 must remain 0");
  const all = Array.from(api.parseAiWithdrawalJson(rawAi, { cattleOnly: false }));
  assert.equal(all.length, 4);
}

// 12. HTML & cache-busting wiring check
const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
assert.ok(html.includes('id="med-card-catalog-assist"'));
assert.match(html, /src="js\/catalog-withdrawal-assist\.js\?v=[^"]+"/);
assert.match(html, /src="js\/medicine-ledgers\.js\?v=[^"]+"/);

console.log("PASS: catalog withdrawal pre-fill parses days/hours/0, handles multi-species and empty text safely, reads attached descriptions, builds VMVT links, parses AI PDF JSON safely, and wires cache-busted scripts into vetas3.html.");
