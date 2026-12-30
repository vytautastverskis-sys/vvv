"use strict";
/* Pagalbinis vaisto korteles uzpildymas ir PDF lapelio issaugojimas:
   1) "Atidaryti VMVT registre" – atidaro tiesiai vaisto kortele arba VMVT paieska su nukopijuotu svariu pavadinimu.
   2) "Ikelti parsisiusta PDF" – issaugo PDF vietineje IndexedDB saugykloje (veikia be interneto) ir PIRMIAUSIA
      nemokamai nuskaito teksta vietoje (prepExtractPdf).
   3) Atskiras pasirenkamas mygtukas "Uzpildyti visa kortele su DI" – naudoja nemokama Gemini rakta (jei ivestas),
      kitu atveju Claude, ir vienu kartu istraukia visa 3 lygiu kortele + islaukas.
   4) Kitos pakuotes (taruotes) priskyrimas – jei jau uzpildyta kita to paties vaisto pakuote, siulo priskirti vienu
      paspaudimu (parodant stipruma, kad nesupainioti skirtingu koncentraciju).
   Niekada neissaugo i kortele automatiskai – gydytojas visada perziuri ir patvirtina mygtuku "Issaugoti preparato kortele".
   Nezinoma reiksme ir draudimas niekada nepaverciami nuliu. */
