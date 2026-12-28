/* ===== v3.0 III ETAPAS: Adaptyvus galvijų diagnozių katalogas ir 4 dalių tešmens ketvirčių schema ===== */
(function initDiagnosesUdder(root){
  "use strict";

  const CATTLE_GROUPS = Object.freeze([
    { id: "cow", label: "Karvė" },
    { id: "calf", label: "Veršelis (<6 mėn.)" },
    { id: "heifer", label: "Telyčia (6–24 mėn.)" },
    { id: "bull", label: "Bulius / buliukas" }
  ]);

  const QUARTERS_ORDER = Object.freeze(["KP", "DP", "KU", "DU"]);
  const QUARTER_LABELS = Object.freeze({
    KP: "kairysis priekinis",
    DP: "dešinysis priekinis",
    KU: "kairysis užpakalinis",
    DU: "dešinysis užpakalinis"
  });

  // Pilnas adaptyvus galvijų diagnozių katalogas (TOP dažniausios + gilesnės pagal kategorijas)
  const DIAGNOSES_CATALOG = Object.freeze([
    // --- KARVĖ (cow) TOP ---
    { id: "mastit_klin", label: "Klinikinis mastitas", keyword: "mastit", condition: "Vidutinė", prophylaxis: false, category: "Tešmuo", udder: true, groups: ["cow", "heifer"], topGroups: ["cow"] },
    { id: "mastit_subklin", label: "Subklinikinis mastitas", keyword: "mastit", condition: "Patenkinama", prophylaxis: false, category: "Tešmuo", udder: true, groups: ["cow"], topGroups: ["cow"] },
    { id: "uztrukinim_sel", label: "Selektyvus užtrūkinimas (be antibiotikų)", keyword: "uztrukinim", condition: "Kliniškai sveikas", prophylaxis: true, category: "Tešmuo", udder: true, groups: ["cow"], topGroups: ["cow"] },
    { id: "placenta_ret", label: "Nuovalų susilaikymas", keyword: "placenta", condition: "Patenkinama", prophylaxis: false, category: "Reprodukcija", udder: false, groups: ["cow"], topGroups: ["cow"] },
    { id: "metrit_um", label: "Ūminis metritas", keyword: "metrit", condition: "Vidutinė", prophylaxis: false, category: "Reprodukcija", udder: false, groups: ["cow"], topGroups: ["cow"] },
    { id: "pareze_hipo", label: "Parezė po veršiavimosi (Hipokalcemija)", keyword: "parez", condition: "Sunki", prophylaxis: false, category: "Apykaita / virškinimas", udder: false, groups: ["cow"], topGroups: ["cow"] },

    // --- KARVĖ (cow) GILESNĖS: Tešmuo ---
    { id: "mastit_katar", label: "Ūminis katarinis mastitas", keyword: "mastit", condition: "Vidutinė", prophylaxis: false, category: "Tešmuo", udder: true, groups: ["cow"], topGroups: [] },
    { id: "mastit_pul", label: "Ūminis pūlingas / fibrininis mastitas", keyword: "mastit", condition: "Vidutinė", prophylaxis: false, category: "Tešmuo", udder: true, groups: ["cow"], topGroups: [] },
    { id: "mastit_let", label: "Lėtinis mastitas", keyword: "mastit", condition: "Patenkinama", prophylaxis: false, category: "Tešmuo", udder: true, groups: ["cow"], topGroups: [] },
    { id: "tesm_trauma", label: "Tešmens / spenio trauma", keyword: "spen", condition: "Patenkinama", prophylaxis: false, category: "Tešmuo", udder: true, groups: ["cow", "heifer"], topGroups: [] },

    // --- KARVĖ (cow) GILESNĖS: Reprodukcija ---
    { id: "endometrit_let", label: "Lėtinis endometritas", keyword: "endometrit", condition: "Patenkinama", prophylaxis: false, category: "Reprodukcija", udder: false, groups: ["cow"], topGroups: [] },
    { id: "piometra", label: "Piometra", keyword: "metrit", condition: "Patenkinama", prophylaxis: false, category: "Reprodukcija", udder: false, groups: ["cow"], topGroups: [] },
    { id: "kiausid_cista", label: "Kiaušidžių cista / hipofunkcija", keyword: "kiausid", condition: "Kliniškai sveikas", prophylaxis: true, category: "Reprodukcija", udder: false, groups: ["cow", "heifer"], topGroups: [] },
    { id: "versingum_tyr", label: "Veršingumo tyrimas", keyword: "versingum", condition: "Kliniškai sveikas", prophylaxis: true, category: "Reprodukcija", udder: false, groups: ["cow", "heifer"], topGroups: ["heifer"] },
    { id: "rujos_sinchr", label: "Rujos sinchronizacija", keyword: "rujos", condition: "Kliniškai sveikas", prophylaxis: true, category: "Reprodukcija", udder: false, groups: ["cow", "heifer"], topGroups: [] },

    // --- APYKAITA / VIRŠKINIMAS ---
    { id: "ketoze", label: "Ketozė", keyword: "ketoz", condition: "Patenkinama", prophylaxis: false, category: "Apykaita / virškinimas", udder: false, groups: ["cow"], topGroups: [] },
    { id: "atonija", label: "Didžiojo prieskrandžio atonija", keyword: "atonij", condition: "Patenkinama", prophylaxis: false, category: "Apykaita / virškinimas", udder: false, groups: ["cow", "heifer", "bull"], topGroups: [] },
    { id: "acidoze", label: "Didžiojo prieskrandžio acidozė", keyword: "acidoz", condition: "Vidutinė", prophylaxis: false, category: "Apykaita / virškinimas", udder: false, groups: ["cow", "heifer", "bull"], topGroups: [] },
    { id: "timpanija_dp", label: "Didžiojo prieskrandžio timpanija", keyword: "timpanij", condition: "Vidutinė", prophylaxis: false, category: "Apykaita / virškinimas", udder: false, groups: ["cow", "heifer", "bull"], topGroups: [] },
    { id: "sliuzo_disl", label: "Šliužo dislokacija", keyword: "dislokacij", condition: "Vidutinė", prophylaxis: false, category: "Apykaita / virškinimas", udder: false, groups: ["cow"], topGroups: [] },

    // --- GALŪNĖS ---
    { id: "mortellaro", label: "Tarpupirščio dermatitas (Mortellaro)", keyword: "dermatit", condition: "Patenkinama", prophylaxis: false, category: "Galūnės", udder: false, groups: ["cow", "heifer", "bull"], topGroups: [] },
    { id: "panaricium", label: "Tarpupirščio flegmona (Panaricium)", keyword: "flegmon", condition: "Vidutinė", prophylaxis: false, category: "Galūnės", udder: false, groups: ["cow", "heifer"], topGroups: [] },
    { id: "flegmona_bul", label: "Tarpupirščio flegmona / nagų pažeidimas", keyword: "flegmon", condition: "Vidutinė", prophylaxis: false, category: "Galūnės", udder: false, groups: ["bull"], topGroups: ["bull"] },
    { id: "nagos_opa", label: "Nagos pado opa", keyword: "nag", condition: "Patenkinama", prophylaxis: false, category: "Galūnės", udder: false, groups: ["cow", "heifer", "bull"], topGroups: [] },
    { id: "laminitas", label: "Laminitas", keyword: "laminit", condition: "Vidutinė", prophylaxis: false, category: "Galūnės", udder: false, groups: ["cow", "heifer", "bull"], topGroups: [] },
    { id: "nagu_tvark", label: "Profilaktinis nagų tvarkymas", keyword: "nagu_tvarkym", condition: "Kliniškai sveikas", prophylaxis: true, category: "Galūnės", udder: false, groups: ["cow", "heifer", "bull"], topGroups: [] },

    // --- VERŠELIS (calf) ir KVĖPAVIMO / VIRŠKINIMO / KITI ---
    { id: "dispepsija", label: "Ūminė dispepsija / diarėja", keyword: "diarej", condition: "Vidutinė", prophylaxis: false, category: "Virškinimas", udder: false, groups: ["calf"], topGroups: ["calf"] },
    { id: "bronchopneum", label: "Bronchopneumonija", keyword: "pneumon", condition: "Vidutinė", prophylaxis: false, category: "Kvėpavimo takai", udder: false, groups: ["calf", "heifer", "bull", "cow"], topGroups: ["calf", "heifer", "bull"] },
    { id: "omfalitas", label: "Omfalitas (bambos uždegimas)", keyword: "omfalit", condition: "Patenkinama", prophylaxis: false, category: "Kitos ligos", udder: false, groups: ["calf"], topGroups: ["calf"] },
    { id: "ragu_salinim", label: "Ragų užuomazgų šalinimas", keyword: "ragu_salinim", condition: "Kliniškai sveikas", prophylaxis: true, category: "Profilaktika", udder: false, groups: ["calf"], topGroups: ["calf"] },
    { id: "kriptosporid", label: "Kriptosporidiozė", keyword: "kriptosporid", condition: "Vidutinė", prophylaxis: false, category: "Virškinimas", udder: false, groups: ["calf"], topGroups: [] },
    { id: "kokcidioze", label: "Kokcidiozė", keyword: "kokcidioz", condition: "Vidutinė", prophylaxis: false, category: "Virškinimas", udder: false, groups: ["calf"], topGroups: [] },
    { id: "timpanija_vers", label: "Timpanija", keyword: "timpanij", condition: "Vidutinė", prophylaxis: false, category: "Virškinimas", udder: false, groups: ["calf"], topGroups: [] },
    { id: "artritas", label: "Artritas / poliartritas", keyword: "artrit", condition: "Vidutinė", prophylaxis: false, category: "Galūnės", udder: false, groups: ["calf"], topGroups: [] },
    { id: "trichofitija", label: "Trichofitija (grybelis)", keyword: "trichofit", condition: "Patenkinama", prophylaxis: false, category: "Oda", udder: false, groups: ["calf", "heifer", "bull"], topGroups: [] },

    // --- BULIUS / KITI ---
    { id: "urolitiaze", label: "Šlapimo pūslės akmenligė (urolitiazė)", keyword: "urolit", condition: "Sunki", prophylaxis: false, category: "Kitos ligos", udder: false, groups: ["bull"], topGroups: [] },
    { id: "trauma_zaizda", label: "Trauma / žaizda", keyword: "traum", condition: "Patenkinama", prophylaxis: false, category: "Kitos ligos", udder: false, groups: ["bull", "cow", "heifer", "calf"], topGroups: [] },
    { id: "aktinomikoze", label: "Aktinomikozė", keyword: "aktinomik", condition: "Patenkinama", prophylaxis: false, category: "Kitos ligos", udder: false, groups: ["bull", "cow", "heifer"], topGroups: [] },
    { id: "kastracija", label: "Kastracija", keyword: "kastracij", condition: "Kliniškai sveikas", prophylaxis: true, category: "Profilaktika", udder: false, groups: ["bull", "calf"], topGroups: ["bull"] },

    // --- BENDRA PROFILAKTIKA ---
    { id: "vakcinacija", label: "Vakcinacija", keyword: "vakcinacij", condition: "Kliniškai sveikas", prophylaxis: true, category: "Profilaktika", udder: false, groups: ["cow", "calf", "heifer", "bull"], topGroups: ["calf", "heifer"] },
    { id: "dehelmint", label: "Dehelmintizacija", keyword: "dehelmintizacij", condition: "Kliniškai sveikas", prophylaxis: true, category: "Profilaktika", udder: false, groups: ["cow", "calf", "heifer", "bull"], topGroups: ["calf", "heifer", "bull"] },
    { id: "dezinsekcija", label: "Dezinsekcija / apsauga nuo ektoparazitų", keyword: "dezinsekcij", condition: "Kliniškai sveikas", prophylaxis: true, category: "Profilaktika", udder: false, groups: ["cow", "calf", "heifer", "bull"], topGroups: ["heifer", "bull"] }
  ]);

  function normStr(v){ return String(v ?? "").trim(); }

  function isCattleSpecies(speciesText, speciesSexText, categoryVal){
    const cat = normStr(categoryVal).toLowerCase();
    if(cat){
      if(cat.startsWith("cattle")) return true;
      return false;
    }
    const combined = `${normStr(speciesText)} ${normStr(speciesSexText)}`.toLowerCase();
    if(!combined.trim()) return true; // numatytoji programos rūšis – galvijai, jei dar neįvesta kita rūšis
    if(/kiaul|parš|pars|višt|vist|kalakut|paukšt|paukst|av[iy]|ožk|ozk|arkl|kumel|žirg|zirg|triuš|trius|šun|sun|kat[ėe]|žuv|zuv|audin|lap[ėe]/i.test(combined)){
      return false;
    }
    return /galvij|karv|bul|telyč|telyc|verš|vers|bov|cattle/i.test(combined);
  }

  function parseAgeMonthsFromAny(ageVal, ageText){
    if(ageVal !== null && ageVal !== undefined && ageVal !== "" && Number.isFinite(Number(ageVal))){
      return Number(ageVal);
    }
    const s = normStr(ageText).toLowerCase();
    if(!s) return null;
    if(/virš\s*2\s*met|virs\s*2\s*met/i.test(s)) return 30;
    const mMet = s.match(/(\d+(?:[.,]\d+)?)\s*m\b|(\d+(?:[.,]\d+)?)\s*met/);
    if(mMet){
      const n = Number((mMet[1] || mMet[2]).replace(",", "."));
      if(Number.isFinite(n)) return n * 12;
    }
    const mMen = s.match(/(\d+(?:[.,]\d+)?)\s*mėn|(\d+(?:[.,]\d+)?)\s*men/);
    if(mMen){
      const n = Number((mMen[1] || mMen[2]).replace(",", "."));
      if(Number.isFinite(n)) return n;
    }
    const mPlain = s.match(/^(\d+(?:[.,]\d+)?)$/);
    if(mPlain){
      const n = Number(mPlain[1].replace(",", "."));
      if(Number.isFinite(n)) return n;
    }
    return null;
  }

  function detectCattleGroup(info){
    const obj = info || {};
    if(!isCattleSpecies(obj.species, obj.speciesSexText, obj.categoryVal)) return null;
    const sexTxt = `${normStr(obj.sex)} ${normStr(obj.speciesSexText)}`.toLowerCase();
    const ageM = parseAgeMonthsFromAny(obj.ageMonths, obj.ageText);
    const calvings = Number(obj.calvings || 0);

    // 1. Veršelis: amžius iki 6 mėn. (bet kokia lytis)
    if(ageM !== null && ageM < 6) return "calf";
    if(ageM === null && /veršel|versel|jaunikl/i.test(sexTxt)) return "calf";

    const isMale = /patin|buli|kastrat|\bvyr\b|\bm\b/i.test(sexTxt) && !/patel|karv|telyč|telyc/i.test(sexTxt);
    // 4. Bulius / buliukas: patinas > 6 mėn. (arba >= 6 mėn.)
    if(isMale) return "bull";

    // 2. Karvė: patelė > 24 mėn. arba >= 1 apsiveršiavimas
    if(calvings >= 1 || /karv[ėe]|melžiam|melziam|užtrūk|uztruk/i.test(sexTxt)) return "cow";
    if(ageM !== null && ageM > 24) return "cow";

    // 3. Telyčia: patelė 6–24 mėn. (neapsiveršiavusi)
    if(ageM !== null && ageM >= 6 && ageM <= 24) return "heifer";
    if(/telyč|telyc/i.test(sexTxt)) return "heifer";

    return "cow";
  }

  function getTopDiagnosesForGroup(groupId){
    if(!groupId) return [];
    return DIAGNOSES_CATALOG.filter(d => Array.isArray(d.topGroups) && d.topGroups.includes(groupId));
  }

  function getCatalogForGroup(groupId, query){
    const q = normStr(query).toLowerCase();
    const matchQ = d => !q || d.label.toLowerCase().includes(q) || d.keyword.toLowerCase().includes(q) || d.category.toLowerCase().includes(q);
    const suitable = DIAGNOSES_CATALOG.filter(d => (!groupId || d.groups.includes(groupId)) && matchQ(d));
    const other = groupId ? DIAGNOSES_CATALOG.filter(d => !d.groups.includes(groupId) && matchQ(d)) : [];
    // Pašalinam fiziologiškai netinkančias (tešmuo / reprodukcija buliui ar veršeliui) iš numatyto sąrašo
    const isPhysiologicallyIncompatible = d => {
      if(groupId === "bull" && (d.udder || d.category === "Reprodukcija" || d.id === "pareze_hipo" || d.id === "ketoze")) return true;
      if(groupId === "calf" && (d.udder || d.category === "Reprodukcija" || d.id === "pareze_hipo" || d.id === "ketoze")) return true;
      return false;
    };
    const filteredOther = other.filter(d => !isPhysiologicallyIncompatible(d));
    return { suitable, other: filteredOther };
  }

  function findCatalogDiagnosisByText(diagText){
    const t = normStr(diagText).toLowerCase();
    if(!t) return null;
    const base = stripUdderQuartersFromDiagnosis(t).toLowerCase();
    return DIAGNOSES_CATALOG.find(d => d.label.toLowerCase() === base || base.startsWith(d.label.toLowerCase())) || null;
  }

  // ===== Tešmens ketvirčių logika =====
  function isUdderDiagnosis(diagText){
    return /mastit|tešmen|tesmen|spen|užtrūkinim|uztrukinim/i.test(normStr(diagText));
  }

  function normalizeUdderQuarters(list){
    const set = new Set((Array.isArray(list) ? list : []).map(x => normStr(x).toUpperCase()).filter(x => QUARTERS_ORDER.includes(x)));
    return QUARTERS_ORDER.filter(q => set.has(q));
  }

  function formatUdderQuartersText(quarters){
    const normList = normalizeUdderQuarters(quarters);
    if(!normList.length) return "";
    const names = normList.map(q => QUARTER_LABELS[q]);
    return `${names.join(", ")} ${normList.length === 1 ? "ketvirtis" : "ketvirčiai"}`;
  }

  const UDDER_SUFFIX_RE = /\s*\((?:(?:kairysis|dešinysis)\s+(?:priekinis|užpakalinis)(?:\s*,\s*)?)+\s+ketvir(?:tis|čiai|ciai)\)\s*$/i;

  function stripUdderQuartersFromDiagnosis(diagText){
    return normStr(diagText).replace(UDDER_SUFFIX_RE, "").trim();
  }

  function applyUdderQuartersToDiagnosis(diagText, quarters){
    const base = stripUdderQuartersFromDiagnosis(diagText);
    const suffix = formatUdderQuartersText(quarters);
    if(!base) return suffix ? `(${suffix})` : "";
    return suffix ? `${base} (${suffix})` : base;
  }

  function parseUdderQuartersFromDiagnosis(diagText){
    const m = normStr(diagText).match(UDDER_SUFFIX_RE);
    if(!m) return [];
    const inner = m[0].toLowerCase();
    const out = [];
    if(inner.includes("kairysis priekinis")) out.push("KP");
    if(inner.includes("dešinysis priekinis")) out.push("DP");
    if(inner.includes("kairysis užpakalinis")) out.push("KU");
    if(inner.includes("dešinysis užpakalinis")) out.push("DU");
    return out;
  }

  // ===== SVG ketvirčių schema (96x96 interaktyvi ir 22x22 miniatiūra) =====
  const SVG_NS = "http://www.w3.org/2000/svg";
  const SECTOR_PATHS = Object.freeze({
    // R=44, centras (48,48) -> 96x96 viewBox
    KP: { d: "M 48 48 L 4 48 A 44 44 0 0 1 48 4 Z", tx: 30, ty: 33 },
    DP: { d: "M 48 48 L 48 4 A 44 44 0 0 1 92 48 Z", tx: 66, ty: 33 },
    KU: { d: "M 48 48 L 48 92 A 44 44 0 0 1 4 48 Z", tx: 30, ty: 69 },
    DU: { d: "M 48 48 L 92 48 A 44 44 0 0 1 48 92 Z", tx: 66, ty: 69 }
  });

  function createUdderQuarterSvg(selectedQuarters, onToggle, opts){
    const options = opts || {};
    const size = Number(options.size || 96);
    const interactive = typeof onToggle === "function";
    const showLabels = options.showLabels !== false;
    const active = new Set(normalizeUdderQuarters(selectedQuarters));

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 96 96");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("role", interactive ? "group" : "img");
    const ariaText = active.size ? `Pažymėti ketvirčiai: ${[...active].join(", ")}` : "Tešmens ketvirčiai nepažymėti";
    svg.setAttribute("aria-label", ariaText);
    svg.style.cssText = `display:inline-block;vertical-align:middle;flex-shrink:0;user-select:none;${interactive ? "cursor:pointer;" : ""}`;

    for(const q of QUARTERS_ORDER){
      const cfg = SECTOR_PATHS[q];
      const isSel = active.has(q);
      const g = document.createElementNS(SVG_NS, "g");
      if(interactive){
        g.setAttribute("data-quarter", q);
        g.setAttribute("tabindex", "0");
        g.setAttribute("role", "button");
        g.setAttribute("aria-pressed", isSel ? "true" : "false");
        g.setAttribute("aria-label", `${q} (${QUARTER_LABELS[q]})`);
        g.onclick = (e) => { e.preventDefault(); e.stopPropagation(); onToggle(q); };
        g.onkeydown = (e) => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); onToggle(q); } };
      }

      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", cfg.d);
      path.setAttribute("fill", isSel ? "#111827" : "#ffffff");
      path.setAttribute("stroke", "#1e293b");
      path.setAttribute("stroke-width", size <= 28 ? "4" : "2");
      g.appendChild(path);

      if(showLabels){
        const text = document.createElementNS(SVG_NS, "text");
        text.setAttribute("x", String(cfg.tx));
        text.setAttribute("y", String(cfg.ty));
        text.setAttribute("text-anchor", "middle");
        text.setAttribute("dominant-baseline", "central");
        text.setAttribute("fill", isSel ? "#ffffff" : "#111827");
        text.setAttribute("font-size", "13");
        text.setAttribute("font-weight", "700");
        text.setAttribute("font-family", "system-ui,-apple-system,sans-serif");
        text.style.pointerEvents = "none";
        text.textContent = q;
        g.appendChild(text);
      }

      svg.appendChild(g);
    }

    return svg;
  }

  function createUdderMiniSvg(selectedQuarters){
    const normList = normalizeUdderQuarters(selectedQuarters);
    if(!normList.length) return null;
    const svg = createUdderQuarterSvg(normList, null, { size: 22, showLabels: false });
    const title = document.createElementNS(SVG_NS, "title");
    title.textContent = `Pažeisti ketvirčiai: ${normList.join(", ")} (${formatUdderQuartersText(normList)})`;
    svg.appendChild(title);
    svg.style.marginLeft = "5px";
    return svg;
  }

  function createUdderMiniSvgHtml(selectedQuarters, size){
    const normList = normalizeUdderQuarters(selectedQuarters);
    if(!normList.length) return "";
    const px = Number(size || 18);
    const active = new Set(normList);
    const paths = QUARTERS_ORDER.map(q => {
      const cfg = SECTOR_PATHS[q];
      const fill = active.has(q) ? "#111827" : "#ffffff";
      return `<path d="${cfg.d}" fill="${fill}" stroke="#1e293b" stroke-width="4"/>`;
    }).join("");
    const lbl = `${normList.join(", ")} (${formatUdderQuartersText(normList)})`;
    return `<svg viewBox="0 0 96 96" width="${px}" height="${px}" role="img" aria-label="${lbl}" style="display:inline-block;vertical-align:middle;margin-left:4px;"><title>${lbl}</title>${paths}</svg>`;
  }

  // ===== Intramaminių vaistų atpažinimas ir proporcingas paskirstymas =====
  function isIntramammaryMedicine(medCard, batch, routeText){
    const route = normStr(routeText).toLowerCase();
    if(/intramam|į tešmen|i tesmen|tešmen|tesmen|\bimm\b|i\/mm/i.test(route)) return true;

    const atc = normStr(medCard?.atcvet || medCard?.leafletData?.atcvet || "").toUpperCase();
    if(atc.startsWith("QJ51") || atc.startsWith("QJ54")) return true;

    const unit = normStr(batch?.unit || "").toLowerCase();
    if(/švirkšt|svirkst|tūbel|tubel|aplikat/i.test(unit)) return true;

    const cardRoutes = [
      ...(Array.isArray(medCard?.withdrawalRules) ? medCard.withdrawalRules.map(r => r?.route) : []),
      ...(Array.isArray(medCard?.dosingRules) ? medCard.dosingRules.map(r => r?.route) : [])
    ].map(r => normStr(r).toLowerCase()).filter(Boolean);
    if(cardRoutes.length && cardRoutes.every(r => /intramam|į tešmen|i tesmen|tešmen|tesmen|\bimm\b|i\/mm/i.test(r))){
      return true;
    }

    const name = normStr(medCard?.name || batch?.name || "").toLowerCase();
    if((unit === "vnt" || unit === "vnt.") && /intramam|mastit|dc\b|lc\b|tešm|tesm|švirkšt|svirkst|clox|cobactan\s*lc|synulox\s*lc|orbenin|bovaclox|ubros|multimast|mamm|terrexine|mastiplan|cepravin|nafpenzal/i.test(name)){
      return true;
    }
    return false;
  }

  function computeIntramammarySyringesPerDose(quartersByAnimal, animalKeys){
    const keys = Array.isArray(animalKeys) ? animalKeys : [];
    if(keys.length >= 2){
      let sum = 0;
      for(const k of keys){
        const qs = normalizeUdderQuarters(quartersByAnimal && quartersByAnimal[k]);
        sum += Math.max(1, qs.length);
      }
      return sum;
    }
    const singleKey = keys.length === 1 ? keys[0] : "__single__";
    const qs = normalizeUdderQuarters(quartersByAnimal && quartersByAnimal[singleKey]);
    return Math.max(1, qs.length);
  }

  function splitQtyByWeights(totalQty, weights){
    const n = Array.isArray(weights) ? weights.length : 0;
    const total = Number(totalQty) || 0;
    if(n <= 1) return [total];
    const cleanW = weights.map(w => (Number(w) > 0 ? Number(w) : 1));
    const sumW = cleanW.reduce((a, b) => a + b, 0);
    if(!(sumW > 0)) return cleanW.map(() => Math.round((total / n) * 1000) / 1000);
    const out = [];
    let acc = 0;
    for(let i = 0; i < n; i++){
      if(i === n - 1){
        out.push(Math.max(0, Math.round((total - acc) * 1000) / 1000));
      } else {
        const part = Math.round((total * (cleanW[i] / sumW)) * 1000) / 1000;
        out.push(part);
        acc += part;
      }
    }
    return out;
  }

  root.vetDiagnosesUdder = Object.freeze({
    CATTLE_GROUPS,
    QUARTERS_ORDER,
    QUARTER_LABELS,
    DIAGNOSES_CATALOG,
    isCattleSpecies,
    detectCattleGroup,
    getTopDiagnosesForGroup,
    getCatalogForGroup,
    findCatalogDiagnosisByText,
    isUdderDiagnosis,
    normalizeUdderQuarters,
    formatUdderQuartersText,
    stripUdderQuartersFromDiagnosis,
    applyUdderQuartersToDiagnosis,
    parseUdderQuartersFromDiagnosis,
    createUdderQuarterSvg,
    createUdderMiniSvg,
    createUdderMiniSvgHtml,
    isIntramammaryMedicine,
    computeIntramammarySyringesPerDose,
    splitQtyByWeights
  });
})(typeof window !== "undefined" ? window : globalThis);
