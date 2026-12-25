const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

// Load classification helpers from js/app-core.js (slice up to DOM wiring)
const coreSrc = fs.readFileSync(path.join(ROOT, "js/app-core.js"), "utf8");
const cutIdx = coreSrc.indexOf("/* ---------- skirtukai ---------- */");
assert.ok(cutIdx > 0);
const stubDoc = {
  getElementById: () => null,
  createElement: () => ({ appendChild() {} })
};
const ctx = vm.createContext({ console, document: stubDoc, window: {}, localStorage: { getItem: () => null } });
vm.runInContext(coreSrc.slice(0, cutIdx), ctx);

// 1. Legacy kind derivation separates purpose from legal status
{
  const ab = ctx.deriveClassification("antibiotikas", {});
  assert.equal(ab.pharmaGroup, "antimikrobinis");
  assert.equal(ab.rxStatus, "receptinis");

  const vax = ctx.deriveClassification("vakcina", {});
  assert.equal(vax.pharmaGroup, "vakcina");
  assert.equal(vax.rxStatus, "receptinis");

  const paraOtc = ctx.deriveClassification("antiparazitinis (nereceptinis)", {});
  assert.equal(paraOtc.pharmaGroup, "antiparazitinis");
  assert.equal(paraOtc.rxStatus, "nereceptinis");

  const vetOnly = ctx.deriveClassification("antibiotikas", { leafletData: { vet_only: true, atcvet: "QJ01CE09" } });
  assert.equal(vetOnly.pharmaGroup, "antimikrobinis");
  assert.equal(vetOnly.rxStatus, "tik_vet");
  assert.equal(vetOnly.atcvet, "QJ01CE09");

  const narc = ctx.deriveClassification("narkotinis", {});
  assert.equal(narc.rxStatus, "narkotinis");
}

// 2. Reverse sync preserves all 6 existing filter pills
{
  assert.equal(ctx.syncLegacyKindFromClassification("antimikrobinis", "tik_vet", "receptinis"), "antibiotikas");
  assert.equal(ctx.syncLegacyKindFromClassification("antiparazitinis", "nereceptinis", "antiparazitinis (receptinis)"), "antiparazitinis (nereceptinis)");
  assert.equal(ctx.syncLegacyKindFromClassification("antiparazitinis", "receptinis", ""), "antiparazitinis (receptinis)");
  assert.equal(ctx.syncLegacyKindFromClassification("anestetikas_sedatyvas", "narkotinis", "receptinis"), "narkotinis");
  assert.equal(ctx.syncLegacyKindFromClassification("nvnu_analgetikas", "receptinis", ""), "receptinis");
  assert.equal(ctx.matchGroup("antibiotikas", "rx"), true);
  assert.equal(ctx.matchGroup("antiparazitinis (nereceptinis)", "otc"), true);
  assert.equal(ctx.matchGroup("narkotinis", "narc"), true);
  assert.equal(vm.runInContext("GROUPS.length", ctx), 6);
}

// 3. Antimicrobial ATCvet detection
{
  assert.equal(ctx.isAntimicrobialAtcvet("QJ01CE09"), true);
  assert.equal(ctx.isAntimicrobialAtcvet("QJ51RV01"), true);
  assert.equal(ctx.isAntimicrobialAtcvet("QA07AA10"), true);
  assert.equal(ctx.isAntimicrobialAtcvet("QM01AE01"), false); // NSAID
  assert.equal(ctx.isAntimicrobialAtcvet("QI02AD01"), false); // Vaccine
}