(function (root) {
  const VMVT_BASE = "https://vetvaistai.vmvt.lt";
  const UPD_URL_PREFIX = "https://medicines.health.europa.eu/veterinary/lt/";
  const GENERIC_WORDS = new Set([
    "vet", "vaist", "vaistas", "vaistai", "inj", "injekc", "injekcinis", "injekcine",
    "susp", "suspensija", "tirp", "tirpalas", "flak", "but", "ml", "mg", "kg", "la", "rtu", "vetvaistas"
  ]);

  const AI_FULL_LEAFLET_PROMPT = `Perskaityk veterinarinio vaisto aprašą / pakuotės lapelį (PDF arba nuotrauką) ir VIENU KARTU ištrauk maksimaliai tikslią struktūrizuotą informaciją.
Grąžink TIK vieną JSON objektą be jokio kito teksto ir be Markdown žymėjimo \`\`\`. Nieko neišgalvok: jei lauko dokumente nėra, palik "" arba null (masyvui []).

Schema:
{
  "official_name": "Oficialus vaisto pavadinimas",
  "registration_number": "pvz. LT/2/02/1393/001-003",
  "atcvet": "pvz. QJ01RA01",
  "pharmaceutical_form": "pvz. Injekcinė suspensija",
  "legal_status": "pvz. Receptinis veterinarinis vaistas",
  "vet_only": false,
  "holder": "Rinkodaros teisės turėtojas",
  "pack_sizes": "pvz. 50 ml, 100 ml, 250 ml",
  "active_substances": [{"name": "Veiklioji medžiaga", "strength": "pvz. 100 mg/ml"}],
  "target_species": ["Galvijas", "Kiaulė"],
  "routes": ["Leisti į raumenis"],
  "indications": "Glaustos indikacijos lietuviškai",
  "contraindications": "Kada negalima naudoti",
  "adverse_reactions": "Svarbiausios nepageidaujamos reakcijos",
  "pregnancy_lactation": "Vaikingumas ir laktacija",
  "interactions": "Sąveika su kitais vaistais",
  "overdose": "Perdozavimas / priešnuodis",
  "dosing_text": "Glaustas dozavimo aprašymas (kiek ml/kg, kaip dažnai, kiek dienų)",
  "dosing_rules": [
    {
      "species": "Galvijas",
      "route": "Leisti į raumenis",
      "indication": "Trumpa indikacija arba ''",
      "dose_text": "pvz. 1 ml / 20 kg kūno svorio",
      "dose_per_kg": 0.05,
      "dose_min_per_kg": 0.05,
      "dose_max_per_kg": 0.05,
      "dose_unit": "ml/kg",
      "frequency": "pvz. kas 24 val.",
      "duration_days": "pvz. 3–5 d.",
      "course_min_days": 3,
      "course_max_days": 5,
      "max_volume_per_site_ml": null,
      "note": ""
    }
  ],
  "shelf_life_unopened": "pvz. 2 metai",
  "shelf_life_after_opening_text": "pvz. 28 dienos po pirmo atidarymo",
  "shelf_life_after_opening_value": 28,
  "shelf_life_after_opening_unit": "days",
  "storage_conditions": "pvz. Laikyti žemesnėje nei 25 °C temperatūroje, saugoti nuo šviesos",
  "rules": [
    {
      "species": "Galvijas",
      "route": "Leisti į raumenis",
      "production": "Mėsa",
      "duration": 28,
      "unit": "days",
      "prohibited": false,
      "condition": "",
      "quote": "Trumpa tiksli citata iš PDF, kuria remiantis nurodyta ši išlauka",
      "page": 3,
      "note": ""
    }
  ]
}

Griežtos saugumo taisyklės:
1. "target_species" ir "rules[].species": naudok lietuvišką vienaskaitą ("Galvijas", "Kiaulė", "Avis", "Ožka", "Arklys").
2. "vet_only": true TIK jei dokumente aiškiai parašyta "tik veterinarijos gydytojui" / "naudoti tik veterinarijos gydytojui" (negalima perduoti laikytojui).
3. "shelf_life_after_opening_unit": tik "hours", "days", "immediate" (sunaudoti nedelsiant), "none" (papildomas terminas netaikomas) arba null (nežinoma). Jei nežinoma, "shelf_life_after_opening_value" palik null.
4. "rules[].duration": skaičius (pvz. 28, 72 arba 0), TIK jei dokumente aiškiai nurodytas skaičius (0 rašyk TIK kai aiškiai parašyta "0 parų" arba "0 val."). Jei dokumente parašyta bendra išlauka „0 parų“ / „0 dienų“ / „0 val.“ be atskiro išskyrimo mėsai ar pienui (ir be jokio draudimo pienui) – tai galioja visai produkcijai: sukurk atskiras 0 eilutes tiek „Mėsa“, tiek „Pienas“.
5. Jei vaistas DRAUDŽIAMAS tam tikrai rūšiai ar produkcijai (pvz. „Negalima naudoti arkliams, kurių mėsa ir pienas skirtas žmonių maistui“ arba „draudžiama melžiamoms karvėms“) – sukurk atskirą eilutę kiekvienai paminėtai produkcijai (pvz. Mėsa ir Pienas) su "duration": null, "prohibited": true, "condition": "", o tikslų draudimo tekstą rašyk į "note". Jei trukmė neaiški arba nurodyta tik melžimais – rašyk "duration": null ir paaiškinimą į "note". NIEKADA nepaversk draudimo ar nežinomos reikšmės nuliu!
6. "rules[].unit": tik "days" arba "hours". Jei dokumente matavimo vienetas nenurodytas, "unit" palik "" ir "duration" palik null.
7. Kiekvienai rūšies + vartojimo būdo + produkcijos (mėsa, pienas, kiaušiniai ir pan.) kombinacijai – atskira eilutė. Nesujunk skirtingų rūšių, būdų ar produkcijos į vieną eilutę. "rules[].route" negali būti tuščias: jei išlaukų skyriuje vartojimo būdas neminimas (išlauka nesiskiria pagal būdą), priskirk tą pačią išlauką kiekvienam tos rūšies vartojimo būdui iš dozavimo skyriaus ("dosing_rules[].route" arba "routes") kaip atskiras eilutes; jei išlauka skiriasi pagal būdą, nurodyk kiekvienam būdui tik jo išlauką.
8. "rules[].condition": jei išlauka taikoma tik tam tikromis sąlygomis (pvz. tik tam tikra dozė, amžius, laktacijos tarpsnis), trumpai aprašyk sąlygą; jei besąlyginė – "".
9. "rules[].quote": trumpa (iki ~200 simbolių) TIKSLI citata iš dokumento, iš kurios paimta ši eilutė, kad žmogus galėtų patikrinti. "page": puslapio numeris, jei žinomas, kitaip null. Citatos nekurk ir netaisyk.`;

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
        addRule("Pienas", val===999?null:val, parseUnit(milkNum[2]), val===999?"Draudimas / nežinoma – patikrink oficialų aprašą":"Siūloma iš PDF teksto – patikrink");
      }
    } else if (/pien\p{L}*[^0-9.;\n]{0,40}\d+\s*melžim/iu.test(src) && !seenProd.has("pienas")) {
      addRule("Pienas", null, "hours", "Nurodyta melžimais – įrašyk tikslias valandas/paras");
    }

    const meatNum = src.match(new RegExp("(?:mės\\p{L}*|skerdien\\p{L}*|audin\\p{L}*|subprodukt\\p{L}*)[^0-9.;\\n]{0,50}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (meatNum) {
      const val = Number(meatNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Mėsa", val===999?null:val, parseUnit(meatNum[2]), val===999?"Draudimas / nežinoma – patikrink oficialų aprašą":"Siūloma iš PDF teksto – patikrink");
      }
    }

    const eggNum = src.match(new RegExp("kiaušin\\p{L}*[^0-9.;\\n]{0,40}(\\d+(?:[.,]\\d+)?)\\s*" + UNIT_RE, "iu"));
    if (eggNum) {
      const val = Number(eggNum[1].replace(",", "."));
      if (Number.isFinite(val) && val >= 0) {
        addRule("Kiaušiniai", val, parseUnit(eggNum[2]), "Siūloma iš PDF teksto – patikrink");
      }
    }

    if (!results.length) {
      const hasProhib = /(?:draudžiam|negalim|nenaudot|neskirt|netaik)/iu.test(src);
      const generalZero = !hasProhib && src.match(new RegExp("(?:^|[^\\d.,])0\\s*" + UNIT_RE, "iu"));
      if (generalZero) {
        const u = parseUnit(generalZero[1]);
        addRule("Mėsa", 0, u, "Bendra 0 išlauka (taikoma viskam) – patikrink");
        addRule("Pienas", 0, u, "Bendra 0 išlauka (taikoma viskam) – patikrink");
      } else {
        addRule("Mėsa", null, "days", "Nepavyko vienareikšmiškai atpažinti – įrašyk pagal aprašą");
      }
    }

    return results;
  }

  // Nemokamas vietinis lietuvisku VMVT / ES PDF aprasu (SPC / lapelio) skyriu analizatorius (0 EUR)
  function parseLocalLeafletText(fullText, options = {}) {
    const text = String(fullText || "");
    if (!normSpaces(text)) return { leafletData: null, withdrawalDraft: [], unclearFindings: [] };

    const splitFallback = (raw) => {
      const out = [];
      let cur = { heading: "Pradžia", text: "" };
      for (const line of raw.split(/\r?\n/)) {
        if (/^\s*[1-9]\d?(?:\.\d{1,2})*\.?\s+\S+/.test(line)) {
          if (cur.text.trim()) out.push(cur);
          cur = { heading: line.trim(), text: "" };
        } else {
          cur.text += (cur.text ? "\n" : "") + line;
        }
      }
      if (cur.text.trim() || out.length) out.push(cur);
      return out;
    };
    const sections = typeof root.prepDocumentSections === "function"
      ? root.prepDocumentSections(text)
      : splitFallback(text);

    const findSec = (re) => {
      const hit = sections.find((s) => re.test(s.heading || ""));
      return hit ? normSpaces(hit.text) : "";
    };

    const atcM = text.match(/\bQ[A-Z]\d{2}[A-Z]{2}\d{2}\b/);
    const regM = text.match(/\b(?:LT|EU)\/\d+\/\d+\/\d+(?:\/\d+(?:-\d+)?)?/i);
    const vetOnly = /tik\s+veterinarijos\s+gydytoj/i.test(text);

    const shelfSec = findSec(/tinkamumo\s+laikas/i);
    let openText = "";
    let openVal = null;
    let openUnit = null;
    const openMatch = (shelfSec || text).match(/(?:po\s+pirmo\s+(?:atidarymo|pradūrimo|pakuotės\s+atidarymo)[^.\n]{0,80})/i);
    if (openMatch) {
      openText = normSpaces(openMatch[0]);
      if (/nedelsiant|iš\s+karto/i.test(openText)) {
        openUnit = "immediate";
      } else {
        const numU = openText.match(/(\d+(?:[.,]\d+)?)\s*(val(?:and\p{L}*)?\.?|dien\p{L}*\.?|par\p{L}*\.?|d\.?(?!\p{L})|h\.?(?!\p{L}))/iu);
        if (numU) {
          const n = Number(numU[1].replace(",", "."));
          if (Number.isFinite(n) && n > 0) {
            openVal = n;
            openUnit = parseUnit(numU[2]);
          }
        }
      }
    }

    const storageSec = findSec(/laikymo\s+sąlyg/i);
    const dosingSec = findSec(/(?:vartojimo\s+būd|dozavim|dozės)/i);
    const indSec = findSec(/indikacij/i);
    const contraSec = findSec(/kontraindikacij/i);
    const pregSec = findSec(/(?:vaikingum|laktacij)/i);
    const advSec = findSec(/nepageidaujam/i);
    const interSec = findSec(/sąveik/i);
    const overSec = findSec(/perdozavim/i);
    const withdrawSec = findSec(/išlauk/i);

    const clip = (s, max = 500) => (s.length > max ? s.slice(0, max - 1) + "…" : s);

    const leafletData = {
      version: 1,
      extractedAt: new Date().toISOString(),
      sourceMethod: "local-pdf",
      sourceFile: normSpaces(options.fileName || ""),
      official_name: "",
      registration_number: regM ? regM[0] : "",
      atcvet: atcM ? atcM[0] : "",
      pharmaceutical_form: "",
      legal_status: /nereceptinis/i.test(text) ? "Nereceptinis" : /receptinis/i.test(text) ? "Receptinis" : "",
      vet_only: vetOnly,
      holder: "",
      pack_sizes: "",
      active_substances: [],
      target_species: /galvij/i.test(text) ? ["Galvijas"] : [],
      routes: [],
      indications: clip(indSec),
      contraindications: clip(contraSec),
      adverse_reactions: clip(advSec),
      pregnancy_lactation: clip(pregSec),
      interactions: clip(interSec),
      overdose: clip(overSec),
      dosing_text: clip(dosingSec, 600),
      dosing_rules: [],
      shelf_life_unopened: "",
      shelf_life_after_opening_text: openText,
      shelf_life_after_opening_value: openVal,
      shelf_life_after_opening_unit: openUnit,
      storage_conditions: clip(storageSec, 300)
    };

    const hasAnyDetail = Boolean(
      leafletData.registration_number || leafletData.atcvet || leafletData.vet_only
      || leafletData.shelf_life_after_opening_text || leafletData.storage_conditions
      || leafletData.dosing_text || leafletData.indications || leafletData.contraindications
    );

    const rawDraft = withdrawSec
      ? buildCatalogWithdrawalDraft({ species: "Galvijas", routes: "", withdrawalText: withdrawSec })
      : [];
    const withdrawalDraft = rawDraft.map((r) => ({ ...r, _draftOrigin: "local-pdf" }));
    const snippet = withdrawSec ? clip(withdrawSec, 260) : "";
    const unclearFindings = [];
    for (const r of withdrawalDraft) {
      if (r.duration === null || r.duration === undefined || String(r.duration).trim() === "") {
        unclearFindings.push({
          production: r.production || "Išlauka",
          note: r.registryNote || "Nepavyko vienareikšmiškai atpažinti – patikrink PDF",
          snippet
        });
      }
    }
    if (withdrawSec && !unclearFindings.length && /(?:draudžiam|negalim|nenaudot|melžim|priklausom|sąlyg|išskyrus)/iu.test(withdrawSec)) {
      unclearFindings.push({
        production: "Pastaba iš PDF",
        note: "Tekste minimas draudimas, melžimai arba papildoma sąlyga – patikrink PDF",
        snippet
      });
    }

    return { leafletData: hasAnyDetail ? leafletData : null, withdrawalDraft, unclearFindings };
  }

  function extractJsonObject(rawText) {
    const cleaned = String(rawText || "").replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
    if (!cleaned) return null;
    try {
      return JSON.parse(cleaned);
    } catch {
      const firstBrace = cleaned.indexOf("{");
      const lastBrace = cleaned.lastIndexOf("}");
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        try {
          return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        } catch {
          return null;
        }
      }
      return null;
    }
  }

  function parseAiFullLeafletJson(rawText, options = {}) {
    const parsed = extractJsonObject(rawText);
    if (!parsed || typeof parsed !== "object") {
      return { leafletData: null, withdrawalDraft: [] };
    }

    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.rules) ? parsed.rules : [];
    const cattleOnly = options.cattleOnly !== false;
    const rawRoutes = !Array.isArray(parsed) && Array.isArray(parsed.routes)
      ? [...new Set(parsed.routes.map(normSpaces).filter(Boolean))]
      : [];
    const speciesRoutesMap = new Map();
    if (!Array.isArray(parsed) && Array.isArray(parsed.dosing_rules)) {
      for (const dr of parsed.dosing_rules) {
        if (!dr || typeof dr !== "object") continue;
        const sp = canonicalSpeciesName(dr.species || "");
        const rt = normSpaces(dr.route || "");
        if (!sp || !rt) continue;
        if (!speciesRoutesMap.has(sp)) speciesRoutesMap.set(sp, new Set());
        speciesRoutesMap.get(sp).add(rt);
      }
    }
    const resolveFallbackRoutes = (sp) => {
      const spSet = speciesRoutesMap.get(sp);
      if (spSet && spSet.size > 0) return [...spSet];
      if (rawRoutes.length > 0) return rawRoutes;
      return [""];
    };
    const mapped = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const species = canonicalSpeciesName(item.species || "Galvijas");
      const explicitRoute = normSpaces(item.route || "");
      const targetRoutes = explicitRoute ? [explicitRoute] : resolveFallbackRoutes(species);
      const production = normSpaces(item.production || "");
      if (!production) continue;
      const noteText = normSpaces(item.note || "");
      const prohibited = item.prohibited === true || Number(item.duration)===999
        || /draudžiam|nenaudot|negalim|neskirt|do not use/i.test(noteText);
      const rawNum = item.duration === null || item.duration === undefined || item.duration === ""
        ? null
        : Number(String(item.duration).replace(",", "."));
      const unitText = String(item.unit || "").toLowerCase().trim();
      const unitExplicit = /^(val|h\b|hour|d\b|day|par)/.test(unitText);
      const numberOk = rawNum !== null && Number.isFinite(rawNum) && rawNum >= 0;
      // A number without an explicit unit is not applied: unknown, never a guessed day count.
      const safeDuration = !prohibited && numberOk && unitExplicit ? rawNum : null;
      const status = prohibited ? "prohibited" : safeDuration !== null ? "known" : "unknown";
      const unit = parseUnit(item.unit);
      const condition = normSpaces(item.condition || "");
      const quote = normSpaces(item.quote || "").slice(0, 400);
      const pageNum = Number(item.page);
      const isGenericZeroProd = safeDuration === 0 && !prohibited && unitExplicit
        && /^(?:viskam|visai?\s+produkcij\p{L}*|bendra\p{L}*|išlauk\p{L}*|all|mės\p{L}*\s*(?:ir|,|\/)\s*pien\p{L}*|pien\p{L}*\s*(?:ir|,|\/)\s*mės\p{L}*)$/iu.test(production);
      const targetProds = isGenericZeroProd ? ["Mėsa", "Pienas"] : [production];
      for (const route of targetRoutes) {
        for (const prod of targetProds) {
          const row = {
            species,
            route,
            production: prod,
            duration: safeDuration,
            unit,
            source: "manual",
            sourceReference: "DI nuskaitymas iš PDF / lapelio",
            registryStatus: status,
            registryNote: prohibited
              ? (noteText || condition || "Tikrinti: apraše minimas draudimas maistiniams gyvūnams (ne nulis!)")
              : status === "unknown" && numberOk && !unitExplicit
                ? (noteText || "Nenurodytas matavimo vienetas – tikrinti PDF")
                : (noteText || (!explicitRoute && targetRoutes.length > 1 ? "Priskirta visiems rūšies leidimo būdams – patikrink" : "Nuskaityta iš PDF – patikrink"))
          };
          if (condition && !prohibited) { row.condition = condition; row.needsConfirmation = true; }
          if (quote) row.quote = quote;
          if (Number.isInteger(pageNum) && pageNum > 0) row.page = pageNum;
          mapped.push(row);
        }
      }
    }
    const cattleRows = mapped.filter((r) => isCattleSpecies(r.species));
    const withdrawalDraft = cattleOnly && cattleRows.length ? cattleRows : mapped;

    if (Array.isArray(parsed)) {
      return { leafletData: null, withdrawalDraft };
    }

    const rawOpenVal = parsed.shelf_life_after_opening_value;
    const openVal = rawOpenVal === null || rawOpenVal === undefined || rawOpenVal === ""
      ? null
      : Number(String(rawOpenVal).replace(",", "."));
    const openUnitRaw = String(parsed.shelf_life_after_opening_unit || "").toLowerCase().trim();
    const openUnit = ["hours", "days", "immediate", "none"].includes(openUnitRaw) ? openUnitRaw : null;

    const activeSubstances = Array.isArray(parsed.active_substances)
      ? parsed.active_substances
          .filter((x) => x && typeof x === "object" && normSpaces(x.name))
          .map((x) => ({ name: normSpaces(x.name), strength: normSpaces(x.strength) }))
      : [];

    const dosingRules = Array.isArray(parsed.dosing_rules)
      ? parsed.dosing_rules
          .filter((x) => x && typeof x === "object" && (normSpaces(x.dose_text) || x.dose_per_kg != null || x.dose_min_per_kg != null))
          .map((x) => {
            const toPos = (v) => {
              if (v === null || v === undefined || v === "") return null;
              const n = Number(String(v).replace(",", "."));
              return Number.isFinite(n) && n > 0 ? n : null;
            };
            const perKg = toPos(x.dose_per_kg);
            let minKg = toPos(x.dose_min_per_kg);
            let maxKg = toPos(x.dose_max_per_kg);
            if (minKg !== null && maxKg !== null && minKg > maxKg) [minKg, maxKg] = [maxKg, minKg];
            let cMin = toPos(x.course_min_days);
            let cMax = toPos(x.course_max_days);
            if (cMin !== null && cMax !== null && cMin > cMax) [cMin, cMax] = [cMax, cMin];
            const maxSite = toPos(x.max_volume_per_site_ml);
            return {
              species: canonicalSpeciesName(x.species || "Galvijas"),
              route: normSpaces(x.route),
              indication: normSpaces(x.indication),
              dose_text: normSpaces(x.dose_text),
              dose_per_kg: perKg ?? (minKg !== null && maxKg !== null ? Math.round(((minKg + maxKg) / 2) * 10000) / 10000 : (minKg ?? maxKg)),
              dose_min_per_kg: minKg,
              dose_max_per_kg: maxKg,
              dose_unit: normSpaces(x.dose_unit),
              frequency: normSpaces(x.frequency),
              duration_days: normSpaces(x.duration_days),
              course_min_days: cMin !== null ? Math.round(cMin) : null,
              course_max_days: cMax !== null ? Math.round(cMax) : null,
              max_volume_per_site_ml: maxSite,
              note: normSpaces(x.note)
            };
          })
      : [];

    const leafletData = {
      version: 1,
      extractedAt: new Date().toISOString(),
      sourceMethod: normSpaces(options.sourceMethod || "ai"),
      sourceFile: normSpaces(options.fileName || ""),
      official_name: normSpaces(parsed.official_name),
      registration_number: normSpaces(parsed.registration_number),
      atcvet: normSpaces(parsed.atcvet),
      pharmaceutical_form: normSpaces(parsed.pharmaceutical_form),
      legal_status: normSpaces(parsed.legal_status),
      vet_only: parsed.vet_only === true || /tik\s+veterinarijos\s+gydytoj/i.test(String(parsed.legal_status || "")),
      holder: normSpaces(parsed.holder),
      pack_sizes: normSpaces(parsed.pack_sizes),
      active_substances: activeSubstances,
      target_species: Array.isArray(parsed.target_species) ? [...new Set(parsed.target_species.map(canonicalSpeciesName).filter(Boolean))] : [],
      routes: Array.isArray(parsed.routes) ? [...new Set(parsed.routes.map(normSpaces).filter(Boolean))] : [],
      indications: normSpaces(parsed.indications),
      contraindications: normSpaces(parsed.contraindications),
      adverse_reactions: normSpaces(parsed.adverse_reactions),
      pregnancy_lactation: normSpaces(parsed.pregnancy_lactation),
      interactions: normSpaces(parsed.interactions),
      overdose: normSpaces(parsed.overdose),
      dosing_text: normSpaces(parsed.dosing_text),
      dosing_rules: dosingRules,
      shelf_life_unopened: normSpaces(parsed.shelf_life_unopened),
      shelf_life_after_opening_text: normSpaces(parsed.shelf_life_after_opening_text),
      shelf_life_after_opening_value: openVal !== null && Number.isFinite(openVal) && openVal > 0 ? openVal : null,
      shelf_life_after_opening_unit: openUnit,
      storage_conditions: normSpaces(parsed.storage_conditions)
    };

    const hasAnyDetail = Boolean(
      leafletData.official_name || leafletData.registration_number || leafletData.atcvet
      || leafletData.active_substances.length || leafletData.indications || leafletData.dosing_text
      || leafletData.shelf_life_after_opening_text || leafletData.storage_conditions
    );

    return { leafletData: hasAnyDetail ? leafletData : null, withdrawalDraft };
  }

  function parseAiWithdrawalJson(rawText, options = {}) {
    return parseAiFullLeafletJson(rawText, options).withdrawalDraft;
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

  // Randa jau uzpildytas kitu pakuociu (taruociu) korteles tam paciam vaistui
  // Reuse only a confirmed regulatory identity; brand similarity is not evidence.
  function confirmedCatalogIdentity(card){
    const reg=root.vetEmaDocuments?.reg||((v)=>String(v||"").trim().toUpperCase().match(/^(LT|EU)\/\d+\/\d+\/\d+/)?.[0]||"");
    const linked=card?.preparationDescription?.record;
    const id=String(card?.registryId||linked?.id||"");
    const code=String(card?.regNumber||linked?.code||"");
    if(!/^\d{6,15}$/.test(id)||!reg(code))return null;
    if(linked&&(String(linked.id)!==id||reg(linked.code)!==reg(code)))return null;
    if(card?.leafletData?.registration_number&&reg(card.leafletData.registration_number)!==reg(code))return null;
    return {id,code,base:reg(code),name:card.registryOfficialName||linked?.name||card.name};
  }
  function findReusableCardMatches(catalog,currentKey,currentCard){
    const target=confirmedCatalogIdentity(currentCard);
    if(!target||!catalog)return [];
    return Object.entries(catalog).filter(([k,c])=>{
      const other=confirmedCatalogIdentity(c);
      if(k===currentKey||!other||target.id!==other.id||target.base!==other.base)return false;
      const form=(x)=>normSpaces(x?.registryForm||x?.leafletData?.pharmaceutical_form).toLowerCase();
      if(form(c)&&form(currentCard)&&form(c)!==form(currentCard))return false;
      const strengths=(x)=>normSpaces(x?.registryInvoiceStrength||"").toLowerCase();
      if(strengths(c)&&strengths(currentCard)&&strengths(c)!==strengths(currentCard))return false;
      return !!(c.leafletData||(Array.isArray(c.withdrawalRules)&&c.withdrawalRules.length));
    }).map(([key,card])=>({key,card}));
  }

  function leafletRecordId(card, matchedRow) {
    const identity=confirmedCatalogIdentity(card);
    if(identity)return identity.id;
    const id = matchedRow?.id || "";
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
    if (entry && file.name && entry.originalName !== file.name && typeof root.prepDocumentPut === "function") {
      entry.originalName = file.name;
      await root.prepDocumentPut(entry);
    }
    return entry;
  }

  async function isSupabaseSignedIn() {
    if (!root.vetSupabase?.auth?.getSession) return false;
    try {
      const { data } = await root.vetSupabase.auth.getSession();
      return Boolean(data?.session?.user);
    } catch {
      return false;
    }
  }

  async function uploadLeafletToR2(file) {
    if (!(await isSupabaseSignedIn())) return null;
    if (typeof root.prepOpenInvoke !== "function") return null;
    const fd = new root.FormData();
    fd.append("type", "leaflet-put");
    fd.append("file", file, file.name || "lapelis.pdf");
    const res = await root.prepOpenInvoke(fd);
    if (!res || !res.hash) return null;
    return {
      hash: String(res.hash),
      name: String(res.name || file.name || "lapelis.pdf"),
      size: Number(res.size || file.size || 0),
      storedAt: String(res.storedAt || new Date().toISOString())
    };
  }

  async function downloadLeafletFromR2(hash) {
    if (typeof root.prepOpenInvoke !== "function") throw new Error("Debesies ryšys nepasiekiamas");
    const blob = await root.prepOpenInvoke({ type: "leaflet-get", hash: String(hash || "") });
    if (!(blob instanceof root.Blob) || blob.size < 5) throw new Error("Nepavyko gauti PDF failo iš R2");
    return new root.Blob([blob], { type: "application/pdf" });
  }

  async function downloadAllLeafletsZip(onProgress = () => {}) {
    if (typeof root.loadM !== "function") throw new Error("Nepavyko nuskaityti vaistų sąrašo");
    if (typeof root.loadJSZip !== "function") throw new Error("ZIP kūrimo modulis nepasiekiamas");
    const mDb = root.loadM();
    const cards = Object.entries(mDb?.catalog || {});
    const items = [];
    const seenHash = new Set();

    for (const [k, card] of cards) {
      if (!card || !card.name) continue;
      if (card.leafletPdf && card.leafletPdf.hash && !seenHash.has(card.leafletPdf.hash)) {
        seenHash.add(card.leafletPdf.hash);
        items.push({ cardKey: k, cardName: card.name, hash: card.leafletPdf.hash, fileName: card.leafletPdf.name || `${card.name}.pdf`, recId: leafletRecordId(card, null) });
      }
    }
    if (!items.length) throw new Error("Nėra nė vieno vaisto su R2 debesyje išsaugotu PDF lapeliu.");

    const JSZip = await root.loadJSZip();
    const zip = new JSZip();
    let added = 0;
    let failed = 0;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      onProgress(`Ruošiama ${i + 1} / ${items.length}: ${it.cardName}`);
      try {
        let blob = null;
        const local = await getSavedLeaflet(it.recId);
        if (local && local.blob && (!local.hash || local.hash === it.hash)) {
          blob = local.blob;
        } else {
          blob = await downloadLeafletFromR2(it.hash);
        }
        const safeBase = it.fileName.replace(/[\\/:*?"<>|]+/g, "_").replace(/\.pdf$/i, "");
        const safeCard = it.cardName.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 50);
        const zipName = `${safeCard}__${safeBase || it.hash.slice(0, 8)}.pdf`;
        zip.file(zipName, await blob.arrayBuffer());
        added++;
      } catch {
        failed++;
      }
    }

    if (!added) throw new Error("Nepavyko atsisiųsti nė vieno PDF failo (patikrink prisijungimą ir internetą).");
    onProgress("Pakuojamas ZIP archyvas…");
    const zipBlob = await zip.generateAsync({ type: "blob" });
    const a = root.document.createElement("a");
    a.href = root.URL.createObjectURL(zipBlob);
    const today = typeof root.todayStr === "function" ? root.todayStr() : new Date().toISOString().slice(0, 10);
    a.download = `vaistu_pdf_lapeliai_${today}.zip`;
    a.click();
    setTimeout(() => root.URL.revokeObjectURL(a.href), 60000);
    return { added, failed, total: items.length };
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

  // Hierarchine 3 lygiu korteles suvestine:
  // 1 lygis (iškart matoma) -> 2 lygis (klinikinė informacija) -> 3 lygis (sisteminiai/techniniai duomenys)
  function renderLeafletDataSummary(doc, container, data, isDraft) {
    container.textContent = "";
    if (!data || typeof data !== "object") return;

    const wrap = doc.createElement("div");
    wrap.style.cssText = "background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;margin-top:8px;font-size:.88rem;";

    const top = doc.createElement("div");
    top.style.marginBottom = "6px";
    const b = doc.createElement("b");
    b.textContent = isDraft
      ? "Vaisto kortelės suvestinė (peržiūra – spausk „Išsaugoti preparato kortelę“)"
      : "Išsaugota vaisto kortelės suvestinė";
    b.style.color = isDraft ? "#975a16" : "#1b6e32";
    top.appendChild(b);
    wrap.appendChild(top);

    const addLine = (parent, label, value, highlightColor = "") => {
      if (!value) return;
      const div = doc.createElement("div");
      div.style.margin = "3px 0";
      if (highlightColor) {
        div.style.color = highlightColor;
        div.style.fontWeight = "600";
      }
      const st = doc.createElement("b");
      st.textContent = label + ": ";
      div.appendChild(st);
      div.appendChild(doc.createTextNode(value));
      parent.appendChild(div);
    };

    const subs = Array.isArray(data.active_substances) && data.active_substances.length
      ? data.active_substances.map((s) => [s.name, s.strength].filter(Boolean).join(" ")).join("; ")
      : "";
    const openLife = data.shelf_life_after_opening_text
      || (data.shelf_life_after_opening_unit === "immediate"
        ? "Sunaudoti nedelsiant"
        : data.shelf_life_after_opening_unit === "none"
          ? "Papildomas terminas po atidarymo netaikomas"
          : data.shelf_life_after_opening_value
            ? `${data.shelf_life_after_opening_value} ${data.shelf_life_after_opening_unit === "hours" ? "val." : "d."}`
            : "");

    // 1 LYGIS: tik kasdieniai veterinaro duomenys
    if (data.vet_only) {
      addLine(wrap, "ĮSPĖJIMAS", "Tik veterinarijos gydytojui (laikytojui perduoti negalima)", "#b91c1c");
    }
    addLine(wrap, "Veiklioji medžiaga ir stiprumas", subs);
    addLine(wrap, "Terminas po atidarymo", openLife);
    addLine(wrap, "Laikymo sąlygos", data.storage_conditions);
    addLine(wrap, "Dozavimas", data.dosing_text);

    // 2 LYGIS: isskleidziama klinikine informacija
    const hasClinical = Boolean(
      data.indications || data.contraindications || data.pregnancy_lactation
      || data.adverse_reactions || data.interactions || data.overdose
      || (Array.isArray(data.target_species) && data.target_species.length)
      || (Array.isArray(data.routes) && data.routes.length)
    );
    if (hasClinical) {
      const det2 = doc.createElement("details");
      det2.style.cssText = "margin-top:8px;padding-top:6px;border-top:1px solid #e2e8f0;";
      const sum2 = doc.createElement("summary");
      sum2.style.cursor = "pointer";
      sum2.textContent = "Išsami klinikinė informacija (indikacijos, kontraindikacijos, laktacija…)";
      det2.appendChild(sum2);

      const inner2 = doc.createElement("div");
      inner2.style.marginTop = "6px";
      addLine(inner2, "Paskirties gyvūnai", Array.isArray(data.target_species) ? data.target_species.join(", ") : "");
      addLine(inner2, "Naudojimo būdai", Array.isArray(data.routes) ? data.routes.join(", ") : "");
      addLine(inner2, "Indikacijos", data.indications);
      addLine(inner2, "Kontraindikacijos", data.contraindications);
      addLine(inner2, "Vaikingumas ir laktacija", data.pregnancy_lactation);
      addLine(inner2, "Nepageidaujamos reakcijos", data.adverse_reactions);
      addLine(inner2, "Sąveika su kitais vaistais", data.interactions);
      addLine(inner2, "Perdozavimas", data.overdose);
      det2.appendChild(inner2);
      wrap.appendChild(det2);
    }

    // 3 LYGIS: sisteminiai ir techniniai duomenys (fonui: ataskaitoms, skaiciuoklei, registracijai)
    const hasSystem = Boolean(
      data.official_name || data.registration_number || data.atcvet
      || data.pharmaceutical_form || data.legal_status || data.pack_sizes
      || data.holder || data.shelf_life_unopened
      || (Array.isArray(data.dosing_rules) && data.dosing_rules.length)
    );
    if (hasSystem) {
      const det3 = doc.createElement("details");
      det3.style.cssText = "margin-top:6px;padding-top:6px;border-top:1px solid #e2e8f0;";
      const sum3 = doc.createElement("summary");
      sum3.style.cursor = "pointer";
      sum3.className = "mut";
      sum3.textContent = "Sisteminiai duomenys (ATCvet, registracija, dozavimo taisyklės skaičiuoklei)";
      det3.appendChild(sum3);

      const inner3 = doc.createElement("div");
      inner3.style.marginTop = "6px";
      addLine(inner3, "Oficialus pavadinimas", data.official_name);
      addLine(inner3, "Registracijos Nr.", data.registration_number);
      addLine(inner3, "ATCvet kodas", data.atcvet);
      addLine(inner3, "Forma / Klasifikacija", [data.pharmaceutical_form, data.legal_status].filter(Boolean).join(" • "));
      addLine(inner3, "Neatidarytos pakuotės galiojimas", data.shelf_life_unopened);
      addLine(inner3, "Pakuotės", data.pack_sizes);
      addLine(inner3, "Registruotojas", data.holder);

      if (Array.isArray(data.dosing_rules) && data.dosing_rules.length) {
        const drHead = doc.createElement("div");
        drHead.style.marginTop = "6px";
        const drB = doc.createElement("b");
        drB.textContent = "Struktūrizuotos dozavimo taisyklės (skaičiuoklei):";
        drHead.appendChild(drB);
        inner3.appendChild(drHead);
        const ul = doc.createElement("ul");
        ul.style.cssText = "margin:4px 0 4px 18px;padding:0;";
        for (const r of data.dosing_rules) {
          const li = doc.createElement("li");
          li.textContent = [
            r.species, r.route, r.dose_text || (r.dose_per_kg ? `${r.dose_per_kg} ${r.dose_unit}` : ""),
            r.frequency, r.duration_days, r.max_volume_per_site_ml ? `maks. ${r.max_volume_per_site_ml} ml į 1 vietą` : "", r.note
          ].filter(Boolean).join(" • ");
          ul.appendChild(li);
        }
        inner3.appendChild(ul);
      }
      det3.appendChild(inner3);
      wrap.appendChild(det3);
    }

    container.appendChild(wrap);
  }

  function renderLocalUnclearFindings(doc, container, findings) {
    if (!container) return;
    container.textContent = "";
    if (!Array.isArray(findings) || !findings.length) return;
    const wrap = doc.createElement("div");
    wrap.className = "msg warn";
    wrap.style.cssText = "margin:6px 0;padding:8px 10px;font-size:.86rem;";
    const title = doc.createElement("div");
    const b = doc.createElement("b");
    b.textContent = "Vietinio skaitytuvo neaiškūs išlaukų radiniai (patikrink PDF arba paleisk DI):";
    title.appendChild(b);
    wrap.appendChild(title);
    const ul = doc.createElement("ul");
    ul.style.cssText = "margin:4px 0 0 18px;padding:0;";
    for (const f of findings) {
      const li = doc.createElement("li");
      li.style.margin = "2px 0";
      const head = doc.createElement("b");
      head.textContent = (f.production || "Išlauka") + ": ";
      li.appendChild(head);
      li.appendChild(doc.createTextNode(f.note || "Patikrink PDF"));
      if (f.snippet) {
        const q = doc.createElement("div");
        q.className = "mut";
        q.style.cssText = "font-size:.8rem;font-style:italic;margin-top:2px;";
        q.textContent = "PDF ištrauka: „" + f.snippet + "“";
        li.appendChild(q);
      }
      ul.appendChild(li);
    }
    wrap.appendChild(ul);
    container.appendChild(wrap);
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
    // Do not use a name-only result to choose a PDF. The registry identity below is required.

    // A saved leaflet can already contain the official registration number.
    // Use the entire local catalogue to require a unique exact authorisation match.
    let emaExactRow = null;
    const identity=confirmedCatalogIdentity(card);
    const savedRegistration = String(identity?.code||card.leafletData?.registration_number || "");
    const normalizeEmaReg = root.vetEmaDocuments?.reg;
    if (normalizeEmaReg && normalizeEmaReg(savedRegistration) && root.vetRegistryCatalog?.getSnapshot) {
      try {
        const snapshot = await root.vetRegistryCatalog.getSnapshot();
        const matches = (snapshot?.records || []).filter(r => normalizeEmaReg(r.code) === normalizeEmaReg(savedRegistration) && (!identity || String(r.id)===identity.id) && normSpaces(r.status).toLowerCase()==="galioja");
        if (matches.length === 1 && /^\d{6,15}$/.test(String(matches[0].id))) emaExactRow = matches[0];
      } catch {}
    }
    if (token !== renderSeq) return;
    const matchedRow = emaExactRow || (identity&&cardRow&&String(cardRow.id)===identity.id?cardRow:null);
    const identityConflict=Boolean((card.registryId||card.preparationDescription?.record)&&!identity);
    const recId = leafletRecordId(card, matchedRow);
    const savedLeaflet = identityConflict?null:await getSavedLeaflet(recId);
    if (token !== renderSeq) return;

    const vmvt = buildVmvtUrl(card, matchedRow);

    const panel = doc.createElement("div");
    panel.style.cssText = "border:2px solid #2b6cb0;border-radius:8px;padding:12px;margin:8px 0 12px;background:var(--card-alt,#f0f7ff);font-size:.9rem;";

    const head = doc.createElement("div");
    const titleB = doc.createElement("b");
    titleB.textContent = "VMVT lapelis (PDF) ir vaisto kortelės užpildymas";
    head.appendChild(titleB);
    panel.appendChild(head);
    if(identityConflict){const warning=doc.createElement("p");warning.textContent="Registro ir PDF tapatybės nesutampa. Pirmiausia sutikrink registracijos numerį ir ID.";warning.className="msg err";panel.appendChild(warning);}
    if(card.registryReview?.pending){
      const notice=doc.createElement("p");notice.className="msg warn";
      const changes=Array.isArray(card.registryReview.changes)?card.registryReview.changes:[];
      notice.textContent="VMVT katalogo įrašas pasikeitė"+(changes.length?": "+changes.map(c=>c.label+" („"+c.before+"“ → „"+c.after+"“)").join("; "):". Patikrink oficialų aprašą ir PDF.");
      panel.appendChild(notice);
    }

    // Jei si pakuote dar tuscia, patikrinam ar jau turim kita uzpildyta to paties vaisto pakuote
    if (!card.leafletData && (!Array.isArray(card.withdrawalRules) || !card.withdrawalRules.length) && typeof root.loadM === "function") {
      const mDb = root.loadM();
      const curKey = typeof root.medicineCardKey === "string" ? root.medicineCardKey : "";
      const reusable = findReusableCardMatches(mDb?.catalog, curKey, card);
      if (reusable.length) {
        const reuseBox = doc.createElement("div");
        reuseBox.style.cssText = "background:#ecfdf5;border:1px solid #10b981;border-radius:6px;padding:8px 10px;margin:8px 0;";
        const first = reusable[0];
        const subs = Array.isArray(first.card.leafletData?.active_substances) && first.card.leafletData.active_substances.length
          ? " (" + first.card.leafletData.active_substances.map((s) => [s.name, s.strength].filter(Boolean).join(" ")).join("; ") + ")"
          : "";
        const txt = doc.createElement("div");
        txt.style.marginBottom = "6px";
        txt.textContent = `Jau turi užpildytą kitos pakuotės kortelę: ${first.card.name}${subs}. Patikrink, ar koncentracija ta pati — jei taip, nereikia iš naujo kelti PDF:`;
        reuseBox.appendChild(txt);

        const rBtn = doc.createElement("button");
        rBtn.type = "button";
        rBtn.className = "sec";
        rBtn.textContent = `Priskirti „${first.card.name}“ aprašą, PDF ir išlaukas šiai pakuotei`;
        rBtn.onclick = () => {
          if (first.card.leafletData) {
            const sharedPdfId = first.card.leafletData.sharedPdfRecordId || ("card:" + first.key);
            const copied = { ...first.card.leafletData, sharedPdfRecordId: sharedPdfId };
            renderLeafletDataSummary(doc, summaryBox, copied, true);
            if (typeof root.stageCatalogLeafletData === "function") root.stageCatalogLeafletData(copied);
          }
          if (first.card.leafletPdf && typeof root.stageCatalogPdfMeta === "function") {
            root.stageCatalogPdfMeta(first.card.leafletPdf);
            drawSavedLeaflet(currentSavedEntry, first.card.leafletPdf);
          }
          if (Array.isArray(first.card.withdrawalRules) && first.card.withdrawalRules.length && typeof root.applyCatalogWithdrawalDraft === "function") {
            root.applyCatalogWithdrawalDraft(first.card.withdrawalRules, `kortelės „${first.card.name}“`);
          }
          setStatus(`Duomenys iš „${first.card.name}“ paruošti peržiūrai. Patikrink ir paspausk „Išsaugoti preparato kortelę“.`, "#1b6e32");
        };
        reuseBox.appendChild(rBtn);
        panel.appendChild(reuseBox);
      }
    }

    const hint = doc.createElement("p");
    hint.className = "mut";
    hint.style.margin = "4px 0 10px";
    hint.textContent = "1. Atidaryk VMVT registrą ir parsisiųsk PDF. 2. Įkelk PDF čia — programa jį išsaugos įrenginyje ir R2 debesyje (kitame įrenginyje atsisiųs tik paspaudus peržiūrėti) bei pirmiausia nemokamai nuskaitys vietoje.";
    panel.appendChild(hint);

    const btnRow = doc.createElement("div");
    btnRow.className = "row";
    btnRow.style.cssText = "gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;";

    const openVmvtBtn = doc.createElement("button");
    openVmvtBtn.type = "button";
    openVmvtBtn.className = "sec";
    openVmvtBtn.textContent = vmvt.direct ? "1. Atidaryti vaistą VMVT registre" : "1. Atidaryti VMVT registrą";
    openVmvtBtn.onclick = () => {
      if (vmvt.searchTerm && root.navigator?.clipboard?.writeText) {
        root.navigator.clipboard.writeText(vmvt.searchTerm).catch(() => {});
      }
      if (typeof root.open === "function") {
        root.open(vmvt.url, "_blank", "noopener,noreferrer");
      }
      setStatus("Atidarytas VMVT registras. Parsisiųsk PDF lapelį ir spausk „2. Įkelti PDF“.", "#1e40af");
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
    uploadBtn.textContent = "2. Įkelti PDF (išsaugoti ir nuskaityti nemokamai)";
    uploadBtn.onclick = () => fileInput.click();
    btnRow.appendChild(uploadBtn);

    const aiFillBtn = doc.createElement("button");
    aiFillBtn.type = "button";
    aiFillBtn.className = "sec";
    aiFillBtn.textContent = "Užpildyti viską su DI (Gemini / Claude)";
    aiFillBtn.style.display = savedLeaflet ? "" : "none";
    btnRow.appendChild(aiFillBtn);

    const cattleLbl = doc.createElement("label");
    cattleLbl.style.cssText = "display:inline-flex;align-items:center;gap:5px;margin:0;font-weight:normal;cursor:pointer;";
    const cattleChk = doc.createElement("input");
    cattleChk.type = "checkbox";
    cattleChk.checked = root.medCardCattleFilter?.get() ?? true;
    cattleChk.onchange = () => root.medCardCattleFilter?.set(cattleChk.checked);
    cattleLbl.appendChild(cattleChk);
    cattleLbl.appendChild(doc.createTextNode("Lentelėje rodyti tik galvijų išlaukas"));
    btnRow.appendChild(cattleLbl);

    panel.appendChild(btnRow);

    const statusLine = doc.createElement("div");
    statusLine.style.cssText = "margin:6px 0;font-size:.88rem;";
    panel.appendChild(statusLine);

    const savedPdfBox = doc.createElement("div");
    savedPdfBox.style.cssText = "margin:6px 0;";
    panel.appendChild(savedPdfBox);

    const localFindingsBox = doc.createElement("div");
    localFindingsBox.style.cssText = "margin:6px 0;";
    panel.appendChild(localFindingsBox);

    const summaryBox = doc.createElement("div");
    panel.appendChild(summaryBox);

    let currentSavedEntry = savedLeaflet || null;
    let currentCloudMeta = card.leafletPdf || null;

    const setStatus = (text, color = "") => {
      statusLine.textContent = text;
      statusLine.style.color = color || "inherit";
      statusLine.style.fontWeight = color ? "600" : "normal";
    };

    const openBlobInTab = (blob) => {
      const url = root.URL.createObjectURL(blob);
      const a = doc.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.click();
      setTimeout(() => root.URL.revokeObjectURL(url), 120000);
    };

    const manualPreview = doc.createElement("details");
    manualPreview.hidden = true;
    const manualPreviewTitle = doc.createElement("summary");
    manualPreview.appendChild(manualPreviewTitle);
    const manualPreviewBody = doc.createElement("div");
    manualPreview.appendChild(manualPreviewBody);
    panel.insertBefore(manualPreview, savedPdfBox);
    let manualPreviewUrl = "";
    let manualPreviewObserver = null;

    const clearManualPreview = () => {
      if (manualPreviewUrl) root.URL.revokeObjectURL(manualPreviewUrl);
      manualPreviewUrl = "";
      manualPreviewObserver?.disconnect();
      manualPreviewObserver = null;
      manualPreviewBody.textContent = "";
      manualPreview.hidden = true;
    };

    const showManualPreview = file => {
      const pdf = file.type === "application/pdf" ? file : new root.Blob([file], { type: "application/pdf" });
      manualPreviewUrl = root.URL.createObjectURL(pdf);
      manualPreviewTitle.textContent = "Įkelto PDF peržiūra • " + file.name;
      const frame = doc.createElement("iframe");
      frame.title = "Įkelto preparato PDF peržiūra";
      frame.src = manualPreviewUrl;
      frame.style.cssText = "display:block;width:100%;height:min(70vh,700px);min-height:320px;border:1px solid #cbd5e1;margin:8px 0";
      manualPreviewBody.appendChild(frame);
      const open = doc.createElement("a");
      open.href = manualPreviewUrl;
      open.target = "_blank";
      open.rel = "noopener noreferrer";
      open.textContent = "Atidaryti PDF atskirame lange";
      manualPreviewBody.appendChild(open);
      manualPreview.hidden = false;
      manualPreview.open = true;
      manualPreview.scrollIntoView?.({ block: "nearest" });
      if (typeof root.MutationObserver === "function" && doc.body) {
        manualPreviewObserver = new root.MutationObserver(() => {
          if (!manualPreview.isConnected) clearManualPreview();
        });
        manualPreviewObserver.observe(doc.body, { childList: true, subtree: true });
      }
    };

    const drawSavedLeaflet = (entry, cloudMeta = currentCloudMeta) => {
      savedPdfBox.textContent = "";
      currentSavedEntry = entry || null;
      currentCloudMeta = cloudMeta || null;
      aiFillBtn.style.display = entry ? "" : "none";
      if (!entry?.blob && !cloudMeta?.hash) return;

      const bar = doc.createElement("div");
      bar.className = "row";
      bar.style.cssText = "gap:8px;align-items:center;flex-wrap:wrap;background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;";

      if (entry && entry.blob) {
        const info = doc.createElement("span");
        info.textContent = `Išsaugotas PDF lapelis: ${entry.originalName || entry.name || "lapelis.pdf"} (${(entry.storedAt || "").slice(0, 10)}${cloudMeta?.hash ? ", yra R2 debesyje ir šiame įrenginyje" : ", šiame įrenginyje"})`;
        bar.appendChild(info);

        const openSaved = doc.createElement("button");
        openSaved.type = "button";
        openSaved.className = "sec";
        openSaved.style.cssText = "padding:4px 10px;font-size:.84rem;";
        openSaved.textContent = "Atidaryti išsaugotą PDF";
        openSaved.onclick = () => openBlobInTab(entry.blob);
        bar.appendChild(openSaved);
      } else if (cloudMeta && cloudMeta.hash) {
        const info = doc.createElement("span");
        info.textContent = `PDF lapelis R2 debesyje: ${cloudMeta.name || "lapelis.pdf"} (${(cloudMeta.storedAt || "").slice(0, 10)}, šiame įrenginyje dar neatsisiųstas)`;
        bar.appendChild(info);

        const dlBtn = doc.createElement("button");
        dlBtn.type = "button";
        dlBtn.className = "sec";
        dlBtn.style.cssText = "padding:4px 10px;font-size:.84rem;";
        dlBtn.textContent = "Atsisiųsti ir atidaryti PDF";
        dlBtn.onclick = async () => {
          dlBtn.disabled = true;
          setStatus("Atsiunčiamas PDF lapelis iš R2 debesies…");
          try {
            const blob = await downloadLeafletFromR2(cloudMeta.hash);
            const fileLike = new root.File([blob], cloudMeta.name || "lapelis.pdf", { type: "application/pdf" });
            const cached = await saveLeafletPdf(recId, fileLike);
            drawSavedLeaflet(cached || { blob, originalName: cloudMeta.name, storedAt: cloudMeta.storedAt }, cloudMeta);
            setStatus("PDF atsisiųstas ir išsaugotas šiame įrenginyje.", "#1b6e32");
            openBlobInTab(blob);
          } catch (err) {
            setStatus("Nepavyko atsisiųsti PDF iš R2: " + (err?.message || "klaida"), "#b91c1c");
            dlBtn.disabled = false;
          }
        };
        bar.appendChild(dlBtn);
      }
      savedPdfBox.appendChild(bar);
    };

    drawSavedLeaflet(savedLeaflet, card.leafletPdf || null);
    if (card.leafletData) {
      renderLeafletDataSummary(doc, summaryBox, card.leafletData, false);
    }

    const runAiExtraction = async (blob, fileName, mediaType, isActive = () => token === renderSeq) => {
      if(identityConflict||!isActive()){setStatus("Kortelės tapatybė nepatvirtinta arba pasikeitė.","#b91c1c");return false;}
      const hasGemini = Boolean(root.localStorage?.getItem(root.GEMINI_KEYSTORE || "vet_gemini_key_v1")) && typeof root.callGemini === "function";
      const hasClaude = Boolean(root.localStorage?.getItem(root.KEYSTORE || "vet_claude_key_v1")) && typeof root.callClaude === "function";
      if (!hasGemini && !hasClaude) {
        setStatus("Įvesk nemokamą Gemini raktą (arba Claude raktą) skiltyje „Ūkiai ir nustatymai“.", "#975a16");
        return false;
      }
      aiFillBtn.disabled = uploadBtn.disabled = true;
      const providerLabel = hasGemini ? "nemokamo Gemini" : "Claude";
      setStatus(`Vienu kartu nuskaitoma visa kortelė per ${providerLabel}…`);
      try {
        const buf = await blob.arrayBuffer();
        const data64 = bufferToBase64(buf);
        const promptText = `Vaistas: ${card.name}\n${AI_FULL_LEAFLET_PROMPT}`;
        let rawReply = "";
        if (hasGemini) {
          rawReply = await root.callGemini([{ inline_data: { mime_type: mediaType, data: data64 } }, { text: promptText }], 4096);
        } else {
          const block = mediaType === "application/pdf"
            ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: data64 } }
            : { type: "image", source: { type: "base64", media_type: mediaType, data: data64 } };
          rawReply = await root.callClaude([block, { type: "text", text: promptText }], 4000);
        }
        const { leafletData, withdrawalDraft } = parseAiFullLeafletJson(rawReply, {
          cattleOnly: false,
          fileName,
          sourceMethod: hasGemini ? "gemini" : "claude"
        });
        if(!isActive())return false;
        if(identity&&leafletData?.registration_number&&root.vetEmaDocuments?.reg(leafletData.registration_number)!==identity.base){setStatus("PDF registracijos numeris nesutampa — informacija nepriskirta.","#b91c1c");return false;}
        if (leafletData) {
          renderLeafletDataSummary(doc, summaryBox, leafletData, true);
          if (typeof root.stageCatalogLeafletData === "function") root.stageCatalogLeafletData(leafletData);
        }
        if (withdrawalDraft.length && typeof root.applyCatalogWithdrawalDraft === "function") {
          root.applyCatalogWithdrawalDraft(withdrawalDraft, providerLabel, { replaceLocalDraft: true, replaceManualDraft: true, draftOrigin: "ai" });
          renderLocalUnclearFindings(doc, localFindingsBox, []);
        }
        if (!leafletData && !withdrawalDraft.length) {
          setStatus("DI nepavyko atpažinti duomenų šiame faile.", "#975a16");
          return false;
        }
        setStatus(`Iš ${providerLabel} paruošta visa kortelė${withdrawalDraft.length ? ` ir ${withdrawalDraft.length} išlaukų eilutės` : ""}. Peržiūrėk ir paspausk „Išsaugoti preparato kortelę“.`, "#1b6e32");
        return true;
      } catch (err) {
        setStatus("DI nuskaitymas nepavyko: " + (err?.message || "klaida"), "#b91c1c");
        return false;
      } finally {
        aiFillBtn.disabled = uploadBtn.disabled = false;
      }
    };

    aiFillBtn.onclick = () => {
      if (!currentSavedEntry?.blob) {
        setStatus("Pirmiausia įkelk PDF lapelį mygtuku „2. Įkelti PDF“.", "#975a16");
        return;
      }
      runAiExtraction(currentSavedEntry.blob, currentSavedEntry.originalName || currentSavedEntry.name || "lapelis.pdf", "application/pdf");
    };

    fileInput.onchange = async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file||token!==renderSeq||identityConflict) return;
      clearManualPreview();
      uploadBtn.disabled = true;
      try {
        if (file.size > 10 * 1024 * 1024) throw new Error("Failas per didelis (maks. 10 MB).");
        const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);

        if (!isPdf) {
          const mediaType = file.type && file.type.startsWith("image/") ? file.type : "image/jpeg";
          await runAiExtraction(file, file.name, mediaType);
          return;
        }

        if (await file.slice(0, 5).text() !== "%PDF-") throw Error("Failas neatpažintas kaip PDF.");
        if (token !== renderSeq) return;
        showManualPreview(file);
        let verifiedLocalText=null;
        if(identity&&typeof root.prepExtractPdf==="function"){
          try{verifiedLocalText=await root.prepExtractPdf(file);}catch{}
          if(token!==renderSeq)return;
          const parsedReg=verifiedLocalText?.match(/\b(?:LT|EU)\/\d+\/\d+\/\d+(?:\/\d+(?:-\d+)?)?/i)?.[0];
          if(parsedReg&&root.vetEmaDocuments?.reg(parsedReg)!==identity.base){setStatus("PDF registracijos numeris nesutampa — failas nepriskirtas.","#b91c1c");return;}
          if(!parsedReg&&!root.confirm("PDF tekste nerastas registracijos numeris. Ar patikrinai, kad dokumentas skirtas būtent "+identity.name+" ("+identity.code+")?"))return;
        }
        setStatus("Išsaugomas PDF lapelis įrenginyje…");
        const savedEntry = await saveLeafletPdf(recId, file);
        if(token!==renderSeq)return;
        let cloudMeta = currentCloudMeta;
        let r2Note = "";

        try {
          setStatus("Įkeliama PDF kopija į tavo privačią R2 saugyklą (kitiems įrenginiams)…");
          const uploaded = await uploadLeafletToR2(file);
          if(token!==renderSeq)return;
          if (uploaded) {
            cloudMeta = uploaded;
            if (typeof root.stageCatalogPdfMeta === "function") root.stageCatalogPdfMeta(uploaded);
            r2Note = " ir R2 debesyje";
          }
        } catch {
          r2Note = " (į R2 debesį dabar nepavyko įkelti – liko šiame įrenginyje)";
        }

        if (savedEntry) drawSavedLeaflet(savedEntry, cloudMeta);

        if (typeof root.prepExtractPdf === "function") {
          setStatus(`PDF išsaugotas${r2Note}. Nemokamai nuskaitomas tekstas vietoje…`);
          try {
            const pdfText = verifiedLocalText??await root.prepExtractPdf(file);
            const { leafletData, withdrawalDraft, unclearFindings } = parseLocalLeafletText(pdfText, { fileName: file.name });
            if(token!==renderSeq)return;
            if(identity&&leafletData?.registration_number&&root.vetEmaDocuments?.reg(leafletData.registration_number)!==identity.base){setStatus("PDF teksto registracijos numeris nesutampa — klinikiniai duomenys nepriskirti.","#b91c1c");return;}
            renderLocalUnclearFindings(doc, localFindingsBox, unclearFindings);
            if (leafletData) {
              renderLeafletDataSummary(doc, summaryBox, leafletData, true);
              if (typeof root.stageCatalogLeafletData === "function") root.stageCatalogLeafletData(leafletData);
            }
            if (withdrawalDraft.length && typeof root.applyCatalogWithdrawalDraft === "function") {
              root.applyCatalogWithdrawalDraft(withdrawalDraft, "nemokamo PDF skaitytuvo", { draftOrigin: "local-pdf" });
            }
            if (leafletData || withdrawalDraft.length) {
              setStatus(`PDF išsaugotas${r2Note} ir nemokamai nuskaitytas! Jei nori dar išsamesnio užpildymo, paspausk „Užpildyti viską su DI“, o pabaigęs spausk „Išsaugoti preparato kortelę“.`, "#1b6e32");
              return;
            }
          } catch {
            // Skenuotas PDF
          }
        }

        setStatus(`PDF lapelis išsaugotas${r2Note}. Norėdamas užpildyti kortelę ir išlaukas, paspausk „Užpildyti viską su DI“ ir tada „Išsaugoti preparato kortelę“.`, "#1e40af");
      } catch (err) {
        setStatus("Nepavyko: " + (err?.message || "klaida"), "#b91c1c");
      } finally {
        uploadBtn.disabled = false;
        fileInput.value = "";
      }
    };

    // EMA documents are only retrieved for a previously confirmed official product.
    const emaRecord = !identityConflict&&emaExactRow ? {id: emaExactRow.id, code: emaExactRow.code, name: emaExactRow.name} : null;
    const emaKey = typeof medicineCardKey === "string" ? medicineCardKey : "";
    const emaCurrent = () => {
      if(token!==renderSeq||!emaKey||medicineCardKey!==emaKey||typeof prepEligible!=="function"||!prepEligible(root.loadM(),emaKey)||!emaRecord)return false;
      const live=root.loadM().catalog[emaKey], liveId=confirmedCatalogIdentity(live);
      return identity ? !!liveId&&liveId.id===identity.id&&liveId.base===identity.base :
        !live?.registryId&&!live?.preparationDescription?.record&&String(live?.leafletData?.registration_number||"")===savedRegistration;
    };
    if (root.vetEmaDocuments && emaCurrent()) {
      const queued = root.vetEmaReview?.current?.() === emaKey;
      const vmvtVersion = JSON.stringify([emaRecord.id, emaRecord.code, emaExactRow.revision || "",
        emaRecord.name, emaExactRow.form, emaExactRow.atcvet, emaExactRow.legal, emaExactRow.status]);
      const needsVmvtConfirmation = queued && (!card.leafletData || card.registryReview?.pending) &&
        card.emaVmvtConfirmation?.version !== vmvtVersion;
      const reviewIsCurrent = () => emaCurrent() && (!queued || root.vetEmaReview?.current?.() === emaKey);
      const mountEma = autoFirst => root.vetEmaDocuments.mount(panel, {
        record: emaRecord,
        isCurrent: reviewIsCurrent,
        autoList: true,
        autoFirst,
        onImport: async (file, source, mode="reader") => {
          if (!reviewIsCurrent() || String(recId) !== source.productId) throw Error("Kortelės tapatybė pasikeitė arba naudojamas bendras PDF. Nieko neįrašyta.");
          if (uploadBtn.disabled || aiFillBtn.disabled) throw Error("Palauk, kol baigsis kitas PDF veiksmas.");
          uploadBtn.disabled = aiFillBtn.disabled = true;
          try {
          const stagePdf = () => {
            root.stageCatalogEmaFile(async () => {
              const uploaded = await uploadLeafletToR2(file);
              if (!uploaded?.hash) throw Error("EMA PDF nepavyko įrašyti į R2.");
              try { await saveLeafletPdf(recId, file); } catch { /* The R2 copy is sufficient. */ }
              return {...uploaded, ...source};
            });
          };
          if(mode==="ai"){
            if(!(await runAiExtraction(file,file.name,"application/pdf",reviewIsCurrent)))throw Error(statusLine.textContent || "DI nuskaitymas nepavyko. Gali rinktis vietinį skaitytuvą.");
            if (!reviewIsCurrent()) throw Error("Perjungta kita kortelė.");
            stagePdf();
            return true;
          }
          if(typeof root.prepExtractPdf==="function"){
            try{
              setStatus("EMA PDF skaitomas vietoje…");
              const pdfText=await root.prepExtractPdf(file);
              if(!reviewIsCurrent())throw Error("Kortelė pasikeitė.");
              const {leafletData,withdrawalDraft,unclearFindings}=parseLocalLeafletText(pdfText,{fileName:file.name});
              if(leafletData?.registration_number&&root.vetEmaDocuments.reg(leafletData.registration_number)!==root.vetEmaDocuments.reg(emaRecord.code))throw Error("PDF teksto registracijos numeris nesutampa.");
              renderLocalUnclearFindings(doc, localFindingsBox, unclearFindings);
              if(leafletData){renderLeafletDataSummary(doc,summaryBox,leafletData,true);root.stageCatalogLeafletData?.(leafletData);}
              if(withdrawalDraft.length)root.applyCatalogWithdrawalDraft?.(withdrawalDraft,"EMA PDF vietinis nuskaitymas",{draftOrigin:"local-pdf"});
              if(leafletData||withdrawalDraft.length){stagePdf();setStatus("EMA PDF nuskaitytas. Patikrink siūlomus laukus ir išsaugok kortelę; trūkstamus laukus galima pildyti su DI.","#1b6e32");return true;}
            }catch(err){throw Error("Vietinis nuskaitymas nepavyko: "+(err?.message||"klaida"));}
          }
          setStatus("Vietinis skaitytuvas neparuošė laukų. Gali rinktis DI arba įvesti juos ranka.", "#975a16");
          return false;
          } finally { uploadBtn.disabled = aiFillBtn.disabled = false; }
        },
        onReview: () => {
          summaryBox.scrollIntoView?.({ block: "start" });
        },
        onSave: async () => {
          if (!reviewIsCurrent()) return "Perjungta kita preparato kortelė.";
          const save = doc.getElementById("med-card-save");
          if (!save || save.disabled) return "Kortelės redagavimas užrakintas. Patikrink oficialaus registro aprašo būseną.";
          await save.onclick();
          const error = doc.getElementById("med-card-msg")?.querySelector(".msg.err, .msg.warn");
          return error?.textContent || "";
        }
      });
      if (needsVmvtConfirmation) {
        const review = doc.createElement("div");
        review.className = "msg warn";
        const details = doc.createElement("p");
        details.textContent = ["VMVT: " + emaRecord.name, emaRecord.code, emaExactRow.form,
          emaExactRow.atcvet ? "ATCvet " + emaExactRow.atcvet : "", emaExactRow.legal, emaExactRow.status].filter(Boolean).join(" • ");
        review.appendChild(details);
        const confirmVmvt = doc.createElement("button");
        confirmVmvt.type = "button";
        confirmVmvt.textContent = "Išsaugoti VMVT kortelę ir atidaryti EMA PDF";
        const feedback = doc.createElement("p");
        feedback.setAttribute("role", "status");
        confirmVmvt.onclick = () => {
          if (!reviewIsCurrent()) return;
          if (typeof medicineCardDirty !== "undefined" && medicineCardDirty) {
            feedback.textContent = "Pirmiausia išsaugok pradėtus kortelės pakeitimus ir grįžk prie EMA eilės.";
            return;
          }
          confirmVmvt.disabled = true;
          try {
            const db = root.loadM();
            const live = db.catalog[emaKey];
            const current = confirmedCatalogIdentity(live);
            if (!current || current.id !== emaRecord.id || current.base !== root.vetEmaDocuments.reg(emaRecord.code)) {
              throw Error("Vaisto tapatybė pasikeitė. Atnaujink VMVT peržiūrą.");
            }
            const now = new Date().toISOString();
            live.registryId = emaRecord.id;
            live.regNumber = emaRecord.code;
            live.registryOfficialName = emaRecord.name;
            live.registryForm = emaExactRow.form || live.registryForm || "";
            live.registryStatus = emaExactRow.status;
            live.registryLegal = emaExactRow.legal || live.registryLegal || "";
            live.registryCatalog = {
              ...live.registryCatalog,
              ...(emaExactRow.revision ? { revision: emaExactRow.revision } : {}),
              atcvet: emaExactRow.atcvet || live.registryCatalog?.atcvet || "",
              legal: live.registryLegal,
              checkedAt: now
            };
            live.emaVmvtConfirmation = { version: vmvtVersion, confirmedAt: now };
            live.updated_at = now;
            root.persist(STORE_M, db);
          } catch (e) {
            feedback.textContent = "VMVT kortelės išsaugoti nepavyko. " + (e.message || "");
            confirmVmvt.disabled = false;
            return;
          }
          review.className = "msg ok";
          details.textContent = "VMVT kortelė išsaugota. Atidaromas to paties preparato EMA PDF.";
          confirmVmvt.remove();
          feedback.textContent = "";
          root.vetEmaReview.takeAutoFirst(emaKey);
          mountEma(true);
        };
        review.appendChild(confirmVmvt);
        review.appendChild(feedback);
        panel.appendChild(review);
      } else {
        mountEma(queued && (root.vetEmaReview.takeAutoFirst(emaKey) || root.vetEmaDocuments.hasPreview(emaRecord.id, emaRecord.code)));
      }
    }else if(root.vetEmaReview?.current?.()===emaKey){
      const notice=doc.createElement("p");notice.className="msg warn";
      notice.textContent="EMA PDF automatiškai negautas: trūksta vienareikšmio VMVT registracijos numerio ir ID arba šio vaisto prieiga netinka. Patikrink VMVT atitikmenį; prireikus šį vaistą eilėje praleisk.";
      panel.appendChild(notice);
    }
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
    parseLocalLeafletText,
    parseAiWithdrawalJson,
    parseAiFullLeafletJson,
    confirmedCatalogIdentity,
    findReusableCardMatches,
    buildCatalogWithdrawalDraft,
    buildUpdWithdrawalDraft,
    buildCandidateQueries,
    cleanSearchTermForVmvt,
    buildVmvtUrl,
    extractDirectUpdId,
    rowFromPreparationDescription,
    downloadAllLeafletsZip,
    renderCatalogWithdrawalAssist
  });
})(globalThis);
