const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "vetas3.html"), "utf8");

const nodes = new Map();
class Element {
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    this.value = "";
    this.checked = false;
    this.children = [];
    this.style = {};
    this.dataset = {};
    this._text = "";
    this._classes = new Set();
    this.classList = {
      add: (...c) => c.forEach(x => this._classes.add(x)),
      remove: (...c) => c.forEach(x => this._classes.delete(x)),
      contains: c => this._classes.has(c),
      toggle: (c, force) => {
        const add = force === undefined ? !this._classes.has(c) : Boolean(force);
        add ? this._classes.add(c) : this._classes.delete(c);
        return add;
      }
    };
  }
  set value(v) { this._value = String(v ?? ""); }
  get value() { return this._value || ""; }
  set textContent(v) { this._text = String(v ?? ""); this.children = []; }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(""); }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this._classes].join(" "); }
  get options() { return this.children.filter(c => c.tagName === "OPTION"); }
  appendChild(c) { this.children.push(c); return c; }
  setAttribute(k, v) { this[k] = v; }
  scrollIntoView() {}
  querySelectorAll() { return []; }
  querySelector() { return null; }
  addEventListener() {}
  dispatchEvent() { return true; }
  remove() {}
  click() { if (!this.disabled) this.onclick?.(); }
}

for (const match of html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bid="([^"]+)"[^>]*>/gi)) {
  const e = new Element(match[1]);
  const cls = match[0].match(/class="([^"]+)"/);
  if (cls) e.className = cls[1];
  nodes.set(match[2], e);
}

const catSel = nodes.get("t-animal-category");
for (const [val, txt] of [
  ["", "Automatiškai pagal rūšį ir amžių"],
  ["cattle_dairy", "Galvijai – pieniniai"],
  ["cattle_beef", "Galvijai – mėsiniai"],
  ["cattle_under_1y", "Galvijai – jaunesni nei 1 metų"],
  ["sheep", "Avys"]
]) {
  const o = new Element("option");
  o.value = val;
  o.textContent = txt;
  catSel.appendChild(o);
}

const condSel = nodes.get("t-condition");
for (const val of ["Patenkinama", "Kliniškai sveikas", "Vidutinė", "Sunki", "Įvairi"]) {
  const o = val === "Kliniškai sveikas"
    ? (nodes.get("t-cond-opt-healthy") || new Element("option"))
    : (val === "Įvairi" ? (nodes.get("t-cond-opt-mixed") || new Element("option")) : new Element("option"));
  o.value = val;
  o.textContent = val;
  condSel.appendChild(o);
}
condSel.value = "Patenkinama";

const outSel = nodes.get("t-outcome");
for (const val of ["Gydoma", "Atlikta", "Pasveiko", "Nugaišo", "Išvežtas į skerdyklą"]) {
  const o = new Element("option");
  o.value = val;
  o.textContent = val;
  outSel.appendChild(o);
}
outSel.value = "Gydoma";

const ls = new Map();
const alerts = [];
const spoken = [];

const ctx = vm.createContext({
  console,
  Event: class Event { constructor(type) { this.type = type; } },
  alert: m => alerts.push(m),
  confirm: () => true,
  localStorage: {
    getItem: k => ls.get(k) ?? null,
    setItem: (k, v) => ls.set(k, String(v)),
    removeItem: k => ls.delete(k)
  },
  document: {
    readyState: "complete",
    getElementById: id => nodes.get(id) || null,
    createElement: t => new Element(t),
    createElementNS: (_ns, t) => new Element(t),
    createTextNode: t => { const e = new Element(); e.textContent = t; return e; },
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {}
  },
  setTimeout: () => 0,
  clearTimeout: () => {},
  navigator: { onLine: false }
});
ctx.window = ctx;

const run = s => vm.runInContext(s, ctx);
const load = name => run(fs.readFileSync(path.join(root, "js", name + ".js"), "utf8"));

