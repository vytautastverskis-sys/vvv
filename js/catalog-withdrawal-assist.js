"use strict";
/* Pagalbinis vaisto islaukos lenteles uzpildymas is jau ikelto vietinio VMVT JSON katalogo
   arba korteleje priskirto VMVT apraso.
   Niekada neissaugo automatiskai – uzpildo tik redaguojama juodrasti perziurai ir patvirtinimui.
   Nezinoma reiksme ir draudimas niekada nepaverciami nuliu. */
(function (root) {
  const OPEN_JSON_URL = "https://get.data.gov.lt/datasets/gov/vmvt/medikamentai/Medikamentas/:format/json";
  const GENERIC_WORDS = new Set(["vet", "vaist", "vaistas", "vaistai", "inj", "injekc", "susp", "tirp", "tirpalas", "flak", "but", "ml", "mg", "kg", "la", "rtu", "vetvaistas"]);

  function normSpaces(s) {
    return String(s || "").replace(/\s+/g, " ").trim();
  }

  function splitList(text) {
    return String(text || "")
      .split(/[;,\n/]+/)
      .map((x) => normSpaces(x))
      .filter(Boolean);
  }

  function pickPrimarySpecies(speciesText) {
    const items = splitList(speciesText);
    if (!items.length) return ["Galvijas"];
    // Jei yra galvijai, rodome juos pirmus (pagrindinis Vytauto darbo profilis).
    const cattle = items.find((s) => /galvij|karv|verš|buli/i.test(s));
    if (cattle) {
      return [cattle, ...items.filter((s) => s !== cattle)].slice(0, 3);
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
        note: "Kataloge išlaukos tekstas tuščias – įrašyk tikslias paras pagal VMVT kortelę"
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

    // 1. Pieno draudimas / nenaudoti laktacijos metu -> NIEKADA ne 0!
    if (/pien\p{L}*[^.;\n]{0,80}(?:draudžiam|negalim|nenaudot|neskirt|netaik)|(?:draudžiam|negalim|nenaudot|neskirt|netaik)[^.;\n]{0,80}(?:pien|melžiam|laktac)/iu.test(src)) {
      addRule("Pienas", null, "days", "Tikrinti: apraše minimas draudimas pienui (ne nulis!)");
    }

    // 2. Pienas su skaiciumi (pvz. "pienui – 4 paros", "pienas: 96 val.", "pienui 0 parų")
    const milkNum = src.match(new RegExp("pien\\p{L}*[^0-9.;\\n]{0,40}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (milkNum && !seenProd.has("pienas")) {
      const val = Number(milkNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Pienas", val, parseUnit(milkNum[2]), "Siūloma iš katalogo – patikrink");
      }
    } else if (/pien\p{L}*[^0-9.;\n]{0,40}\d+\s*melžim/iu.test(src) && !seenProd.has("pienas")) {
      addRule("Pienas", null, "hours", "Kataloge nurodyta melžimais – įrašyk tikslias valandas/paras");
    }

    // 3. Mesa / skerdiena / audiniai / subproduktai su skaiciumi
    const meatNum = src.match(new RegExp("(?:mės\\p{L}*|skerdien\\p{L}*|audin\\p{L}*|subprodukt\\p{L}*)[^0-9.;\\n]{0,50}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (meatNum) {
      const val = Number(meatNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Mėsa", val, parseUnit(meatNum[2]), "Siūloma iš katalogo – patikrink");
      }
    }

    // 4. Kiausiniai
    const eggNum = src.match(new RegExp("kiaušin\\p{L}*[^0-9.;\\n]{0,40}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (eggNum) {
      const val = Number(eggNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Kiaušiniai", val, parseUnit(eggNum[2]), "Siūloma iš katalogo – patikrink");
      }
    }

    // 5. Jei tekstas neaiskus, paliekame nezinoma (null) perziurai – NIEKADA ne 0!
    if (!results.length) {
      addRule("Mėsa", null, "days", "Nepavyko vienareikšmiškai atpažinti – įrašyk pagal tekstą viršuje");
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
        _sourceLabel: "Duomenys iš priskirto VMVT aprašo kortelėje"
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
          const sName = normSpaces(textOf(sp));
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
        const cattleRows = structured.filter((r) => /galvij|karv|verš|buli/i.test(r.species));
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

    // Pasaliname skliaustus, dozes ir turius (pvz. "100 ml", "20 mg/ml", "10%", "inj.")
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

    // Pirmas prasmingas zodis (praleidziant bendrinius zodelius ir skaicius)
    for (const w of words) {
      const low = w.toLowerCase().replace(/[^a-ząčęėįšųūž0-9-]/g, "");
      if (low.length >= 3 && !/^\d+$/.test(low) && !GENERIC_WORDS.has(low)) {
        push(w);
        if (w.includes("-")) {
          const noHyphen = w.replace(/-/g, " ");
          push(noHyphen);
          const firstPart = w.split("-")[0];
          if (firstPart.length >= 3) push(firstPart);
        }
      }
    }

    // Jei vis dar nepavyko – bandom pirma zodi is originalo
    const rawFirst = raw.split(/\s+/)[0];
    if (rawFirst && rawFirst.length >= 3) push(rawFirst);

    return queries;
  }

  async function lookupForCard(card) {
    if (!root.vetRegistryCatalog || typeof root.vetRegistryCatalog.lookup !== "function") {
      return { catalogLoaded: false, data: [], total: 0 };
    }
    const queries = buildCandidateQueries(card?.name || "");
    if (!queries.length) return { catalogLoaded: true, data: [], total: 0 };

    let loaded = false;
    for (const q of queries) {
      const res = await root.vetRegistryCatalog.lookup(q, 10);
      if (res === null) {
        return { catalogLoaded: false, data: [], total: 0 };
      }
      loaded = true;
      if (res.total > 0 && Array.isArray(res.data) && res.data.length) {
        return { catalogLoaded: true, data: res.data, total: res.total, matchedQuery: q };
      }
    }
    return { catalogLoaded: loaded, data: [], total: 0 };
  }

  let renderSeq = 0;
  let lastRenderedCard = null;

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
    let res = { catalogLoaded: false, data: [], total: 0 };
    try {
      res = await lookupForCard(card);
    } catch {
      res = { catalogLoaded: false, data: [], total: 0 };
    }
    if (token !== renderSeq) return;

    const rows = [];
    const seenIds = new Set();
    if (cardRow) {
      rows.push(cardRow);
      if (cardRow.id) seenIds.add(cardRow.id);
    }
    for (const r of res.data || []) {
      if (r.id && seenIds.has(r.id)) continue;
      if (r.id) seenIds.add(r.id);
      rows.push(r);
    }

    const panel = doc.createElement("div");
    panel.style.cssText = "border:2px solid #2b6cb0;border-radius:8px;padding:10px 12px;margin:8px 0 12px;background:var(--card-alt,#f0f7ff);font-size:.9rem;";

    // 1 atvejis: nei priskirto apraso, nei ikelto JSON katalogo
    if (!rows.length && !res.catalogLoaded) {
      const title = doc.createElement("div");
      const strong = doc.createElement("b");
      strong.textContent = "Automatinis išlaukų užpildymas iš VMVT katalogo";
      title.appendChild(strong);
      panel.appendChild(title);

      const desc = doc.createElement("p");
      desc.style.margin = "6px 0";
      desc.textContent = "Šioje naršyklėje oficialus VMVT JSON katalogas dar neįkeltas (atsarginė kopija Nustatymuose katalogo neįkelia). Norėdamas užpildyti išlaukas iš katalogo:";
      panel.appendChild(desc);

      const actions = doc.createElement("div");
      actions.className = "row";
      actions.style.cssText = "gap:8px;margin-top:6px;flex-wrap:wrap;align-items:center;";

      const dlLink = doc.createElement("a");
      dlLink.href = OPEN_JSON_URL;
      dlLink.target = "_blank";
      dlLink.rel = "noopener noreferrer";
      dlLink.textContent = "1. Atsisiųsti oficialų VMVT JSON";
      actions.appendChild(dlLink);

      const uploadBtn = doc.createElement("button");
      uploadBtn.type = "button";
      uploadBtn.className = "sec";
      uploadBtn.textContent = "2. Įkelti VMVT JSON katalogą (.json)";
      uploadBtn.onclick = () => {
        const fileInput = doc.getElementById("registry-catalog-file");
        const details = doc.getElementById("registry-catalog-details");
        if (details) details.open = true;
        if (fileInput) fileInput.click();
      };
      actions.appendChild(uploadBtn);

      panel.appendChild(actions);
      box.appendChild(panel);
      return;
    }

    const head = doc.createElement("div");
    const headB = doc.createElement("b");
    headB.textContent = rows.length
      ? (rows[0]._sourceLabel || "Duomenys iš vietinio VMVT katalogo")
      : "Vietinis VMVT katalogas – paieška šiam vaistui";
    head.appendChild(headB);
    panel.appendChild(head);

    const contentArea = doc.createElement("div");
    panel.appendChild(contentArea);

    const drawMatchArea = (matchRows) => {
      contentArea.textContent = "";
      if (!matchRows.length) {
        const p = doc.createElement("p");
        p.className = "mut";
        p.style.margin = "6px 0";
        p.textContent = `Automatiškai pagal „${card.name}“ kataloge nerasta. Įrašyk kelias vaisto pavadinimo raides žemiau arba įvesk išlaukas ranka.`;
        contentArea.appendChild(p);
        return;
      }

      let selectedRow = matchRows[0];
      const infoBox = doc.createElement("div");
      infoBox.style.margin = "6px 0";

      const drawSelected = () => {
        infoBox.textContent = "";
        const hasWithdrawal = Boolean(normSpaces(selectedRow.withdrawalText));
        const lines = [
          ["Pavadinimas / reg. Nr.", [selectedRow.name, selectedRow.code].filter(Boolean).join(" • ")],
          ["Gyvūnų rūšys", selectedRow.species || "nenurodyta"],
          ["Naudojimo būdas", selectedRow.routes || "nenurodyta"],
          ["Oficialus išlaukos tekstas", hasWithdrawal ? selectedRow.withdrawalText : "atvirų duomenų kataloge nenurodyta (pažiūrėk VMVT kortelėje žemiau)"]
        ];
        for (const [lbl, val] of lines) {
          const div = doc.createElement("div");
          div.style.margin = "3px 0";
          const b = doc.createElement("b");
          b.textContent = lbl + ": ";
          div.appendChild(b);
          div.appendChild(doc.createTextNode(val));
          infoBox.appendChild(div);
        }
        if (selectedRow.id) {
          const a = doc.createElement("a");
          a.href = "https://vetvaistai.vmvt.lt/vaistas/" + encodeURIComponent(selectedRow.id);
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          a.textContent = "Atidaryti oficialią VMVT kortelę (su pilnais PDF)";
          a.style.cssText = "display:inline-block;margin-top:4px;font-weight:600;";
          infoBox.appendChild(a);
        }
      };

      if (matchRows.length > 1) {
        const selWrap = doc.createElement("label");
        selWrap.style.cssText = "display:block;margin:6px 0;";
        const sp = doc.createElement("span");
        sp.textContent = "Rasta keli variantai – pasirink tikslų vaistą:";
        selWrap.appendChild(sp);
        const sel = doc.createElement("select");
        sel.style.width = "100%";
        matchRows.forEach((r, idx) => {
          const opt = doc.createElement("option");
          opt.value = String(idx);
          opt.textContent = [r.name, r.form, r.code].filter(Boolean).join(" • ");
          sel.appendChild(opt);
        });
        sel.onchange = () => {
          selectedRow = matchRows[Number(sel.value)] || matchRows[0];
          drawSelected();
        };
        selWrap.appendChild(sel);
        contentArea.appendChild(selWrap);
      }

      drawSelected();
      contentArea.appendChild(infoBox);

      const btn = doc.createElement("button");
      btn.type = "button";
      btn.textContent = "Užpildyti išlaukų lentelę iš katalogo (peržiūrai)";
      btn.style.marginTop = "4px";
      btn.onclick = () => {
        if (typeof root.applyCatalogWithdrawalDraft === "function") {
          const draft = buildCatalogWithdrawalDraft(selectedRow);
          root.applyCatalogWithdrawalDraft(draft);
        }
      };
      contentArea.appendChild(btn);
    };

    drawMatchArea(rows);

    // Tiesiogine paieska kataloge cia pat, jei automatiskai nerado arba reikia kito varianto
    if (res.catalogLoaded && root.vetRegistryCatalog && typeof root.vetRegistryCatalog.lookup === "function") {
      const searchRow = doc.createElement("div");
      searchRow.className = "row";
      searchRow.style.cssText = "margin-top:10px;padding-top:8px;border-top:1px solid var(--bd,#ccd);gap:6px;align-items:center;";
      const input = doc.createElement("input");
      input.type = "search";
      input.placeholder = "Nerado? Įrašyk 3–5 vaisto pavadinimo raides…";
      input.style.flex = "1";
      const sBtn = doc.createElement("button");
      sBtn.type = "button";
      sBtn.className = "sec";
      sBtn.textContent = "Ieškoti kataloge";
      const sMsg = doc.createElement("span");
      sMsg.className = "mut";
      sMsg.style.fontSize = ".84rem";

      const runManualSearch = async () => {
        const q = normSpaces(input.value);
        sMsg.textContent = "";
        if (q.length < 2) {
          sMsg.textContent = "Įrašyk bent 2 raides.";
          return;
        }
        try {
          const found = await root.vetRegistryCatalog.lookup(q, 15);
          if (found && found.data && found.data.length) {
            drawMatchArea(found.data);
            sMsg.textContent = `Rasta: ${found.total}`;
          } else {
            sMsg.textContent = `Pagal „${q}“ kataloge nerasta.`;
          }
        } catch {
          sMsg.textContent = "Paieškos klaida.";
        }
      };
      sBtn.onclick = runManualSearch;
      input.onkeydown = (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          runManualSearch();
        }
      };
      searchRow.appendChild(input);
      searchRow.appendChild(sBtn);
      searchRow.appendChild(sMsg);
      panel.appendChild(searchRow);
    }

    box.appendChild(panel);
  }

  // Automatinis atnaujinimas, kai vartotojas ka tik ikele JSON kataloga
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
    buildCandidateQueries,
    rowFromPreparationDescription,
    renderCatalogWithdrawalAssist
  });
})(globalThis);
