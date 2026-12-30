"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");

function createEnv() {
  const ctx = { globalThis: null, console, Date, Math, JSON, Number, String, Array, Object, Set, Map, RegExp };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  // Load dosage-calculator + Cascade helpers from treatments.js + daily-tasks.js
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js/dosage-calculator.js"), "utf8"), ctx, { filename: "dosage-calculator.js" });
  const trSrc = fs.readFileSync(path.join(ROOT, "js/treatments.js"), "utf8");
  const cStart = trSrc.indexOf("const CASCADE_EURLEX_URL =");
  const cEnd = trSrc.indexOf("function renderTreatmentWithdrawalRules(");
  vm.runInContext(trSrc.slice(cStart, cEnd), ctx, { filename: "treatments-cascade.js" });
  ctx.uid = () => "id_" + Math.random().toString(36).slice(2, 8);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "js/daily-tasks.js"), "utf8"), ctx, { filename: "daily-tasks.js" });
  return ctx.vetDailyTasks;
}

const api = createEnv();

const sampleCatalog = {
  penstrep: {
    leafletData: {
      dosing_rules: [{ species: "Galvijas", route: "i/m", duration_days: "3 d.", course_min_days: 3, course_max_days: 3 }]
    },
    withdrawalRules: [
      { species: "Galvijas", route: "i/m", production: "Pienas", duration: 4, unit: "days" },
      { species: "Galvijas", route: "i/m", production: "Mėsa", duration: 14, unit: "days" }
    ]
  },
  mastit_tub: {
    withdrawalRules: [
      { species: "Galvijas", route: "į tešmenį", production: "Pienas", duration: 72, unit: "hours" }
    ]
  }
};