load("app-core");
load("animals");
load("withdrawals");
load("opened-vials");
load("diagnoses-udder");
load("treatments");
run("renderM=()=>{};renderT=()=>{};renderN=()=>{};renderA=()=>{};renderMultiAnimalPicker=()=>{};syncTreatForm=()=>{};syncFarmSelectors=()=>{};renderUdderWidgetUi=()=>{};");
load("voice-input");
load("voice-treatment");

run(`
  localStorage.setItem(STORE_A, JSON.stringify({
    farms: {
      f1: { id: "f1", holder: "Bandomasis Žaliasis Ūkis", holding: "LT111111" },
      f2: { id: "f2", holder: "Bandomasis Šiaurės Ūkis", holding: "LT222222" }
    },
    animals: {
      "f1::LT000011114567": { farm_id: "f1", number: "LT000011114567", name: "Marga", species: "Galvijas", sex: "Patelė", breed: "Lietuvos juodmargiai", birth_date: "2022-05-10" },
      "f1::LT000022228910": { farm_id: "f1", number: "LT000022228910", name: "Žvaigždė", species: "Galvijas", sex: "Patelė", breed: "Holšteinai", birth_date: "2023-01-15" },
      "f1::LT000033330123": { farm_id: "f1", number: "LT000033330123", name: "Pirma", species: "Galvijas", sex: "Patelė", birth_date: "2024-03-01" },
      "f1::LT000044440123": { farm_id: "f1", number: "LT000044440123", name: "Antra", species: "Galvijas", sex: "Patinas", birth_date: "2024-04-01" }
    }
  }));

  localStorage.setItem(STORE_M, JSON.stringify({
    batches: {
      b_amox1: { id: "b_amox1", med_key: "amox", name: "Amoxicillin 150 mg/ml", serial: "SER01", owner: "vet", kind: "receptinis", expiry: "2099-12-31", unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 100, qty_received: 100 },
      b_amox2: { id: "b_amox2", med_key: "amox", name: "Amoxicillin 150 mg/ml", serial: "SER02", owner: "vet", kind: "receptinis", expiry: "2099-12-31", unit: "ml", pack_size: 100, pack_unit: "ml", qty_left: 200, qty_received: 200 },
      b_narc:  { id: "b_narc", med_key: "ket", name: "Ketaminas 100 mg/ml", serial: "NAR01", owner: "vet", kind: "narkotinis", expiry: "2099-12-31", unit: "ml", pack_size: 50, pack_unit: "ml", qty_left: 50, qty_received: 50 }
    },
    catalog: {
      amox: { name: "Amoxicillin 150 mg/ml", kind: "receptinis", withdrawalRules: [{ id: "r1", species: "Galvijas", route: "į raumenis (i/m)", production: "Pienas", duration: 72, unit: "hours", source: "manual" }] },
      ket: { name: "Ketaminas 100 mg/ml", kind: "narkotinis", withdrawalRules: [] }
    },
    movements: []
  }));

  localStorage.setItem(STORE_T, JSON.stringify({ treatments: [] }));
  localStorage.setItem(STORE_N, JSON.stringify({ pending: [], withdrawals: [], corrections: [] }));
  localStorage.setItem(VETSTORE, "Dr. Testinis Gydytojas");
`);

const vt = run("window.vetVoiceTreatment");
assert.ok(vt, "vetVoiceTreatment must load cleanly alongside voice-input");
assert.equal(vt.FULL_STEPS.length, 26, "All 26 treatment fields + review must be covered");

