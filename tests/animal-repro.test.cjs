const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function makeStubEl() {
  return {
    value: "",
    textContent: "",
    innerHTML: "",
    disabled: false,
    checked: false,
    style: {},
    children: [],
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); },
      remove(c) { this.set.delete(c); },
      toggle(c, force) { if (force) this.set.add(c); else this.set.delete(c); }
    },
    appendChild(c) { this.children.push(c); return c; },
    querySelectorAll() { return []; },
    addEventListener() {},
    scrollIntoView() {}
  };
}

function loadCardContext(initialA, initialT) {
  let storeA = initialA || { farms: {}, animals: {} };
  let storeT = initialT || { treatments: [] };
  const els = {};
  const $ = (id) => {
    if (!els[id]) els[id] = makeStubEl();
    return els[id];
  };
  const ctx = vm.createContext({
    console,
    Date,
    Math,
    Set,
    Map,
    Array,
    Object,
    JSON,
    Number,
    String,
    Boolean,
    RegExp,
    $,
    window: {},
    document: {
      createElement: () => makeStubEl(),
      createTextNode: (t) => ({ textContent: String(t) })
    },
    norm: (v) => String(v ?? "").trim(),
    el: (tag, txt, cls) => ({
      tag,
      textContent: txt ?? "",
      innerHTML: "",
      className: cls || "",
      style: {},
      children: [],
      appendChild(c) { this.children.push(c); return c; }
    }),
    msg: () => {},
    esc: (s) => String(s ?? ""),
    key: (s) => String(s ?? "").toLowerCase().trim(),
    makeFarmId: (h, v) => `f_${String(v || h || "x").toLowerCase()}`,
    STORE_A: "store_a",
    STORE_T: "store_t",
    STORE_M: "store_m",
    STORE_N: "store_n",
    VET_OWNER: "vet",
    loadA: () => storeA,
    loadT: () => storeT,
    loadM: () => ({ catalog: {}, batches: {}, movements: [] }),
    persist: (k, v) => {
      if (k === "store_a") storeA = v;
      if (k === "store_t") storeT = v;
    },
    persistMany: () => {},
    syncFarmSelectors: () => {},
    uid: () => "uid_1",
    shortAnimalNumber: (n) => String(n || "").slice(-5),
    confirm: () => true,
    prompt: () => null,
    alert: () => {}
  });
  ctx.window = ctx;
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "diagnoses-udder.js"), "utf8"), ctx, { filename: "js/diagnoses-udder.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "animal-repro.js"), "utf8"), ctx, { filename: "js/animal-repro.js" });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js", "animals.js"), "utf8"), ctx, { filename: "js/animals.js" });
  return {
    ctx,
    els,
    getA: () => storeA,
    getT: () => storeT,
    repro: ctx.window.vetAnimalRepro,
    cards: ctx.window.vetAnimalCards
  };
}

// 1. Full reproduction lifecycle: calving -> fresh -> open -> bred -> open -> rebred -> pregnant -> dry -> next calving
{
  const { repro } = loadCardContext();
  const cow = { number: "LT00005678", sex: "Patelė" };

  // Initially no events
  let s = repro.computeReproSummary(cow, "2027-01-02");
  assert.equal(s.applicable, true);
  assert.equal(s.statusCode, "none");
  assert.equal(repro.formatReproTableBadge(s), "");

  // Calving (3rd lactation)
  repro.addReproEvent(cow, { type: "calving", date: "2026-08-01", lactationNo: 3, result: "retained_placenta", calfSex: "Telyčaitė" });
  s = repro.computeReproSummary(cow, "2026-08-15");
  assert.equal(s.statusCode, "fresh");
  assert.equal(s.lactation, 3);
  assert.equal(s.dim, 14);
  assert.ok(s.alerts.some(a => a.kind === "post_calving"), "turi perspėti apie nuovalų susilaikymą per 21 d.");

  // Past 45 DIM -> open; past 100 DIM -> open_long alert
  s = repro.computeReproSummary(cow, "2026-11-15");
  assert.equal(s.statusCode, "open");
  assert.equal(s.dim, 106);
  assert.ok(s.alerts.some(a => a.kind === "open_long"));

  // 1st Insemination
  repro.addReproEvent(cow, { type: "insemination", date: "2026-11-20", bull: "B-101" });
  s = repro.computeReproSummary(cow, "2026-12-25");
  assert.equal(s.statusCode, "bred");
  assert.equal(s.insemCount, 1);
  assert.equal(s.daysSinceInsem, 35);
  assert.equal(s.plannedPregCheckDate, "2026-12-22", "+32 d. nuo 2026-11-20");
  assert.ok(s.alerts.some(a => a.kind === "preg_check" && a.urgent), "vėluojanti patikra turi būti skubi");

  // Negative preg check -> open
  repro.addReproEvent(cow, { type: "preg_check", date: "2026-12-25", result: "open", note: "cista" });
  s = repro.computeReproSummary(cow, "2026-12-26");
  assert.equal(s.statusCode, "open");
  assert.equal(s.insemCount, 1);

  // 2nd Insemination + Positive preg check
  repro.addReproEvent(cow, { type: "insemination", date: "2027-01-01", bull: "B-202" });
  repro.addReproEvent(cow, { type: "preg_check", date: "2027-02-05", result: "pregnant" });
  s = repro.computeReproSummary(cow, "2027-08-10");
  assert.equal(s.statusCode, "pregnant");
  assert.equal(s.insemCount, 2);
  assert.equal(s.expectedCalvingDate, repro.addDaysIso("2027-01-01", 280));
  assert.equal(s.plannedDryOffDate, repro.addDaysIso(s.expectedCalvingDate, -60));
  assert.equal(s.daysPregnant, 221);
  assert.ok(s.alerts.some(a => a.kind === "dry_off" && a.urgent), "221 d. veršingumo laikas užtrūkinti");

  // Dry-off
  repro.addReproEvent(cow, { type: "dry_off", date: "2027-08-10", note: "kamštukai" });
  s = repro.computeReproSummary(cow, "2027-10-05");
  assert.equal(s.statusCode, "dry");
  assert.equal(s.dryDays, 56);
  assert.equal(s.daysToCalving, 3);
  assert.ok(s.alerts.some(a => a.kind === "calving" && a.urgent));

  // Next calving without explicit lactationNo -> auto-increments to 4 & resets cycle
  repro.addReproEvent(cow, { type: "calving", date: "2027-10-08", result: "normal" });
  s = repro.computeReproSummary(cow, "2027-10-10");
  assert.equal(s.lactation, 4);
  assert.equal(s.dim, 2);
  assert.equal(s.insemCount, 0);
  assert.equal(s.statusCode, "fresh");
}