// 1. Multi-day vet + 2x/day milker + relapse + basket shrinking + overdue yesterday
{
  const tDb = {
    treatments: [
      // Prior treatment 10 days ago with same diagnosis -> triggers RECIDYVAS
      {
        id: "t_old", farm_id: "f1", date: "2026-12-19", animal_id: "LT0001", diag: "Mastitas",
        outcome: "Pasveiko", seq_no: 1, journal_status: "final",
        meds: [{ med_key: "penstrep", name: "Pen-Strep", qty: 30, unit: "ml", route: "i/m", courseDays: 1, withdrawalRulesSnapshot: [] }]
      },
      // Active 3-day draft treatment starting yesterday (2026-12-29) -> Day 1 overdue, Day 2 today, Day 3 tomorrow (PASKUTINIS)
      {
        id: "t_draft", farm_id: "f1", date: "2026-12-29", animal_id: "LT0001", animal_ids: ["LT0001"],
        diag: "Mastitas", outcome: "Gydoma", seq_no: null, journal_status: "draft",
        withdrawalSpecies: "Galvijas", udder_quarters: ["KP"],
        meds: [
          {
            batchId: "b1", med_key: "penstrep", name: "Pen-Strep", kind: "antibiotikas", qty: 60, unit: "ml",
            route: "i/m", courseDays: 3, courseMode: "days", intervalHours: 24,
            firstDoseAt: "2026-12-29T08:00:00", plannedLastDoseAt: "2026-12-31T08:00:00",
            withdrawalRulesSnapshot: [
              { production: "Pienas", duration: 4, unit: "days" },
              { production: "Mėsa", duration: 14, unit: "days" }
            ]
          },
          {
            batchId: "b2", med_key: "mastit_tub", name: "Synulox LC", kind: "antibiotikas", qty: 6, unit: "vnt.",
            route: "į tešmenį", courseDays: 3, courseMode: "days", intervalHours: 12,
            handoverToKeeper: true,
            firstDoseAt: "2026-12-29T08:00:00", plannedLastDoseAt: "2026-12-31T20:00:00",
            withdrawalRulesSnapshot: [{ production: "Pienas", duration: 72, unit: "hours" }]
          }
        ]
      }
    ]
  };
  const mDb = {
    catalog: sampleCatalog,
    batches: [
      { id: "b1", med_key: "penstrep", name: "Pen-Strep", qty_left: 100, unit: "ml" },
      { id: "b2", med_key: "mastit_tub", name: "Synulox LC", qty_left: 20, unit: "vnt." }
    ],
    movements: [{ id: "mv1", treatment_id: "t_draft", batch_id: "b1", qty: 60 }]
  };
  const aDb = { animals: [{ id: "LT0001" }], farms: {} };

  const snapToday = api.getDailyTasksSnapshot("2026-12-30", { tDb, mDb, aDb, today: "2026-12-30", role: "vet" });
  assert.strictEqual(snapToday.counts.vet, 1, "1 vet task today");
  assert.strictEqual(snapToday.counts.milker, 2, "2 milker tasks today (kas 12 val.: Rytas + Vakaras)");
  assert.strictEqual(snapToday.overdueYesterday.length, 3, "3 overdue tasks from yesterday (1 vet + 2 milker)");
  assert.strictEqual(snapToday.visibleList[0].relapse, true, "must flag 30-day RECIDYVAS");
  assert.strictEqual(snapToday.basket[0].totalQty, 20, "vet basket needs 20 ml Pen-Strep today");

  // Mark vet task done -> basket becomes empty!
  api.markTaskDone(snapToday.visibleList[0].taskKey, "2026-12-30", { tDb });
  const snapAfterDone = api.getDailyTasksSnapshot("2026-12-30", { tDb, mDb, aDb, today: "2026-12-30", role: "vet" });
  assert.strictEqual(snapAfterDone.counts.vet, 0);
  assert.strictEqual(snapAfterDone.counts.done, 1);
  assert.strictEqual(snapAfterDone.basket.length, 0, "basket must drop done tasks immediately");

  // Resolve overdue yesterday with "done_yesterday" -> 0 shift
  const resYest = api.resolveOverdueYesterday("done_yesterday", { tDb, mDb, aDb, today: "2026-12-30" });
  assert.strictEqual(resYest.count, 3);
  const snapNoOverdue = api.getDailyTasksSnapshot("2026-12-30", { tDb, mDb, aDb, today: "2026-12-30", role: "vet" });
  assert.strictEqual(snapNoOverdue.overdueYesterday.length, 0);

  // +1 d. on draft treatment (3 d. -> 4 d., exceeds leaflet max 3 d.) -> auto-enables Cascade ×1.5 (milk 4->6, meat 14->21) & deducts 20 ml
  const incRes = api.adjustCourseDays("t_draft", 0, 1, { tDb, mDb });
  assert.strictEqual(incRes.ok, true);
  assert.strictEqual(incRes.mode, "draft_updated");
  assert.strictEqual(incRes.cascadeEnabled, true, "must auto-enable Cascade when exceeding leaflet max 3 d.");
  assert.strictEqual(tDb.treatments[1].meds[0].qty, 80, "draft qty must increase 60 -> 80");
  assert.strictEqual(mDb.batches[0].qty_left, 80, "batch stock must decrease 100 -> 80");
  assert.strictEqual(tDb.treatments[1].meds[0].withdrawalRulesSnapshot[0].duration, 6, "milk 4 × 1.5 = 6 d.");
  assert.strictEqual(tDb.treatments[1].meds[0].withdrawalRulesSnapshot[1].duration, 21, "meat 14 × 1.5 = 21 d.");

  // -1 d. back to 3 d. -> auto-removes Cascade ×1.5 and returns 20 ml to batch!
  const decRes = api.adjustCourseDays("t_draft", 0, -1, { tDb, mDb });
  assert.strictEqual(decRes.ok, true);
  assert.strictEqual(decRes.cascadeEnabled, false, "must auto-remove Cascade when returning within leaflet max");
  assert.strictEqual(tDb.treatments[1].meds[0].qty, 60);
  assert.strictEqual(mDb.batches[0].qty_left, 100);
  assert.strictEqual(tDb.treatments[1].meds[0].withdrawalRulesSnapshot[0].duration, 4);

  // Udder quarter toggle (KP / DP / KU / DU)
  const q1 = api.toggleUdderQuarter("t_draft", "DU", { tDb, mDb });
  assert.strictEqual(q1.ok, true);
  assert.deepStrictEqual([...q1.quarters], ["KP", "DU"]);
  const q2 = api.toggleUdderQuarter("t_draft", "KP", { tDb, mDb });
  assert.strictEqual(q2.ok, true);
  assert.deepStrictEqual([...q2.quarters], ["DU"]);

  // Control checkup after +2 d.
  const chk = api.createControlCheckup({ treatmentId: "t_draft", animalId: "LT0001", dueDate: "2027-01-01" }, { tDb });
  const snapJan1 = api.getDailyTasksSnapshot("2027-01-01", { tDb, mDb, aDb, today: "2026-12-30", role: "vet" });
  assert.ok(snapJan1.visibleList.some((x) => x.kind === "checkup" && x.checkupId === chk.id));

  // Outcome "Pasveiko" stops future tasks
  api.setTreatmentOutcome("t_draft", "Pasveiko", { tDb });
  const snapTom = api.getDailyTasksSnapshot("2026-12-31", { tDb, mDb, aDb, today: "2026-12-30", role: "vet" });
  assert.strictEqual(snapTom.counts.vet, 0);
}

