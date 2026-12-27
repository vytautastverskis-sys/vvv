const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function loadAnnualReportModule(store = {}) {
  const coreSrc = fs.readFileSync(path.join(ROOT, "js/app-core.js"), "utf8");
  const cutIdx = coreSrc.indexOf("/* ---------- skirtukai ---------- */");
  assert.ok(cutIdx > 0, "Expected skirtukai marker in app-core.js");

  const stubDoc = {
    readyState: "complete",
    getElementById: () => null,
    addEventListener: () => {},
    createElement: () => ({ appendChild() {}, style: {} })
  };

  const ctx = vm.createContext({
    console,
    TextEncoder,
    Uint8Array,
    Uint32Array,
    DataView,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    JSON,
    window: {},
    document: stubDoc,
    localStorage: { getItem: (k) => (k in store ? store[k] : null) }
  });

  vm.runInContext(coreSrc.slice(0, cutIdx), ctx);
  const arSrc = fs.readFileSync(path.join(ROOT, "js/annual-report.js"), "utf8");
  vm.runInContext(arSrc, ctx);
  return ctx.window;
}

// 1. Species, category, and development stage classification (B1-457 48.1, 48.2, 48.3)
{
  const win = loadAnnualReportModule();
  const c = win.vetClassifyAnimalForB1457;

  // 48.1 Cattle: under 1 year vs dairy vs beef vs unspecified (never silently guesses dairy/beef)
  assert.equal(c({ species: "Galvijas", ageMonths: 6 }).code, "cattle_under_1y");
  assert.equal(c({ species: "Veršelis" }).code, "cattle_under_1y");
  assert.equal(c({ species: "Galvijas", ageText: "10 mėn." }).code, "cattle_under_1y");
  assert.equal(c({ species: "Pieninė karvė", ageMonths: 36 }).code, "cattle_dairy");
  assert.equal(c({ species: "Mėsinis galvijas", ageMonths: 24 }).code, "cattle_beef");
  const unspecCattle = c({ species: "Galvijas", ageMonths: 30 });
  assert.equal(unspecCattle.code, "cattle_unspecified");
  assert.equal(unspecCattle.needsCategoryClarification, true);

  // 48.1 Pigs, chickens, turkeys
  assert.equal(c({ species: "Penima kiaulė" }).code, "pigs_fattening");
  assert.equal(c({ species: "Kiaulė" }).needsCategoryClarification, true);
  assert.equal(c({ species: "Broileriai" }).code, "chickens_broilers");
  assert.equal(c({ species: "Vištos dedeklės" }).code, "chickens_layers");
  assert.equal(c({ species: "Mėsiniai kalakutai" }).code, "turkeys_fattening");

  // 48.2 (Mandatory 2026-2028, report due 2027-02-01)
  for (const [species, expected] of [
    ["Antis", "poultry_ducks_geese"],
    ["Žąsys", "poultry_ducks_geese"],
    ["Avis", "sheep"],
    ["Ožka", "goats"],
    ["Vaivorykštinis upėtakis", "finfish"],
    ["Arklys", "equines"],
    ["Triušis", "rabbits_food"]
  ]) {
    const res = c({ species });
    assert.equal(res.code, expected, `Expected ${species} -> ${expected}`);
    assert.equal(res.stageGroup, "48.2");
  }

  // 48.3 (Mandatory from 2029)
  assert.equal(c({ species: "Šuo" }).stageGroup, "48.3");
  assert.equal(c({ species: "Katė" }).stageGroup, "48.3");
  assert.equal(c({ species: "Audinė" }).stageGroup, "48.3");
}

