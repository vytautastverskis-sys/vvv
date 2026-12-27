const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const source=fs.readFileSync(path.join(process.env.TEST_JS||"js","app-core.js"),"utf8");
const ctx=vm.createContext({});
vm.runInContext(source.slice(0,source.indexOf("let sTab ="))+'\nconst norm=s=>(s||"").replace(/\\s+/g," ").trim();',ctx);
const run=(expr)=>JSON.parse(vm.runInContext("JSON.stringify("+expr+")",ctx));
let a=run('deriveClassification("narkotinis",{kind:"narkotinis",rxStatus:"narkotinis"})');
assert.equal(a.rxStatus,"narkotinis");assert.equal(a.prescriptionStatus,"receptinis");assert.equal(a.controlFlags.narkotinis,true);assert.equal(a.controlFlags.tik_vet,null);assert.equal(a.restrictKeeperTransfer,true);
a=run('deriveClassification("psichotropinis",{kind:"psichotropinis",rxStatus:"psichotropinis"})');
assert.equal(a.prescriptionStatus,"receptinis");assert.equal(a.controlFlags.psichotropinis,true);assert.equal(a.restrictKeeperTransfer,false);
a=run('deriveClassification("receptinis",{rxStatus:"tik_vet"})');
assert.equal(a.controlFlags.tik_vet,true);assert.equal(a.prescriptionStatus,"receptinis");
a=run('deriveClassification("receptinis",{rxStatus:"receptinis",registryCatalog:{legal:"Narkotinis; tik veterinarijos gydytojui"}})');
assert.equal(a.controlFlags.narkotinis,true);assert.equal(a.controlFlags.tik_vet,true);
a=run('deriveClassification("receptinis",{rxStatus:"nereceptinis",registryLegal:"Narkotinis"})');
assert.equal(a.prescriptionStatus,"receptinis");assert.equal(a.classificationNeedsReview,true);
a=run('deriveClassification("receptinis",{rxStatus:"receptinis",atcvet:"QN01AA01"})');
assert.equal(a.controlFlags.narkotinis,null);assert.equal(a.controlFlags.psichotropinis,null);
a=run('deriveClassification("papildas / mineralai",{rxStatus:"netaikoma"})');
assert.equal(a.prescriptionStatus,"netaikoma");assert.equal(a.pharmaGroup,"vitaminai_mineralai");
a=run('deriveClassification("dezinfekcinis / biocidas",{rxStatus:"netaikoma"})');
assert.equal(a.pharmaGroup,"biocidas");
a=run('independentControlClassification({registryLegal:"Nepriskiriamas narkotiniams vaistams"},"","")');
assert.equal(a.controlFlags.narkotinis,null);assert.equal(a.classificationNeedsReview,true);
assert.equal(run('syncLegacyKindFromClassification("anestetikas_sedatyvas","narkotinis","")'),"narkotinis");
console.log("Independent control flags: 10 scenarios passed.");

// Card preview uses independent flags, does not mutate the record, and clears stale values.
const ledgers=fs.readFileSync(path.join(process.env.TEST_JS||"js","medicine-ledgers.js"),"utf8");
const html=fs.readFileSync("vetas3.html","utf8");
assert.match(html,/id="med-card-control-preview"/);
const previewBox={textContent:""};
ctx.$=id=>id==="med-card-control-preview"?previewBox:null;
vm.runInContext(ledgers.slice(ledgers.indexOf("function renderMedCardControlPreview("),ledgers.indexOf("function syncMedCardClassificationInputs(")),ctx);
vm.runInContext('renderMedCardControlPreview(deriveClassification("narkotinis",{rxStatus:"narkotinis"}),"Kortelės peržiūra")',ctx);
assert.match(previewBox.textContent,/Receptiškumas: Receptinis/);
assert.match(previewBox.textContent,/Narkotinis: Taip/);
assert.match(previewBox.textContent,/Tik veterinarijos gydytojui: Nenustatyta/);
vm.runInContext('renderMedCardControlPreview(independentControlClassification({registryLegal:"Narkotinis; tik veterinarijos gydytojui"},"",""),"VMVT pasiūlymo peržiūra")',ctx);
assert.match(previewBox.textContent,/Tik veterinarijos gydytojui: Taip/);
vm.runInContext('renderMedCardControlPreview(null)',ctx);
assert.doesNotMatch(previewBox.textContent,/Narkotinis: Taip/);
console.log("Card control preview: passed.");