// 1. Parser checks
assert.equal(vt.parseLithuanianNumber("dvidešimt penki"), 25);
assert.equal(vt.parseLithuanianNumber("penkiolika kablelis penki"), 15.5);
assert.equal(vt.parseLithuanianNumber("du ir pusė"), 2.5);
assert.equal(vt.parseLithuanianNumber("du su puse"), 2.5);
assert.equal(vt.parseLithuanianNumber("pusantro"), 1.5);
assert.equal(vt.parseLithuanianNumber("penki penki"), 55);
assert.equal(vt.parseLithuanianNumber("penkiasdešimt penki"), 55);
assert.equal(vt.parseLithuanianNumber("39 kablelis aštuoni"), 39.8);
assert.equal(vt.parseLithuanianNumber("trys devyni kablelis aštuoni"), 39.8);
assert.equal(vt.parseLithuanianNumber("penki kablelis nulis penki"), 5.05);
assert.equal(vt.extractSpokenDigits("penki, penki, šeši, septyni"), "5567");
assert.equal(vt.extractSpokenDigits("penkiasdešimt penki šeši septyni"), "5567");
assert.equal(vt.extractSpokenDigits("nulis penki du trys keturi"), "05234");
assert.equal(vt.normalizeSpokenNumbersInText("penki penki ml"), "55 ml");
assert.equal(vt.normalizeSpokenNumbersInText("penkiolika kablelis penki ml vienai karvei"), "15,5 ml vienai karvei");
assert.equal(vt.normalizeSpokenNumbersInText("keturiasdešimt du mėnesiai"), "42 mėnesiai");
assert.equal(vt.normalizeSpokenNumbersInText("pieno neišpilti tris dienas"), "pieno neišpilti 3 dienas");
assert.equal(vt.normalizeSpokenNumbersInText("pirma laktacija, DU ketvirtis"), "pirma laktacija, DU ketvirtis");
assert.deepEqual([...vt.parseUdderQuarters("kairys užpakalinis ir dešinys priekinis")], ["DP", "KU"]);
assert.deepEqual([...vt.parseUdderQuarters("visi keturi")], ["KP", "DP", "KU", "DU"]);
assert.deepEqual([...vt.parseUdderQuarters("1 3")], ["KP", "KU"]);
assert.deepEqual([...vt.parseUdderQuarters("vienas, du")], ["KP", "DP"]);
assert.deepEqual([...vt.parseUdderQuarters("vienas trys")], ["KP", "KU"]);
assert.deepEqual([...vt.parseUdderQuarters("pirmas ir ketvirtas")], ["KP", "DU"]);
assert.deepEqual([...vt.parseUdderQuarters("13")], ["KP", "KU"]);
assert.deepEqual([...vt.parseUdderQuarters("1234")], ["KP", "DP", "KU", "DU"]);
assert.deepEqual([...vt.parseUdderQuarters("24")], ["DP", "DU"]);

assert.equal(vt.formatAnimalNumberShort("LT000011114567"), "14567");
assert.equal(vt.formatAnimalNumberShort("LT000012300421"), "00421");
assert.equal(vt.formatAnimalNumberShort("3 gardas"), "3 gardas");
assert.equal(vt.formatAnimalNumberForSpeech("LT000012300421", false), "0 0 4 2 1");
assert.equal(vt.formatAnimalNumberForSpeech("LT000012300421", true), "LT 0 0 0 0 1 2 3 0 0 4 2 1");
assert.deepEqual([...vt.splitMultiAnimalQueries("4567 ir 8910")], ["4567", "8910"]);
assert.deepEqual([...vt.splitMultiAnimalQueries("4567, 8910")], ["4567", "8910"]);
assert.deepEqual([...vt.splitMultiAnimalQueries("4 5 6 7 8")], ["4 5 6 7 8"]);
assert.deepEqual([...vt.splitMultiAnimalQueries("3 gardas ir tvartas")], ["3 gardas ir tvartas"]);

