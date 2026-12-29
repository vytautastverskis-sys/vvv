"use strict";
/* =====================================================================
   NARKOTINIŲ VAISTŲ APSKAITA
   ===================================================================== */
let narcReportState = null;
let narcEditId = null;
let cancellingWithdrawalId = null;
let narcMigrationWarning = "";

function checkNarcAutoReminders(){
  const box = $("narc-alerts"); if(!box) return;
  box.textContent = "";
  const mDb = loadM(), nDb = loadN();
  const hasNarc = Object.values(mDb.batches).some(b => b.kind === "narkotinis") || nDb.pending.length > 0;
  if(!hasNarc){
    if(narcMigrationWarning) box.appendChild(el("div",narcMigrationWarning,"msg warn"));
    return;
  }

  const now = new Date();
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevYm = prevMonthDate.getFullYear() + "-" + String(prevMonthDate.getMonth() + 1).padStart(2, "0");

  if(!nDb.dismissedAlerts.includes("m_" + prevYm)){
    const d = el("div", null, "msg warn");
    d.innerHTML = `<b>Programos priminimas:</b> Patikrink narkotinių vaistų likutį už <b>${prevYm}</b> mėn. ir, jei reikia, atsispausdink suvestinės juodraštį. `;
    const b1 = el("button", "Paruošti ataskaitą dabar"); b1.type = "button"; b1.style.marginLeft = "8px"; b1.style.padding = "4px 10px";
    b1.onclick = () => { $("narc-rep-type").value = "month"; $("narc-rep-month").value = prevYm; buildNarcReport(); };
    const b2 = el("button", "Atlikta (slėpti)", "sec"); b2.type = "button"; b2.style.marginLeft = "6px"; b2.style.padding = "4px 10px";
    b2.onclick = () => { const nd = loadN(); nd.dismissedAlerts.push("m_" + prevYm); persist(STORE_N, nd); checkNarcAutoReminders(); };
    d.appendChild(b1); d.appendChild(b2); box.appendChild(d);
  }

  const m = now.getMonth() + 1;
  if([1, 4, 7, 10].includes(m) && now.getDate() <= 15){
    const qKey = `q_${now.getFullYear()}_${m}`;
    const dueDate = `${now.getFullYear()}-${String(m).padStart(2, "0")}-15`;
    if(!nDb.dismissedAlerts.includes(qKey)){
      const d = el("div", null, "msg warn");
      d.innerHTML = `<b>Ketvirčio ataskaitos priminimas (SAM V-854 17 p.):</b> II sąrašo narkotinių ir psichotropinių medžiagų apyvartos ataskaitą (2 priedas) pateikite iki <b>${dueDate}</b> el. paštu <b>vvkt@vvkt.lt</b> ir <b>info@vmvt.lt</b>. `;
      const b1 = el("button", "Paruošti ketvirčio ataskaitą"); b1.type = "button"; b1.style.marginLeft = "8px"; b1.style.padding = "4px 10px";
      b1.onclick = () => { $("narc-rep-type").value = "quarter"; $("narc-rep-month").value = prevYm; buildNarcReport(); };
      const b2 = el("button", "Atlikta (slėpti)", "sec"); b2.type = "button"; b2.style.marginLeft = "6px"; b2.style.padding = "4px 10px";
      b2.onclick = () => { const nd = loadN(); nd.dismissedAlerts.push(qKey); persist(STORE_N, nd); checkNarcAutoReminders(); };
      d.appendChild(b1); d.appendChild(b2); box.appendChild(d);
    }
  }

  // V-854 13 p.: skiriant narkotinius / psichotropinius preparatus ambulatorinis žurnalas pildomas tą pačią gydymo dieną.
  const today = typeof todayStr === "function" ? todayStr() : now.toISOString().slice(0, 10);
  const overduePending = (nDb.pending || []).filter(p => p && p.date && p.date < today);
  if(overduePending.length){
    const d = el("div", null, "msg warn");
    d.textContent = `SAM V-854 13 p. priminimas: turite ${overduePending.length} ankstesnių dienų nepatvirtintą (-us) narkotinių vaistų nurašymą (-us). Skiriant narkotinius ir psichotropinius preparatus įrašai turi būti sutvarkomi tą pačią gydymo dieną.`;
    box.appendChild(d);
  }

  // V-854 14 p.: psichotropiniai (III sąrašas), įsigyti pagal paraišką, į vaistų žurnalą įrašomi tą pačią dieną.
  const latePsych = (mDb.movements || []).filter(mv => {
    if(!mv || mv.type !== "užpajamavimas") return false;
    const card = (mDb.catalog || {})[mv.med_key || (mDb.batches[mv.batch] || {}).med_key];
    const isPsych = mv.kind === "psichotropinis" || card?.controlFlags?.psichotropinis === true;
    const recDay = String(mv.received_at || "").slice(0, 10);
    const enteredDay = String(mv.at || "").slice(0, 10);
    return isPsych && recDay && enteredDay && enteredDay > recDay;
  });
  if(latePsych.length){
    const d = el("div", null, "msg warn");
    d.textContent = `SAM V-854 14 p. pastaba: rasta ${latePsych.length} psichotropinių (III sąr.) gavimo įrašų, suvestų vėliau nei gavimo dieną. Psichotropiniai preparatai registruojami bendrame vaistų žurnale (B1-457 2 priedas) tą pačią dieną.`;
    box.appendChild(d);
  }
}

// Keep different accounting units and recorded product variants out of the same ledger.
function narcAccountingIdentity(db, record, batch = {}){
  const medKey = record.med_key || batch.med_key || key(record.name || batch.name || "");
  const card = (db.catalog || {})[medKey] || {};
  const product = record.accountingProduct || batch.accountingProduct;
  const name = product?.name || record.name || batch.name || card.name || "Nežinomas preparatas";
  const unit = String(record.unit || batch.unit || "").trim();
  const form = product ? product.form || "" : record.registryForm || batch.registryForm || card.registryForm ||
    card.leafletData?.pharmaceutical_form || card.preparationDescription?.record?.extension?.name || "";
  const strength = product?.strength || "";
  const origin = product?.origin === "VET" ? "VET" : "";
  const normalize = value => String(value || "").trim().replace(/\s+/g," ").toLowerCase();
  const id = JSON.stringify([medKey, normalize(name), normalize(form), normalize(unit), normalize(strength), origin]);
  return {id,med_key:medKey,name,unit,form,strength,origin};
}
function narcAccountingGroups(db, entries){
  const groups = new Map();
  for(const b of Object.values(db.batches)){
    if(b.kind !== "narkotinis") continue;
    const g = narcAccountingIdentity(db,b);
    groups.set(g.id,g);
  }
  for(const e of entries){
    if(!groups.has(e.accounting_id)) groups.set(e.accounting_id,{
      id:e.accounting_id,med_key:e.med_key,name:e.name,unit:e.unit,form:e.form,strength:e.strength,origin:e.origin
    });
  }
  return groups;
}
function narcAccountingLabel(g){
  return [g.name,g.form,g.unit,g.origin].filter(Boolean).join(" | ");
}

