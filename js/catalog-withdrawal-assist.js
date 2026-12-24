"use strict";
/* Pagalbinis vaisto islaukos lenteles uzpildymas ir PDF lapelio issaugojimas:
   1) Mygtukas "Atidaryti VMVT registre" – atidaro tiesiai vaisto kortele arba VMVT paieska su nukopijuotu svariu pavadinimu.
   2) Mygtukas "Ikelti parsisiusta PDF (issaugos ir uzpildys islaukas)" – issaugo PDF vietineje IndexedDB saugykloje
      (kad veiktu be interneto) ir per DI (ta pati rakta kaip saskaitoms) uzpildo redaguojama islaukos lenteles juodrasti.
   Niekada neissaugo islaukos taisykliu automatiskai – gydytojas visada perziuri ir patvirtina.
   Nezinoma reiksme ir draudimas niekada nepaverciami nuliu. */
(function (root) {
  const VMVT_BASE = "https://vetvaistai.vmvt.lt";
  const UPD_URL_PREFIX = "https://medicines.health.europa.eu/veterinary/lt/";
  const GENERIC_WORDS = new Set([
    "vet", "vaist", "vaistas", "vaistai", "inj", "injekc", "injekcinis", "injekcine",
    "susp", "suspensija", "tirp", "tirpalas", "flak", "but", "ml", "mg", "kg", "la", "rtu", "vetvaistas"
  ]);
  const updCardCache = new Map();

  const AI_WITHDRAWAL_PROMPT = `Perskaityk veterinarinio vaisto pakuotės lapelį, aprašą (PDF), etiketės nuotrauką arba tekstą ir ištrauk TIK išlaukų (withdrawal period) taisykles.
Grąžink TIK vieną JSON objektą be jokio kito teksto ir be Markdown žymėjimo \`\`\`.
Schema:
{"rules":[{"species":"Galvijas","route":"Leisti į raumenis","production":"Mėsa","duration":28,"unit":"days","prohibited":false,"note":""}]}

Griežtos saugumo taisyklės:
1. "species": naudok lietuvišką vienaskaitą (pvz., "Galvijas", "Kiaulė", "Avis", "Ožka", "Arklys"). Jei nenurodyta, bet aišku iš konteksto – "Galvijas".
2. "route": naudojimo būdas lietuviškai (pvz., "Leisti į raumenis", "Leisti po oda", "Leisti į veną", "Į tešmenį", "Sušerti"). Jei tekste nenurodyta, palik "".
3. "production": pvz. "Mėsa", "Skerdiena ir subproduktai", "Pienas", "Kiaušiniai".
4. "duration": skaičius (pvz. 28 arba 72 arba 0), TIK jei dokumente aiškiai nurodytas konkretus skaičius (0 rašyk TIK kai aiškiai parašyta "0 parų" arba "0 val.").
5. Jei vaistas DRAUDŽIAMAS melžiamoms karvėms / pienui / maistiniams gyvūnams, arba trukmė neaiški / nurodyta tik melžimais – privalai rašyti "duration": null ir "prohibited": true (jei draudžiama), o paaiškinimą įrašyk į "note". NIEKADA nepaversk draudimo ar nežinomos reikšmės nuliu!
6. "unit": tik "days" (paros/dienos) arba "hours" (valandos).
7. Jei dokumente išlaukų visiškai nėra, grąžink {"rules":[]}.`;

  function normSpaces(s) {
    return String(s || "").replace(/\s+/g, " ").trim();
  }

  function splitList(text) {
    return String(text || "")
      .split(/[;,\n/]+/)
      .map((x) => normSpaces(x))
      .filter(Boolean);
  }

  function isCattleSpecies(s) {
    return /galvij|karv|verš|buli/i.test(String(s || ""));
  }

  function canonicalSpeciesName(raw) {
    const s = normSpaces(raw);
    const k = s.toLowerCase();
    if (k === "galvijai" || k === "galvijas" || k === "karvė" || k === "karvės") return "Galvijas";
    if (k === "kiaulės" || k === "kiaulė") return "Kiaulė";
    if (k === "avys" || k === "avis") return "Avis";
    if (k === "ožkos" || k === "ožka") return "Ožka";
    if (k === "žirgai" || k === "žirgas" || k === "arkliai" || k === "arklys") return "Arklys";
    return s || "Galvijas";
  }

  function pickPrimarySpecies(speciesText) {
    const items = splitList(speciesText);
    if (!items.length) return ["Galvijas"];
    const cattle = items.find((s) => isCattleSpecies(s));
    if (cattle) {
      return [/galvij/i.test(cattle) ? "Galvijas" : cattle, ...items.filter((s) => s !== cattle)].slice(0, 3);
    }
    return items.slice(0, 3);
  }

  function pickPrimaryRoute(routesText) {
    const items = splitList(routesText);
    return items[0] || "";
  }

  function parseUnit(rawUnit) {
    const u = String(rawUnit || "").toLowerCase();
    if (/^(val|h\b|hour)/.test(u)) return "hours";
    return "days";
  }

  function extractCattleSegment(src) {
    const cattleMatch = src.match(/(?:galvij\p{L}*|karv\p{L}*|verš\p{L}*)/iu);
    const otherMatch = src.match(/(?:kiaul\p{L}*|av(?:ims|ių|ys)\b|ožk\p{L}*|arkl\p{L}*|višt\p{L}*|paukš\p{L}*|triuš\p{L}*|kalakut\p{L}*)/iu);
    if (!cattleMatch || !otherMatch) return src;
    const afterCattle = src.slice(cattleMatch.index);
    const nextOther = afterCattle.slice(cattleMatch[0].length).match(/(?:kiaul\p{L}*|av(?:ims|ių|ys)\b|ožk\p{L}*|arkl\p{L}*|višt\p{L}*|paukš\p{L}*|triuš\p{L}*|kalakut\p{L}*)/iu);
    if (nextOther) {
      return afterCattle.slice(0, cattleMatch[0].length + nextOther.index);
    }
    return afterCattle;
  }

  function parseWithdrawalText(text) {
    const fullSrc = normSpaces(text);
    if (!fullSrc) {
      return [{
        production: "Mėsa",
        duration: null,
        unit: "days",
        note: "Išlaukos tekstas tuščias – įrašyk tikslias paras pagal aprašą"
      }];
    }
    const src = extractCattleSegment(fullSrc);
    const results = [];
    const seenProd = new Set();

    const addRule = (production, duration, unit, note = "") => {
      const k = production.toLowerCase();
      if (seenProd.has(k)) return;
      seenProd.add(k);
      results.push({ production, duration, unit, note });
    };

    const UNIT_RE = "(val(?:and\\p{L}*)?\\.?|par\\p{L}*\\.?|dien\\p{L}*\\.?|d\\.?(?!\\p{L})|h\\.?(?!\\p{L}))";

    if (/pien\p{L}*[^.;\n]{0,80}(?:draudžiam|negalim|nenaudot|neskirt|netaik)|(?:draudžiam|negalim|nenaudot|neskirt|netaik)[^.;\n]{0,80}(?:pien|melžiam|laktac)/iu.test(src)) {
      addRule("Pienas", null, "days", "Tikrinti: apraše minimas draudimas pienui (ne nulis!)");
    }

    const milkNum = src.match(new RegExp("pien\\p{L}*[^0-9.;\\n]{0,40}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (milkNum && !seenProd.has("pienas")) {
      const val = Number(milkNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Pienas", val, parseUnit(milkNum[2]), "Siūloma iš teksto – patikrink");
      }
    } else if (/pien\p{L}*[^0-9.;\n]{0,40}\d+\s*melžim/iu.test(src) && !seenProd.has("pienas")) {
      addRule("Pienas", null, "hours", "Nurodyta melžimais – įrašyk tikslias valandas/paras");
    }

    const meatNum = src.match(new RegExp("(?:mės\\p{L}*|skerdien\\p{L}*|audin\\p{L}*|subprodukt\\p{L}*)[^0-9.;\\n]{0,50}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (meatNum) {
      const val = Number(meatNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Mėsa", val, parseUnit(meatNum[2]), "Siūloma iš teksto – patikrink");
      }
    }

    const eggNum = src.match(new RegExp("kiaušin\\p{L}*[^0-9.;\\n]{0,40}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (eggNum) {
      const val = Number(eggNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Kiaušiniai", val, parseUnit(eggNum[2]), "Siūloma iš teksto – patikrink");
      }
    }

    if (!results.length) {
      addRule("Mėsa", null, "days", "Nepavyko vienareikšmiškai atpažinti – įrašyk pagal aprašą");
    }

    return results;
  }

  function parseAiWithdrawalJson(rawText, options = {}) {
    const cleaned = String(rawText || "").replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
    if (!cleaned) return [];
    let parsed = null;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      const firstBrace = cleaned.indexOf("{");
      const lastBrace = cleaned.lastIndexOf("}");
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        try {
          parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        } catch {
          parsed = null;
        }
      }
    }
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.rules) ? parsed.rules : [];
    if (!list.length) return [];

    const cattleOnly = options.cattleOnly !== false;
    const mapped = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const species = canonicalSpeciesName(item.species || "Galvijas");
      const route = normSpaces(item.route || "");
      const production = normSpaces(item.production || "");
      if (!production) continue;
      const noteText = normSpaces(item.note || "");
      const prohibited = item.prohibited === true
        || /draudžiam|nenaudot|negalim|neskirt|do not use/i.test(noteText);
      const rawNum = item.duration === null || item.duration === undefined || item.duration === ""
        ? null
        : Number(String(item.duration).replace(",", "."));
      const safeDuration = !prohibited && rawNum !== null && Number.isFinite(rawNum) && rawNum >= 0 ? rawNum : null;
      const unit = parseUnit(item.unit);
      mapped.push({
        species,
        route,
        production,
        duration: safeDuration,
        unit,
        source: "manual",
        sourceReference: "DI nuskaitymas iš PDF / lapelio",
        registryNote: prohibited
          ? (noteText || "Tikrinti: apraše minimas draudimas (ne nulis!)")
          : (noteText || "Nuskaityta iš PDF – patikrink")
      });
    }
    if (!mapped.length) return [];
    const cattleRows = mapped.filter((r) => isCattleSpecies(r.species));
    return cattleOnly && cattleRows.length ? cattleRows : mapped;
  }

  function buildCatalogWithdrawalDraft(row) {
    if (!row || typeof row !== "object") return [];
    if (Array.isArray(row._structuredDraft) && row._structuredDraft.length) {
      return row._structuredDraft.map((d) => ({ ...d }));
    }
    const speciesList = pickPrimarySpecies(row.species);
    const primarySpecies = speciesList[0] || "Galvijas";
    const route = pickPrimaryRoute(row.routes);
    const parsed = parseWithdrawalText(row.withdrawalText);
    const ref = row.id ? `VMVT katalogas #${row.id}` : "VMVT katalogas";

    return parsed.map((p) => ({
      species: primarySpecies,
      route,
      production: p.production,
      duration: p.duration,
      unit: p.unit,
      source: "manual",
      sourceReference: ref,
      registryNote: p.note || ""
    }));
  }

  function buildUpdWithdrawalDraft(updCard, options = {}) {
    if (!updCard || !Array.isArray(updCard.withdrawals) || !updCard.withdrawals.length) return [];
    const cattleOnly = options.cattleOnly !== false;
    const all = updCard.withdrawals;
    const cattleRows = all.filter((w) => isCattleSpecies(w.species));
    const chosen = cattleOnly && cattleRows.length ? cattleRows : all;
    const ref = updCard.source || (updCard.id ? UPD_URL_PREFIX + updCard.id : "ES UPD");

    return chosen.map((w) => {
      const prohibitedOrAmbiguous = w.status === "prohibited" || w.status === "ambiguous" || w.status === "unknown";
      const safeDuration = !prohibitedOrAmbiguous && typeof w.duration === "number" && Number.isFinite(w.duration) && w.duration >= 0
        ? w.duration
        : null;
      return {
        species: normSpaces(w.species) || "Galvijas",
        route: normSpaces(w.route),
        production: normSpaces(w.production),
        duration: safeDuration,
        unit: w.unit === "hours" ? "hours" : "days",
        source: "manual",
        sourceReference: ref,
        registryNote: normSpaces(w.note || "ES UPD oficiali reikšmė")
      };
    });
  }

  function extractDirectUpdId(query) {
    const s = normSpaces(query);
    if (/^\d{6,15}$/.test(s)) return s;
    const m = s.match(/medicines\.health\.europa\.eu\/veterinary\/[a-z]{2}\/(\d{6,15})/i)
      || s.match(/vetvaistai\.vmvt\.lt\/vaistas\/(\d{6,15})/i);
    return m ? m[1] : "";
  }

  function rowFromPreparationDescription(card) {
    const rec = card?.preparationDescription?.record;
    if (!rec || typeof rec !== "object") return null;

    if (rec.openData?.raw && typeof rec.openData.raw === "object") {
      const raw = rec.openData.raw;
      return {
        id: String(rec.id || raw.med_id || ""),
        name: String(rec.name || raw.medikamento_pavadinimas || card.name || ""),
        code: String(rec.code || raw.med_registracijos_numeris || ""),
        species: String(raw.gyvunu_rusys || ""),
        routes: String(raw.naudojimo_budas || ""),
        withdrawalText: String(raw.islauka || ""),
        _sourceLabel: "Priskirtas VMVT / ES įrašas"
      };
    }

    if (Array.isArray(rec.routes) && rec.routes.length) {
      const textOf = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : String(v?.name || ""));
      const speciesSet = new Set();
      const routeSet = new Set();
      const structured = [];
      const ref = rec.id ? `VMVT aprašas #${rec.id}` : "VMVT aprašas";

      for (const route of rec.routes) {
        const rName = normSpaces(textOf(route));
        if (rName) routeSet.add(rName);
        for (const sp of Array.isArray(route?.species) ? route.species : []) {
          const rawS = normSpaces(textOf(sp));
          const sName = /^galvijai$/i.test(rawS) ? "Galvijas" : rawS;
          if (sName) speciesSet.add(sName);
          for (const wp of Array.isArray(sp?.withdrawalPeriod) ? sp.withdrawalPeriod : []) {
            const prod = normSpaces(textOf(wp?.tissue));
            if (!rName || !sName || !prod) continue;
            const unitName = textOf(wp).toLowerCase();
            const unit = /^(valanda|valandos|valandų|val\.?|h)$/.test(unitName) ? "hours" : /^(para|paros|parų|diena|dienos|dienų|d\.?|days?)$/.test(unitName) ? "days" : null;
            const num = typeof wp?.num === "number" && Number.isFinite(wp.num) && wp.num >= 0 ? wp.num : null;
            const descr = normSpaces(typeof wp?.descr === "string" ? wp.descr : "");
            const prohibited = num === 999;
            const note = prohibited
              ? "Tikrinti: apraše pažymėtas draudimas (ne nulis!)"
              : descr
                ? "Sąlyginė išlauka: " + descr
                : !unit || num === null
                  ? "Nežinomas matavimo vienetas arba trukmė"
                  : "Siūloma iš VMVT aprašo – patikrink";
            structured.push({
              species: sName,
              route: rName,
              production: prod,
              duration: prohibited || descr || !unit || num === null ? null : num,
              unit: unit || "days",
              source: "manual",
              sourceReference: ref,
              registryNote: note
            });
          }
        }
      }

      if (structured.length || speciesSet.size || routeSet.size) {
        const cattleRows = structured.filter((r) => isCattleSpecies(r.species));
        const chosen = cattleRows.length ? cattleRows : structured;
        const summary = chosen
          .map((r) => `${r.species} / ${r.production}: ${r.duration === null ? "tikrinti" : r.duration + (r.unit === "hours" ? " val." : " paros")}`)
          .join("; ");
        return {
          id: String(rec.id || ""),
          name: String(rec.name || card.name || ""),
          code: String(rec.code || ""),
          species: [...speciesSet].join(", "),
          routes: [...routeSet].join(", "),
          withdrawalText: summary,
          _structuredDraft: chosen,
          _sourceLabel: "Duomenys iš priskirto VMVT aprašo kortelėje"
        };
      }
    }
    return null;
  }

  function buildCandidateQueries(name) {
    const raw = normSpaces(String(name || "").replace(/^[^a-ząčęėįšųūž0-9]+/gi, ""));
    if (raw.length < 2) return [];
    const queries = [];
    const push = (q) => {
      const cleaned = normSpaces(String(q || "").replace(/^[^a-ząčęėįšųūž0-9]+|[^a-ząčęėįšųūž0-9]+$/gi, ""));
      if (cleaned.length >= 2 && !queries.includes(cleaned)) queries.push(cleaned);
    };

    push(raw);

    const stripped = normSpaces(
      raw
        .replace(/\([^)]*\)/g, " ")
        .replace(/\b\d+(?:[.,]\d+)?\s*(?:ml|mg|g|kg|l|tv|iu|vnt|%|mg\/ml|g\/ml|tv\/ml)\b/gi, " ")
        .replace(/\b(?:inj\.?|susp\.?|tirp\.?|flak\.?|but\.?|n\d+)\b/gi, " ")
    );
    push(stripped);

    const words = stripped.split(/[\s,;/]+/).filter(Boolean);
    if (words.length >= 3) push(words.slice(0, 3).join(" "));
    if (words.length >= 2) push(words.slice(0, 2).join(" "));

    for (const w of words) {
      const low = w.toLowerCase().replace(/[^a-ząčęėįšųūž0-9-]/g, "");
      if (low.length >= 3 && !/^\d+$/.test(low) && !GENERIC_WORDS.has(low)) {
        push(w);
        if (w.includes("-")) {
          push(w.replace(/-/g, " "));
          const firstPart = w.split("-")[0];
          if (firstPart.length >= 3) push(firstPart);
        }
      }
    }

    const rawFirst = raw.split(/\s+/)[0];
    if (rawFirst && rawFirst.length >= 3) push(rawFirst);

    return queries;
  }

  function cleanSearchTermForVmvt(name) {
    const qs = buildCandidateQueries(name);
    // Pirmas svarus pavadinimo zodis arba trumpa fraze be doziu ir zvaigzduciu
    return qs.length >= 2 ? qs[1] : (qs[0] || normSpaces(name));
  }

  function buildVmvtUrl(card, matchedRow) {
    const id = matchedRow?.id || card?.preparationDescription?.record?.id || "";
    if (/^\d{6,15}$/.test(String(id))) {
      return { url: `${VMVT_BASE}/vaistas/${encodeURIComponent(id)}`, direct: true, searchTerm: cleanSearchTermForVmvt(card?.name || "") };
    }
    const term = cleanSearchTermForVmvt(card?.name || "");
    return {
      url: term ? `${VMVT_BASE}/?q=${encodeURIComponent(term)}` : `${VMVT_BASE}/`,
      direct: false,
      searchTerm: term
    };
  }

  function leafletRecordId(card, matchedRow) {
    const id = matchedRow?.id || card?.preparationDescription?.record?.id || "";
    if (/^\d{6,15}$/.test(String(id))) return String(id);
    const keyPart = (typeof root.medicineCardKey === "string" && root.medicineCardKey) || normSpaces(card?.name || "vaistas").toLowerCase();
    return "card:" + keyPart;
  }

  const LEAFLET_DOC = { id: "user-leaflet", name: "Preparato-lapelis.pdf", date: "" };

  async function getSavedLeaflet(recordId) {
    if (typeof root.prepDocumentGet !== "function" || typeof root.prepDocumentKey !== "function") return null;
    try {
      return await root.prepDocumentGet(root.prepDocumentKey({ id: recordId }, LEAFLET_DOC));
    } catch {
      return null;
    }
  }

  async function saveLeafletPdf(recordId, file) {
    if (typeof root.prepCacheDocument !== "function") return null;
    const entry = await root.prepCacheDocument({ id: recordId }, LEAFLET_DOC, file, "manual");
    // Issaugome tikraji failo pavadinima atidarymui
    if (entry && file.name && entry.originalName !== file.name && typeof root.prepDocumentPut === "function") {
      entry.originalName = file.name;
      await root.prepDocumentPut(entry);
    }
    return entry;
  }

  function bufferToBase64(buf) {
    if (typeof root.b64 === "function") return root.b64(buf);
    let s = "";
    const u = new Uint8Array(buf);
    for (let i = 0; i < u.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    }
    return root.btoa(s);
  }

  async function lookupLocalForCard(card) {
    if (!root.vetRegistryCatalog || typeof root.vetRegistryCatalog.lookup !== "function") {
      return { catalogLoaded: false, data: [], total: 0 };
    }
    const queries = buildCandidateQueries(card?.name || "");
    if (!queries.length) return { catalogLoaded: true, data: [], total: 0 };

    let loaded = false;
    for (const q of queries) {
      const res = await root.vetRegistryCatalog.lookup(q, 10);
      if (res === null) return { catalogLoaded: false, data: [], total: 0 };
      loaded = true;
      if (res.total > 0 && Array.isArray(res.data) && res.data.length) {
        return { catalogLoaded: true, data: res.data, total: res.total, matchedQuery: q };
      }
    }
    return { catalogLoaded: loaded, data: [], total: 0 };
  }

  let renderSeq = 0;
  let lastRenderedCard = null;
  let cattleOnlyPref = true;

  async function renderCatalogWithdrawalAssist(card) {
    lastRenderedCard = card || null;
    const doc = root.document;
    if (!doc) return;
    const box = doc.getElementById("med-card-catalog-assist");
    if (!box) return;
    const token = ++renderSeq;
    box.textContent = "";
    if (!card || !card.name) return;

    const cardRow = rowFromPreparationDescription(card);
    let localRes = { catalogLoaded: false, data: [], total: 0 };
    try {
      localRes = await lookupLocalForCard(card);
    } catch {
      localRes = { catalogLoaded: false, data: [], total: 0 };
    }
    if (token !== renderSeq) return;

    const matchedRow = cardRow || (localRes.data && localRes.data[0]) || null;
    const recId = leafletRecordId(card, matchedRow);
    const savedLeaflet = await getSavedLeaflet(recId);
    if (token !== renderSeq) return;

    const vmvt = buildVmvtUrl(card, matchedRow);

    const panel = doc.createElement("div");
    panel.style.cssText = "border:2px solid #2b6cb0;border-radius:8px;padding:12px;margin:8px 0 12px;background:var(--card-alt,#f0f7ff);font-size:.9rem;";

    const head = doc.createElement("div");
    const titleB = doc.createElement("b");
    titleB.textContent = "VMVT lapelis (PDF) ir automatinis išlaukų užpildymas";
    head.appendChild(titleB);
    panel.appendChild(head);

    const hint = doc.createElement("p");
    hint.className = "mut";
    hint.style.margin = "4px 0 10px";
    hint.textContent = vmvt.direct
      ? `1. Atidaryk „${card.name}“ tiesiai VMVT registre ir parsisiųsk PDF lapelį. 2. Įkelk tą PDF čia — programa jį išsaugos kortelėje (veiks be interneto) ir pati užpildys išlaukų lentelę.`
      : `1. Paspausk „Atidaryti VMVT registre“ (pavadinimas „${vmvt.searchTerm}“ bus nukopijuotas — įklijuok su Ctrl+V, jei reikės) ir parsisiųsk PDF lapelį. 2. Įkelk tą PDF čia — programa jį išsaugos kortelėje ir pati užpildys išlaukas.`;
    panel.appendChild(hint);

    // 2 pagrindiniai mygtukai vienoje eileje
    const btnRow = doc.createElement("div");
    btnRow.className = "row";
    btnRow.style.cssText = "gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;";

    const openVmvtBtn = doc.createElement("button");
    openVmvtBtn.type = "button";
    openVmvtBtn.className = "sec";
    openVmvtBtn.textContent = vmvt.direct ? "1. Atidaryti vaistą VMVT registre" : "1. Atidaryti VMVT registrą (kopijuoti pavadinimą)";
    openVmvtBtn.onclick = () => {
      if (vmvt.searchTerm && root.navigator?.clipboard?.writeText) {
        root.navigator.clipboard.writeText(vmvt.searchTerm).catch(() => {});
      }
      if (typeof root.open === "function") {
        root.open(vmvt.url, "_blank", "noopener,noreferrer");
      }
      setStatus(
        vmvt.direct
          ? "Atidaryta tiesioginė VMVT kortelė. Parsisiųsk PDF ir spausk „2. Įkelti parsisiųstą PDF“."
          : `Atidarytas VMVT registras, o „${vmvt.searchTerm}“ nukopijuotas (įklijuok su Ctrl+V). Parsisiųsk PDF ir spausk „2. Įkelti parsisiųstą PDF“.`,
        "#1e40af"
      );
    };
    btnRow.appendChild(openVmvtBtn);

    const fileInput = doc.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "application/pdf,.pdf,image/*";
    fileInput.hidden = true;
    fileInput.setAttribute("aria-label", "Įkelti parsisiųstą VMVT PDF lapelį arba nuotrauką");
    btnRow.appendChild(fileInput);

    const uploadBtn = doc.createElement("button");
    uploadBtn.type = "button";
    uploadBtn.textContent = "2. Įkelti parsisiųstą PDF (išsaugos ir užpildys išlaukas)";
    uploadBtn.onclick = () => fileInput.click();
    btnRow.appendChild(uploadBtn);

    const cattleLbl = doc.createElement("label");
    cattleLbl.style.cssText = "display:inline-flex;align-items:center;gap:5px;margin:0;font-weight:normal;cursor:pointer;";
    const cattleChk = doc.createElement("input");
    cattleChk.type = "checkbox";
    cattleChk.checked = cattleOnlyPref;
    cattleChk.onchange = () => { cattleOnlyPref = cattleChk.checked; };
    cattleLbl.appendChild(cattleChk);
    cattleLbl.appendChild(doc.createTextNode("Tik galvijams"));
    btnRow.appendChild(cattleLbl);

    panel.appendChild(btnRow);

    const statusLine = doc.createElement("div");
    statusLine.style.cssText = "margin:6px 0;font-size:.88rem;";
    panel.appendChild(statusLine);

    const savedPdfBox = doc.createElement("div");
    savedPdfBox.style.cssText = "margin:6px 0;";
    panel.appendChild(savedPdfBox);

    const setStatus = (text, color = "") => {
      statusLine.textContent = text;
      statusLine.style.color = color || "inherit";
      statusLine.style.fontWeight = color ? "600" : "normal";
    };

    const drawSavedLeaflet = (entry) => {
      savedPdfBox.textContent = "";
      if (!entry || !entry.blob) return;
      const bar = doc.createElement("div");
      bar.className = "row";
      bar.style.cssText = "gap:8px;align-items:center;flex-wrap:wrap;background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;";
      const info = doc.createElement("span");
      info.textContent = `Išsaugotas PDF lapelis: ${entry.originalName || entry.name || "lapelis.pdf"} (${(entry.storedAt || "").slice(0, 10)}, veikia be interneto)`;
      bar.appendChild(info);

      const openSaved = doc.createElement("button");
      openSaved.type = "button";
      openSaved.className = "sec";
      openSaved.style.cssText = "padding:4px 10px;font-size:.84rem;";
      openSaved.textContent = "Atidaryti išsaugotą PDF";
      openSaved.onclick = () => {
        const url = root.URL.createObjectURL(entry.blob);
        const a = doc.createElement("a");
        a.href = url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.click();
        setTimeout(() => root.URL.revokeObjectURL(url), 120000);
      };
      bar.appendChild(openSaved);
      savedPdfBox.appendChild(bar);
    };

    drawSavedLeaflet(savedLeaflet);

    fileInput.onchange = async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      uploadBtn.disabled = true;
      try {
        if (file.size > 20 * 1024 * 1024) throw new Error("Failas per didelis (maks. 20 MB).");
        const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
        let savedEntry = null;

        if (isPdf) {
          setStatus("Išsaugomas PDF lapelis kortelėje…");
          savedEntry = await saveLeafletPdf(recId, file);
          if (savedEntry) drawSavedLeaflet(savedEntry);
        }

        if (typeof root.callClaude !== "function") {
          setStatus(
            savedEntry
              ? "PDF lapelis išsaugotas kortelėje. Kad išlaukas nuskaitytų automatiškai, įvesk DI raktą skiltyje „Ūkiai ir nustatymai“."
              : "DI skaitytuvas nepasiekiamas.",
            "#975a16"
          );
          return;
        }

        setStatus(savedEntry ? "PDF išsaugotas. Skaitomos išlaukos iš lapelio…" : "Skaitomos išlaukos…");
        const buf = await file.arrayBuffer();
        const data64 = bufferToBase64(buf);
        const mediaType = isPdf ? "application/pdf" : (file.type && file.type.startsWith("image/") ? file.type : "image/jpeg");
        const block = isPdf
          ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: data64 } }
          : { type: "image", source: { type: "base64", media_type: mediaType, data: data64 } };
        const rawReply = await root.callClaude([block, { type: "text", text: `Vaistas: ${card.name}\n${AI_WITHDRAWAL_PROMPT}` }], 2000);
        const draft = parseAiWithdrawalJson(rawReply, { cattleOnly: cattleChk.checked });

        if (!draft.length) {
          setStatus(
            (savedEntry ? "PDF išsaugotas kortelėje, bet " : "") + "išlaukų šiame faile nepavyko atpažinti. Gali jas įvesti ranka žemiau.",
            "#975a16"
          );
          return;
        }

        if (typeof root.applyCatalogWithdrawalDraft === "function") {
          root.applyCatalogWithdrawalDraft(draft, isPdf ? "VMVT PDF lapelio" : "nuotraukos");
        }
        setStatus(
          `${savedEntry ? "PDF lapelis išsaugotas ir į" : "Į"} lentelę įkelta eilučių: ${draft.length}. Peržiūrėk skaičius žemiau ir paspausk „Išsaugoti preparato kortelę“.`,
          "#1b6e32"
        );
      } catch (err) {
        setStatus("Nepavyko: " + (err?.message || "klaida"), "#b91c1c");
      } finally {
        uploadBtn.disabled = false;
        fileInput.value = "";
      }
    };

    box.appendChild(panel);
  }

  if (root.document && typeof root.MutationObserver === "function") {
    const statusEl = root.document.getElementById("registry-catalog-status");
    if (statusEl) {
      const obs = new root.MutationObserver(() => {
        if (/įrašų/.test(statusEl.textContent || "") && lastRenderedCard) {
          renderCatalogWithdrawalAssist(lastRenderedCard);
        }
      });
      obs.observe(statusEl, { childList: true, characterData: true, subtree: true });
    }
  }

  root.vetCatalogWithdrawalAssist = Object.freeze({
    parseWithdrawalText,
    parseAiWithdrawalJson,
    buildCatalogWithdrawalDraft,
    buildUpdWithdrawalDraft,
    buildCandidateQueries,
    cleanSearchTermForVmvt,
    buildVmvtUrl,
    extractDirectUpdId,
    rowFromPreparationDescription,
    renderCatalogWithdrawalAssist
  });
})(globalThis);
