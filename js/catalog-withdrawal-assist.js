"use strict";
/* Pagalbinis vaisto islaukos lenteles uzpildymas is jau ikelto vietinio VMVT JSON katalogo.
   Niekada neissaugo automatiniai – uzpildo tik redaguojama juodrasti perziurai ir patvirtinimui.
   Nezinoma reiksme ir draudimas niekada nepaverciami nuliu. */
(function (root) {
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

  function parseWithdrawalText(text) {
    const src = normSpaces(text);
    if (!src) return [];
    const results = [];
    const seenProd = new Set();

    const addRule = (production, duration, unit, note = "") => {
      const k = production.toLowerCase();
      if (seenProd.has(k)) return;
      seenProd.add(k);
      results.push({ production, duration, unit, note });
    };

    // 1. Pieno draudimas / nenaudoti laktacijos metu -> NIEKADA ne 0!
    if (/pien\w*[^.;\n]{0,60}(?:draudžiam|negalim|nenaudot|neskirt)|(?:draudžiam|negalim|nenaudot|neskirt)[^.;\n]{0,60}(?:pien|melžiam|laktac)/i.test(src)) {
      addRule("Pienas", null, "days", "Tikrinti: apraše minimas draudimas pienui (ne nulis!)");
    }

    // 2. Pienas su skaiciumi (pvz. "pienui – 4 paros", "pienas: 96 val.", "pienui 0 parų")
    const milkNum = src.match(/pien\w*[^0-9.;\n]{0,35}(\d+(?:[.,]\d+)?)\s*(val(?:and\w*)?\.?|par(?:a|os|ų|\.)?|dien(?:a|os|ų|\.)?|d\.|h\b)/i);
    if (milkNum && !seenProd.has("pienas")) {
      const val = Number(milkNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Pienas", val, parseUnit(milkNum[2]), "Siūloma iš katalogo – patikrink");
      }
    } else if (/pien\w*[^0-9.;\n]{0,35}\d+\s*melžim/i.test(src) && !seenProd.has("pienas")) {
      addRule("Pienas", null, "hours", "Kataloge nurodyta melžimais – įrašyk tikslias valandas/paras");
    }

    // 3. Mesa / skerdiena / audiniai / subproduktai su skaiciumi
    const meatNum = src.match(/(?:mės\w*|skerdien\w*|audin\w*|subprodukt\w*)[^0-9.;\n]{0,45}(\d+(?:[.,]\d+)?)\s*(val(?:and\w*)?\.?|par(?:a|os|ų|\.)?|dien(?:a|os|ų|\.)?|d\.|h\b)/i);
    if (meatNum) {
      const val = Number(meatNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Mėsa", val, parseUnit(meatNum[2]), "Siūloma iš katalogo – patikrink");
      }
    }

    // 4. Kiausiniai
    const eggNum = src.match(/kiaušin\w*[^0-9.;\n]{0,35}(\d+(?:[.,]\d+)?)\s*(val(?:and\w*)?\.?|par(?:a|os|ų|\.)?|dien(?:a|os|ų|\.)?|d\.|h\b)/i);
    if (eggNum) {
      const val = Number(eggNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Kiaušiniai", val, parseUnit(eggNum[2]), "Siūloma iš katalogo – patikrink");
      }
    }

    // 5. Jei tekstas turi tik viena aisku skaiciu be produkcijos pavadinimo, paliekame nezinoma perziurai
    if (!results.length) {
      addRule("Mėsa", null, "days", "Nepavyko vienareikšmiškai atpažinti – įrašyk pagal tekstą viršuje");
    }

    return results;
  }

  function buildCatalogWithdrawalDraft(row) {
    if (!row || typeof row !== "object") return [];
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

  function cleanSearchQuery(name) {
    return normSpaces(String(name || "").replace(/\([^)]*\)/g, " ")).split(" ").slice(0, 3).join(" ");
  }

  async function lookupForCard(card) {
    if (!root.vetRegistryCatalog || typeof root.vetRegistryCatalog.lookup !== "function") return null;
    const raw = normSpaces(card?.name || "");
    if (raw.length < 2) return null;
    let res = await root.vetRegistryCatalog.lookup(raw, 10);
    if (!res) return null; // Katalogas dar neįkeltas
    if (res.total === 0) {
      const shorter = cleanSearchQuery(raw);
      if (shorter && shorter !== raw) {
        const res2 = await root.vetRegistryCatalog.lookup(shorter, 10);
        if (res2 && res2.total > 0) res = res2;
      }
    }
    if (res.total === 0) {
      const firstWord = raw.split(/\s+/)[0];
      if (firstWord && firstWord.length >= 3 && firstWord !== raw) {
        const res3 = await root.vetRegistryCatalog.lookup(firstWord, 10);
        if (res3 && res3.total > 0) res = res3;
      }
    }
    return res;
  }

  let renderSeq = 0;

  async function renderCatalogWithdrawalAssist(card) {
    const doc = root.document;
    if (!doc) return;
    const box = doc.getElementById("med-card-catalog-assist");
    if (!box) return;
    const token = ++renderSeq;
    box.textContent = "";
    if (!card || !card.name) return;

    let res;
    try {
      res = await lookupForCard(card);
    } catch {
      return;
    }
    if (token !== renderSeq) return;

    if (res === null) {
      const p = doc.createElement("p");
      p.className = "mut";
      p.style.fontSize = ".86rem";
      p.textContent = "Patarimas: įkelk oficialų VMVT JSON katalogą viršuje, kad galėtum automatiškai užpildyti išlaukų lentelę.";
      box.appendChild(p);
      return;
    }

    if (!res.data || !res.data.length) {
      const p = doc.createElement("p");
      p.className = "mut";
      p.style.fontSize = ".86rem";
      p.textContent = "Vietiniame VMVT kataloge automatinio atitikmens šiam pavadinimui nerasta (išlaukas gali įvesti ranka žemiau).";
      box.appendChild(p);
      return;
    }

    const panel = doc.createElement("div");
    panel.style.cssText = "border:1px solid var(--bd,#ccc);border-radius:8px;padding:10px 12px;margin:8px 0 12px;background:var(--card-alt,#f8faf8);font-size:.88rem;";

    const head = doc.createElement("div");
    head.innerHTML = "<b>Duomenys iš vietinio VMVT katalogo</b>";
    panel.appendChild(head);

    let selectedRow = res.data[0];
    const infoBox = doc.createElement("div");
    infoBox.style.margin = "6px 0";

    const drawSelected = () => {
      infoBox.textContent = "";
      const lines = [
        ["Pavadinimas / reg. Nr.", [selectedRow.name, selectedRow.code].filter(Boolean).join(" • ")],
        ["Gyvūnų rūšys", selectedRow.species || "nenurodyta"],
        ["Naudojimo būdas", selectedRow.routes || "nenurodyta"],
        ["Oficialus išlaukos tekstas", selectedRow.withdrawalText || "kataloge nenurodyta"]
      ];
      for (const [lbl, val] of lines) {
        const div = doc.createElement("div");
        div.style.margin = "2px 0";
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
        a.textContent = "Atidaryti oficialią VMVT kortelę";
        a.style.fontSize = ".84rem";
        infoBox.appendChild(a);
      }
    };

    if (res.data.length > 1) {
      const selWrap = doc.createElement("label");
      selWrap.style.cssText = "display:block;margin:6px 0;";
      const sp = doc.createElement("span");
      sp.textContent = "Rasta keli variantai kataloge – pasirink tikslų vaistą:";
      selWrap.appendChild(sp);
      const sel = doc.createElement("select");
      sel.style.width = "100%";
      res.data.forEach((r, idx) => {
        const opt = doc.createElement("option");
        opt.value = String(idx);
        opt.textContent = [r.name, r.form, r.code].filter(Boolean).join(" • ");
        sel.appendChild(opt);
      });
      sel.onchange = () => {
        selectedRow = res.data[Number(sel.value)] || res.data[0];
        drawSelected();
      };
      selWrap.appendChild(sel);
      panel.appendChild(selWrap);
    }

    drawSelected();
    panel.appendChild(infoBox);

    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "sec";
    btn.textContent = "Užpildyti išlaukų lentelę iš katalogo (peržiūrai)";
    btn.onclick = () => {
      if (typeof root.applyCatalogWithdrawalDraft === "function") {
        const draft = buildCatalogWithdrawalDraft(selectedRow);
        root.applyCatalogWithdrawalDraft(draft);
      }
    };
    panel.appendChild(btn);
    box.appendChild(panel);
  }

  root.vetCatalogWithdrawalAssist = Object.freeze({
    parseWithdrawalText,
    buildCatalogWithdrawalDraft,
    renderCatalogWithdrawalAssist
  });
})(globalThis);
