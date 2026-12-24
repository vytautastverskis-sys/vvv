"use strict";
/* Pagalbinis vaisto islaukos lenteles uzpildymas is oficialios Europos Sajungos
   veterinariniu vaistu duomenu bazes (EMA UPD – medicines.health.europa.eu),
   su atsarginiu vietiniu VMVT JSON katalogu ir korteleje priskirtu aprasu.
   Niekada neissaugo automatiskai – uzpildo tik redaguojama juodrasti perziurai ir patvirtinimui.
   Nezinoma reiksme ir draudimas niekada nepaverciami nuliu. */
(function (root) {
  const UPD_URL_PREFIX = "https://medicines.health.europa.eu/veterinary/lt/";
  const GENERIC_WORDS = new Set([
    "vet", "vaist", "vaistas", "vaistai", "inj", "injekc", "injekcinis", "injekcine",
    "susp", "suspensija", "tirp", "tirpalas", "flak", "but", "ml", "mg", "kg", "la", "rtu", "vetvaistas"
  ]);
  const updCardCache = new Map();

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
    if (/^(val|h\b)/.test(u)) return "hours";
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
        note: "Kataloge išlaukos tekstas tuščias – paimk iš oficialios ES UPD bazės viršuje"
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
        addRule("Pienas", val, parseUnit(milkNum[2]), "Siūloma iš katalogo – patikrink");
      }
    } else if (/pien\p{L}*[^0-9.;\n]{0,40}\d+\s*melžim/iu.test(src) && !seenProd.has("pienas")) {
      addRule("Pienas", null, "hours", "Kataloge nurodyta melžimais – įrašyk tikslias valandas/paras");
    }

    const meatNum = src.match(new RegExp("(?:mės\\p{L}*|skerdien\\p{L}*|audin\\p{L}*|subprodukt\\p{L}*)[^0-9.;\\n]{0,50}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (meatNum) {
      const val = Number(meatNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Mėsa", val, parseUnit(meatNum[2]), "Siūloma iš katalogo – patikrink");
      }
    }

    const eggNum = src.match(new RegExp("kiaušin\\p{L}*[^0-9.;\\n]{0,40}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (eggNum) {
      const val = Number(eggNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Kiaušiniai", val, parseUnit(eggNum[2]), "Siūloma iš katalogo – patikrink");
      }
    }

    if (!results.length) {
      addRule("Mėsa", null, "days", "Nepavyko vienareikšmiškai atpažinti – paimk iš oficialios ES UPD bazės");
    }

    return results;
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
    const raw = normSpaces(name);
    if (raw.length < 2) return [];
    const queries = [];
    const push = (q) => {
      const cleaned = normSpaces(q);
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

  async function invokeRegistry(body) {
    if (typeof root.prepOpenInvoke === "function") return root.prepOpenInvoke(body);
    if (!root.vetSupabase) throw new Error("Pirmiausia prisijunk prie Supabase (viršuje)");
    const { data, error } = await root.vetSupabase.functions.invoke("vmvt-open-registry", { body });
    if (error) throw new Error(error.message || "Debesies užklausos klaida");
    return data;
  }

  function friendlyUpdError(err) {
    if (err?.prepDiagnostic) return err.prepDiagnostic;
    const m = String(err?.message || "");
    if (/Sign in required|401|prisijunk/i.test(m)) return "pirmiausia prisijunk prie debesies paskyros (viršuje).";
    if (/429|rate limit|palaukti/i.test(m)) return "ES vaistų bazė paprašė trumpai palaukti – paspausk dar kartą po 10 sek.";
    if (/404|not found|nerasta/i.test(m)) return "šio ID kortelė ES UPD bazėje nerasta.";
    return m || "nepavyko susisiekti su oficialia ES baze.";
  }

  async function searchOnlineCandidates(queries) {
    for (const q of queries) {
      if (!q || q.length < 2) continue;
      const res = await invokeRegistry({ type: "search", q, page: 1 });
      if (res && Array.isArray(res.data) && res.data.length) {
        return res.data.map((r) => ({
          id: String(r.id || ""),
          name: String(r.name || ""),
          code: String(r.code || ""),
          status: String(r.status || ""),
          holder: String(r.holder || "")
        })).filter((r) => /^\d{6,15}$/.test(r.id));
      }
    }
    return [];
  }

  async function fetchUpdCardById(id, forceRefresh = false) {
    const cleanId = String(id || "").trim();
    if (!/^\d{6,15}$/.test(cleanId)) throw new Error("Netinkamas ES UPD vaisto ID");
    if (!forceRefresh && updCardCache.has(cleanId)) return updCardCache.get(cleanId);
    const data = await invokeRegistry({ type: "upd-card", id: cleanId, forceRefresh });
    if (!data || !Array.isArray(data.withdrawals)) throw new Error("ES UPD bazė negrąžino išlaukų duomenų");
    updCardCache.set(cleanId, data);
    return data;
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

    const initialRows = [];
    const seenIds = new Set();
    if (cardRow) {
      initialRows.push(cardRow);
      if (cardRow.id) seenIds.add(cardRow.id);
    }
    for (const r of localRes.data || []) {
      if (r.id && seenIds.has(r.id)) continue;
      if (r.id) seenIds.add(r.id);
      initialRows.push(r);
    }

    const panel = doc.createElement("div");
    panel.style.cssText = "border:2px solid #2b6cb0;border-radius:8px;padding:10px 12px;margin:8px 0 12px;background:var(--card-alt,#f0f7ff);font-size:.9rem;";

    const head = doc.createElement("div");
    const headB = doc.createElement("b");
    headB.textContent = "Oficialios išlaukos iš Europos Sąjungos vaistų bazės (EMA UPD)";
    head.appendChild(headB);
    panel.appendChild(head);

    const candidateBox = doc.createElement("div");
    candidateBox.style.margin = "6px 0";
    panel.appendChild(candidateBox);

    const controlsRow = doc.createElement("div");
    controlsRow.className = "row";
    controlsRow.style.cssText = "gap:10px;margin:8px 0;flex-wrap:wrap;align-items:center;";

    const fetchBtn = doc.createElement("button");
    fetchBtn.type = "button";
    fetchBtn.textContent = "Paimti ir užpildyti išlaukas iš oficialios ES bazės";
    controlsRow.appendChild(fetchBtn);

    const cattleLbl = doc.createElement("label");
    cattleLbl.style.cssText = "display:inline-flex;align-items:center;gap:5px;margin:0;font-weight:normal;cursor:pointer;";
    const cattleChk = doc.createElement("input");
    cattleChk.type = "checkbox";
    cattleChk.checked = cattleOnlyPref;
    cattleLbl.appendChild(cattleChk);
    cattleLbl.appendChild(doc.createTextNode("Tik galvijams (rekomenduojama)"));
    controlsRow.appendChild(cattleLbl);

    panel.appendChild(controlsRow);

    const statusLine = doc.createElement("div");
    statusLine.style.cssText = "margin:6px 0;font-size:.88rem;";
    panel.appendChild(statusLine);

    const updDetailsBox = doc.createElement("div");
    updDetailsBox.style.margin = "6px 0";
    panel.appendChild(updDetailsBox);

    let matchRows = initialRows.slice();
    let selectedRow = matchRows[0] || null;
    let activeUpdCard = selectedRow?.id && updCardCache.has(selectedRow.id) ? updCardCache.get(selectedRow.id) : null;

    const setStatus = (text, color = "") => {
      statusLine.textContent = text;
      statusLine.style.color = color || "inherit";
      statusLine.style.fontWeight = color ? "600" : "normal";
    };

    const renderUpdSummary = (updCard) => {
      updDetailsBox.textContent = "";
      if (!updCard) return;

      const wrap = doc.createElement("div");
      wrap.style.cssText = "background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin-top:6px;";

      const metaParts = [updCard.name, updCard.code, updCard.form, updCard.atcvet ? "ATCvet: " + updCard.atcvet : ""].filter(Boolean);
      if (metaParts.length) {
        const mDiv = doc.createElement("div");
        const b = doc.createElement("b");
        b.textContent = metaParts.join(" • ");
        mDiv.appendChild(b);
        wrap.appendChild(mDiv);
      }

      if (!updCard.withdrawals.length) {
        const emptyP = doc.createElement("p");
        emptyP.style.margin = "6px 0 4px";
        emptyP.textContent = "Šioje ES UPD kortelėje maistinių gyvūnų išlaukų lentelės nėra"
          + (Array.isArray(updCard.speciesList) && updCard.speciesList.length ? ` (paskirties gyvūnai: ${updCard.speciesList.join(", ")})` : "")
          + ".";
        wrap.appendChild(emptyP);
      } else {
        const ul = doc.createElement("ul");
        ul.style.cssText = "margin:6px 0 6px 18px;padding:0;";
        for (const w of updCard.withdrawals) {
          const li = doc.createElement("li");
          li.style.margin = "2px 0";
          const valText = w.status === "prohibited"
            ? "DRAUDŽIAMA / netaikoma maistiniams (ne 0!)"
            : w.duration === null
              ? "nežinoma – tikrinti kortelėje"
              : `${w.duration} ${w.unit === "hours" ? "val." : "paros"}`;
          const b = doc.createElement("b");
          b.textContent = `${w.species} • ${w.route} • ${w.production}: `;
          li.appendChild(b);
          li.appendChild(doc.createTextNode(valText + (w.note && w.note !== "ES UPD oficiali reikšmė" ? ` (${w.note})` : "")));
          ul.appendChild(li);
        }
        wrap.appendChild(ul);
      }

      if (updCard.source || updCard.id) {
        const link = doc.createElement("a");
        link.href = updCard.source || (UPD_URL_PREFIX + encodeURIComponent(updCard.id));
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Atidaryti oficialią ES UPD kortelę";
        link.style.fontSize = ".85rem";
        wrap.appendChild(link);
      }

      updDetailsBox.appendChild(wrap);
    };

    const renderCandidatePicker = () => {
      candidateBox.textContent = "";
      if (!matchRows.length) {
        const p = doc.createElement("div");
        p.className = "mut";
        p.textContent = `Spaudžiant mygtuką žemiau, programa automatiškai suras „${card.name}“ ir paims oficialias išlaukas iš ES bazės.`;
        candidateBox.appendChild(p);
        return;
      }

      if (matchRows.length > 1) {
        const selWrap = doc.createElement("label");
        selWrap.style.cssText = "display:block;margin:4px 0;";
        const sp = doc.createElement("span");
        sp.textContent = "Rasta keli variantai – pasirink tikslų vaistą:";
        selWrap.appendChild(sp);
        const sel = doc.createElement("select");
        sel.style.width = "100%";
        matchRows.forEach((r, idx) => {
          const opt = doc.createElement("option");
          opt.value = String(idx);
          opt.textContent = [r.name, r.form, r.code].filter(Boolean).join(" • ");
          if (selectedRow && r.id === selectedRow.id) opt.selected = true;
          sel.appendChild(opt);
        });
        sel.onchange = () => {
          selectedRow = matchRows[Number(sel.value)] || matchRows[0];
          activeUpdCard = selectedRow?.id && updCardCache.has(selectedRow.id) ? updCardCache.get(selectedRow.id) : null;
          renderUpdSummary(activeUpdCard);
          setStatus("");
        };
        selWrap.appendChild(sel);
        candidateBox.appendChild(selWrap);
      } else if (selectedRow) {
        const div = doc.createElement("div");
        const b = doc.createElement("b");
        b.textContent = "Atpažintas vaistas: ";
        div.appendChild(b);
        div.appendChild(doc.createTextNode([selectedRow.name, selectedRow.code, selectedRow.form].filter(Boolean).join(" • ")));
        candidateBox.appendChild(div);
      }
    };

    const applyUpdToTable = (updCard) => {
      if (!updCard || typeof root.applyCatalogWithdrawalDraft !== "function") return;
      const draft = buildUpdWithdrawalDraft(updCard, { cattleOnly: cattleChk.checked });
      if (!draft.length) {
        setStatus("Šiam vaistui ES UPD kortelėje maistinių gyvūnų išlaukų nėra.", "#975a16");
        return;
      }
      root.applyCatalogWithdrawalDraft(draft, "oficialios ES UPD bazės");
      const usedCattleFilter = cattleChk.checked && updCard.withdrawals.some((w) => isCattleSpecies(w.species)) && updCard.withdrawals.some((w) => !isCattleSpecies(w.species));
      setStatus(
        `Į išlaukų lentelę žemiau įkelta eilučių: ${draft.length}${usedCattleFilter ? " (tik galvijams)" : ""}. Peržiūrėk ir paspausk „Išsaugoti preparato kortelę“.`,
        "#1b6e32"
      );
    };

    cattleChk.onchange = () => {
      cattleOnlyPref = cattleChk.checked;
      if (activeUpdCard && activeUpdCard.withdrawals.length) {
        applyUpdToTable(activeUpdCard);
      }
    };

    const runFetchFromUpd = async (explicitId = "") => {
      fetchBtn.disabled = true;
      try {
        let targetId = explicitId || selectedRow?.id || "";
        if (!targetId) {
          setStatus("Ieškoma vaisto oficialioje bazėje…");
          const candidates = await searchOnlineCandidates(buildCandidateQueries(card.name));
          if (!candidates.length) {
            setStatus(`Pagal „${card.name}“ automatiškai nerasta. Įrašyk trumpą vaisto pavadinimą arba ID paieškos laukelyje žemiau.`, "#975a16");
            return;
          }
          matchRows = candidates;
          selectedRow = candidates[0];
          renderCandidatePicker();
          targetId = selectedRow.id;
        }

        setStatus("Paimama oficiali išlaukų lentelė iš ES UPD bazės…");
        const updCard = await fetchUpdCardById(targetId);
        activeUpdCard = updCard;
        renderUpdSummary(updCard);
        applyUpdToTable(updCard);
      } catch (err) {
        setStatus("Nepavyko paimti iš ES bazės: " + friendlyUpdError(err), "#b91c1c");
      } finally {
        fetchBtn.disabled = false;
      }
    };

    fetchBtn.onclick = () => runFetchFromUpd();

    renderCandidatePicker();
    if (activeUpdCard) renderUpdSummary(activeUpdCard);

    // Atsarginis mygtukas, jei be interneto naudojamas jau priskirtas aprasas arba pilnas vietinis JSON tekstas
    if (selectedRow && (selectedRow._structuredDraft || normSpaces(selectedRow.withdrawalText))) {
      const localBtn = doc.createElement("button");
      localBtn.type = "button";
      localBtn.className = "sec";
      localBtn.style.cssText = "font-size:.82rem;padding:4px 8px;";
      localBtn.textContent = "Be interneto: pildyti iš vietinio aprašo";
      localBtn.onclick = () => {
        if (typeof root.applyCatalogWithdrawalDraft === "function") {
          const draft = buildCatalogWithdrawalDraft(selectedRow);
          root.applyCatalogWithdrawalDraft(draft, "vietinio katalogo");
        }
      };
      controlsRow.appendChild(localBtn);
    }

    // Tiesiogine paieska pagal pavadinima, reg. Nr. arba ES UPD nuoroda / ID
    const searchRow = doc.createElement("div");
    searchRow.className = "row";
    searchRow.style.cssText = "margin-top:8px;padding-top:8px;border-top:1px solid var(--bd,#ccd);gap:6px;align-items:center;flex-wrap:wrap;";
    const input = doc.createElement("input");
    input.type = "search";
    input.placeholder = "Kitas pavadinimas, reg. Nr. arba ES UPD ID…";
    input.style.cssText = "flex:1;min-width:210px;";
    const sBtn = doc.createElement("button");
    sBtn.type = "button";
    sBtn.className = "sec";
    sBtn.textContent = "Rasti kitą vaistą";

    const runManualLookup = async () => {
      const q = normSpaces(input.value);
      if (q.length < 2) {
        setStatus("Įrašyk bent 2 raides arba ES UPD vaisto ID.", "#975a16");
        return;
      }
      const directId = extractDirectUpdId(q);
      if (directId) {
        await runFetchFromUpd(directId);
        return;
      }
      sBtn.disabled = true;
      setStatus(`Ieškoma „${q}“…`);
      try {
        let foundRows = [];
        if (root.vetRegistryCatalog && typeof root.vetRegistryCatalog.lookup === "function") {
          const loc = await root.vetRegistryCatalog.lookup(q, 15);
          if (loc && Array.isArray(loc.data) && loc.data.length) foundRows = loc.data;
        }
        if (!foundRows.length) {
          foundRows = await searchOnlineCandidates([q]);
        }
        if (!foundRows.length) {
          setStatus(`Pagal „${q}“ vaisto nerasta.`, "#975a16");
          return;
        }
        matchRows = foundRows;
        selectedRow = foundRows[0];
        activeUpdCard = selectedRow?.id && updCardCache.has(selectedRow.id) ? updCardCache.get(selectedRow.id) : null;
        renderCandidatePicker();
        renderUpdSummary(activeUpdCard);
        setStatus(`Rasta variantų: ${foundRows.length}. Paspausk „Paimti ir užpildyti išlaukas iš oficialios ES bazės“.`, "#1b6e32");
      } catch (err) {
        setStatus("Paieška nepavyko: " + friendlyUpdError(err), "#b91c1c");
      } finally {
        sBtn.disabled = false;
      }
    };

    sBtn.onclick = runManualLookup;
    input.onkeydown = (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        runManualLookup();
      }
    };
    searchRow.appendChild(input);
    searchRow.appendChild(sBtn);
    panel.appendChild(searchRow);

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
    buildCatalogWithdrawalDraft,
    buildUpdWithdrawalDraft,
    buildCandidateQueries,
    extractDirectUpdId,
    rowFromPreparationDescription,
    renderCatalogWithdrawalAssist
  });
})(globalThis);
