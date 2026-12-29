"use strict";
/* --- 4. likučiai ir žurnalas (su sunaudotu kiekiu iš gydymų) --- */
function usedInMonth(db, owner, medK, ym){
  let u = 0;
  for(const x of db.movements){
    if(x.type==="nurašymas" && (x.owner||VET_OWNER)===owner && ((db.batches[x.batch]||{}).med_key||key(x.name))===medK && (x.received_at||"").slice(0,7)===ym){
      u += Math.abs(x.qty);
    }
  }
  if(typeof loadN === "function"){
    const corrs = loadN()?.corrections;
    if(Array.isArray(corrs)){
      for(const c of corrs){
        const b = db.batches?.[c?.batchId] || {};
        const cOwn = b.owner || VET_OWNER;
        const cKey = b.med_key || c?.med_key || key(c?.name || "");
        if(c && c.movement_id && Number(c.qty) > 0 && cOwn === owner && cKey === medK && (c.date || "").slice(0,7) === ym){
          u -= Number(c.qty);
        }
      }
    }
  }
  return Math.max(0, Math.round(u*1000)/1000);
}
function balanceUpToMonth(db, owner, medK, ym){
  let s = 0;
  for(const x of db.movements){
    if((x.owner||VET_OWNER)===owner && ((db.batches[x.batch]||{}).med_key||key(x.name))===medK && (x.received_at||"").slice(0,7)<=ym){
      s += x.qty;
    }
  }
  if(typeof loadN === "function"){
    const corrs = loadN()?.corrections;
    if(Array.isArray(corrs)){
      for(const c of corrs){
        const b = db.batches?.[c?.batchId] || {};
        const cOwn = b.owner || VET_OWNER;
        const cKey = b.med_key || c?.med_key || key(c?.name || "");
        if(c && Number.isFinite(Number(c.qty)) && cOwn === owner && cKey === medK && (c.date || "").slice(0,7) <= ym){
          s += Number(c.qty);
        }
      }
    }
  }
  return Math.round(s*1000)/1000;
}
function usedBatchInMonth(db, batchId, ym){
  let u = 0;
  for(const x of db.movements){
    if(x.batch === batchId && x.type === "nurašymas" && (x.received_at || "").slice(0,7) === ym){
      u += Math.abs(x.qty);
    }
  }
  for(const c of narcCorrectionsForBatch(batchId)){
    if(c.movement_id && Number(c.qty) > 0 && (c.date || "").slice(0,7) === ym){
      u -= Number(c.qty);
    }
  }
  return Math.max(0, Math.round(u*1000)/1000);
}
function narcCorrectionsForBatch(batchId){
  if(!batchId || typeof loadN !== "function") return [];
  const list = loadN()?.corrections;
  if(!Array.isArray(list) || !list.length) return [];
  return list.filter(c => c && c.batchId === batchId && Number.isFinite(Number(c.qty)));
}
function usedBatchInPeriod(db, batchId, fromYm, toYm){
  let u = 0;
  for(const x of db.movements){
    const ym = (x.received_at || "").slice(0,7);
    if(x.batch === batchId && x.type === "nurašymas" && ym >= fromYm && ym <= toYm){
      u += Math.abs(x.qty);
    }
  }
  for(const c of narcCorrectionsForBatch(batchId)){
    const ym = (c.date || "").slice(0,7);
    if(c.movement_id && Number(c.qty) > 0 && ym >= fromYm && ym <= toYm){
      u -= Number(c.qty);
    }
  }
  return Math.max(0, Math.round(u*1000)/1000);
}
function batchBalanceUpToMonth(db, batchId, ym){
  let s = 0;
  for(const x of db.movements){
    if(x.batch === batchId && (x.received_at || "").slice(0,7)<=ym){
      s += x.qty;
    }
  }
  for(const c of narcCorrectionsForBatch(batchId)){
    if((c.date || "").slice(0,7) <= ym){
      s += Number(c.qty);
    }
  }
  return Math.round(s*1000)/1000;
}
function prevMonthYm(ym){
  if(!/^\d{4}-\d{2}$/.test(ym || "")) return "0000-00";
  let y = Number(ym.slice(0,4)), m = Number(ym.slice(5,7));
  m--;
  if(m < 1){ y--; m = 12; }
  return y > 0 ? `${y}-${String(m).padStart(2,"0")}` : "0000-00";
}
function receiptOrderKey(m){
  return `${String(m?.received_at || "")}\u0000${String(m?.at || "")}\u0000${String(m?.id || "")}`;
}
function buildReceiptLedgerMetrics(db, receipts, mode, periodFrom, periodTo){
  const list = Array.isArray(receipts) ? receipts : [];
  const latestByGroup = new Map();
  list.forEach((m, idx) => {
    const mo = (m?.received_at || "").slice(0, 7);
    const gk = m && m.batch
      ? (mode === "period" ? String(m.batch) : `${m.batch}::${mo}`)
      : `nobatch::${idx}`;
    const ord = receiptOrderKey(m);
    const prev = latestByGroup.get(gk);
    if(!prev || ord >= prev.ord){
      latestByGroup.set(gk, { idx, ord });
    }
  });

  const out = new Map();
  list.forEach((m, idx) => {
    const mo = (m?.received_at || "").slice(0, 7);
    const gk = m && m.batch
      ? (mode === "period" ? String(m.batch) : `${m.batch}::${mo}`)
      : `nobatch::${idx}`;
    const isLatest = latestByGroup.get(gk)?.idx === idx;
    if(!isLatest){
      out.set(m, { showSummary: false, used: 0, balance: null, month: mo });
      return;
    }
    const used = mode === "period"
      ? usedBatchInPeriod(db, m.batch, periodFrom, periodTo)
      : usedBatchInMonth(db, m.batch, mo);
    const balance = batchBalanceUpToMonth(db, m.batch, mode === "period" ? periodTo : mo);
    out.set(m, { showSummary: true, used, balance, month: mo });
  });
  return out;
}

let medicineCardKey = "";
let medicineCardRules = [];
let medicineCardLeafletDraft = null;
let medicineCardPdfMetaDraft = null;
let medicineCardEmaFileDraft = null;
let medicineCardSaving = false;
let medicineCardDirty = false;
let medicineCardRulesEditing = false;
let emaReviewKeys = [];
let emaAutoStarted = "";
function emaReviewCurrent(){return emaReviewKeys[0]||"";}
function emaReviewTakeAutoFirst(key){if(!key||key!==emaReviewCurrent()||emaAutoStarted===key)return false;emaAutoStarted=key;return true;}
function emaReviewDraw(){
  const bar=$("ema-review-queue"),label=$("ema-review-queue-status");
  if(!bar||!label)return;
  bar.classList.toggle("hidden",!emaReviewKeys.length);
  if(emaReviewKeys.length){const card=loadM().catalog[emaReviewKeys[0]];label.textContent=`EMA PDF peržiūra: ${card?.name||emaReviewKeys[0]} • liko ${emaReviewKeys.length}. Peržiūrėk PDF, pasirink skaitytuvą arba DI, patikrink laukus ir išsaugok kortelę.`;}
}
function emaReviewOpen(){
  const key=emaReviewCurrent(),card=loadM().catalog[key];
  if(!card){emaReviewKeys.shift();emaReviewDraw();if(emaReviewKeys.length)emaReviewOpen();return;}
  emaAutoStarted="";
  medicineCardKey=key;medicineCardDirty=false;emaReviewDraw();renderMedicineCards();
  if($("medicine-card-details"))$("medicine-card-details").open=true;
  $("medicine-card-section")?.scrollIntoView({block:"start"});
}
function emaReviewStart(keys){
  const db=loadM();
  const pending=[...new Set(keys)].filter(k=>db.catalog[k]?.registryId&&(typeof prepEligible!=="function"||prepEligible(db,k))&&(!db.catalog[k].leafletPdf||db.catalog[k].registryReview?.pending));
  if(!pending.length)return;
  if(medicineCardDirty&&!confirm("Atmesti neišsaugotus kortelės pakeitimus?"))return;
  emaReviewKeys=pending;emaReviewOpen();
}
window.vetEmaReview={start:emaReviewStart,current:emaReviewCurrent,takeAutoFirst:emaReviewTakeAutoFirst};
if($("ema-review-return"))$("ema-review-return").onclick=()=>{if(medicineCardDirty&&!confirm("Atmesti neišsaugotus kortelės pakeitimus?"))return;if(emaReviewCurrent())emaReviewOpen();};
if($("ema-review-skip"))$("ema-review-skip").onclick=()=>{if(medicineCardDirty&&!confirm("Atmesti neišsaugotus šios kortelės pakeitimus?"))return;emaReviewKeys.shift();emaReviewDraw();if(emaReviewKeys.length)emaReviewOpen();};
if($("ema-review-stop"))$("ema-review-stop").onclick=()=>{emaReviewKeys=[];emaReviewDraw();};
if($("ema-review-check-catalog"))$("ema-review-check-catalog").onclick=async()=>{
  const button=$("ema-review-check-catalog"),status=$("ema-review-check-status");
  button.disabled=true;status.textContent="Tikrinamas vietinis VMVT katalogas…";
  try{
    let refreshed=false;
    if(navigator.onLine!==false&&typeof window.vetRegistryCatalog?.refreshOnline==="function"){
      status.textContent="Atsiunčiamas naujausias VMVT katalogas…";
      try{
        await window.vetRegistryCatalog.refreshOnline({fetchFn:window.fetch?.bind(window),invokeFn:typeof window.prepOpenInvoke==="function"?window.prepOpenInvoke:null});
        refreshed=true;
      }catch{status.textContent="Naujausio katalogo gauti nepavyko; tikrinama turima kopija…";}
    }
    const snapshot=await window.vetRegistryCatalog?.getSnapshot();
    if(!snapshot?.records?.length)throw Error("VMVT katalogas šiame įrenginyje dar neįkeltas.");
    const byId=new Map(snapshot.records.map(row=>[String(row.id),row]));
    const db=loadM(),pending=[],inactiveNames=[];let changed=0;
    for(const [key,card] of Object.entries(db.catalog)){
      if(!card?.registryId||(typeof prepEligible==="function"&&!prepEligible(db,key)))continue;
      const row=byId.get(String(card.registryId));
      if(!row)continue;
      const active=String(row.status||"").toLocaleLowerCase("lt")==="galioja";
      const reviewed=card.registryCatalog?.reviewedRevision||card.registryCatalog?.revision||"";
      if(reviewed&&row.revision!==reviewed){
        const fields=[["Pavadinimas",card.registryOfficialName||card.name,row.name],["Registracijos nr.",card.regNumber,row.code],["Būsena",card.registryStatus,row.status],["Forma",card.registryForm,row.form],["Klasifikacija",card.registryLegal,row.legal],["ATCvet",card.registryCatalog?.atcvet||card.atcvet,row.atcvet]];
        card.registryReview={pending:true,revision:row.revision,changes:fields.filter(([,a,b])=>String(a||"")!==String(b||"")).map(([label,a,b])=>({label,before:String(a||"–"),after:String(b||"–")})),candidate:{name:row.name,code:row.code,status:row.status,form:row.form,legal:row.legal,atcvet:row.atcvet}};
        changed++;if(!active)inactiveNames.push(card.name);
      }
      if(active&&(!card.leafletPdf||card.registryReview?.pending))pending.push(key);
    }
    if(changed)persist(STORE_M,db);
    status.textContent=`${refreshed?"Naujausias VMVT katalogas":"Turima VMVT katalogo kopija"}: pakeitimų ${changed}${inactiveNames.length?` (nebegalioja: ${inactiveNames.join(", ")} – tikrinti atskirai)`:""}. EMA PDF peržiūrai: ${pending.length}.`;
    if(pending.length)emaReviewStart(pending);
  }catch(e){status.textContent=e.message||"Nepavyko patikrinti katalogo.";}
  finally{button.disabled=false;}
};

function isMeatProduction(p){
  return /mės|skerdien|audin|subprodukt/i.test(String(p||""));
}
function isMilkProduction(p){
  return /pien/i.test(String(p||""));
}

const COMMON_SPECIES = ["Galvijas","Kiaulė","Avis","Ožka","Arklys","Višta","Kalakutas","Triušis","Šuo","Katė"];
const COMMON_ROUTES = [
  "i/m (į raumenis)",
  "s/c (po oda)",
  "i/v (į veną)",
  "i/mamm (į tešmenį)",
  "i/u (į gimdą)",
  "p/o (sušerti)",
  "pour-on (užpilti ant nugaros)",
  "išoriškai (ant odos)",
  "į akis",
  "į ausis",
  "i/p (į pilvo ertmę)",
  "i/a (į sąnarį)"
];

function mkSearchableField(label, val, optionsList, disabled, onChange){
  const wrap = el("div");
  wrap.style.cssText = "position:relative;";
  const lbl = el("label"); lbl.style.margin = "0";
  lbl.appendChild(el("span", label));
  const inp = el("input");
  inp.type = "text"; inp.autocomplete = "off"; inp.value = val || ""; inp.disabled = disabled;
  inp.style.cssText = "width:100%;box-sizing:border-box;";
  lbl.appendChild(inp);
  wrap.appendChild(lbl);

  if(disabled) return wrap;

  const dd = el("div");
  dd.className = "hidden";
  dd.style.cssText = "position:absolute;left:0;right:0;top:100%;z-index:35;max-height:200px;overflow-y:auto;background:#fff;border:1px solid #94a3b8;border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.14);margin-top:2px;";

  const drawOpts = (filterText) => {
    const q = foldCardSearch(filterText).trim();
    const list = q ? optionsList.filter(o => foldCardSearch(o).includes(q)) : optionsList;
    dd.textContent = "";
    if(!list.length){ dd.classList.add("hidden"); return; }
    for(const opt of list){
      const b = el("button", opt);
      b.type = "button";
      b.style.cssText = "display:block;width:100%;text-align:left;padding:6px 10px;border:none;border-bottom:1px solid #f1f5f9;background:#fff;color:#0f172a;cursor:pointer;font-size:.86rem;";
      b.onmousedown = (ev) => { ev.preventDefault(); };
      b.onclick = () => {
        inp.value = opt;
        onChange(opt);
        medicineCardDirty = true;
        dd.classList.add("hidden");
      };
      dd.appendChild(b);
    }
    dd.classList.remove("hidden");
  };

  inp.onfocus = () => drawOpts("");
  inp.onclick = () => { if(dd.classList.contains("hidden")) drawOpts(""); };
  inp.oninput = () => {
    onChange(inp.value);
    medicineCardDirty = true;
    drawOpts(inp.value);
  };
  inp.onblur = () => { setTimeout(() => dd.classList.add("hidden"), 150); };

  wrap.appendChild(dd);
  return wrap;
}

let medCardOnlyCattle = true;
window.medCardCattleFilter = {
  get: () => medCardOnlyCattle,
  set: value => {
    medCardOnlyCattle = Boolean(value);
    renderMedicineCardRules();
  }
};

function ruleInfoNode(rule){
  if(!rule) return null;
  const prohibited = rule.registryStatus === "prohibited";
  const proposal = rule._aiProposal || null;
  if(!prohibited && !rule.condition && !rule.quote && !proposal) return null;
  const wrap = el("div");
  wrap.style.cssText = "font-size:.8rem;margin-top:4px;";
  if(prohibited){
    const b = el("b", "DRAUDŽIAMA maistiniams gyvūnams (ne 0!) – šiai produkcijai naudoti negalima");
    b.style.color = "#b91c1c";
    wrap.appendChild(b);
  }
  if(rule.condition){
    const c = el("div", (prohibited ? "Draudimo paaiškinimas: " : "Sąlyga: ") + rule.condition);
    wrap.appendChild(c);
    if(!prohibited && rule.source !== "registry"){
      const lbl = el("label"); lbl.style.cssText = "display:flex;gap:5px;align-items:center;margin:3px 0 0;";
      const cb = el("input"); cb.type = "checkbox"; cb.checked = !!rule.conditionConfirmed;
      cb.onchange = () => {
        rule.conditionConfirmed = cb.checked;
        rule.conditionConfirmedAt = cb.checked ? new Date().toISOString() : "";
        delete rule._draftOrigin;
        medicineCardDirty = true;
      };
      lbl.appendChild(cb);
      lbl.appendChild(el("span", "Sąlyga patikrinta – galima taikyti gydyme"));
      wrap.appendChild(lbl);
    }
  }
  if(rule.quote){
    const q = el("div", "„" + rule.quote + "“" + (rule.page ? " (p. " + rule.page + ")" : ""), "mut");
    q.style.fontStyle = "italic";
    wrap.appendChild(q);
  }
  if(proposal){
    const fmt = (dur, unit, prohib) => {
      if(prohib) return "DRAUDŽIAMA";
      const s = dur === null || dur === undefined ? "" : String(dur).trim();
      if(s === "") return "nežinoma";
      return s + (unit === "hours" ? " val." : " par.");
    };
    const box = el("div");
    box.style.cssText = "margin-top:5px;padding:6px 8px;background:#fefce8;border:1px solid #f59e0b;border-radius:5px;";
    const head = el("div");
    const hb = el("b", `Skiriasi reikšmė (${proposal.sourceTitle || "DI"}): `);
    hb.style.color = "#92400e";
    head.appendChild(hb);
    head.appendChild(document.createTextNode(`esama ${fmt(rule.duration, rule.unit, prohibited)} • siūloma ${fmt(proposal.duration, proposal.unit, proposal.registryStatus === "prohibited")}`));
    box.appendChild(head);
    if(proposal.condition){
      box.appendChild(el("div", "Siūloma sąlyga: " + proposal.condition));
    }
    if(proposal.quote){
      const pq = el("div", "„" + proposal.quote + "“" + (proposal.page ? " (p. " + proposal.page + ")" : ""), "mut");
      pq.style.fontStyle = "italic";
      box.appendChild(pq);
    }
    if(rule.source === "registry"){
      box.appendChild(el("div", "Oficiali registro reikšmė automatiškai nekeičiama.", "mut"));
    } else {
      const actions = el("div");
      actions.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;";
      const applyBtn = el("button", "Pritaikyti naują reikšmę");
      applyBtn.type = "button";
      applyBtn.style.cssText = "padding:3px 8px;font-size:.78rem;";
      applyBtn.onclick = () => {
        rule.duration = proposal.duration;
        rule.unit = proposal.unit === "hours" ? "hours" : "days";
        if(proposal.registryStatus === "prohibited") rule.registryStatus = "prohibited";
        else delete rule.registryStatus;
        if(proposal.condition){
          rule.condition = proposal.condition;
          rule.needsConfirmation = true;
          rule.conditionConfirmed = false;
          rule.conditionConfirmedAt = "";
        } else {
          delete rule.condition;
          delete rule.needsConfirmation;
          delete rule.conditionConfirmed;
          delete rule.conditionConfirmedAt;
        }
        if(proposal.quote) rule.quote = proposal.quote; else delete rule.quote;
        if(proposal.page) rule.page = proposal.page; else delete rule.page;
        if(proposal.registryNote) rule.registryNote = proposal.registryNote;
        if(proposal.sourceReference) rule.sourceReference = proposal.sourceReference;
        delete rule._draftOrigin;
        delete rule._aiProposal;
        medicineCardDirty = true;
        renderMedicineCardRules();
      };
      const keepBtn = el("button", "Palikti esamą", "sec");
      keepBtn.type = "button";
      keepBtn.style.cssText = "padding:3px 8px;font-size:.78rem;";
      keepBtn.onclick = () => {
        delete rule._aiProposal;
        renderMedicineCardRules();
      };
      actions.appendChild(applyBtn);
      actions.appendChild(keepBtn);
      box.appendChild(actions);
    }
    wrap.appendChild(box);
  }
  return wrap;
}