// 2. Finalized treatment +1 d. creates continuation draft without mutating finalized VMVT record
{
  const tDb = {
    treatments: [{
      id: "t_fin", farm_id: "f1", date: "2026-12-28", animal_id: "LT0009", animal_ids: ["LT0009"],
      diag: "Metritas", outcome: "Gydoma", seq_no: 12, journal_status: "final",
      withdrawalSpecies: "Galvijas",
      meds: [{
        batchId: "b1", med_key: "penstrep", name: "Pen-Strep", kind: "antibiotikas", qty: 60, unit: "ml",
        route: "i/m", courseDays: 3, courseMode: "days", intervalHours: 24,
        withdrawalRulesSnapshot: [{ production: "Pienas", duration: 4, unit: "days" }]
      }]
    }]
  };
  const mDb = {
    catalog: sampleCatalog,
    batches: [{ id: "b1", med_key: "penstrep", name: "Pen-Strep", qty_left: 50, unit: "ml" }],
    movements: []
  };
  const res = api.adjustCourseDays("t_fin", 0, 1, { tDb, mDb });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.mode, "continuation_draft_created");
  assert.strictEqual(tDb.treatments[0].seq_no, 12, "finalized treatment must remain untouched");
  assert.strictEqual(tDb.treatments[0].meds[0].qty, 60, "finalized qty must remain untouched");
  assert.strictEqual(tDb.treatments.length, 2, "must create a new continuation draft");
  assert.strictEqual(tDb.treatments[1].journal_status, "draft");
  assert.strictEqual(tDb.treatments[1].parent_treatment_id, "t_fin");
  assert.strictEqual(tDb.treatments[1].meds[0].cascade.enabled, true, "continuation beyond 3 d. max must enable Cascade");
  assert.strictEqual(mDb.batches[0].qty_left, 30, "must deduct 20 ml for 1 extra day");
}