// 4. Annual antimicrobial report catches legacy antibiotikas, explicit pharmaGroup=antimikrobinis, AND receptinis with antimicrobial ATCvet (excludes NSAID)
{
  const store = {
    vet_vaistai_v1: JSON.stringify({
      catalog: {
        m1: { name: "Penstrep", kind: "antibiotikas" },
        m2: { name: "Mastito švirkštas", kind: "receptinis", atcvet: "QJ51RV01" },
        m3: { name: "Naujas AB", kind: "receptinis", pharmaGroup: "antimikrobinis", rxStatus: "tik_vet" },
        m4: { name: "Ketoprofenas", kind: "receptinis", pharmaGroup: "nvnu_analgetikas", atcvet: "QM01AE03" }
      },
      batches: {
        b1: { id: "b1", med_key: "m1", name: "Penstrep", kind: "antibiotikas", unit: "ml", owner: "vet" },
        b2: { id: "b2", med_key: "m2", name: "Mastito švirkštas", kind: "receptinis", unit: "vnt", owner: "vet" },
        b3: { id: "b3", med_key: "m3", name: "Naujas AB", kind: "receptinis", unit: "ml", owner: "vet" },
        b4: { id: "b4", med_key: "m4", name: "Ketoprofenas", kind: "receptinis", unit: "ml", owner: "vet" }
      },
      movements: [
        { id: "mv1", type: "užpajamavimas", received_at: "2026-05-01", batch: "b1", name: "Penstrep", kind: "antibiotikas", qty: 100, unit: "ml", owner: "vet" },
        { id: "mv2", type: "užpajamavimas", received_at: "2026-05-02", batch: "b2", name: "Mastito švirkštas", kind: "receptinis", qty: 24, unit: "vnt", owner: "vet" },
        { id: "mv3", type: "užpajamavimas", received_at: "2026-05-03", batch: "b3", name: "Naujas AB", kind: "receptinis", qty: 50, unit: "ml", owner: "vet" },
        { id: "mv4", type: "užpajamavimas", received_at: "2026-05-04", batch: "b4", name: "Ketoprofenas", kind: "receptinis", qty: 100, unit: "ml", owner: "vet" }
      ]
    }),
    vet_gydymai_v1: JSON.stringify({ treatments: [] }),
    vet_gyvuliai_v1: JSON.stringify({ farms: {}, animals: {} })
  };

  const arCtx = vm.createContext({
    console,
    window: {},
    document: { getElementById: () => null, addEventListener: () => {} },
    localStorage: { getItem: k => store[k] || null },
    isAntimicrobialAtcvet: ctx.isAntimicrobialAtcvet
  });
  const arSrc = fs.readFileSync(path.join(ROOT, "js/annual-report.js"), "utf8");
  vm.runInContext(arSrc, arCtx);
  const rep = arCtx.window.vetBuildAnnualAntimicrobialReport(2026);
  const names = Array.from(rep.rows, r => r.name).sort();
  assert.deepEqual(names, ["Mastito švirkštas", "Naujas AB", "Penstrep"]);
  const m2Row = rep.rows.find(r => r.name === "Mastito švirkštas");
  assert.equal(m2Row.atcvet, "QJ51RV01");
}

// 5. ATCvet -> pharmaGroup and VMVT legal text -> rxStatus mappers
{
  assert.equal(ctx.pharmaGroupFromAtcvet("QJ01CE09"), "antimikrobinis");
  assert.equal(ctx.pharmaGroupFromAtcvet("QJ51RV01"), "antimikrobinis");
  assert.equal(ctx.pharmaGroupFromAtcvet("QI02AD01"), "vakcina");
  assert.equal(ctx.pharmaGroupFromAtcvet("QP54AA01"), "antiparazitinis");
  assert.equal(ctx.pharmaGroupFromAtcvet("QG03GA01"), "hormoninis");
  assert.equal(ctx.pharmaGroupFromAtcvet("QM01AE03"), "nvnu_analgetikas");
  assert.equal(ctx.pharmaGroupFromAtcvet("QN01AX03"), "anestetikas_sedatyvas");
  assert.equal(ctx.pharmaGroupFromAtcvet("QA11HA03"), "vitaminai_mineralai");
  assert.equal(ctx.rxStatusFromLegalText("Receptinis veterinarinis vaistas"), "receptinis");
  assert.equal(ctx.rxStatusFromLegalText("Nereceptinis veterinarinis vaistas"), "nereceptinis");
  assert.equal(ctx.rxStatusFromLegalText("Tik veterinarijos gydytojui"), "tik_vet");
  assert.equal(ctx.rxStatusFromLegalText("Narkotinis vaistas"), "narkotinis");
  const fromAtc = ctx.deriveClassification("receptinis", { atcvet: "QM01AE03" });
  assert.equal(fromAtc.pharmaGroup, "nvnu_analgetikas");
}

// 6. HTML wiring check
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="med-card-pharma-group"'));
  assert.ok(html.includes('id="med-card-rx-status"'));
  assert.ok(html.includes('id="med-card-atcvet"'));
  assert.ok(html.includes('id="med-card-fetch-catalog-class"'));
  assert.ok(html.includes('id="med-card-catalog-class-box"'));
}

console.log("PASS: separated drug classification (pharmaGroup, rxStatus, ATCvet) preserves 6 filter pills, maps ATCvet & VMVT legal status, syncs legacy kinds, and feeds annual antimicrobial report.");
