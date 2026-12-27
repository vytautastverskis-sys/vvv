const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const narcCode = fs.readFileSync(path.join(ROOT, "js/narcotics.js"), "utf8");

function makeNode(tag, text) {
  return {
    tag,
    textContent: text || "",
    innerHTML: "",
    value: "",
    children: [],
    style: {},
    classList: { add() {}, remove() {}, toggle() {} },
    appendChild(child) { this.children.push(child); return child; }
  };
}

function loadNarcoticsTestContext(overrides = {}) {
  const nodes = {};
  const $ = (id) => nodes[id] ?? (nodes[id] = makeNode("div"));
  let printed = 0;
  const alerts = [];

  const ctx = vm.createContext({
    el: makeNode,
    $,
    alert: (s) => alerts.push(s),
    fmtQ: (q) => String(Number((+q).toFixed(3))),
    num: (v) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0; },
    todayStr: () => "2027-01-10",
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    JSON,
    loadM: () => ({ batches: {}, catalog: {}, movements: [] }),
    loadN: () => ({ pending: [], rejected: [], corrections: [], dismissedAlerts: [], withdrawals: [] }),
    loadA: () => ({ farms: {} }),
    loadSuppliers: () => [],
    loadProviderProfile: () => ({
      providerName: "MB Vetklinika",
      providerCode: "305551111",
      providerPhone: "+37060012345"
    }),
    localStorage: { getItem: (k) => (k === "vet_doctor_name" ? "Dr. Vytas" : "") },
    VETSTORE: "vet_doctor_name",
    STORE_N: "vet_narkotiniai_v1",
    persist: () => {},
    key: (v) => String(v || "").toLowerCase(),
    esc: (v) => String(v ?? ""),
    window: { print: () => printed++ },
    ...overrides
  });

  const remSlice = narcCode.slice(narcCode.indexOf("function checkNarcAutoReminders("), narcCode.indexOf("// Keep different accounting units"));
  const idSlice = narcCode.slice(narcCode.indexOf("function narcAccountingIdentity("), narcCode.indexOf("function getNarcEntries("));
  const repSlice = narcCode.slice(narcCode.indexOf("function buildNarcReport()"), narcCode.indexOf("syncFarmSelectors();", narcCode.indexOf("function buildNarcReport()")));

  vm.runInContext("let narcReportState=null, narcMigrationWarning='';\n" + remSlice + "\n" + idSlice + "\n" + repSlice, ctx);
  return { ctx, nodes, $, getPrinted: () => printed, alerts };
}

// 1. V-854 p. 17 deadline calculation (15th of the month after quarter end)
{
  const { ctx } = loadNarcoticsTestContext();
  assert.equal(ctx.narcQuarterDeadline("2026-03"), "2026-04-15");
  assert.equal(ctx.narcQuarterDeadline("2026-06"), "2026-07-15");
  assert.equal(ctx.narcQuarterDeadline("2026-09"), "2026-10-15");
  assert.equal(ctx.narcQuarterDeadline("2026-12"), "2027-01-15");
}

// 2. V-1099 Annex 1 header info: VET mark, strength, form, and manual ml->dozuotė reminder
{
  const { ctx } = loadNarcoticsTestContext();
  const vetHdr = ctx.narcSheetHeaderInfo({
    name: "Ketamidor 100 mg/ml",
    strength: "100 mg/ml",
    form: "Injekcinis tirpalas",
    unit: "ml",
    origin: "VET"
  });
  assert.equal(vetHdr.isVet, true);
  assert.equal(vetHdr.vetBadge, "VET");
  assert.match(vetHdr.summaryText, /Žyma: VET/);
  assert.match(vetHdr.summaryText, /Stiprumas: 100 mg\/ml/);
  assert.match(vetHdr.summaryText, /Forma: Injekcinis tirpalas/);
  assert.match(vetHdr.dosageNote, /dozuot/);

  const unknownHdr = ctx.narcSheetHeaderInfo({ name: "Ketaminas", unit: "ml", origin: "" });
  assert.equal(unknownHdr.isVet, false);
  assert.match(unknownHdr.vetBadge, /Kilmė nepatvirtinta/);
}

// 3. Supplier channel classifier (pharmacies vs wholesalers for V-1099 Annex 2 cols 3 & 4)
{
  const { ctx } = loadNarcoticsTestContext();
  assert.equal(ctx.classifyNarcSupplierChannel("UAB Vet vaistinė", []), "pharmacy");
  assert.equal(ctx.classifyNarcSupplierChannel("UAB Vetfarma", [{ name: "UAB Vetfarma", notes: "Didmenininkas" }]), "wholesaler");
  assert.equal(ctx.classifyNarcSupplierChannel("UAB Miesto filialas", [{ name: "UAB Miesto filialas", notes: "Veterinarijos vaistinė" }]), "pharmacy");
  assert.equal(ctx.classifyNarcSupplierChannel("", []), "unknown");
}