// 2. B1-457 Annex 6 grouping: separate rows by product, package size, species/category/stage, unit, warehouse;
//    prescribed (col 3) vs used (col 4, incl. continued-treatment handover); col 6 full substance name;
//    2026 includes 48.2 species and defers 48.3 species unless explicitly toggled.
{
  const store = {
    vet_doctor_name: "Dr. Jonas Vet",
    vet_vaistai_v1: JSON.stringify({
      catalog: {
        syn: {
          name: "Synulox RTU",
          kind: "receptinis",
          atcvet: "QJ01CR02",
          regNumber: "LT/2/99/0999/001",
          leafletData: {
            official_name: "Synulox RTU injekcinė suspensija",
            reg_number: "LT/2/99/0999/001",
            active_substances: [
              { name: "amoksicilino trihidratas", strength: "140 mg/ml" },
              { name: "kalio klavulanatas", strength: "35 mg/ml" }
            ]
          }
        },
        oxytet: {
          name: "Oksitetraciklinas 20%",
          kind: "antibiotikas",
          pack_size: 100,
          pack_unit: "ml",
          atcvet: "QJ01AA06",
          activeSubstanceFull: "oksitetraciklino dihidratas"
        },
        nsaid: {
          name: "Ketoprofenas",
          kind: "receptinis",
          pharmaGroup: "nvnu_analgetikas",
          atcvet: "QM01AE03"
        }
      },
      batches: {
        b_syn_100: { id: "b_syn_100", med_key: "syn", name: "Synulox RTU", kind: "receptinis", unit: "ml", pack_size: 100, pack_unit: "ml", owner: "vet" },
        b_syn_250: { id: "b_syn_250", med_key: "syn", name: "Synulox RTU", kind: "receptinis", unit: "ml", pack_size: 250, pack_unit: "ml", owner: "vet" },
        b_oxy_farm: { id: "b_oxy_farm", med_key: "oxytet", name: "Oksitetraciklinas 20%", kind: "antibiotikas", unit: "ml", pack_size: 100, pack_unit: "ml", owner: "farm1" },
        b_nsaid: { id: "b_nsaid", med_key: "nsaid", name: "Ketoprofenas", kind: "receptinis", unit: "ml", pack_size: 100, pack_unit: "ml", owner: "vet" }
      },
      movements: [
        { id: "mv1", type: "užpajamavimas", received_at: "2026-02-10", batch: "b_syn_100", name: "Synulox RTU", kind: "receptinis", qty: 200, unit: "ml", owner: "vet" },
        { id: "mv2", type: "užpajamavimas", received_at: "2026-03-10", batch: "b_syn_250", name: "Synulox RTU", kind: "receptinis", qty: 250, unit: "ml", owner: "vet" }
      ]
    }),
    vet_gyvuliai_v1: JSON.stringify({
      farms: { farm1: { holder: "Ūkis Alfa" } },
      animals: {
        a1: { farm_id: "farm1", number: "LT1001", species: "Galvijas", birth_date: "2026-01-10" }, // 4 mėn. gydymo dieną -> < 1 m.
        a2: { farm_id: "farm1", number: "LT1002", species: "Pieninė karvė", birth_date: "2022-05-01" }, // pieniniai
        a3: { farm_id: "farm1", number: "LT2001", species: "Avis", birth_date: "2024-03-01" }, // 48.2 avys
        a4: { farm_id: "farm1", number: "LT3001", species: "Šuo", birth_date: "2023-01-01" } // 48.3 nuo 2029
      }
    }),
    vet_gydymai_v1: JSON.stringify({
      treatments: [
        // Veršelis (< 1 m.), 100 ml pakuotė, 15 ml sunaudota + 10 ml tęstiniam gydymui (abi sumuojasi į 4 st. „sunaudotas“)
        {
          date: "2026-05-15",
          farm_id: "farm1",
          animal_num: "LT1001",
          meds: [
            { batchId: "b_syn_100", qty: 15, unit: "ml" },
            { batchId: "b_syn_100", qty: 10, unit: "ml", handoverToKeeper: true },
            { batchId: "b_nsaid", qty: 12, unit: "ml" }
          ]
        },
        // Pieninė karvė, 250 ml pakuotė (turi būti ATSKIRA eilutė ir pagal pakuotę, ir pagal kategoriją)
        {
          date: "2026-06-01",
          farm_id: "farm1",
          animal_num: "LT1002",
          meds: [{ batchId: "b_syn_250", qty: 40, unit: "ml" }]
        },
        // Avis (48.2 p., privaloma 2026 m. ataskaitai iki 2027-02-01), 100 ml pakuotė
        {
          date: "2026-07-02",
          farm_id: "farm1",
          animal_num: "LT2001",
          meds: [
            { batchId: "b_syn_100", qty: 8, unit: "ml" },
            { batchId: "b_syn_100", qty: 12, unit: "ml", usageType: "receptas" } // paskirta receptu -> 3 st.
          ]
        },
        // Šuo (48.3 p., privaloma tik nuo 2029 m.)
        {
          date: "2026-08-01",
          farm_id: "farm1",
          animal_num: "LT3001",
          meds: [{ batchId: "b_syn_100", qty: 2, unit: "ml" }]
        },
        // Ūkio sandėlio sunaudojimas (turi būti atskiras nuo veterinaro sandėlio)
        {
          date: "2026-09-01",
          farm_id: "farm1",
          animal_num: "LT2001",
          meds: [{ batchId: "b_oxy_farm", qty: 20, unit: "ml" }]
        }
      ]
    })
  };

  const win = loadAnnualReportModule(store);

  // Vet warehouse scope only
  const repVet = win.vetBuildAnnualAntimicrobialReport(2026, { ownerScope: "vet" });
  assert.equal(repVet.deadline, "2027-02-01");
  assert.equal(repVet.submitEmail, "vaistuataskaitos@vmvt.lt");

  // Expected 3 Annex 6 rows for vet warehouse in 2026: calf (100 ml), dairy cow (250 ml), sheep (100 ml).
  // Dog (48.3) is deferred; farm warehouse oxytet is excluded by scope; NSAID is excluded.
  assert.equal(repVet.annex6Rows.length, 3);
  assert.equal(repVet.deferredSpeciesRows.length, 1);
  assert.equal(repVet.deferredSpeciesRows[0].animalGroupCode, "dogs");

  const calfRow = repVet.annex6Rows.find(r => r.animalGroupCode === "cattle_under_1y");
  assert.ok(calfRow);
  assert.equal(calfRow.col1NameOrReg, "Synulox RTU injekcinė suspensija (LT/2/99/0999/001)");
  assert.equal(calfRow.col2PackSize, "100 ml");
  assert.equal(calfRow.prescribed, 0);
  assert.equal(calfRow.used, 25); // 15 + 10 handover
  assert.equal(calfRow.usedHandover, 10);
  assert.equal(calfRow.col6ActiveSubstance, "amoksicilino trihidratas; kalio klavulanatas");

  const dairyRow = repVet.annex6Rows.find(r => r.animalGroupCode === "cattle_dairy");
  assert.ok(dairyRow);
  assert.equal(dairyRow.col2PackSize, "250 ml");
  assert.equal(dairyRow.used, 40);

  const sheepRow = repVet.annex6Rows.find(r => r.animalGroupCode === "sheep");
  assert.ok(sheepRow);
  assert.equal(sheepRow.col2PackSize, "100 ml");
  assert.equal(sheepRow.prescribed, 12);
  assert.equal(sheepRow.col3Prescribed, "12 ml");
  assert.equal(sheepRow.used, 8);
  assert.equal(sheepRow.col4Used, "8 ml");

  // Including future (2029+) species adds the dog row
  const repWithFuture = win.vetBuildAnnualAntimicrobialReport(2026, { ownerScope: "vet", includeFutureSpecies: true });
  assert.equal(repWithFuture.annex6Rows.length, 4);
  assert.ok(repWithFuture.annex6Rows.some(r => r.animalGroupCode === "dogs" && r.used === 2));

  // Farm scope sees only farm1 oxytetracycline
  const repFarm = win.vetBuildAnnualAntimicrobialReport(2026, { ownerScope: "farm1" });
  assert.equal(repFarm.annex6Rows.length, 1);
  assert.equal(repFarm.annex6Rows[0].name, "Oksitetraciklinas 20%");
  assert.equal(repFarm.annex6Rows[0].col6ActiveSubstance, "oksitetraciklino dihidratas");

  // 3. Offline .xlsx binary generation (ZIP signature + valid OOXML entries)
  const xlsxBytes = win.vetBuildAnnualReportXlsx(repVet);
  assert.ok(xlsxBytes instanceof Uint8Array);
  assert.equal(xlsxBytes[0], 0x50); // 'P'
  assert.equal(xlsxBytes[1], 0x4b); // 'K'
  assert.equal(xlsxBytes[2], 0x03);
  assert.equal(xlsxBytes[3], 0x04);
  const rawText = Buffer.from(xlsxBytes).toString("utf8");
  assert.ok(rawText.includes("6_priedas_ataskaita"));
  assert.ok(rawText.includes("Diagnostika_isigijimai"));
  assert.ok(rawText.includes("amoksicilino trihidratas; kalio klavulanatas"));
  assert.ok(rawText.includes("Galvijai – jaunesni nei 1 metų"));
  assert.ok(rawText.includes("vaistuataskaitos@vmvt.lt"));
}

// 4. HTML wiring check
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="ar-xlsx"'));
  assert.ok(html.includes('id="ar-scope"'));
  assert.ok(html.includes('id="ar-include-future"'));
  assert.ok(html.includes("vaistuataskaitos@vmvt.lt"));
}

console.log("PASS: B1-457 Annex 6 annual antimicrobial report grouping, 48.1-48.3 species/stage logic, prescribed vs used split, scope filtering, and offline .xlsx generation.");
