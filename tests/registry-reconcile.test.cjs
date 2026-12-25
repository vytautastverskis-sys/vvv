const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

const coreSrc = fs.readFileSync(path.join(ROOT, "js/app-core.js"), "utf8");
const cutIdx = coreSrc.indexOf("/* ---------- skirtukai ---------- */");
const reconcileSrc = fs.readFileSync(path.join(ROOT, "js/registry-reconcile.js"), "utf8");

const stubDoc = {
  readyState: "complete",
  getElementById: () => null,
  createElement: () => ({ appendChild() {} })
};
const ctx = vm.createContext({
  console,
  document: stubDoc,
  window: {},
  localStorage: { getItem: () => null }
});
vm.runInContext(coreSrc.slice(0, cutIdx), ctx);
vm.runInContext("globalThis.PHARMA_GROUP_MAP = PHARMA_GROUP_MAP; globalThis.RX_STATUS_MAP = RX_STATUS_MAP;", ctx);
vm.runInContext(reconcileSrc, ctx);
const api = ctx.vetRegistryReconcile;

const catalogRecords = [
  {
    id: "600001",
    code: "LT/2/02/1393/001",
    name: "Shotapen, injekcinė suspensija",
    status: "Registruotas",
    registrationDate: "2002-05-10",
    form: "Injekcinė suspensija",
    legal: "Receptinis veterinarinis vaistas",
    atcvet: "QJ01RA01",
    ingredients: "Benzilpenicilinas, dihidrostreptomicinas",
    packs: "100 ml, 250 ml",
    packQuantities: "100, 250"
  },
  {
    id: "600002",
    code: "LT/2/10/2001/001",
    name: "Enrotron 50 mg/ml, injekcinis tirpalas",
    status: "Registruotas",
    registrationDate: "2010-03-01",
    form: "Injekcinis tirpalas",
    legal: "Receptinis veterinarinis vaistas",
    atcvet: "QJ01MA90",
    ingredients: "Enrofloksacinas 50 mg/ml",
    packs: "100 ml"
  },
  {
    id: "600003",
    code: "LT/2/10/2002/001",
    name: "Enrotron 100 mg/ml, injekcinis tirpalas",
    status: "Registruotas",
    registrationDate: "2010-03-01",
    form: "Injekcinis tirpalas",
    legal: "Tik veterinarijos gydytojui",
    atcvet: "QJ01MA90",
    ingredients: "Enrofloksacinas 100 mg/ml",
    packs: "100 ml"
  },
  {
    id: "600004",
    code: "LT/2/05/1555/001",
    name: "Senavaistas, injekcinis tirpalas",
    status: "Registracija sustabdyta",
    registrationDate: "2005-01-15",
    form: "Injekcinis tirpalas",
    legal: "Receptinis veterinarinis vaistas",
    atcvet: "QM01AE03",
    ingredients: "Ketoprofenas 100 mg/ml",
    packs: "50 ml"
  }
];

// 1. Non-medicine separation: biocides/tools separated; medicine WITHOUT ATCvet remains a medicine!
{
  assert.equal(api.isNonMedicineCard({ name: "Virkon S", kind: "dezinfekcinis / biocidas" }), true);
  assert.equal(api.isNonMedicineCard({ name: "Pirštinės", kind: "priemonė" }), true);
  assert.equal(api.isNonMedicineCard({ name: "Naujas vaistas be kodo", kind: "receptinis", atcvet: "" }), false);
  assert.equal(api.isNonMedicineCard({ name: "Vakcina be kodo", kind: "vakcina" }), false);
}

