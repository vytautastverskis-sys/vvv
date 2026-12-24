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

  function parseFrequencyHours(freqText) {
    const s = String(freqText || "").toLowerCase();
    const h = s.match(/(\d+(?:[.,]\d+)?)\s*val/);
    if (h) return parsePositive(h[1]);
    if (/2\s*k|du\s*kart|dukart/.test(s)) return 12;
    if (/1\s*k|vieną\s*kart|kartą\s*per\s*dien/.test(s)) return 24;
    return null;
  }

  function parseCourseDaysNum(daysText) {
    const s = String(daysText || "");
    const m = s.match(/(\d+)/);
    return m ? parsePositive(m[1]) : null;
  }

  function calculateDosage(params) {
    const weightKg = parsePositive(params?.weightKg);
    const animalCountRaw = params?.animalCount === undefined || params?.animalCount === "" ? 1 : Number(params.animalCount);
    const animalCount = Number.isInteger(animalCountRaw) && animalCountRaw >= 1 ? animalCountRaw : null;
    const dosePerKg = parsePositive(params?.dosePerKg);
    const unitRaw = String(params?.doseUnit || "ml/kg").trim().toLowerCase();
    const isMgPerKg = unitRaw === "mg/kg";
    const strengthMgPerMl = parsePositive(params?.strengthMgPerMl);
    const courseDays = parsePositive(params?.courseDays);
    const intervalHours = parsePositive(params?.intervalHours);
    const maxSite = parsePositive(params?.maxVolumePerSiteMl);

    if (!weightKg || !animalCount || !dosePerKg) return null;
    if (isMgPerKg && !strengthMgPerMl) return null;

    const mlPerKg = isMgPerKg ? (dosePerKg / strengthMgPerMl) : dosePerKg;
    const perAnimalSingleDose = round2(weightKg * mlPerKg);
    const dosesPerAnimal = courseDays && intervalHours
      ? Math.max(1, Math.ceil((courseDays * 24) / intervalHours - 1e-9))
      : 1;
    const perAnimalCourseTotal = round2(perAnimalSingleDose * dosesPerAnimal);
    const groupSingleDose = round2(perAnimalSingleDose * animalCount);
    const groupCourseTotal = round2(perAnimalCourseTotal * animalCount);
    const sitesPerAnimal = maxSite && perAnimalSingleDose > maxSite
      ? Math.ceil(perAnimalSingleDose / maxSite)
      : 1;

    const doseExpr = isMgPerKg
      ? `${weightKg} kg × ${dosePerKg} mg/kg ÷ ${strengthMgPerMl} mg/ml = ${perAnimalSingleDose} ml`
      : `${weightKg} kg × ${dosePerKg} ${unitRaw} = ${perAnimalSingleDose} ml`;
    const courseExpr = dosesPerAnimal > 1
      ? ` × ${dosesPerAnimal} doz. (${courseDays} d., kas ${intervalHours} val.) = ${perAnimalCourseTotal} ml/gyv.`
      : "";
    const groupExpr = animalCount > 1
      ? ` × ${animalCount} gyv. = ${groupCourseTotal} ml visai grupei`
      : "";

    return {
      weightKg,
      animalCount,
      dosePerKg,
      doseUnit: isMgPerKg ? "mg/kg" : (unitRaw || "ml/kg"),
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

  function renderDosageCalculatorPanel(container, { card, species, route, suggestedWeight, defaultAnimalCount, onApply, onClose }) {
    const doc = root.document;
    if (!doc || !container) return;
    container.textContent = "";

    const panel = doc.createElement("div");
    panel.style.cssText = "border:2px solid #0f766e;border-radius:8px;padding:10px 12px;margin:8px 0;background:#f0fdfa;font-size:.88rem;";

    const head = doc.createElement("div");
    head.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;";
    const title = doc.createElement("b");
    title.textContent = `Dozavimo skaičiuoklė — ${card?.name || "Vaistas"}`;
    head.appendChild(title);
    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sec";
    closeBtn.style.cssText = "padding:2px 8px;font-size:.8rem;";
    closeBtn.textContent = "Uždaryti";
    closeBtn.onclick = () => { if (onClose) onClose(); };
    head.appendChild(closeBtn);
    panel.appendChild(head);

    const rules = getCardDosingRules(card);
    const defaultStrength = parseStrengthMgPerMl(card);

    let selRule = rules[0] || null;
    if (rules.length > 0) {
      const rWrap = doc.createElement("label");
      rWrap.style.cssText = "display:block;margin-bottom:8px;";
      const rSp = doc.createElement("span");
      rSp.textContent = "Taisyklė iš preparato kortelės:";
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
      note.textContent = "Kortelėje patikrintos dozavimo taisyklės dar nėra — įvesk normą pagal vaisto lapelį (gali ją išsisaugoti ir pačioje vaisto kortelėje).";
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
      return inp;
    };

    const initWeight = suggestedWeight?.weightKg ? String(suggestedWeight.weightKg) : "";
    const initCount = Number.isInteger(defaultAnimalCount) && defaultAnimalCount > 1 ? String(defaultAnimalCount) : "1";
    const weightInp = mkNum("Gyvūno svoris (kg)", "pvz. 600", initWeight);
    const countInp = mkNum("Gyvulių skaičius", "1", initCount);
    countInp.step = "1"; countInp.min = "1";
    const doseInp = mkNum("Dozė 1 kg svorio", "pvz. 0.05");

    const unitLbl = doc.createElement("label");
    unitLbl.style.margin = "0";
    const uSp = doc.createElement("span");
    uSp.textContent = "Dozės vnt.";
    unitLbl.appendChild(uSp);
    const unitSel = doc.createElement("select");
    [["ml/kg", "ml/kg"], ["mg/kg", "mg/kg"]].forEach(([v, t]) => {
      const o = doc.createElement("option"); o.value = v; o.textContent = t; unitSel.appendChild(o);
    });
    unitLbl.appendChild(unitSel);
    grid.appendChild(unitLbl);

    const strengthInp = mkNum("Stiprumas (mg/ml, tik mg/kg)", "pvz. 100", defaultStrength || "");
    const daysInp = mkNum("Kurso trukmė (d.)", "pvz. 3");
    daysInp.step = "1";
    const intervalInp = mkNum("Tarpas (val.)", "pvz. 24");
    const maxSiteInp = mkNum("Maks. į 1 vietą (ml)", "neprivaloma");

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
      doseInp.value = r.dose_per_kg ?? "";
      unitSel.value = String(r.dose_unit || "").toLowerCase() === "mg/kg" ? "mg/kg" : "ml/kg";
      if (r.strength_mg_per_ml) strengthInp.value = r.strength_mg_per_ml;
      const d = parseCourseDaysNum(r.duration_days);
      daysInp.value = d || "";
      const iv = parseFrequencyHours(r.frequency);
      intervalInp.value = iv || (d ? 24 : "");
      maxSiteInp.value = r.max_volume_per_site_ml ?? "";
    };

    let lastCalc = null;
    const recalc = () => {
      strengthInp.disabled = unitSel.value !== "mg/kg";
      lastCalc = calculateDosage({
        weightKg: weightInp.value,
        animalCount: countInp.value,
        dosePerKg: doseInp.value,
        doseUnit: unitSel.value,
        strengthMgPerMl: strengthInp.value,
        courseDays: daysInp.value,
        intervalHours: intervalInp.value,
        maxVolumePerSiteMl: maxSiteInp.value
      });
      resultBox.textContent = "";
      if (!lastCalc) {
        const p = doc.createElement("span");
        p.className = "mut";
        p.textContent = unitSel.value === "mg/kg" && !parsePositive(strengthInp.value)
          ? "Įvesk svorį, dozę (mg/kg) ir vaisto stiprumą (mg/ml)."
          : "Įvesk gyvūno svorį (kg) ir dozės normą (pvz., 0.05 ml/kg), kad suskaičiuotų.";
        resultBox.appendChild(p);
        applyBtn.disabled = true;
        applySingleBtn.style.display = "none";
        return;
      }

      const l1 = doc.createElement("div");
      const b1 = doc.createElement("b");
      b1.textContent = "Formulė: ";
      l1.appendChild(b1);
      l1.appendChild(doc.createTextNode(lastCalc.formulaText));
      resultBox.appendChild(l1);

      const l2 = doc.createElement("div");
      l2.style.marginTop = "4px";
      const b2 = doc.createElement("b");
      b2.textContent = `1 gyvūnui: ${lastCalc.perAnimalSingleDose} ml/dozė`;
      l2.appendChild(b2);
      if (lastCalc.dosesPerAnimal > 1) {
        l2.appendChild(doc.createTextNode(` · visam kursui: ${lastCalc.perAnimalCourseTotal} ml/gyv.`));
      }
      if (lastCalc.animalCount > 1) {
        l2.appendChild(doc.createTextNode(` · VISAI GRUPEI (${lastCalc.animalCount} gyv.): ${lastCalc.groupCourseTotal} ml`));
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
        ? `Perkelti visą kiekį (${lastCalc.groupCourseTotal} ml)`
        : `Perkelti kiekį (${lastCalc.perAnimalSingleDose} ml)`;
      applySingleBtn.style.display = lastCalc.dosesPerAnimal > 1 ? "" : "none";
      applySingleBtn.textContent = `Perkelti tik 1 suleidimą (${lastCalc.groupSingleDose} ml)`;
    };

    if (selRule) fillFromRule(selRule);
    [weightInp, countInp, doseInp, strengthInp, daysInp, intervalInp, maxSiteInp].forEach((el) => { el.oninput = recalc; });
    unitSel.onchange = recalc;
    recalc();

    const doApply = (onlySingle) => {
      if (!lastCalc || typeof onApply !== "function") return;
      const qty = onlySingle ? lastCalc.groupSingleDose : lastCalc.groupCourseTotal;
      const doseDesc = lastCalc.animalCount > 1
        ? `${lastCalc.perAnimalSingleDose} ml/gyv. (${lastCalc.animalCount} gyv., ~${lastCalc.weightKg} kg)`
        : `${lastCalc.perAnimalSingleDose} ml (${lastCalc.weightKg} kg)`;
      onApply({
        qty: String(round3(qty)),
        dose: doseDesc,
        courseDays: daysInp.value ? String(daysInp.value) : "",
        intervalHours: intervalInp.value ? String(intervalInp.value) : ""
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
    getCardDosingRules,
    parseStrengthMgPerMl,
    renderDosageCalculatorPanel
  });
})(globalThis);
