/* ============================================================
   METINĖ ANTIMIKROBINIŲ VAISTŲ ATASKAITA (VMVT B1-457, 6 priedas)
   Atitiktis 2027 m. reikalavimams (B1-457 46–48 p. ir 6 priedas,
   Reg. (ES) 2021/578 15 str.):
   - atskiros eilutės pagal preparatą / reg. Nr., pakuotės dydį,
     gyvūno rūšį, kategoriją ir vystymosi etapą;
   - atskiri 3 st. („paskirtas“) ir 4 st. („sunaudotas“, įsk. tęstiniam
     gydymui perduotą kiekį, apskaitytą vaistų žurnale) kiekiai;
   - 48.1 (galvijai, kiaulės, vištos, kalakutai), 48.2 (2026–2028 m.:
     antys/žąsys, avys, ožkos, pelekinės žuvys, arklinių šeima,
     maistiniai triušiai) ir 48.3 (nuo 2029 m.: šunys, katės, kailiniai);
   - vietinis .xlsx (Excel OOXML) eksportas be išorinių bibliotekų.
============================================================ */
(function(){
  "use strict";

  const ANNEX6_COLUMNS = [
    "Veterinarinio vaisto / vaistinio preparato pavadinimas arba registracijos numeris*",
    "Veterinarinio vaisto / vaistinio preparato pakuotės dydis",
    "Gydymui paskirtas veterinarinio vaisto / vaistinio preparato kiekis **",
    "Gydymui sunaudotas veterinarinio vaisto / vaistinio preparato kiekis ***",
    "Gyvūno (-ų) rūšis (-ys), kategorijos ir vystymosi etapai ****",
    "Pakuotės lapelyje nurodytas antimikrobinės medžiagos nesutrumpintas pavadinimas *****"
  ];

  const ANNEX6_FOOTNOTES = [
    "* Nurodomas tikslus veterinarinio vaisto / vaistinio preparato pavadinimas arba registracijos numeris.",
    "** Kiekis, paskirtas išrašant veterinarinį receptą, pagal kurį patys gyvūnų laikytojai įsigyja preparatą.",
    "*** Teikėjo sunaudotas kiekis (įskaitant tęstiniam gydymui laikytojui perduotą kiekį, apskaitytą vaistų žurnale) arba ūkio gydytojo faktiškai sunaudotas kiekis.",
    "**** Pagal Deleguotojo reglamento (ES) 2021/578 15 straipsnį ir VMVT B1-457 48 punktą.",
    "***** Pakuotės lapelyje nurodytas antimikrobinės medžiagos druskos, darinio / junginio nesutrumpintas pavadinimas (pvz., amoksicilino trihidratas)."
  ];

  const B1457_CATEGORIES = {
    cattle_dairy: { code: "cattle_dairy", label: "Galvijai – pieniniai", stageGroup: "48.1" },
    cattle_beef: { code: "cattle_beef", label: "Galvijai – mėsiniai", stageGroup: "48.1" },
    cattle_under_1y: { code: "cattle_under_1y", label: "Galvijai – jaunesni nei 1 metų", stageGroup: "48.1" },
    cattle_unspecified: { code: "cattle_unspecified", label: "Galvijai (patikslinti: pieniniai, mėsiniai ar < 1 m.)", stageGroup: "48.1", needsCategoryClarification: true },
    pigs_fattening: { code: "pigs_fattening", label: "Kiaulės – penimos kiaulės", stageGroup: "48.1" },
    pigs_other: { code: "pigs_other", label: "Kiaulės – kitos kiaulės", stageGroup: "48.1" },
    pigs_unspecified: { code: "pigs_unspecified", label: "Kiaulės (patikslinti: penimos ar kitos)", stageGroup: "48.1", needsCategoryClarification: true },
    chickens_broilers: { code: "chickens_broilers", label: "Vištos – broileriai", stageGroup: "48.1" },
    chickens_layers: { code: "chickens_layers", label: "Vištos – dedeklės", stageGroup: "48.1" },
    chickens_other: { code: "chickens_other", label: "Vištos – kitos vištos", stageGroup: "48.1" },
    chickens_unspecified: { code: "chickens_unspecified", label: "Vištos (patikslinti: broileriai, dedeklės ar kitos)", stageGroup: "48.1", needsCategoryClarification: true },
    turkeys_fattening: { code: "turkeys_fattening", label: "Kalakutai – mėsiniai kalakutai", stageGroup: "48.1" },
    turkeys_other: { code: "turkeys_other", label: "Kalakutai – kiti kalakutai", stageGroup: "48.1" },
    turkeys_unspecified: { code: "turkeys_unspecified", label: "Kalakutai (patikslinti: mėsiniai ar kiti)", stageGroup: "48.1", needsCategoryClarification: true },
    poultry_ducks_geese: { code: "poultry_ducks_geese", label: "Kiti naminiai paukščiai (antys, žąsys)", stageGroup: "48.2" },
    sheep: { code: "sheep", label: "Avys", stageGroup: "48.2" },
    goats: { code: "goats", label: "Ožkos", stageGroup: "48.2" },
    finfish: { code: "finfish", label: "Pelekinės žuvys", stageGroup: "48.2" },
    equines: { code: "equines", label: "Arklinių šeimos gyvūnai", stageGroup: "48.2" },
    rabbits_food: { code: "rabbits_food", label: "Triušiai (maistiniai)", stageGroup: "48.2" },
    dogs: { code: "dogs", label: "Šunys", stageGroup: "48.3" },
    cats: { code: "cats", label: "Katės", stageGroup: "48.3" },
    fur_animals: { code: "fur_animals", label: "Kailiniai gyvūnai (audinės, lapės)", stageGroup: "48.3" }
  };

  function safeJson(key, fallback){
    try{
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    }catch(e){
      return fallback;
    }
  }

  function norm(s){ return String(s ?? "").trim(); }

  function normKey(s){
    return norm(s).toLowerCase().replace(/\s+/g, " ");
  }

  function foldText(s){
    return norm(s)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function objName(v){
    if(typeof v === "string" || typeof v === "number") return norm(v);
    if(v && typeof v === "object") return norm(v.name || v.value || "");
    return "";
  }

  function roundQty(n){
    return Math.round((Number(n) || 0) * 1000) / 1000;
  }

  function isAntimicrobialAtc(atc){
    if(typeof isAntimicrobialAtcvet === "function" && isAntimicrobialAtcvet(atc)) return true;
    const s = String(atc || "").toUpperCase();
    if(!s) return false;
    // Reg. (ES) 2021/578 antibakteriniai ATCvet kodai ir žmonių vaistų kaskadiniai ATC kodai (J01, J04, A07AA, G01AA)
    return /\b(?:Q(?:J01|J51|A07AA|A07AB|G01AA|G01AE|G01BA|G01BE|G51AA|G51AG|P51AA|P51AG)|J01|J04|A07AA|G01AA)[A-Z0-9]*/.test(s);
  }

  function isAntimicrobialEntry(kind, card){
    if(card && card.isAntimicrobial === true) return true;
    if(norm(kind).toLowerCase() === "antibiotikas") return true;
    if(card && norm(card.pharmaGroup).toLowerCase() === "antimikrobinis") return true;
    if(card){
      const reg = extractRegistryFields(card);
      if(isAntimicrobialAtc(reg.atcvet)) return true;
    }
    return false;
  }

  function getYearFromDate(d){
    const s = norm(d);
    const m = s.match(/^(\d{4})/);
    return m ? Number(m[1]) : null;
  }

  function toNum(v){
    if(typeof v === "number") return Number.isFinite(v) ? v : 0;
    const s = String(v ?? "").replace(",", ".").replace(/[^\d.\-]/g, "");
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }

  function fmtNum(n){
    const x = Number(n) || 0;
    return Number.isInteger(x) ? String(x) : x.toFixed(3).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
  }

  function fmtQtyWithUnit(qty, unit){
    const n = roundQty(qty);
    if(n <= 0) return "0";
    const u = norm(unit);
    return u ? `${fmtNum(n)} ${u}` : fmtNum(n);
  }

  function csvCell(v){
    const s = String(v ?? "");
    return `"${s.replace(/"/g, '""')}"`;
  }

  function esc(s){
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function ownerScopeLabel(owner, farms){
    const o = norm(owner);
    if(!o || o === "vet") return "Veterinaro sandėlis";
    const farm = farms && farms[o];
    if(farm && farm.holder) return `Ūkio sandėlis (${norm(farm.holder)})`;
    return `Ūkio sandėlis (${o})`;
  }

  function ageMonthsAtDate(birthDate, refDate){
    const bm = /^(\d{4})-(\d{2})-(\d{2})/.exec(norm(birthDate));
    if(!bm) return null;
    const rm = /^(\d{4})-(\d{2})-(\d{2})/.exec(norm(refDate));
    const refY = rm ? Number(rm[1]) : new Date().getFullYear();
    const refM = rm ? Number(rm[2]) : (new Date().getMonth() + 1);
    const refD = rm ? Number(rm[3]) : new Date().getDate();
    const by = Number(bm[1]), bmo = Number(bm[2]), bd = Number(bm[3]);
    let months = (refY - by) * 12 + (refM - bmo);
    if(refD < bd) months -= 1;
    if(months < 0) return null;
    return months;
  }

  function parseAgeMonthsFromText(ageText){
    const t = foldText(ageText);
    if(!t) return null;
    const mNum = t.match(/(\d+(?:[.,]\d+)?)/);
    if(!mNum) return null;
    const val = Number(mNum[1].replace(",", "."));
    if(!Number.isFinite(val) || val < 0) return null;
    if(/\b(d\.?|dien)/.test(t)) return val / 30.4375;
    if(/\b(sav\.?|savait)/.test(t)) return (val * 7) / 30.4375;
    if(/\b(men\.?|menes)/.test(t)) return val;
    if(/\b(m\.?|met)/.test(t)) return val * 12;
    return null;
  }

  function isMandatoryForYear(stageGroup, year){
    const y = Number(year) || new Date().getFullYear();
    if(stageGroup === "48.1") return true;
    if(stageGroup === "48.2") return y >= 2026;
    if(stageGroup === "48.3") return y >= 2029;
    return true; // "other" / unknown is always shown with warning
  }

  function classifyAnimalForB1457(input){
    const cfg = input && typeof input === "object" ? input : {};
    const explicit = norm(cfg.explicitCategory);
    if(explicit && B1457_CATEGORIES[explicit]){
      return { ...B1457_CATEGORIES[explicit], needsCategoryClarification: !!B1457_CATEGORIES[explicit].needsCategoryClarification, unmapped: false };
    }

    const rawSpecies = norm(cfg.species);
    const combined = foldText([explicit, rawSpecies, cfg.speciesSex, cfg.breed].filter(Boolean).join(" "));
    const ageMonths = (typeof cfg.ageMonths === "number" && Number.isFinite(cfg.ageMonths))
      ? cfg.ageMonths
      : parseAgeMonthsFromText(cfg.ageText);

    if(!combined){
      return {
        code: "unknown",
        label: "Nenurodyta gyvūno rūšis",
        stageGroup: "other",
        needsCategoryClarification: true,
        unmapped: true
      };
    }

    // 48.1.1 Galvijai (mėsiniai, pieniniai, jaunesni nei 1 m.)
    if(/(?:^|[\s,;/(-])(galvij|karv|vers|telyc|buli|jaut)/.test(combined)){
      if(/jaunesn|iki\s*1\s*m|<\s*1\s*m|\bvers/.test(combined) || (ageMonths !== null && ageMonths < 12)){
        return { ...B1457_CATEGORIES.cattle_under_1y, needsCategoryClarification: false, unmapped: false };
      }
      if(/pienin|melziam/.test(combined)){
        return { ...B1457_CATEGORIES.cattle_dairy, needsCategoryClarification: false, unmapped: false };
      }
      if(/mesin/.test(combined)){
        return { ...B1457_CATEGORIES.cattle_beef, needsCategoryClarification: false, unmapped: false };
      }
      return { ...B1457_CATEGORIES.cattle_unspecified, needsCategoryClarification: true, unmapped: false };
    }

    // 48.1.2 Kiaulės (penimos, kitos)
    if(/(?:^|[\s,;/(-])(kiaul|pars|kuil)/.test(combined)){
      if(/penim/.test(combined)){
        return { ...B1457_CATEGORIES.pigs_fattening, needsCategoryClarification: false, unmapped: false };
      }
      if(/parsaved|kuil|veisl|parsel|kitos\s+kiaul/.test(combined)){
        return { ...B1457_CATEGORIES.pigs_other, needsCategoryClarification: false, unmapped: false };
      }
      return { ...B1457_CATEGORIES.pigs_unspecified, needsCategoryClarification: true, unmapped: false };
    }

    // 48.1.3 Vištos (broileriai, dedeklės, kitos)
    if(/(?:^|[\s,;/(-])(vist|broiler|dedekl|gaid)/.test(combined)){
      if(/broiler/.test(combined)){
        return { ...B1457_CATEGORIES.chickens_broilers, needsCategoryClarification: false, unmapped: false };
      }
      if(/dedekl/.test(combined)){
        return { ...B1457_CATEGORIES.chickens_layers, needsCategoryClarification: false, unmapped: false };
      }
      if(/kitos\s+vist/.test(combined)){
        return { ...B1457_CATEGORIES.chickens_other, needsCategoryClarification: false, unmapped: false };
      }
      return { ...B1457_CATEGORIES.chickens_unspecified, needsCategoryClarification: true, unmapped: false };
    }

    // 48.1.4 Kalakutai (mėsiniai, kiti)
    if(/(?:^|[\s,;/(-])kalakut/.test(combined)){
      if(/mesin/.test(combined)){
        return { ...B1457_CATEGORIES.turkeys_fattening, needsCategoryClarification: false, unmapped: false };
      }
      if(/kiti\s+kalakut/.test(combined)){
        return { ...B1457_CATEGORIES.turkeys_other, needsCategoryClarification: false, unmapped: false };
      }
      return { ...B1457_CATEGORIES.turkeys_unspecified, needsCategoryClarification: true, unmapped: false };
    }

    // 48.2.1 Kiti naminiai paukščiai (antys, žąsys)
    if(/(?:^|[\s,;/(-])(ant(?:is|ys|ies|ims|iu|i|e|es)\b|zas(?:is|ys|ies|ims|iu|i|e|es)?\b|kiti\s+naminiai\s+pauksc)/.test(combined)){
      return { ...B1457_CATEGORIES.poultry_ducks_geese, needsCategoryClarification: false, unmapped: false };
    }

    // 48.2.2 Avys
    if(/(?:^|[\s,;/(-])(av(?:is|ys|ies|ims|iu|i|in|e|es)\b|eriuk|avin)/.test(combined)){
      return { ...B1457_CATEGORIES.sheep, needsCategoryClarification: false, unmapped: false };
    }

    // 48.2.3 Ožkos
    if(/(?:^|[\s,;/(-])ozk/.test(combined)){
      return { ...B1457_CATEGORIES.goats, needsCategoryClarification: false, unmapped: false };
    }

    // 48.2.4 Pelekinės žuvys
    if(/(?:^|[\s,;/(-])(zuv|lasis|upetak|dorad|vilkeser|karp)/.test(combined)){
      return { ...B1457_CATEGORIES.finfish, needsCategoryClarification: false, unmapped: false };
    }

    // 48.2.5 Arklinių šeimos gyvūnai
    if(/(?:^|[\s,;/(-])(arkl|kumel|erzil|poni|asil|zirg)/.test(combined)){
      return { ...B1457_CATEGORIES.equines, needsCategoryClarification: false, unmapped: false };
    }

    // 48.2.6 Triušiai (maistiniai)
    if(/(?:^|[\s,;/(-])trius/.test(combined)){
      return { ...B1457_CATEGORIES.rabbits_food, needsCategoryClarification: false, unmapped: false };
    }

    // 48.3.1 Šunys (nuo 2029 m.)
    if(/(?:^|[\s,;/(-])(sun(?:ys|is|s|i|iu|ims|iuk)?\b|suo\b|kale\b)/.test(combined)){
      return { ...B1457_CATEGORIES.dogs, needsCategoryClarification: false, unmapped: false };
    }

    // 48.3.2 Katės (nuo 2029 m.)
    if(/(?:^|[\s,;/(-])(kat(?:e|es|ei|iu|ems)\b|katin|kaciuk)/.test(combined)){
      return { ...B1457_CATEGORIES.cats, needsCategoryClarification: false, unmapped: false };
    }

    // 48.3.3 Kailiniai gyvūnai (audinės ir lapės, nuo 2029 m.)
    if(/(?:^|[\s,;/(-])(audin|lap(?:e|es|ei|iu|ems)\b|kailin)/.test(combined)){
      return { ...B1457_CATEGORIES.fur_animals, needsCategoryClarification: false, unmapped: false };
    }

    return {
      code: "other:" + normKey(rawSpecies || explicit || combined),
      label: `${rawSpecies || explicit || "Kita rūšis"} (nepriskirta B1-457 grupei)`,
      stageGroup: "other",
      needsCategoryClarification: true,
      unmapped: true
    };
  }

  function extractRegistryFields(card){
    const rec = card && card.preparationDescription && card.preparationDescription.record;
    const leaf = card && card.leafletData && typeof card.leafletData === "object" ? card.leafletData : null;
    const cat = card && card.registryCatalog && typeof card.registryCatalog === "object" ? card.registryCatalog : null;

    const leafActiveNames = leaf && Array.isArray(leaf.active_substances)
      ? leaf.active_substances.map(s => norm(s && s.name)).filter(Boolean)
      : [];
    const leafActiveWithStrength = leaf && Array.isArray(leaf.active_substances)
      ? leaf.active_substances.map(s => [norm(s && s.name), norm(s && s.strength)].filter(Boolean).join(" ")).filter(Boolean).join("; ")
      : "";

    const manualActive = norm(card && (card.activeSubstanceFull || card.activeSubstance));

    if(!rec || typeof rec !== "object"){
      const activeSubstanceFull = manualActive || leafActiveNames.join("; ") || norm(cat && cat.activeSubstance);
      return {
        regId: norm(card && card.registryId),
        officialName: norm((leaf && leaf.official_name) || (cat && cat.name)),
        atcvet: norm((card && card.atcvet) || (leaf && leaf.atcvet) || (cat && cat.atcvet)),
        regNo: norm((card && card.regNumber) || (leaf && leaf.reg_number) || (cat && cat.regNumber)),
        form: norm((card && card.registryForm) || (leaf && leaf.pharmaceutical_form) || (cat && cat.form)),
        activeSubstance: activeSubstanceFull || leafActiveWithStrength,
        activeSubstanceFull,
        packInfo: norm(leaf && leaf.pack_sizes)
      };
    }

    const regId = norm(rec.id) || norm(card && card.registryId);
    const officialName = norm(rec.name) || norm((leaf && leaf.official_name) || (cat && cat.name));
    const regNo = [norm(rec.code), norm(rec.packRange)].filter(Boolean).join(" ")
      || norm((card && card.regNumber) || (leaf && leaf.reg_number) || (cat && cat.regNumber));
    const form = objName(rec.extension) || norm((card && card.registryForm) || (leaf && leaf.pharmaceutical_form));

    const atcList = Array.isArray(rec.classif)
      ? rec.classif.map(c => [norm(c && c.value), norm(c && c.name)].filter(Boolean).join(" ")).filter(Boolean)
      : [];
    const atcvet = norm(card && card.atcvet) || atcList.join(", ") || norm((leaf && leaf.atcvet) || (cat && cat.atcvet));

    const recIngs = Array.isArray(rec.ingredients) ? rec.ingredients : [];
    const activeRecIngs = recIngs.filter(i => {
      const t = foldText(i && i.type);
      return !t || /veiklioj|active/.test(t);
    });
    const recActiveNames = activeRecIngs
      .map(i => norm(i && i.substance && i.substance.name))
      .filter(Boolean);

    const ingList = activeRecIngs.map(i => {
      const s = (i && i.substance) || {};
      const n = s.numerator || {};
      const d = s.denominator || {};
      return [
        norm(s.name),
        n.num != null ? `${n.num} ${norm(n.unit || n.name)}`.trim() : "",
        d.num != null ? `/ ${d.num} ${norm(d.unit || d.name)}`.trim() : ""
      ].filter(Boolean).join(" ");
    }).filter(Boolean);

    // 6 priedo 6 stulpeliui reikia nesutrumpinto veikliosios medžiagos (druskos / darinio) pavadinimo iš lapelio / registro.
    const activeSubstanceFull = manualActive || leafActiveNames.join("; ") || recActiveNames.join("; ") || norm(cat && cat.activeSubstance);
    const activeSubstance = activeSubstanceFull || ingList.join("; ") || leafActiveWithStrength;

    const packList = Array.isArray(rec.packs)
      ? rec.packs.map(p => [norm(p && p.id), norm(p && p.name)].filter(Boolean).join(" • ")).filter(Boolean)
      : [];
    const packInfo = packList.join("; ") || norm(leaf && leaf.pack_sizes);

    return { regId, officialName, atcvet, regNo, form, activeSubstance, activeSubstanceFull, packInfo };
  }

  function resolvePackSize(item, batch, card, reg){
    const bSize = batch && batch.pack_size !== "" && batch.pack_size != null ? toNum(batch.pack_size) : 0;
    const bUnit = norm((batch && (batch.pack_unit || batch.unit)) || "");
    if(bSize > 0 && bUnit){
      const base = `${fmtNum(bSize)} ${bUnit}`;
      const cSize = batch && batch.container_size ? toNum(batch.container_size) : 0;
      const cUnit = norm(batch && batch.container_unit);
      if(cSize > 0 && cUnit && normKey(bUnit) === "vnt"){
        return { packSize: `${base} (po ${fmtNum(cSize)} ${cUnit})`, packSizeMissing: false };
      }
      return { packSize: base, packSizeMissing: false };
    }

    const iSize = item && item.pack_size !== "" && item.pack_size != null ? toNum(item.pack_size) : 0;
    const iUnit = norm((item && (item.pack_unit || item.unit)) || "");
    if(iSize > 0 && iUnit){
      return { packSize: `${fmtNum(iSize)} ${iUnit}`, packSizeMissing: false };
    }

    const cSize = card && card.pack_size !== "" && card.pack_size != null ? toNum(card.pack_size) : 0;
    const cUnit = norm((card && card.pack_unit) || "");
    if(cSize > 0 && cUnit){
      return { packSize: `${fmtNum(cSize)} ${cUnit}`, packSizeMissing: false };
    }

    const regPack = norm(reg && reg.packInfo);
    if(regPack && !/[;,]/.test(regPack)){
      return { packSize: regPack, packSizeMissing: false };
    }

    return { packSize: "", packSizeMissing: true };
  }

  function resolveTreatmentAnimals(tr, animalsByFarmAndNum){
    const farmId = norm(tr && tr.farm_id);
    const rawNum = norm(tr && tr.animal_num);
    if(!farmId || !rawNum) return [];
    const exact = animalsByFarmAndNum.get(`${farmId}::${rawNum}`);
    if(exact) return [exact];
    const parts = rawNum.split(/[,;]+/).map(norm).filter(Boolean);
    const found = [];
    for(const p of parts){
      const a = animalsByFarmAndNum.get(`${farmId}::${p}`);
      if(a) found.push(a);
    }
    return found;
  }

  function resolveAnimalClassificationForTreatment(tr, drugLine, animalsByFarmAndNum){
    const explicit = norm((drugLine && drugLine.animalCategory) || (tr && tr.animalCategory) || "");
    const animals = resolveTreatmentAnimals(tr, animalsByFarmAndNum);

    if(explicit){
      return {
        ...classifyAnimalForB1457({
          explicitCategory: explicit,
          species: norm((drugLine && drugLine.withdrawalSpecies) || (tr && tr.withdrawalSpecies) || (animals[0] && animals[0].species) || ""),
          speciesSex: norm(tr && tr.species_sex),
          ageText: norm(tr && tr.age)
        }),
        mixedGroupWarning: false
      };
    }

    if(animals.length === 1){
      const a = animals[0];
      const ageAtTr = ageMonthsAtDate(a.birth_date, tr && tr.date);
      return {
        ...classifyAnimalForB1457({
          explicitCategory: norm(a.b1457Category || a.category),
          species: norm((drugLine && drugLine.withdrawalSpecies) || (tr && tr.withdrawalSpecies) || a.species),
          speciesSex: norm([a.species, a.sex, tr && tr.species_sex].filter(Boolean).join(" ")),
          breed: norm(a.breed),
          ageMonths: ageAtTr,
          ageText: norm(tr && tr.age)
        }),
        mixedGroupWarning: false
      };
    }

    if(animals.length > 1){
      const classes = animals.map(a => classifyAnimalForB1457({
        explicitCategory: norm(a.b1457Category || a.category),
        species: norm((drugLine && drugLine.withdrawalSpecies) || (tr && tr.withdrawalSpecies) || a.species),
        speciesSex: norm([a.species, a.sex, tr && tr.species_sex].filter(Boolean).join(" ")),
        breed: norm(a.breed),
        ageMonths: ageMonthsAtDate(a.birth_date, tr && tr.date),
        ageText: norm(tr && tr.age)
      }));
      const uniqueCodes = [...new Set(classes.map(c => c.code))];
      if(uniqueCodes.length === 1){
        return { ...classes[0], mixedGroupWarning: false };
      }
      const labels = [...new Set(classes.map(c => c.label))];
      return {
        code: "mixed:" + uniqueCodes.sort().join("+"),
        label: `Mišri grupė: ${labels.join(" / ")}`,
        stageGroup: classes.some(c => c.stageGroup === "48.1") ? "48.1" : (classes[0].stageGroup || "other"),
        needsCategoryClarification: true,
        unmapped: false,
        mixedGroupWarning: true
      };
    }

    return {
      ...classifyAnimalForB1457({
        species: norm((drugLine && drugLine.withdrawalSpecies) || (tr && tr.withdrawalSpecies) || ""),
        speciesSex: norm(tr && tr.species_sex),
        ageText: norm(tr && tr.age)
      }),
      mixedGroupWarning: false
    };
  }

  function buildAnnualAntimicrobialReport(year, options){
    const opts = options && typeof options === "object" ? options : {};
    const y = Number(year) || new Date().getFullYear();
    const ownerFilter = norm(opts.ownerScope) || "all";
    const includeFutureSpecies = Boolean(opts.includeFutureSpecies);

    const mKey = (typeof STORE_M !== "undefined") ? STORE_M : "vet_vaistai_v1";
    const tKey = (typeof STORE_T !== "undefined") ? STORE_T : "vet_gydymai_v1";
    const aKey = (typeof STORE_A !== "undefined") ? STORE_A : "vet_gyvuliai_v1";
    const vKey = (typeof VETSTORE !== "undefined") ? VETSTORE : "vet_doctor_name";
    const pKey = (typeof PROVIDER_STORE !== "undefined") ? PROVIDER_STORE : "vet_provider_profile_v1";

    const medsDb = safeJson(mKey, {});
    const treatDb = safeJson(tKey, {});
    const animDb = safeJson(aKey, {});
    const vetName = norm(localStorage.getItem(vKey) || "");
    const rawProvider = safeJson(pKey, {});
    const providerProfile = {
      providerName: norm(rawProvider && rawProvider.providerName),
      providerCode: norm(rawProvider && rawProvider.providerCode),
      providerPhone: norm(rawProvider && rawProvider.providerPhone),
      providerLicense: norm(rawProvider && rawProvider.providerLicense)
    };

    const catalog = (medsDb && medsDb.catalog && typeof medsDb.catalog === "object") ? medsDb.catalog : {};
    const batchesRaw = (medsDb && medsDb.batches && typeof medsDb.batches === "object") ? medsDb.batches : {};
    const batchById = new Map();
    if(Array.isArray(batchesRaw)){
      for(const b of batchesRaw){ if(b && b.id) batchById.set(b.id, b); }
    }else{
      for(const [k, b] of Object.entries(batchesRaw)){
        if(b && typeof b === "object") batchById.set(b.id || k, b);
      }
    }

    const movements = Array.isArray(medsDb && medsDb.movements) ? medsDb.movements : [];
    const treatments = Array.isArray(treatDb && treatDb.treatments) ? treatDb.treatments : [];
    const prescriptions = Array.isArray(treatDb && treatDb.prescriptions) ? treatDb.prescriptions : [];
    const farms = (animDb && animDb.farms && typeof animDb.farms === "object") ? animDb.farms : {};
    const animalsRaw = (animDb && animDb.animals && typeof animDb.animals === "object") ? animDb.animals : {};

    // Gyvūnai indeksuojami griežtai pagal ūkį (farm_id::number), kad nesusimaišytų skirtingų ūkių gyvuliai.
    const animalsByFarmAndNum = new Map();
    const animList = Array.isArray(animalsRaw) ? animalsRaw : Object.values(animalsRaw);
    for(const a of animList){
      if(!a || typeof a !== "object") continue;
      const num = norm(a.number);
      const fid = norm(a.farm_id);
      if(fid && num) animalsByFarmAndNum.set(`${fid}::${num}`, a);
    }

    const catalogKeyByName = new Map();
    for(const [mk, card] of Object.entries(catalog)){
      if(card && card.name) catalogKeyByName.set(normKey(card.name), mk);
    }

    const scopeSet = new Map();
    scopeSet.set("vet", ownerScopeLabel("vet", farms));
    for(const [fid] of Object.entries(farms)){
      scopeSet.set(fid, ownerScopeLabel(fid, farms));
    }

    function resolveMedKey(item, batch){
      if(item && norm(item.med_key)) return norm(item.med_key);
      if(batch && norm(batch.med_key)) return norm(batch.med_key);
      const name = norm((item && item.name) || (batch && batch.name) || "");
      if(name && catalogKeyByName.has(normKey(name))) return catalogKeyByName.get(normKey(name));
      return name ? normKey(name) : "";
    }

    function matchesOwnerFilter(ownerId){
      if(ownerFilter === "all") return true;
      return (norm(ownerId) || "vet") === ownerFilter;
    }

    // 1. Įsigijimų suvestinė diagnostikai (pagal preparatą, sandėlį, pakuotę, mato vnt.)
    const purchasedMap = new Map();
    for(const mv of movements){
      if(!mv || typeof mv !== "object") continue;
      if(norm(mv.type).toLowerCase() !== "užpajamavimas") continue;
      if(getYearFromDate(mv.received_at || mv.at) !== y) continue;

      const batchKey = mv.batch || mv.batchId || "";
      const batch = batchKey ? batchById.get(batchKey) : null;
      const medKey = resolveMedKey(mv, batch);
      const card = catalog[medKey] || null;
      const kind = mv.kind || (batch && batch.kind) || (card && card.kind) || "";
      if(!isAntimicrobialEntry(kind, card)) continue;

      const qty = toNum(mv.qty);
      if(qty <= 0) continue;

      const ownerId = norm(mv.owner || (batch && batch.owner) || "vet") || "vet";
      if(!scopeSet.has(ownerId)) scopeSet.set(ownerId, ownerScopeLabel(ownerId, farms));
      if(!matchesOwnerFilter(ownerId)) continue;

      const unit = norm(mv.unit || (batch && batch.unit) || "");
      const nameFallback = norm(mv.name || (batch && batch.name) || (card && card.name) || "");
      if(!medKey || !nameFallback) continue;

      const reg = extractRegistryFields(card);
      const pk = resolvePackSize(mv, batch, card, reg);
      const pKey = `${medKey}::${ownerId}::${normKey(pk.packSize)}::${normKey(unit)}`;
      if(!purchasedMap.has(pKey)){
        const officialName = reg.officialName || norm((card && card.name) || nameFallback);
        purchasedMap.set(pKey, {
          medKey,
          name: officialName,
          col1NameOrReg: reg.regNo ? `${officialName} (${reg.regNo})` : officialName,
          ownerId,
          ownerScope: ownerScopeLabel(ownerId, farms),
          unit,
          packSize: pk.packSize,
          packSizeMissing: pk.packSizeMissing,
          regId: reg.regId,
          atcvet: reg.atcvet,
          regNo: reg.regNo,
          form: reg.form,
          activeSubstance: reg.activeSubstance,
          activeSubstanceFull: reg.activeSubstanceFull,
          packInfo: pk.packSize || reg.packInfo,
          purchased: 0,
          prescribed: 0,
          used: 0
        });
      }
      const pRec = purchasedMap.get(pKey);
      pRec.purchased = roundQty(pRec.purchased + qty);
    }

    // 2. 6 priedo eilutės (B1-457 47 p.: preparatas/reg.Nr. + pakuotės dydis + gyvūno rūšis/kategorija/etapas + vienetas + sandėlis)
    const usageMap = new Map();
    let hasPrescribedEntries = false;
    let hasHandoverEntries = false;

    function getOrCreateUsageRow(params){
      const { medKey, ownerId, unit, nameFallback, card, reg, packSize, packSizeMissing, animalClass } = params;
      const officialName = reg.officialName || norm((card && card.name) || nameFallback);
      const rowKey = [
        medKey,
        ownerId,
        normKey(packSize),
        normKey(unit),
        animalClass.code
      ].join("::");
      if(!usageMap.has(rowKey)){
        usageMap.set(rowKey, {
          medKey,
          name: officialName,
          col1NameOrReg: reg.regNo ? `${officialName} (${reg.regNo})` : officialName,
          col2PackSize: packSize || "nenurodyta",
          packSize,
          packSizeMissing,
          ownerId,
          ownerScope: ownerScopeLabel(ownerId, farms),
          unit,
          regId: reg.regId,
          atcvet: reg.atcvet,
          regNo: reg.regNo,
          form: reg.form,
          activeSubstance: reg.activeSubstance,
          activeSubstanceFull: reg.activeSubstanceFull,
          col6ActiveSubstance: reg.activeSubstanceFull || "",
          packInfo: packSize || reg.packInfo,
          animalGroupCode: animalClass.code,
          col5AnimalGroup: animalClass.label,
          speciesText: animalClass.label,
          stageGroup: animalClass.stageGroup,
          needsCategoryClarification: Boolean(animalClass.needsCategoryClarification),
          mixedGroupWarning: Boolean(animalClass.mixedGroupWarning),
          unmappedSpecies: Boolean(animalClass.unmapped),
          purchased: 0,
          prescribed: 0,
          used: 0,
          usedHandover: 0,
          purchasedOnly: false,
          missing: new Set()
        });
      }
      const row = usageMap.get(rowKey);
      if(animalClass.mixedGroupWarning) row.mixedGroupWarning = true;
      return row;
    }

    function bumpPurchasedSummary(medKey, ownerId, packSize, unit, deltaPrescribed, deltaUsed){
      const pKey = `${medKey}::${ownerId}::${normKey(packSize)}::${normKey(unit)}`;
      if(purchasedMap.has(pKey)){
        const p = purchasedMap.get(pKey);
        p.prescribed = roundQty(p.prescribed + deltaPrescribed);
        p.used = roundQty(p.used + deltaUsed);
        return;
      }
      // Fallback match ignoring packSize if purchases were recorded without pack size
      for(const p of purchasedMap.values()){
        if(p.medKey === medKey && p.ownerId === ownerId && normKey(p.unit) === normKey(unit)){
          p.prescribed = roundQty(p.prescribed + deltaPrescribed);
          p.used = roundQty(p.used + deltaUsed);
          return;
        }
      }
    }

    // 2a. Gydymai (vet_gydymai_v1.treatments)
    for(const tr of treatments){
      if(!tr || typeof tr !== "object") continue;
      if(getYearFromDate(tr.date) !== y) continue;

      const drugs = Array.isArray(tr.meds) ? tr.meds : [];
      for(const d of drugs){
        if(!d || typeof d !== "object") continue;
        const batchKey = d.batchId || d.batch || "";
        const batch = batchKey ? batchById.get(batchKey) : null;
        const medKey = resolveMedKey(d, batch);
        const card = catalog[medKey] || null;
        const kind = d.kind || (batch && batch.kind) || (card && card.kind) || "";
        if(!isAntimicrobialEntry(kind, card)) continue;

        const ownerId = norm(d.owner || (batch && batch.owner) || "vet") || "vet";
        if(!scopeSet.has(ownerId)) scopeSet.set(ownerId, ownerScopeLabel(ownerId, farms));
        if(!matchesOwnerFilter(ownerId)) continue;

        const unit = norm(d.unit || (batch && batch.unit) || "");
        const nameFallback = norm(d.name || (batch && batch.name) || (card && card.name) || "");
        if(!medKey || !nameFallback) continue;

        const usageType = foldText(d.usageType || "");
        const isPrescribedOnly = d.prescribedOnly === true || usageType === "paskirtas" || usageType === "receptas";
        const isHandover = d.handoverToKeeper === true || usageType === "testinis" || usageType === "perduotas";

        const rawQty = toNum(d.qty);
        const explicitPrescribed = d.prescribedQty != null ? toNum(d.prescribedQty) : 0;
        const prescribedQty = isPrescribedOnly ? (explicitPrescribed > 0 ? explicitPrescribed : rawQty) : explicitPrescribed;
        const usedQty = isPrescribedOnly ? 0 : rawQty;

        if(prescribedQty <= 0 && usedQty <= 0) continue;

        const reg = extractRegistryFields(card);
        const pk = resolvePackSize(d, batch, card, reg);
        const animalClass = resolveAnimalClassificationForTreatment(tr, d, animalsByFarmAndNum);

        const row = getOrCreateUsageRow({
          medKey,
          ownerId,
          unit,
          nameFallback,
          card,
          reg,
          packSize: pk.packSize,
          packSizeMissing: pk.packSizeMissing,
          animalClass
        });

        if(prescribedQty > 0){
          row.prescribed = roundQty(row.prescribed + prescribedQty);
          hasPrescribedEntries = true;
        }
        if(usedQty > 0){
          row.used = roundQty(row.used + usedQty);
          if(isHandover){
            row.usedHandover = roundQty(row.usedHandover + usedQty);
            hasHandoverEntries = true;
          }
        }
        bumpPurchasedSummary(medKey, ownerId, pk.packSize, unit, prescribedQty, usedQty);
      }
    }

    // 2b. Atskiri receptiniai paskyrimai (saugomi treatDb.prescriptions, be nurašymo iš sandėlio)
    const prescriptionsForYear = [];
    for(const rx of prescriptions){
      if(!rx || typeof rx !== "object") continue;
      if(getYearFromDate(rx.date || rx.issuedAt) !== y) continue;

      const medKey = resolveMedKey(rx, null);
      const card = catalog[medKey] || null;
      const kind = rx.kind || (card && card.kind) || "antibiotikas";
      if(!rx.isAntimicrobial && !isAntimicrobialEntry(kind, card)) continue;

      const ownerId = norm(rx.owner || "vet") || "vet";
      if(!scopeSet.has(ownerId)) scopeSet.set(ownerId, ownerScopeLabel(ownerId, farms));
      if(!matchesOwnerFilter(ownerId)) continue;

      const qty = toNum(rx.prescribedQty != null ? rx.prescribedQty : rx.qty);
      if(qty <= 0) continue;

      const unit = norm(rx.unit || (card && card.pack_unit) || "");
      const nameFallback = norm(rx.name || (card && card.name) || "");
      if(!medKey || !nameFallback) continue;

      const baseReg = extractRegistryFields(card);
      const reg = {
        ...baseReg,
        regNo: norm(rx.regNo) || baseReg.regNo,
        activeSubstanceFull: norm(rx.activeSubstanceFull || rx.activeSubstance) || baseReg.activeSubstanceFull,
        activeSubstance: norm(rx.activeSubstanceFull || rx.activeSubstance) || baseReg.activeSubstance
      };
      const rxPackText = norm(rx.packSize);
      const pk = rxPackText
        ? { packSize: rxPackText, packSizeMissing: false }
        : resolvePackSize(rx, null, card, reg);
      const animalClass = classifyAnimalForB1457({
        explicitCategory: norm(rx.animalCategory),
        species: norm(rx.species || rx.withdrawalSpecies),
        speciesSex: norm(rx.species_sex),
        ageText: norm(rx.age)
      });

      prescriptionsForYear.push({
        ...rx,
        ownerId,
        ownerScope: ownerScopeLabel(ownerId, farms),
        animalGroupLabel: animalClass.label,
        qty,
        unit,
        packSize: pk.packSize
      });

      const row = getOrCreateUsageRow({
        medKey,
        ownerId,
        unit,
        nameFallback,
        card,
        reg,
        packSize: pk.packSize,
        packSizeMissing: pk.packSizeMissing,
        animalClass
      });
      row.prescribed = roundQty(row.prescribed + qty);
      hasPrescribedEntries = true;
      bumpPurchasedSummary(medKey, ownerId, pk.packSize, unit, qty, 0);
    }

    function finalizeUsageRow(r){
      if(!r.regNo) r.missing.add("Reg. Nr. (1 st.)");
      if(r.packSizeMissing) r.missing.add("Pakuotės dydis (2 st.)");
      if(r.needsCategoryClarification) r.missing.add("Patikslinti rūšį / kategoriją / etapą (5 st.)");
      if(r.mixedGroupWarning) r.missing.add("Mišri gyvūnų grupė viename įraše – atskirti ranka");
      if(!r.col6ActiveSubstance) r.missing.add("Antimikrobinė medžiaga iš lapelio (6 st.)");
      if(!r.atcvet) r.missing.add("ATCvet kodas");

      return {
        ...r,
        col3Prescribed: fmtQtyWithUnit(r.prescribed, r.unit),
        col4Used: fmtQtyWithUnit(r.used, r.unit),
        missing: Array.from(r.missing),
        missingText: Array.from(r.missing).join("; ")
      };
    }

    const annex6Rows = [];
    const deferredSpeciesRows = [];
    for(const r of usageMap.values()){
      if(r.prescribed <= 0 && r.used <= 0) continue;
      const finalized = finalizeUsageRow(r);
      if(isMandatoryForYear(finalized.stageGroup, y) || includeFutureSpecies){
        annex6Rows.push(finalized);
      }else{
        deferredSpeciesRows.push(finalized);
      }
    }

    const sortRows = (a, b) =>
      a.name.localeCompare(b.name, "lt")
      || a.col2PackSize.localeCompare(b.col2PackSize, "lt")
      || a.col5AnimalGroup.localeCompare(b.col5AnimalGroup, "lt")
      || a.ownerScope.localeCompare(b.ownerScope, "lt");

    annex6Rows.sort(sortRows);
    deferredSpeciesRows.sort(sortRows);

    // Diagnostinė įsigijimų suvestinė + suderinamumas su ankstesniais testais (rep.rows)
    const purchasedSummary = [];
    const usedMedOwnerUnits = new Set(
      [...annex6Rows, ...deferredSpeciesRows].map(r => `${r.medKey}::${r.ownerId}::${normKey(r.unit)}`)
    );
    const purchasedOnlyRows = [];

    for(const p of purchasedMap.values()){
      const missing = [];
      if(!p.regNo) missing.push("Reg. Nr. (1 st.)");
      if(p.packSizeMissing) missing.push("Pakuotės dydis (2 st.)");
      if(!p.activeSubstanceFull) missing.push("Antimikrobinė medžiaga iš lapelio (6 st.)");
      if(!p.atcvet) missing.push("ATCvet kodas");

      const pSummary = {
        ...p,
        missing,
        missingText: missing.join("; ")
      };
      purchasedSummary.push(pSummary);

      const mouKey = `${p.medKey}::${p.ownerId}::${normKey(p.unit)}`;
      if(!usedMedOwnerUnits.has(mouKey)){
        purchasedOnlyRows.push({
          ...p,
          col2PackSize: p.packSize || "nenurodyta",
          col3Prescribed: "0",
          col4Used: "0",
          col5AnimalGroup: "Tik įsigyta (nesunaudota / nepaskirta)",
          speciesText: "Tik įsigyta (nesunaudota / nepaskirta)",
          col6ActiveSubstance: p.activeSubstanceFull || "",
          stageGroup: "purchased_only",
          needsCategoryClarification: false,
          mixedGroupWarning: false,
          unmappedSpecies: false,
          purchasedOnly: true,
          missing: [...missing, "Šiais metais nefiksuota gydymo / paskyrimo įrašų"],
          missingText: [...missing, "Šiais metais nefiksuota gydymo / paskyrimo įrašų"].join("; ")
        });
      }
    }

    purchasedSummary.sort((a, b) => a.name.localeCompare(b.name, "lt") || a.ownerScope.localeCompare(b.ownerScope, "lt"));
    purchasedOnlyRows.sort(sortRows);

    // rep.rows išlaiko visus 6 priedo įrašus ir įsigytus-nesunaudotus preparatus (suderinamumas su esamais testais ir diagnostika)
    const rows = [...annex6Rows, ...purchasedOnlyRows];

    const globalWarnings = [];
    if(y >= 2026 && y <= 2028){
      globalWarnings.push(`Už ${y} m. (teikiama iki ${y + 1}-02-01 el. paštu vaistuataskaitos@vmvt.lt) pagal B1-457 48.2 p. privalomos ir papildomos rūšys: antys/žąsys, avys, ožkos, pelekinės žuvys, arklinių šeimos gyvūnai, maistiniai triušiai.`);
    }else if(y >= 2029){
      globalWarnings.push(`Už ${y} m. (teikiama iki ${y + 1}-02-01 el. paštu vaistuataskaitos@vmvt.lt) pagal B1-457 48.3 p. privalomi ir šunys, katės bei kailiniai gyvūnai.`);
    }else{
      globalWarnings.push(`Teikiama iki ${y + 1}-02-01 el. paštu vaistuataskaitos@vmvt.lt (B1-457 46 p., 6 priedas).`);
    }

    if(!hasPrescribedEntries){
      globalWarnings.push("3 stulpelis („Gydymui paskirtas kiekis“ pagal receptą, kai vaistą įsigyja pats laikytojas) kol kas tuščias – jei išrašėte tokių receptų VVAIS, pridėkite juos prieš teikiant ataskaitą.");
    }
    if(hasHandoverEntries){
      globalWarnings.push("Tęstiniam gydymui laikytojui perduoti kiekiai įtraukti į 4 stulpelį („Gydymui sunaudotas kiekis“) pagal B1-457 6 priedo *** išnašą.");
    }
    if(annex6Rows.some(r => r.needsCategoryClarification)){
      globalWarnings.push("Daliai eilučių nenurodyta tiksli gyvūnų kategorija ar vystymosi etapas (pvz., pieniniai ar mėsiniai galvijai, penimos kiaulės, broileriai ar dedeklės) – patikslinkite prieš teikiant VMVT.");
    }
    if(ownerFilter === "all" && new Set(annex6Rows.map(r => r.ownerId)).size > 1){
      globalWarnings.push("Pasirinkta „Visi sandėliai“: veterinaro (paslaugų teikėjo) ir ūkio gydytojo ataskaitos VMVT teikiamos atskirai – prieš eksportuojant pasirinkite konkretų sandėlį.");
    }
    if(deferredSpeciesRows.length > 0){
      globalWarnings.push(`Dar ${deferredSpeciesRows.length} eil. priklauso vėlesniam etapui (pvz., šunys / katės / kailiniai privalomi nuo 2029 m.) ir į ${y} m. 6 priedą neįtrauktos.`);
    }
    const headerParts = [];
    const primaryProvider = providerProfile.providerName || vetName;
    if(primaryProvider) headerParts.push(primaryProvider);
    if(providerProfile.providerName && vetName && normKey(providerProfile.providerName) !== normKey(vetName)){
      headerParts.push(`vet. gyd. ${vetName}`);
    }
    if(providerProfile.providerCode) headerParts.push(`kodas ${providerProfile.providerCode}`);
    if(providerProfile.providerPhone) headerParts.push(`tel. ${providerProfile.providerPhone}`);
    if(providerProfile.providerLicense) headerParts.push(`patvirt. / lic. Nr. ${providerProfile.providerLicense}`);

    const missingHeader = [];
    if(!primaryProvider) missingHeader.push("teikėjo / gydytojo pavadinimo");
    if(!providerProfile.providerPhone) missingHeader.push("telefono numerio");
    if(missingHeader.length){
      globalWarnings.push(`Nustatymuose trūksta paslaugų teikėjo rekvizitų (${missingHeader.join(", ")}) – įveskite juos skiltyje „Ūkiai ir nustatymai“, kad automatiškai užsipildytų 6 priedo antraštė.`);
    }
    if(!vetName) globalWarnings.push("Nustatymuose neįvestas veterinarijos gydytojo vardas.");
    if(annex6Rows.length === 0 && purchasedOnlyRows.length === 0){
      globalWarnings.push(`Už ${y} m. pasirinktame sandėlyje nerasta antimikrobinių vaistų skyrimo, sunaudojimo ar įsigijimo įrašų.`);
    }

    const availableScopes = [
      { id: "all", label: "Visi sandėliai (peržiūrai)" },
      ...Array.from(scopeSet.entries()).map(([id, label]) => ({ id, label }))
    ];
    const ownerFilterLabel = ownerFilter === "all" ? "Visi sandėliai" : (scopeSet.get(ownerFilter) || ownerScopeLabel(ownerFilter, farms));
    const providerHeaderLine = headerParts.length
      ? `${headerParts.join(", ")} | Sandėlis: ${ownerFilterLabel}`
      : `(įrašyti paslaugų teikėjo pavadinimą / vardą, pavardę, kodą, tel. Nr.) | Sandėlis: ${ownerFilterLabel}`;

    return {
      year: y,
      deadline: `${y + 1}-02-01`,
      submitEmail: "vaistuataskaitos@vmvt.lt",
      vetName,
      providerProfile,
      providerHeaderLine,
      ownerFilter,
      ownerFilterLabel,
      includeFutureSpecies,
      availableScopes,
      columns: ANNEX6_COLUMNS.slice(),
      footnotes: ANNEX6_FOOTNOTES.slice(),
      rows,
      annex6Rows,
      deferredSpeciesRows,
      purchasedSummary,
      prescriptionsForYear,
      warnings: globalWarnings
    };
  }

  /* ============================================================
     VIETINIS .XLSX (OOXML) GENERATORIUS BE IŠORINIŲ BIBLIOTEKŲ
     Naudoja nesuspaustą ZIP (metodas 0) su tiksliu CRC-32.
  ============================================================ */
  const CRC_TABLE = (function(){
    const t = new Uint32Array(256);
    for(let i = 0; i < 256; i++){
      let c = i;
      for(let k = 0; k < 8; k++){
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes){
    let c = 0xFFFFFFFF;
    for(let i = 0; i < bytes.length; i++){
      c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8Bytes(str){
    if(typeof TextEncoder !== "undefined"){
      return new TextEncoder().encode(String(str));
    }
    // Fallback (senesnės aplinkos)
    const s = unescape(encodeURIComponent(String(str)));
    const out = new Uint8Array(s.length);
    for(let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function buildStoredZip(files){
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for(const f of files){
      const nameBytes = utf8Bytes(f.name);
      const dataBytes = f.data instanceof Uint8Array ? f.data : utf8Bytes(f.data);
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      // Local file header (30 bytes + name)
      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);      // version needed
      lv.setUint16(6, 0x0800, true);  // UTF-8 flag
      lv.setUint16(8, 0, true);       // store (no compression)
      lv.setUint16(10, 0, true);      // mod time
      lv.setUint16(12, 0x5421, true); // mod date
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, dataBytes);

      // Central directory header (46 bytes + name)
      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5421, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + size;
    }

    let centralSize = 0;
    for(const c of centralParts) centralSize += c.length;

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for(const part of localParts){ out.set(part, pos); pos += part.length; }
    for(const part of centralParts){ out.set(part, pos); pos += part.length; }
    out.set(eocd, pos);
    return out;
  }

  function xmlEsc(v){
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  }

  function excelColLetter(idx){
    let n = idx + 1;
    let s = "";
    while(n > 0){
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function buildWorksheetXml(aoa, colWidths){
    const colsXml = Array.isArray(colWidths) && colWidths.length
      ? `<cols>${colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
      : "";
    const rowsXml = aoa.map((row, rIdx) => {
      const rNum = rIdx + 1;
      const cells = (row || []).map((val, cIdx) => {
        if(val === null || val === undefined || val === "") return "";
        const ref = `${excelColLetter(cIdx)}${rNum}`;
        if(typeof val === "number" && Number.isFinite(val)){
          return `<c r="${ref}" t="n"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(val)}</t></is></c>`;
      }).filter(Boolean).join("");
      return `<row r="${rNum}">${cells}</row>`;
    }).join("");

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
      + colsXml
      + `<sheetData>${rowsXml}</sheetData>`
      + `</worksheet>`;
  }

  function buildAnnualReportXlsx(rep){
    const providerLine = rep.providerHeaderLine
      || (rep.vetName
        ? `Veterinarijos paslaugų teikėjas / gydytojas: ${rep.vetName} | Sandėlis: ${rep.ownerFilterLabel}`
        : `(įrašyti paslaugų teikėjo pavadinimą / vardą, pavardę, kodą, tel. Nr.) | Sandėlis: ${rep.ownerFilterLabel}`);

    const sheet1Rows = [
      ["Reikalavimų veterinarijos paslaugų teikėjams (VMVT B1-457) 6 priedas"],
      [providerLine],
      ["Valstybinei maisto ir veterinarijos tarnybai (vaistuataskaitos@vmvt.lt)"],
      [`${rep.year} M. ANTIMIKROBINIŲ VETERINARINIŲ VAISTŲ, VAISTINIŲ PREPARATŲ SKYRIMO IR SUNAUDOJIMO GYVŪNAMS GYDYTI ATASKAITA`],
      [],
      ANNEX6_COLUMNS.slice(),
      [1, 2, 3, 4, 5, 6]
    ];

    for(const r of rep.annex6Rows){
      sheet1Rows.push([
        r.col1NameOrReg,
        r.packSize || "",
        r.col3Prescribed,
        r.col4Used,
        r.col5AnimalGroup,
        r.col6ActiveSubstance || ""
      ]);
    }

    sheet1Rows.push([]);
    for(const fn of ANNEX6_FOOTNOTES){
      sheet1Rows.push([fn]);
    }

    const sheet2Rows = [
      ["Diagnostika ir įsigijimų suvestinė (pagalbinis lapas – VMVT neteikiamas)"],
      [`Ataskaitiniai metai: ${rep.year}`, `Sandėlis: ${rep.ownerFilterLabel}`, `Teikimo terminas: ${rep.deadline}`],
      [],
      ["Preparatas", "Reg. Nr.", "ATCvet", "Sandėlis", "Pakuotės dydis", "Mato vnt.", "Įsigyta", "Paskirta (3 st.)", "Sunaudota (4 st.)", "Trūkstami laukai / pastabos"]
    ];

    for(const p of rep.purchasedSummary){
      sheet2Rows.push([
        p.name,
        p.regNo || "",
        p.atcvet || "",
        p.ownerScope,
        p.packSize || "",
        p.unit,
        p.purchased,
        p.prescribed,
        p.used,
        p.missingText || ""
      ]);
    }

    if(rep.annex6Rows.some(r => r.missingText)){
      sheet2Rows.push([]);
      sheet2Rows.push(["6 priedo eilučių pastabos / trūkstami laukai"]);
      sheet2Rows.push(["Preparatas", "Pakuotė", "Gyvūnų grupė", "Sandėlis", "Pastabos"]);
      for(const r of rep.annex6Rows){
        if(!r.missingText) continue;
        sheet2Rows.push([r.col1NameOrReg, r.col2PackSize, r.col5AnimalGroup, r.ownerScope, r.missingText]);
      }
    }

    const sheet1Xml = buildWorksheetXml(sheet1Rows, [42, 18, 18, 18, 36, 38]);
    const sheet2Xml = buildWorksheetXml(sheet2Rows, [32, 20, 14, 24, 16, 10, 12, 14, 14, 42]);

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`
      + `<Default Extension="xml" ContentType="application/xml"/>`
      + `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`
      + `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      + `<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      + `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`
      + `</Types>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`
      + `</Relationships>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`
      + `<sheets>`
      + `<sheet name="6_priedas_ataskaita" sheetId="1" r:id="rId1"/>`
      + `<sheet name="Diagnostika_isigijimai" sheetId="2" r:id="rId2"/>`
      + `</sheets>`
      + `</workbook>`;

    const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>`
      + `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>`
      + `<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
      + `</Relationships>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
      + `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
      + `<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>`
      + `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>`
      + `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>`
      + `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
      + `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>`
      + `</styleSheet>`;

    return buildStoredZip([
      { name: "[Content_Types].xml", data: contentTypes },
      { name: "_rels/.rels", data: rootRels },
      { name: "xl/workbook.xml", data: workbookXml },
      { name: "xl/_rels/workbook.xml.rels", data: workbookRels },
      { name: "xl/styles.xml", data: stylesXml },
      { name: "xl/worksheets/sheet1.xml", data: sheet1Xml },
      { name: "xl/worksheets/sheet2.xml", data: sheet2Xml }
    ]);
  }

  function currentReportOptions(){
    const yearEl = document.getElementById("ar-year");
    const scopeEl = document.getElementById("ar-scope");
    const futureEl = document.getElementById("ar-include-future");
    return {
      year: yearEl ? yearEl.value : new Date().getFullYear(),
      ownerScope: scopeEl ? scopeEl.value : "all",
      includeFutureSpecies: Boolean(futureEl && futureEl.checked)
    };
  }

  function syncScopeSelector(rep){
    const scopeEl = document.getElementById("ar-scope");
    if(!scopeEl || !rep || !Array.isArray(rep.availableScopes)) return;
    const prev = scopeEl.value || "all";
    scopeEl.innerHTML = "";
    for(const s of rep.availableScopes){
      const opt = document.createElement("option");
      opt.value = s.id;
      opt.textContent = s.label;
      scopeEl.appendChild(opt);
    }
    if(rep.availableScopes.some(s => s.id === prev)){
      scopeEl.value = prev;
    }
  }

  function renderAnnualReport(){
    const yearEl = document.getElementById("ar-year");
    const outEl = document.getElementById("ar-output");
    const warnEl = document.getElementById("ar-warnings");
    if(!yearEl || !outEl || !warnEl) return;

    const opts = currentReportOptions();
    const rep = buildAnnualAntimicrobialReport(opts.year, opts);
    syncScopeSelector(rep);
    window.__lastAnnualReport = rep;

    warnEl.innerHTML = "";
    for(const w of rep.warnings){
      const p = document.createElement("p");
      p.className = "mut";
      p.style.margin = "4px 0";
      p.textContent = "⚠ " + w;
      warnEl.appendChild(p);
    }

    let html = "";
    if(rep.annex6Rows.length === 0){
      html += `<p class="mut">Už ${rep.year} m. 6 priedo (paskirtų ar sunaudotų antimikrobinių vaistų) eilučių nėra.</p>`;
    }else{
      html += `<h3 style="margin:12px 0 6px">6 priedas – metinė ataskaita (${rep.year} m., ${esc(rep.ownerFilterLabel)})</h3>`;
      html += `<div style="overflow-x:auto"><table><thead><tr>
        <th>1. Preparatas / reg. Nr.*</th>
        <th>2. Pakuotės dydis</th>
        <th>3. Paskirtas kiekis**</th>
        <th>4. Sunaudotas kiekis***</th>
        <th>5. Gyvūno rūšis, kategorija, etapas****</th>
        <th>6. Antimikrobinė medžiaga (lapelis)*****</th>
        <th>Sandėlis</th>
        <th>Patikros pastabos</th>
      </tr></thead><tbody>`;

      for(const r of rep.annex6Rows){
        html += `<tr>
          <td>${esc(r.col1NameOrReg)}</td>
          <td>${esc(r.col2PackSize)}</td>
          <td>${esc(r.col3Prescribed)}</td>
          <td>${esc(r.col4Used)}</td>
          <td>${esc(r.col5AnimalGroup)}</td>
          <td>${esc(r.col6ActiveSubstance || "–")}</td>
          <td>${esc(r.ownerScope)}</td>
          <td class="mut">${esc(r.missingText || "OK")}</td>
        </tr>`;
      }
      html += `</tbody></table></div>`;
    }

    if(rep.purchasedSummary.length > 0){
      html += `<h3 style="margin:16px 0 6px">Pagalbinė įsigijimų ir sunaudojimo kontrolė (${rep.year} m.)</h3>`;
      html += `<p class="mut" style="margin-top:0">Ši lentelė VMVT neteikiama – skirta sutikrinti, ar visi įsigyti antimikrobiniai vaistai tinkamai suvesti gydymuose.</p>`;
      html += `<div style="overflow-x:auto"><table><thead><tr>
        <th>Preparatas</th>
        <th>Sandėlis</th>
        <th>Pakuotė</th>
        <th>Vnt.</th>
        <th>Įsigyta (${rep.year})</th>
        <th>Paskirta</th>
        <th>Sunaudota</th>
        <th>ATCvet</th>
      </tr></thead><tbody>`;
      for(const p of rep.purchasedSummary){
        html += `<tr>
          <td>${esc(p.name)}</td>
          <td>${esc(p.ownerScope)}</td>
          <td>${esc(p.packSize || "–")}</td>
          <td>${esc(p.unit)}</td>
          <td>${esc(fmtNum(p.purchased))}</td>
          <td>${esc(fmtNum(p.prescribed))}</td>
          <td>${esc(fmtNum(p.used))}</td>
          <td>${esc(p.atcvet || "–")}</td>
        </tr>`;
      }
      html += `</tbody></table></div>`;
    }

    outEl.innerHTML = html;
    renderPrescriptionList(rep);
  }

  function downloadAnnualReportXlsx(){
    const opts = currentReportOptions();
    const rep = buildAnnualAntimicrobialReport(opts.year, opts);
    window.__lastAnnualReport = rep;
    const bytes = buildAnnualReportXlsx(rep);
    const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `antimikrobiniu_ataskaita_B1-457_6priedas_${rep.year}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadAnnualReportCsv(){
    const opts = currentReportOptions();
    const rep = buildAnnualAntimicrobialReport(opts.year, opts);
    window.__lastAnnualReport = rep;
    const headers = [
      ...ANNEX6_COLUMNS,
      "Ataskaitiniai metai",
      "Sandėlis",
      "ATCvet kodas",
      "Patikros pastabos"
    ];
    const lines = [headers.map(csvCell).join(";")];
    for(const r of rep.annex6Rows){
      lines.push([
        r.col1NameOrReg,
        r.packSize || "",
        r.col3Prescribed,
        r.col4Used,
        r.col5AnimalGroup,
        r.col6ActiveSubstance || "",
        rep.year,
        r.ownerScope,
        r.atcvet || "",
        r.missingText || ""
      ].map(csvCell).join(";"));
    }
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `antimikrobiniu_ataskaita_B1-457_6priedas_${rep.year}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function printAnnualReport(){
    const opts = currentReportOptions();
    const rep = buildAnnualAntimicrobialReport(opts.year, opts);
    window.__lastAnnualReport = rep;
    const sheet = document.getElementById("print-sheet");
    if(!sheet) return;
    let html = `<h1>${rep.year} m. antimikrobinių veterinarinių vaistų, vaistinių preparatų skyrimo ir sunaudojimo gyvūnams gydyti ataskaita (VMVT B1-457, 6 priedas)</h1>
      <p><b>${esc(rep.providerHeaderLine)}</b> | Teikti iki <b>${esc(rep.deadline)}</b> el. paštu <b>${esc(rep.submitEmail)}</b></p>
      <table><thead><tr>
        <th>1. Preparatas / reg. Nr.*</th>
        <th>2. Pakuotės dydis</th>
        <th>3. Paskirtas kiekis**</th>
        <th>4. Sunaudotas kiekis***</th>
        <th>5. Gyvūno rūšis, kategorija, etapas****</th>
        <th>6. Antimikrobinė medžiaga (lapelis)*****</th>
      </tr></thead><tbody>`;
    for(const r of rep.annex6Rows){
      html += `<tr>
        <td>${esc(r.col1NameOrReg)}</td>
        <td>${esc(r.col2PackSize)}</td>
        <td>${esc(r.col3Prescribed)}</td>
        <td>${esc(r.col4Used)}</td>
        <td>${esc(r.col5AnimalGroup)}</td>
        <td>${esc(r.col6ActiveSubstance || "–")}</td>
      </tr>`;
    }
    html += `</tbody></table><div style="margin-top:10px;font-size:11px">`;
    for(const fn of ANNEX6_FOOTNOTES){
      html += `<p style="margin:2px 0">${esc(fn)}</p>`;
    }
    html += `</div>`;
    sheet.innerHTML = html;
    window.print();
  }

  function persistTreatmentsDb(tDb){
    const tKey = (typeof STORE_T !== "undefined") ? STORE_T : "vet_gydymai_v1";
    if(typeof save === "function"){
      save(tKey, tDb);
    }else{
      localStorage.setItem(tKey, JSON.stringify(tDb));
    }
  }

  function addAnnualPrescriptionEntry(input){
    const data = input && typeof input === "object" ? input : {};
    const date = norm(data.date);
    const name = norm(data.name);
    const packSize = norm(data.packSize);
    const qty = toNum(data.qty);
    const unit = norm(data.unit) || "ml";
    const animalCategory = norm(data.animalCategory);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Nurodykite teisingą recepto datą (MMMM-MM-DD).");
    if(!name) throw new Error("Įrašykite preparato pavadinimą.");
    if(!packSize) throw new Error("Įrašykite pakuotės dydį (pvz. 100 ml).");
    if(!(qty > 0)) throw new Error("Nurodykite teigiamą paskirtą kiekį.");
    if(!animalCategory || !B1457_CATEGORIES[animalCategory]) throw new Error("Pasirinkite gyvūno rūšį / kategoriją (B1-457).");

    const tKey = (typeof STORE_T !== "undefined") ? STORE_T : "vet_gydymai_v1";
    const rawT = safeJson(tKey, {});
    const tDb = {
      treatments: Array.isArray(rawT && rawT.treatments) ? rawT.treatments : [],
      prescriptions: Array.isArray(rawT && rawT.prescriptions) ? rawT.prescriptions.slice() : []
    };

    const rec = {
      id: "rx_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7),
      created_at: new Date().toISOString(),
      date,
      owner: norm(data.owner) || "vet",
      name,
      regNo: norm(data.regNo),
      packSize,
      qty: roundQty(qty),
      unit,
      animalCategory,
      activeSubstanceFull: norm(data.activeSubstanceFull),
      kind: "antibiotikas",
      isAntimicrobial: true
    };
    tDb.prescriptions.push(rec);
    persistTreatmentsDb(tDb);
    return rec;
  }

  function deleteAnnualPrescriptionEntry(id){
    const targetId = norm(id);
    if(!targetId) return false;
    const tKey = (typeof STORE_T !== "undefined") ? STORE_T : "vet_gydymai_v1";
    const rawT = safeJson(tKey, {});
    const list = Array.isArray(rawT && rawT.prescriptions) ? rawT.prescriptions : [];
    const next = list.filter(x => x && x.id !== targetId);
    if(next.length === list.length) return false;
    persistTreatmentsDb({
      treatments: Array.isArray(rawT && rawT.treatments) ? rawT.treatments : [],
      prescriptions: next
    });
    return true;
  }

  function populateRxCatalogDatalist(){
    const dl = document.getElementById("ar-rx-catalog-list");
    if(!dl) return;
    const mKey = (typeof STORE_M !== "undefined") ? STORE_M : "vet_vaistai_v1";
    const medsDb = safeJson(mKey, {});
    const catalog = (medsDb && medsDb.catalog && typeof medsDb.catalog === "object") ? medsDb.catalog : {};
    dl.innerHTML = "";
    const names = [];
    for(const card of Object.values(catalog)){
      if(!card || !card.name) continue;
      if(!isAntimicrobialEntry(card.kind, card)) continue;
      names.push(norm(card.name));
    }
    names.sort((a, b) => a.localeCompare(b, "lt"));
    for(const n of names){
      const opt = document.createElement("option");
      opt.value = n;
      dl.appendChild(opt);
    }
  }

  function autofillRxFromCatalog(nameInput){
    const q = normKey(nameInput);
    if(!q) return;
    const mKey = (typeof STORE_M !== "undefined") ? STORE_M : "vet_vaistai_v1";
    const medsDb = safeJson(mKey, {});
    const catalog = (medsDb && medsDb.catalog && typeof medsDb.catalog === "object") ? medsDb.catalog : {};
    const card = Object.values(catalog).find(c => c && normKey(c.name) === q);
    if(!card) return;
    const reg = extractRegistryFields(card);
    const regEl = document.getElementById("ar-rx-regno");
    const packEl = document.getElementById("ar-rx-pack");
    const subEl = document.getElementById("ar-rx-substance");
    const unitEl = document.getElementById("ar-rx-unit");
    if(regEl && !norm(regEl.value) && reg.regNo) regEl.value = reg.regNo;
    if(packEl && !norm(packEl.value) && card.pack_size && card.pack_unit) packEl.value = `${fmtNum(card.pack_size)} ${norm(card.pack_unit)}`;
    if(subEl && !norm(subEl.value) && reg.activeSubstanceFull) subEl.value = reg.activeSubstanceFull;
    if(unitEl && card.pack_unit && ["ml", "g", "vnt"].includes(normKey(card.pack_unit))) unitEl.value = normKey(card.pack_unit);
  }

  function renderPrescriptionList(rep){
    const box = document.getElementById("ar-rx-list");
    if(!box || !rep) return;
    const list = Array.isArray(rep.prescriptionsForYear) ? rep.prescriptionsForYear : [];
    if(!list.length){
      box.innerHTML = `<p class="mut">Už ${rep.year} m. receptinių paskyrimų (3 st.) neįvesta.</p>`;
      return;
    }
    let html = `<div style="overflow-x:auto"><table><thead><tr>
      <th>Data</th><th>Preparatas</th><th>Pakuotė</th><th>Paskirtas kiekis</th><th>Gyvūnų grupė</th><th>Veiklioji medž.</th><th></th>
    </tr></thead><tbody>`;
    for(const rx of list){
      html += `<tr>
        <td>${esc(rx.date || "")}</td>
        <td>${esc(rx.name || "")}${rx.regNo ? ` (${esc(rx.regNo)})` : ""}</td>
        <td>${esc(rx.packSize || "–")}</td>
        <td>${esc(fmtQtyWithUnit(rx.qty, rx.unit))}</td>
        <td>${esc(rx.animalGroupLabel || "")}</td>
        <td>${esc(rx.activeSubstanceFull || "–")}</td>
        <td><button type="button" class="sec ar-rx-del" data-rx-id="${esc(rx.id || "")}">Šalinti</button></td>
      </tr>`;
    }
    html += `</tbody></table></div>`;
    box.innerHTML = html;
    box.querySelectorAll(".ar-rx-del").forEach(btn => {
      btn.addEventListener("click", () => {
        if(deleteAnnualPrescriptionEntry(btn.getAttribute("data-rx-id"))){
          renderAnnualReport();
        }
      });
    });
  }

  function initAnnualReport(){
    const yearEl = document.getElementById("ar-year");
    if(yearEl && !yearEl.value){
      // Jei sausis, numatytieji metai – praėję kalendoriniai metai (terminas vasario 1 d.).
      const now = new Date();
      yearEl.value = String(now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear());
    }
    const rxDateEl = document.getElementById("ar-rx-date");
    if(rxDateEl && !rxDateEl.value){
      const d = new Date();
      const pad = n => String(n).padStart(2, "0");
      rxDateEl.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }

    const btnGen = document.getElementById("ar-gen");
    const btnXlsx = document.getElementById("ar-xlsx");
    const btnCsv = document.getElementById("ar-csv");
    const btnPrint = document.getElementById("ar-print");
    const scopeEl = document.getElementById("ar-scope");
    const futureEl = document.getElementById("ar-include-future");
    const rxNameEl = document.getElementById("ar-rx-name");
    const rxAddBtn = document.getElementById("ar-rx-add");

    if(btnGen) btnGen.addEventListener("click", renderAnnualReport);
    if(btnXlsx) btnXlsx.addEventListener("click", downloadAnnualReportXlsx);
    if(btnCsv) btnCsv.addEventListener("click", downloadAnnualReportCsv);
    if(btnPrint) btnPrint.addEventListener("click", printAnnualReport);
    if(scopeEl) scopeEl.addEventListener("change", renderAnnualReport);
    if(futureEl) futureEl.addEventListener("change", renderAnnualReport);
    if(rxNameEl) rxNameEl.addEventListener("change", () => autofillRxFromCatalog(rxNameEl.value));
    if(rxAddBtn){
      rxAddBtn.addEventListener("click", () => {
        const msgEl = document.getElementById("ar-rx-msg");
        if(msgEl) msgEl.textContent = "";
        try{
          const scopeVal = scopeEl && scopeEl.value && scopeEl.value !== "all" ? scopeEl.value : "vet";
          addAnnualPrescriptionEntry({
            date: rxDateEl ? rxDateEl.value : "",
            owner: scopeVal,
            name: rxNameEl ? rxNameEl.value : "",
            regNo: (document.getElementById("ar-rx-regno") || {}).value || "",
            packSize: (document.getElementById("ar-rx-pack") || {}).value || "",
            qty: (document.getElementById("ar-rx-qty") || {}).value || "",
            unit: (document.getElementById("ar-rx-unit") || {}).value || "ml",
            animalCategory: (document.getElementById("ar-rx-category") || {}).value || "",
            activeSubstanceFull: (document.getElementById("ar-rx-substance") || {}).value || ""
          });
          if(rxNameEl) rxNameEl.value = "";
          ["ar-rx-regno", "ar-rx-pack", "ar-rx-qty", "ar-rx-substance"].forEach(id => {
            const el = document.getElementById(id);
            if(el) el.value = "";
          });
          if(msgEl) msgEl.textContent = "Receptinis paskyrimas išsaugotas.";
          renderAnnualReport();
        }catch(e){
          if(msgEl) msgEl.textContent = "Klaida: " + (e.message || e);
        }
      });
    }

    populateRxCatalogDatalist();
    if(scopeEl){
      const initRep = buildAnnualAntimicrobialReport(yearEl ? yearEl.value : new Date().getFullYear(), { ownerScope: "all" });
      syncScopeSelector(initRep);
      renderPrescriptionList(initRep);
    }
  }

  window.vetBuildAnnualAntimicrobialReport = buildAnnualAntimicrobialReport;
  window.vetClassifyAnimalForB1457 = classifyAnimalForB1457;
  window.vetBuildAnnualReportXlsx = buildAnnualReportXlsx;
  window.vetAddAnnualPrescriptionEntry = addAnnualPrescriptionEntry;
  window.vetDeleteAnnualPrescriptionEntry = deleteAnnualPrescriptionEntry;

  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", initAnnualReport);
  }else{
    initAnnualReport();
  }
})();