// Stage 2B: 3 prescription statuses + 3 independent editable control flags + legacy compatibility.
assert.equal(run('PRESCRIPTION_STATUSES.length'), 3);
assert.deepEqual(run('PRESCRIPTION_STATUSES.map(x=>x.id)'), ["receptinis", "nereceptinis", "netaikoma"]);

// Narcotic + tik_vet can coexist; narcotic alone never forces official tik_vet=true.
{
  const both = run('composeLegacyRxStatus("receptinis", { narkotinis: true, tik_vet: true, psichotropinis: false })');
  assert.equal(both.error, "");
  assert.equal(both.prescriptionStatus, "receptinis");
  assert.equal(both.rxStatus, "narkotinis");
  assert.equal(both.controlFlags.narkotinis, true);
  assert.equal(both.controlFlags.tik_vet, true);
  assert.equal(both.controlFlags.psichotropinis, false);

  const narcOnly = run('composeLegacyRxStatus("receptinis", { narkotinis: true, tik_vet: null, psichotropinis: false })');
  assert.equal(narcOnly.error, "");
  assert.equal(narcOnly.controlFlags.tik_vet, null);
  const derived = run('deriveClassification("narkotinis", { prescriptionStatus: "receptinis", rxStatus: "narkotinis", controlFlags: { narkotinis: true, tik_vet: null, psichotropinis: false } })');
  assert.equal(derived.controlFlags.tik_vet, null);
  assert.equal(derived.restrictKeeperTransfer, true);
  assert.match(derived.statusLabel, /Receptinis.*Narkotinis/);
}

// Invalid combinations are rejected cleanly.
{
  const narcOtc = run('composeLegacyRxStatus("nereceptinis", { narkotinis: true })');
  assert.ok(narcOtc.error.length > 0);
  const psyNa = run('composeLegacyRxStatus("netaikoma", { psichotropinis: true })');
  assert.ok(psyNa.error.length > 0);
  const bothCtrl = run('composeLegacyRxStatus("receptinis", { narkotinis: true, psichotropinis: true })');
  assert.ok(bothCtrl.error.length > 0);
}

// Conflict between explicit manual false and official VMVT text triggers review.
{
  const conflict = run('independentControlClassification({ controlFlags: { narkotinis: false }, registryLegal: "Narkotinis veterinarinis vaistas" }, "", "")');
  assert.equal(conflict.classificationNeedsReview, true);
}

// Supplements stay out of biocide journal; psychotropics stay in rx pill, not narcotics.
{
  const suppKind = run('syncLegacyKindFromClassification("vitaminai_mineralai", "netaikoma", "")');
  assert.equal(suppKind, "papildas / mineralai");
  assert.equal(run('matchGroup("papildas / mineralai", "biocides")'), false);
  const bioKind = run('syncLegacyKindFromClassification("biocidas", "netaikoma", "rodenticidas (nuo graužikų)")');
  assert.equal(bioKind, "rodenticidas (nuo graužikų)");
  assert.equal(run('matchGroup("rodenticidas (nuo graužikų)", "biocides")'), true);
  const psyKind = run('syncLegacyKindFromClassification("anestetikas_sedatyvas", "psichotropinis", "")');
  assert.equal(psyKind, "psichotropinis");
  assert.equal(run('matchGroup("psichotropinis", "rx")'), true);
  assert.equal(run('matchGroup("psichotropinis", "narc")'), false);
}

// HTML includes all 3 editable control flag selects.
assert.match(html, /id="med-card-flag-vet-only"/);
assert.match(html, /id="med-card-flag-narcotic"/);
assert.match(html, /id="med-card-flag-psychotropic"/);
console.log("Stage 2B editable 3-status + 3-flag classification: passed.");
