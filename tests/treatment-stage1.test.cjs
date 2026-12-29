const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");

function loadStage1() {
  const code = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const condStart = code.indexOf("// ===== Automatinis „8. Sveikatos būklė“");
  assert.ok(condStart > 0);
  const slice = code.slice(condStart);
  const ctx = vm.createContext({
    console,
    Date,
    Number,
    String,
    Array,
    Object,
    RegExp,
    Math,
    norm: (v) => String(v ?? "").trim(),
    $: () => null,
    loadA: () => ({ animals: {} }),
    loadM: () => ({ batches: {}, catalog: {} }),
    loadT: () => ({ treatments: [] }),
    tSelectedAnimals: [],
    tMedRows: [],
    ageMonths: () => "",
    window: {}
  });
  ctx.window = ctx;
  vm.runInContext(slice, ctx, { filename: "js/treatments.js#stage1" });
  return ctx.window.vetTreatmentStage1;
}

const s1 = loadStage1();

// 1. Course meta with multiple meds (different course lengths)
{
  const meta = s1.computeTreatmentCourseMeta([
    { courseDays: 1, intervalHours: "", plannedLastDoseAt: "2026-12-28T08:00:00.000Z" },
    { courseDays: 3, intervalHours: 24, plannedLastDoseAt: "2026-12-30T08:00:00.000Z" }
  ], "2026-12-28T08:00:00.000Z");
  assert.equal(meta.planned_doses_count, 3);
  assert.equal(meta.course_end_at, "2026-12-30T08:00:00.000Z");
}

// 2. Separate milk/meat withdrawal calculation with exact hours and prohibition
{
  const w = s1.computeTreatmentWithdrawalSummary([
    {
      plannedLastDoseAt: "2026-12-28T08:00:00.000Z",
      withdrawalRulesSnapshot: [
        { product: "Pienas", duration: 72, unit: "hours", registryStatus: "known" },
        { product: "Mėsa", duration: 10, unit: "days", registryStatus: "known" }
      ]
    }
  ], "2026-12-28T08:00:00.000Z");
  assert.equal(w.milk_withdrawal_status, "known");
  assert.equal(w.milk_withdrawal_until, "2026-12-31T08:00:00.000Z", "tiksliai +72 val.");
  assert.equal(w.meat_withdrawal_status, "known");
  assert.equal(w.meat_withdrawal_until, "2027-01-07T08:00:00.000Z", "tiksliai +10 parų");

  // Prohibited lactating + prohibited meat
  const wp = s1.computeTreatmentWithdrawalSummary([
    {
      plannedLastDoseAt: "2026-12-28T08:00:00.000Z",
      withdrawalRulesSnapshot: [
        { product: "Pienas", registryStatus: "prohibited" },
        { product: "Mėsa", registryStatus: "prohibited" }
      ]
    }
  ]);
  assert.equal(wp.milk_withdrawal_status, "prohibited_lactating");
  assert.equal(wp.meat_withdrawal_status, "prohibited");
}

// 3. Chain withdrawal aggregation: MAX date preserved alongside unresolved unknown / prohibited_lactating
{
  const stage1 = {
    id: "t1",
    milk_withdrawal_until: "2026-12-31T08:00:00.000Z",
    milk_withdrawal_status: "known",
    meat_withdrawal_until: "2027-01-05T08:00:00.000Z",
    meat_withdrawal_status: "known"
  };
  const stage2 = {
    id: "t2",
    parent_treatment_id: "t1",
    milk_withdrawal_until: null,
    milk_withdrawal_status: "unknown",
    meat_withdrawal_until: "2027-01-10T08:00:00.000Z",
    meat_withdrawal_status: "known"
  };
  const agg = s1.aggregateChainWithdrawals([stage1, stage2]);
  assert.equal(agg.milk.until, "2026-12-31T08:00:00.000Z", "vėliausia žinoma pieno data išsaugoma");
  assert.equal(agg.milk.hasUnknown, true, "neišspręsta unknown būsena išlieka");
  assert.equal(agg.meat.until, "2027-01-10T08:00:00.000Z", "imama MAX mėsos data");
  assert.equal(agg.meat.hasUnknown, false);

  const text = s1.formatChainWithdrawalSummary(agg, Date.parse("2026-12-29T12:00:00.000Z"));
  assert.ok(text.includes("2026-12-31"), "data rodoma");
  assert.ok(text.includes("⚠️ Pieno išlauka nežinoma"), "įspėjimas rodomas kartu su data");
}