// 2. Edge cases: preg_check without prior insemination (pregDaysAtCheck), abort, doNotBreed, male animal
{
  const { repro } = loadCardContext();

  // Purchased pregnant cow (no insemination event)
  const cow2 = { number: "LT00001111", sex: "Karvė" };
  repro.addReproEvent(cow2, { type: "preg_check", date: "2027-01-02", result: "pregnant", pregDaysAtCheck: 45 });
  let s = repro.computeReproSummary(cow2, "2027-01-02");
  assert.equal(s.statusCode, "pregnant");
  assert.equal(s.daysPregnant, 45);
  assert.equal(s.conceptionDate, repro.addDaysIso("2027-01-02", -45));
  assert.equal(s.expectedCalvingDate, repro.addDaysIso(s.conceptionDate, 280));

  // Abort resets pregnancy to open
  repro.addReproEvent(cow2, { type: "abort", date: "2027-02-01" });
  s = repro.computeReproSummary(cow2, "2027-02-05");
  assert.equal(s.statusCode, "open");
  assert.equal(s.expectedCalvingDate, null);

  // Do not breed
  repro.setReproOptions(cow2, { doNotBreed: true });
  s = repro.computeReproSummary(cow2, "2027-02-05");
  assert.equal(s.statusCode, "dnb");
  assert.equal(repro.formatReproTableBadge(s), "Nesėklinti");

  // Male animal
  const bull = { number: "LT00009999", sex: "Patinas" };
  const sb = repro.computeReproSummary(bull, "2027-01-02");
  assert.equal(sb.applicable, false);
  assert.equal(sb.isMale, true);
}

// 3. Health & 4-quarter mastitis summary + continuation deduplication + relapse detection
{
  const { repro } = loadCardContext();
  const history = [
    // Mastitis episode 1 + continuation draft (must count as ONE episode, NOT relapse!)
    { id: "t1", date: "2026-10-01", diag: "Klinikinis mastitas (KP)", udder_quarters: ["KP"], outcome: "Pasveiko" },
    { id: "t1_ext", parent_treatment_id: "t1", date: "2026-10-04", diag: "Klinikinis mastitas (KP)", udder_quarters: ["KP"], outcome: "Pasveiko" },
    // Mastitis episode 2 (real relapse within 14 days of episode 3)
    { id: "t2", date: "2026-12-10", diag: "Klinikinis mastitas (KP, KU)", udder_quarters: ["KP", "KU"], outcome: "Pasveiko" },
    { id: "t3", date: "2026-12-22", diag: "Klinikinis mastitas (KP)", udder_quarters: ["KP"], outcome: "Gydoma" },
    // Prophylaxis repeated closely must NOT trigger relapse alert
    { id: "t4", date: "2026-12-01", diag: "Vakcinacija", outcome: "Pasveiko" },
    { id: "t5", date: "2026-12-15", diag: "Vakcinacija", outcome: "Pasveiko" },
    // Cancelled record must be ignored
    { id: "t6", date: "2026-12-28", diag: "Klinikinis mastitas (DP)", udder_quarters: ["DP"], outcome: "Atšaukta" }
  ];

  const h = repro.computeAnimalHealthSummary(history, "2027-01-02", "LT00005678");
  assert.equal(h.totalCount, 6, "atšauktas įrašas nesiskaičiuoja");
  assert.equal(h.openCount, 1);
  assert.equal(h.udderStats.totalMastitis, 3, "tęsinys t1_ext nesidubliuoja kaip antras mastitas");
  assert.equal(h.udderStats.KP.last12m, 3);
  assert.equal(h.udderStats.KU.last12m, 1);
  assert.equal(h.udderStats.DP.last12m, 0);
  assert.equal(h.udderStats.worstQuarter, "KP");
  assert.ok(h.relapseAlerts.some(a => a.kind === "relapse" && a.text.includes("12 d.")), "turi aptikti atkritį per 12 d.");
  assert.ok(h.relapseAlerts.some(a => a.kind === "frequent" && a.text.includes("3×")), "turi aptikti 3× per 12 mėn.");
  assert.ok(!h.relapseAlerts.some(a => a.text.includes("Vakcinacija")), "profilaktika negali kelti atkryčio įspėjimo");

  const svg = repro.createUdderCountsSvgHtml(h.udderStats);
  assert.ok(svg.includes("KP") && svg.includes("3×") && svg.includes("KU") && svg.includes("1×"));
}