// 3. Overdue "move_today" shifts remaining schedule +1 day and plannedLastDoseAt +1 day
{
  const tDb = {
    treatments: [{
      id: "t_shift", farm_id: "f1", date: "2026-12-29", animal_id: "LT0055", animal_ids: ["LT0055"],
      diag: "Pneumonija", outcome: "Gydoma", seq_no: null, journal_status: "draft",
      meds: [{
        med_key: "penstrep", name: "Pen-Strep", qty: 40, unit: "ml", route: "i/m",
        courseDays: 2, courseMode: "days", intervalHours: 24,
        plannedLastDoseAt: "2026-12-30T08:00:00.000Z",
        withdrawalRulesSnapshot: [{ production: "Pienas", duration: 4, unit: "days" }]
      }]
    }]
  };
  const mDb = { catalog: sampleCatalog, batches: [] };
  const aDb = { animals: [{ id: "LT0055" }], farms: {} };
  api.resolveOverdueYesterday("move_today", { tDb, mDb, aDb, today: "2026-12-30" });
  assert.strictEqual(tDb.dailyTasks.schedules["t_shift:0"].shiftDays, 1);
  assert.strictEqual(tDb.treatments[0].meds[0].plannedLastDoseAt, "2026-12-31T08:00:00.000Z");
}

// 4. Test toggleMilkerTransfer (blocks narcotics & tik_vet), stopMedOnly, and setMedShift
{
  const tDb = {
    treatments: [{
      id: "t_tr", farm_id: "f1", date: "2026-12-30", animal_id: "LT0077", outcome: "Gydoma",
      meds: [
        { med_key: "ketamin", name: "Ketamidor", kind: "narkotinis", qty: 10, unit: "ml", route: "i/m" },
        { med_key: "vetonly", name: "VetOnlyMed", kind: "antibiotikas", qty: 10, unit: "ml", route: "i/m" },
        { med_key: "synulox", name: "Synulox LC", kind: "antibiotikas", qty: 3, unit: "vnt.", route: "į tešmenį" }
      ]
    }]
  };
  const mDb = { catalog: { vetonly: { rxStatus: "tik_vet" }, synulox: {} } };
  assert.strictEqual(api.toggleMilkerTransfer("t_tr", 0, { tDb, mDb }).ok, false, "narcotic cannot be transferred to milker");
  assert.strictEqual(api.toggleMilkerTransfer("t_tr", 1, { tDb, mDb }).ok, false, "tik_vet cannot be transferred to milker");
  const okTr = api.toggleMilkerTransfer("t_tr", 2, { tDb, mDb });
  assert.strictEqual(okTr.ok, true);
  assert.strictEqual(okTr.role, "milker");
  api.setMedShift("t_tr", 2, "Vakarinis melžimas", { tDb });
  assert.strictEqual(tDb.dailyTasks.schedules["t_tr:2"].shift, "Vakarinis melžimas");
  api.stopMedOnly("t_tr", 2, { tDb });
  assert.strictEqual(tDb.dailyTasks.schedules["t_tr:2"].stoppedAfterDose, 0);
}

