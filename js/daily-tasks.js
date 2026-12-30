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
    skipCheckupPrompt: false, // mažas kvadratukas prieš „Mano darbai“ (pagal nutylėjimą neuždėtas)
    calendarOpen: false,
    calYear: 0,
    calMonth: 0, // 0..11
    searchOpen: false,
    searchQuery: "",
    basketOpen: false,
    expandedTaskKey: null,
    editUnlockedKey: null, // atrakinamas paspaudus „Keisti“ kortelės viršuje
    flashTaskKey: null,
    checkupPrompt: null, // { treatmentId, animalId, animalLabel, diag, dueDate, doneDate }
    deltaBadges: {}, // { [schedKey]: { courseDelta: number, wdDelta: number } }
    notice: null // { type: "ok"|"warn"|"err", text: string }
  };

  function storeKeyT() { return root.STORE_T || "vet_gydymai_v1"; }
  function storeKeyM() { return root.STORE_M || "vet_vaistai_v1"; }

  function persistT(tDb) {
    if (typeof root.saveT === "function") { root.saveT(tDb); return; }
    if (typeof root.persist === "function") { root.persist(storeKeyT(), tDb); return; }
    if (typeof localStorage !== "undefined") localStorage.setItem(storeKeyT(), JSON.stringify(tDb));
  }

  function persistM(mDb) {
    if (typeof root.saveM === "function") { root.saveM(mDb); return; }
    if (typeof root.persist === "function") { root.persist(storeKeyM(), mDb); return; }
    if (typeof localStorage !== "undefined") localStorage.setItem(storeKeyM(), JSON.stringify(mDb));
  }

  function persistBoth(mDb, tDb) {
    if (typeof root.saveM === "function" && typeof root.saveT === "function") {
      root.saveM(mDb);
      root.saveT(tDb);
      return;
    }
    if (typeof root.persistMany === "function") {
      root.persistMany([[storeKeyM(), mDb], [storeKeyT(), tDb]]);
      return;
    }
    persistM(mDb);
    persistT(tDb);
  }

  function findBatch(mDb, batchId) {
    if (!mDb || !batchId || !mDb.batches) return null;
    if (Array.isArray(mDb.batches)) return mDb.batches.find((b) => b && b.id === batchId) || null;
    if (typeof mDb.batches === "object") {
      if (mDb.batches[batchId]) return mDb.batches[batchId];
      return Object.values(mDb.batches).find((b) => b && b.id === batchId) || null;
    }
    return null;
  }

  function extractAnimalIds(t) {
    if (!t) return [];
    if (Array.isArray(t.animal_ids) && t.animal_ids.length) {
      return t.animal_ids.map((x) => String(x || "").trim()).filter(Boolean);
    }
    if (t.animal_id && String(t.animal_id).trim()) return [String(t.animal_id).trim()];
    if (t.animal_num && String(t.animal_num).trim()) {
      if (typeof root.splitAnimalNumbers === "function") {
        const parts = root.splitAnimalNumbers(t.animal_num).map((x) => String(x || "").trim()).filter(Boolean);
        if (parts.length) return parts;
      }
      return String(t.animal_num).split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
    }
    return [];
  }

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

  function isMastitisContext(t, med) {
    const d = String(t?.diag || "").toLowerCase();
    if (/mastit|te[šs]m/.test(d)) return true;
    if (isIntramammaryMed(med)) return true;
    return Array.isArray(t?.udder_quarters) && t.udder_quarters.length > 0;
  }

  function cleanMastitisDiag(diagText, isMastitis) {
    let s = String(diagText || "").trim();
    if (!s) return "";
    if (!isMastitis && !/mastit|te[šs]m/i.test(s)) return s;
    const duApi = root.vetDiagnosesUdder;
    if (duApi && typeof duApi.stripUdderQuartersFromDiagnosis === "function") {
      s = duApi.stripUdderQuartersFromDiagnosis(s);
    }
    return s.replace(/\s*\([^)]*\)/g, "").replace(/\s{2,}/g, " ").trim();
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
    const ids = extractAnimalIds(treatment);
    if (!diag || !date || !ids.length) return false;
    const idSet = new Set(ids.map((x) => String(x || "").trim().toUpperCase()));
    for (const other of allTreatments || []) {
      if (!other || other.id === treatment.id || isCancelledTreat(other)) continue;
      const oDate = String(other.date || "").slice(0, 10);
      const diff = diffDaysStr(oDate, date);
      if (diff <= 0 || diff > 30) continue;
      const oDiag = String(other.diag || "").trim().toLowerCase();
      if (!oDiag || (oDiag !== diag && !oDiag.includes(diag) && !diag.includes(oDiag))) continue;
      const oIds = extractAnimalIds(other);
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

  function generateMedScheduleItems(t, med, medIndex, allTreatments, dailyState, catalog, animalsMap, mDb) {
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

    const animalIds = extractAnimalIds(t);
    const isGroup = animalIds.length > 1;
    const primaryAnimalId = animalIds[0] || "";
    const animalObj = primaryAnimalId && animalsMap
      ? (animalsMap[`${t.farm_id || ""}::${primaryAnimalId}`] || animalsMap[primaryAnimalId] || animalsMap[primaryAnimalId.toUpperCase()] || null)
      : null;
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
    const perDayQty = round2(perDoseQty * (courseMode === "doses" ? 1 : dosesPerDay));
    const batchObj = mDb ? findBatch(mDb, med.batchId) : null;
    const stockFree = batchObj
      ? round2(typeof root.availableQty === "function"
          ? root.availableQty(batchObj, (typeof root.loadN === "function" ? root.loadN().pending : []))
          : Number(batchObj.qty_left || 0))
      : null;
    const stockShortage = Boolean(batchObj && perDayQty > 0 && stockFree + 1e-9 < perDayQty);
    const isMastitis = isMastitisContext(t, med);
    const isTerminal = TERMINAL_OUTCOMES.has(String(t.outcome || "").trim());
    const duApi = root.vetDiagnosesUdder;
    const resolvedQuarters = Array.isArray(t.udder_quarters) && t.udder_quarters.length
      ? t.udder_quarters.slice()
      : (duApi && typeof duApi.parseUdderQuartersFromDiagnosis === "function"
          ? duApi.parseUdderQuartersFromDiagnosis(t.diag || "")
          : []);
    const cleanDiag = cleanMastitisDiag(t.diag || "", isMastitis);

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
        hasPendingContinuationDraft: !isDraftTreat(t) && Boolean(findLatestContinuationDraft(t, med, allTreatments)),
        isNarcotic,
        farmId: t.farm_id || "",
        animalId: primaryAnimalId,
        earShort,
        animalIds,
        isGroup,
        animalLabel,
        pen,
        diag: cleanDiag,
        medKey: med.med_key || "",
        medName: med.name || "Vaistas",
        doseText: med.dose || `${fmtNum(perDoseQty)} ${med.unit || ""}`.trim(),
        perDoseQty,
        perDayQty,
        stockFree,
        stockShortage,
        unit: med.unit || "ml",
        route: med.route || "",
        routeShort: shortRouteTag(med.route),
        slotLabel,
        progressText,
        isMastitis,
        udderQuarters: resolvedQuarters.slice(),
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
        diag: cleanMastitisDiag(c.diag || "Kontrolinė apžiūra", false),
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
    const rawAnimals = aDb && aDb.animals;
    if (Array.isArray(rawAnimals)) {
      for (const a of rawAnimals) {
        if (!a || typeof a !== "object") continue;
        if (a.id) animalsMap[a.id] = a;
        if (a.number) animalsMap[a.number] = a;
        if (a.ear) animalsMap[a.ear] = a;
      }
    } else if (rawAnimals && typeof rawAnimals === "object") {
      for (const [k, a] of Object.entries(rawAnimals)) {
        if (!a || typeof a !== "object") continue;
        animalsMap[k] = a;
        if (a.id) animalsMap[a.id] = a;
        if (a.number) animalsMap[a.number] = a;
        if (a.ear) animalsMap[a.ear] = a;
      }
    }
    const allTreatments = Array.isArray(tDb && tDb.treatments) ? tDb.treatments : [];
    const items = [];
    for (const t of allTreatments) {
      if (!t || isCancelledTreat(t)) continue;
      (t.meds || []).forEach((med, idx) => {
        items.push(...generateMedScheduleItems(t, med, idx, allTreatments, dailyState, catalog, animalsMap, mDb));
      });
    }
    items.push(...generateCheckupItems(dailyState));
    return items;
  }

  function getDailyTasksSnapshot(targetDate, opts = {}) {
    const tDb = opts.tDb || (typeof root.loadT === "function" ? root.loadT() : { treatments: [] });
    const mDb = opts.mDb || (typeof root.loadM === "function" ? root.loadM() : { catalog: {}, batches: {} });
    const aDb = opts.aDb || (typeof root.loadA === "function" ? root.loadA() : { animals: {}, farms: {} });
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

    // Greitieji diagnozių pasiūlymai paieškai (iš pasirinktos dienos darbų)
    const diagSet = new Set();
    for (const item of forDate) {
      const d = String(item.diag || "").trim();
      if (d) diagSet.add(d);
    }
    const diagSuggestions = [...diagSet].sort((a, b) => a.localeCompare(b, "lt"));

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
      diagSuggestions,
      basket,
      calendarDots
    };
  }

  /* ---------- VEIKSMAI (OFFLINE, ATOMINIAI) ---------- */

  function shiftIsoByDays(isoVal, days) {
    if (!isoVal || !days) return isoVal;
    const s = String(isoVal);
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return addDaysStr(s, days);
    const dt = new Date(s);
    if (Number.isNaN(dt.valueOf())) return isoVal;
    dt.setTime(dt.getTime() + days * 86400000);
    return dt.toISOString();
  }

  function markTaskDone(taskKey, dateStr, opts = {}) {
    const today = opts.today || getTodayStr();
    const doneDate = dateStr || today;
    if (diffDaysStr(today, doneDate) > 0) {
      return null; // Ateities dienų darbų pažymėti į priekį negalima
    }
    const tDb = opts.tDb || root.loadT();
    const daily = ensureDailyState(tDb);
    const nowIso = new Date().toISOString();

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
    if (!opts.tDb) persistT(tDb);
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
    if (!opts.tDb) persistT(tDb);
    return tDb;
  }

  function resolveOverdueYesterday(action, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const mDb = opts.mDb || (typeof root.loadM === "function" ? root.loadM() : { catalog: {}, batches: {} });
    const aDb = opts.aDb || (typeof root.loadA === "function" ? root.loadA() : { animals: {}, farms: {} });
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
      const shiftedTreatIds = new Set();
      for (const item of snap.overdueYesterday) {
        if (item.kind === "checkup") {
          const chk = daily.checkups.find((c) => c.id === item.checkupId);
          if (chk) chk.dueDate = today;
        } else if (!shiftedScheds.has(item.schedKey)) {
          shiftedScheds.add(item.schedKey);
          const cur = daily.schedules[item.schedKey] || {};
          cur.shiftDays = (Number(cur.shiftDays) || 0) + 1;
          daily.schedules[item.schedKey] = cur;
          // Gydymo žurnalo įrašo (datos/kurso/kiekio) NEKEIČIAM — tik prailginam galutinę išlauką +1 d.!
          const tr = (tDb.treatments || []).find((x) => x.id === item.treatmentId);
          const med = tr && tr.meds && tr.meds[item.medIndex];
          if (med && med.plannedLastDoseAt) {
            med.plannedLastDoseAt = shiftIsoByDays(med.plannedLastDoseAt, 1);
          }
          if (tr && !shiftedTreatIds.has(tr.id)) {
            shiftedTreatIds.add(tr.id);
            if (typeof root.computeTreatmentWithdrawalSummary === "function") {
              Object.assign(tr, root.computeTreatmentWithdrawalSummary(tr.meds || [], tr.firstDoseAt));
            } else {
              if (tr.milk_withdrawal_until) tr.milk_withdrawal_until = shiftIsoByDays(tr.milk_withdrawal_until, 1);
              if (tr.meat_withdrawal_until) tr.meat_withdrawal_until = shiftIsoByDays(tr.meat_withdrawal_until, 1);
            }
          }
        }
      }
    }

    if (!opts.tDb) persistT(tDb);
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
    if (!opts.tDb) persistT(tDb);
    return checkup;
  }

  function getChainCourseInfo(tr, med, allTreatments) {
    const rootId = tr.parent_treatment_id || tr.id;
    const medKey = String(med.med_key || "").trim();
    const medName = String(med.name || "").trim().toLowerCase();
    let totalDays = 0;
    let lastEndDate = String(tr.date || getTodayStr()).slice(0, 10);

    for (const other of allTreatments || []) {
      if (!other || isCancelledTreat(other)) continue;
      const inChain = other.id === rootId || other.parent_treatment_id === rootId || other.id === tr.id;
      if (!inChain) continue;
      for (const m of other.meds || []) {
        if (!m) continue;
        const sameMed = (medKey && m.med_key === medKey) || (!medKey && String(m.name || "").trim().toLowerCase() === medName);
        if (!sameMed) continue;
        const d = Number(m.courseDays) > 1 ? Math.round(Number(m.courseDays)) : 1;
        totalDays += d;
        const oDate = String(other.date || "").slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(oDate)) {
          const endD = addDaysStr(oDate, d);
          if (diffDaysStr(lastEndDate, endD) > 0) lastEndDate = endD;
        }
      }
    }
    if (totalDays < 1) totalDays = Number(med.courseDays) > 1 ? Math.round(Number(med.courseDays)) : 1;
    return { rootId, totalDays, nextDate: lastEndDate };
  }

  function findLatestContinuationDraft(tr, med, allTreatments) {
    if (!tr || !med) return null;
    const rootId = tr.parent_treatment_id || tr.id;
    const medKey = String(med.med_key || "").trim();
    const medName = String(med.name || "").trim().toLowerCase();
    const drafts = [];
    for (const other of allTreatments || []) {
      if (!other || other.id === tr.id || isCancelledTreat(other)) continue;
      if (other.parent_treatment_id !== rootId || !isDraftTreat(other)) continue;
      const matchMed = (other.meds || []).find((m) =>
        m && ((medKey && m.med_key === medKey) || (!medKey && String(m.name || "").trim().toLowerCase() === medName))
      );
      if (matchMed) drafts.push({ treat: other, med: matchMed });
    }
    if (!drafts.length) return null;
    drafts.sort((a, b) => {
      const dCmp = String(b.treat.date || "").localeCompare(String(a.treat.date || ""));
      if (dCmp !== 0) return dCmp;
      return String(b.treat.createdAt || "").localeCompare(String(a.treat.createdAt || ""));
    });
    return drafts[0];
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
    if (isDraftTreat(tr) && newDays < 1) return { ok: false, message: "Kursas negali būti trumpesnis nei 1 diena." };

    const card = (mDb.catalog && mDb.catalog[med.med_key]) || null;
    const intervalHours = Number(med.intervalHours) > 0 ? Number(med.intervalHours) : 24;
    const calcDoses = (d) => med.courseMode === "doses"
      ? Math.max(1, d)
      : (d <= 1 ? 1 : Math.max(1, Math.ceil((d * 24) / intervalHours - 1e-9)));

    const oldDoses = calcDoses(curDays);
    const newDoses = calcDoses(Math.max(1, newDays));
    const perDoseQty = oldDoses > 0 ? (Number(med.qty) / oldDoses) : Number(med.qty);
    const qtyDelta = round2((newDoses - oldDoses) * perDoseQty);

    const oldWd = computeMedWithdrawalDays(med);

    // 1. JUODRAŠTIS — koreguojame tiesiogiai tą patį įrašą ir sandėlį
    if (isDraftTreat(tr)) {
      const batch = findBatch(mDb, med.batchId);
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

      if (!opts.tDb) persistBoth(mDb, tDb);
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

    // 2. PATVIRTINTAS ŽURNALUI — seno įrašo neliečiam, bet „−“ leidžia atšaukti ką tik pridėtą nepatvirtintą tęsinio juodraštį!
    if (delta < 0) {
      const latest = findLatestContinuationDraft(tr, med, tDb.treatments || []);
      if (!latest) {
        return {
          ok: false,
          mode: "finalized_locked",
          message: "Patvirtinto VMVT įrašo trumpinti negalima — pridėtų nepatvirtintų tęsinio dienų nebėra."
        };
      }
      const dTreat = latest.treat;
      const dMed = latest.med;
      const removedWd = computeMedWithdrawalDays(dMed);
      // Grąžinam vaistą į sandėlį ir pašalinam susietą judėjimą
      for (const dm of dTreat.meds || []) {
        if (!dm) continue;
        const b = findBatch(mDb, dm.batchId);
        if (b && Number(dm.qty) > 0) {
          b.qty_left = round2(Number(b.qty_left || 0) + Number(dm.qty));
        }
      }
      if (Array.isArray(mDb.movements)) {
        mDb.movements = mDb.movements.filter((mv) => !mv || mv.treatment_id !== dTreat.id);
      }
      tDb.treatments = (tDb.treatments || []).filter((x) => !x || x.id !== dTreat.id);
      const daily = ensureDailyState(tDb);
      for (const k of Object.keys(daily.marks)) {
        if (k.startsWith(`med:${dTreat.id}:`)) delete daily.marks[k];
      }
      for (const k of Object.keys(daily.schedules)) {
        if (k.startsWith(`${dTreat.id}:`)) delete daily.schedules[k];
      }
      if (!opts.tDb) persistBoth(mDb, tDb);
      const wdDelta = (oldWd.maxDays ?? 0) - (removedWd.maxDays ?? 0);
      return {
        ok: true,
        mode: "continuation_draft_removed",
        courseDelta: -1,
        wdDelta,
        message: `Atšaukta pridėta tęsinio diena (${dTreat.date || ""}), vaistas (${fmtNum(dMed.qty)} ${dMed.unit}) grąžintas į sandėlį.`
      };
    }

    // delta > 0 patvirtintam gydymui → sukuriame tvarkingą +1 d. tęsinio juodraštį
    // Kaskada (×1,5) taikoma TIK jei visos grandinės (tėvinis + tęsiniai) dienos viršija lapelio max!
    const chain = getChainCourseInfo(tr, med, tDb.treatments || []);
    const nextChainDays = chain.totalDays + 1;
    const batch = findBatch(mDb, med.batchId);
    const addQty = round2(Math.max(0.01, perDoseQty * Math.max(1, newDoses - oldDoses)));
    if (batch) {
      const free = typeof root.availableQty === "function"
        ? root.availableQty(batch, (typeof root.loadN === "function" ? root.loadN().pending : []))
        : Number(batch.qty_left || 0);
      if (addQty > free + 1e-9) {
        return { ok: false, message: `Sandėlyje nepakanka „${med.name}“ pratęsimui (reikia ${fmtNum(addQty)} ${med.unit}, laisva: ${fmtNum(free)} ${med.unit}).` };
      }
      batch.qty_left = round2(Number(batch.qty_left || 0) - addQty);
    }

    const contDate = chain.nextDate || addDaysStr(String(tr.date || getTodayStr()).slice(0, 10), curDays);
    const contMed = JSON.parse(JSON.stringify(med));
    contMed.qty = addQty;
    contMed.courseDays = null;
    contMed.firstDoseAt = `${contDate}T08:00:00`;
    contMed.plannedLastDoseAt = `${contDate}T08:00:00`;
    // Pirma nuimam seną kaskadą kopijoje, tada perskaičiuojam pagal bendrą grandinės dienų skaičių
    if (contMed.cascade && contMed.cascade.enabled) {
      const rules = Array.isArray(contMed.withdrawalRulesSnapshot) ? contMed.withdrawalRulesSnapshot : [];
      for (const r of rules) {
        if (r && r.cascadeApplied && r._origDuration !== undefined) {
          r.duration = r._origDuration;
          r.unit = r._origUnit || "days";
          delete r._origDuration;
          delete r._origUnit;
          delete r.cascadeApplied;
        }
      }
      contMed.cascade = null;
    }
    recomputeCascadeForMed(contMed, card, nextChainDays, tr.withdrawalSpecies || "");

    const contId = typeof root.uid === "function" ? root.uid() : ("tr_cont_" + Date.now());
    const contTreat = {
      ...JSON.parse(JSON.stringify(tr)),
      id: contId,
      seq_no: null,
      journal_status: "draft",
      parent_treatment_id: chain.rootId,
      date: contDate,
      firstDoseAt: `${contDate}T08:00:00`,
      meds: [contMed],
      createdAt: new Date().toISOString()
    };
    if (typeof root.computeTreatmentWithdrawalSummary === "function") {
      Object.assign(contTreat, root.computeTreatmentWithdrawalSummary([contMed], contTreat.firstDoseAt));
    }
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
        note: `Gydymo pratęsimas (+1 d., viso ${nextChainDays} d.) iš Dienos darbų`
      });
    }
    if (!opts.tDb) persistBoth(mDb, tDb);
    return {
      ok: true,
      mode: "continuation_draft_created",
      courseDelta: 1,
      chainDays: nextChainDays,
      wdDelta: (computeMedWithdrawalDays(contMed).maxDays ?? 0) - (oldWd.maxDays ?? 0),
      cascadeEnabled: Boolean(contMed.cascade && contMed.cascade.enabled),
      message: `Sukurtas +1 d. tęsinio juodraštis (${contDate}, viso ${nextChainDays} d.)${contMed.cascade && contMed.cascade.enabled ? " — viršytas lapelio kursas, įjungta Kaskada (×1,5)" : " — įprasta lapelio išlauka"}.`
    };
  }

  function toggleUdderQuarter(treatmentId, quarterCode, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const mDb = opts.mDb || (typeof root.loadM === "function" ? root.loadM() : { catalog: {}, batches: {}, movements: [] });
    const tr = (tDb.treatments || []).find((x) => x.id === treatmentId);
    if (!tr) return { ok: false, quarters: [], message: "Gydymo įrašas nerastas." };

    if (!isDraftTreat(tr)) {
      return {
        ok: false,
        quarters: Array.isArray(tr.udder_quarters) ? tr.udder_quarters.slice() : [],
        message: "Patvirtinto VMVT įrašo ketvirčių keisti negalima."
      };
    }

    const duApi = root.vetDiagnosesUdder;
    const prevQuarters = Array.isArray(tr.udder_quarters) && tr.udder_quarters.length
      ? tr.udder_quarters.slice()
      : (duApi && typeof duApi.parseUdderQuartersFromDiagnosis === "function"
          ? duApi.parseUdderQuartersFromDiagnosis(tr.diag || "")
          : []);
    const nextQuarters = prevQuarters.slice();
    const idx = nextQuarters.indexOf(quarterCode);
    if (idx >= 0) nextQuarters.splice(idx, 1);
    else nextQuarters.push(quarterCode);

    const oldQ = Math.max(1, prevQuarters.length);
    const newQ = Math.max(1, nextQuarters.length);

    // Tik intramaminiams (į tešmenį) vaistams dozė ir kiekis tiesiogiai priklauso nuo ketvirčių skaičiaus!
    // Sisteminiams (i/m, i/v, s/c, per os) vaistams dozė nesikeičia.
    const plannedUpdates = [];
    if (oldQ !== newQ) {
      for (const m of tr.meds || []) {
        if (!m || !isIntramammaryMed(m)) continue;
        if (String(m.kind || "").toLowerCase() === "narkotinis") continue;
        const curQty = Number(m.qty);
        if (!Number.isFinite(curQty) || curQty <= 0) continue;
        const newQty = round2((curQty / oldQ) * newQ);
        const qtyDelta = round2(newQty - curQty);
        const batch = findBatch(mDb, m.batchId);
        if (qtyDelta > 0 && batch) {
          const free = typeof root.availableQty === "function"
            ? root.availableQty(batch, (typeof root.loadN === "function" ? root.loadN().pending : []))
            : Number(batch.qty_left || 0);
          if (qtyDelta > free + 1e-9) {
            return {
              ok: false,
              quarters: prevQuarters,
              message: `Sandėlyje nepakanka „${m.name}“ likučio ${newQ} ketvirčiams (reikia +${fmtNum(qtyDelta)} ${m.unit}, laisva: ${fmtNum(free)} ${m.unit}).`
            };
          }
        }
        plannedUpdates.push({ m, batch, newQty, qtyDelta });
      }
    }

    // Pritaikom pakeitimus atomiškai
    let changedMeds = 0;
    for (const u of plannedUpdates) {
      if (u.batch && u.qtyDelta !== 0) {
        u.batch.qty_left = round2(Number(u.batch.qty_left || 0) - u.qtyDelta);
      }
      u.m.qty = u.newQty;
      const courseMode = u.m.courseMode === "doses" ? "doses" : "days";
      const rawDays = Number(u.m.courseDays);
      const totalDays = Number.isFinite(rawDays) && rawDays > 1 ? Math.round(rawDays) : 1;
      const intervalHours = Number(u.m.intervalHours) > 0 ? Number(u.m.intervalHours) : 24;
      const totalDoses = courseMode === "doses"
        ? totalDays
        : (totalDays <= 1 ? 1 : Math.max(1, Math.ceil((totalDays * 24) / intervalHours - 1e-9)));
      const perDose = totalDoses > 0 ? round2(u.newQty / totalDoses) : u.newQty;
      u.m.dose = `${fmtNum(perDose)} ${u.m.unit || "vnt."} per kartą`;
      const mov = (mDb.movements || []).find((mv) => mv && mv.treatment_id === tr.id && mv.batch_id === u.m.batchId);
      if (mov) mov.qty = u.newQty;
      changedMeds += 1;
    }

    tr.udder_quarters = nextQuarters;
    if (duApi && typeof duApi.applyUdderQuartersToDiagnosis === "function" && tr.diag) {
      tr.diag = duApi.applyUdderQuartersToDiagnosis(tr.diag, nextQuarters);
    }

    if (!opts.tDb) {
      if (changedMeds > 0) persistBoth(mDb, tDb);
      else persistT(tDb);
    }
    return {
      ok: true,
      quarters: nextQuarters,
      changedMeds,
      message: changedMeds > 0
        ? `Ketvirčiai atnaujinti (${newQ} ketv.) — intramaminio vaisto dozė ir sandėlis perskaičiuoti.`
        : `Ketvirčiai atnaujinti (sisteminio vaisto dozė nesikeičia).`
    };
  }

  function setTreatmentOutcome(treatmentId, outcome, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const tr = (tDb.treatments || []).find((x) => x.id === treatmentId);
    if (!tr) return false;
    tr.outcome = outcome;
    tr.outcome_date = opts.outcomeDate || getTodayStr();
    const daily = ensureDailyState(tDb);
    (tr.meds || []).forEach((_, idx) => {
      const sk = `${tr.id}:${idx}`;
      const cur = daily.schedules[sk] || {};
      cur.stoppedAfterDose = 0;
      daily.schedules[sk] = cur;
    });
    if (!opts.tDb) persistT(tDb);
    return true;
  }

  function stopMedOnly(treatmentId, medIndex, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const tr = (tDb.treatments || []).find((x) => x.id === treatmentId);
    if (!tr) return { ok: false, message: "Gydymo įrašas nerastas." };
    if (!isDraftTreat(tr)) {
      return { ok: false, message: "Patvirtinto VMVT įrašo nutraukti negalima — naują gydymą pradėkite per „Gydymas“." };
    }
    const daily = ensureDailyState(tDb);
    const sk = `${tr.id}:${medIndex}`;
    const cur = daily.schedules[sk] || {};
    cur.stoppedAfterDose = 0;
    daily.schedules[sk] = cur;
    if (!opts.tDb) persistT(tDb);
    return { ok: true, message: "Vaisto ateities dozės sustabdytos. Esama išlauka išliko." };
  }

  function stopMedAndOpenNew(treatmentId, medIndex) {
    const res = stopMedOnly(treatmentId, medIndex);
    if (!res || !res.ok) return res;
    if (typeof root.startTreatmentContinuation === "function") {
      root.startTreatmentContinuation(treatmentId);
    } else if (typeof root.switchTab === "function") {
      root.switchTab("treat");
    }
    return res;
  }

  function toggleMilkerTransfer(treatmentId, medIndex, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const mDb = opts.mDb || (typeof root.loadM === "function" ? root.loadM() : { catalog: {}, batches: {} });
    const tr = (tDb.treatments || []).find((x) => x.id === treatmentId);
    const med = tr && tr.meds && tr.meds[medIndex];
    if (!tr || !med) return { ok: false, message: "Įrašas nerastas." };

    const wantMilker = !med.handoverToKeeper;
    if (wantMilker) {
      if (String(med.kind || "").toLowerCase() === "narkotinis") {
        return { ok: false, message: "Narkotinio vaisto negalima perduoti melžėjai (VMVT B1-457 43.9 p.)." };
      }
      const card = (mDb.catalog && mDb.catalog[med.med_key]) || {};
      const isVetOnly = card.rxStatus === "tik_vet" || Boolean(card.leafletData && card.leafletData.vet_only);
      if (isVetOnly) {
        return { ok: false, message: `„${med.name}“ pažymėtas „tik veterinarijos gydytojui“ — melžėjai perduoti negalima (B1-457 43.9 p.).` };
      }
    }
    med.handoverToKeeper = wantMilker;
    med.usageType = wantMilker ? "testinis" : "sunaudota";
    if (!opts.tDb) persistT(tDb);
    return {
      ok: true,
      role: wantMilker ? "milker" : "vet",
      message: wantMilker
        ? `„${med.name}“ perduota į Melžėjos darbų skirtuką.`
        : `„${med.name}“ grąžinta į Mano darbų skirtuką.`
    };
  }

  function setMedShift(treatmentId, medIndex, shiftName, opts = {}) {
    const tDb = opts.tDb || root.loadT();
    const daily = ensureDailyState(tDb);
    const sk = `${treatmentId}:${medIndex}`;
    const cur = daily.schedules[sk] || {};
    cur.shift = shiftName;
    daily.schedules[sk] = cur;
    if (!opts.tDb) persistT(tDb);
    return shiftName;
  }

  function formatLtDateFull(isoDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ""))) return String(isoDate || "");
    const [y, m, d] = isoDate.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const wdNames = ["sekmadienis", "pirmadienis", "antradienis", "trečiadienis", "ketvirtadienis", "penktadienis", "šeštadienis"];
    const mGen = (LT_MONTHS_GEN[m - 1] || "").toLowerCase();
    return `${y} m. ${mGen} ${d} d., ${wdNames[dt.getUTCDay()] || ""}`;
  }

  /* ---------- SVG 4 KETVIRČIŲ IKONOS (KP / DP / KU / DU) ---------- */

  function buildQuarterSvg(quarters, interactive, onToggle) {
    const qSet = new Set(Array.isArray(quarters) ? quarters : []);
    const size = interactive ? 84 : 22;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.style.cssText = interactive ? "display:block;cursor:pointer;user-select:none;flex-shrink:0;" : "display:inline-block;vertical-align:middle;flex-shrink:0;";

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

  /* ---------- UI RENDERINIMAS (TIKSLUS DIZAINAS) ---------- */

  function h(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function collapseExpanded(taskKey) {
    uiState.expandedTaskKey = null;
    uiState.editUnlockedKey = null;
    uiState.flashTaskKey = taskKey;
    setTimeout(() => {
      if (uiState.flashTaskKey === taskKey) {
        uiState.flashTaskKey = null;
        const flashed = document.querySelector(".dt-flash");
        if (flashed) flashed.classList.remove("dt-flash");
      }
    }, 1100);
    renderDailyTasksTab();
  }

  function renderCalendarPopup(snap) {
    const pop = h("div", "dt-cal-card");
    const y = uiState.calYear || Number(snap.date.slice(0, 4));
    const m = Number.isInteger(uiState.calMonth) ? uiState.calMonth : (Number(snap.date.slice(5, 7)) - 1);

    const head = h("div", "dt-cal-head");
    const navGrp = h("div", "dt-cal-nav-grp");
    const prevBtn = h("button", "dt-cal-arrow", "‹");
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

    const nextBtn = h("button", "dt-cal-arrow", "›");
    nextBtn.type = "button";
    nextBtn.onclick = () => {
      let nm = m + 1, ny = y;
      if (nm > 11) { nm = 0; ny += 1; }
      uiState.calYear = ny; uiState.calMonth = nm;
      renderDailyTasksTab();
    };
    navGrp.append(prevBtn, mSel, ySel, nextBtn);

    const rightGrp = h("div", "dt-cal-right");
    const jumpToday = h("button", "dt-cal-today", "📅 Šiandien");
    jumpToday.type = "button";
    jumpToday.onclick = () => {
      uiState.selectedDate = snap.today;
      uiState.calendarOpen = false;
      uiState.expandedTaskKey = null;
      renderDailyTasksTab();
    };
    const closeCal = h("button", "dt-cal-close", "✕");
    closeCal.type = "button";
    closeCal.onclick = () => { uiState.calendarOpen = false; renderDailyTasksTab(); };
    rightGrp.append(jumpToday, closeCal);
    head.append(navGrp, rightGrp);
    pop.appendChild(head);

    const wdRow = h("div", "dt-cal-weekdays");
    for (const wd of LT_WEEKDAYS) wdRow.appendChild(h("span", "", wd));
    pop.appendChild(wdRow);

    const grid = h("div", "dt-cal-days");
    const firstDay = new Date(Date.UTC(y, m, 1));
    const startOffset = (firstDay.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    for (let i = 0; i < startOffset; i++) grid.appendChild(h("div"));

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${y}-${pad2(m + 1)}-${pad2(day)}`;
      const dots = snap.calendarDots[iso];
      const cell = h("button", "dt-cal-cell");
      cell.type = "button";
      if (iso === snap.date) cell.classList.add("selected");
      if (iso === snap.today) cell.classList.add("is-today");
      cell.appendChild(h("span", "", String(day)));
      if (dots && (dots.hasVet || dots.hasMilker)) {
        const ind = h("span", "dt-cal-ind");
        if (dots.hasVet) ind.appendChild(h("i", "dt-dot-blue"));
        if (dots.hasMilker) ind.appendChild(h("i", "dt-dot-amber"));
        cell.appendChild(ind);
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

    const foot = h("div", "dt-cal-foot");
    const leg = h("div", "dt-cal-legend");
    leg.innerHTML = '<span><i class="dt-dot-blue"></i> Veterinaro darbai</span><span><i class="dt-dot-amber"></i> Melžėjos darbai</span>';
    foot.append(leg, h("span", "", "Paspauskite dieną darbams atverti"));
    pop.appendChild(foot);
    return pop;
  }

  function renderExpandedDetail(item, shiftLabel) {
    const exp = h("div", "dt-exp");
    const canEdit = uiState.editUnlockedKey === item.taskKey;

    // Viršutinė juosta: pavadinimas + apsaugos mygtukas „🔒 Keisti“ / „🔓 Baigti keitimą“
    const top = h("div", "dt-exp-top");
    top.appendChild(h("div", "dt-exp-title", `Gydymo koregavimas${item.route ? " (" + item.route + ")" : ""}`));
    const editBtn = h("button", canEdit ? "dt-btn-edit-lock unlocked" : "dt-btn-edit-lock", canEdit ? "🔓 Baigti keitimą" : "🔒 Keisti");
    editBtn.type = "button";
    editBtn.onclick = (e) => {
      e.stopPropagation();
      uiState.editUnlockedKey = canEdit ? null : item.taskKey;
      renderDailyTasksTab();
    };
    top.appendChild(editBtn);
    exp.appendChild(top);

    // Pranešimo juosta pačioje išskleistoje kortelėje (kad telefone per visą ekraną visada matytųsi!)
    if (uiState.notice) {
      const nCls = uiState.notice.type === "err" ? "dt-info-strip is-err" : (uiState.notice.type === "ok" ? "dt-info-strip is-ok" : "dt-info-strip");
      const nBox = h("div", nCls);
      nBox.appendChild(h("span", "", uiState.notice.text));
      const xBtn = h("button", "dt-btn-close-strip", "Uždaryti");
      xBtn.type = "button";
      xBtn.onclick = (e) => { e.stopPropagation(); uiState.notice = null; renderDailyTasksTab(); };
      nBox.appendChild(xBtn);
      exp.appendChild(nBox);
    }

    // 3 stulpelių info eilė: Diagnozė / Preparatas / Dozė
    const g3 = h("div", "dt-exp-grid3");
    const col1 = h("div");
    col1.appendChild(h("span", "dt-flbl", "Gydymo protokolas (diagnozė)"));
    col1.appendChild(h("div", "dt-freadonly", item.diag || "—"));
    const col2 = h("div");
    col2.appendChild(h("span", "dt-flbl", "Preparatas"));
    col2.appendChild(h("div", "dt-freadonly", item.medName));
    const col3 = h("div");
    col3.appendChild(h("span", "dt-flbl", "Dozė"));
    col3.appendChild(h("div", "dt-freadonly", item.kind === "med" ? `${fmtNum(item.perDoseQty)} ${item.unit}` : "Be vaistų"));
    g3.append(col1, col2, col3);
    exp.appendChild(g3);

    if (item.isGroup && item.animalIds.length) {
      const grpNote = h("div", "dt-stop-note", `Grupės gyvuliai (${item.animalIds.length}): ${item.animalIds.join(", ")}`);
      exp.appendChild(grpNote);
    }

    if (item.kind === "med") {
      // Apatiniai valdikliai: Kursas (- / +), Išlauka (dienomis), Melžimo pamaina + Gardas
      const bot = h("div", "dt-exp-bottom");

      const cBox = h("div");
      cBox.appendChild(h("span", "dt-flbl", `Kursas${item.leafletMax ? ` (lapelyje ${item.leafletMax} d.)` : ""}`));
      const stepper = h("div", "dt-stepper");
      const minusBtn = h("button", "dt-step-btn", "−");
      minusBtn.type = "button";
      minusBtn.disabled = !canEdit || item.isNarcotic || (item.isDraft ? item.totalDays <= 1 : !item.hasPendingContinuationDraft);
      minusBtn.title = !canEdit
        ? "Pirmiausia paspauskite „Keisti“"
        : (!item.isDraft
            ? (item.hasPendingContinuationDraft ? "Atšaukti paskutinę pridėtą tęsinio juodraščio dieną (grąžinti į sandėlį)" : "Patvirtinto VMVT įrašo trumpinti negalima")
            : "Sutrumpinti 1 diena");
      minusBtn.onclick = (e) => {
        e.stopPropagation();
        if (!canEdit) return;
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
      const valSpan = h("span", "dt-course-val", item.progressText);
      const plusBtn = h("button", "dt-step-btn", "+");
      plusBtn.type = "button";
      plusBtn.disabled = !canEdit || item.isNarcotic || item.stockShortage;
      plusBtn.title = !canEdit
        ? "Pirmiausia paspauskite „Keisti“"
        : (item.stockShortage
            ? `Sandėlyje pasibaigė / nepakanka likučio pratęsimui (liko ${fmtNum(item.stockFree)} ${item.unit})`
            : (!item.isDraft ? "Pridėti +1 d. kaip naują tęsinio juodraštį" : "Pratęsti 1 diena"));
      plusBtn.onclick = (e) => {
        e.stopPropagation();
        if (!canEdit) return;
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
      stepper.append(minusBtn, valSpan, plusBtn);
      cBox.appendChild(stepper);
      if (item.stockShortage) {
        const stWarn = h("div", "dt-stop-note", `⚠ Sandėlyje nepakanka likučio pratęsimui (liko ${fmtNum(item.stockFree)} ${item.unit}, reikia ${fmtNum(item.perDayQty)} ${item.unit}).`);
        stWarn.style.color = "#b91c1c";
        stWarn.style.fontWeight = "600";
        stWarn.style.marginTop = "4px";
        cBox.appendChild(stWarn);
      } else if (item.isNarcotic) cBox.appendChild(h("div", "dt-stop-note", "Narkotinis vaistas – keičiamas per Gydymų / Narkotikų skiltį."));
      else if (!item.isDraft) cBox.appendChild(h("div", "dt-stop-note", "Patvirtintas VMVT įrašas: trumpinti negalima, o + sukurs naują +1 d. tęsinio juodraštį."));

      const wBox = h("div");
      wBox.appendChild(h("span", "dt-flbl", "Išlauka (pienui / mėsai)"));
      const wVal = h("div", "dt-wd-val");
      const milkStr = item.wdMilkDays !== null ? `Pienas: ${item.wdMilkDays} d.` : "";
      const meatStr = item.wdMeatDays !== null ? `Mėsa: ${item.wdMeatDays} d.` : "";
      wVal.textContent = [milkStr, meatStr].filter(Boolean).join("  •  ") || item.wdText;
      wBox.appendChild(wVal);

      const sBox = h("div");
      sBox.appendChild(h("span", "dt-flbl", "Melžimo pamaina"));
      const shiftSel = document.createElement("select");
      shiftSel.className = "dt-fselect";
      shiftSel.disabled = !canEdit;
      ["Rytinis melžimas", "Vakarinis melžimas"].forEach((optTxt) => {
        const o = h("option", "", optTxt); o.value = optTxt;
        shiftSel.appendChild(o);
      });
      shiftSel.value = shiftLabel;
      shiftSel.onclick = (e) => e.stopPropagation();
      shiftSel.onchange = () => {
        if (!canEdit) return;
        setMedShift(item.treatmentId, item.medIndex, shiftSel.value);
        renderDailyTasksTab();
      };
      sBox.appendChild(shiftSel);

      if (item.animalId && !item.isGroup) {
        const pLbl = h("span", "dt-flbl", "Gardas / sekcija");
        pLbl.style.marginTop = "8px";
        const pInp = document.createElement("input");
        pInp.type = "text";
        pInp.className = "dt-finput";
        pInp.placeholder = "pvz. Gydymo gardas";
        pInp.value = item.pen || "";
        pInp.disabled = !canEdit;
        pInp.onclick = (e) => e.stopPropagation();
        pInp.onchange = () => {
          if (!canEdit) return;
          const tDb = root.loadT();
          ensureDailyState(tDb).animalPens[item.animalId] = pInp.value.trim();
          persistT(tDb);
          renderDailyTasksTab();
        };
        sBox.append(pLbl, pInp);
      }

      bot.append(cBox, wBox, sBox);
      exp.appendChild(bot);

      // Tešmens ketvirčių apskritimas (visada kai diagnozė mastitas arba intramaminis vaistas)
      if (item.isMastitis) {
        const uBox = h("div", "dt-udder-box");
        const qInteractive = canEdit && item.isDraft;
        uBox.appendChild(buildQuarterSvg(item.udderQuarters, qInteractive, (code) => {
          if (!qInteractive) return;
          const res = toggleUdderQuarter(item.treatmentId, code);
          if (res && res.message) uiState.notice = { type: res.ok ? "ok" : "err", text: res.message };
          renderDailyTasksTab();
        }));
        const uTxt = h("div");
        uTxt.appendChild(h("div", "dt-flbl", "Tešmens ketvirčiai"));
        if (!item.isDraft) {
          uTxt.appendChild(h("div", "dt-stop-note", "Patvirtinto VMVT įrašo ketvirčių keisti negalima."));
        }
        uBox.appendChild(uTxt);
        exp.appendChild(uBox);
      }

      // Gydymo baigtis
      exp.appendChild(h("div", "dt-outcome-lbl", "Gydymo baigtis (užbaigia ir išvalo likusias užduotis):"));
      const outPills = h("div", "dt-outcome-pills");
      [
        ["Pasveiko", "✓ Pasveiko", "dt-btn-outcome"],
        ["Išbrokuota", "↪ Išbrokuota", "dt-btn-outcome"],
        ["Nugaišo", "✕ Nugaišo", "dt-btn-outcome dead"]
      ].forEach(([val, lbl, cls]) => {
        const b = h("button", cls, lbl);
        b.type = "button";
        b.disabled = !canEdit;
        b.onclick = (e) => {
          e.stopPropagation();
          if (!canEdit) return;
          setTreatmentOutcome(item.treatmentId, val, { outcomeDate: uiState.selectedDate || getTodayStr() });
          uiState.expandedTaskKey = null;
          uiState.editUnlockedKey = null;
          uiState.notice = { type: "ok", text: `Gyvuliui ${item.animalLabel} užfiksuota baigtis: „${val}“. Ateities darbai išvalyti.` };
          renderDailyTasksTab();
        };
        outPills.appendChild(b);
      });
      exp.appendChild(outPills);

      // Nutraukimas / Keitimas (tik nepatvirtintiems juodraštiniams gydymams!)
      exp.appendChild(h("div", "dt-stop-note",
        item.isDraft
          ? "Nutraukus arba pakeitus vaistą, esama pieno/mėsos išlauka išlieka."
          : "Patvirtinto VMVT įrašo nutraukti negalima — naują gydymą pradėkite per „Gydymas“."
      ));
      const stopRow = h("div", "dt-stop-actions");
      const stopBtn = h("button", "dt-btn-stop", "⏹ Nutraukti vaistą");
      stopBtn.type = "button";
      stopBtn.disabled = !canEdit || !item.isDraft;
      stopBtn.onclick = (e) => {
        e.stopPropagation();
        if (!canEdit) return;
        const res = stopMedOnly(item.treatmentId, item.medIndex);
        uiState.expandedTaskKey = null;
        uiState.editUnlockedKey = null;
        uiState.notice = { type: res.ok ? "ok" : "err", text: res.ok ? `Vaisto „${item.medName}“ ateities dozės sustabdytos. Esama išlauka išliko.` : res.message };
        renderDailyTasksTab();
      };
      const switchBtn = h("button", "dt-btn-switch", "⇄ Nutraukti ir keisti vaistą");
      switchBtn.type = "button";
      switchBtn.disabled = !canEdit || !item.isDraft;
      switchBtn.onclick = (e) => {
        e.stopPropagation();
        if (!canEdit) return;
        const res = stopMedAndOpenNew(item.treatmentId, item.medIndex);
        if (res && !res.ok) {
          uiState.notice = { type: "err", text: res.message };
          renderDailyTasksTab();
        }
      };
      stopRow.append(stopBtn, switchBtn);
      exp.appendChild(stopRow);
    }

    return exp;
  }

  function renderTaskRow(item, isExpanded, dailyState, snap) {
    const card = h("div", "dt-card");
    if (item.isLast && !item.isDone) card.classList.add("is-last");
    if (isExpanded) card.classList.add("is-expanded");
    if (uiState.flashTaskKey === item.taskKey) card.classList.add("dt-flash");

    const sched = item.schedKey && dailyState && dailyState.schedules ? dailyState.schedules[item.schedKey] : null;
    const shiftLabel = (sched && sched.shift)
      || (item.slotLabel === "Vakaras" ? "Vakarinis melžimas" : "Rytinis melžimas");
    const isFutureDate = diffDaysStr(snap.today, snap.date) > 0;
    const isPastDate = diffDaysStr(snap.date, snap.today) > 0;

    const row = h("div", "dt-row");
    row.onclick = () => {
      if (uiState.expandedTaskKey === item.taskKey) collapseExpanded(item.taskKey);
      else {
        uiState.expandedTaskKey = item.taskKey;
        uiState.flashTaskKey = null;
        renderDailyTasksTab();
      }
    };

    const left = h("div", "dt-left");
    const chkBtn = h("button", item.isDone ? "dt-chk is-done" : "dt-chk", item.isDone ? "✓" : "");
    chkBtn.type = "button";
    if (isFutureDate && !item.isDone) {
      chkBtn.disabled = true;
      chkBtn.title = "Ateities dienų darbų pažymėti į priekį negalima";
    } else {
      chkBtn.title = item.isDone ? "Grąžinti į neatliktus" : "Pažymėti kaip atliktą";
    }
    chkBtn.onclick = (e) => {
      e.stopPropagation();
      if (item.isDone) {
        const doneBeforeToday = (item.doneDate && diffDaysStr(item.doneDate, snap.today) > 0) || isPastDate;
        if (doneBeforeToday && typeof root.confirm === "function") {
          const ok = root.confirm(`Ar tikrai norite nuimti ankstesnės dienos (${item.doneDate || snap.date}) atlikimo žymą gyvuliui ${item.animalLabel}?`);
          if (!ok) return;
        }
        undoTaskDone(item.taskKey);
        uiState.checkupPrompt = null;
      } else {
        if (isFutureDate) {
          uiState.notice = { type: "err", text: "Ateities dienų darbų pažymėti į priekį negalima — leidžiama pildyti tik šiandieną ir ankstesnes dienas." };
          renderDailyTasksTab();
          return;
        }
        const doneDate = snap.date || snap.today;
        markTaskDone(item.taskKey, doneDate, { today: snap.today });
        if (uiState.expandedTaskKey === item.taskKey) uiState.expandedTaskKey = null;
        if (item.kind === "med" && item.isLast) {
          if (uiState.skipCheckupPrompt) {
            setTreatmentOutcome(item.treatmentId, "Pasveiko", { outcomeDate: doneDate });
            uiState.checkupPrompt = null;
            uiState.notice = { type: "ok", text: `Paskutinė dozė atlikta — gyvuliui ${item.animalLabel} iškart užfiksuota „Pasveiko“.` };
          } else {
            uiState.checkupPrompt = {
              treatmentId: item.treatmentId,
              farmId: item.farmId,
              animalId: item.animalId,
              animalLabel: item.animalLabel,
              pen: item.pen,
              diag: item.diag,
              doneDate,
              dueDate: addDaysStr(doneDate, 2)
            };
          }
        }
      }
      renderDailyTasksTab();
    };
    left.appendChild(chkBtn);

    const info = h("div", "dt-info");
    const badges = h("div", "dt-badges");
    badges.appendChild(h("span", item.isDone ? "dt-ear is-done" : "dt-ear", item.animalLabel));
    if (item.pen) badges.appendChild(h("span", "dt-pill-tag dt-pill-gray", item.pen));
    badges.appendChild(h("span", item.role === "milker" ? "dt-pill-tag dt-pill-milker" : "dt-pill-tag dt-pill-vet",
      item.role === "milker" ? "Melžėjai" : "Vet. gydytojas"));
    if (item.routeShort) badges.appendChild(h("span", "dt-pill-tag dt-pill-route", item.routeShort));
    if (item.isMastitis) badges.appendChild(buildQuarterSvg(item.udderQuarters, false));
    if (item.isLast && !item.isDone) badges.appendChild(h("span", "dt-pill-tag dt-pill-last", "⚑ PASKUTINIS"));
    if (item.relapse) badges.appendChild(h("span", "dt-pill-tag dt-pill-relapse", "RECIDYVAS"));
    if (item.cascadeActive) badges.appendChild(h("span", "dt-pill-tag dt-pill-cascade", "KASKADA (×1.5)"));
    info.appendChild(badges);

    const sub = h("div", item.isDone ? "dt-sub is-done" : "dt-sub");
    if (item.diag) {
      sub.appendChild(h("span", "dt-sub-diag", item.diag));
      sub.appendChild(document.createTextNode("  •  "));
    }
    const medLine = item.kind === "med"
      ? `${item.medName} (${fmtNum(item.perDoseQty)} ${item.unit}${item.route ? ", " + item.route : ""})`
      : item.medName;
    sub.appendChild(document.createTextNode(medLine));
    sub.appendChild(document.createElement("br"));

    const delta = item.schedKey ? uiState.deltaBadges[item.schedKey] : null;
    const progCls = item.isLast && !item.isDone ? "dt-course-green" : "";
    const progSpan = h("span", progCls, `• ${item.progressText}${item.isLast && !item.isDone ? " (paskutinė kurso d.)" : ""}`);
    if (delta && delta.courseDelta) progSpan.appendChild(h("sup", "dt-sup-red", `${delta.courseDelta > 0 ? "+" : ""}${delta.courseDelta}`));
    sub.appendChild(progSpan);
    if (item.wdText) {
      const wdSpan = h("span", "", `  •  ${item.wdText}`);
      if (delta && delta.wdDelta) wdSpan.appendChild(h("sup", "dt-sup-red", `${delta.wdDelta > 0 ? "+" : ""}${delta.wdDelta}`));
      sub.appendChild(wdSpan);
    }
    info.appendChild(sub);
    left.appendChild(info);

    const right = h("div", "dt-right");
    right.appendChild(h("span", "dt-shift-pill", shiftLabel));
    if (item.kind === "med" && !item.isDone && !item.isNarcotic) {
      const trBtn = h("button", "dt-transfer-btn", item.role === "milker" ? "Grąžinti vet." : "Perduoti melžėjai");
      trBtn.type = "button";
      trBtn.onclick = (e) => {
        e.stopPropagation();
        const res = toggleMilkerTransfer(item.treatmentId, item.medIndex);
        uiState.notice = { type: res.ok ? "ok" : "err", text: res.message };
        if (uiState.expandedTaskKey === item.taskKey) uiState.expandedTaskKey = null;
        renderDailyTasksTab();
      };
      right.appendChild(trBtn);
    }

    row.append(left, right);
    card.appendChild(row);
    if (isExpanded) card.appendChild(renderExpandedDetail(item, shiftLabel));
    return card;
  }

  function renderDailyTasksTab() {
    const mount = typeof root.$ === "function" ? root.$("dt-root") : document.getElementById("dt-root");
    if (!mount) return;

    // Išsaugom paieškos laukelio žymeklį, kad rašant nešokinėtų fokusas
    const prevActive = typeof document !== "undefined" ? document.activeElement : null;
    const wasSearchFocused = Boolean(prevActive && prevActive.id === "dt-search-inp");
    const prevSelStart = wasSearchFocused ? prevActive.selectionStart : null;
    const prevSelEnd = wasSearchFocused ? prevActive.selectionEnd : null;

    const today = getTodayStr();
    if (!uiState.selectedDate) uiState.selectedDate = today;
    const tDb = typeof root.loadT === "function" ? root.loadT() : { treatments: [] };
    const dailyState = ensureDailyState(tDb);
    const snap = getDailyTasksSnapshot(uiState.selectedDate, {
      tDb,
      today,
      role: uiState.activeRole,
      searchQuery: uiState.searchQuery
    });

    mount.textContent = "";
    const shell = h("div", "dt-shell");

    // VĖLUOJANTYS VAKARYKŠČIAI DARBAI (viršuje kaip raudona juosta)
    if (snap.overdueYesterday.length > 0) {
      const ov = h("div", "dt-overdue-strip");
      const ovLeft = h("div", "dt-overdue-left");
      const ovCows = [...new Set(snap.overdueYesterday.map((x) => `${x.earShort || x.animalLabel} (${x.medName})`))].slice(0, 3).join(", ");
      ovLeft.appendChild(h("span", "", `🕒 Vėluoja ${snap.overdueYesterday.length} užd. iš vakar:`));
      ovLeft.appendChild(h("span", "dt-overdue-cows", ovCows + (snap.overdueYesterday.length > 3 ? "…" : "")));
      const ovBtns = h("div", "dt-overdue-btns");
      const bYest = h("button", "dt-btn-ov-blue", "📅 Atlikta vakar (pamiršau pažymėti)");
      bYest.type = "button";
      bYest.onclick = () => {
        const res = resolveOverdueYesterday("done_yesterday");
        uiState.notice = { type: "ok", text: `Užskaityta vakarykšte data (${res.count} užd.). Gydymo dienos ir išlaukos nepasislinko.` };
        renderDailyTasksTab();
      };
      const bToday = h("button", "dt-btn-ov-red", "✓ Atlikti ir paslinkti kursą (+1 d.)");
      bToday.type = "button";
      bToday.onclick = () => {
        const res = resolveOverdueYesterday("move_today");
        uiState.notice = { type: "info", text: `Perkelta į šiandieną (${res.count} užd.). Galutinė išlauka ir grafikas pastumti +1 d. (VMVT žurnalo įrašas nepakeistas).` };
        renderDailyTasksTab();
      };
      ovBtns.append(bYest, bToday);
      ov.append(ovLeft, ovBtns);
      shell.appendChild(ov);
    }

    // 1 EILUTĖ — Pavadinimas, data su kalendoriumi ir „+ Naujas“
    const topBar = h("div", "dt-top-bar");
    const titleArea = h("div", "dt-title-area");
    const h2 = h("h2", "", "Dienos gydymo darbai");
    if (snap.date !== snap.today) {
      const isFut = diffDaysStr(snap.today, snap.date) > 0;
      h2.appendChild(h("span", "dt-other-day-badge", isFut ? "Ateities diena (tik peržiūra)" : "Ankstesnė diena"));
    }
    titleArea.appendChild(h2);

    const dateRow = h("div", "dt-date-row");
    const dateBtn = h("button", "dt-date-trigger", `📅 ${formatLtDateFull(snap.date)} ${uiState.calendarOpen ? "⌃" : "⌄"}`);
    dateBtn.type = "button";
    dateBtn.onclick = () => {
      uiState.calendarOpen = !uiState.calendarOpen;
      uiState.calYear = Number(snap.date.slice(0, 4));
      uiState.calMonth = Number(snap.date.slice(5, 7)) - 1;
      renderDailyTasksTab();
    };
    dateRow.appendChild(dateBtn);
    if (snap.date !== snap.today) {
      const retToday = h("button", "dt-btn-return-today", "📅 Grįžti į šiandien");
      retToday.type = "button";
      retToday.onclick = () => {
        uiState.selectedDate = snap.today;
        uiState.calendarOpen = false;
        uiState.expandedTaskKey = null;
        renderDailyTasksTab();
      };
      dateRow.appendChild(retToday);
    }
    titleArea.appendChild(dateRow);

    const newBtn = h("button", "dt-btn-new", "+ Naujas");
    newBtn.type = "button";
    newBtn.onclick = () => {
      if (typeof root.switchTab === "function") root.switchTab("treat");
      const newCard = document.getElementById("t-new-card");
      if (newCard) newCard.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    topBar.append(titleArea, newBtn);
    shell.appendChild(topBar);

    if (uiState.calendarOpen) shell.appendChild(renderCalendarPopup(snap));

    // 2 EILUTĖ — Mažas kvadratukas (be užrašo) + Segmentuota mėlyna kapsulė + Paieška + Vaistų krepšelis
    const navBar = h("div", "dt-nav-bar");
    const skipChk = document.createElement("input");
    skipChk.type = "checkbox";
    skipChk.className = "dt-skip-chk";
    skipChk.checked = Boolean(uiState.skipCheckupPrompt);
    skipChk.title = "Neklausti dėl +2 d. kontrolinės apžiūros — pažymėjus paskutinę dozę iškart uždėti „Pasveiko“";
    skipChk.setAttribute("aria-label", skipChk.title);
    skipChk.onchange = () => {
      uiState.skipCheckupPrompt = skipChk.checked;
    };
    navBar.appendChild(skipChk);

    const seg = h("div", "dt-seg-tabs");
    [
      ["vet", `Mano darbai (${snap.counts.vet})`],
      ["milker", `Melžėjos (${snap.counts.milker})`],
      ["done", `Atlikti (${snap.counts.done})`]
    ].forEach(([id, lbl]) => {
      const b = h("button", uiState.activeRole === id ? "dt-seg-tab active" : "dt-seg-tab", lbl);
      b.type = "button";
      b.onclick = () => {
        uiState.activeRole = id;
        uiState.expandedTaskKey = null;
        renderDailyTasksTab();
      };
      seg.appendChild(b);
    });
    navBar.appendChild(seg);

    const searchBtn = h("button", uiState.searchOpen ? "dt-tool-circle active" : "dt-tool-circle", "🔍");
    searchBtn.type = "button";
    searchBtn.title = "Paieška pagal ausies Nr., gardą, vaistą arba diagnozę";
    searchBtn.onclick = () => {
      uiState.searchOpen = !uiState.searchOpen;
      if (!uiState.searchOpen) uiState.searchQuery = "";
      renderDailyTasksTab();
      if (uiState.searchOpen) {
        const inp = document.getElementById("dt-search-inp");
        if (inp) inp.focus();
      }
    };

    const totalShots = snap.basket.reduce((s, b) => s + b.shotsCount, 0);
    const basketBtn = h("button", uiState.basketOpen ? "dt-basket-pill active" : "dt-basket-pill", `🧰 ${totalShots}`);
    basketBtn.type = "button";
    basketBtn.title = "Vaistų krepšelis pasirinktai dienai";
    basketBtn.onclick = () => {
      uiState.basketOpen = !uiState.basketOpen;
      renderDailyTasksTab();
    };
    navBar.append(searchBtn, basketBtn);
    shell.appendChild(navBar);

    // Paieška su užuomina ir greitais diagnozių pasiūlymais
    if (uiState.searchOpen) {
      const sBox = h("div", "dt-search-box");
      sBox.appendChild(h("div", "dt-search-hint", "Filtruoti pagal ausies Nr., gardą, vaistą arba diagnozę (pasirinkite žemiau arba įveskite):"));
      const sWrap = h("div", "dt-search-wrap");
      const sInp = document.createElement("input");
      sInp.id = "dt-search-inp";
      sInp.type = "search";
      sInp.className = "dt-search-inp";
      sInp.placeholder = "Pvz., 4812, Mastitas, Penicilinas…";
      sInp.value = uiState.searchQuery;
      sInp.oninput = () => { uiState.searchQuery = sInp.value; renderDailyTasksTab(); };
      const clr = h("button", "dt-btn-return-pos", "Išvalyti");
      clr.type = "button";
      clr.onclick = () => {
        uiState.searchQuery = "";
        renderDailyTasksTab();
        const inp = document.getElementById("dt-search-inp");
        if (inp) inp.focus();
      };
      sWrap.append(sInp, clr);
      sBox.appendChild(sWrap);

      if (snap.diagSuggestions && snap.diagSuggestions.length) {
        const chips = h("div", "dt-search-chips");
        for (const diag of snap.diagSuggestions) {
          const isOn = uiState.searchQuery.trim().toLowerCase() === diag.toLowerCase();
          const cBtn = h("button", isOn ? "dt-search-chip active" : "dt-search-chip", diag);
          cBtn.type = "button";
          cBtn.onclick = () => {
            uiState.searchQuery = isOn ? "" : diag;
            renderDailyTasksTab();
          };
          chips.appendChild(cBtn);
        }
        sBox.appendChild(chips);
      }
      shell.appendChild(sBox);
    }

    // Mūsų žalias Vaistų krepšelis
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
      shell.appendChild(bBox);
    }

    // Pranešimo juosta (kai kortelė suskleista; kai išskleista — rodoma pačioje kortelėje)
    if (uiState.notice && !uiState.expandedTaskKey) {
      const nCls = uiState.notice.type === "err" ? "dt-info-strip is-err" : (uiState.notice.type === "ok" ? "dt-info-strip is-ok" : "dt-info-strip");
      const nBox = h("div", nCls);
      nBox.appendChild(h("span", "", uiState.notice.text));
      const xBtn = h("button", "dt-btn-close-strip", "Uždaryti");
      xBtn.type = "button";
      xBtn.onclick = () => { uiState.notice = null; renderDailyTasksTab(); };
      nBox.appendChild(xBtn);
      shell.appendChild(nBox);
    }

    // Kontrolinės apžiūros pasiūlymas po PASKUTINIS
    if (uiState.checkupPrompt) {
      const cp = uiState.checkupPrompt;
      const cBox = h("div", "dt-info-strip");
      cBox.appendChild(h("span", "", `Paskutinė dozė gyvuliui ${cp.animalLabel} atlikta! Sukurti kontrolinę apžiūrą po 2 d. (${formatLtDateShort(cp.dueDate)})?`));
      const cAct = h("div", "dt-overdue-btns");
      const addCp = h("button", "dt-btn-ov-blue", "+ Apžiūra po 2 d.");
      addCp.type = "button";
      addCp.onclick = () => {
        createControlCheckup(cp);
        uiState.checkupPrompt = null;
        uiState.notice = { type: "ok", text: `Kontrolinė apžiūra gyvuliui ${cp.animalLabel} suplanuota ${formatLtDateShort(cp.dueDate)}.` };
        renderDailyTasksTab();
      };
      const skipCp = h("button", "dt-btn-close-strip", "Nereikia (Pasveiko)");
      skipCp.type = "button";
      skipCp.onclick = () => {
        setTreatmentOutcome(cp.treatmentId, "Pasveiko", { outcomeDate: cp.doneDate || snap.date || snap.today });
        uiState.checkupPrompt = null;
        uiState.notice = { type: "ok", text: `Gyvuliui ${cp.animalLabel} užfiksuota baigtis „Pasveiko“.` };
        renderDailyTasksTab();
      };
      cAct.append(addCp, skipCp);
      cBox.appendChild(cAct);
      shell.appendChild(cBox);
    }

    // Darbų sąrašas su „iššokimo į viršų“ mechanika
    const listWrap = h("div", "dt-tasks-wrap");
    if (!snap.visibleList.length) {
      listWrap.appendChild(h("div", "dt-empty",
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
        listWrap.appendChild(renderTaskRow(item, expanded && item.taskKey === expanded.taskKey, dailyState, snap));
      }
    }
    shell.appendChild(listWrap);
    mount.appendChild(shell);

    if (wasSearchFocused && uiState.searchOpen) {
      const inp = document.getElementById("dt-search-inp");
      if (inp) {
        inp.focus();
        if (prevSelStart !== null && prevSelEnd !== null) {
          try { inp.setSelectionRange(prevSelStart, prevSelEnd); } catch (_) {}
        }
      }
    }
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
    setMedShift,
    setTreatmentOutcome,
    stopMedOnly,
    toggleMilkerTransfer,
    toggleUdderQuarter,
    undoTaskDone
  });
})(globalThis);
