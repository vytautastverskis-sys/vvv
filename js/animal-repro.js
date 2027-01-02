/* ===== Gyvulio kortelės reprodukcijos sekimas ir sveikatos/tešmens suvestinė ===== */
(function initAnimalRepro(root) {
  "use strict";

  const REPRO_DEFAULTS = Object.freeze({
    gestationDays: 280,
    dryOffBeforeDays: 60,
    pregCheckDays: 32,
    freshCowDays: 45
  });

  const EVENT_TYPES = Object.freeze({
    calving: { label: "Apsiveršiavimas", short: "Veršiavimasis", order: 2 },
    insemination: { label: "Sėklinimas", short: "Sėklinimas", order: 4 },
    preg_check: { label: "Veršingumo patikra", short: "Patikra", order: 5 },
    dry_off: { label: "Užtrūkinimas", short: "Užtrūkinimas", order: 7 },
    heat: { label: "Ruja", short: "Ruja", order: 3 },
    gyn: { label: "Ginekologinė apžiūra", short: "Ginekologija", order: 6 },
    abort: { label: "Abortas / išsimetimas", short: "Abortas", order: 1 }
  });

  const PREG_RESULTS = Object.freeze({
    pregnant: "Veršinga (+)",
    open: "Neveršinga (−)",
    recheck: "Kartoti patikrą (?)"
  });

  const CALVING_RESULTS = Object.freeze({
    normal: "Sklandus",
    difficult: "Sunkus / su pagalba",
    retained_placenta: "Nuovalų susilaikymas",
    stillbirth: "Negyvas veršelis"
  });

  const QUARTERS_ORDER = Object.freeze(["KP", "DP", "KU", "DU"]);

  const PROPHYLAXIS_RE = /vakcinac|dehelmint|dezinsekc|profilakt|ver[šs]ingum|rujos\s+sinchr|kastrac|rag[ųu]\s+[šs]alin|selektyv\w*\s+u[žz]tr[ūu]k/i;

  function normStr(v) {
    return String(v ?? "").trim();
  }

  function isIsoDate(str) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(str || "").trim());
  }

  function todayIsoDate(nowDate) {
    const d = nowDate instanceof Date ? nowDate : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function parseIsoDateUtcMs(str) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normStr(str));
    if (!m) return NaN;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return NaN;
    return dt.getTime();
  }

  function addDaysIso(dateStr, days) {
    const ms = parseIsoDateUtcMs(dateStr);
    if (!Number.isFinite(ms) || !Number.isFinite(Number(days))) return "";
    const dt = new Date(ms + Math.round(Number(days)) * 86400000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function daysBetweenIso(fromStr, toStr) {
    const a = parseIsoDateUtcMs(fromStr);
    const b = parseIsoDateUtcMs(toStr);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return Math.round((b - a) / 86400000);
  }

  function isMaleAnimal(animal) {
    const s = normStr(animal?.sex).toLowerCase();
    if (!s) return false;
    if (/patel|moter|karv|telyč|telyc|^\s*[fp]\s*$/i.test(s)) return false;
    return /patin|vyrišk|vyrisk|\bvyr\b|buli|kastrat|^\s*m\s*$/i.test(s);
  }

  function normalizeReproSettings(raw) {
    const s = raw && typeof raw === "object" ? raw : {};
    const numOr = (v, def, min, max) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : def;
    };
    return {
      gestationDays: numOr(s.gestationDays, REPRO_DEFAULTS.gestationDays, 250, 320),
      dryOffBeforeDays: numOr(s.dryOffBeforeDays, REPRO_DEFAULTS.dryOffBeforeDays, 20, 120),
      pregCheckDays: numOr(s.pregCheckDays, REPRO_DEFAULTS.pregCheckDays, 18, 90),
      freshCowDays: numOr(s.freshCowDays, REPRO_DEFAULTS.freshCowDays, 14, 90)
    };
  }

  function normalizeReproEvent(raw) {
    if (!raw || typeof raw !== "object") return null;
    const type = normStr(raw.type).toLowerCase();
    if (!EVENT_TYPES[type]) return null;
    const date = normStr(raw.date);
    if (!Number.isFinite(parseIsoDateUtcMs(date))) return null;
    const id = normStr(raw.id) || ("rep_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7));
    const lactRaw = raw.lactationNo === "" || raw.lactationNo === null || raw.lactationNo === undefined ? null : Number(raw.lactationNo);
    const lactationNo = Number.isFinite(lactRaw) && lactRaw > 0 && lactRaw <= 25 ? Math.round(lactRaw) : null;
    const pregDaysRaw = raw.pregDaysAtCheck === "" || raw.pregDaysAtCheck === null || raw.pregDaysAtCheck === undefined ? null : Number(raw.pregDaysAtCheck);
    const pregDaysAtCheck = Number.isFinite(pregDaysRaw) && pregDaysRaw > 0 && pregDaysRaw <= 310 ? Math.round(pregDaysRaw) : null;
    return {
      id,
      type,
      date,
      result: normStr(raw.result),
      bull: normStr(raw.bull),
      calfSex: normStr(raw.calfSex),
      lactationNo,
      pregDaysAtCheck,
      note: normStr(raw.note),
      created_at: normStr(raw.created_at) || new Date().toISOString()
    };
  }

  function sortReproEventsAsc(events) {
    return (Array.isArray(events) ? events : [])
      .map(normalizeReproEvent)
      .filter(Boolean)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        const oa = EVENT_TYPES[a.type]?.order || 9;
        const ob = EVENT_TYPES[b.type]?.order || 9;
        if (oa !== ob) return oa - ob;
        return String(a.created_at || "").localeCompare(String(b.created_at || ""));
      });
  }

  function ensureAnimalRepro(animal) {
    if (!animal || typeof animal !== "object") return { baseLactation: null, doNotBreed: false, events: [] };
    if (!animal.repro || typeof animal.repro !== "object") {
      animal.repro = { baseLactation: null, doNotBreed: false, events: [] };
    }
    if (!Array.isArray(animal.repro.events)) animal.repro.events = [];
    return animal.repro;
  }

  function addReproEvent(animal, rawEvent) {
    const ev = normalizeReproEvent(rawEvent);
    if (!ev) return { ok: false, error: "Neteisinga įvykio data arba tipas." };
    const repro = ensureAnimalRepro(animal);
    repro.events.push(ev);
    repro.events = sortReproEventsAsc(repro.events);
    repro.updated_at = new Date().toISOString();
    return { ok: true, event: ev };
  }

  function deleteReproEvent(animal, eventId) {
    const id = normStr(eventId);
    if (!id || !animal?.repro || !Array.isArray(animal.repro.events)) return false;
    const before = animal.repro.events.length;
    animal.repro.events = animal.repro.events.filter(e => e && e.id !== id);
    if (animal.repro.events.length !== before) {
      animal.repro.updated_at = new Date().toISOString();
      return true;
    }
    return false;
  }

  function setReproOptions(animal, opts) {
    const repro = ensureAnimalRepro(animal);
    if (opts && typeof opts === "object") {
      if ("doNotBreed" in opts) repro.doNotBreed = Boolean(opts.doNotBreed);
      if ("baseLactation" in opts) {
        const v = opts.baseLactation;
        if (v === "" || v === null || v === undefined) {
          repro.baseLactation = null;
        } else {
          const n = Number(v);
          repro.baseLactation = Number.isFinite(n) && n >= 0 && n <= 25 ? Math.round(n) : repro.baseLactation;
        }
      }
      if (opts.settings && typeof opts.settings === "object") {
        repro.settings = normalizeReproSettings(opts.settings);
      }
      repro.updated_at = new Date().toISOString();
    }
    return repro;
  }

  function formatReproEventText(ev) {
    if (!ev) return "";
    const parts = [];
    if (ev.type === "calving") {
      if (ev.lactationNo) parts.push(`${ev.lactationNo} lakt.`);
      if (ev.result && CALVING_RESULTS[ev.result]) parts.push(CALVING_RESULTS[ev.result]);
      if (ev.calfSex) parts.push(ev.calfSex);
    } else if (ev.type === "insemination") {
      if (ev.bull) parts.push(`Bulius: ${ev.bull}`);
    } else if (ev.type === "preg_check") {
      if (ev.result && PREG_RESULTS[ev.result]) parts.push(PREG_RESULTS[ev.result]);
      if (ev.result === "pregnant" && ev.pregDaysAtCheck) parts.push(`~${ev.pregDaysAtCheck} d.`);
    }
    if (ev.note) parts.push(ev.note);
    return parts.join(" · ");
  }

  function computeReproSummary(animal, todayStr) {
    const today = isIsoDate(todayStr) ? todayStr : todayIsoDate();
    const repro = animal && animal.repro && typeof animal.repro === "object" ? animal.repro : {};
    const settings = normalizeReproSettings(repro.settings);
    const eventsAsc = sortReproEventsAsc(repro.events);
    const male = isMaleAnimal(animal);
    const applicable = !male || eventsAsc.length > 0;
    const doNotBreed = Boolean(repro.doNotBreed);

    if (!applicable) {
      return {
        applicable: false,
        isMale: true,
        today,
        settings,
        lactation: null,
        suggestedNextLactation: 1,
        dim: null,
        statusCode: "na",
        statusLabel: "Netaikoma (patinas)",
        tone: "muted",
        doNotBreed: false,
        insemCount: 0,
        daysSinceInsem: null,
        daysPregnant: null,
        dryDays: null,
        lastCalving: null,
        lastInsem: null,
        lastPregCheck: null,
        dryOffEvent: null,
        lastHeat: null,
        lastAbort: null,
        lastGyn: null,
        conceptionDate: null,
        plannedPregCheckDate: null,
        daysToPregCheck: null,
        plannedDryOffDate: null,
        daysToDryOff: null,
        expectedCalvingDate: null,
        daysToCalving: null,
        alerts: [],
        eventsAsc: [],
        eventsDesc: []
      };
    }

    // Track lactation across all calvings
    const baseLact = Number.isFinite(Number(repro.baseLactation)) && repro.baseLactation !== null && repro.baseLactation !== ""
      ? Math.max(0, Math.round(Number(repro.baseLactation)))
      : null;

    let lactation = baseLact;
    let lastCalvingIdx = -1;
    for (let i = 0; i < eventsAsc.length; i++) {
      const ev = eventsAsc[i];
      if (ev.type === "calving") {
        lastCalvingIdx = i;
        if (ev.lactationNo) {
          lactation = ev.lactationNo;
        } else if (lactation !== null) {
          lactation += 1;
        } else {
          lactation = 1;
        }
      }
    }

    const lastCalving = lastCalvingIdx >= 0 ? eventsAsc[lastCalvingIdx] : null;
    const dimRaw = lastCalving ? daysBetweenIso(lastCalving.date, today) : null;
    const dim = dimRaw !== null && dimRaw >= 0 ? dimRaw : null;
    const cycleEvents = lastCalvingIdx >= 0 ? eventsAsc.slice(lastCalvingIdx + 1) : eventsAsc;

    let insemCount = 0;
    let lastInsem = null;
    let lastPregCheck = null;
    let pregStatus = null; // "pregnant" | "open" | "recheck" | null
    let conceptionDate = null;
    let dryOffEvent = null;
    let lastHeat = null;
    let lastAbort = null;
    let lastGyn = null;

    for (const ev of cycleEvents) {
      if (ev.type === "insemination") {
        insemCount += 1;
        lastInsem = ev;
        pregStatus = null;
        conceptionDate = null;
        dryOffEvent = null;
      } else if (ev.type === "preg_check") {
        lastPregCheck = ev;
        if (ev.result === "pregnant") {
          pregStatus = "pregnant";
          if (lastInsem) {
            conceptionDate = lastInsem.date;
          } else if (ev.pregDaysAtCheck) {
            conceptionDate = addDaysIso(ev.date, -ev.pregDaysAtCheck);
          } else {
            conceptionDate = null;
          }
        } else if (ev.result === "open") {
          pregStatus = "open";
          conceptionDate = null;
          dryOffEvent = null;
        } else if (ev.result === "recheck") {
          pregStatus = "recheck";
        }
      } else if (ev.type === "dry_off") {
        dryOffEvent = ev;
      } else if (ev.type === "abort") {
        lastAbort = ev;
        pregStatus = "open";
        conceptionDate = null;
        dryOffEvent = null;
      } else if (ev.type === "heat") {
        lastHeat = ev;
      } else if (ev.type === "gyn") {
        lastGyn = ev;
      }
    }

    let statusCode = "none";
    let statusLabel = "Nėra įrašų";
    let tone = "muted";
    let daysSinceInsem = null;
    let daysPregnant = null;
    let dryDays = null;
    let plannedPregCheckDate = null;
    let daysToPregCheck = null;
    let plannedDryOffDate = null;
    let daysToDryOff = null;
    let expectedCalvingDate = null;
    let daysToCalving = null;

    const effectiveConception = conceptionDate || (dryOffEvent && lastInsem ? lastInsem.date : null);

    if (dryOffEvent) {
      statusCode = "dry";
      statusLabel = "Užtrūkinta";
      tone = "info";
      const dd = daysBetweenIso(dryOffEvent.date, today);
      dryDays = dd !== null && dd >= 0 ? dd : 0;
      if (effectiveConception) {
        const dp = daysBetweenIso(effectiveConception, today);
        daysPregnant = dp !== null && dp >= 0 ? dp : null;
        expectedCalvingDate = addDaysIso(effectiveConception, settings.gestationDays);
        daysToCalving = daysBetweenIso(today, expectedCalvingDate);
      }
    } else if (pregStatus === "pregnant") {
      statusCode = "pregnant";
      statusLabel = "Veršinga";
      tone = "ok";
      if (effectiveConception) {
        const dp = daysBetweenIso(effectiveConception, today);
        daysPregnant = dp !== null && dp >= 0 ? dp : null;
        expectedCalvingDate = addDaysIso(effectiveConception, settings.gestationDays);
        plannedDryOffDate = addDaysIso(expectedCalvingDate, -settings.dryOffBeforeDays);
        daysToDryOff = daysBetweenIso(today, plannedDryOffDate);
        daysToCalving = daysBetweenIso(today, expectedCalvingDate);
      }
    } else if (doNotBreed) {
      statusCode = "dnb";
      statusLabel = "Nesėklinti";
      tone = "muted";
    } else if (lastInsem && (pregStatus === null || pregStatus === "recheck")) {
      statusCode = "bred";
      statusLabel = pregStatus === "recheck" ? "Sėklinta (kartoti patikrą)" : "Sėklinta";
      tone = "info";
      const dsi = daysBetweenIso(lastInsem.date, today);
      daysSinceInsem = dsi !== null && dsi >= 0 ? dsi : 0;
      plannedPregCheckDate = addDaysIso(lastInsem.date, settings.pregCheckDays);
      daysToPregCheck = daysBetweenIso(today, plannedPregCheckDate);
      expectedCalvingDate = addDaysIso(lastInsem.date, settings.gestationDays);
      daysToCalving = daysBetweenIso(today, expectedCalvingDate);
    } else if (lastCalving) {
      if (dim !== null && dim <= settings.freshCowDays) {
        statusCode = "fresh";
        statusLabel = "Šviežiapienė";
        tone = "info";
      } else {
        statusCode = "open";
        statusLabel = "Atvira";
        tone = dim !== null && dim >= 100 ? "warn" : "muted";
      }
    } else if (eventsAsc.length > 0) {
      statusCode = "open";
      statusLabel = "Atvira";
      tone = "muted";
    }

    const alerts = [];
    if (statusCode === "bred" && plannedPregCheckDate && daysToPregCheck !== null) {
      if (daysToPregCheck <= 0) {
        alerts.push({
          kind: "preg_check",
          urgent: true,
          date: plannedPregCheckDate,
          title: "Veršingumo patikra",
          text: daysToPregCheck < 0
            ? `Laikas veršingumo patikrai (vėluoja ${Math.abs(daysToPregCheck)} d., buvo ${plannedPregCheckDate})`
            : `Šiandien laikas veršingumo patikrai (${plannedPregCheckDate})`
        });
      } else if (daysToPregCheck <= 7) {
        alerts.push({
          kind: "preg_check",
          urgent: false,
          date: plannedPregCheckDate,
          title: "Veršingumo patikra",
          text: `Veršingumo patikra už ${daysToPregCheck} d. (${plannedPregCheckDate})`
        });
      }
    }

    if (statusCode === "pregnant" && plannedDryOffDate && daysToDryOff !== null) {
      if (daysToDryOff <= 0) {
        alerts.push({
          kind: "dry_off",
          urgent: true,
          date: plannedDryOffDate,
          title: "Užtrūkinimas",
          text: daysToDryOff < 0
            ? `Laikas užtrūkinti (praėjo ${Math.abs(daysToDryOff)} d., buvo ${plannedDryOffDate})`
            : `Šiandien laikas užtrūkinti (${plannedDryOffDate})`
        });
      } else if (daysToDryOff <= 14) {
        alerts.push({
          kind: "dry_off",
          urgent: false,
          date: plannedDryOffDate,
          title: "Užtrūkinimas",
          text: `Užtrūkinimas už ${daysToDryOff} d. (${plannedDryOffDate})`
        });
      }
    }

    if ((statusCode === "dry" || statusCode === "pregnant") && expectedCalvingDate && daysToCalving !== null) {
      if (daysToCalving <= 14 && daysToCalving >= -21) {
        alerts.push({
          kind: "calving",
          urgent: daysToCalving <= 3,
          date: expectedCalvingDate,
          title: "Planuojamas veršiavimasis",
          text: daysToCalving > 0
            ? `Planuojamas veršiavimasis už ${daysToCalving} d. (${expectedCalvingDate})`
            : (daysToCalving === 0
              ? `Planuojamas veršiavimasis šiandien (${expectedCalvingDate})`
              : `Veršiavimasis vėluoja ${Math.abs(daysToCalving)} d. (${expectedCalvingDate})`)
        });
      }
    }

    if (statusCode === "open" && dim !== null && dim >= 100 && !doNotBreed) {
      alerts.push({
        kind: "open_long",
        urgent: dim >= 150,
        date: today,
        title: "Ilgai atvira",
        text: `Atvira jau ${dim} DIM — verta patikrinti kiaušides / sėklinti`
      });
    }

    if (lastCalving && lastCalving.result === "retained_placenta" && dim !== null && dim <= 21) {
      alerts.push({
        kind: "post_calving",
        urgent: false,
        date: lastCalving.date,
        title: "Po veršiavimosi",
        text: `Apsiveršiavus buvo nuovalų susilaikymas (${dim} d. po veršiavimosi)`
      });
    }

    return {
      applicable: true,
      isMale: false,
      today,
      settings,
      lactation,
      suggestedNextLactation: (lactation || 0) + 1,
      dim,
      statusCode,
      statusLabel,
      tone,
      doNotBreed,
      insemCount,
      daysSinceInsem,
      daysPregnant,
      dryDays,
      lastCalving,
      lastInsem,
      lastPregCheck,
      dryOffEvent,
      lastHeat,
      lastAbort,
      lastGyn,
      conceptionDate: effectiveConception,
      plannedPregCheckDate,
      daysToPregCheck,
      plannedDryOffDate,
      daysToDryOff,
      expectedCalvingDate,
      daysToCalving,
      alerts,
      eventsAsc,
      eventsDesc: [...eventsAsc].reverse()
    };
  }

  function formatReproTableBadge(summary) {
    if (!summary || !summary.applicable || summary.statusCode === "none") return "";
    if (summary.statusCode === "pregnant") {
      return summary.daysPregnant !== null ? `Verš. ${summary.daysPregnant} d.` : "Veršinga";
    }
    if (summary.statusCode === "dry") {
      return summary.daysToCalving !== null
        ? `Užtr. (${summary.daysToCalving >= 0 ? `-${summary.daysToCalving} d.` : `+${Math.abs(summary.daysToCalving)} d.`})`
        : (summary.dryDays !== null ? `Užtr. ${summary.dryDays} d.` : "Užtrūkinta");
    }
    if (summary.statusCode === "bred") {
      const cnt = summary.insemCount > 1 ? ` (${summary.insemCount}×)` : "";
      return summary.daysSinceInsem !== null ? `Sėkl. ${summary.daysSinceInsem} d.${cnt}` : `Sėklinta${cnt}`;
    }
    if (summary.statusCode === "fresh") {
      return summary.dim !== null ? `Šviež. ${summary.dim} DIM` : "Šviežiapienė";
    }
    if (summary.statusCode === "open") {
      return summary.dim !== null ? `Atv. ${summary.dim} DIM` : "Atvira";
    }
    if (summary.statusCode === "dnb") return "Nesėklinti";
    return "";
  }

  function parseQuartersFallback(diag) {
    const s = normStr(diag).toUpperCase();
    if (!s) return [];
    const found = [];
    for (const q of QUARTERS_ORDER) {
      if (new RegExp(`(^|[^A-ZĄČĘĖĮŠŲŪŽ])${q}([^A-ZĄČĘĖĮŠŲŪŽ]|$)`).test(s)) found.push(q);
    }
    return found;
  }

  function extractQuartersFromTreatment(t) {
    const du = root.vetDiagnosesUdder;
    if (du && typeof du.normalizeUdderQuarters === "function") {
      const fromField = Array.isArray(t?.udder_quarters) && t.udder_quarters.length ? t.udder_quarters : null;
      const fromDiag = typeof du.parseUdderQuartersFromDiagnosis === "function" ? du.parseUdderQuartersFromDiagnosis(t?.diag) : [];
      return du.normalizeUdderQuarters(fromField || fromDiag);
    }
    if (Array.isArray(t?.udder_quarters) && t.udder_quarters.length) {
      return QUARTERS_ORDER.filter(q => t.udder_quarters.map(x => String(x).toUpperCase()).includes(q));
    }
    return parseQuartersFallback(t?.diag);
  }

  function stripQuarterParens(diag) {
    const du = root.vetDiagnosesUdder;
    let base = normStr(diag);
    if (du && typeof du.stripUdderQuartersFromDiagnosis === "function") {
      base = du.stripUdderQuartersFromDiagnosis(base) || base;
    }
    return base.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  }

  function isCancelledTreatment(t) {
    if (!t) return true;
    if (/^at[šs]aukt/i.test(normStr(t.outcome))) return true;
    const meds = Array.isArray(t.meds) ? t.meds : [];
    if (meds.length > 0 && meds.every(m => m && m.narcoticStatus === "cancelled" && m.narcoticActualUse !== "used")) {
      return true;
    }
    return false;
  }

  function computeAnimalHealthSummary(history, todayStr, animalNumber) {
    const today = isIsoDate(todayStr) ? todayStr : todayIsoDate();
    const cutoff12m = addDaysIso(today, -365);
    const list = (Array.isArray(history) ? history : []).filter(t => t && !isCancelledTreatment(t));

    const udderStats = {
      KP: { total: 0, last12m: 0, lastDate: "" },
      DP: { total: 0, last12m: 0, lastDate: "" },
      KU: { total: 0, last12m: 0, lastDate: "" },
      DU: { total: 0, last12m: 0, lastDate: "" },
      totalMastitis: 0,
      last12mMastitis: 0,
      lastMastitisDate: "",
      worstQuarter: ""
    };

    let last12mCount = 0;
    let openCount = 0;

    // Sort newest first safely
    const sorted = [...list].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (Number(b.seq_no || 0) - Number(a.seq_no || 0)));

    // Group continuation chains (parent_treatment_id) so extending a course does not double-count mastitis or trigger false relapse alerts
    const episodes = new Map();
    for (const t of sorted) {
      const dStr = normStr(t.date).slice(0, 10);
      const in12m = isIsoDate(dStr) && dStr >= cutoff12m && dStr <= addDaysIso(today, 2);
      if (in12m) last12mCount += 1;

      const cardsApi = root.vetAnimalCards;
      const isOpen = cardsApi && typeof cardsApi.isTreatmentOutcomeOpenForAnimal === "function"
        ? cardsApi.isTreatmentOutcomeOpenForAnimal(t, animalNumber)
        : (!normStr(t.outcome) || /^gydom/i.test(normStr(t.outcome)));
      if (isOpen) openCount += 1;

      const rootKey = normStr(t.parent_treatment_id) || normStr(t.id) || `idx_${episodes.size}`;
      const qs = extractQuartersFromTreatment(t);
      const cleanDiag = stripQuarterParens(t.diag);
      const isMastitis = /mastit/i.test(cleanDiag) || (qs.length > 0 && !/u[žz]tr[ūu]k/i.test(cleanDiag));

      const ep = episodes.get(rootKey) || {
        startDate: dStr,
        lastDate: dStr,
        in12m: false,
        cleanDiag: "",
        isMastitis: false,
        quarters: new Set()
      };
      if (isIsoDate(dStr) && (!isIsoDate(ep.startDate) || dStr < ep.startDate)) ep.startDate = dStr;
      if (isIsoDate(dStr) && (!isIsoDate(ep.lastDate) || dStr > ep.lastDate)) ep.lastDate = dStr;
      if (in12m) ep.in12m = true;
      if (cleanDiag && (!ep.cleanDiag || !t.parent_treatment_id)) ep.cleanDiag = cleanDiag;
      if (isMastitis) ep.isMastitis = true;
      for (const q of qs) ep.quarters.add(q);
      episodes.set(rootKey, ep);
    }

    const diagCounts12m = new Map();
    const diagDatesMap = new Map(); // normalized diag key -> { label, dates: [] }

    for (const ep of episodes.values()) {
      const dStr = ep.startDate;
      if (ep.isMastitis) {
        udderStats.totalMastitis += 1;
        if (ep.in12m) udderStats.last12mMastitis += 1;
        if (isIsoDate(ep.lastDate) && (!udderStats.lastMastitisDate || ep.lastDate > udderStats.lastMastitisDate)) {
          udderStats.lastMastitisDate = ep.lastDate;
        }
        for (const q of ep.quarters) {
          if (!udderStats[q]) continue;
          udderStats[q].total += 1;
          if (ep.in12m) udderStats[q].last12m += 1;
          if (isIsoDate(ep.lastDate) && (!udderStats[q].lastDate || ep.lastDate > udderStats[q].lastDate)) {
            udderStats[q].lastDate = ep.lastDate;
          }
        }
      }
      if (ep.cleanDiag) {
        const dKey = ep.cleanDiag.toLowerCase();
        if (ep.in12m) {
          const prev = diagCounts12m.get(dKey) || { label: ep.cleanDiag, count: 0 };
          prev.count += 1;
          diagCounts12m.set(dKey, prev);
        }
        if (isIsoDate(dStr) && !PROPHYLAXIS_RE.test(ep.cleanDiag)) {
          const entry = diagDatesMap.get(dKey) || { label: ep.cleanDiag, dates: [] };
          entry.dates.push(dStr);
          diagDatesMap.set(dKey, entry);
        }
      }
    }

    // Worst quarter by 12m mastitis count (tie-breaker: total count)
    let bestQ = "";
    let bestScore = 0;
    for (const q of QUARTERS_ORDER) {
      const score = udderStats[q].last12m * 100 + udderStats[q].total;
      if (score > bestScore) {
        bestScore = score;
        bestQ = q;
      }
    }
    udderStats.worstQuarter = bestQ;

    const topDiagnoses = [...diagCounts12m.values()]
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, 3);

    // Relapse / frequent recurrence alerts
    const relapseAlerts = [];
    for (const { label, dates } of diagDatesMap.values()) {
      const uniqueDates = [...new Set(dates)].sort(); // asc
      if (uniqueDates.length >= 2) {
        const last = uniqueDates[uniqueDates.length - 1];
        const prev = uniqueDates[uniqueDates.length - 2];
        const gap = daysBetweenIso(prev, last);
        const daysAgo = daysBetweenIso(last, today);
        if (gap !== null && gap >= 1 && gap <= 21 && daysAgo !== null && daysAgo <= 60) {
          relapseAlerts.push({
            kind: "relapse",
            text: `Atkritis: „${label}“ kartojosi per ${gap} d. (pask. ${last})`
          });
        }
      }
      const in12mDates = uniqueDates.filter(d => d >= cutoff12m);
      if (in12mDates.length >= 3) {
        relapseAlerts.push({
          kind: "frequent",
          text: `Dažnas pasikartojimas: „${label}“ ${in12mDates.length}× per 12 mėn.`
        });
      }
    }

    const latest = sorted[0] || null;
    const lastTreatment = latest ? {
      id: latest.id,
      date: normStr(latest.date),
      diag: stripQuarterParens(latest.diag) || normStr(latest.diag) || "–",
      outcome: normStr(latest.outcome) || "Gydoma",
      quarters: extractQuartersFromTreatment(latest)
    } : null;

    return {
      totalCount: sorted.length,
      episodeCount: episodes.size,
      last12mCount,
      openCount,
      lastTreatment,
      topDiagnoses,
      udderStats,
      relapseAlerts
    };
  }

  function createUdderCountsSvgHtml(udderStats) {
    const st = udderStats || {};
    const qInfo = (q) => {
      const item = st[q] || { total: 0, last12m: 0, lastDate: "" };
      const c12 = Number(item.last12m || 0);
      const tot = Number(item.total || 0);
      let fill = "#f8fafc", stroke = "#64748b", ink = "#475569";
      if (c12 >= 2) { fill = "#fee2e2"; stroke = "#b91c1c"; ink = "#991b1b"; }
      else if (c12 === 1) { fill = "#fef3c7"; stroke = "#b45309"; ink = "#92400e"; }
      else if (tot > 0) { fill = "#fff7ed"; stroke = "#c2410c"; ink = "#9a3412"; }
      const val = c12 > 0 ? `${c12}×` : (tot > 0 ? `(${tot})` : "0");
      return { fill, stroke, ink, val, c12, tot };
    };
    const kp = qInfo("KP"), dp = qInfo("DP"), ku = qInfo("KU"), du = qInfo("DU");
    // Apvali 4 sektorių tešmens schema (atitinka visos programėlės apvalų ženkliuką)
    return `<svg class="ac-udder-svg" viewBox="0 0 116 116" width="112" height="112" role="img" aria-label="4 ketvirčių mastitų suvestinė: KP ${kp.c12}, DP ${dp.c12}, KU ${ku.c12}, DU ${du.c12}">
      <path d="M 58 58 L 5 58 A 53 53 0 0 1 58 5 Z" fill="${kp.fill}" stroke="#334155" stroke-width="2"/>
      <text x="36" y="32" text-anchor="middle" font-size="10.5" font-weight="700" fill="${kp.ink}">KP</text>
      <text x="36" y="47" text-anchor="middle" font-size="14" font-weight="800" fill="${kp.ink}">${kp.val}</text>

      <path d="M 58 58 L 58 5 A 53 53 0 0 1 111 58 Z" fill="${dp.fill}" stroke="#334155" stroke-width="2"/>
      <text x="80" y="32" text-anchor="middle" font-size="10.5" font-weight="700" fill="${dp.ink}">DP</text>
      <text x="80" y="47" text-anchor="middle" font-size="14" font-weight="800" fill="${dp.ink}">${dp.val}</text>

      <path d="M 58 58 L 58 111 A 53 53 0 0 1 5 58 Z" fill="${ku.fill}" stroke="#334155" stroke-width="2"/>
      <text x="36" y="76" text-anchor="middle" font-size="10.5" font-weight="700" fill="${ku.ink}">KU</text>
      <text x="36" y="91" text-anchor="middle" font-size="14" font-weight="800" fill="${ku.ink}">${ku.val}</text>

      <path d="M 58 58 L 111 58 A 53 53 0 0 1 58 111 Z" fill="${du.fill}" stroke="#334155" stroke-width="2"/>
      <text x="80" y="76" text-anchor="middle" font-size="10.5" font-weight="700" fill="${du.ink}">DU</text>
      <text x="80" y="91" text-anchor="middle" font-size="14" font-weight="800" fill="${du.ink}">${du.val}</text>
    </svg>`;
  }

  root.vetAnimalRepro = Object.freeze({
    REPRO_DEFAULTS,
    EVENT_TYPES,
    PREG_RESULTS,
    CALVING_RESULTS,
    QUARTERS_ORDER,
    todayIsoDate,
    parseIsoDateUtcMs,
    addDaysIso,
    daysBetweenIso,
    isMaleAnimal,
    normalizeReproSettings,
    normalizeReproEvent,
    sortReproEventsAsc,
    ensureAnimalRepro,
    addReproEvent,
    deleteReproEvent,
    setReproOptions,
    formatReproEventText,
    computeReproSummary,
    formatReproTableBadge,
    computeAnimalHealthSummary,
    createUdderCountsSvgHtml
  });
})(typeof window !== "undefined" ? window : globalThis);
