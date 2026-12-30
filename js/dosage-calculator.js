"use strict";
/* Dozavimo skaiciuokle (veikia be interneto, rankinis ivedimas visada pagrindinis).
   Atidaroma tik paspaudus mygtuka "Skaiciuokle". Rodo tikslia formule, svori, gyvuliu skaiciu ir saltini.
   "Perkelti kieki" iraso tik i dar nepatvirtinta gydyma; uzdarius be perkelimo niekas nekinta.
   Savaime vaistu nenuraso. Jei truksta patikrintos taisykles arba duomenu – neskaiciuoja ir nespelioja. */
(function (root) {
  function round3(n) {
    return Math.round(n * 1000) / 1000;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function parsePositive(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(String(v).replace(",", ".").trim());
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function parseStrengthMgPerMl(card) {
    const subs = card?.leafletData?.active_substances;
    if (!Array.isArray(subs) || !subs.length) return null;
    for (const s of subs) {
      const m = String(s?.strength || "").match(/(\d+(?:[.,]\d+)?)\s*mg\s*\/\s*ml/i);
      if (m) {
        const val = Number(m[1].replace(",", "."));
        if (Number.isFinite(val) && val > 0) return val;
      }
    }
    return null;
  }

  function normSpecies(s) {
    if (typeof root.normalizeWithdrawalSpecies === "function") return root.normalizeWithdrawalSpecies(s);
    const v = String(s || "").trim().toLowerCase();
    if (!v) return "";
    if (/galvij|karv|ver[šs]|buli|cattle|bovine/.test(v)) return "galvijas";
    if (/kiaul|par[šs]|swine|pig/.test(v)) return "kiaulė";
    if (/^av|av[iy]|ėr|sheep|ovine/.test(v)) return "avis";
    if (/o[žz]k|goat|caprine/.test(v)) return "ožka";
    if (/arkl|kumel|horse|equine/.test(v)) return "arklys";
    if (/[šs]u[on]|dog|canine/.test(v)) return "šuo";
    if (/kat[ėe]|cat|feline/.test(v)) return "katė";
    return v;
  }

  function normRoute(s) {
    return String(s || "").trim().toLowerCase();
  }

  function getCardDosingRules(card) {
    const out = [];
    if (Array.isArray(card?.dosingRules)) {
      for (const r of card.dosingRules) {
        if (r && typeof r === "object") out.push({ ...r, _origin: "Preparato kortelė (gydytojo)" });
      }
    }
    if (Array.isArray(card?.leafletData?.dosing_rules)) {
      for (const r of card.leafletData.dosing_rules) {
        if (r && typeof r === "object") out.push({ ...r, _origin: "PDF lapelio suvestinė" });
      }
    }
    return out;
  }

  function getMatchingDosingRules(card, species, route) {
    const all = getCardDosingRules(card);
    const spKey = normSpecies(species);
    const filtered = spKey
      ? all.filter((r) => !normSpecies(r.species) || normSpecies(r.species) === spKey)
      : all;
    const rtKey = normRoute(route);
    if (!rtKey) return filtered;
    return filtered.slice().sort((a, b) => {
      const am = normRoute(a.route) === rtKey ? 0 : 1;
      const bm = normRoute(b.route) === rtKey ? 0 : 1;
      return am - bm;
    });
  }

  function inferDoseUnit(rule, batchUnit) {
    const u = String(rule?.dose_unit || "").trim().toLowerCase();
    const txt = String(rule?.dose_text || "").trim().toLowerCase();
    const bu = String(batchUnit || "").trim().toLowerCase();
    if (/vnt\s*\/\s*gyv|tabl\w*\s*\/\s*gyv|[šs]virk[šs]t|bolius|spen/.test(u)) return "vnt/gyv";
    if (/vnt|tabl|kaps/.test(u)) return "vnt/kg";
    if (/[šs]virk[šs]t|spen|bolius/.test(txt) && !/kg/.test(txt)) return "vnt/gyv";
    if (/tabl|vnt/.test(txt)) return /kg/.test(txt) ? "vnt/kg" : "vnt/gyv";
    if (/vnt|tabl|[šs]virk[šs]t|bolius/.test(bu)) return /kg/.test(txt) ? "vnt/kg" : "vnt/gyv";
    if (/^g\s*\/\s*kg/.test(u)) return "g/kg";
    if (/^mg\s*\/\s*kg/.test(u)) return "mg/kg";
    if (/^ml\s*\/\s*kg/.test(u)) return "ml/kg";
    if (/^g\.?$/.test(bu)) return "g/kg";
    return "ml/kg";
  }

  function parseFrequencyHours(freqText) {
    const s = String(freqText || "").toLowerCase();
    const h = s.match(/(\d+(?:[.,]\d+)?)\s*val/);
    if (h) return parsePositive(h[1]);
    if (/2\s*k|du\s*kart|dukart/.test(s)) return 12;
    if (/1\s*k|vieną\s*kart|kartą\s*per\s*dien/.test(s)) return 24;
    return null;
  }

  function parseCourseSpec(daysText) {
    const s = String(daysText || "").trim().toLowerCase();
    if (!s) return { count: null, mode: "days" };
    const isDoses = /kart|doz|suleid|injekc|mel[žz]im/.test(s);
    const m = s.match(/(\d+)/);
    if (m) {
      const count = parsePositive(m[1]);
      return { count, mode: isDoses ? "doses" : "days" };
    }
    if (/vien[ąa]\s*kart|vienkart/.test(s)) return { count: 1, mode: "doses" };
    return { count: null, mode: "days" };
  }

  function parseCourseDaysNum(daysText) {
    return parseCourseSpec(daysText).count;
  }

  function inferPerAnimalDose(rule, doseUnit) {
    const direct = parsePositive(rule?.dose_per_kg);
    if (direct) return direct;
    if (doseUnit !== "vnt/gyv") return null;
    const txt = String(rule?.dose_text || "").toLowerCase();
    const numM = txt.match(/(\d+(?:[.,]\d+)?)\s*(?:[šs]virk[šs]t|bolius|tabl|vnt|kaps)/);
    if (numM) return parsePositive(numM[1]);
    if (/(?:vienas|viena|vieną)\s*(?:[šs]virk[šs]t|bolius|tabl|vnt|kaps)/.test(txt)) return 1;
    if (/(?:du|dvi)\s*(?:[šs]virk[šs]t|bolius|tabl|vnt|kaps)/.test(txt)) return 2;
    return null;
  }

  function parseCourseRange(ruleOrText) {
    const isObj = ruleOrText && typeof ruleOrText === "object";
    const text = isObj ? String(ruleOrText.duration_days || "") : String(ruleOrText || "");
    const s = text.trim().toLowerCase();
    const isDoses = /kart|doz|suleid|injekc|mel[žz]im/.test(s);
    const mode = isDoses ? "doses" : "days";

    let min = isObj ? parsePositive(ruleOrText.course_min_days) : null;
    let max = isObj ? parsePositive(ruleOrText.course_max_days) : null;

    if (min === null && max === null && s) {
      const rangeM = s.match(/(\d+)\s*(?:[-–—]|iki)\s*(\d+)/);
      if (rangeM) {
        min = parsePositive(rangeM[1]);
        max = parsePositive(rangeM[2]);
      } else {
        const upToM = s.match(/(?:iki|maks\.?|ne\s+ilgiau\s+kaip)\s*(\d+)/);
        if (upToM) {
          max = parsePositive(upToM[1]);
          min = 1;
        } else {
          const spec = parseCourseSpec(s);
          if (spec.count) {
            min = spec.count;
            max = spec.count;
          }
        }
      }
    }

    if (min !== null) min = Math.max(1, Math.round(min));
    if (max !== null) max = Math.max(1, Math.round(max));
    if (min !== null && max === null) max = min;
    if (max !== null && min === null) min = 1;
    if (min !== null && max !== null && min > max) [min, max] = [max, min];

    return {
      min,
      max,
      defaultCount: min,
      mode
    };
  }

  function parseDoseRange(rule, doseUnit) {
    if (!rule || typeof rule !== "object") {
      return { min: null, max: null, avg: null, defaultDose: null };
    }
    let min = parsePositive(rule.dose_min_per_kg);
    let max = parsePositive(rule.dose_max_per_kg);

    if (min === null && max === null) {
      const txt = String(rule.dose_text || "").toLowerCase();
      // Pvz. "1–2 ml / 50 kg" arba "10-20 mg/kg" arba "1-2 švirkšt."
      const perWeightM = txt.match(/(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)\s*(ml|mg|g|vnt\.?|tabl\w*)\s*(?:\/|per|už)\s*(\d+(?:[.,]\d+)?)?\s*kg/);
      if (perWeightM) {
        const a = parsePositive(perWeightM[1]);
        const b = parsePositive(perWeightM[2]);
        const denom = parsePositive(perWeightM[4]) || 1;
        if (a && b) {
          min = Math.round((a / denom) * 100000) / 100000;
          max = Math.round((b / denom) * 100000) / 100000;
        }
      } else if (doseUnit === "vnt/gyv") {
        const pieceM = txt.match(/(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)\s*(?:[šs]virk[šs]t|bolius|tabl|vnt|kaps)/);
        if (pieceM) {
          min = parsePositive(pieceM[1]);
          max = parsePositive(pieceM[2]);
        }
      }
    }

    const fallback = inferPerAnimalDose(rule, doseUnit);
    if (min === null && max === null && fallback !== null) {
      min = fallback;
      max = fallback;
    } else if (min !== null && max === null) {
      max = fallback !== null && fallback >= min ? fallback : min;
    } else if (max !== null && min === null) {
      min = fallback !== null && fallback <= max ? fallback : max;
    }

    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    const avg = min !== null && max !== null
      ? Math.round(((min + max) / 2) * 100000) / 100000
      : (fallback ?? null);

    return {
      min,
      max,
      avg,
      defaultDose: avg
    };
  }

  function evaluateCourseStockFit({ stockQty, singleDoseGroup, courseRange, currentCount, courseMode = "days", intervalHours = 24 } = {}) {
    const stock = Number(stockQty);
    const single = parsePositive(singleDoseGroup);
    if (!Number.isFinite(stock) || stock < 0 || !single || !courseRange || !courseRange.min) {
      return { fitsCurrent: true, fitsMin: true, suggestedCount: null, neededForMin: null, neededForCurrent: null };
    }
    const calcDoses = (cnt) => {
      if (courseMode === "doses") return Math.max(1, Math.round(cnt));
      const iv = parsePositive(intervalHours) || 24;
      return cnt <= 1 ? 1 : Math.max(1, Math.ceil((cnt * 24) / iv - 1e-9));
    };
    const minC = courseRange.min;
    const maxC = courseRange.max || minC;
    const curC = parsePositive(currentCount) ? Math.round(currentCount) : minC;
    const neededForMin = round2(single * calcDoses(minC));
    const neededForCurrent = round2(single * calcDoses(curC));
    const fitsMin = stock + 1e-9 >= neededForMin;
    const fitsCurrent = stock + 1e-9 >= neededForCurrent;

    let suggestedCount = null;
    if (!fitsCurrent && fitsMin) {
      const upper = Math.min(curC - 1, maxC);
      for (let c = upper; c >= minC; c--) {
        if (stock + 1e-9 >= round2(single * calcDoses(c))) {
          suggestedCount = c;
          break;
        }
      }
    }
    return { fitsCurrent, fitsMin, suggestedCount, neededForMin, neededForCurrent };
  }

  function calculateDosage(params) {
    const weightKg = parsePositive(params?.weightKg);
    const animalCountRaw = params?.animalCount === undefined || params?.animalCount === "" ? 1 : Number(params.animalCount);
    const animalCount = Number.isInteger(animalCountRaw) && animalCountRaw >= 1 ? animalCountRaw : null;
    const dosePerKg = parsePositive(params?.dosePerKg);
    const unitRaw = String(params?.doseUnit || "ml/kg").trim().toLowerCase();
    const isMgPerKg = unitRaw === "mg/kg";
    const isPerAnimal = unitRaw === "vnt/gyv";
    const isUnitPerKg = unitRaw === "vnt/kg";
    const isGramPerKg = unitRaw === "g/kg";
    const outputUnit = (isPerAnimal || isUnitPerKg) ? "vnt." : isGramPerKg ? "g" : "ml";
    const strengthMgPerMl = parsePositive(params?.strengthMgPerMl);
    const courseDays = parsePositive(params?.courseDays);
    const courseMode = params?.courseMode === "doses" ? "doses" : "days";
    const intervalHours = parsePositive(params?.intervalHours);
    const maxSite = parsePositive(params?.maxVolumePerSiteMl);
    const roundStep = parsePositive(params?.roundStep);

    if (!animalCount || !dosePerKg) return null;
    if (!isPerAnimal && !weightKg) return null;
    if (isMgPerKg && !strengthMgPerMl) return null;

    const rawSingle = isPerAnimal
      ? round2(dosePerKg)
      : round2(weightKg * (isMgPerKg ? (dosePerKg / strengthMgPerMl) : dosePerKg));
    const perAnimalSingleDose = roundStep
      ? round2(Math.max(roundStep, Math.round(rawSingle / roundStep) * roundStep))
      : rawSingle;
    const dosesPerAnimal = courseMode === "doses"
      ? (courseDays ? Math.max(1, Math.round(courseDays)) : 1)
      : (courseDays && intervalHours
        ? Math.max(1, Math.ceil((courseDays * 24) / intervalHours - 1e-9))
        : 1);
    const perAnimalCourseTotal = round2(perAnimalSingleDose * dosesPerAnimal);
    const groupSingleDose = round2(perAnimalSingleDose * animalCount);
    const groupCourseTotal = round2(perAnimalCourseTotal * animalCount);
    const sitesPerAnimal = outputUnit === "ml" && maxSite && perAnimalSingleDose > maxSite
      ? Math.ceil(perAnimalSingleDose / maxSite)
      : 1;

    const roundNote = roundStep && perAnimalSingleDose !== rawSingle ? ` (suapvalinta nuo ${rawSingle})` : "";
    const doseExpr = isPerAnimal
      ? `${perAnimalSingleDose} vnt./gyv.${roundNote}`
      : isMgPerKg
        ? `${weightKg} kg × ${dosePerKg} mg/kg ÷ ${strengthMgPerMl} mg/ml = ${perAnimalSingleDose} ml${roundNote}`
        : `${weightKg} kg × ${dosePerKg} ${unitRaw} = ${perAnimalSingleDose} ${outputUnit}${roundNote}`;
    const courseExpr = dosesPerAnimal > 1
      ? (courseMode === "doses"
        ? ` × ${dosesPerAnimal} kartus${intervalHours ? ` (kas ${intervalHours} val.)` : ""} = ${perAnimalCourseTotal} ${outputUnit}/gyv.`
        : ` × ${dosesPerAnimal} doz. (${courseDays} d., kas ${intervalHours} val.) = ${perAnimalCourseTotal} ${outputUnit}/gyv.`)
      : "";
    const groupExpr = animalCount > 1
      ? ` × ${animalCount} gyv. = ${groupCourseTotal} ${outputUnit} visai grupei`
      : "";

    return {
      weightKg,
      animalCount,
      dosePerKg,
      doseUnit: unitRaw || "ml/kg",
      outputUnit,
      courseMode,
      strengthMgPerMl,
      perAnimalSingleDose,
      dosesPerAnimal,
      perAnimalCourseTotal,
      groupSingleDose,
      groupCourseTotal,
      sitesPerAnimal,
      maxVolumePerSiteMl: maxSite,
      formulaText: doseExpr + courseExpr + groupExpr
    };
  }

  function interpolateCurve(points, x) {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      if (x <= x1) {
        const t = (x - x0) / (x1 - x0);
        return y0 + t * (y1 - y0);
      }
    }
    return points[points.length - 1][1];
  }

  function classifyCattleBreed(breed) {
    const b = String(breed || "").toLowerCase();
    if (!b.trim()) return "bendras";
    if (/limuz|šarol|sarol|charol|angus|aubrak|simant|simental|hereford|belg|šorthorn|sorthorn|galov|hailend|salers|blond|mėsin|mesin|piemont|dekster/.test(b)) {
      return "mėsinė";
    }
    if (/holšt|holst|juodmarg|žal|zal|džers|dzers|jersey|airšyr|airsyr|švic|svic|montbel|normand|pienin|fries|fryz/.test(b)) {
      return "pieninė";
    }
    return "bendras";
  }

  function estimateAnimalWeight({ species, breed, sex, ageMonths } = {}) {
    const sp = String(species || "").toLowerCase();
    if (sp && !/galvij|karv|verš|vers|buli|telyč|telyc|jaut/.test(sp)) return null;
    const m = Number(ageMonths);
    if (!Number.isFinite(m) || m < 0) return null;

    const breedGroup = classifyCattleBreed(breed);
    const isMale = /patin|buli|jaut|\bv\b|\bm\b/.test(String(sex || "").toLowerCase());
    const isBeef = breedGroup === "mėsinė";

    const curve = isBeef
      ? (isMale
          ? [[0, 46], [1, 75], [3, 130], [6, 230], [9, 330], [12, 430], [18, 600], [24, 740], [36, 850]]
          : [[0, 44], [1, 70], [3, 120], [6, 210], [9, 290], [12, 370], [18, 500], [24, 600], [36, 680]])
      : (isMale
          ? [[0, 42], [1, 65], [3, 115], [6, 200], [9, 285], [12, 370], [18, 510], [24, 640], [36, 750]]
          : [[0, 40], [1, 60], [3, 105], [6, 180], [9, 250], [12, 320], [18, 440], [24, 540], [36, 600]]);

    const raw = interpolateCurve(curve, m);
    const weightKg = raw >= 50 ? Math.round(raw / 5) * 5 : Math.round(raw);
    const groupLabel = breedGroup === "mėsinė" ? "mėsinė veislė" : (breedGroup === "pieninė" ? "pieninė veislė" : "galvijas");
    const breedPart = breed ? `${breed} (${groupLabel})` : groupLabel;
    const sexPart = isMale ? ", patinas" : "";
    return {
      weightKg,
      breedGroup,
      note: `Orientacinis svoris ~${weightKg} kg (${Math.round(m * 10) / 10} mėn., ${breedPart}${sexPart}) — patikrink ir prireikus pataisyk.`
    };
  }

  function renderDosageCalculatorPanel(container, { card, species, route, batchUnit, suggestedWeight, defaultAnimalCount, onApply, onClose }) {
    const doc = root.document;
    if (!doc || !container) return;
    container.textContent = "";

    const panel = doc.createElement("div");
    panel.style.cssText = "border:2px solid #0f766e;border-radius:8px;padding:10px 12px;margin:8px 0;background:#f0fdfa;font-size:.88rem;";

    const head = doc.createElement("div");
    head.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;";
    const title = doc.createElement("b");
    title.textContent = `Dozavimo skaičiuoklė — ${card?.name || "Vaistas"}${species ? " (" + species + ")" : ""}`;
    head.appendChild(title);
    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sec";
    closeBtn.style.cssText = "padding:2px 8px;font-size:.8rem;";
    closeBtn.textContent = "Uždaryti";
    closeBtn.onclick = () => { if (onClose) onClose(); };
    head.appendChild(closeBtn);
    panel.appendChild(head);

    const rules = getMatchingDosingRules(card, species, route);
    const defaultStrength = parseStrengthMgPerMl(card);

    let selRule = rules[0] || null;
    if (rules.length > 0) {
      const rWrap = doc.createElement("label");
      rWrap.style.cssText = "display:block;margin-bottom:8px;";
      const rSp = doc.createElement("span");
      rSp.textContent = species ? `Taisyklė rūšiai „${species}“ iš preparato kortelės:` : "Taisyklė iš preparato kortelės:";
      rWrap.appendChild(rSp);
      const rSel = doc.createElement("select");
      rSel.style.width = "100%";
      rules.forEach((r, i) => {
        const opt = doc.createElement("option");
        opt.value = String(i);
        opt.textContent = [r.species, r.route, r.dose_text || (r.dose_per_kg ? `${r.dose_per_kg} ${r.dose_unit || "ml/kg"}` : ""), r.frequency, r.duration_days, `[${r._origin}]`].filter(Boolean).join(" • ");
        rSel.appendChild(opt);
      });
      const customOpt = doc.createElement("option");
      customOpt.value = "-1";
      customOpt.textContent = "— Įvesti dozės normą ranka —";
      rSel.appendChild(customOpt);
      rWrap.appendChild(rSel);
      panel.appendChild(rWrap);

      rSel.onchange = () => {
        const idx = Number(rSel.value);
        selRule = idx >= 0 ? rules[idx] : null;
        fillFromRule(selRule);
        recalc();
      };
    } else {
      const note = doc.createElement("p");
      note.className = "mut";
      note.style.margin = "0 0 8px";
      note.textContent = species
        ? `Kortelėje rūšiai „${species}“ patikrintos dozavimo taisyklės dar nėra — įvesk normą ranka pagal vaisto lapelį.`
        : "Kortelėje patikrintos dozavimo taisyklės dar nėra — įvesk normą pagal vaisto lapelį (gali ją išsisaugoti ir pačioje vaisto kortelėje).";
      panel.appendChild(note);
    }

    const grid = doc.createElement("div");
    grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:6px;margin-bottom:8px;";

    const mkNum = (lblText, placeholder, val = "") => {
      const l = doc.createElement("label");
      l.style.margin = "0";
      const sp = doc.createElement("span");
      sp.textContent = lblText;
      l.appendChild(sp);
      const inp = doc.createElement("input");
      inp.type = "number"; inp.step = "0.001"; inp.min = "0";
      inp.placeholder = placeholder;
      inp.value = val ?? "";
      l.appendChild(inp);
      grid.appendChild(l);
      return { inp, sp };
    };

    const initWeight = suggestedWeight?.weightKg ? String(suggestedWeight.weightKg) : "";
    const initCount = Number.isInteger(defaultAnimalCount) && defaultAnimalCount > 1 ? String(defaultAnimalCount) : "1";
    const { inp: weightInp } = mkNum("Gyvūno svoris (kg)", "pvz. 600", initWeight);
    const { inp: countInp } = mkNum("Gyvulių skaičius", "1", initCount);
    countInp.step = "1"; countInp.min = "1";
    const { inp: doseInp, sp: doseLblSp } = mkNum("Dozė 1 kg svorio", "pvz. 0.05");

    const unitLbl = doc.createElement("label");
    unitLbl.style.margin = "0";
    const uSp = doc.createElement("span");
    uSp.textContent = "Dozės vnt.";
    unitLbl.appendChild(uSp);
    const unitSel = doc.createElement("select");
    [
      ["ml/kg", "ml/kg"],
      ["mg/kg", "mg/kg"],
      ["vnt/kg", "vnt./kg (tabletės)"],
      ["vnt/gyv", "vnt./gyv. (švirkštai / boliusai)"],
      ["g/kg", "g/kg (milteliai)"]
    ].forEach(([v, t]) => {
      const o = doc.createElement("option"); o.value = v; o.textContent = t; unitSel.appendChild(o);
    });
    unitSel.value = inferDoseUnit(selRule, batchUnit);
    unitLbl.appendChild(unitSel);
    grid.appendChild(unitLbl);

    const { inp: strengthInp } = mkNum("Stiprumas (mg/ml, tik mg/kg)", "pvz. 100", defaultStrength || "");
    const { inp: daysInp, sp: daysLblSp } = mkNum("Kurso trukmė", "pvz. 3");
    daysInp.step = "1";

    const courseModeLbl = doc.createElement("label");
    courseModeLbl.style.margin = "0";
    const cmSp = doc.createElement("span");
    cmSp.textContent = "Kurso vnt.";
    courseModeLbl.appendChild(cmSp);
    const courseModeSel = doc.createElement("select");
    [["days", "paros"], ["doses", "kartai (dozės)"]].forEach(([v, t]) => {
      const o = doc.createElement("option"); o.value = v; o.textContent = t; courseModeSel.appendChild(o);
    });
    courseModeLbl.appendChild(courseModeSel);
    grid.appendChild(courseModeLbl);

    const { inp: intervalInp } = mkNum("Tarpas (val.)", "pvz. 24");
    const { inp: maxSiteInp } = mkNum("Maks. į 1 vietą (ml)", "neprivaloma");

    const roundLbl = doc.createElement("label");
    roundLbl.style.margin = "0";
    const rStepSp = doc.createElement("span");
    rStepSp.textContent = "Suapvalinimas";
    roundLbl.appendChild(rStepSp);
    const roundSel = doc.createElement("select");
    [
      ["", "Tiksliai (neapvalinti)"],
      ["0.5", "Iki 0,5"],
      ["1", "Iki sveiko (1)"]
    ].forEach(([v, t]) => {
      const o = doc.createElement("option"); o.value = v; o.textContent = t; roundSel.appendChild(o);
    });
    roundLbl.appendChild(roundSel);
    grid.appendChild(roundLbl);

    panel.appendChild(grid);

    if (suggestedWeight?.note) {
      const hint = doc.createElement("div");
      hint.className = "mut";
      hint.style.cssText = "font-size:.82rem;margin:-2px 0 8px;color:#0f766e;";
      hint.textContent = suggestedWeight.note;
      panel.appendChild(hint);
    }

    const resultBox = doc.createElement("div");
    resultBox.style.cssText = "background:#fff;border:1px solid #99f6e4;border-radius:6px;padding:8px 10px;margin-bottom:8px;";
    panel.appendChild(resultBox);

    const btnRow = doc.createElement("div");
    btnRow.className = "row";
    btnRow.style.cssText = "gap:8px;align-items:center;flex-wrap:wrap;";
    const applyBtn = doc.createElement("button");
    applyBtn.type = "button";
    applyBtn.textContent = "Perkelti kiekį į gydymą";
    applyBtn.disabled = true;
    btnRow.appendChild(applyBtn);

    const applySingleBtn = doc.createElement("button");
    applySingleBtn.type = "button";
    applySingleBtn.className = "sec";
    applySingleBtn.textContent = "Perkelti tik 1 suleidimą";
    applySingleBtn.style.display = "none";
    btnRow.appendChild(applySingleBtn);
    panel.appendChild(btnRow);

    const fillFromRule = (r) => {
      if (!r) return;
      const inferredUnit = inferDoseUnit(r, batchUnit);
      unitSel.value = inferredUnit;
      const inferredDose = inferPerAnimalDose(r, inferredUnit);
      doseInp.value = inferredDose ?? "";
      if (r.strength_mg_per_ml) strengthInp.value = r.strength_mg_per_ml;
      const spec = parseCourseSpec(r.duration_days);
      courseModeSel.value = spec.mode;
      daysInp.value = spec.count || "";
      const iv = parseFrequencyHours(r.frequency);
      intervalInp.value = iv || (spec.count && spec.count > 1 ? 24 : "");
      maxSiteInp.value = r.max_volume_per_site_ml ?? "";
    };

    let lastCalc = null;
    const recalc = () => {
      const isPerAnimal = unitSel.value === "vnt/gyv";
      strengthInp.disabled = unitSel.value !== "mg/kg";
      weightInp.placeholder = isPerAnimal ? "nebūtina" : "pvz. 600";
      doseLblSp.textContent = isPerAnimal ? "Kiekis 1 gyvūnui (vnt.)" : "Dozė 1 kg svorio";
      doseInp.placeholder = isPerAnimal ? "pvz. 1 arba 4" : "pvz. 0.05";
      daysLblSp.textContent = courseModeSel.value === "doses" ? "Kartų (dozių) sk." : "Kurso trukmė (d.)";
      lastCalc = calculateDosage({
        weightKg: weightInp.value,
        animalCount: countInp.value,
        dosePerKg: doseInp.value,
        doseUnit: unitSel.value,
        strengthMgPerMl: strengthInp.value,
        courseDays: daysInp.value,
        courseMode: courseModeSel.value,
        intervalHours: intervalInp.value,
        maxVolumePerSiteMl: maxSiteInp.value,
        roundStep: roundSel.value
      });
      resultBox.textContent = "";
      if (!lastCalc) {
        const p = doc.createElement("span");
        p.className = "mut";
        p.textContent = isPerAnimal
          ? "Įvesk kiekį 1 gyvūnui (pvz., 1 arba 4 vnt.), kad suskaičiuotų."
          : unitSel.value === "mg/kg" && !parsePositive(strengthInp.value)
            ? "Įvesk svorį, dozę (mg/kg) ir vaisto stiprumą (mg/ml)."
            : "Įvesk gyvūno svorį (kg) ir dozės normą, kad suskaičiuotų.";
        resultBox.appendChild(p);
        applyBtn.disabled = true;
        applySingleBtn.style.display = "none";
        return;
      }

      const outU = lastCalc.outputUnit || "ml";
      const l1 = doc.createElement("div");
      const b1 = doc.createElement("b");
      b1.textContent = "Formulė: ";
      l1.appendChild(b1);
      l1.appendChild(doc.createTextNode(lastCalc.formulaText));
      resultBox.appendChild(l1);

      const l2 = doc.createElement("div");
      l2.style.marginTop = "4px";
      const b2 = doc.createElement("b");
      b2.textContent = `1 gyvūnui: ${lastCalc.perAnimalSingleDose} ${outU} per kartą`;
      l2.appendChild(b2);
      if (lastCalc.dosesPerAnimal > 1) {
        l2.appendChild(doc.createTextNode(` · visam kursui: ${lastCalc.perAnimalCourseTotal} ${outU}/gyv.`));
      }
      if (lastCalc.animalCount > 1) {
        l2.appendChild(doc.createTextNode(` · VISAI GRUPEI (${lastCalc.animalCount} gyv.): ${lastCalc.groupCourseTotal} ${outU}`));
      }
      resultBox.appendChild(l2);

      if (lastCalc.sitesPerAnimal > 1) {
        const warn = doc.createElement("div");
        warn.style.cssText = "color:#b91c1c;font-weight:600;margin-top:4px;";
        warn.textContent = `Dėmesio: maks. ${lastCalc.maxVolumePerSiteMl} ml į 1 vietą → 1 gyvūnui leisti į ${lastCalc.sitesPerAnimal} skirtingas vietas!`;
        resultBox.appendChild(warn);
      }

      if (selRule?._origin) {
        const src = doc.createElement("div");
        src.className = "mut";
        src.style.cssText = "font-size:.8rem;margin-top:3px;";
        src.textContent = `Šaltinis: ${selRule._origin}`;
        resultBox.appendChild(src);
      }

      applyBtn.disabled = false;
      applyBtn.textContent = lastCalc.dosesPerAnimal > 1 || lastCalc.animalCount > 1
        ? `Perkelti visą kiekį (${lastCalc.groupCourseTotal} ${outU})`
        : `Perkelti kiekį (${lastCalc.perAnimalSingleDose} ${outU})`;
      applySingleBtn.style.display = lastCalc.dosesPerAnimal > 1 ? "" : "none";
      applySingleBtn.textContent = `Perkelti tik 1 suleidimą (${lastCalc.groupSingleDose} ${outU})`;
    };

    if (selRule) fillFromRule(selRule);
    [weightInp, countInp, doseInp, strengthInp, daysInp, intervalInp, maxSiteInp].forEach((el) => { el.oninput = recalc; });
    unitSel.onchange = recalc;
    courseModeSel.onchange = recalc;
    roundSel.onchange = recalc;
    recalc();

    const doApply = (onlySingle) => {
      if (!lastCalc || typeof onApply !== "function") return;
      const outU = lastCalc.outputUnit || "ml";
      const qty = onlySingle ? lastCalc.groupSingleDose : lastCalc.groupCourseTotal;
      const daysNum = Number(String(daysInp.value || "").replace(",", "."));
      const isSingle = onlySingle || !(Number.isFinite(daysNum) && daysNum > 1) || lastCalc.dosesPerAnimal <= 1;
      const freqWord = isSingle ? "vieną kartą" : "per kartą";
      const doseDesc = lastCalc.animalCount > 1
        ? `${lastCalc.perAnimalSingleDose} ${outU}/gyv. ${freqWord} (${lastCalc.animalCount} gyv.)`
        : `${lastCalc.perAnimalSingleDose} ${outU} ${freqWord}`;
      onApply({
        qty: String(round3(qty)),
        dose: doseDesc,
        route: selRule?.route || "",
        courseDays: isSingle ? "" : (daysInp.value ? String(daysInp.value) : ""),
        courseMode: isSingle ? "days" : courseModeSel.value,
        intervalHours: isSingle ? "" : (intervalInp.value ? String(intervalInp.value) : "")
      });
    };

    applyBtn.onclick = () => doApply(false);
    applySingleBtn.onclick = () => doApply(true);

    container.appendChild(panel);
  }

  root.vetDosageCalculator = Object.freeze({
    calculateDosage,
    classifyCattleBreed,
    estimateAnimalWeight,
    evaluateCourseStockFit,
    getCardDosingRules,
    getMatchingDosingRules,
    inferDoseUnit,
    inferPerAnimalDose,
    parseCourseDaysNum,
    parseCourseRange,
    parseCourseSpec,
    parseDoseRange,
    parseFrequencyHours,
    parseStrengthMgPerMl,
    renderDosageCalculatorPanel
  });
})(globalThis);
