"use strict";
/* --- 4. likučiai ir žurnalas (su sunaudotu kiekiu iš gydymų) --- */
function usedInMonth(db, owner, medK, ym){
  let u = 0;
  for(const x of db.movements){
    if(x.type==="nurašymas" && (x.owner||VET_OWNER)===owner && ((db.batches[x.batch]||{}).med_key||key(x.name))===medK && (x.received_at||"").slice(0,7)===ym){
      u += Math.abs(x.qty);
    }
  }
  return Math.round(u*1000)/1000;
}
function balanceUpToMonth(db, owner, medK, ym){
  let s = 0;
  for(const x of db.movements){
    if((x.owner||VET_OWNER)===owner && ((db.batches[x.batch]||{}).med_key||key(x.name))===medK && (x.received_at||"").slice(0,7)<=ym){
      s += x.qty;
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
  return Math.round(u*1000)/1000;
}
function usedBatchInPeriod(db, batchId, fromYm, toYm){
  let u = 0;
  for(const x of db.movements){
    const ym = (x.received_at || "").slice(0,7);
    if(x.batch === batchId && x.type === "nurašymas" && ym >= fromYm && ym <= toYm){
      u += Math.abs(x.qty);
    }
  }
  return Math.round(u*1000)/1000;
}
function batchBalanceUpToMonth(db, batchId, ym){
  let s = 0;
  for(const x of db.movements){
    if(x.batch === batchId && (x.received_at || "").slice(0,7)<=ym){
      s += x.qty;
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

let medicineCardKey = "";
let medicineCardRules = [];
let medicineCardLeafletDraft = null;
let medicineCardPdfMetaDraft = null;
let medicineCardDirty = false;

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
  medicineCardRules.forEach((rule, index) => {
    const gk = [spKey(rule.species), key(rule.route)].join("|");
    let g = groupMap.get(gk);
    if(!g){
      g = { species: rule.species || "", route: rule.route || "", rules: [] };
      groupMap.set(gk, g);
      groups.push(g);
    }
    g.rules.push({ rule, index });
  });

  groups.forEach((g) => {
    const allRegistry = g.rules.every(x => x.rule.source === "registry");
    const cardWrap = el("div");
    cardWrap.style.cssText = "border:1px solid var(--bd,#cbd5e1);border-radius:7px;padding:7px 9px;margin:6px 0;background:#fff;";

    // Virsutine eilute: Gyvuno rusis + Naudojimo budas (kompaktiska su paieskos sarasu)
    const topRow = el("div");
    topRow.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:6px;align-items:end;margin-bottom:7px;padding-bottom:6px;border-bottom:1px solid #e2e8f0;";

    topRow.appendChild(mkSearchableField("Gyvūno rūšis", g.species, existingSpecies, allRegistry, v => {
      g.species = v;
      g.rules.forEach(x => { if(x.rule.source !== "registry") x.rule.species = v; });
    }));
    topRow.appendChild(mkSearchableField("Leidimo / naudojimo būdas", g.route, existingRoutes, allRegistry, v => {
      g.route = v;
      g.rules.forEach(x => { if(x.rule.source !== "registry") x.rule.route = v; });
    }));

    if(!allRegistry){
      const delWrap = el("div"); delWrap.style.textAlign = "right";
      const remove = el("button", "Pašalinti", "danger");
      remove.type = "button"; remove.style.cssText = "padding:4px 8px;font-size:.82rem;";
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

    // Po rusimi ir budu: atskiri kompaktiski stulpeliai Skerdienai/mesai ir Pienui
    const meatEntry = g.rules.find(x => isMeatProduction(x.rule.production));
    const milkEntry = g.rules.find(x => isMilkProduction(x.rule.production));
    const otherEntries = g.rules.filter(x => x !== meatEntry && x !== milkEntry);

    const prodGrid = el("div");
    prodGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:7px;";

    const buildProdCol = (title, defaultProd, entry) => {
      const col = el("div");
      col.style.cssText = "background:var(--card-alt,#f8fafc);border:1px solid #e2e8f0;border-radius:6px;padding:6px 8px;";
      const h = el("div");
      const b = el("b", title);
      b.style.fontSize = ".84rem";
      h.appendChild(b);
      col.appendChild(h);

      const rule = entry ? entry.rule : null;
      const isReg = rule?.source === "registry";
      const row = el("div");
      row.style.cssText = "display:grid;grid-template-columns:1fr auto;gap:5px;margin-top:4px;align-items:end;";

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

      const durLbl = el("label"); durLbl.style.margin = "0";
      durLbl.appendChild(el("span", "Išlauka (tuščia = nežinoma; 0 = nulinė)"));
      const durInp = el("input");
      durInp.type = "number"; durInp.min = "0"; durInp.step = "0.01";
      durInp.placeholder = "nežinoma";
      durInp.value = activeRule && activeRule.duration !== null && activeRule.duration !== undefined ? activeRule.duration : "";
      durInp.disabled = isReg;
      durInp.oninput = () => {
        const r = ensureRule();
        r.duration = durInp.value;
        medicineCardDirty = true;
      };
      durLbl.appendChild(durInp);
      row.appendChild(durLbl);

      const unitLbl = el("label"); unitLbl.style.margin = "0";
      unitLbl.appendChild(el("span", "Vnt."));
      const unitSel = el("select"); unitSel.disabled = isReg;
      [["days","paros"],["hours","val."]].forEach(([v,lbl]) => {
        const o = el("option", lbl); o.value = v; unitSel.appendChild(o);
      });
      unitSel.value = activeRule?.unit === "hours" ? "hours" : "days";
      unitSel.onchange = () => {
        const r = ensureRule();
        r.unit = unitSel.value;
        medicineCardDirty = true;
      };
      unitLbl.appendChild(unitSel);
      row.appendChild(unitLbl);
      col.appendChild(row);

      if(activeRule?.registryNote || isReg){
        const note = el("div", (isReg ? "Registro reikšmė" : "") + (activeRule?.registryNote ? (isReg ? " • " : "") + activeRule.registryNote : ""), "mut");
        note.style.cssText = "font-size:.8rem;margin-top:4px;";
        col.appendChild(note);
      }
      return col;
    };

    prodGrid.appendChild(buildProdCol("Skerdiena / mėsa ir subproduktai", "Mėsa", meatEntry));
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
        pInp.oninput = () => { rule.production = pInp.value; medicineCardDirty = true; };
        pLbl.appendChild(pInp); rRow.appendChild(pLbl);

        const dLbl = el("label"); dLbl.appendChild(el("span", "Išlauka"));
        const dInp = el("input"); dInp.type = "number"; dInp.value = rule.duration ?? ""; dInp.disabled = isReg;
        dInp.oninput = () => { rule.duration = dInp.value; medicineCardDirty = true; };
        dLbl.appendChild(dInp); rRow.appendChild(dLbl);

        const uLbl = el("label"); uLbl.appendChild(el("span", "Vienetas"));
        const uSel = el("select"); uSel.disabled = isReg;
        [["days","paros"],["hours","val."]].forEach(([v,lbl]) => { const o = el("option", lbl); o.value = v; uSel.appendChild(o); });
        uSel.value = rule.unit === "hours" ? "hours" : "days";
        uSel.onchange = () => { rule.unit = uSel.value; medicineCardDirty = true; };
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
  medicineCardDirty=false;
  $("med-card-name").textContent=`${card.name}${card.kind?" — "+card.kind:""}`;
  $("med-card-msg").textContent="";
  renderMedicineCardRules();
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

window.stageCatalogLeafletData = function(leafletData){
  if(!leafletData || typeof leafletData !== "object") return;
  medicineCardLeafletDraft = JSON.parse(JSON.stringify(leafletData));
  medicineCardDirty = true;
};

window.stageCatalogPdfMeta = function(pdfMeta){
  if(!pdfMeta || typeof pdfMeta !== "object" || !pdfMeta.hash) return;
  medicineCardPdfMetaDraft = {
    hash: String(pdfMeta.hash),
    name: String(pdfMeta.name || "lapelis.pdf"),
    size: Number(pdfMeta.size || 0),
    storedAt: String(pdfMeta.storedAt || new Date().toISOString())
  };
  medicineCardDirty = true;
};

window.applyCatalogWithdrawalDraft = function(draftRules, sourceTitle = "oficialios ES bazės"){
  if(!Array.isArray(draftRules) || !draftRules.length) return;
  const spKey = v => typeof normalizeWithdrawalSpecies === "function" ? normalizeWithdrawalSpecies(v) : key(v);
  const fmtVal = (dur, unit) => {
    const s = dur === null || dur === undefined ? "" : String(dur).trim();
    if(s === "") return "nežinoma";
    return s + (unit === "hours" ? " val." : " par.");
  };
  let added = 0, updated = 0;
  const diffs = [];
  for(const d of draftRules){
    const sig = [spKey(d.species), key(d.route), key(d.production)].join("|");
    const existing = medicineCardRules.find(r => [spKey(r.species), key(r.route), key(r.production)].join("|") === sig);
    const nextDur = d.duration === null || d.duration === undefined ? "" : String(d.duration).trim();
    const nextUnit = d.unit === "hours" ? "hours" : "days";
    if(existing){
      const curDur = existing.duration === null || existing.duration === undefined ? "" : String(existing.duration).trim();
      const curUnit = existing.unit === "hours" ? "hours" : "days";
      if(existing.source !== "registry" && curDur === "" && nextDur !== ""){
        existing.duration = nextDur;
        existing.unit = nextUnit;
        existing.sourceReference = d.sourceReference || existing.sourceReference || "";
        existing.registryNote = d.registryNote || existing.registryNote || "";
        updated++;
      } else if(curDur !== "" && (curDur !== nextDur || (nextDur !== "" && curUnit !== nextUnit))){
        diffs.push(`${existing.species || d.species} (${existing.route || d.route}, ${existing.production || d.production}): sena ${fmtVal(curDur, curUnit)} → nauja ${fmtVal(nextDur, nextUnit)}`);
      }
      continue;
    }
    medicineCardRules.push({
      id: uid(),
      species: d.species || "",
      route: d.route || "",
      production: d.production || "",
      duration: nextDur,
      unit: nextUnit,
      source: "manual",
      sourceReference: d.sourceReference || "",
      registryNote: d.registryNote || ""
    });
    added++;
  }
  const box = $("med-card-msg");
  box.textContent = "";
  if(added > 0 || updated > 0){
    medicineCardDirty = true;
    renderMedicineCardRules();
    const parts = [];
    if(added > 0) parts.push(`pridėta eilučių: ${added}`);
    if(updated > 0) parts.push(`užpildyta tuščių trukmių: ${updated}`);
    msg(box, "ok", `Iš ${sourceTitle} į lentelę ${parts.join(", ")}. Peržiūrėk skaičius ir paspausk „Išsaugoti preparato kortelę“.`);
  }
  if(diffs.length){
    msg(box, "warn", `Dėmesio – naujame apraše rasti kitokie išlaukų skaičiai (seni neperrašyti, patikrink ir jei reikia pakeisk ranka): ${diffs.join("; ")}.`);
  } else if(added === 0 && updated === 0){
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
  renderMedicineCardRules();
};
$("med-card-save").onclick=()=>{
  const box=$("med-card-msg"); box.textContent="";
  const db=loadM(), card=db.catalog[medicineCardKey];
  if(!card){msg(box,"err","Pasirink galiojančią preparato kortelę.");return;}
  if(card.preparationDescription?.record&&!card.preparationDescription.record.openData){msg(box,"warn","Oficialios išlaukos keičiamos tik atnaujinant registro įrašą.");return;}
  const prepared=[];
  for(let i=0;i<medicineCardRules.length;i++){
    const rule=medicineCardRules[i];
    const species=norm(rule.species),route=norm(rule.route),production=norm(rule.production);
    const durationText=rule.duration===null||rule.duration===undefined?"":String(rule.duration).trim();
    if(!species||!route||!production){msg(box,"err",`${i+1} išlaukoje nurodyk gyvūno rūšį, naudojimo būdą ir produkciją.`);return;}
    if(durationText!==""&&(!Number.isFinite(Number(durationText))||Number(durationText)<0)){msg(box,"err",`${i+1} išlaukoje trukmė turi būti 0 arba didesnis skaičius; jei nežinoma, palik tuščią.`);return;}
    const unit=rule.unit==="hours"?"hours":"days";
    if(rule.source==="registry"){
      prepared.push({...rule,species,route,production});
      continue;
    }
    const signature=[species,route,production].map(key).join("|");
    if(prepared.some(item=>[item.species,item.route,item.production].map(key).join("|")===signature)){
      msg(box,"err",`${i+1} išlauka dubliuoja tą pačią rūšies, naudojimo būdo ir produkcijos kombinaciją.`);return;
    }
    prepared.push({...rule,species,route,production,duration:durationText===""?null:Number(durationText),unit,source:"manual"});
  }
  card.withdrawalRules=prepared;
  if(medicineCardLeafletDraft){
    card.leafletData={...medicineCardLeafletDraft,savedAt:new Date().toISOString()};
  }
  if(medicineCardPdfMetaDraft){
    card.leafletPdf={...medicineCardPdfMetaDraft};
  }
  card.updated_at=new Date().toISOString();
  try{persist(STORE_M,db);}
  catch(e){msg(box,"err","Nepavyko išsaugoti preparato kortelės: "+e.message);return;}
  medicineCardRules=JSON.parse(JSON.stringify(prepared));
  medicineCardLeafletDraft=null;
  medicineCardPdfMetaDraft=null;
  medicineCardDirty=false;
  msg(box,"ok","Preparato kortelė išsaugota. Ankstesni gydymo įrašai nepakeisti.");
  renderM();
};

function renderM(){
  const db=loadM(), farms=loadA().farms;
  renderMedicineCards(db);
  const q=norm($("sq").value).toLowerCase(), kd=$("skind").value, zero=$("szero").checked, today=todayStr();
  const sOwn=$("sowner").value, jOwn=$("jowner").value, jdOwn=$("jdowner").value;
  const soon=(()=>{const d=new Date();d.setDate(d.getDate()+90);return d.toISOString().slice(0,10);})();

  const allBatches = Object.values(db.batches).filter(b => !sOwn || (b.owner||VET_OWNER) === sOwn);
  renderPills("stabs", sTab, allBatches.filter(b=>zero||b.qty_left>0), id=>{ sTab=id; renderM(); });

  let bs=allBatches.filter(b=>(zero||b.qty_left>0)&&matchGroup(b.kind,sTab)&&(!kd||b.kind===kd)&&(!q||(b.name+" "+b.serial).toLowerCase().includes(q)));
  bs.sort((a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999")||a.name.localeCompare(b.name));
  $("stockcount").textContent=allBatches.length?`(${bs.length} partijų)`:"";
  $("stockempty").classList.toggle("hidden",bs.length>0); $("stock").classList.toggle("hidden",!bs.length);
  tableOf($("stock"),["Sandėlis","Vaistas","Rūšis","Serija","Pagaminimo data","Galioja iki","Fizinis likutis","Rezervuota","Laisva naudoti","Vnt.","Pakuotė"],
    bs.map(b=>({cells:[ownerLabel(b.owner,farms),b.name,b.kind,b.serial||"–",b.manufacture_date||"–",b.expiry||"be galiojimo",typeof fmtStockWithPacks==="function"?fmtStockWithPacks(b.qty_left,b.unit,b.pack_size,b.pack_unit):fmtQ(b.qty_left),fmtQ(pendingNarcQty(b.id)),fmtQ(availableQty(b)),b.unit,(b.pack_size?b.pack_size+" "+b.pack_unit:"")],exp:b.expiry})),
    r=>({cls:r.exp&&r.exp<today?"bad":(r.exp&&r.exp<soon?"warn":"")}));

  if($("m-convert-units-btn") && !$("m-convert-units-btn")._wired){
    $("m-convert-units-btn")._wired=true;
    $("m-convert-units-btn").onclick=()=>{
      const mDb=loadM();
      const candidates=Object.values(mDb.batches).filter(b=>{
        const ps=Number(b.pack_size);
        return typeof isPieceUnit==="function" && isPieceUnit(b.unit) && Number.isFinite(ps) && ps>0 && isMeasureUnit(b.pack_unit) && pendingNarcQty(b.id)===0;
      });
      if(!candidates.length){
        alert("Nerasta nė vienos partijos su „vnt“ (be nepatvirtintų narkotinių nurašimų), kuriai būtų žinomas pakuotės dydis ml arba g.");
        return;
      }
      const lines=candidates.slice(0,20).map(b=>`• ${b.name} [ser. ${b.serial||"–"}]: ${fmtQ(b.qty_left)} ${b.unit} → ${fmtQ(Number((b.qty_left*Number(b.pack_size)).toFixed(3)))} ${String(b.pack_unit).toLowerCase()}`);
      if(candidates.length>20) lines.push(`... ir dar ${candidates.length-20} partijų.`);
      if(!confirm(`Paversti ${candidates.length} partijų likučius iš vienetų į ml / g?\n\n${lines.join("\n")}`)) return;
      for(const b of candidates){
        const ps=Number(b.pack_size);
        b.qty_received=Number((Number(b.qty_received||0)*ps).toFixed(3));
        b.qty_left=Number((Number(b.qty_left||0)*ps).toFixed(3));
        b.unit=String(b.pack_unit).toLowerCase();
      }
      saveM(mDb);
      renderM();
      if(typeof renderTreatMedRows==="function") renderTreatMedRows();
      alert(`Konvertuota partijų: ${candidates.length}. Likučiai dabar rodomi ml / g su pilnų ir praimtų buteliukų išskaidymu.`);
    };
  }

  // Atverti tą patį bendrą preparato aprašą iš konkrečios partijos.
  Array.from($("stock").querySelectorAll("tbody tr")).forEach((row,index)=>{
    const batch=bs[index], medKey=batch?.med_key||key(batch?.name||"");
    if(!prepEligible(db,medKey))return;
    const button=el("button","Aprašas","sec"); button.type="button";
    button.style.marginLeft="6px"; button.style.padding="3px 8px";
    button.onclick=()=>{
      if(medicineCardDirty&&medKey!==medicineCardKey&&!confirm("Atmesti neišsaugotus išlaukų pakeitimus?"))return;
      if(medKey!==medicineCardKey){medicineCardKey=medKey;medicineCardDirty=false;renderMedicineCards();}
      $("prep-details").open=true;
      $("medicine-card-section").scrollIntoView({block:"start"});
    };
    row.cells[1].appendChild(button);
  });

  const jMovs = db.movements.filter(m => m.type==="užpajamavimas" && (!jOwn || (m.owner||VET_OWNER) === jOwn));
  renderPills("jtabs", jTab, jMovs, id=>{ jTab=id; renderM(); });
  const ms=jMovs.filter(m=>matchGroup(m.kind,jTab)).slice().sort((a,b)=>(b.received_at||"").localeCompare(a.received_at||"")||b.at.localeCompare(a.at));
  $("jcount").textContent=jMovs.length?`(${ms.length})`:""; $("jempty").classList.toggle("hidden",ms.length>0); $("journal").classList.toggle("hidden",!ms.length);
  const medKey=m=>(db.batches[m.batch]||{}).med_key||key(m.name);
  tableOf($("journal"),["Gauta","Sandėlis","Vaistas","Rūšis","Serija","Pagaminimo data","Galioja iki","Kiekis","Sunaudota per mėnesį","Likutis mėnesio pabaigoje","Tiekėjas","Sąskaita","Sąsk. data"],
    ms.map(m=>{
      const ow = m.owner||VET_OWNER;
      const mo = (m.received_at||"").slice(0,7);
      const u = usedBatchInMonth(db, m.batch, mo);
      const rem = batchBalanceUpToMonth(db, m.batch, mo);
      const batch=db.batches[m.batch]||{};
      return {cells:[m.received_at||"",ownerLabel(ow,farms),m.name,m.kind,m.serial||"–",m.manufacture_date||batch.manufacture_date||"–",m.expiry||"be galiojimo",fmtQ(m.qty)+" "+m.unit, u>0?(fmtQ(u)+" "+m.unit):"", fmtQ(rem)+" "+m.unit,m.invoice.supplier||"",m.invoice.number||"",m.invoice.date||""]};
    }));

  /* žurnalas pagal vaistą (2 priedo forma) */
  const jdInMovs = db.movements.filter(m => m.type==="užpajamavimas" && (!jdOwn || (m.owner||VET_OWNER) === jdOwn));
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
  tableOf($("jdtable"),["Gavimo data","Dokumentas (pavadinimas, numeris, data)","Gautas kiekis","Tinkamumo naudoti laikas","Serija","Sunaudotas kiekis per mėnesį","Likutis mėnesio pabaigoje"],
    dm.map(m=>{
      let periodFrom = $("jfrom").value || "0000-01";
      let periodTo = $("jto").value || periodFrom;
      if(periodFrom > periodTo){ [periodFrom, periodTo] = [periodTo, periodFrom]; }
      const u = usedBatchInPeriod(db, m.batch, periodFrom, periodTo);
      const rem = batchBalanceUpToMonth(db, m.batch, periodTo);
      return {cells:[m.received_at||"","Sąskaita "+(m.invoice.number||"–")+(m.invoice.date?", "+m.invoice.date:"")+(m.invoice.supplier?" ("+m.invoice.supplier+")":""),fmtQ(m.qty)+" "+m.unit,m.expiry||"be galiojimo",m.serial||"–", u>0?(fmtQ(u)+" "+m.unit):"", fmtQ(rem)+" "+m.unit]};
    }));
}
["sq","skind","szero","jdrug","sowner","jowner","jdowner"].forEach(i=>{ $(i).oninput = renderM; $(i).onchange = renderM; });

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
      rows.push({date,at:m.at||"",cells:[date,doc,fmtQ(m.qty)+" "+(m.unit||""),m.manufacture_date||batch.manufacture_date||"–",m.expiry||batch.expiry||"–",m.serial||batch.serial||"–","","","","","",""]});
    }else if(m.type==="nurašymas"){
      const treatmentInfo=m.seq_no?`Panaudota pagal gydymo įrašą Nr. ${m.seq_no}${m.animal_num?" (gyvulys "+m.animal_num+")":""}`:"";
      const user=m.bio_user||m.vet||localStorage.getItem(VETSTORE)||"";
      rows.push({date,at:m.at||"",needsContext:!m.bio_purpose,cells:["","","","","","",date,m.bio_purpose||treatmentInfo,m.bio_scope||"",fmtQ(Math.abs(num(m.qty)))+" "+(m.unit||""),fmtQ(balance)+" "+(m.unit||""),user+(user?" / ":"")+"________________"]});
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
}
$("bio-date").value=todayStr();
$("bio-user").value=localStorage.getItem(VETSTORE)||"";
$("bio-owner").onchange=()=>{ $("bio-ok").checked=false; renderBio(); };
$("bio-log-owner").onchange=renderBio;
["bio-batch","bio-date","bio-purpose","bio-scope","bio-qty","bio-user"].forEach(id=>{
  $(id).oninput=()=>{ $("bio-ok").checked=false; updateBioSave(); };
  $(id).onchange=()=>{ $("bio-ok").checked=false; updateBioSave(); };
});
$("bio-ok").onchange=updateBioSave;
["bio-log-product","bio-from","bio-to"].forEach(id=>{ $(id).onchange=renderBio; });
$("bio-save").onclick=()=>{
  const box=$("bio-msg"); box.textContent="";
  const db=loadM(), b=db.batches[$("bio-batch").value], q=num($("bio-qty").value);
  if(!b||!isBiocideKind(b.kind)){msg(box,"err","Pasirink biocido partiją.");return;}
  if(!$("bio-ok").checked||!(q>0)||q>availableQty(b)||!$("bio-date").value||!norm($("bio-purpose").value)||!norm($("bio-user").value)){
    msg(box,"err","Patikrink datą, paskirtį, asmenį ir kiekį; kiekis negali viršyti partijos likučio.");return;
  }
  b.qty_left=Math.round((b.qty_left-q)*1000)/1000;
  db.movements.push({
    id:uid(),at:new Date().toISOString(),type:"nurašymas",owner:b.owner||VET_OWNER,
    received_at:$("bio-date").value,batch:b.id,name:b.name,kind:b.kind,serial:b.serial||"",
    manufacture_date:b.manufacture_date||"",expiry:b.expiry||"",qty:-q,unit:b.unit||"",
    bio_purpose:norm($("bio-purpose").value),bio_scope:norm($("bio-scope").value),
    bio_user:norm($("bio-user").value),source:"biocidų panaudojimo žurnalas"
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

  for (const m of ms) {
    const ow = m.owner || VET_OWNER;
    const mo = (m.received_at||"").slice(0,7);
    const u = usedBatchInMonth(db, m.batch, mo);
    const rem = batchBalanceUpToMonth(db, m.batch, mo);
    html += `<tr>
      <td>${esc(m.received_at || "")}</td>
      ${!jOwn ? `<td>${esc(ownerLabel(ow,farms))}</td>` : ""}
      <td>${esc(m.name || "")}</td>
      <td>${esc(m.kind || "")}</td>
      <td>${esc(m.serial || "–")}</td>
      <td>${esc(m.manufacture_date || (db.batches[m.batch]||{}).manufacture_date || "–")}</td>
      <td>${esc(m.expiry || "–")}</td>
      <td class="num">${fmtQ(m.qty)} ${esc(m.unit || "")}</td>
      <td class="num">${u>0 ? (fmtQ(u)+" "+esc(m.unit||"")) : ""}</td>
      <td class="num">${fmtQ(rem)} ${esc(m.unit || "")}</td>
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
    for (const m of inPeriod) {
      const mo = (m.received_at||"").slice(0,7);
      const u = usedBatchInMonth(db, m.batch, mo);
      const rem = batchBalanceUpToMonth(db, m.batch, mo);
      const doc = `Sąskaita ${m.invoice.number || "–"}${m.invoice.date ? ", " + m.invoice.date : ""}${m.invoice.supplier ? " (" + m.invoice.supplier + ")" : ""}`;
      html += `<tr><td>${esc(m.received_at || "")}</td><td>${esc(doc)}</td><td class="num">${fmtQ(m.qty)} ${esc(unit)}</td><td>${esc(m.expiry || "–")}</td><td>${esc(m.serial || "–")}</td><td class="num">${u>0 ? (fmtQ(u)+" "+esc(unit)) : ""}</td><td class="num">${fmtQ(rem)} ${esc(unit)}</td></tr>`;
    }
    const inPeriodBatchIds = new Set(inPeriod.map(m => m.batch));
    for(const batchId of Object.keys(startLots)){
      if(inPeriodBatchIds.has(batchId)) continue;
      const batch = db.batches[batchId] || {};
      const rem = batchBalanceUpToMonth(db, batchId, to);
      html += `<tr><td>–</td><td>Likutis laikotarpio pabaigoje (${esc(batch.serial || "serija nenurodyta")})</td><td class="num">–</td><td>${esc(batch.expiry || "–")}</td><td>${esc(batch.serial || "–")}</td><td class="num">${fmtQ(usedBatchInMonth(db, batchId, to))} ${esc(unit)}</td><td class="num">${fmtQ(rem)} ${esc(unit)}</td></tr>`;
    }
    html += `</tbody></table></div>`;
  }

  if (!pages) { msg(pmsg, "warn", "Pasirinktu laikotarpiu įrašų ir likučių nerasta."); return; }
  $("print-sheet").innerHTML = html;
  window.print();
};

