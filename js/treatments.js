"use strict";
/* =====================================================================
   GYDYMAI (VMVT B1-457 1 priedas)
   ===================================================================== */
let tMedRows = [];
let tDraft = null;
let tSelectedAnimals = [];
let tCommitBusy = false;
let tEditingDraftId = null;
let tVoiceSourced = false;
let tVoiceTranscript = "";

$("t-date").value = todayStr();
$("t-dose-time").value = currentLocalTimeValue();
$("t-onset").value = todayStr();
$("t-vet").value = localStorage.getItem(VETSTORE) || "";
if($("t-drafts-upto")) $("t-drafts-upto").value = todayStr();

function currentTreatmentEvalTimeMs(){
  const iso = localDateTimeToIso($("t-date")?.value, $("t-dose-time")?.value);
  const ms = Date.parse(iso || "");
  return Number.isFinite(ms) ? ms : Date.now();
}

function availableBatchesForFarm(farmId){
  const mDb = loadM(), nPending = loadN().pending, ov = window.vetOpenedVials, evalMs = currentTreatmentEvalTimeMs();
  return Object.values(mDb.batches)
    .filter(b => {
      if(typeof isBiocideKind === "function" && isBiocideKind(b.kind)) return false;
      if(!((b.owner||VET_OWNER) === VET_OWNER || (farmId && b.owner === farmId))) return false;
      return ov
        ? ov.usableAvailableQty(b, mDb.catalog[b.med_key], nPending, evalMs) > 0
        : availableQty(b, nPending) > 0;
    })
    .sort((a,b) => (a.expiry||"9999").localeCompare(b.expiry||"9999") || a.name.localeCompare(b.name));
}

function renderNarcEditVials(preferred="auto"){
  const b=loadM().batches[$("t-narc-edit-batch").value], sel=$("t-narc-edit-vial"), ov=window.vetOpenedVials;
  sel.textContent="";sel.appendChild(el("option","Automatiškai")).value="auto";
  const ms=Date.parse(localDateTimeInputToIso($("t-narc-edit-time").value));
  if(!b||!ov||!Number.isFinite(ms))return;
  const ev=ov.evaluateBatchStock(b,loadM().catalog[b.med_key],ms);
  for(const v of ev.openUsableVials){const o=el("option",`${v.code} — liko ${fmtQ(v.qty_left)} ${b.unit}`);o.value=v.id;sel.appendChild(o);}
  if(ev.trackable&&ev.unopenedFullPacks>0){const o=el("option","Naujas neatidarytas flakonas");o.value="new";sel.appendChild(o);}
  if(![...sel.options].some(o=>o.value===preferred)){const o=el("option","Ankstesnis pasirinkimas netinkamas; pasirink iš naujo");o.value=preferred;sel.appendChild(o);}
  sel.value=preferred;
}
$("t-narc-edit-batch").onchange=()=>{$("t-narc-edit-opened-at").value="";renderNarcEditVials();};
$("t-narc-edit-time").onchange=()=>renderNarcEditVials($("t-narc-edit-vial").value||"auto");

