"use strict";
/* =====================================================================
   VETERINARINIŲ MEDICININIŲ ATLIEKŲ APSKAITA (VMVT B1-562)
   Atskiria 3 veiksmus:
     1) Nurašymas (apskaita / nuostolis sandėlyje) -> „laukiama_perdavimo“
     2) Perdavimas atliekų tvarkytojui (kodas, svoris, dokumentas) -> „perduota“
     3) Sunaikinimas (sunaikinimo akto Nr. ir data) -> „sunaikinta“
   ===================================================================== */
(function initMedicalWaste(root) {
  const WASTE_CODES = [
    { code: "18 02 07", label: "18 02 07* Citotoksiniai / pavojingi veterinariniai vaistai", hazardous: true, limitDays: 180, retentionYears: 5 },
    { code: "18 02 08", label: "18 02 08 Kiti netinkami / pasibaigę vaistai (B1-562: rekomenduojama tvarkyti kaip pavojingas)", hazardous: false, limitDays: 365, retentionYears: 3 },
    { code: "18 02 05", label: "18 02 05* Pavojingos cheminės medžiagos / biocidai", hazardous: true, limitDays: 180, retentionYears: 5 },
    { code: "18 02 06", label: "18 02 06 Kitos cheminės medžiagos / biocidai", hazardous: false, limitDays: 365, retentionYears: 3 },
    { code: "18 02 01", label: "18 02 01 Aštrūs neužkrėsti daiktai (adatos, skalpeliai)", hazardous: false, limitDays: 365, retentionYears: 3 },
    { code: "18 02 02", label: "18 02 02* Infekcinės veterinarinės medicinos atliekos", hazardous: true, limitDays: 180, retentionYears: 5 },
    { code: "18 02 03", label: "18 02 03 Neinfekcinės veterinarinės medicinos atliekos (švirkštai, pirštinės ir kt.)", hazardous: false, limitDays: 365, retentionYears: 3 },
    { code: "15 01 10", label: "15 01 10* Tuščios vaistų / biocidų pakuotės su pavojingų medžiagų likučiais (45 p.)", hazardous: true, limitDays: 180, retentionYears: 5 },
    { code: "15 01 02", label: "15 01 02 Tuščios pakuotės (plastikas / stiklas, 45 p.)", hazardous: false, limitDays: 365, retentionYears: 3 }
  ];
  const WASTE_CODE_MAP = Object.fromEntries(WASTE_CODES.map(c => [c.code, c]));

  const WASTE_STATUS_LABELS = {
    laukiama_perdavimo: "1. Nurašyta – laukiama perdavimo tvarkytojui",
    perduota: "2. Perduota atliekų tvarkytojui",
    sunaikinta: "3. Sunaikinta (patvirtinta aktu)"
  };

  function cleanStr(v) { return String(v || "").replace(/\s+/g, " ").trim(); }
  function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")); }
  function round3(v) { return Math.round(Number(v) * 1000) / 1000; }
  function makeId() {
    if (typeof root.uid === "function") return root.uid();
    return "w_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function currentToday() {
    if (typeof root.todayStr === "function") return root.todayStr();
    return new Date().toISOString().slice(0, 10);
  }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
  }

  function detectProductCategory(mv, batch, card) {
    const kind = cleanStr(mv?.kind || batch?.kind || "");
    if (mv?.special_category) return mv.special_category;
    if (kind === "narkotinis" || card?.rxStatus === "narkotinis" || card?.controlFlags?.narkotinis === true) return "narkotinis";
    if (kind === "psichotropinis" || card?.rxStatus === "psichotropinis" || card?.controlFlags?.psichotropinis === true) return "psichotropinis";
    if (["dezinfekcinis / biocidas", "rodenticidas (nuo graužikų)", "insekticidas (nuo vabzdžių)"].includes(kind)) return "biocidas";
    return "vaistas";
  }

  function defaultWasteCodeForCategory(cat) {
    if (cat === "biocidas") return "18 02 05";
    return "18 02 08";
  }

  function ensureWasteLog(db) {
    if (!db || typeof db !== "object") throw new Error("Nerasta vaistų duomenų bazė.");
    if (!Array.isArray(db.wasteLog)) db.wasteLog = [];
    return db.wasteLog;
  }

  function createWasteEntryFromLoss(db, mv, batch, card, opts) {
    const log = ensureWasteLog(db);
    if (!mv || mv.type !== "nuostolis") throw new Error("Atliekų įrašas kuriamas tik iš nurašymo (nuostolio) judėjimo.");
    if (mv.id) {
      const existing = log.find(w => w && w.source_movement_id === mv.id);
      if (existing) return existing;
    }
    const options = opts && typeof opts === "object" ? opts : {};
    const cat = detectProductCategory(mv, batch, card);
    const code = WASTE_CODE_MAP[options.waste_code] ? options.waste_code : defaultWasteCodeForCategory(cat);
    const codeInfo = WASTE_CODE_MAP[code];
    const absQty = Math.abs(Number(mv.qty) || 0);
    const unit = cleanStr(mv.unit || batch?.unit || "");
    const qtyText = absQty > 0 ? `${round3(absQty)} ${unit}`.trim() : "";
    const serial = cleanStr(mv.serial || batch?.serial || "");
    const medName = cleanStr(mv.name || batch?.name || "Nenurodytas preparatas");
    const vialTag = mv.vial_code ? ` (${mv.vial_code})` : "";
    const entryName = `${medName}${serial ? ` [ser. ${serial}]` : ""}${vialTag}`;
    const genDate = validDate(mv.received_at) ? mv.received_at : (String(mv.at || "").slice(0, 10) || currentToday());
    const nowIso = new Date().toISOString();
    const entry = {
      id: typeof options.uidFn === "function" ? options.uidFn() : makeId(),
      owner: mv.owner || batch?.owner || (typeof root.VET_OWNER !== "undefined" ? root.VET_OWNER : "vet"),
      status: "laukiama_perdavimo",
      source_movement_id: mv.id || "",
      batch_id: mv.batch || batch?.id || "",
      med_key: mv.med_key || batch?.med_key || "",
      serial,
      expiry: cleanStr(mv.expiry || batch?.expiry || ""),
      product_category: cat,
      waste_code: code,
      hazardous: options.hazardous !== undefined ? !!options.hazardous : !!codeInfo.hazardous,
      name: entryName,
      generated_date: validDate(genDate) ? genDate : currentToday(),
      qty: absQty > 0 ? round3(absQty) : null,
      unit,
      qty_text: qtyText,
      weight_kg: Number.isFinite(Number(options.weight_kg)) && Number(options.weight_kg) > 0 ? round3(options.weight_kg) : null,
      writeoff_reason: cleanStr(mv.loss_reason || options.writeoff_reason || "Pasibaigė tinkamumo terminas / netinkama naudoti"),
      actor: cleanStr(mv.vet || options.actor || ""),
      transfer: null,
      destruction: null,
      created_at: nowIso,
      updated_at: nowIso
    };
    log.push(entry);
    return entry;
  }

  function addManualWasteEntry(db, input, opts) {
    const log = ensureWasteLog(db);
    const data = input && typeof input === "object" ? input : {};
    const code = cleanStr(data.waste_code);
    if (!WASTE_CODE_MAP[code]) throw new Error("Pasirink atliekų kodą pagal B1-562 priedą.");
    const name = cleanStr(data.name);
    if (!name) throw new Error("Įrašyk atliekų pavadinimą.");
    const genDate = cleanStr(data.generated_date) || currentToday();
    if (!validDate(genDate)) throw new Error("Nurodyk teisingą susidarymo datą (MMMM-MM-DD).");
    const qtyText = cleanStr(data.qty_text);
    const weightKg = data.weight_kg !== "" && data.weight_kg !== null && data.weight_kg !== undefined ? Number(String(data.weight_kg).replace(",", ".")) : null;
    if (weightKg !== null && (!Number.isFinite(weightKg) || weightKg <= 0)) throw new Error("Svoris (kg) turi būti teigiamas skaičius.");
    if (!qtyText && weightKg === null) throw new Error("Nurodyk kiekį arba svorį (kg).");
    const actor = cleanStr(data.actor);
    if (!actor) throw new Error("Nurodyk atsakingo asmens vardą ir pavardę (B1-562 42.10 p.).");
    const codeInfo = WASTE_CODE_MAP[code];
    const nowIso = new Date().toISOString();
    const entry = {
      id: opts && typeof opts.uidFn === "function" ? opts.uidFn() : makeId(),
      owner: cleanStr(data.owner) || (typeof root.VET_OWNER !== "undefined" ? root.VET_OWNER : "vet"),
      status: "laukiama_perdavimo",
      source_movement_id: "",
      batch_id: "",
      med_key: "",
      serial: cleanStr(data.serial),
      expiry: "",
      product_category: cleanStr(data.product_category) || "kita",
      waste_code: code,
      hazardous: data.hazardous !== undefined ? !!data.hazardous : !!codeInfo.hazardous,
      name,
      generated_date: genDate,
      qty: null,
      unit: "",
      qty_text: qtyText || (weightKg !== null ? `${round3(weightKg)} kg` : ""),
      weight_kg: weightKg !== null ? round3(weightKg) : null,
      writeoff_reason: cleanStr(data.writeoff_reason || "Veterinarinės medicininės atliekos"),
      actor,
      transfer: null,
      destruction: null,
      created_at: nowIso,
      updated_at: nowIso
    };
    log.push(entry);
    return entry;
  }

  function recordWasteTransfer(db, entryId, input) {
    const log = ensureWasteLog(db);
    const entry = log.find(w => w && w.id === entryId);
    if (!entry) throw new Error("Atliekų įrašas nerastas.");
    if (entry.status !== "laukiama_perdavimo") {
      throw new Error("Perdavimą galima registruoti tik nurašytam, dar neperduotam įrašui.");
    }
    const data = input && typeof input === "object" ? input : {};
    const wasteCode = data.waste_code ? cleanStr(data.waste_code) : entry.waste_code;
    if (!WASTE_CODE_MAP[wasteCode]) throw new Error("Netinkamas atliekų kodas.");
    const transferDate = cleanStr(data.date);
    if (!validDate(transferDate)) throw new Error("Nurodyk perdavimo datą (MMMM-MM-DD).");
    if (validDate(entry.generated_date) && transferDate < entry.generated_date) {
      throw new Error("Perdavimo data negali būti ankstesnė už nurašymo / susidarymo datą.");
    }
    const handler = cleanStr(data.handler);
    if (!handler) throw new Error("Nurodyk atliekų tvarkytoją (B1-562 42.7 p.).");
    const carrier = cleanStr(data.carrier) || handler;
    const docNumber = cleanStr(data.doc_number);
    if (!docNumber) throw new Error("Nurodyk perdavimo dokumento numerį (B1-562 11 ir 42.9 p.).");
    const docDate = cleanStr(data.doc_date) || transferDate;
    if (!validDate(docDate)) throw new Error("Nurodyk teisingą perdavimo dokumento datą.");
    const weightKg = Number(String(data.weight_kg ?? "").replace(",", "."));
    if (!Number.isFinite(weightKg) || weightKg <= 0) {
      throw new Error("Nurodyk perduotų atliekų svorį kilogramais (> 0, B1-562 11 p.).");
    }
    const recordedBy = cleanStr(data.recorded_by);
    if (!recordedBy) throw new Error("Nurodyk atsakingo asmens vardą ir pavardę.");
    const qtyTransferred = cleanStr(data.qty_transferred) || entry.qty_text || `${round3(weightKg)} kg`;

    entry.waste_code = wasteCode;
    entry.hazardous = data.hazardous !== undefined ? !!data.hazardous : (WASTE_CODE_MAP[wasteCode].hazardous || !!entry.hazardous);
    entry.weight_kg = round3(weightKg);
    entry.status = "perduota";
    entry.transfer = {
      date: transferDate,
      qty_transferred: qtyTransferred,
      weight_kg: round3(weightKg),
      carrier,
      handler,
      doc_number: docNumber,
      doc_date: docDate,
      recorded_by: recordedBy,
      recorded_at: new Date().toISOString()
    };
    entry.updated_at = entry.transfer.recorded_at;
    return entry;
  }

  function recordWasteDestruction(db, entryId, input) {
    const log = ensureWasteLog(db);
    const entry = log.find(w => w && w.id === entryId);
    if (!entry) throw new Error("Atliekų įrašas nerastas.");
    if (entry.status === "laukiama_perdavimo") {
      throw new Error("Pirmiausia registruok perdavimą atliekų tvarkytojui – nurašymas, perdavimas ir sunaikinimas yra atskiri etapai.");
    }
    if (entry.status !== "perduota") {
      throw new Error("Sunaikinimas šiam įrašui jau patvirtintas.");
    }
    const data = input && typeof input === "object" ? input : {};
    const destDate = cleanStr(data.date);
    if (!validDate(destDate)) throw new Error("Nurodyk sunaikinimo datą (MMMM-MM-DD).");
    if (entry.transfer?.date && destDate < entry.transfer.date) {
      throw new Error("Sunaikinimo data negali būti ankstesnė už perdavimo tvarkytojui datą.");
    }
    const actNumber = cleanStr(data.act_number);
    if (!actNumber) throw new Error("Nurodyk sunaikinimo akto / pažymos numerį.");
    const recordedBy = cleanStr(data.recorded_by);
    if (!recordedBy) throw new Error("Nurodyk atsakingo asmens vardą ir pavardę.");
    const nowIso = new Date().toISOString();
    entry.status = "sunaikinta";
    entry.destruction = {
      date: destDate,
      act_number: actNumber,
      notes: cleanStr(data.notes),
      recorded_by: recordedBy,
      recorded_at: nowIso
    };
    entry.updated_at = nowIso;
    return entry;
  }

  function evaluateWasteStorage(entry, todayIso) {
    if (!entry || entry.status !== "laukiama_perdavimo" || !validDate(entry.generated_date)) {
      return { active: false, daysStored: 0, limitDays: 0, daysLeft: null, overdue: false, warning: false };
    }
    const today = validDate(todayIso) ? todayIso : currentToday();
    const startMs = Date.parse(entry.generated_date + "T00:00:00Z");
    const endMs = Date.parse(today + "T00:00:00Z");
    const daysStored = Math.max(0, Math.floor((endMs - startMs) / 86400000));
    const codeInfo = WASTE_CODE_MAP[entry.waste_code];
    const isHazardous = !!entry.hazardous || !!codeInfo?.hazardous;
    const limitDays = isHazardous ? 180 : 365;
    const daysLeft = limitDays - daysStored;
    return {
      active: true,
      hazardous: isHazardous,
      daysStored,
      limitDays,
      daysLeft,
      overdue: daysLeft < 0,
      warning: daysLeft >= 0 && daysLeft <= 30
    };
  }

  function buildWasteJournalPrintHtml(entries, meta) {
    const m = meta && typeof meta === "object" ? meta : {};
    const provider = m.provider || (typeof root.loadProviderProfile === "function" ? root.loadProviderProfile() : {});
    const vetName = cleanStr(m.vetName || (typeof localStorage !== "undefined" && typeof root.VETSTORE !== "undefined" ? localStorage.getItem(root.VETSTORE) : ""));
    const periodLabel = cleanStr(m.periodLabel || "Visas laikotarpis");
    const providerBits = [
      provider?.providerName ? `Paslaugų teikėjas: <b>${escHtml(provider.providerName)}</b>` : "",
      provider?.providerCode ? `Įm. kodas: <b>${escHtml(provider.providerCode)}</b>` : "",
      provider?.providerLicense ? `Patvirtinimo / lic. Nr.: <b>${escHtml(provider.providerLicense)}</b>` : "",
      vetName ? `Atsakingas vet. gydytojas: <b>${escHtml(vetName)}</b>` : ""
    ].filter(Boolean).join(" &nbsp;|&nbsp; ");

    const rowsHtml = (entries || []).map((w, idx) => {
      const codeDisp = w.waste_code + (w.hazardous ? "*" : "");
      const qtyGen = [w.qty_text, w.weight_kg ? `${w.weight_kg} kg` : ""].filter(Boolean).join(" / ") || "–";
      const qtyTrans = w.transfer ? [w.transfer.qty_transferred, `${w.transfer.weight_kg} kg`].filter(Boolean).join(" / ") : "–";
      const docInfo = w.transfer ? `${w.transfer.doc_number} (${w.transfer.doc_date})` : "–";
      const statusInfo = w.destruction
        ? `Sunaikinta: aktas ${w.destruction.act_number} (${w.destruction.date})${w.destruction.notes ? "; " + w.destruction.notes : ""}`
        : (WASTE_STATUS_LABELS[w.status] || w.status);
      const person = w.destruction?.recorded_by || w.transfer?.recorded_by || w.actor || "–";
      return `<tr>
        <td>${idx + 1}</td>
        <td>${escHtml(codeDisp)}</td>
        <td>${escHtml(w.name)}${w.writeoff_reason ? `<br><small>${escHtml(w.writeoff_reason)}</small>` : ""}</td>
        <td>${escHtml(w.generated_date || "–")}</td>
        <td>${escHtml(qtyGen)}</td>
        <td>${escHtml(qtyTrans)}</td>
        <td>${escHtml(w.transfer?.carrier || "–")}</td>
        <td>${escHtml(w.transfer?.handler || "–")}</td>
        <td>${escHtml(w.transfer?.date || "–")}</td>
        <td>${escHtml(docInfo)}</td>
        <td>${escHtml(statusInfo)}</td>
        <td>${escHtml(person)}<br><small>Parašas: ____________</small></td>
      </tr>`;
    }).join("");

    return `<!doctype html><html lang="lt"><head><meta charset="utf-8"><title>Veterinarinių medicininių atliekų žurnalas (B1-562)</title>
    <style>
      body{font-family:Arial,sans-serif;font-size:11px;color:#111;margin:16px;}
      h1{font-size:15px;margin:0 0 4px;}
      .meta{font-size:11px;margin-bottom:10px;color:#333;}
      table{width:100%;border-collapse:collapse;margin-top:8px;}
      th,td{border:1px solid #444;padding:4px 5px;vertical-align:top;text-align:left;}
      th{background:#f1f5f9;font-size:10px;}
      .foot{margin-top:12px;font-size:10px;color:#333;line-height:1.5;}
      @page{size:landscape;margin:10mm;}
    </style></head><body>
    <h1>VETERINARINIŲ MEDICININIŲ ATLIEKŲ SUSIDARYMO APSKAITOS ŽURNALAS</h1>
    <div class="meta">Pagal VMVT įsakymą Nr. B1-562 (41–44 p.) &nbsp;|&nbsp; Laikotarpis: <b>${escHtml(periodLabel)}</b> &nbsp;|&nbsp; Sugeneruota: ${escHtml(currentToday())}</div>
    ${providerBits ? `<div class="meta">${providerBits}</div>` : ""}
    <table>
      <thead>
        <tr>
          <th>Eil.</th>
          <th>42.1. Kodas</th>
          <th>42.2. Atliekų pavadinimas ir nurašymo priežastis</th>
          <th>42.3. Susidarymo data</th>
          <th>42.4. Susidaręs kiekis</th>
          <th>42.5. Perduotas kiekis / svoris</th>
          <th>42.6. Atliekų vežėjas</th>
          <th>42.7. Atliekų tvarkytojas</th>
          <th>42.8. Perdavimo data</th>
          <th>42.9. Perdavimo dok. Nr., data</th>
          <th>Būsena / sunaikinimo aktas</th>
          <th>42.10. Atsakingas asmuo, parašas</th>
        </tr>
      </thead>
      <tbody>${rowsHtml || '<tr><td colspan="12">Įrašų pasirinktu laikotarpiu nėra.</td></tr>'}</tbody>
    </table>
    <div class="foot">
      <b>VMVT B1-562 priminimai:</b> kompiuteriu pildomas žurnalas pasibaigus mėnesiui atspausdinamas, patvirtinamas atsakingo asmens parašu ir saugomas ne mažiau kaip <b>5 metus</b> (43 p.).
      Nepavojingųjų atliekų perdavimo dokumentai saugomi ne mažiau kaip <b>3 metus</b>, pavojingųjų – ne mažiau kaip <b>5 metus</b> (44 p.).
      Laikino laikymo ribos: pavojingosios atliekos – iki <b>6 mėn.</b>, nepavojingosios – iki <b>1 metų</b>.
      Nurašymas, perdavimas atliekų tvarkytojui ir sunaikinimas registruojami kaip atskiri veiksmai.
    </div>
    </body></html>`;
  }

  let activeAction = { id: "", mode: "" };

  function renderMedicalWaste() {
    if (typeof document === "undefined") return;
    const sec = document.getElementById("medical-waste-section");
    if (!sec || typeof root.loadM !== "function") return;
    const db = root.loadM();
    const log = Array.isArray(db.wasteLog) ? db.wasteLog : [];
    const ownerFilter = document.getElementById("waste-owner")?.value || "";
    const statusFilter = document.getElementById("waste-status-filter")?.value || "";
    const fromYm = document.getElementById("waste-from")?.value || "";
    const toYm = document.getElementById("waste-to")?.value || "";
    const today = currentToday();

    // Populate manual waste code select once
    const manualCodeSel = document.getElementById("waste-manual-code");
    if (manualCodeSel && manualCodeSel.options.length === 0) {
      for (const c of WASTE_CODES) {
        const o = document.createElement("option");
        o.value = c.code;
        o.textContent = c.label;
        manualCodeSel.appendChild(o);
      }
    }
    const manualActor = document.getElementById("waste-manual-actor");
    if (manualActor && !manualActor.value && typeof root.VETSTORE !== "undefined") {
      manualActor.value = localStorage.getItem(root.VETSTORE) || "";
    }
    const manualDate = document.getElementById("waste-manual-date");
    if (manualDate && !manualDate.value) manualDate.value = today;

    // Storage alerts for all pending entries (unfiltered by status)
    const alertBox = document.getElementById("waste-alerts");
    if (alertBox) {
      alertBox.textContent = "";
      const pendingAll = log.filter(w => w && w.status === "laukiama_perdavimo" && (!ownerFilter || (w.owner || root.VET_OWNER) === ownerFilter));
      const overdue = [], warn = [];
      for (const w of pendingAll) {
        const st = evaluateWasteStorage(w, today);
        if (st.overdue) overdue.push({ w, st });
        else if (st.warning) warn.push({ w, st });
      }
      if (overdue.length) {
        const d = document.createElement("div");
        d.className = "msg err";
        d.textContent = `Viršyta laikino laikymo riba (B1-562: 6 mėn. pavojingoms / 1 m. nepavojingoms): ${overdue.length} įr. — ${overdue.map(x => `${x.w.name} (${x.w.waste_code}, laikoma ${x.st.daysStored} d.)`).join("; ")}.`;
        alertBox.appendChild(d);
      }
      if (warn.length) {
        const d = document.createElement("div");
        d.className = "msg warn";
        d.textContent = `Artėja laikino laikymo riba (liko ≤ 30 d.): ${warn.length} įr. — ${warn.map(x => `${x.w.name} (liko ${x.st.daysLeft} d.)`).join("; ")}.`;
        alertBox.appendChild(d);
      }
    }

    const filtered = log.filter(w => {
      if (!w) return false;
      if (ownerFilter && (w.owner || root.VET_OWNER) !== ownerFilter) return false;
      if (statusFilter && w.status !== statusFilter) return false;
      const ym = String(w.generated_date || "").slice(0, 7);
      if (fromYm && ym && ym < fromYm) return false;
      if (toYm && ym && ym > toYm) return false;
      return true;
    }).sort((a, b) => String(b.generated_date || "").localeCompare(String(a.generated_date || "")) || String(b.created_at || "").localeCompare(String(a.created_at || "")));

    const cnt = document.getElementById("waste-count");
    if (cnt) {
      const pendCnt = log.filter(w => w && w.status === "laukiama_perdavimo").length;
      cnt.textContent = `(${filtered.length} įr.${pendCnt ? ` • laukia perdavimo: ${pendCnt}` : ""})`;
    }
    const emptyEl = document.getElementById("waste-empty");
    const tbl = document.getElementById("waste-table");
    if (emptyEl) emptyEl.classList.toggle("hidden", filtered.length > 0);
    if (!tbl) return;
    tbl.classList.toggle("hidden", filtered.length === 0);
    tbl.textContent = "";

    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    ["Etapas", "Kodas", "Pavadinimas / serija / priežastis", "Susidarymo data", "Kiekis / svoris", "Perdavimas tvarkytojui (dok.)", "Sunaikinimo aktas", "Veiksmai"].forEach(h => {
      const th = document.createElement("th"); th.textContent = h; hr.appendChild(th);
    });
    thead.appendChild(hr); tbl.appendChild(thead);

    const tbody = document.createElement("tbody");
    for (const w of filtered) {
      const tr = document.createElement("tr");
      const st = evaluateWasteStorage(w, today);
      if (st.overdue) tr.style.background = "#fef2f2";
      else if (st.warning) tr.style.background = "#fffbeb";

      const stageTd = document.createElement("td");
      const badge = document.createElement("div");
      badge.textContent = WASTE_STATUS_LABELS[w.status] || w.status;
      badge.style.fontWeight = "600";
      badge.style.color = w.status === "sunaikinta" ? "#15803d" : w.status === "perduota" ? "#1d4ed8" : (st.overdue ? "#b91c1c" : "#b45309");
      stageTd.appendChild(badge);
      if (st.active) {
        const sub = document.createElement("div");
        sub.className = "mut";
        sub.style.fontSize = ".78rem";
        sub.textContent = `Laikoma ${st.daysStored} d. / ${st.limitDays} d.${w.hazardous ? " (pavojinga)" : ""}`;
        stageTd.appendChild(sub);
      }
      tr.appendChild(stageTd);

      const codeTd = document.createElement("td");
      codeTd.textContent = w.waste_code + (w.hazardous ? "*" : "");
      tr.appendChild(codeTd);

      const nameTd = document.createElement("td");
      const nb = document.createElement("div"); nb.textContent = w.name; nb.style.fontWeight = "600";
      nameTd.appendChild(nb);
      if (w.writeoff_reason) {
        const rs = document.createElement("div"); rs.className = "mut"; rs.style.fontSize = ".8rem"; rs.textContent = w.writeoff_reason;
        nameTd.appendChild(rs);
      }
      if (w.product_category && w.product_category !== "vaistas" && w.product_category !== "kita") {
        const catTag = document.createElement("div"); catTag.className = "mut"; catTag.style.fontSize = ".78rem";
        catTag.textContent = `Kategorija: ${w.product_category}`;
        nameTd.appendChild(catTag);
      }
      tr.appendChild(nameTd);

      const dtTd = document.createElement("td"); dtTd.textContent = w.generated_date || "–"; tr.appendChild(dtTd);

      const qtyTd = document.createElement("td");
      qtyTd.textContent = [w.qty_text, w.weight_kg ? `${w.weight_kg} kg` : ""].filter(Boolean).join(" / ") || "–";
      tr.appendChild(qtyTd);

      const trTd = document.createElement("td");
      trTd.textContent = w.transfer
        ? `${w.transfer.date} • ${w.transfer.handler} • dok. ${w.transfer.doc_number} (${w.transfer.doc_date}) • ${w.transfer.weight_kg} kg`
        : "Dar neperduota";
      tr.appendChild(trTd);

      const desTd = document.createElement("td");
      desTd.textContent = w.destruction
        ? `${w.destruction.date} • aktas ${w.destruction.act_number}${w.destruction.notes ? " (" + w.destruction.notes + ")" : ""}`
        : "–";
      tr.appendChild(desTd);

      const actTd = document.createElement("td");
      if (w.status === "laukiama_perdavimo") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sec";
        btn.textContent = activeAction.id === w.id && activeAction.mode === "transfer" ? "Atšaukti" : "Registruoti perdavimą";
        btn.onclick = () => {
          activeAction = activeAction.id === w.id && activeAction.mode === "transfer" ? { id: "", mode: "" } : { id: w.id, mode: "transfer" };
          renderMedicalWaste();
        };
        actTd.appendChild(btn);
      } else if (w.status === "perduota") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "sec";
        btn.textContent = activeAction.id === w.id && activeAction.mode === "destroy" ? "Atšaukti" : "Patvirtinti sunaikinimą";
        btn.onclick = () => {
          activeAction = activeAction.id === w.id && activeAction.mode === "destroy" ? { id: "", mode: "" } : { id: w.id, mode: "destroy" };
          renderMedicalWaste();
        };
        actTd.appendChild(btn);
      } else {
        actTd.textContent = "Užbaigta";
      }
      tr.appendChild(actTd);
      tbody.appendChild(tr);

      // Inline action panel
      if (activeAction.id === w.id && (activeAction.mode === "transfer" || activeAction.mode === "destroy")) {
        const formTr = document.createElement("tr");
        const formTd = document.createElement("td");
        formTd.colSpan = 8;
        formTd.style.cssText = "background:#f8fafc;padding:10px;";
        const defaultActor = (typeof root.VETSTORE !== "undefined" ? localStorage.getItem(root.VETSTORE) : "") || w.actor || "";
        if (activeAction.mode === "transfer") {
          const box = document.createElement("div");
          box.className = "kv";
          const mkField = (label, inp) => { const l = document.createElement("label"); const s = document.createElement("span"); s.textContent = label; l.appendChild(s); l.appendChild(inp); box.appendChild(l); return inp; };
          const codeSel = document.createElement("select");
          for (const c of WASTE_CODES) { const o = document.createElement("option"); o.value = c.code; o.textContent = c.label; codeSel.appendChild(o); }
          codeSel.value = w.waste_code;
          mkField("Atliekų kodas (42.1) *", codeSel);
          const hazChk = document.createElement("input"); hazChk.type = "checkbox"; hazChk.checked = !!w.hazardous;
          codeSel.onchange = () => { hazChk.checked = !!WASTE_CODE_MAP[codeSel.value]?.hazardous; };
          mkField("Tvarkyti kaip pavojingas (6 mėn. riba / 5 m. saugojimas)", hazChk);
          const dtInp = document.createElement("input"); dtInp.type = "date"; dtInp.value = today;
          mkField("Perdavimo data (42.8) *", dtInp);
          const wtInp = document.createElement("input"); wtInp.type = "number"; wtInp.step = "0.001"; wtInp.min = "0.001"; wtInp.placeholder = "pvz. 0.45"; if (w.weight_kg) wtInp.value = w.weight_kg;
          mkField("Perduotas svoris, kg (11 p.) *", wtInp);
          const qtyInp = document.createElement("input"); qtyInp.type = "text"; qtyInp.value = w.qty_text || "";
          mkField("Perduotas kiekis (42.5)", qtyInp);
          const handlerInp = document.createElement("input"); handlerInp.type = "text"; handlerInp.placeholder = "Atliekų tvarkytojo pavadinimas";
          mkField("Atliekų tvarkytojas (42.7) *", handlerInp);
          const carrierInp = document.createElement("input"); carrierInp.type = "text"; carrierInp.placeholder = "Jei sutampa su tvarkytoju – palik tuščią";
          mkField("Atliekų vežėjas (42.6)", carrierInp);
          const docNoInp = document.createElement("input"); docNoInp.type = "text"; docNoInp.placeholder = "pvz. PVM SF / Aktas Nr. 123";
          mkField("Perdavimo dokumento Nr. (42.9) *", docNoInp);
          const docDtInp = document.createElement("input"); docDtInp.type = "date"; docDtInp.value = today;
          mkField("Dokumento data (42.9) *", docDtInp);
          const recInp = document.createElement("input"); recInp.type = "text"; recInp.value = defaultActor;
          mkField("Atsakingas asmuo (42.10) *", recInp);
          formTd.appendChild(box);
          const saveBtn = document.createElement("button"); saveBtn.type = "button"; saveBtn.textContent = "Patvirtinti perdavimą tvarkytojui";
          saveBtn.style.marginTop = "8px";
          saveBtn.onclick = () => {
            const live = root.loadM();
            try {
              recordWasteTransfer(live, w.id, {
                waste_code: codeSel.value,
                hazardous: hazChk.checked,
                date: dtInp.value,
                weight_kg: wtInp.value,
                qty_transferred: qtyInp.value,
                handler: handlerInp.value,
                carrier: carrierInp.value,
                doc_number: docNoInp.value,
                doc_date: docDtInp.value,
                recorded_by: recInp.value
              });
              root.persist(root.STORE_M, live);
              activeAction = { id: "", mode: "" };
              renderMedicalWaste();
              if (typeof root.renderM === "function") root.renderM();
            } catch (e) {
              alert(e.message || "Nepavyko išsaugoti perdavimo.");
            }
          };
          formTd.appendChild(saveBtn);
        } else {
          const box = document.createElement("div");
          box.className = "kv";
          const mkField = (label, inp) => { const l = document.createElement("label"); const s = document.createElement("span"); s.textContent = label; l.appendChild(s); l.appendChild(inp); box.appendChild(l); return inp; };
          const dtInp = document.createElement("input"); dtInp.type = "date"; dtInp.value = today;
          mkField("Sunaikinimo data *", dtInp);
          const actInp = document.createElement("input"); actInp.type = "text"; actInp.placeholder = "Sunaikinimo akto / pažymos Nr.";
          mkField("Sunaikinimo akto Nr. *", actInp);
          const notesInp = document.createElement("input"); notesInp.type = "text"; notesInp.placeholder = "Pastaba (pvz. tvarkytojo pažyma / komisija)";
          mkField("Pastaba", notesInp);
          const recInp = document.createElement("input"); recInp.type = "text"; recInp.value = defaultActor;
          mkField("Atsakingas asmuo *", recInp);
          formTd.appendChild(box);
          const saveBtn = document.createElement("button"); saveBtn.type = "button"; saveBtn.textContent = "Patvirtinti sunaikinimą";
          saveBtn.style.marginTop = "8px";
          saveBtn.onclick = () => {
            const live = root.loadM();
            try {
              recordWasteDestruction(live, w.id, {
                date: dtInp.value,
                act_number: actInp.value,
                notes: notesInp.value,
                recorded_by: recInp.value
              });
              root.persist(root.STORE_M, live);
              activeAction = { id: "", mode: "" };
              renderMedicalWaste();
            } catch (e) {
              alert(e.message || "Nepavyko patvirtinti sunaikinimo.");
            }
          };
          formTd.appendChild(saveBtn);
        }
        formTr.appendChild(formTd);
        tbody.appendChild(formTr);
      }
    }
    tbl.appendChild(tbody);
  }

  function wireMedicalWasteUI() {
    if (typeof document === "undefined") return;
    ["waste-owner", "waste-status-filter", "waste-from", "waste-to"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.onchange = renderMedicalWaste;
    });
    const addBtn = document.getElementById("waste-manual-add");
    if (addBtn) {
      addBtn.onclick = () => {
        const msgEl = document.getElementById("waste-manual-msg");
        if (msgEl) msgEl.textContent = "";
        const live = root.loadM();
        try {
          addManualWasteEntry(live, {
            owner: document.getElementById("waste-owner")?.value || root.VET_OWNER,
            waste_code: document.getElementById("waste-manual-code")?.value || "",
            name: document.getElementById("waste-manual-name")?.value || "",
            generated_date: document.getElementById("waste-manual-date")?.value || "",
            qty_text: document.getElementById("waste-manual-qty")?.value || "",
            weight_kg: document.getElementById("waste-manual-weight")?.value || "",
            actor: document.getElementById("waste-manual-actor")?.value || "",
            writeoff_reason: document.getElementById("waste-manual-reason")?.value || ""
          });
          root.persist(root.STORE_M, live);
          ["waste-manual-name", "waste-manual-qty", "waste-manual-weight", "waste-manual-reason"].forEach(id => {
            const inp = document.getElementById(id); if (inp) inp.value = "";
          });
          if (msgEl) msgEl.textContent = "Įrašas pridėtas (laukiama perdavimo atliekų tvarkytojui).";
          renderMedicalWaste();
        } catch (e) {
          if (msgEl) msgEl.textContent = e.message || "Nepavyko pridėti įrašo.";
          else alert(e.message || "Nepavyko pridėti įrašo.");
        }
      };
    }
    const printBtn = document.getElementById("waste-print");
    if (printBtn) {
      printBtn.onclick = () => {
        const db = root.loadM();
        const ownerFilter = document.getElementById("waste-owner")?.value || "";
        const statusFilter = document.getElementById("waste-status-filter")?.value || "";
        const fromYm = document.getElementById("waste-from")?.value || "";
        const toYm = document.getElementById("waste-to")?.value || "";
        const rows = (db.wasteLog || []).filter(w => {
          if (!w) return false;
          if (ownerFilter && (w.owner || root.VET_OWNER) !== ownerFilter) return false;
          if (statusFilter && w.status !== statusFilter) return false;
          const ym = String(w.generated_date || "").slice(0, 7);
          if (fromYm && ym && ym < fromYm) return false;
          if (toYm && ym && ym > toYm) return false;
          return true;
        }).sort((a, b) => String(a.generated_date || "").localeCompare(String(b.generated_date || "")));
        const periodLabel = fromYm && toYm ? `${fromYm} – ${toYm}` : (fromYm || toYm || "Visas laikotarpis");
        const html = buildWasteJournalPrintHtml(rows, { periodLabel });
        const w = window.open("", "_blank");
        if (!w) { alert("Naršyklė užblokavo spausdinimo langą – leisk iššokančius langus."); return; }
        w.document.open(); w.document.write(html); w.document.close(); w.focus(); w.print();
      };
    }
    renderMedicalWaste();
  }

  root.vetMedicalWaste = {
    WASTE_CODES,
    WASTE_CODE_MAP,
    WASTE_STATUS_LABELS,
    defaultWasteCodeForCategory,
    createWasteEntryFromLoss,
    addManualWasteEntry,
    recordWasteTransfer,
    recordWasteDestruction,
    evaluateWasteStorage,
    buildWasteJournalPrintHtml,
    renderMedicalWaste
  };
  root.renderMedicalWaste = renderMedicalWaste;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wireMedicalWasteUI);
    else wireMedicalWasteUI();
  }
})(typeof window !== "undefined" ? window : globalThis);