// 5. Regression tests: real app shapes (aDb.animals Object, mDb.batches Object, t.animal_num, mastitis i/m, future-date lock, finalized chain Cascade, draft-only stop)
{
  const mDbObj = {
    catalog: {
      penstrep: {
        leafletData: {
          dosing_rules: [{ species: "Galvijas", route: "i/m", duration_days: "3–5 d.", course_min_days: 3, course_max_days: 5 }]
        },
        withdrawalRules: [
          { species: "Galvijas", route: "i/m", production: "Pienas", duration: 4, unit: "days" },
          { species: "Galvijas", route: "i/m", production: "Mėsa", duration: 14, unit: "days" }
        ]
      }
    },
    batches: {
      "b_obj": { id: "b_obj", qty_left: 100, unit: "ml", owner: "vet" }
    },
    movements: []
  };
  const tDbReal = {
    treatments: [
      {
        id: "t_fin_3d", farm_id: "f1", date: "2026-12-28", animal_num: "LT0000998877",
        diag: "Klinikinis mastitas (KP, KU)", outcome: "Gydoma", seq_no: 42, journal_status: "finalized",
        withdrawalSpecies: "Galvijas",
        meds: [{
          batchId: "b_obj", med_key: "penstrep", name: "Pen-Strep", qty: 60, unit: "ml", route: "i/m",
          courseDays: 3, courseMode: "days", intervalHours: 24,
          withdrawalRulesSnapshot: [{ production: "Pienas", duration: 4, unit: "days" }]
        }]
      }
    ]
  };
  const aDbObj = { animals: { "f1::LT0000998877": { number: "LT0000998877", pen: "G2" } }, farms: {} };

  const snapObj = api.getDailyTasksSnapshot("2026-12-30", { tDb: tDbReal, mDb: mDbObj, aDb: aDbObj, today: "2026-12-30" });
  assert.strictEqual(snapObj.counts.vet, 1);
  assert.strictEqual(snapObj.visibleList[0].animalLabel, "LT0000998877", "must read real t.animal_num");
  assert.strictEqual(snapObj.visibleList[0].isMastitis, true, "mastitis diagnosis must show quarters even for i/m med");
  assert.strictEqual(snapObj.visibleList[0].diag, "Klinikinis mastitas", "mastitis diag must not display parentheses");
  assert.deepStrictEqual([...snapObj.diagSuggestions], ["Klinikinis mastitas"]);

  // Future date marking must be blocked
  const futRes = api.markTaskDone(snapObj.visibleList[0].taskKey, "2026-12-31", { tDb: tDbReal, today: "2026-12-30" });
  assert.strictEqual(futRes, null, "must block marking future dates");

  // Finalized treatment: minus is blocked, stopMedOnly is blocked
  assert.strictEqual(api.adjustCourseDays("t_fin_3d", 0, -1, { tDb: tDbReal, mDb: mDbObj }).ok, false, "finalized cannot be shortened");
  assert.strictEqual(api.stopMedOnly("t_fin_3d", 0, { tDb: tDbReal }).ok, false, "finalized cannot be stopped");

  // Finalized treatment: +1 d. (day 4 of 5 max) -> normal leaflet withdrawal (no Cascade)
  const add4 = api.adjustCourseDays("t_fin_3d", 0, 1, { tDb: tDbReal, mDb: mDbObj });
  assert.strictEqual(add4.ok, true);
  assert.strictEqual(add4.cascadeEnabled, false, "day 4 within 5d leaflet max must NOT enable Cascade");
  assert.strictEqual(mDbObj.batches.b_obj.qty_left, 80, "object batch stock must deduct 20 ml");

  // +1 d. (day 5 of 5 max) -> still normal withdrawal
  const add5 = api.adjustCourseDays("t_fin_3d", 0, 1, { tDb: tDbReal, mDb: mDbObj });
  assert.strictEqual(add5.ok, true);
  assert.strictEqual(add5.cascadeEnabled, false, "day 5 within 5d leaflet max must NOT enable Cascade");

  // +1 d. (day 6 > 5 max) -> Cascade (x1.5) activates automatically!
  const add6 = api.adjustCourseDays("t_fin_3d", 0, 1, { tDb: tDbReal, mDb: mDbObj });
  assert.strictEqual(add6.ok, true);
  assert.strictEqual(add6.cascadeEnabled, true, "day 6 exceeding 5d leaflet max MUST enable Cascade");
  assert.strictEqual(mDbObj.batches.b_obj.qty_left, 40, "3 added days deducted 60 ml total");

  // Now minus button on finalized treatment undoes the 3 added continuation drafts cleanly & restores stock!
  const undo1 = api.adjustCourseDays("t_fin_3d", 0, -1, { tDb: tDbReal, mDb: mDbObj });
  assert.strictEqual(undo1.ok, true);
  assert.strictEqual(undo1.mode, "continuation_draft_removed");
  assert.strictEqual(mDbObj.batches.b_obj.qty_left, 60);
  assert.strictEqual(api.adjustCourseDays("t_fin_3d", 0, -1, { tDb: tDbReal, mDb: mDbObj }).ok, true);
  assert.strictEqual(api.adjustCourseDays("t_fin_3d", 0, -1, { tDb: tDbReal, mDb: mDbObj }).ok, true);
  assert.strictEqual(mDbObj.batches.b_obj.qty_left, 100, "all stock restored after undoing continuation drafts");
  assert.strictEqual(tDbReal.treatments.length, 1, "only original finalized record remains");
  assert.strictEqual(api.adjustCourseDays("t_fin_3d", 0, -1, { tDb: tDbReal, mDb: mDbObj }).ok, false, "once back at finalized record, minus locks again");

  // Stock shortage flag must be true when batch runs out
  mDbObj.batches.b_obj.qty_left = 0;
  const snapEmpty = api.getDailyTasksSnapshot("2026-12-30", { tDb: tDbReal, mDb: mDbObj, aDb: aDbObj, today: "2026-12-30" });
  assert.strictEqual(snapEmpty.visibleList[0].stockShortage, true, "must flag stockShortage inside card when batch is empty");

  // Finalized treatment blocks quarter edits
  assert.strictEqual(api.toggleUdderQuarter("t_fin_3d", "KP", { tDb: tDbReal, mDb: mDbObj }).ok, false, "finalized quarters cannot be edited");
}