// 4. Integration with animals.js: persistence, pen sync, Daily Tasks checkup scheduling, Word re-import preservation
{
  const aKey = "f_ukis1::LT00005678";
  const env = loadCardContext(
    {
      farms: { f_ukis1: { id: "f_ukis1", holder: "Ūkis 1", holding: "ukis1" } },
      animals: {
        [aKey]: {
          farm_id: "f_ukis1",
          holder: "Ūkis 1",
          number: "LT00005678",
          name: "Zylė",
          sex: "Patelė",
          birth_date: "2022-05-01"
        }
      }
    },
    { treatments: [] }
  );

  // Add reproduction event via animals.js helper
  const r = env.cards.addAnimalReproEvent(aKey, { type: "insemination", date: "2026-12-01", bull: "X1" });
  assert.equal(r.ok, true);
  assert.equal(env.getA().animals[aKey].repro.events.length, 1);

  // Schedule checkup into Dienos darbai (deduplicated!)
  const scheduled1 = env.cards.scheduleReproCheckupInDailyTasks(env.getA().animals[aKey], "2027-01-02", "Veršingumo patikra");
  const scheduled2 = env.cards.scheduleReproCheckupInDailyTasks(env.getA().animals[aKey], "2027-01-02", "Veršingumo patikra");
  assert.equal(scheduled1, true);
  assert.equal(scheduled2, false, "neturi kurti dublikato Dienos darbuose");
  assert.equal(env.getT().dailyTasks.checkups.length, 1);
  assert.equal(env.getT().dailyTasks.checkups[0].dueDate, "2027-01-02");

  // Open card & save pen + meta -> syncs to animal.pen, cardMeta.pen and dailyTasks.animalPens
  env.cards.openAnimalCard(aKey);
  env.els["animal-card-weight"].value = "620";
  env.els["animal-card-pen"].value = "2 tvartas, A sekcija";
  env.els["animal-card-tags"].value = "Spardosi";
  env.els["animal-card-save-meta"].onclick();
  assert.equal(env.getA().animals[aKey].pen, "2 tvartas, A sekcija");
  assert.equal(env.getT().dailyTasks.animalPens["LT00005678"], "2 tvartas, A sekcija");
  assert.equal(env.cards.getAnimalPen(env.getA().animals[aKey]), "2 tvartas, A sekcija");

  // Re-import ŽUDC Word file -> MUST preserve cardMeta, repro AND pen!
  vm.runInContext(`
    current = {
      fileName: "naujas_sarasas.docx",
      reportDate: "2027-01-02",
      header: { "laikytojas": "Ūkis 1", "valda": "ukis1" },
      animals: [{ number: "LT00005678", name: "Zylė", sex: "Patelė", birth_date: "2022-05-01" }]
    };
  `, env.ctx);
  env.els["save"].onclick();
  const afterImport = env.getA().animals[aKey];
  assert.equal(afterImport.repro.events.length, 1, "ŽUDC re-importas privalo išsaugoti reprodukcijos įrašus");
  assert.equal(afterImport.pen, "2 tvartas, A sekcija", "ŽUDC re-importas privalo išsaugoti gardą");
  assert.equal(afterImport.cardMeta.tags, "Spardosi", "ŽUDC re-importas privalo išsaugoti kortelės žymas");

  // Delete repro event
  const evId = afterImport.repro.events[0].id;
  assert.equal(env.cards.deleteAnimalReproEvent(aKey, evId), true);
  assert.equal(env.getA().animals[aKey].repro.events.length, 0);
}

// 5. vetas3.html wiring & script load order check
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  const idxRepro = html.indexOf('js/animal-repro.js?v=20270102-card1');
  const idxAnimals = html.indexOf('js/animals.js?v=20270102-card1');
  assert.ok(idxRepro > 0 && idxAnimals > idxRepro, "animal-repro.js turi būti įkeliamas prieš animals.js");
  assert.ok(html.includes('id="animal-card-repro"'));
  assert.ok(html.includes('id="animal-card-health"'));
  assert.ok(html.includes('id="animal-card-pen"'));
  assert.ok(html.includes('id="animal-card-quick-jump"'));
  assert.ok(html.includes('id="animal-card-badges"'));
}

console.log("OK animal-repro");
