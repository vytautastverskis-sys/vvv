const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const path = require("node:path");

const dir = process.env.TEST_JS || "js";

class Element {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.children = [];
    this.style = {};
    this._value = "";
    this._text = "";
    this.classList = { add() {}, remove() {}, toggle() {}, contains() { return false; } };
    this.checked = false;
    this.disabled = false;
  }
  appendChild(el) { this.children.push(el); return el; }
  set textContent(v) { this._text = String(v); this.children = []; }
  get textContent() { return this._text + this.children.map(x => x.textContent).join(""); }
  set value(v) { this._value = String(v); }
  get value() { return this._value; }
  get options() { return this.children; }
  getContext() { return {}; }
  scrollIntoView() {}
  setAttribute() {}
  addEventListener() {}
  querySelectorAll(tag) {
    return this.children.flatMap(c => [...(c.tagName === tag.toUpperCase() ? [c] : []), ...c.querySelectorAll(tag)]);
  }
}

function makeHarness() {
  const ids = new Map();
  const storage = new Map();
  const alerts = [];
  const doc = {
    createElement(tag) { return new Element(tag, doc); },
    getElementById(id) {
      if (!ids.has(id)) ids.set(id, new Element("div", doc));
      return ids.get(id);
    }
  };
  const ctx = vm.createContext({
    console,
    document: doc,
    localStorage: {
      getItem: k => storage.get(k) || null,
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k)
    },
    confirm: () => true,
    alert: m => alerts.push(String(m)),
    crypto: require("node:crypto").webcrypto,
    setTimeout,
    clearTimeout,
    URL,
    Blob,
    TextEncoder,
    TextDecoder,
    renderM() {},
    renderBio() {},
    _alerts: alerts
  });
  ctx.window = ctx;
  for (const f of ["app-core.js", "invoices.js"]) {
    vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx, { filename: f });
  }
  return { ctx, run: code => vm.runInContext(code, ctx), alerts };
}