const refNow = new Date(2026, 11, 29, 9, 15, 0);
assert.equal(vt.parseLithuanianDate("šiandien", refNow), "2026-12-29");
assert.equal(vt.parseLithuanianDate("vakar", refNow), "2026-12-28");
assert.equal(vt.parseLithuanianDate("prieš penkias dienas", refNow), "2026-12-24");
assert.equal(vt.parseLithuanianTime("dabar", refNow), "09:15");
assert.equal(vt.parseLithuanianTime("aštuonios trisdešimt", refNow), "08:30");
assert.equal(vt.parseLithuanianTime("aštuonios valandos penkiolika", refNow), "08:15");

// 2. Full 26-field walkthrough testing explicit advance (default autoAdvance=false), multi-pause append, trailing "toliau", and ultra-short prompts
const ctrl = vt.createController({
  api: run("window.vetTreatmentFormApi"),
  getEl: id => nodes.get(id) || null,
  speak: txt => spoken.push(txt),
  now: () => refNow
});

let r = ctrl.start("full");
assert.equal(r.stepId, "farm");
assert.equal(r.reply, "Ūkis.", "Prompt must be ultra-short with no verbose examples");
assert.equal(ctrl.getSnapshot().autoAdvance, false, "Default must NEVER jump away automatically");

// Speaking farm stays on farm until user says "toliau"
r = ctrl.handleCommand("Žaliasis ūkis");
assert.equal(nodes.get("t-farm").value, "f1");
assert.equal(r.stepId, "farm", "Must stay on farm until user says toliau");
r = ctrl.handleCommand("toliau");
assert.equal(r.stepId, "date");

// Trailing "toliau" in one breath writes value AND advances
r = ctrl.handleCommand("šiandien toliau");
assert.equal(nodes.get("t-date").value, "2026-12-29");
assert.equal(r.stepId, "dose_time");

r = ctrl.handleCommand("08:30 toliau");
assert.equal(nodes.get("t-dose-time").value, "08:30");
assert.equal(r.stepId, "animal");

// Ambiguous animal -> short 5 digits spoken, "visas numeris" reads full candidates -> pick first -> clear -> multi-animal & bare "pridėti gyvulį" -> manual fallback -> restore
r = ctrl.handleCommand("0123");
assert.match(r.reply, /Radau 2 gyvulius/);
assert.match(r.reply, /30123/);
assert.ok(!r.reply.includes("LT000033330123"), "Default animal reply must speak only last 5 digits");
assert.match(spoken[spoken.length - 1], /3 0 1 2 3/);
r = ctrl.handleCommand("visas numeris");
assert.match(r.reply, /LT000033330123/);
assert.match(spoken[spoken.length - 1], /LT 0 0 0 0 3 3 3 3 0 1 2 3/);
r = ctrl.handleCommand("pirmas");
assert.equal(nodes.get("t-animal-num").value, "LT000033330123");
assert.equal(r.reply, "Gyvulys: 30123.");
assert.equal(spoken[spoken.length - 1], "Gyvulys: 3 0 1 2 3.");
assert.equal(r.stepId, "animal");
r = ctrl.handleCommand("visas numeris");
assert.equal(r.reply, "Visas numeris: LT000033330123.");
assert.equal(spoken[spoken.length - 1], "Visas numeris: LT 0 0 0 0 3 3 3 3 0 1 2 3.");