// A stock package is useful for grouping draft turnover data. It is not
// automatically a verified regulatory reporting dosage or official package.
function narcStockPackage(record,batch={}){
  const size=Number(record.pack_size ?? batch.pack_size);
  const unit=String(record.pack_unit || batch.pack_unit || "").trim();
  const containerSize=Number(record.container_size ?? batch.container_size);
  const containerUnit=String(record.container_unit || batch.container_unit || "").trim();
  if(!(size>0)||!unit)return {package_id:"",package_label:"Pakuotė nepatikslinta"};
  const container=containerSize>0&&containerUnit ? ` po ${containerSize} ${containerUnit}` : "";
  return {package_id:JSON.stringify([size,unit.toLowerCase(),container?containerSize:null,container?containerUnit.toLowerCase():""]),
    package_label:`${size} ${unit}${container}`};
}
function narcReportGroupKey(entry,type){
  return type==="quarter"?JSON.stringify([entry.accounting_id,entry.package_id||""]):entry.accounting_id;
}
function narcReportGroups(db,entries,type){
  if(type!=="quarter")return narcAccountingGroups(db,entries);
  const groups=new Map();
  for(const b of Object.values(db.batches)){
    if(b.kind!=="narkotinis")continue;
    const g=narcAccountingIdentity(db,b),pack=narcStockPackage(b);
    groups.set(narcReportGroupKey({accounting_id:g.id,...pack},type),{...g,...pack});
  }
  for(const e of entries){
    const groupKey=narcReportGroupKey(e,type);
    if(!groups.has(groupKey))groups.set(groupKey,{
      name:e.name,form:e.form,strength:e.strength||"",origin:e.origin,unit:e.unit,
      package_label:e.package_label||"Pakuotė nepatikslinta"
    });
  }
  return groups;
}
function narcSheetHeaderInfo(g){
  const item = g && typeof g === "object" ? g : {};
  const isVet = item.origin === "VET";
  const vetBadge = isVet ? "VET" : "Kilmė nepatvirtinta (VET / žmonių vaistas)";
  const strengthText = item.strength || "nenurodytas";
  const formText = item.form || "nenurodyta";
  const unitText = item.unit || "–";
  const isMeasure = /^(ml|g|l|kg)$/i.test(String(unitText).trim());
  const dosageNote = isMeasure
    ? "1 priedo matavimo vienetas – dozuotė; daugiadoziams flakonams ml/g į dozuotes automatiškai neverčiami – patikrinkite ranka."
    : "1 priedo matavimo vienetas – dozuotė (tabletė, kapsulė, ampulė ir kt.).";
  const summaryText = `Preparatas: ${item.name || "–"} | Žyma: ${vetBadge} | Stiprumas: ${strengthText} | Forma: ${formText} | Sandėlio vnt.: ${unitText} (${dosageNote})`;
  return { isVet, vetBadge, strengthText, formText, unitText, dosageNote, summaryText };
}
function classifyNarcSupplierChannel(supplierName, supplierList){
  const raw = String(supplierName || "").trim();
  if(!raw || raw === "–") return "unknown";
  const fold = v => String(v || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const f = fold(raw);
  const matched = Array.isArray(supplierList)
    ? supplierList.find(x => x && fold(x.name) === f)
    : null;
  const hay = [f, fold(matched && matched.notes)].filter(Boolean).join(" ");
  if(/\bvaistin/.test(hay) && !/\bdidmenin/.test(hay)) return "pharmacy";
  return "wholesaler";
}
function narcQuarterDeadline(toYm){
  const m = /^(\d{4})-(\d{2})$/.exec(String(toYm || "").trim());
  if(!m) return "iki kito mėnesio 15 d.";
  let y = Number(m[1]), mo = Number(m[2]) + 1;
  if(mo > 12){ y += 1; mo = 1; }
  return `${y}-${String(mo).padStart(2, "0")}-15`;
}

function getNarcEntries(accountingFilter){
  const mDb = loadM(), nDb = loadN(), farms = loadA().farms;
  const rawEvents = [];

  for(const m of mDb.movements){
    if(m.kind !== "narkotinis") continue;
    const identity = narcAccountingIdentity(mDb,m,mDb.batches[m.batch]);
    const mk = identity.med_key;
    const identityFields = {accounting_id:identity.id,form:identity.form,strength:identity.strength,origin:identity.origin,...narcStockPackage(m,mDb.batches[m.batch])};
    if(accountingFilter && identity.id !== accountingFilter) continue;
    if(m.type === "užpajamavimas"){
      rawEvents.push({
        sortDate: m.received_at || "", at: m.at || "", med_key: mk, ...identityFields, name: identity.name, unit: identity.unit,
        in_date: m.received_at || "", supplier: (m.invoice && m.invoice.supplier) || ownerLabel(m.owner, farms),
        doc: `Sąskaita ${(m.invoice && m.invoice.number) || "–"}${(m.invoice && m.invoice.date) ? ", " + m.invoice.date : ""}`,
        qty_in: m.qty, expiry: m.expiry || "–", serial: m.serial || "–",
        use_date: "–", qty_out: 0, animal_reg: "–", vet: ""
      });
    } else if(m.type === "nuostolis"){
      rawEvents.push({sortDate:m.received_at||"",at:m.at||"",med_key:mk,...identityFields,name:identity.name,unit:identity.unit,
        in_date:"–",supplier:"Nurašytas nuostolis",doc:`${m.vial_code||"–"} | ${m.loss_reason||""}`,qty_in:0,qty_out:0,qty_adjustment:m.qty,
        expiry:m.expiry||"–",serial:m.serial||"–",use_date:"–",animal_reg:"–",vet:m.vet||""});
    } else if(m.type === "nurašymas"){
      const f = m.farm_id ? farms[m.farm_id] : null;
      const regText = m.seq_no
        ? `Gyd. žurn. Nr. ${m.seq_no} (${m.animal_num || ""}${f ? ", " + f.holder : ""})`
        : `Gyd. žurn. (juodraštis) (${m.animal_num || ""}${f ? ", " + f.holder : ""})`;
      rawEvents.push({
        sortDate: m.received_at || "", at: m.at || "", med_key: mk, ...identityFields, name: identity.name, unit: identity.unit,
        in_date: "–", supplier: "–", doc: "–", qty_in: 0,
        expiry: m.expiry || "–", serial: m.serial || "–",
        use_date: m.received_at || "", qty_out: Math.abs(m.qty), animal_reg: regText, vet: m.vet || ""
      });
    }
  }

  for(const c of nDb.corrections){
    const identity = narcAccountingIdentity(mDb,c,mDb.batches[c.batchId]);
    if(accountingFilter && identity.id !== accountingFilter) continue;
    rawEvents.push({
      sortDate: c.date || "", at: c.at || "", med_key: identity.med_key, accounting_id:identity.id, form:identity.form, strength:identity.strength, origin:identity.origin, ...narcStockPackage(c,mDb.batches[c.batchId]), name:identity.name, unit:identity.unit,
      in_date: "–", supplier: "Korekcinis įrašas",
      doc: `${c.date || ""} | ${c.qty > 0 ? "+" : ""}${fmtQ(c.qty)} ${c.unit} | ${c.reason || "Tikslinimas"}`,
      qty_in: 0, qty_out: 0, qty_adjustment: c.qty, expiry: c.expiry || "–", serial: c.serial || "–",
      use_date: "–", animal_reg: "–", vet: c.vet || ""
    });
  }

  rawEvents.sort((a,b) => a.sortDate.localeCompare(b.sortDate) || a.at.localeCompare(b.at));
  const balByMed = {};
  for(const e of rawEvents){
    balByMed[e.accounting_id] = Math.round(((balByMed[e.accounting_id] || 0) + e.qty_in - e.qty_out + (e.qty_adjustment || 0)) * 1000) / 1000;
    e.balance = balByMed[e.accounting_id];
  }
  return rawEvents;
}

function findPendingTreatmentMed(tDb, pending){
  const treatment = tDb.treatments.find(t => t.id === pending.treatment_id);
  if(!treatment || !Array.isArray(treatment.meds)) return null;
  let index = pending.medIndex;
  if(!Number.isInteger(index)){
    let matches = treatment.meds
      .map((med, i) => ({ med, i }))
      .filter(x => x.med.batchId === pending.batchId && x.med.kind === "narkotinis" && x.med.narcoticStatus !== "rejected" && x.med.narcoticStatus !== "cancelled");
    if(pending.status==="approved") matches=matches.filter(x=>x.med.narcoticStatus==="approved");
    if(Number.isFinite(Number(pending.qty))){
      const byQty=matches.filter(x=>Math.abs(Number(x.med.qty)-Number(pending.qty))<0.000001);
      if(byQty.length) matches=byQty;
    }
    if(matches.length !== 1) return null;
    index = matches[0].i;
  }
  const med = treatment.meds[index];
  if(!med || med.batchId !== pending.batchId || med.kind !== "narkotinis") return null;
  return { treatment, med };
}

function getNarcWithdrawalRows(nDb, mDb){
  const rows = [...nDb.withdrawals];
  const ids = new Set(rows.map(row => row.id));
  for(const p of nDb.pending){
    if(ids.has(p.id)) continue;
    rows.push({ ...p, status: p.status === "editing" ? "editing" : "pending" });
    ids.add(p.id);
  }
  for(const m of mDb.movements){
    if(m.type !== "nurašymas" || m.kind !== "narkotinis") continue;
    const id = m.withdrawal_id || m.id;
    if(ids.has(id)) continue;
    rows.push({
      id, movement_id: m.id, status: "approved", created_at: m.at || "",
      treatment_id: m.treatment_id, seq_no: m.seq_no, date: m.received_at,
      farm_id: m.farm_id, animal_num: m.animal_num, owner: m.owner,
      batchId: m.batch, medIndex: m.medIndex, name: m.name, serial: m.serial, expiry: m.expiry,
      qty: Math.abs(num(m.qty)), unit: m.unit, vet: m.vet || ""
    });
    ids.add(id);
  }
  return rows.sort((a,b) => (b.created_at || b.approved_at || "").localeCompare(a.created_at || a.approved_at || ""));
}

function currentOperator(entry){
  return norm(localStorage.getItem(VETSTORE)) || norm(entry && entry.vet);
}

function migrateLegacyRejectedNarcotics(){
  const nDb=loadN();
  const legacy=nDb.rejected.filter(row=>!nDb.pending.some(p=>p.id===row.id)&&!nDb.withdrawals.some(w=>w.id===row.id));
  if(!legacy.length){ narcMigrationWarning=""; return; }
  const tDb=loadT(), mDb=loadM();
  let changed=false, skipped=0;
  for(const row of legacy){
    if(!row.id){ skipped++; continue; }
    if(mDb.movements.some(m=>m.withdrawal_id===row.id)){ skipped++; continue; }
    const treatment=tDb.treatments.find(t=>t.id===row.treatment_id);
    if(!treatment||!Array.isArray(treatment.meds)){ skipped++; continue; }
    let index=row.medIndex;
    if(!Number.isInteger(index)){
      const matches=treatment.meds.map((med,i)=>({med,i})).filter(x=>x.med.batchId===row.batchId&&x.med.kind==="narkotinis"&&x.med.narcoticStatus==="rejected");
      if(matches.length!==1){ skipped++; continue; }
      index=matches[0].i;
    }
    const med=treatment.meds[index];
    if(!med||med.batchId!==row.batchId||med.kind!=="narkotinis"||med.narcoticStatus!=="rejected"){ skipped++; continue; }
    med.narcoticStatus="editing";
    delete med.narcoticStatusReason;
    const pending={...row,status:"editing"};
    delete pending.rejected_at;
    delete pending.rejection_reason;
    nDb.pending.push(pending);
    nDb.withdrawals.push({...pending,status:"editing"});
    changed=true;
  }
  if(changed){
    try{ persistMany([[STORE_T,tDb],[STORE_N,nDb]]); }
    catch(e){
      narcMigrationWarning="Nepavyko paruošti ankstesnių narkotinių įrašų taisymui; duomenys nepakeisti.";
      alert("Nepavyko paruošti ankstesnių atmestų narkotinių eilučių taisymui: "+e.message);
      return;
    }
  }
  narcMigrationWarning=skipped?`Nepavyko susieti ${skipped} ankstesnių atmestų narkotinių įrašų su gydymu; jie nepakeisti.`:"";
}

function renderN(){
  migrateLegacyRejectedNarcotics();
  const nDb = loadN(), mDb = loadM(), farms = loadA().farms;
  const narcStockTbl = $("narc-stock-table");
  if(narcStockTbl){
    const showZero = Boolean($("narc-stock-zero")?.checked);
    const today = todayStr();
    const narcBatches = Object.values(mDb.batches || {})
      .filter(b => b && b.kind === "narkotinis" && (showZero || b.qty_left > 0))
      .sort((a,b) => (a.expiry || "9999").localeCompare(b.expiry || "9999") || a.name.localeCompare(b.name));
    if($("narc-stock-count")) $("narc-stock-count").textContent = narcBatches.length ? `(${narcBatches.length} part.)` : "";
    if($("narc-stock-empty")) $("narc-stock-empty").classList.toggle("hidden", narcBatches.length > 0);
    narcStockTbl.classList.toggle("hidden", narcBatches.length === 0);
    tableOf(narcStockTbl, ["Sandėlis","Laisva","Fizinis","Rezervuota","Narkotinis vaistas","Serija","Galioja iki","Pakuotė"],
      narcBatches.map(b => {
        const res = pendingNarcQty(b.id, nDb.pending);
        const freeVal = fmtQ(availableQty(b, nDb.pending)) + (b.unit ? " " + b.unit : "");
        const physVal = fmtQ(b.qty_left) + (b.unit ? " " + b.unit : "");
        const resVal = res > 0 ? (fmtQ(res) + (b.unit ? " " + b.unit : "")) : "–";
        return {
          cells: [
            ownerLabel(b.owner, farms),
            freeVal,
            physVal,
            resVal,
            b.name,
            b.serial || "–",
            b.expiry || "be galiojimo",
            b.pack_size ? `${b.pack_size} ${b.pack_unit || ""}`.trim() : "–"
          ],
          exp: b.expiry
        };
      }),
      r => ({ cls: (r.exp && r.exp < today) ? "bad" : "" }));
    const headFree = narcStockTbl.querySelector("thead th:nth-child(2)");
    if(headFree) headFree.style.cssText = "white-space:nowrap;width:1%;text-align:right;";
    narcStockTbl.querySelectorAll("tbody tr").forEach(row => {
      if(row.cells[1]) row.cells[1].style.cssText = "white-space:nowrap;width:1%;text-align:right;font-weight:700;";
    });
  }
  const withdrawalRows=getNarcWithdrawalRows(nDb,mDb);
  const badge = $("narc-badge");
  if(badge){
    badge.textContent = String(nDb.pending.length);
    badge.classList.toggle("hidden", nDb.pending.length === 0);
  }
  checkNarcAutoReminders();

  const activeRows=withdrawalRows.filter(row=>row.status==="pending"||row.status==="editing").length;
  $("narc-pend-cnt").textContent = activeRows ? `(${activeRows} laukia arba taisoma)` : "";
  const tbl=$("narc-withdrawals-tbl"); tbl.textContent="";
  $("narc-withdrawals-empty").classList.toggle("hidden",withdrawalRows.length>0);
  if(withdrawalRows.length){
    const hr = el("tr");
    ["Gydymo data","Gydymo Nr.","Ūkis ir gyvulys","Vaistas ir serija","Kiekis","Būsena","Patvirtinimo / atšaukimo informacija","Veiksmai"].forEach(h => hr.appendChild(el("th",h)));
    const th = el("thead"); th.appendChild(hr); tbl.appendChild(th);
    const tb = el("tbody");
    for(const row of withdrawalRows){
      const status=row.status||"pending";
      const statusText={pending:"Laukia patvirtinimo",editing:"Taisomas",approved:"Nurašytas",cancelled:"Atšauktas"}[status]||"Laukia patvirtinimo";
      const tr=el("tr",null,status==="pending"||status==="editing"?"warn":"");
      tr.appendChild(el("td",row.date||""));
      tr.appendChild(el("td",row.seq_no?`Nr. ${row.seq_no}`:"Juodraštis"));
      const numDisp = typeof shortAnimalNumber === "function" ? shortAnimalNumber(row.animal_num) : (row.animal_num || "");
      const tdWho = el("td", `${numDisp} (${row.holder_info || ""})`);
      if(row.animal_num) tdWho.title = `${row.animal_num} (${row.holder_info || ""})`;
      tr.appendChild(tdWho);
      tr.appendChild(el("td",`${row.name||"Vaistas"} [ser. ${row.serial||"–"}]`));
      tr.appendChild(el("td",`${fmtQ(row.qty)} ${row.unit||""}`));
      tr.appendChild(el("td",statusText));
      const info=el("td");
      if(status==="approved") info.textContent=`Patvirtino: ${row.approved_by||"–"}; ${row.approved_at||"–"}`;
      else if(status==="cancelled"){
        const stockText=row.actual_use==="used"?"Vaistas panaudotas; likutis nekeistas.":row.returned_to_stock?"Vaistas nepanaudotas; kiekis grąžintas į likutį.":"Likutis nekeistas.";
        info.textContent=`Atšaukė: ${row.cancelled_by||"–"}; ${row.cancelled_at||"–"}. Priežastis: ${row.cancel_reason||"–"}. ${stockText}`;
      }
      else info.textContent="";
      tr.appendChild(info);
      const tdAct=el("td");
      if(status==="pending"||status==="editing"){
        if(status==="pending"){
          const bOk=el("button","Patvirtinti"); bOk.type="button"; bOk.style.padding="4px 10px"; bOk.style.marginRight="6px";
          bOk.onclick=()=>{
            const md=loadM(), nd=loadN(), td=loadT();
            const pending=nd.pending.find(item=>item.id===row.id);
            if(!pending){ alert("Šis nurašymas jau pasikeitė. Atnaujink skirtuką."); return; }
            if(pending.status==="editing"){ alert("Pirmiausia išsaugok narkotinio vaisto eilutės pataisymą."); return; }
            const actor=currentOperator(pending);
            if(!actor){ alert("Nustatymuose arba gydymo įraše įrašyk gydytojo vardą, kad būtų užfiksuota, kas patvirtino nurašymą."); return; }
            const batch=md.batches[pending.batchId];
            if(!batch || batch.kind!=="narkotinis"){ alert("Narkotinio vaisto partija nerasta. Nurašymas nepatvirtintas."); return; }
            const linked=findPendingTreatmentMed(td,pending);
            if(!linked){ alert("Nepavyko susieti nurašymo su gydymo įrašu. Nieko neįrašyta."); return; }
            if((batch.owner||VET_OWNER)!==(pending.owner||VET_OWNER) || ((batch.owner||VET_OWNER)!==VET_OWNER && batch.owner!==linked.treatment.farm_id) || batch.unit!==pending.unit || Math.abs(Number(linked.med.qty)-Number(pending.qty))>0.000001){alert("Gydymo eilutė arba partija pasikeitė. Patikslink narkotinio vaisto eilutę.");return;}
            const qty=Number(pending.qty);
            const otherReserved=pendingNarcQty(batch.id,nd.pending.filter(item=>item.id!==pending.id));
            const free=Math.max(0,batch.qty_left-otherReserved);
            if(!Number.isFinite(qty)||qty<=0||free+0.0000001<qty){ alert(`Nurašymo kiekis netinkamas arba laisvo likučio nepakanka (laisva: ${fmtQ(free)} ${batch.unit}).`); return; }
            const now=new Date().toISOString(), movementId=uid();
            const ov=window.vetOpenedVials;
            let vialAllocations=null;
            const evalMs=ov?.treatmentTimeMs(pending,linked);
            if(!ov||!Number.isFinite(evalMs)||evalMs>Date.now()){alert("Trūksta faktinio panaudojimo laiko. Pasirink „Nepatvirtinti“ ir patikslink gydymo eilutę.");return;}
            if(ov.laterStockMovement([...md.movements,...nd.corrections],batch.id,evalMs,pending.date)){
              alert("Yra vėlesnis partijos judėjimas. Reikia atsekamos korekcijos; nurašymas nepatvirtintas.");return;
            }
            if(ov){
              try{
                const plan=ov.planVialConsumption(batch,md.catalog[batch.med_key],qty,{choice:pending.vialChoice||"auto",openedAtIso:pending.vialOpenedAt||linked.med.vialOpenedAt||new Date(evalMs).toISOString(),evalTimeMs:evalMs,reservedQty:otherReserved});
                if(!plan.ok) throw new Error(plan.error);
                if(typeof pending.vialPlanSummary==="string" && pending.vialPlanSummary!==(plan.summaryText||"")) throw new Error("Flakonų paskirstymas pasikeitė; pasirink „Nepatvirtinti“ ir atnaujink eilutę.");
                const res=ov.applyVialConsumption(batch,md.catalog[batch.med_key],qty,{
                  choice:pending.vialChoice||"auto",
                  openedAtIso:pending.vialOpenedAt||linked.med.vialOpenedAt||new Date(evalMs).toISOString(),
                  evalTimeMs:evalMs,
                  reservedQty:otherReserved,
                  uidFn:uid
                });
                vialAllocations=res.allocations;
                if(res.summaryText) linked.med.vialPlanSummary=res.summaryText;
              }catch(e){
                alert(e.message||"Nepavyko nurašyti narkotinio vaisto flakono.");
                return;
              }
            }else{
              batch.qty_left=Math.round((batch.qty_left-qty)*1000)/1000;
            }
            linked.med.qty=qty; linked.med.narcoticStatus="approved"; linked.med.narcoticApprovedAt=now; linked.med.narcoticApprovedBy=actor;
            if(vialAllocations) linked.med.vialAllocations=vialAllocations;
            delete linked.med.narcoticStatusReason;
            const mv={
              id:movementId,withdrawal_id:pending.id,at:now,type:"nurašymas",owner:pending.owner,
              received_at:pending.date,used_at:new Date(evalMs).toISOString(),batch:batch.id,name:batch.name,kind:"narkotinis",
              serial:batch.serial,expiry:batch.expiry,qty:-qty,unit:batch.unit,
              treatment_id:pending.treatment_id,medIndex:pending.medIndex,farm_id:pending.farm_id,animal_num:pending.animal_num,
              seq_no:pending.seq_no,vet:actor,approved_at:now,approved_by:actor
            };
            if(vialAllocations) mv.vialAllocations=vialAllocations;
            md.movements.push(mv);
            nd.pending=nd.pending.filter(item=>item.id!==pending.id);
            let saved=nd.withdrawals.find(item=>item.id===pending.id);
            if(!saved){ saved={...pending}; nd.withdrawals.push(saved); }
            Object.assign(saved,pending,{status:"approved",qty,firstDoseAt:new Date(evalMs).toISOString(),approved_at:now,approved_by:actor,movement_id:movementId});
            try{ persistMany([[STORE_M,md],[STORE_T,td],[STORE_N,nd]]); }
            catch(e){ alert("Nepavyko išsaugoti nurašymo: "+e.message); return; }
            renderM(); renderT(); renderN();
          };
          const bNo=el("button","Nepatvirtinti","sec"); bNo.type="button"; bNo.style.padding="4px 10px";
          bNo.onclick=()=>{
            const nd=loadN(),td=loadT();
            const pending=nd.pending.find(item=>item.id===row.id);
            if(!pending){ alert("Šis nurašymas jau pasikeitė. Atnaujink skirtuką."); return; }
            const linked=findPendingTreatmentMed(td,pending);
            if(!linked){ alert("Nepavyko susieti nurašymo su gydymo įrašu. Nieko nepakeista."); return; }
            pending.status="editing"; linked.med.narcoticStatus="editing";
            let saved=nd.withdrawals.find(item=>item.id===pending.id);
            if(!saved){ saved={...pending}; nd.withdrawals.push(saved); }
            Object.assign(saved,pending,{status:"editing"});
            try{ persistMany([[STORE_T,td],[STORE_N,nd]]); }
            catch(e){ alert("Nepavyko atverti taisymo: "+e.message); return; }
            renderN(); openNarcoticEdit(pending.id);
          };
          tdAct.appendChild(bOk); tdAct.appendChild(bNo);
        }else{
          const resume=el("button","Tęsti taisymą"); resume.type="button"; resume.style.padding="4px 10px";
          resume.onclick=()=>openNarcoticEdit(row.id);
          tdAct.appendChild(resume);
        }
      }else if(status==="approved"){
        if(cancellingWithdrawalId===row.id){
          const form=el("div");
          const usage=el("select");
          usage.appendChild(el("option","Pasirink vaisto būklę")).value="";
          usage.appendChild(el("option","Vaistas nepanaudotas — grąžinti likutį")).value="unused";
          usage.appendChild(el("option","Vaistas panaudotas — likučio nekeisti")).value="used";
          const reason=el("input"); reason.type="text"; reason.placeholder="Atšaukimo priežastis (privaloma)";
          reason.style.margin="6px 0";
          const save=el("button","Išsaugoti atšaukimą","danger"); save.type="button"; save.style.padding="4px 10px";
          save.onclick=()=>{
            const md=loadM(),nd=loadN(),td=loadT();
            const current=getNarcWithdrawalRows(nd,md).find(item=>item.id===row.id);
            if(!current||current.status!=="approved"){ alert("Šis nurašymas jau pasikeitė. Atnaujink skirtuką."); return; }
            const why=norm(reason.value), actor=currentOperator(current);
            if(!why){ alert("Atšaukimo priežastis būtina."); return; }
            if(!usage.value){ alert("Nurodyk, ar vaistas faktiškai panaudotas."); return; }
            if(!actor){ alert("Nustatymuose arba gydymo įraše įrašyk gydytojo vardą, kad būtų užfiksuota, kas atšaukė nurašymą."); return; }
            const movement=md.movements.find(item=>item.id===current.movement_id||item.withdrawal_id===current.id||item.id===current.id);
            if(!movement){ alert("Nepavyko rasti pirminio nurašymo judėjimo. Atšaukimas neatliktas."); return; }
            const linked=findPendingTreatmentMed(td,current);
            if(!linked){ alert("Nepavyko rasti susieto gydymo įrašo. Atšaukimas neatliktas."); return; }
            const now=new Date().toISOString(), qty=Math.abs(Number(movement.qty));
            const batch=md.batches[movement.batch||current.batchId];
            if(!Number.isFinite(qty)||qty<=0){ alert("Pirminio nurašymo kiekis netinkamas. Atšaukimas neatliktas."); return; }
            const returned=usage.value==="unused";
            if(returned){
              if(!batch){ alert("Vaisto partija nerasta; likutis negali būti grąžintas."); return; }
              const ov=window.vetOpenedVials;
              if(!ov){alert("Flakonų modulis neįkeltas.");return;}
              try{ov.returnVialConsumption(batch,movement,now);}
              catch(e){alert(e.message);return;}
              nd.corrections.push({
                id:uid(),date:todayStr(),at:now,batchId:batch.id,movement_id:movement.id,med_key:batch.med_key||current.med_key||key(batch.name),
                name:batch.name||current.name,unit:batch.unit||current.unit,qty,expiry:batch.expiry||current.expiry||"",
                serial:batch.serial||current.serial||"",reason:`Atšauktas nurašymas Nr. ${current.seq_no||"?"}: ${why}`,vet:actor
              });
            }
            let saved=nd.withdrawals.find(item=>item.id===current.id);
            if(!saved){ saved={...current}; nd.withdrawals.push(saved); }
            Object.assign(saved,{status:"cancelled",cancel_reason:why,cancelled_at:now,cancelled_by:actor,returned_to_stock:returned,returned_qty:returned?qty:0,actual_use:usage.value});
            linked.med.narcoticStatus="cancelled"; linked.med.narcoticCancelledAt=now; linked.med.narcoticCancelledBy=actor;
            linked.med.narcoticActualUse=usage.value; linked.med.narcoticCancelReason=why;
            if(returned && linked.treatment && Array.isArray(linked.treatment.meds)){
              const allCancelledUnused = linked.treatment.meds.every(m => m && m.narcoticStatus === "cancelled" && m.narcoticActualUse !== "used");
              if(allCancelledUnused){
                linked.treatment.outcome = "Atšaukta";
                linked.treatment.outcome_date = todayStr();
                linked.treatment.milk_withdrawal_until = null;
                linked.treatment.milk_withdrawal_status = "none";
                linked.treatment.meat_withdrawal_until = null;
                linked.treatment.meat_withdrawal_status = "none";
              }
            }
            try{ persistMany([[STORE_M,md],[STORE_T,td],[STORE_N,nd]]); }
            catch(e){ alert("Nepavyko išsaugoti atšaukimo: "+e.message); return; }
            cancellingWithdrawalId=null; renderM(); renderT(); renderN();
          };
          const close=el("button","Uždaryti","sec"); close.type="button"; close.style.padding="4px 10px"; close.style.marginLeft="5px";
          close.onclick=()=>{ cancellingWithdrawalId=null; renderN(); };
          form.appendChild(usage); form.appendChild(document.createElement("br")); form.appendChild(reason); form.appendChild(document.createElement("br")); form.appendChild(save); form.appendChild(close);
          tdAct.appendChild(form);
        }else{
          const cancel=el("button","Atšaukti nurašymą","danger"); cancel.type="button"; cancel.style.padding="4px 10px";
          cancel.onclick=()=>{ cancellingWithdrawalId=row.id; renderN(); };
          tdAct.appendChild(cancel);
        }
      }
      tr.appendChild(tdAct);
      tb.appendChild(tr);
    }
    tbl.appendChild(tb);
  }

  const allEntries = getNarcEntries();
  const narcDrugs = narcAccountingGroups(mDb,allEntries);
  const dSel = $("narc-drug"), prevD = dSel.value;
  dSel.textContent = "";
  const dKeys = [...narcDrugs.keys()].sort((a,b) => narcAccountingLabel(narcDrugs.get(a)).localeCompare(narcAccountingLabel(narcDrugs.get(b))));
  for(const k of dKeys){ const o = el("option", narcAccountingLabel(narcDrugs.get(k))); o.value = k; dSel.appendChild(o); }
  if(dKeys.includes(prevD)) dSel.value = prevD;

  const activeKey = dSel.value;
  const f1 = $("narc-from").value || "0000-01", f2 = $("narc-to").value || "9999-12";
  const entries = activeKey ? allEntries.filter(e => { if(e.accounting_id !== activeKey) return false; const ym = e.sortDate.slice(0,7); return ym >= f1 && ym <= f2; }) : [];
  $("narc-cnt").textContent = entries.length ? `(${entries.length})` : "";
  $("narc-empty").classList.toggle("hidden", entries.length > 0);
  $("narc-tbl").classList.toggle("hidden", !entries.length);
  $("narc-head").textContent = activeKey && narcDrugs.has(activeKey) ? narcSheetHeaderInfo(narcDrugs.get(activeKey)).summaryText : "";
  tableOf($("narc-tbl"),
    ["1. Gavimo data","2. Tiekėjas","3. Dokumentas","4. Gautas kiekis","5. Tinkamumo laikas","6. Serija","7. Sunaudojimo data","8. Sunaudotas kiekis","9. Gyvūno reg. Nr. Gydymų žurn.","10. Likutis","11. Gydytojas"],
    entries.map(e => ({
      cells: [
        e.in_date, e.supplier, e.doc,
        e.qty_in > 0 ? `${fmtQ(e.qty_in)} ${e.unit}` : "–",
        e.expiry, e.serial, e.use_date,
        e.qty_out > 0 ? `${fmtQ(e.qty_out)} ${e.unit}` : "–",
        e.animal_reg, `${fmtQ(e.balance)} ${e.unit}`, e.vet || (localStorage.getItem(VETSTORE) || "")
      ]
    }))
  );
}

$("narc-drug").onchange = renderN;
$("narc-from").onchange = renderN;
$("narc-to").onchange = renderN;
if($("narc-journal-print")){
  $("narc-journal-print").onclick = () => {
    const mDb = loadM(), allEntries = getNarcEntries(), narcDrugs = narcAccountingGroups(mDb, allEntries);
    const activeKey = $("narc-drug") ? $("narc-drug").value : "";
    if(!activeKey || !narcDrugs.has(activeKey)){ alert("Pasirinkite narkotinį preparatą."); return; }
    const g = narcDrugs.get(activeKey);
    const hdr = narcSheetHeaderInfo(g);
    const f1 = ($("narc-from") && $("narc-from").value) || "0000-01";
    const f2 = ($("narc-to") && $("narc-to").value) || "9999-12";
    const entries = allEntries.filter(e => { if(e.accounting_id !== activeKey) return false; const ym = e.sortDate.slice(0,7); return ym >= f1 && ym <= f2; });
    if(!entries.length){ alert("Pasirinktu laikotarpiu šio preparato įrašų nėra."); return; }
    const vet = localStorage.getItem(VETSTORE) || "______________________";
    const prov = typeof loadProviderProfile === "function" ? loadProviderProfile() : {};
    const provLine = [prov.providerName, prov.providerCode ? `kodas ${prov.providerCode}` : "", prov.providerPhone ? `tel. ${prov.providerPhone}` : ""].filter(Boolean).join(", ");
    const vetMarkHtml = hdr.isVet ? `<span style="display:inline-block;border:2px solid #000;padding:2px 8px;font-weight:700;margin-left:8px;">VET</span>` : `<span style="margin-left:8px;font-weight:600;">[Kilmė nepatvirtinta: VET / žmonių vaistas]</span>`;
    let html = `<div class="p-page">
      <h1>Narkotinių vaistinių preparatų ir narkotinių veterinarinių vaistų apskaitos žurnalas (V-1099 1 priedo juodraštis) ${vetMarkHtml}</h1>
      <div class="p-meta">
        ${provLine ? `Paslaugų teikėjas: <b>${esc(provLine)}</b> &nbsp;|&nbsp; ` : ""}Pavadinimas: <b>${esc(g.name)}</b> &nbsp;|&nbsp; Stiprumas: <b>${esc(hdr.strengthText)}</b> &nbsp;|&nbsp; Farmacinė forma: <b>${esc(hdr.formText)}</b><br>
        Sandėlio matavimo vienetas: <b>${esc(hdr.unitText)}</b> &nbsp;|&nbsp; Laikotarpis: <b>${esc(f1 === "0000-01" && f2 === "9999-12" ? "Visas" : f1 + " – " + f2)}</b> &nbsp;|&nbsp; <b>Puslapis 1</b>
      </div>
      <p class="p-meta"><b>Pastaba (juodraštis):</b> ${esc(hdr.dosageNote)} Galutinė V-1099 TAR redakcija (2027-01-01 ar 2027-03-01) dar tikrintina.</p>
      <table><thead><tr>
        <th>1. Gavimo data</th><th>2. Tiekėjo pavadinimas</th><th>3. Dokumentas (pav., Nr., data)</th><th class="num">4. Gautas kiekis</th><th>5. Tinkamumo laikas</th><th>6. Serija</th><th>7. Sunaudojimo data</th><th class="num">8. Sunaudotas kiekis</th><th>9. Gyvūno reg. Nr. gydymų žurnale</th><th class="num">10. Likutis</th><th>11. Vet. gydytojo vardas, pavardė, parašas</th>
      </tr></thead><tbody>`;
    for(const e of entries){
      html += `<tr>
        <td>${esc(e.in_date)}</td><td>${esc(e.supplier)}</td><td>${esc(e.doc)}</td>
        <td class="num">${e.qty_in > 0 ? esc(`${fmtQ(e.qty_in)} ${e.unit}`) : "–"}</td>
        <td>${esc(e.expiry)}</td><td>${esc(e.serial)}</td><td>${esc(e.use_date)}</td>
        <td class="num">${e.qty_out > 0 ? esc(`${fmtQ(e.qty_out)} ${e.unit}`) : "–"}</td>
        <td>${esc(e.animal_reg)}</td><td class="num">${esc(`${fmtQ(e.balance)} ${e.unit}`)}</td>
        <td>${esc(e.vet || vet)}</td>
      </tr>`;
    }
    html += `</tbody></table>
      <p style="margin-top:20px">Atsakingas veterinarijos gydytojas: <b>${esc(vet)}</b> &nbsp;&nbsp; Parašas / spaudas: _____________________</p>
    </div>`;
    $("print-sheet").innerHTML = html;
    window.print();
  };
}

function renderNarcCorrectionVials(){
  const batch=loadM().batches[$("nc-batch").value], sel=$("nc-vial");
  sel.textContent="";sel.appendChild(el("option","Neatidarytas / nepriskirtas likutis")).value="";
  if(batch && Array.isArray(batch.openedVials))for(const v of batch.openedVials){
    if(!v||v.status!=="open")continue;
    const o=el("option",`${v.code} — ${fmtQ(v.qty_left)} / ${fmtQ(v.capacity)} ${batch.unit}`);o.value=v.id;sel.appendChild(o);
  }
  // Jei konkrečiai atidarytos pakuotės yra, gydytojas pats turi pasirinkti koreguojamą pakuotę.
  sel.value="";
}
$("nc-batch").onchange=renderNarcCorrectionVials;
$("narc-corr-btn").onclick = () => {
  const box = $("narc-corr-box");
  box.classList.toggle("hidden");
  if(!box.classList.contains("hidden")){
    const sel = $("nc-batch"); sel.textContent = "";
    for(const b of Object.values(loadM().batches).filter(x => x.kind === "narkotinis")){
      const reserved = pendingNarcQty(b.id);
      const o = el("option", `${b.name} [ser. ${b.serial||"–"}] (fizinis: ${fmtQ(b.qty_left)}, rezervuota: ${fmtQ(reserved)} ${b.unit})`);
      o.value = b.id; sel.appendChild(o);
    }
    $("nc-date").value = todayStr();
    renderNarcCorrectionVials();
  }
};
$("nc-cancel").onclick = () => $("narc-corr-box").classList.add("hidden");
$("nc-save").onclick = () => {
  const bId = $("nc-batch").value, dt = $("nc-date").value, q = num($("nc-qty").value), reason = norm($("nc-reason").value);
  if(!bId || !dt || isNaN(q) || q === 0 || !reason){ alert("Užpildyk visus korekcinio įrašo laukelius (kiekį ir priežastį)."); return; }
  const md = loadM(), nd = loadN(), b = md.batches[bId];
  if(!b||b.kind!=="narkotinis"){ alert("Narkotinio vaisto partija nerasta. Korekcija neįrašyta."); return; }
  const reserved = pendingNarcQty(b.id, nd.pending);
  const ov=window.vetOpenedVials, at=new Date().toISOString(), actor=norm(localStorage.getItem(VETSTORE)||"");
  if(!ov||!actor||dt>todayStr()){alert("Nurodyk gydytoją ir faktinę korekcijos datą; flakonų modulis turi būti įkeltas.");return;}
  if(reserved>0){alert("Pirmiausia sutvarkyk laukiančius šios partijos nurašymus, kad korekcija nekeistų rezervuotų flakonų.");return;}
  let vialFields;
  try{vialFields=ov.correctBatchStock(b,q,{vialId:$("nc-vial").value,reservedQty:reserved,at});}
  catch(e){alert(e.message);return;}
  nd.corrections.push({
    id: uid(), at, batchId: b.id, med_key: b.med_key,...vialFields,
    name: b.name, unit: b.unit, serial: b.serial, expiry: b.expiry,
    date: dt, qty: q, reason, vet: actor
  });
  try{
    persistMany([[STORE_M, md], [STORE_N, nd]]);
  }catch(e){
    alert("Nepavyko išsaugoti korekcijos: " + e.message);
    return;
  }
  $("nc-qty").value = ""; $("nc-reason").value = ""; $("narc-corr-box").classList.add("hidden");
  renderM(); renderN();
};

$("narc-rep-month").value = todayStr().slice(0, 7);
function buildNarcReport(){
  const type = $("narc-rep-type").value;
  const ym = $("narc-rep-month").value || todayStr().slice(0, 7);
  const mDb = loadM();
  const supplierList = typeof loadSuppliers === "function" ? loadSuppliers() : [];
  const allEntries = getNarcEntries();
  const drugs = narcReportGroups(mDb,allEntries,type);
  const dKeys = [...drugs.keys()].sort((a,b) => narcAccountingLabel(drugs.get(a)).localeCompare(narcAccountingLabel(drugs.get(b))));
  if(!dKeys.length){ alert("Nėra narkotinių vaistų duomenų."); return; }

  let fromYm = ym, toYm = ym, title = "", deadline = "";
  if(type === "quarter"){
    const [y, mStr] = ym.split("-"); const m = +mStr;
    const qNo = Math.floor((m - 1) / 3) + 1;
    const qStart = (qNo - 1) * 3 + 1;
    fromYm = `${y}-${String(qStart).padStart(2, "0")}`;
    toYm = `${y}-${String(qStart + 2).padStart(2, "0")}`;
    deadline = narcQuarterDeadline(toYm);
    title = `${y} m. ${qNo} ketv. II sąrašo narkotinių ir psichotropinių vaistų apyvartos ataskaitos juodraštis (V-1099 2 priedas) | ${fromYm} – ${toYm}`;
  } else {
    title = `Narkotinių vaistų mėnesio likučio sutikrinimo juodraštis | ${ym}`;
  }

  const formatSupplierChannel = (list, unit) => {
    if(!list.length) return "0";
    const bySup = new Map();
    for(const item of list){
      const sup = String(item.supplier || "Tiekėjas nenurodytas").trim() || "Tiekėjas nenurodytas";
      bySup.set(sup, Math.round(((bySup.get(sup) || 0) + item.qty_in) * 1000) / 1000);
    }
    return [...bySup.entries()].map(([sup, qty]) => `${sup}: ${fmtQ(qty)}${unit ? " " + unit : ""}`).join("; ");
  };

  const rows = [];
  for(const mk of dKeys){
    const g = drugs.get(mk);
    const all = allEntries.filter(e => narcReportGroupKey(e,type) === mk);
    const before = all.filter(e => e.sortDate.slice(0, 7) < fromYm);
    const startBal = Math.round(before.reduce((sum,e)=>sum+e.qty_in-e.qty_out+(e.qty_adjustment||0),0)*1000)/1000;
    const inPer = all.filter(e => { const d = e.sortDate.slice(0, 7); return d >= fromYm && d <= toYm; });
    const qIn = Math.round(inPer.reduce((s, e) => s + e.qty_in, 0) * 1000) / 1000;
    const qOut = Math.round(inPer.reduce((s, e) => s + e.qty_out, 0) * 1000) / 1000;
    const qAdj = Math.round(inPer.reduce((s, e) => s + (e.qty_adjustment || 0), 0) * 1000) / 1000;
    const qWrittenOff = Math.round(inPer.reduce((s, e) => s + ((e.qty_adjustment || 0) < 0 ? Math.abs(e.qty_adjustment) : 0), 0) * 1000) / 1000;
    const qPosCorr = Math.round(inPer.reduce((s, e) => s + ((e.qty_adjustment || 0) > 0 ? e.qty_adjustment : 0), 0) * 1000) / 1000;
    const endBal = Math.round((startBal + qIn - qOut + qAdj) * 1000) / 1000;

    const receiptsInPer = inPer.filter(e => e.qty_in > 0);
    const pharmReceipts = receiptsInPer.filter(e => classifyNarcSupplierChannel(e.supplier, supplierList) === "pharmacy");
    const wholReceipts = receiptsInPer.filter(e => classifyNarcSupplierChannel(e.supplier, supplierList) !== "pharmacy");
    const qInPharm = formatSupplierChannel(pharmReceipts, g.unit);
    const qInWhol = formatSupplierChannel(wholReceipts, g.unit);
    const noteParts = [];
    if(type === "quarter" && g.unit) noteParts.push(`vnt.: ${g.unit}`);
    if(type === "quarter" && qPosCorr > 0) noteParts.push(`teigiama korekcija: +${fmtQ(qPosCorr)} ${g.unit || ""}`.trim());
    if(type === "quarter" && g.origin !== "VET") noteParts.push("patikslinti VET žymą");

    rows.push({
      med: [g.name, g.form, g.strength, g.origin === "VET" ? "VET" : "", g.package_label].filter(Boolean).join(" | "),
      unit: g.unit,
      start: fmtQ(startBal),
      qIn: fmtQ(qIn),
      qInPharm,
      qInWhol,
      qOut: fmtQ(qOut),
      qAdj: fmtQ(qAdj),
      qWrittenOff: fmtQ(qWrittenOff),
      end: fmtQ(endBal),
      fact: "",
      note: noteParts.join("; ")
    });
  }

  narcReportState = { title, type, period: fromYm === toYm ? fromYm : `${fromYm} – ${toYm}`, deadline, rows };
  const tbl = $("narc-rep-tbl"); tbl.textContent = "";
  const hr = el("tr");
  const isQuarter = type === "quarter";
  const headers = isQuarter
    ? ["1. Pavadinimas, forma, stiprumas, VET, pakuotė","2. Likutis ketvirčio 1 d.","3. Gauta iš vaistinių (pav., kiekis)","4. Gauta iš didmenininkų (pav., kiekis)","5. Išduotas gydyti kiekis","6. Nurašytas kiekis","7. Likutis kito ketv. 1 d. (apskaita)","Faktinis likutis","Pastabos"]
    : ["Preparatas","Mato vnt.","Likutis pradžioje","Gauta","Panaudota pagal gydymus (programos duomenys)","Korekcija (atskirai)","Likutis pagal apskaitą","Faktinis likutis","Pastabos"];
  headers.forEach(h => hr.appendChild(el("th",h)));
  const th = el("thead"); th.appendChild(hr); tbl.appendChild(th);
  const tb = el("tbody");
  const fieldOrder = isQuarter
    ? ["med","start","qInPharm","qInWhol","qOut","qWrittenOff","end","fact","note"]
    : ["med","unit","start","qIn","qOut","qAdj","end","fact","note"];
  rows.forEach(r => {
    const tr = el("tr");
    fieldOrder.forEach(f => {
      const td = el("td"), inp = el("input"); inp.value = r[f];
      if(f==="fact") inp.placeholder="Įrašyk inventorizuotą kiekį";
      if(f!=="fact" && f!=="note") inp.readOnly=true;
      inp.oninput = () => { r[f] = inp.value; };
      td.appendChild(inp); tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
  tbl.appendChild(tb);
  $("narc-rep-wrap").classList.remove("hidden");
}

$("narc-gen-rep").onclick = buildNarcReport;
$("narc-rep-close").onclick = () => $("narc-rep-wrap").classList.add("hidden");
$("narc-rep-print").onclick = () => {
  if(!narcReportState) return;
  if(narcReportState.rows.some(r=>String(r.fact||"").trim()!==""&&(!Number.isFinite(num(r.fact))||num(r.fact)<0))){
    alert("Faktinis likutis turi būti neneigiamas skaičius arba likti tuščias, jei nepatikrintas.");return;
  }
  const vet = localStorage.getItem(VETSTORE) || "______________________";
  const prov = typeof loadProviderProfile === "function" ? loadProviderProfile() : {};
  const provLine = [prov.providerName, prov.providerCode ? `kodas ${prov.providerCode}` : "", prov.providerPhone ? `tel. ${prov.providerPhone}` : ""].filter(Boolean).join(", ");
  const isQuarter = narcReportState.type === "quarter";
  const headHtml = isQuarter
    ? `<th>1. Pavadinimas, forma, stiprumas, VET, pakuotė</th><th class="num">2. Likutis ketv. 1 d.</th><th>3. Gauta iš vaistinių</th><th>4. Gauta iš didmenininkų</th><th class="num">5. Išduota gydyti</th><th class="num">6. Nurašyta</th><th class="num">7. Likutis kito ketv. 1 d.</th><th class="num">Faktinis likutis</th><th>Pastabos</th>`
    : `<th>Preparato pavadinimas</th><th>Mato vnt.</th><th class="num">Likutis pradžioje</th><th class="num">Gauta</th><th class="num">Panaudota pagal gydymus (programos duomenys)</th><th class="num">Korekcija (atskirai)</th><th class="num">Likutis pagal apskaitą</th><th class="num">Faktinis likutis</th><th>Pastabos</th>`;
  const quarterMeta = isQuarter
    ? `<br>Adresatai: <b>Valstybinė vaistų kontrolės tarnyba prie SAM (vvkt@vvkt.lt) ir VMVT (info@vmvt.lt)</b> &nbsp;|&nbsp; Terminas (V-854 17 p.): <b>iki ${esc(narcReportState.deadline || "kito mėn. 15 d.")}</b>`
    : "";
  let html = `<div class="p-page">
    <h1>${esc(narcReportState.title)}</h1>
    <div class="p-meta">${provLine ? `Paslaugų teikėjas: <b>${esc(provLine)}</b> &nbsp;|&nbsp; ` : ""}Atsakingas veterinarijos gydytojas: <b>${esc(vet)}</b> &nbsp;|&nbsp; Data: <b>${todayStr()}</b> &nbsp;|&nbsp; <b>Puslapis 1 iš 1</b>${quarterMeta}</div>
    <p class="p-meta"><b>Programos suvestinės juodraštis, ne oficiali pateikimo forma.</b> Ketvirčio eilutės grupuojamos pagal sandėlio pakuotę; kiekiai pateikiami sandėlio vienetais (2 priede reikalaujama nurodyti išorinėmis, o jų nesant – vidinėmis pakuotėmis). Prieš teikiant patikrinkite išorines pakuotes, tiekėjo tipą (vaistinė / didmenininkas), VET žymą ir galutinę V-1099 TAR redakciją.</p>
    <table><thead><tr>${headHtml}</tr></thead><tbody>`;
  for(const r of narcReportState.rows){
    const factText = String(r.fact||"").trim()==="" ? "Nepatikrinta" : r.fact;
    if(isQuarter){
      html += `<tr><td>${esc(r.med)}</td><td class="num">${esc(r.start)}</td><td>${esc(r.qInPharm)}</td><td>${esc(r.qInWhol)}</td><td class="num">${esc(r.qOut)}</td><td class="num">${esc(r.qWrittenOff)}</td><td class="num">${esc(r.end)}</td><td class="num">${esc(factText)}</td><td>${esc(r.note)}</td></tr>`;
    } else {
      html += `<tr><td>${esc(r.med)}</td><td>${esc(r.unit)}</td><td class="num">${esc(r.start)}</td><td class="num">${esc(r.qIn)}</td><td class="num">${esc(r.qOut)}</td><td class="num">${esc(r.qAdj)}</td><td class="num">${esc(r.end)}</td><td class="num">${esc(factText)}</td><td>${esc(r.note)}</td></tr>`;
    }
  }
  html += `</tbody></table>
    <p style="margin-top:24px">Atsakingas veterinarijos gydytojas: <b>${esc(vet)}</b> &nbsp;&nbsp; Parašas: _____________________ &nbsp;&nbsp; A.V. (antspaudas)</p>
  </div>`;
  $("print-sheet").innerHTML = html;
  window.print();
};

syncFarmSelectors();
syncTreatForm();
if(typeof renderN === "function" && $("narc-stock-zero")) $("narc-stock-zero").onchange = renderN;
renderA();
renderM();
renderT();
renderN();
renderBio();