(async () => {
  const { run, alerts } = makeHarness();
  await run(`(async()=>{
    const expect = (cond, msg) => { if (!cond) throw Error(msg); };
    localStorage.setItem(STORE_SUP, JSON.stringify([{ id: "s1", name: "Tiekėjas A", company_code: "111" }]));

    const rowBoth = {
      id: "vmvt-narc-vet",
      revision: "r1",
      code: "LT/2/20/9001 001",
      name: "Ketatest 100 mg/ml, injekcinis tirpalas",
      form: "Injekcinis tirpalas",
      ingredients: "ketaminas",
      atcvet: "QN01AX03",
      status: "Galioja",
      legal: "Narkotinis; parduodama tik veterinarijos gydytojui",
      packs: "10 ml, 50 ml"
    };
    const rowPlainRx = {
      id: "vmvt-rx-only",
      revision: "r1",
      code: "LT/2/20/9002 001",
      name: "Sedatest 20 mg/ml, injekcinis tirpalas",
      form: "Injekcinis tirpalas",
      ingredients: "testas",
      atcvet: "QN05CM92",
      status: "Galioja",
      legal: "Parduodama tik su veterinariniu receptu",
      packs: "25 ml"
    };
    const rowOtc = {
      id: "vmvt-otc-conflict",
      revision: "r1",
      code: "LT/2/20/9003 001",
      name: "Konfliktest 10 mg/ml, tirpalas",
      form: "Tirpalas",
      ingredients: "testas",
      atcvet: "QN01AA01",
      status: "Galioja",
      legal: "Nereceptinis veterinarinis vaistas",
      packs: "50 ml"
    };
    const snapshot = { fetchedAt: "2026-12-27", source: "fixture", records: [rowBoth, rowPlainRx, rowOtc] };
    window.vetRegistryCatalog = { getSnapshot: async () => snapshot, search: () => ({ data: snapshot.records }) };

    // 1. VMVT row with BOTH Narcotic + Tik vet. gydytojui: preview and commit preserve both flags and verbatim legal text.
    startReview({
      supplier: "Tiekėjas A", invoice_number: "INV-1", invoice_date: "2026-12-27", totals: { net: 50 },
      lines: [{ name: "Ketatest 100 mg/ml 10 ml", code: "K1", serial: "S1", expiry: "2028-01-01", qty: 2, unit: "vnt", unit_price: 25, line_net: 50 }]
    });
    draft.supplier_id = "s1";
    await invoiceRegistryLoad();
    let boxText = draft.lines[0]._regBox.textContent;
    expect(boxText.includes("Receptinis") && boxText.includes("Narkotinis (II sąr.)") && boxText.includes("Tik vet. gydytojui"), "preview shows combined 3+3 status");
    expect(boxText.includes("Tik vet. gydytojui: Taip") && boxText.includes("Narkotinis: Taip") && boxText.includes("Psichotropinis: Nenustatyta"), "preview shows all 3 independent control flags");
    expect(boxText.includes("Oficialus VMVT statuso tekstas: " + rowBoth.legal), "verbatim official VMVT text displayed");
    expect(invoiceRegSelect(draft.lines[0], rowBoth, snapshot) === "", "select combined VMVT row");
    $("ok").checked = true;
    expect(checks() === 0, "no blockers for combined row: " + $("invchecks").textContent);
    $("commit").onclick();

    let db = loadM();
    let card1 = db.catalog["vmvt:vmvt-narc-vet"];
    expect(card1.prescriptionStatus === "receptinis", "card1 prescriptionStatus");
    expect(card1.rxStatus === "narkotinis", "card1 legacy rxStatus");
    expect(card1.kind === "narkotinis", "card1 legacy kind");
    expect(card1.controlFlags.narkotinis === true && card1.controlFlags.tik_vet === true && card1.controlFlags.psichotropinis === null, "card1 preserves both flags without guessing third");
    expect(card1.registryLegal === rowBoth.legal && card1.registryCatalog.legal === rowBoth.legal, "card1 preserves official legal text verbatim");

    // 2. VMVT plain receptinis + user refines control flags: narcotic=true, tik_vet stays null; invalid narc+psy rejected.
    startReview({
      supplier: "Tiekėjas A", invoice_number: "INV-2", invoice_date: "2026-12-27", totals: { net: 30 },
      lines: [{ name: "Sedatest 20 mg/ml 25 ml", code: "S2", serial: "S2", expiry: "2028-02-01", qty: 1, unit: "vnt", unit_price: 30, line_net: 30 }]
    });
    draft.supplier_id = "s1";
    await invoiceRegistryLoad();
    expect(invoiceRegSelect(draft.lines[0], rowPlainRx, snapshot) === "", "select plain rx row");
    invoiceRegistryDraw(draft.lines[0]);
    const refineBtn = draft.lines[0]._regBox.querySelectorAll("button").find(b => b.textContent.includes("Patikslinti kontrolės požymius"));
    expect(!!refineBtn, "refine control flags button exists");
    refineBtn.onclick();
    const flagSels = draft.lines[0]._regBox.querySelectorAll("select");
    expect(flagSels.length === 3, "3 independent tri-state flag selects");
    // Try invalid narcotic + psychotropic simultaneously
    flagSels[1].value = "true";
    flagSels[2].value = "true";
    const applyFlagsBtn = draft.lines[0]._regBox.querySelectorAll("button").find(b => b.textContent.includes("Patvirtinti požymius"));
    const alertsBefore = _alerts.length;
    applyFlagsBtn.onclick();
    expect(_alerts.length === alertsBefore + 1 && !draft.lines[0]._controlledSelection, "narcotic + psychotropic blocked");
    // Now set narcotic=true, psychotropic=false, leave tik_vet="" (Nenustatyta)
    flagSels[0].value = "";
    flagSels[1].value = "true";
    flagSels[2].value = "false";
    applyFlagsBtn.onclick();
    expect(draft.lines[0].kind === "narkotinis", "line kind synced to narkotinis");
    $("ok").checked = true;
    expect(checks() === 0, "no blockers after control flags update");
    $("commit").onclick();

    db = loadM();
    let card2 = db.catalog["vmvt:vmvt-rx-only"];
    expect(card2.prescriptionStatus === "receptinis", "card2 prescriptionStatus");
    expect(card2.rxStatus === "narkotinis" && card2.kind === "narkotinis", "card2 legacy narcotic status");
    expect(card2.controlFlags.narkotinis === true && card2.controlFlags.psichotropinis === false && card2.controlFlags.tik_vet === null, "card2 keeps tik_vet=null (not forced true) and preserves explicit false");
    expect(card2.registryLegal === rowPlainRx.legal, "official VMVT text unchanged");

    // 3. Re-importing Sedatest preserves confirmed card2 flags (narkotinis: true, psichotropinis: false, tik_vet: null).
    startReview({
      supplier: "Tiekėjas A", invoice_number: "INV-3", invoice_date: "2026-12-27", totals: { net: 30 },
      lines: [{ name: "Sedatest 20 mg/ml 25 ml", code: "S2", serial: "S3", expiry: "2028-03-01", qty: 1, unit: "vnt", unit_price: 30, line_net: 30 }]
    });
    draft.supplier_id = "s1";
    await invoiceRegistryLoad();
    expect(!!draft.lines[0]._registry && draft.lines[0].kind === "narkotinis", "remembered alias keeps narcotic status");
    $("ok").checked = true;
    expect(checks() === 0, "no blockers on repeat import");
    $("commit").onclick();
    db = loadM();
    card2 = db.catalog["vmvt:vmvt-rx-only"];
    expect(card2.controlFlags.narkotinis === true && card2.controlFlags.psichotropinis === false && card2.controlFlags.tik_vet === null, "repeat import preserves confirmed flags");

    // 4. Conflict: existing narcotic card vs VMVT OTC row is blocked cleanly.
    db.catalog["vmvt:vmvt-otc-conflict"] = {
      name: "Konfliktest 10 mg/ml, tirpalas",
      registryId: "vmvt-otc-conflict",
      regNumber: "LT/2/20/9003 001",
      registryForm: "Tirpalas",
      kind: "narkotinis",
      rxStatus: "narkotinis",
      prescriptionStatus: "receptinis",
      controlFlags: { narkotinis: true, psichotropinis: null, tik_vet: null }
    };
    persist(STORE_M, db);
    startReview({
      supplier: "Tiekėjas A", invoice_number: "INV-4", invoice_date: "2026-12-27", totals: { net: 10 },
      lines: [{ name: "Konfliktest 10 mg/ml 50 ml", code: "C1", serial: "S4", expiry: "2028-04-01", qty: 1, unit: "vnt", unit_price: 10, line_net: 10 }]
    });
    draft.supplier_id = "s1";
    await invoiceRegistryLoad();
    const prevConflict = invoiceRegistryPreview(draft.lines[0], rowOtc, loadM());
    expect(!!prevConflict.error, "preview reports OTC vs narcotic conflict");
    expect(!!invoiceRegSelect(draft.lines[0], rowOtc, snapshot), "select blocks OTC vs narcotic conflict");

    // 5. Manual classification (be VMVT) uses 3 prescription statuses + 3 independent flags, rejects invalid combos, keeps supplements out of biocides.
    startReview({
      supplier: "Tiekėjas A", invoice_number: "INV-5", invoice_date: "2026-12-27", totals: { net: 45 },
      lines: [
        { name: "Rankinis Anestetikas 50 ml", code: "M1", serial: "MS1", expiry: "2028-05-01", qty: 1, unit: "vnt", unit_price: 25, line_net: 25 },
        { name: "Mineralinis Papildas 1000 ml", code: "M2", serial: "MS2", expiry: "2028-05-01", qty: 1, unit: "vnt", unit_price: 20, line_net: 20 }
      ]
    });
    draft.supplier_id = "s1";
    await invoiceRegistryLoad();
    // Line 0: manual narcotic + tik_vet
    let manBtn0 = draft.lines[0]._regBox.querySelectorAll("button").find(b => b.textContent.includes("Klasifikuoti ranka"));
    manBtn0.onclick();
    let sels0 = draft.lines[0]._regBox.querySelectorAll("select");
    // select[0]=VMVT dropdown, select[1]=group, select[2]=prescriptionStatus(3 choices), select[3]=tik_vet, select[4]=narkotinis, select[5]=psichotropinis, select[6]=subtype
    const groupSel0 = sels0[1], rxSel0 = sels0[2], vetSel0 = sels0[3], narcSel0 = sels0[4], psySel0 = sels0[5];
    expect(rxSel0.options.length === 4, "manual prescriptionStatus has placeholder + 3 statuses (not legacy 6)");
    // Invalid: nereceptinis + narkotinis=true
    groupSel0.value = "anestetikas_sedatyvas";
    rxSel0.value = "nereceptinis";
    narcSel0.value = "true";
    let applyMan0 = draft.lines[0]._regBox.querySelectorAll("button").find(b => b.textContent.includes("Patvirtinti rankinę"));
    const a2 = _alerts.length;
    applyMan0.onclick();
    expect(_alerts.length === a2 + 1 && !draft.lines[0]._regManual, "manual OTC + narcotic rejected");
    // Valid: receptinis + tik_vet=true + narkotinis=true
    rxSel0.value = "receptinis";
    vetSel0.value = "true";
    narcSel0.value = "true";
    psySel0.value = "false";
    applyMan0.onclick();
    expect(!!draft.lines[0]._regManual && draft.lines[0].kind === "narkotinis", "manual narcotic + tik_vet accepted");

    // Line 1: supplement (vitaminai_mineralai + netaikoma)
    let manBtn1 = draft.lines[1]._regBox.querySelectorAll("button").find(b => b.textContent.includes("Klasifikuoti ranka"));
    manBtn1.onclick();
    let sels1 = draft.lines[1]._regBox.querySelectorAll("select");
    sels1[1].value = "vitaminai_mineralai";
    sels1[2].value = "netaikoma";
    let applyMan1 = draft.lines[1]._regBox.querySelectorAll("button").find(b => b.textContent.includes("Patvirtinti rankinę"));
    applyMan1.onclick();
    expect(!!draft.lines[1]._regManual && draft.lines[1].kind === "papildas / mineralai", "manual supplement accepted");

    $("ok").checked = true;
    expect(checks() === 0, "no blockers for manual lines: " + $("invchecks").textContent);
    $("commit").onclick();

    db = loadM();
    const mCard0 = db.catalog[nk("Rankinis Anestetikas 50 ml")];
    const mCard1 = db.catalog[nk("Mineralinis Papildas 1000 ml")];
    expect(mCard0.prescriptionStatus === "receptinis" && mCard0.rxStatus === "narkotinis" && mCard0.controlFlags.narkotinis === true && mCard0.controlFlags.tik_vet === true && mCard0.controlFlags.psichotropinis === false, "manual narcotic card saved with 3+3 fields");
    expect(mCard1.prescriptionStatus === "netaikoma" && mCard1.kind === "papildas / mineralai" && !matchGroup(mCard1.kind, "biocides"), "supplement saved cleanly and stays out of biocides");
  })()`);
  console.log("Stage 3 invoice 3-status + 3-flag classification: all 5 scenarios passed.");
})().catch(err => {
  console.error(err);
  process.exit(1);
});