ctrl.handleCommand("išvalyk");
// Multiple animals in one phrase ("4567 ir 8910") + bare "dar" (must NOT wipe!) + next number + dropped "dar" (must still append, NEVER wipe!) + noise protection + "nuimk paskutinį" + explicit "pakeisk"
r = ctrl.handleCommand("4567 ir 8910");
assert.equal(nodes.get("t-animal-num").value, "LT000011114567, LT000022228910");
assert.match(r.reply, /14567, 28910/);
r = ctrl.handleCommand("dar");
assert.equal(r.reply, "Pridėk gyvulį.");
assert.equal(nodes.get("t-animal-num").value, "LT000011114567, LT000022228910", "Bare 'dar' must NEVER wipe existing animals");
r = ctrl.handleCommand("30123");
assert.equal(nodes.get("t-animal-num").value, "LT000011114567, LT000022228910, LT000033330123");
assert.match(r.reply, /30123.*iš viso 3/);
// Even if Android swallows "dar" completely, saying another number appends without wiping!
r = ctrl.handleCommand("40123");
assert.equal(nodes.get("t-animal-num").value, "LT000011114567, LT000022228910, LT000033330123, LT000044440123");
// Random barn noise without digits must NOT wipe or pollute selected animals
r = ctrl.handleCommand("hmm žiūriu");
assert.match(r.reply, /išsaugoti/);
assert.equal(nodes.get("t-animal-num").value, "LT000011114567, LT000022228910, LT000033330123, LT000044440123");
// "nuimk paskutinį" removes ONLY the last animal
r = ctrl.handleCommand("nuimk paskutinį");
assert.match(r.reply, /40123.*Liko: 3/);
assert.equal(nodes.get("t-animal-num").value, "LT000011114567, LT000022228910, LT000033330123");
// Explicit "pakeisk 4567" replaces intentionally
r = ctrl.handleCommand("pakeisk 4567");
assert.equal(nodes.get("t-animal-num").value, "LT000011114567");

ctrl.handleCommand("išvalyk");
r = ctrl.handleCommand("keturi penki šeši septyni");
assert.equal(nodes.get("t-animal-num").value, "LT000011114567");
r = ctrl.handleCommand("pridėti gyvulį 8910");
assert.match(nodes.get("t-animal-num").value, /LT000022228910/);
ctrl.handleCommand("išvalyk");
// Manual fallback converts spoken number words ("penki penki" -> "55")
r = ctrl.handleCommand("penki penki");
assert.equal(nodes.get("t-animal-num").value, "55");
r = ctrl.handleCommand("3 gardas");
assert.equal(nodes.get("t-animal-num").value, "3 gardas");
r = ctrl.handleCommand("4567 toliau");
assert.equal(nodes.get("t-animal-num").value, "LT000011114567");
assert.equal(r.stepId, "species_sex");

ctrl.handleCommand("toliau"); // species_sex -> withhold_species
ctrl.handleCommand("toliau"); // withhold_species -> animal_category
r = ctrl.handleCommand("pieniniai toliau");
assert.equal(nodes.get("t-animal-category").value, "cattle_dairy");
r = ctrl.handleCommand("42 mėn. toliau");
assert.equal(nodes.get("t-age").value, "42 mėn.");
r = ctrl.handleCommand("vakar toliau");
assert.equal(nodes.get("t-onset").value, "2026-12-28");

// New fields on main: condition, multi-pause append on state comment, temp, tests, multi-pause append on diagnosis, udder_quarters
assert.equal(r.stepId, "condition");
r = ctrl.handleCommand("vidutinė toliau");
assert.equal(nodes.get("t-condition").value, "Vidutinė");
assert.equal(r.stepId, "state");

// Multi-pause dictation on free-text field appends cleanly without jumping away!
r = ctrl.handleCommand("Vangi");
assert.equal(r.stepId, "state");
assert.equal(nodes.get("t-state").value, "Vangi");
r = ctrl.handleCommand("prastas apetitas toliau");
assert.equal(nodes.get("t-state").value, "Vangi prastas apetitas");
assert.equal(r.stepId, "temp");

r = ctrl.handleCommand("trisdešimt devyni kablelis aštuoni toliau");
assert.equal(nodes.get("t-temp").value, "39,8");
assert.equal(r.stepId, "tests");

r = ctrl.handleCommand("CMT testas +++ toliau");
assert.equal(nodes.get("t-tests").value, "CMT testas +++");
assert.equal(r.stepId, "diagnosis");

// Multi-pause append on diagnosis
r = ctrl.handleCommand("Klinikinis");
assert.equal(r.stepId, "diagnosis");
r = ctrl.handleCommand("mastitas toliau");
assert.equal(nodes.get("t-diag").value, "Klinikinis mastitas");
assert.equal(r.stepId, "udder_quarters");

