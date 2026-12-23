/* ============================================================
   METINĖ ANTIMIKROBINIŲ VAISTŲ ATASKAITA (VMVT B1-457, 6 priedas)
   Paruošiamasis modulis: skaito esamus localStorage duomenis,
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

  function isAntibioticKind(kind){
    return norm(kind).toLowerCase() === "antibiotikas";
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
    return Number.isInteger(x) ? String(x) : x.toFixed(2).replace(".", ",");
  }

  function csvCell(v){
    const s = String(v ?? "");
    return `"${s.replace(/"/g, '""')}"`;
  }

  function buildAnnualAntimicrobialReport(year){
    const y = Number(year) || new Date().getFullYear();
    const mKey = (typeof STORE_M !== "undefined") ? STORE_M : "vet_meds_v1";
    const tKey = (typeof STORE_T !== "undefined") ? STORE_T : "vet_treatments_v1";
    const aKey = (typeof STORE_A !== "undefined") ? STORE_A : "vet_animals_v1";
    const vKey = (typeof VETSTORE !== "undefined") ? VETSTORE : "vet_name_v1";

    const medsDb = safeJson(mKey, {});
    const treatDb = safeJson(tKey, {});
    const animDb = safeJson(aKey, {});
    const vetName = norm(localStorage.getItem(vKey) || "");

    const batches = Array.isArray(medsDb.batches) ? medsDb.batches : Object.values(medsDb.batches || {});
    const movements = Array.isArray(medsDb.movements) ? medsDb.movements : Object.values(medsDb.movements || {});
    const treatments = Array.isArray(treatDb.items) ? treatDb.items : (Array.isArray(treatDb.treatments) ? treatDb.treatments : Object.values(treatDb || {}).filter(x => x && typeof x === "object" && (x.date || x.meds || x.drugs)));

    const animalsByKey = new Map();
    const animList = Array.isArray(animDb.animals) ? animDb.animals : Object.values(animDb.animals || animDb || {}).filter(x => x && typeof x === "object" && x.number);
    for(const a of animList){
      const k = `${norm(a.farm_id)}::${norm(a.number)}`;
      animalsByKey.set(k, a);
      if(!animalsByKey.has(norm(a.number))) animalsByKey.set(norm(a.number), a);
    }

    const batchById = new Map();
    const rows = new Map();

    function getRow(key, init){
      if(!rows.has(key)){
        rows.set(key, {
          name: init.name || "",
          unit: init.unit || "",
          ownerScope: init.ownerScope || "nežinoma",
          atcvet: init.atcvet || "",
          regNo: init.regNo || "",
          activeSubstance: init.activeSubstance || "",
          packInfo: init.packInfo || "",
          purchased: 0,
          used: 0,
          species: new Set(),
          missing: new Set()
        });
      }
      return rows.get(key);
    }

    for(const b of batches){
      if(b && b.id) batchById.set(b.id, b);
      if(!b || !isAntibioticKind(b.kind)) continue;
      const scope = (norm(b.owner) === "vet" || !norm(b.owner)) ? "Veterinaro sandėlis" : `Ūkio sandėlis (${norm(b.owner)})`;
      const rowKey = `${norm(b.name).toLowerCase()}::${norm(b.unit).toLowerCase()}::${scope}`;
      getRow(rowKey, {
        name: norm(b.name),
        unit: norm(b.unit),
        ownerScope: scope,
        atcvet: norm(b.atcvet_kodas || b.atcvet || ""),
        regNo: norm(b.med_registracijos_numeris || b.regNo || ""),
        activeSubstance: norm(b.veiklioji_medziaga || b.activeSubstance || ""),
        packInfo: norm(b.packInfo || b.pakuote || "")
      });
    }

    // Pajamos iš judėjimų per pasirinktus metus
    for(const mv of movements){
      if(!mv || getYearFromDate(mv.date || mv.created_at) !== y) continue;
      const b = mv.batchId ? batchById.get(mv.batchId) : null;
      const kind = mv.kind || (b && b.kind) || "";
      if(!isAntibioticKind(kind)) continue;
      const qty = toNum(mv.qty ?? mv.quantity ?? mv.amount);
      if(qty <= 0) continue;
      const t = norm(mv.type || mv.dir || "").toLowerCase();
      if(t && !["in", "pajamos", "purchase", "pirkimas", "receipt"].includes(t)) continue;
      const owner = norm(mv.owner || (b && b.owner) || "vet");
      const scope = (owner === "vet" || !owner) ? "Veterinaro sandėlis" : `Ūkio sandėlis (${owner})`;
      const name = norm(mv.name || (b && b.name) || "");
      const unit = norm(mv.unit || (b && b.unit) || "");
      if(!name) continue;
      const row = getRow(`${name.toLowerCase()}::${unit.toLowerCase()}::${scope}`, { name, unit, ownerScope: scope });
      row.purchased += qty;
    }

    // Sunaudojimas iš gydymų per pasirinktus metus
    for(const tr of treatments){
      if(!tr || getYearFromDate(tr.date || tr.startDate || tr.created_at) !== y) continue;
      const drugs = Array.isArray(tr.meds) ? tr.meds : (Array.isArray(tr.drugs) ? tr.drugs : []);
      const anim = animalsByKey.get(`${norm(tr.farm_id)}::${norm(tr.animalNumber || tr.number)}`)
        || animalsByKey.get(norm(tr.animalNumber || tr.number));
      const species = norm(tr.species || (anim && anim.species) || "");

      for(const d of drugs){
        if(!d) continue;
        const b = d.batchId ? batchById.get(d.batchId) : null;
        const kind = d.kind || (b && b.kind) || "";
        if(!isAntibioticKind(kind)) continue;
        const qty = toNum(d.qty ?? d.quantity ?? d.amount);
        if(qty <= 0) continue;
        const owner = norm(d.owner || (b && b.owner) || "vet");
        const scope = (owner === "vet" || !owner) ? "Veterinaro sandėlis" : `Ūkio sandėlis (${owner})`;
        const name = norm(d.name || (b && b.name) || "");
        const unit = norm(d.unit || (b && b.unit) || "");
        if(!name) continue;
        const row = getRow(`${name.toLowerCase()}::${unit.toLowerCase()}::${scope}`, { name, unit, ownerScope: scope });
        row.used += qty;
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
    if(outRows.length === 0) globalWarnings.push(`Už ${y} m. nerasta antimikrobinių vaistų (rūšis „antibiotikas“) pajamų ar sunaudojimo įrašų.`);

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
        <td class="mut">${esc(r.missingText)}</td>
      </tr>`;
    }
    html += `</tbody></table></div>`;
    outEl.innerHTML = html;
  }

  function esc(s){
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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
        <th>Preparatas</th><th>Sandėlis</th><th>Vnt.</th><th>Įsigyta</th><th>Sunaudota</th><th>Gyvūnų rūšys</th><th>Trūkstami laukai</th>
      </tr></thead><tbody>`;
    for(const r of rep.rows){
      html += `<tr>
        <td>${esc(r.name)}</td><td>${esc(r.ownerScope)}</td><td>${esc(r.unit)}</td>
        <td>${esc(fmtNum(r.purchased))}</td><td>${esc(fmtNum(r.used))}</td>
        <td>${esc(r.speciesText)}</td><td>${esc(r.missingText)}</td>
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
