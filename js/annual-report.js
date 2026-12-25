/* ============================================================
   METINĖ ANTIMIKROBINIŲ VAISTŲ ATASKAITA (VMVT B1-457, 6 priedas)
   Paruošiamasis modulis: skaito tik esamus localStorage duomenis,
   nieko nekeičia ir aiškiai parodo, kokių laukų dar trūksta
   iki pilnos oficialios .xlsx formos (5.1, 5.2, nustatymai).
============================================================ */
(function(){
  "use strict";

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

  function objName(v){
    if(typeof v === "string" || typeof v === "number") return norm(v);
    if(v && typeof v === "object") return norm(v.name || v.value || "");
    return "";
  }

  function isAntimicrobialAtc(atc){
    if(typeof isAntimicrobialAtcvet === "function") return isAntimicrobialAtcvet(atc);
    return /\bQ(?:J01|J51|A07AA|G01AA|G51AA|P51AG)[A-Z0-9]*/.test(String(atc || "").toUpperCase());
  }

  function isAntimicrobialEntry(kind, card){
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

  function extractRegistryFields(card){
    const rec = card && card.preparationDescription && card.preparationDescription.record;
    const leaf = card && card.leafletData && typeof card.leafletData === "object" ? card.leafletData : null;
    const leafActive = leaf && Array.isArray(leaf.active_substances)
      ? leaf.active_substances.map(s => [norm(s && s.name), norm(s && s.strength)].filter(Boolean).join(" ")).filter(Boolean).join("; ")
      : "";

    if(!rec || typeof rec !== "object"){
      return {
        regId: "",
        officialName: norm(leaf && leaf.official_name),
        atcvet: norm((card && card.atcvet) || (leaf && leaf.atcvet)),
        regNo: norm(leaf && leaf.reg_number),
        form: norm(leaf && leaf.pharmaceutical_form),
        activeSubstance: leafActive,
        packInfo: norm(leaf && leaf.pack_sizes)
      };
    }

    const regId = norm(rec.id);
    const officialName = norm(rec.name) || norm(leaf && leaf.official_name);
    const regNo = [norm(rec.code), norm(rec.packRange)].filter(Boolean).join(" ") || norm(leaf && leaf.reg_number);
    const form = objName(rec.extension) || norm(leaf && leaf.pharmaceutical_form);

    const atcList = Array.isArray(rec.classif)
      ? rec.classif.map(c => [norm(c && c.value), norm(c && c.name)].filter(Boolean).join(" ")).filter(Boolean)
      : [];
    const atcvet = norm(card && card.atcvet) || atcList.join(", ") || norm(leaf && leaf.atcvet);

    const ingList = Array.isArray(rec.ingredients)
      ? rec.ingredients.map(i => {
          const s = (i && i.substance) || {};
          const n = s.numerator || {};
          const d = s.denominator || {};
          return [
            norm(i && i.type),
            norm(s.name),
            n.num != null ? `${n.num} ${norm(n.unit || n.name)}`.trim() : "",
            d.num != null ? `/ ${d.num} ${norm(d.unit || d.name)}`.trim() : ""
          ].filter(Boolean).join(" ");
        }).filter(Boolean)
      : [];
    const activeSubstance = ingList.join("; ") || leafActive;

    const packList = Array.isArray(rec.packs)
      ? rec.packs.map(p => [norm(p && p.id), norm(p && p.name)].filter(Boolean).join(" • ")).filter(Boolean)
      : [];
    const packInfo = packList.join("; ") || norm(leaf && leaf.pack_sizes);

    return { regId, officialName, atcvet, regNo, form, activeSubstance, packInfo };
  }

  function buildAnnualAntimicrobialReport(year){
    const y = Number(year) || new Date().getFullYear();
    const mKey = (typeof STORE_M !== "undefined") ? STORE_M : "vet_vaistai_v1";
    const tKey = (typeof STORE_T !== "undefined") ? STORE_T : "vet_gydymai_v1";
    const aKey = (typeof STORE_A !== "undefined") ? STORE_A : "vet_gyvuliai_v1";
    const vKey = (typeof VETSTORE !== "undefined") ? VETSTORE : "vet_doctor_name";

    const medsDb = safeJson(mKey, {});
    const treatDb = safeJson(tKey, {});
    const animDb = safeJson(aKey, {});
    const vetName = norm(localStorage.getItem(vKey) || "");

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

    const rows = new Map();

    function resolveMedKey(item, batch){
      if(item && norm(item.med_key)) return norm(item.med_key);
      if(batch && norm(batch.med_key)) return norm(batch.med_key);
      const name = norm((item && item.name) || (batch && batch.name) || "");
      if(name && catalogKeyByName.has(normKey(name))) return catalogKeyByName.get(normKey(name));
      return name ? normKey(name) : "";
    }

    function getRow(medKey, owner, unit, nameFallback){
      const ownerId = norm(owner) || "vet";
      const scope = ownerScopeLabel(ownerId, farms);
      const card = catalog[medKey] || null;
      const reg = extractRegistryFields(card);
      const rowKey = `${medKey}::${ownerId}::${normKey(unit)}`;
      if(!rows.has(rowKey)){
        const localPack = card && card.pack_size ? `${card.pack_size} ${norm(card.pack_unit)}`.trim() : "";
        rows.set(rowKey, {
          medKey,
          name: reg.officialName || norm((card && card.name) || nameFallback),
          unit: norm(unit),
          ownerId,
          ownerScope: scope,
          regId: reg.regId,
          atcvet: reg.atcvet,
          regNo: reg.regNo,
          form: reg.form,
          activeSubstance: reg.activeSubstance,
          packInfo: reg.packInfo || localPack,
          purchased: 0,
          used: 0,
          species: new Set(),
          missing: new Set()
        });
      }
      return rows.get(rowKey);
    }

    // 1. Užpajamavimas (pajamos) per pasirinktus metus iš medsDb.movements
    for(const mv of movements){
      if(!mv || typeof mv !== "object") continue;
      if(norm(mv.type).toLowerCase() !== "užpajamavimas") continue;
      const yMv = getYearFromDate(mv.received_at || mv.at);
      if(yMv !== y) continue;

      const batchKey = mv.batch || mv.batchId || "";
      const batch = batchKey ? batchById.get(batchKey) : null;
      const medKey = resolveMedKey(mv, batch);
      const card = catalog[medKey] || null;
      const kind = mv.kind || (batch && batch.kind) || (card && card.kind) || "";
      if(!isAntimicrobialEntry(kind, card)) continue;

      const qty = toNum(mv.qty);
      if(qty <= 0) continue;

      const owner = mv.owner || (batch && batch.owner) || "vet";
      const unit = mv.unit || (batch && batch.unit) || "";
      const name = mv.name || (batch && batch.name) || (card && card.name) || "";
      if(!medKey || !name) continue;

      const row = getRow(medKey, owner, unit, name);
      row.purchased = Math.round((row.purchased + qty) * 1000) / 1000;
    }

    // 2. Sunaudojimas per pasirinktus metus iš treatDb.treatments
    for(const tr of treatments){
      if(!tr || typeof tr !== "object") continue;
      if(getYearFromDate(tr.date) !== y) continue;

      const drugs = Array.isArray(tr.meds) ? tr.meds : [];
      const farmId = norm(tr.farm_id);
      const animalNum = norm(tr.animal_num);
      const anim = (farmId && animalNum) ? animalsByFarmAndNum.get(`${farmId}::${animalNum}`) : null;
      const trSpecies = norm(tr.withdrawalSpecies || (anim && anim.species) || "");

      for(const d of drugs){
        if(!d || typeof d !== "object") continue;
        const batchKey = d.batchId || d.batch || "";
        const batch = batchKey ? batchById.get(batchKey) : null;
        const medKey = resolveMedKey(d, batch);
        const card = catalog[medKey] || null;
        const kind = d.kind || (batch && batch.kind) || (card && card.kind) || "";
        if(!isAntimicrobialEntry(kind, card)) continue;

        const qty = toNum(d.qty);
        if(qty <= 0) continue;

        const owner = d.owner || (batch && batch.owner) || "vet";
        const unit = d.unit || (batch && batch.unit) || "";
        const name = d.name || (batch && batch.name) || (card && card.name) || "";
        if(!medKey || !name) continue;

        const row = getRow(medKey, owner, unit, name);
        row.used = Math.round((row.used + qty) * 1000) / 1000;
        const species = norm(d.withdrawalSpecies || trSpecies);
        if(species) row.species.add(species);
      }
    }

    const outRows = [];
    for(const r of rows.values()){
      if(r.purchased === 0 && r.used === 0) continue;
      if(!r.atcvet) r.missing.add("ATCvet (5.1)");
      if(!r.regNo) r.missing.add("Reg. Nr. (5.1)");
      if(!r.activeSubstance) r.missing.add("Veiklioji medž. (5.1)");
      if(!r.packInfo) r.missing.add("Pakuotė (5.1)");
      r.missing.add("Sunaudota vs. perduota (5.2)");
      outRows.push({
        ...r,
        speciesText: Array.from(r.species).join(", ") || "nenurodyta",
        missingText: Array.from(r.missing).join("; ")
      });
    }

    outRows.sort((a, b) => a.name.localeCompare(b.name, "lt"));

    const globalWarnings = [
      "Tai paruošiamoji suvestinė – prieš teikiant VMVT patikrinkite tikslų oficialios .xlsx formos stulpelių eiliškumą (vmvt.lrv.lt).",
      "Trūksta paslaugų teikėjo rekvizitų (įmonės/asmens kodo, patvirtinimo Nr., kontaktų) nustatymuose."
    ];
    if(!vetName) globalWarnings.push("Nustatymuose neįvestas veterinarijos gydytojo vardas.");
    if(outRows.length === 0) globalWarnings.push(`Už ${y} m. nerasta antimikrobinių vaistų (rūšis „antibiotikas“) užpajamavimo ar sunaudojimo įrašų.`);

    return { year: y, vetName, rows: outRows, warnings: globalWarnings };
  }

  function renderAnnualReport(){
    const yearEl = document.getElementById("ar-year");
    const outEl = document.getElementById("ar-output");
    const warnEl = document.getElementById("ar-warnings");
    if(!yearEl || !outEl || !warnEl) return;

    const rep = buildAnnualAntimicrobialReport(yearEl.value);
    window.__lastAnnualReport = rep;

    warnEl.innerHTML = "";
    for(const w of rep.warnings){
      const p = document.createElement("p");
      p.className = "mut";
      p.style.margin = "4px 0";
      p.textContent = "⚠ " + w;
      warnEl.appendChild(p);
    }

    if(rep.rows.length === 0){
      outEl.innerHTML = `<p class="mut">Už ${rep.year} m. įrašų nėra.</p>`;
      return;
    }

    let html = `<div style="overflow-x:auto"><table><thead><tr>
      <th>Preparatas</th>
      <th>Sandėlis</th>
      <th>Mato vnt.</th>
      <th>Įsigyta (${rep.year})</th>
      <th>Sunaudota (${rep.year})</th>
      <th>Gyvūnų rūšys</th>
      <th>ATCvet</th>
      <th>Trūkstami laukai (nuorodos)</th>
    </tr></thead><tbody>`;

    for(const r of rep.rows){
      html += `<tr>
        <td>${esc(r.name)}</td>
        <td>${esc(r.ownerScope)}</td>
        <td>${esc(r.unit)}</td>
        <td>${esc(fmtNum(r.purchased))}</td>
        <td>${esc(fmtNum(r.used))}</td>
        <td>${esc(r.speciesText)}</td>
        <td>${esc(r.atcvet || "–")}</td>
        <td class="mut">${esc(r.missingText)}</td>
      </tr>`;
    }
    html += `</tbody></table></div>`;
    outEl.innerHTML = html;
  }

  function downloadAnnualReportCsv(){
    const yearEl = document.getElementById("ar-year");
    const rep = window.__lastAnnualReport || buildAnnualAntimicrobialReport(yearEl ? yearEl.value : new Date().getFullYear());
    const headers = [
      "Ataskaitiniai metai",
      "Gydytojas",
      "Preparatas",
      "Sandėlis",
      "Mato vnt.",
      "Įsigytas kiekis",
      "Sunaudotas kiekis",
      "Gyvūnų rūšys",
      "ATCvet kodas",
      "Registracijos Nr.",
      "Farmacinė forma",
      "Veiklioji medžiaga",
      "Pakuotė",
      "Trūkstami laukai"
    ];
    const lines = [headers.map(csvCell).join(";")];
    for(const r of rep.rows){
      lines.push([
        rep.year,
        rep.vetName,
        r.name,
        r.ownerScope,
        r.unit,
        fmtNum(r.purchased),
        fmtNum(r.used),
        r.speciesText,
        r.atcvet,
        r.regNo,
        r.form,
        r.activeSubstance,
        r.packInfo,
        r.missingText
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
    const yearEl = document.getElementById("ar-year");
    const rep = window.__lastAnnualReport || buildAnnualAntimicrobialReport(yearEl ? yearEl.value : new Date().getFullYear());
    const sheet = document.getElementById("print-sheet");
    if(!sheet) return;
    let html = `<h1>Metinė antimikrobinių vaistų ataskaita (juodraštis, VMVT B1-457, 6 priedas)</h1>
      <p>Ataskaitiniai metai: <b>${rep.year}</b> | Gydytojas: <b>${esc(rep.vetName || "nenurodytas")}</b> | Teikti iki vasario 1 d. el. paštu <b>vaistuataskaitos@vmvt.lt</b></p>
      <table><thead><tr>
        <th>Preparatas</th><th>Sandėlis</th><th>Vnt.</th><th>Įsigyta</th><th>Sunaudota</th><th>Gyvūnų rūšys</th><th>ATCvet</th><th>Trūkstami laukai</th>
      </tr></thead><tbody>`;
    for(const r of rep.rows){
      html += `<tr>
        <td>${esc(r.name)}</td><td>${esc(r.ownerScope)}</td><td>${esc(r.unit)}</td>
        <td>${esc(fmtNum(r.purchased))}</td><td>${esc(fmtNum(r.used))}</td>
        <td>${esc(r.speciesText)}</td><td>${esc(r.atcvet || "–")}</td><td>${esc(r.missingText)}</td>
      </tr>`;
    }
    html += `</tbody></table>
      <p style="margin-top:12px;font-size:12px">Pastaba: tai paruošiamasis juodraštis. Prieš pateikiant VMVT būtina sutikrinti su oficialia Excel (.xlsx) forma iš vmvt.lrv.lt.</p>`;
    sheet.innerHTML = html;
    window.print();
  }

  function initAnnualReport(){
    const yearEl = document.getElementById("ar-year");
    if(yearEl && !yearEl.value) yearEl.value = String(new Date().getFullYear());
    const btnGen = document.getElementById("ar-gen");
    const btnCsv = document.getElementById("ar-csv");
    const btnPrint = document.getElementById("ar-print");
    if(btnGen) btnGen.addEventListener("click", renderAnnualReport);
    if(btnCsv) btnCsv.addEventListener("click", downloadAnnualReportCsv);
    if(btnPrint) btnPrint.addEventListener("click", printAnnualReport);
  }

  window.vetBuildAnnualAntimicrobialReport = buildAnnualAntimicrobialReport;
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", initAnnualReport);
  }else{
    initAnnualReport();
  }
})();