// Multi-pause numeric udder quarters: "1" then "3" merges to KP + KU, clear resets, then "3 toliau" selects KU
r = ctrl.handleCommand("1");
assert.deepEqual([...run("window.vetTreatmentFormApi.getUdderQuarters()")], ["KP"]);
assert.equal(r.stepId, "udder_quarters");
r = ctrl.handleCommand("3");
assert.deepEqual([...run("window.vetTreatmentFormApi.getUdderQuarters()")], ["KP", "KU"]);
ctrl.handleCommand("išvalyk");
assert.deepEqual([...run("window.vetTreatmentFormApi.getUdderQuarters()")], []);
r = ctrl.handleCommand("3 toliau");
assert.deepEqual([...run("window.vetTreatmentFormApi.getUdderQuarters()")], ["KU"]);
assert.equal(r.stepId, "med_batch");

// Warehouse batch safety + phonetic match + disambiguation
r = ctrl.handleCommand("Stebuklingas vaistas 999");
assert.match(r.reply, /neišsigalvoju/i);
assert.equal(run("tMedRows.length"), 0);

r = ctrl.handleCommand("amoksisilin");
assert.match(r.reply, /Radau kelias partijas/);
r = ctrl.handleCommand("antras toliau");
assert.equal(run("tMedRows[0].batchId"), "b_amox2");
assert.equal(r.stepId, "med_qty");

r = ctrl.handleCommand("penkiolika kablelis penki toliau");
assert.equal(run("tMedRows[0].qty"), "15.5");
r = ctrl.handleCommand("į raumenis toliau");
assert.equal(run("tMedRows[0].route"), "į raumenis (i/m)");
r = ctrl.handleCommand("15,5 ml vienai karvei toliau");
assert.equal(run("tMedRows[0].dose"), "15,5 ml vienai karvei");
r = ctrl.handleCommand("3 kartai toliau");
assert.equal(run("tMedRows[0].courseDays"), "3");
assert.equal(run("tMedRows[0].courseMode"), "doses");
r = ctrl.handleCommand("kas 12 valandų toliau");
assert.equal(run("tMedRows[0].intervalHours"), "12");
r = ctrl.handleCommand("perduota tęstiniam gydymui toliau");
assert.equal(run("tMedRows[0].usageType"), "testinis");

// Second medicine (narcotic)
r = ctrl.handleCommand("pridėti vaistą");
assert.equal(r.activeMedIndex, 1);
ctrl.handleCommand("ketaminas toliau");
assert.equal(run("tMedRows[1].batchId"), "b_narc");
ctrl.handleCommand("10");

// Inline jump + value to withhold, outcome select, vet (stays on vet, does NOT auto-open review!)
ctrl.handleCommand("išlauka pieno neišpilti 3 dienas");
assert.equal(nodes.get("t-withhold").value, "pieno neišpilti 3 dienas");
ctrl.handleCommand("baigtis gydoma");
assert.equal(nodes.get("t-outcome").value, "Gydoma");
ctrl.handleCommand("gydytojas Dr. Testinis Gydytojas");
assert.equal(nodes.get("t-vet").value, "Dr. Testinis Gydytojas");
assert.equal(run("window.vetTreatmentFormApi.isReviewOpen()"), false, "Setting vet must NOT auto-open review when autoAdvance=false");

// Voice sourced flag set for draft 🎤 badge
assert.equal(run("tVoiceSourced"), true, "Voice guide must mark tVoiceSourced = true");

// Read-back full summary
r = ctrl.handleCommand("perskaityk viską");
assert.match(r.reply, /39,8 °C/);
assert.match(r.reply, /KU/);
assert.match(r.reply, /Amoxicillin 150 mg\/ml/);