// 4. Initial outcome auto-suggestion: Atlikta only for single-dose prophylaxis, Gydoma for multi-dose/disease/continuation
{
  assert.equal(s1.suggestInitialOutcome({ diag: "Vakcinacija", plannedDosesCount: 1 }).outcome, "Atlikta");
  assert.equal(s1.suggestInitialOutcome({ diag: "Nagų tvarkymas", plannedDosesCount: 1 }).outcome, "Atlikta");
  assert.equal(s1.suggestInitialOutcome({ diag: "Dehelmintizacija", plannedDosesCount: 3 }).outcome, "Gydoma");
  assert.equal(s1.suggestInitialOutcome({ diag: "Mastitas", plannedDosesCount: 1 }).outcome, "Gydoma");
  assert.equal(s1.suggestInitialOutcome({ diag: "Vakcinacija", plannedDosesCount: 1, isContinuation: true }).outcome, "Gydoma");
  assert.equal(s1.suggestInitialOutcome({ diag: "Selektyvus užtrūkinimas (be antibiotikų)", medTexts: ["Orbeseal (bismuto subnitratas)"], hasAntimicrobial: false, plannedDosesCount: 1 }).outcome, "Atlikta");
  assert.equal(s1.suggestInitialOutcome({ diag: "Užtrūkinimas", medTexts: ["Bovaclox DC"], hasAntimicrobial: true, plannedDosesCount: 1 }).outcome, "Gydoma");
}

// 5. Active treatment filter & needsOutcomeEvaluation (⏳)
{
  const nowMs = Date.parse("2026-12-28T12:00:00.000Z");
  assert.equal(s1.isTreatmentActiveStage1({ outcome: "Gydoma" }), true);
  assert.equal(s1.isTreatmentActiveStage1({ outcome: "" }), true, "seni įrašai be baigties lieka aktyvūs");
  assert.equal(s1.isTreatmentActiveStage1({ outcome: "Gydymas tęsiamas" }), false);
  assert.equal(s1.isTreatmentActiveStage1({ outcome: "Pasveiko" }), false);
  assert.equal(s1.isTreatmentActiveStage1({ outcome: "Atlikta" }), false);

  assert.equal(s1.needsOutcomeEvaluation({ outcome: "Gydoma", course_end_at: "2026-12-28T08:00:00.000Z" }, nowMs), true);
  assert.equal(s1.needsOutcomeEvaluation({ outcome: "Gydoma", course_end_at: "2026-12-29T08:00:00.000Z" }, nowMs), false);
  assert.equal(s1.needsOutcomeEvaluation({ outcome: "Gydoma", course_end_at: null }, nowMs), false);
}

// 6. Idempotency key & continuation parent validation
{
  const tDb = {
    treatments: [
      { id: "p1", outcome: "Gydoma", idempotency_key: "key_1" },
      { id: "p2", outcome: "Pasveiko", idempotency_key: "key_2" }
    ]
  };
  // Duplicate idempotency_key rejected
  const dup = s1.commitContinuationCheck(tDb, { idempotency_key: "key_1" });
  assert.equal(dup.ok, false);
  assert.equal(dup.duplicate, true);

  // Valid continuation of active parent
  const okCont = s1.commitContinuationCheck(tDb, { idempotency_key: "key_new", parent_treatment_id: "p1" });
  assert.equal(okCont.ok, true);
  assert.equal(okCont.parent.id, "p1");

  // Continuation of already-closed parent rejected
  const badCont = s1.commitContinuationCheck(tDb, { idempotency_key: "key_new2", parent_treatment_id: "p2" });
  assert.equal(badCont.ok, false);

  // Cancelled-unused narcotic treatment is not active and adds no chain withdrawal
  const cancelledTr = {
    id: "c1",
    outcome: "Atšaukta",
    milk_withdrawal_until: "2099-01-01T12:00:00",
    milk_withdrawal_status: "known",
    meds: [{ narcoticStatus: "cancelled", narcoticActualUse: "unused" }]
  };
  assert.equal(s1.isTreatmentActiveStage1(cancelledTr), false);
  const wCancelled = s1.aggregateChainWithdrawals([cancelledTr]);
  assert.equal(wCancelled.milk.until, null);
  assert.equal(wCancelled.milk.status, "none");
}

