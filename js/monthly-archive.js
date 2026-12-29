"use strict";
/* =====================================================================
   MĖNESINIO PDF ŽURNALŲ ARCHYVO IR SAUGOJIMO KONTROLĖ
   (VMVT B1-457 4 priedo 3–4 ir 25 p.; B1-562 43–44 p.; SAM V-753 / V-1099)
   - Naršyklė negali tyliai pati įrašyti PDF į kompiuterio aplanką, todėl
     kiekvieno mėnesio kiekvienam žurnalui skaičiuojamas deterministinis
     duomenų kontrolinis kodas (fingerprint), įrašų skaičius ir saugojimo
     terminas (3 m. arba 5 m.).
   - Jei po PDF išsaugojimo to mėnesio duomenys pakeičiami, papildomi ar
     ištrinami, sistema iškart perspėja, kad PDF reikia perspausdinti.
   ===================================================================== */
(function initMonthlyArchive(root) {
  const ARCHIVABLE_JOURNALS = [
    {
      id: "animals_treat",
      title: "Gydomų gyvūnų registracijos žurnalas",
      legalRef: "VMVT B1-457 1 priedas, 4 priedo 3–4 p.",
      retentionYears: 3,
      fileSlug: "gydomu_gyvunu_zurnalas_B1-457",
      tab: "treat"
    },
    {
      id: "medicines",
      title: "Veterinarinių vaistų apskaitos žurnalas (su psichotrop. III sąr.)",
      legalRef: "VMVT B1-457 2 priedas, 4 priedo 3–4 ir 25 p.",
      retentionYears: 5,
      fileSlug: "vaistu_zurnalas_B1-457",
      tab: "meds"
    },
    {
      id: "biocides",
      title: "Biocidinių produktų apskaitos žurnalas",
      legalRef: "VMVT B1-457 3 priedas, 4 priedo 3–4 p.",
      retentionYears: 3,
      fileSlug: "biocidu_zurnalas_B1-457",
      tab: "biocides"
    },
    {
      id: "waste",
      title: "Veterinarinių medicininių atliekų žurnalas",
      legalRef: "VMVT B1-562 41–44 p. (spausdinti ir pasirašyti kas mėn.)",
      retentionYears: 5,
      fileSlug: "medicininiu_atlieku_zurnalas_B1-562",
      tab: "meds"
    },
    {
      id: "narcotics",
      title: "Narkotinių vaistų (II sąr.) apskaitos žurnalas",
      legalRef: "SAM V-753 / V-1099 1 priedas",
      retentionYears: 5,
      fileSlug: "narkotiniu_vaistu_zurnalas_V-753",
      tab: "narc"
    }
  ];
  const JOURNAL_MAP = Object.fromEntries(ARCHIVABLE_JOURNALS.map(j => [j.id, j]));

  function cleanStr(v) { return String(v || "").replace(/\s+/g, " ").trim(); }
  function validYm(ym) { return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym || "")); }
  function currentToday() {
    if (typeof root.todayStr === "function") return root.todayStr();
    return new Date().toISOString().slice(0, 10);
  }
  function isBioKind(k) {
    if (typeof root.isBiocideKind === "function") return root.isBiocideKind(k);
    return ["dezinfekcinis / biocidas", "rodenticidas (nuo graužikų)", "insekticidas (nuo vabzdžių)"].includes(cleanStr(k));
  }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  }

  function previousCalendarMonth(todayIso) {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(String(todayIso || "")) ? String(todayIso) : currentToday();
    let [y, m] = iso.slice(0, 7).split("-").map(Number);
    m -= 1;
    if (m < 1) { m = 12; y -= 1; }
    return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}`;
  }

  function lastDayOfMonth(ym) {
    if (!validYm(ym)) return "";
    const [y, m] = ym.split("-").map(Number);
    const d = new Date(Date.UTC(y, m, 0));
    return d.toISOString().slice(0, 10);
  }

  function computeRetentionUntil(ym, retentionYears) {
    const end = lastDayOfMonth(ym);
    if (!end || !Number.isFinite(Number(retentionYears))) return "";
    const [y, m, d] = end.split("-").map(Number);
    const dt = new Date(Date.UTC(y + Number(retentionYears), m - 1, d));
    return dt.toISOString().slice(0, 10);
  }

  function recommendedPdfFilename(ym, journalId) {
    const j = JOURNAL_MAP[journalId];
    return `${ym || "MMMM-MM"}_${j ? j.fileSlug : journalId}.pdf`;
  }

  // Deterministic dual 32-bit FNV-1a digest (synchronous, zero external dependencies).
  function fingerprintString(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x811c9dc5 ^ 0x9e3779b9;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + ((i & 0xff) << 1));
      h2 = Math.imul(h2, 0x01000193) >>> 0;
    }
    return h1.toString(16).toUpperCase().padStart(8, "0") + "-" + h2.toString(16).toUpperCase().padStart(8, "0");
  }

  function canonicalJson(val) {
    if (val === null || val === undefined) return "null";
    if (typeof val !== "object") return JSON.stringify(val);
    if (Array.isArray(val)) return "[" + val.map(canonicalJson).join(",") + "]";
    const keys = Object.keys(val).sort();
    return "{" + keys.map(k => JSON.stringify(k) + ":" + canonicalJson(val[k])).join(",") + "}";
  }

  function movMonth(m) {
    const raw = m?.received_at || m?.used_at || m?.at || "";
    const ym = String(raw).slice(0, 7);
    return validYm(ym) ? ym : "";
  }

  function getDbs(dbs) {
    if (dbs && typeof dbs === "object") {
      return {
        mDb: dbs.mDb || { catalog: {}, batches: {}, movements: [], wasteLog: [], monthlyArchives: [] },
        tDb: dbs.tDb || { treatments: [], prescriptions: [] },
        nDb: dbs.nDb || { pending: [], rejected: [], corrections: [], withdrawals: [] }
      };
    }
    return {
      mDb: typeof root.loadM === "function" ? root.loadM() : { catalog: {}, batches: {}, movements: [], wasteLog: [], monthlyArchives: [] },
      tDb: typeof root.loadT === "function" ? root.loadT() : { treatments: [], prescriptions: [] },
      nDb: typeof root.loadN === "function" ? root.loadN() : { pending: [], rejected: [], corrections: [], withdrawals: [] }
    };
  }

  function computeMonthJournalDigest(ym, journalId, dbs) {
    if (!validYm(ym) || !JOURNAL_MAP[journalId]) {
      return { count: 0, hasActivity: false, fingerprint: fingerprintString("empty") };
    }
    const { mDb, tDb, nDb } = getDbs(dbs);
    let items = [];
    if (journalId === "animals_treat") {
      items = (tDb.treatments || []).filter(t => t && String(t.date || "").slice(0, 7) === ym)
        .map(t => ({
          id: t.id || "", date: t.date || "", farm_id: t.farm_id || "", animal_num: t.animal_num || "",
          diagnosis: t.diagnosis || "", outcome: t.outcome || "", vet: t.vet || "",
          meds: (t.meds || []).map(x => ({ name: x.name || "", batchId: x.batchId || "", qty: Number(x.qty) || 0, unit: x.unit || "", usageType: x.usageType || "" }))
        }));
    } else if (journalId === "medicines") {
      items = (mDb.movements || []).filter(m => m && m.kind !== "narkotinis" && !isBioKind(m.kind) && movMonth(m) === ym)
        .map(m => ({
          id: m.id || "", type: m.type || "", date: movMonth(m), received_at: m.received_at || "",
          owner: m.owner || "", batch: m.batch || "", name: m.name || "", serial: m.serial || "",
          qty: Number(m.qty) || 0, unit: m.unit || "", invoice_no: m.invoice?.number || "", loss_reason: m.loss_reason || ""
        }));
    } else if (journalId === "biocides") {
      items = (mDb.movements || []).filter(m => m && isBioKind(m.kind) && movMonth(m) === ym)
        .map(m => ({
          id: m.id || "", type: m.type || "", received_at: m.received_at || "", used_at: m.used_at || "",
          owner: m.owner || "", batch: m.batch || "", name: m.name || "", serial: m.serial || "",
          qty: Number(m.qty) || 0, unit: m.unit || "", purpose: m.purpose || "", loss_reason: m.loss_reason || "", vet: m.vet || ""
        }));
    } else if (journalId === "waste") {
      items = (mDb.wasteLog || []).filter(w => w && (
        String(w.generated_date || "").slice(0, 7) === ym ||
        String(w.transfer?.date || "").slice(0, 7) === ym ||
        String(w.destruction?.date || "").slice(0, 7) === ym
      )).map(w => ({
        id: w.id || "", status: w.status || "", waste_code: w.waste_code || "", hazardous: !!w.hazardous,
        name: w.name || "", generated_date: w.generated_date || "", qty_text: w.qty_text || "", weight_kg: w.weight_kg ?? null,
        transfer_doc: w.transfer?.doc_number || "", transfer_date: w.transfer?.date || "",
        destruction_act: w.destruction?.act_number || "", destruction_date: w.destruction?.date || ""
      }));
    } else if (journalId === "narcotics") {
      const mvs = (mDb.movements || []).filter(m => m && m.kind === "narkotinis" && movMonth(m) === ym)
        .map(m => ({
          kind: "mv", id: m.id || "", type: m.type || "", date: m.received_at || m.at || "",
          batch: m.batch || "", name: m.name || "", qty: Number(m.qty) || 0, unit: m.unit || "",
          loss_reason: m.loss_reason || "", vet: m.vet || ""
        }));
      const corrs = (nDb.corrections || []).filter(c => c && String(c.date || "").slice(0, 7) === ym)
        .map(c => ({
          kind: "corr", id: c.id || "", date: c.date || "", batchId: c.batchId || "",
          qty: Number(c.qty) || 0, reason: c.reason || "", vet: c.vet || ""
        }));
      items = [...mvs, ...corrs];
    }

    items.sort((a, b) => canonicalJson(a).localeCompare(canonicalJson(b)));
    const payload = canonicalJson({ ym, journalId, count: items.length, items });
    return {
      count: items.length,
      hasActivity: items.length > 0,
      fingerprint: fingerprintString(payload)
    };
  }

  function findArchiveRecord(mDb, ym, journalId) {
    const list = Array.isArray(mDb?.monthlyArchives) ? mDb.monthlyArchives : [];
    return list.find(r => r && r.ym === ym && r.journal_id === journalId) || null;
  }

  function evaluateMonthArchiveStatus(ym, dbs, todayIso) {
    const resolved = getDbs(dbs);
    const rows = ARCHIVABLE_JOURNALS.map(j => {
      const digest = computeMonthJournalDigest(ym, j.id, resolved);
      const record = findArchiveRecord(resolved.mDb, ym, j.id);
      let status = "nera_irasu";
      if (record) {
        status = record.snapshot_fingerprint === digest.fingerprint ? "issaugota" : "pasikeite";
      } else if (digest.hasActivity) {
        status = "neissaugota";
      }
      return {
        journal: j,
        ym,
        count: digest.count,
        hasActivity: digest.hasActivity,
        fingerprint: digest.fingerprint,
        record,
        status,
        retentionUntil: computeRetentionUntil(ym, j.retentionYears),
        suggestedFilename: recommendedPdfFilename(ym, j.id)
      };
    });
    const activeCount = rows.filter(r => r.hasActivity || r.record).length;
    const missingCount = rows.filter(r => r.status === "neissaugota").length;
    const changedCount = rows.filter(r => r.status === "pasikeite").length;
    const savedCount = rows.filter(r => r.status === "issaugota").length;
    return {
      ym,
      today: todayIso || currentToday(),
      rows,
      activeCount,
      missingCount,
      changedCount,
      savedCount,
      allComplete: missingCount === 0 && changedCount === 0
    };
  }

  function confirmMonthlyPdfArchived(mDb, input, dbs) {
    if (!mDb || typeof mDb !== "object") throw new Error("Nerasta duomenų bazė.");
    if (!Array.isArray(mDb.monthlyArchives)) mDb.monthlyArchives = [];
    const data = input && typeof input === "object" ? input : {};
    const ym = cleanStr(data.ym);
    if (!validYm(ym)) throw new Error("Nurodyk teisingą archyvo mėnesį (MMMM-MM).");
    const journalId = cleanStr(data.journal_id);
    const j = JOURNAL_MAP[journalId];
    if (!j) throw new Error("Netinkamas žurnalo identifikatorius.");
    const archivedBy = cleanStr(data.archived_by);
    if (!archivedBy) throw new Error("Nurodyk atsakingo gydytojo vardą ir pavardę.");

    const resolvedDbs = dbs ? { ...dbs, mDb } : { ...getDbs(), mDb };
    if (["animals_treat", "medicines", "narcotics"].includes(journalId)) {
      const unfinalized = (resolvedDbs.tDb?.treatments || []).filter(t =>
        t && t.journal_status === "draft" && String(t.date || "").slice(0, 7) <= ym
      );
      if (unfinalized.length) {
        throw new Error(`Negalima užfiksuoti ${ym} mėnesio ataskaitos: dar yra ${unfinalized.length} nepatvirtintų gydymų juodraščių iki ${ym} mėn. pabaigos. Pirmiausia patvirtink juos skirtuke „Gydymai“.`);
      }
    }
    const digest = computeMonthJournalDigest(ym, journalId, resolvedDbs);
    const nowIso = data.archived_at || new Date().toISOString();
    const retentionUntil = computeRetentionUntil(ym, j.retentionYears);
    const folderNote = cleanStr(data.folder_note) || `Byla ${ym.slice(0, 4)}/${ym}`;
    const filename = cleanStr(data.filename) || recommendedPdfFilename(ym, journalId);

    const existing = findArchiveRecord(mDb, ym, journalId);
    if (existing) {
      if (!Array.isArray(existing.revisions)) existing.revisions = [];
      existing.revisions.push({
        archived_at: existing.archived_at,
        archived_by: existing.archived_by,
        record_count: existing.record_count,
        snapshot_fingerprint: existing.snapshot_fingerprint,
        folder_note: existing.folder_note
      });
      existing.archived_at = nowIso;
      existing.archived_by = archivedBy;
      existing.folder_note = folderNote;
      existing.filename = filename;
      existing.record_count = digest.count;
      existing.snapshot_fingerprint = digest.fingerprint;
      existing.retention_until = retentionUntil;
      return existing;
    }

    const rec = {
      id: `${ym}::${journalId}`,
      ym,
      journal_id: journalId,
      journal_title: j.title,
      legal_ref: j.legalRef,
      retention_years: j.retentionYears,
      retention_until: retentionUntil,
      record_count: digest.count,
      snapshot_fingerprint: digest.fingerprint,
      folder_note: folderNote,
      filename,
      archived_by: archivedBy,
      archived_at: nowIso,
      revisions: []
    };
    mDb.monthlyArchives.push(rec);
    return rec;
  }

  function collectKnownArchiveMonths(dbs, todayIso) {
    const { mDb, tDb, nDb } = getDbs(dbs);
    const set = new Set([previousCalendarMonth(todayIso)]);
    for (const t of (tDb.treatments || [])) {
      const ym = String(t?.date || "").slice(0, 7);
      if (validYm(ym)) set.add(ym);
    }
    for (const m of (mDb.movements || [])) {
      const ym = movMonth(m);
      if (ym) set.add(ym);
    }
    for (const w of (mDb.wasteLog || [])) {
      for (const dt of [w?.generated_date, w?.transfer?.date, w?.destruction?.date]) {
        const ym = String(dt || "").slice(0, 7);
        if (validYm(ym)) set.add(ym);
      }
    }
    for (const c of (nDb.corrections || [])) {
      const ym = String(c?.date || "").slice(0, 7);
      if (validYm(ym)) set.add(ym);
    }
    for (const r of (mDb.monthlyArchives || [])) {
      if (validYm(r?.ym)) set.add(r.ym);
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }

  function buildMonthlyArchiveCoverHtml(ym, evalResult, meta) {
    const m = meta && typeof meta === "object" ? meta : {};
    const provider = m.provider || (typeof root.loadProviderProfile === "function" ? root.loadProviderProfile() : {});
    const vetStoreKey = typeof VETSTORE !== "undefined" ? VETSTORE : (root.VETSTORE || "vet_doctor_name");
    const vetName = cleanStr(m.vetName || (typeof localStorage !== "undefined" ? localStorage.getItem(vetStoreKey) : ""));
    const providerBits = [
      provider?.providerName ? `Paslaugų teikėjas: <b>${escHtml(provider.providerName)}</b>` : "",
      provider?.providerCode ? `Įm. kodas: <b>${escHtml(provider.providerCode)}</b>` : "",
      provider?.providerLicense ? `Licencijos / patv. Nr.: <b>${escHtml(provider.providerLicense)}</b>` : "",
      vetName ? `Vet. gydytojas: <b>${escHtml(vetName)}</b>` : ""
    ].filter(Boolean).join(" &nbsp;|&nbsp; ");

    const statusLabel = {
      issaugota: "Išsaugota PDF (duomenys nepakitę)",
      neissaugota: "NEIŠSAUGOTA PDF",
      pasikeite: "DUOMENYS PASIKEITĖ PO PDF – PERSPAUSDINTI",
      nera_irasu: "Įrašų šį mėnesį nėra"
    };

    const rowsHtml = (evalResult?.rows || []).map((r, i) => `<tr>
      <td>${i + 1}</td>
      <td><b>${escHtml(r.journal.title)}</b><br><small>${escHtml(r.journal.legalRef)}</small></td>
      <td>${r.count}</td>
      <td>${escHtml(statusLabel[r.status] || r.status)}</td>
      <td><code>${escHtml(r.fingerprint)}</code></td>
      <td>${escHtml(r.record?.folder_note || "–")}<br><small>${escHtml(r.record?.filename || r.suggestedFilename)}</small></td>
      <td>${escHtml(r.record?.archived_at ? r.record.archived_at.slice(0, 10) : "–")}<br><small>${escHtml(r.record?.archived_by || "")}</small></td>
      <td><b>${r.journal.retentionYears} m.</b> (iki ${escHtml(r.retentionUntil)})</td>
    </tr>`).join("");

    return `<!doctype html><html lang="lt"><head><meta charset="utf-8"><title>Mėnesio PDF archyvo suvestinė ${escHtml(ym)}</title>
    <style>
      body{font-family:Arial,sans-serif;font-size:11px;color:#111;margin:16px;}
      h1{font-size:15px;margin:0 0 4px;}
      .meta{font-size:11px;margin-bottom:8px;color:#333;}
      table{width:100%;border-collapse:collapse;margin-top:8px;}
      th,td{border:1px solid #444;padding:5px;vertical-align:top;text-align:left;}
      th{background:#f1f5f9;font-size:10px;}
      .foot{margin-top:14px;font-size:10px;color:#333;line-height:1.5;}
      @page{size:landscape;margin:10mm;}
    </style></head><body>
    <h1>MĖNESIO PDF ŽURNALŲ ARCHYVO SUVESTINĖ (BYLOS APRAŠAS)</h1>
    <div class="meta">Ataskaitinis mėnuo: <b>${escHtml(ym)}</b> &nbsp;|&nbsp; Sudaryta: ${escHtml(currentToday())}</div>
    ${providerBits ? `<div class="meta">${providerBits}</div>` : ""}
    <table>
      <thead>
        <tr>
          <th>Eil.</th>
          <th>Žurnalas ir teisės aktas</th>
          <th>Įrašų sk.</th>
          <th>Archyvavimo būsena</th>
          <th>Duomenų kontrolinis kodas</th>
          <th>Bylos / failo nuoroda</th>
          <th>Patvirtino</th>
          <th>Privalomas saugojimas</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="foot">
      <b>Teisiniai reikalavimai:</b> pagal VMVT B1-457 4 priedo 3–4 p., pildant žurnalus kompiuterinėje laikmenoje, kiekvieno mėnesio duomenys išsaugomi PDF formatu atskirame aplanke (byloje).
      Gydomų gyvūnų ir biocidų žurnalai saugomi ne mažiau kaip <b>3 metus</b>, veterinarinių vaistų (2 priedas) ir medicininių atliekų (B1-562 43 p.) žurnalai – ne mažiau kaip <b>5 metus</b>.
      <br><br>Atsakingo asmens parašas: ___________________________________ &nbsp;&nbsp; Data: ${escHtml(currentToday())}
    </div>
    </body></html>`;
  }

  function openJournalForMonth(ym, journalId) {
    if (typeof document === "undefined") return;
    const j = JOURNAL_MAP[journalId];
    if (!j) return;
    if (typeof root.switchTab === "function") root.switchTab(j.tab);
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const startDate = `${ym}-01`, endDate = lastDayOfMonth(ym);
    if (journalId === "animals_treat") {
      setVal("tfrom", ym); setVal("tto", ym);
      if (typeof root.renderT === "function") root.renderT();
      document.getElementById("tprint")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (journalId === "medicines") {
      setVal("uzfrom", ym); setVal("uzto", ym);
      setVal("jfrom", ym); setVal("jto", ym);
      if (typeof root.renderM === "function") root.renderM();
      document.getElementById("jprint")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (journalId === "biocides") {
      setVal("bio-from", startDate); setVal("bio-to", endDate);
      if (typeof root.renderBio === "function") root.renderBio();
      document.getElementById("bio-print")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (journalId === "waste") {
      setVal("waste-from", ym); setVal("waste-to", ym);
      if (typeof root.renderMedicalWaste === "function") root.renderMedicalWaste();
      document.getElementById("waste-print")?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (journalId === "narcotics") {
      setVal("narc-from", ym); setVal("narc-to", ym);
      if (typeof root.renderN === "function") root.renderN();
      document.getElementById("narc-journal-print")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function renderMonthlyArchive() {
    if (typeof document === "undefined" || typeof root.loadM !== "function") return;
    const today = currentToday();
    const dbs = getDbs();
    const prevYm = previousCalendarMonth(today);

    // 1. Top reminder banner (shows if previous month has missing PDFs OR ANY archived month changed after PDF!)
    const banner = document.getElementById("monthly-archive-banner");
    if (banner) {
      banner.textContent = "";
      const prevEval = evaluateMonthArchiveStatus(prevYm, dbs, today);
      const allMonths = collectKnownArchiveMonths(dbs, today);
      const driftedMonths = allMonths.filter(m => evaluateMonthArchiveStatus(m, dbs, today).changedCount > 0);
      const msgs = [];
      if (driftedMonths.length) {
        msgs.push(`Duomenys pasikeitė po PDF archyvavimo mėnesiuose: ${driftedMonths.join(", ")} – reikia perspausdinti PDF.`);
      }
      if (prevEval.missingCount > 0) {
        msgs.push(`Praėjusio mėnesio (${prevYm}) nearchyvuotų PDF žurnalų: ${prevEval.missingCount} (B1-457 4 priedo 3 p.).`);
      }
      if (msgs.length) {
        const box = document.createElement("div");
        box.className = driftedMonths.length ? "msg err" : "msg warn";
        box.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0;";
        const sp = document.createElement("span");
        sp.textContent = msgs.join(" ");
        box.appendChild(sp);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sec";
        btn.textContent = "Atidaryti mėnesio PDF archyvą";
        btn.onclick = () => {
          if (typeof root.switchTab === "function") root.switchTab("settings");
          document.getElementById("monthly-archive-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
        };
        box.appendChild(btn);
        banner.appendChild(box);
      }
    }

    const sec = document.getElementById("monthly-archive-section");
    if (!sec) return;
    const monthInp = document.getElementById("archive-month");
    if (monthInp && !validYm(monthInp.value)) monthInp.value = prevYm;
    const ym = validYm(monthInp?.value) ? monthInp.value : prevYm;
    const folderInp = document.getElementById("archive-folder-note");
    if (folderInp && !folderInp.value) folderInp.value = `Byla ${ym.slice(0, 4)}/${ym}`;

    const evalRes = evaluateMonthArchiveStatus(ym, dbs, today);
    const sumEl = document.getElementById("archive-summary");
    if (sumEl) {
      sumEl.textContent = evalRes.activeCount === 0
        ? `Mėnesį ${ym} žurnaluose įrašų nėra.`
        : `Mėnuo ${ym}: išsaugota PDF ${evalRes.savedCount} / ${evalRes.activeCount}` +
          (evalRes.missingCount ? ` • dar neišsaugota: ${evalRes.missingCount}` : "") +
          (evalRes.changedCount ? ` • PASIKEITĖ po PDF: ${evalRes.changedCount}` : "");
    }

    const tbl = document.getElementById("archive-table");
    if (!tbl) return;
    tbl.textContent = "";
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    ["Žurnalas (teisės aktas)", "Įrašų", "Būsena", "Kontrolinis kodas", "Saugojimas", "Veiksmai"].forEach(h => {
      const th = document.createElement("th"); th.textContent = h; hr.appendChild(th);
    });
    thead.appendChild(hr); tbl.appendChild(thead);
    const tbody = document.createElement("tbody");

    const statusText = {
      issaugota: "Išsaugota PDF (nepakitę)",
      neissaugota: "Neišsaugota PDF",
      pasikeite: "PASIKEITĖ po PDF – perspausdinti!",
      nera_irasu: "Įrašų nėra"
    };

    for (const r of evalRes.rows) {
      const tr = document.createElement("tr");
      if (r.status === "pasikeite") tr.style.background = "#fef2f2";
      else if (r.status === "neissaugota") tr.style.background = "#fffbeb";

      const tdTitle = document.createElement("td");
      const b = document.createElement("div"); b.textContent = r.journal.title; b.style.fontWeight = "600";
      const sub = document.createElement("div"); sub.className = "mut"; sub.style.fontSize = ".78rem";
      sub.textContent = `${r.journal.legalRef} • rekomenduojamas failas: ${r.suggestedFilename}`;
      tdTitle.appendChild(b); tdTitle.appendChild(sub);
      tr.appendChild(tdTitle);

      const tdCnt = document.createElement("td"); tdCnt.textContent = String(r.count); tr.appendChild(tdCnt);

      const tdSt = document.createElement("td");
      const stDiv = document.createElement("div");
      stDiv.textContent = statusText[r.status] || r.status;
      stDiv.style.fontWeight = "600";
      stDiv.style.color = r.status === "issaugota" ? "#15803d" : r.status === "pasikeite" ? "#b91c1c" : r.status === "neissaugota" ? "#b45309" : "#64748b";
      tdSt.appendChild(stDiv);
      if (r.record) {
        const metaDiv = document.createElement("div"); metaDiv.className = "mut"; metaDiv.style.fontSize = ".78rem";
        metaDiv.textContent = `Patvirtinta ${r.record.archived_at.slice(0, 10)} (${r.record.archived_by}) • ${r.record.folder_note}`;
        tdSt.appendChild(metaDiv);
      }
      tr.appendChild(tdSt);

      const tdFp = document.createElement("td");
      tdFp.style.fontFamily = "monospace";
      tdFp.style.fontSize = ".78rem";
      tdFp.textContent = r.fingerprint;
      tr.appendChild(tdFp);

      const tdRet = document.createElement("td");
      tdRet.textContent = `${r.journal.retentionYears} m. (iki ${r.retentionUntil})`;
      tr.appendChild(tdRet);

      const tdAct = document.createElement("td");
      const rowBtns = document.createElement("div");
      rowBtns.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "sec";
      openBtn.textContent = "Atidaryti žurnalą";
      openBtn.onclick = () => openJournalForMonth(ym, r.journal.id);
      rowBtns.appendChild(openBtn);

      if (r.status === "neissaugota" || r.status === "pasikeite") {
        const confBtn = document.createElement("button");
        confBtn.type = "button";
        confBtn.textContent = r.status === "pasikeite" ? "Patvirtinti naują PDF" : "Patvirtinti PDF išsaugojimą";
        confBtn.onclick = () => {
          const vetStoreKey = typeof VETSTORE !== "undefined" ? VETSTORE : (root.VETSTORE || "vet_doctor_name");
          const actor = cleanStr(typeof localStorage !== "undefined" ? localStorage.getItem(vetStoreKey) : "");
          if (!actor) { alert("Pirmiausia nurodyk gydytojo vardą ir pavardę nustatymuose."); return; }
          const folder = cleanStr(document.getElementById("archive-folder-note")?.value) || `Byla ${ym.slice(0, 4)}/${ym}`;
          if (!confirm(`Patvirtini, kad ${ym} mėnesio „${r.journal.title}“ jau išsaugotas PDF formatu aplanke „${folder}“?`)) return;
          const liveM = root.loadM();
          try {
            confirmMonthlyPdfArchived(liveM, { ym, journal_id: r.journal.id, archived_by: actor, folder_note: folder }, getDbs());
            const storeMKey = typeof STORE_M !== "undefined" ? STORE_M : (root.STORE_M || "vet_vaistai_v1");
            root.persist(storeMKey, liveM);
            renderMonthlyArchive();
          } catch (e) {
            alert(e.message || "Nepavyko išsaugoti patvirtinimo.");
          }
        };
        rowBtns.appendChild(confBtn);
      }
      tdAct.appendChild(rowBtns);
      tr.appendChild(tdAct);
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
  }

  function wireMonthlyArchiveUI() {
    if (typeof document === "undefined") return;
    const monthInp = document.getElementById("archive-month");
    if (monthInp) {
      monthInp.onchange = () => {
        const f = document.getElementById("archive-folder-note");
        if (f && validYm(monthInp.value)) f.value = `Byla ${monthInp.value.slice(0, 4)}/${monthInp.value}`;
        renderMonthlyArchive();
      };
    }
    const coverBtn = document.getElementById("archive-print-cover");
    if (coverBtn) {
      coverBtn.onclick = () => {
        const ym = document.getElementById("archive-month")?.value || previousCalendarMonth();
        const evalRes = evaluateMonthArchiveStatus(ym, getDbs());
        const html = buildMonthlyArchiveCoverHtml(ym, evalRes);
        const w = window.open("", "_blank");
        if (!w) { alert("Naršyklė užblokavo spausdinimo langą – leisk iššokančius langus."); return; }
        w.document.open(); w.document.write(html); w.document.close(); w.focus(); w.print();
      };
    }
    const jsonBtn = document.getElementById("archive-download-json");
    if (jsonBtn) {
      jsonBtn.onclick = () => {
        if (typeof root.downloadBackup === "function") root.downloadBackup();
      };
    }
    renderMonthlyArchive();
  }

  root.vetMonthlyArchive = {
    ARCHIVABLE_JOURNALS,
    JOURNAL_MAP,
    previousCalendarMonth,
    lastDayOfMonth,
    computeRetentionUntil,
    recommendedPdfFilename,
    fingerprintString,
    computeMonthJournalDigest,
    evaluateMonthArchiveStatus,
    confirmMonthlyPdfArchived,
    collectKnownArchiveMonths,
    buildMonthlyArchiveCoverHtml,
    openJournalForMonth,
    renderMonthlyArchive
  };
  root.renderMonthlyArchive = renderMonthlyArchive;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wireMonthlyArchiveUI);
    else wireMonthlyArchiveUI();
  }
})(typeof window !== "undefined" ? window : globalThis);