// Safety gates: cannot commit before review; opening review then editing invalidates stale review; "taip"/"gerai" never commit
r = ctrl.handleCommand("patvirtinu ir nurašau");
assert.match(r.reply, /Pirmiausia pasakyk „peržiūra“/);
assert.equal(run("loadT().treatments.length"), 0);

r = ctrl.handleCommand("peržiūra");
assert.equal(run("window.vetTreatmentFormApi.isReviewOpen()"), true);
ctrl.handleCommand("baigtis pasveiko");
assert.equal(nodes.get("t-outcome").value, "Pasveiko");
assert.equal(run("window.vetTreatmentFormApi.isReviewOpen()"), false, "Edit must invalidate stale review");

r = ctrl.handleCommand("patvirtinu ir nurašau");
assert.match(r.reply, /Pirmiausia pasakyk „peržiūra“/);
assert.equal(run("loadT().treatments.length"), 0);
assert.equal(run("loadM().batches.b_amox2.qty_left"), 200);

r = ctrl.handleCommand("peržiūra");
assert.equal(run("window.vetTreatmentFormApi.isReviewOpen()"), true);
ctrl.handleCommand("taip");
ctrl.handleCommand("gerai");
assert.equal(run("loadT().treatments.length"), 0);

// Explicit confirm on open review commits treatment, deducts regular med, reserves narcotic in pending queue
r = ctrl.handleCommand("patvirtinu ir nurašau");
assert.equal(run("loadT().treatments.length"), 1);
assert.equal(run("loadT().treatments[0].input_source"), "voice", "Saved treatment must preserve input_source='voice' badge");
assert.ok(run("loadT().treatments[0].voice_transcript"), "Saved treatment must store voice_transcript");
assert.equal(run("loadM().batches.b_amox2.qty_left"), 184.5);
assert.equal(run("loadM().batches.b_narc.qty_left"), 50);
assert.equal(run("loadN().pending.length"), 1);
assert.equal(alerts.length, 0, "Unexpected alerts: " + JSON.stringify(alerts));

// 3. Multi-animal group treatment walkthrough: plural conditions ("klinikiškai sveiki"), hidden temp skipped, group udder quarters, plural outcome
r = ctrl.handleCommand("Žaliasis ūkis toliau");
assert.equal(nodes.get("t-farm").value, "f1");
ctrl.handleCommand("šiandien toliau");
ctrl.handleCommand("09:00 toliau");
r = ctrl.handleCommand("4567 ir 8910 toliau");
assert.equal(run("window.vetTreatmentFormApi.getSelectedAnimals().length"), 2);
// In group mode, t-cond-opt-healthy switches to "Kliniškai sveiki"
assert.equal(nodes.get("t-cond-opt-healthy").value, "Kliniškai sveiki");

r = ctrl.handleCommand("būklė klinikiškai sveiki");
assert.equal(nodes.get("t-condition").value, "Kliniškai sveiki", "Must recognize 'klinikiškai sveiki' and pick live plural select option");
assert.match(r.reply, /Kliniškai sveiki/);

r = ctrl.handleCommand("kliniškai sveiki toliau");
assert.equal(nodes.get("t-condition").value, "Kliniškai sveiki");
assert.equal(r.stepId, "state");

// Stepping "toliau" from state in group mode MUST skip hidden temp step straight to tests
r = ctrl.handleCommand("toliau");
assert.equal(r.stepId, "tests", "Group mode must skip hidden temp field");
r = ctrl.handleCommand("temperatūra 39,5");
assert.match(r.reply, /Grupiniam gydymui temperatūra nerašoma/);

// Udder quarters in group mode must apply to EVERY selected cow (not __single__)
r = ctrl.handleCommand("diagnozė klinikinis mastitas toliau");
assert.equal(r.stepId, "udder_quarters");
r = ctrl.handleCommand("1 3");
assert.deepEqual([...run("window.vetTreatmentFormApi.getUdderQuarters()")], ["KP", "KU"]);
assert.deepEqual([...run('tUdderQuartersByAnimal["f1::LT000011114567"]')], ["KP", "KU"]);
assert.deepEqual([...run('tUdderQuartersByAnimal["f1::LT000022228910"]')], ["KP", "KU"]);