function renderMedicineCardRules(){
  const box=$("med-card-rules"); box.textContent="";
  if(!medicineCardRules.length){
    box.appendChild(el("p","Išlaukos dar neįvestos. Tuščias sąrašas nereiškia nulinės išlaukos.","mut"));
    return;
  }
  const spKey = v => typeof normalizeWithdrawalSpecies === "function" ? normalizeWithdrawalSpecies(v) : key(v);
  const existingRoutes = [...new Set([...COMMON_ROUTES, ...medicineCardRules.map(r => norm(r.route)).filter(Boolean)])];
  const existingSpecies = [...new Set([...COMMON_SPECIES, ...medicineCardRules.map(r => norm(r.species)).filter(Boolean)])];
  const groups = [];
  const groupMap = new Map();
  let hiddenRules = 0;
  medicineCardRules.forEach((rule, index) => {
    const species = norm(rule.species);
    const cattle = spKey(species) === "galvijas" || /galvij|karv|ver[šs]|buli|cattle|bovine/i.test(species);
    if (medCardOnlyCattle && species && !cattle) {
      hiddenRules++;
      return;
    }
    const gk = [spKey(rule.species), key(rule.route)].join("|");
    let g = groupMap.get(gk);
    if(!g){
      g = { species: rule.species || "", route: rule.route || "", rules: [] };
      groupMap.set(gk, g);
      groups.push(g);
    }
    g.rules.push({ rule, index });
  });

  if (hiddenRules) {
    box.appendChild(el("p", "Kitų rūšių išlaukų paslėpta: " + hiddenRules + ". Nuimk varnelę, kad jas matytum.", "mut"));
  }

  const hasPendingDraft = medicineCardDirty || medicineCardRules.some(r => r._aiProposal || r._draftOrigin);
  if (!medicineCardRulesEditing && !hasPendingDraft && groups.length > 0) {
    const det = el("details");
    det.open = true;
    det.style.cssText = "background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:8px 10px;margin:4px 0 8px;font-size:.88rem;";
    const sum = el("summary");
    sum.style.cssText = "cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;list-style:none;";
    const titleSpan = el("b", `Patvirtintos išlaukos (${groups.length})`);
    titleSpan.style.color = "#1b6e32";
    sum.appendChild(titleSpan);
    const editBtn = el("button", "Keisti išlaukas", "sec");
    editBtn.type = "button";
    editBtn.style.cssText = "padding:3px 9px;font-size:.8rem;";
    editBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      medicineCardRulesEditing = true;
      renderMedicineCardRules();
    };
    sum.appendChild(editBtn);
    det.appendChild(sum);

    const fmtSummaryRule = (r) => {
      const prod = norm(r.production) || "Produkcija";
      let val = "nežinoma";
      if (r.registryStatus === "prohibited") val = "DRAUDŽIAMA";
      else if (r.duration !== null && r.duration !== undefined && String(r.duration).trim() !== "") {
        val = String(r.duration).trim() + (r.unit === "hours" ? " val." : " par.");
      }
      const tags = [];
      if (r.condition) tags.push(r.conditionConfirmed ? `sąlyga patikrinta: ${r.condition}` : `NEPATVIRTINTA sąlyga: ${r.condition}`);
      if (r.source === "registry") tags.push("registras");
      return `${prod}: ${val}${tags.length ? " (" + tags.join("; ") + ")" : ""}`;
    };

    const ul = el("ul");
    ul.style.cssText = "margin:6px 0 2px 18px;padding:0;";
    groups.forEach((g) => {
      const li = el("li");
      li.style.margin = "3px 0";
      const parts = [g.species || "Nenurodyta rūšis", g.route || "Nenurodytas būdas", ...g.rules.map(x => fmtSummaryRule(x.rule))];
      li.textContent = parts.join(" • ");
      if (g.rules.some(x => x.rule.registryStatus === "prohibited")) li.style.color = "#991b1b";
      else if (g.rules.some(x => x.rule.needsConfirmation && !x.rule.conditionConfirmed)) li.style.color = "#92400e";
      ul.appendChild(li);
    });
    det.appendChild(ul);
    box.appendChild(det);
    return;
  }

  const headBar = el("div");
  headBar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:2px 0 4px;font-size:.8rem;";
  headBar.appendChild(el("span", "Tuščia = nežinoma; 0 = nulinė išlauka.", "mut"));
  if (!hasPendingDraft) {
    const foldBtn = el("button", "Suskleisti į sąrašą", "sec");
    foldBtn.type = "button";
    foldBtn.style.cssText = "padding:2px 8px;font-size:.78rem;";
    foldBtn.onclick = () => {
      medicineCardRulesEditing = false;
      renderMedicineCardRules();
    };
    headBar.appendChild(foldBtn);
  }
  box.appendChild(headBar);

  groups.forEach((g) => {
    const allRegistry = g.rules.every(x => x.rule.source === "registry");
    const cardWrap = el("div");
    cardWrap.style.cssText = "border:1px solid var(--bd,#cbd5e1);border-radius:6px;padding:5px 7px;margin:4px 0;background:#fff;font-size:.86rem;";

    // Virsutine eilute: Gyvuno rusis + Naudojimo budas (kompaktiska)
    const topRow = el("div");
    topRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:flex-end;margin-bottom:5px;padding-bottom:4px;border-bottom:1px solid #e2e8f0;";

    const spField = mkSearchableField("Rūšis", g.species, existingSpecies, allRegistry, v => {
      g.species = v;
      g.rules.forEach(x => { if(x.rule.source !== "registry"){ x.rule.species = v; delete x.rule._draftOrigin; } });
    });
    spField.style.cssText = "flex:0 1 150px;min-width:120px;";
    topRow.appendChild(spField);

    const rtField = mkSearchableField("Leidimo / naudojimo būdas", g.route, existingRoutes, allRegistry, v => {
      g.route = v;
      g.rules.forEach(x => { if(x.rule.source !== "registry"){ x.rule.route = v; delete x.rule._draftOrigin; } });
    });
    rtField.style.cssText = "flex:1 1 190px;min-width:150px;";
    topRow.appendChild(rtField);

    if(!allRegistry){
      const delWrap = el("div"); delWrap.style.marginLeft = "auto";
      const remove = el("button", "Pašalinti", "danger");
      remove.type = "button"; remove.style.cssText = "padding:3px 7px;font-size:.78rem;";
      remove.onclick = () => {
        const toRemove = new Set(g.rules.filter(x => x.rule.source !== "registry").map(x => x.rule));
        medicineCardRules = medicineCardRules.filter(r => !toRemove.has(r));
        medicineCardDirty = true;
        renderMedicineCardRules();
      };
      delWrap.appendChild(remove);
      topRow.appendChild(delWrap);
    }
    cardWrap.appendChild(topRow);

    // Po rusimi ir budu: kompaktiski stulpeliai Mesai ir Pienui
    const meatEntry = g.rules.find(x => isMeatProduction(x.rule.production));
    const milkEntry = g.rules.find(x => isMilkProduction(x.rule.production));
    const otherEntries = g.rules.filter(x => x !== meatEntry && x !== milkEntry);

    const prodGrid = el("div");
    prodGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:5px;";

    const buildProdCol = (title, defaultProd, entry) => {
      const col = el("div");
      col.style.cssText = "background:var(--card-alt,#f8fafc);border:1px solid #e2e8f0;border-radius:5px;padding:4px 6px;";

      const rule = entry ? entry.rule : null;
      const isReg = rule?.source === "registry";
      const row = el("div");
      row.style.cssText = "display:flex;gap:5px;align-items:center;flex-wrap:wrap;";

      const b = el("b", title);
      b.style.cssText = "font-size:.82rem;min-width:56px;";
      row.appendChild(b);

      let activeRule = rule;
      const ensureRule = () => {
        if(activeRule) return activeRule;
        activeRule = {
          id: uid(),
          species: g.species || "Galvijas",
          route: g.route || "",
          production: defaultProd,
          duration: "",
          unit: "days",
          source: "manual",
          sourceReference: ""
        };
        medicineCardRules.push(activeRule);
        g.rules.push({ rule: activeRule, index: medicineCardRules.length - 1 });
        return activeRule;
      };

      const durInp = el("input");
      durInp.type = "number"; durInp.min = "0"; durInp.step = "0.01";
      durInp.placeholder = activeRule?.registryStatus === "prohibited" ? "DRAUDŽIAMA" : "nežinoma";
      durInp.title = "Išlauka (tuščia = nežinoma; 0 = nulinė)";
      durInp.style.cssText = "width:78px;padding:3px 5px;font-size:.84rem;margin:0;";
      durInp.value = activeRule && activeRule.duration !== null && activeRule.duration !== undefined ? activeRule.duration : "";
      durInp.disabled = isReg;
      durInp.oninput = () => {
        const r = ensureRule();
        r.duration = durInp.value;
        if(String(durInp.value).trim() !== "" && r.registryStatus === "prohibited") delete r.registryStatus;
        delete r._draftOrigin;
        medicineCardDirty = true;
      };
      row.appendChild(durInp);

      const unitSel = el("select"); unitSel.disabled = isReg;
      unitSel.style.cssText = "width:72px;padding:3px 4px;font-size:.84rem;margin:0;";
      [["days","paros"],["hours","val."]].forEach(([v,lbl]) => {
        const o = el("option", lbl); o.value = v; unitSel.appendChild(o);
      });
      unitSel.value = activeRule?.unit === "hours" ? "hours" : "days";
      unitSel.onchange = () => {
        const r = ensureRule();
        r.unit = unitSel.value;
        delete r._draftOrigin;
        medicineCardDirty = true;
      };
      row.appendChild(unitSel);
      col.appendChild(row);

      if(activeRule?.registryNote || isReg){
        const note = el("div", (isReg ? "Registro reikšmė" : "") + (activeRule?.registryNote ? (isReg ? " • " : "") + activeRule.registryNote : ""), "mut");
        note.style.cssText = "font-size:.76rem;margin-top:3px;";
        col.appendChild(note);
      }
      const infoNode = ruleInfoNode(activeRule);
      if(infoNode) col.appendChild(infoNode);
      return col;
    };

    prodGrid.appendChild(buildProdCol("Mėsa", "Mėsa", meatEntry));
    prodGrid.appendChild(buildProdCol("Pienas", "Pienas", milkEntry));
    cardWrap.appendChild(prodGrid);

    // Kitos produkcijos (pvz. Kiausiniai), jei yra
    if(otherEntries.length){
      const extraWrap = el("div");
      extraWrap.style.cssText = "margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;";
      otherEntries.forEach(({ rule }) => {
        const isReg = rule.source === "registry";
        const rRow = el("div"); rRow.className = "withdrawal-condition";
        const pLbl = el("label"); pLbl.appendChild(el("span", "Kita produkcija"));
        const pInp = el("input"); pInp.value = rule.production || ""; pInp.disabled = isReg;
        pInp.oninput = () => { rule.production = pInp.value; delete rule._draftOrigin; medicineCardDirty = true; };
        pLbl.appendChild(pInp); rRow.appendChild(pLbl);

        const dLbl = el("label"); dLbl.appendChild(el("span", "Išlauka"));
        const dInp = el("input"); dInp.type = "number"; dInp.value = rule.duration ?? ""; dInp.disabled = isReg;
        dInp.oninput = () => { rule.duration = dInp.value; delete rule._draftOrigin; medicineCardDirty = true; };
        dLbl.appendChild(dInp); rRow.appendChild(dLbl);

        const uLbl = el("label"); uLbl.appendChild(el("span", "Vienetas"));
        const uSel = el("select"); uSel.disabled = isReg;
        [["days","paros"],["hours","val."]].forEach(([v,lbl]) => { const o = el("option", lbl); o.value = v; uSel.appendChild(o); });
        uSel.value = rule.unit === "hours" ? "hours" : "days";
        uSel.onchange = () => { rule.unit = uSel.value; delete rule._draftOrigin; medicineCardDirty = true; };
        uLbl.appendChild(uSel); rRow.appendChild(uLbl);

        if(!isReg){
          const rm = el("button", "Pašalinti", "danger"); rm.type = "button"; rm.style.padding = "5px 9px";
          rm.onclick = () => {
            medicineCardRules = medicineCardRules.filter(x => x !== rule);
            medicineCardDirty = true;
            renderMedicineCardRules();
          };
          rRow.appendChild(rm);
        }
        extraWrap.appendChild(rRow);
        const infoN = ruleInfoNode(rule); if(infoN) extraWrap.appendChild(infoN);
      });
      cardWrap.appendChild(extraWrap);
    }

    box.appendChild(cardWrap);
  });
}