function openNarcoticEdit(withdrawalId){
  const nDb=loadN(), tDb=loadT();
  const pending=nDb.pending.find(row=>row.id===withdrawalId);
  if(!pending){ alert("Šis laukiamas nurašymas jau pasikeitė. Atnaujink skirtuką."); return; }
  const linked=findPendingTreatmentMed(tDb,pending);
  if(!linked){ alert("Nepavyko susieti nurašymo su gydymo įrašu. Nieko nepakeista."); return; }
  narcEditId=withdrawalId;
  const { treatment, med }=linked, mDb=loadM();
  const batchSelect=$("t-narc-edit-batch");
  batchSelect.textContent="";
  const ownerAllowed=b=>((b.owner||VET_OWNER)===VET_OWNER || (treatment.farm_id && b.owner===treatment.farm_id));
  const batches=Object.values(mDb.batches).filter(b=>{
    if(b.kind!=="narkotinis" || !ownerAllowed(b)) return false;
    if(b.id===pending.batchId) return true;
    return availableQty(b,nDb.pending.filter(row=>row.id!==pending.id))>0;
  }).sort((a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999")||a.name.localeCompare(b.name));
  for(const b of batches){
    const free=availableQty(b,nDb.pending.filter(row=>row.id!==pending.id));
    const option=el("option",`${b.name} [ser. ${b.serial||"–"}; likutis ${fmtQ(free)} ${b.unit}]`);
    option.value=b.id;
    batchSelect.appendChild(option);
  }
  batchSelect.value=pending.batchId;
  const ms=window.vetOpenedVials?.treatmentTimeMs(pending,linked);
  $("t-narc-edit-time").value=Number.isFinite(ms)?isoToLocalDateTime(new Date(ms).toISOString()):"";
  $("t-narc-edit-opened-at").value=isoToLocalDateTime(pending.vialOpenedAt||med.vialOpenedAt||"");
  renderNarcEditVials(pending.vialChoice||"auto");
  $("t-narc-edit-qty").value=med.qty;
  $("t-narc-edit-dose").value=med.dose||"";
  $("t-narc-edit-course").value=med.course||"";
  const hasStructuredCourse=med.courseDays!==null&&med.courseDays!==undefined
    ||med.intervalHours!==null&&med.intervalHours!==undefined;
  const hasLegacyCourse=!hasStructuredCourse&&Boolean(med.course);
  $("t-narc-edit-legacy-course-label").classList.toggle("hidden",!hasLegacyCourse);
  $("t-narc-edit-course-days-label").classList.toggle("hidden",hasLegacyCourse);
  $("t-narc-edit-interval-label").classList.toggle("hidden",hasLegacyCourse);
  $("t-narc-edit-course-days").value=med.courseDays??"";
  $("t-narc-edit-interval-hours").value=med.intervalHours??"";
  $("t-narc-edit-summary").textContent=`Gydymo Nr. ${treatment.seq_no||"?"}, ${treatment.date||""}, gyvulys ${treatment.animal_num||"–"}. Redaguojama tik ši narkotinio vaisto eilutė; kiti gydymo duomenys ir vaistai nekeičiami.`;
  $("t-narc-edit-msg").textContent="";
  $("t-narc-edit-card").classList.remove("hidden");
  $("t-new-card").classList.add("hidden");
  $("t-review-card").classList.add("hidden");
  switchTab("treat");
}

$("t-narc-edit-save").onclick=()=>{
  if(!narcEditId) return;
  const nDb=loadN(), tDb=loadT(), mDb=loadM();
  const pending=nDb.pending.find(row=>row.id===narcEditId);
  if(!pending){ msg($("t-narc-edit-msg"),"err","Laukiantis nurašymas jau pasikeitė. Atverk nurašymų lapą iš naujo."); return; }
  const linked=findPendingTreatmentMed(tDb,pending);
  if(!linked){ msg($("t-narc-edit-msg"),"err","Nepavyko rasti susieto gydymo įrašo; niekas nepakeista."); return; }
  const batch=mDb.batches[$("t-narc-edit-batch").value];
  const q=Number($("t-narc-edit-qty").value);
  if(!batch || batch.kind!=="narkotinis"){
    msg($("t-narc-edit-msg"),"err","Pasirink galiojančią narkotinio vaisto partiją."); return;
  }
  const allowedOwner=(batch.owner||VET_OWNER)===VET_OWNER || (linked.treatment.farm_id && batch.owner===linked.treatment.farm_id);
  if(!allowedOwner){ msg($("t-narc-edit-msg"),"err","Ši partija nepriklauso gydymo ūkiui ar veterinaro sandėliui."); return; }
  if(!Number.isFinite(q) || q<=0){ msg($("t-narc-edit-msg"),"err","Įvesk teigiamą vaisto kiekį."); return; }
  const otherPending=nDb.pending.filter(row=>row.id!==pending.id);
  const free=availableQty(batch,otherPending);
  if(free+0.0000001<q){ msg($("t-narc-edit-msg"),"err",`Nepakanka laisvo likučio. Laisva: ${fmtQ(free)} ${batch.unit}.`); return; }

  const { treatment, med }=linked;
  const ov=window.vetOpenedVials, usedAt=localDateTimeInputToIso($("t-narc-edit-time").value), evalMs=Date.parse(usedAt);
  if(!ov||!Number.isFinite(evalMs)||evalMs>Date.now()||$("t-narc-edit-time").value.slice(0,10)!==treatment.date){
    msg($("t-narc-edit-msg"),"err","Nurodyk faktinį panaudojimo laiką gydymo dieną.");return;
  }
  if(ov.laterStockMovement([...mDb.movements,...nDb.corrections],batch.id,evalMs,treatment.date)){
    msg($("t-narc-edit-msg"),"err","Yra vėlesnis partijos judėjimas; reikia atsekamos korekcijos.");return;
  }
  const vialChoice=$("t-narc-edit-vial").value||"auto", openInput=$("t-narc-edit-opened-at").value;
  const vialOpenedAt=openInput?localDateTimeInputToIso(openInput):usedAt;
  if(!vialOpenedAt){msg($("t-narc-edit-msg"),"err","Neteisingas atidarymo laikas.");return;}
  const plan=ov.planVialConsumption(batch,mDb.catalog[batch.med_key],q,{choice:vialChoice,openedAtIso:vialOpenedAt,evalTimeMs:evalMs,reservedQty:pendingNarcQty(batch.id,otherPending)});
  if(!plan.ok){msg($("t-narc-edit-msg"),"err",plan.error);return;}
  const owner=batch.owner||VET_OWNER;
  let courseChanges;
  if(!$("t-narc-edit-course-days-label").classList.contains("hidden")){
    const daysText=$("t-narc-edit-course-days").value.trim();
    const intervalText=$("t-narc-edit-interval-hours").value.trim();
    const courseDays=daysText===""?null:Number(daysText);
    const intervalHours=intervalText===""?null:Number(intervalText);
    if(daysText!==""&&(!Number.isSafeInteger(courseDays)||courseDays<1)){
      msg($("t-narc-edit-msg"),"err","Kurso trukmė turi būti sveikas dienų skaičius, ne mažesnis už 1."); return;
    }
    if(intervalText!==""&&(!Number.isFinite(intervalHours)||intervalHours<=0)){
      msg($("t-narc-edit-msg"),"err","Tarpas tarp dozių turi būti didesnis už 0 valandų."); return;
    }
    courseChanges={
      courseDays,
      intervalHours,
      plannedLastDoseAt:plannedLastDoseAt(usedAt,courseDays,intervalHours)
    };
  }else courseChanges={course:norm($("t-narc-edit-course").value)};
  Object.assign(pending,{batchId:batch.id,owner,name:batch.name,serial:batch.serial,expiry:batch.expiry,qty:q,unit:batch.unit,status:"pending",firstDoseAt:usedAt,vialChoice,vialOpenedAt,vialPlanSummary:plan.summaryText||""});
  const medKey=batch.med_key||med.med_key||"";
  const medicationChanged=medKey!==med.med_key;
  const withdrawalSpecies=treatment.withdrawalSpecies||med.withdrawalSpecies||"";
  const withdrawalRulesSnapshot=medicationChanged
    ?matchingWithdrawalRules(mDb.catalog[medKey],withdrawalSpecies,med.route)
    :med.withdrawalRulesSnapshot;
  if(medicationChanged) Object.assign(med,{
    withdrawalSpecies,
    withdrawalRulesSnapshot,
    withdrawalStatus:withdrawalRulesSnapshot.length&&withdrawalRulesSnapshot.every(hasKnownWithdrawalDuration)?"known":"unknown"
  });
  Object.assign(med,{batchId:batch.id,med_key:medKey,owner,name:batch.name,kind:"narkotinis",serial:batch.serial,expiry:batch.expiry,qty:q,unit:batch.unit,dose:norm($("t-narc-edit-dose").value),...courseChanges,firstDoseAt:usedAt,vialChoice,vialOpenedAt,vialPlanSummary:plan.summaryText||"",narcoticStatus:"pending"});
  delete med.narcoticStatusReason;
  const withdrawal=nDb.withdrawals.find(row=>row.id===pending.id);
  if(withdrawal) Object.assign(withdrawal,pending,{status:"pending"});
  else nDb.withdrawals.push({...pending,status:"pending"});
  try{
    persistMany([[STORE_T,tDb],[STORE_N,nDb]]);
  }catch(e){
    msg($("t-narc-edit-msg"),"err","Nepavyko išsaugoti pataisymo: "+e.message); return;
  }
  narcEditId=null;
  $("t-narc-edit-card").classList.add("hidden");
  $("t-new-card").classList.remove("hidden");
  renderT(); renderN(); switchTab("narc");
};

$("t-narc-edit-later").onclick=()=>{
  narcEditId=null;
  $("t-narc-edit-card").classList.add("hidden");
  $("t-new-card").classList.remove("hidden");
  switchTab("narc");
};

function getFarmAnimals(farmId){
  return Object.values(loadA().animals)
    .filter(a => a.farm_id === farmId)
    .sort((a,b) => a.number.localeCompare(b.number));
}

function applySelectedAnimalsToForm(){
  const aDb = loadA();
  const chosen = tSelectedAnimals.map(k => aDb.animals[k]).filter(Boolean);
  const st = $("t-multi-animal-status");
  if(st) st.textContent = `Pasirinkta: ${chosen.length} gyv.`;
  if(!chosen.length) return;
  $("t-animal-sel").value = "";
  $("t-animal-num").value = chosen.map(a => a.number).filter(Boolean).join(", ");
  const spList = [...new Set(chosen.map(a => norm(a.species)).filter(Boolean))];
  const sexList = [...new Set(chosen.map(a => norm(a.sex)).filter(Boolean))];
  $("t-species-sex").value = [spList.join(" / "), sexList.join(" / ")].filter(Boolean).join(", ")
    + (chosen.length > 1 ? ` (${chosen.length} gyv.)` : "");
  $("t-withhold-species").value = spList[0] || "";
  const ages = chosen.map(a => Number(ageMonths(a.birth_date))).filter(n => Number.isFinite(n) && n >= 0);
  $("t-age").value = formatSelectedAnimalsAge(ages);
  if(typeof tDiagGroupOverride !== "undefined") tDiagGroupOverride = "";
  if(chosen.length > 1 && $("t-diag") && window.vetDiagnosesUdder){
    $("t-diag").value = window.vetDiagnosesUdder.stripUdderQuartersFromDiagnosis($("t-diag").value);
  }
  renderTreatMedRows();
  if(typeof syncIntramammaryDosesFromUdder === "function") syncIntramammaryDosesFromUdder();
}

function formatSelectedAnimalsAge(ages){
  const valid = (Array.isArray(ages) ? ages : []).filter(n => Number.isFinite(n) && n >= 0);
  if(!valid.length) return "";
  const minA = Math.min(...valid), maxA = Math.max(...valid);
  if(valid.length > 1 && minA >= 24) return "virš 2 metų";
  return minA === maxA ? `${minA} mėn.` : `${minA}–${maxA} mėn.`;
}
window.formatSelectedAnimalsAge = formatSelectedAnimalsAge;

window.selectAnimalForNewTreatment = function(animalKey){
  if(!animalKey) return;
  const aDb = loadA();
  const animal = aDb.animals[animalKey];
  if(!animal) return;
  if($("t-farm") && animal.farm_id && $("t-farm").value !== animal.farm_id){
    $("t-farm").value = animal.farm_id;
  }
  tSelectedAnimals = [animalKey];
  applySelectedAnimalsToForm();
  renderMultiAnimalPicker();
  $("t-diag")?.scrollIntoView?.({ behavior: "smooth", block: "center" });
};

function getFilteredFarmAnimals(farmId){
  const all = getFarmAnimals(farmId);
  const q = norm($("t-multi-animal-filter")?.value).toLowerCase();
  const minRaw = String($("t-multi-age-min")?.value ?? "").trim().replace(",", ".");
  const maxRaw = String($("t-multi-age-max")?.value ?? "").trim().replace(",", ".");
  const minAge = minRaw === "" ? null : Number(minRaw);
  const maxAge = maxRaw === "" ? null : Number(maxRaw);
  const filtered = all.filter(a => {
    const mStr = ageMonths(a.birth_date);
    const mNum = mStr === "" || mStr === null || mStr === undefined ? null : Number(mStr);
    if(minAge !== null && Number.isFinite(minAge)){
      if(mNum === null || !Number.isFinite(mNum) || mNum < minAge) return false;
    }
    if(maxAge !== null && Number.isFinite(maxAge)){
      if(mNum === null || !Number.isFinite(mNum) || mNum > maxAge) return false;
    }
    if(q){
      const hay = `${a.number||""} ${a.name||""} ${a.breed||""} ${a.species||""} ${a.sex||""} ${mStr ? mStr + " mėn." : ""}`.toLowerCase();
      if(!hay.includes(q)) return false;
    }
    return true;
  });
  return { all, filtered };
}

function renderMultiAnimalPicker(){
  const list = $("t-multi-animal-list");
  if(!list) return;
  const farmId = $("t-farm").value;
  const { all, filtered } = getFilteredFarmAnimals(farmId);
  const selectedSet = new Set(tSelectedAnimals);
  list.textContent = "";
  const st = $("t-multi-animal-status");
  if(st) st.textContent = `Pasirinkta: ${tSelectedAnimals.length} gyv. (rodoma: ${filtered.length} iš ${all.length})`;
  if(!filtered.length){
    list.appendChild(el("div", all.length ? "Pagal šį filtrą gyvulių nerasta." : "Šiame ūkyje gyvulių sąrašas tuščias.", "mut"));
    return;
  }
  const MAX_RENDER = 200;
  const slice = filtered.slice(0, MAX_RENDER);
  for(const a of slice){
    const key = a.farm_id + "::" + a.number;
    const lbl = docEl("label");
    lbl.style.cssText = "display:flex;align-items:center;gap:8px;margin:0;padding:4px 6px;border-radius:4px;cursor:pointer;background:#fff;border:1px solid #e2e8f0;";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.style.width = "auto";
    cb.checked = selectedSet.has(key);
    cb.onchange = () => {
      if(cb.checked){ if(!tSelectedAnimals.includes(key)) tSelectedAnimals.push(key); }
      else { tSelectedAnimals = tSelectedAnimals.filter(k => k !== key); }
      if(tSelectedAnimals.length){
        applySelectedAnimalsToForm();
      } else {
        $("t-animal-num").value = "";
        $("t-species-sex").value = "";
        $("t-withhold-species").value = "";
        $("t-age").value = "";
        renderTreatMedRows();
      }
      if(st) st.textContent = `Pasirinkta: ${tSelectedAnimals.length} gyv. (rodoma: ${filtered.length} iš ${all.length})`;
    };
    const m = ageMonths(a.birth_date);
    const shortB = typeof abbreviateBreed === "function" ? abbreviateBreed(a.breed) : a.breed;
    const meta = [a.name, shortB, a.sex, m ? `${m} mėn.` : ""].filter(Boolean).join(" • ");
    const dispNum = typeof shortAnimalNumber === "function" ? shortAnimalNumber(a.number) : (a.number || "");
    const txt = el("span", `${dispNum}${meta ? " — " + meta : ""}`);
    if(a.number) lbl.title = a.number;
    if(a.breed) txt.title = a.breed;
    txt.style.fontSize = ".85rem";
    lbl.appendChild(cb); lbl.appendChild(txt);
    list.appendChild(lbl);
  }
  if(filtered.length > MAX_RENDER){
    list.appendChild(el("div", `Rodoma pirmi ${MAX_RENDER} iš ${filtered.length} — patikslink paiešką arba amžiaus intervalą.`, "mut"));
  }
}
function docEl(tag){ return document.createElement(tag); }

function getTreatmentAnimalContext(){
  const aDb = loadA();
  const estFn = window.vetDosageCalculator?.estimateAnimalWeight;
  if(tSelectedAnimals.length > 0){
    const chosen = tSelectedAnimals.map(k => aDb.animals[k]).filter(Boolean);
    if(chosen.length){
      const savedWeights = chosen
        .map(a => Number(a.cardMeta?.weightKg))
        .filter(w => Number.isFinite(w) && w > 0);
      if(savedWeights.length){
        const avgW = Math.round((savedWeights.reduce((s,v)=>s+v,0) / savedWeights.length) * 10) / 10;
        return {
          count: chosen.length,
          suggestedWeight: {
            weightKg: avgW,
            note: chosen.length === 1
              ? `Svoris iš gyvulio kortelės (${avgW} kg)`
              : `Vidutinis svoris iš gyvulių kortelių (~${avgW} kg)`
          }
        };
      }
      const ages = chosen.map(a => Number(ageMonths(a.birth_date))).filter(n => Number.isFinite(n) && n >= 0);
      const avgAge = ages.length ? ages.reduce((s,v)=>s+v,0) / ages.length : null;
      const breed = chosen.map(a => a.breed).find(Boolean) || "";
      const sex = chosen.length === 1 ? (chosen[0].sex || "") : "";
      const species = chosen[0].species || norm($("t-withhold-species").value);
      return {
        count: chosen.length,
        suggestedWeight: estFn && avgAge !== null ? estFn({ species, breed, sex, ageMonths: avgAge }) : null
      };
    }
  }
  const ageText = norm($("t-age").value);
  const ageMatch = ageText.match(/(\d+(?:[.,]\d+)?)/);
  let manualAge = ageMatch ? Number(ageMatch[1].replace(",", ".")) : null;
  if(manualAge !== null && !/mėn|men/i.test(ageText) && /\b(met\w*|m\.)/i.test(ageText)){
    manualAge = manualAge * 12;
  }
  return {
    count: 1,
    suggestedWeight: estFn && manualAge !== null ? estFn({ species: norm($("t-withhold-species").value), ageMonths: manualAge }) : null
  };
}

function syncTreatForm(){
  renderMultiAnimalPicker();
  renderTreatMedRows();
}

if($("t-multi-animal-filter")){
  $("t-multi-animal-filter").oninput = renderMultiAnimalPicker;
  if($("t-multi-age-min")) $("t-multi-age-min").oninput = renderMultiAnimalPicker;
  if($("t-multi-age-max")) $("t-multi-age-max").oninput = renderMultiAnimalPicker;
  $("t-multi-select-vis").onclick = () => {
    const { filtered } = getFilteredFarmAnimals($("t-farm").value);
    for(const a of filtered){
      const key = a.farm_id + "::" + a.number;
      if(!tSelectedAnimals.includes(key)) tSelectedAnimals.push(key);
    }
    renderMultiAnimalPicker();
    applySelectedAnimalsToForm();
  };
  $("t-multi-clear").onclick = () => {
    tSelectedAnimals = [];
    $("t-multi-animal-filter").value = "";
    if($("t-multi-age-min")) $("t-multi-age-min").value = "";
    if($("t-multi-age-max")) $("t-multi-age-max").value = "";
    $("t-animal-num").value = "";
    $("t-species-sex").value = "";
    $("t-withhold-species").value = "";
    $("t-age").value = "";
    renderMultiAnimalPicker();
    renderTreatMedRows();
  };
}

$("t-farm").onchange = () => {
  tSelectedAnimals = [];
  if($("t-multi-animal-filter")) $("t-multi-animal-filter").value = "";
  if($("t-multi-age-min")) $("t-multi-age-min").value = "";
  if($("t-multi-age-max")) $("t-multi-age-max").value = "";
  $("t-animal-num").value = "";
  $("t-species-sex").value = "";
  $("t-withhold-species").value = "";
  $("t-age").value = "";
  syncTreatForm();
};

function resetTreatmentRuleDraft(row,batch,species){
  const card=batch&&loadM().catalog[batch.med_key];
  const rules=matchingWithdrawalRules(card,species,row.route);
  row.withdrawalRulesDraft=rules.map(rule=>({...rule,duration:rule.duration===null?"":String(rule.duration)}));
  row.withdrawalRuleContext=[batch&&batch.med_key||"",normalizeWithdrawalMatch(species),normalizeWithdrawalMatch(row.route)].join("|");
  row.withdrawalCardSignature=JSON.stringify(rules);
}

const CASCADE_EURLEX_URL = "https://eur-lex.europa.eu/legal-content/LT/TXT/?uri=CELEX:32019R0006";
const CASCADE_REASONS = [
  "Pratęstas gydymo kursas",
  "Didesnė dozė / kitas būdas",
  "Kita rūšis / indikacija (nėra registruoto vaisto)"
];

function classifyCascadeProduction(productionText){
  const s = String(productionText || "").toLowerCase();
  if(/pien|milk/.test(s)) return "milk";
  if(/m[ėe]s|meat|skerd|subprod/.test(s)) return "meat";
  if(/kiau[šs]|egg/.test(s)) return "eggs";
  return "other";
}

function computeCascadeMinimumForProduction(allCardRules, prodType){
  const list = Array.isArray(allCardRules) ? allCardRules : [];
  let maxHours = null;
  for(const r of list){
    if(!r || r.registryStatus === "prohibited" || r.prohibited === true) continue;
    if(classifyCascadeProduction(r.production) !== prodType) continue;
    if(r.duration === null || r.duration === undefined || String(r.duration).trim() === "") continue;
    const d = Number(String(r.duration).replace(",", "."));
    if(!Number.isFinite(d) || d < 0) continue;
    const hrs = r.unit === "hours" ? d : d * 24;
    if(maxHours === null || hrs > maxHours) maxHours = hrs;
  }
  if(maxHours === null){
    if(prodType === "milk") return { days: 7, hours: 168, ruleType: "no_spc_default", baseDays: null };
    if(prodType === "meat") return { days: 28, hours: 672, ruleType: "no_spc_default", baseDays: null };
    if(prodType === "eggs") return { days: 10, hours: 240, ruleType: "no_spc_default", baseDays: null };
    return { days: null, hours: null, ruleType: "unknown", baseDays: null };
  }
  if(maxHours === 0){
    return { days: 1, hours: 24, ruleType: "zero_to_one", baseDays: 0 };
  }
  // Regl. (ES) 2019/6 115 str. 1 d. (× 1,5) ir 2 d. (apvalinimas į viršų iki sveiko dienų skaičiaus)
  const days = Math.ceil((maxHours / 24) * 1.5 - 1e-9);
  return {
    days,
    hours: days * 24,
    ruleType: "x15",
    baseDays: Math.round((maxHours / 24) * 100) / 100
  };
}

function applyCascadeToRowDraft(row, card, species, mode = "x15"){
  if(!row) return;
  row.cascadeMode = mode === "min728" ? "min728" : "x15";
  const allCardRules = Array.isArray(card?.withdrawalRules) ? card.withdrawalRules : [];
  if(!Array.isArray(row.withdrawalRulesDraft)) row.withdrawalRulesDraft = [];
  const rules = row.withdrawalRulesDraft;

  // Jei kortelėje šiai rūšiai/būdui taisyklių išvis nėra – sukuriame bazines Mėsos (+ Pieno melžiamiems) eilutes
  if(!rules.length && species && norm(row.route)){
    rules.push({ id:"", species, route:norm(row.route), production:"Mėsa", duration:"", unit:"days", source:"manual", sourceReference:"Regl. (ES) 2019/6 115 str." });
    const spLow = String(norm($("t-species-sex")?.value) || species).toLowerCase();
    if(/(?:karv|o[žz]k|av[iy]|ėriaved|galvij)/.test(spLow) && !/(?:buli|ver[šs]|tely[čc]|kastrat)/.test(spLow)){
      rules.push({ id:"", species, route:norm(row.route), production:"Pienas", duration:"", unit:"days", source:"manual", sourceReference:"Regl. (ES) 2019/6 115 str." });
    }
  }

  for(const rule of rules){
    if(rule.registryStatus === "prohibited") continue; // DRAUDŽIAMA niekada neatrakinama tyliai!
    const pType = classifyCascadeProduction(rule.production);
    const minInfo = computeCascadeMinimumForProduction(allCardRules, pType);
    let targetDays = minInfo.days;
    if(mode === "min728"){
      if(pType === "milk") targetDays = Math.max(7, minInfo.days || 7);
      else if(pType === "meat") targetDays = Math.max(28, minInfo.days || 28);
      else if(pType === "eggs") targetDays = Math.max(10, minInfo.days || 10);
    }
    if(targetDays !== null && targetDays !== undefined){
      rule.duration = String(targetDays);
      rule.unit = "days";
      rule.cascadeApplied = true;
    }
  }
}

function renderTreatmentWithdrawalRules(box,row,batch,species,index){
  box.textContent="";
  if(!batch){box.appendChild(el("p","Pasirink vaistą, kad patikrintum jo preparato kortelę.","mut"));return;}
  const context=[batch.med_key||"",normalizeWithdrawalMatch(species),normalizeWithdrawalMatch(row.route)].join("|");
  if(row.withdrawalRuleContext!==context||!Array.isArray(row.withdrawalRulesDraft)) resetTreatmentRuleDraft(row,batch,species);
  const card=loadM().catalog[batch.med_key];
  const allCardRules=Array.isArray(card?.withdrawalRules)?card.withdrawalRules:[];
  const speciesKey=normalizeWithdrawalSpecies(species);
  const rulesForSpecies=speciesKey?allCardRules.filter(r=>normalizeWithdrawalSpecies(r.species)===speciesKey):[];
  const rules=row.withdrawalRulesDraft;
  const cascadeOn = Boolean(row.cascadeEnabled);

  // Kaskados jungiklis (kol nepažymėta – tik viena tvarkinga eilutė, nieko neapkrauna)
  const cascHeader = el("div");
  cascHeader.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:2px 0 6px;";
  const cascLabel = el("label");
  cascLabel.style.cssText = "display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-size:.83rem;font-weight:600;color:#92400e;";
  const cascChk = el("input");
  cascChk.type = "checkbox";
  cascChk.checked = cascadeOn;
  cascChk.onchange = () => {
    row.cascadeEnabled = cascChk.checked;
    if(cascChk.checked){
      if(!row.cascadeReason) row.cascadeReason = CASCADE_REASONS[0];
      applyCascadeToRowDraft(row, card, species, row.cascadeMode || "x15");
    } else {
      row.withdrawalRulesDraft = null;
      resetTreatmentRuleDraft(row, batch, species);
    }
    renderTreatmentWithdrawalRules(box, row, batch, species, index);
  };
  cascLabel.appendChild(cascChk);
  cascLabel.appendChild(document.createTextNode("Kaskada / ne pagal lapelį (ES 2019/6)"));
  cascHeader.appendChild(cascLabel);

  const docLink = el("a", "📄 Regl. (ES) 2019/6");
  docLink.href = CASCADE_EURLEX_URL;
  docLink.target = "_blank";
  docLink.rel = "noopener noreferrer";
  docLink.style.cssText = "font-size:.78rem;color:#0369a1;text-decoration:underline;";
  docLink.title = "Atidaryti oficialų Europos Sąjungos reglamentą (ES) 2019/6 (113 ir 115 str.) EUR-Lex portale";
  cascHeader.appendChild(docLink);
  box.appendChild(cascHeader);

  if(cascadeOn){
    const cascBox = el("div");
    cascBox.style.cssText = "background:#fefce8;border:1px solid #f59e0b;border-radius:6px;padding:7px 9px;margin:0 0 8px;font-size:.81rem;";
    const topRow = el("div");
    topRow.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;align-items:center;";
    const reasonSel = el("select");
    reasonSel.style.cssText = "font-size:.8rem;padding:3px 6px;max-width:260px;";
    CASCADE_REASONS.forEach(txt => {
      const opt = el("option", txt); opt.value = txt;
      reasonSel.appendChild(opt);
    });
    reasonSel.value = CASCADE_REASONS.includes(row.cascadeReason) ? row.cascadeReason : CASCADE_REASONS[0];
    row.cascadeReason = reasonSel.value;
    reasonSel.onchange = () => { row.cascadeReason = reasonSel.value; };
    topRow.appendChild(reasonSel);

    const btn15 = el("button", "× 1,5 (ES 115 str.)", row.cascadeMode !== "min728" ? "" : "sec");
    btn15.type = "button"; btn15.style.cssText = "padding:3px 8px;font-size:.78rem;";
    btn15.onclick = () => { applyCascadeToRowDraft(row, card, species, "x15"); renderTreatmentWithdrawalRules(box, row, batch, species, index); };
    topRow.appendChild(btn15);

    const btn728 = el("button", "Min. 7 d. pienui / 28 d. mėsai", row.cascadeMode === "min728" ? "" : "sec");
    btn728.type = "button"; btn728.style.cssText = "padding:3px 8px;font-size:.78rem;";
    btn728.onclick = () => { applyCascadeToRowDraft(row, card, species, "min728"); renderTreatmentWithdrawalRules(box, row, batch, species, index); };
    topRow.appendChild(btn728);
    cascBox.appendChild(topRow);

    const noteLine = el("div", "Šio gydymo išlaukos atrakintos (pačios preparato kortelės nekeičia). Patikrinkite, ar veiklioji medžiaga leidžiama maistiniams gyvūnams (Regl. (EB) Nr. 470/2009). Į 12 skiltį bus automatiškai įrašyta kaskados žyma.");
    noteLine.style.cssText = "color:#78350f;margin-top:5px;font-size:.77rem;line-height:1.35;";
    cascBox.appendChild(noteLine);
    box.appendChild(cascBox);
  }

  const addMissingWarn=(text,isRed=false)=>{
    const w=el("div",text);
    w.style.cssText=isRed
      ?"background:#fef2f2;border:1px solid #ef4444;color:#b91c1c;border-radius:5px;padding:6px 8px;font-size:.82rem;font-weight:600;margin:4px 0 6px;"
      :"background:#fefce8;border:1px solid #f59e0b;color:#92400e;border-radius:5px;padding:6px 8px;font-size:.82rem;font-weight:600;margin:4px 0 6px;";
    box.appendChild(w);
  };
  if(!cascadeOn){
    if(speciesKey&&allCardRules.length&&!rulesForSpecies.length){
      const otherSp=[...new Set(allCardRules.map(r=>norm(r.species)).filter(Boolean))];
      addMissingWarn(`Dėmesio: šiai gyvūno rūšiai („${species}“) preparato kortelėje išlaukų nėra — neaišku, ar vaistas skirtas šiam gyvuliui!${otherSp.length?" Kortelėje nurodytos kitos rūšys: "+otherSp.join(", ")+".":""} Patikrink preparato aprašą.`,true);
    } else if(!allCardRules.length){
      addMissingWarn("Dėmesio: preparato kortelėje išlaukos nenurodytos — neaišku, ar vaistas skirtas šiam gyvuliui ir kokia jo išlauka. Patikrink preparato aprašą (išlauka nebus laikoma nuline).");
    } else if(!species||!row.route){
      box.appendChild(el("p","Nurodyk gyvūno rūšį ir vaisto naudojimo būdą. Jei kortelėje tokios išlaukos nėra, reikšmė liks nežinoma.","mut"));
    } else if(!rules.length){
      const otherRoutes=[...new Set(rulesForSpecies.map(r=>norm(r.route)).filter(Boolean))];
      addMissingWarn(`Dėmesio: šiam naudojimo būdui („${row.route}“) išlauka nenurodyta — neaišku, ar vaistas skirtas naudoti šiuo būdu.${otherRoutes.length?" Kortelėje šiai rūšiai nurodyti būdai: "+otherRoutes.join(", ")+".":""} Patikrink preparato aprašą.`);
    }
  }

  const cascadeMinWarnBox = el("div");
  const updateCascadeMinWarnings = () => {
    cascadeMinWarnBox.textContent = "";
    if(!cascadeOn) return;
    for(const rule of rules){
      if(rule.registryStatus === "prohibited") continue;
      const pType = classifyCascadeProduction(rule.production);
      const minInfo = computeCascadeMinimumForProduction(allCardRules, pType);
      if(!minInfo.hours) continue;
      const dStr = String(rule.duration ?? "").trim();
      if(dStr === "") continue;
      const dNum = Number(dStr.replace(",", "."));
      if(!Number.isFinite(dNum)) continue;
      const curHours = rule.unit === "hours" ? dNum : dNum * 24;
      if(curHours + 1e-9 < minInfo.hours){
        const w = el("div", `Įspėjimas (ES 2019/6 115 str.): „${rule.production || "Produkcija"}“ išlauka (${dNum} ${rule.unit === "hours" ? "val." : "par."}) trumpesnė nei teisinis kaskados minimumas (${minInfo.days} par.).`);
        w.style.cssText = "background:#fef2f2;border:1px solid #ef4444;color:#b91c1c;border-radius:5px;padding:5px 8px;font-size:.8rem;font-weight:600;margin:4px 0;";
        cascadeMinWarnBox.appendChild(w);
      }
    }
  };

  rules.forEach((rule,ruleIndex)=>{
    const registry=rule.source==="registry";
    const prohibited=rule.registryStatus==="prohibited";
    const unconfirmedCond=Boolean(rule.needsConfirmation&&!rule.conditionConfirmed);
    const lockedByRegistry = registry && !cascadeOn;
    const line=el("div"); line.className="withdrawal-condition";
    const productionLabel=el("label"); productionLabel.appendChild(el("span","Produkcija"));
    const production=el("input"); production.value=rule.production||""; production.placeholder="pvz. pienas, mėsa";
    production.disabled=lockedByRegistry||prohibited; production.oninput=()=>{rule.production=production.value; updateCascadeMinWarnings();};
    productionLabel.appendChild(production); line.appendChild(productionLabel);
    const durationLabel=el("label"); durationLabel.appendChild(el("span","Išlauka (tuščia = nežinoma)"));
    const duration=el("input"); duration.type="number"; duration.min="0"; duration.step="0.01";
    duration.placeholder=prohibited?"DRAUDŽIAMA":"nežinoma";
    duration.value=prohibited?"":(rule.duration??""); duration.disabled=lockedByRegistry||prohibited;
    duration.oninput=()=>{rule.duration=duration.value; updateCascadeMinWarnings();};
    durationLabel.appendChild(duration); line.appendChild(durationLabel);
    const unitLabel=el("label"); unitLabel.appendChild(el("span","Vienetas"));
    const unit=el("select"); unit.disabled=lockedByRegistry||prohibited;
    [["hours","valandos"],["days","paros"]].forEach(([value,label])=>{const option=el("option",label);option.value=value;unit.appendChild(option);});
    unit.value=rule.unit==="hours"?"hours":"days";
    unit.onchange=()=>{rule.unit=unit.value; updateCascadeMinWarnings();};
    unitLabel.appendChild(unit); line.appendChild(unitLabel);
    const srcText = cascadeOn && !prohibited
      ? "Kaskada (tik šiam gydymui)"
      : (registry?("Iš registro (tik skaityti)"+(rule.registryNote?" • "+rule.registryNote:"")):"Preparato kortelė");
    line.appendChild(el("span",srcText,"mut"));
    if(!lockedByRegistry&&!prohibited&&!rule.id){
      const remove=el("button","Pašalinti","danger");remove.type="button";remove.style.padding="5px 9px";
      remove.onclick=()=>{rules.splice(ruleIndex,1);renderTreatmentWithdrawalRules(box,row,batch,species,index);};
      line.appendChild(remove);
    }
    box.appendChild(line);
    if(prohibited){
      const warn=el("div","DRAUDŽIAMA maistiniams gyvūnams (ne 0!) – šiai produkcijai šio vaisto naudoti negalima"+(rule.registryNote?": "+rule.registryNote:""));
      warn.style.cssText="color:#b91c1c;font-weight:600;font-size:.82rem;margin:-2px 0 6px;";
      box.appendChild(warn);
    } else if(unconfirmedCond){
      const warn=el("div","Nepatvirtinta sąlyga – išlauka netaikoma, kol nepatvirtinta preparato kortelėje"+(rule.condition?": "+rule.condition:""));
      warn.style.cssText="color:#92400e;font-weight:600;font-size:.82rem;margin:-2px 0 6px;";
      box.appendChild(warn);
    } else if(rule.condition&&rule.conditionConfirmed){
      const ok=el("div","Sąlyga patikrinta: "+rule.condition,"mut");
      ok.style.cssText="color:#1b6e32;font-size:.8rem;margin:-2px 0 6px;";
      box.appendChild(ok);
    }
  });

  updateCascadeMinWarnings();
  box.appendChild(cascadeMinWarnBox);

  if(needsCowMilkWithdrawalWarning(norm($("t-species-sex")?.value), rules)){
    const cowWarn=el("div","Dėmesio (pieniniam gyvūnui): šiam vaistui nenurodyta išlauka pienui — patikrink, ar jis nėra skirtas tik prieauglui arba draudžiamas melžiamiems gyvūnams.");
    cowWarn.style.cssText="background:#fefce8;border:1px solid #f59e0b;color:#92400e;border-radius:5px;padding:6px 8px;font-size:.82rem;font-weight:600;margin:6px 0 2px;";
    box.appendChild(cowWarn);
  }

  const add=el("button","+ Pridėti produkcijos išlauką","sec");add.type="button";add.style.marginTop="6px";
  const attachedRec=loadM().catalog[batch.med_key]?.preparationDescription?.record;
  add.disabled=!species||!row.route||(!cascadeOn&&!!(attachedRec&&!attachedRec.openData));
  add.onclick=()=>{
    rules.push({id:"",species,route:row.route,production:"",duration:"",unit:"days",source:"manual",sourceReference:cascadeOn?"Regl. (ES) 2019/6 115 str.":""});
    renderTreatmentWithdrawalRules(box,row,batch,species,index);
  };
  box.appendChild(add);
}

function needsCowMilkWithdrawalWarning(speciesSexText, rules){
  const s = String(speciesSexText || "").toLowerCase();
  if(!/(?:karv|o[žz]k|av[iy]|ėriaved|kumel)/i.test(s)) return false;
  if(/(?:buli|ver[šs]|tely[čc]|o[žz]y|o[žz]iuk|avin|ėriuk|er[žz]il|kumeliuk|kastrat)/i.test(s) && !/karv|ėriaved|kumel(?:ė|e)\b/i.test(s)) return false;
  if(!Array.isArray(rules) || !rules.length) return false;
  return !rules.some(r => /pien|milk/i.test(String(r?.production || "")));
}

function calcTreatmentDosesCount(courseDays, intervalHours, courseMode = "days"){
  const d = Number(String(courseDays ?? "").replace(",", "."));
  const h = Number(String(intervalHours ?? "").replace(",", "."));
  if(courseMode === "doses"){
    return Number.isFinite(d) && d > 1 ? Math.max(1, Math.round(d)) : 1;
  }
  if(Number.isFinite(d) && d > 1 && Number.isFinite(h) && h > 0){
    return Math.max(1, Math.ceil((d * 24) / h - 1e-9));
  }
  return 1;
}

function parseSingleDoseFromText(doseText){
  const s = String(doseText || "").trim();
  if(!s || /\bkg\b|kūno\s+svori/i.test(s)) return null;
  const m = s.match(/^\s*(\d+(?:[.,]\d+)?)/);
  if(!m) return null;
  const n = Number(m[1].replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatSingleDoseText(perAnimalSingle, unit, animalCount, dosesCount = 2){
  const u = String(unit || "ml").trim() || "ml";
  const freqWord = dosesCount <= 1 ? "vieną kartą" : "per kartą";
  return animalCount > 1
    ? `${perAnimalSingle} ${u}/gyv. ${freqWord} (${animalCount} gyv.)`
    : `${perAnimalSingle} ${u} ${freqWord}`;
}

function syncTreatmentDoseAndQty(row, changedField, animalCount, unit){
  if(!row) return false;
  const count = Number.isInteger(animalCount) && animalCount >= 1 ? animalCount : 1;
  const dVal = Number(String(row.courseDays ?? "").replace(",", "."));
  const isSingleCourse = String(row.courseDays ?? "").trim() === "" || (Number.isFinite(dVal) && dVal <= 1);
  if(changedField === "course" && isSingleCourse){
    row.intervalHours = "";
  }
  const doses = calcTreatmentDosesCount(row.courseDays, row.intervalHours, row.courseMode);
  if(changedField === "qty"){
    const q = Number(String(row.qty ?? "").replace(",", "."));
    if(!Number.isFinite(q) || q <= 0) return false;
    const perSingle = Math.round((q / (doses * count)) * 100) / 100;
    if(!(perSingle > 0)) return false;
    row.dose = formatSingleDoseText(perSingle, unit, count, doses);
    return true;
  }
  if(changedField === "dose" || changedField === "course"){
    const perSingle = parseSingleDoseFromText(row.dose);
    if(!(perSingle > 0)) return false;
    const total = Math.round(perSingle * doses * count * 1000) / 1000;
    if(!(total > 0)) return false;
    row.qty = String(total);
    if(changedField === "course"){
      row.dose = formatSingleDoseText(perSingle, unit, count, doses);
    }
    return true;
  }
  return false;
}

function renderTreatMedRows(){
  const box = $("t-meds-list"); box.textContent = "";
  wirePrivateCostToggle("t-cost-toggle",renderTreatMedRows);
  const costSummary=$("t-private-cost");
  const refreshCost=()=>{
    if(!costSummary)return;costSummary.textContent="";
    if(!privateCostsVisible)return;
    const val=privateTreatmentCost(loadM(),tMedRows);
    if(val.selected)costSummary.textContent="Preliminari vaistų savikaina be PVM: "+(val.unknown?"žinoma dalis "+privateCostFmt(val.total)+" (ne visos kainos / kiekiai žinomi)":privateCostFmt(val.total));
  };
  refreshCost();
  if(typeof updateTreatmentConditionAuto === "function") updateTreatmentConditionAuto();
  const farmId = $("t-farm").value;
  const species = norm($("t-withhold-species").value);
  const farms = loadA().farms;
  const batches = availableBatchesForFarm(farmId);

  if(!tMedRows.length){
    box.appendChild(el("p", "Kol kas vaistų nepridėta. Paspausk „+ Pridėti vaistą“, jei gydyme sunaudojai vaistų iš likučių.", "mut"));
    return;
  }

  const mDb = loadM(), nPending = loadN().pending, ov = window.vetOpenedVials, evalMs = currentTreatmentEvalTimeMs();
  const defaultOpenedLocal = isoToLocalDateTime(localDateTimeToIso($("t-date")?.value, $("t-dose-time")?.value) || new Date().toISOString());

  tMedRows.forEach((row, idx) => {
    const wrap = el("div", null, "med-line");
    wrap.dataset.medRowIndex = String(idx);
    let updateVialPreview = () => {};

    const l1 = el("label"); l1.appendChild(el("span", "Vaistas ir partija (iš ūkio arba Mano sandėlio)"));
    const s = el("select");
    s.dataset.medRowIndex = String(idx);
    s.dataset.medField = "batchId";
    s.appendChild(el("option", "— pasirink vaistą —")).value = "";
    for(const b of batches){
      const reserved = pendingNarcQty(b.id, nPending);
      const bCard = mDb.catalog[b.med_key];
      const freeUsable = ov ? ov.usableAvailableQty(b, bCard, nPending, evalMs) : availableQty(b, nPending);
      const physTxt = ov
        ? ov.formatBatchStockCell(b, bCard, evalMs)
        : (typeof fmtStockWithPacks === "function" ? fmtStockWithPacks(b.qty_left, b.unit, b.pack_size, b.pack_unit) : `${fmtQ(b.qty_left)} ${b.unit}`);
      const stockText = b.kind === "narkotinis"
        ? `fizinis: ${physTxt}, rezervuota: ${fmtQ(reserved)}, laisva naudoti: ${fmtQ(freeUsable)} ${b.unit}`
        : `tinkama: ${fmtQ(freeUsable)} ${b.unit} (${physTxt})`;
      const o = el("option", `${b.name} [ser. ${b.serial||"–"}, gal. ${b.expiry||"–"}] — ${stockText} (${ownerLabel(b.owner,farms)})`);
      o.value = b.id;
      s.appendChild(o);
    }
    if(row.batchId && ![...s.options].some(o=>o.value===row.batchId)){const o=el("option","Anksčiau pasirinkta partija nebetinkama — pasirink iš naujo");o.value=row.batchId;s.appendChild(o);}
    s.value = row.batchId || "";
    s.onchange = () => { row.batchId = s.value; row.route=""; row.dose=""; row.courseDays=""; row.intervalHours=""; row._dosingAppliedCtx=""; row._manualDoseOverride=false; row.vialChoice="auto"; row.vialOpenedAt=""; row.withdrawalRulesDraft=null; renderTreatMedRows(); if(typeof syncIntramammaryDosesFromUdder==="function") syncIntramammaryDosesFromUdder(); };
    l1.appendChild(s); wrap.appendChild(l1);

    const l2 = el("label"); l2.appendChild(el("span", "Sunaudotas kiekis"));
    const qWrap = el("div"); qWrap.className = "row"; qWrap.style.cssText = "gap:4px;align-items:center;";
    const iq = el("input"); iq.type = "number"; iq.step = "0.001"; iq.min = "0"; iq.placeholder = "pvz. 15"; iq.value = row.qty || "";
    iq.dataset.medRowIndex = String(idx);
    iq.dataset.medField = "qty";
    iq.style.flex = "1";
    let syncFromQty = () => {};
    iq.oninput = () => { row.qty = iq.value; row._manualDoseOverride = true; syncFromQty(); updateVialPreview(); refreshCost(); };
    qWrap.appendChild(iq);
    const calcBox = el("div"); calcBox.style.gridColumn = "1 / -1";
    if(window.vetDosageCalculator && row.batchId){
      const calcBtn = el("button", "Skaičiuoklė", "sec"); calcBtn.type = "button";
      calcBtn.style.cssText = "padding:4px 8px;font-size:.82rem;white-space:nowrap;";
      calcBtn.onclick = () => {
        row._calcOpen = !row._calcOpen;
        renderTreatMedRows();
      };
      qWrap.appendChild(calcBtn);
    }
    l2.appendChild(qWrap); wrap.appendChild(l2);

    const medBatch = row.batchId ? mDb.batches[row.batchId] || null : null;
    const medCard = medBatch ? mDb.catalog[medBatch.med_key] || null : null;
    const spMatch = typeof normalizeWithdrawalSpecies === "function" ? normalizeWithdrawalSpecies : normalizeWithdrawalMatch;
    const calcApi = window.vetDosageCalculator || null;
    const matchingDosing = medCard && calcApi?.getMatchingDosingRules
      ? calcApi.getMatchingDosingRules(medCard, species, row.route)
      : [];
    const withdrawalRoutes = medCard
      ? (medCard.withdrawalRules||[]).filter(rule=>spMatch(rule.species)===spMatch(species)).map(rule=>norm(rule.route)).filter(Boolean)
      : [];
    const dosingRoutes = matchingDosing.map(r=>norm(r.route)).filter(Boolean);
    const routes = [...new Set([...withdrawalRoutes, ...dosingRoutes])];

    const applyDosingRuleToRow = (r, opts = {}) => {
      if(!r) return;
      row._appliedDosingRule = r;
      if(norm(r.route) && norm(row.route) !== norm(r.route)){
        row.route = norm(r.route);
        row.withdrawalRulesDraft = null;
      }
      const cRange = calcApi?.parseCourseRange ? calcApi.parseCourseRange(r) : { min: null, max: null, defaultCount: null, mode: "days" };
      const spec = calcApi?.parseCourseSpec ? calcApi.parseCourseSpec(r.duration_days) : { count: null, mode: "days" };
      const targetCourse = opts.courseCount !== undefined && opts.courseCount !== null
        ? Number(opts.courseCount)
        : (cRange.defaultCount ?? spec.count);
      const courseMode = cRange.mode || spec.mode || "days";
      const dIv = calcApi?.parseFrequencyHours ? calcApi.parseFrequencyHours(r.frequency) : null;
      const isMulti = Boolean(targetCourse && targetCourse > 1);
      row.courseMode = isMulti ? courseMode : "days";
      row.courseDays = isMulti ? String(targetCourse) : "";
      row.intervalHours = isMulti && dIv ? String(dIv) : (isMulti && courseMode === "days" ? "24" : "");
      row._autoCalcNote = "";

      const hasProhib = medCard && matchingWithdrawalRules(medCard, species, row.route).some(w => w.registryStatus === "prohibited");
      if(!hasProhib && calcApi?.calculateDosage && calcApi?.inferDoseUnit && calcApi?.inferPerAnimalDose){
        const infUnit = calcApi.inferDoseUnit(r, medBatch?.unit);
        const dRange = calcApi.parseDoseRange ? calcApi.parseDoseRange(r, infUnit) : { min: null, max: null, avg: null, defaultDose: calcApi.inferPerAnimalDose(r, infUnit) };
        const pickedDose = opts.dosePick === "min" ? (dRange.min ?? dRange.defaultDose)
          : opts.dosePick === "max" ? (dRange.max ?? dRange.defaultDose)
          : (dRange.defaultDose ?? calcApi.inferPerAnimalDose(r, infUnit));
        const ctx = getTreatmentAnimalContext();
        const strength = r.strength_mg_per_ml || calcApi.parseStrengthMgPerMl?.(medCard);
        const baseParams = {
          weightKg: ctx.suggestedWeight?.weightKg,
          animalCount: ctx.count,
          dosePerKg: pickedDose,
          doseUnit: infUnit,
          strengthMgPerMl: strength,
          courseDays: isMulti ? targetCourse : "",
          courseMode: row.courseMode,
          intervalHours: row.intervalHours
        };
        const rawCalc = pickedDose ? calcApi.calculateDosage(baseParams) : null;
        const calc = rawCalc && rawCalc.perAnimalSingleDose >= 1
          ? calcApi.calculateDosage({ ...baseParams, roundStep: 1 })
          : rawCalc;
        if(calc && calc.groupCourseTotal > 0){
          row.qty = String(calc.groupCourseTotal);
          row.dose = formatSingleDoseText(calc.perAnimalSingleDose, calc.outputUnit, calc.animalCount, calc.dosesPerAnimal);
          const pickLbl = opts.dosePick === "min" ? "min. dozė" : opts.dosePick === "max" ? "maks. dozė" : (dRange.min && dRange.max && dRange.min !== dRange.max ? "vid. dozė" : "");
          row._autoCalcNote = [calc.weightKg ? `pagal ~${calc.weightKg} kg` : "pagal kortelę", pickLbl].filter(Boolean).join(", ");
          return;
        }
      }
      const dText = norm(r.dose_text) || (r.dose_per_kg ? `${r.dose_per_kg} ${r.dose_unit || "ml/kg"}` : "");
      if(dText) row.dose = dText;
    };

    const dosingCtx = medBatch ? [medBatch.med_key, spMatch(species)].join("|") : "";
    if(medBatch && species && row._dosingAppliedCtx !== dosingCtx){
      if(matchingDosing.length === 1 && !norm(row.dose) && !row.courseDays && !row.intervalHours && !norm(row.qty)){
        applyDosingRuleToRow(matchingDosing[0]);
        iq.value = row.qty || "";
      }
      row._dosingAppliedCtx = dosingCtx;
    }

    if(routes.length === 1 && !norm(row.route)){
      row.route = routes[0];
      row.withdrawalRulesDraft = null;
    }
    const routeListId=`t-route-options-${idx}`;
    const routeList=el("datalist"); routeList.id=routeListId;
    routes.forEach(route=>{const option=el("option");option.value=route;routeList.appendChild(option);});
    const l4 = el("label"); l4.appendChild(el("span", "Vaisto naudojimo būdas"));
    const iroute = el("input"); iroute.type="text"; iroute.setAttribute("list",routeListId); iroute.placeholder="pvz. i/m (į raumenis)"; iroute.value=row.route||"";
    iroute.dataset.medRowIndex = String(idx);
    iroute.dataset.medField = "route";
    iroute.oninput = () => { row.route=iroute.value; };
    iroute.onchange = () => { row.route=iroute.value; row.withdrawalRulesDraft=null; renderTreatMedRows(); };
    l4.appendChild(iroute);
    if(routes.length > 1){
      const quick=el("div"); quick.className="row"; quick.style.cssText="gap:4px;margin-top:4px;flex-wrap:wrap;";
      routes.forEach(rName=>{
        const rb=el("button",rName,norm(row.route)===rName?"":"sec"); rb.type="button"; rb.style.cssText="padding:3px 8px;font-size:.8rem;";
        rb.onclick=()=>{ row.route=rName; row.withdrawalRulesDraft=null; renderTreatMedRows(); };
        quick.appendChild(rb);
      });
      l4.appendChild(quick);
    }
    wrap.appendChild(l4); wrap.appendChild(routeList);

    if(medBatch && matchingDosing.length > 0){
      const dBar = el("div");
      dBar.style.cssText = "grid-column:1 / -1;background:#f0fdfa;border:1px solid #99f6e4;border-radius:6px;padding:6px 8px;font-size:.82rem;";
      const dTitle = el("div");
      const db = el("b", `Dozavimo pasiūlymas (${species || "kortelė"}): `);
      db.style.color = "#0f766e";
      dTitle.appendChild(db);
      const activeRule = row._appliedDosingRule || (matchingDosing.length === 1 ? matchingDosing[0] : (matchingDosing.find(r => norm(r.route) === norm(row.route)) || matchingDosing[0]));
      if(matchingDosing.length === 1){
        const r = matchingDosing[0];
        const info = [r.route, r.dose_text || (r.dose_per_kg ? `${r.dose_per_kg} ${r.dose_unit || ""}` : ""), r.frequency, r.duration_days, r.note].filter(Boolean).join(" • ");
        dTitle.appendChild(document.createTextNode(info + (row._autoCalcNote ? ` (${row._autoCalcNote} – patikrink ir prireikus pataisyk)` : "")));
        dBar.appendChild(dTitle);
      } else {
        dTitle.appendChild(document.createTextNode("pasirink tinkamą variantą:"));
        dBar.appendChild(dTitle);
        const btnWrap = el("div");
        btnWrap.style.cssText = "display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;";
        matchingDosing.forEach((r) => {
          const lbl = [r.route, r.indication, r.dose_text || (r.dose_per_kg ? `${r.dose_per_kg} ${r.dose_unit || ""}` : ""), r.frequency, r.duration_days].filter(Boolean).join(" • ");
          const active = activeRule === r || (norm(row.route) === norm(r.route) && (!norm(r.dose_text) || norm(row.dose) === norm(r.dose_text)));
          const btn = el("button", lbl, active ? "" : "sec");
          btn.type = "button";
          btn.style.cssText = "padding:3px 7px;font-size:.78rem;text-align:left;";
          btn.onclick = () => {
            applyDosingRuleToRow(r);
            renderTreatMedRows();
          };
          btnWrap.appendChild(btn);
        });
        dBar.appendChild(btnWrap);
      }

      // Greitieji Min / Vid. / Maks. mygtukai dozei ir kursui + likučio ir lapelio ribų patikra
      if(activeRule && calcApi?.parseCourseRange && calcApi?.parseDoseRange){
        const infUnit = calcApi.inferDoseUnit(activeRule, medBatch.unit);
        const dRange = calcApi.parseDoseRange(activeRule, infUnit);
        const cRange = calcApi.parseCourseRange(activeRule);
        const ctx = getTreatmentAnimalContext();
        const strength = activeRule.strength_mg_per_ml || calcApi.parseStrengthMgPerMl?.(medCard);
        const curCourseNum = Number(String(row.courseDays ?? "").replace(",", "."));
        const effectiveCourse = Number.isFinite(curCourseNum) && curCourseNum > 1 ? Math.round(curCourseNum) : 1;
        const unitWord = cRange.mode === "doses" ? "kart." : "d.";
        const hasDoseRange = dRange.min !== null && dRange.max !== null && dRange.min !== dRange.max;
        const hasCourseRange = cRange.min !== null && cRange.max !== null && cRange.min !== cRange.max;

        if(hasDoseRange || hasCourseRange){
          const rangeRow = el("div");
          rangeRow.style.cssText = "display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:5px;";
          const calcSingleFor = (dVal) => {
            const c = calcApi.calculateDosage({
              weightKg: ctx.suggestedWeight?.weightKg,
              animalCount: ctx.count,
              dosePerKg: dVal,
              doseUnit: infUnit,
              strengthMgPerMl: strength
            });
            return c ? `${c.perAnimalSingleDose >= 1 ? Math.round(c.perAnimalSingleDose) : c.perAnimalSingleDose} ${c.outputUnit}` : "";
          };
          if(hasDoseRange){
            rangeRow.appendChild(el("span", "Dozė:", "mut"));
            [["min", "Min", dRange.min], ["avg", "Vid.", dRange.avg], ["max", "Maks.", dRange.max]].forEach(([pick, lbl, val]) => {
              const sTxt = calcSingleFor(val);
              const b = el("button", sTxt ? `${lbl} (${sTxt})` : lbl, "sec");
              b.type = "button";
              b.style.cssText = "padding:2px 7px;font-size:.76rem;";
              b.onclick = () => {
                applyDosingRuleToRow(activeRule, { dosePick: pick, courseCount: effectiveCourse > 1 ? effectiveCourse : cRange.defaultCount });
                renderTreatMedRows();
              };
              rangeRow.appendChild(b);
            });
          }
          if(hasCourseRange){
            rangeRow.appendChild(el("span", "Kursas:", "mut"));
            [[cRange.min, `Min (${cRange.min} ${unitWord})`], [cRange.max, `Maks. (${cRange.max} ${unitWord})`]].forEach(([cnt, lbl]) => {
              const isAct = effectiveCourse === cnt;
              const b = el("button", lbl, isAct ? "" : "sec");
              b.type = "button";
              b.style.cssText = "padding:2px 7px;font-size:.76rem;";
              b.onclick = () => {
                applyDosingRuleToRow(activeRule, { courseCount: cnt });
                renderTreatMedRows();
              };
              rangeRow.appendChild(b);
            });
          }
          dBar.appendChild(rangeRow);
        }

        // Likučio patikra pagal kurso ribas (niekada tyliai nemažina!)
        const qtyNum = Number(String(row.qty ?? "").replace(",", "."));
        const dosesNow = calcTreatmentDosesCount(row.courseDays, row.intervalHours, row.courseMode || cRange.mode);
        const singleGroupEst = Number.isFinite(qtyNum) && qtyNum > 0 && dosesNow > 0 ? (qtyNum / dosesNow) : null;
        if(singleGroupEst && cRange.min && calcApi.evaluateCourseStockFit){
          const fit = calcApi.evaluateCourseStockFit({
            stockQty: medBatch.qty,
            singleDoseGroup: singleGroupEst,
            courseRange: cRange,
            currentCount: effectiveCourse,
            courseMode: row.courseMode || cRange.mode,
            intervalHours: row.intervalHours || 24
          });
          if(!fit.fitsCurrent && fit.fitsMin && fit.suggestedCount){
            const sWarn = el("div");
            sWarn.style.cssText = "background:#fefce8;border:1px solid #f59e0b;color:#92400e;border-radius:5px;padding:5px 7px;margin-top:5px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:.8rem;";
            sWarn.appendChild(el("span", `Sandėlyje liko ${fmtQ(medBatch.qty)} ${medBatch.unit} — užtenka ${fit.suggestedCount} ${unitWord} (telpa į lapelio ${cRange.min}–${cRange.max} ${unitWord} ribas).`));
            const fitBtn = el("button", `Pritaikyti ${fit.suggestedCount} ${unitWord}`, "sec");
            fitBtn.type = "button";
            fitBtn.style.cssText = "padding:2px 8px;font-size:.76rem;";
            fitBtn.onclick = () => {
              applyDosingRuleToRow(activeRule, { courseCount: fit.suggestedCount });
              renderTreatMedRows();
            };
            sWarn.appendChild(fitBtn);
            dBar.appendChild(sWarn);
          } else if(!fit.fitsMin && fit.neededForMin){
            const sErr = el("div", `Dėmesio: sandėlyje (${fmtQ(medBatch.qty)} ${medBatch.unit}) nepakanka minimaliam lapelio kursui (${cRange.min} ${unitWord}, reikia ~${fmtQ(fit.neededForMin)} ${medBatch.unit}).`);
            sErr.style.cssText = "background:#fef2f2;border:1px solid #ef4444;color:#b91c1c;border-radius:5px;padding:5px 7px;margin-top:5px;font-size:.8rem;font-weight:600;";
            dBar.appendChild(sErr);
          }
        }

        // Viršijimo perspėjimas → Kaskada (ES 2019/6 113, 115 str.)
        const exceedsCourse = Boolean(cRange.max && effectiveCourse > cRange.max);
        let exceedsDose = false;
        let maxSinglePerAnimal = null;
        if(dRange.max && singleGroupEst && ctx.count >= 1){
          const maxCalc = calcApi.calculateDosage({
            weightKg: ctx.suggestedWeight?.weightKg,
            animalCount: 1,
            dosePerKg: dRange.max,
            doseUnit: infUnit,
            strengthMgPerMl: strength
          });
          if(maxCalc && maxCalc.perAnimalSingleDose > 0){
            maxSinglePerAnimal = maxCalc.perAnimalSingleDose;
            const actualPerAnimal = singleGroupEst / ctx.count;
            if(actualPerAnimal > maxSinglePerAnimal * 1.08) exceedsDose = true;
          }
        }
        if((exceedsCourse || exceedsDose) && !row.cascadeEnabled){
          const reasons = [];
          if(exceedsCourse) reasons.push(`kursas (${effectiveCourse} ${unitWord}) viršija lapelio maks. (${cRange.max} ${unitWord})`);
          if(exceedsDose) reasons.push(`dozė viršija lapelio maks. (~${maxSinglePerAnimal} ${medBatch.unit}/gyv.)`);
          const cWarn = el("div");
          cWarn.style.cssText = "background:#fff7ed;border:1px solid #f97316;color:#9a3412;border-radius:5px;padding:5px 7px;margin-top:5px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:.8rem;font-weight:600;";
          cWarn.appendChild(el("span", `Viršija lapelį: ${reasons.join(" ir ")} — pagal Regl. (ES) 2019/6 113, 115 str. gali reikėti taikyti Kaskadą (×1,5).`));
          const enableBtn = el("button", "Įjungti Kaskadą (×1,5)", "sec");
          enableBtn.type = "button";
          enableBtn.style.cssText = "padding:2px 8px;font-size:.76rem;";
          enableBtn.onclick = () => {
            row.cascadeEnabled = true;
            row.cascadeReason = exceedsCourse ? "Pratęstas gydymo kursas" : "Didesnė dozė / kitas būdas";
            applyCascadeToRowDraft(row, medCard, species, "x15");
            renderTreatMedRows();
          };
          cWarn.appendChild(enableBtn);
          dBar.appendChild(cWarn);
        }
      }

      wrap.appendChild(dBar);
    }

    if(row._calcOpen && medBatch && calcApi){
      const card = medCard || { name: medBatch.name };
      const ctx = getTreatmentAnimalContext();
      calcApi.renderDosageCalculatorPanel(calcBox, {
        card,
        species,
        route: row.route,
        batchUnit: medBatch.unit,
        suggestedWeight: ctx.suggestedWeight,
        defaultAnimalCount: ctx.count,
        onApply: (vals) => {
          row.qty = vals.qty;
          if(vals.dose) row.dose = vals.dose;
          if(vals.route && norm(vals.route) !== norm(row.route)){
            row.route = norm(vals.route);
            row.withdrawalRulesDraft = null;
          }
          row.courseDays = vals.courseDays || "";
          row.courseMode = vals.courseMode || "days";
          row.intervalHours = vals.intervalHours || "";
          row._autoCalcNote = "";
          row._calcOpen = false;
          renderTreatMedRows();
        },
        onClose: () => {
          row._calcOpen = false;
          renderTreatMedRows();
        }
      });
      wrap.appendChild(calcBox);
    }

    const extraDet = document.createElement("details");
    extraDet.dataset.medRowIndex = String(idx);
    extraDet.dataset.medExtra = "1";
    extraDet.style.cssText = "grid-column:1 / -1;border:1px dashed #cbd5e1;border-radius:6px;padding:6px 8px;background:#f8fafc;";
    const extraSum = document.createElement("summary");
    extraSum.style.cssText = "cursor:pointer;font-size:.84rem;color:#475569;";
    const updateExtraSummary = () => {
      const sumParts = [];
      if(norm(row.dose)) sumParts.push(norm(row.dose));
      const dNum = Number(String(row.courseDays ?? "").replace(",", "."));
      if(Number.isFinite(dNum) && dNum > 1){
        sumParts.push(`${row.courseDays} ${row.courseMode === "doses" ? "kartus" : "d."}`);
        if(row.intervalHours) sumParts.push(`kas ${row.intervalHours} val.`);
      }
      if(row.usageType === "testinis") sumParts.push("perduota tęstiniam gydymui (43.9 p.)");
      extraSum.textContent = sumParts.length
        ? `Dozavimas / kursas: ${sumParts.join(" • ")} (spausk koreguoti)`
        : "Papildomi kurso, dozavimo ir tęstinio perdavimo laukai";
    };
    updateExtraSummary();
    extraDet.appendChild(extraSum);

    const extraGrid = el("div");
    extraGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:8px;";
    const l3 = el("label"); l3.appendChild(el("span", "Dozavimas (aprašas)"));
    const idose = el("input"); idose.type = "text"; idose.placeholder = "pvz. 14 vnt. per kartą"; idose.value = row.dose || "";
    idose.dataset.medRowIndex = String(idx);
    idose.dataset.medField = "dose";
    const rowAnimalCount = () => {
      const c = typeof getTreatmentAnimalContext === "function" ? getTreatmentAnimalContext().count : 1;
      return Number.isInteger(c) && c >= 1 ? c : 1;
    };
    const rowUnit = () => (medBatch?.unit || "ml");
    syncFromQty = () => {
      syncTreatmentDoseAndQty(row, "qty", rowAnimalCount(), rowUnit());
      idose.value = row.dose || "";
      updateExtraSummary();
    };
    idose.oninput = () => {
      row.dose = idose.value;
      row._manualDoseOverride = true;
      if(syncTreatmentDoseAndQty(row, "dose", rowAnimalCount(), rowUnit())){
        iq.value = row.qty || "";
        updateVialPreview();
        refreshCost();
      }
      updateExtraSummary();
    };
    l3.appendChild(idose); extraGrid.appendChild(l3);

    const l5 = el("label");
    const l5Sp = el("span", row.courseMode === "doses" ? "Kartai (dozės)" : "Kurso trukmė (paromis)");
    l5.appendChild(l5Sp);
    const cRow = el("div"); cRow.style.cssText = "display:flex;gap:4px;";
    const idays = el("input"); idays.type="number"; idays.min="0"; idays.step="1"; idays.placeholder="0/1 = 1 k.";
    idays.dataset.medRowIndex = String(idx);
    idays.dataset.medField = "courseDays";
    idays.style.flex = "1";
    idays.value=row.courseDays??"";
    const icmode = el("select"); icmode.style.width = "82px";
    [["days","paros"],["doses","kartai"]].forEach(([v,lbl])=>{const o=el("option",lbl);o.value=v;icmode.appendChild(o);});
    icmode.value = row.courseMode === "doses" ? "doses" : "days";
    cRow.appendChild(idays); cRow.appendChild(icmode);
    l5.appendChild(cRow); extraGrid.appendChild(l5);

    const l6 = el("label"); l6.appendChild(el("span", "Tarpas tarp dozių (val.)"));
    const iinterval=el("input"); iinterval.type="number"; iinterval.min="0.01"; iinterval.step="0.01"; iinterval.placeholder="pvz. 24 arba 12";
    iinterval.dataset.medRowIndex = String(idx);
    iinterval.dataset.medField = "intervalHours";
    iinterval.value=row.intervalHours??"";
    const onCourseChange = () => {
      l5Sp.textContent = row.courseMode === "doses" ? "Kartai (dozės)" : "Kurso trukmė (paromis)";
      const duApi = window.vetDiagnosesUdder;
      const isImmUdder = Boolean(duApi && !row._manualDoseOverride && duApi.isUdderDiagnosis($("t-diag")?.value || "") && duApi.isIntramammaryMedicine(medCard, medBatch, row.route));
      if(isImmUdder && typeof syncIntramammaryDosesFromUdder === "function"){
        syncIntramammaryDosesFromUdder();
        return;
      }
      const changed = syncTreatmentDoseAndQty(row, "course", rowAnimalCount(), rowUnit());
      if(row.intervalHours === "") iinterval.value = "";
      if(changed){
        iq.value = row.qty || "";
        idose.value = row.dose || "";
        updateVialPreview();
        refreshCost();
      }
      updateExtraSummary();
    };
    idays.oninput=()=>{ row.courseDays=idays.value; onCourseChange(); };
    icmode.onchange=()=>{ row.courseMode=icmode.value; onCourseChange(); };
    iinterval.oninput=()=>{ row.intervalHours=iinterval.value; onCourseChange(); };
    l6.appendChild(iinterval); extraGrid.appendChild(l6);

    const l7 = el("label"); l7.appendChild(el("span", "Panaudojimo pobūdis (B1-457)"));
    const iusage = el("select");
    iusage.dataset.medRowIndex = String(idx);
    iusage.dataset.medField = "usageType";
    const optUse = el("option", "Sunaudota gydytojo gydymui"); optUse.value = "sunaudota";
    const optHand = el("option", "Perduota laikytojui tęstiniam gydymui (43.9 p.)"); optHand.value = "testinis";
    iusage.appendChild(optUse); iusage.appendChild(optHand);
    iusage.value = row.usageType === "testinis" ? "testinis" : "sunaudota";
    iusage.onchange = () => { row.usageType = iusage.value; updateExtraSummary(); };
    l7.appendChild(iusage); extraGrid.appendChild(l7);

    extraDet.appendChild(extraGrid);
    wrap.appendChild(extraDet);

    if(ov && medBatch){
      const bCard = mDb.catalog[medBatch.med_key];
      const ev = ov.evaluateBatchStock(medBatch, bCard, evalMs);
      if(ev.trackable || ev.openUsableVials.length > 0 || ev.openExpiredVials.length > 0 || ev.openBlockedVials.length > 0){
        const vialBox = el("div");
        vialBox.style.cssText = "grid-column:1 / -1;border:1px solid #cbd5e1;border-radius:6px;padding:7px 9px;background:#f8fafc;font-size:.86rem;";
        const vGrid = el("div");
        vGrid.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;";

        const vSelLbl = el("label");
        vSelLbl.style.cssText = "margin:0;flex:2;min-width:220px;";
        vSelLbl.appendChild(el("span", "Flakonas / pakuotė"));
        const vSel = el("select");
        vSel.style.width = "100%";
        vSel.appendChild(el("option", "Automatiškai (pirmiausia seniausias tinkamas praimtas, po to naujas)")).value = "auto";
        for(const v of ev.openUsableVials){
          const expTxt = v.immediate
            ? "sunaudoti nedelsiant"
            : (v.effectiveExpiresAt ? `iki ${ov.formatVialDateTime(v.effectiveExpiresAt)}` : "be termino ribos");
          const o = el("option", `${v.code} — liko ${fmtQ(v.qty_left)} ${medBatch.unit} (${expTxt})`);
          o.value = v.id;
          vSel.appendChild(o);
        }
        if(ev.unopenedFullPacks >= 1){
          const o = el("option", `Naujas neatidarytas flakonas (${fmtQ(ev.packSize)} ${medBatch.unit})`);
          o.value = "new";
          vSel.appendChild(o);
        }
        const curChoice = row.vialChoice || "auto";
        if(![...vSel.options].some(o=>o.value===curChoice)){
          const invalid=el("option","Anksčiau pasirinktas flakonas nebetinkamas — pasirink iš naujo");
          invalid.value=curChoice; vSel.appendChild(invalid);
        }
        vSel.value=curChoice;
        vSelLbl.appendChild(vSel);
        vGrid.appendChild(vSelLbl);

        const oTimeLbl = el("label");
        oTimeLbl.style.cssText = "margin:0;min-width:190px;";
        oTimeLbl.appendChild(el("span", "Naujo flakono atidarymo laikas"));
        const oTimeInp = el("input");
        oTimeInp.type = "datetime-local";
        oTimeInp.value = row.vialOpenedAt || defaultOpenedLocal;
        oTimeInp.oninput = () => { row.vialOpenedAt = oTimeInp.value; updateVialPreview(); };
        oTimeLbl.appendChild(oTimeInp);
        vGrid.appendChild(oTimeLbl);
        vialBox.appendChild(vGrid);

        if(ev.unavailableQty > 0){
          const expWarn = el("div", `Netinkama ${fmtQ(ev.expiredQty)} ${medBatch.unit}; tikslintina ${fmtQ(ev.blockedQty)} ${medBatch.unit}. Šie likučiai gydymui nesiūlomi.`);
          expWarn.style.cssText = "color:#b91c1c;font-size:.82rem;margin-top:4px;";
          vialBox.appendChild(expWarn);
        }

        const previewDiv = el("div");
        previewDiv.style.cssText = "margin-top:4px;font-size:.83rem;";
        vialBox.appendChild(previewDiv);

        updateVialPreview = () => {
          const qVal = num(row.qty);
          const openedIso = localDateTimeInputToIso(oTimeInp.value || defaultOpenedLocal) || new Date(evalMs).toISOString();
          let needTime = vSel.value === "new" || (ev.openUsableVials.length === 0 && ev.unopenedFullPacks > 0);
          previewDiv.textContent = "";
          if(qVal > 0){
            const plan = ov.planVialConsumption(medBatch, bCard, qVal, {
              choice: vSel.value || "auto",
              openedAtIso: openedIso,
              evalTimeMs: evalMs,
              reservedQty: medBatch.kind === "narkotinis" ? pendingNarcQty(medBatch.id, nPending) : 0
            });
            if(plan.ok){
              if(plan.opensNewVialsCount > 0) needTime = true;
              if(plan.summaryText){
                previewDiv.style.color = "#0f766e";
                previewDiv.textContent = `Planuojama paimti: ${plan.summaryText}` + (plan.allocations.some(a=>a.type==="new"&&a.openTermUnknown)?" — nežinomas terminas: pradarytas likutis bus blokuojamas iki patikslinimo.":"");
              }
            } else {
              previewDiv.style.color = "#b91c1c";
              previewDiv.textContent = plan.error;
            }
          }
          oTimeLbl.style.display = needTime ? "" : "none";
          // Numatytasis laikas seka faktinį gydymo laiką; išsaugoti tik gydytojo įvestą pakeitimą.
        };

        vSel.onchange = () => { row.vialChoice = vSel.value; updateVialPreview(); };
        updateVialPreview();
        wrap.appendChild(vialBox);
      }
    }

    const ruleBox=el("div"); ruleBox.style.gridColumn="1 / -1";
    renderTreatmentWithdrawalRules(ruleBox,row,medBatch,species,idx);
    wrap.appendChild(ruleBox);

    const bRem = el("button", "Pašalinti", "danger"); bRem.type = "button"; bRem.style.padding = "6px 10px";
    bRem.onclick = () => { tMedRows.splice(idx, 1); renderTreatMedRows(); };
    wrap.appendChild(bRem);

    box.appendChild(wrap);
  });
}

function mDbBatch(batchId){
  return batchId ? loadM().batches[batchId]||null : null;
}

function saveTreatmentWithdrawalRules(mDb,med,now){
  const rules=med.withdrawalRulesToSave||[];
  if(!rules.length) return;
  const attachedRec=mDb.catalog[med.med_key]?.preparationDescription?.record;
  if(attachedRec&&!attachedRec.openData)throw new Error("Oficialios kortelės išlaukos ranka nekeičiamos.");
  if(!med.med_key) throw new Error(`Nepavyko nustatyti preparato rakto vaistui „${med.name}“.`);
  let card=mDb.catalog[med.med_key];
  if(!card) card=mDb.catalog[med.med_key]={name:med.name,kind:med.kind,withdrawalRules:[]};
  const cardRules=Array.isArray(card.withdrawalRules)?card.withdrawalRules:[];
  const spMatch = typeof normalizeWithdrawalSpecies === "function" ? normalizeWithdrawalSpecies : normalizeWithdrawalMatch;
  for(const rule of rules){
    const signature=[spMatch(rule.species),normalizeWithdrawalMatch(rule.route),normalizeWithdrawalMatch(rule.production)].join("|");
    const existingIndex=cardRules.findIndex(item=>item.id===rule.id
      ||[spMatch(item.species),normalizeWithdrawalMatch(item.route),normalizeWithdrawalMatch(item.production)].join("|")===signature);
    if(existingIndex<0){
      cardRules.push(rule);
      continue;
    }
    if(cardRules[existingIndex].source==="registry"){
      throw new Error(`Preparato „${med.name}“ registro išlauka negali būti perrašyta.`);
    }
    cardRules[existingIndex]={...cardRules[existingIndex],...rule};
  }
  card.withdrawalRules=cardRules;
  card.updated_at=now;
}

$("t-withhold-species").onchange=()=>{
  tMedRows.forEach(row=>{row.withdrawalRulesDraft=null;});
  renderTreatMedRows();
};
$("t-date").addEventListener("change", renderTreatMedRows);
$("t-dose-time").addEventListener("change", renderTreatMedRows);

$("t-add-med").onclick = () => {
  tMedRows.push({ batchId: "", qty: "", dose: "", route: "", vialChoice: "auto", vialOpenedAt: "", courseDays: "", intervalHours: "", withdrawalRulesDraft: null });
  renderTreatMedRows();
};

$("t-to-review").onclick = () => {
  const tmsg = $("t-msgs"); tmsg.textContent = "";
  const farmId = $("t-farm").value;
  const date = $("t-date").value;
  const doseTime = $("t-dose-time").value;
  const firstDoseAt = localDateTimeToIso(date,doseTime);
  const animalNum = norm($("t-animal-num").value);
  const withdrawalSpecies = norm($("t-withhold-species").value);
  const diag = norm($("t-diag").value);

  if(!farmId){ msg(tmsg, "err", "Pasirink ūkį (jei jo nėra, pridėk skiltyje „Ūkiai ir nustatymai“)."); return; }
  if(!date){ msg(tmsg, "err", "Nurodyk gydymo datą."); return; }
  if(!animalNum){ msg(tmsg, "err", "Įrašyk gyvulio ženklinimo numerį arba tvarto/gardo numerį."); return; }
  if(!diag){ msg(tmsg, "err", "Įrašyk diagnozę."); return; }

  const mDb = loadM(), aDb = loadA(), nPending = loadN().pending, farms = aDb.farms;
  const ov = window.vetOpenedVials;
  const evalMs = Date.parse(firstDoseAt || "");
  if(tMedRows.some(r=>r.batchId || r.qty) && (!ov || !Number.isFinite(evalMs) || evalMs>Date.now())){
    msg(tmsg,"err",!ov?"Flakonų modulis neįkeltas. Atnaujink programą.":"Nurodyk faktinę vaisto panaudojimo datą ir laiką, ne ateityje.");return;
  }
  const simBatches = {};
  const simNarcReserved = {};
  const medItems = [];
  let errs = [];
  tMedRows.forEach((r, idx) => {
    if(!r.batchId && !r.qty) return;
    const b = mDb.batches[r.batchId];
    const q = num(r.qty);
    if(!b){ errs.push(`${idx+1} eilutėje nepasirinktas vaistas.`); return; }
    if((b.owner||VET_OWNER)!==VET_OWNER && b.owner!==farmId){errs.push("Partija nepriklauso pasirinktam ūkiui ar veterinaro sandėliui.");return;}
    if(!(q > 0)){ errs.push(`${idx+1} eilutėje nurodyk teisingą sunaudotą kiekį.`); return; }
    const courseDaysText=String(r.courseDays??"").trim();
    const intervalText=String(r.intervalHours??"").trim();
    const rawCourseDays=courseDaysText===""?null:Number(courseDaysText);
    const rawIntervalHours=intervalText===""?null:Number(intervalText);
    if(courseDaysText!==""&&(!Number.isSafeInteger(rawCourseDays)||rawCourseDays<0)){
      errs.push(`${idx+1} eilutėje kurso trukmė turi būti sveikas dienų skaičius (0 arba 1 = vieną kartą).`);return;
    }
    const isSingleDoseCourse = rawCourseDays === null || rawCourseDays <= 1;
    const courseDays = isSingleDoseCourse ? null : rawCourseDays;
    const intervalHours = isSingleDoseCourse ? null : rawIntervalHours;
    if(!isSingleDoseCourse && intervalText!==""&&(!Number.isFinite(intervalHours)||intervalHours<=0)){
      errs.push(`${idx+1} eilutėje tarpas tarp dozių turi būti didesnis už 0 valandų.`);return;
    }
    const openedAtIso = r.vialOpenedAt ? localDateTimeInputToIso(r.vialOpenedAt) : firstDoseAt;
    if(r.vialOpenedAt && !openedAtIso){errs.push("Neteisingas flakono atidarymo laikas.");return;}
    if(ov?.laterStockMovement([...mDb.movements,...loadN().corrections],b.id,evalMs,date)){
      errs.push(`Vaistui „${b.name}“ jau yra vėlesnis partijos judėjimas. Reikia atsekamos korekcijos, o ne nurašymo iš dabartinio likučio.`);return;
    }
    let vialPlanSummary = "";
    if(ov){
      if(!simBatches[b.id]) simBatches[b.id] = JSON.parse(JSON.stringify(b));
      const simB = simBatches[b.id];
      const baseRes = pendingNarcQty(b.id, nPending) + (simNarcReserved[b.id] || 0);
      const plan = ov.planVialConsumption(simB, mDb.catalog[b.med_key], q, {
        choice: r.vialChoice || "auto",
        openedAtIso,
        evalTimeMs: evalMs,
        reservedQty: b.kind === "narkotinis" ? baseRes : 0
      });
      if(!plan.ok){
        errs.push(plan.error);
        return;
      }
      vialPlanSummary = plan.summaryText || "";
      if(b.kind === "narkotinis"){
        simNarcReserved[b.id] = (simNarcReserved[b.id] || 0) + q;
      } else {
        ov.applyVialConsumption(simB, mDb.catalog[b.med_key], q, {
          choice: r.vialChoice || "auto",
          openedAtIso,
          evalTimeMs: evalMs
        });
      }
    } else {
      const alreadyAdded = medItems.filter(m => m.batchId === b.id).reduce((sum, m) => sum + m.qty, 0);
      const free = Math.max(0, availableQty(b, nPending) - alreadyAdded);
      if(q > free){
        errs.push(`Vaisto „${b.name}“ laisvas likutis yra ${fmtQ(free)} ${b.unit} (fizinis: ${fmtQ(b.qty_left)} ${b.unit}); prašoma ${fmtQ(q)} ${b.unit}.`);
        return;
      }
    }
    const rules=Array.isArray(r.withdrawalRulesDraft)?r.withdrawalRulesDraft:[];
    const withdrawalRules=[];
    for(let ruleIndex=0;ruleIndex<rules.length;ruleIndex++){
      const rule=rules[ruleIndex];
      const production=norm(rule.production);
      const durationText=rule.duration===null||rule.duration===undefined?"":String(rule.duration).trim();
      if(!rule.id&&!production&&durationText==="") continue;
      if(!production){
        errs.push(`${idx+1} eilutės ${ruleIndex+1} išlaukoje nurodyk produkciją arba pašalink naują tuščią eilutę.`);continue;
      }
      if(!withdrawalSpecies||!norm(r.route)){
        errs.push(`${idx+1} eilutės ${ruleIndex+1} išlaukoje nurodyk gyvūno rūšį ir naudojimo būdą.`);continue;
      }
      if(durationText!==""&&(!Number.isFinite(Number(durationText))||Number(durationText)<0)){
        errs.push(`${idx+1} eilutės ${ruleIndex+1} išlauka turi būti 0 arba didesnis skaičius; jei nežinoma, palik tuščią.`);continue;
      }
      const nextRule={
        id:rule.id||uid(),species:withdrawalSpecies,route:norm(r.route),production,
        duration:durationText===""?null:Number(durationText),
        unit:rule.unit==="hours"?"hours":"days",
        source:rule.source==="registry"?"registry":"manual",
        sourceReference:String(rule.sourceReference||""),
        registryNote:String(rule.registryNote||""),
        registryStatus:String(rule.registryStatus||""),
        sourceVersion:String(rule.sourceVersion||""),
        ...(rule.condition?{condition:String(rule.condition)}:{}),
        ...(rule.needsConfirmation?{needsConfirmation:true}:{}),
        ...(rule.conditionConfirmed?{conditionConfirmed:true}:{}),
        ...(rule.quote?{quote:String(rule.quote)}:{}),
        ...(rule.page?{page:Number(rule.page)}:{})
      };
      const signature=[nextRule.species,nextRule.route,nextRule.production].map(normalizeWithdrawalMatch).join("|");
      if(withdrawalRules.some(item=>[item.species,item.route,item.production].map(normalizeWithdrawalMatch).join("|")===signature)){
        errs.push(`${idx+1} eilutėje ta pati produkcijos išlauka įvesta kelis kartus.`);continue;
      }
      withdrawalRules.push(nextRule);
    }
    const isHandover = r.usageType === "testinis";
    if(isHandover){
      const card = mDb.catalog[b.med_key] || {};
      const ctrl = typeof independentControlClassification === "function"
        ? independentControlClassification(card, b.kind, card.rxStatus)
        : null;
      const isVetOnly = card.rxStatus === "tik_vet" || Boolean(card.leafletData && card.leafletData.vet_only) || Boolean(ctrl && ctrl.vetOnly);
      if(b.kind === "narkotinis" || isVetOnly){
        errs.push(`${idx+1} eilutėje „${b.name}“ negali būti perduodamas laikytojui tęstiniam gydymui (B1-457 43.9 p.: draudžiama perduoti narkotinius ar pažymėtus „tik veterinarijos gydytojui“).`);
        return;
      }
    }
    medItems.push({
      batchId: b.id,
      owner: b.owner || VET_OWNER,
      ownerName: ownerLabel(b.owner, farms),
      med_key: b.med_key,
      name: b.name,
      kind: b.kind,
      serial: b.serial,
      expiry: b.expiry,
      qty: q,
      unit: b.unit,
      dose: norm(r.dose),
      course: "",
      route: norm(r.route),
      usageType: isHandover ? "testinis" : "sunaudota",
      handoverToKeeper: isHandover,
      vialChoice: r.vialChoice || "auto",
      vialOpenedAt: openedAtIso,
      vialPlanSummary,
      courseDays,
      courseMode: isSingleDoseCourse ? "days" : (r.courseMode === "doses" ? "doses" : "days"),
      intervalHours,
      firstDoseAt,
      plannedLastDoseAt: plannedLastDoseAt(firstDoseAt,courseDays,intervalHours,isSingleDoseCourse ? "days" : (r.courseMode === "doses" ? "doses" : "days")),
      withdrawalSpecies,
      withdrawalRulesSnapshot: withdrawalRules,
      withdrawalStatus: withdrawalRules.length&&withdrawalRules.every(hasKnownWithdrawalDuration)?"known":"unknown",
      withdrawalCardSignature: JSON.stringify(matchingWithdrawalRules(mDb.catalog[b.med_key],withdrawalSpecies,r.route)),
      withdrawalRulesToSave: r.cascadeEnabled ? [] : withdrawalRules.filter(rule=>rule.source==="manual"),
      cascade: r.cascadeEnabled ? {
        enabled: true,
        reason: norm(r.cascadeReason) || "Pratęstas gydymo kursas",
        mode: r.cascadeMode === "min728" ? "min728" : "x15",
        legalRef: "Regl. (ES) 2019/6 113, 115 str."
      } : null
    });
  });

  const stagedRuleValues=new Map();
  for(const med of medItems){
    for(const rule of med.withdrawalRulesToSave){
      const signature=[med.med_key,rule.species,rule.route,rule.production].map(normalizeWithdrawalMatch).join("|");
      const previous=stagedRuleValues.get(signature);
      if(previous&&(previous.duration!==rule.duration||previous.unit!==rule.unit)){
        errs.push(`Preparatui „${med.name}“ tame pačiame gydyme nurodytos nesutampančios tos pačios produkcijos išlaukos.`);
      }else stagedRuleValues.set(signature,rule);
    }
  }

  if(errs.length){ errs.forEach(e => msg(tmsg, "err", e)); return; }
  if(medItems.length&&!firstDoseAt){msg(tmsg,"err","Nurodyk galiojantį pirmos dozės laiką.");return;}

  const farm = farms[farmId] || { holder: "Ūkis", holding: "", herd_address: "" };
  const year = date.slice(0, 4);
  const existingForYear = loadT().treatments.filter(x => x.farm_id === farmId && (x.date||"").startsWith(year));
  const nextSeq = existingForYear.length + 1;
  const animalCategory = $("t-animal-category") ? norm($("t-animal-category").value) : "";

  const splitMode = tSelectedAnimals.length > 1 && Boolean($("t-group-mode-split")?.checked);
  const aDbForSplit = splitMode ? loadA() : null;
  const splitTargets = splitMode
    ? tSelectedAnimals.map(k => ({ key: k, animal: aDbForSplit.animals[k] })).filter(x => x.animal).map(({ key: k, animal: a }) => ({
        animalKey: k,
        number: a.number,
        species: a.species || "",
        sex: a.sex || "",
        birth_date: a.birth_date || ""
      }))
    : null;

  const duApi = window.vetDiagnosesUdder;
  const udderActive = Boolean(duApi && duApi.isUdderDiagnosis(diag));
  let singleUdderQuarters = [];
  let udderByAnimalDraft = null;
  if(udderActive && duApi){
    if(splitTargets && splitTargets.length > 1){
      udderByAnimalDraft = {};
      for(const st of splitTargets){
        udderByAnimalDraft[st.animalKey] = duApi.normalizeUdderQuarters(tUdderQuartersByAnimal[st.animalKey]);
      }
    } else {
      const k = tSelectedAnimals.length === 1 ? tSelectedAnimals[0] : "__single__";
      singleUdderQuarters = duApi.normalizeUdderQuarters(tUdderQuartersByAnimal[k] || duApi.parseUdderQuartersFromDiagnosis(diag));
    }
  }

  tDraft = {
    seq_no: null,
    journal_status: "draft",
    ...(tEditingDraftId ? { editingDraftId: tEditingDraftId } : {}),
    ...(!tEditingDraftId && tVoiceSourced ? { input_source: "voice", ...(tVoiceTranscript ? { voice_transcript: tVoiceTranscript } : {}) } : {}),
    farm_id: farmId,
    holder_info: `${farm.holder}${farm.holding ? ", valda " + farm.holding : ""}${farm.herd_address ? ", " + farm.herd_address : ""}`,
    date,
    firstDoseAt,
    animal_num: animalNum,
    species_sex: norm($("t-species-sex").value),
    withdrawalSpecies,
    animalCategory,
    age: norm($("t-age").value),
    onset: $("t-onset").value || "",
    state: composeTreatmentStateText(
      $("t-condition") ? $("t-condition").value : "Patenkinama",
      norm($("t-state").value),
      null
    ),
    tests: composePerformedTestsText(
      norm($("t-tests").value),
      tSelectedAnimals.length > 1 ? null : parseBodyTemperature($("t-temp") ? $("t-temp").value : "", "")
    ),
    diag,
    ...(singleUdderQuarters.length ? { udder_quarters: singleUdderQuarters } : {}),
    ...(udderByAnimalDraft ? { udder_quarters_by_animal: udderByAnimalDraft } : {}),
    withhold: norm($("t-withhold").value),
    outcome: norm($("t-outcome").value) || "Gydoma",
    outcome_date: (norm($("t-outcome").value) && norm($("t-outcome").value) !== "Gydoma") ? date : null,
    parent_treatment_id: tContinueParentId || null,
    ...(tContinueTargetAnimalNum ? { continueTargetAnimalNum: tContinueTargetAnimalNum } : {}),
    idempotency_key: `tr_${uid()}`,
    ...computeTreatmentCourseMeta(medItems, firstDoseAt),
    ...computeTreatmentWithdrawalSummary(medItems, firstDoseAt),
    vet: norm($("t-vet").value),
    meds: medItems,
    ...(splitTargets && splitTargets.length > 1 ? { splitTargets } : {})
  };

  const sumBox = $("t-review-summary"); sumBox.textContent = "";
  const chkBox = $("t-review-checks"); chkBox.textContent = "";
  const p = el("div");
  const wfMode = getTreatmentWorkflowMode();
  const isDirectDefault = !tDraft.editingDraftId && wfMode === "direct";
  const directGuard = isDirectDefault ? canDirectFinalizeTreatment(loadT(), tDraft.farm_id, tDraft.date) : null;
  const splitNote = tDraft.splitTargets
    ? `<br><b>Režimas:</b> Po atskirą įrašą kiekvienam gyvuliui (${tDraft.splitTargets.length} įrašai; bendras vaistų kiekis bus padalintas).`
    : "";
  const contNote = tDraft.parent_treatment_id
    ? `<br><b>Tęsinys:</b> Susietas su ankstesniu etapu (išsaugojus ankstesnis etapas taps „Gydymas tęsiamas“).`
    : "";
  const statusHead = tDraft.editingDraftId
    ? `<b>Būsena:</b> Taisomas gydymo juodraštis (be VMVT numerio)`
    : (isDirectDefault
        ? (directGuard && directGuard.ok
            ? `<b>Ūkio gydymų žurnalo Nr.:</b> ${directGuard.nextSeq}${tDraft.splitTargets ? "–" + (directGuard.nextSeq + tDraft.splitTargets.length - 1) : ""} (${year} m., tiesioginis įrašas)`
            : `<b>Būsena:</b> Tiesioginis įrašas blokuojamas (yra senesnių juodraščių)`)
        : `<b>Būsena:</b> Gydymo juodraštis (VMVT eilės Nr. bus suteiktas patvirtinus žurnalui)`);
  p.innerHTML = `${statusHead} &nbsp;|&nbsp; <b>Data:</b> ${esc(tDraft.date)} &nbsp;|&nbsp; <b>Gyvulys:</b> ${esc(tDraft.animal_num)}<br>
    <b>Laikytojas:</b> ${esc(tDraft.holder_info)}<br>
    <b>Būklė:</b> ${esc(tDraft.state || "–")} &nbsp;|&nbsp; <b>Tyrimai:</b> ${esc(tDraft.tests || "–")} &nbsp;|&nbsp; <b>Baigtis:</b> ${esc(tDraft.outcome || "Gydoma")}<br>
    <b>Diagnozė:</b> ${esc(tDraft.diag)} &nbsp;|&nbsp; <b>Išlauka:</b> ${esc(formatTreatmentWithhold(tDraft) || "nenurodyta")}${splitNote}${contNote}`;
  sumBox.appendChild(p);
  if($("t-commit")){
    $("t-commit").textContent = tDraft.editingDraftId
      ? "Išsaugoti pataisytą juodraštį"
      : (isDirectDefault
          ? "Patvirtinti gydymą ir įrašyti į žurnalą (su Nr.)"
          : (wfMode === "choice" ? "Išsaugoti kaip juodraštį" : "Išsaugoti gydymo juodraštį"));
  }
  if($("t-commit-direct")){
    $("t-commit-direct").classList.toggle("hidden", Boolean(tDraft.editingDraftId) || wfMode !== "choice");
  }
  if(directGuard && !directGuard.ok){
    msg(chkBox, "warn", directGuard.error);
  }

  if(tDraft.meds.length){
    const ul = el("ul");
    for(const m of tDraft.meds){
      const courseText=m.courseDays?`${m.courseDays} d., kas ${m.intervalHours||"?"} val.`:"kurso pabaiga nežinoma";
      const vialText = m.vialPlanSummary ? ` | flakonai: ${m.vialPlanSummary}` : "";
      const handText = m.handoverToKeeper ? " | perduota tęstiniam gydymui (43.9 p.)" : "";
      const li = el("li", `${m.name} (ser. ${m.serial||"–"}) — nurašyti ${fmtQ(m.qty)} ${m.unit} iš [${m.ownerName}]${m.dose ? " | dozė: " + m.dose : ""} | kursas: ${courseText}${vialText}${handText} | ${formatMedicationWithhold(m)}`);
      ul.appendChild(li);
    }
    sumBox.appendChild(ul);
    if(tDraft.meds.some(m => m.owner === VET_OWNER)){
      msg(chkBox, "ok", "Naudojami Mano (veterinaro) sandėlio vaistai – įrašas bus matomas tiek šio ūkio, tiek tavo bendrame gydymų žurnale.");
    }
    if(tDraft.meds.some(m => m.handoverToKeeper)){
      msg(chkBox, "ok", "Pažymėtas perdavimas laikytojui tęstiniam gydymui (B1-457 43.9 p.): perduokite tik kurso kiekį ir su pakuotės lapeliu; kiekis apskaitomas žurnale ir 6 priedo 4 stulpelyje.");
    }
    if(tDraft.meds.some(m => m.kind === "narkotinis")){
      msg(chkBox, "warn", "Narkotinio vaisto kiekis bus rezervuotas. Po gydymo išsaugojimo nurašymą galėsi patvirtinti arba atverti šios eilutės taisymą.");
    }
    if(tDraft.meds.some(m=>m.withdrawalStatus==="unknown"||!m.plannedLastDoseAt)){
      msg(chkBox,"warn","Dėmesio: kai kurių vaistų išlauka šiai rūšiai / būdui nenurodyta (neaišku, ar vaistas skirtas šiam gyvuliui) arba trūksta kurso duomenų. Patikrink preparato aprašą — išlauka nebus laikoma nuline.");
    }
  } else {
    msg(chkBox, "warn", "Gydymas be vaistų nurašymo iš sandėlio.");
  }

  $("t-commit").disabled = false;
  $("t-commit").textContent = tDraft.parent_treatment_id
    ? "Išsaugoti tęsinį"
    : (tDraft.meds.length ? "Patvirtinti gydymą ir nurašyti" : "Patvirtinti gydymą");
  $("t-review-card").classList.remove("hidden");
  $("t-review-card").scrollIntoView({ behavior: "smooth" });
};

$("t-cancel").onclick = () => { tDraft = null; $("t-review-card").classList.add("hidden"); };

function commitTreatmentDraft(commitMode = "draft"){
  if(tCommitBusy || !tDraft) return;
  tCommitBusy = true;
  const commitBtn = commitMode === "direct" && $("t-commit-direct") && !$("t-commit-direct").classList.contains("hidden")
    ? $("t-commit-direct")
    : $("t-commit");
  const prevBtnText = commitBtn ? commitBtn.textContent : "";
  if(commitBtn){ commitBtn.disabled = true; commitBtn.textContent = "Saugoma..."; }
  try{
    const tDb = loadT(), mDb = loadM(), now = new Date().toISOString();
    const nDb = loadN();
    const wasEditingDraft = Boolean(tDraft.editingDraftId);
    const saveDirect = !wasEditingDraft && commitMode === "direct";
    let directStartSeq = null;
    if(saveDirect){
      const guard = canDirectFinalizeTreatment(tDb, tDraft.farm_id, tDraft.date);
      if(!guard.ok){
        alert(guard.error);
        return;
      }
      directStartSeq = guard.nextSeq;
    }
    let origCreatedAt = null;
    let tid = uid();
    if(wasEditingDraft){
      const rem = removeDraftTreatmentData(tDb, mDb, nDb, tDraft.editingDraftId);
      if(!rem.ok){
        alert(rem.error || "Nepavyko pakeisti juodraščio.");
        return;
      }
      tid = rem.removed.id;
      origCreatedAt = rem.removed.created_at || now;
    }
    const contCheck = commitContinuationCheck(tDb, tDraft);
    if(!contCheck.ok){
      alert(contCheck.error);
      return;
    }
    const ov = window.vetOpenedVials;
    const evalMs = Date.parse(tDraft.firstDoseAt || "");
    if(tDraft.meds.length && (!ov || !Number.isFinite(evalMs) || evalMs>Date.now())){
      alert(!ov?"Flakonų modulis neįkeltas. Atnaujink programą.":"Neteisingas faktinis panaudojimo laikas.");return;
    }

    for(const m of tDraft.meds){
      const currentSignature=JSON.stringify(matchingWithdrawalRules(mDb.catalog[m.med_key],tDraft.withdrawalSpecies,m.route));
      if(currentSignature!==m.withdrawalCardSignature){
        alert(`Preparato „${m.name}“ išlauka pasikeitė po peržiūros. Atšauk peržiūrą ir patikrink gydymo informaciją dar kartą.`);
        return;
      }
    }
    for(const m of tDraft.meds){
      try{if(!confirmRegistryWithdrawalRules(mDb.catalog[m.med_key],m,now))return;saveTreatmentWithdrawalRules(mDb,m,now);}
      catch(e){alert("Nepavyko paruošti preparato kortelės: "+e.message);return;}
    }

    // Išankstinė visų eilučių patikra ant kopijos prieš bet kokius pakeitimus.
    const simBatches = {};
    const simNarcReserved = {};
    for(let i=0;i<tDraft.meds.length;i++){
      const m = tDraft.meds[i];
      const b = mDb.batches[m.batchId];
      if(!b){
        alert(`Nerasta vaisto partija „${m.name}“. Gydymas neišsaugotas.`);
        return;
      }
      if((b.owner||VET_OWNER)!==m.owner || ((b.owner||VET_OWNER)!==VET_OWNER && b.owner!==tDraft.farm_id) || b.kind!==m.kind || b.unit!==m.unit || b.med_key!==m.med_key || b.serial!==m.serial || b.expiry!==m.expiry){alert("Vaisto partijos duomenys pasikeitė. Pakartok gydymo peržiūrą.");return;}
      if(ov){
        if(ov.laterStockMovement([...mDb.movements,...nDb.corrections],b.id,evalMs,tDraft.date)){
          alert(`Vaistui „${b.name}“ jau yra vėlesnis partijos judėjimas. Gydymas neišsaugotas; reikia atsekamos korekcijos.`);return;
        }
        if(!simBatches[b.id]) simBatches[b.id] = JSON.parse(JSON.stringify(b));
        const simB = simBatches[b.id];
        const openedAtIso = m.vialOpenedAt || tDraft.firstDoseAt || now;
        const baseRes = pendingNarcQty(b.id, nDb.pending) + (simNarcReserved[b.id] || 0);
        const plan = ov.planVialConsumption(simB, mDb.catalog[b.med_key], m.qty, {
          choice: m.vialChoice || "auto",
          openedAtIso,
          evalTimeMs: evalMs,
          reservedQty: b.kind === "narkotinis" ? baseRes : 0
        });
        if(!plan.ok){
          alert(`${plan.error} Gydymas neišsaugotas.`);
          return;
        }
        if((plan.summaryText||"")!==(m.vialPlanSummary||"")){alert("Flakonų paskirstymas pasikeitė. Pakartok gydymo peržiūrą.");return;}
        if(b.kind === "narkotinis"){
          simNarcReserved[b.id] = (simNarcReserved[b.id] || 0) + m.qty;
        } else {
          ov.applyVialConsumption(simB, mDb.catalog[b.med_key], m.qty, {
            choice: m.vialChoice || "auto",
            openedAtIso,
            evalTimeMs: evalMs
          });
        }
      } else {
        const reserved = pendingNarcQty(b.id, nDb.pending) + (simNarcReserved[b.id] || 0);
        const free = Math.max(0, Math.round((b.qty_left - reserved) * 1000) / 1000);
        if(free < m.qty){
          alert(`Nepakanka laisvo likučio vaistui „${m.name}“ (laisva: ${fmtQ(free)} ${b.unit}). Gydymas neišsaugotas.`);
          return;
        }
        if(b.kind === "narkotinis") simNarcReserved[b.id] = (simNarcReserved[b.id] || 0) + m.qty;
      }
    }

    /* Paprastus vaistus nurašome iškart, o narkotinius rezervuojame patvirtinimo eilei */
    const duApi = window.vetDiagnosesUdder;
    const splitList = Array.isArray(tDraft.splitTargets) && tDraft.splitTargets.length > 1 ? tDraft.splitTargets : null;
    const targetCount = splitList ? splitList.length : 1;
    const qtyShares = tDraft.meds.map(m => {
      if(!splitList) return [m.qty];
      const b = mDb.batches[m.batchId];
      const card = b ? mDb.catalog[b.med_key] : null;
      if(duApi && tDraft.udder_quarters_by_animal && duApi.isIntramammaryMedicine(card, b, m.route)){
        const weights = splitList.map(st => Math.max(1, (tDraft.udder_quarters_by_animal[st.animalKey] || []).length));
        return duApi.splitQtyByWeights(m.qty, weights);
      }
      return splitQtyAcrossAnimals(m.qty, targetCount);
    });
    const createdRecords = [];
    let markedOngoing = 0;

    for(let k = 0; k < targetCount; k++){
      const recId = k === 0 ? tid : uid();
      const recSeq = saveDirect ? (directStartSeq + k) : null;
      const target = splitList ? splitList[k] : null;
      const recAnimalNum = target ? target.number : tDraft.animal_num;
      const recSpeciesSex = target ? ([norm(target.species), norm(target.sex)].filter(Boolean).join(", ") || tDraft.species_sex) : tDraft.species_sex;
      const targetAgeM = target ? ageMonths(target.birth_date) : "";
      const recAge = target ? (targetAgeM ? `${targetAgeM} mėn.` : "") : tDraft.age;
      const recUdderQuarters = splitList
        ? (duApi ? duApi.normalizeUdderQuarters(tDraft.udder_quarters_by_animal?.[target?.animalKey]) : [])
        : (duApi ? duApi.normalizeUdderQuarters(tDraft.udder_quarters) : (Array.isArray(tDraft.udder_quarters) ? tDraft.udder_quarters : []));
      const recDiag = (splitList && duApi && recUdderQuarters.length)
        ? duApi.applyUdderQuartersToDiagnosis(tDraft.diag, recUdderQuarters)
        : tDraft.diag;
      const recMeds = [];

      for(let i = 0; i < tDraft.meds.length; i++){
        const m = JSON.parse(JSON.stringify(tDraft.meds[i]));
        m.qty = qtyShares[i][k];
        delete m.withdrawalCardSignature;
        delete m.withdrawalRulesToSave;
        const b = mDb.batches[m.batchId];
        const openedAtIso = m.vialOpenedAt || tDraft.firstDoseAt || now;
        if(b.kind === "narkotinis"){
          m.narcoticStatus = "pending";
          const pending = {
            id: uid(),
            created_at: now,
            treatment_id: recId,
            medIndex: i,
            seq_no: recSeq,
            date: tDraft.date,
            firstDoseAt: tDraft.firstDoseAt,
            farm_id: tDraft.farm_id,
            holder_info: tDraft.holder_info,
            animal_num: recAnimalNum,
            batchId: b.id,
            owner: m.owner,
            name: b.name,
            serial: b.serial,
            expiry: b.expiry,
            qty: m.qty,
            unit: b.unit,
            vet: tDraft.vet,
            vialChoice: m.vialChoice || "auto",
            vialPlanSummary: m.vialPlanSummary || "",
            vialOpenedAt: openedAtIso
          };
          nDb.pending.push(pending);
          nDb.withdrawals.push({ ...pending, status: "pending" });
        } else {
          let vialAllocations = null;
          if(ov){
            const res = ov.applyVialConsumption(b, mDb.catalog[b.med_key], m.qty, {
              choice: m.vialChoice || "auto",
              openedAtIso,
              evalTimeMs: evalMs,
              uidFn: uid
            });
            vialAllocations = res.allocations;
            m.vialAllocations = vialAllocations;
            if(res.summaryText) m.vialPlanSummary = res.summaryText;
          } else {
            b.qty_left = Math.round((b.qty_left - m.qty) * 1000) / 1000;
          }
          const mv = {
            id: uid(),
            at: now,
            type: "nurašymas",
            owner: m.owner,
            received_at: tDraft.date,
            used_at: tDraft.firstDoseAt,
            batch: b.id,
            name: b.name,
            kind: b.kind,
            serial: b.serial,
            expiry: b.expiry,
            qty: -m.qty,
            unit: b.unit,
            treatment_id: recId,
            farm_id: tDraft.farm_id,
            animal_num: recAnimalNum,
            seq_no: recSeq
          };
          if(vialAllocations) mv.vialAllocations = vialAllocations;
          mDb.movements.push(mv);
        }
        recMeds.push(m);
      }

      const rec = {
        id: recId,
        created_at: (k === 0 && origCreatedAt) ? origCreatedAt : now,
        ...(wasEditingDraft ? { updated_at: now } : {}),
        ...tDraft,
        seq_no: recSeq,
        journal_status: saveDirect ? "finalized" : "draft",
        ...(saveDirect ? { finalized_at: now } : {}),
        animal_num: recAnimalNum,
        species_sex: recSpeciesSex,
        age: recAge,
        diag: recDiag,
        ...(recUdderQuarters.length ? { udder_quarters: recUdderQuarters } : {}),
        meds: recMeds,
        idempotency_key: k === 0 ? tDraft.idempotency_key : `${tDraft.idempotency_key}_${k}`
      };
      delete rec.splitTargets;
      delete rec.continueTargetAnimalNum;
      delete rec.udder_quarters_by_animal;
      delete rec.editingDraftId;
      tDb.treatments.push(rec);
      createdRecords.push(rec);
    }

    // Atominis tėvinio etapo statuso pakeitimas į „Gydymas tęsiamas“ tame pačiame persistMany
    if(contCheck.parent){
      const pRec = contCheck.parent;
      const pNums = typeof splitAnimalNumbers === "function" ? splitAnimalNumbers(pRec.animal_num) : [norm(pRec.animal_num)];
      if(pNums.length > 1 && tDraft.continueTargetAnimalNum){
        if(!pRec.animalOutcomes || typeof pRec.animalOutcomes !== "object") pRec.animalOutcomes = {};
        pRec.animalOutcomes[norm(tDraft.continueTargetAnimalNum).toUpperCase()] = "Gydymas tęsiamas";
        if(typeof summarizeGroupOutcomes === "function") pRec.outcome = summarizeGroupOutcomes(pRec);
      } else {
        pRec.outcome = "Gydymas tęsiamas";
        pRec.outcome_date = tDraft.date || null;
      }
      pRec.outcome_updated_at = now;
    }

    try{
      persistMany([[STORE_M, mDb], [STORE_T, tDb], [STORE_N, nDb]]);
    }catch(e){
      alert("Nepavyko išsaugoti: " + e.message);
      return;
    }

    const hasPendingNarc = createdRecords.some(r => r.meds.some(m => m.narcoticStatus === "pending"));
    const wasContinuation = Boolean(contCheck.parent);
    tDraft = null;
    tMedRows = [];
    tSelectedAnimals = [];
    tContinueParentId = null;
    tContinueTargetAnimalNum = null;
    tEditingDraftId = null;
    tVoiceSourced = false;
    tVoiceTranscript = "";
    if($("t-voice-text")) $("t-voice-text").value = "";
    tOutcomeManualOverride = false;
    tUdderQuartersByAnimal = {};
    tDiagGroupOverride = "";
    tDiagCatalogOpen = false;
    updateContinueBannerUI();
    if(typeof updateDraftEditBannerUI === "function") updateDraftEditBannerUI();
    $("t-review-card").classList.add("hidden");
    $("t-animal-num").value = "";
    $("t-species-sex").value = "";
    $("t-withhold-species").value = "";
    if($("t-animal-category")) $("t-animal-category").value = "";
    $("t-age").value = "";
    tConditionManualOverride = false;
    tTestsManualOverride = false;
    tGroupModeManualOverride = false;
    if($("t-group-mode-single")) $("t-group-mode-single").checked = true;
    if($("t-condition")) $("t-condition").value = "Patenkinama";
    $("t-state").value = "";
    if($("t-temp")) $("t-temp").value = "";
    $("t-tests").value = "";
    $("t-diag").value = "";
    $("t-withhold").value = "";
    $("t-outcome").value = "Gydoma";
    if(typeof renderMultiAnimalPicker === "function") renderMultiAnimalPicker();
    renderTreatMedRows();
    const firstSeq = createdRecords[0]?.seq_no;
    const lastSeq = createdRecords[createdRecords.length - 1]?.seq_no;
    const contMsg = wasContinuation ? " Ankstesnis etapas pažymėtas kaip „Gydymas tęsiamas“." : "";
    const baseMsg = wasEditingDraft
      ? (hasPendingNarc
          ? "Gydymo juodraštis atnaujintas. Narkotinių vaistų kiekis rezervuotas; kiti vaistai perskaičiuoti."
          : "Gydymo juodraštis atnaujintas, o vaistų likučiai perskaičiuoti.")
      : (saveDirect
          ? (createdRecords.length > 1
              ? (hasPendingNarc
                  ? `Sukurti ${createdRecords.length} oficialūs gydymo įrašai (Nr. ${firstSeq}–${lastSeq}). Narkotiniai rezervuoti; kiti vaistai nurašyti.`
                  : `Sukurti ${createdRecords.length} oficialūs gydymo įrašai (Nr. ${firstSeq}–${lastSeq}), vaistai nurašyti iš likučių.`)
              : (hasPendingNarc
                  ? `Gydymo įrašas Nr. ${firstSeq} išsaugotas oficialiame žurnale. Narkotinių vaistų kiekis rezervuotas; kiti vaistai nurašyti.`
                  : `Gydymo įrašas Nr. ${firstSeq} išsaugotas oficialiame žurnale, vaistai nurašyti iš likučių.`))
          : (createdRecords.length > 1
              ? (hasPendingNarc
                  ? `Išsaugoti ${createdRecords.length} gydymo juodraščiai (be VMVT numerio). Narkotiniai rezervuoti; kiti vaistai nurašyti, išlaukos aktyvios.`
                  : `Išsaugoti ${createdRecords.length} gydymo juodraščiai (be VMVT numerio). Vaistai nurašyti, išlaukos aktyvios.`)
              : (hasPendingNarc
                  ? "Gydymo juodraštis išsaugotas (be VMVT numerio). Narkotinių vaistų kiekis rezervuotas; kiti vaistai nurašyti, išlaukos aktyvios."
                  : "Gydymo juodraštis išsaugotas (be VMVT numerio). Vaistai nurašyti, išlaukos aktyvios.")));
    msg($("t-msgs"), "ok", baseMsg + contMsg);
    renderM();
    renderT();
    renderN();
    if(typeof renderA === "function") renderA();
    if(typeof renderAnimalCard === "function" && typeof activeAnimalCardKey === "string" && activeAnimalCardKey){
      renderAnimalCard(activeAnimalCardKey);
    }
  } finally {
    tCommitBusy = false;
    if(commitBtn){ commitBtn.disabled = false; commitBtn.textContent = prevBtnText; }
  }
}

$("t-commit").onclick = () => {
  const mode = (tDraft && tDraft.editingDraftId)
    ? "draft"
    : (getTreatmentWorkflowMode() === "direct" ? "direct" : "draft");
  commitTreatmentDraft(mode);
};
if($("t-commit-direct")){
  $("t-commit-direct").onclick = () => commitTreatmentDraft("direct");
}

function markPriorRecentOpenTreatmentsAsOngoing(treatments, newRecord, windowDays = 7){
  if(!Array.isArray(treatments) || !newRecord || !newRecord.farm_id) return 0;
  const splitFn = typeof splitAnimalNumbers === "function"
    ? splitAnimalNumbers
    : (s => String(s || "").split(/[,;\n]+/).map(x => x.trim().toUpperCase()).filter(Boolean));
  const newNums = new Set(splitFn(newRecord.animal_num));
  if(!newNums.size) return 0;
  const parseDayMs = d => {
    const s = String(d || "").slice(0, 10);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
    return Date.parse(s + "T12:00:00Z");
  };
  const newMs = parseDayMs(newRecord.date);
  let count = 0;
  const stamp = newRecord.created_at || new Date().toISOString();
  for(const t of treatments){
    if(!t || t.id === newRecord.id || t.farm_id !== newRecord.farm_id) continue;
    if(norm(t.outcome)) continue;
    const tNums = splitFn(t.animal_num);
    if(!tNums.some(n => newNums.has(n))) continue;
    const tMs = parseDayMs(t.date);
    if(Number.isFinite(newMs) && Number.isFinite(tMs)){
      const diffDays = (newMs - tMs) / 86400000;
      if(diffDays < 0 || diffDays > windowDays) continue;
    }
    t.outcome = "Gydoma";
    t.outcome_updated_at = stamp;
    count++;
  }
  return count;
}
window.vetTreatmentOutcomes = Object.freeze({ markPriorRecentOpenTreatmentsAsOngoing });

function stripAnimalWeightForPrint(doseText){
  return String(doseText || "")
    .replace(/,\s*~?\d+(?:[.,]\d+)?\s*kg\b/gi, "")
    .replace(/\s*\(\s*~?\d+(?:[.,]\d+)?\s*kg\s*\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function formatTreatmentMeds(meds, options = {}){
  if(!meds || !meds.length) return "–";
  return meds.map(m => {
    const cancelReason = m.narcoticCancelReason ? `: ${m.narcoticCancelReason}` : "";
    const status = m.narcoticStatus === "pending"
      ? " [narkotinio nurašymas laukia patvirtinimo]"
      : m.narcoticStatus === "editing"
        ? " [narkotinio nurašymas taisomas]"
        : m.narcoticStatus === "rejected"
          ? ` [ankstesnėje versijoje atmestas nurašymas: ${m.narcoticStatusReason || "priežastis nenurodyta"}]`
          : m.narcoticStatus === "cancelled"
            ? (m.narcoticActualUse === "used"
              ? ` [narkotinio nurašymas atšauktas (vaistas panaudotas)${cancelReason}]`
              : ` [ATŠAUKTAS — nesuleistas, grąžintas į likutį${cancelReason}]`)
            : "";
    const handoverTag = m.handoverToKeeper ? " [perduota tęstiniam gydymui]" : "";
    const cDays = Number(m.courseDays);
    const cIv = Number(m.intervalHours);
    const cMode = m.courseMode === "doses" ? "doses" : "days";
    const isMultiDay = Number.isFinite(cDays) && cDays > 1;
    const unitWord = cMode === "doses" ? "kartus" : "d.";
    const course = isMultiDay
      ? (m.intervalHours ? `${m.courseDays} ${unitWord}, kas ${m.intervalHours} val.` : `${m.courseDays} ${unitWord}`)
      : (m.course||"");
    const routePart = m.route ? `, ${m.route}` : "";
    let dosePart = options && options.omitWeight ? stripAnimalWeightForPrint(m.dose) : String(m.dose || "").trim();
    const dosesCount = isMultiDay
      ? (cMode === "doses" ? Math.max(1, Math.round(cDays)) : (Number.isFinite(cIv) && cIv > 0 ? Math.max(1, Math.ceil((cDays * 24) / cIv - 1e-9)) : 1))
      : 1;
    const qtyNum = Number(m.qty);
    if(dosesCount > 1 && Number.isFinite(qtyNum) && qtyNum > 0){
      const perDose = Math.round((qtyNum / dosesCount) * 100) / 100;
      const doseMatchesTotal = !dosePart || /^\d+(?:[.,]\d+)?(?:\s*(?:ml|vnt\.?|g|mg))?$/i.test(dosePart)
        && Math.abs(Number(dosePart.replace(",", ".").match(/\d+(?:\.\d+)?/)?.[0]) - qtyNum) < 0.01;
      if(doseMatchesTotal){
        dosePart = `${fmtQ(perDose)} ${m.unit} per kartą`;
      }
    } else if(!isMultiDay && dosePart && /^\d+(?:[.,]\d+)?\s*(?:ml|vnt\.?|g|mg)$/i.test(dosePart)){
      dosePart = `${dosePart} vieną kartą`;
    }
    const detailParts = [dosePart, course].filter(Boolean).join(", ");
    const totalPart = detailParts
      ? ` – ${detailParts} (iš viso ${fmtQ(m.qty)} ${m.unit})`
      : ` – ${fmtQ(m.qty)} ${m.unit}`;
    return `${m.name} (ser. ${m.serial||"–"})${routePart}${totalPart}${handoverTag}${status}`;
  }).join("; ");
}

function formatMedicationWithhold(med){
  const rules=Array.isArray(med.withdrawalRulesSnapshot)?med.withdrawalRulesSnapshot:[];
  const cascadeTag = med && med.cascade && med.cascade.enabled
    ? ` [Kaskada (${med.cascade.legalRef || "Regl. (ES) 2019/6 113, 115 str."}): ${med.cascade.reason || "ne pagal lapelį"}]`
    : "";
  if(!rules.length)return (med.name||"Vaistas")+": išlauka nežinoma"+cascadeTag;
  return (med.name||"Vaistas")+": "+rules.map(rule=>{
    if(!hasKnownWithdrawalDuration(rule))return (rule.production||"Produkcija")+": "+(rule.registryNote||"išlauka nežinoma");
    return (rule.production||"Produkcija")+": "+rule.duration+" "+(rule.unit==="hours"?"val.":"par.")+" po paskutinio vaisto panaudojimo";
  }).join("; ")+cascadeTag;
}

function formatTreatmentWithhold(treatment){
  if(isCancelledTreatment(treatment)) return "Netaikoma (atšaukta)";
  const parts=[];
  if(norm(treatment.withhold)) parts.push(norm(treatment.withhold));
  for(const med of treatment.meds||[]){
    if(isCancelledUnusedMed(med)) continue;
    parts.push(formatMedicationWithhold(med));
  }
  return parts.join("; ");
}

function renderActiveWithholds(){
  const now=Date.now(), farms=loadA().farms, entries=[];
  let unknownCount=0;
  for(const treatment of loadT().treatments){
    if(isCancelledTreatment(treatment)) continue;
    for(const med of treatment.meds||[]){
      if(isCancelledUnusedMed(med)) continue;
      const rules=Array.isArray(med.withdrawalRulesSnapshot)?med.withdrawalRulesSnapshot:[];
      const details=[formatMedicationWithhold(med)];
      const unknown=!rules.length||rules.some(rule=>!hasKnownWithdrawalDuration(rule))
        ||rules.some(rule=>Number(rule.duration)>0&&!withdrawalEndAt(med.plannedLastDoseAt,rule));
      const active=unknown||rules.some(rule=>{
        if(!Number.isFinite(Number(rule.duration))||Number(rule.duration)<=0) return false;
        const end=withdrawalEndAt(med.plannedLastDoseAt,rule);
        return !end||new Date(end).valueOf()>now;
      });
      if(!active) continue;
      if(unknown) unknownCount++;
      const endTimes=rules.map(rule=>withdrawalEndAt(med.plannedLastDoseAt,rule)).filter(Boolean).sort();
      entries.push({
        treatment,med,unknown,
        details:details.join("; "),
        earliestEnd:endTimes[0]||""
      });
    }
  }
  entries.sort((a,b)=>(a.earliestEnd||"9999").localeCompare(b.earliestEnd||"9999")
    ||(a.treatment.date||"").localeCompare(b.treatment.date||""));

  $("t-withhold-count").textContent=entries.length?`(${entries.length})`:"";
  $("t-withhold-empty").classList.toggle("hidden",entries.length>0);
  $("t-withhold-table").classList.toggle("hidden",entries.length===0);
  const warning=$("t-withhold-warning"); warning.textContent="";
  if(unknownCount) msg(warning,"warn",`${unknownCount} vaisto eilutėse išlauka arba jos apskaičiavimo pabaiga nežinoma. Patikrink preparato kortelę ir kurso duomenis; nežinoma reikšmė nelaikoma nuliu.`);
  tableOf($("t-withhold-table"),
    ["Būsena","Ūkis / laikytojas","Gyvūnas","Gydymo data","Vaistas","Išlauka"],
    entries.map(({treatment,med,unknown,details})=>({
      cells:[
        unknown?"Išlauka nežinoma":"Preliminari",
        (farms[treatment.farm_id]?.shortName) || ownerLabel(treatment.farm_id,farms) || treatment.holder_info || "",
        typeof shortAnimalNumber === "function" ? shortAnimalNumber(treatment.animal_num) || "–" : (treatment.animal_num||"–"),
        treatment.date||"",
        med.name||"Vaistas",
        details
      ]
    }))
  );
  const whRows = $("t-withhold-table").querySelectorAll("tbody tr");
  entries.forEach(({treatment}, idx) => {
    const td = whRows[idx]?.children?.[1];
    if(td && treatment.holder_info) td.title = treatment.holder_info;
  });
}

function getFilteredTreatments(){
  const tDb = loadT();
  const mode = $("tview-mode").value;
  const fId = $("tview-farm").value;
  const m1 = $("tfrom").value, m2 = $("tto").value;
  const q = norm($("tq").value).toLowerCase();

  let from = m1 || "0000-01", to = m2 || m1 || "9999-12";
  if(from > to) [from, to] = [to, from];

  return tDb.treatments.filter(t => {
    if(isTreatmentDraft(t)) return false;
    const ym = (t.date || "").slice(0, 7);
    if(ym < from || ym > to) return false;
    if(mode === "farm"){
      if(fId && t.farm_id !== fId) return false;
    } else {
      /* Mano (veterinaro) gydymų žurnalas: rodo gydymus, kuriuose panaudoti veterinaro vaistai arba visi jo atlikti */
      const usedVetMeds = (t.meds || []).some(m => m.owner === VET_OWNER);
      if(!usedVetMeds && fId && t.farm_id !== fId) return false;
    }
    if(q){
      const hay = [t.animal_num, t.holder_info, t.diag, formatTreatmentWithhold(t), t.outcome, formatTreatmentMeds(t.meds)].join(" ").toLowerCase();
      if(!hay.includes(q)) return false;
    }
    return true;
  }).sort((a,b) => (b.date||"").localeCompare(a.date||"") || (Number(b.seq_no || 0) - Number(a.seq_no || 0)));
}

function renderT(){
  renderActiveWithholds();
  if(typeof renderActiveTreatments === "function") renderActiveTreatments();
  if(typeof renderTreatmentDrafts === "function") renderTreatmentDrafts();
  const rows = getFilteredTreatments();
  $("tcount").textContent = rows.length ? `(${rows.length})` : "";
  $("tempty").classList.toggle("hidden", rows.length > 0);
  $("ttable").classList.toggle("hidden", !rows.length);

  const aDb = loadA();
  const farmsMap = aDb.farms || {};
  tableOf($("ttable"),
    ["1. Eil. Nr.","2. Data","3. Laikytojas","4. Rūšis ir lytis","5. Amžius","6. Ženklinimo Nr.","7. Požymių data","8. Būklė","9. Tyrimai","10. Diagnozė","11. Gydymas (vaistas, dozė, kursas)","12. Išlauka","13. Ligos baigtis","14. Gydytojas"],
    rows.map((t, i) => ({
      cells: [
        String(t.seq_no || (rows.length - i)),
        t.date || "",
        (t.farm_id && farmsMap[t.farm_id]?.shortName) ? norm(farmsMap[t.farm_id].shortName) : (t.holder_info || ""),
        t.species_sex || "",
        t.age || "",
        typeof shortAnimalNumber === "function" ? shortAnimalNumber(t.animal_num) : (t.animal_num || ""),
        t.onset || "",
        t.state || "",
        t.tests || "",
        t.diag || "",
        formatTreatmentMeds(t.meds),
        formatTreatmentWithhold(t),
        t.outcome || "",
        t.vet || ""
      ]
    }))
  );

  // Greiti baigties mygtukai atviriems gydymams ir greitas perėjimas į gyvulio kortelę
  const trNodes = $("ttable").querySelectorAll("tbody tr");
  rows.forEach((t, idx) => {
    const tr = trNodes[idx];
    if(!tr) return;
    const isCancelled = isCancelledTreatment(t);
    if(isCancelled) tr.classList.add("cancelled-row");
    const tds = tr.children;
    if(tds[2] && t.holder_info) tds[2].title = t.holder_info;
    if(tds[5] && t.animal_num) tds[5].title = t.animal_num;
    if(tds[5] && t.farm_id && t.animal_num && typeof openAnimalCard === "function"){
      const nums = (typeof splitAnimalNumbers === "function"
        ? splitAnimalNumbers(t.animal_num)
        : String(t.animal_num).split(/[,;\n]+/).map(x => x.trim()).filter(Boolean));
      if(nums.length === 1){
        const key = `${t.farm_id}::${nums[0]}`;
        if(aDb.animals && aDb.animals[key]){
          tds[5].textContent = "";
          const link = document.createElement("button");
          link.type = "button";
          link.className = "sec";
          link.style.cssText = "padding:2px 6px;font-size:.82rem;text-align:left;";
          link.textContent = typeof shortAnimalNumber === "function" ? shortAnimalNumber(t.animal_num) : t.animal_num;
          link.title = `${t.animal_num} — atidaryti gyvulio kortelę`;
          link.onclick = () => {
            if(typeof switchTab === "function") switchTab("animals");
            openAnimalCard(key);
          };
          tds[5].appendChild(link);
        }
      }
    }
    if(tds[9]){
      const duMini = window.vetDiagnosesUdder;
      const qs = duMini ? duMini.normalizeUdderQuarters(t.udder_quarters || duMini.parseUdderQuartersFromDiagnosis(t.diag)) : [];
      if(duMini && qs.length){
        const baseDiag = duMini.stripUdderQuartersFromDiagnosis(t.diag) || t.diag || "";
        tds[9].textContent = "";
        tds[9].appendChild(document.createTextNode(baseDiag));
        const icon = duMini.createUdderMiniSvg(qs);
        if(icon) tds[9].appendChild(icon);
        tds[9].title = `${baseDiag} (${duMini.formatUdderQuartersText(qs)})`;
      }
    }
    const outTd = tds[12];
    if(outTd && isCancelled){
      if(!/^at[šs]aukt/i.test(norm(t.outcome || ""))) outTd.textContent = "Atšaukta";
    } else if(outTd && typeof setTreatmentOutcomeById === "function"){
      const cur = norm(t.outcome);
      const isOpen = typeof isTreatmentOutcomeOpen === "function"
        ? isTreatmentOutcomeOpen(t)
        : (!cur || /^gydom/i.test(cur));
      if(isOpen){
        outTd.textContent = "";
        if(cur){
          const lbl = el("div", cur);
          lbl.style.cssText = "font-size:.82rem;color:#92400e;margin-bottom:4px;font-weight:600;";
          outTd.appendChild(lbl);
        }
        const bar = el("div");
        bar.style.cssText = "display:flex;gap:4px;flex-wrap:wrap;";
        const actions = [
          ["Pasveiko", "Pasveiko"],
          ["Nugaišo", "Nugaišo"],
          ["Skerdykla", "Išvežtas į skerdyklą"]
        ];
        for(const [label, val] of actions){
          const b = document.createElement("button");
          b.type = "button";
          b.className = "sec";
          b.style.cssText = "padding:2px 6px;font-size:.75rem;";
          b.textContent = label;
          b.onclick = () => setTreatmentOutcomeById(t.id, val);
          bar.appendChild(b);
        }
        outTd.appendChild(bar);
      }
    }
  });
}

["tview-mode","tview-farm","tfrom","tto","tq"].forEach(id => {
  $(id).oninput = renderT;
  $(id).onchange = renderT;
});

$("tprint").onclick = () => {
  const pmsg = $("tprintmsg"); pmsg.textContent = "";
  const rows = getFilteredTreatments().slice().reverse();
  if(!rows.length){ msg(pmsg, "warn", "Pagal pasirinktus filtrus gydymo įrašų nerasta."); return; }

  const mode = $("tview-mode").value;
  const fId = $("tview-farm").value;
  const farm = fId ? loadA().farms[fId] : null;
  const m1 = $("tfrom").value, m2 = $("tto").value;
  const periodLabel = m1 ? (m2 && m2 !== m1 ? `${m1} – ${m2}` : m1) : "Visas laikotarpis";
  const sub = mode === "vet"
    ? "Veterinarijos gydytojo atliktų gydymų suvestinė"
    : (farm ? `Laikytojas: <b>${esc(farm.holder)}</b>${farm.holding ? ", valda: " + esc(farm.holding) : ""}` : "Visi ūkiai");

  let html = `<div class="p-page p-treat-journal">
    <h1>Gydomų gyvūnų registracijos žurnalas (VMVT įsakymo B1-457 1 priedas)</h1>
    <div class="p-meta">${sub} &nbsp;|&nbsp; Laikotarpis: <b>${esc(periodLabel)}</b> &nbsp;|&nbsp; Įrašų: <b>${rows.length}</b></div>
    <table><colgroup>
      <col style="width:3%"><col style="width:6%"><col style="width:10%"><col style="width:6%"><col style="width:5%"><col style="width:9%"><col style="width:6%"><col style="width:6%"><col style="width:6%"><col style="width:7%"><col style="width:13%"><col style="width:10%"><col style="width:5%"><col style="width:8%">
    </colgroup><thead><tr>
      <th>1. Eil. Nr.</th>
      <th>2. Data</th>
      <th>3. Laikytojas</th>
      <th>4. Rūšis, lytis</th>
      <th>5. Amžius</th>
      <th>6. Ženklinimo Nr.</th>
      <th>7. Požymių data</th>
      <th>8. Būklė</th>
      <th>9. Tyrimai</th>
      <th>10. Diagnozė</th>
      <th>11. Gydymas</th>
      <th>12. Išlauka</th>
      <th>13. Baigtis</th>
      <th>14. Gydytojas, parašas</th>
    </tr></thead><tbody>`;

  const duPrint = window.vetDiagnosesUdder;
  for(const t of rows){
    const isCancelled = isCancelledTreatment(t);
    const pQs = duPrint ? duPrint.normalizeUdderQuarters(t.udder_quarters || duPrint.parseUdderQuartersFromDiagnosis(t.diag)) : [];
    const diagHtml = (duPrint && pQs.length)
      ? `${esc(duPrint.stripUdderQuartersFromDiagnosis(t.diag) || t.diag || "")}${duPrint.createUdderMiniSvgHtml(pQs, 18)}`
      : esc(t.diag || "");
    const outcomeText = isCancelled && !/^at[šs]aukt/i.test(norm(t.outcome || "")) ? "Atšaukta" : (t.outcome || "");
    html += `<tr${isCancelled ? ' class="cancelled-row"' : ""}>
      <td>${esc(t.seq_no || "")}</td>
      <td>${esc(t.date || "")}</td>
      <td>${esc(t.holder_info || "")}</td>
      <td>${esc(t.species_sex || "")}</td>
      <td>${esc(t.age || "")}</td>
      <td>${esc(t.animal_num || "")}</td>
      <td>${esc(t.onset || "")}</td>
      <td>${esc(t.state || "")}</td>
      <td>${esc(t.tests || "")}</td>
      <td>${diagHtml}</td>
      <td>${esc(formatTreatmentMeds(t.meds, { omitWeight: true }))}</td>
      <td>${esc(formatTreatmentWithhold(t))}</td>
      <td>${esc(outcomeText)}</td>
      <td>${esc(t.vet || "")}</td>
    </tr>`;
  }
  html += `</tbody></table></div>`;

  $("print-sheet").innerHTML = html;
  window.print();
};

// ===== Automatinis „8. Sveikatos būklė“, „9. Tyrimai“ ir temperatūros normos valdymas =====
let tConditionManualOverride = false;
let tTestsManualOverride = false;

const QUICK_TEST_CHIPS = [
  "Bendras klinikinis tyrimas",
  "CMT testas",
  "Tešmens palpacija",
  "Rektinis tyrimas",
  "Ultragarsinis tyrimas (UG)",
  "Ketoninių kūnų testas",
  "Pieno bakteriologinis tyrimas",
  "Kraujo tyrimas",
  "Išmatų koprologinis tyrimas"
];

function splitQtyAcrossAnimals(totalQty, count){
  const n = Math.max(1, Math.floor(Number(count) || 1));
  const tot = Math.round((Number(totalQty) || 0) * 1000) / 1000;
  if(n === 1) return [tot];
  const base = Math.round((tot / n) * 1000) / 1000;
  const out = [];
  let acc = 0;
  for(let i = 0; i < n - 1; i++){
    out.push(base);
    acc = Math.round((acc + base) * 1000) / 1000;
  }
  const last = Math.max(0.001, Math.round((tot - acc) * 1000) / 1000);
  out.push(last);
  return out;
}

function parseBodyTemperature(tempInput, fallbackText = ""){
  const raw = String(tempInput ?? "").trim().replace(",", ".");
  if(raw){
    const m = raw.match(/(\d{2}(?:\.\d+)?)/);
    if(m){
      const v = Number(m[1]);
      if(Number.isFinite(v) && v >= 30 && v <= 45) return v;
    }
  }
  const fb = String(fallbackText ?? "").replace(/,/g, ".");
  if(fb){
    const m1 = fb.match(/(?:\b(?:t|temp\.?|temperat[uū]ra)\s*[=:]?\s*)(\d{2}(?:\.\d+)?)/i)
      || fb.match(/(\d{2}(?:\.\d+)?)\s*°\s*c\b/i);
    if(m1){
      const v = Number(m1[1]);
      if(Number.isFinite(v) && v >= 30 && v <= 45) return v;
    }
  }
  return null;
}

function getNormalTemperatureRange({ species = "", sex = "", breed = "", ageMonths: ageM = null, category = "" } = {}){
  const sp = String(species || "").toLowerCase();
  const cat = String(category || "").toLowerCase();
  const isCattle = /galvij|karv|bul|tely|verš|vers/.test(sp) || /^cattle/.test(cat);
  if(!isCattle) return null;

  const sx = String(sex || "").toLowerCase();
  const br = String(breed || "").toLowerCase();
  const m = Number(ageM);
  const hasAge = ageM !== null && ageM !== undefined && ageM !== "" && Number.isFinite(m) && m >= 0;

  if(/calv|verš|vers/.test(cat) || /verš|vers/.test(sp) || (hasAge && m < 12)){
    return { group: "Veršelis", min: 38.5, max: 39.5, note: "Norma veršeliui: 38,5–39,5 °C" };
  }
  if(/bull|bul/.test(cat) || /patin|bul/.test(sx)){
    return { group: "Bulius", min: 38.0, max: 39.0, note: "Norma buliui: 38,0–39,0 °C" };
  }
  if(/tely/.test(sp) || (hasAge && m >= 12 && m < 24)){
    return { group: "Telyčia", min: 38.0, max: 39.3, note: "Norma telyčiai: 38,0–39,3 °C" };
  }
  if(/beef|mėsin|mesin/.test(cat) || /limuzin|šarol|sarol|angus|hereford|aubrak|aubrac|simmental|galov|galloway|belg|mėsin|mesin|blond/.test(br)){
    return { group: "Suaugusi karvė (mėsinė)", min: 36.7, max: 39.1, note: "Norma mėsinei karvei: 36,7–39,1 °C" };
  }
  return { group: "Suaugusi karvė (pieninė)", min: 38.0, max: 39.3, note: "Norma pieninei karvei: 38,0–39,3 °C (≥ 39,5 °C – karščiavimas)" };
}

function isProphylaxisContext(diag = "", medTexts = []){
  const diagLow = String(diag || "").toLowerCase();
  const hasParasiticLesion = /(niež|niez|demodekoz|sarkoptoz|psoroptoz|grybel|trichofit)/i.test(diagLow);
  if(hasParasiticLesion) return false;
  const medLow = (Array.isArray(medTexts) ? medTexts.join(" ") : String(medTexts || "")).toLowerCase();
  const allLow = `${diagLow} ${medLow}`;
  return /(vakcin|dehelmint|dezinsekc|ektoparazit|nuo\s+erki|nuo\s+utėl|nuo\s+utel|nuo\s+musi|užtrūkin|uztrukin|užtruk|uztruk|ragų\s+šalin|ragu\s+salin|nuragin|kastrac|nagų\s+tvark|nagu\s+tvark|profilakt|ivermektin|ivermectin|doramektin|doramectin|eprinomektin|eprinomectin|deltametrin|deltamethrin|butox|pour[\s-]?on|orbeseal|bovaclox|\bdc\b)/i.test(allLow);
}

function isAntimicrobialTextOrCard(card, extraText = ""){
  if(card && (card.antimicrobial === true || card.isAntimicrobial === true)) return true;
  if(card && typeof isAntimicrobialCard === "function"){
    try{ if(isAntimicrobialCard(card)) return true; }catch(_){}
  }
  const hay = [
    card?.name || "",
    card?.activeSubstance || "",
    card?.leafletData?.active_substances || "",
    card?.leafletData?.atcvet || "",
    extraText || ""
  ].join(" ").toLowerCase();
  if(/\bqj01\b|\bqj51\b|\bqj54\b/i.test(hay)) return true;
  return /(amoksicilin|amoxicillin|penicilin|penicillin|ampicilin|kloksacilin|cloxacillin|ceftiofur|cefaleksin|cefalexin|cefquinom|cefkvinom|enrofloksacin|enrofloxacin|marbofloksacin|marbofloxacin|oksitetraciklin|oxytetracycline|doksiciklin|doxycycline|tetraciklin|tilozin|tylosin|tulathromycin|tulatromicin|florfenikol|florfenicol|gentamicin|streptomicin|neomicin|lincomic|linkomicin|sulfadiazin|sulfadimidin|trimetoprim|trimethoprim|antibiotik|antimikrob|bovaclox|naxcel|synulox|trimerazin|albiotic|mastijet|cobactan|draxxin|nuflor|baytril|shotapen|betamox|clamoxyl)/i.test(hay);
}

function suggestAnimalCondition({ tempC = null, diag = "", tests = "", comment = "", medTexts = [], hasAntimicrobial = false, isGroup = false } = {}){
  const t = (!isGroup && tempC !== null && tempC !== undefined && Number.isFinite(Number(tempC))) ? Number(tempC) : null;
  const clinicalLow = `${diag || ""} ${tests || ""} ${comment || ""}`.toLowerCase();
  const medJoined = Array.isArray(medTexts) ? medTexts.join(" ") : String(medTexts || "");
  const isAbx = Boolean(hasAntimicrobial) || isAntimicrobialTextOrCard(null, medJoined);

  // 1 (aukščiausias prioritetas): Kritiniai rodikliai -> Sunki (net jei profilaktika)
  if(t !== null && (t >= 40.5 || t <= 37.5)){
    return { condition: "Sunki", reason: `kritinė temp. ${String(t).replace(".", ",")} °C` };
  }
  if(/(parez|seps|guli|nesikel|apsinuodij|kolaps|šok|sok\b|kom[ao]\b|agonij)/i.test(clinicalLow)){
    return { condition: "Sunki", reason: "kritiniai požymiai" };
  }

  // 2: Karščiavimas / ūmi eiga -> Vidutinė (individualiame režime)
  if(!isGroup){
    if(t !== null && t >= 39.5 && t < 40.5){
      return { condition: "Vidutinė", reason: `karščiavimas ${String(t).replace(".", ",")} °C` };
    }
    if(/(ūmin|umin|bronchopneumon|pneumon|metrit|endometrit|karščiav|karsciav)/i.test(clinicalLow)){
      return { condition: "Vidutinė", reason: "ūmi eiga / karščiavimas" };
    }
    const catDiag = window.vetDiagnosesUdder?.findCatalogDiagnosisByText?.(diag);
    if(catDiag && catDiag.condition === "Vidutinė"){
      return { condition: "Vidutinė", reason: "pagal diagnozių katalogą" };
    }
  }

  // 3: Antibiotikų saugiklis — niekada automatiškai neparenka Kliniškai sveikas/sveiki
  if(isAbx){
    return { condition: "Patenkinama", reason: "antimikrobinis vaistas (saugiklis)" };
  }

  // 4: Profilaktika ir parazitų kontrolė (be antibiotikų ir be kritinių požymių)
  if(isProphylaxisContext(diag, medTexts)){
    return {
      condition: isGroup ? "Kliniškai sveiki" : "Kliniškai sveikas",
      reason: isGroup ? "grupinė profilaktika / parazitų kontrolė" : "profilaktika / parazitų kontrolė"
    };
  }

  // 5: Visi kiti atvejai -> Patenkinama
  return { condition: "Patenkinama", reason: isGroup ? "grupinis gydymas" : "" };
}

function getRecommendedQuickChips({ diag = "", medTexts = [], isGroup = false } = {}){
  const diagLow = String(diag || "").toLowerCase();
  if(/mastit/i.test(diagLow)){
    return ["Bendras klinikinis tyrimas", "Tešmens palpacija", "CMT testas", "Pieno bakteriologinis tyrimas"];
  }
  if(/(metrit|endometrit|placent|veršingum|versingum|kiaušid|kiausid)/i.test(diagLow)){
    return ["Bendras klinikinis tyrimas", "Rektinis tyrimas", "Ultragarsinis tyrimas (UG)"];
  }
  if(/(ketoz|parez|acidoz)/i.test(diagLow)){
    return ["Bendras klinikinis tyrimas", "Ketoninių kūnų testas", "Kraujo tyrimas"];
  }
  if(/(diar|viduriav|kopro|helmint|parazit|kokcid)/i.test(diagLow)){
    return ["Bendras klinikinis tyrimas", "Išmatų koprologinis tyrimas"];
  }
  if(isGroup || isProphylaxisContext(diag, medTexts)){
    return ["Bendras klinikinis tyrimas"];
  }
  return ["Bendras klinikinis tyrimas"];
}

function suggestPerformedTests({ diag = "", medTexts = [], isGroup = false } = {}){
  if(isGroup){
    if(isProphylaxisContext(diag, medTexts)){
      return { text: "Klinikinė grupės apžiūra prieš procedūrą", reason: "grupinė profilaktika" };
    }
    return { text: "Bendras klinikinis grupės tyrimas", reason: "grupinis gydymas" };
  }
  const diagLow = String(diag || "").toLowerCase();
  if(isProphylaxisContext(diag, medTexts)){
    return { text: "Klinikinė apžiūra prieš procedūrą", reason: "profilaktika" };
  }
  if(/mastit/i.test(diagLow)){
    return { text: "Bendras klinikinis tyrimas, tešmens palpacija, pieno apžiūra", reason: "mastitas" };
  }
  if(/(metrit|endometrit|placent|veršingum|versingum|kiaušid|kiausid)/i.test(diagLow)){
    return { text: "Bendras klinikinis tyrimas, rektinis tyrimas", reason: "reprodukcija / gimda" };
  }
  if(/(ketoz|parez|acidoz)/i.test(diagLow)){
    return { text: "Bendras klinikinis tyrimas, ekspres tyrimas", reason: "medžiagų apykaita" };
  }
  if(/(bronchopneumon|pneumon|kosul)/i.test(diagLow)){
    return { text: "Bendras klinikinis tyrimas, plaučių auskultacija", reason: "kvėpavimo takai" };
  }
  return { text: "Bendras klinikinis tyrimas", reason: "" };
}

function appendTestChipText(currentText, chipText){
  const chip = norm(chipText);
  if(!chip) return norm(currentText);
  const parts = String(currentText || "").split(",").map(s => s.trim()).filter(Boolean);
  if(parts.some(p => p.toLowerCase() === chip.toLowerCase())){
    return parts.join(", ");
  }
  parts.push(chip);
  return parts.join(", ");
}

function composePerformedTestsText(testsText, tempC = null){
  const base = norm(testsText);
  const t = tempC !== null && tempC !== undefined && Number.isFinite(Number(tempC)) ? Number(tempC) : null;
  if(t === null) return base;
  const tStr = String(t).replace(".", ",");
  if(/\(t°\s*\d{2}[.,]\d+\s*°\s*c\)|°\s*c/i.test(base)) return base;
  if(!base) return `t° ${tStr} °C`;
  return `${base} (t° ${tStr} °C)`;
}

function composeTreatmentStateText(condition, comment = "", tempC = null){
  const cond = norm(condition) || "Patenkinama";
  const comm = norm(comment);
  const t = tempC !== null && tempC !== undefined && Number.isFinite(Number(tempC)) ? Number(tempC) : null;
  const parts = [];
  const commStartsWithCond = comm && comm.toLowerCase().startsWith(cond.toLowerCase());
  if(!commStartsWithCond) parts.push(cond);
  if(t !== null && !/°\s*c|\bt\s*\d{2}/i.test(comm)){
    parts.push(`t ${String(t).replace(".", ",")} °C`);
  }
  if(comm) parts.push(comm);
  return parts.join(", ");
}

let tGroupModeManualOverride = false;

function renderQuickTestChips(recommendedList = [], currentTestsText = ""){
  const box = $("t-tests-chips");
  if(!box) return;
  const recSet = new Set((recommendedList || []).map(x => String(x).toLowerCase()));
  const chosenSet = new Set(String(currentTestsText || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean));
  if(box.childElementCount === 0){
    for(const label of QUICK_TEST_CHIPS){
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sec";
      btn.dataset.chipLabel = label;
      btn.textContent = `+ ${label}`;
      btn.onclick = () => {
        const inp = $("t-tests");
        if(!inp) return;
        inp.value = appendTestChipText(inp.value, label);
        tTestsManualOverride = true;
        updateTreatmentConditionAuto();
      };
      box.appendChild(btn);
    }
  }
  for(const btn of Array.from(box.children || [])){
    const lbl = btn.dataset?.chipLabel || "";
    const low = lbl.toLowerCase();
    const isChosen = chosenSet.has(low);
    const isRec = recSet.has(low);
    if(isChosen){
      btn.style.cssText = "padding:2px 7px;font-size:.76rem;border-radius:999px;background:#dcfce7;border:1px solid #16a34a;color:#166534;font-weight:600;";
    } else if(isRec){
      btn.style.cssText = "padding:2px 7px;font-size:.76rem;border-radius:999px;background:#eff6ff;border:1px solid #2563eb;color:#1d4ed8;font-weight:600;";
    } else {
      btn.style.cssText = "padding:2px 7px;font-size:.76rem;border-radius:999px;";
    }
  }
}

function updateTreatmentConditionAuto(){
  const isGroup = Array.isArray(tSelectedAnimals) && tSelectedAnimals.length > 1;

  // Grupinio režimo juosta, Temp. (°C) paslėpimas ir daugiskaitos parinktys
  const grpBox = $("t-group-mode-box");
  if(grpBox) grpBox.classList.toggle("hidden", !isGroup);
  const grpBadge = $("t-group-badge");
  if(grpBadge && isGroup) grpBadge.textContent = `Grupinis įrašas (pasirinkta: ${tSelectedAnimals.length} gyv.)`;
  const tempWrap = $("t-temp-wrap");
  if(tempWrap) tempWrap.classList.toggle("hidden", isGroup);
  if(isGroup && $("t-temp")) $("t-temp").value = "";

  const condEl = $("t-condition");
  const optHealthy = $("t-cond-opt-healthy");
  const optMixed = $("t-cond-opt-mixed");
  if(optHealthy){
    const prevVal = condEl ? condEl.value : "";
    const targetLabel = isGroup ? "Kliniškai sveiki" : "Kliniškai sveikas";
    optHealthy.value = targetLabel;
    optHealthy.textContent = targetLabel;
    if(condEl && (prevVal === "Kliniškai sveikas" || prevVal === "Kliniškai sveiki")){
      condEl.value = targetLabel;
    }
  }
  if(optMixed){
    optMixed.classList.toggle("hidden", !isGroup);
    if(!isGroup && condEl && condEl.value === "Įvairi"){
      condEl.value = "Patenkinama";
    }
  }

  const normBox = $("t-temp-norm");
  if(normBox){
    if(isGroup){
      normBox.textContent = "";
    } else {
      const aDb = loadA();
      const chosen = tSelectedAnimals.map(k => aDb.animals[k]).filter(Boolean);
      const first = chosen[0] || null;
      const ages = chosen.map(a => Number(ageMonths(a.birth_date))).filter(n => Number.isFinite(n) && n >= 0);
      const avgAge = ages.length ? ages.reduce((s,v)=>s+v,0) / ages.length : null;
      const range = getNormalTemperatureRange({
        species: first?.species || norm($("t-withhold-species")?.value),
        sex: chosen.length === 1 ? (first?.sex || "") : "",
        breed: chosen.map(a => a.breed).find(Boolean) || "",
        ageMonths: avgAge,
        category: norm($("t-animal-category")?.value)
      });
      normBox.textContent = range ? range.note : "";
    }
  }

  const mDb = loadM();
  const medTexts = [];
  let hasAntimicrobial = false;
  for(const r of (Array.isArray(tMedRows) ? tMedRows : [])){
    const b = r?.batchId ? mDb.batches?.[r.batchId] : null;
    if(!b) continue;
    medTexts.push(b.name || "");
    const card = b.med_key ? mDb.catalog?.[b.med_key] : null;
    if(isAntimicrobialTextOrCard(card, b.name || "")) hasAntimicrobial = true;
    if(card){
      if(card.name) medTexts.push(card.name);
      if(card.activeSubstance) medTexts.push(card.activeSubstance);
      if(card.leafletData?.active_substances) medTexts.push(String(card.leafletData.active_substances));
      if(card.leafletData?.indications) medTexts.push(String(card.leafletData.indications));
    }
  }

  const tempC = isGroup ? null : parseBodyTemperature($("t-temp")?.value, `${$("t-tests")?.value || ""} ${$("t-state")?.value || ""}`);
  const diagVal = $("t-diag")?.value || "";

  // Grupinio režimo numatytasis pasirinkimas: profilaktikai -> vienas bendras, gydymui / tęsimui / skirtingiems ketvirčiams -> po atskirą įrašą
  if(isGroup && !tGroupModeManualOverride){
    const duApi = window.vetDiagnosesUdder;
    let hasDifferingUdderQuarters = false;
    if(duApi && duApi.isUdderDiagnosis(diagVal)){
      const sigs = new Set(tSelectedAnimals.map(k => duApi.normalizeUdderQuarters(tUdderQuartersByAnimal[k]).join(",")));
      if(sigs.size > 1) hasDifferingUdderQuarters = true;
    }
    const isProph = !tContinueParentId && !hasAntimicrobial && !hasDifferingUdderQuarters && isProphylaxisContext(diagVal, medTexts);
    if(isProph){
      if($("t-group-mode-single")) $("t-group-mode-single").checked = true;
    } else {
      if($("t-group-mode-split")) $("t-group-mode-split").checked = true;
    }
  }

  // 8. Sveikatos būklė
  const hintEl = $("t-condition-hint");
  if(condEl){
    if(tConditionManualOverride){
      if(hintEl) hintEl.textContent = "Pasirinkta ranka (automatinis keitimas sustabdytas).";
    } else {
      const res = suggestAnimalCondition({
        tempC,
        diag: diagVal,
        tests: $("t-tests")?.value || "",
        comment: $("t-state")?.value || "",
        medTexts,
        hasAntimicrobial,
        isGroup
      });
      condEl.value = res.condition;
      if(hintEl) hintEl.textContent = res.reason ? `Automatiškai: ${res.condition} (${res.reason})` : "";
    }
  }

  // 9. Tyrimai ir rezultatai (v3.0 II etapas: neįrašoma automatiškai, tik paryškinami rekomenduojami Quick Chips)
  const testsEl = $("t-tests");
  const testsHint = $("t-tests-hint");
  const recChips = getRecommendedQuickChips({ diag: diagVal, medTexts, isGroup });
  renderQuickTestChips(recChips, testsEl ? testsEl.value : "");
  if(testsEl && testsHint){
    const explicitTemp = isGroup ? null : parseBodyTemperature($("t-temp")?.value, "");
    if(explicitTemp !== null){
      testsHint.textContent = `Į žurnalą: ${composePerformedTestsText(testsEl.value, explicitTemp)}`;
    } else if(!norm(testsEl.value)){
      testsHint.textContent = "Paspausk mėlynai paryškintus rekomenduojamus tyrimus arba įrašyk ranka.";
    } else {
      testsHint.textContent = "";
    }
  }

  // 13. Pradinė ligos baigtis (Gydoma vs Atlikta)
  const outEl = $("t-outcome");
  const outHint = $("t-outcome-hint");
  if(outEl && !tOutcomeManualOverride && typeof suggestInitialOutcome === "function"){
    const doses = computeTreatmentCourseMeta(tMedRows, "").planned_doses_count;
    const oRes = suggestInitialOutcome({
      diag: diagVal,
      medTexts,
      hasAntimicrobial,
      plannedDosesCount: doses,
      isContinuation: Boolean(tContinueParentId)
    });
    outEl.value = oRes.outcome;
    if(outHint) outHint.textContent = oRes.reason ? `Automatiškai: ${oRes.outcome} (${oRes.reason})` : "";
  }

  // Recidyvų istorija ir 60 d. įspėjimas (tik pasirinkus 1 gyvulį)
  if(typeof renderRelapsePanel === "function") renderRelapsePanel();
  // III etapas: adaptyvus diagnozių katalogas ir 4 dalių tešmens ketvirčių schema
  if(typeof renderDiagnosisCatalogUi === "function") renderDiagnosisCatalogUi();
  if(typeof renderUdderWidgetUi === "function") renderUdderWidgetUi();
}

if($("t-group-mode-single")) $("t-group-mode-single").onchange = () => { tGroupModeManualOverride = true; };
if($("t-group-mode-split")) $("t-group-mode-split").onchange = () => { tGroupModeManualOverride = true; };
if($("t-condition")){
  $("t-condition").onchange = () => {
    tConditionManualOverride = true;
    const hintEl = $("t-condition-hint");
    if(hintEl) hintEl.textContent = "Pasirinkta ranka (automatinis keitimas sustabdytas).";
  };
}
if($("t-tests")){
  $("t-tests").addEventListener("input", () => {
    tTestsManualOverride = true;
    updateTreatmentConditionAuto();
  });
}
["t-temp", "t-diag", "t-state", "t-animal-category", "t-withhold-species"].forEach(id => {
  const elNode = $(id);
  if(!elNode) return;
  elNode.addEventListener("input", updateTreatmentConditionAuto);
  elNode.addEventListener("change", updateTreatmentConditionAuto);
});
if($("t-tests-chips")) renderQuickTestChips();

window.vetAnimalCondition = Object.freeze({
  QUICK_TEST_CHIPS,
  splitQtyAcrossAnimals,
  parseBodyTemperature,
  getNormalTemperatureRange,
  isProphylaxisContext,
  isAntimicrobialTextOrCard,
  suggestAnimalCondition,
  getRecommendedQuickChips,
  suggestPerformedTests,
  appendTestChipText,
  composePerformedTestsText,
  composeTreatmentStateText
});

// ===== v3.0 I ETAPAS: Aktyvūs gydymai, grandininiai tęsiniai, atskiros pieno/mėsos išlaukos ir idempotentiškumas =====
let tContinueParentId = null;
let tContinueTargetAnimalNum = null;
let tOutcomeManualOverride = false;

function computeTreatmentCourseMeta(meds, fallbackFirstDoseAt = ""){
  const list = Array.isArray(meds) ? meds : [];
  let maxDoses = 1;
  let latestIso = fallbackFirstDoseAt || null;
  let latestMs = latestIso ? Date.parse(latestIso) : NaN;
  for(const m of list){
    if(!m) continue;
    let dCount = 1;
    if(typeof calcTreatmentDosesCount === "function"){
      dCount = calcTreatmentDosesCount(m.courseDays, m.intervalHours, m.courseMode || "days");
    } else {
      const cd = Number(m.courseDays);
      if(Number.isFinite(cd) && cd > 1) dCount = Math.round(cd);
    }
    if(dCount > maxDoses) maxDoses = dCount;
    const endIso = m.plannedLastDoseAt || m.firstDoseAt || fallbackFirstDoseAt || "";
    const endMs = Date.parse(endIso);
    if(Number.isFinite(endMs) && (!Number.isFinite(latestMs) || endMs > latestMs)){
      latestMs = endMs;
      latestIso = endIso;
    }
  }
  return {
    planned_doses_count: maxDoses,
    course_end_at: Number.isFinite(latestMs) ? latestIso : (fallbackFirstDoseAt || null)
  };
}

function classifyWithdrawalProductKind(product){
  const p = String(product || "").toLowerCase();
  if(/pien|milk/.test(p)) return "milk";
  if(/mės|mes|meat|subprod|skerden|audin/.test(p)) return "meat";
  return "general";
}

function computeWithdrawalEndIsoExact(baseIso, rule){
  if(!baseIso || !rule) return null;
  if(typeof withdrawalEndAt === "function"){
    const res = withdrawalEndAt(baseIso, rule);
    if(res) return res;
  }
  const dur = Number(rule.duration);
  const baseMs = Date.parse(baseIso);
  if(!Number.isFinite(dur) || dur < 0 || !Number.isFinite(baseMs)) return null;
  const addMs = (rule.unit === "hours" ? dur : dur * 24) * 3600000;
  return new Date(baseMs + addMs).toISOString();
}

function computeTreatmentWithdrawalSummary(meds, fallbackFirstDoseAt = ""){
  const list = Array.isArray(meds) ? meds : [];
  let milkUntil = null, milkUntilMs = NaN;
  let meatUntil = null, meatUntilMs = NaN;
  let milkKnown = false, milkUnknown = false, milkProhibited = false;
  let meatKnown = false, meatUnknown = false, meatProhibited = false;

  for(const m of list){
    if(!m) continue;
    const baseIso = m.plannedLastDoseAt || m.firstDoseAt || fallbackFirstDoseAt || "";
    const rules = Array.isArray(m.withdrawalRulesSnapshot) ? m.withdrawalRulesSnapshot : [];
    if(!rules.length || m.withdrawalStatus === "unknown"){
      if(!rules.length){
        milkUnknown = true;
        meatUnknown = true;
      }
    }
    for(const r of rules){
      if(!r) continue;
      const kind = classifyWithdrawalProductKind(r.product);
      const isProh = r.registryStatus === "prohibited" || r.prohibited === true;
      const hasDur = r.duration !== null && r.duration !== undefined && String(r.duration).trim() !== "" && Number.isFinite(Number(r.duration));
      const isUnk = r.registryStatus === "unknown" || (!isProh && !hasDur);

      const applyTo = kind === "general" ? ["milk", "meat"] : [kind];
      for(const target of applyTo){
        if(isProh){
          if(target === "milk") milkProhibited = true;
          else meatProhibited = true;
        } else if(isUnk){
          if(target === "milk") milkUnknown = true;
          else meatUnknown = true;
        } else {
          const endIso = computeWithdrawalEndIsoExact(baseIso, r);
          const endMs = endIso ? Date.parse(endIso) : NaN;
          if(target === "milk"){
            milkKnown = true;
            if(Number.isFinite(endMs) && (!Number.isFinite(milkUntilMs) || endMs > milkUntilMs)){
              milkUntilMs = endMs;
              milkUntil = endIso;
            }
          } else {
            meatKnown = true;
            if(Number.isFinite(endMs) && (!Number.isFinite(meatUntilMs) || endMs > meatUntilMs)){
              meatUntilMs = endMs;
              meatUntil = endIso;
            }
          }
        }
      }
    }
  }

  const milkStatus = milkProhibited ? "prohibited_lactating" : (milkUnknown ? "unknown" : (milkKnown ? "known" : "none"));
  const meatStatus = meatProhibited ? "prohibited" : (meatUnknown ? "unknown" : (meatKnown ? "known" : "none"));
  return {
    milk_withdrawal_until: milkUntil,
    milk_withdrawal_status: milkStatus,
    meat_withdrawal_until: meatUntil,
    meat_withdrawal_status: meatStatus
  };
}

function isCancelledUnusedMed(m){
  return Boolean(m && m.narcoticStatus === "cancelled" && m.narcoticActualUse !== "used");
}

function isCancelledTreatment(t){
  if(!t) return false;
  if(/^at[šs]aukt/i.test(norm(t.outcome || ""))) return true;
  const meds = Array.isArray(t.meds) ? t.meds : [];
  return meds.length > 0 && meds.every(isCancelledUnusedMed);
}

function aggregateChainWithdrawals(treatments){
  const list = Array.isArray(treatments) ? treatments : [];
  let milkUntil = null, milkMs = NaN, milkUnknown = false, milkProhibited = false, milkKnown = false;
  let meatUntil = null, meatMs = NaN, meatUnknown = false, meatProhibited = false, meatKnown = false;

  for(const t of list){
    if(!t || isCancelledTreatment(t)) continue;
    const hasSaved = Boolean(t.milk_withdrawal_status || t.meat_withdrawal_status);
    const w = hasSaved
      ? {
          milk_withdrawal_until: t.milk_withdrawal_until || null,
          milk_withdrawal_status: t.milk_withdrawal_status || "none",
          meat_withdrawal_until: t.meat_withdrawal_until || null,
          meat_withdrawal_status: t.meat_withdrawal_status || "none"
        }
      : computeTreatmentWithdrawalSummary(t.meds, t.firstDoseAt || (t.date ? t.date + "T12:00:00" : ""));

    if(w.milk_withdrawal_status === "prohibited_lactating") milkProhibited = true;
    if(w.milk_withdrawal_status === "unknown") milkUnknown = true;
    if(w.milk_withdrawal_until){
      milkKnown = true;
      const ms = Date.parse(w.milk_withdrawal_until);
      if(Number.isFinite(ms) && (!Number.isFinite(milkMs) || ms > milkMs)){
        milkMs = ms;
        milkUntil = w.milk_withdrawal_until;
      }
    }

    if(w.meat_withdrawal_status === "prohibited") meatProhibited = true;
    if(w.meat_withdrawal_status === "unknown") meatUnknown = true;
    if(w.meat_withdrawal_until){
      meatKnown = true;
      const ms = Date.parse(w.meat_withdrawal_until);
      if(Number.isFinite(ms) && (!Number.isFinite(meatMs) || ms > meatMs)){
        meatMs = ms;
        meatUntil = w.meat_withdrawal_until;
      }
    }
  }

  return {
    milk: {
      until: milkUntil,
      status: milkProhibited ? "prohibited_lactating" : (milkUnknown ? "unknown" : (milkKnown ? "known" : "none")),
      hasUnknown: milkUnknown,
      hasProhibited: milkProhibited
    },
    meat: {
      until: meatUntil,
      status: meatProhibited ? "prohibited" : (meatUnknown ? "unknown" : (meatKnown ? "known" : "none")),
      hasUnknown: meatUnknown,
      hasProhibited: meatProhibited
    }
  };
}

function fmtShortIsoDateTime(iso){
  if(!iso) return "";
  const d = new Date(iso);
  if(Number.isNaN(d.getTime())) return String(iso).slice(0, 16).replace("T", " ");
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatChainWithdrawalSummary(agg, nowMs = Date.now()){
  if(!agg) return "–";
  const fmtOne = (label, item, prohMsg, unkMsg) => {
    const parts = [];
    if(item.until){
      const ms = Date.parse(item.until);
      const expired = Number.isFinite(ms) && ms <= nowMs;
      parts.push(`${label}: iki ${fmtShortIsoDateTime(item.until)}${expired ? " (pasibaigė)" : ""}`);
    }
    if(item.hasProhibited) parts.push(prohMsg);
    if(item.hasUnknown) parts.push(unkMsg);
    return parts.join(" + ");
  };
  const m1 = fmtOne("Pienas", agg.milk, "🚫 Draudžiama melžiamoms karvėms", "⚠️ Pieno išlauka nežinoma");
  const m2 = fmtOne("Mėsa", agg.meat, "🚫 Draudžiama maistiniams gyvūnams", "⚠️ Mėsos išlauka nežinoma");
  return [m1, m2].filter(Boolean).join(" | ") || "–";
}

function suggestInitialOutcome({ diag = "", medTexts = [], hasAntimicrobial = false, plannedDosesCount = 1, isContinuation = false } = {}){
  if(isContinuation) return { outcome: "Gydoma", reason: "tęsiamas gydymas" };
  if(Number(plannedDosesCount) > 1) return { outcome: "Gydoma", reason: "kelių dozių kursas" };
  const medJoined = Array.isArray(medTexts) ? medTexts.join(" ") : String(medTexts || "");
  if(Boolean(hasAntimicrobial) || isAntimicrobialTextOrCard(null, medJoined)){
    return { outcome: "Gydoma", reason: "antimikrobinis gydymas" };
  }
  if(isProphylaxisContext(diag, medTexts)) return { outcome: "Atlikta", reason: "vienkartinė profilaktinė procedūra" };
  return { outcome: "Gydoma", reason: "ligos gydymas" };
}

function isTreatmentActiveStage1(t){
  if(!t || isCancelledTreatment(t)) return false;
  const o = norm(t.outcome || "").toLowerCase();
  if(!o) return true; // seni įrašai be baigties
  if(/^gydymas\s+t[ęe]siam/.test(o)) return false;
  if(/^gydom/.test(o)) return true;
  return false;
}

function needsOutcomeEvaluation(t, nowMs = Date.now()){
  if(!isTreatmentActiveStage1(t)) return false;
  if(!t.course_end_at) return false;
  const endMs = Date.parse(t.course_end_at);
  return Number.isFinite(endMs) && nowMs > endMs;
}

function commitContinuationCheck(tDb, draft){
  const list = Array.isArray(tDb?.treatments) ? tDb.treatments : [];
  if(draft?.idempotency_key && list.some(x => x && x.idempotency_key === draft.idempotency_key)){
    return { ok: false, duplicate: true, error: "Šis gydymo įrašas jau išsaugotas (dubliavimas sustabdytas)." };
  }
  if(draft?.parent_treatment_id){
    const parent = list.find(x => x && x.id === draft.parent_treatment_id);
    if(!parent){
      return { ok: false, error: "Nerastas ankstesnis gydymo etapas. Tęsinys neišsaugotas." };
    }
    const targetNum = draft.continueTargetAnimalNum ? norm(draft.continueTargetAnimalNum).toUpperCase() : "";
    const parentOpen = targetNum && typeof isTreatmentOutcomeOpenForAnimal === "function"
      ? isTreatmentOutcomeOpenForAnimal(parent, targetNum)
      : isTreatmentActiveStage1(parent);
    if(!parentOpen){
      return { ok: false, error: "Ankstesnis gydymo etapas jau nebėra aktyvus („Gydoma“), todėl tęsinio išsaugoti negalima." };
    }
    return { ok: true, parent };
  }
  return { ok: true, parent: null };
}

function updateContinueBannerUI(){
  const box = $("t-continue-banner");
  const txt = $("t-continue-banner-text");
  if(!box || !txt) return;
  if(!tContinueParentId){
    box.classList.add("hidden");
    txt.textContent = "";
    return;
  }
  const parent = (loadT().treatments || []).find(x => x && x.id === tContinueParentId);
  if(!parent){
    tContinueParentId = null;
    tContinueTargetAnimalNum = null;
    box.classList.add("hidden");
    return;
  }
  box.classList.remove("hidden");
  const whoRaw = tContinueTargetAnimalNum || parent.animal_num || "–";
  const who = typeof shortAnimalNumber === "function" ? shortAnimalNumber(whoRaw) : whoRaw;
  txt.textContent = `↻ Tęsiamas gydymas: Nr. ${parent.seq_no || "?"} (${parent.date || ""}, ${who}, ${parent.diag || "–"}). Išsaugojus šį tęsinį, ankstesnis etapas taps „Gydymas tęsiamas“.`;
}

function cancelTreatmentContinuation(){
  tContinueParentId = null;
  tContinueTargetAnimalNum = null;
  tUdderQuartersByAnimal = {};
  updateContinueBannerUI();
  updateTreatmentConditionAuto();
}

function startTreatmentContinuation(parentId, targetAnimalNum = ""){
  const parent = (loadT().treatments || []).find(x => x && x.id === parentId);
  if(!parent || !isTreatmentActiveStage1(parent)){
    alert("Šis gydymo įrašas jau nebėra aktyvus („Gydoma“).");
    return;
  }
  tContinueParentId = parent.id;
  tContinueTargetAnimalNum = targetAnimalNum ? norm(targetAnimalNum).toUpperCase() : null;
  tUdderQuartersByAnimal = {};
  if(typeof switchTab === "function") switchTab("treat");
  if($("t-farm") && parent.farm_id){
    $("t-farm").value = parent.farm_id;
    if(typeof syncTreatForm === "function") syncTreatForm();
  }
  const nums = tContinueTargetAnimalNum
    ? [tContinueTargetAnimalNum]
    : (typeof splitAnimalNumbers === "function" ? splitAnimalNumbers(parent.animal_num) : [norm(parent.animal_num)]);
  const aDb = loadA();
  const keys = nums.map(n => `${parent.farm_id}::${n}`).filter(k => aDb.animals && aDb.animals[k]);
  if(keys.length){
    tSelectedAnimals = keys;
    applySelectedAnimalsToForm();
    renderMultiAnimalPicker();
  } else {
    $("t-animal-num").value = tContinueTargetAnimalNum || parent.animal_num || "";
    $("t-species-sex").value = parent.species_sex || "";
    $("t-withhold-species").value = parent.withdrawalSpecies || "";
    $("t-age").value = parent.age || "";
  }
  if($("t-diag")) $("t-diag").value = parent.diag || "";
  const duApi = window.vetDiagnosesUdder;
  if(duApi){
    const pQs = duApi.normalizeUdderQuarters(parent.udder_quarters || duApi.parseUdderQuartersFromDiagnosis(parent.diag));
    if(pQs.length){
      const targetKey = keys.length === 1 ? keys[0] : "__single__";
      tUdderQuartersByAnimal[targetKey] = pQs;
    }
  }
  if($("t-outcome")) $("t-outcome").value = "Gydoma";
  tOutcomeManualOverride = false;
  updateContinueBannerUI();
  updateTreatmentConditionAuto();
  $("t-new-card")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}

function renderActiveTreatments(){
  const tbl = $("t-active-table");
  const emp = $("t-active-empty");
  const cnt = $("t-active-count");
  if(!tbl || !emp) return;
  const tDb = loadT();
  const mode = $("tview-mode")?.value || "farm";
  const fId = $("tview-farm")?.value || "";
  const active = (tDb.treatments || [])
    .filter(t => {
      if(!isTreatmentActiveStage1(t)) return false;
      if(mode === "farm" && fId && t.farm_id !== fId) return false;
      return true;
    })
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (Number(b.seq_no || 0) - Number(a.seq_no || 0)));

  if(cnt) cnt.textContent = active.length ? `(${active.length})` : "";
  emp.classList.toggle("hidden", active.length > 0);
  tbl.classList.toggle("hidden", !active.length);
  if(!active.length){
    tbl.textContent = "";
    return;
  }

  const nowMs = Date.now();
  tbl.textContent = "";
  const thead = el("thead"), hr = el("tr");
  ["Data / Nr.", "Veiksmai", "Gyvulys", "Diagnozė", "Vaistai", "Išlaukos (pienas / mėsa)"].forEach(h => hr.appendChild(el("th", h)));
  thead.appendChild(hr); tbl.appendChild(thead);
  const tb = el("tbody");

  for(const t of active){
    const tr = el("tr");
    const stageTag = t.parent_treatment_id ? " ↻" : "";
    const tdDate = el("td");
    tdDate.style.cssText = "padding:2px 6px;line-height:1.08;white-space:nowrap;";
    const dLine = el("div", t.date || "");
    dLine.style.cssText = "font-size:.86rem;font-weight:600;line-height:1.1;";
    const nLine = el("div", (isTreatmentDraft(t) ? "Juodraštis" : `Nr. ${t.seq_no || "?"}`) + stageTag);
    nLine.style.cssText = isTreatmentDraft(t)
      ? "font-size:.76rem;color:#1d4ed8;font-weight:600;line-height:1.08;"
      : "font-size:.78rem;color:var(--mut);line-height:1.08;";
    if(t.parent_treatment_id) nLine.title = "Gydymo tęsinys";
    tdDate.appendChild(dLine);
    tdDate.appendChild(nLine);
    tr.appendChild(tdDate);

    const tdAct = el("td");
    tdAct.style.cssText = "padding:2px 6px;white-space:nowrap;";
    const bar = el("div");
    bar.style.cssText = "display:flex;gap:4px;flex-wrap:nowrap;align-items:center;";
    const medNames = (t.meds || []).map(m => m.name || "");
    const hasAbx = isAntimicrobialTextOrCard(null, medNames.join(" "));
    const isProc = !hasAbx && isProphylaxisContext(t.diag, medNames);
    const doneLabel = isProc ? "Atlikta" : "Pasveiko";
    const btnDone = document.createElement("button");
    btnDone.type = "button";
    btnDone.style.cssText = "padding:2px 7px;font-size:.84rem;line-height:1.15;";
    btnDone.textContent = `✓ ${doneLabel}`;
    btnDone.onclick = () => {
      if(typeof setTreatmentOutcomeById === "function") setTreatmentOutcomeById(t.id, doneLabel);
    };
    const btnCont = document.createElement("button");
    btnCont.type = "button";
    btnCont.className = "sec";
    btnCont.style.cssText = "padding:2px 7px;font-size:.84rem;line-height:1.15;";
    btnCont.textContent = "↻ Tęsti";
    btnCont.title = "Tęsti gydymą";
    btnCont.onclick = () => startTreatmentContinuation(t.id);
    bar.appendChild(btnDone);
    bar.appendChild(btnCont);
    tdAct.appendChild(bar);
    tr.appendChild(tdAct);

    const tdNum = el("td");
    tdNum.style.cssText = "padding:2px 6px;line-height:1.08;";
    const numDiv = el("div", typeof shortAnimalNumber === "function" ? (shortAnimalNumber(t.animal_num) || "–") : (t.animal_num || "–"));
    numDiv.style.cssText = "font-weight:700;font-size:.96rem;line-height:1.1;";
    if(t.animal_num) tdNum.title = t.animal_num;
    tdNum.appendChild(numDiv);
    if(needsOutcomeEvaluation(t, nowMs)){
      const badge = el("div", "⏳ Reikia įvertinti baigtį");
      badge.style.cssText = "display:inline-block;margin-top:1px;padding:0 5px;border-radius:999px;background:#fef3c7;color:#92400e;font-size:.75rem;font-weight:600;line-height:1.15;";
      tdNum.appendChild(badge);
    }
    tr.appendChild(tdNum);

    const tdDiag = el("td");
    tdDiag.style.cssText = "padding:2px 6px;font-size:.94rem;line-height:1.15;";
    const duMini = window.vetDiagnosesUdder;
    const activeQs = duMini ? duMini.normalizeUdderQuarters(t.udder_quarters || duMini.parseUdderQuartersFromDiagnosis(t.diag)) : [];
    const baseDiag = duMini && activeQs.length ? (duMini.stripUdderQuartersFromDiagnosis(t.diag) || t.diag || "–") : (t.diag || "–");
    tdDiag.appendChild(document.createTextNode(baseDiag));
    const miniSvg = duMini && activeQs.length ? duMini.createUdderMiniSvg(activeQs) : null;
    if(miniSvg){
      tdDiag.appendChild(miniSvg);
      tdDiag.title = `${baseDiag} (${duMini.formatUdderQuartersText(activeQs)})`;
    }
    tr.appendChild(tdDiag);

    const tdMeds = el("td", formatTreatmentMeds(t.meds, { omitWeight: true }));
    tdMeds.style.cssText = "padding:2px 6px;font-size:.94rem;line-height:1.15;";
    tr.appendChild(tdMeds);

    const chainAgg = aggregateChainWithdrawals([t]);
    const tdWh = el("td", formatChainWithdrawalSummary(chainAgg, nowMs));
    tdWh.style.cssText = "padding:2px 6px;font-size:.94rem;line-height:1.15;";
    tr.appendChild(tdWh);
    tb.appendChild(tr);
  }
  tbl.appendChild(tb);
}

// ===== Gydymų juodraščiai (be VMVT numerio iki patvirtinimo žurnalui) =====
function isTreatmentDraft(t){
  return Boolean(t && t.journal_status === "draft");
}

function reverseBatchMovement(mDb, mv){
  if(!mDb || !mDb.batches || !mv || !mv.batch) return;
  const b = mDb.batches[mv.batch];
  if(!b) return;
  const addQty = Math.abs(Number(mv.qty) || 0);
  if(addQty > 0){
    b.qty_left = Math.round(((Number(b.qty_left) || 0) + addQty) * 1000) / 1000;
  }
  if(Array.isArray(mv.vialAllocations) && Array.isArray(b.openedVials)){
    for(const a of mv.vialAllocations){
      if(!a || !a.vialId) continue;
      const idx = b.openedVials.findIndex(v => v && v.id === a.vialId);
      if(idx < 0) continue;
      const vial = b.openedVials[idx];
      const take = Number(a.take) || 0;
      const cap = Number(vial.capacity) || 0;
      if(a.type === "new" && cap > 0 && Math.abs((Number(vial.qty_left) || 0) + take - cap) <= 0.002){
        b.openedVials.splice(idx, 1);
      } else {
        const nextLeft = Math.round(((Number(vial.qty_left) || 0) + take) * 1000) / 1000;
        vial.qty_left = cap > 0 ? Math.min(cap, nextLeft) : nextLeft;
        if(vial.qty_left > 0.0005 && vial.status === "empty"){
          vial.status = "open";
          delete vial.emptied_at;
        }
      }
    }
  }
}

function removeDraftTreatmentData(tDb, mDb, nDb, treatmentId){
  const list = Array.isArray(tDb?.treatments) ? tDb.treatments : [];
  const idx = list.findIndex(x => x && x.id === treatmentId);
  if(idx < 0) return { ok: false, error: "Gydymo juodraštis nerastas." };
  const t = list[idx];
  if(!isTreatmentDraft(t)){
    return { ok: false, error: "Jau patvirtinto (sunumeruoto) VMVT žurnalo įrašo ištrinti negalima." };
  }
  const hasApprovedNarc = (Array.isArray(t.meds) ? t.meds : []).some(m => m && m.kind === "narkotinis" && m.narcoticStatus === "approved");
  if(hasApprovedNarc){
    return { ok: false, error: "Šio juodraščio negalima tiesiog ištrinti, nes jame yra jau patvirtintas narkotinio vaisto nurašymas. Pirmiausia atšauk jį skirtuke „Narkotiniai“." };
  }
  let reversedMovementsCount = 0;
  if(mDb && Array.isArray(mDb.movements)){
    const keepMovs = [];
    for(const mv of mDb.movements){
      if(mv && mv.treatment_id === treatmentId && mv.type === "nurašymas"){
        reverseBatchMovement(mDb, mv);
        reversedMovementsCount++;
      } else {
        keepMovs.push(mv);
      }
    }
    mDb.movements = keepMovs;
  }
  if(nDb){
    if(Array.isArray(nDb.pending)) nDb.pending = nDb.pending.filter(p => !p || p.treatment_id !== treatmentId);
    if(Array.isArray(nDb.withdrawals)) nDb.withdrawals = nDb.withdrawals.filter(w => !w || w.treatment_id !== treatmentId);
  }
  list.splice(idx, 1);
  if(t.parent_treatment_id){
    const stillHasChild = list.some(x => x && x.parent_treatment_id === t.parent_treatment_id);
    if(!stillHasChild){
      const parent = list.find(x => x && x.id === t.parent_treatment_id);
      if(parent && /^gydymas\s+t[ęe]siam/i.test(norm(parent.outcome || ""))){
        parent.outcome = "Gydoma";
        parent.outcome_date = null;
      }
    }
  }
  return { ok: true, removed: t, reversedMovementsCount };
}

function finalizeTreatmentDraftsData(tDb, mDb, nDb, opts = {}){
  const list = Array.isArray(tDb?.treatments) ? tDb.treatments : [];
  const idsSet = Array.isArray(opts.ids) && opts.ids.length ? new Set(opts.ids) : null;
  const upToDate = norm(opts.upToDate || "");
  const farmId = norm(opts.farmId || "");
  const nowIso = opts.nowIso || new Date().toISOString();

  const targets = list.filter(t => {
    if(!isTreatmentDraft(t)) return false;
    if(idsSet) return idsSet.has(t.id);
    if(farmId && t.farm_id !== farmId) return false;
    if(upToDate && (t.date || "") > upToDate) return false;
    return true;
  });
  if(!targets.length) return { ok: true, count: 0, assigned: [] };

  targets.sort((a, b) =>
    String(a.date || "").localeCompare(String(b.date || ""))
    || String(a.created_at || "").localeCompare(String(b.created_at || ""))
    || String(a.id || "").localeCompare(String(b.id || ""))
  );

  const maxSeqByKey = new Map();
  for(const t of list){
    if(!t || isTreatmentDraft(t)) continue;
    const yr = String(t.date || "").slice(0, 4);
    const key = `${t.farm_id || ""}::${yr}`;
    const cur = maxSeqByKey.get(key) || 0;
    const s = Number(t.seq_no) || 0;
    if(s > cur) maxSeqByKey.set(key, s);
  }

  const assignedMap = new Map();
  const assigned = [];
  for(const t of targets){
    const yr = String(t.date || "").slice(0, 4);
    const key = `${t.farm_id || ""}::${yr}`;
    const nextSeq = (maxSeqByKey.get(key) || 0) + 1;
    maxSeqByKey.set(key, nextSeq);
    t.seq_no = nextSeq;
    t.journal_status = "finalized";
    t.finalized_at = nowIso;
    assignedMap.set(t.id, nextSeq);
    assigned.push({ id: t.id, farm_id: t.farm_id, date: t.date, seq_no: nextSeq });
  }

  if(mDb && Array.isArray(mDb.movements)){
    for(const mv of mDb.movements){
      if(mv && mv.treatment_id && assignedMap.has(mv.treatment_id)){
        mv.seq_no = assignedMap.get(mv.treatment_id);
      }
    }
  }
  if(nDb){
    for(const p of (nDb.pending || [])){
      if(p && p.treatment_id && assignedMap.has(p.treatment_id)) p.seq_no = assignedMap.get(p.treatment_id);
    }
    for(const w of (nDb.withdrawals || [])){
      if(w && w.treatment_id && assignedMap.has(w.treatment_id)) w.seq_no = assignedMap.get(w.treatment_id);
    }
  }
  return { ok: true, count: assigned.length, assigned };
}

function updateDraftEditBannerUI(){
  const banner = $("t-draft-edit-banner");
  const txt = $("t-draft-edit-banner-text");
  if(!banner || !txt) return;
  if(!tEditingDraftId){
    banner.classList.add("hidden");
    txt.textContent = "";
    return;
  }
  const t = (loadT().treatments || []).find(x => x && x.id === tEditingDraftId);
  if(!t || !isTreatmentDraft(t)){
    tEditingDraftId = null;
    banner.classList.add("hidden");
    txt.textContent = "";
    return;
  }
  const who = typeof shortAnimalNumber === "function" ? shortAnimalNumber(t.animal_num) : (t.animal_num || "–");
  txt.textContent = `✏️ Taisomas gydymo juodraštis: ${t.date || ""} • gyvulys ${who} • ${t.diag || "–"}. Išsaugojus pakeitimus, vaistų likučiai bus perskaičiuoti automatiškai.`;
  banner.classList.remove("hidden");
}

function cancelEditDraftTreatment(){
  tEditingDraftId = null;
  tDraft = null;
  if($("t-review-card")) $("t-review-card").classList.add("hidden");
  updateDraftEditBannerUI();
}

function startEditDraftTreatment(treatmentId){
  const tDb = loadT();
  const t = (tDb.treatments || []).find(x => x && x.id === treatmentId);
  if(!t || !isTreatmentDraft(t)){
    alert("Taisyti galima tik nepatvirtintus gydymo juodraščius.");
    return;
  }
  if((t.meds || []).some(m => m && m.kind === "narkotinis" && m.narcoticStatus === "approved")){
    alert("Šio juodraščio taisyti negalima, nes jame yra jau patvirtintas narkotinio vaisto nurašymas. Pirmiausia atšauk jį skirtuke „Narkotiniai“.");
    return;
  }
  tContinueParentId = t.parent_treatment_id || null;
  tContinueTargetAnimalNum = null;
  tEditingDraftId = t.id;
  tDraft = null;
  closeDraftFinalizeConfirm();
  if($("t-review-card")) $("t-review-card").classList.add("hidden");

  if($("t-farm") && t.farm_id){
    $("t-farm").value = t.farm_id;
    if(typeof syncTreatForm === "function") syncTreatForm();
  }
  if($("t-date") && t.date) $("t-date").value = t.date;
  if($("t-dose-time") && t.firstDoseAt && String(t.firstDoseAt).includes("T")){
    const mTime = String(t.firstDoseAt).match(/T(\d{2}:\d{2})/);
    if(mTime) $("t-dose-time").value = mTime[1];
  }
  if($("t-onset")) $("t-onset").value = t.onset || t.date || todayStr();

  const aDb = loadA();
  const nums = typeof splitAnimalNumbers === "function" ? splitAnimalNumbers(t.animal_num) : [norm(t.animal_num)].filter(Boolean);
  tSelectedAnimals = nums.map(n => `${t.farm_id}::${n}`).filter(k => aDb.animals && aDb.animals[k]);
  if(typeof renderMultiAnimalPicker === "function") renderMultiAnimalPicker();

  if($("t-animal-num")) $("t-animal-num").value = t.animal_num || "";
  if($("t-species-sex")) $("t-species-sex").value = t.species_sex || "";
  if($("t-withhold-species")) $("t-withhold-species").value = t.withdrawalSpecies || "";
  if($("t-animal-category")) $("t-animal-category").value = t.animalCategory || "";
  if($("t-age")) $("t-age").value = t.age || "";
  if($("t-state")) $("t-state").value = t.state || "";
  if($("t-tests")) $("t-tests").value = t.tests || "";
  if($("t-diag")) $("t-diag").value = t.diag || "";
  if($("t-withhold")) $("t-withhold").value = t.withhold || "";
  if($("t-outcome")) $("t-outcome").value = t.outcome || "Gydoma";
  if($("t-vet") && t.vet) $("t-vet").value = t.vet;
  tOutcomeManualOverride = true;
  tConditionManualOverride = true;
  tTestsManualOverride = true;

  if(Array.isArray(t.udder_quarters) && t.udder_quarters.length){
    const k = tSelectedAnimals.length === 1 ? tSelectedAnimals[0] : "__single__";
    tUdderQuartersByAnimal = { [k]: t.udder_quarters.slice() };
  } else {
    tUdderQuartersByAnimal = {};
  }

  tMedRows = (t.meds || []).map(m => ({
    batchId: m.batchId || "",
    qty: m.qty !== undefined && m.qty !== null ? String(m.qty) : "",
    dose: m.dose || "",
    route: m.route || "",
    course: m.course || "",
    courseDays: m.courseDays !== undefined && m.courseDays !== null ? String(m.courseDays) : "",
    courseMode: m.courseMode === "doses" ? "doses" : "days",
    intervalHours: m.intervalHours !== undefined && m.intervalHours !== null ? String(m.intervalHours) : "",
    vialChoice: m.vialChoice || "auto",
    vialOpenedAt: m.vialOpenedAt || "",
    handoverToKeeper: Boolean(m.handoverToKeeper),
    cascadeEnabled: Boolean(m.cascade && m.cascade.enabled),
    cascadeReason: (m.cascade && m.cascade.reason) || "",
    cascadeMode: (m.cascade && m.cascade.mode) || "x15",
    withdrawalRulesDraft: Array.isArray(m.withdrawalRulesSnapshot)
      ? m.withdrawalRulesSnapshot.map(r => ({ ...r, duration: r.duration === null || r.duration === undefined ? "" : String(r.duration) }))
      : null,
    withdrawalRuleContext: Array.isArray(m.withdrawalRulesSnapshot)
      ? [m.med_key || "", normalizeWithdrawalMatch(t.withdrawalSpecies || ""), normalizeWithdrawalMatch(m.route || "")].join("|")
      : ""
  }));
  renderTreatMedRows();
  if(typeof renderUdderSelectorUI === "function") renderUdderSelectorUI();
  updateContinueBannerUI();
  updateDraftEditBannerUI();
  $("t-new-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function deleteDraftTreatment(treatmentId){
  closeDraftFinalizeConfirm();
  const tDb = loadT();
  const t = (tDb.treatments || []).find(x => x && x.id === treatmentId);
  if(!t || !isTreatmentDraft(t)){
    alert("Ištrinti galima tik nepatvirtintus gydymo juodraščius.");
    return;
  }
  const who = typeof shortAnimalNumber === "function" ? shortAnimalNumber(t.animal_num) : (t.animal_num || "–");
  if(!confirm(`Ištrinti gydymo juodraštį (${t.date || ""}, gyvulys ${who}, ${t.diag || "–"})?\n\nĮrašas dings iš visur (gyvulio kortelės, išlaukų ir ataskaitų), o paprasti vaistai grįš atgal į sandėlio likučius.`)) return;

  const mDb = loadM(), nDb = loadN();
  const res = removeDraftTreatmentData(tDb, mDb, nDb, treatmentId);
  if(!res.ok){
    alert(res.error || "Nepavyko ištrinti juodraščio.");
    return;
  }
  try{
    persistMany([[STORE_M, mDb], [STORE_T, tDb], [STORE_N, nDb]]);
  }catch(e){
    alert("Nepavyko išsaugoti pakeitimų: " + e.message);
    return;
  }
  if(tEditingDraftId === treatmentId) cancelEditDraftTreatment();
  msg($("t-drafts-msg"), "ok", `Juodraštis (${t.date || ""}, gyvulys ${who}) ištrintas, vaistai grąžinti į sandėlio likučius.`);
  renderM();
  renderT();
  renderN();
  if(typeof renderA === "function") renderA();
  if(typeof renderAnimalCard === "function" && typeof activeAnimalCardKey === "string" && activeAnimalCardKey){
    renderAnimalCard(activeAnimalCardKey);
  }
}

let tPendingDraftFinalize = null;

function isDraftConfirmPhraseValid(text){
  return String(text || "").trim().toLowerCase().replace(/\s+/g, " ") === "tikrai taip";
}

function closeDraftFinalizeConfirm(){
  tPendingDraftFinalize = null;
  const box = $("t-drafts-confirm-box");
  if(box) box.classList.add("hidden");
  const inp = $("t-drafts-confirm-input");
  if(inp) inp.value = "";
  const okBtn = $("t-drafts-confirm-ok");
  if(okBtn) okBtn.disabled = true;
  const errEl = $("t-drafts-confirm-err");
  if(errEl) errEl.textContent = "";
}

function executePendingDraftFinalize(){
  if(!tPendingDraftFinalize) return;
  const inp = $("t-drafts-confirm-input");
  const errEl = $("t-drafts-confirm-err");
  const typed = inp ? inp.value : "";
  if(!isDraftConfirmPhraseValid(typed)){
    if(errEl) errEl.textContent = "Įrašyk tiksliai: tikrai taip";
    if(inp && typeof inp.focus === "function") inp.focus();
    return;
  }
  const { opts } = tPendingDraftFinalize;
  const tDb = loadT(), mDb = loadM(), nDb = loadN();
  const res = finalizeTreatmentDraftsData(tDb, mDb, nDb, opts);
  if(!res.ok || !res.count){
    closeDraftFinalizeConfirm();
    msg($("t-drafts-msg"), "warn", res.error || "Nepavyko patvirtinti juodraščių.");
    return;
  }
  try{
    persistMany([[STORE_M, mDb], [STORE_T, tDb], [STORE_N, nDb]]);
  }catch(e){
    alert("Nepavyko išsaugoti patvirtinimo: " + e.message);
    return;
  }
  closeDraftFinalizeConfirm();
  if(tEditingDraftId && res.assigned.some(a => a.id === tEditingDraftId)) cancelEditDraftTreatment();
  const numsSummary = res.assigned.length <= 5
    ? res.assigned.map(a => `Nr. ${a.seq_no} (${a.date})`).join(", ")
    : `Nr. ${res.assigned[0].seq_no}–${res.assigned[res.assigned.length - 1].seq_no}`;
  msg($("t-drafts-msg"), "ok", `Patvirtinta žurnalui: ${res.count} įr. (${numsSummary}). Įrašai perkelti į oficialų VMVT žurnalą.`);
  renderM();
  renderT();
  renderN();
  if(typeof renderA === "function") renderA();
  if(typeof renderAnimalCard === "function" && typeof activeAnimalCardKey === "string" && activeAnimalCardKey){
    renderAnimalCard(activeAnimalCardKey);
  }
}

function finalizeTreatmentDraftsUI(mode){
  const tDb = loadT();
  const viewMode = $("tview-mode")?.value || "farm";
  const farmId = viewMode === "farm" ? ($("tview-farm")?.value || "") : "";
  let opts = {};
  if(mode === "selected"){
    const ids = [...document.querySelectorAll("#t-drafts-table input.t-draft-chk:checked")].map(el => el.value).filter(Boolean);
    if(!ids.length){
      closeDraftFinalizeConfirm();
      msg($("t-drafts-msg"), "warn", "Pažymėk bent vieną juodraštį varnele.");
      return;
    }
    opts = { ids };
  } else {
    const upTo = $("t-drafts-upto")?.value || todayStr();
    opts = { upToDate: upTo, farmId };
  }
  const previewCount = (tDb.treatments || []).filter(t => {
    if(!isTreatmentDraft(t)) return false;
    if(opts.ids) return opts.ids.includes(t.id);
    if(opts.farmId && t.farm_id !== opts.farmId) return false;
    if(opts.upToDate && (t.date || "") > opts.upToDate) return false;
    return true;
  }).length;
  if(!previewCount){
    closeDraftFinalizeConfirm();
    msg($("t-drafts-msg"), "warn", "Nėra juodraščių, atitinkančių pasirinktą datą ar pažymėjimą.");
    return;
  }
  const scopeTxt = opts.ids
    ? `${previewCount} pažymėtus juodraščius`
    : `${previewCount} juodraščius iki ${opts.upToDate}`;

  const box = $("t-drafts-confirm-box");
  if(!box){
    const typed = typeof prompt === "function"
      ? prompt(`Patvirtinti ${scopeTxt} oficialiam VMVT gydymų žurnalui?\n\nĮrašai bus chronologiškai sunumeruoti ir užrakinti žurnale.\nNorėdamas patvirtinti, įrašyk: tikrai taip`)
      : "";
    if(!isDraftConfirmPhraseValid(typed)){
      msg($("t-drafts-msg"), "warn", "Patvirtinimas atšauktas – reikia įrašyti „tikrai taip“.");
      return;
    }
    tPendingDraftFinalize = { opts, scopeTxt };
    const mDb = loadM(), nDb = loadN();
    const res = finalizeTreatmentDraftsData(tDb, mDb, nDb, opts);
    tPendingDraftFinalize = null;
    if(!res.ok || !res.count){ msg($("t-drafts-msg"), "warn", res.error || "Nepavyko patvirtinti juodraščių."); return; }
    try{ persistMany([[STORE_M, mDb], [STORE_T, tDb], [STORE_N, nDb]]); }catch(e){ alert("Nepavyko išsaugoti patvirtinimo: " + e.message); return; }
    renderM(); renderT(); renderN();
    return;
  }

  tPendingDraftFinalize = { opts, scopeTxt };
  if($("t-drafts-msg")) $("t-drafts-msg").textContent = "";
  const txtEl = $("t-drafts-confirm-text");
  if(txtEl){
    txtEl.textContent = `Patvirtinti ${scopeTxt} oficialiam VMVT gydymų žurnalui? Įrašai bus chronologiškai sunumeruoti pagal datą ir užrakinti žurnale.`;
  }
  const inp = $("t-drafts-confirm-input");
  if(inp) inp.value = "";
  const okBtn = $("t-drafts-confirm-ok");
  if(okBtn) okBtn.disabled = true;
  const errEl = $("t-drafts-confirm-err");
  if(errEl) errEl.textContent = "";
  box.classList.remove("hidden");
  if(typeof box.scrollIntoView === "function"){
    try{ box.scrollIntoView({ behavior: "smooth", block: "center" }); }catch(_){}
  }
  if(inp && typeof inp.focus === "function") inp.focus();
}

function renderTreatmentDrafts(){
  const card = $("t-drafts-card");
  const tbl = $("t-drafts-table");
  const emp = $("t-drafts-empty");
  const cnt = $("t-drafts-count");
  if(!card || !tbl || !emp) return;

  const tDb = loadT();
  const farmsMap = loadA().farms || {};
  const viewMode = $("tview-mode")?.value || "farm";
  const fId = viewMode === "farm" ? ($("tview-farm")?.value || "") : "";
  const voiceFilter = $("t-drafts-voice-filter")?.value || "all";
  const drafts = (tDb.treatments || [])
    .filter(t => {
      if(!isTreatmentDraft(t)) return false;
      if(fId && t.farm_id !== fId) return false;
      if(voiceFilter === "voice" && t.input_source !== "voice") return false;
      return true;
    })
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")) || String(a.created_at || "").localeCompare(String(b.created_at || "")));

  const wfMode = getTreatmentWorkflowMode(tDb);
  const totalDrafts = (tDb.treatments || []).filter(isTreatmentDraft).length;
  card.classList.toggle("hidden", wfMode === "direct" && totalDrafts === 0);

  if(cnt) cnt.textContent = drafts.length ? `(${drafts.length})` : "";
  emp.classList.toggle("hidden", drafts.length > 0);
  tbl.classList.toggle("hidden", !drafts.length);
  if(!drafts.length){
    tbl.textContent = "";
    return;
  }

  tbl.textContent = "";
  const thead = el("thead"), hr = el("tr");
  const thChk = el("th");
  const chkAll = document.createElement("input");
  chkAll.type = "checkbox";
  chkAll.title = "Pažymėti visus";
  chkAll.style.width = "auto";
  chkAll.onchange = () => {
    tbl.querySelectorAll("input.t-draft-chk").forEach(c => { c.checked = chkAll.checked; });
  };
  thChk.appendChild(chkAll);
  hr.appendChild(thChk);
  ["Data", "Ūkis", "Gyvulys", "Diagnozė", "Vaistai", "Baigtis", "Veiksmai"].forEach(h => hr.appendChild(el("th", h)));
  thead.appendChild(hr);
  tbl.appendChild(thead);

  const tb = el("tbody");
  const duMini = window.vetDiagnosesUdder;
  for(const t of drafts){
    const tr = el("tr");
    const tdChk = el("td");
    const chk = document.createElement("input");
    chk.type = "checkbox";
    chk.className = "t-draft-chk";
    chk.value = t.id;
    chk.style.width = "auto";
    tdChk.appendChild(chk);
    tr.appendChild(tdChk);

    const tdDate = el("td");
    tdDate.style.whiteSpace = "nowrap";
    tdDate.appendChild(document.createTextNode(t.date || ""));
    if(t.input_source === "voice"){
      const vb = el("div", "🎤 Balsu");
      vb.style.cssText = "display:inline-block;margin-left:5px;padding:0 5px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-size:.72rem;font-weight:600;";
      if(t.voice_transcript) vb.title = `Padiktuota: ${t.voice_transcript}`;
      tdDate.appendChild(vb);
    }
    tr.appendChild(tdDate);

    const farmName = (t.farm_id && farmsMap[t.farm_id]?.shortName) ? norm(farmsMap[t.farm_id].shortName) : (t.holder_info || "–");
    const tdFarm = el("td", farmName);
    if(t.holder_info) tdFarm.title = t.holder_info;
    tr.appendChild(tdFarm);

    const tdAnim = el("td", typeof shortAnimalNumber === "function" ? (shortAnimalNumber(t.animal_num) || "–") : (t.animal_num || "–"));
    tdAnim.style.fontWeight = "600";
    if(t.animal_num) tdAnim.title = t.animal_num;
    tr.appendChild(tdAnim);

    const tdDiag = el("td");
    const qs = duMini ? duMini.normalizeUdderQuarters(t.udder_quarters || duMini.parseUdderQuartersFromDiagnosis(t.diag)) : [];
    const baseDiag = duMini && qs.length ? (duMini.stripUdderQuartersFromDiagnosis(t.diag) || t.diag || "–") : (t.diag || "–");
    tdDiag.appendChild(document.createTextNode(baseDiag));
    if(duMini && qs.length){
      const svg = duMini.createUdderMiniSvg(qs);
      if(svg) tdDiag.appendChild(svg);
    }
    tr.appendChild(tdDiag);

    tr.appendChild(el("td", formatTreatmentMeds(t.meds, { omitWeight: true })));
    tr.appendChild(el("td", t.outcome || "Gydoma"));

    const tdAct = el("td");
    tdAct.style.whiteSpace = "nowrap";
    const bar = el("div");
    bar.style.cssText = "display:flex;gap:4px;flex-wrap:nowrap;";
    const btnEdit = document.createElement("button");
    btnEdit.type = "button";
    btnEdit.className = "sec";
    btnEdit.style.cssText = "padding:2px 7px;font-size:.8rem;";
    btnEdit.textContent = "Taisyti";
    btnEdit.onclick = () => startEditDraftTreatment(t.id);
    const btnDel = document.createElement("button");
    btnDel.type = "button";
    btnDel.className = "danger";
    btnDel.style.cssText = "padding:2px 7px;font-size:.8rem;";
    btnDel.textContent = "Ištrinti";
    btnDel.onclick = () => deleteDraftTreatment(t.id);
    bar.appendChild(btnEdit);
    bar.appendChild(btnDel);
    tdAct.appendChild(bar);
    tr.appendChild(tdAct);
    tb.appendChild(tr);
  }
  tbl.appendChild(tb);
}

// ===== Administratoriaus nustatymai (slaptažodis + 3 darbo režimai) =====
let tAdminUnlocked = false;

function hashAdminPin(pin){
  const s = "vvv-admin-v1::" + String(pin || "");
  let h1 = 0xdeadbeef ^ s.length;
  let h2 = 0x41c6ce57 ^ s.length;
  for(let i = 0; i < s.length; i++){
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return "v1:" + (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

function getTreatmentAdminSettings(tDb){
  const db = tDb || (typeof loadT === "function" ? loadT() : {});
  const raw = db && typeof db.admin_settings === "object" && db.admin_settings ? db.admin_settings : {};
  const mode = ["draft", "direct", "choice"].includes(raw.mode) ? raw.mode : "draft";
  const adminPinHash = typeof raw.adminPinHash === "string" ? raw.adminPinHash : "";
  return { mode, adminPinHash };
}

function getTreatmentWorkflowMode(tDb){
  return getTreatmentAdminSettings(tDb).mode;
}

function verifyAdminPin(tDb, pin){
  const { adminPinHash } = getTreatmentAdminSettings(tDb);
  if(!adminPinHash) return true;
  return hashAdminPin(String(pin || "").trim()) === adminPinHash;
}

function setTreatmentWorkflowModeData(tDb, mode){
  if(!["draft", "direct", "choice"].includes(mode)){
    return { ok: false, error: "Netinkamas darbo režimas." };
  }
  if(!tDb.admin_settings || typeof tDb.admin_settings !== "object") tDb.admin_settings = {};
  tDb.admin_settings.mode = mode;
  return { ok: true, mode };
}

function setAdminPinData(tDb, newPin){
  const clean = String(newPin || "").trim();
  if(!tDb.admin_settings || typeof tDb.admin_settings !== "object") tDb.admin_settings = {};
  if(!clean){
    tDb.admin_settings.adminPinHash = "";
    return { ok: true, cleared: true };
  }
  if(clean.length < 4){
    return { ok: false, error: "Slaptažodis turi būti bent 4 simbolių." };
  }
  tDb.admin_settings.adminPinHash = hashAdminPin(clean);
  return { ok: true, cleared: false };
}

function canDirectFinalizeTreatment(tDb, farmId, dateStr){
  const list = Array.isArray(tDb?.treatments) ? tDb.treatments : [];
  const yr = String(dateStr || "").slice(0, 4);
  const blocking = list.filter(t =>
    isTreatmentDraft(t)
    && t.farm_id === farmId
    && String(t.date || "").slice(0, 4) === yr
    && (!dateStr || String(t.date || "") <= String(dateStr))
  );
  if(blocking.length){
    return {
      ok: false,
      blockingCount: blocking.length,
      error: `Negalima suteikti VMVT numerio iškart, nes šiame ūkyje (${yr} m.) dar yra ${blocking.length} nepatvirtintų ankstesnių juodraščių. Pirmiausia patvirtink juos bloke „Gydymų juodraščiai“, kad nesusimaišytų eilės numeriai.`
    };
  }
  let maxSeq = 0;
  for(const t of list){
    if(!t || isTreatmentDraft(t)) continue;
    if(t.farm_id !== farmId || String(t.date || "").slice(0, 4) !== yr) continue;
    const s = Number(t.seq_no) || 0;
    if(s > maxSeq) maxSeq = s;
  }
  return { ok: true, nextSeq: maxSeq + 1 };
}

function renderAdminSettingsUI(){
  const card = $("admin-settings-card");
  if(!card) return;
  const { mode, adminPinHash } = getTreatmentAdminSettings();
  const hasPin = Boolean(adminPinHash);
  const unlocked = !hasPin || tAdminUnlocked;
  const modeLabels = {
    draft: "Juodraščių režimas",
    direct: "Tiesioginis režimas (be juodraščio)",
    choice: "Lankstus režimas (abu mygtukai)"
  };
  if($("admin-mode-badge")){
    $("admin-mode-badge").textContent = (hasPin ? (unlocked ? "🔓 " : "🔒 ") : "") + (modeLabels[mode] || modeLabels.draft);
  }
  if($("admin-unlock-row")) $("admin-unlock-row").classList.toggle("hidden", unlocked);
  if($("admin-controls")) $("admin-controls").classList.toggle("hidden", !unlocked);
  if($("admin-lock-btn")) $("admin-lock-btn").classList.toggle("hidden", !(hasPin && unlocked));
  if($("admin-pin-clear")) $("admin-pin-clear").classList.toggle("hidden", !hasPin);
  const radio = $("admin-mode-" + mode);
  if(radio) radio.checked = true;
}

if($("admin-unlock-btn")){
  const doUnlock = () => {
    const inp = $("admin-pin-input");
    const pin = inp ? inp.value : "";
    if(!verifyAdminPin(loadT(), pin)){
      msg($("admin-settings-msg"), "err", "Neteisingas administratoriaus slaptažodis.");
      return;
    }
    tAdminUnlocked = true;
    if(inp) inp.value = "";
    msg($("admin-settings-msg"), "ok", "Administratoriaus nustatymai atrakinti.");
    renderAdminSettingsUI();
  };
  $("admin-unlock-btn").onclick = doUnlock;
  if($("admin-pin-input")){
    $("admin-pin-input").addEventListener("keydown", e => { if(e.key === "Enter"){ e.preventDefault(); doUnlock(); } });
  }
}
if($("admin-lock-btn")){
  $("admin-lock-btn").onclick = () => {
    tAdminUnlocked = false;
    msg($("admin-settings-msg"), "ok", "Administratoriaus nustatymai užrakinti.");
    renderAdminSettingsUI();
  };
}
if($("admin-mode-save")){
  $("admin-mode-save").onclick = () => {
    const tDb = loadT();
    const { adminPinHash } = getTreatmentAdminSettings(tDb);
    if(adminPinHash && !tAdminUnlocked){
      msg($("admin-settings-msg"), "err", "Pirmiausia atrakink administratoriaus nustatymus.");
      return;
    }
    const sel = document.querySelector('input[name="admin-treat-mode"]:checked');
    const nextMode = sel ? sel.value : "draft";
    const res = setTreatmentWorkflowModeData(tDb, nextMode);
    if(!res.ok){ msg($("admin-settings-msg"), "err", res.error); return; }
    saveT(tDb);
    msg($("admin-settings-msg"), "ok", "Darbo režimas išsaugotas.");
    renderAdminSettingsUI();
    renderT();
  };
}
if($("admin-pin-save")){
  $("admin-pin-save").onclick = () => {
    const tDb = loadT();
    const { adminPinHash } = getTreatmentAdminSettings(tDb);
    if(adminPinHash && !tAdminUnlocked){
      msg($("admin-settings-msg"), "err", "Pirmiausia atrakink administratoriaus nustatymus.");
      return;
    }
    const p1 = ($("admin-pin-new")?.value || "").trim();
    const p2 = ($("admin-pin-confirm")?.value || "").trim();
    if(!p1){ msg($("admin-settings-msg"), "err", "Įvesk naują slaptažodį (bent 4 simbolius)."); return; }
    if(p1 !== p2){ msg($("admin-settings-msg"), "err", "Slaptažodžiai nesutampa."); return; }
    const res = setAdminPinData(tDb, p1);
    if(!res.ok){ msg($("admin-settings-msg"), "err", res.error); return; }
    saveT(tDb);
    tAdminUnlocked = true;
    if($("admin-pin-new")) $("admin-pin-new").value = "";
    if($("admin-pin-confirm")) $("admin-pin-confirm").value = "";
    msg($("admin-settings-msg"), "ok", "Administratoriaus slaptažodis išsaugotas. Po perkrovimo režimui keisti reikės įvesti slaptažodį.");
    renderAdminSettingsUI();
  };
}
if($("admin-pin-clear")){
  $("admin-pin-clear").onclick = () => {
    const tDb = loadT();
    if(!tAdminUnlocked){ msg($("admin-settings-msg"), "err", "Pirmiausia atrakink administratoriaus nustatymus."); return; }
    if(!confirm("Nuimti administratoriaus slaptažodžio apsaugą?")) return;
    setAdminPinData(tDb, "");
    saveT(tDb);
    tAdminUnlocked = false;
    msg($("admin-settings-msg"), "ok", "Administratoriaus slaptažodis nuimtas.");
    renderAdminSettingsUI();
  };
}
renderAdminSettingsUI();

if($("t-continue-cancel")) $("t-continue-cancel").onclick = cancelTreatmentContinuation;
if($("t-draft-edit-cancel")) $("t-draft-edit-cancel").onclick = cancelEditDraftTreatment;
if($("t-drafts-finalize-upto")) $("t-drafts-finalize-upto").onclick = () => finalizeTreatmentDraftsUI("upto");
if($("t-drafts-finalize-sel")) $("t-drafts-finalize-sel").onclick = () => finalizeTreatmentDraftsUI("selected");
if($("t-drafts-confirm-input")){
  $("t-drafts-confirm-input").oninput = () => {
    const ok = isDraftConfirmPhraseValid($("t-drafts-confirm-input").value);
    if($("t-drafts-confirm-ok")) $("t-drafts-confirm-ok").disabled = !ok;
    if($("t-drafts-confirm-err")) $("t-drafts-confirm-err").textContent = "";
  };
  $("t-drafts-confirm-input").addEventListener("keydown", ev => {
    if(ev.key === "Enter"){
      ev.preventDefault();
      executePendingDraftFinalize();
    } else if(ev.key === "Escape"){
      closeDraftFinalizeConfirm();
    }
  });
}
if($("t-drafts-confirm-ok")) $("t-drafts-confirm-ok").onclick = executePendingDraftFinalize;
if($("t-drafts-confirm-cancel")) $("t-drafts-confirm-cancel").onclick = closeDraftFinalizeConfirm;
if($("t-drafts-voice-filter")) $("t-drafts-voice-filter").onchange = () => { closeDraftFinalizeConfirm(); renderTreatmentDrafts(); };

window.vetTreatmentVoiceApply = function vetTreatmentVoiceApply(parsed, transcript){
  if(!parsed || typeof parsed !== "object") return "Nieko neatpažinta.";
  const filled = [];
  const farmId = $("t-farm")?.value || "";
  const aDb = loadA();

  if(parsed.animal_num){
    const rawNum = norm(parsed.animal_num);
    const farmAnimals = Object.values(aDb.animals || {}).filter(a => a && (!farmId || a.farm_id === farmId));
    const exact = farmAnimals.find(a => String(a.number || "").toUpperCase() === rawNum.toUpperCase())
      || farmAnimals.find(a => String(a.number || "").replace(/\D/g, "").endsWith(rawNum.replace(/\D/g, "")));
    if(exact){
      const key = `${exact.farm_id}::${exact.number}`;
      tSelectedAnimals = [key];
      if(typeof renderMultiAnimalPicker === "function") renderMultiAnimalPicker();
      if(typeof syncSelectedAnimalsToFields === "function") syncSelectedAnimalsToFields();
      else if($("t-animal-num")) $("t-animal-num").value = exact.number;
      filled.push(`gyvulys ${typeof shortAnimalNumber === "function" ? shortAnimalNumber(exact.number) : exact.number}`);
    } else if($("t-animal-num")){
      $("t-animal-num").value = rawNum;
      filled.push(`gyvulys ${rawNum}`);
    }
  }

  if(parsed.temperature !== null && parsed.temperature !== undefined && $("t-temp")){
    $("t-temp").value = String(parsed.temperature).replace(".", ",");
    $("t-temp").dispatchEvent(new Event("input"));
    filled.push(`t° ${parsed.temperature} °C`);
  }

  if(parsed.diag && $("t-diag")){
    $("t-diag").value = norm(parsed.diag);
    $("t-diag").dispatchEvent(new Event("input"));
    filled.push(`diagnozė „${norm(parsed.diag)}“`);
  }

  const duApi = window.vetDiagnosesUdder;
  if(Array.isArray(parsed.udder_quarters) && parsed.udder_quarters.length && duApi){
    const qs = duApi.normalizeUdderQuarters(parsed.udder_quarters);
    if(qs.length){
      const k = tSelectedAnimals.length === 1 ? tSelectedAnimals[0] : "__single__";
      tUdderQuartersByAnimal[k] = qs;
      if(typeof renderUdderSelectorUI === "function") renderUdderSelectorUI();
      filled.push(`ketvirčiai ${qs.join(", ")}`);
    }
  }

  if(parsed.notes && $("t-state")){
    const cur = norm($("t-state").value);
    $("t-state").value = cur ? `${cur}; ${norm(parsed.notes)}` : norm(parsed.notes);
  }

  if(Array.isArray(parsed.meds) && parsed.meds.length){
    const avail = availableBatchesForFarm(farmId);
    const addedNames = [];
    const newRows = [];
    for(const m of parsed.meds){
      let b = m.batchId ? avail.find(x => x.id === m.batchId) : null;
      if(!b && m.name){
        const needle = norm(m.name).toLowerCase();
        b = avail.find(x => String(x.name || "").toLowerCase().includes(needle) || needle.includes(String(x.name || "").toLowerCase().split(" ")[0]));
      }
      if(!b) continue;
      newRows.push({
        batchId: b.id,
        qty: m.qty !== null && m.qty !== undefined ? String(m.qty) : "",
        dose: m.dosePerTime ? `${m.dosePerTime} ${b.unit || ""}`.trim() : "",
        route: norm(m.route || ""),
        course: "",
        courseDays: m.courseDays ? String(m.courseDays) : "",
        courseMode: m.courseMode === "doses" ? "doses" : "days",
        intervalHours: m.intervalHours ? String(m.intervalHours) : "",
        vialChoice: "auto",
        vialOpenedAt: "",
        handoverToKeeper: false
      });
      addedNames.push(`${b.name}${m.qty ? " " + m.qty + " " + (b.unit || "") : ""}`);
    }
    if(newRows.length){
      tMedRows = newRows;
      renderTreatMedRows();
      filled.push(`vaistai: ${addedNames.join(", ")}`);
    }
  }

  tVoiceSourced = true;
  tVoiceTranscript = norm(transcript || parsed.transcript || "");
  return filled.length ? `užpildyta: ${filled.join(" • ")}.` : "atpažintas tekstas įkeltas, bet laukus reikės patikslinti ranka.";
};
if($("t-outcome")){
  $("t-outcome").addEventListener("change", () => {
    tOutcomeManualOverride = true;
    const h = $("t-outcome-hint");
    if(h) h.textContent = "Pasirinkta ranka.";
  });
}

window.vetTreatmentStage1 = Object.freeze({
  computeTreatmentCourseMeta,
  computeTreatmentWithdrawalSummary,
  aggregateChainWithdrawals,
  formatChainWithdrawalSummary,
  suggestInitialOutcome,
  isTreatmentActiveStage1,
  isTreatmentDraft,
  reverseBatchMovement,
  removeDraftTreatmentData,
  finalizeTreatmentDraftsData,
  isDraftConfirmPhraseValid,
  hashAdminPin,
  getTreatmentAdminSettings,
  getTreatmentWorkflowMode,
  verifyAdminPin,
  setTreatmentWorkflowModeData,
  setAdminPinData,
  canDirectFinalizeTreatment,
  needsOutcomeEvaluation,
  commitContinuationCheck,
  startTreatmentContinuation,
  cancelTreatmentContinuation,
  renderActiveTreatments
});

// ===== v3.0 II ETAPAS: Recidyvų istorija (90 d.) ir grandinių grupavimas (60 d. recidyvo įspėjimas) =====
function extractDiagnosisStems(diag){
  const stop = new Set(["kairiojo", "dešiniojo", "desiniojo", "priekinio", "užpakalinio", "uzpakalinio", "ketvirčio", "ketvircio", "ūminis", "uminis", "ūmus", "umus", "lėtinis", "letinis", "lengvas", "sunkus", "vidutinis", "subklinikinis", "klinikinis", "galvijų", "galviju", "veršelių", "verseliu", "karvės", "karves", "poapsiveršiavimo"]);
  const words = String(diag || "")
    .toLowerCase()
    .replace(/[^a-ząčęėįšųūž0-9\s]/gi, " ")
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w.length >= 4 && !stop.has(w));
  const stems = new Set();
  for(const w of words){
    stems.add(w.length >= 6 ? w.slice(0, 6) : w);
  }
  return stems;
}

function diagnosesMatchForRelapse(diagA, diagB){
  const a = norm(diagA).toLowerCase();
  const b = norm(diagB).toLowerCase();
  if(!a || !b) return false;
  if(a === b) return true;
  const stemsA = extractDiagnosisStems(a);
  const stemsB = extractDiagnosisStems(b);
  for(const s of stemsA){
    if(stemsB.has(s)) return true;
  }
  return false;
}

function buildAnimalTreatmentChains(allTreatments, farmId, animalNum){
  const targetNum = norm(animalNum).toUpperCase();
  if(!Array.isArray(allTreatments) || !targetNum) return [];
  const splitFn = typeof splitAnimalNumbers === "function"
    ? splitAnimalNumbers
    : (s => String(s || "").split(/[,;\n]+/).map(x => x.trim().toUpperCase()).filter(Boolean));
  const list = allTreatments.filter(t => {
    if(!t) return false;
    if(farmId && t.farm_id && t.farm_id !== farmId) return false;
    return splitFn(t.animal_num).includes(targetNum);
  });
  const byId = new Map(list.map(t => [t.id, t]));
  const rootOf = t => {
    let cur = t;
    const seen = new Set();
    while(cur && cur.parent_treatment_id && byId.has(cur.parent_treatment_id) && !seen.has(cur.id)){
      seen.add(cur.id);
      cur = byId.get(cur.parent_treatment_id);
    }
    return cur ? cur.id : t.id;
  };
  const groups = new Map();
  for(const t of list){
    const rId = rootOf(t);
    if(!groups.has(rId)) groups.set(rId, []);
    groups.get(rId).push(t);
  }
  const chains = [];
  for(const [rootId, stages] of groups.entries()){
    stages.sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")) || (Number(a.seq_no || 0) - Number(b.seq_no || 0)));
    const first = stages[0];
    const last = stages[stages.length - 1];
    const allMeds = [...new Set(stages.flatMap(s => (s.meds || []).map(m => norm(m.name)).filter(Boolean)))];
    const allMedTexts = stages.flatMap(s => (s.meds || []).map(m => m.name || ""));
    const hasAbx = isAntimicrobialTextOrCard(null, allMedTexts.join(" "));
    const isProph = !hasAbx && isProphylaxisContext(first.diag || last.diag || "", allMedTexts);
    const lastOut = typeof getTreatmentOutcomeForAnimal === "function"
      ? getTreatmentOutcomeForAnimal(last, targetNum)
      : norm(last.outcome || "");
    const isActive = typeof isTreatmentOutcomeOpenForAnimal === "function"
      ? isTreatmentOutcomeOpenForAnimal(last, targetNum)
      : isTreatmentActiveStage1(last);
    chains.push({
      rootId,
      stages,
      startDate: first.date || "",
      latestDate: last.date || first.date || "",
      latestSeqNo: last.seq_no || first.seq_no || null,
      diag: norm(first.diag || last.diag || ""),
      allMeds,
      latestOutcome: lastOut || "Gydoma",
      isActive,
      isProphylaxis: isProph
    });
  }
  chains.sort((a, b) => String(b.latestDate).localeCompare(String(a.latestDate)) || String(b.startDate).localeCompare(String(a.startDate)));
  return chains;
}

function getRecentTreatmentChains(allTreatments, farmId, animalNum, nowMs = Date.now(), windowDays = 90){
  const chains = buildAnimalTreatmentChains(allTreatments, farmId, animalNum);
  const cutoffMs = nowMs - windowDays * 86400000;
  return chains.filter(c => {
    if(c.isProphylaxis) return false;
    const dMs = Date.parse((c.latestDate || c.startDate || "") + "T12:00:00Z");
    if(!Number.isFinite(dMs)) return true;
    return dMs >= cutoffMs;
  });
}

function detectRelapseWarning(chains, newDiag, nowMs = Date.now(), relapseDays = 60){
  if(!Array.isArray(chains) || !norm(newDiag)) return null;
  const cutoffMs = nowMs - relapseDays * 86400000;
  const matching = chains.filter(c => {
    if(c.isProphylaxis) return false;
    if(!diagnosesMatchForRelapse(c.diag, newDiag)) return false;
    const dMs = Date.parse((c.latestDate || c.startDate || "") + "T12:00:00Z");
    if(Number.isFinite(dMs) && dMs < cutoffMs) return false;
    return true;
  });
  if(!matching.length) return null;
  const activeMatch = matching.find(c => c.isActive);
  if(activeMatch){
    return {
      type: "active",
      chain: activeMatch,
      message: `Šiam gyvuliui šiuo metu jau vyksta aktyvus šios ligos gydymas (pradėtas ${activeMatch.startDate}, Nr. ${activeMatch.latestSeqNo || "?"}, ${activeMatch.diag}). Jei pratęsiate gydymą, naudokite „↻ Tęsti gydymą“.`
    };
  }
  const closedMatch = matching[0];
  return {
    type: "relapse",
    chain: closedMatch,
    message: `⚠️ Galimas recidyvas: „${closedMatch.diag}“ jau buvo gydyta ir užbaigta (${closedMatch.startDate}${closedMatch.stages.length > 1 ? `, ${closedMatch.stages.length} etapai` : ""}; baigtis: ${closedMatch.latestOutcome}${closedMatch.allMeds.length ? "; vaistai: " + closedMatch.allMeds.join(", ") : ""}).`
  };
}

function renderRelapsePanel(){
  const box = $("t-relapse-box");
  const warnBox = $("t-relapse-warning");
  const histBox = $("t-relapse-history");
  if(!box || !warnBox || !histBox) return;
  if(!Array.isArray(tSelectedAnimals) || tSelectedAnimals.length !== 1){
    box.classList.add("hidden");
    warnBox.textContent = "";
    histBox.textContent = "";
    return;
  }
  const aDb = loadA();
  const animal = aDb.animals[tSelectedAnimals[0]];
  if(!animal){
    box.classList.add("hidden");
    return;
  }
  const nowMs = Date.now();
  const allTreats = loadT().treatments || [];
  const chains = getRecentTreatmentChains(allTreats, animal.farm_id, animal.number, nowMs, 90);
  const diagVal = $("t-diag")?.value || "";
  const rel = tContinueParentId ? null : detectRelapseWarning(chains, diagVal, nowMs, 60);

  warnBox.textContent = "";
  histBox.textContent = "";
  if(!chains.length && !rel){
    box.classList.add("hidden");
    return;
  }
  box.classList.remove("hidden");

  if(rel){
    const d = el("div", rel.message);
    d.style.cssText = rel.type === "relapse"
      ? "padding:6px 8px;border-radius:5px;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;font-weight:600;margin-bottom:6px;font-size:.83rem;"
      : "padding:6px 8px;border-radius:5px;background:#eff6ff;border:1px solid #93c5fd;color:#1e40af;margin-bottom:6px;font-size:.83rem;";
    warnBox.appendChild(d);
  }

  if(chains.length){
    const title = el("div", `Paskutinių 90 d. gydymo atvejai (${chains.length}):`);
    title.style.cssText = "font-weight:600;color:#334155;margin-bottom:4px;";
    histBox.appendChild(title);
    const duMini = window.vetDiagnosesUdder;
    for(const c of chains.slice(0, 6)){
      const line = el("div");
      line.style.cssText = "padding:3px 0;border-top:1px solid #f1f5f9;display:flex;align-items:center;gap:4px;flex-wrap:wrap;";
      const stagesTxt = c.stages.length > 1 ? ` (${c.stages.length} etapai)` : "";
      const medsTxt = c.allMeds.length ? ` • Vaistai: ${c.allMeds.join(", ")}` : "";
      const chainQs = duMini
        ? duMini.normalizeUdderQuarters(
            (c.stages || []).flatMap(s => Array.isArray(s.udder_quarters) && s.udder_quarters.length ? s.udder_quarters : duMini.parseUdderQuartersFromDiagnosis(s.diag))
          )
        : [];
      const miniSvg = duMini && chainQs.length ? duMini.createUdderMiniSvg(chainQs) : null;
      const cleanDiag = duMini && chainQs.length ? (duMini.stripUdderQuartersFromDiagnosis(c.diag) || c.diag || "–") : (c.diag || "–");
      line.appendChild(document.createTextNode(`${c.startDate}${stagesTxt} — ${cleanDiag}`));
      if(miniSvg) line.appendChild(miniSvg);
      line.appendChild(document.createTextNode(`${medsTxt} • Baigtis: ${c.latestOutcome}`));
      histBox.appendChild(line);
    }
  }
}

window.vetTreatmentStage2 = Object.freeze({
  extractDiagnosisStems,
  diagnosesMatchForRelapse,
  buildAnimalTreatmentChains,
  getRecentTreatmentChains,
  detectRelapseWarning,
  renderRelapsePanel
});

// ===== v3.0 III ETAPAS: Adaptyvus diagnozių katalogas, 4 ketvirčių SVG valdiklis ir intramaminių švirkštukų dozavimas =====
let tDiagGroupOverride = "";
let tDiagCatalogOpen = false;
let tUdderQuartersByAnimal = {};

function getActiveCattleGroupForForm(){
  const du = window.vetDiagnosesUdder;
  if(!du) return null;
  const aDb = loadA();
  const firstAnimal = Array.isArray(tSelectedAnimals) && tSelectedAnimals.length
    ? aDb.animals[tSelectedAnimals[0]] || null
    : null;
  const species = firstAnimal?.species || norm($("t-withhold-species")?.value);
  const speciesSexText = norm($("t-species-sex")?.value);
  const categoryVal = norm($("t-animal-category")?.value);
  if(!du.isCattleSpecies(species, speciesSexText, categoryVal)) return null;
  if(tDiagGroupOverride) return tDiagGroupOverride;
  const ageM = firstAnimal?.birth_date ? ageMonths(firstAnimal.birth_date) : null;
  return du.detectCattleGroup({
    species,
    sex: firstAnimal?.sex || "",
    speciesSexText,
    categoryVal,
    ageMonths: ageM,
    ageText: norm($("t-age")?.value),
    calvings: firstAnimal?.calvings || firstAnimal?.cardMeta?.calvings || 0
  });
}

function selectCatalogDiagnosis(item){
  const du = window.vetDiagnosesUdder;
  const diagEl = $("t-diag");
  if(!diagEl || !item) return;
  const isMulti = Array.isArray(tSelectedAnimals) && tSelectedAnimals.length > 1;
  if(du && item.udder && !isMulti){
    const key = tSelectedAnimals.length === 1 ? tSelectedAnimals[0] : "__single__";
    const qs = du.normalizeUdderQuarters(tUdderQuartersByAnimal[key]);
    diagEl.value = du.applyUdderQuartersToDiagnosis(item.label, qs);
  } else {
    diagEl.value = item.label;
  }
  tDiagCatalogOpen = false;
  updateTreatmentConditionAuto();
  if(item.udder) syncIntramammaryDosesFromUdder();
}

function renderDiagnosisCatalogUi(){
  const du = window.vetDiagnosesUdder;
  const wrap = $("t-diag-catalog-wrap");
  const pillsBox = $("t-diag-group-pills");
  const topBox = $("t-diag-top-chips");
  const panel = $("t-diag-catalog-panel");
  const moreBtn = $("t-diag-more-btn");
  if(!du || !wrap || !pillsBox || !topBox || !panel) return;

  const groupId = getActiveCattleGroupForForm();
  if(!groupId){
    wrap.classList.add("hidden");
    return;
  }
  wrap.classList.remove("hidden");

  pillsBox.textContent = "";
  for(const g of du.CATTLE_GROUPS){
    const b = document.createElement("button");
    b.type = "button";
    b.className = g.id === groupId ? "" : "sec";
    b.style.cssText = "padding:2px 7px;font-size:.75rem;border-radius:999px;";
    b.textContent = g.label;
    b.onclick = () => {
      tDiagGroupOverride = g.id;
      renderDiagnosisCatalogUi();
    };
    pillsBox.appendChild(b);
  }

  const currentBase = du.stripUdderQuartersFromDiagnosis($("t-diag")?.value || "").toLowerCase();
  const topItems = du.getTopDiagnosesForGroup(groupId);
  topBox.textContent = "";
  for(const item of topItems){
    const active = currentBase === item.label.toLowerCase();
    const b = document.createElement("button");
    b.type = "button";
    b.className = active ? "" : "sec";
    b.style.cssText = "padding:3px 8px;font-size:.78rem;border-radius:999px;";
    b.textContent = item.label;
    b.onclick = () => selectCatalogDiagnosis(item);
    topBox.appendChild(b);
  }

  if(moreBtn){
    moreBtn.textContent = tDiagCatalogOpen ? "− Slėpti katalogą" : "+ Kitos diagnozės…";
  }

  const rawTyped = du.stripUdderQuartersFromDiagnosis($("t-diag")?.value || "");
  const isExactMatch = Boolean(rawTyped && du.DIAGNOSES_CATALOG.some(d => d.label.toLowerCase() === rawTyped.toLowerCase()));
  const showAutocomplete = Boolean(rawTyped.length >= 2 && !isExactMatch);
  const showPanel = tDiagCatalogOpen || showAutocomplete;
  panel.classList.toggle("hidden", !showPanel);
  if(!showPanel){
    panel.textContent = "";
    return;
  }

  const { suitable, other } = du.getCatalogForGroup(groupId, showAutocomplete ? rawTyped : "");
  panel.textContent = "";
  if(!suitable.length && !other.length){
    panel.appendChild(el("div", "Kataloge atitikmenų nerasta — galima įvesti laisvą diagnozę.", "mut"));
    return;
  }

  const byCat = new Map();
  for(const d of suitable){
    if(!byCat.has(d.category)) byCat.set(d.category, []);
    byCat.get(d.category).push(d);
  }
  for(const [cat, items] of byCat.entries()){
    const sec = el("div");
    sec.style.marginBottom = "6px";
    const h = el("div", cat);
    h.style.cssText = "font-size:.76rem;font-weight:700;color:var(--mut);margin-bottom:3px;";
    sec.appendChild(h);
    const row = el("div");
    row.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;";
    for(const item of items){
      const b = document.createElement("button");
      b.type = "button";
      b.className = currentBase === item.label.toLowerCase() ? "" : "sec";
      b.style.cssText = "padding:2px 7px;font-size:.77rem;border-radius:6px;";
      b.textContent = item.label;
      b.onclick = () => selectCatalogDiagnosis(item);
      row.appendChild(b);
    }
    sec.appendChild(row);
    panel.appendChild(sec);
  }

  if(other.length){
    const det = document.createElement("details");
    det.style.marginTop = "6px";
    const sum = document.createElement("summary");
    sum.className = "mut";
    sum.style.cssText = "cursor:pointer;font-size:.76rem;";
    sum.textContent = `Kitos galvijų diagnozės (${other.length})`;
    det.appendChild(sum);
    const row = el("div");
    row.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;";
    for(const item of other){
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sec";
      b.style.cssText = "padding:2px 7px;font-size:.76rem;border-radius:6px;";
      b.textContent = item.label;
      b.onclick = () => selectCatalogDiagnosis(item);
      row.appendChild(b);
    }
    det.appendChild(row);
    panel.appendChild(det);
  }
}

function toggleAnimalUdderQuarter(animalKey, quarter){
  const du = window.vetDiagnosesUdder;
  if(!du) return;
  const cur = new Set(du.normalizeUdderQuarters(tUdderQuartersByAnimal[animalKey]));
  if(cur.has(quarter)) cur.delete(quarter);
  else cur.add(quarter);
  const next = du.normalizeUdderQuarters([...cur]);
  tUdderQuartersByAnimal[animalKey] = next;

  const isMulti = Array.isArray(tSelectedAnimals) && tSelectedAnimals.length > 1;
  if(!isMulti && $("t-diag")){
    $("t-diag").value = du.applyUdderQuartersToDiagnosis($("t-diag").value, next);
  }
  renderUdderWidgetUi();
  if(isMulti) updateTreatmentConditionAuto();
  syncIntramammaryDosesFromUdder();
}

function setAllFourUdderQuarters(animalKey){
  const du = window.vetDiagnosesUdder;
  if(!du) return;
  const cur = du.normalizeUdderQuarters(tUdderQuartersByAnimal[animalKey]);
  const next = cur.length === 4 ? [] : [...du.QUARTERS_ORDER];
  tUdderQuartersByAnimal[animalKey] = next;
  const isMulti = Array.isArray(tSelectedAnimals) && tSelectedAnimals.length > 1;
  if(!isMulti && $("t-diag")){
    $("t-diag").value = du.applyUdderQuartersToDiagnosis($("t-diag").value, next);
  }
  renderUdderWidgetUi();
  if(isMulti) updateTreatmentConditionAuto();
  syncIntramammaryDosesFromUdder();
}

function renderUdderWidgetUi(){
  const du = window.vetDiagnosesUdder;
  const wrap = $("t-udder-wrap");
  if(!du || !wrap) return;
  const diagVal = $("t-diag")?.value || "";
  if(!du.isUdderDiagnosis(diagVal)){
    wrap.classList.add("hidden");
    wrap.textContent = "";
    return;
  }
  wrap.classList.remove("hidden");
  wrap.textContent = "";

  const isMulti = Array.isArray(tSelectedAnimals) && tSelectedAnimals.length > 1;
  if(!isMulti){
    const key = tSelectedAnimals.length === 1 ? tSelectedAnimals[0] : "__single__";
    const parsedFromText = du.parseUdderQuartersFromDiagnosis(diagVal);
    if(!tUdderQuartersByAnimal[key] && parsedFromText.length){
      tUdderQuartersByAnimal[key] = parsedFromText;
    }
    const qs = du.normalizeUdderQuarters(tUdderQuartersByAnimal[key]);
    const row = el("div");
    row.style.cssText = "display:flex;align-items:center;gap:12px;flex-wrap:wrap;";
    row.appendChild(du.createUdderQuarterSvg(qs, q => toggleAnimalUdderQuarter(key, q), { size: 96, showLabels: true }));

    const info = el("div");
    info.style.cssText = "display:flex;flex-direction:column;gap:4px;";
    const title = el("div", "Pažeisti tešmens ketvirčiai (paspausk ant sektoriaus)");
    title.style.cssText = "font-weight:600;font-size:.86rem;";
    info.appendChild(title);
    const selTxt = el("div", qs.length ? `Pažymėta (${qs.length}): ${du.formatUdderQuartersText(qs)}` : "Nepažymėta nė vieno ketvirčio.", "mut");
    selTxt.style.fontSize = ".82rem";
    info.appendChild(selTxt);
    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "sec";
    allBtn.style.cssText = "padding:3px 9px;font-size:.78rem;align-self:flex-start;";
    allBtn.textContent = qs.length === 4 ? "Išvalyti ketvirčius" : "Visi 4";
    allBtn.onclick = () => setAllFourUdderQuarters(key);
    info.appendChild(allBtn);
    row.appendChild(info);
    wrap.appendChild(row);
    return;
  }

  // Kelių karvių pasirinkimas (selected_animals.length >= 2)
  const aDb = loadA();
  const head = el("div", `Tešmens ketvirčiai kiekvienai karvei (${tSelectedAnimals.length} karvės) — intramaminių švirkštukų suma skaičiuojama automatiškai:`);
  head.style.cssText = "font-weight:600;font-size:.85rem;margin-bottom:8px;";
  wrap.appendChild(head);

  const list = el("div");
  list.style.cssText = "display:flex;flex-direction:column;gap:8px;";
  let totalQuarters = 0;
  for(const aKey of tSelectedAnimals){
    const animal = aDb.animals[aKey];
    if(!animal) continue;
    const qs = du.normalizeUdderQuarters(tUdderQuartersByAnimal[aKey]);
    totalQuarters += Math.max(1, qs.length);

    const card = el("div");
    card.style.cssText = "display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--card);";
    card.appendChild(du.createUdderQuarterSvg(qs, q => toggleAnimalUdderQuarter(aKey, q), { size: 78, showLabels: true }));

    const meta = el("div");
    meta.style.cssText = "flex:1;min-width:150px;";
    const dispNum = typeof shortAnimalNumber === "function" ? shortAnimalNumber(animal.number) : animal.number;
    const numEl = el("div", `${dispNum}${animal.name ? " (" + animal.name + ")" : ""}`);
    if(animal.number) numEl.title = animal.number;
    numEl.style.cssText = "font-weight:700;font-size:.86rem;";
    meta.appendChild(numEl);
    const qDesc = el("div", qs.length ? `${qs.join(", ")} — ${du.formatUdderQuartersText(qs)}` : "Nepažymėta (skaičiuojama po 1 vnt.)", "mut");
    qDesc.style.fontSize = ".78rem";
    meta.appendChild(qDesc);
    card.appendChild(meta);

    const all4 = document.createElement("button");
    all4.type = "button";
    all4.className = qs.length === 4 ? "" : "sec";
    all4.style.cssText = "padding:4px 9px;font-size:.78rem;";
    all4.textContent = "Visi 4";
    all4.onclick = () => setAllFourUdderQuarters(aKey);
    card.appendChild(all4);
    list.appendChild(card);
  }
  wrap.appendChild(list);

  const foot = el("div", `Iš viso pažymėta švirkštukų vienam kartui: ${totalQuarters} vnt.`, "mut");
  foot.style.cssText = "margin-top:6px;font-weight:600;font-size:.82rem;";
  wrap.appendChild(foot);
}

function computeRowDosesCount(row){
  const raw = Number(String(row?.courseDays ?? "").replace(",", "."));
  if(!Number.isFinite(raw) || raw <= 1) return 1;
  if(row?.courseMode === "doses") return Math.max(1, Math.round(raw));
  const iv = Number(String(row?.intervalHours ?? "").replace(",", "."));
  if(Number.isFinite(iv) && iv > 0) return Math.max(1, Math.round((raw * 24) / iv));
  return Math.max(1, Math.round(raw));
}

function syncIntramammaryDosesFromUdder(){
  const du = window.vetDiagnosesUdder;
  if(!du || !Array.isArray(tMedRows) || !tMedRows.length) return false;
  const diagVal = $("t-diag")?.value || "";
  if(!du.isUdderDiagnosis(diagVal)) return false;

  const mDb = loadM();
  const perDoseTotal = du.computeIntramammarySyringesPerDose(tUdderQuartersByAnimal, tSelectedAnimals);
  const isMulti = Array.isArray(tSelectedAnimals) && tSelectedAnimals.length > 1;
  let changed = false;

  for(const row of tMedRows){
    if(!row || !row.batchId || row._manualDoseOverride) continue;
    const b = mDb.batches?.[row.batchId];
    const card = b ? mDb.catalog?.[b.med_key] : null;
    if(!du.isIntramammaryMedicine(card, b, row.route)) continue;
    const dosesPerAnimal = computeRowDosesCount(row);
    const nextQty = String(perDoseTotal * dosesPerAnimal);
    const unitLbl = b?.unit || "vnt.";
    const nextDose = isMulti
      ? `po 1 ${unitLbl} į pažeistą ketvirtį (iš viso ${perDoseTotal} ${unitLbl}/kartą)`
      : `${perDoseTotal} ${unitLbl}/kartą`;
    if(row.qty !== nextQty || row.dose !== nextDose){
      row.qty = nextQty;
      row.dose = nextDose;
      changed = true;
    }
  }
  if(changed) renderTreatMedRows();
  return changed;
}

if($("t-diag-more-btn")){
  $("t-diag-more-btn").onclick = () => {
    tDiagCatalogOpen = !tDiagCatalogOpen;
    renderDiagnosisCatalogUi();
  };
}

window.vetTreatmentStage3 = Object.freeze({
  getActiveCattleGroupForForm,
  selectCatalogDiagnosis,
  renderDiagnosisCatalogUi,
  renderUdderWidgetUi,
  toggleAnimalUdderQuarter,
  setAllFourUdderQuarters,
  syncIntramammaryDosesFromUdder
});

window.vetTreatmentFormApi = {
  getFarms(){
    const farms = loadA().farms || {};
    return Object.values(farms).map(f => ({
      id: f.id,
      holder: f.holder || "",
      holding: f.holding || "",
      address: f.address || ""
    }));
  },
  setFarm(farmId){
    const sel = $("t-farm");
    if(!sel) return false;
    sel.value = farmId || "";
    if(typeof sel.onchange === "function") sel.onchange();
    else {
      tSelectedAnimals = [];
      if(typeof syncTreatForm === "function") syncTreatForm();
    }
    return sel.value === (farmId || "");
  },
  getFarmAnimals(farmId){
    return getFarmAnimals(farmId || $("t-farm")?.value || "");
  },
  getSelectedAnimals(){
    return tSelectedAnimals.slice();
  },
  selectAnimal(animalKey, opts){
    const append = Boolean(opts && opts.append);
    if(!animalKey) return false;
    const aDb = loadA();
    if(!aDb.animals || !aDb.animals[animalKey]) return false;
    if(append){
      if(!tSelectedAnimals.includes(animalKey)) tSelectedAnimals.push(animalKey);
    } else {
      tSelectedAnimals = [animalKey];
    }
    if(typeof applySelectedAnimalsToForm === "function") applySelectedAnimalsToForm();
    if(typeof renderMultiAnimalPicker === "function") renderMultiAnimalPicker();
    return true;
  },
  clearSelectedAnimals(){
    tSelectedAnimals = [];
    tUdderQuartersByAnimal = {};
    if($("t-animal-num")) $("t-animal-num").value = "";
    if($("t-species-sex")) $("t-species-sex").value = "";
    if($("t-withhold-species")) $("t-withhold-species").value = "";
    if($("t-age")) $("t-age").value = "";
    if(typeof renderMultiAnimalPicker === "function") renderMultiAnimalPicker();
    if(typeof renderUdderWidgetUi === "function") renderUdderWidgetUi();
    if(typeof renderTreatMedRows === "function") renderTreatMedRows();
  },
  getUdderQuarters(){
    const duApi = window.vetDiagnosesUdder;
    const normQs = arr => (duApi && typeof duApi.normalizeUdderQuarters === "function"
      ? duApi.normalizeUdderQuarters(arr)
      : (Array.isArray(arr) ? arr.slice() : []));
    if(tSelectedAnimals.length > 1){
      const all = [];
      for(const aKey of tSelectedAnimals){
        for(const q of normQs(tUdderQuartersByAnimal[aKey] || [])){
          if(!all.includes(q)) all.push(q);
        }
      }
      return normQs(all);
    }
    const k = tSelectedAnimals.length === 1 ? tSelectedAnimals[0] : "__single__";
    return normQs(tUdderQuartersByAnimal[k] || []);
  },
  setUdderQuarters(quarters){
    const duApi = window.vetDiagnosesUdder;
    const qs = duApi && typeof duApi.normalizeUdderQuarters === "function"
      ? duApi.normalizeUdderQuarters(quarters)
      : (Array.isArray(quarters) ? quarters.slice() : []);
    if(tSelectedAnimals.length > 1){
      for(const aKey of tSelectedAnimals){
        tUdderQuartersByAnimal[aKey] = qs.slice();
      }
    } else {
      const k = tSelectedAnimals.length === 1 ? tSelectedAnimals[0] : "__single__";
      tUdderQuartersByAnimal[k] = qs;
    }
    if(typeof renderUdderWidgetUi === "function") renderUdderWidgetUi();
    if(typeof syncIntramammaryDosesFromUdder === "function") syncIntramammaryDosesFromUdder();
    return qs;
  },
  markVoiceSourced(note){
    tVoiceSourced = true;
    if(note){
      const cur = norm(tVoiceTranscript || "");
      const add = norm(note);
      if(add && !cur.includes(add)) tVoiceTranscript = cur ? `${cur}; ${add}` : add;
    }
  },
  getMedRows(){
    return tMedRows;
  },
  getAvailableBatches(farmId){
    const fId = farmId || $("t-farm")?.value || "";
    const mDb = loadM(), nPending = loadN().pending, farms = loadA().farms;
    const ov = window.vetOpenedVials, evalMs = currentTreatmentEvalTimeMs();
    const species = norm($("t-withhold-species")?.value || "");
    const spMatch = typeof normalizeWithdrawalSpecies === "function" ? normalizeWithdrawalSpecies : normalizeWithdrawalMatch;
    return availableBatchesForFarm(fId).map(b => {
      const card = mDb.catalog[b.med_key] || {};
      const freeUsable = ov ? ov.usableAvailableQty(b, card, nPending, evalMs) : availableQty(b, nPending);
      const routes = [...new Set((card.withdrawalRules || [])
        .filter(rule => !species || spMatch(rule.species) === spMatch(species))
        .map(rule => norm(rule.route)).filter(Boolean))];
      return {
        id: b.id,
        med_key: b.med_key,
        name: b.name || "",
        serial: b.serial || "",
        expiry: b.expiry || "",
        kind: b.kind || "",
        unit: b.unit || "",
        owner: b.owner || VET_OWNER,
        ownerLabel: ownerLabel(b.owner, farms),
        freeUsable,
        routes
      };
    });
  },
  ensureMedRow(index){
    const target = Math.max(0, Number(index) || 0);
    while(tMedRows.length <= target){
      tMedRows.push({ batchId: "", qty: "", dose: "", route: "", vialChoice: "auto", vialOpenedAt: "", courseDays: "", courseMode: "days", intervalHours: "", usageType: "sunaudota", withdrawalRulesDraft: null });
    }
    renderTreatMedRows();
    return target;
  },
  addMedRow(){
    tMedRows.push({ batchId: "", qty: "", dose: "", route: "", vialChoice: "auto", vialOpenedAt: "", courseDays: "", courseMode: "days", intervalHours: "", usageType: "sunaudota", withdrawalRulesDraft: null });
    renderTreatMedRows();
    return tMedRows.length - 1;
  },
  removeMedRow(index){
    const idx = Number(index);
    if(!Number.isInteger(idx) || idx < 0 || idx >= tMedRows.length) return false;
    tMedRows.splice(idx, 1);
    renderTreatMedRows();
    return true;
  },
  updateMedRow(index, patch){
    const idx = this.ensureMedRow(index);
    const row = tMedRows[idx];
    if(!row || !patch) return null;
    if(Object.prototype.hasOwnProperty.call(patch, "batchId")){
      row.batchId = patch.batchId || "";
      row.route = "";
      row.dose = "";
      row.courseDays = "";
      row.courseMode = "days";
      row.intervalHours = "";
      row._dosingAppliedCtx = "";
      row._manualDoseOverride = false;
      row.vialChoice = "auto";
      row.vialOpenedAt = "";
      row.withdrawalRulesDraft = null;
    }
    if(Object.prototype.hasOwnProperty.call(patch, "qty")){
      row.qty = patch.qty === null || patch.qty === undefined ? "" : String(patch.qty);
      row._manualDoseOverride = true;
    }
    if(Object.prototype.hasOwnProperty.call(patch, "route")){
      row.route = patch.route || "";
      row.withdrawalRulesDraft = null;
    }
    if(Object.prototype.hasOwnProperty.call(patch, "dose")){
      row.dose = patch.dose || "";
      row._manualDoseOverride = true;
    }
    if(Object.prototype.hasOwnProperty.call(patch, "courseMode")){
      row.courseMode = patch.courseMode === "doses" ? "doses" : "days";
    }
    if(Object.prototype.hasOwnProperty.call(patch, "courseDays")){
      row.courseDays = patch.courseDays === null || patch.courseDays === undefined ? "" : String(patch.courseDays);
    }
    if(Object.prototype.hasOwnProperty.call(patch, "intervalHours")){
      row.intervalHours = patch.intervalHours === null || patch.intervalHours === undefined ? "" : String(patch.intervalHours);
    }
    if(Object.prototype.hasOwnProperty.call(patch, "usageType")){
      row.usageType = patch.usageType === "testinis" ? "testinis" : "sunaudota";
    }
    if(Object.prototype.hasOwnProperty.call(patch, "vialChoice")){
      row.vialChoice = patch.vialChoice || "auto";
    }
    renderTreatMedRows();
    if(Object.prototype.hasOwnProperty.call(patch, "batchId") && typeof syncIntramammaryDosesFromUdder === "function"){
      syncIntramammaryDosesFromUdder();
    }
    return row;
  },
  isReviewOpen(){
    const card = $("t-review-card");
    return Boolean(tDraft && card && !card.classList.contains("hidden"));
  },
  getDraft(){
    return tDraft;
  },
  openReview(){
    const btn = $("t-to-review");
    if(btn && typeof btn.onclick === "function") btn.onclick();
    return {
      ok: this.isReviewOpen(),
      message: norm($("t-msgs")?.textContent || "")
    };
  },
  closeReview(){
    const btn = $("t-cancel");
    if(btn && typeof btn.onclick === "function") btn.onclick();
  },
  commitReview(){
    if(!this.isReviewOpen()) return { ok: false, message: "Pirmiausia atidaryk gydymo peržiūrą." };
    const btn = $("t-commit");
    if(btn && typeof btn.onclick === "function") btn.onclick();
    return {
      ok: !this.isReviewOpen(),
      message: norm($("t-msgs")?.textContent || "")
    };
  }
};







