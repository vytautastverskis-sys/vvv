/* Balso vedlys po visus gydymo įrašo laukus (veikia naršyklėje, be išorinio DI, tinka ir offline Android „lt-LT“) */
(function(){
  const FULL_STEPS = [
    { id: "farm", label: "Ūkis", elId: "t-farm", prompt: "Ūkis.", aliases: ["ukis", "uki", "ukio", "laikytojas", "laikytojo", "sandelis"] },
    { id: "date", label: "Data", elId: "t-date", prompt: "Data.", aliases: ["data", "gydymo data", "diena"] },
    { id: "dose_time", label: "Laikas", elId: "t-dose-time", prompt: "Laikas.", aliases: ["laikas", "dozes laikas", "pirmos dozes laikas", "valanda"] },
    { id: "animal", label: "Gyvulys", elId: "t-animal-num", prompt: "Gyvulys.", aliases: ["gyvulys", "gyvulis", "gyvunas", "gyvulio numeris", "zenklinimo numeris", "ausies numeris"] },
    { id: "species_sex", label: "Rūšis ir lytis", elId: "t-species-sex", prompt: "Rūšis ir lytis.", aliases: ["rusis ir lytis", "lytis", "rusis lytis"] },
    { id: "withhold_species", label: "Rūšis kortelei", elId: "t-withhold-species", prompt: "Rūšis kortelei.", aliases: ["rusis", "gyvuno rusis", "korteles rusis", "islaukos rusis"] },
    { id: "animal_category", label: "Kategorija", elId: "t-animal-category", prompt: "Kategorija.", aliases: ["kategorija", "gyvuno kategorija", "etapas"] },
    { id: "age", label: "Amžius", elId: "t-age", prompt: "Amžius.", aliases: ["amzius"] },
    { id: "onset", label: "Požymių data", elId: "t-onset", prompt: "Požymių data.", aliases: ["pozymiu data", "ligos pozymiu data", "pirmuju pozymiu data", "susirgimo data"] },
    { id: "condition", label: "Būklė", elId: "t-condition", prompt: "Būklė.", aliases: ["bukle", "sveikatos bukle"] },
    { id: "state", label: "Komentaras", elId: "t-state", prompt: "Komentaras.", appendable: true, aliases: ["komentaras", "bukles komentaras", "pozymiai"] },
    { id: "temp", label: "Temperatūra", elId: "t-temp", prompt: "Temperatūra.", aliases: ["temperatura", "temp"] },
    { id: "tests", label: "Tyrimai", elId: "t-tests", prompt: "Tyrimai.", appendable: true, aliases: ["tyrimai", "tyrimai ir rezultatai"] },
    { id: "diagnosis", label: "Diagnozė", elId: "t-diag", prompt: "Diagnozė.", appendable: true, aliases: ["diagnoze"] },
    { id: "udder_quarters", label: "Ketvirčiai", elId: "t-udder-wrap", prompt: "Ketvirčiai.", aliases: ["ketvirciai", "ketvirtis", "tesmens ketvirciai", "tesmuo"] },
    { id: "med_batch", label: "Vaistas", medField: "batchId", prompt: "Vaistas.", aliases: ["vaistas", "preparatas", "partija", "vaistai", "keisti vaista", "keisk vaista", "pakeisti vaista", "pakeisk vaista", "keisti preparata", "pakeisti preparata", "kitas vaistas"] },
    { id: "med_qty", label: "Kiekis", medField: "qty", prompt: "Kiekis.", aliases: ["kiekis", "sunaudotas kiekis"] },
    { id: "med_route", label: "Būdas", medField: "route", prompt: "Būdas.", aliases: ["budas", "naudojimo budas", "suleidimo budas", "vartojimo budas"] },
    { id: "med_dose", label: "Dozavimas", medField: "dose", prompt: "Dozavimas.", appendable: true, aliases: ["doze", "dozavimas", "dozes aprasas"] },
    { id: "med_course_days", label: "Kursas", medField: "courseDays", prompt: "Kursas.", aliases: ["kursas", "kurso trukme"] },
    { id: "med_interval_hours", label: "Intervalas", medField: "intervalHours", prompt: "Intervalas.", aliases: ["intervalas", "tarpas", "tarpas tarp doziu"] },
    { id: "med_usage_type", label: "Pobūdis", medField: "usageType", prompt: "Pobūdis.", aliases: ["pobudis", "panaudojimo pobudis", "perdavimas"] },
    { id: "withhold_note", label: "Išlaukos pastaba", elId: "t-withhold", prompt: "Išlaukos pastaba.", appendable: true, aliases: ["islauka", "pastaba", "islaukos pastaba", "papildoma pastaba"] },
    { id: "outcome", label: "Baigtis", elId: "t-outcome", prompt: "Baigtis.", aliases: ["baigtis", "ligos baigtis"] },
    { id: "vet", label: "Gydytojas", elId: "t-vet", prompt: "Gydytojas.", aliases: ["gydytojas", "veterinaras", "veterinarijos gydytojas"] },
    { id: "review", label: "Peržiūra", elId: "t-to-review", prompt: "Peržiūra.", aliases: ["perziura", "patvirtinimas", "patvirtinti", "uzbaigti", "pabaiga"] }
  ];

  const QUICK_STEP_IDS = [
    "farm", "animal", "condition", "temp", "diagnosis", "udder_quarters",
    "med_batch", "med_qty", "med_route", "med_course_days", "med_interval_hours",
    "review"
  ];

  const CONDITION_RULES = [
    { value: "Patenkinama", words: ["patenkinama", "patenkinamas", "patenkinami", "patenkinamos", "normali", "normalus", "gera", "geras", "geri", "geros"] },
    { value: "Kliniškai sveikas", words: ["kliniskai sveikas", "kliniskai sveika", "kliniskai sveiki", "kliniskai sveikos", "klinikiskai sveikas", "klinikiskai sveika", "klinikiskai sveiki", "klinikiskai sveikos", "sveikas", "sveika", "sveiki", "sveikos", "profilaktika", "profilaktinis", "profilaktiniai"] },
    { value: "Vidutinė", words: ["vidutine", "vidutinis", "vidutiniai", "vidutines", "vidutiniska", "vidutiniskai"] },
    { value: "Sunki", words: ["sunki", "sunkus", "sunkios", "bloga", "blogas", "blogi", "kritine", "kritinis", "silpna", "silpnas", "silpni"] },
    { value: "Įvairi", words: ["ivairi", "ivairus", "ivairios", "skirtinga", "skirtingi", "skirtingos"] }
  ];

  const OUTCOME_RULES = [
    { value: "Gydoma", words: ["gydoma", "gydomas", "gydomi", "gydomos", "testi", "tesiama", "tesiamas", "aktyvus", "aktyvi"] },
    { value: "Atlikta", words: ["atlikta", "atliktas", "atlikti", "atliktos", "vienkartine", "uzbaigta", "uzbaigti", "uzbaigtos", "baigta"] },
    { value: "Pasveiko", words: ["pasveiko", "isgijo", "pagijo", "sveika", "sveikas", "sveiki", "sveikos"] },
    { value: "Nugaišo", words: ["nugaiso", "nugaise", "krito", "mire"] },
    { value: "Išvežtas į skerdyklą", words: ["skerdykla", "isveztas", "isvezta", "isvezti", "isveztos", "brokuota", "brokuotas", "brokuoti", "brokuotos"] }
  ];

  const CATEGORY_RULES = [
    { value: "", words: ["automatiskai", "auto", "pagal rusi"] },
    { value: "cattle_under_1y", words: ["verselis", "verseliai", "versis", "versiai", "telycaite", "telycaites", "jaunesni nei 1", "iki metu", "iki 1 metu"] },
    { value: "cattle_dairy", words: ["pieniniai", "pieninis", "pienine", "pienines", "karve", "karves", "melziama", "melziamos", "telycia", "telycios"] },
    { value: "cattle_beef", words: ["mesiniai", "mesinis", "mesine", "mesines", "bulius", "buliai", "buliukai", "galvijai mesiniai"] },
    { value: "pigs_fattening", words: ["penimos kiaules", "penima kiaule", "penimi"] },
    { value: "pigs_other", words: ["kiaules", "kiaule", "parsavede", "parseliai", "kuilys"] },
    { value: "chickens_broilers", words: ["broileriai", "broileris"] },
    { value: "chickens_layers", words: ["dedekles", "dedekle"] },
    { value: "chickens_other", words: ["vistos", "vista", "gaidys"] },
    { value: "turkeys_fattening", words: ["mesiniai kalakutai"] },
    { value: "turkeys_other", words: ["kalakutai", "kalakutas"] },
    { value: "poultry_ducks_geese", words: ["antys", "zasys", "pauksciai"] },
    { value: "sheep", words: ["avys", "avis", "eriukas", "avinas"] },
    { value: "goats", words: ["ozkos", "ozka", "oziukas"] },
    { value: "finfish", words: ["zuvys", "zuvis"] },
    { value: "equines", words: ["arkliai", "arklys", "kumelys", "kumele", "zirgas"] },
    { value: "rabbits_food", words: ["triusiai", "triusis"] },
    { value: "dogs", words: ["sunys", "suo"] },
    { value: "cats", words: ["kates", "kate", "katinas"] },
    { value: "fur_animals", words: ["kailiniai", "audines", "lapes"] }
  ];

  const ROUTE_CANONICAL = [
    { canonical: "į raumenis (i/m)", keys: ["i raumenis", "raumenis", "raumeny", "raumeninis", "i/m", "im", "intramuskulinis", "intramuskuliniai"] },
    { canonical: "į veną (i/v)", keys: ["i vena", "vena", "veno", "veninis", "i/v", "iv", "intraveninis"] },
    { canonical: "po oda (s/c)", keys: ["po oda", "poodinis", "poodi", "s/c", "sc", "subkutaninis"] },
    { canonical: "į tešmenį (i/mam)", keys: ["i tesmeni", "tesmeni", "tesmens", "i speni", "speni", "i/mam", "imam", "intramamarinis"] },
    { canonical: "per burną (p/o)", keys: ["per burna", "i burna", "burna", "oralinis", "geriamas", "p/o", "po"] },
    { canonical: "į gimdą (i/u)", keys: ["i gimda", "gimda", "gimdos", "i/u", "iu", "intrauterininis"] },
    { canonical: "išoriškai", keys: ["isoriskai", "ant odos", "ant nugaros", "uzpilti", "pour on", "pour-on"] }
  ];

  const LT_MONTHS = {
    sausio: 1, sausis: 1, vasario: 2, vasaris: 2, kovo: 3, kovas: 3,
    balandzio: 4, balandis: 4, geguzes: 5, geguze: 5, birzelio: 6, birzelis: 6,
    liepos: 7, liepa: 7, rugpjucio: 8, rugpjutis: 8, rugsejo: 9, rugsejis: 9,
    spalio: 10, spalis: 10, lapkricio: 11, lapkritis: 11, gruodzio: 12, gruodis: 12
  };

  const LT_SINGLE_DIGITS = {
    nulis: 0, nulio: 0, nuli: 0, nuliu: 0,
    vienas: 1, viena: 1, vieno: 1, vienos: 1, vienus: 1,
    du: 2, dvi: 2, dvieju: 2, dviem: 2,
    trys: 3, tris: 3, triju: 3, trim: 3, trimis: 3,
    keturi: 4, keturios: 4, keturis: 4, keturias: 4, keturiu: 4,
    penki: 5, penkios: 5, penkis: 5, penkias: 5, penkiu: 5,
    sesi: 6, sesios: 6, sesis: 6, sesias: 6, sesiu: 6,
    septyni: 7, septynios: 7, septynis: 7, septynias: 7, septyniu: 7,
    astuoni: 8, astuonios: 8, astuonis: 8, astuonias: 8, astuoniu: 8,
    devyni: 9, devynios: 9, devynis: 9, devynias: 9, devyniu: 9
  };

  const LT_TEENS = {
    desimt: 10, desimties: 10,
    vienuolika: 11, vienuolikos: 11,
    dvylika: 12, dvylikos: 12,
    trylika: 13, trylikos: 13,
    keturiolika: 14, keturiolikos: 14,
    penkiolika: 15, penkiolikos: 15,
    sesiolika: 16, sesiolikos: 16,
    septyniolika: 17, septyniolikos: 17,
    astuoniolika: 18, astuoniolikos: 18,
    devyniolika: 19, devyniolikos: 19
  };

  const LT_TENS = {
    dvidesimt: 20, dvidesimties: 20,
    trisdesimt: 30, trisdesimties: 30,
    keturiasdesimt: 40, keturiasdesimties: 40,
    penkiasdesimt: 50, penkiasdesimties: 50,
    sesiasdesimt: 60, sesiasdesimties: 60,
    septyniasdesimt: 70, septyniasdesimties: 70,
    astuoniasdesimt: 80, astuoniasdesimties: 80,
    devyniasdesimt: 90, devyniasdesimties: 90
  };

  const LT_ORDINALS = {
    pirmas: 1, pirma: 1, pirmoji: 1,
    antras: 2, antra: 2, antroji: 2,
    trecias: 3, trecia: 3, trecioji: 3,
    ketvirtas: 4, ketvirta: 4, ketvirtoji: 4,
    penktas: 5, penkta: 5, penktoji: 5,
    sestas: 6, sesta: 6, sestoji: 6,
    septintas: 7, septinta: 7, septintoji: 7,
    astuntas: 8, astunta: 8, astuntoji: 8,
    devintas: 9, devinta: 9, devintoji: 9,
    desimtas: 10, desimta: 10
  };

  const LT_ORDINAL_CHOICE = {
    pirmas: 0, pirma: 0, pirmoji: 0, "1": 0,
    antras: 1, antra: 1, antroji: 1, "2": 1,
    trecias: 2, trecia: 2, trecioji: 2, "3": 2,
    ketvirtas: 3, ketvirta: 3, "4": 3,
    penktas: 4, penkta: 4, "5": 4
  };

  function foldLt(str){
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[„“"'`]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function cleanCommand(str){
    return foldLt(str).replace(/^[.,!?;:\s]+|[.,!?;:\s]+$/g, "");
  }

  function classifyNumberWord(w, allowOrdinals){
    if(!w) return null;
    if(/^\d+$/.test(w)) return { kind: "digits", raw: w, val: Number(w) };
    if(w === "simtas" || w === "simtai" || w === "simtu" || w === "simta") return { kind: "hundred", val: 100 };
    if(Object.prototype.hasOwnProperty.call(LT_TENS, w)) return { kind: "ten", val: LT_TENS[w] };
    if(Object.prototype.hasOwnProperty.call(LT_TEENS, w)) return { kind: "teen", val: LT_TEENS[w] };
    if(Object.prototype.hasOwnProperty.call(LT_SINGLE_DIGITS, w)) return { kind: "unit", val: LT_SINGLE_DIGITS[w] };
    if(allowOrdinals && Object.prototype.hasOwnProperty.call(LT_ORDINALS, w)){
      const v = LT_ORDINALS[w];
      return { kind: v >= 10 ? "teen" : "unit", val: v };
    }
    return null;
  }

  // Konvertuoja skaičių žodžių / skaitmenų seką į skaitmenų eilutę:
  // „penki penki“ -> „55“, „penkiasdešimt penki“ -> „55“, „nulis penki“ -> „05“, „šimtas dvidešimt trys“ -> „123“
  function parseNumberTokenSeq(tokens, opts){
    const allowOrdinals = Boolean(opts && opts.allowOrdinals);
    const chunks = [];
    let acc = null;
    let accKind = null;
    const flush = () => {
      if(acc !== null){
        chunks.push(String(acc));
        acc = null;
        accKind = null;
      }
    };
    const items = [];
    for(const raw of tokens){
      const w = foldLt(raw).replace(/[^a-z0-9]/g, "");
      if(!w) continue;
      const cls = classifyNumberWord(w, allowOrdinals);
      if(cls) items.push(cls);
    }
    for(let i = 0; i < items.length; i++){
      const it = items[i];
      const next = items[i + 1] || null;
      if(it.kind === "hundred"){
        if(accKind === "unit" && acc >= 1 && acc <= 9){
          acc = acc * 100;
          accKind = "hundred";
        } else if(acc === null){
          acc = 100;
          accKind = "hundred";
        } else {
          flush();
          acc = 100;
          accKind = "hundred";
        }
      } else if(it.kind === "ten"){
        if(accKind === "hundred"){
          acc += it.val;
          accKind = "ten";
        } else {
          flush();
          acc = it.val;
          accKind = "ten";
        }
      } else if(it.kind === "teen"){
        if(accKind === "hundred"){
          acc += it.val;
          accKind = "done";
        } else {
          flush();
          acc = it.val;
          accKind = "done";
        }
      } else if(it.kind === "unit"){
        if(it.val === 0){
          flush();
          chunks.push("0");
        } else if(accKind === "ten" || accKind === "hundred"){
          acc += it.val;
          accKind = "done";
        } else {
          flush();
          acc = it.val;
          accKind = "unit";
        }
      } else if(it.kind === "digits"){
        if(next && next.kind === "hundred" && /^[1-9]$/.test(it.raw)){
          flush();
          acc = it.val;
          accKind = "unit";
        } else {
          flush();
          chunks.push(it.raw);
        }
      }
    }
    flush();
    return chunks.length ? chunks.join("") : null;
  }

  function wordsToInt(tokens){
    const str = parseNumberTokenSeq(tokens, { allowOrdinals: true });
    if(str === null) return null;
    const n = Number(str);
    return Number.isFinite(n) ? n : null;
  }

  // Tekste pakeičia lietuviškus skaičių žodžius į skaitmenis, palikdamas žodžius, skyrybą ir didžiąją „DU“ santrumpą
  function normalizeSpokenNumbersInText(text){
    const raw = String(text || "");
    if(!raw.trim()) return raw;
    const rawTokens = raw.split(/(\s+)/);
    const wordIndices = [];
    const wordInfos = [];
    for(let i = 0; i < rawTokens.length; i++){
      if(!rawTokens[i] || /^\s+$/.test(rawTokens[i])) continue;
      const m = rawTokens[i].match(/^([„“"'(\[]*)(.*?)([.,!?;:)\]"'“”]*)$/);
      const lead = m ? m[1] : "";
      const core = m ? m[2] : rawTokens[i];
      const trail = m ? m[3] : "";
      const foldedCore = foldLt(core).replace(/[^a-z0-9]/g, "");
      const isUppercaseQuarter = core === "DU";
      const cls = isUppercaseQuarter ? null : classifyNumberWord(foldedCore, false);
      wordIndices.push(i);
      wordInfos.push({ idx: i, lead, core, trail, folded: foldedCore, cls, isWordNumber: Boolean(cls && cls.kind !== "digits") });
    }

    const out = rawTokens.slice();
    let wi = 0;
    while(wi < wordInfos.length){
      const cur = wordInfos[wi];
      const isDecSep = info => info && (info.folded === "kablelis" || info.folded === "taskas" || info.folded === "koma");
      const canStart = cur.cls !== null && !cur.lead;
      if(!canStart){ wi++; continue; }

      let end = wi;
      let hasWord = cur.isWordNumber;
      let decPos = -1;
      let halfEnd = -1;

      while(end + 1 < wordInfos.length){
        const prev = wordInfos[end];
        const nxt = wordInfos[end + 1];
        if(prev.trail && !/^[,;]$/.test(prev.trail)) break;
        if(nxt.lead) break;
        if(nxt.cls !== null && !(prev.cls && prev.cls.kind === "digits" && nxt.cls.kind === "digits" && !hasWord)){
          end++;
          if(nxt.isWordNumber) hasWord = true;
          continue;
        }
        if(decPos < 0 && isDecSep(nxt) && end + 2 < wordInfos.length && wordInfos[end + 2].cls !== null && !wordInfos[end + 2].lead){
          decPos = end + 1;
          end += 2;
          hasWord = true;
          continue;
        }
        if(decPos < 0 && (nxt.folded === "ir" || nxt.folded === "su") && end + 2 < wordInfos.length && /^pus[eė]/.test(wordInfos[end + 2].folded)){
          halfEnd = end + 2;
          end += 2;
          hasWord = true;
          break;
        }
        break;
      }

      if(hasWord){
        let replacement = null;
        if(halfEnd >= 0){
          const leftTokens = wordInfos.slice(wi, halfEnd - 1).map(x => x.core);
          const leftStr = parseNumberTokenSeq(leftTokens, { allowOrdinals: false });
          if(leftStr !== null) replacement = `${leftStr},5`;
        } else if(decPos >= 0){
          const leftTokens = wordInfos.slice(wi, decPos).map(x => x.core);
          const rightTokens = wordInfos.slice(decPos + 1, end + 1).map(x => x.core);
          const leftStr = parseNumberTokenSeq(leftTokens, { allowOrdinals: false });
          const rightStr = parseNumberTokenSeq(rightTokens, { allowOrdinals: false });
          if(leftStr !== null && rightStr !== null) replacement = `${leftStr},${rightStr}`;
        } else {
          const seqTokens = wordInfos.slice(wi, end + 1).map(x => x.core);
          replacement = parseNumberTokenSeq(seqTokens, { allowOrdinals: false });
        }
        if(replacement !== null){
          const startTokIdx = wordInfos[wi].idx;
          const endTokIdx = wordInfos[end].idx;
          out[startTokIdx] = `${wordInfos[wi].lead}${replacement}${wordInfos[end].trail}`;
          for(let k = startTokIdx + 1; k <= endTokIdx; k++) out[k] = "";
          wi = end + 1;
          continue;
        }
      }
      wi++;
    }
    return out.join("").replace(/\s{2,}/g, " ").trim();
  }

  function parseLithuanianNumber(text){
    const raw = String(text || "").trim();
    if(!raw) return null;
    const folded = cleanCommand(raw);
    if(folded === "puse" || folded === "pus") return 0.5;
    if(folded.startsWith("pusantro") || folded.startsWith("pusantros")) return 1.5;

    // Pirmiausia tikriname žodinę dešimtainę skyrybą („39 kablelis aštuoni“, „penkiolika taškas penki“, „penki kablelis nulis penki“)
    const sepMatch = folded.match(/^(.+?)\s+(?:kablelis|taskas|koma)\s+(.+)$/);
    if(sepMatch){
      const intStr = parseNumberTokenSeq(sepMatch[1].split(/[\s,;:]+/), { allowOrdinals: true });
      const fracStr = parseNumberTokenSeq(sepMatch[2].split(/[\s,;:]+/), { allowOrdinals: true });
      if(intStr !== null && fracStr !== null){
        const val = Number(`${intStr}.${fracStr}`);
        if(Number.isFinite(val)) return val;
      }
    }

    const halfMatch = folded.match(/^(.+?)\s+(?:ir|su)\s+pus[eė]\b/);
    if(halfMatch){
      const intStr = parseNumberTokenSeq(halfMatch[1].split(/[\s,;:]+/), { allowOrdinals: true });
      if(intStr !== null){
        const n = Number(intStr);
        if(Number.isFinite(n)) return n + 0.5;
      }
    }

    const explicitDec = raw.match(/(\d+[.,]\d+)/);
    if(explicitDec){
      const val = Number(explicitDec[1].replace(",", "."));
      if(Number.isFinite(val)) return val;
    }

    // Jei tekstas maišytas su žodžiais ir skaitmenimis („penki penki“, „penkiolika ml“, „5 penki“), ištraukiame pirmą skaičiaus seką
    const tokens = folded.split(/[\s,;:/+-]+/).filter(Boolean);
    const numRun = [];
    for(const t of tokens){
      if(classifyNumberWord(t, true)) numRun.push(t);
      else if(numRun.length) break;
    }
    if(numRun.length){
      const digitStr = parseNumberTokenSeq(numRun, { allowOrdinals: true });
      if(digitStr !== null){
        const n = Number(digitStr);
        if(Number.isFinite(n)) return n;
      }
    }
    return null;
  }

  function pad2(n){ return String(n).padStart(2, "0"); }

  function formatIsoDateLocal(d){
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function parseLithuanianDate(text, refDate){
    const now = (refDate && typeof refDate.getTime === "function") ? new Date(refDate.getTime()) : new Date();
    const folded = cleanCommand(text);
    if(!folded) return null;
    if(/\bsiandien\b/.test(folded)) return formatIsoDateLocal(now);
    if(/\buzvakar\b/.test(folded)){
      now.setDate(now.getDate() - 2);
      return formatIsoDateLocal(now);
    }
    if(/\bvakar\b/.test(folded)){
      now.setDate(now.getDate() - 1);
      return formatIsoDateLocal(now);
    }
    const ago = folded.match(/pries\s+(.+?)\s+dien/);
    if(ago){
      const days = parseLithuanianNumber(ago[1]);
      if(days && days > 0){
        now.setDate(now.getDate() - Math.round(days));
        return formatIsoDateLocal(now);
      }
    }
    const iso = folded.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
    if(iso){
      const y = Number(iso[1]), m = Number(iso[2]), d = Number(iso[3]);
      if(m >= 1 && m <= 12 && d >= 1 && d <= 31) return `${y}-${pad2(m)}-${pad2(d)}`;
    }
    const dmy = folded.match(/(\d{1,2})[-./](\d{1,2})[-./](\d{4})/);
    if(dmy){
      const d = Number(dmy[1]), m = Number(dmy[2]), y = Number(dmy[3]);
      if(m >= 1 && m <= 12 && d >= 1 && d <= 31) return `${y}-${pad2(m)}-${pad2(d)}`;
    }
    for(const [mWord, mNum] of Object.entries(LT_MONTHS)){
      if(folded.includes(mWord)){
        const yearMatch = folded.match(/\b(20\d{2})\b/);
        const year = yearMatch ? Number(yearMatch[1]) : now.getFullYear();
        const withoutYear = folded.replace(/\b20\d{2}\b/g, " ").replace(mWord, " ");
        const day = parseLithuanianNumber(withoutYear);
        if(day && day >= 1 && day <= 31) return `${year}-${pad2(mNum)}-${pad2(Math.round(day))}`;
      }
    }
    return null;
  }

  function parseLithuanianTime(text, refDate){
    const now = (refDate && typeof refDate.getHours === "function") ? refDate : new Date();
    const folded = cleanCommand(text);
    if(!folded) return null;
    if(/\bdabar\b/.test(folded)) return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    const hm = folded.match(/\b(\d{1,2})\s*[:.]\s*(\d{1,2})\b/);
    if(hm){
      const h = Number(hm[1]), m = Number(hm[2]);
      if(h >= 0 && h <= 23 && m >= 0 && m <= 59) return `${pad2(h)}:${pad2(m)}`;
    }
    const valSplit = folded.match(/^(.+?)\s*(?:val|valand[a-z]*|h)\b(?:\s*(.+))?$/);
    if(valSplit){
      const h = parseLithuanianNumber(valSplit[1]);
      const minRaw = (valSplit[2] || "").replace(/\b(?:min|minut[a-z]*)\b/g, "").trim();
      const m = minRaw ? parseLithuanianNumber(minRaw) : 0;
      if(h !== null && m !== null && Number.isInteger(h) && Number.isInteger(m) && h >= 0 && h <= 23 && m >= 0 && m <= 59){
        return `${pad2(h)}:${pad2(m)}`;
      }
    }
    const cleanMin = folded.replace(/\b(?:min|minut[a-z]*)\b/g, " ").trim();
    const tokens = cleanMin.split(/\s+/).filter(Boolean);
    if(tokens.length >= 1 && tokens.length <= 4){
      const h = wordsToInt([tokens[0]]);
      if(h !== null && h >= 0 && h <= 23){
        const m = tokens.length > 1 ? wordsToInt(tokens.slice(1)) : 0;
        if(m !== null && m >= 0 && m <= 59) return `${pad2(h)}:${pad2(m)}`;
      }
    }
    return null;
  }

  function parseUdderQuarters(text){
    const raw = String(text || "");
    const folded = cleanCommand(raw);
    if(!folded) return [];
    if(/\b(?:visi|visus|visos)\s*(?:4|keturi|keturis)?\b/.test(folded)) return ["KP", "DP", "KU", "DU"];
    const found = new Set();
    if(/\bkp\b|kair\w*\s+priek\w*/.test(folded)) found.add("KP");
    if(/\bdp\b|desin\w*\s+priek\w*/.test(folded)) found.add("DP");
    if(/\bku\b|kair\w*\s+(?:uzpak|galin)\w*/.test(folded)) found.add("KU");
    // Lietuviškas skaičius „du“ reiškia 2 (DP), todėl santrumpą DU atpažįstame tik didžiosiomis raidėmis arba kartu su KP/DP/KU
    if(/\bDU\b/.test(raw) || /desin\w*\s+(?:uzpak|galin)\w*/.test(folded) || (/\b(?:kp|dp|ku)\b/.test(folded) && /\bdu\b/.test(folded))){
      found.add("DU");
    }

    // Skaitinė ketvirčių numeracija: 1 = KP (kairys priekinis), 2 = DP, 3 = KU, 4 = DU
    const numToQuarter = { "1": "KP", "2": "DP", "3": "KU", "4": "DU" };
    const wordToQuarter = {
      vienas: "KP", viena: "KP", vieno: "KP", pirmas: "KP", pirma: "KP", pirmoji: "KP",
      du: "DP", dvi: "DP", dvieju: "DP", antras: "DP", antra: "DP", antroji: "DP",
      trys: "KU", tris: "KU", triju: "KU", trecias: "KU", trecia: "KU", trecioji: "KU",
      keturi: "DU", keturios: "DU", keturis: "DU", keturiu: "DU", ketvirtas: "DU", ketvirta: "DU", ketvirtoji: "DU"
    };
    const isCodeList = /\b(?:KP|DP|KU|DU)\b/.test(raw) || /\b(?:kp|dp|ku)\b/.test(folded);
    const tokens = folded.split(/[\s,.;:/+-]+/).filter(Boolean);
    for(const tok of tokens){
      if(tok === "du" && isCodeList) continue;
      if(Object.prototype.hasOwnProperty.call(wordToQuarter, tok)){
        found.add(wordToQuarter[tok]);
      } else if(/^[1-4]{1,4}$/.test(tok)){
        for(const ch of tok) found.add(numToQuarter[ch]);
      }
    }
    return ["KP", "DP", "KU", "DU"].filter(q => found.has(q));
  }

  function extractSpokenDigits(text){
    const folded = cleanCommand(text);
    if(!folded) return "";
    const tokens = folded.split(/[\s,.;:!?/+-]+/).filter(Boolean);
    const out = [];
    let run = [];
    const flushRun = () => {
      if(!run.length) return;
      const digits = parseNumberTokenSeq(run, { allowOrdinals: false });
      if(digits) out.push(digits);
      run = [];
    };
    for(const tok of tokens){
      if(/^[a-z]+\d+$/.test(tok)){
        // pvz. „lt000011114567“
        flushRun();
        out.push(tok.replace(/[^0-9]/g, ""));
      } else if(classifyNumberWord(tok, false)){
        run.push(tok);
      } else {
        flushRun();
      }
    }
    flushRun();
    return out.join("").replace(/[^0-9]/g, "");
  }

  function formatAnimalNumberShort(num){
    const s = String(num || "").trim();
    if(!s) return "";
    const digits = s.replace(/[^0-9]/g, "");
    if(digits.length > 5) return digits.slice(-5);
    return s;
  }

  function formatAnimalNumbersShortList(rawStr){
    return String(rawStr || "")
      .split(",")
      .map(s => formatAnimalNumberShort(s))
      .filter(Boolean)
      .join(", ");
  }

  function spaceDigits(str){
    return String(str || "").replace(/\d/g, d => `${d} `).replace(/\s+/g, " ").trim();
  }

  function formatAnimalNumberForSpeech(num, full){
    const s = String(num || "").trim();
    if(!s) return "";
    if(full){
      const m = s.match(/^([A-Za-z]+)([0-9]+)$/);
      if(m) return `${m[1].toUpperCase()} ${spaceDigits(m[2])}`;
      if(/[0-9]{4,}/.test(s)) return s.replace(/[0-9]+/g, d => spaceDigits(d));
      return s;
    }
    const shortVal = formatAnimalNumberShort(s);
    if(/^[0-9]{2,}$/.test(shortVal)) return spaceDigits(shortVal);
    return shortVal;
  }

  function formatAnimalListForSpeech(rawStr, full){
    return String(rawStr || "")
      .split(",")
      .map(s => formatAnimalNumberForSpeech(s, full))
      .filter(Boolean)
      .join("; ");
  }

  function splitMultiAnimalQueries(text){
    const raw = String(text || "").trim();
    if(!raw) return [];
    const parts = raw
      .split(/(?:[,;]+|\s+(?:ir|plius|dar|taip\s+pat)\s+)/i)
      .map(s => s.trim())
      .filter(Boolean);
    if(parts.length <= 1) return [raw];
    if(parts.every(p => extractSpokenDigits(p).length >= 3)){
      return parts;
    }
    return [raw];
  }

  function levenshtein(a, b){
    const m = a.length, n = b.length;
    if(!m) return n;
    if(!n) return m;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for(let i = 0; i <= m; i++) dp[i][0] = i;
    for(let j = 0; j <= n; j++) dp[0][j] = j;
    for(let i = 1; i <= m; i++){
      for(let j = 1; j <= n; j++){
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return dp[m][n];
  }

  function phoneticFold(str){
    return foldLt(str)
      .replace(/ph/g, "f")
      .replace(/x/g, "ks")
      .replace(/c(?=[eiy])/g, "s")
      .replace(/c/g, "k")
      .replace(/q/g, "k")
      .replace(/w/g, "v")
      .replace(/y/g, "i")
      .replace(/([a-z])\1+/g, "$1");
  }

  function fuzzyScore(query, target){
    const q = foldLt(query);
    const t = foldLt(target);
    if(!q || !t) return 0;
    if(q === t) return 100;
    if(t.startsWith(q)) return 92;
    if(t.includes(q)) return 84;
    const qp = phoneticFold(q);
    const tp = phoneticFold(t);
    if(qp === tp) return 96;
    if(tp.startsWith(qp)) return 90;
    if(tp.includes(qp)) return 82;
    const qTokens = qp.split(/[^a-z0-9]+/).filter(w => w.length >= 2);
    const tTokens = tp.split(/[^a-z0-9]+/).filter(w => w.length >= 2);
    if(!qTokens.length || !tTokens.length) return 0;
    let total = 0;
    for(const qt of qTokens){
      let best = 0;
      for(const tt of tTokens){
        if(tt === qt){ best = 1; break; }
        if(tt.startsWith(qt) || qt.startsWith(tt)){ best = Math.max(best, 0.88); continue; }
        if(tt.includes(qt)){ best = Math.max(best, 0.78); continue; }
        const maxLen = Math.max(qt.length, tt.length);
        if(maxLen >= 4){
          const dist = levenshtein(qt, tt);
          const sim = 1 - dist / maxLen;
          if(sim >= 0.65) best = Math.max(best, sim * 0.85);
        }
      }
      total += best;
    }
    return Math.round((total / qTokens.length) * 82);
  }

  function matchFarm(text, farms){
    if(!farms || !farms.length) return { matches: [] };
    const q = cleanCommand(text);
    const scored = farms.map(f => {
      const s1 = fuzzyScore(q, f.holder);
      const s2 = fuzzyScore(q, f.holding);
      const s3 = fuzzyScore(q, `${f.holder} ${f.holding}`);
      return { farm: f, score: Math.max(s1, s2, s3) };
    }).filter(x => x.score >= 55).sort((a, b) => b.score - a.score);
    if(!scored.length) return { matches: [] };
    const top = scored[0].score;
    return { matches: scored.filter(x => x.score >= top - 8).map(x => x.farm), bestScore: top };
  }

  function matchAnimal(text, animals){
    const raw = String(text || "").trim();
    const q = cleanCommand(raw);
    const digits = extractSpokenDigits(raw);
    if(!animals || !animals.length) return { matches: [], digits };

    const exact = animals.filter(a => foldLt(a.number) === q || (digits.length >= 6 && String(a.number || "").replace(/[^0-9]/g, "") === digits));
    if(exact.length) return { matches: exact, digits };

    if(digits.length >= 3){
      const suffix = animals.filter(a => String(a.number || "").replace(/[^0-9]/g, "").endsWith(digits));
      if(suffix.length) return { matches: suffix, digits };
      const contains = animals.filter(a => String(a.number || "").replace(/[^0-9]/g, "").includes(digits));
      if(contains.length) return { matches: contains, digits };
    }

    const byName = animals.filter(a => a.name && fuzzyScore(q, a.name) >= 75);
    if(byName.length) return { matches: byName, digits };

    return { matches: [], digits };
  }

  function matchBatch(text, batches){
    if(!batches || !batches.length) return { matches: [] };
    const q = cleanCommand(text);
    const serialHintMatch = q.match(/serij[a-z]*\s+([a-z0-9-]+)/);
    const serialHint = serialHintMatch ? serialHintMatch[1] : "";
    const nameQuery = serialHintMatch ? q.replace(serialHintMatch[0], " ").trim() : q;

    const scored = batches.map(b => {
      let score = nameQuery ? Math.max(fuzzyScore(nameQuery, b.name), fuzzyScore(nameQuery, `${b.name} ${b.serial}`)) : 0;
      if(serialHint && foldLt(b.serial).includes(serialHint)) score = Math.max(score + 20, 88);
      if(!nameQuery && serialHint && foldLt(b.serial).includes(serialHint)) score = 95;
      return { batch: b, score };
    }).filter(x => x.score >= 52).sort((a, b) => b.score - a.score);

    if(!scored.length) return { matches: [] };
    const top = scored[0].score;
    return { matches: scored.filter(x => x.score >= top - 6).map(x => x.batch), bestScore: top };
  }

  function matchRoute(text, catalogRoutes){
    const q = cleanCommand(text);
    if(!q) return "";
    if(Array.isArray(catalogRoutes) && catalogRoutes.length){
      for(const r of catalogRoutes){
        if(fuzzyScore(q, r) >= 72) return r;
      }
      for(const group of ROUTE_CANONICAL){
        if(group.keys.some(k => q === k || q.includes(k))){
          const catMatch = catalogRoutes.find(r => {
            const rf = foldLt(r);
            return group.keys.some(k => rf.includes(k));
          });
          if(catMatch) return catMatch;
          return group.canonical;
        }
      }
    }
    for(const group of ROUTE_CANONICAL){
      if(group.keys.some(k => q === k || q.includes(k))) return group.canonical;
    }
    return String(text || "").trim();
  }

  function matchByRules(text, rules){
    const q = cleanCommand(text);
    if(!q) return null;
    for(const rule of rules){
      if(rule.words.some(w => q === w || q.includes(w))) return rule.value;
    }
    return null;
  }

  function matchCategory(text){ return matchByRules(text, CATEGORY_RULES); }
  function matchCondition(text){ return matchByRules(text, CONDITION_RULES); }
  function matchOutcome(text){ return matchByRules(text, OUTCOME_RULES); }

  function matchUsageType(text){
    const q = cleanCommand(text);
    if(!q) return null;
    if(/perduot|laikytoj|testin|paliek|43[.,]?9/.test(q)) return "testinis";
    if(/sunaudot|gydytoj|pats|suleid|pritaik/.test(q)) return "sunaudota";
    return null;
  }

  function parseGlobalCommand(rawText){
    const q = cleanCommand(rawText);
    if(!q) return { type: "empty" };

    if(/^(?:patvirtinu ir nurasau|patvirtinti ir nurasyti|patvirtinu gydyma ir nurasau|patvirtinu gydyma)$/.test(q)){
      return { type: "commit_review" };
    }
    if(/^(?:pauze|palauk|luktelk|neklausyk|neirasyk|neirasinek|pristabdyk|uzmigdyk)$/.test(q)){
      return { type: "pause" };
    }
    if(/(?:^|\s)(?:diktuojam toliau|tesiam irasa|tesiam gydyma|tesiam diktavima|vedly klausyk|mikrofone klausyk|pratesiam irasa|pratesk irasa|prabusk vedly)(?:\s|$)/.test(q)){
      return { type: "resume" };
    }
    if(/^(?:stop|sustok|uzteks|baigiam|isjunk mikrofona|stabdyk)$/.test(q)){
      return { type: "stop" };
    }
    if(/^(?:toliau|kitas|kitas laukas|pirmyn|praleisti|praleisk|tinka|gerai toliau)$/.test(q)){
      return { type: "next" };
    }
    if(/^(?:atgal|ankstesnis|ankstesnis laukas|grizk|grizti)$/.test(q)){
      return { type: "prev" };
    }
    if(/^(?:pakartok|dar karta|koks laukas|kur esu|kas cia|pakartoti)$/.test(q)){
      return { type: "repeat" };
    }
    if(/^(?:perskaityk viska|perskaityk|ka irasiau|santrauka|ka suvedziau|patikrink viska|ka parinkau)$/.test(q)){
      return { type: "summary" };
    }
    if(/^(?:visas numeris|visa numeri|pilnas numeris|pilna numeri|perskaityk visa numeri|koks visas numeris|visi numeriai|pilni numeriai)$/.test(q)){
      return { type: "full_animal_number" };
    }
    if(/^(?:isvalyk|isvalyti|trink|istrink|istrinti|tuscia|valyk)$/.test(q)){
      return { type: "clear" };
    }
    if(/^(?:pagalba|komandos|ka moki)$/.test(q)){
      return { type: "help" };
    }
    if(/^(?:visi laukai|pilnas rezimas|rodyti visus laukus)$/.test(q)){
      return { type: "mode", mode: "full" };
    }
    if(/^(?:greitas rezimas|tik pagrindiniai|pagrindiniai laukai)$/.test(q)){
      return { type: "mode", mode: "quick" };
    }
    if(/^(?:paskutinis gydymas|paskutinis irasas|paskutinis|istorija|rodyti istorija|parodyk istorija|kas buvo anksciau|ankstesnis gydymas)$/.test(q)){
      return { type: "last_treatment" };
    }
    if(/^(?:prideti vaista|pridek vaista|naujas vaistas|dar vienas vaistas|antras vaistas|trecias vaistas)$/.test(q)){
      return { type: "add_med" };
    }
    if(/^(?:pasalinti vaista|istrinti vaista|salinti vaista|nuimti vaista)$/.test(q)){
      return { type: "remove_med" };
    }
    if(/^(?:nuimk paskutini|nuimti paskutini|pasalinti paskutini|pasalink paskutini|atsauk paskutini|istrink paskutini|nuimti gyvuli|nuimk gyvuli|pasalinti gyvuli|pasalink gyvuli|nuimti gyvuna|pasalinti gyvuna)$/.test(q)){
      return { type: "remove_last_animal" };
    }

    // Galima užbaigti frazę komanda vienu įkvėpimu: „mastitas toliau“, „39,8 toliau“, „pridėti gyvulį 8910 toliau“
    const trailingMatch = String(rawText || "").trim().match(/^(.+?)[,;:\s]+(toliau|kitas(?:\s+laukas)?|pirmyn|atgal|ankstesnis(?:\s+laukas)?)[.,!?;:\s]*$/i);
    if(trailingMatch){
      const lead = trailingMatch[1].trim();
      const tail = cleanCommand(trailingMatch[2]);
      if(lead){
        const after = /^(?:atgal|ankstesnis)/.test(tail) ? "prev" : "next";
        const leadCmd = parseGlobalCommand(lead);
        return { type: "compound", first: leadCmd, after };
      }
    }

    const addAnimal = String(rawText || "").trim().match(/^(?:prid[eė]ti|prid[eė]k|dar\s+vien[aąs]?|plius)\s+(?:gyv[uū][ln][a-zA-ZąčęėįšųūžĄČĘĖĮŠŲŪŽ]*|karv[a-zA-ZąčęėįšųūžĄČĘĖĮŠŲŪŽ]*|ver[šs]el[a-zA-ZąčęėįšųūžĄČĘĖĮŠŲŪŽ]*)(?:\s+(.+))?$/i);
    if(addAnimal){
      return { type: "add_animal", value: (addAnimal[1] || "").trim() };
    }

    const strippedRaw = String(rawText || "").trim().replace(/^(?:eik|pereik|persok|gr[iį][zž]k|atgal)?\s*(?:[iį]|prie)\s+/i, "").trim();
    const strippedFolded = cleanCommand(strippedRaw);

    const aliasList = [];
    for(const step of FULL_STEPS){
      for(const alias of step.aliases){
        aliasList.push({ stepId: step.id, alias });
      }
    }
    aliasList.sort((a, b) => b.alias.length - a.alias.length);

    for(const item of aliasList){
      if(strippedFolded === item.alias){
        return { type: "jump", stepId: item.stepId, inlineValue: "" };
      }
      if(strippedFolded.startsWith(item.alias + " ")){
        const aliasWordCount = item.alias.split(/\s+/).length;
        const origWords = strippedRaw.split(/\s+/);
        const remainder = origWords.slice(aliasWordCount).join(" ").trim();
        return { type: "jump", stepId: item.stepId, inlineValue: remainder };
      }
    }

    return { type: "value", text: String(rawText || "").trim() };
  }

  function createController(deps){
    const api = (deps && deps.api) || window.vetTreatmentFormApi;
    const getEl = (deps && deps.getEl) || (id => document.getElementById(id));
    const speakFn = (deps && deps.speak) || null;
    const onStateChange = (deps && deps.onStateChange) || null;
    const nowFn = (deps && deps.now) || (() => new Date());

    const state = {
      active: false,
      listening: false,
      paused: false,
      mode: "full",
      autoAdvance: Boolean(deps && deps.autoAdvance), // numatytasis false: niekada neperšoka nebaigus kalbėti
      stepId: "farm",
      activeMedIndex: 0,
      fieldDictated: false,
      appendNextAnimal: false,
      speakEnabled: true,
      pendingChoice: null,
      lastPrompt: "",
      lastHeard: "",
      lastReply: ""
    };

    function isGroupMode(){
      return Boolean(api && typeof api.getSelectedAnimals === "function" && api.getSelectedAnimals().length > 1);
    }

    function resolveConditionValue(matchedVal){
      const isGroup = isGroupMode();
      if(matchedVal === "Kliniškai sveikas" || matchedVal === "Kliniškai sveiki"){
        const condEl = getEl("t-condition");
        const opts = condEl && condEl.options ? [...condEl.options].map(o => o.value) : [];
        if(isGroup){
          if(!opts.length || opts.includes("Kliniškai sveiki")) return "Kliniškai sveiki";
        } else {
          if(!opts.length || opts.includes("Kliniškai sveikas")) return "Kliniškai sveikas";
        }
        if(opts.includes("Kliniškai sveiki")) return "Kliniškai sveiki";
        if(opts.includes("Kliniškai sveikas")) return "Kliniškai sveikas";
        return isGroup ? "Kliniškai sveiki" : "Kliniškai sveikas";
      }
      return matchedVal;
    }

    function getStepList(){
      const base = isGroupMode() ? FULL_STEPS.filter(s => s.id !== "temp") : FULL_STEPS;
      if(state.mode === "quick"){
        const list = base.filter(s => QUICK_STEP_IDS.includes(s.id));
        if(!list.some(s => s.id === state.stepId)) return base;
        return list;
      }
      return base;
    }

    function currentStep(){
      return FULL_STEPS.find(s => s.id === state.stepId) || FULL_STEPS[0];
    }

    function currentStepIndex(){
      const list = getStepList();
      const idx = list.findIndex(s => s.id === state.stepId);
      return idx >= 0 ? idx : 0;
    }

    function getStepValueDisplay(stepId){
      if(!api) return "";
      const v = id => String(getEl(id)?.value || "").trim();
      switch(stepId){
        case "farm": {
          const fId = v("t-farm");
          const farm = api.getFarms().find(f => f.id === fId);
          return farm ? farm.holder : "";
        }
        case "date": return v("t-date");
        case "dose_time": return v("t-dose-time");
        case "animal": return formatAnimalNumbersShortList(v("t-animal-num"));
        case "species_sex": return v("t-species-sex");
        case "withhold_species": return v("t-withhold-species");
        case "animal_category": {
          const sel = getEl("t-animal-category");
          if(!sel) return "";
          const opt = [...(sel.options || [])].find(o => o.value === sel.value);
          return opt ? opt.textContent : sel.value;
        }
        case "age": return v("t-age");
        case "onset": return v("t-onset");
        case "condition": return v("t-condition");
        case "state": return v("t-state");
        case "temp": return v("t-temp") ? `${v("t-temp")} °C` : "";
        case "tests": return v("t-tests");
        case "diagnosis": return v("t-diag");
        case "udder_quarters": {
          const qs = typeof api.getUdderQuarters === "function" ? api.getUdderQuarters() : [];
          return qs.length ? qs.join(", ") : "";
        }
        case "withhold_note": return v("t-withhold");
        case "outcome": return v("t-outcome");
        case "vet": return v("t-vet");
        case "med_batch":
        case "med_qty":
        case "med_route":
        case "med_dose":
        case "med_course_days":
        case "med_interval_hours":
        case "med_usage_type": {
          const rows = api.getMedRows();
          const row = rows[state.activeMedIndex];
          if(!row) return "";
          if(stepId === "med_batch"){
            const b = api.getAvailableBatches().find(x => x.id === row.batchId);
            return b ? b.name : "";
          }
          if(stepId === "med_qty") return row.qty ? String(row.qty) : "";
          if(stepId === "med_route") return row.route || "";
          if(stepId === "med_dose") return row.dose || "";
          if(stepId === "med_course_days") return row.courseDays ? `${row.courseDays} ${row.courseMode === "doses" ? "kartus" : "d."}` : "";
          if(stepId === "med_interval_hours") return row.intervalHours ? `kas ${row.intervalHours} val.` : "";
          if(stepId === "med_usage_type") return row.usageType === "testinis" ? "Tęstiniam gydymui" : "Sunaudota";
          return "";
        }
        case "review":
          return api.isReviewOpen() ? "Atidaryta" : "";
        default:
          return "";
      }
    }

    function buildStepPrompt(forSpeech){
      const step = currentStep();
      const rawAnimal = step.id === "animal" ? String(getEl("t-animal-num")?.value || "").trim() : "";
      const curVal = (step.id === "animal" && forSpeech && rawAnimal)
        ? formatAnimalListForSpeech(rawAnimal, false)
        : getStepValueDisplay(step.id);
      const medPrefix = step.medField && state.activeMedIndex > 0 ? `${state.activeMedIndex + 1} vaistas: ` : "";
      if(curVal && step.id !== "review"){
        return `${medPrefix}${step.label}: ${curVal}.`;
      }
      return `${medPrefix}${step.prompt}`;
    }

    function buildFullSummary(forSpeech){
      const parts = [];
      const add = (label, val) => { if(val) parts.push(`${label}: ${val}`); };
      const rawAnimal = String(getEl("t-animal-num")?.value || "").trim();
      add("Ūkis", getStepValueDisplay("farm"));
      add("Data", getStepValueDisplay("date"));
      add("Laikas", getStepValueDisplay("dose_time"));
      add("Gyvulys", forSpeech ? formatAnimalListForSpeech(rawAnimal, false) : formatAnimalNumbersShortList(rawAnimal));
      add("Rūšis ir lytis", getStepValueDisplay("species_sex"));
      add("Amžius", getStepValueDisplay("age"));
      add("Būklė", getStepValueDisplay("condition"));
      add("Komentaras", getStepValueDisplay("state"));
      add("Temperatūra", getStepValueDisplay("temp"));
      add("Tyrimai", getStepValueDisplay("tests"));
      add("Diagnozė", getStepValueDisplay("diagnosis"));
      add("Ketvirčiai", getStepValueDisplay("udder_quarters"));
      const rows = api ? api.getMedRows() : [];
      const batches = api ? api.getAvailableBatches() : [];
      rows.forEach((r, i) => {
        if(!r.batchId && !r.qty) return;
        const b = batches.find(x => x.id === r.batchId);
        const name = b ? b.name : "nepasirinktas vaistas";
        const unit = b ? b.unit : "";
        const bits = [name];
        if(r.qty) bits.push(`${r.qty} ${unit}`.trim());
        if(r.route) bits.push(r.route);
        if(r.courseDays) bits.push(`${r.courseDays} ${r.courseMode === "doses" ? "kartus" : "d."}`);
        if(r.intervalHours) bits.push(`kas ${r.intervalHours} val.`);
        if(r.usageType === "testinis") bits.push("tęstiniam gydymui");
        parts.push(`${i + 1} vaistas: ${bits.join(", ")}`);
      });
      add("Išlauka", getStepValueDisplay("withhold_note"));
      add("Baigtis", getStepValueDisplay("outcome"));
      add("Gydytojas", getStepValueDisplay("vet"));
      if(!parts.length) return "Forma tuščia.";
      return parts.join(". ") + ".";
    }

    function emit(reply, opts){
      state.lastReply = reply;
      state.lastPrompt = buildStepPrompt(false);
      if(onStateChange) onStateChange(getSnapshot());
      const spoken = (opts && opts.speakText) ? opts.speakText : reply;
      if(state.speakEnabled && speakFn && !(opts && opts.silent)){
        speakFn(spoken);
      }
      return { ok: true, reply, spoken, stepId: state.stepId, activeMedIndex: state.activeMedIndex, state: getSnapshot() };
    }

    function invalidateReviewIfOpen(){
      if(api && api.isReviewOpen()) api.closeReview();
    }

    function markVoice(note){
      if(api && typeof api.markVoiceSourced === "function") api.markVoiceSourced(note);
    }

    function fireElEvent(inp, type){
      if(!inp) return;
      if(type === "change" && typeof inp.onchange === "function") inp.onchange();
      if(type === "input" && typeof inp.oninput === "function") inp.oninput();
      if(typeof inp.dispatchEvent === "function" && typeof Event === "function"){
        try{ inp.dispatchEvent(new Event(type, { bubbles: true })); }catch(_){}
      }
    }

    function moveToStep(stepId, announcePrefix, announceSpeakPrefix){
      state.pendingChoice = null;
      state.fieldDictated = false;
      state.appendNextAnimal = false;
      state.stepId = stepId;
      if(stepId === "review"){
        const rev = api ? api.openReview() : { ok: false, message: "Forma nepasiekiama." };
        if(rev.ok){
          const body = "Peržiūra atidaryta. Patikrink ir paspausk arba sakyk „patvirtinu ir nurašau“.";
          return emit(announcePrefix ? `${announcePrefix} ${body}` : body, {
            speakText: announceSpeakPrefix ? `${announceSpeakPrefix} ${body}` : (announcePrefix ? `${announcePrefix} ${body}` : body)
          });
        }
        const errBody = `Trūksta duomenų: ${rev.message || "patikrink privalomus laukus"}.`;
        return emit(announcePrefix ? `${announcePrefix} ${errBody}` : errBody);
      }
      const prompt = buildStepPrompt(false);
      const spokenPrompt = buildStepPrompt(true);
      const fullReply = announcePrefix ? `${announcePrefix} ${prompt}` : prompt;
      const fullSpoken = (announceSpeakPrefix || announcePrefix) ? `${announceSpeakPrefix || announcePrefix} ${spokenPrompt}` : spokenPrompt;
      return emit(fullReply, { speakText: fullSpoken });
    }

    function moveRelative(delta, announcePrefix, announceSpeakPrefix){
      const list = getStepList();
      const idx = currentStepIndex();
      const nextIdx = Math.max(0, Math.min(list.length - 1, idx + delta));
      return moveToStep(list[nextIdx].id, announcePrefix, announceSpeakPrefix);
    }

    function finishField(confirmText, confirmSpeakText){
      state.fieldDictated = true;
      if(state.autoAdvance){
        return moveRelative(1, confirmText, confirmSpeakText);
      }
      return emit(confirmText, confirmSpeakText ? { speakText: confirmSpeakText } : undefined);
    }

    function setFreeTextInput(elId, text, step){
      invalidateReviewIfOpen();
      const inp = getEl(elId);
      if(!inp) return text;
      const cur = String(inp.value || "").trim();
      const nextVal = (step && step.appendable && state.fieldDictated && cur) ? `${cur} ${text}` : text;
      inp.value = nextVal;
      fireElEvent(inp, "input");
      return nextVal;
    }

    function applyChoiceIndex(choiceIdx){
      const pending = state.pendingChoice;
      if(!pending || !pending.items || choiceIdx < 0 || choiceIdx >= pending.items.length){
        return emit(`Sakyk 1–${pending?.items?.length || 1}.`);
      }
      const picked = pending.items[choiceIdx];
      state.pendingChoice = null;
      invalidateReviewIfOpen();
      if(pending.kind === "farm"){
        api.setFarm(picked.id);
        markVoice(`ūkis: ${picked.holder}`);
        return finishField(`Ūkis: ${picked.holder}.`);
      }
      if(pending.kind === "animal"){
        api.selectAnimal(`${picked.farm_id}::${picked.number}`, { append: Boolean(pending.append) });
        markVoice(`gyvulys: ${picked.number}`);
        const shortNum = formatAnimalNumberShort(picked.number);
        const spokenNum = formatAnimalNumberForSpeech(picked.number, false);
        const prefix = pending.append ? "Pridėtas" : "Gyvulys";
        return finishField(`${prefix}: ${shortNum}.`, `${prefix}: ${spokenNum}.`);
      }
      if(pending.kind === "batch"){
        api.updateMedRow(state.activeMedIndex, { batchId: picked.id });
        markVoice(`vaistas: ${picked.name}`);
        return finishField(`Vaistas: ${picked.name}, serija ${picked.serial || "nenurodyta"}.`);
      }
      return emit("Atšaukta.");
    }

    function applyAnimalInput(text, append){
      invalidateReviewIfOpen();
      let cleanInput = String(text || "").trim();
      const foldedInput = cleanCommand(cleanInput);

      // Vienas žodis „dar“ / „pridėk“ / „plius“ / „dar vieną“ (su pauze prieš numerį) NIEKADA neištrina esamų gyvulių
      if(/^(?:dar|daro|plius|ir|pridek|prideti|dar\s+vien[as]?)$/.test(foldedInput)){
        state.pendingChoice = null;
        state.appendNextAnimal = true;
        return emit("Pridėk gyvulį.");
      }

      const existingCount = (api && typeof api.getSelectedAnimals === "function") ? api.getSelectedAnimals().length : 0;
      let forceReplace = false;
      let effectiveAppend = Boolean(append || state.appendNextAnimal);
      state.appendNextAnimal = false;

      // Aiškus pakeitimas: „pakeisk 4567“ arba „tik 4567“
      const explicitReplace = cleanInput.match(/^(?:pakeisk|pakeisti|tik)\s+(.+)$/i);
      if(explicitReplace){
        forceReplace = true;
        effectiveAppend = false;
        cleanInput = explicitReplace[1].trim();
      } else {
        // Kelių gyvulių papildymas esant gyvulio žingsnyje: „pridėk 8910“, „dar 8910“, „plius 8910“, „ir 8910“
        const inlineAdd = cleanInput.match(/^(?:prid[eė]k|prid[eė]ti|dar\s+vien[aąs]?|dar|daro|plius|ir)\s+(.+)$/i);
        if(inlineAdd){
          effectiveAppend = true;
          cleanInput = inlineAdd[1].trim();
        }
        // Saugiklis: jei jau pasirinktas bent 1 tikras ūkio gyvulys, papildomas numeris NIEKADA neištrina esamų
        if(existingCount > 0){
          effectiveAppend = true;
        }
      }

      const farmId = getEl("t-farm")?.value || "";
      const animals = api ? api.getFarmAnimals(farmId) : [];
      const parts = splitMultiAnimalQueries(cleanInput);

      if(parts.length > 1){
        const addedNums = [];
        const notFound = [];
        let firstAmbiguous = null;
        parts.forEach((part, idx) => {
          const shouldAppend = idx === 0 ? effectiveAppend : true;
          const res = matchAnimal(part, animals);
          if(res.matches.length === 1){
            const a = res.matches[0];
            api.selectAnimal(`${a.farm_id}::${a.number}`, { append: shouldAppend });
            addedNums.push(a.number);
          } else if(res.matches.length > 1 && !firstAmbiguous){
            firstAmbiguous = { part, matches: res.matches.slice(0, 5), append: true };
          } else if(res.matches.length === 0){
            notFound.push(normalizeSpokenNumbersInText(part));
          }
        });
        if(addedNums.length){
          markVoice(`gyvuliai: ${addedNums.join(", ")}`);
          const shortList = addedNums.map(formatAnimalNumberShort).join(", ");
          const spokenList = addedNums.map(n => formatAnimalNumberForSpeech(n, false)).join("; ");
          const totalCount = typeof api.getSelectedAnimals === "function" ? api.getSelectedAnimals().length : addedNums.length;
          if(firstAmbiguous){
            state.pendingChoice = { kind: "animal", items: firstAmbiguous.matches, append: true };
            const optDisp = firstAmbiguous.matches.map((a, i) => `${i + 1}) ${formatAnimalNumberShort(a.number)}${a.name ? " " + a.name : ""}`).join("; ");
            const optSpoken = firstAmbiguous.matches.map((a, i) => `${i + 1}) ${formatAnimalNumberForSpeech(a.number, false)}${a.name ? " " + a.name : ""}`).join("; ");
            return emit(
              `Pridėta: ${shortList}. Dar radau kelis (${normalizeSpokenNumbersInText(firstAmbiguous.part)}): ${optDisp}. Sakyk pirmas arba antras.`,
              { speakText: `Pridėta: ${spokenList}. Dar radau kelis: ${optSpoken}. Sakyk pirmas arba antras.` }
            );
          }
          const missDisp = notFound.length ? ` Neradau: ${notFound.join(", ")}.` : "";
          const countLabel = effectiveAppend ? `Pridėti ${addedNums.length} (iš viso ${totalCount}): ${shortList}.${missDisp}` : `Gyvuliai (${totalCount}): ${shortList}.${missDisp}`;
          const countSpoken = effectiveAppend ? `Pridėti ${addedNums.length}, iš viso ${totalCount}: ${spokenList}.${missDisp}` : `Gyvuliai, ${totalCount}: ${spokenList}.${missDisp}`;
          return effectiveAppend ? emit(countLabel, { speakText: countSpoken }) : finishField(countLabel, countSpoken);
        }
      }

      const res = matchAnimal(cleanInput, animals);
      if(res.matches.length === 1){
        const a = res.matches[0];
        api.selectAnimal(`${a.farm_id}::${a.number}`, { append: effectiveAppend });
        markVoice(`gyvulys: ${a.number}`);
        const shortNum = formatAnimalNumberShort(a.number);
        const spokenNum = formatAnimalNumberForSpeech(a.number, false);
        const totalCount = typeof api.getSelectedAnimals === "function" ? api.getSelectedAnimals().length : 1;
        if(effectiveAppend){
          const extraCnt = totalCount > 1 ? ` (iš viso ${totalCount})` : "";
          const extraSpoken = totalCount > 1 ? `, iš viso ${totalCount}` : "";
          return emit(`Pridėtas: ${shortNum}${extraCnt}.`, { speakText: `Pridėtas: ${spokenNum}${extraSpoken}.` });
        }
        return finishField(`Gyvulys: ${shortNum}.`, `Gyvulys: ${spokenNum}.`);
      }
      if(res.matches.length > 1){
        const top = res.matches.slice(0, 5);
        state.pendingChoice = { kind: "animal", items: top, append: effectiveAppend };
        const listTxt = top.map((a, i) => `${i + 1}) ${formatAnimalNumberShort(a.number)}${a.name ? " " + a.name : ""}`).join("; ");
        const spokenTxt = top.map((a, i) => `${i + 1}) ${formatAnimalNumberForSpeech(a.number, false)}${a.name ? " " + a.name : ""}`).join("; ");
        return emit(
          `Radau ${res.matches.length} gyvulius: ${listTxt}. Sakyk pirmas arba antras.`,
          { speakText: `Radau ${res.matches.length} gyvulius: ${spokenTxt}. Sakyk pirmas arba antras.` }
        );
      }
      // Jei jau yra pasirinktų ūkio gyvulių, o mikrofonas pagavo pašalinį žodį be skaitmenų – neištriname ir neteršiame sąrašo
      const normalizedManual = normalizeSpokenNumbersInText(cleanInput);
      const spokenDigits = extractSpokenDigits(cleanInput);
      if(existingCount > 0 && !forceReplace && !spokenDigits){
        return emit(`Gyvulio „${cleanInput}“ neradau. Esami ${existingCount} išsaugoti.`);
      }
      const manualVal = normalizedManual || cleanInput;
      const inp = getEl("t-animal-num");
      if(inp){
        inp.value = (effectiveAppend && inp.value.trim()) ? `${inp.value.trim()}, ${manualVal}` : manualVal;
        fireElEvent(inp, "input");
      }
      markVoice(`gyvulys: ${manualVal}`);
      const shortManual = formatAnimalNumbersShortList(manualVal);
      const spokenManual = formatAnimalListForSpeech(manualVal, false);
      return effectiveAppend
        ? emit(`Pridėta: ${shortManual}.`, { speakText: `Pridėta: ${spokenManual}.` })
        : finishField(`Įrašiau ranka: ${shortManual}.`, `Įrašiau ranka: ${spokenManual}.`);
    }

    function setSimpleInput(elId, val, eventType){
      invalidateReviewIfOpen();
      const inp = getEl(elId);
      if(!inp) return false;
      inp.value = val;
      if(eventType) fireElEvent(inp, eventType);
      return true;
    }

    function applyValueToCurrentStep(rawText){
      const step = currentStep();
      const text = String(rawText || "").trim();
      const folded = cleanCommand(text);

      if(state.pendingChoice && Object.prototype.hasOwnProperty.call(LT_ORDINAL_CHOICE, folded)){
        return applyChoiceIndex(LT_ORDINAL_CHOICE[folded]);
      }

      if(step.id !== "review") invalidateReviewIfOpen();

      switch(step.id){
        case "farm": {
          const farms = api ? api.getFarms() : [];
          if(!farms.length) return emit("Ūkių sąrašas tuščias.");
          const res = matchFarm(text, farms);
          if(res.matches.length === 1){
            api.setFarm(res.matches[0].id);
            markVoice(`ūkis: ${res.matches[0].holder}`);
            return finishField(`Ūkis: ${res.matches[0].holder}.`);
          }
          if(res.matches.length > 1){
            const top = res.matches.slice(0, 5);
            state.pendingChoice = { kind: "farm", items: top };
            const listTxt = top.map((f, i) => `${i + 1}) ${f.holder}`).join("; ");
            return emit(`Keli ūkiai: ${listTxt}. Sakyk pirmas arba antras.`);
          }
          return emit(`Ūkio „${text}“ neradau.`);
        }
        case "date": {
          const iso = parseLithuanianDate(text, nowFn());
          if(!iso) return emit(`Datos nesupratau: „${text}“.`);
          setSimpleInput("t-date", iso, "change");
          markVoice(`data: ${iso}`);
          return finishField(`Data: ${iso}.`);
        }
        case "dose_time": {
          const hm = parseLithuanianTime(text, nowFn());
          if(!hm) return emit(`Laiko nesupratau: „${text}“.`);
          setSimpleInput("t-dose-time", hm, "change");
          markVoice(`laikas: ${hm}`);
          return finishField(`Laikas: ${hm}.`);
        }
        case "animal":
          return applyAnimalInput(text, false);
        case "species_sex":
          setSimpleInput("t-species-sex", text, "input");
          markVoice(`rūšis ir lytis: ${text}`);
          return finishField(`Rūšis ir lytis: ${text}.`);
        case "withhold_species":
          setSimpleInput("t-withhold-species", text, "change");
          markVoice(`rūšis: ${text}`);
          return finishField(`Rūšis: ${text}.`);
        case "animal_category": {
          const cat = matchCategory(text);
          if(cat === null) return emit(`Kategorijos neatpažinau: „${text}“.`);
          setSimpleInput("t-animal-category", cat, "change");
          markVoice(`kategorija: ${cat || "automatiškai"}`);
          return finishField(`Kategorija: ${getStepValueDisplay("animal_category")}.`);
        }
        case "age": {
          const normAge = normalizeSpokenNumbersInText(text);
          setSimpleInput("t-age", normAge, "input");
          markVoice(`amžius: ${normAge}`);
          return finishField(`Amžius: ${normAge}.`);
        }
        case "onset": {
          const iso = parseLithuanianDate(text, nowFn());
          if(!iso) return emit(`Požymių datos nesupratau: „${text}“.`);
          setSimpleInput("t-onset", iso, "change");
          markVoice(`požymių data: ${iso}`);
          return finishField(`Požymių data: ${iso}.`);
        }
        case "condition": {
          const cond = matchCondition(text);
          if(!cond) return emit(`Būklės neatpažinau: „${text}“.`);
          const resolvedCond = resolveConditionValue(cond);
          setSimpleInput("t-condition", resolvedCond, "change");
          markVoice(`būklė: ${resolvedCond}`);
          return finishField(`Būklė: ${resolvedCond}.`);
        }
        case "state": {
          const val = setFreeTextInput("t-state", normalizeSpokenNumbersInText(text), step);
          markVoice(`būklės komentaras: ${val}`);
          return finishField(`Komentaras: ${val}.`);
        }
        case "temp": {
          if(isGroupMode()){
            return emit("Grupiniam gydymui temperatūra nerašoma.");
          }
          const numVal = parseLithuanianNumber(text);
          if(!(numVal >= 34 && numVal <= 44)){
            return emit(`Temperatūra netiksli: „${text}“.`);
          }
          const formatted = String(numVal).replace(".", ",");
          setSimpleInput("t-temp", formatted, "input");
          markVoice(`temp: ${formatted}`);
          return finishField(`Temperatūra: ${formatted} °C.`);
        }
        case "tests": {
          const val = setFreeTextInput("t-tests", normalizeSpokenNumbersInText(text), step);
          markVoice(`tyrimai: ${val}`);
          return finishField(`Tyrimai: ${val}.`);
        }
        case "diagnosis": {
          const val = setFreeTextInput("t-diag", text, step);
          markVoice(`diagnozė: ${val}`);
          return finishField(`Diagnozė: ${val}.`);
        }
        case "udder_quarters": {
          if(/^(?:nera|jokiu|be ketvirciu|neaktualu)$/.test(folded)){
            if(typeof api.setUdderQuarters === "function") api.setUdderQuarters([]);
            return finishField("Ketvirčiai išvalyti.");
          }
          const qs = parseUdderQuarters(text);
          if(!qs.length){
            return emit(`Ketvirčių neatpažinau: „${text}“.`);
          }
          const existing = (state.fieldDictated && typeof api.getUdderQuarters === "function") ? api.getUdderQuarters() : [];
          const merged = ["KP", "DP", "KU", "DU"].filter(q => existing.includes(q) || qs.includes(q));
          if(typeof api.setUdderQuarters === "function") api.setUdderQuarters(merged);
          markVoice(`ketvirčiai: ${merged.join(", ")}`);
          return finishField(`Ketvirčiai: ${merged.join(", ")}.`);
        }
        case "med_batch": {
          if(/^(?:be vaistu|nera vaistu|be vaisto|nenaudojau)$/.test(folded)){
            return moveToStep("withhold_note", "Be vaistų.");
          }
          const batches = api ? api.getAvailableBatches() : [];
          if(!batches.length) return emit("Sandėlyje vaistų nėra.");
          const res = matchBatch(text, batches);
          if(res.matches.length === 1){
            const b = res.matches[0];
            api.updateMedRow(state.activeMedIndex, { batchId: b.id });
            markVoice(`vaistas: ${b.name}`);
            return finishField(`Vaistas: ${b.name}.`);
          }
          if(res.matches.length > 1){
            const top = res.matches.slice(0, 5);
            state.pendingChoice = { kind: "batch", items: top };
            const listTxt = top.map((b, i) => `${i + 1}) ${b.name} ser. ${b.serial || "–"}`).join("; ");
            return emit(`Radau kelias partijas: ${listTxt}. Sakyk pirmas arba antras.`);
          }
          return emit(`Vaisto „${text}“ sandėlyje neradau – neišsigalvoju nesamų vaistų.`);
        }
        case "med_qty": {
          const val = parseLithuanianNumber(text);
          if(!(val > 0)) return emit(`Kiekio nesupratau: „${text}“.`);
          api.updateMedRow(state.activeMedIndex, { qty: val });
          markVoice(`kiekis: ${val}`);
          return finishField(`Kiekis: ${val}.`);
        }
        case "med_route": {
          const rows = api.getMedRows();
          const row = rows[state.activeMedIndex];
          const batch = row && row.batchId ? api.getAvailableBatches().find(b => b.id === row.batchId) : null;
          const route = matchRoute(text, batch ? batch.routes : []);
          api.updateMedRow(state.activeMedIndex, { route });
          markVoice(`būdas: ${route}`);
          return finishField(`Būdas: ${route}.`);
        }
        case "med_dose": {
          const rows = api.getMedRows();
          const cur = String(rows[state.activeMedIndex]?.dose || "").trim();
          const normDose = normalizeSpokenNumbersInText(text);
          const nextDose = (step.appendable && state.fieldDictated && cur) ? `${cur} ${normDose}` : normDose;
          api.updateMedRow(state.activeMedIndex, { dose: nextDose });
          markVoice(`dozė: ${nextDose}`);
          return finishField(`Dozavimas: ${nextDose}.`);
        }
        case "med_course_days": {
          if(/^(?:viena doze|vienkartine|tik viena|be kurso)$/.test(folded)){
            api.updateMedRow(state.activeMedIndex, { courseDays: "", courseMode: "days" });
            return finishField("Viena dozė.");
          }
          const count = parseLithuanianNumber(text);
          if(!(count >= 1) || !Number.isInteger(count)){
            return emit(`Kurso nesupratau: „${text}“.`);
          }
          const isDoses = /kart|doz|svirkst/.test(folded);
          api.updateMedRow(state.activeMedIndex, { courseDays: String(count), courseMode: isDoses ? "doses" : "days" });
          markVoice(`kursas: ${count} ${isDoses ? "kartai" : "d."}`);
          return finishField(isDoses ? `Kursas: ${count} kartai.` : `Kursas: ${count} d.`);
        }
        case "med_interval_hours": {
          const hours = parseLithuanianNumber(text);
          if(!(hours > 0)){
            return emit(`Intervalo nesupratau: „${text}“.`);
          }
          api.updateMedRow(state.activeMedIndex, { intervalHours: String(hours) });
          markVoice(`intervalas: ${hours} val.`);
          return finishField(`Intervalas: kas ${hours} val.`);
        }
        case "med_usage_type": {
          const u = matchUsageType(text);
          if(!u) return emit("Sakyk „sunaudota“ arba „perduota“.");
          api.updateMedRow(state.activeMedIndex, { usageType: u });
          markVoice(`pobūdis: ${u}`);
          return finishField(u === "testinis" ? "Perduota tęstiniam." : "Sunaudota.");
        }
        case "withhold_note": {
          const val = setFreeTextInput("t-withhold", normalizeSpokenNumbersInText(text), step);
          markVoice(`išlauka: ${val}`);
          return finishField(`Pastaba: ${val}.`);
        }
        case "outcome": {
          const out = matchOutcome(text);
          if(!out) return emit(`Baigties neatpažinau: „${text}“.`);
          setSimpleInput("t-outcome", out, "change");
          markVoice(`baigtis: ${out}`);
          return finishField(`Baigtis: ${out}.`);
        }
        case "vet":
          setSimpleInput("t-vet", text, "input");
          markVoice(`gydytojas: ${text}`);
          return finishField(`Gydytojas: ${text}.`);
        case "review":
          return emit("Patikrink ir paspausk arba sakyk „patvirtinu ir nurašau“.");
        default:
          return emit("Nežinomas laukas.");
      }
    }

    function clearCurrentStep(){
      const step = currentStep();
      state.pendingChoice = null;
      state.fieldDictated = false;
      if(step.id === "animal"){
        invalidateReviewIfOpen();
        if(api) api.clearSelectedAnimals();
        return emit("Išvalyta.");
      }
      if(step.id === "udder_quarters"){
        invalidateReviewIfOpen();
        if(api && typeof api.setUdderQuarters === "function") api.setUdderQuarters([]);
        return emit("Išvalyta.");
      }
      if(step.medField){
        invalidateReviewIfOpen();
        const patch = {};
        patch[step.medField] = step.medField === "usageType" ? "sunaudota" : "";
        if(api) api.updateMedRow(state.activeMedIndex, patch);
        return emit("Išvalyta.");
      }
      if(step.elId && step.id !== "review"){
        const defaultVal = step.id === "condition" ? "Patenkinama" : (step.id === "outcome" ? "Gydoma" : "");
        setSimpleInput(step.elId, defaultVal, "change");
        return emit("Išvalyta.");
      }
      if(step.id === "review" && api){
        api.closeReview();
        return emit("Peržiūra uždaryta.");
      }
      return emit("Nieko neišvalyta.");
    }

    function runParsedCommand(parsed, rawText){
      switch(parsed.type){
        case "empty":
          return emit("Neišgirdau.");
        case "stop":
          state.active = false;
          state.listening = false;
          state.paused = false;
          state.pendingChoice = null;
          state.appendNextAnimal = false;
          return emit("Sustabdyta.");
        case "pause":
          state.paused = true;
          return emit("Pauzė. Nieko neberašau — kai norėsi tęsti, sakyk „diktuojam toliau“.", {
            speakText: "Pauzė."
          });
        case "resume":
          state.paused = false;
          return emit(`Klausau. ${buildStepPrompt(false)}`, {
            speakText: `Klausau. ${buildStepPrompt(true)}`
          });
        case "next":
          return moveRelative(1, "");
        case "prev":
          return moveRelative(-1, "");
        case "repeat":
          return emit(buildStepPrompt(false), { speakText: buildStepPrompt(true) });
        case "summary":
          return emit(buildFullSummary(false), { speakText: buildFullSummary(true) });
        case "full_animal_number": {
          if(state.pendingChoice && state.pendingChoice.kind === "animal" && state.pendingChoice.items?.length){
            const items = state.pendingChoice.items;
            const disp = items.map((a, i) => `${i + 1}) ${a.number}${a.name ? " " + a.name : ""}`).join("; ");
            const spk = items.map((a, i) => `${i + 1}) ${formatAnimalNumberForSpeech(a.number, true)}${a.name ? " " + a.name : ""}`).join("; ");
            return emit(`Pilni numeriai: ${disp}.`, { speakText: `Pilni numeriai: ${spk}.` });
          }
          const rawFull = String(getEl("t-animal-num")?.value || "").trim();
          if(!rawFull) return emit("Gyvulio numeris neįvestas.");
          const list = rawFull.split(",").map(s => s.trim()).filter(Boolean);
          const label = list.length > 1 ? "Visi numeriai" : "Visas numeris";
          return emit(`${label}: ${rawFull}.`, { speakText: `${label}: ${formatAnimalListForSpeech(rawFull, true)}.` });
        }
        case "clear":
          state.appendNextAnimal = false;
          return clearCurrentStep();
        case "help":
          return emit("Komandos: toliau, atgal, pakartok, pauzė, diktuojam toliau, visas numeris, paskutinis gydymas, išvalyk, nuimk paskutinį, perskaityk viską, pridėti gyvulį, pridėti vaistą, keisti vaistą, peržiūra, stop.");
        case "last_treatment": {
          const selKeys = (api && typeof api.getSelectedAnimals === "function") ? api.getSelectedAnimals() : [];
          const rawNum = selKeys.length ? (String(selKeys[0]).split("::")[1] || selKeys[0]) : (getEl("t-animal-num")?.value || "").trim();
          const targetNum = String(rawNum || "").split(/[,;\n]+/)[0].trim().toUpperCase();
          if(!targetNum) return emit("Pirmiausia pasirink gyvulį.");
          const allT = typeof window.loadT === "function" ? (window.loadT().treatments || []) : [];
          const matches = allT.filter(t => {
            if(!t) return false;
            if(typeof window.isCancelledTreatment === "function" && window.isCancelledTreatment(t)) return false;
            if(String(t.outcome || "").trim() === "Atšaukta") return false;
            const nums = typeof window.splitAnimalNumbers === "function"
              ? window.splitAnimalNumbers(t.animal_num)
              : String(t.animal_num || "").split(/[,;\n]+/).map(x => x.trim());
            return nums.some(n => String(n || "").trim().toUpperCase() === targetNum);
          });
          if(!matches.length){
            return emit(`Gyvuliui ${formatAnimalNumberShort(targetNum)} ankstesnių gydymų nėra.`, {
              speakText: `Gyvuliui ${formatAnimalNumberForSpeech(targetNum, false)} ankstesnių gydymų nėra.`
            });
          }
          matches.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
          const last = matches[0];
          const medsTxt = (last.meds || []).map(m => m && m.name ? m.name : "").filter(Boolean).join(", ") || "be vaistų";
          const outTxt = last.outcome ? `, baigtis: ${last.outcome}` : "";
          const shortNum = formatAnimalNumberShort(targetNum);
          const spokenNum = formatAnimalNumberForSpeech(targetNum, false);
          return emit(
            `Paskutinis gydymas (${shortNum}): ${last.date || "be datos"}, ${last.diag || "be diagnozės"}, vaistai: ${medsTxt}${outTxt}.`,
            { speakText: `Paskutinis gydymas gyvuliui ${spokenNum}: ${last.date || ""}, ${last.diag || "be diagnozės"}, vaistai: ${medsTxt}${outTxt}.` }
          );
        }
        case "mode":
          state.mode = parsed.mode;
          return emit(
            parsed.mode === "quick" ? `Greitas režimas. ${buildStepPrompt(false)}` : `Visi laukai. ${buildStepPrompt(false)}`,
            { speakText: parsed.mode === "quick" ? `Greitas režimas. ${buildStepPrompt(true)}` : `Visi laukai. ${buildStepPrompt(true)}` }
          );
        case "add_med": {
          invalidateReviewIfOpen();
          const newIdx = api ? api.addMedRow() : 0;
          state.activeMedIndex = newIdx;
          return moveToStep("med_batch", `${newIdx + 1} vaistas.`);
        }
        case "remove_med": {
          invalidateReviewIfOpen();
          if(api && api.getMedRows().length > 0){
            api.removeMedRow(state.activeMedIndex);
            state.activeMedIndex = Math.max(0, Math.min(state.activeMedIndex, api.getMedRows().length - 1));
            return emit(`Pašalinta. ${buildStepPrompt(false)}`, { speakText: `Pašalinta. ${buildStepPrompt(true)}` });
          }
          return emit("Vaistų nėra.");
        }
        case "remove_last_animal": {
          invalidateReviewIfOpen();
          state.pendingChoice = null;
          state.appendNextAnimal = false;
          const prevKeys = (api && typeof api.getSelectedAnimals === "function") ? api.getSelectedAnimals() : [];
          if(prevKeys.length > 0){
            const removedKey = prevKeys[prevKeys.length - 1];
            const removedNum = String(removedKey).split("::")[1] || removedKey;
            const remain = prevKeys.slice(0, -1);
            api.clearSelectedAnimals();
            remain.forEach((k, idx) => api.selectAnimal(k, { append: idx > 0 }));
            const shortRem = formatAnimalNumberShort(removedNum);
            const spokenRem = formatAnimalNumberForSpeech(removedNum, false);
            return emit(
              `Nuimtas: ${shortRem}. Liko: ${remain.length}.`,
              { speakText: `Nuimtas: ${spokenRem}. Liko: ${remain.length}.` }
            );
          }
          const inp = getEl("t-animal-num");
          if(inp && inp.value.trim()){
            const parts = inp.value.split(",").map(s => s.trim()).filter(Boolean);
            const removed = parts.pop() || "";
            inp.value = parts.join(", ");
            fireElEvent(inp, "input");
            return emit(`Nuimta: ${formatAnimalNumberShort(removed)}.`, { speakText: `Nuimta: ${formatAnimalNumberForSpeech(removed, false)}.` });
          }
          return emit("Gyvulių nėra.");
        }
        case "add_animal":
          state.stepId = "animal";
          if(!parsed.value){
            state.pendingChoice = null;
            state.appendNextAnimal = true;
            return emit("Pridėk gyvulį.");
          }
          return applyAnimalInput(parsed.value, true);
        case "jump": {
          if(parsed.stepId === "temp" && isGroupMode()){
            return emit("Grupiniam gydymui temperatūra nerašoma.");
          }
          if(parsed.stepId === "review" && !parsed.inlineValue){
            return moveToStep("review", "");
          }
          state.pendingChoice = null;
          state.fieldDictated = false;
          state.appendNextAnimal = false;
          state.stepId = parsed.stepId;
          if(parsed.inlineValue){
            return applyValueToCurrentStep(parsed.inlineValue);
          }
          return moveToStep(parsed.stepId, "");
        }
        case "compound": {
          const prevAuto = state.autoAdvance;
          state.autoAdvance = false;
          const firstRes = runParsedCommand(parsed.first, rawText);
          state.autoAdvance = prevAuto;
          if(!state.pendingChoice && parsed.after === "next"){
            return moveRelative(1, "");
          }
          if(!state.pendingChoice && parsed.after === "prev"){
            return moveRelative(-1, "");
          }
          return firstRes;
        }
        case "commit_review": {
          if(!api || !api.isReviewOpen()){
            return emit("Pirmiausia pasakyk „peržiūra“.");
          }
          const res = api.commitReview();
          if(res.ok){
            state.activeMedIndex = 0;
            state.stepId = "farm";
            state.fieldDictated = false;
            state.appendNextAnimal = false;
            state.pendingChoice = null;
            return emit(res.message || "Išsaugota.");
          }
          return emit(res.message || "Nepavyko patvirtinti.");
        }
        case "value":
        default:
          return applyValueToCurrentStep(parsed.text ?? rawText);
      }
    }

    function handleCommand(rawText){
      const text = String(rawText || "").trim();
      const parsed = parseGlobalCommand(text);
      if(state.paused){
        if(parsed.type === "resume" || parsed.type === "stop"){
          state.lastHeard = text;
          return runParsedCommand(parsed, text);
        }
        // Pauzės metu visiškai ignoruojam viską (pokalbį su kolega), nieko nekeičiam ir nekalbam
        return { ok: true, ignoredWhilePaused: true, stepId: state.stepId, activeMedIndex: state.activeMedIndex, state: getSnapshot() };
      }
      state.lastHeard = text;
      return runParsedCommand(parsed, text);
    }

    function start(mode){
      if(mode === "full" || mode === "quick") state.mode = mode;
      state.active = true;
      state.paused = false;
      state.pendingChoice = null;
      state.fieldDictated = false;
      state.appendNextAnimal = false;
      return emit(buildStepPrompt(false), { speakText: buildStepPrompt(true) });
    }

    function setStep(stepId, medIndex){
      if(Number.isInteger(medIndex) && medIndex >= 0) state.activeMedIndex = medIndex;
      return moveToStep(stepId, "");
    }

    function setMode(mode){
      state.mode = mode === "quick" ? "quick" : "full";
      if(onStateChange) onStateChange(getSnapshot());
    }

    function setAutoAdvance(flag){
      state.autoAdvance = Boolean(flag);
      if(onStateChange) onStateChange(getSnapshot());
    }

    function setSpeakEnabled(flag){
      state.speakEnabled = Boolean(flag);
      if(onStateChange) onStateChange(getSnapshot());
    }

    function getSnapshot(){
      const list = getStepList();
      const idx = currentStepIndex();
      return {
        active: state.active,
        listening: state.listening,
        paused: state.paused,
        mode: state.mode,
        autoAdvance: state.autoAdvance,
        stepId: state.stepId,
        stepIndex: idx,
        stepCount: list.length,
        step: currentStep(),
        steps: list,
        activeMedIndex: state.activeMedIndex,
        speakEnabled: state.speakEnabled,
        pendingChoice: state.pendingChoice,
        lastHeard: state.lastHeard,
        lastReply: state.lastReply,
        lastPrompt: state.lastPrompt,
        currentValue: getStepValueDisplay(state.stepId)
      };
    }

    return {
      start,
      handleCommand,
      setStep,
      setMode,
      setAutoAdvance,
      setSpeakEnabled,
      moveRelative,
      getSnapshot,
      buildFullSummary,
      buildStepPrompt,
      _state: state
    };
  }

  /* ================== Naršyklės UI + Web Speech API ================== */
  function initVoiceTreatmentUI(){
    const bar = document.getElementById("t-vguide-bar");
    if(!bar || !window.vetTreatmentFormApi) return;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    const synth = typeof window.speechSynthesis !== "undefined" ? window.speechSynthesis : null;

    let recognition = null;
    let isSpeaking = false;
    let restartTimer = null;
    let speakWatchdog = null;
    let recStartedAt = 0;
    let lastFinalIdx = -1;
    let lastFinalText = "";
    let lastFinalAt = 0;

    function clearHighlight(){
      document.querySelectorAll(".voice-active-field").forEach(el => el.classList.remove("voice-active-field"));
    }

    function highlightActiveField(snap){
      clearHighlight();
      if(!snap || !snap.step || !snap.active) return;
      let target = null;
      if(snap.step.medField){
        const idx = snap.activeMedIndex;
        if(["dose", "courseDays", "intervalHours", "usageType"].includes(snap.step.medField)){
          const det = document.querySelector(`#t-meds-list details[data-med-row-index="${idx}"][data-med-extra="1"]`);
          if(det) det.open = true;
        }
        target = document.querySelector(`#t-meds-list [data-med-row-index="${idx}"][data-med-field="${snap.step.medField}"]`);
        if(!target) target = document.getElementById("t-add-med");
      } else if(snap.step.elId){
        target = document.getElementById(snap.step.elId);
      }
      if(target){
        target.classList.add("voice-active-field");
        if(typeof target.scrollIntoView === "function"){
          try{ target.scrollIntoView({ behavior: "smooth", block: "center" }); }catch(_){}
        }
      }
    }

    function renderUI(snap){
      bar.classList.toggle("listening", Boolean(snap.active && snap.listening && !snap.paused));
      bar.classList.toggle("paused", Boolean(snap.active && snap.paused));
      const toggleBtn = document.getElementById("t-vguide-toggle");
      if(toggleBtn){
        toggleBtn.textContent = snap.active ? "⏹ Sustabdyti vedlį" : "🧭 Pradėti vedlį po laukelius";
      }
      const pauseBtn = document.getElementById("t-vguide-pause");
      if(pauseBtn){
        pauseBtn.classList.toggle("hidden", !snap.active);
        pauseBtn.textContent = snap.paused ? "▶ Tęsti diktavimą" : "⏸ Pauzė";
      }
      const modeSel = document.getElementById("t-vguide-mode");
      if(modeSel && modeSel.value !== snap.mode) modeSel.value = snap.mode;

      const autoChk = document.getElementById("t-vguide-auto");
      if(autoChk && autoChk.checked !== Boolean(snap.autoAdvance)) autoChk.checked = Boolean(snap.autoAdvance);

      const statusEl = document.getElementById("t-vguide-status");
      if(statusEl){
        const medTag = snap.step.medField ? ` (${snap.activeMedIndex + 1} vaistas)` : "";
        const micTag = !SpeechRec
          ? " [mikrofono API nėra – naudok komandų laukelį]"
          : (snap.active
              ? (snap.paused
                  ? " • ⏸ PAUZĖ (neklausau pokalbio — sakyk „diktuojam toliau“)"
                  : (snap.listening ? " • KLAUSAU…" : (isSpeaking ? " • Kalbu…" : " • Paruošta")))
              : "");
        statusEl.textContent = `Laukas ${snap.stepIndex + 1} / ${snap.stepCount}: ${snap.step.label}${medTag}${micTag}`;
      }
      const heardEl = document.getElementById("t-vguide-heard");
      if(heardEl){
        const pieces = [];
        if(snap.lastHeard) pieces.push(`Išgirdau: „${snap.lastHeard}“`);
        if(snap.lastReply) pieces.push(snap.lastReply);
        heardEl.textContent = pieces.join(" | ");
      }
      const pillsEl = document.getElementById("t-vguide-pills");
      if(pillsEl){
        pillsEl.textContent = "";
        for(const s of snap.steps){
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = s.label;
          if(s.id === snap.stepId) b.className = "on";
          b.onclick = () => { controller.setStep(s.id); };
          pillsEl.appendChild(b);
        }
      }
      highlightActiveField(snap);
    }

    function clearSpeakWatchdog(){
      if(speakWatchdog){ clearTimeout(speakWatchdog); speakWatchdog = null; }
    }

    function stopListening(){
      if(restartTimer){ clearTimeout(restartTimer); restartTimer = null; }
      const rec = recognition;
      recognition = null;
      if(rec){
        try{ rec.onend = null; rec.onerror = null; rec.onresult = null; rec.stop(); }catch(_){}
      }
      controller._state.listening = false;
      renderUI(controller.getSnapshot());
    }

    function stopGuideAll(){
      clearSpeakWatchdog();
      if(synth) try{ synth.cancel(); }catch(_){}
      isSpeaking = false;
      controller._state.active = false;
      stopListening();
      clearHighlight();
    }

    function scheduleRestart(delayMs){
      if(restartTimer){ clearTimeout(restartTimer); restartTimer = null; }
      if(!controller._state.active || isSpeaking) return;
      restartTimer = setTimeout(() => {
        restartTimer = null;
        if(controller._state.active && !isSpeaking && !recognition){
          startListening();
        }
      }, delayMs);
    }

    function startListening(){
      if(!SpeechRec || !controller._state.active || isSpeaking || recognition) return;
      try{
        const rec = new SpeechRec();
        rec.lang = "lt-LT";
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        recognition = rec;
        lastFinalIdx = -1;
        recStartedAt = Date.now();

        rec.onstart = () => {
          if(recognition !== rec) return;
          recStartedAt = Date.now();
          controller._state.listening = true;
          renderUI(controller.getSnapshot());
        };
        rec.onresult = (ev) => {
          if(recognition !== rec || isSpeaking) return;
          let finalText = "";
          let interimText = "";
          let newestFinalIdx = lastFinalIdx;
          for(let i = Math.max(ev.resultIndex, lastFinalIdx + 1); i < ev.results.length; i++){
            const tr = ev.results[i][0]?.transcript || "";
            if(ev.results[i].isFinal){
              finalText += tr + " ";
              newestFinalIdx = i;
            } else {
              interimText += tr + " ";
            }
          }
          if(interimText.trim()){
            const heardEl = document.getElementById("t-vguide-heard");
            if(heardEl) heardEl.textContent = `Girdžiu: „${interimText.trim()}“…`;
          }
          const cleanFinal = finalText.trim();
          if(cleanFinal){
            lastFinalIdx = newestFinalIdx;
            const nowMs = Date.now();
            // Android Chrome kartais dubliuoja tą pačią final frazę per <600 ms
            if(cleanFinal === lastFinalText && nowMs - lastFinalAt < 600) return;
            lastFinalText = cleanFinal;
            lastFinalAt = nowMs;
            controller.handleCommand(cleanFinal);
            if(!controller._state.active) stopListening();
          }
        };
        rec.onerror = (ev) => {
          if(recognition !== rec) return;
          const code = ev && ev.error ? ev.error : "";
          if(code === "no-speech" || code === "aborted") return; // pauzės metu neatsijungiame
          if(code === "not-allowed" || code === "service-not-allowed"){
            controller._state.active = false;
            controller._state.listening = false;
            controller._state.lastReply = "Naršyklė neleido naudoti mikrofono. Suteik leidimą arba naudok komandų laukelį.";
            recognition = null;
            renderUI(controller.getSnapshot());
          }
        };
        rec.onend = () => {
          if(recognition !== rec) return;
          recognition = null;
          controller._state.listening = false;
          renderUI(controller.getSnapshot());
          if(controller._state.active && !isSpeaking){
            const elapsed = Date.now() - recStartedAt;
            // Jei Android uždarė labai greitai – lėtesnis atnaujinimas, kad necypsėtų non-stop
            scheduleRestart(elapsed < 1500 ? 1000 : 400);
          }
        };
        rec.start();
      }catch(_){
        recognition = null;
        controller._state.listening = false;
        renderUI(controller.getSnapshot());
      }
    }

    function finishSpeaking(){
      clearSpeakWatchdog();
      if(!isSpeaking) return;
      isSpeaking = false;
      renderUI(controller.getSnapshot());
      if(controller._state.active){
        scheduleRestart(250);
      }
    }

    function speakText(text){
      if(!synth || !text){
        if(controller._state.active && !recognition) scheduleRestart(150);
        return;
      }
      try{
        stopListening();
        clearSpeakWatchdog();
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "lt-LT";
        u.rate = 1.05;
        isSpeaking = true;
        renderUI(controller.getSnapshot());
        u.onend = finishSpeaking;
        u.onerror = finishSpeaking;
        // Android Chrome saugiklis: jei onend nesuveiktų, vis tiek grįžtame prie klausymosi
        speakWatchdog = setTimeout(finishSpeaking, Math.max(1800, text.length * 85 + 900));
        synth.speak(u);
      }catch(_){
        finishSpeaking();
      }
    }

    const controller = createController({
      api: window.vetTreatmentFormApi,
      speak: speakText,
      onStateChange: renderUI
    });

    const toggleBtn = document.getElementById("t-vguide-toggle");
    if(toggleBtn){
      toggleBtn.onclick = () => {
        if(controller._state.active){
          stopGuideAll();
          controller.handleCommand("stop");
        } else {
          const recBtn = document.getElementById("t-voice-rec-btn");
          if(recBtn && recBtn.dataset && recBtn.dataset.recording === "1") recBtn.click();
          controller.start();
          if(!controller._state.speakEnabled || !synth) startListening();
        }
      };
    }

    const recBtn = document.getElementById("t-voice-rec-btn");
    if(recBtn) recBtn.addEventListener("click", () => { if(controller._state.active) stopGuideAll(); });
    const enableChk = document.getElementById("voice-enable-chk");
    if(enableChk) enableChk.addEventListener("change", () => { if(!enableChk.checked) stopGuideAll(); });

    const pauseBtn = document.getElementById("t-vguide-pause");
    if(pauseBtn){
      pauseBtn.onclick = () => {
        if(!controller._state.active) return;
        controller.handleCommand(controller._state.paused ? "diktuojam toliau" : "pauzė");
      };
    }

    const prevBtn = document.getElementById("t-vguide-prev");
    if(prevBtn) prevBtn.onclick = () => controller.handleCommand("atgal");
    const nextBtn = document.getElementById("t-vguide-next");
    if(nextBtn) nextBtn.onclick = () => controller.handleCommand("toliau");
    const repBtn = document.getElementById("t-vguide-repeat");
    if(repBtn) repBtn.onclick = () => controller.handleCommand("pakartok");
    const sumBtn = document.getElementById("t-vguide-summary");
    if(sumBtn) sumBtn.onclick = () => controller.handleCommand("perskaityk viską");

    const modeSel = document.getElementById("t-vguide-mode");
    if(modeSel) modeSel.onchange = () => controller.setMode(modeSel.value);

    const autoChk = document.getElementById("t-vguide-auto");
    if(autoChk){
      autoChk.checked = false;
      autoChk.onchange = () => controller.setAutoAdvance(autoChk.checked);
    }

    const speakChk = document.getElementById("t-vguide-speak");
    if(speakChk){
      speakChk.checked = true;
      speakChk.onchange = () => {
        controller.setSpeakEnabled(speakChk.checked);
        if(!speakChk.checked){
          clearSpeakWatchdog();
          isSpeaking = false;
          if(synth) try{ synth.cancel(); }catch(_){}
          if(controller._state.active && !recognition) startListening();
        }
      };
    }

    const cmdInput = document.getElementById("t-vguide-cmd");
    const cmdRun = document.getElementById("t-vguide-run");
    const runManualCmd = () => {
      if(!cmdInput) return;
      const val = cmdInput.value.trim();
      if(!val) return;
      cmdInput.value = "";
      controller.handleCommand(val);
    };
    if(cmdRun) cmdRun.onclick = runManualCmd;
    if(cmdInput){
      cmdInput.addEventListener("keydown", ev => {
        if(ev.key === "Enter"){
          ev.preventDefault();
          runManualCmd();
        }
      });
    }

    const card = document.getElementById("t-new-card");
    if(card){
      card.addEventListener("focusin", ev => {
        const t = ev.target;
        if(!t) return;
        if(t.dataset && t.dataset.medField){
          const idx = Number(t.dataset.medRowIndex);
          const step = FULL_STEPS.find(s => s.medField === t.dataset.medField);
          if(step){
            controller._state.stepId = step.id;
            controller._state.fieldDictated = false;
            if(Number.isInteger(idx) && idx >= 0) controller._state.activeMedIndex = idx;
            renderUI(controller.getSnapshot());
          }
          return;
        }
        if(t.id){
          const step = FULL_STEPS.find(s => s.elId === t.id);
          if(step){
            controller._state.stepId = step.id;
            controller._state.fieldDictated = false;
            renderUI(controller.getSnapshot());
          }
        }
      });
    }

    renderUI(controller.getSnapshot());
    window.vetVoiceTreatmentController = controller;
  }

  window.vetVoiceTreatment = {
    FULL_STEPS,
    QUICK_STEP_IDS,
    foldLt,
    parseLithuanianNumber,
    normalizeSpokenNumbersInText,
    parseLithuanianDate,
    parseLithuanianTime,
    parseUdderQuarters,
    extractSpokenDigits,
    formatAnimalNumberShort,
    formatAnimalNumberForSpeech,
    splitMultiAnimalQueries,
    matchFarm,
    matchAnimal,
    matchBatch,
    matchRoute,
    matchCategory,
    matchCondition,
    matchOutcome,
    matchUsageType,
    parseGlobalCommand,
    createController,
    initVoiceTreatmentUI
  };

  if(typeof document !== "undefined" && document.getElementById){
    initVoiceTreatmentUI();
  }
})();