// 7. Treatment drafts: delete with full stock reversal & chronological finalization
{
  const tDb = {
    treatments: [
      { id: "fin1", farm_id: "f1", date: "2026-12-01", seq_no: 5, outcome: "Pasveiko", meds: [] },
      { id: "d_late", farm_id: "f1", date: "2026-12-20", created_at: "2026-12-20T10:00:00Z", seq_no: null, journal_status: "draft", outcome: "Gydoma", meds: [{ batchId: "b1", qty: 10 }] },
      { id: "d_early", farm_id: "f1", date: "2026-12-10", created_at: "2026-12-22T10:00:00Z", seq_no: null, journal_status: "draft", outcome: "Gydoma", meds: [{ batchId: "b1", qty: 5 }] },
      { id: "d_jan", farm_id: "f1", date: "2027-01-02", created_at: "2027-01-02T10:00:00Z", seq_no: null, journal_status: "draft", outcome: "Gydoma", meds: [] },
      { id: "d_del", farm_id: "f1", date: "2026-12-15", created_at: "2026-12-15T10:00:00Z", seq_no: null, journal_status: "draft", outcome: "Gydoma", meds: [{ batchId: "b1", qty: 12 }] }
    ]
  };
  const mDb = {
    batches: {
      b1: { id: "b1", qty_left: 73, openedVials: [{ id: "v1", capacity: 50, qty_left: 38, status: "open" }] }
    },
    movements: [
      { id: "m1", type: "nurašymas", batch: "b1", qty: -10, treatment_id: "d_late", seq_no: null },
      { id: "m2", type: "nurašymas", batch: "b1", qty: -5, treatment_id: "d_early", seq_no: null },
      { id: "m3", type: "nurašymas", batch: "b1", qty: -12, treatment_id: "d_del", seq_no: null, vialAllocations: [{ type: "new", vialId: "v1", take: 12 }] }
    ]
  };
  const nDb = {
    pending: [{ id: "p1", treatment_id: "d_early", seq_no: null }, { id: "p2", treatment_id: "d_del", seq_no: null }],
    withdrawals: [{ id: "p1", treatment_id: "d_early", seq_no: null }, { id: "p2", treatment_id: "d_del", seq_no: null }]
  };

  assert.equal(s1.isTreatmentDraft(tDb.treatments[0]), false);
  assert.equal(s1.isTreatmentDraft(tDb.treatments[1]), true);

  // Deleting finalized record is blocked
  assert.equal(s1.removeDraftTreatmentData(tDb, mDb, nDb, "fin1").ok, false);

  // Deleting draft reverses stock, removes opened new vial, clears movement & pending narcotic
  const delRes = s1.removeDraftTreatmentData(tDb, mDb, nDb, "d_del");
  assert.equal(delRes.ok, true);
  assert.equal(mDb.batches.b1.qty_left, 85);
  assert.equal(mDb.batches.b1.openedVials.length, 0);
  assert.equal(mDb.movements.some(m => m.treatment_id === "d_del"), false);
  assert.equal(nDb.pending.some(p => p.treatment_id === "d_del"), false);
  assert.equal(tDb.treatments.some(t => t.id === "d_del"), false);

  // Finalize drafts up to 2026-12-31: d_early (Dec 10) gets Nr. 6, d_late (Dec 20) gets Nr. 7, d_jan stays draft!
  const finRes = s1.finalizeTreatmentDraftsData(tDb, mDb, nDb, { upToDate: "2026-12-31", farmId: "f1" });
  assert.equal(finRes.ok, true);
  assert.equal(finRes.count, 2);
  const earlyRec = tDb.treatments.find(t => t.id === "d_early");
  const lateRec = tDb.treatments.find(t => t.id === "d_late");
  const janRec = tDb.treatments.find(t => t.id === "d_jan");
  assert.equal(earlyRec.seq_no, 6);
  assert.equal(earlyRec.journal_status, "finalized");
  assert.equal(lateRec.seq_no, 7);
  assert.equal(janRec.journal_status, "draft");
  assert.equal(janRec.seq_no, null);
  assert.equal(mDb.movements.find(m => m.treatment_id === "d_early").seq_no, 6);
  assert.equal(nDb.pending.find(p => p.treatment_id === "d_early").seq_no, 6);
}

