const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function makeSvgNode(ns, tag) {
  const attrs = {};
  const node = {
    ns,
    tag,
    attrs,
    style: {},
    children: [],
    textContent: "",
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return attrs[k]; },
    appendChild(c) { this.children.push(c); return c; }
  };
  return node;
}

const ctx = vm.createContext({
  console,
  window: {},
  document: {
    createElementNS: (ns, tag) => makeSvgNode(ns, tag)
  }
});
ctx.globalThis = ctx;

const code = fs.readFileSync(path.join(ROOT, "js", "diagnoses-udder.js"), "utf8");
vm.runInContext(code, ctx, { filename: "js/diagnoses-udder.js" });
const du = ctx.window.vetDiagnosesUdder;
assert.ok(du, "vetDiagnosesUdder turi būti eksportuotas");

// 1. Gyvulio grupės nustatymas (calf / cow / heifer / bull / non-cattle -> null)
{
  assert.equal(du.detectCattleGroup({ species: "Galvijas", sex: "Patinas", ageMonths: 3 }), "calf");
  assert.equal(du.detectCattleGroup({ species: "Galvijas", sex: "Patelė", ageMonths: 5 }), "calf");
  assert.equal(du.detectCattleGroup({ species: "Galvijas", sex: "Patelė", ageMonths: 36 }), "cow");
  assert.equal(du.detectCattleGroup({ species: "Galvijas", sex: "Patelė", ageMonths: 20, calvings: 1 }), "cow");
  assert.equal(du.detectCattleGroup({ species: "Galvijas", sex: "Patelė", ageMonths: 14, calvings: 0 }), "heifer");
  assert.equal(du.detectCattleGroup({ species: "Galvijas", sex: "Patinas", ageMonths: 14 }), "bull");
  assert.equal(du.detectCattleGroup({ species: "Kiaulė", sex: "Patelė", ageMonths: 12 }), null);
  assert.equal(du.detectCattleGroup({ species: "Avis", sex: "Patelė", ageMonths: 24 }), null);
  assert.equal(du.detectCattleGroup({ categoryVal: "pigs_fattening" }), null);
}

// 2. TOP dažniausios diagnozės pagal grupę + fiziologiškai netinkančių filtravimas
{
  const cowTop = du.getTopDiagnosesForGroup("cow").map(d => d.label);
  assert.equal(cowTop.length, 6);
  assert.ok(cowTop.includes("Klinikinis mastitas"));
  assert.ok(cowTop.includes("Selektyvus užtrūkinimas (be antibiotikų)"));
  assert.ok(cowTop.includes("Parezė po veršiavimosi (Hipokalcemija)"));

  const calfTop = du.getTopDiagnosesForGroup("calf").map(d => d.label);
  assert.equal(calfTop.length, 6);
  assert.ok(calfTop.includes("Ūminė dispepsija / diarėja"));
  assert.ok(calfTop.includes("Bronchopneumonija"));

  const heiferTop = du.getTopDiagnosesForGroup("heifer").map(d => d.label);
  assert.equal(heiferTop.length, 5);
  assert.ok(heiferTop.includes("Veršingumo tyrimas"));

  const bullTop = du.getTopDiagnosesForGroup("bull").map(d => d.label);
  assert.equal(bullTop.length, 5);
  assert.ok(bullTop.includes("Kastracija"));

  // Buliui mastitas ir metritas turi būti pašalinti iš katalogo rezultatų
  const bullCat = du.getCatalogForGroup("bull", "mastit");
  assert.equal(bullCat.suitable.length, 0);
  assert.equal(bullCat.other.length, 0, "fiziologiškai netinkamas mastitas buliui paslepiamas");

  const bullSearch = du.getCatalogForGroup("bull", "urolit");
  assert.equal(bullSearch.suitable.length, 1);
  assert.ok(bullSearch.suitable[0].label.includes("urolitiazė"));
}

// 3. Tešmens diagnozės atpažinimas ir ketvirčių prierašas skliausteliuose
{
  assert.equal(du.isUdderDiagnosis("Klinikinis mastitas"), true);
  assert.equal(du.isUdderDiagnosis("Selektyvus užtrūkinimas (be antibiotikų)"), true);
  assert.equal(du.isUdderDiagnosis("Tešmens / spenio trauma"), true);
  assert.equal(du.isUdderDiagnosis("Bronchopneumonija"), false);

  assert.equal(
    du.applyUdderQuartersToDiagnosis("Klinikinis mastitas", ["KU"]),
    "Klinikinis mastitas (kairysis užpakalinis ketvirtis)"
  );
  assert.equal(
    du.applyUdderQuartersToDiagnosis("Klinikinis mastitas (kairysis užpakalinis ketvirtis)", ["DU", "KP"]),
    "Klinikinis mastitas (kairysis priekinis, dešinysis užpakalinis ketvirčiai)"
  );
  // Neištrina nesusijusių skliaustelių "(be antibiotikų)"
  assert.equal(
    du.applyUdderQuartersToDiagnosis("Selektyvus užtrūkinimas (be antibiotikų)", ["KP", "DP", "KU", "DU"]),
    "Selektyvus užtrūkinimas (be antibiotikų) (kairysis priekinis, dešinysis priekinis, kairysis užpakalinis, dešinysis užpakalinis ketvirčiai)"
  );
  assert.equal(
    du.applyUdderQuartersToDiagnosis("Selektyvus užtrūkinimas (be antibiotikų) (kairysis priekinis ketvirtis)", []),
    "Selektyvus užtrūkinimas (be antibiotikų)"
  );
  assert.deepEqual(
    Array.from(du.parseUdderQuartersFromDiagnosis("Klinikinis mastitas (kairysis priekinis, dešinysis užpakalinis ketvirčiai)")),
    ["KP", "DU"]
  );
}

