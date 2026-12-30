"use strict";
/* Dienos darbai (Daily Tasks) — atskiras, mobile-first, 100 % offline modulis.
   Nekeičia esamų skilčių logikos; būsena saugoma tDb.dailyTasks (STORE_T),
   todėl automatiškai patenka į atsargines kopijas ir sinchronizaciją.
   Suderinta su VMVT B1-457 (juodraščiai vs. patvirtinti įrašai, 43.9 p., narkotikai)
   ir Reglamentu (ES) 2019/6 (113, 115 str. Kaskada ×1,5). */
(function (root) {
  const LT_MONTHS_GEN = [
    "Sausio", "Vasario", "Kovo", "Balandžio", "Gegužės", "Birželio",
    "Liepos", "Rugpjūčio", "Rugsėjo", "Spalio", "Lapkričio", "Gruodžio"
  ];
  const LT_MONTHS_NOM = [
    "Sausis", "Vasaris", "Kovas", "Balandis", "Gegužė", "Birželis",
    "Liepa", "Rugpjūtis", "Rugsėjis", "Spalis", "Lapkritis", "Gruodis"
  ];
  const LT_WEEKDAYS = ["Pr", "An", "Tr", "Kt", "Pn", "Št", "Sk"];
  const TERMINAL_OUTCOMES = new Set(["Pasveiko", "Išbrokuota", "Nugaišo", "Atšaukta"]);

  const uiState = {
    selectedDate: "",
    activeRole: "vet", // "vet" | "milker" | "done"
    calendarOpen: false,
    calYear: 0,
    calMonth: 0, // 0..11
    searchOpen: false,
    searchQuery: "",
    basketOpen: false,
    expandedTaskKey: null,
    flashTaskKey: null,
    checkupPrompt: null, // { treatmentId, animalId, animalLabel, diag, dueDate }
    deltaBadges: {}, // { [schedKey]: { courseDelta: number, wdDelta: number } }
    notice: null // { type: "ok"|"warn"|"err", text: string }
  };

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function getTodayStr() {
    if (typeof root.todayStr === "function") return root.todayStr();
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function addDaysStr(isoDate, deltaDays) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ""))) return getTodayStr();
    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + Number(deltaDays || 0)));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }

  function diffDaysStr(dateA, dateB) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateA || "")) || !/^\d{4}-\d{2}-\d{2}$/.test(String(dateB || ""))) return 0;
    const [y1, m1, d1] = dateA.split("-").map(Number);
    const [y2, m2, d2] = dateB.split("-").map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
  }

  function formatLtDateShort(isoDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ""))) return String(isoDate || "");
    const [, m, d] = isoDate.split("-").map(Number);
    return `${LT_MONTHS_GEN[m - 1] || ""} ${d} d.`;
  }

  function round2(n) {
    return Math.round(Number(n || 0) * 100) / 100;
  }

  function fmtNum(n) {
    const v = round2(n);
    return Number.isInteger(v) ? String(v) : String(v).replace(".", ",");
  }

  function ensureDailyState(tDb) {
    if (!tDb.dailyTasks || typeof tDb.dailyTasks !== "object") {
      tDb.dailyTasks = { marks: {}, schedules: {}, checkups: [], animalPens: {} };
    }
    if (!tDb.dailyTasks.marks || typeof tDb.dailyTasks.marks !== "object") tDb.dailyTasks.marks = {};
    if (!tDb.dailyTasks.schedules || typeof tDb.dailyTasks.schedules !== "object") tDb.dailyTasks.schedules = {};
    if (!Array.isArray(tDb.dailyTasks.checkups)) tDb.dailyTasks.checkups = [];
    if (!tDb.dailyTasks.animalPens || typeof tDb.dailyTasks.animalPens !== "object") tDb.dailyTasks.animalPens = {};
    return tDb.dailyTasks;
  }

  function isCancelledTreat(t) {
    if (!t) return true;
    if (typeof root.isCancelledTreatment === "function") return root.isCancelledTreatment(t);
    return String(t.outcome || "").trim() === "Atšaukta";
  }

  function isDraftTreat(t) {
    if (!t) return false;
    if (typeof root.isTreatmentDraft === "function") return root.isTreatmentDraft(t);
    return t.journal_status === "draft" || t.seq_no === null || t.seq_no === undefined;
  }

  function isIntramammaryMed(med) {
    const r = String(med?.route || "").toLowerCase();
    const n = String(med?.name || "").toLowerCase();
    return /te[šs]m|intramam|i\/mam|spen|[šs]virk[šs]t/.test(r) || /intramam|te[šs]m|mastit/.test(n);
  }

  function shortRouteTag(route) {
    const s = String(route || "").trim();
    const l = s.toLowerCase();
    if (!l) return "";
    if (/raumen|i\/m|\bim\b/.test(l)) return "i/m";
    if (/po\s*od|pood|s\/c|\bsc\b/.test(l)) return "s/c";
    if (/ven|i\/v|\biv\b/.test(l)) return "i/v";
    if (/te[šs]m|intramam|spen/.test(l)) return "į tešm.";
    if (/gimd|intrauter/.test(l)) return "į gimdą";
    if (/burn|per\s*os|\bpo\b/.test(l)) return "per os";
    return s.length > 12 ? s.slice(0, 12) + "…" : s;
  }

  function computeMedWithdrawalDays(med) {
    const rules = Array.isArray(med?.withdrawalRulesSnapshot) ? med.withdrawalRulesSnapshot : [];
    let milkDays = null;
    let meatDays = null;
    let maxDays = null;
    let unknown = !rules.length;
    for (const r of rules) {
      if (!r || r.registryStatus === "prohibited" || r.prohibited === true) continue;
      if (r.duration === null || r.duration === undefined || String(r.duration).trim() === "") {
        unknown = true;
        continue;
      }
      const d = Number(String(r.duration).replace(",", "."));
      if (!Number.isFinite(d) || d < 0) continue;
      const days = r.unit === "hours" ? Math.ceil(d / 24 - 1e-9) : Math.ceil(d - 1e-9);
      const p = String(r.production || "").toLowerCase();
      if (/pien|milk/.test(p)) milkDays = milkDays === null ? days : Math.max(milkDays, days);
      else if (/m[ėe]s|meat|skerd/.test(p)) meatDays = meatDays === null ? days : Math.max(meatDays, days);
      maxDays = maxDays === null ? days : Math.max(maxDays, days);
    }
    let text = "Išlauka: ?";
    if (milkDays !== null && meatDays !== null) {
      text = `Išlauka: P ${milkDays} d. / M ${meatDays} d.`;
    } else if (milkDays !== null) {
      text = `Išlauka: ${milkDays} d. (pienas)`;
    } else if (meatDays !== null) {
      text = `Išlauka: ${meatDays} d. (mėsa)`;
    } else if (maxDays !== null) {
      text = `Išlauka: ${maxDays} d.`;
    } else if (unknown) {
      text = "Išlauka: nežinoma";
    }
    return { milkDays, meatDays, maxDays, text };
  }

  function hasRelapseWithin30Days(treatment, allTreatments) {
    const diag = String(treatment?.diag || "").trim().toLowerCase();
    const date = String(treatment?.date || "").slice(0, 10);
    const ids = Array.isArray(treatment?.animal_ids) && treatment.animal_ids.length
      ? treatment.animal_ids
      : (treatment?.animal_id ? [treatment.animal_id] : []);
    if (!diag || !date || !ids.length) return false;
    const idSet = new Set(ids.map((x) => String(x || "").trim().toUpperCase()));
    for (const other of allTreatments || []) {
      if (!other || other.id === treatment.id || isCancelledTreat(other)) continue;
      const oDate = String(other.date || "").slice(0, 10);
      const diff = diffDaysStr(oDate, date);
      if (diff <= 0 || diff > 30) continue;
      const oDiag = String(other.diag || "").trim().toLowerCase();
      if (!oDiag || (oDiag !== diag && !oDiag.includes(diag) && !diag.includes(oDiag))) continue;
      const oIds = Array.isArray(other.animal_ids) && other.animal_ids.length
        ? other.animal_ids
        : (other.animal_id ? [other.animal_id] : []);
      if (oIds.some((x) => idSet.has(String(x || "").trim().toUpperCase()))) return true;
    }
    return false;
  }

  function getLeafletMaxCourseDays(card, species, route) {
    const calcApi = root.vetDosageCalculator;
    if (!card || !calcApi || typeof calcApi.getMatchingDosingRules !== "function" || typeof calcApi.parseCourseRange !== "function") {
      return null;
    }
    const rules = calcApi.getMatchingDosingRules(card, species, route);
    let maxD = null;
    for (const r of rules) {
      const range = calcApi.parseCourseRange(r);
      if (range && range.max && (maxD === null || range.max > maxD)) maxD = range.max;
    }
    return maxD;
  }

  function generateMedScheduleItems(t, med, medIndex, allTreatments, dailyState, catalog, animalsMap) {
    if (!t || !med || isCancelledTreat(t)) return [];
    if (typeof root.isCancelledUnusedMed === "function" && root.isCancelledUnusedMed(med)) return [];
    const baseDate = String(t.date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) return [];

    const schedKey = `${t.id}:${medIndex}`;
    const sched = dailyState.schedules[schedKey] || {};
    const shiftDays = Number.isFinite(Number(sched.shiftDays)) ? Number(sched.shiftDays) : 0;
    const stoppedAfterDose = sched.stoppedAfterDose !== undefined && sched.stoppedAfterDose !== null
      ? Number(sched.stoppedAfterDose)
      : null;

    const courseMode = med.courseMode === "doses" ? "doses" : "days";
    const rawCourseDays = Number(med.courseDays);
    const intervalHours = Number(med.intervalHours) > 0 ? Number(med.intervalHours) : 24;
    const totalDays = Number.isFinite(rawCourseDays) && rawCourseDays > 1 ? Math.round(rawCourseDays) : 1;
    const totalDoses = courseMode === "doses"
      ? totalDays
      : (totalDays <= 1 ? 1 : Math.max(1, Math.ceil((totalDays * 24) / intervalHours - 1e-9)));

    const dosesPerDay = intervalHours < 24 ? Math.max(1, Math.round(24 / intervalHours)) : 1;
    const isNarcotic = String(med.kind || "").toLowerCase() === "narkotinis";
    const role = (med.handoverToKeeper && !isNarcotic) ? "milker" : "vet";

    const animalIds = Array.isArray(t.animal_ids) && t.animal_ids.length
      ? t.animal_ids
      : (t.animal_id ? [t.animal_id] : []);
    const isGroup = animalIds.length > 1;
    const primaryAnimalId = animalIds[0] || "";
    const animalObj = primaryAnimalId && animalsMap ? animalsMap[primaryAnimalId] : null;
    const earShort = primaryAnimalId.length > 8 ? primaryAnimalId.slice(-5) : primaryAnimalId;
    const animalLabel = isGroup
      ? `Grupė (${animalIds.length} gyv.)`
      : (primaryAnimalId || t.animal || "Gyvūnas");
    const pen = dailyState.animalPens[primaryAnimalId] || (animalObj && animalObj.pen) || "";

    const card = catalog ? catalog[med.med_key] : null;
    const leafletMax = getLeafletMaxCourseDays(card, t.withdrawalSpecies || "", med.route || "");
    const cascadeActive = Boolean((med.cascade && med.cascade.enabled) || (leafletMax && totalDays > leafletMax));
    const relapse = hasRelapseWithin30Days(t, allTreatments);
    const wdInfo = computeMedWithdrawalDays(med);
    const perDoseQty = totalDoses > 0 && Number.isFinite(Number(med.qty)) ? round2(Number(med.qty) / totalDoses) : 0;
    const isMastitis = isIntramammaryMed(med) || (Array.isArray(t.udder_quarters) && t.udder_quarters.length > 0);
    const isTerminal = TERMINAL_OUTCOMES.has(String(t.outcome || "").trim());

    const items = [];
    for (let doseNum = 1; doseNum <= totalDoses; doseNum++) {
      const taskKey = `med:${t.id}:${medIndex}:${doseNum}`;
      const mark = dailyState.marks[taskKey] || null;
      const isDone = Boolean(mark && mark.status === "done");

      // Jei gydymas užbaigtas ar nutrauktas — ateities neatliktų dozių neberodome
      if (!isDone && stoppedAfterDose !== null && doseNum > stoppedAfterDose) continue;
      if (!isDone && isTerminal && doseNum > 1) continue;

      const dayOffset = courseMode === "doses"
        ? Math.floor(((doseNum - 1) * intervalHours) / 24)
        : Math.floor((doseNum - 1) / dosesPerDay);
      const scheduledDate = addDaysStr(baseDate, dayOffset + shiftDays);
      const slotInDay = dosesPerDay > 1 ? ((doseNum - 1) % dosesPerDay) : 0;
      const slotLabel = dosesPerDay === 2
        ? (slotInDay === 0 ? "Rytas" : "Vakaras")
        : (dosesPerDay > 2 ? `${slotInDay + 1}-a dozė` : "");

      const displayDay = Math.min(totalDays, dayOffset + 1);
      const progressText = courseMode === "doses" || dosesPerDay > 1
        ? `${doseNum}/${totalDoses} doz.`
        : `${displayDay}/${totalDays} d.`;

      items.push({
        kind: "med",
        taskKey,
        schedKey,
        treatmentId: t.id,
        medIndex,
        doseNum,
        totalDoses,
        totalDays,
        courseMode,
        intervalHours,
        scheduledDate,
        doneDate: isDone ? (mark.doneDate || scheduledDate) : null,
        isDone,
        isLast: doseNum === totalDoses,
        role,
        isDraft: isDraftTreat(t),
        isNarcotic,
        farmId: t.farm_id || "",
        animalId: primaryAnimalId,
        earShort,
        animalIds,
        isGroup,
        animalLabel,
        pen,
        diag: t.diag || "",
        medKey: med.med_key || "",
        medName: med.name || "Vaistas",
        doseText: med.dose || `${fmtNum(perDoseQty)} ${med.unit || ""}`.trim(),
        perDoseQty,
        unit: med.unit || "ml",
        route: med.route || "",
        routeShort: shortRouteTag(med.route),
        slotLabel,
        progressText,
        isMastitis,
        udderQuarters: Array.isArray(t.udder_quarters) ? t.udder_quarters.slice() : [],
        relapse,
        cascadeActive,
        leafletMax,
        wdText: wdInfo.text,
        wdMilkDays: wdInfo.milkDays,
        wdMeatDays: wdInfo.meatDays,
        outcome: t.outcome || "Gydoma",
        shiftDays
      });
    }
    return items;
  }

  function generateCheckupItems(dailyState) {
    return (dailyState.checkups || []).map((c) => {
      const taskKey = `chk:${c.id}`;
      const isDone = c.status === "done";
      return {
        kind: "checkup",
        taskKey,
        checkupId: c.id,
        treatmentId: c.treatmentId || "",
        scheduledDate: c.dueDate,
        doneDate: isDone ? (c.doneDate || c.dueDate) : null,
        isDone,
        isLast: false,
        role: "vet",
        farmId: c.farmId || "",
        animalId: c.animalId || "",
        earShort: c.animalId && c.animalId.length > 8 ? c.animalId.slice(-5) : (c.animalId || ""),
        animalIds: c.animalId ? [c.animalId] : [],
        isGroup: false,
        animalLabel: c.animalLabel || c.animalId || "Gyvūnas",
        pen: dailyState.animalPens[c.animalId] || c.pen || "",
        diag: c.diag || "Kontrolinė apžiūra",
        medName: "Kontrolinė apžiūra (be vaistų)",
        doseText: "Apžiūra po gydymo",
        perDoseQty: 0,
        unit: "",
        routeShort: "apžiūra",
        slotLabel: "",
        progressText: "Kontrolė",
        isMastitis: false,
        udderQuarters: [],
        relapse: false,
        cascadeActive: false,
        wdText: ""
      };
    });
  }

  function buildAllDailyTasks(tDb, mDb, aDb) {
    const dailyState = ensureDailyState(tDb);
    const catalog = (mDb && mDb.catalog) || {};
    const animalsMap = {};
    for (const a of (aDb && aDb.animals) || []) {
      if (a && a.id) animalsMap[a.id] = a;
    }
    const allTreatments = (tDb && tDb.treatments) || [];
    const items = [];
    for (const t of allTreatments) {
      if (!t || isCancelledTreat(t)) continue;
      (t.meds || []).forEach((med, idx) => {
        items.push(...generateMedScheduleItems(t, med, idx, allTreatments, dailyState, catalog, animalsMap));
      });
    }
    items.push(...generateCheckupItems(dailyState));
    return items;
  }

  function getDailyTasksSnapshot(targetDate, opts = {}) {
    const tDb = opts.tDb || (typeof root.loadT === "function" ? root.loadT() : { treatments: [] });
    const mDb = opts.mDb || (typeof root.loadM === "function" ? root.loadM() : { catalog: {}, batches: [] });
    const aDb = opts.aDb || (typeof root.loadA === "function" ? root.loadA() : { animals: [], farms: {} });
    const today = opts.today || getTodayStr();
    const date = targetDate || today;
    const yesterday = addDaysStr(today, -1);
    const role = opts.role || "vet";
    const query = String(opts.searchQuery || "").trim().toLowerCase();

    const all = buildAllDailyTasks(tDb, mDb, aDb);
    const matchesQuery = (item) => {
      if (!query) return true;
      const hay = [item.animalLabel, item.animalId, item.pen, item.medName, item.diag, ...(item.animalIds || [])]
        .join(" ").toLowerCase();
      return hay.includes(query);
    };

    const forDate = all.filter((x) => (x.isDone ? x.doneDate === date : x.scheduledDate === date));
    const vetPending = forDate.filter((x) => !x.isDone && x.role === "vet" && matchesQuery(x));
    const milkerPending = forDate.filter((x) => !x.isDone && x.role === "milker" && matchesQuery(x));
    const doneForDate = forDate.filter((x) => x.isDone && matchesQuery(x));

    const overdueYesterday = date === today
      ? all.filter((x) => !x.isDone && x.scheduledDate === yesterday)
      : [];

    // Vaistų krepšelis pasirinktai dienai ir aktyviai rolei (atlikti iškart išnyksta!)
    const basketSource = role === "milker" ? milkerPending : vetPending;
    const basketMap = new Map();
    for (const item of basketSource) {
      if (item.kind !== "med" || item.perDoseQty <= 0) continue;
      const k = `${item.medName}|${item.unit}`;
      const cur = basketMap.get(k) || { medName: item.medName, unit: item.unit, totalQty: 0, shotsCount: 0 };
      cur.totalQty = round2(cur.totalQty + item.perDoseQty);
      cur.shotsCount += item.isGroup ? item.animalIds.length : 1;
      basketMap.set(k, cur);
    }
    const basket = [...basketMap.values()].sort((a, b) => a.medName.localeCompare(b.medName, "lt"));

    // Kalendoriaus taškeliai (visoms dienoms)
    const calendarDots = {};
    for (const item of all) {
      if (item.isDone) continue;
      const d = item.scheduledDate;
      if (!calendarDots[d]) calendarDots[d] = { hasVet: false, hasMilker: false };
      if (item.role === "milker") calendarDots[d].hasMilker = true;
      else calendarDots[d].hasVet = true;
    }

    const visibleList = role === "done" ? doneForDate : (role === "milker" ? milkerPending : vetPending);
    return {
      date,
      today,
      yesterday,
      counts: {
        vet: forDate.filter((x) => !x.isDone && x.role === "vet").length,
        milker: forDate.filter((x) => !x.isDone && x.role === "milker").length,
        done: forDate.filter((x) => x.isDone).length
      },
      visibleList,
      overdueYesterday,
      basket,
      calendarDots
    };
  }

  /* ---------- VEIKSMAI (OFFLINE, ATOMINIAI) ---------- */

  function markTaskDone(taskKey, dateStr, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const daily = ensureDailyState(tDb);
    const nowIso = new Date().toISOString();
    const doneDate = dateStr || getTodayStr();

    if (String(taskKey).startsWith("chk:")) {
      const id = taskKey.slice(4);
      const chk = daily.checkups.find((c) => c.id === id);
      if (chk) {
        chk.status = "done";
        chk.doneDate = doneDate;
        chk.doneAt = nowIso;
      }
    } else {
      daily.marks[taskKey] = { status: "done", doneDate, doneAt: nowIso };
    }
    if (!opts.tDb && typeof root.saveT === "function") root.saveT(tDb);
    return tDb;
  }

  function undoTaskDone(taskKey, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const daily = ensureDailyState(tDb);
    if (String(taskKey).startsWith("chk:")) {
      const id = taskKey.slice(4);
      const chk = daily.checkups.find((c) => c.id === id);
      if (chk) {
        chk.status = "pending";
        chk.doneDate = null;
        chk.doneAt = null;
      }
    } else {
      delete daily.marks[taskKey];
    }
    if (!opts.tDb && typeof root.saveT === "function") root.saveT(tDb);
    return tDb;
  }

  function resolveOverdueYesterday(action, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const mDb = opts.mDb || (typeof root.loadM === "function" ? root.loadM() : { catalog: {} });
    const aDb = opts.aDb || (typeof root.loadA === "function" ? root.loadA() : { animals: [] });
    const today = opts.today || getTodayStr();
    const yesterday = addDaysStr(today, -1);
    const snap = getDailyTasksSnapshot(today, { tDb, mDb, aDb, today });
    const daily = ensureDailyState(tDb);
    const nowIso = new Date().toISOString();

    if (action === "done_yesterday") {
      for (const item of snap.overdueYesterday) {
        if (item.kind === "checkup") {
          const chk = daily.checkups.find((c) => c.id === item.checkupId);
          if (chk) { chk.status = "done"; chk.doneDate = yesterday; chk.doneAt = nowIso; }
        } else {
          daily.marks[item.taskKey] = { status: "done", doneDate: yesterday, doneAt: nowIso };
        }
      }
    } else if (action === "move_today") {
      const shiftedScheds = new Set();
      for (const item of snap.overdueYesterday) {
        if (item.kind === "checkup") {
          const chk = daily.checkups.find((c) => c.id === item.checkupId);
          if (chk) chk.dueDate = today;
        } else if (!shiftedScheds.has(item.schedKey)) {
          shiftedScheds.add(item.schedKey);
          const cur = daily.schedules[item.schedKey] || {};
          cur.shiftDays = (Number(cur.shiftDays) || 0) + 1;
          daily.schedules[item.schedKey] = cur;
          // Pastumiam ir plannedLastDoseAt +1 d. (kad aktyvios išlaukos irgi pasislinktų +1 d.)
          const tr = (tDb.treatments || []).find((x) => x.id === item.treatmentId);
          const med = tr && tr.meds && tr.meds[item.medIndex];
          if (med && med.plannedLastDoseAt) {
            const dt = new Date(med.plannedLastDoseAt);
            if (!Number.isNaN(dt.valueOf())) {
              dt.setTime(dt.getTime() + 86400000);
              med.plannedLastDoseAt = dt.toISOString();
            }
          }
        }
      }
    }

    if (!opts.tDb && typeof root.saveT === "function") root.saveT(tDb);
    return { count: snap.overdueYesterday.length, tDb };
  }

  function createControlCheckup(info, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const daily = ensureDailyState(tDb);
    const id = typeof root.uid === "function" ? root.uid() : ("chk_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6));
    const checkup = {
      id,
      treatmentId: info.treatmentId || "",
      farmId: info.farmId || "",
      animalId: info.animalId || "",
      animalLabel: info.animalLabel || info.animalId || "Gyvūnas",
      pen: info.pen || "",
      diag: info.diag ? `Kontrolė: ${info.diag}` : "Kontrolinė apžiūra",
      dueDate: info.dueDate || addDaysStr(getTodayStr(), 2),
      status: "pending",
      createdAt: new Date().toISOString()
    };
    daily.checkups.push(checkup);
    if (!opts.tDb && typeof root.saveT === "function") root.saveT(tDb);
    return checkup;
  }

  function recomputeCascadeForMed(med, card, newDays, species) {
    const leafletMax = getLeafletMaxCourseDays(card, species, med.route || "");
    const rules = Array.isArray(med.withdrawalRulesSnapshot) ? med.withdrawalRulesSnapshot : [];
    const allCardRules = Array.isArray(card?.withdrawalRules) ? card.withdrawalRules : [];

    if (leafletMax && newDays > leafletMax) {
      // Viršija lapelio kursą → įjungiame ES 2019/6 115 str. Kaskadą (×1,5), neliesdami DRAUDŽIAMA!
      med.cascade = {
        enabled: true,
        reason: "Pratęstas gydymo kursas",
        mode: "x15",
        legalRef: "Regl. (ES) 2019/6 113, 115 str."
      };
      if (typeof root.computeCascadeMinimumForProduction === "function" && typeof root.classifyCascadeProduction === "function") {
        for (const r of rules) {
          if (!r || r.registryStatus === "prohibited" || r.prohibited === true) continue;
          const pType = root.classifyCascadeProduction(r.production);
          const minInfo = root.computeCascadeMinimumForProduction(allCardRules, pType);
          if (minInfo && minInfo.days !== null) {
            if (r._origDuration === undefined) {
              r._origDuration = r.duration;
              r._origUnit = r.unit;
            }
            r.duration = minInfo.days;
            r.unit = "days";
            r.cascadeApplied = true;
          }
        }
      }
      return true;
    } else if (med.cascade && med.cascade.enabled && leafletMax && newDays <= leafletMax) {
      // Grįžo į lapelio ribas → automatiškai nuimame ×1,5 koeficientą!
      med.cascade = null;
      for (const r of rules) {
        if (!r || !r.cascadeApplied) continue;
        if (r._origDuration !== undefined) {
          r.duration = r._origDuration;
          r.unit = r._origUnit || "days";
          delete r._origDuration;
          delete r._origUnit;
        }
        delete r.cascadeApplied;
      }
      return false;
    }
    return Boolean(med.cascade && med.cascade.enabled);
  }

  function adjustCourseDays(treatmentId, medIndex, delta, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const mDb = opts.mDb || root.loadM();
    const tr = (tDb.treatments || []).find((x) => x.id === treatmentId);
    const med = tr && tr.meds && tr.meds[medIndex];
    if (!tr || !med) return { ok: false, message: "Gydymo įrašas nerastas." };

    if (String(med.kind || "").toLowerCase() === "narkotinis") {
      return { ok: false, message: "Narkotinių vaistų kurso trukmė keičiama tik per Gydymų / Narkotikų formą." };
    }

    const curDays = Number(med.courseDays) > 1 ? Math.round(Number(med.courseDays)) : 1;
    const newDays = curDays + delta;
    if (newDays < 1) return { ok: false, message: "Kursas negali būti trumpesnis nei 1 diena." };

    const card = (mDb.catalog && mDb.catalog[med.med_key]) || null;
    const daily = ensureDailyState(tDb);
    const schedKey = `${tr.id}:${medIndex}`;
    const intervalHours = Number(med.intervalHours) > 0 ? Number(med.intervalHours) : 24;
    const calcDoses = (d) => med.courseMode === "doses"
      ? Math.max(1, d)
      : (d <= 1 ? 1 : Math.max(1, Math.ceil((d * 24) / intervalHours - 1e-9)));

    const oldDoses = calcDoses(curDays);
    const newDoses = calcDoses(newDays);
    const perDoseQty = oldDoses > 0 ? (Number(med.qty) / oldDoses) : Number(med.qty);
    const qtyDelta = round2((newDoses - oldDoses) * perDoseQty);

    const oldWd = computeMedWithdrawalDays(med);

    // 1. JUODRAŠTIS — koreguojame tiesiogiai tą patį įrašą ir sandėlį
    if (isDraftTreat(tr)) {
      const batch = (mDb.batches || []).find((b) => b.id === med.batchId);
      if (qtyDelta > 0 && batch) {
        const free = typeof root.availableQty === "function"
          ? root.availableQty(batch, (typeof root.loadN === "function" ? root.loadN().pending : []))
          : Number(batch.qty_left || 0);
        if (qtyDelta > free + 1e-9) {
          return { ok: false, message: `Sandėlyje nepakanka „${med.name}“ likučio (reikia +${fmtNum(qtyDelta)} ${med.unit}, laisva: ${fmtNum(free)} ${med.unit}).` };
        }
        batch.qty_left = round2(Number(batch.qty_left || 0) - qtyDelta);
      } else if (qtyDelta < 0 && batch) {
        batch.qty_left = round2(Number(batch.qty_left || 0) - qtyDelta); // minus negative = return
      }

      med.courseDays = newDays > 1 ? newDays : null;
      med.qty = round2(Math.max(0, Number(med.qty) + qtyDelta));
      if (typeof root.plannedLastDoseAt === "function" && med.firstDoseAt) {
        med.plannedLastDoseAt = root.plannedLastDoseAt(med.firstDoseAt, med.courseDays, med.intervalHours, med.courseMode);
      }
      // Atnaujinam susietą sandėlio judėjimą
      const mov = (mDb.movements || []).find((mv) => mv && mv.treatment_id === tr.id && mv.batch_id === med.batchId);
      if (mov) mov.qty = med.qty;

      recomputeCascadeForMed(med, card, newDays, tr.withdrawalSpecies || "");
      const newWd = computeMedWithdrawalDays(med);
      const wdDelta = (newWd.maxDays ?? 0) - (oldWd.maxDays ?? 0);

      if (!opts.tDb) {
        root.saveM(mDb);
        root.saveT(tDb);
      }
      return {
        ok: true,
        mode: "draft_updated",
        courseDelta: delta,
        wdDelta,
        newDays,
        cascadeEnabled: Boolean(med.cascade && med.cascade.enabled),
        message: `Juodraštis atnaujintas: ${newDays} d.${med.cascade && med.cascade.enabled ? " (įjungta Kaskada ×1,5)" : ""}`
      };
    }

    // 2. PATVIRTINTAS ŽURNALUI — neliečiame seno VMVT įrašo!
    if (delta < 0) {
      const curSched = daily.schedules[schedKey] || {};
      const curStop = curSched.stoppedAfterDose ?? oldDoses;
      const nextStop = Math.max(1, curStop - 1);
      curSched.stoppedAfterDose = nextStop;
      daily.schedules[schedKey] = curSched;
      if (!opts.tDb) root.saveT(tDb);
      return {
        ok: true,
        mode: "finalized_stopped",
        courseDelta: -1,
        wdDelta: 0,
        message: "Patvirtinto žurnalo įrašas nepakeistas — ateities dozė sustabdyta Dienos darbuose."
      };
    }

    // delta > 0 patvirtintam gydymui → sukuriame tvarkingą 1 dienos tęsinio juodraštį
    const batch = (mDb.batches || []).find((b) => b.id === med.batchId);
    const addQty = round2(Math.max(0.01, perDoseQty * (newDoses - oldDoses)));
    if (batch) {
      const free = typeof root.availableQty === "function"
        ? root.availableQty(batch, (typeof root.loadN === "function" ? root.loadN().pending : []))
        : Number(batch.qty_left || 0);
      if (addQty > free + 1e-9) {
        return { ok: false, message: `Sandėlyje nepakanka „${med.name}“ pratęsimui (reikia ${fmtNum(addQty)} ${med.unit}, laisva: ${fmtNum(free)} ${med.unit}).` };
      }
      batch.qty_left = round2(Number(batch.qty_left || 0) - addQty);
    }

    const contDate = addDaysStr(String(tr.date || getTodayStr()).slice(0, 10), curDays);
    const contMed = JSON.parse(JSON.stringify(med));
    contMed.qty = addQty;
    contMed.courseDays = null;
    contMed.firstDoseAt = `${contDate}T08:00:00`;
    contMed.plannedLastDoseAt = `${contDate}T08:00:00`;
    recomputeCascadeForMed(contMed, card, curDays + 1, tr.withdrawalSpecies || "");

    const contId = typeof root.uid === "function" ? root.uid() : ("tr_cont_" + Date.now());
    const contTreat = {
      ...JSON.parse(JSON.stringify(tr)),
      id: contId,
      seq_no: null,
      journal_status: "draft",
      parent_treatment_id: tr.id,
      date: contDate,
      meds: [contMed],
      createdAt: new Date().toISOString()
    };
    tDb.treatments.push(contTreat);
    if (batch && Array.isArray(mDb.movements)) {
      mDb.movements.push({
        id: typeof root.uid === "function" ? root.uid() : ("mv_" + Date.now()),
        type: "out",
        date: contDate,
        batch_id: batch.id,
        med_key: med.med_key,
        name: med.name,
        serial: med.serial,
        qty: addQty,
        unit: med.unit,
        owner: med.owner || batch.owner,
        farm_id: tr.farm_id,
        treatment_id: contId,
        note: `Gydymo pratęsimas (+1 d.) iš Dienos darbų`
      });
    }
    if (!opts.tDb) {
      root.saveM(mDb);
      root.saveT(tDb);
    }
    return {
      ok: true,
      mode: "continuation_draft_created",
      courseDelta: 1,
      wdDelta: (computeMedWithdrawalDays(contMed).maxDays ?? 0) - (oldWd.maxDays ?? 0),
      cascadeEnabled: Boolean(contMed.cascade && contMed.cascade.enabled),
      message: `Sukurtas +1 d. tęsinio juodraštis (${contDate})${contMed.cascade && contMed.cascade.enabled ? " su Kaskada (×1,5)" : ""}.`
    };
  }

  function toggleUdderQuarter(treatmentId, quarterCode, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const tr = (tDb.treatments || []).find((x) => x.id === treatmentId);
    if (!tr) return [];
    const cur = Array.isArray(tr.udder_quarters) ? tr.udder_quarters.slice() : [];
    const idx = cur.indexOf(quarterCode);
    if (idx >= 0) cur.splice(idx, 1);
    else cur.push(quarterCode);
    tr.udder_quarters = cur;
    if (!opts.tDb && typeof root.saveT === "function") root.saveT(tDb);
    return cur;
  }

  function setTreatmentOutcome(treatmentId, outcome, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const tr = (tDb.treatments || []).find((x) => x.id === treatmentId);
    if (!tr) return false;
    tr.outcome = outcome;
    const daily = ensureDailyState(tDb);
    (tr.meds || []).forEach((_, idx) => {
      const sk = `${tr.id}:${idx}`;
      const cur = daily.schedules[sk] || {};
      cur.stoppedAfterDose = 0;
      daily.schedules[sk] = cur;
    });
    if (!opts.tDb && typeof root.saveT === "function") root.saveT(tDb);
    return true;
  }

  function stopMedAndOpenNew(treatmentId, medIndex) {
    const tDb = root.loadT();
    const tr = (tDb.treatments || []).find((x) => x.id === treatmentId);
    if (!tr) return;
    const daily = ensureDailyState(tDb);
    const sk = `${tr.id}:${medIndex}`;
    const cur = daily.schedules[sk] || {};
    cur.stoppedAfterDose = 0;
    daily.schedules[sk] = cur;
    root.saveT(tDb);
    if (typeof root.switchTab === "function") root.switchTab("treat");
    if (typeof root.startContinueTreatment === "function") {
      root.startContinueTreatment(tr.id);
    }
  }

  /* ---------- SVG 4 KETVIRČIŲ IKONOS (KP / DP / KU / DU) ---------- */

  function buildQuarterSvg(quarters, interactive, onToggle) {
    const qSet = new Set(Array.isArray(quarters) ? quarters : []);
    const size = interactive ? 96 : 24;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.style.cssText = interactive ? "display:block;cursor:pointer;user-select:none;" : "display:inline-block;vertical-align:middle;flex-shrink:0;";

    const defs = [
      { code: "KP", d: "M 50 50 L 50 6 A 44 44 0 0 0 6 50 Z", tx: 31, ty: 36 },
      { code: "DP", d: "M 50 50 L 94 50 A 44 44 0 0 0 50 6 Z", tx: 69, ty: 36 },
      { code: "KU", d: "M 50 50 L 6 50 A 44 44 0 0 0 50 94 Z", tx: 31, ty: 71 },
      { code: "DU", d: "M 50 50 L 50 94 A 44 44 0 0 0 94 50 Z", tx: 69, ty: 71 }
    ];
    for (const q of defs) {
      const active = qSet.has(q.code);
      const pathEl = document.createElementNS(ns, "path");
      pathEl.setAttribute("d", q.d);
      pathEl.setAttribute("fill", active ? "#111827" : "#ffffff");
      pathEl.setAttribute("stroke", "#475569");
      pathEl.setAttribute("stroke-width", interactive ? "2.5" : "4");
      if (interactive && typeof onToggle === "function") {
        pathEl.onclick = (e) => { e.stopPropagation(); onToggle(q.code); };
      }
      svg.appendChild(pathEl);

      if (interactive) {
        const txt = document.createElementNS(ns, "text");
        txt.setAttribute("x", String(q.tx));
        txt.setAttribute("y", String(q.ty));
        txt.setAttribute("text-anchor", "middle");
        txt.setAttribute("font-size", "13");
        txt.setAttribute("font-weight", "700");
        txt.setAttribute("fill", active ? "#ffffff" : "#334155");
        txt.style.pointerEvents = "none";
        txt.textContent = q.code;
        svg.appendChild(txt);
      }
    }
    return svg;
  }

  /* ---------- UI RENDERINIMAS ---------- */

  function h(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function renderCalendarPopup(snap) {
    const pop = h("div", "dt-cal-pop");
    const y = uiState.calYear || Number(snap.date.slice(0, 4));
    const m = Number.isInteger(uiState.calMonth) ? uiState.calMonth : (Number(snap.date.slice(5, 7)) - 1);

    const head = h("div", "dt-cal-head");
    const prevBtn = h("button", "dt-cal-nav", "◀");
    prevBtn.type = "button";
    prevBtn.onclick = () => {
      let nm = m - 1, ny = y;
      if (nm < 0) { nm = 11; ny -= 1; }
      uiState.calYear = ny; uiState.calMonth = nm;
      renderDailyTasksTab();
    };
    const mSel = document.createElement("select");
    mSel.className = "dt-cal-sel";
    LT_MONTHS_NOM.forEach((name, idx) => {
      const o = h("option", "", name); o.value = String(idx);
      mSel.appendChild(o);
    });
    mSel.value = String(m);
    mSel.onchange = () => { uiState.calMonth = Number(mSel.value); renderDailyTasksTab(); };

    const ySel = document.createElement("select");
    ySel.className = "dt-cal-sel";
    for (let yr = y - 2; yr <= y + 2; yr++) {
      const o = h("option", "", String(yr)); o.value = String(yr);
      ySel.appendChild(o);
    }
    ySel.value = String(y);
    ySel.onchange = () => { uiState.calYear = Number(ySel.value); renderDailyTasksTab(); };

    const nextBtn = h("button", "dt-cal-nav", "▶");
    nextBtn.type = "button";
    nextBtn.onclick = () => {
      let nm = m + 1, ny = y;
      if (nm > 11) { nm = 0; ny += 1; }
      uiState.calYear = ny; uiState.calMonth = nm;
      renderDailyTasksTab();
    };
    head.append(prevBtn, mSel, ySel, nextBtn);
    pop.appendChild(head);

    const grid = h("div", "dt-cal-grid");
    for (const wd of LT_WEEKDAYS) grid.appendChild(h("div", "dt-cal-wd", wd));

    const firstDay = new Date(Date.UTC(y, m, 1));
    const startOffset = (firstDay.getUTCDay() + 6) % 7; // Pirmadienis = 0
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    for (let i = 0; i < startOffset; i++) grid.appendChild(h("div", "dt-cal-empty"));

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${y}-${pad2(m + 1)}-${pad2(day)}`;
      const dots = snap.calendarDots[iso];
      const cell = h("button", "dt-cal-day");
      cell.type = "button";
      if (iso === snap.date) cell.classList.add("is-selected");
      if (iso === snap.today) cell.classList.add("is-today");
      cell.appendChild(h("span", "", String(day)));
      if (dots && (dots.hasVet || dots.hasMilker)) {
        const dotRow = h("span", "dt-cal-dots");
        if (dots.hasVet) dotRow.appendChild(h("span", "dt-dot dt-dot-vet"));
        if (dots.hasMilker) dotRow.appendChild(h("span", "dt-dot dt-dot-milker"));
        cell.appendChild(dotRow);
      }
      cell.onclick = () => {
        uiState.selectedDate = iso;
        uiState.calendarOpen = false;
        uiState.expandedTaskKey = null;
        renderDailyTasksTab();
      };
      grid.appendChild(cell);
    }
    pop.appendChild(grid);

    const legend = h("div", "dt-cal-legend");
    legend.innerHTML = '<span><i class="dt-dot dt-dot-vet"></i> Veterinaro</span><span><i class="dt-dot dt-dot-milker"></i> Melžėjos</span>';
    pop.appendChild(legend);
    return pop;
  }

  function renderExpandedDetail(item) {
    const det = h("div", "dt-detail");

    // 1. Gardo / grupės greitas įvedimas + diagnozė
    const metaRow = h("div", "dt-det-meta");
    if (item.diag) metaRow.appendChild(h("div", "dt-det-diag", `Diagnozė: ${item.diag}`));
    if (item.animalId && !item.isGroup) {
      const penWrap = h("label", "dt-pen-wrap");
      penWrap.appendChild(h("span", "", "Gardas / grupė:"));
      const penInp = document.createElement("input");
      penInp.type = "text";
      penInp.placeholder = "pvz. G3";
      penInp.value = item.pen || "";
      penInp.className = "dt-pen-inp";
      penInp.onclick = (e) => e.stopPropagation();
      penInp.onchange = () => {
        const tDb = root.loadT();
        const daily = ensureDailyState(tDb);
        daily.animalPens[item.animalId] = penInp.value.trim();
        root.saveT(tDb);
        renderDailyTasksTab();
      };
      penWrap.appendChild(penInp);
      metaRow.appendChild(penWrap);
    }
    if (item.isGroup && item.animalIds.length) {
      metaRow.appendChild(h("div", "dt-det-group", `Gyvuliai: ${item.animalIds.join(", ")}`));
    }
    det.appendChild(metaRow);

    if (item.kind === "med") {
      // 2. Kurso keitimas (-1 d. / +1 d.)
      const courseRow = h("div", "dt-det-sec");
      courseRow.appendChild(h("div", "dt-det-lbl", "Kurso trukmė ir išlauka"));
      const ctrl = h("div", "dt-course-ctrl");
      const minusBtn = h("button", "dt-btn dt-btn-sec", "−1 d.");
      minusBtn.type = "button";
      minusBtn.disabled = item.totalDays <= 1 || item.isNarcotic;
      minusBtn.onclick = (e) => {
        e.stopPropagation();
        const res = adjustCourseDays(item.treatmentId, item.medIndex, -1);
        uiState.notice = { type: res.ok ? "ok" : "err", text: res.message };
        if (res.ok) {
          const prev = uiState.deltaBadges[item.schedKey] || { courseDelta: 0, wdDelta: 0 };
          uiState.deltaBadges[item.schedKey] = {
            courseDelta: prev.courseDelta + (res.courseDelta || 0),
            wdDelta: prev.wdDelta + (res.wdDelta || 0)
          };
        }
        renderDailyTasksTab();
      };

      const curInfo = h("span", "dt-course-val", `${item.totalDays} d. (${item.wdText})`);
      const plusBtn = h("button", "dt-btn dt-btn-sec", "+1 d.");
      plusBtn.type = "button";
      plusBtn.disabled = item.isNarcotic;
      plusBtn.onclick = (e) => {
        e.stopPropagation();
        const res = adjustCourseDays(item.treatmentId, item.medIndex, 1);
        uiState.notice = { type: res.ok ? "ok" : "err", text: res.message };
        if (res.ok) {
          const prev = uiState.deltaBadges[item.schedKey] || { courseDelta: 0, wdDelta: 0 };
          uiState.deltaBadges[item.schedKey] = {
            courseDelta: prev.courseDelta + (res.courseDelta || 0),
            wdDelta: prev.wdDelta + (res.wdDelta || 0)
          };
        }
        renderDailyTasksTab();
      };
      ctrl.append(minusBtn, curInfo, plusBtn);
      courseRow.appendChild(ctrl);
      if (item.isNarcotic) {
        courseRow.appendChild(h("div", "dt-det-hint", "Narkotinis vaistas – kurso trukmė keičiama per Gydymų / Narkotikų skiltį."));
      } else if (!item.isDraft) {
        courseRow.appendChild(h("div", "dt-det-hint", "Įrašas jau patvirtintas VMVT žurnalui: +1 d. sukurs atskirą tęsinio juodraštį."));
      }
      det.appendChild(courseRow);

      // 3. Tešmens ketvirčių redagavimas (jei mastitas / intramaminis)
      if (item.isMastitis) {
        const udderSec = h("div", "dt-det-sec dt-udder-sec");
        udderSec.appendChild(h("div", "dt-det-lbl", "Tešmens ketvirčiai (paspausk ketvirtį)"));
        const uBody = h("div", "dt-udder-body");
        uBody.appendChild(buildQuarterSvg(item.udderQuarters, true, (code) => {
          toggleUdderQuarter(item.treatmentId, code);
          renderDailyTasksTab();
        }));
        const qList = item.udderQuarters.length ? item.udderQuarters.join(", ") : "nepasirinkta";
        uBody.appendChild(h("div", "dt-det-hint", `Gydomi ketvirčiai: ${qList}`));
        udderSec.appendChild(uBody);
        det.appendChild(udderSec);
      }

      // 4. Gydymo baigtis / Nutraukimas
      const actSec = h("div", "dt-det-sec");
      actSec.appendChild(h("div", "dt-det-lbl", "Veiksmai ir ligos baigtis"));
      const actRow = h("div", "dt-act-row");
      const chgBtn = h("button", "dt-btn dt-btn-warn", "Keisti vaistą");
      chgBtn.type = "button";
      chgBtn.onclick = (e) => {
        e.stopPropagation();
        stopMedAndOpenNew(item.treatmentId, item.medIndex);
      };
      actRow.appendChild(chgBtn);

      [
        ["Pasveiko", "dt-btn-ok"],
        ["Išbrokuota", "dt-btn-sec"],
        ["Nugaišo", "dt-btn-danger"]
      ].forEach(([lbl, cls]) => {
        const b = h("button", `dt-btn ${cls}`, lbl);
        b.type = "button";
        b.onclick = (e) => {
          e.stopPropagation();
          setTreatmentOutcome(item.treatmentId, lbl);
          uiState.expandedTaskKey = null;
          uiState.notice = { type: "ok", text: `Gyvuliui ${item.animalLabel} užfiksuota baigtis: „${lbl}“. Ateities darbai išvalyti.` };
          renderDailyTasksTab();
        };
        actRow.appendChild(b);
      });
      actSec.appendChild(actRow);
      det.appendChild(actSec);
    }

    return det;
  }

  function renderTaskRow(item, isExpanded) {
    const card = h("div", "dt-card");
    if (item.isLast && !item.isDone) card.classList.add("is-last");
    if (isExpanded) card.classList.add("is-expanded");
    if (uiState.flashTaskKey === item.taskKey) card.classList.add("dt-flash");

    const row = h("div", "dt-row");
    row.onclick = () => {
      if (uiState.expandedTaskKey === item.taskKey) {
        uiState.expandedTaskKey = null;
        uiState.flashTaskKey = item.taskKey;
        setTimeout(() => {
          if (uiState.flashTaskKey === item.taskKey) {
            uiState.flashTaskKey = null;
            const flashed = document.querySelector(".dt-flash");
            if (flashed) flashed.classList.remove("dt-flash");
          }
        }, 1200);
      } else {
        uiState.expandedTaskKey = item.taskKey;
        uiState.flashTaskKey = null;
      }
      renderDailyTasksTab();
    };

    // Kairėje — apskritas pažymėjimo rutuliukas „Atlikta“
    const chkBtn = h("button", item.isDone ? "dt-chk is-done" : "dt-chk", item.isDone ? "✓" : "");
    chkBtn.type = "button";
    chkBtn.title = item.isDone ? "Grąžinti į neatliktus" : "Pažymėti kaip atliktą";
    chkBtn.onclick = (e) => {
      e.stopPropagation();
      if (item.isDone) {
        undoTaskDone(item.taskKey);
        uiState.checkupPrompt = null;
      } else {
        markTaskDone(item.taskKey, uiState.selectedDate || getTodayStr());
        if (uiState.expandedTaskKey === item.taskKey) uiState.expandedTaskKey = null;
        if (item.kind === "med" && item.isLast) {
          uiState.checkupPrompt = {
            treatmentId: item.treatmentId,
            farmId: item.farmId,
            animalId: item.animalId,
            animalLabel: item.animalLabel,
            pen: item.pen,
            diag: item.diag,
            dueDate: addDaysStr(uiState.selectedDate || getTodayStr(), 2)
          };
        }
      }
      renderDailyTasksTab();
    };
    row.appendChild(chkBtn);

    // Vidurys — kompaktiška informacija be horizontalaus slinkimo
    const body = h("div", "dt-row-body");
    const line1 = h("div", "dt-line1");
    line1.appendChild(h("span", "dt-ear", item.animalLabel));
    if (item.pen) line1.appendChild(h("span", "dt-pen-pill", item.pen));
    if (item.slotLabel) line1.appendChild(h("span", "dt-slot-pill", item.slotLabel));
    if (item.isLast && !item.isDone) line1.appendChild(h("span", "dt-badge dt-badge-last", "PASKUTINIS"));
    if (item.relapse) line1.appendChild(h("span", "dt-badge dt-badge-relapse", "RECIDYVAS"));
    if (item.cascadeActive) line1.appendChild(h("span", "dt-badge dt-badge-cascade", "KASKADA (×1.5)"));
    body.appendChild(line1);

    const line2 = h("div", "dt-line2");
    if (item.isMastitis) {
      line2.appendChild(buildQuarterSvg(item.udderQuarters, false));
    }
    const medSummary = item.kind === "med"
      ? `${item.medName} • ${fmtNum(item.perDoseQty)} ${item.unit}${item.routeShort ? " (" + item.routeShort + ")" : ""}`
      : item.medName;
    line2.appendChild(h("span", "dt-med-txt", medSummary));
    body.appendChild(line2);

    const line3 = h("div", "dt-line3");
    const delta = item.schedKey ? uiState.deltaBadges[item.schedKey] : null;
    const progSpan = h("span", "dt-prog", item.progressText);
    if (delta && delta.courseDelta) {
      progSpan.appendChild(h("span", "dt-delta", ` ${delta.courseDelta > 0 ? "+" : ""}${delta.courseDelta}`));
    }
    line3.appendChild(progSpan);
    if (item.wdText) {
      const wdSpan = h("span", "dt-wd", item.wdText);
      if (delta && delta.wdDelta) {
        wdSpan.appendChild(h("span", "dt-delta", ` ${delta.wdDelta > 0 ? "+" : ""}${delta.wdDelta}`));
      }
      line3.appendChild(wdSpan);
    }
    body.appendChild(line3);

    row.appendChild(body);
    card.appendChild(row);
    if (isExpanded) card.appendChild(renderExpandedDetail(item));
    return card;
  }

  function renderDailyTasksTab() {
    const mount = typeof root.$ === "function" ? root.$("dt-root") : document.getElementById("dt-root");
    if (!mount) return;

    const today = getTodayStr();
    if (!uiState.selectedDate) uiState.selectedDate = today;
    const snap = getDailyTasksSnapshot(uiState.selectedDate, {
      today,
      role: uiState.activeRole,
      searchQuery: uiState.searchQuery
    });

    mount.textContent = "";
    const wrap = h("div", "dt-wrap");

    // 1. VIRŠUTINĖ DALIS — 1 eilutė
    const top1 = h("div", "dt-top1");
    const titleGroup = h("div", "dt-title-grp");
    titleGroup.appendChild(h("h2", "dt-title", "Dienos darbai"));

    const dateBtn = h("button", "dt-date-btn", `${formatLtDateShort(snap.date)} ▾`);
    dateBtn.type = "button";
    dateBtn.onclick = () => {
      uiState.calendarOpen = !uiState.calendarOpen;
      uiState.calYear = Number(snap.date.slice(0, 4));
      uiState.calMonth = Number(snap.date.slice(5, 7)) - 1;
      renderDailyTasksTab();
    };
    titleGroup.appendChild(dateBtn);

    if (snap.date !== snap.today) {
      const todayBtn = h("button", "dt-today-btn", "Grįžti į šiandien");
      todayBtn.type = "button";
      todayBtn.onclick = () => {
        uiState.selectedDate = snap.today;
        uiState.calendarOpen = false;
        uiState.expandedTaskKey = null;
        renderDailyTasksTab();
      };
      titleGroup.appendChild(todayBtn);
    }
    top1.appendChild(titleGroup);

    const newBtn = h("button", "dt-new-btn", "+ Naujas gydymas");
    newBtn.type = "button";
    newBtn.onclick = () => {
      if (typeof root.switchTab === "function") root.switchTab("treat");
      const newCard = document.getElementById("t-new-card");
      if (newCard) newCard.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    top1.appendChild(newBtn);
    wrap.appendChild(top1);

    // Mėnesio kalendorius (kai atidarytas)
    if (uiState.calendarOpen) wrap.appendChild(renderCalendarPopup(snap));

    // 2 eilutė — horizontaliai slenkantys skirtukai + 2 ikonėlės dešinėje
    const top2 = h("div", "dt-top2");
    const pills = h("div", "dt-pills");
    [
      ["vet", `Mano darbai (${snap.counts.vet})`],
      ["milker", `Perduota melžėjai (${snap.counts.milker})`],
      ["done", `Atlikta (${snap.counts.done})`]
    ].forEach(([id, lbl]) => {
      const b = h("button", uiState.activeRole === id ? "dt-pill on" : "dt-pill", lbl);
      b.type = "button";
      b.onclick = () => {
        uiState.activeRole = id;
        uiState.expandedTaskKey = null;
        renderDailyTasksTab();
      };
      pills.appendChild(b);
    });
    top2.appendChild(pills);

    const tools = h("div", "dt-tools");
    const searchBtn = h("button", uiState.searchOpen ? "dt-icon-btn on" : "dt-icon-btn", "🔍");
    searchBtn.type = "button";
    searchBtn.title = "Ieškoti pagal ausies Nr.";
    searchBtn.onclick = () => {
      uiState.searchOpen = !uiState.searchOpen;
      if (!uiState.searchOpen) uiState.searchQuery = "";
      renderDailyTasksTab();
    };

    const totalShots = snap.basket.reduce((s, b) => s + b.shotsCount, 0);
    const basketBtn = h("button", uiState.basketOpen ? "dt-icon-btn on" : "dt-icon-btn");
    basketBtn.type = "button";
    basketBtn.title = "Vaistų krepšelis pasirinktai dienai";
    basketBtn.appendChild(document.createTextNode("🧺"));
    if (totalShots > 0) basketBtn.appendChild(h("span", "dt-basket-cnt", String(totalShots)));
    basketBtn.onclick = () => {
      uiState.basketOpen = !uiState.basketOpen;
      renderDailyTasksTab();
    };
    tools.append(searchBtn, basketBtn);
    top2.appendChild(tools);
    wrap.appendChild(top2);

    // Paieškos juosta (kai atidaryta)
    if (uiState.searchOpen) {
      const sBox = h("div", "dt-search-box");
      const sInp = document.createElement("input");
      sInp.type = "search";
      sInp.placeholder = "Įvesk ausies Nr., gardą arba vaistą…";
      sInp.value = uiState.searchQuery;
      sInp.oninput = () => { uiState.searchQuery = sInp.value; renderDailyTasksTab(); };
      sBox.appendChild(sInp);
      wrap.appendChild(sBox);
    }

    // Vaistų krepšelis (kai atidarytas)
    if (uiState.basketOpen) {
      const bBox = h("div", "dt-basket-box");
      const roleLbl = uiState.activeRole === "milker" ? "Melžėjos darbams" : "Mano darbams";
      bBox.appendChild(h("div", "dt-basket-title", `Vaistų krepšelis (${formatLtDateShort(snap.date)} • ${roleLbl})`));
      if (!snap.basket.length) {
        bBox.appendChild(h("div", "dt-empty-sm", "Šiai dienai vaistų pasiimti nereikia — visi darbai atlikti arba jų nėra."));
      } else {
        const ul = h("ul", "dt-basket-list");
        for (const b of snap.basket) {
          const li = h("li");
          li.appendChild(h("b", "", b.medName));
          li.appendChild(document.createTextNode(` — ${fmtNum(b.totalQty)} ${b.unit} (${b.shotsCount} dūr.)`));
          ul.appendChild(li);
        }
        bBox.appendChild(ul);
      }
      wrap.appendChild(bBox);
    }

    // Pranešimo juosta (jei buvo veiksmas)
    if (uiState.notice) {
      const nBox = h("div", `dt-notice dt-notice-${uiState.notice.type}`);
      nBox.appendChild(h("span", "", uiState.notice.text));
      const xBtn = h("button", "dt-x", "✕");
      xBtn.type = "button";
      xBtn.onclick = () => { uiState.notice = null; renderDailyTasksTab(); };
      nBox.appendChild(xBtn);
      wrap.appendChild(nBox);
    }

    // Kontrolinės apžiūros pasiūlymas po PASKUTINIS
    if (uiState.checkupPrompt) {
      const cp = uiState.checkupPrompt;
      const cBox = h("div", "dt-checkup-prompt");
      cBox.appendChild(h("span", "", `Paskutinė dozė gyvuliui ${cp.animalLabel} atlikta! Sukurti kontrolinę apžiūrą po 2 d. (${formatLtDateShort(cp.dueDate)})?`));
      const cAct = h("div", "dt-overdue-btns");
      const addCp = h("button", "dt-btn dt-btn-ok", "+ Apžiūra po 2 d.");
      addCp.type = "button";
      addCp.onclick = () => {
        createControlCheckup(cp);
        uiState.checkupPrompt = null;
        uiState.notice = { type: "ok", text: `Kontrolinė apžiūra gyvuliui ${cp.animalLabel} suplanuota ${formatLtDateShort(cp.dueDate)}.` };
        renderDailyTasksTab();
      };
      const skipCp = h("button", "dt-btn dt-btn-sec", "Nereikia");
      skipCp.type = "button";
      skipCp.onclick = () => { uiState.checkupPrompt = null; renderDailyTasksTab(); };
      cAct.append(addCp, skipCp);
      cBox.appendChild(cAct);
      wrap.appendChild(cBox);
    }

    // 2. VĖLUOJANTYS VAKARYKŠČIAI DARBAI
    if (snap.overdueYesterday.length > 0) {
      const ov = h("div", "dt-overdue");
      const ovAnimals = [...new Set(snap.overdueYesterday.map((x) => x.animalLabel))].slice(0, 5).join(", ");
      ov.appendChild(h("div", "dt-overdue-txt", `Neužbaigti vakarykščiai darbai (${snap.overdueYesterday.length}): ${ovAnimals}${snap.overdueYesterday.length > 5 ? "…" : ""}`));
      const ovBtns = h("div", "dt-overdue-btns");
      const bYest = h("button", "dt-btn dt-btn-ok", "Atlikta vakar (pamiršau pažymėti)");
      bYest.type = "button";
      bYest.onclick = () => {
        const res = resolveOverdueYesterday("done_yesterday");
        uiState.notice = { type: "ok", text: `Užskaityta vakarykšte data (${res.count} darb.). Gydymo dienos ir išlaukos nepasislinko.` };
        renderDailyTasksTab();
      };
      const bToday = h("button", "dt-btn dt-btn-danger", "Atlikti šiandien (+1 d.)");
      bToday.type = "button";
      bToday.onclick = () => {
        const res = resolveOverdueYesterday("move_today");
        uiState.notice = { type: "warn", text: `Perkelta į šiandieną (${res.count} darb.). Likusios gydymo dienos ir išlaukos pastumtos +1 d.` };
        renderDailyTasksTab();
      };
      ovBtns.append(bYest, bToday);
      ov.appendChild(ovBtns);
      wrap.appendChild(ov);
    }

    // 3 & 4. DARBŲ SĄRAŠAS SU „IŠŠOKIMO Į VIRŠŲ“ MECHANIKA
    const listBox = h("div", "dt-list");
    if (!snap.visibleList.length) {
      listBox.appendChild(h("div", "dt-empty",
        uiState.activeRole === "done"
          ? "Šią dieną dar nėra pažymėtų atliktų darbų."
          : "Šiai dienai suplanuotų darbų nėra."
      ));
    } else {
      const expanded = uiState.expandedTaskKey
        ? snap.visibleList.find((x) => x.taskKey === uiState.expandedTaskKey)
        : null;
      const ordered = expanded
        ? [expanded, ...snap.visibleList.filter((x) => x.taskKey !== expanded.taskKey)]
        : snap.visibleList;

      for (const item of ordered) {
        listBox.appendChild(renderTaskRow(item, expanded && item.taskKey === expanded.taskKey));
      }
    }
    wrap.appendChild(listBox);

    mount.appendChild(wrap);
  }

  root.renderDailyTasksTab = renderDailyTasksTab;
  root.vetDailyTasks = Object.freeze({
    addDaysStr,
    adjustCourseDays,
    buildAllDailyTasks,
    computeMedWithdrawalDays,
    createControlCheckup,
    ensureDailyState,
    getDailyTasksSnapshot,
    markTaskDone,
    renderDailyTasksTab,
    resolveOverdueYesterday,
    setTreatmentOutcome,
    toggleUdderQuarter,
    undoTaskDone
  });
})(globalThis);