// 8. Admin settings (password lock + 3 workflow modes + direct-mode chronological guard)
{
  const tDb = {
    treatments: [
      { id: "f_1", farm_id: "f1", date: "2026-12-05", seq_no: 3, outcome: "Pasveiko", meds: [] },
      { id: "d_old", farm_id: "f1", date: "2026-12-10", seq_no: null, journal_status: "draft", outcome: "Gydoma", meds: [] }
    ]
  };
  assert.equal(s1.getTreatmentWorkflowMode(tDb), "draft");
  assert.equal(s1.verifyAdminPin(tDb, ""), true);

  assert.equal(s1.setAdminPinData(tDb, "123").ok, false, "per trumpas slaptažodis atmetamas");
  assert.equal(s1.setAdminPinData(tDb, "4321").ok, true);
  assert.ok(tDb.admin_settings.adminPinHash.startsWith("v1:"), "slaptažodis saugomas tik kaip hash");
  assert.equal(s1.verifyAdminPin(tDb, "0000"), false);
  assert.equal(s1.verifyAdminPin(tDb, "4321"), true);

  assert.equal(s1.setTreatmentWorkflowModeData(tDb, "invalid").ok, false);
  assert.equal(s1.setTreatmentWorkflowModeData(tDb, "direct").ok, true);
  assert.equal(s1.getTreatmentWorkflowMode(tDb), "direct");
  assert.equal(s1.setTreatmentWorkflowModeData(tDb, "choice").ok, true);
  assert.equal(s1.getTreatmentWorkflowMode(tDb), "choice");

  // Direct-mode chronological guard blocks when earlier draft exists in same farm/year
  const blocked = s1.canDirectFinalizeTreatment(tDb, "f1", "2026-12-20");
  assert.equal(blocked.ok, false);
  assert.equal(blocked.blockingCount, 1);

  // Different farm or after finalizing draft allows direct numbering
  const okOtherFarm = s1.canDirectFinalizeTreatment(tDb, "f2", "2026-12-20");
  assert.equal(okOtherFarm.ok, true);
  assert.equal(okOtherFarm.nextSeq, 1);

  tDb.treatments[1].journal_status = "finalized";
  tDb.treatments[1].seq_no = 4;
  const okSameFarm = s1.canDirectFinalizeTreatment(tDb, "f1", "2026-12-20");
  assert.equal(okSameFarm.ok, true);
  assert.equal(okSameFarm.nextSeq, 5);

  assert.equal(s1.setAdminPinData(tDb, "").ok, true);
  assert.equal(s1.verifyAdminPin(tDb, ""), true);
}