// 2. Full reconciliation: no automatic mutation, exact ID/regNo match, ambiguous multi-strength, status alert, pack note
{
  const medsDb = {
    catalog: {
      c_ok: {
        name: "Shotapen 100 ml",
        kind: "antibiotikas",
        pharmaGroup: "antimikrobinis",
        rxStatus: "receptinis",
        atcvet: "QJ01RA01",
        registryId: "600001",
        regNumber: "LT/2/02/1393/001",
        registryStatus: "Registruotas",
        pack_size: 100,
        pack_unit: "ml",
        withdrawalRules: [{ id: "r1", species: "Galvijas", route: "i/m", production: "Mėsa", duration: 30, unit: "days" }]
      },
      c_amb: {
        name: "Enrotron inj. tirp. 100 ml",
        kind: "antibiotikas",
        pack_size: 100,
        pack_unit: "ml"
      },
      c_str: {
        name: "Enrotron 100 mg/ml 100 ml",
        kind: "receptinis",
        pack_size: 100,
        pack_unit: "ml"
      },
      c_susp: {
        name: "Senavaistas 250 ml",
        kind: "receptinis",
        regNumber: "LT/2/05/1555/001",
        pack_size: 250,
        pack_unit: "ml"
      },
      c_unm: {
        name: "Nežinomas naujas preparatas",
        kind: "receptinis"
      },
      c_bio: {
        name: "Dezinfekantas X",
        kind: "dezinfekcinis / biocidas"
      }
    },
    batches: { b1: { med_key: "c_ok", qty_left: 80 } }
  };

  const beforeSnap = JSON.stringify(medsDb);
  const rep = api.reconcileAllCards(medsDb, catalogRecords);
  assert.equal(JSON.stringify(medsDb), beforeSnap, "reconcileAllCards must never mutate user cards or batches");

  assert.equal(rep.summary.totalMedicines, 5);
  assert.equal(rep.summary.nonMedicineCount, 1);
  assert.equal(rep.nonMedicineRows[0].name, "Dezinfekantas X");
  assert.equal(rep.summary.okCount, 1);
  assert.equal(rep.summary.statusAlertCount, 1);
  assert.equal(rep.summary.ambiguousCount, 1);
  assert.equal(rep.summary.unmatchedCount, 1);

  // Suspended registration must sort first
  assert.equal(rep.medicineRows[0].medKey, "c_susp");
  assert.equal(rep.medicineRows[0].statusAlert, true);
  assert.equal(rep.medicineRows[0].matchType, "exact");
  assert.ok(rep.medicineRows[0].notes.some(n => n.includes("250 ml")), "Should note pack size not listed in registry");

  // Multi-strength without strength token must stay ambiguous (never blind auto-link)
  const ambRow = rep.medicineRows.find(r => r.medKey === "c_amb");
  assert.equal(ambRow.matchType, "ambiguous");
  assert.equal(ambRow.candidates.length, 2);

  // With explicit 100 mg/ml strength token, narrows to proposed (100 mg/ml) and flags rxStatus & ATCvet diffs
  const strRow = rep.medicineRows.find(r => r.medKey === "c_str");
  assert.equal(strRow.matchType, "proposed");
  assert.equal(strRow.matchedRow.id, "600003");
  assert.ok(strRow.diffs.some(d => d.field === "atcvet" && d.official === "QJ01MA90"));
  assert.ok(strRow.diffs.some(d => d.field === "rxStatus"));

  // Explicit doctor-confirmed apply updates classification & registry ID without touching withdrawalRules or pack_size
  const cardCopy = JSON.parse(JSON.stringify(medsDb.catalog.c_str));
  cardCopy.withdrawalRules = [{ id: "keep", duration: 14, unit: "days" }];
  api.applyReconciledRowToCard(cardCopy, strRow.matchedRow);
  assert.equal(cardCopy.registryId, "600003");
  assert.equal(cardCopy.regNumber, "LT/2/10/2002/001");
  assert.equal(cardCopy.atcvet, "QJ01MA90");
  assert.equal(cardCopy.rxStatus, "tik_vet");
  assert.equal(cardCopy.pharmaGroup, "antimikrobinis");
  assert.equal(cardCopy.kind, "antibiotikas");
  assert.equal(cardCopy.pack_size, 100);
  assert.equal(cardCopy.withdrawalRules.length, 1);
  assert.equal(cardCopy.withdrawalRules[0].id, "keep");
}

// 3. HTML/JS static wiring checks
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="registry-reconcile-btn"'));
  assert.ok(html.includes('id="registry-reconcile-only-diffs"'));
  assert.ok(html.includes('id="registry-reconcile-summary"'));
  assert.ok(html.includes('id="registry-reconcile-results"'));
  const idxCat = html.indexOf("js/registry-catalog.js");
  const idxRec = html.indexOf("js/registry-reconcile.js");
  assert.ok(idxCat > 0 && idxRec > idxCat, "registry-reconcile.js must load after registry-catalog.js");
}

console.log("PASS: bulk VMVT registry reconciliation matches safely by ID/regNo/strength, flags suspended registrations & diffs, separates non-medicines by category, never auto-mutates, and applies only on confirmation.");
