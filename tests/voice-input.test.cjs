const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const voice = require("../js/voice-input.js");

const ctx = {
  animals: [
    { number: "LT000012344521", species: "Galvijas", sex: "patelė" },
    { number: "LT000099998877", species: "Galvijas", sex: "patelė" }
  ],
  batches: [
    { id: "b_syn", name: "Synulox LC intramaminė suspensija", unit: "vnt." },
    { id: "b_mel", name: "Melovem 20 mg/ml inj. tirpalas", unit: "ml" }
  ]
};

// 1. Offline Lithuanian parser: mastitis + quarter + temp + medicine + course + route
{
  const res = voice.parseTreatmentVoiceOffline(
    "Karvė 4521, klinikinis mastitas kairys užpakalinis ketvirtis, temperatūra 39,8, Synulox 1 švirkštas 3 kartus kas 12 valandų į tešmenį",
    ctx
  );
  assert.equal(res.source, "offline");
  assert.equal(res.animal_num, "LT000012344521");
  assert.equal(res.diag, "Klinikinis mastitas");
  assert.deepEqual(res.udder_quarters, ["KU"]);
  assert.equal(res.temperature, 39.8);
  assert.equal(res.meds.length, 1);
  assert.equal(res.meds[0].batchId, "b_syn");
  assert.equal(res.meds[0].qty, 3);
  assert.equal(res.meds[0].dosePerTime, 1);
  assert.equal(res.meds[0].courseDays, 3);
  assert.equal(res.meds[0].courseMode, "doses");
  assert.equal(res.meds[0].intervalHours, 12);
  assert.equal(res.meds[0].route, "į tešmenį");
}

// 2. Offline parser: all 4 quarters + injectable ml dose + days
{
  const res = voice.parseTreatmentVoiceOffline(
    "Karvė 8877, parezė, visi 4 ketvirčiai, Melovem 15 ml po oda 2 dienas kas 24 val.",
    ctx
  );
  assert.equal(res.animal_num, "LT000099998877");
  assert.equal(res.diag, "Parezė po veršiavimosi (Hipokalcemija)");
  assert.deepEqual(res.udder_quarters, ["KP", "DP", "KU", "DU"]);
  assert.equal(res.meds[0].batchId, "b_mel");
  assert.equal(res.meds[0].qty, 30);
  assert.equal(res.meds[0].route, "po oda");
}

// 3. AI prompt includes active farm animals & batches
{
  const p = voice.buildVoiceAiPrompt("Karvė 4521 mastitas", ctx);
  assert.ok(p.includes("LT000012344521"));
  assert.ok(p.includes("b_syn|Synulox LC"));
}

// 3b. Spoken Lithuanian number words in dictation ("penki penki", "keturi penki du vienas", "trisdešimt devyni kablelis aštuoni", "du švirkštai")
{
  assert.equal(voice.normalizeSpokenNumbersLt("penki penki"), "55");
  assert.equal(voice.normalizeSpokenNumbersLt("penkiasdešimt penki ml"), "55 ml");
  assert.equal(voice.normalizeSpokenNumbersLt("trisdešimt devyni kablelis aštuoni"), "39,8");
  assert.equal(voice.normalizeSpokenNumbersLt("du su puse ml"), "2,5 ml");
  assert.equal(voice.normalizeSpokenNumbersLt("DU ketvirtis"), "DU ketvirtis");

  const res = voice.parseTreatmentVoiceOffline(
    "Karvė keturi penki du vienas, mastitas kairys užpakalinis, temperatūra trisdešimt devyni kablelis aštuoni, Synulox du švirkštai tris kartus kas dvylika valandų į tešmenį",
    ctx
  );
  assert.equal(res.animal_num, "LT000012344521");
  assert.equal(res.temperature, 39.8);
  assert.deepEqual(res.udder_quarters, ["KU"], "Spoken 'du švirkštai' must not falsely trigger DU udder quarter");
  assert.equal(res.meds.length, 1);
  assert.equal(res.meds[0].batchId, "b_syn");
  assert.equal(res.meds[0].dosePerTime, 2);
  assert.equal(res.meds[0].courseDays, 3);
  assert.equal(res.meds[0].qty, 6);
  assert.equal(res.meds[0].intervalHours, 12);
}

// 4. vetas3.html wiring
{
  const html = fs.readFileSync(path.join(__dirname, "..", "vetas3.html"), "utf8");
  assert.ok(html.includes('id="t-voice-panel"'));
  assert.ok(html.includes('id="voice-settings-card"'));
  assert.ok(html.includes('id="voice-enable-chk"'));
  assert.ok(html.includes('id="voice-engine-sel"'));
  assert.ok(html.includes('id="t-drafts-voice-filter"'));
  assert.ok(html.includes('js/voice-input.js?v=20261229-voice4'));
}

console.log("OK voice-input");