// 8b. Draft confirmation phrase ("tikrai taip") + inline UI gate
{
  assert.equal(s1.isDraftConfirmPhraseValid(""), false);
  assert.equal(s1.isDraftConfirmPhraseValid("taip"), false);
  assert.equal(s1.isDraftConfirmPhraseValid("tikrai"), false);
  assert.equal(s1.isDraftConfirmPhraseValid("tikrai taip!"), false);
  assert.equal(s1.isDraftConfirmPhraseValid("tikrai taip"), true);
  assert.equal(s1.isDraftConfirmPhraseValid("  Tikrai   TAIP  "), true);

  // Full UI gate test with real slice of treatments.js
  const code = fs.readFileSync(path.join(ROOT, "js", "treatments.js"), "utf8");
  const slice = code.slice(code.indexOf("// ===== Automatinis „8. Sveikatos būklė“"));
  const mkEl = (id) => {
    const cls = new Set(id === "t-drafts-confirm-box" ? ["hidden"] : []);
    return {
      id,
      value: "",
      disabled: id === "t-drafts-confirm-ok",
      textContent: "",
      classList: {
        add: (c) => cls.add(c),
        remove: (c) => cls.delete(c),
        contains: (c) => cls.has(c),
        toggle: (c, f) => (f === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : (f ? cls.add(c) : cls.delete(c)))
      },
      addEventListener() {},
      scrollIntoView() {},
      focus() {}
    };
  };
  const uiNodes = {};
  for (const id of [
    "tview-mode", "tview-farm", "t-drafts-upto", "t-drafts-msg",
    "t-drafts-finalize-upto", "t-drafts-finalize-sel",
    "t-drafts-confirm-box", "t-drafts-confirm-text", "t-drafts-confirm-input",
    "t-drafts-confirm-ok", "t-drafts-confirm-cancel", "t-drafts-confirm-err"
  ]) uiNodes[id] = mkEl(id);
  uiNodes["tview-mode"].value = "farm";
  uiNodes["tview-farm"].value = "f1";
  uiNodes["t-drafts-upto"].value = "2026-12-31";

  let tDbMem = { treatments: [{ id: "dr_ui1", farm_id: "f1", date: "2026-12-20", seq_no: null, journal_status: "draft", outcome: "Gydoma", meds: [] }] };
  let mDbMem = { batches: {}, catalog: {}, movements: [] };
  let nDbMem = { pending: [], withdrawals: [], corrections: [] };
  const uiCtx = vm.createContext({
    console, Date, Number, String, Array, Object, RegExp, Math,
    STORE_M: "m", STORE_T: "t", STORE_N: "n",
    norm: (v) => String(v ?? "").trim(),
    todayStr: () => "2026-12-29",
    $: (id) => uiNodes[id] || null,
    msg: (box, kind, text) => { if (box) box.textContent = `${kind}:${text}`; },
    alert: (m) => { throw new Error("Unexpected alert: " + m); },
    loadA: () => ({ farms: {}, animals: {} }),
    loadM: () => JSON.parse(JSON.stringify(mDbMem)),
    loadT: () => JSON.parse(JSON.stringify(tDbMem)),
    loadN: () => JSON.parse(JSON.stringify(nDbMem)),
    persistMany: (pairs) => {
      for (const [k, v] of pairs) {
        if (k === "t") tDbMem = v;
        if (k === "m") mDbMem = v;
        if (k === "n") nDbMem = v;
      }
    },
    renderM: () => {}, renderT: () => {}, renderN: () => {},
    tSelectedAnimals: [], tMedRows: [], tEditingDraftId: null,
    ageMonths: () => "",
    document: { querySelectorAll: () => [] },
    window: {}
  });
  uiCtx.window = uiCtx;
  vm.runInContext(slice, uiCtx, { filename: "js/treatments.js#stage1-ui" });

  const box = uiNodes["t-drafts-confirm-box"];
  const inp = uiNodes["t-drafts-confirm-input"];
  const okBtn = uiNodes["t-drafts-confirm-ok"];

  uiNodes["t-drafts-finalize-upto"].onclick();
  assert.equal(box.classList.contains("hidden"), false, "Patvirtinimo langas turi atsidaryti");
  assert.equal(okBtn.disabled, true, "Mygtukas turi būti išjungtas kol neįrašyta „tikrai taip“");
  assert.equal(tDbMem.treatments[0].journal_status, "draft", "Vien paspaudus mygtuką juodraštis dar nepatvirtinamas");

  // Wrong phrase keeps button disabled and blocks finalization
  inp.value = "taip";
  inp.oninput();
  assert.equal(okBtn.disabled, true);
  okBtn.onclick();
  assert.equal(tDbMem.treatments[0].journal_status, "draft", "Su neteisinga fraze juodraštis nepatvirtinamas");
  assert.match(uiNodes["t-drafts-confirm-err"].textContent, /tikrai taip/);

  // Exact phrase ("Tikrai taip") enables button and finalizes cleanly
  inp.value = "Tikrai taip";
  inp.oninput();
  assert.equal(okBtn.disabled, false);
  okBtn.onclick();
  assert.equal(box.classList.contains("hidden"), true, "Po patvirtinimo langas užsidaro");
  assert.equal(tDbMem.treatments[0].journal_status, "finalized");
  assert.equal(tDbMem.treatments[0].seq_no, 1);
}

// 9. vetas3.html Stage 1 UI wiring
{
  const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
  assert.ok(html.includes('id="t-active-card"'));
  assert.ok(html.includes('id="t-active-table"'));
  assert.ok(html.includes('id="t-continue-banner"'));
  assert.ok(html.includes('id="t-drafts-card"'));
  assert.ok(html.includes('id="t-drafts-confirm-box"'));
  assert.ok(html.includes('id="t-drafts-confirm-input"'));
  assert.ok(html.includes('id="t-drafts-confirm-ok"'));
  assert.ok(html.includes('id="t-drafts-confirm-cancel"'));
  assert.ok(html.includes('id="t-draft-edit-banner"'));
  assert.ok(html.includes('id="t-commit-direct"'));
  assert.ok(html.includes('id="admin-settings-card"'));
  assert.ok(html.includes('<select id="t-outcome">'));
  assert.ok(html.includes('js/animals.js?v=20261229-drafts1'));
  assert.ok(html.includes('js/treatments.js?v=20261229-draftconfirm1'));
}

console.log("OK treatment-stage1");