// 4. V-1099 Annex 2 quarterly report separates pharmacies vs wholesalers, treatment use vs write-off, VET mark, deadline
{
  const accounting_id = JSON.stringify(["ket", "ketamidor 100 mg/ml", "injekcinis tirpalas", "ml", "100 mg/ml", "VET"]);
  const packId = JSON.stringify([50, "ml", null, ""]);
  const { ctx, $, getPrinted } = loadNarcoticsTestContext({
    loadM: () => ({
      batches: {
        b1: {
          id: "b1", kind: "narkotinis", med_key: "ket", name: "Ketamidor 100 mg/ml", unit: "ml",
          pack_size: 50, pack_unit: "ml",
          accountingProduct: { name: "Ketamidor 100 mg/ml", form: "Injekcinis tirpalas", strength: "100 mg/ml", origin: "VET" }
        }
      },
      catalog: {},
      movements: []
    }),
    getNarcEntries: () => [
      { accounting_id, package_id: packId, package_label: "50 ml", name: "Ketamidor 100 mg/ml", form: "Injekcinis tirpalas", strength: "100 mg/ml", origin: "VET", unit: "ml", sortDate: "2026-09-15", supplier: "UAB Vetfarma", qty_in: 50, qty_out: 0, qty_adjustment: 0 },
      { accounting_id, package_id: packId, package_label: "50 ml", name: "Ketamidor 100 mg/ml", form: "Injekcinis tirpalas", strength: "100 mg/ml", origin: "VET", unit: "ml", sortDate: "2026-10-05", supplier: "UAB Vetfarma", qty_in: 100, qty_out: 0, qty_adjustment: 0 },
      { accounting_id, package_id: packId, package_label: "50 ml", name: "Ketamidor 100 mg/ml", form: "Injekcinis tirpalas", strength: "100 mg/ml", origin: "VET", unit: "ml", sortDate: "2026-11-12", supplier: "UAB Šiaulių vaistinė", qty_in: 50, qty_out: 0, qty_adjustment: 0 },
      { accounting_id, package_id: packId, package_label: "50 ml", name: "Ketamidor 100 mg/ml", form: "Injekcinis tirpalas", strength: "100 mg/ml", origin: "VET", unit: "ml", sortDate: "2026-11-20", supplier: "–", qty_in: 0, qty_out: 30, qty_adjustment: 0 },
      { accounting_id, package_id: packId, package_label: "50 ml", name: "Ketamidor 100 mg/ml", form: "Injekcinis tirpalas", strength: "100 mg/ml", origin: "VET", unit: "ml", sortDate: "2026-12-01", supplier: "Nurašytas nuostolis", qty_in: 0, qty_out: 0, qty_adjustment: -10 }
    ]
  });

  $("narc-rep-type").value = "quarter";
  $("narc-rep-month").value = "2026-12";
  vm.runInContext("buildNarcReport()", ctx);
  const st = vm.runInContext("narcReportState", ctx);
  assert.equal(st.deadline, "2027-01-15");
  assert.equal(st.rows.length, 1);

  const r = st.rows[0];
  assert.match(r.med, /VET/);
  assert.match(r.med, /100 mg\/ml/);
  assert.match(r.med, /Injekcinis tirpalas/);
  assert.ok(r.med.endsWith("50 ml"));
  assert.equal(r.start, "50");
  assert.equal(r.qInPharm, "UAB Šiaulių vaistinė: 50 ml");
  assert.equal(r.qInWhol, "UAB Vetfarma: 100 ml");
  assert.equal(r.qOut, "30");
  assert.equal(r.qWrittenOff, "10");
  assert.equal(r.end, "160"); // 50 + 100 + 50 - 30 - 10

  $("narc-rep-print").onclick();
  assert.equal(getPrinted(), 1);
  const html = $("print-sheet").innerHTML;
  assert.match(html, /vvkt@vvkt\.lt/);
  assert.match(html, /info@vmvt\.lt/);
  assert.match(html, /2027-01-15/);
  assert.match(html, /MB Vetklinika/);
  assert.match(html, /UAB Šiaulių vaistinė: 50 ml/);
  assert.match(html, /UAB Vetfarma: 100 ml/);
}

// 5. V-854 p. 13 & 14 same-day reminders and HTML wiring
{
  const { ctx, $ } = loadNarcoticsTestContext({
    loadM: () => ({
      batches: { b1: { kind: "narkotinis" }, b2: { kind: "psichotropinis", med_key: "dia" } },
      catalog: { dia: { controlFlags: { psichotropinis: true } } },
      movements: [
        { type: "užpajamavimas", kind: "psichotropinis", batch: "b2", received_at: "2027-01-05", at: "2027-01-07T09:00:00Z" }
      ]
    }),
    loadN: () => ({
      pending: [{ id: "p1", date: "2027-01-08" }],
      dismissedAlerts: []
    })
  });
  ctx.checkNarcAutoReminders();
  const texts = $("narc-alerts").children.map(c => c.textContent + " " + c.innerHTML).join("\n");
  assert.match(texts, /V-854 13 p\./);
  assert.match(texts, /V-854 14 p\./);

  const htmlFile = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(htmlFile.includes('id="narc-journal-print"'));
  assert.ok(htmlFile.includes("vvkt@vvkt.lt"));
  assert.ok(htmlFile.includes("info@vmvt.lt"));
}

console.log("PASS: V-854 (15th deadline, same-day checks) and V-1099 (VET sheet header, Annex 2 pharmacy/wholesaler & treatment/write-off split) narcotics tests.");