// 4. SVG valdiklis (96x96 interaktyvus su raidėmis ir 22x22 miniatiūra be raidžių)
{
  const toggled = [];
  const svg96 = du.createUdderQuarterSvg(["KU"], q => toggled.push(q), { size: 96, showLabels: true });
  assert.equal(svg96.attrs.width, "96");
  assert.equal(svg96.attrs.height, "96");
  assert.equal(svg96.children.length, 4);
  const kuGroup = svg96.children.find(g => g.attrs["data-quarter"] === "KU");
  const kpGroup = svg96.children.find(g => g.attrs["data-quarter"] === "KP");
  assert.equal(kuGroup.children[0].attrs.fill, "#111827", "pažymėtas ketvirtis juodas");
  assert.equal(kuGroup.children[1].attrs.fill, "#ffffff", "pažymėto ketvirčio tekstas baltas");
  assert.equal(kpGroup.children[0].attrs.fill, "#ffffff", "nepažymėtas ketvirtis baltas");
  assert.equal(kpGroup.children[1].attrs.fill, "#111827", "nepažymėto ketvirčio tekstas tamsus");
  kuGroup.onclick({ preventDefault() {}, stopPropagation() {} });
  assert.deepEqual(toggled, ["KU"]);

  const mini = du.createUdderMiniSvg(["KP", "DU"]);
  assert.ok(mini);
  assert.equal(mini.attrs.width, "22");
  assert.equal(mini.attrs.height, "22");
  // Miniatiūra be <text> žymų (kiekviename <g> tik <path>)
  const groups = mini.children.filter(c => c.tag === "g");
  assert.equal(groups.length, 4);
  assert.ok(groups.every(g => g.children.length === 1 && g.children[0].tag === "path"));
  assert.equal(du.createUdderMiniSvg([]), null);
  // Miniatiūra PDF spausdinimui (HTML SVG)
  const miniHtml = du.createUdderMiniSvgHtml(["KP", "DU"], 18);
  assert.ok(miniHtml.includes('<svg viewBox="0 0 96 96" width="18" height="18"'));
  assert.equal((miniHtml.match(/fill="#111827"/g) || []).length, 2, "2 pažymėti ketvirčiai juodi");
  assert.equal((miniHtml.match(/fill="#ffffff"/g) || []).length, 2, "2 nepažymėti ketvirčiai balti");
  assert.equal(du.createUdderMiniSvgHtml([]), "");
}

// 5. Intramaminių vaistų atpažinimas ir švirkštukų dozavimas (1 karvė ir kelios karvės)
{
  assert.equal(du.isIntramammaryMedicine({ atcvet: "QJ51CE09" }, { unit: "vnt." }, ""), true);
  assert.equal(du.isIntramammaryMedicine({ atcvet: "QJ54AA" }, { unit: "vnt." }, ""), true);
  assert.equal(du.isIntramammaryMedicine({}, { unit: "švirkšt." }, ""), true);
  assert.equal(du.isIntramammaryMedicine({}, { unit: "ml" }, "Intramaminis vartojimas"), true);
  assert.equal(du.isIntramammaryMedicine({ atcvet: "QJ01DD90", name: "Naxcel" }, { unit: "ml" }, "s/c"), false);
  assert.equal(du.isIntramammaryMedicine({ atcvet: "QM01AE" }, { unit: "ml" }, "i/m"), false);

  // 1 karvė: 0 -> 1, 1 -> 1, 2 -> 2
  assert.equal(du.computeIntramammarySyringesPerDose({}, ["F1::LT1"]), 1);
  assert.equal(du.computeIntramammarySyringesPerDose({ "F1::LT1": ["KU"] }, ["F1::LT1"]), 1);
  assert.equal(du.computeIntramammarySyringesPerDose({ "F1::LT1": ["KP", "KU"] }, ["F1::LT1"]), 2);

  // 2 karvės: A (2 ketvirčiai) + B (4 ketvirčiai) = 6 švirkštukai vienam kartui
  const totalPerDose = du.computeIntramammarySyringesPerDose(
    { "F1::LT1": ["KP", "KU"], "F1::LT2": ["KP", "DP", "KU", "DU"] },
    ["F1::LT1", "F1::LT2"]
  );
  assert.equal(totalPerDose, 6);

  // Proporcingas paskirstymas atskiriems įrašams: 3 dozės × 6 = 18 -> 6 ir 12
  assert.deepEqual(Array.from(du.splitQtyByWeights(18, [2, 4])), [6, 12]);
}

// 6. vetas3.html integracija
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="t-diag-catalog-wrap"'));
  assert.ok(html.includes('id="t-udder-wrap"'));
  assert.ok(html.includes('js/diagnoses-udder.js?v=20261228-stage3-2'));
  assert.ok(html.includes('js/treatments.js?v=20261229-draftconfirm1'));
}

console.log("OK diagnoses-udder-stage3");