function foldCardSearch(s){
  return String(s||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase();
}

let medCardDropdownOpen = false;
let medCardSearchActive = false;

function renderMedCardDropdown(allEntries){
  const dd=$("med-card-dropdown");
  const filterInput=$("med-card-filter");
  const filterCount=$("med-card-filter-count");
  if(!dd || !filterInput) return;
  const q=medCardSearchActive ? foldCardSearch(filterInput.value).trim() : "";
  const matched=q
    ? allEntries.filter(([,card])=>foldCardSearch(card.name+" "+(card.kind||"")+" "+(card.leafletData?.official_name||"")).includes(q))
    : allEntries;
  if(filterCount){
    filterCount.textContent=q?`(rasta: ${matched.length} iš ${allEntries.length})`:(allEntries.length?`(${allEntries.length})`:"");
  }
  dd.textContent="";
  if(!matched.length){
    const empty=el("div","Pagal šią paiešką preparatų nerasta.","mut");
    empty.style.cssText="padding:10px 12px;";
    dd.appendChild(empty);
    return;
  }
  for(const [id,card] of matched){
    const item=el("button",`${card.name}${card.kind?" ("+card.kind+")":""}`);
    item.type="button";
    const isSelected=id===medicineCardKey;
    item.style.cssText=`display:block;width:100%;text-align:left;padding:9px 12px;border:none;border-bottom:1px solid #f1f5f9;background:${isSelected?"#eff6ff":"#fff"};color:#0f172a;font-weight:${isSelected?"600":"normal"};cursor:pointer;font-size:.92rem;`;
    item.onmousedown=(ev)=>{ ev.preventDefault(); };
    item.onclick=()=>{
      if(id!==medicineCardKey && medicineCardDirty && !confirm("Neišsaugoti preparato kortelės pakeitimai bus atmesti. Tęsti?")){
        medCardDropdownOpen=false; dd.classList.add("hidden"); return;
      }
      medicineCardKey=id;
      medicineCardDirty=false;
      medCardDropdownOpen=false;
      medCardSearchActive=false;
      dd.classList.add("hidden");
      renderMedicineCards();
    };
    dd.appendChild(item);
  }
}

function renderMedicineCards(db=loadM()){
  const select=$("med-card-select");
  const allEntries=Object.entries(db.catalog).filter(([,card])=>card&&card.name).sort((a,b)=>a[1].name.localeCompare(b[1].name));
  const previous=medicineCardKey;
  select.textContent="";
  select.appendChild(el("option","— pasirink preparatą —")).value="";
  for(const [id,card] of allEntries){
    const option=el("option",`${card.name}${card.kind?" ("+card.kind+")":""}`);
    option.value=id; select.appendChild(option);
  }
  $("med-card-empty").classList.toggle("hidden",allEntries.length>0);
  $("med-card-editor").classList.toggle("hidden",allEntries.length===0);
  if(!allEntries.length){
    medicineCardKey=""; medicineCardRules=[]; medicineCardDirty=false; prepViewKey=""; prepClearSearch();
    if($("med-card-filter")) $("med-card-filter").value="";
    if($("med-card-dropdown")) $("med-card-dropdown").classList.add("hidden");
    return;
  }
  const available=allEntries.some(([id])=>id===previous);
  medicineCardKey=available?previous:allEntries[0][0];
  select.value=medicineCardKey;
  const curCard=db.catalog[medicineCardKey];
  if($("med-card-filter") && !medCardSearchActive && curCard){
    $("med-card-filter").value=`${curCard.name}${curCard.kind?" ("+curCard.kind+")":""}`;
  }
  renderMedCardDropdown(allEntries);
  if(medicineCardDirty&&available) return;
  const card=db.catalog[medicineCardKey];
  medicineCardRules=JSON.parse(JSON.stringify(card.withdrawalRules||[]));
  medicineCardLeafletDraft=null;
  medicineCardPdfMetaDraft=null;
  medicineCardEmaFileDraft=null;
  medicineCardDirty=false;
  medicineCardRulesEditing=!medicineCardRules.length;
  $("med-card-name").textContent=`${card.name}${card.kind?" — "+card.kind:""}`;
  $("med-card-msg").textContent="";
  renderMedicineCardRules();
  syncMedCardClassificationInputs(card, null);
  syncMedCardOpenShelfInputs(card, null);
  $("med-card-add-rule").disabled=!!card.preparationDescription?.record&&!card.preparationDescription.record.openData;
  $("med-card-save").disabled=!!card.preparationDescription?.record&&!card.preparationDescription.record.openData;
  renderMedicineCardDescription(card);
  if(window.vetCatalogWithdrawalAssist) window.vetCatalogWithdrawalAssist.renderCatalogWithdrawalAssist(card);

  const speciesOptions=$("t-withhold-species-options");
  speciesOptions.textContent="";
  const species=[...new Set(Object.values(db.catalog).flatMap(item=>
    (item.withdrawalRules||[]).map(rule=>norm(rule.species)).filter(Boolean)))].sort((a,b)=>a.localeCompare(b));
  species.forEach(value=>{const option=el("option");option.value=value;speciesOptions.appendChild(option);});
}

let activeVialBatchId = "";
let disposingVialId = "";

let medicineCardRegistryLegalDraft = null;
let medicineCardVmvtIdentityDraft = null;

function ensureClassificationSelectOptions(){
  const pgEl = $("med-card-pharma-group"), rxEl = $("med-card-rx-status");
  if(pgEl && !pgEl.options.length && typeof PHARMA_GROUPS !== "undefined"){
    pgEl.appendChild(el("option", "— pasirink paskirties grupę —")).value = "";
    PHARMA_GROUPS.forEach(g => { const o = el("option", g.label); o.value = g.id; pgEl.appendChild(o); });
  }
  if(rxEl && !rxEl.options.length){
    const list = typeof PRESCRIPTION_STATUSES !== "undefined" ? PRESCRIPTION_STATUSES : (typeof RX_STATUSES !== "undefined" ? RX_STATUSES : []);
    rxEl.appendChild(el("option", "— nenustatyta (reikia patikrinti) —")).value = "";
    list.forEach(s => { const o = el("option", s.label); o.value = s.id; rxEl.appendChild(o); });
  }
}

function renderMedCardControlPreview(cl, source){
  const box = $("med-card-control-preview");
  if(!box) return;
  if(!cl || !cl.controlFlags){
    box.textContent = "Atskirų požymių peržiūra atnaujinama išsaugojus kortelę arba pasirinkus VMVT įrašą.";
    return;
  }
  const status = {receptinis:"Receptinis",nereceptinis:"Nereceptinis",netaikoma:"Netaikoma"}[cl.prescriptionStatus] || "Nenustatyta";
  const flag = v => v === true ? "Taip" : v === false ? "Ne" : "Nenustatyta";
  const f = cl.controlFlags;
  box.textContent = source + " • Receptiškumas: " + status +
    " • Tik veterinarijos gydytojui: " + flag(f.tik_vet) +
    " • Narkotinis: " + flag(f.narkotinis) +
    " • Psichotropinis: " + flag(f.psichotropinis) +
    (cl.classificationNeedsReview ? " • Reikia patikrinti." : "");
}

function syncMedCardClassificationInputs(card, draftLeaflet){
  ensureClassificationSelectOptions();
  medicineCardRegistryLegalDraft = null;
  medicineCardVmvtIdentityDraft = null;
  const pgEl = $("med-card-pharma-group"), rxEl = $("med-card-rx-status"), atcEl = $("med-card-atcvet"), hintEl = $("med-card-class-hint");
  const vetEl = $("med-card-flag-vet-only"), narcEl = $("med-card-flag-narcotic"), psyEl = $("med-card-flag-psychotropic");
  if($("med-card-catalog-class-box")) $("med-card-catalog-class-box").textContent = "";
  if(!pgEl || !rxEl || !atcEl) return;
  const mergedCard = draftLeaflet ? { ...card, leafletData: draftLeaflet } : card;
  const cl = typeof deriveClassification === "function" ? deriveClassification(card?.kind || "", mergedCard) : { pharmaGroup: "", rxStatus: "", prescriptionStatus: "", controlFlags: { narkotinis: null, psichotropinis: null, tik_vet: null }, atcvet: "" };
  pgEl.value = cl.pharmaGroup || "";
  rxEl.value = cl.prescriptionStatus || "";
  atcEl.value = cl.atcvet || "";
  const flagStr = v => v === true ? "true" : v === false ? "false" : "";
  if(vetEl) vetEl.value = flagStr(cl.controlFlags?.tik_vet);
  if(narcEl) narcEl.value = flagStr(cl.controlFlags?.narkotinis);
  if(psyEl) psyEl.value = flagStr(cl.controlFlags?.psichotropinis);
  renderMedCardControlPreview(cl, draftLeaflet ? "Juodraščio peržiūra" : "Kortelės peržiūra");
  if(hintEl){
    const hasExplicit = Boolean(card?.pharmaGroup || card?.prescriptionStatus || card?.rxStatus || card?.atcvet || card?.controlFlags);
    const antiNote = typeof isAntimicrobialAtcvet === "function" && isAntimicrobialAtcvet(cl.atcvet)
      ? " • Atpažinta antimikrobinė ATCvet grupė (įtraukiama į metinę ataskaitą)."
      : "";
    hintEl.textContent = (hasExplicit
      ? "Naudojama preparato kortelėje išsaugota klasifikacija."
      : "Parinkta automatiškai pagal esamą rūšį / lapelį — patikrink ir išsaugok kortelę.") + antiNote;
  }
}

function readMedCardControlFlagsFromInputs(){
  const parse = elRef => {
    const v = elRef ? elRef.value : "";
    return v === "true" ? true : v === "false" ? false : null;
  };
  return {
    tik_vet: parse($("med-card-flag-vet-only")),
    narkotinis: parse($("med-card-flag-narcotic")),
    psichotropinis: parse($("med-card-flag-psychotropic"))
  };
}

function renderMedCardLiveClassificationPreview(){
  const rxEl = $("med-card-rx-status");
  if(!rxEl || typeof composeLegacyRxStatus !== "function"){
    renderMedCardControlPreview(null);
    return;
  }
  const flags = readMedCardControlFlagsFromInputs();
  const composed = composeLegacyRxStatus(rxEl.value || "", flags);
  if(composed.error){
    const box = $("med-card-control-preview");
    if(box) box.textContent = "⚠ " + composed.error;
    return;
  }
  renderMedCardControlPreview({
    prescriptionStatus: composed.prescriptionStatus,
    controlFlags: composed.controlFlags,
    classificationNeedsReview: !composed.prescriptionStatus
  }, "Pakeitimų peržiūra (neišsaugota)");
}

function cleanCatalogClassQuery(name){
  return String(name || "")
    .replace(/^\*+\s*/, "")
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:ml|l|g|kg|vnt\.?|tabl\.?|kaps\.?|flak\.?|doz\.?)\b/gi, " ")
    .replace(/\b(?:inj\.?\s*tirp\.?|inj\.?\s*susp\.?|ger\.?\s*tirp\.?|milt\.?|tirp\.?|susp\.?)\b/gi, " ")
    .replace(/[,;()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function applyVmvtCatalogRowToClassification(row){
  ensureClassificationSelectOptions();
  const pgEl = $("med-card-pharma-group"), rxEl = $("med-card-rx-status"), atcEl = $("med-card-atcvet"), hintEl = $("med-card-class-hint"), outBox = $("med-card-catalog-class-box");
  const vetEl = $("med-card-flag-vet-only"), narcEl = $("med-card-flag-narcotic"), psyEl = $("med-card-flag-psychotropic");
  if(!pgEl || !rxEl || !atcEl) return;
  const atc = norm(row.atcvet || "").toUpperCase();
  const mappedGroup = typeof pharmaGroupFromAtcvet === "function" ? pharmaGroupFromAtcvet(atc) : "";
  const legalText = norm(row.legal || "");
  if(legalText) medicineCardRegistryLegalDraft = legalText;
  medicineCardVmvtIdentityDraft = {
    id: norm(row.id || ""),
    code: norm(row.code || ""),
    name: norm(row.name || ""),
    form: norm(row.form || ""),
    status: norm(row.status || ""),
    legal: legalText,
    atcvet: atc,
    revision: norm(row.revision || "")
  };
  const preview = typeof independentControlClassification === "function"
    ? independentControlClassification({registryLegal: legalText}, "", "") : null;
  if(atc) atcEl.value = atc;
  if(mappedGroup) pgEl.value = mappedGroup;
  if(preview){
    if(preview.prescriptionStatus) rxEl.value = preview.prescriptionStatus;
    const applyFlag = (elRef, val) => {
      if(!elRef) return;
      // Oficialus teigiamas požymis užpildomas; nežinomas (null) neištrina anksčiau patvirtinto pasirinkimo.
      if(val === true) elRef.value = "true";
      else if(val === false && !elRef.value) elRef.value = "false";
    };
    applyFlag(vetEl, preview.controlFlags?.tik_vet);
    applyFlag(narcEl, preview.controlFlags?.narkotinis);
    applyFlag(psyEl, preview.controlFlags?.psichotropinis);
  }
  renderMedCardControlPreview(preview, "VMVT pasiūlymo peržiūra");
  medicineCardDirty = true;
  if(hintEl){
    hintEl.textContent = `Paimta iš VMVT katalogo: ${row.name}${row.code ? " (" + row.code + ")" : ""}${legalText ? " • " + legalText : ""}${atc ? " • ATCvet: " + atc : ""}. Peržiūrėk ir paspausk „Išsaugoti preparato kortelę“.`;
  }
  if(outBox) outBox.textContent = "";
}

["med-card-pharma-group", "med-card-rx-status", "med-card-flag-vet-only", "med-card-flag-narcotic", "med-card-flag-psychotropic"].forEach(id => {
  if($(id)) $(id).onchange = () => {
    medicineCardDirty = true;
    const rxEl = $("med-card-rx-status");
    // Jei pažymimas narkotinis / psichotropinis / tik vet. gydytojui ir receptiškumas dar tuščias, parinkti „Receptinis“.
    if(["med-card-flag-vet-only", "med-card-flag-narcotic", "med-card-flag-psychotropic"].includes(id) && $(id).value === "true" && rxEl && !rxEl.value){
      rxEl.value = "receptinis";
    }
    renderMedCardLiveClassificationPreview();
  };
});
if($("med-card-atcvet")){
  $("med-card-atcvet").oninput = () => {
    medicineCardDirty = true;
    const atc = norm($("med-card-atcvet").value).toUpperCase();
    const mapped = typeof pharmaGroupFromAtcvet === "function" ? pharmaGroupFromAtcvet(atc) : "";
    const pgEl = $("med-card-pharma-group");
    if(mapped && pgEl && (!pgEl.value || pgEl.value === "kitas_vaistas")){
      pgEl.value = mapped;
    }
    const hintEl = $("med-card-class-hint");
    if(hintEl && mapped && typeof PHARMA_GROUP_MAP !== "undefined"){
      const antiNote = typeof isAntimicrobialAtcvet === "function" && isAntimicrobialAtcvet(atc)
        ? " (įtraukiama į metinę antimikrobinių ataskaitą)"
        : "";
      hintEl.textContent = `Pagal ATCvet (${atc}) → ${PHARMA_GROUP_MAP[mapped]}${antiNote}. Nepamiršk išsaugoti kortelės.`;
    }
  };
}
if($("med-card-fetch-catalog-class")){
  $("med-card-fetch-catalog-class").onclick = async () => {
    const outBox = $("med-card-catalog-class-box");
    if(!outBox) return;
    outBox.textContent = "";
    const db = loadM(), card = db.catalog[medicineCardKey];
    if(!card){ msg(outBox, "err", "Pirmiausia pasirink preparato kortelę."); return; }
    if(!window.vetRegistryCatalog || typeof window.vetRegistryCatalog.lookup !== "function"){
      msg(outBox, "err", "VMVT katalogo modulis nepasiekiamas."); return;
    }
    const q = cleanCatalogClassQuery(card.leafletData?.official_name || card.name || "");
    const firstWord = q.split(/\s+/)[0] || q;
    let found = await window.vetRegistryCatalog.lookup(q, 8);
    if(found && !found.data.length && firstWord.length >= 3 && firstWord !== q){
      found = await window.vetRegistryCatalog.lookup(firstWord, 8);
    }
    if(!found){
      msg(outBox, "warn", "Oficialus VMVT JSON katalogas dar neįkeltas šiame įrenginyje (skiltis „Oficialus vaistų katalogas“ aukščiau).");
      return;
    }
    if(!found.data.length){
      msg(outBox, "warn", `VMVT kataloge pagal „${q}“ įrašų nerasta. Gali įvesti ATCvet kodą ranka.`);
      return;
    }
    if(found.data.length === 1){
      applyVmvtCatalogRowToClassification(found.data[0]);
      return;
    }
    const info = el("div", `Rasta ${found.total} atitikmenų VMVT kataloge — pasirink tikslų preparatą:`, "mut");
    info.style.cssText = "font-size:.82rem;margin-bottom:4px;";
    outBox.appendChild(info);
    for(const row of found.data){
      const b = el("button", [row.name, row.code, row.legal, row.atcvet ? `ATCvet: ${row.atcvet}` : ""].filter(Boolean).join(" • "), "sec");
      b.type = "button";
      b.style.cssText = "display:block;width:100%;text-align:left;padding:6px 8px;margin-bottom:4px;font-size:.83rem;";
      b.onclick = () => applyVmvtCatalogRowToClassification(row);
      outBox.appendChild(b);
    }
  };
}

function updateOpenShelfModeUi(){
  const modeEl = $("med-card-open-mode");
  const valEl = $("med-card-open-val");
  const lblEl = $("med-card-open-unit-lbl");
  if(!modeEl || !valEl || !lblEl) return;
  const mode = modeEl.value;
  const timed = mode === "days" || mode === "hours";
  valEl.disabled = !timed;
  if(!timed) valEl.value = "";
  lblEl.textContent = mode === "hours" ? "val." : (mode === "days" ? "d. (par.)" : "");
}

function syncMedCardOpenShelfInputs(card, draftLeaflet){
  const modeEl = $("med-card-open-mode");
  const valEl = $("med-card-open-val");
  const hintEl = $("med-card-open-hint");
  if(!modeEl || !valEl) return;
  const openRule = card?.openShelfLife;
  const leaf = draftLeaflet || card?.leafletData;
  let mode = "", val = "", hint = "";
  if(openRule && openRule.unit){
    mode = openRule.unit;
    val = (openRule.unit === "days" || openRule.unit === "hours") && openRule.value ? String(openRule.value) : "";
    hint = "Naudojamas gydytojo kortelėje išsaugotas terminas.";
  } else if(leaf && leaf.shelf_life_after_opening_unit){
    mode = leaf.shelf_life_after_opening_unit;
    val = (mode === "days" || mode === "hours") && leaf.shelf_life_after_opening_value ? String(leaf.shelf_life_after_opening_value) : "";
    hint = "Parinkta iš PDF lapelio — patikrink ir paspausk „Išsaugoti preparato kortelę“.";
  } else if(leaf && leaf.shelf_life_after_opening_text){
    hint = `Lapelio tekstas: „${leaf.shelf_life_after_opening_text}“ — pasirink režimą žemiau.`;
  } else {
    hint = "Jei nenustatyta, pradaryto flakono likutis blokuojamas, kol pagal oficialų aprašą patikslinsi terminą.";
  }
  modeEl.value = ["days","hours","immediate","none"].includes(mode) ? mode : "";
  valEl.value = val;
  if(hintEl) hintEl.textContent = hint;
  updateOpenShelfModeUi();
}

if($("med-card-open-mode")){
  $("med-card-open-mode").onchange = () => {
    updateOpenShelfModeUi();
    medicineCardDirty = true;
  };
}
if($("med-card-open-val")){
  $("med-card-open-val").oninput = () => { medicineCardDirty = true; };
}

window.stageCatalogLeafletData = function(leafletData){
  if(!leafletData || typeof leafletData !== "object") return;
  medicineCardLeafletDraft = JSON.parse(JSON.stringify(leafletData));
  medicineCardDirty = true;
  const db = loadM();
  if(medicineCardKey && db.catalog[medicineCardKey]){
    const cur = db.catalog[medicineCardKey];
    if(!cur.openShelfLife) syncMedCardOpenShelfInputs(cur, medicineCardLeafletDraft);
    if(!cur.pharmaGroup || !cur.rxStatus || !cur.atcvet) syncMedCardClassificationInputs(cur, medicineCardLeafletDraft);
  }
};

window.stageCatalogEmaFile = function(upload){
  medicineCardEmaFileDraft = upload;
  medicineCardPdfMetaDraft = null;
  medicineCardDirty = true;
};

window.stageCatalogPdfMeta = function(pdfMeta){
  if(!pdfMeta || typeof pdfMeta !== "object" || !pdfMeta.hash) return;
  medicineCardPdfMetaDraft = {
    hash: String(pdfMeta.hash),
    name: String(pdfMeta.name || "lapelis.pdf"),
    size: Number(pdfMeta.size || 0),
    storedAt: String(pdfMeta.storedAt || new Date().toISOString()),
    ...(pdfMeta.source === "EMA UPD" && /^\d{6,15}$/.test(String(pdfMeta.productId)) && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(String(pdfMeta.documentId)) ? {
      source: "EMA UPD", productId: String(pdfMeta.productId), documentId: String(pdfMeta.documentId),
      registration: String(pdfMeta.registration || "").slice(0,120), documentDate: String(pdfMeta.documentDate || "").slice(0,32),
      documentVersion: String(pdfMeta.documentVersion || "").slice(0,80)
    } : {})
  };
  medicineCardDirty = true;
};

window.applyCatalogWithdrawalDraft = function(draftRules, sourceTitle = "oficialios ES bazės", options = {}){
  if(!Array.isArray(draftRules) || !draftRules.length) return;
  const spKey = v => typeof normalizeWithdrawalSpecies === "function" ? normalizeWithdrawalSpecies(v) : key(v);
  const fmtVal = (dur, unit, prohib = false) => {
    if(prohib) return "DRAUDŽIAMA";
    const s = dur === null || dur === undefined ? "" : String(dur).trim();
    if(s === "") return "nežinoma";
    return s + (unit === "hours" ? " val." : " par.");
  };
  const extraFields = d => {
    const out = {};
    if(d.registryStatus === "prohibited") out.registryStatus = "prohibited";
    if(d.condition){
      out.condition = String(d.condition);
      if(d.registryStatus !== "prohibited") out.needsConfirmation = true;
    }
    if(d.quote) out.quote = String(d.quote);
    if(d.page) out.page = d.page;
    return out;
  };
  let replacedCount = 0;
  const prevManualBySig = new Map();
  if(options && options.replaceManualDraft){
    const before = medicineCardRules.length;
    medicineCardRules.forEach(r => {
      if(r.source !== "registry"){
        const sig = [spKey(r.species), key(r.route), key(r.production)].join("|");
        if(!prevManualBySig.has(sig)) prevManualBySig.set(sig, r);
      }
    });
    medicineCardRules = medicineCardRules.filter(r => r.source === "registry");
    replacedCount = before - medicineCardRules.length;
    medicineCardRules.forEach(r => { if(r._aiProposal) delete r._aiProposal; });
  } else if(options && options.replaceLocalDraft){
    const before = medicineCardRules.length;
    medicineCardRules = medicineCardRules.filter(r => r._draftOrigin !== "local-pdf");
    replacedCount = before - medicineCardRules.length;
    medicineCardRules.forEach(r => { if(r._aiProposal) delete r._aiProposal; });
  }
  let added = 0, updated = 0;
  const diffs = [];
  for(const d of draftRules){
    const origin = (options && options.draftOrigin) || d._draftOrigin || "";
    const sig = [spKey(d.species), key(d.route), key(d.production)].join("|");
    const existing = medicineCardRules.find(r => [spKey(r.species), key(r.route), key(r.production)].join("|") === sig);
    const nextDur = d.duration === null || d.duration === undefined ? "" : String(d.duration).trim();
    const nextUnit = d.unit === "hours" ? "hours" : "days";
    const nextProhib = d.registryStatus === "prohibited";
    if(existing){
      const curDur = existing.duration === null || existing.duration === undefined ? "" : String(existing.duration).trim();
      const curUnit = existing.unit === "hours" ? "hours" : "days";
      const curProhib = existing.registryStatus === "prohibited";
      const curEmpty = curDur === "" && !curProhib;
      const nextHasVal = nextDur !== "" || nextProhib;
      if(existing.source !== "registry" && curEmpty && nextHasVal){
        existing.duration = nextDur;
        existing.unit = nextUnit;
        existing.sourceReference = d.sourceReference || existing.sourceReference || "";
        existing.registryNote = d.registryNote || existing.registryNote || "";
        Object.assign(existing, extraFields(d));
        if(origin === "local-pdf") existing._draftOrigin = "local-pdf";
        else if(origin) existing._draftOrigin = origin;
        updated++;
      } else {
        const valueDiffers = (curProhib !== nextProhib)
          || (!curProhib && !nextProhib && curDur !== "" && (curDur !== nextDur || (nextDur !== "" && curUnit !== nextUnit)));
        if(valueDiffers){
          diffs.push(`${existing.species || d.species} (${existing.route || d.route}, ${existing.production || d.production}): esama ${fmtVal(curDur, curUnit, curProhib)} → nauja ${fmtVal(nextDur, nextUnit, nextProhib)}`);
          existing._aiProposal = {
            duration: nextDur,
            unit: nextUnit,
            registryStatus: nextProhib ? "prohibited" : (d.registryStatus || ""),
            condition: d.condition ? String(d.condition) : "",
            needsConfirmation: Boolean(d.condition || d.needsConfirmation),
            quote: d.quote ? String(d.quote) : "",
            page: d.page || "",
            registryNote: d.registryNote || "",
            sourceReference: d.sourceReference || "",
            sourceTitle
          };
        }
      }
      continue;
    }
    const prev = prevManualBySig.get(sig);
    if(prev){
      const curDur = prev.duration === null || prev.duration === undefined ? "" : String(prev.duration).trim();
      const curUnit = prev.unit === "hours" ? "hours" : "days";
      const curProhib = prev.registryStatus === "prohibited";
      const valueDiffers = (curProhib !== nextProhib)
        || (!curProhib && !nextProhib && curDur !== "" && (curDur !== nextDur || (nextDur !== "" && curUnit !== nextUnit)));
      if(valueDiffers){
        diffs.push(`${prev.species || d.species} (${prev.route || d.route}, ${prev.production || d.production}): buvo ${fmtVal(curDur, curUnit, curProhib)} → nauja ${fmtVal(nextDur, nextUnit, nextProhib)}`);
      }
    }
    const newRule = {
      id: uid(),
      species: d.species || "",
      route: d.route || "",
      production: d.production || "",
      duration: nextDur,
      unit: nextUnit,
      source: "manual",
      sourceReference: d.sourceReference || "",
      registryNote: d.registryNote || "",
      ...extraFields(d)
    };
    if(origin) newRule._draftOrigin = origin;
    medicineCardRules.push(newRule);
    added++;
  }
  const box = $("med-card-msg");
  box.textContent = "";
  if(added > 0 || updated > 0 || replacedCount > 0){
    medicineCardDirty = true;
    medicineCardRulesEditing = true;
    renderMedicineCardRules();
    const parts = [];
    if(replacedCount > 0) parts.push(`pakeista senų eilučių: ${replacedCount}`);
    if(added > 0) parts.push(`naujų eilučių: ${added}`);
    if(updated > 0) parts.push(`užpildyta tuščių trukmių: ${updated}`);
    msg(box, "ok", `Iš ${sourceTitle} į lentelę (${parts.join(", ")}). Peržiūrėk skaičius ir paspausk „Išsaugoti preparato kortelę“.`);
  } else if(diffs.length){
    medicineCardRulesEditing = true;
    renderMedicineCardRules();
  }
  if(diffs.length){
    msg(box, "warn", `Dėmesio – naujame apraše skaičiai skiriasi nuo ankstesnių: ${diffs.join("; ")}.`);
  } else if(added === 0 && updated === 0 && replacedCount === 0){
    msg(box, "warn", "Šios išlaukų eilutės lentelėje jau įvestos (skaičiai sutampa).");
  }
};

if($("med-card-filter") && $("med-card-dropdown")){
  const fi=$("med-card-filter"), dd=$("med-card-dropdown");
  const openList=(clearToSearch)=>{
    medCardDropdownOpen=true;
    if(clearToSearch){ medCardSearchActive=true; fi.select(); }
    const entries=Object.entries(loadM().catalog).filter(([,c])=>c&&c.name).sort((a,b)=>a[1].name.localeCompare(b[1].name));
    renderMedCardDropdown(entries);
    dd.classList.remove("hidden");
  };
  fi.onfocus=()=>{ openList(true); };
  fi.onclick=()=>{ if(!medCardDropdownOpen) openList(true); };
  fi.oninput=()=>{
    medCardSearchActive=true;
    medCardDropdownOpen=true;
    const entries=Object.entries(loadM().catalog).filter(([,c])=>c&&c.name).sort((a,b)=>a[1].name.localeCompare(b[1].name));
    renderMedCardDropdown(entries);
    dd.classList.remove("hidden");
  };
  fi.onblur=()=>{
    setTimeout(()=>{
      medCardDropdownOpen=false;
      medCardSearchActive=false;
      dd.classList.add("hidden");
      const cur=loadM().catalog[medicineCardKey];
      if(cur) fi.value=`${cur.name}${cur.kind?" ("+cur.kind+")":""}`;
    }, 150);
  };
}
$("med-card-select").onchange=()=>{
  if(medicineCardDirty&&!confirm("Neišsaugoti preparato kortelės pakeitimai bus atmesti. Tęsti?")){
    $("med-card-select").value=medicineCardKey;
    return;
  }
  medicineCardKey=$("med-card-select").value;
  medicineCardDirty=false;
  renderMedicineCards();
};
$("med-card-add-rule").onclick=()=>{
  medicineCardRules.push({id:uid(),species:"",route:"",production:"",duration:null,unit:"days",source:"manual",sourceReference:""});
  medicineCardDirty=true;
  medicineCardRulesEditing=true;
  renderMedicineCardRules();
};
$("med-card-save").onclick=async()=>{
  if (medicineCardSaving) return;
  const box=$("med-card-msg"); box.textContent="";
  const db=loadM(), card=db.catalog[medicineCardKey];
  const pendingEmaFile = medicineCardEmaFileDraft;
  const originalDb = pendingEmaFile ? JSON.stringify(db) : "";
  const savingKey = medicineCardKey;
  if(!card){msg(box,"err","Pasirink galiojančią preparato kortelę.");return;}
  if(!medicineCardVmvtIdentityDraft&&card.preparationDescription?.record&&!card.preparationDescription.record.openData){msg(box,"warn","Oficialios išlaukos keičiamos tik atnaujinant registro įrašą.");return;}
  const prepared=[];
  for(let i=0;i<medicineCardRules.length;i++){
    const rule=medicineCardRules[i];
    const species=norm(rule.species),route=norm(rule.route),production=norm(rule.production);
    const durationText=rule.duration===null||rule.duration===undefined?"":String(rule.duration).trim();
    if(!species||!route||!production){msg(box,"err",`${i+1} išlaukoje nurodyk gyvūno rūšį, naudojimo būdą ir produkciją.`);return;}
    if(durationText!==""&&(!Number.isFinite(Number(durationText))||Number(durationText)<0)){msg(box,"err",`${i+1} išlaukoje trukmė turi būti 0 arba didesnis skaičius; jei nežinoma, palik tuščią.`);return;}
    const unit=rule.unit==="hours"?"hours":"days";
    const { _draftOrigin, _aiProposal, ...cleanRule } = rule;
    if(rule.source==="registry"){
      prepared.push({...cleanRule,species,route,production});
      continue;
    }
    const signature=[species,route,production].map(key).join("|");
    if(prepared.some(item=>[item.species,item.route,item.production].map(key).join("|")===signature)){
      msg(box,"err",`${i+1} išlauka dubliuoja tą pačią rūšies, naudojimo būdo ir produkcijos kombinaciją.`);return;
    }
    prepared.push({...cleanRule,species,route,production,duration:durationText===""?null:Number(durationText),unit,source:"manual"});
  }
  const previousOpenCard=JSON.parse(JSON.stringify(card));
  const pgEl = $("med-card-pharma-group"), rxEl = $("med-card-rx-status"), atcEl = $("med-card-atcvet");
  if(pgEl && rxEl && atcEl){
    const rawFlags = readMedCardControlFlagsFromInputs();
    if(typeof composeLegacyRxStatus === "function"){
      const composed = composeLegacyRxStatus(rxEl.value || "", rawFlags);
      if(composed.error){
        msg(box, "err", composed.error);
        return;
      }
      card.prescriptionStatus = composed.prescriptionStatus;
      card.controlFlags = composed.controlFlags;
      card.rxStatus = composed.rxStatus;
    } else {
      card.rxStatus = rxEl.value || "";
    }
    card.pharmaGroup = pgEl.value || "";
    card.atcvet = norm(atcEl.value).toUpperCase();
    if(medicineCardRegistryLegalDraft){
      card.registryLegal = medicineCardRegistryLegalDraft;
    }
    if(medicineCardVmvtIdentityDraft){
      const d = medicineCardVmvtIdentityDraft;
      if(d.id) card.registryId = d.id;
      if(d.code) card.regNumber = d.code;
      if(d.name) card.registryOfficialName = d.name;
      if(d.form) card.registryForm = d.form;
      if(d.status) card.registryStatus = d.status;
      if(d.legal) card.registryLegal = d.legal;
      card.registryCatalog = {
        ...(card.registryCatalog || {}),
        ...(d.revision ? { revision: d.revision, reviewedRevision: d.revision } : {}),
        ...(d.legal ? { legal: d.legal } : {}),
        ...(d.atcvet ? { atcvet: d.atcvet } : {})
      };
      if(card.preparationDescription?.record && d.id && String(card.preparationDescription.record.id) !== String(d.id)){
        delete card.preparationDescription;
      }
      if(card.leafletData?.registration_number && d.code){
        const normReg = window.vetEmaDocuments?.reg || ((v)=>String(v||"").trim().toUpperCase().match(/^(LT|EU)\/\d+\/\d+\/\d+/)?.[0]||"");
        if(normReg(card.leafletData.registration_number) && normReg(d.code) && normReg(card.leafletData.registration_number) !== normReg(d.code)){
          delete card.leafletData.registration_number;
        }
      }
    }
    if((card.pharmaGroup || card.rxStatus || card.prescriptionStatus) && typeof syncLegacyKindFromClassification === "function"){
      const safeFallbackKind = (card.kind === "narkotinis" || card.kind === "psichotropinis") && card.rxStatus !== card.kind ? "" : card.kind;
      card.kind = syncLegacyKindFromClassification(card.pharmaGroup, card.rxStatus, safeFallbackKind);
    }
  }
  const openModeEl = $("med-card-open-mode"), openValEl = $("med-card-open-val");
  if(openModeEl){
    const mode = openModeEl.value;
    if(mode === "days" || mode === "hours"){
      const v = Number(String(openValEl?.value || "").replace(",", "."));
      if(!Number.isFinite(v) || v <= 0){
        msg(box, "err", "Tinkamumui po atidarymo įvesk teigiamą skaičių (daugiau už 0).");
        return;
      }
      card.openShelfLife = { unit: mode, value: v, updated_at: new Date().toISOString() };
    } else if(mode === "immediate" || mode === "none"){
      card.openShelfLife = { unit: mode, value: null, updated_at: new Date().toISOString() };
    } else {
      card.openShelfLife = null;
    }
  }
  card.withdrawalRules=prepared;
  if(medicineCardLeafletDraft){
    card.leafletData={...medicineCardLeafletDraft,savedAt:new Date().toISOString()};
  }
  if (pendingEmaFile) {
    const section = $("medicine-card-section");
    medicineCardSaving = true;
    section.inert = true;
    msg(box, "ok", "Saugomas EMA PDF…");
    try {
      const metadata = await pendingEmaFile();
      if (medicineCardKey !== savingKey || JSON.stringify(loadM()) !== originalDb) {
        throw Error("Apskaitos duomenys pasikeitė. Dar kartą išsaugok kortelę.");
      }
      window.stageCatalogPdfMeta(metadata);
    } catch (e) {
      box.textContent = "";
      msg(box, "err", e.message || "Nepavyko išsaugoti EMA PDF.");
      return;
    } finally {
      medicineCardSaving = false;
      section.inert = false;
    }
    box.textContent = "";
  }
  if(medicineCardPdfMetaDraft){
    card.leafletPdf={...medicineCardPdfMetaDraft};
  }
  const completedEmaStep=emaReviewCurrent()===medicineCardKey&&Boolean(medicineCardPdfMetaDraft?.hash);
  if(completedEmaStep&&card.registryReview?.pending){
    const review=card.registryReview,candidate=review.candidate;
    if(candidate){
      card.registryOfficialName=candidate.name;card.regNumber=candidate.code;card.registryStatus=candidate.status;
      card.registryForm=candidate.form;card.registryLegal=candidate.legal;
      card.registryCatalog={...card.registryCatalog,revision:review.revision,reviewedRevision:review.revision,legal:candidate.legal,atcvet:candidate.atcvet};
    }else card.registryCatalog={...card.registryCatalog,reviewedRevision:review.revision};
    card.registryReview={...review,pending:false,reviewedAt:new Date().toISOString()};
  }
  card.updated_at=new Date().toISOString();
  window.vetOpenedVials?.preserveVialLimits(db.batches,medicineCardKey,previousOpenCard,card);
  try{persist(STORE_M,db);}
  catch(e){msg(box,"err","Nepavyko išsaugoti preparato kortelės: "+e.message);return;}
  medicineCardRules=JSON.parse(JSON.stringify(prepared));
  medicineCardLeafletDraft=null;
  medicineCardPdfMetaDraft=null;
  medicineCardEmaFileDraft=null;
  medicineCardRegistryLegalDraft=null;
  medicineCardVmvtIdentityDraft=null;
  medicineCardDirty=false;
  medicineCardRulesEditing=false;
  syncMedCardClassificationInputs(card, null);
  syncMedCardOpenShelfInputs(card, null);
  if (completedEmaStep) emaReviewKeys.shift();
  renderM();
  msg(box,"ok","Preparato kortelė išsaugota.");
  if(typeof renderTreatMedRows==="function") renderTreatMedRows();
  if(completedEmaStep){
    emaReviewDraw();
    if(emaReviewKeys.length)emaReviewOpen();
    else msg($("med-card-msg"),"ok","EMA PDF peržiūros eilė baigta.");
  }
};

function expiredBatchSpecialCategory(batch,card){
  const cl=typeof deriveClassification==="function"?deriveClassification(batch.kind,card):null;
  if(batch.kind==="narkotinis"||cl?.controlFlags?.narkotinis===true) return "narkotinis";
  if(batch.kind==="psichotropinis"||cl?.controlFlags?.psichotropinis===true) return "psichotropinis";
  if(isBiocideKind(batch.kind)) return "biocidas";
  return "";
}
function expiredBatchSpecialHandling(batch,card){
  return Boolean(expiredBatchSpecialCategory(batch,card));
}
function receiptInvoiceKey(invoice) {
  const number = key(invoice?.number || "");
  if (!number) return "";
  const supplier = invoice.supplier_id || key(invoice.supplier_code || invoice.supplier || "");
  return JSON.stringify([supplier, number]);
}

function renderM(){
  const db=loadM(), farms=loadA().farms;
  wirePrivateCostToggle("stock-cost-toggle",renderM);
  renderMedicineCards(db);
  const q=norm($("sq").value).toLowerCase(), kd=$("skind").value, zero=$("szero").checked, today=todayStr();
  const sOwn=$("sowner").value, jOwn=$("jowner").value, jdOwn=$("jdowner").value;

  const allBatches = Object.values(db.batches).filter(b => !isBiocideKind(b.kind) && (!sOwn || (b.owner||VET_OWNER) === sOwn));
  renderPills("stabs", sTab, allBatches.filter(b=>zero||b.qty_left>0), id=>{ sTab=id; renderM(); });

  const ov = window.vetOpenedVials;
  const nPending = loadN().pending;
  const nowMs = Date.now();
  const expiredAlertBox = $("stock-expired-alert");
  if(expiredAlertBox){
    expiredAlertBox.textContent = "";
    if(ov){
      const evaluated=allBatches.filter(b=>b.qty_left>0).map(b=>({b,ev:ov.evaluateBatchStock(b,db.catalog[b.med_key],nowMs)}));
      const nearing=evaluated.filter(({ev})=>ev.mfgWarning&&ev.unopenedUsableQty>0).sort((a,b)=>a.ev.mfgDaysLeft-b.ev.mfgDaysLeft);
      if(nearing.length){
        const details=el("details");
        details.style.cssText="margin-bottom:8px;padding:8px;border:1px solid #eab308;border-radius:6px;background:#fffbeb;";
        details.appendChild(el("summary",`Baigiasi gamintojo galiojimas: ${nearing.length} part. (iki 14 d. – ${nearing.filter(x=>x.ev.mfgWarning==="urgent").length})`));
        for(const {b,ev} of nearing){
          const row=el("div",`${b.name} [ser. ${b.serial||"–"}] — ${fmtQ(ev.unopenedUsableQty)} ${b.unit} • ${b.expiry} • ${ev.mfgDaysLeft===0?"baigiasi šiandien":("liko "+ev.mfgDaysLeft+" d.")}`);
          row.style.cssText=ev.mfgWarning==="urgent"?"color:#c2410c;font-weight:600;":"color:#854d0e;";
          details.appendChild(row);
        }
        expiredAlertBox.appendChild(details);
      }
      const flagged = evaluated.filter(x => x.ev.unavailableQty > 0 || x.ev.integrityError);
      if(flagged.length){
        const warnBox = el("div", null, "msg err");
        warnBox.style.marginBottom = "8px";
        const title = el("div");
        const strong = el("b", `Tvarkytini arba tikslintini likučiai: ${flagged.length} part. — gydymui nesiūlomi:`);
        title.appendChild(strong);
        warnBox.appendChild(title);
        const listDiv = el("div");
        listDiv.style.cssText = "display:flex;flex-direction:column;gap:4px;margin-top:6px;";
        for(const { b, ev } of flagged){
          const rowDiv = el("div");
          rowDiv.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:.86rem;";
          const reason = ev.integrityError || (ev.invalidExpiry ? "neteisinga gamintojo data" : ev.mfgExpired
            ? `gamintojo galiojimas pasibaigęs (${b.expiry})`
            : [ev.expiredQty>0?`pasibaigę: ${fmtQ(ev.expiredQty)}`:"",ev.blockedQty>0?`tikslintina: ${fmtQ(ev.blockedQty)}`:""].filter(Boolean).join("; "));
          rowDiv.appendChild(el("span", `• ${b.name} [ser. ${b.serial || "–"}] — tvarkytina ${fmtQ(ev.unavailableQty)} ${b.unit} (${reason})`));
          const btn = el("button", "Tvarkyti flakonus", "sec");
          btn.type = "button";
          btn.style.cssText = "padding:2px 8px;font-size:.8rem;";
          btn.onclick = () => {
            activeVialBatchId = b.id;
            disposingVialId = "";
            renderStockVialsPanel();
            $("stock-vials-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          };
          rowDiv.appendChild(btn);
          const specialCat = expiredBatchSpecialCategory(b, db.catalog[b.med_key]);
          if(ev.mfgExpired && !ev.integrityError && !ev.invalidExpiry){
            const labelMap = {
              "": "Nurašyti visą partiją",
              biocidas: "Nurašyti pasibaigusį biocidą",
              psichotropinis: "Nurašyti pasibaigusį psichotropinį (III sąr.)",
              narkotinis: "Nurašyti pasibaigusį narkotinį (II sąr.)"
            };
            const writeOff=el("button", labelMap[specialCat] || "Nurašyti visą partiją", "danger");
            writeOff.type="button";
            writeOff.onclick=()=>{
              const live=loadM(),current=live.batches[b.id],card=live.catalog[current?.med_key];
              if(!current){alert("Partija nerasta.");return;}
              if(Number(current.qty_left)!==Number(b.qty_left)||current.expiry!==b.expiry||current.unit!==b.unit){alert("Partija pasikeitė. Atnaujink peržiūrą.");renderM();return;}
              const actor=norm(localStorage.getItem(VETSTORE)||"");
              if(!actor){alert("Pirmiausia nurodyk gydytoją programos nustatymuose.");return;}
              const liveCat = expiredBatchSpecialCategory(current, card);
              if(liveCat==="narkotinis" && pendingNarcQty(current.id)>0){
                alert("Šioje narkotinio vaisto partijoje yra laukiančių (rezervuotų) nurašymų. Pirmiausia sutvarkyk juos Narkotinių vaistų lape.");
                return;
              }
              const extraNote = liveCat==="narkotinis"
                ? "\n\nĮrašas pateks į Narkotinių vaistų (II sąr.) žurnalą bei atliekų žurnalą (B1-562) su būsena „Laukiama perdavimo“. Perdavimą tvarkytojui ir sunaikinimo aktą registruok atskirai."
                : liveCat==="psichotropinis"
                ? "\n\nĮrašas pateks į bendrą vaistų žurnalą (III sąr.) bei atliekų žurnalą (B1-562) su būsena „Laukiama perdavimo“. Perdavimą tvarkytojui ir sunaikinimą registruok atskirai."
                : liveCat==="biocidas"
                ? "\n\nĮrašas pateks į Biocidų apskaitos žurnalą bei atliekų žurnalą (B1-562) su būsena „Laukiama perdavimo“."
                : "\n\nPo nurašymo įrašas pateks į medicininių atliekų žurnalą (B1-562) su būsena „Laukiama perdavimo tvarkytojui“.";
              if(!confirm(`Patvirtinti faktinį visos pasibaigusios partijos nurašymą: ${current.name}, serija ${current.serial||"–"}, ${fmtQ(current.qty_left)} ${current.unit}?${extraNote}`))return;
              try{
                const at=new Date().toISOString();
                if(ov.laterStockMovement(live.movements,current.id,Date.parse(at),todayStr()))throw new Error("Yra vėlesnis partijos judėjimas.");
                const mv = liveCat
                  ? ov.disposeSpecialExpiredBatch(current,card,{actor,disposedAtIso:at,reservedQty:pendingNarcQty(current.id),specialCategory:liveCat,uidFn:uid})
                  : ov.disposeExpiredBatch(current,card,{actor,disposedAtIso:at,reservedQty:pendingNarcQty(current.id),specialHandling:false,uidFn:uid});
                live.movements.push(mv);
                if(window.vetMedicalWaste?.createWasteEntryFromLoss){
                  window.vetMedicalWaste.createWasteEntryFromLoss(live, mv, current, card, { actor });
                }
                persist(STORE_M,live);
              }catch(e){alert(e.message||"Nepavyko nurašyti partijos.");return;}
              renderM();
              if(typeof renderBio==="function")renderBio();
              if(typeof renderN==="function")renderN();
              if(typeof renderMedicalWaste==="function")renderMedicalWaste();
              if(typeof renderTreatMedRows==="function")renderTreatMedRows();
            };
            rowDiv.appendChild(writeOff);
          }
          listDiv.appendChild(rowDiv);
        }
        warnBox.appendChild(listDiv);
        expiredAlertBox.appendChild(warnBox);
      }
    }
    const pendingWaste=(db.wasteLog||[]).filter(w=>w&&w.status==="laukiama_perdavimo"&&(!sOwn||(w.owner||VET_OWNER)===sOwn));
    if(pendingWaste.length && window.vetMedicalWaste?.evaluateWasteStorage){
      const overdueCnt=pendingWaste.filter(w=>window.vetMedicalWaste.evaluateWasteStorage(w,today).overdue).length;
      const wBar=el("div",null,overdueCnt?"msg err":"msg warn");
      wBar.style.cssText="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;";
      wBar.appendChild(el("span",`Nurašytos atliekos, laukiančios perdavimo tvarkytojui (B1-562): ${pendingWaste.length} įr.${overdueCnt?` (viršyta laikymo riba: ${overdueCnt})`:""}.`));
      const goWaste=el("button","Atidaryti atliekų žurnalą","sec");
      goWaste.type="button";
      goWaste.onclick=()=>{if($("medical-waste-details"))$("medical-waste-details").open=true;$("medical-waste-section")?.scrollIntoView({behavior:"smooth",block:"start"});};
      wBar.appendChild(goWaste);
      expiredAlertBox.appendChild(wBar);
    }
    const losses=db.movements.filter(m=>m.type==="nuostolis"&&(!sOwn||(m.owner||VET_OWNER)===sOwn)).slice().sort((a,b)=>String(b.at||"").localeCompare(String(a.at||"")));
    if(losses.length){
      const history=el("details");
      history.appendChild(el("summary",`Nurašymo istorija (${losses.length})`));
      for(const m of losses)history.appendChild(el("div",`${m.received_at||"–"} • ${m.name||"–"} [${m.serial||"–"}] • ${fmtQ(Math.abs(m.qty))} ${m.unit||""} • ${m.loss_reason||"–"} • ${m.vet||"–"}`,"mut"));
      expiredAlertBox.appendChild(history);
    }
  }

  let bs=allBatches.filter(b=>(zero||b.qty_left>0)&&matchGroup(b.kind,sTab)&&(!kd||b.kind===kd)&&(!q||(b.name+" "+b.serial).toLowerCase().includes(q)));
  bs.sort((a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999")||a.name.localeCompare(b.name));
  const bsEvals = bs.map(b => ov ? ov.evaluateBatchStock(b, db.catalog[b.med_key], nowMs) : null);
  $("stockcount").textContent=allBatches.length?`(${bs.length} partijų)`:"";
  $("stockempty").classList.toggle("hidden",bs.length>0); $("stock").classList.toggle("hidden",!bs.length);
  tableOf($("stock"),["Sandėlis","Laisva","Vaistas","Paskirtis / rūšis","Statusas","Serija","Pagaminimo data","Galioja iki","Fizinis likutis","Rezervuota","Pakuotė",...(privateCostsVisible?["Savikaina / vnt. (be PVM)","Pakuotės savikaina","Likučio vertė"]:[])],
    bs.map((b, i)=>{
      const ev = bsEvals[i];
      const card = db.catalog[b.med_key];
      const cl = typeof deriveClassification === "function" ? deriveClassification(b.kind, card) : null;
      const groupCell = (cl && cl.pharmaLabel) ? (cl.atcvet ? `${cl.pharmaLabel} (${cl.atcvet})` : cl.pharmaLabel) : (b.kind || "–");
      const statusCell = (cl && (cl.statusLabel || cl.rxLabel)) ? (cl.statusLabel || cl.rxLabel) : "–";
      const physText = ov
        ? ov.formatBatchStockCell(b, card, nowMs)
        : (typeof fmtStockWithPacks==="function"?fmtStockWithPacks(b.qty_left,b.unit,b.pack_size,b.pack_unit):fmtQ(b.qty_left));
      const expiryText=b.expiry?(b.expiry+(ev?.mfgWarning?(ev.mfgDaysLeft===0?" • baigiasi šiandien":" • liko "+ev.mfgDaysLeft+" d."):"")):"be galiojimo";
      const freeUsable = ov ? ov.usableAvailableQty(b, card, nPending, nowMs) : availableQty(b);
      const unitSuffix = b.unit ? ` ${b.unit}` : "";
      const freeText = ev && ev.unavailableQty > 0
        ? `${fmtQ(freeUsable)}${unitSuffix} (tvarkyt.: ${fmtQ(ev.unavailableQty)})`
        : `${fmtQ(freeUsable)}${unitSuffix}`;
      const cost=privateCostsVisible?privateBatchUnitCost(db,b):null;
      const costCells=privateCostsVisible?[privateCostFmt(cost,true),privateCostFmt(cost===null||!(Number(b.pack_size)>0)||b.pack_unit!==b.unit?NaN:cost*Number(b.pack_size)),privateCostFmt(cost===null?NaN:cost*Number(b.qty_left))]:[];
      return {
        cells:[ownerLabel(b.owner,farms),freeText,b.name,groupCell,statusCell,b.serial||"–",b.manufacture_date||"–",expiryText,physText,fmtQ(pendingNarcQty(b.id, nPending)),(b.pack_size?b.pack_size+" "+b.pack_unit:""),...costCells],
        exp:b.expiry,
        ev
      };
    }),
    r=>({cls:(r.ev?.mfgExpired||r.ev?.unavailableQty>0||r.ev?.integrityError||(r.exp&&r.exp<today))?"bad":((r.ev?.openUsableVials?.some(v=>v.expiringSoon)||r.ev?.mfgWarning)?"warn":"")}));

  const stockHeadFree = $("stock").querySelector("thead th:nth-child(2)");
  if(stockHeadFree) stockHeadFree.style.cssText = "white-space:nowrap;width:1%;text-align:right;";
  if(privateCostsVisible){
    for(const row of $("stock").querySelectorAll("tr")){for(const cell of Array.from(row.children).slice(-3))cell.classList.add("private-cost");}
  }
  // Atverti tą patį bendrą preparato aprašą bei praimtų flakonų skydelį iš konkrečios partijos.
  Array.from($("stock").querySelectorAll("tbody tr")).forEach((row,index)=>{
    const batch=bs[index], ev=bsEvals[index], medKey=batch?.med_key||key(batch?.name||"");
    if(row.cells[1]){
      row.cells[1].style.cssText = "white-space:nowrap;width:1%;text-align:right;font-weight:700;";
    }
    if(ev?.mfgWarning && batch.qty_left>0 && row.cells[7] && !row.classList.contains("bad")){
      row.cells[7].style.cssText=ev.mfgWarning==="urgent"?"color:#c2410c;background:#ffedd5;font-weight:700;":"color:#854d0e;background:#fef9c3;font-weight:600;";
    }
    if(prepEligible(db,medKey)){
      const button=el("button","Aprašas","sec"); button.type="button";
      button.style.marginLeft="6px"; button.style.padding="3px 8px";
      button.onclick=()=>{
        if(medicineCardDirty&&medKey!==medicineCardKey&&!confirm("Atmesti neišsaugotus išlaukų pakeitimus?"))return;
        if(medKey!==medicineCardKey){medicineCardKey=medKey;medicineCardDirty=false;renderMedicineCards();}
        if($("medicine-card-details"))$("medicine-card-details").open=true;
        $("prep-details").open=true;
        $("medicine-card-section").scrollIntoView({block:"start"});
      };
      row.cells[2].appendChild(button);
    }
    const receipt=(db.movements||[]).find(m=>m.type==="užpajamavimas"&&m.batch===batch.id&&m.invoice?.file);
    if(receipt?.invoice?.file&&typeof window.openInvoiceOriginal==="function"){
      const button=el("button","Sąskaita","sec");button.type="button";button.style.cssText="margin-left:5px;padding:3px 8px;font-size:.8rem;";
      button.title=`Atidaryti sąskaitą Nr. ${receipt.invoice.number||""}`;
      button.onclick=()=>window.openInvoiceOriginal(receipt.invoice.file).catch(e=>alert(e.message||"Nepavyko atidaryti sąskaitos."));
      row.cells[2].appendChild(button);
    }
    if(ov && batch && batch.stock_pack_mode!=="individual" && (batch.qty_left > 0 || (Array.isArray(batch.openedVials) && batch.openedVials.length > 0))){
      const expCount = ev ? ev.openExpiredVials.length + ev.openBlockedVials.length : 0;
      const openCount = ev ? (ev.openUsableVials.length + expCount) : 0;
      const label = expCount > 0 ? `Flakonai (${expCount} tvarkyt.!)` : (openCount > 0 ? `Flakonai (${openCount})` : "Flakonai");
      const vBtn = el("button", label, expCount > 0 ? "danger" : "sec");
      vBtn.type = "button";
      vBtn.style.marginLeft = "5px";
      vBtn.style.padding = "3px 8px";
      vBtn.style.fontSize = ".8rem";
      vBtn.onclick = () => {
        activeVialBatchId = activeVialBatchId === batch.id ? "" : batch.id;
        disposingVialId = "";
        renderStockVialsPanel();
        if(activeVialBatchId) $("stock-vials-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      };
      row.cells[2].appendChild(vBtn);
    }
  });
  renderStockVialsPanel();

  const jMovs = db.movements.filter(m => m.type==="užpajamavimas" && !isBiocideKind(m.kind) && (!jOwn || (m.owner||VET_OWNER) === jOwn));
  renderPills("jtabs", jTab, jMovs, id=>{ jTab=id; renderM(); });
  const receiptRows = jMovs.filter(m => matchGroup(m.kind, jTab)).sort((a,b)=>(b.received_at||"").localeCompare(a.received_at||"")||b.at.localeCompare(a.at));
  const linksByInvoice = new Map();
  for (const movement of db.movements) {
    const invoice = movement.invoice;
    const invoiceKey = receiptInvoiceKey(invoice);
    if (movement.type !== "užpajamavimas" || !invoiceKey || !Array.isArray(movement.paraiska_numbers)) continue;
    if (!linksByInvoice.has(invoiceKey)) linksByInvoice.set(invoiceKey, new Set());
    for (const number of movement.paraiska_numbers) {
      if (number) linksByInvoice.get(invoiceKey).add(number);
    }
  }
  const onlyUnlinked = $("journal-unlinked")?.checked;
  const ms = onlyUnlinked ? receiptRows.filter(m => {
    const invoiceKey = receiptInvoiceKey(m.invoice);
    return invoiceKey && !linksByInvoice.get(invoiceKey)?.size;
  }) : receiptRows;
  $("jempty").textContent = onlyUnlinked ? "Nesusietų sąskaitų nėra." : "Kol kas įrašų nėra.";
  $("jcount").textContent=jMovs.length?`(${ms.length})`:""; $("jempty").classList.toggle("hidden",ms.length>0); $("journal").classList.toggle("hidden",!ms.length);
  const medKey=m=>(db.batches[m.batch]||{}).med_key||key(m.name);
  const jMetrics = buildReceiptLedgerMetrics(db, receiptRows, "month");
  tableOf($("journal"),["Gauta","Sandėlis","Vaistas","Rūšis","Serija","Pagaminimo data","Galioja iki","Kiekis","Sunaudota per mėnesį","Likutis mėnesio pabaigoje","Tiekėjas","Sąskaita","Sąsk. data","VVAIS paraiškos"],
    ms.map(m=>{
      const ow = m.owner||VET_OWNER;
      const met = jMetrics.get(m) || { showSummary: false, used: 0, balance: null };
      const batch=db.batches[m.batch]||{};
      const usedCell = met.showSummary && met.used > 0 ? (fmtQ(met.used)+" "+m.unit) : "";
      const remCell = met.showSummary && met.balance !== null ? (fmtQ(met.balance)+" "+m.unit) : "–";
      const invoiceKey = receiptInvoiceKey(m.invoice);
      const numbers = [...(linksByInvoice.get(invoiceKey) || [])];
      const status = numbers.length ? numbers.join(", ") : invoiceKey ? "Paraiška nesusieta" : "–";
      return {cells:[m.received_at||"",ownerLabel(ow,farms),m.name,m.kind,m.serial||"–",m.manufacture_date||batch.manufacture_date||"–",m.expiry||"be galiojimo",fmtQ(m.qty)+" "+m.unit, usedCell, remCell,m.invoice?.supplier||"",m.invoice?.number||"",m.invoice?.date||"",status]};
    }));

  /* žurnalas pagal vaistą (2 priedo forma) */
  const jdInMovs = db.movements.filter(m => m.type==="užpajamavimas" && !isBiocideKind(m.kind) && (!jdOwn || (m.owner||VET_OWNER) === jdOwn));
  const drugs={};
  for(const m of jdInMovs){
    const ow = m.owner||VET_OWNER;
    const dk = ow + "::" + medKey(m);
    if(!drugs[dk]) drugs[dk]={key:dk,owner:ow,med_key:medKey(m),name:m.name,kind:m.kind};
    else drugs[dk].kind=m.kind;
  }
  const allDrugList = Object.values(drugs);
  renderPills("jdtabs", jdTab, allDrugList, id=>{ jdTab=id; renderM(); });

  const filteredDrugs = allDrugList.filter(d=>matchGroup(d.kind,jdTab)).sort((a,b)=>a.name.localeCompare(b.name));
  const sel=$("jdrug"), prev=sel.value;
  sel.textContent="";
  for(const d of filteredDrugs){
    const lbl = jdOwn ? d.name : `${d.name} [${ownerLabel(d.owner,farms)}]`;
    const o=el("option",lbl); o.value=d.key; sel.appendChild(o);
  }
  if(filteredDrugs.some(d=>d.key===prev)) sel.value=prev;
  $("jdcount").textContent=allDrugList.length?`(${filteredDrugs.length})`:"";
  $("jdempty").classList.toggle("hidden",filteredDrugs.length>0); $("jdtable").classList.toggle("hidden",!filteredDrugs.length); sel.classList.toggle("hidden",!filteredDrugs.length);
  const dm=sel.value?jdInMovs.filter(m=>((m.owner||VET_OWNER)+"::"+medKey(m))===sel.value).sort((x,y)=>(x.received_at||"").localeCompare(y.received_at||"")||x.at.localeCompare(y.at)):[];
  $("jdhead").textContent=dm.length?("Sandėlis: "+ownerLabel(dm[0].owner,farms)+" | Vaistas: "+dm[0].name+" ("+dm[dm.length-1].kind+"). Pirminė pakuotė: "+dm[dm.length-1].unit+"."):"";
  let jdPeriodFrom = $("jfrom").value || "0000-01";
  let jdPeriodTo = $("jto").value || jdPeriodFrom;
  if(jdPeriodFrom > jdPeriodTo){ [jdPeriodFrom, jdPeriodTo] = [jdPeriodTo, jdPeriodFrom]; }
  const jdMetrics = buildReceiptLedgerMetrics(db, dm, "period", jdPeriodFrom, jdPeriodTo);
  tableOf($("jdtable"),["Gavimo data","Dokumentas (pavadinimas, numeris, data)","Gautas kiekis","Tinkamumo naudoti laikas","Serija","Sunaudotas kiekis per mėnesį","Likutis mėnesio pabaigoje"],
    dm.map(m=>{
      const met = jdMetrics.get(m) || { showSummary: false, used: 0, balance: null };
      const usedCell = met.showSummary && met.used > 0 ? (fmtQ(met.used)+" "+m.unit) : "";
      const remCell = met.showSummary && met.balance !== null ? (fmtQ(met.balance)+" "+m.unit) : "–";
      return {cells:[m.received_at||"","Sąskaita "+(m.invoice.number||"–")+(m.invoice.date?", "+m.invoice.date:"")+(m.invoice.supplier?" ("+m.invoice.supplier+")":""),fmtQ(m.qty)+" "+m.unit,m.expiry||"be galiojimo",m.serial||"–", usedCell, remCell]};
    }));
  if(typeof renderMedicalWaste === "function") renderMedicalWaste();
  if(typeof renderMonthlyArchive === "function") renderMonthlyArchive();
}
if ($("journal-unlinked")) $("journal-unlinked").onchange = renderM;
["sq","skind","szero","jdrug","sowner","jowner","jdowner"].forEach(i=>{ $(i).oninput = renderM; $(i).onchange = renderM; });

function vialNowLocalInput(){
  const d = new Date();
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function vialInputToIso(val){
  if(!val) return "";
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

function renderStockVialsPanel(){
  const panel = $("stock-vials-panel");
  const ov = window.vetOpenedVials;
  if(!panel) return;
  if(!activeVialBatchId || !ov){
    panel.classList.add("hidden");
    panel.textContent = "";
    return;
  }
  const db = loadM(), farms = loadA().farms;
  const b = db.batches[activeVialBatchId];
  if(!b){
    activeVialBatchId = "";
    panel.classList.add("hidden");
    panel.textContent = "";
    return;
  }
  const card = db.catalog[b.med_key] || null;
  const ev = ov.evaluateBatchStock(b, card, Date.now());
  panel.classList.remove("hidden");
  panel.textContent = "";

  const box = el("div");
  box.style.cssText = "border:2px solid #334155;border-radius:8px;padding:12px;background:#f8fafc;";

  const hdr = el("div");
  hdr.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;";
  const title = el("b", `Flakonai: ${b.name} [ser. ${b.serial || "–"}, gal. ${b.expiry || "nenurodyta"}] — ${ownerLabel(b.owner, farms)}`);
  const closeBtn = el("button", "Uždaryti", "sec");
  closeBtn.type = "button";
  closeBtn.style.cssText = "padding:3px 10px;font-size:.82rem;";
  closeBtn.onclick = () => { activeVialBatchId = ""; disposingVialId = ""; renderStockVialsPanel(); };
  hdr.appendChild(title); hdr.appendChild(closeBtn);
  box.appendChild(hdr);

  const unopenedTxt = ev.trackable
    ? `${ev.unopenedFullPacks} × ${fmtQ(ev.packSize)} ${b.unit}`
    : `${fmtQ(ev.unopenedQty)} ${b.unit}`;
  const sumBar = el("div");
  sumBar.style.cssText = "font-size:.9rem;margin-bottom:8px;padding:6px 8px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;";
  sumBar.textContent = `Iš viso: ${fmtQ(ev.totalPhysical)} ${b.unit} | Tinkama: ${fmtQ(ev.usableQty)} ${b.unit} | Pasibaigę: ${fmtQ(ev.expiredQty)} ${b.unit} | Tikslintina: ${fmtQ(ev.blockedQty)} ${b.unit} | Neatidaryta: ${unopenedTxt}`;
  box.appendChild(sumBar);

  if(ev.integrityError || ev.invalidExpiry) {
    msg(box,"err",ev.integrityError || "Neteisinga gamintojo galiojimo data. Pirmiausia patikslink partiją.");
  }
  if(ev.mfgExpired){
    msg(box, "err", `Gamintojo galiojimo data (${b.expiry}) pasibaigusi — visa partija nesiūloma gydymui. Galiojimo data niekada nepratęsiama.`);
  }

  const slRow = el("div");
  slRow.style.cssText = "font-size:.86rem;margin-bottom:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;";
  const slSrc = ev.shelfLife.source ? ` (${ev.shelfLife.source})` : "";
  slRow.appendChild(el("span", `Terminas po atidarymo: ${ev.shelfLife.label}${slSrc}`));
  if(ev.shelfLife.status === "unknown" && b.med_key){
    const modeSel = el("select");
    [["days","Paros (d.)"],["hours","Valandos (val.)"],["immediate","Sunaudoti nedelsiant"],["none","Netaikomas"]].forEach(([v,t])=>{
      const o = el("option", t); o.value = v; modeSel.appendChild(o);
    });
    const valInp = el("input");
    valInp.type = "number"; valInp.min = "0.1"; valInp.step = "0.1"; valInp.placeholder = "pvz. 28"; valInp.style.width = "85px";
    modeSel.onchange = () => {
      const timed = modeSel.value === "days" || modeSel.value === "hours";
      valInp.disabled = !timed;
      if(!timed) valInp.value = "";
    };
    const saveSlBtn = el("button", "Išsaugoti kortelėje");
    saveSlBtn.type = "button";
    saveSlBtn.style.cssText = "padding:3px 10px;font-size:.8rem;";
    saveSlBtn.onclick = () => {
      const mDb = loadM();
      const targetCard = mDb.catalog[b.med_key] || (mDb.catalog[b.med_key] = { name: b.name, kind: b.kind, withdrawalRules: [] });
      const previousOpenCard=JSON.parse(JSON.stringify(targetCard));
      const mode = modeSel.value;
      if(mode === "days" || mode === "hours"){
        const nVal = Number(String(valInp.value || "").replace(",", "."));
        if(!Number.isFinite(nVal) || nVal <= 0){ alert("Įvesk teigiamą skaičių (pvz. 28)."); return; }
        targetCard.openShelfLife = { unit: mode, value: nVal, updated_at: new Date().toISOString() };
      } else {
        targetCard.openShelfLife = { unit: mode, value: null, updated_at: new Date().toISOString() };
      }
      targetCard.updated_at = new Date().toISOString();
      ov.preserveVialLimits(mDb.batches,b.med_key,previousOpenCard,targetCard);
      try{ persist(STORE_M, mDb); }catch(e){ alert("Nepavyko išsaugoti: " + e.message); return; }
      renderM();
      if(typeof renderTreatMedRows === "function") renderTreatMedRows();
    };
    slRow.appendChild(modeSel);
    slRow.appendChild(valInp);
    slRow.appendChild(saveSlBtn);
  }
  box.appendChild(slRow);

  const activeVials = [...ev.openExpiredVials, ...ev.openBlockedVials, ...ev.openUsableVials];
  if(activeVials.length){
    const listTitle = el("div"); listTitle.style.cssText = "font-weight:600;margin:6px 0 4px;font-size:.9rem;";
    listTitle.textContent = "Pradaryti flakonai:";
    box.appendChild(listTitle);
    for(const v of activeVials){
      const vCard = el("div");
      vCard.style.cssText = `padding:8px 10px;border-radius:6px;margin-bottom:6px;background:${v.isExpired?"#fef2f2":(v.expiringSoon?"#fffbeb":"#fff")};border:1px solid ${v.isExpired?"#ef4444":(v.expiringSoon?"#f59e0b":"#cbd5e1")};`;
      const top = el("div");
      top.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:.88rem;";
      let statusTxt = "";
      if(v.isExpired){
        statusTxt = "PASIBAIGĘS — nenaudoti gydymui";
      } else if(v.blockedReason){
        statusTxt = v.blockedReason + " — nenaudoti gydymui";
      } else if(v.immediate){
        statusTxt = "Sunaudoti nedelsiant";
      } else if(v.effectiveExpiresAt){
        const lim = v.limitedBy === "manufacturer" ? " (gamintojo data)" : "";
        statusTxt = `tinka iki ${ov.formatVialDateTime(v.effectiveExpiresAt)}${lim}`;
      } else {
        statusTxt = "terminas nenustatytas — iki gamintojo datos";
      }
      const info = el("span");
      const codeB = el("b", v.code);
      info.appendChild(codeB);
      info.appendChild(document.createTextNode(` • liko ${fmtQ(v.qty_left)} / ${fmtQ(v.capacity || v.qty_left)} ${b.unit} • atidaryta ${ov.formatVialDateTime(v.opened_at)} • `));
      const stSpan = el("span", statusTxt);
      if(v.isExpired || v.blockedReason) stSpan.style.cssText = "color:#b91c1c;font-weight:700;";
      else if(v.expiringSoon) stSpan.style.cssText = "color:#b45309;font-weight:600;";
      info.appendChild(stSpan);
      top.appendChild(info);

      const dispBtn = el("button", disposingVialId === v.id ? "Atšaukti" : "Nurašyti likutį (nuostolis)", v.isExpired ? "danger" : "sec");
      dispBtn.type = "button";
      dispBtn.style.cssText = "padding:3px 8px;font-size:.8rem;";
      dispBtn.onclick = () => {
        disposingVialId = disposingVialId === v.id ? "" : v.id;
        renderStockVialsPanel();
      };
      top.appendChild(dispBtn);
      vCard.appendChild(top);

      if(disposingVialId === v.id){
        const dForm = el("div");
        dForm.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;";
        const rInp = el("input");
        rInp.type = "text";
        rInp.placeholder = "Nurašymo priežastis *";
        rInp.value = v.isExpired ? "Pasibaigė terminas po atidarymo" : "Sudužo / išsiliejo";
        rInp.style.cssText = "flex:2;min-width:190px;";
        const aInp = el("input");
        aInp.type = "text";
        aInp.placeholder = "Gydytojo vardas *";
        aInp.value = localStorage.getItem(VETSTORE) || "";
        aInp.style.cssText = "flex:1;min-width:140px;";
        const confBtn = el("button", `Patvirtinti nurašymą (-${fmtQ(v.qty_left)} ${b.unit})`, "danger");
        confBtn.type = "button";
        confBtn.style.cssText = "padding:4px 10px;font-size:.82rem;";
        confBtn.onclick = () => {
          const mDb = loadM();
          const curBatch = mDb.batches[b.id];
          if(!curBatch){ alert("Partija nerasta."); return; }
          try{
            const mv = ov.disposeOpenedVial(curBatch, v.id, {
              reason: norm(rInp.value),
              actor: norm(aInp.value),
              reservedQty: curBatch.kind==="narkotinis" ? pendingNarcQty(curBatch.id) : 0,
              uidFn: uid
            });
            mDb.movements.push(mv);
            if(window.vetMedicalWaste?.createWasteEntryFromLoss){
              window.vetMedicalWaste.createWasteEntryFromLoss(mDb, mv, curBatch, mDb.catalog[curBatch.med_key], { actor: norm(aInp.value) });
            }
            persist(STORE_M, mDb);
          }catch(e){
            alert(e.message || "Nepavyko nurašyti flakono.");
            return;
          }
          disposingVialId = "";
          renderM();
          if(typeof renderBio === "function") renderBio();
          if(typeof renderN === "function") renderN();
          if(typeof renderMedicalWaste === "function") renderMedicalWaste();
          if(typeof renderTreatMedRows === "function") renderTreatMedRows();
        };
        dForm.appendChild(rInp); dForm.appendChild(aInp); dForm.appendChild(confBtn);
        vCard.appendChild(dForm);
      }
      box.appendChild(vCard);
    }
  } else {
    box.appendChild(el("div", "Šioje partijoje aktyvių pradarytų flakonų šiuo metu nėra.", "mut"));
  }

  if(ev.untrackedRemainder > 0){
    const uRow = el("div");
    uRow.style.cssText = "margin-top:8px;padding:8px 10px;background:#fffbeb;border:1px solid #fcd34d;border-radius:6px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:.86rem;";
    uRow.appendChild(el("span", `Nepriskirtas praimtas likutis: ${fmtQ(ev.untrackedRemainder)} ${b.unit} (be atidarymo datos).`));
    const uTime = el("input");
    uTime.type = "datetime-local";
    uTime.value = ""; // Faktinis ankstesnis atidarymas nežinomas: datos nesiūlome.
    const uBtn = el("button", "Užregistruoti kaip flakoną su data", "sec");
    uBtn.type = "button";
    uBtn.style.cssText = "padding:3px 8px;font-size:.8rem;";
    uBtn.onclick = () => {
      const mDb = loadM();
      const curBatch = mDb.batches[b.id];
      const openedAtIso = vialInputToIso(uTime.value);
      if(!openedAtIso){ alert("Nurodyk galiojančią datą ir laiką."); return; }
      try{
        ov.openNewVialManually(curBatch, mDb.catalog[curBatch.med_key], {
          openedAtIso,
          capacity: ev.untrackedRemainder,
          fromUntracked: true,
          reservedQty:curBatch.kind==="narkotinis"?pendingNarcQty(curBatch.id):0,
          uidFn: uid
        });
        persist(STORE_M, mDb);
      }catch(e){ alert(e.message || "Nepavyko užregistruoti flakono."); return; }
      renderM();
      if(typeof renderTreatMedRows === "function") renderTreatMedRows();
    };
    uRow.appendChild(uTime); uRow.appendChild(uBtn);
    box.appendChild(uRow);
  }

  if(!ev.mfgExpired && !ev.integrityError && !ev.invalidExpiry && ev.trackable && ev.unopenedFullPacks >= 1){
    const oRow = el("div");
    oRow.style.cssText = "margin-top:8px;padding:8px 10px;background:#fff;border:1px solid #cbd5e1;border-radius:6px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:.86rem;";
    oRow.appendChild(el("b", "Pradaryti naują flakoną (prieš gydymą):"));
    const oTime = el("input");
    oTime.type = "datetime-local";
    oTime.value = vialNowLocalInput();
    const oBtn = el("button", `Atidaryti (${fmtQ(ev.packSize)} ${b.unit})`, "sec");
    oBtn.type = "button";
    oBtn.style.cssText = "padding:3px 10px;font-size:.82rem;";
    oBtn.onclick = () => {
      const mDb = loadM();
      const curBatch = mDb.batches[b.id];
      const openedAtIso = vialInputToIso(oTime.value);
      if(!openedAtIso){ alert("Nurodyk galiojančią datą ir laiką."); return; }
      try{
        ov.openNewVialManually(curBatch, mDb.catalog[curBatch.med_key], {
          openedAtIso,
          capacity: ev.packSize,
          reservedQty:curBatch.kind==="narkotinis"?pendingNarcQty(curBatch.id):0,
          uidFn: uid
        });
        persist(STORE_M, mDb);
      }catch(e){ alert(e.message || "Nepavyko atidaryti flakono."); return; }
      renderM();
      if(typeof renderTreatMedRows === "function") renderTreatMedRows();
    };
    oRow.appendChild(oTime); oRow.appendChild(oBtn);
    box.appendChild(oRow);
  }

  const historyVials = (Array.isArray(b.openedVials) ? b.openedVials : []).filter(v => v && (v.status === "empty" || v.status === "disposed"));
  if(historyVials.length){
    const det = el("details");
    det.style.cssText = "margin-top:8px;font-size:.84rem;";
    const sum = el("summary", `Pabaigtų / nurašytų flakonų istorija (${historyVials.length})`);
    sum.style.cursor = "pointer";
    det.appendChild(sum);
    const ul = el("ul"); ul.style.margin = "6px 0 0 18px";
    for(const hv of historyVials){
      const txt = hv.status === "disposed"
        ? `${hv.code} — nurašyta ${fmtQ(hv.disposed_qty || 0)} ${b.unit} (${ov.formatVialDateTime(hv.disposed_at)}, ${hv.disposed_reason || "–"}, ${hv.disposed_by || "–"})`
        : `${hv.code} — išnaudotas (atidaryta ${ov.formatVialDateTime(hv.opened_at)}, baigėsi ${ov.formatVialDateTime(hv.emptied_at)})`;
      ul.appendChild(el("li", txt));
    }
    det.appendChild(ul);
    box.appendChild(det);
  }

  panel.appendChild(box);
}

let lastVialRecalcAt = 0;
function refreshVialExpiryViews(){
  const now = Date.now();
  if(now - lastVialRecalcAt < 30000) return;
  lastVialRecalcAt = now;
  renderM();
  if($("tab-treat") && !$("tab-treat").classList.contains("hidden") && typeof renderTreatMedRows === "function"){
    renderTreatMedRows();
  }
}
document.addEventListener("visibilitychange", () => {
  if(!document.hidden){
    lastVialRecalcAt = 0;
    refreshVialExpiryViews();
  }
});
window.addEventListener("focus", refreshVialExpiryViews);

/* --- Biocidų panaudojimo žurnalas --- */
const BIO_KINDS = GROUPS.find(g=>g.id==="biocides").kinds;
const isBiocideKind = kind => BIO_KINDS.has(kind);
function bioMedKey(m, db){
  return ((db.batches[m.batch]||{}).med_key || m.med_key || key(m.name));
}
function bioOwner(m){ return m.owner || VET_OWNER; }
function bioDate(m){ return m.received_at || ""; }
function bioEvents(db, ownerId, medKey, from, to){
  return db.movements.filter(m=>{
    const date=bioDate(m), kind=m.kind||(db.batches[m.batch]||{}).kind;
    return isBiocideKind(kind) && (!ownerId||bioOwner(m)===ownerId) &&
      (!medKey||bioMedKey(m,db)===medKey) && (!from||date>=from) && (!to||date<=to);
  }).slice().sort((a,b)=>bioDate(a).localeCompare(bioDate(b))||String(a.at||"").localeCompare(String(b.at||"")));
}
function bioProducts(db, ownerId){
  const found={};
  for(const b of Object.values(db.batches)){
    if(!isBiocideKind(b.kind)|| (ownerId&&(b.owner||VET_OWNER)!==ownerId)) continue;
    const owner=b.owner||VET_OWNER, medKey=b.med_key||key(b.name), id=owner+"::"+medKey;
    found[id]={id,owner,medKey,name:b.name,kind:b.kind,unit:b.pack_unit||b.unit||"",packSize:b.pack_size||""};
  }
  for(const m of db.movements){
    if(!isBiocideKind(m.kind)||(ownerId&&bioOwner(m)!==ownerId)) continue;
    const owner=bioOwner(m), medKey=bioMedKey(m,db), id=owner+"::"+medKey;
    if(!found[id]) found[id]={id,owner,medKey,name:m.name,kind:m.kind,unit:(db.batches[m.batch]||{}).pack_unit||m.unit||"",packSize:(db.batches[m.batch]||{}).pack_size||""};
  }
  return Object.values(found).sort((a,b)=>a.name.localeCompare(b.name)||a.owner.localeCompare(b.owner));
}
function bioRows(db, product, from, to){
  let balance=0;
  const all=bioEvents(db,product.owner,product.medKey,"","");
  const rows=[];
  for(const m of all){
    balance=Math.round((balance+num(m.qty))*1000)/1000;
    const date=bioDate(m);
    if((from&&date<from)||(to&&date>to)) continue;
    const batch=db.batches[m.batch]||{};
    if(m.type==="užpajamavimas"){
      const doc=`Sąskaita ${((m.invoice||{}).number)||"–"}${((m.invoice||{}).date)?", "+m.invoice.date:""}${((m.invoice||{}).supplier)?" ("+m.invoice.supplier+")":""}`;
      rows.push({type:"užpajamavimas",date,at:m.at||"",cells:[date,doc,fmtQ(m.qty)+" "+(m.unit||""),m.manufacture_date||batch.manufacture_date||"–",m.expiry||batch.expiry||"–",m.serial||batch.serial||"–","","","","","",""]});
    }else if(m.type==="nurašymas"){
      const treatmentInfo=m.seq_no?`Panaudota pagal gydymo įrašą Nr. ${m.seq_no}${m.animal_num?" (gyvulys "+m.animal_num+")":""}`:"";
      const user=m.bio_user||m.vet||localStorage.getItem(VETSTORE)||"";
      rows.push({type:"nurašymas",date,at:m.at||"",needsContext:!m.bio_purpose,cells:["","","","","","",date,m.bio_purpose||treatmentInfo,m.bio_scope||"",fmtQ(Math.abs(num(m.qty)))+" "+(m.unit||""),fmtQ(balance)+" "+(m.unit||""),user+(user?" / ":"")+"________________"]});
    }else if(m.type==="nuostolis"){
      const user=m.vet||m.bio_user||localStorage.getItem(VETSTORE)||"";
      const meta=[m.serial||batch.serial?`ser. ${m.serial||batch.serial}`:"",m.vialCode?`pakuotė ${m.vialCode}`:""].filter(Boolean).join(", ");
      const reason=norm(m.loss_reason||m.reason||"")||"priežastis nenurodyta";
      const purpose=`Nuostolis / nurašymas: ${reason}${meta?` (${meta})`:""}`;
      rows.push({type:"nuostolis",isLoss:true,date,at:m.at||"",needsContext:false,cells:["","","","","","",date,purpose,"Nuostolis",fmtQ(Math.abs(num(m.qty)))+" "+(m.unit||""),fmtQ(balance)+" "+(m.unit||""),user+(user?" / ":"")+"________________"]});
    }else if(m.type==="korekcija"){
      const user=m.vet||m.bio_user||localStorage.getItem(VETSTORE)||"";
      const reason=norm(m.loss_reason||m.reason||"")||"inventorizacijos korekcija";
      const q=num(m.qty);
      const qText=(q>0?"+":"") + fmtQ(q) + " " + (m.unit||"");
      rows.push({type:"korekcija",isCorrection:true,date,at:m.at||"",needsContext:false,cells:["","","","","","",date,`Korekcija: ${reason}`,"Korekcija",qText.trim(),fmtQ(balance)+" "+(m.unit||""),user+(user?" / ":"")+"________________"]});
    }
  }
  return rows;
}
function updateBioSave(){
  const b=loadM().batches[$("bio-batch").value];
  const q=num($("bio-qty").value);
  $("bio-save").disabled=!($("bio-ok").checked && b && isBiocideKind(b.kind) &&
    $("bio-date").value && norm($("bio-purpose").value) && norm($("bio-user").value) &&
    q>0 && q<=availableQty(b));
}
function renderBio(){
  $("bio-log-msg").textContent="";
  const db=loadM(), farms=loadA().farms;
  const bioStockTbl=$("bio-stock-table");
  if(bioStockTbl){
    const showZero=Boolean($("bio-stock-zero")?.checked);
    const today=todayStr();
    const bioBatches=Object.values(db.batches || {})
      .filter(b=>b && isBiocideKind(b.kind) && (showZero || b.qty_left > 0))
      .sort((a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999")||a.name.localeCompare(b.name));
    if($("bio-stock-count")) $("bio-stock-count").textContent=bioBatches.length?`(${bioBatches.length} part.)`:"";
    if($("bio-stock-empty")) $("bio-stock-empty").classList.toggle("hidden",bioBatches.length>0);
    bioStockTbl.classList.toggle("hidden",bioBatches.length===0);
    tableOf(bioStockTbl,["Sandėlis","Laisva","Biocidas","Rūšis","Naudotojo kategorija","Serija","Pagaminimo data","Galioja iki","Pakuotė"],
      bioBatches.map(b=>{
        const freeVal = fmtQ(availableQty(b)) + (b.unit ? " " + b.unit : "");
        return {
          cells:[
            ownerLabel(b.owner,farms),
            freeVal,
            b.name,
            b.kind || "–",
            window.vetBiocideAssist?.stockCategory(db.catalog[b.med_key],today).text||"Nepatikrinta",
            b.serial || "–",
            b.manufacture_date || "–",
            b.expiry || "be galiojimo",
            b.pack_size ? `${b.pack_size} ${b.pack_unit || ""}`.trim() : "–"
          ],
          exp: b.expiry
        };
      }),
      r=>({cls:(r.exp && r.exp < today) ? "bad" : ""}));
    const bioHeadFree = bioStockTbl.querySelector("thead th:nth-child(2)");
    if(bioHeadFree) bioHeadFree.style.cssText = "white-space:nowrap;width:1%;text-align:right;";
    bioStockTbl.querySelectorAll("tbody tr").forEach(row=>{
      if(row.cells[1]) row.cells[1].style.cssText = "white-space:nowrap;width:1%;text-align:right;font-weight:700;";
      const idx=Array.from(row.parentNode?.children||[]).indexOf(row);const badge=window.vetBiocideAssist?.stockCategory(db.catalog[bioBatches[idx]?.med_key],today);if(badge&&row.cells[4]){row.cells[4].style.color=badge.color;row.cells[4].style.fontWeight="600";}
    });
  }
  const owner=$("bio-owner").value||$("active-farm").value||VET_OWNER;
  const batchSel=$("bio-batch"), oldBatch=batchSel.value;
  batchSel.textContent="";
  const batches=Object.values(db.batches).filter(b=>
    isBiocideKind(b.kind)&&(b.owner||VET_OWNER)===owner&&availableQty(b)>0
  ).sort((a,b)=>a.name.localeCompare(b.name)||(a.serial||"").localeCompare(b.serial||""));
  batchSel.appendChild(el("option","— pasirink produktą ir partiją —")).value="";
  for(const b of batches){
    const o=el("option",`${b.name} [ser. ${b.serial||"–"}, gal. ${b.expiry||"–"}] — likutis ${fmtQ(availableQty(b))} ${b.unit||""}`);
    o.value=b.id; batchSel.appendChild(o);
  }
  if(batches.some(b=>b.id===oldBatch)) batchSel.value=oldBatch;

  const logOwner=$("bio-log-owner").value;
  const products=bioProducts(db,logOwner);
  const productSel=$("bio-log-product"),oldProduct=productSel.value;
  productSel.textContent="";
  productSel.appendChild(el("option","— pasirink produktą —")).value="";
  for(const p of products){
    const label=logOwner?p.name:`${p.name} [${ownerLabel(p.owner,farms)}]`;
    const o=el("option",label); o.value=p.id; productSel.appendChild(o);
  }
  if(products.some(p=>p.id===oldProduct)) productSel.value=oldProduct;
  const selected=products.find(p=>p.id===productSel.value);
  const rows=selected?bioRows(db,selected,$("bio-from").value,$("bio-to").value):[];
  if(rows.some(r=>r.needsContext)) msg($("bio-log-msg"),"warn","Kai kurie biocido nurašymai paimti iš gydymų įrašų, kuriuose nebuvo paskirties ir vietos. Patikrink šias eilutes; naujus biocidų panaudojimus vesk šiame skirtuke.");
  $("bio-count").textContent=selected?`(${rows.length} eilučių)`:"";
  $("bio-empty").classList.toggle("hidden",rows.length>0);
  $("bio-table").classList.toggle("hidden",rows.length===0);
  tableOf($("bio-table"),["1. Gavimo data","2. Dokumentas","3. Gautas kiekis","4. Pagaminimo data","5. Tinkamumo laikas","6. Serija","7. Panaudojimo data","8. Paskirtis ir vieta","9. Darbų apimtis","10. Sunaudotas kiekis","11. Likutis po panaudojimo","12. Panaudojęs asmuo / parašas"],rows);
  updateBioSave();
  if(window.vetBiocideAssist?.refresh) window.vetBiocideAssist.refresh();
}
if($("bio-stock-zero")) $("bio-stock-zero").onchange=renderBio;
$("bio-date").value=todayStr();
$("bio-time").value=new Date().toTimeString().slice(0,5);
$("bio-user").value=localStorage.getItem(VETSTORE)||"";
$("bio-owner").onchange=()=>{ $("bio-ok").checked=false; renderBio(); };
$("bio-log-owner").onchange=renderBio;
["bio-batch","bio-date","bio-time","bio-purpose","bio-scope","bio-qty","bio-user"].forEach(id=>{
  $(id).oninput=()=>{ $("bio-ok").checked=false; updateBioSave(); };
  $(id).onchange=()=>{ $("bio-ok").checked=false; updateBioSave(); };
});
$("bio-ok").onchange=updateBioSave;
["bio-log-product","bio-from","bio-to"].forEach(id=>{ $(id).onchange=renderBio; });
$("bio-save").onclick=()=>{
  const box=$("bio-msg"); box.textContent="";
  const db=loadM(), b=db.batches[$("bio-batch").value], q=num($("bio-qty").value);
  if(!b||!isBiocideKind(b.kind)||(b.owner||VET_OWNER)!==($("bio-owner").value||$("active-farm").value||VET_OWNER)){msg(box,"err","Pasirink biocido partiją.");return;}
  if(!$("bio-ok").checked||!(q>0)||q>availableQty(b)||!$("bio-date").value||!norm($("bio-purpose").value)||!norm($("bio-user").value)){
    msg(box,"err","Patikrink datą, paskirtį, asmenį ir kiekį; kiekis negali viršyti partijos likučio.");return;
  }
  const qualification=window.vetBiocideAssist?.currentQualification?.();
  if(qualification?.state==="missing"){msg(box,"err","Trūksta galiojančio dokumento: "+qualification.missing.join("; "));return;}
  const ov=window.vetOpenedVials;
  const bioAt=localDateTimeToIso($("bio-date").value,$("bio-time").value);
  const evalMs=Date.parse(bioAt);
  if(!ov||!Number.isFinite(evalMs)||evalMs>Date.now()){msg(box,"err","Nurodyk faktinę panaudojimo datą ir laiką; flakonų modulis turi būti įkeltas.");return;}
  let vialAllocations=null;
  if(ov){
    if(ov.laterStockMovement(db.movements,b.id,evalMs,$("bio-date").value)){msg(box,"err","Yra vėlesnis partijos judėjimas. Reikia atsekamos korekcijos.");return;}
    try { vialAllocations=ov.applyVialConsumption(b,db.catalog[b.med_key],q,{evalTimeMs:evalMs,openedAtIso:new Date(evalMs).toISOString(),uidFn:uid}).allocations; }
    catch(e){msg(box,"err",e.message);return;}
  }
  db.movements.push({
    id:uid(),at:new Date().toISOString(),type:"nurašymas",owner:b.owner||VET_OWNER,
    received_at:$("bio-date").value,batch:b.id,name:b.name,kind:b.kind,serial:b.serial||"",
    manufacture_date:b.manufacture_date||"",expiry:b.expiry||"",qty:-q,unit:b.unit||"",
    bio_purpose:norm($("bio-purpose").value),bio_scope:norm($("bio-scope").value),
    bio_user:norm($("bio-user").value),source:"biocidų panaudojimo žurnalas",...(vialAllocations?{vialAllocations}:{}),used_at:new Date(evalMs).toISOString()
  });
  try{persist(STORE_M,db);}
  catch(e){msg(box,"err","Nepavyko išsaugoti panaudojimo: "+e.message);return;}
  $("bio-qty").value="";$("bio-purpose").value="";$("bio-scope").value="";$("bio-ok").checked=false;
  msg(box,"ok","Panaudojimas įrašytas, kiekis nurašytas iš pasirinktos partijos.");
  renderM();renderBio();
};
$("bio-print").onclick=()=>{
  const box=$("bio-log-msg");box.textContent="";
  const db=loadM(),farms=loadA().farms;
  const product=bioProducts(db,$("bio-log-owner").value).find(p=>p.id===$("bio-log-product").value);
  if(!product){msg(box,"warn","Pasirink biocidinį produktą.");return;}
  const rows=bioRows(db,product,$("bio-from").value,$("bio-to").value);
  if(!rows.length){msg(box,"warn","Pasirinktu laikotarpiu šio produkto įrašų nėra.");return;}
  const heads=["1. Gavimo data","2. Dokumentas","3. Gautas kiekis","4. Pagaminimo data","5. Tinkamumo laikas","6. Serija","7. Panaudojimo data","8. Paskirtis ir vieta","9. Darbų apimtis","10. Sunaudotas kiekis","11. Likutis po panaudojimo","12. Panaudojęs asmuo / parašas"];
  const period=$("bio-from").value||$("bio-to").value
    ? `${$("bio-from").value||"nuo pradžios"} – ${$("bio-to").value||"iki dabar"}`
    : "Visas laikotarpis";
  const contextWarning=rows.some(r=>r.needsContext)
    ? `<p><b>Pastaba:</b> dalies panaudojimų paskirtis ir vieta paimta tik iš gydymo įrašo nuorodos. Patikrink ir papildyk pagal faktinius duomenis.</p>`
    : "";
  const html=`<div class="p-page">
    <h1>Biocidinių produktų apskaitos žurnalas</h1>
    <div class="p-meta">Produktas: <b>${esc(product.name)}</b> (${esc(product.kind)}) &nbsp;|&nbsp; Pirminės pakuotės matavimo vienetas: <b>${esc((product.packSize?product.packSize+" ":"")+product.unit)}</b> &nbsp;|&nbsp; Sandėlis: <b>${esc(ownerLabel(product.owner,farms))}</b><br>Laikotarpis: <b>${esc(period)}</b> &nbsp;|&nbsp; Parašas pasirašomas atspausdinus.</div>
    ${contextWarning}
    <table><thead><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>
      ${rows.map(r=>`<tr>${r.cells.map(c=>`<td>${esc(c)}</td>`).join("")}</tr>`).join("")}
    </tbody></table>
  </div>`;
  $("print-sheet").innerHTML=html;
  window.print();
};

/* --- 5. Vaistų žurnalo spausdinimas / PDF --- */
$("uzfrom").value = todayStr().slice(0, 7);
$("uzprint").onclick = () => {
  const pmsg = $("uzprintmsg"); pmsg.textContent = "";
  const db = loadM(), aDb = loadA(), farms = aDb.farms;
  const jOwn = $("jowner").value;
  const targetFarm = jOwn && jOwn !== VET_OWNER ? farms[jOwn] : null;
  const m1 = $("uzfrom").value, m2 = $("uzto").value, kd = $("uzkind").value;
  const grpSel = $("uzprintgrp").value;
  const activeGrp = grpSel === "current" ? jTab : grpSel;
  let from = m1 || "0000-01", to = m2 || m1 || "9999-12";
  if (from > to) [from, to] = [to, from];
  const periodLabel = m1 ? (m2 && m2 !== m1 ? `${from} – ${to}` : from) : "Visas laikotarpis";

  const ms = db.movements
    .filter(m => {
      const ym = (m.received_at || "").slice(0, 7);
      return m.type==="užpajamavimas" && (!jOwn || (m.owner||VET_OWNER) === jOwn) && ym >= from && ym <= to && matchGroup(m.kind, activeGrp) && (!kd || m.kind === kd);
    })
    .sort((a, b) => (a.received_at || "").localeCompare(b.received_at || "") || a.at.localeCompare(b.at));

  if (!ms.length) { msg(pmsg, "warn", "Pasirinktu laikotarpiu ir pagal pasirinktą žurnalą įrašų nerasta."); return; }

  const medKey = m => (db.batches[m.batch] || {}).med_key || key(m.name);
  const ownerLine = targetFarm
    ? `Laikytojas / ūkis: <b>${esc(targetFarm.holder)}</b>${targetFarm.holding ? ", valda: " + esc(targetFarm.holding) : ""}${targetFarm.herd_address ? ", adresas: " + esc(targetFarm.herd_address) : ""}<br>`
    : (jOwn === VET_OWNER ? `Sandėlis: <b>Mano (veterinaro) sandėlis</b><br>` : "");
  const grpText = groupTitle(activeGrp);
  const kindLine = kd ? ` &nbsp;|&nbsp; Tiksli rūšis: <b>${esc(kd)}</b>` : (grpText && activeGrp !== "all" ? ` &nbsp;|&nbsp; Žurnalas: <b>${esc(grpText)}</b>` : "");
  const docTitle = activeGrp === "narc"
    ? "Narkotinių vaistinių preparatų apskaitos žurnalas (1 priedas)"
    : (activeGrp === "biocides" ? "Biocidinių produktų apskaitos žurnalas" : "Veterinarinių vaistų užpajamavimo žurnalas");

  let html = `<div class="p-page">
    <h1>${docTitle}</h1>
    <div class="p-meta">${ownerLine}Laikotarpis: <b>${esc(periodLabel)}</b>${kindLine} &nbsp;|&nbsp; Įrašų skaičius: <b>${ms.length}</b></div>
    <table><thead><tr>
      <th>Gauta</th>
      ${!jOwn ? "<th>Sandėlis</th>" : ""}
      <th>Vaistas</th>
      <th>Rūšis</th>
      <th>Serija</th>
      <th>Pagaminta</th>
      <th>Galioja iki</th>
      <th class="num">Kiekis</th>
      <th class="num">Sunaudota per mėn.</th>
      <th class="num">Likutis mėn. pab.</th>
      <th>Tiekėjas</th>
      <th>Sąskaita</th>
      <th>Sąsk. data</th>
    </tr></thead><tbody>`;

  const uzMetrics = buildReceiptLedgerMetrics(db, ms, "month");
  for (const m of ms) {
    const ow = m.owner || VET_OWNER;
    const met = uzMetrics.get(m) || { showSummary: false, used: 0, balance: null };
    const usedCell = met.showSummary && met.used > 0 ? (fmtQ(met.used)+" "+esc(m.unit||"")) : "";
    const remCell = met.showSummary && met.balance !== null ? (fmtQ(met.balance)+" "+esc(m.unit||"")) : "–";
    html += `<tr>
      <td>${esc(m.received_at || "")}</td>
      ${!jOwn ? `<td>${esc(ownerLabel(ow,farms))}</td>` : ""}
      <td>${esc(m.name || "")}</td>
      <td>${esc(m.kind || "")}</td>
      <td>${esc(m.serial || "–")}</td>
      <td>${esc(m.manufacture_date || (db.batches[m.batch]||{}).manufacture_date || "–")}</td>
      <td>${esc(m.expiry || "–")}</td>
      <td class="num">${fmtQ(m.qty)} ${esc(m.unit || "")}</td>
      <td class="num">${usedCell}</td>
      <td class="num">${remCell}</td>
      <td>${esc(m.invoice.supplier || "")}</td>
      <td>${esc(m.invoice.number || "")}</td>
      <td>${esc(m.invoice.date || "")}</td>
    </tr>`;
  }
  html += `</tbody></table></div>`;

  $("print-sheet").innerHTML = html;
  window.print();
};

$("jfrom").value = todayStr().slice(0, 7);
$("jprint").onclick = () => {
  const pmsg = $("printmsg"); pmsg.textContent = "";
  const db = loadM(), aDb = loadA(), farms = aDb.farms;
  const jdOwn = $("jdowner").value;
  const m1 = $("jfrom").value, m2 = $("jto").value;
  let from = m1 || "0000-01", to = m2 || m1 || "9999-12";
  if (from > to) [from, to] = [to, from];
  const periodLabel = m1 ? (m2 && m2 !== m1 ? `${from} – ${to}` : from) : "Visas laikotarpis";

  const mode = $("jmode").value, selKey = $("jdrug").value;
  const medKey = m => (db.batches[m.batch] || {}).med_key || key(m.name);
  const jdMovs = db.movements.filter(m => !jdOwn || (m.owner||VET_OWNER) === jdOwn);
  const drugs = {};
  for (const m of jdMovs) {
    if(m.type !== "užpajamavimas") continue;
    const ow = m.owner||VET_OWNER;
    const dk = ow + "::" + medKey(m);
    if (!drugs[dk]) drugs[dk] = {owner:ow,med_key:medKey(m),name:m.name,kind:m.kind};
    else drugs[dk].kind=m.kind;
  }

  let keys = [];
  if (mode === "one") {
    keys = selKey ? [selKey] : [];
  } else {
    const targetGrp = mode === "tab" ? jdTab : mode;
    keys = Object.keys(drugs)
      .filter(k => matchGroup(drugs[k].kind, targetGrp))
      .sort((a, b) => drugs[a].name.localeCompare(drugs[b].name));
  }
  if (!keys.length) { msg(pmsg, "warn", "Nėra duomenų spausdinimui pagal pasirinktą grupę."); return; }

  let html = "";
  let pages = 0;
  for (const dk of keys) {
    const info = drugs[dk];
    if (!info) continue;
    const allDm = jdMovs.filter(m => m.type==="užpajamavimas" && ((m.owner||VET_OWNER)+"::"+medKey(m)) === dk).sort((a, b) => (a.received_at || "").localeCompare(b.received_at || "") || a.at.localeCompare(b.at));
    if (!allDm.length) continue;
    const unit = allDm[allDm.length - 1].unit || "";
    const kind = allDm[allDm.length - 1].kind || "";
    const beforeAll = jdMovs.filter(m => ((m.owner||VET_OWNER)+"::"+medKey(m)) === dk && (m.received_at || "").slice(0, 7) < from);
    const inPeriod = allDm.filter(m => { const ym = (m.received_at || "").slice(0, 7); return ym >= from && ym <= to; });
    const startLots = {};
    for(const bm of beforeAll){
      if(bm.batch) startLots[bm.batch] = 0;
    }
    for(const batchId of Object.keys(startLots)){
      startLots[batchId] = batchBalanceUpToMonth(db, batchId, prevMonthYm(from));
    }
    const hasStartLots = Object.values(startLots).some(q => q !== 0);
    if (!inPeriod.length && !hasStartLots) continue;

    pages++;
    const fObj = info.owner !== VET_OWNER ? farms[info.owner] : null;
    const ownerLine = fObj
      ? `Laikytojas / ūkis: <b>${esc(fObj.holder)}</b>${fObj.holding ? ", valda: " + esc(fObj.holding) : ""}${fObj.herd_address ? ", adresas: " + esc(fObj.herd_address) : ""}<br>`
      : `Sandėlis: <b>Mano (veterinaro) sandėlis</b><br>`;
    const docTitle = kind === "narkotinis"
      ? "Narkotinių vaistinių preparatų apskaitos žurnalas (1 priedas)"
      : (kind.includes("biocid") || kind.includes("rodenticid") || kind.includes("insekticid")
        ? "Biocidinių produktų apskaitos žurnalas"
        : "Veterinarinių vaistų apskaitos žurnalas");

    html += `<div class="p-page">
      <h1>${docTitle}</h1>
      <div class="p-meta">${ownerLine}Pavadinimas: <b>${esc(allDm[0].name)}</b> (${esc(kind)}) &nbsp;|&nbsp; Mato vienetas: <b>${esc(unit)}</b> &nbsp;|&nbsp; Laikotarpis: <b>${esc(periodLabel)}</b></div>
      <table><thead><tr>
        <th>1. Gavimo data</th>
        <th>2. Dokumentas (pavadinimas, numeris, data)</th>
        <th class="num">3. Gautas kiekis</th>
        <th>4. Tinkamumo naudoti laikas</th>
        <th>5. Serija</th>
        <th class="num">6. Sunaudotas kiekis per mėnesį</th>
        <th class="num">7. Likutis mėnesio pabaigoje</th>
      </tr></thead><tbody>`;
    for(const [batchId, startBal] of Object.entries(startLots)){
      if(startBal === 0) continue;
      const batch = db.batches[batchId] || {};
      html += `<tr><td>–</td><td>Likutis laikotarpio pradžioje (${esc(batch.serial || "serija nenurodyta")})</td><td class="num">–</td><td>${esc(batch.expiry || "–")}</td><td>${esc(batch.serial || "–")}</td><td class="num">–</td><td class="num">${fmtQ(startBal)} ${esc(unit)}</td></tr>`;
    }
    const periodMetrics = buildReceiptLedgerMetrics(db, inPeriod, "month");
    for (const m of inPeriod) {
      const met = periodMetrics.get(m) || { showSummary: false, used: 0, balance: null };
      const usedCell = met.showSummary && met.used > 0 ? (fmtQ(met.used)+" "+esc(unit)) : "";
      const remCell = met.showSummary && met.balance !== null ? (fmtQ(met.balance)+" "+esc(unit)) : "–";
      const doc = `Sąskaita ${m.invoice.number || "–"}${m.invoice.date ? ", " + m.invoice.date : ""}${m.invoice.supplier ? " (" + m.invoice.supplier + ")" : ""}`;
      html += `<tr><td>${esc(m.received_at || "")}</td><td>${esc(doc)}</td><td class="num">${fmtQ(m.qty)} ${esc(unit)}</td><td>${esc(m.expiry || "–")}</td><td>${esc(m.serial || "–")}</td><td class="num">${usedCell}</td><td class="num">${remCell}</td></tr>`;
    }
    const inPeriodBatchIds = new Set(inPeriod.map(m => m.batch));
    for(const batchId of Object.keys(startLots)){
      if(inPeriodBatchIds.has(batchId)) continue;
      const batch = db.batches[batchId] || {};
      const rem = batchBalanceUpToMonth(db, batchId, to);
      const uPeriod = usedBatchInPeriod(db, batchId, from, to);
      html += `<tr><td>–</td><td>Likutis laikotarpio pabaigoje (${esc(batch.serial || "serija nenurodyta")})</td><td class="num">–</td><td>${esc(batch.expiry || "–")}</td><td>${esc(batch.serial || "–")}</td><td class="num">${uPeriod > 0 ? (fmtQ(uPeriod) + " " + esc(unit)) : "0 " + esc(unit)}</td><td class="num">${fmtQ(rem)} ${esc(unit)}</td></tr>`;
    }
    html += `</tbody></table></div>`;
  }

  if (!pages) { msg(pmsg, "warn", "Pasirinktu laikotarpiu įrašų ir likučių nerasta."); return; }
  $("print-sheet").innerHTML = html;
  window.print();
};


