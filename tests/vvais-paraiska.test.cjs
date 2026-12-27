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
  const doc = {
    readyState: "complete",
    createElement(tag) { return new Element(tag, doc); },
    getElementById(id) {
      if (!ids.has(id)) ids.set(id, new Element("div", doc));
      return ids.get(id);
    },
    addEventListener() {}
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
    alert: () => {},
    crypto: require("node:crypto").webcrypto,
    setTimeout,
    clearTimeout,
    URL,
    Blob,
    TextEncoder,
    TextDecoder,
    renderM() {},
    renderBio() {}
  });
  ctx.window = ctx;
  ctx.globalThis = ctx;
  for (const f of ["app-core.js", "paraiskos.js", "invoices.js"]) {
    vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx, { filename: f });
  }
  return { ctx, run: code => vm.runInContext(code, ctx) };
}

(async () => {
  const { ctx, run } = makeHarness();
  const vp = ctx.vetParaiskos;

  // Reporting Services PDF text can use a shifted font encoding and place each cell on a separate line.
  const shiftedPdfText = [
    "2026-12-21 Nr. TEST2026", "9(7(5,1$5,1,Ǐ 9$,67Ǐ 3$5$,â.$",
    "tinkamumo naudoti laikas", "1", "TESTCEF 200", "PJPO LQMHNFLQơ",
    "suspensija", "EU/2/05/001/003, 1 1 1.00", "Flakonas", "100 ml", "SER001",
    "2027-11-30", "00:00:00", "2", "TESTSULF", "geriamieji milteliai",
    "LT/2/02/0002/004, 1 20 20.00", "3DNHWơOLV", "1000 g", "SER002",
    "2027-11-30", "00:00:00", "9HWHULQDULQLǐ YDLVWǐ SDUDLãND JDOLRMD  G"
  ].join("\n");
  const shiftedParsed = vp.parseParaiskaText(shiftedPdfText).data;
  assert.equal(shiftedParsed.validity_days, 10);
  assert.equal(shiftedParsed.lines.length, 2);
  assert.equal(shiftedParsed.lines[0].name, "TESTCEF 200 mg/ml, injekcinė suspensija");
  assert.equal(shiftedParsed.lines[0].issued_packs, 1);
  assert.equal(shiftedParsed.lines[1].issued_packs, 20);
  assert.equal(shiftedParsed.lines[1].serial, "SER002");

  // 1. Parse synthetic 10-day VVAIS paraiška OCR text (all data 100% synthetic)
  const syntheticOcr10 = [
    "Veterinarijos paslaugų teikėjas / gyvūnų laikytojas:",
    "juridinio asmens pavadinimas, kodas / vardas, pavardė: Bandomasis ūkis UAB, 123456789",
    "VETERINARINIŲ VAISTŲ PARAIŠKA",
    "2026-12-21 Nr. TEST10A1",
    "(išrašymo data)",
    "Eil. Nr. Veterinarinio vaisto pavadinimas Pirminės pakuotės ... tinkamumo naudoti laikas",
    "1 TESTCEF 200 mg/ml, injekcinė suspensija EU/2/05/001/003, 1 1 1.00 Flakonas 100 ml SER001 2027-11-30 00:00:00",
    "2 TESTSULF, geriamieji milteliai LT/2/02/0002/004, 1 20 20.00 Paketėlis 1000 g SER002 2027-11-30 00:00:00",
    "SĄSKAITOS NR.:",
    "Veterinarinių vaistų paraišką surašė:",
    "veterinarijos gydytojo vardas, pavardė: Vardenis Pavardenis",
    "Licencijos Nr. VP - 9 0 0 1",
    "Veterinarinių vaistų paraiška galioja 10 d.",
    "Veterinarinius vaistus / vaistinius preparatus išdavė:",
    "juridinio asmens pavadinimas: UAB Bandomasis Tiekėjas",
    "juridinio asmens kodas: 987654321",
    "išdavimo data: 2026-12-22"
  ].join("\n");

  const parsed10 = vp.parseParaiskaText(syntheticOcr10);
  assert.equal(parsed10.data.number, "TEST10A1");
  assert.equal(parsed10.data.issue_date, "2026-12-21");
  assert.equal(parsed10.data.validity_days, 10);
  assert.equal(parsed10.data.holder_name, "Bandomasis ūkis UAB");
  assert.equal(parsed10.data.holder_code, "123456789");
  assert.equal(parsed10.data.supplier_name, "UAB Bandomasis Tiekėjas");
  assert.equal(parsed10.data.supplier_code, "987654321");
  assert.equal(parsed10.data.dispensed_date, "2026-12-22");
  assert.equal(parsed10.data.doctor_license, "VP-9001");
  assert.equal(parsed10.data.lines.length, 2);
  assert.equal(parsed10.data.lines[0].reg_number, "EU/2/05/001/003");
  assert.equal(parsed10.data.lines[0].requested_packs, 1);
  assert.equal(parsed10.data.lines[0].issued_packs, 1);
  assert.equal(parsed10.data.lines[0].pack_size, 100);
  assert.equal(parsed10.data.lines[0].pack_unit, "ml");
  assert.equal(parsed10.data.lines[0].serial, "SER001");
  assert.equal(parsed10.data.lines[0].expiry, "2027-11-30");
  assert.equal(parsed10.data.lines[1].reg_number, "LT/2/02/0002/004");
  assert.equal(parsed10.data.lines[1].requested_packs, 20);
  assert.equal(parsed10.data.lines[1].issued_packs, 20);
  assert.equal(parsed10.data.lines[1].pack_size, 1000);
  assert.equal(parsed10.data.lines[1].pack_unit, "g");
  assert.equal(parsed10.data.lines[1].serial, "SER002");

  // 2. Parse 5-day paraiška AND missing-validity paraiška (never guesses!)
  const parsed5 = vp.parseParaiskaText(syntheticOcr10.replace("TEST10A1", "TEST05B2").replace("galioja 10 d.", "galioja 5 d."));
  assert.equal(parsed5.data.validity_days, 5);
  const parsedMissing = vp.parseParaiskaText(syntheticOcr10.replace("galioja 10 d.", "galioja   d."));
  assert.equal(parsedMissing.data.validity_days, null);
  assert.ok(parsedMissing.warnings.some(w => w.includes("galiojimo trukmės")));

  // 3. saveParaiska rejects missing validity_days, never touches batches/movements, blocks duplicate number
  {
    const db = { catalog: {}, batches: {}, movements: [], paraiskos: [] };
    assert.throws(() => vp.saveParaiska(db, parsedMissing.data), /galiojimo trukmę/);
    const saved = vp.saveParaiska(db, parsed10.data);
    assert.equal(saved.valid_until, "2026-12-31");
    assert.equal(Object.keys(db.batches).length, 0, "saving paraiška NEVER adds stock batches");
    assert.equal(db.movements.length, 0, "saving paraiška NEVER adds stock movements");
    assert.throws(() => vp.saveParaiska(db, parsed10.data), /jau įkelta/);
  }

  // 4. Validity window checks (5 d. paraiška: 2026-12-10 -> 2026-12-15)
  {
    const p5 = { number: "P5", issue_date: "2026-12-10", validity_days: 5 };
    assert.equal(vp.checkParaiskaDateWindow(p5, "2026-12-15").ok, true);
    assert.equal(vp.checkParaiskaDateWindow(p5, "2026-12-16").ok, false);
    assert.equal(vp.checkParaiskaDateWindow(p5, "2026-12-09").ok, false);
  }

  // 5. Partial issuance, primary-pack comparison, 1:N and N:1 matching, extra non-Rx line allowed
  {
    const db = { catalog: {}, batches: {}, movements: [], paraiskos: [] };
    const pA = vp.saveParaiska(db, {
      number: "PA-1", issue_date: "2026-12-20", validity_days: 10, owner: "vet",
      lines: [{ name: "TESTMED 100 ml", reg_number: "EU/2/05/001/003", requested_packs: 10, issued_packs: 6, form_and_size: "Flakonas 100 ml", serial: "S1" }]
    });
    const pB = vp.saveParaiska(db, {
      number: "PB-2", issue_date: "2026-12-21", validity_days: 10, owner: "vet",
      lines: [{ name: "TESTMED 100 ml", reg_number: "EU/2/05/001/003", requested_packs: 5, issued_packs: 5, form_and_size: "Flakonas 100 ml", serial: "S1" }]
    });

    // Invoice exceeding pA issued_packs (7 > 6) is blocked
    const resTooMuch = vp.matchInvoiceWithParaiskos({
      owner: "vet", invoice_date: "2026-12-22",
      lines: [{ name: "TESTMED 100 ml", registry_number: "EU/2/05/001/003", serial: "S1", kind: "antibiotikas", invoice_qty: 7, invoice_unit: "vnt", qty: 700, unit: "ml", pack_size: 100, pack_unit: "ml" }]
    }, [pA], {});
    assert.equal(resTooMuch.ok, false);

    // Same 7-pack invoice covered across TWO paraiškos (pA 6 + pB 1) + extra biocide line (no paraiška needed!)
    const resSplit = vp.matchInvoiceWithParaiskos({
      owner: "vet", invoice_date: "2026-12-22",
      lines: [
        { name: "TESTMED 100 ml", registry_number: "EU/2/05/001/003", serial: "S1", kind: "antibiotikas", invoice_qty: 7, invoice_unit: "vnt", qty: 700, unit: "ml", pack_size: 100, pack_unit: "ml" },
        { name: "DEZINFEKANTAS 1000 ml", serial: "B1", kind: "dezinfekcinis / biocidas", invoice_qty: 2, invoice_unit: "vnt", qty: 2000, unit: "ml", pack_size: 1000, pack_unit: "ml" }
      ]
    }, [pA, pB], {});
    assert.equal(resSplit.ok, true);
    assert.equal(resSplit.matches.length, 2);
    assert.equal(resSplit.matches[0].packs_used, 6);
    assert.equal(resSplit.matches[1].packs_used, 1);

    vp.applyParaiskaInvoiceLinks(db, { supplier_id: "s1", supplier: "Tiekėjas", number: "SF-1", date: "2026-12-22" }, resSplit.matches);
    assert.equal(pA.lines[0].matched_packs, 6);
    assert.equal(pB.lines[0].matched_packs, 1);
    assert.equal(vp.paraiskaLineRemainingPacks(pA.lines[0]), 0);
    assert.equal(vp.paraiskaLineRemainingPacks(pB.lines[0]), 4);

    // Deleting a linked paraiška is blocked
    assert.throws(() => vp.deleteParaiska(db, pA.id), /susieta/);
  }

  // 6. End-to-end invoice commit links VVAIS paraiška atomically without double stocking
  await run(`(async()=>{
    const expect = (c, m) => { if (!c) throw Error(m); };
    localStorage.setItem(STORE_SUP, JSON.stringify([{ id: "s1", name: "UAB Bandomasis Tiekėjas", company_code: "987654321" }]));
    const db0 = loadM();
    const par = vetParaiskos.saveParaiska(db0, {
      owner: VET_OWNER, number: "PAR-E2E-1", issue_date: "2026-12-21", validity_days: 10,
      supplier_name: "UAB Bandomasis Tiekėjas", supplier_code: "987654321",
      lines: [{ name: "Testcef 200 mg/ml", reg_number: "EU/2/05/001/003", requested_packs: 2, issued_packs: 2, form_and_size: "Flakonas 100 ml", serial: "SER001", expiry: "2027-11-30" }]
    });
    persist(STORE_M, db0);

    const row = { id: "r1", revision: "1", code: "EU/2/05/001/003", name: "Testcef 200 mg/ml, injekcinė suspensija", form: "Injekcinė suspensija", ingredients: "ceftiofuras", atcvet: "QJ01DD90", status: "Galioja", legal: "Parduodama tik su veterinariniu receptu", packs: "100 ml" };
    const snapshot = { fetchedAt: "2026-12-27", source: "fixture", records: [row] };
    window.vetRegistryCatalog = { getSnapshot: async () => snapshot, search: () => ({ data: [row] }) };

    startReview({
      supplier: "UAB Bandomasis Tiekėjas", supplier_company_code: "987654321",
      invoice_number: "SF-E2E-1", invoice_date: "2026-12-22", totals: { net: 50 },
      lines: [{ name: "Testcef 200 mg/ml 100 ml", code: "TC1", serial: "SER001", expiry: "2027-11-30", qty: 2, unit: "vnt", unit_price: 25, line_net: 50 }]
    });
    draft.supplier_id = "s1";
    draft.paraiska_ids = [par.id];
    await invoiceRegistryLoad();
    expect(invoiceRegSelect(draft.lines[0], row, snapshot) === "", "VMVT match ok");
    $("ok").checked = true;
    expect(checks() === 0, "no blockers with valid paraiška: " + $("invchecks").textContent);
    $("commit").onclick();

    const db1 = loadM();
    expect(Object.keys(db1.batches).length === 1, "exactly 1 batch created (no double stocking)");
    expect(Object.values(db1.batches)[0].qty_left === 200, "200 ml stocked once");
    expect(db1.movements.length === 1 && db1.movements[0].paraiska_numbers.includes("PAR-E2E-1"), "movement carries paraiška audit ref");
    expect(db1.paraiskos[0].lines[0].matched_packs === 2, "paraiška matched_packs updated to 2");
  })()`);

  // 7. Static wiring and privacy checks
  const readerHtml = fs.readFileSync("invoice-reader.html", "utf8");
  assert.match(readerHtml, /default-src 'none'/);
  assert.match(readerHtml, /isGarbledVvaisText/);
  assert.match(readerHtml, /forceOcr/);
  const vetasHtml = fs.readFileSync("vetas3.html", "utf8");
  assert.match(vetasHtml, /id="paraiskos-section"/);
  assert.match(vetasHtml, /js\/paraiskos\.js/);
  assert.match(fs.readFileSync("js/settings-backup.js", "utf8"), /m\.paraiskos/);

  console.log("PASS: VVAIS paraiška parsing (5d/10d/missing), no double stocking, primary-pack matching (1:N & N:1), validity window, atomic invoice linking, and privacy wiring.");
})().catch(err => {
  console.error(err);
  process.exit(1);
});