// 6. Toggling udder quarters on draft scales intramammary med qty/dose/stock but leaves systemic i/m med untouched
{
  const mDbQ = {
    catalog: {},
    batches: {
      b_imm: { id: "b_imm", qty_left: 20, unit: "vnt." },
      b_sys: { id: "b_sys", qty_left: 50, unit: "ml" }
    },
    movements: [
      { treatment_id: "t_q", batch_id: "b_imm", qty: 3 },
      { treatment_id: "t_q", batch_id: "b_sys", qty: 30 }
    ]
  };
  const tDbQ = {
    treatments: [{
      id: "t_q", farm_id: "f1", date: "2026-12-30", animal_num: "LT0001",
      diag: "Klinikinis mastitas", outcome: "Gydoma", seq_no: null, journal_status: "draft",
      udder_quarters: ["KU"],
      meds: [
        { batchId: "b_imm", med_key: "albiotic", name: "Albiotic", route: "Intramaminis vartojimas", qty: 3, unit: "vnt.", courseDays: 3, courseMode: "doses", intervalHours: 12 },
        { batchId: "b_sys", med_key: "melovem", name: "Melovem", route: "s/c", qty: 30, unit: "ml", courseDays: 1, courseMode: "days", intervalHours: 24 }
      ]
    }]
  };
  const r2 = api.toggleUdderQuarter("t_q", "KP", { tDb: tDbQ, mDb: mDbQ });
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(tDbQ.treatments[0].meds[0].qty, 6, "intramammary qty must double for 2 quarters");
  assert.strictEqual(mDbQ.batches.b_imm.qty_left, 17, "intramammary stock must deduct +3");
  assert.strictEqual(tDbQ.treatments[0].meds[1].qty, 30, "systemic med qty must NOT change");
  assert.strictEqual(mDbQ.batches.b_sys.qty_left, 50, "systemic stock must NOT change");

  const r3 = api.toggleUdderQuarter("t_q", "DP", { tDb: tDbQ, mDb: mDbQ });
  assert.strictEqual(r3.ok, true);
  assert.strictEqual(tDbQ.treatments[0].meds[0].qty, 9, "intramammary qty must triple for 3 quarters");
  assert.strictEqual(mDbQ.batches.b_imm.qty_left, 14);
  assert.strictEqual(mDbQ.movements[0].qty, 9, "movement qty synced");
}

// 7. Verify HTML wiring
const html = fs.readFileSync(path.join(ROOT, "vetas3.html"), "utf8");
assert.ok(html.includes('data-tab="daily"'));
assert.ok(html.includes('id="tab-daily"'));
assert.ok(html.includes('js/daily-tasks.js?v=20261230-daily10'));

console.log("daily-tasks.test.cjs PASS");
