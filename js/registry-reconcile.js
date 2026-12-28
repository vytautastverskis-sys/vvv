"use strict";
/* Visu vaistu korteliu sutikrinimas su vietiniu oficialiu VMVT JSON katalogu (be interneto).
   Taisykles (pagal readme.txt 1 ir 3 p.):
   - Siejama pirma pagal stabilu registro ID, tada pagal registracijos numeri, ir tik tada
     siulomi kandidatai pagal pavadinima + stipruma / forma. Niekada nesiejama aklai.
   - Parodoma neatitikimu lentele: esama reiksme, oficiali reiksme, saltinis, siuloma pataisa, neaiskumai.
   - Nieko automatiskai nekeiciama ir neperrasoma istorija, likuciai ar islauku taisykles.
   - Biocidai ir ukio/darbo priemones atskiriami pagal ju kategorija (ne pagal ATCvet trukuma). */
(function (root) {
  const SOURCE_URL = "https://data.gov.lt/datasets/5343/";
  const NON_MED_KINDS = new Set([
    "dezinfekcinis / biocidas",
    "rodenticidas (nuo graužikų)",
    "insekticidas (nuo vabzdžių)",
    "papildas / mineralai",
    "nagų priežiūra",
    "reprodukcija / sėklinimas",
    "diagnostika / testai",
    "ženklinimas",
    "priemonė",
    "įranga / instrumentas"
  ]);
  const MED_PHARMA_GROUPS = new Set([
    "antimikrobinis",
    "vakcina",
    "antiparazitinis",
    "hormoninis",
    "nvnu_analgetikas",
    "anestetikas_sedatyvas",
    "kitas_vaistas"
  ]);
  const MED_RX_STATUSES = new Set([
    "receptinis",
    "nereceptinis",
    "tik_vet",
    "narkotinis",
    "psichotropinis"
  ]);

  const normStr = s => String(s ?? "").replace(/\s+/g, " ").trim();
  const fold = s => normStr(s).normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("lt");
  const compact = s => fold(s).replace(/[^\p{L}\p{N}]+/gu, "");

  function isNonMedicineCard(card) {
    if (!card || typeof card !== "object") return false;
    const pg = normStr(card.pharmaGroup).toLowerCase();
    const rx = normStr(card.rxStatus).toLowerCase();
    if (pg === "biocidas" || pg === "priemone") return true;
    if (MED_PHARMA_GROUPS.has(pg) || MED_RX_STATUSES.has(rx)) return false;
    const kind = normStr(card.kind).toLowerCase();
    return NON_MED_KINDS.has(kind);
  }

  function isSuspendedOrInactiveStatus(statusText) {
    const s = fold(statusText);
    if (!s) return false;
    return /sustabd|panaikin|negalioj|isbrauk|nutrauk|pasibaig|atsauk|withdraw|suspend|revok|cancel|expired/.test(s);
  }

  function extractRegNumberBase(text) {
    const m = String(text || "").toUpperCase().match(/\b(?:LT|EU)\s*\/\s*\d+(?:\s*\/\s*\d+){1,4}/);
    return m ? m[0].replace(/\s+/g, "") : "";
  }

  function extractStrengthTokens(text) {
    const out = new Set();
    const s = String(text || "").replace(/,/g, ".");
    const re = /(\d+(?:\.\d+)?)\s*(mg\s*\/\s*ml|g\s*\/\s*ml|mg\s*\/\s*g|mcg\s*\/\s*ml|µg\s*\/\s*ml|tv\s*\/\s*ml|iu\s*\/\s*ml|mg|g|%|tv|iu)\b/gi;
    let m;
    while ((m = re.exec(s)) !== null) {
      const num = String(Number(m[1]));
      const unit = m[2].replace(/\s+/g, "").toLowerCase().replace("µg", "mcg");
      if (unit === "ml" || unit === "l") continue;
      out.add(`${num}${unit}`);
    }
    return [...out];
  }

  function cleanSearchName(name) {
    return normStr(name)
      .replace(/^\*+\s*/, "")
      .replace(/\b\d+(?:[.,]\d+)?\s*(?:ml|l|g|kg|vnt\.?|tabl\.?|kaps\.?|flak\.?|doz\.?)\b/gi, " ")
      .replace(/\b(?:inj\.?\s*tirp\.?|inj\.?\s*susp\.?|ger\.?\s*tirp\.?|milt\.?|tirp\.?|susp\.?|emuls\.?|gel\.?|tep\.?)\b/gi, " ")
      .replace(/[,;()]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function defaultSearchRecords(records, query, limit) {
    const q = fold(query).replace(/\*+$/, "").trim();
    const k = compact(q);
    if (k.length < 2) return [];
    const words = q.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const found = [];
    for (const row of records) {
      const name = fold(row.name);
      const cname = compact(name);
      const code = compact(row.code);
      const exact = cname === k || code === k || row.id === k;
      if (exact || words.every(w => name.includes(w)) || cname.includes(k)) {
        found.push({ row, score: exact ? 0 : (name.startsWith(q) ? 1 : 2) });
      }
    }
    found.sort((a, b) => a.score - b.score || a.row.name.localeCompare(b.row.name, "lt"));
    return found.slice(0, limit || 12).map(x => x.row);
  }

  function getHelpers(custom) {
    const h = custom && typeof custom === "object" ? custom : {};
    return {
      deriveClassification: h.deriveClassification || (typeof root.deriveClassification === "function" ? root.deriveClassification : null),
      pharmaGroupFromAtcvet: h.pharmaGroupFromAtcvet || (typeof root.pharmaGroupFromAtcvet === "function" ? root.pharmaGroupFromAtcvet : null),
      rxStatusFromLegalText: h.rxStatusFromLegalText || (typeof root.rxStatusFromLegalText === "function" ? root.rxStatusFromLegalText : null),
      syncLegacyKindFromClassification: h.syncLegacyKindFromClassification || (typeof root.syncLegacyKindFromClassification === "function" ? root.syncLegacyKindFromClassification : null),
      pharmaGroupMap: h.pharmaGroupMap || (typeof root.PHARMA_GROUP_MAP !== "undefined" ? root.PHARMA_GROUP_MAP : {}),
      rxStatusMap: h.rxStatusMap || (typeof root.RX_STATUS_MAP !== "undefined" ? root.RX_STATUS_MAP : {}),
      searchRecords: h.searchRecords || (root.vetRegistryCatalog && typeof root.vetRegistryCatalog.search === "function"
        ? (recs, q, lim) => root.vetRegistryCatalog.search(recs, q, lim).data
        : defaultSearchRecords)
    };
  }

  function extractCardIdentity(card) {
    const regId = normStr(card?.registryId || card?.preparationDescription?.record?.id || "");
    const regNumber = normStr(
      card?.regNumber
      || card?.leafletData?.reg_number
      || card?.preparationDescription?.record?.code
      || ""
    );
    const strengthSrc = [
      card?.name || "",
      card?.leafletData?.official_name || "",
      ...(Array.isArray(card?.leafletData?.active_substances)
        ? card.leafletData.active_substances.map(s => `${s?.name || ""} ${s?.strength || ""}`)
        : [])
    ].join(" ");
    const strengths = extractStrengthTokens(strengthSrc);
    const packText = card?.pack_size ? `${card.pack_size} ${card.pack_unit || ""}`.trim() : "";
    const form = normStr(card?.leafletData?.pharmaceutical_form || card?.preparationDescription?.record?.extension?.name || "");
    return { regId, regNumber, strengths, packText, form };
  }

  function compareCardToRow(card, row, helpers) {
    const h = getHelpers(helpers);
    const idInfo = extractCardIdentity(card);
    const curCl = h.deriveClassification
      ? h.deriveClassification(card?.kind || "", card)
      : { pharmaGroup: card?.pharmaGroup || "", pharmaLabel: "", rxStatus: card?.rxStatus || "", rxLabel: "", atcvet: normStr(card?.atcvet || card?.leafletData?.atcvet || "") };

    const diffs = [];
    const notes = [];
    const statusText = normStr(row?.status || "");
    const regDate = normStr(row?.registrationDate || "");
    const statusAlert = isSuspendedOrInactiveStatus(statusText);

    if (statusAlert) {
      diffs.push({
        field: "registryStatus",
        label: "Registracijos būsena",
        current: normStr(card?.registryStatus) || "nepatikrinta",
        official: regDate ? `${statusText} (reg. data ${regDate})` : statusText,
        severity: "err",
        source: SOURCE_URL
      });
    } else if (statusText && normStr(card?.registryStatus) && fold(card.registryStatus) !== fold(statusText)) {
      diffs.push({
        field: "registryStatus",
        label: "Registracijos būsena",
        current: normStr(card.registryStatus),
        official: statusText,
        severity: "warn",
        source: SOURCE_URL
      });
    }

    const officialCode = normStr(row?.code || "");
    const curRegBase = extractRegNumberBase(idInfo.regNumber) || compact(idInfo.regNumber);
    const offRegBase = extractRegNumberBase(officialCode) || compact(officialCode);
    if (officialCode && curRegBase !== offRegBase) {
      diffs.push({
        field: "regNumber",
        label: "Registracijos Nr.",
        current: idInfo.regNumber || "nenurodytas",
        official: officialCode,
        severity: "info",
        source: SOURCE_URL
      });
    } else if (normStr(row?.id) && idInfo.regId !== normStr(row.id)) {
      diffs.push({
        field: "registryId",
        label: "VMVT registro ID",
        current: idInfo.regId || "nesusieta",
        official: normStr(row.id),
        severity: "info",
        source: SOURCE_URL
      });
    }

    const officialAtc = normStr(row?.atcvet || "").toUpperCase();
    const curAtc = normStr(curCl.atcvet || "").toUpperCase();
    if (officialAtc && curAtc !== officialAtc) {
      diffs.push({
        field: "atcvet",
        label: "ATCvet kodas",
        current: curAtc || "nenurodytas",
        official: officialAtc,
        severity: "warn",
        source: SOURCE_URL
      });
    }

    const officialRx = h.rxStatusFromLegalText ? h.rxStatusFromLegalText(row?.legal || "") : "";
    const officialRxLabel = (h.rxStatusMap && h.rxStatusMap[officialRx]) || normStr(row?.legal || "");
    if (officialRx && curCl.rxStatus !== officialRx) {
      diffs.push({
        field: "rxStatus",
        label: "Teisinis statusas",
        current: curCl.rxLabel || curCl.rxStatus || "nenustatytas",
        official: officialRxLabel || normStr(row?.legal || ""),
        severity: "warn",
        source: SOURCE_URL
      });
    }

    const officialPg = h.pharmaGroupFromAtcvet && officialAtc ? h.pharmaGroupFromAtcvet(officialAtc) : "";
    const officialPgLabel = (h.pharmaGroupMap && h.pharmaGroupMap[officialPg]) || officialPg;
    if (officialPg && officialPg !== "kitas_vaistas" && curCl.pharmaGroup !== officialPg) {
      diffs.push({
        field: "pharmaGroup",
        label: "Paskirties grupė",
        current: curCl.pharmaLabel || curCl.pharmaGroup || "nenustatyta",
        official: officialPgLabel,
        severity: "warn",
        source: SOURCE_URL
      });
    }

    if (idInfo.packText && normStr(row?.packs)) {
      const sizeNum = String(card.pack_size).replace(",", ".");
      const packHay = `${row.packs} ${row.packQuantities || ""}`.replace(/,/g, ".");
      const sizeRe = new RegExp(`(?:^|\\D)${sizeNum.replace(".", "\\.")}(?:\\D|$)`);
      if (!sizeRe.test(packHay)) {
        notes.push(`Kortelės pakuotė (${idInfo.packText}) nematoma tarp registro pakuočių (${normStr(row.packs).slice(0, 120)}) — patikrink, likučiai nekeičiami.`);
      }
    }

    if (!officialAtc && !normStr(row?.legal)) {
      notes.push("VMVT katalogo eilutėje trūksta ATCvet arba teisinio statuso lauko.");
    }

    return { statusAlert, diffs, notes };
  }

  function reconcileSingleCard(medKey, card, catalogRecords, helpers) {
    const h = getHelpers(helpers);
    const records = Array.isArray(catalogRecords) ? catalogRecords : [];
    const idInfo = extractCardIdentity(card);
    const baseResult = {
      medKey,
      name: normStr(card?.name || medKey),
      kind: normStr(card?.kind || ""),
      packText: idInfo.packText,
      form: idInfo.form,
      matchType: "unmatched",
      matchReason: "",
      matchedRow: null,
      candidates: [],
      statusAlert: false,
      diffs: [],
      notes: []
    };

    // 1. Exact match by stable registry ID
    if (idInfo.regId) {
      const byId = records.find(r => normStr(r.id) === idInfo.regId);
      if (byId) {
        const cmp = compareCardToRow(card, byId, h);
        return {
          ...baseResult,
          matchType: "exact",
          matchReason: `Tikslus atitikmuo pagal VMVT ID (${byId.id})`,
          matchedRow: byId,
          ...cmp
        };
      }
      baseResult.notes.push(`Kortelės VMVT ID (${idInfo.regId}) nerastas šiame kataloge.`);
    }

    // 2. Exact match by registration number
    if (idInfo.regNumber) {
      const regBase = extractRegNumberBase(idInfo.regNumber);
      const regComp = compact(idInfo.regNumber);
      const byCode = records.filter(r => {
        const rBase = extractRegNumberBase(r.code);
        const rComp = compact(r.code);
        return (regBase && rBase && rBase === regBase)
          || (regComp.length >= 6 && (rComp === regComp || compact(r.packIds).includes(regComp)));
      });
      if (byCode.length === 1) {
        const cmp = compareCardToRow(card, byCode[0], h);
        return {
          ...baseResult,
          matchType: "exact",
          matchReason: `Tikslus atitikmuo pagal registracijos Nr. (${byCode[0].code})`,
          matchedRow: byCode[0],
          ...cmp
        };
      }
      if (byCode.length > 1) {
        return {
          ...baseResult,
          matchType: "ambiguous",
          matchReason: `Pagal registracijos Nr. rasti ${byCode.length} variantai — pasirink tikslų.`,
          candidates: byCode.slice(0, 6)
        };
      }
    }

    // 3. Safe candidate search (never blind auto-link!)
    const cleaned = cleanSearchName(card?.leafletData?.official_name || card?.name || "");
    const firstWord = cleaned.split(/\s+/)[0] || "";
    let cands = cleaned.length >= 2 ? h.searchRecords(records, cleaned, 12) : [];
    let searchedByFirstWord = false;
    if (!cands.length && firstWord.length >= 3 && firstWord !== cleaned) {
      cands = h.searchRecords(records, firstWord, 12);
      searchedByFirstWord = true;
    }

    if (!cands.length) {
      return {
        ...baseResult,
        matchType: "unmatched",
        matchReason: cleaned ? `Pagal „${cleaned}“ VMVT kataloge nerasta.` : "Nepakanka pavadinimo paieškai."
      };
    }

    // Narrow by strength ONLY when card explicitly carries strength tokens
    let narrowed = cands;
    if (cands.length > 1 && idInfo.strengths.length > 0) {
      const strengthMatched = cands.filter(r => {
        const rStrengths = extractStrengthTokens(`${r.name || ""} ${r.ingredients || ""}`);
        return idInfo.strengths.every(st => rStrengths.includes(st));
      });
      if (strengthMatched.length > 0) narrowed = strengthMatched;
    }

    // Narrow by pharmaceutical form if still ambiguous and card has form
    if (narrowed.length > 1 && idInfo.form) {
      const fTok = fold(idInfo.form).split(/\s+/)[0];
      if (fTok && fTok.length >= 4) {
        const formMatched = narrowed.filter(r => fold(r.form || "").includes(fTok));
        if (formMatched.length > 0) narrowed = formMatched;
      }
    }

    if (narrowed.length === 1 && !searchedByFirstWord) {
      const row = narrowed[0];
      const cmp = compareCardToRow(card, row, h);
      return {
        ...baseResult,
        matchType: "proposed",
        matchReason: "Siūlomas atitikmuo pagal pavadinimą (dar nesusieta pagal ID) — patikrink prieš pritaikant.",
        matchedRow: row,
        ...cmp
      };
    }

    return {
      ...baseResult,
      matchType: "ambiguous",
      matchReason: searchedByFirstWord
        ? `Rasta pagal pirmą žodį „${firstWord}“ (${narrowed.length} var.) — pasirink tikslų preparatą.`
        : `Rasti keli galimi preparatai (${narrowed.length} var.) — nesiejama automatiškai, pasirink tikslų.`,
      candidates: narrowed.slice(0, 6)
    };
  }

  function reconcileAllCards(medsDb, catalogRecords, helpers) {
    const h = getHelpers(helpers);
    const catalog = (medsDb && medsDb.catalog && typeof medsDb.catalog === "object") ? medsDb.catalog : {};
    const batches = (medsDb && medsDb.batches && typeof medsDb.batches === "object") ? Object.values(medsDb.batches) : [];
    const activeStockKeys = new Set(batches.filter(b => b && Number(b.qty_left) > 0).map(b => b.med_key));

    const medicineRows = [];
    const nonMedicineRows = [];

    for (const [medKey, card] of Object.entries(catalog)) {
      if (!card || !card.name) continue;
      if (isNonMedicineCard(card)) {
        nonMedicineRows.push({ medKey, name: normStr(card.name), kind: normStr(card.kind || "") });
        continue;
      }
      const res = reconcileSingleCard(medKey, card, catalogRecords, h);
      res.hasActiveStock = activeStockKeys.has(medKey);
      medicineRows.push(res);
    }

    const priority = r => {
      if (r.statusAlert) return 0;
      if (r.matchType === "exact" && r.diffs.length > 0) return 1;
      if (r.matchType === "proposed") return 2;
      if (r.matchType === "ambiguous") return 3;
      if (r.matchType === "unmatched") return 4;
      return 5;
    };
    medicineRows.sort((a, b) => priority(a) - priority(b) || a.name.localeCompare(b.name, "lt"));
    nonMedicineRows.sort((a, b) => a.name.localeCompare(b.name, "lt"));

    const summary = {
      totalMedicines: medicineRows.length,
      okCount: medicineRows.filter(r => r.matchType === "exact" && !r.statusAlert && r.diffs.length === 0).length,
      diffCount: medicineRows.filter(r => (r.matchType === "exact" || r.matchType === "proposed") && (r.diffs.length > 0 || r.matchType === "proposed")).length,
      statusAlertCount: medicineRows.filter(r => r.statusAlert).length,
      ambiguousCount: medicineRows.filter(r => r.matchType === "ambiguous").length,
      unmatchedCount: medicineRows.filter(r => r.matchType === "unmatched").length,
      nonMedicineCount: nonMedicineRows.length
    };

    return { medicineRows, nonMedicineRows, summary };
  }

  function applyReconciledRowToCard(card, row, helpers) {
    if (!card || typeof card !== "object" || !row || typeof row !== "object") {
      throw new Error("Trūksta kortelės arba VMVT įrašo duomenų.");
    }
    const h = getHelpers(helpers);
    const nowIso = new Date().toISOString();
    if (normStr(row.id)) card.registryId = normStr(row.id);
    if (normStr(row.code)) card.regNumber = normStr(row.code);
    if (normStr(row.status)) card.registryStatus = normStr(row.status);
    if (normStr(row.registrationDate)) card.registryRegistrationDate = normStr(row.registrationDate);
    card.registryCheckedAt = nowIso;
    card.registrySource = SOURCE_URL;

    const atc = normStr(row.atcvet).toUpperCase();
    if (atc) card.atcvet = atc;
    const mappedRx = h.rxStatusFromLegalText ? h.rxStatusFromLegalText(row.legal || "") : "";
    if (mappedRx) card.rxStatus = mappedRx;
    const mappedPg = h.pharmaGroupFromAtcvet && atc ? h.pharmaGroupFromAtcvet(atc) : "";
    if (mappedPg && (mappedPg !== "kitas_vaistas" || !card.pharmaGroup)) {
      card.pharmaGroup = mappedPg;
    }
    if ((card.pharmaGroup || card.rxStatus) && h.syncLegacyKindFromClassification) {
      card.kind = h.syncLegacyKindFromClassification(card.pharmaGroup, card.rxStatus, card.kind);
    }
    card.updated_at = nowIso;
    return card;
  }

  root.vetRegistryReconcile = Object.freeze({
    isNonMedicineCard,
    isSuspendedOrInactiveStatus,
    extractStrengthTokens,
    compareCardToRow,
    reconcileSingleCard,
    reconcileAllCards,
    applyReconciledRowToCard
  });

  // --- UI wiring ---
  const doc = root.document;
  if (!doc) return;
  const byId = id => doc.getElementById(id);

  let selectedCandidateByMedKey = {};
  let lastSnapshot = null;

  function mk(tag, txt, cls) {
    const e = doc.createElement(tag);
    if (txt !== undefined && txt !== null) e.textContent = txt;
    if (cls) e.className = cls;
    return e;
  }

  function openMedicineCardInUi(medKey) {
    const sel = byId("med-card-select");
    if (sel) {
      sel.value = medKey;
      sel.dispatchEvent(new root.Event("change"));
    }
    const det = byId("medicine-card-details");
    if (det) det.open = true;
    const sec = byId("medicine-card-section");
    if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderReconcileResults() {
    const sumBox = byId("registry-reconcile-summary");
    const resBox = byId("registry-reconcile-results");
    const onlyDiffsEl = byId("registry-reconcile-only-diffs");
    if (!sumBox || !resBox) return;

    if (!lastSnapshot || !Array.isArray(lastSnapshot.records)) {
      sumBox.textContent = "";
      resBox.textContent = "";
      resBox.appendChild(mk("div", "Pirmiausia įkelk oficialų VMVT JSON katalogą aukščiau (mygtukas „Įkelti / atnaujinti JSON katalogą“).", "msg warn"));
      return;
    }

    const mDb = typeof root.loadM === "function" ? root.loadM() : { catalog: {}, batches: {} };
    const report = reconcileAllCards(mDb, lastSnapshot.records);
    const { summary, medicineRows, nonMedicineRows } = report;

    sumBox.textContent = "";
    const sumDiv = mk("div", null, summary.statusAlertCount > 0 ? "msg err" : (summary.diffCount + summary.ambiguousCount + summary.unmatchedCount > 0 ? "msg warn" : "msg ok"));
    sumDiv.style.marginTop = "8px";
    const fetchedStr = lastSnapshot.fetchedAt ? new Date(lastSnapshot.fetchedAt).toLocaleDateString("lt-LT") : "";
    sumDiv.textContent = `Patikrinta vaistų: ${summary.totalMedicines} · Tvarkoje: ${summary.okCount} · Neatitikimai / pasiūlymai: ${summary.diffCount} · Sustabdyta / negalioja: ${summary.statusAlertCount} · Keli variantai: ${summary.ambiguousCount} · Nerasta: ${summary.unmatchedCount} · Atskirti biocidai / priemonės: ${summary.nonMedicineCount}` + (fetchedStr ? ` (VMVT katalogas: ${fetchedStr})` : "");
    sumBox.appendChild(sumDiv);

    resBox.textContent = "";
    const onlyDiffs = onlyDiffsEl ? onlyDiffsEl.checked : true;
    const rowsToShow = onlyDiffs
      ? medicineRows.filter(r => r.statusAlert || r.diffs.length > 0 || r.notes.length > 0 || r.matchType !== "exact")
      : medicineRows;

    if (!medicineRows.length) {
      resBox.appendChild(mk("p", "Vaistų kortelių dar nėra (kortelės atsiranda užpajamavus sąskaitą).", "mut"));
    } else if (!rowsToShow.length) {
      resBox.appendChild(mk("div", "Visi patikrinti vaistai tiksliai sutampa su oficialiu VMVT katalogu — neatitikimų nerasta.", "msg ok"));
    } else {
      const tw = mk("div", null, "tw");
      tw.style.maxHeight = "480px";
      const tbl = mk("table");
      const thead = mk("thead");
      const htr = mk("tr");
      ["Vaistas (tavo kortelėje)", "VMVT atitikmuo ir būsena", "Esama reikšmė", "Oficiali VMVT reikšmė", "Siūloma pataisa / veiksmai"].forEach(h => htr.appendChild(mk("th", h)));
      thead.appendChild(htr);
      tbl.appendChild(thead);

      const tbody = mk("tbody");
      for (const r of rowsToShow) {
        const card = mDb.catalog[r.medKey];
        const chosenCand = selectedCandidateByMedKey[r.medKey] || null;
        const activeRow = r.matchedRow || chosenCand;
        const activeCmp = activeRow ? (r.matchedRow ? r : compareCardToRow(card, activeRow)) : null;

        const tr = mk("tr");
        if (activeCmp && activeCmp.statusAlert) tr.className = "bad";
        else if (r.matchType !== "exact" || (activeCmp && activeCmp.diffs.length > 0)) tr.className = "warn";

        // Col 1: Card name & pack
        const td1 = mk("td");
        td1.appendChild(mk("b", r.name));
        const meta1 = [r.packText, r.hasActiveStock ? "yra likutis" : "likutis 0"].filter(Boolean).join(" • ");
        if (meta1) {
          const mDiv = mk("div", meta1, "mut");
          mDiv.style.fontSize = ".8rem";
          td1.appendChild(mDiv);
        }
        tr.appendChild(td1);

        // Col 2: VMVT match & registration status
        const td2 = mk("td");
        if (activeRow) {
          td2.appendChild(mk("div", activeRow.name));
          const stTxt = `${activeRow.code || "be reg. Nr."} • ${activeRow.status || "būsena nenurodyta"}${activeRow.registrationDate ? " (" + activeRow.registrationDate + ")" : ""}`;
          const stDiv = mk("div", stTxt);
          stDiv.style.cssText = activeCmp.statusAlert ? "color:#b91c1c;font-weight:700;font-size:.82rem;" : "font-size:.82rem;color:#475569;";
          td2.appendChild(stDiv);
          const link = mk("a", "VMVT kortelė");
          link.href = "https://vetvaistai.vmvt.lt/vaistas/" + encodeURIComponent(activeRow.id);
          link.target = "_blank"; link.rel = "noopener noreferrer";
          link.style.fontSize = ".8rem";
          td2.appendChild(link);
        } else {
          td2.appendChild(mk("div", r.matchReason || "Nerasta", "mut"));
        }
        tr.appendChild(td2);

        // Col 3: Current values
        const td3 = mk("td");
        if (activeCmp && activeCmp.diffs.length) {
          for (const d of activeCmp.diffs) {
            const line = mk("div", `${d.label}: ${d.current}`);
            line.style.fontSize = ".83rem";
            td3.appendChild(line);
          }
        } else {
          const curCl = typeof root.deriveClassification === "function" ? root.deriveClassification(card?.kind || "", card) : {};
          const curSummary = [curCl.pharmaLabel, curCl.rxLabel, curCl.atcvet ? `ATCvet: ${curCl.atcvet}` : ""].filter(Boolean).join(" • ") || "–";
          const line = mk("div", curSummary, "mut");
          line.style.fontSize = ".82rem";
          td3.appendChild(line);
        }
        tr.appendChild(td3);

        // Col 4: Official values
        const td4 = mk("td");
        if (activeCmp && activeCmp.diffs.length) {
          for (const d of activeCmp.diffs) {
            const line = mk("div", `${d.label}: ${d.official}`);
            line.style.cssText = d.severity === "err" ? "color:#b91c1c;font-weight:600;font-size:.83rem;" : "font-size:.83rem;font-weight:600;";
            td4.appendChild(line);
          }
        } else if (activeRow) {
          const offParts = [activeRow.form, activeRow.legal, activeRow.atcvet ? `ATCvet: ${activeRow.atcvet}` : ""].filter(Boolean).join(" • ");
          const line = mk("div", offParts || "Sutampa", "mut");
          line.style.fontSize = ".82rem";
          td4.appendChild(line);
        } else {
          td4.appendChild(mk("span", "–", "mut"));
        }
        if (activeRow && activeRow.form) {
          const fDiv = mk("div", `Forma: ${activeRow.form}`, "mut");
          fDiv.style.fontSize = ".78rem";
          td4.appendChild(fDiv);
        }
        tr.appendChild(td4);

        // Col 5: Proposed action & notes
        const td5 = mk("td");
        if (r.matchType === "proposed" && r.matchedRow) {
          const note = mk("div", r.matchReason, "mut");
          note.style.cssText = "font-size:.8rem;margin-bottom:4px;";
          td5.appendChild(note);
        }
        if (activeCmp && activeCmp.notes.length) {
          for (const n of activeCmp.notes) {
            const nd = mk("div", n, "mut");
            nd.style.cssText = "font-size:.79rem;color:#92400e;margin-bottom:4px;";
            td5.appendChild(nd);
          }
        }

        if (activeRow && (r.matchType !== "exact" || activeCmp.diffs.length > 0)) {
          const applyBtn = mk("button", chosenCand ? "Patvirtinti ir pritaikyti kortelei" : "Pritaikyti kortelei");
          applyBtn.type = "button";
          applyBtn.style.cssText = "padding:4px 9px;font-size:.8rem;margin-right:4px;margin-bottom:4px;";
          applyBtn.onclick = () => {
            const feedback = byId("registry-reconcile-feedback");
            feedback.textContent = "";
            const liveDb = root.loadM();
            const liveCard = liveDb.catalog[r.medKey];
            if (!liveCard) {
              feedback.appendChild(mk("div", "Kortelė nerasta. Paleisk sutikrinimą iš naujo.", "msg err"));
              return;
            }
            if (typeof medicineCardDirty !== "undefined" && medicineCardDirty && medicineCardKey === r.medKey) {
              feedback.appendChild(mk("div", "Pirmiausia išsaugok šios kortelės pakeitimus ir pakartok sutikrinimą.", "msg warn"));
              const open = mk("button", "Atidaryti kortelę", "sec");
              open.type = "button";
              open.onclick = () => { const det = byId("medicine-card-details"); if (det) det.open = true; byId("medicine-card-section")?.scrollIntoView({ block: "start" }); };
              feedback.appendChild(open);
              return;
            }
            try {
              applyReconciledRowToCard(liveCard, activeRow);
              root.persist(STORE_M, liveDb);
            } catch (e) {
              feedback.appendChild(mk("div", "Nepavyko išsaugoti kortelės: " + e.message, "msg err"));
              return;
            }

            delete selectedCandidateByMedKey[r.medKey];
            const saved = mk("div", "VMVT duomenys išsaugoti kortelėje „" + liveCard.name + "“.", "msg ok");
            const open = mk("button", "Atidaryti atnaujintą kortelę", "sec");
            open.type = "button";
            open.onclick = () => openMedicineCardInUi(r.medKey);
            feedback.appendChild(saved);
            feedback.appendChild(open);
            renderReconcileResults();
            if (typeof root.renderM === "function") root.renderM();
            if (typeof feedback.scrollIntoView === "function") feedback.scrollIntoView({ block: "nearest" });
          };
          td5.appendChild(applyBtn);
          if (chosenCand) {
            const cancelBtn = mk("button", "Kitas variantas", "sec");
            cancelBtn.type = "button";
            cancelBtn.style.cssText = "padding:4px 8px;font-size:.8rem;margin-bottom:4px;";
            cancelBtn.onclick = () => { delete selectedCandidateByMedKey[r.medKey]; renderReconcileResults(); };
            td5.appendChild(cancelBtn);
          }
        } else if (r.matchType === "ambiguous" && r.candidates.length) {
          for (const cand of r.candidates) {
            const cBtn = mk("button", `Pasirinkti: ${cand.name}${cand.code ? " (" + cand.code + ")" : ""}${cand.form ? " • " + cand.form : ""}${cand.atcvet ? " • " + cand.atcvet : ""}`, "sec");
            cBtn.type = "button";
            cBtn.style.cssText = "display:block;width:100%;text-align:left;padding:4px 7px;margin-bottom:4px;font-size:.79rem;";
            cBtn.onclick = () => { selectedCandidateByMedKey[r.medKey] = cand; renderReconcileResults(); };
            td5.appendChild(cBtn);
          }
        } else if (r.matchType === "unmatched") {
          const qClean = cleanSearchName(r.name);
          const vLink = mk("a", "Ieškoti VMVT svetainėje");
          vLink.href = "https://vetvaistai.vmvt.lt/?q=" + encodeURIComponent(qClean || r.name);
          vLink.target = "_blank"; vLink.rel = "noopener noreferrer";
          vLink.style.cssText = "display:inline-block;margin-right:8px;font-size:.8rem;";
          td5.appendChild(vLink);
        } else {
          td5.appendChild(mk("span", "Tvarkoje ✓", "mut"));
        }

        const openBtn = mk("button", "Atidaryti kortelę", "sec");
        openBtn.type = "button";
        openBtn.style.cssText = "padding:3px 8px;font-size:.78rem;margin-top:2px;";
        openBtn.onclick = () => openMedicineCardInUi(r.medKey);
        td5.appendChild(openBtn);

        tr.appendChild(td5);
        tbody.appendChild(tr);
      }
      tbl.appendChild(tbody);
      tw.appendChild(tbl);
      resBox.appendChild(tw);
    }

    if (nonMedicineRows.length) {
      const det = mk("details");
      det.style.cssText = "margin-top:8px;font-size:.84rem;";
      const sum = mk("summary", `Atskirti biocidai ir ūkio / darbo priemonės (${nonMedicineRows.length}) — vaistų registre netikrinami`);
      sum.style.cursor = "pointer";
      det.appendChild(sum);
      const ul = mk("ul");
      ul.style.margin = "6px 0 0 18px";
      for (const nm of nonMedicineRows) {
        ul.appendChild(mk("li", `${nm.name}${nm.kind ? " (" + nm.kind + ")" : ""}`));
      }
      det.appendChild(ul);
      resBox.appendChild(det);
    }
  }

  async function readCatalogSnapshotFallback() {
    if (root.vetRegistryCatalog && typeof root.vetRegistryCatalog.getSnapshot === "function") {
      return root.vetRegistryCatalog.getSnapshot();
    }
    if (!root.indexedDB) return null;
    const db = await new Promise((resolve, reject) => {
      const req = root.indexedDB.open("vet_public_registry_catalog_v1", 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains("catalog")) req.result.createObjectStore("catalog"); };
      req.onerror = () => reject(new Error("Vietinė katalogo saugykla neprieinama"));
      req.onsuccess = () => resolve(req.result);
    });
    try {
      const snap = await new Promise((resolve, reject) => {
        const tx = db.transaction("catalog", "readonly");
        const req = tx.objectStore("catalog").get("current");
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = tx.onabort = () => reject(new Error("Nepavyko perskaityti vietinio katalogo"));
      });
      return snap && Array.isArray(snap.records) ? snap : null;
    } finally {
      db.close();
    }
  }

  async function runBulkReconcile() {
    const sumBox = byId("registry-reconcile-summary");
    const resBox = byId("registry-reconcile-results");
    if (!sumBox || !resBox) return;
    const feedback = byId("registry-reconcile-feedback");
    if (feedback) feedback.textContent = "";
    sumBox.textContent = "Tikrinamos preparatų kortelės…";
    try {
      lastSnapshot = await readCatalogSnapshotFallback();
      selectedCandidateByMedKey = {};
      renderReconcileResults();
    } catch (e) {
      sumBox.textContent = "Nepavyko nuskaityti vietinio VMVT katalogo: " + (e.message || "klaida");
    }
  }

  function wireUi() {
    const btn = byId("registry-reconcile-btn");
    const onlyDiffs = byId("registry-reconcile-only-diffs");
    if (btn) btn.onclick = runBulkReconcile;
    if (onlyDiffs) onlyDiffs.onchange = () => { if (lastSnapshot) renderReconcileResults(); };
    if (typeof root.addEventListener === "function") {
      root.addEventListener("vet-registry-catalog-updated", () => {
        const sumBox = byId("registry-reconcile-summary");
        if (sumBox) {
          sumBox.textContent = "";
          sumBox.appendChild(mk("div", "VMVT katalogas atnaujintas — paspausk „Sutikrinti visus vaistus su VMVT katalogu“, kad patikrintum neatitikimus.", "msg ok"));
        }
      });
    }
  }

  if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", wireUi);
  else wireUi();
})(globalThis);