// Plural outcome ("atlikti", "gydomi")
r = ctrl.handleCommand("baigtis atlikti");
assert.equal(nodes.get("t-outcome").value, "Atlikta");
r = ctrl.handleCommand("baigtis gydomi");
assert.equal(nodes.get("t-outcome").value, "Gydoma");

// Last treatment readout ("paskutinis gydymas") and strict replace vs add med ("keisti vaistą" vs "pridėti vaistą")
r = ctrl.handleCommand("paskutinis gydymas");
assert.match(r.reply, /Paskutinis gydymas/i, "Must read aloud previous treatment for selected animal");
assert.match(r.reply, /Amoxicillin 150 mg\/ml/, "Must include medication from previous treatment");

r = ctrl.handleCommand("vaistas ketaminas");
assert.equal(run("tMedRows.length"), 1);
assert.equal(run("tMedRows[0].batchId"), "b_narc");
r = ctrl.handleCommand("keisti vaistą amoksisilin");
assert.equal(run("tMedRows.length"), 1, "keisti vaistą must NOT add a second med row");
r = ctrl.handleCommand("antras");
assert.equal(run("tMedRows.length"), 1, "choosing disambiguation after keisti vaistą must replace active row");
assert.equal(run("tMedRows[0].batchId"), "b_amox2");

// Pause / Sleep mode: ignores colleague chatter & accidental commands until explicit 2-word wake phrase
const stepBeforePause = ctrl.getSnapshot().stepId;
const diagBeforePause = nodes.get("t-diag").value;
r = ctrl.handleCommand("pauzė");
assert.equal(r.state.paused, true, "pauzė must enable pause mode");
assert.equal(r.state.active, true, "pauzė must keep guide active without disconnecting");

r = ctrl.handleCommand("diagnozė visai kita liga");
assert.equal(r.ignoredWhilePaused, true, "speech while paused must be ignored");
assert.equal(nodes.get("t-diag").value, diagBeforePause, "diag must NOT change while paused");
r = ctrl.handleCommand("toliau");
assert.equal(r.ignoredWhilePaused, true);
assert.equal(ctrl.getSnapshot().stepId, stepBeforePause, "step must NOT change while paused");
r = ctrl.handleCommand("klausyk");
assert.equal(r.ignoredWhilePaused, true, "single casual word 'klausyk' must NOT wake up mic");

r = ctrl.handleCommand("gerai ačiū diktuojam toliau");
assert.equal(r.state.paused, false, "2-word wake phrase must resume dictation");
assert.equal(r.stepId, stepBeforePause, "must resume on exact same step");

// Palauk also pauses, and stop still shuts down cleanly even while paused
assert.equal(ctrl.handleCommand("palauk").state.paused, true);
r = ctrl.handleCommand("stop");
assert.equal(r.state.active, false);
assert.equal(r.state.paused, false);

// Verify vetas3.html wiring keeps BOTH voice-input and voice-treatment intact
assert.ok(html.includes('id="t-voice-panel"'));
assert.ok(html.includes('id="t-vguide-bar"'));
assert.ok(html.includes('id="t-vguide-pause"'));
assert.ok(html.includes('id="t-vguide-auto"'));
assert.ok(html.includes('js/treatments.js?v=20261230-kaskada1'));
assert.ok(html.includes('js/voice-input.js?v=20261229-voice4'));
assert.ok(html.includes('js/voice-treatment.js?v=20270102-guide8'));

console.log("PASS: voice-treatment (26 fields + group mode) — short prompts, no premature jump, multi-pause append, trailing toliau, udder quarters, plural group conditions, 🎤 badge, stale-review & narcotic safety.");
