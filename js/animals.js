"use strict";
/* =====================================================================
   GYVULIAI (Word ataskaita)
   ===================================================================== */
function loadJSZip(){
  if(window.JSZip) return Promise.resolve(window.JSZip);
  return new Promise((res,rej)=>{
    const s=document.createElement("script");
    s.src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    s.onload=()=>window.JSZip?res(window.JSZip):rej(new Error("Nepavyko užkrauti Word skaitytuvo."));
    s.onerror=()=>rej(new Error("Nepavyko pasiekti Word skaitytuvo (patikrink interneto ryšį)."));
    document.head.appendChild(s);
  });
}
const COLS = {"eil nr":"row_no","rūšis":"species","numeris":"number","vardas":"name","lytis":"sex","veislė":"breed","gimimo data":"birth_date","amžius":"age_months_in_report","paso serija numeris":"passport"};
const HEAD_LABELS = ["laikytojas","valda","banda","asmens/įmonės kodas","tipas","rūšis","laikytojo adresas","įregistravimo data išregistravimo data","bandos adresas"];
function cellText(tc){ const out=[]; for(const p of tc.getElementsByTagNameNS(W,"p")) out.push([...p.getElementsByTagNameNS(W,"t")].map(t=>t.textContent).join("")); return norm(out.join(" ")); }
function rowsOf(tbl){ return [...tbl.childNodes].filter(n=>n.localName==="tr").map(tr=>[...tr.childNodes].filter(n=>n.localName==="tc").map(cellText)); }
async function parseDocx(file){
  const Zip = await loadJSZip();
  const zip = await Zip.loadAsync(await file.arrayBuffer());
  const f = zip.file("word/document.xml"); if(!f) throw new Error("Tai nepanašu į Word (.docx) failą.");
  const doc = new DOMParser().parseFromString(await f.async("string"),"application/xml");
  const tables = [...doc.getElementsByTagNameNS(W,"tbl")].map(rowsOf);
  let animalsT=null, hdrIdx=-1;
  for(const t of tables){ const i=t.findIndex(r=>{const k=r.map(key);return k.includes("numeris")&&k.includes("gimimo data");}); if(i>=0){animalsT=t;hdrIdx=i;break;} }
  if(!animalsT) throw new Error("Faile neradau gyvulių lentelės (su stulpeliais „Numeris“ ir „Gimimo data“).");
  const headers=animalsT[hdrIdx].map(key);
  const fields=headers.map((h,i)=>COLS[h]||("extra:"+(animalsT[hdrIdx][i]||("stulpelis "+(i+1)))));
  const animals=[];
  for(const r of animalsT.slice(hdrIdx+1)){
    if(!/^\d+$/.test(r[0]||"")) continue;
    const a={extra:{}};
    fields.forEach((f,i)=>{const v=norm(r[i]); if(f.startsWith("extra:")){if(v)a.extra[f.slice(6)]=v;} else a[f]=v;});
    animals.push(a);
  }
  const header={}; let reportDate="";
  for(const t of tables){
    for(const r of t) for(let i=0;i<r.length-1;i++){const k=key(r[i]); if(HEAD_LABELS.includes(k)&&!(k in header)) header[k]=r[i+1];}
    if(t.length===1&&t[0].length===1&&/^\d{4}-\d{2}-\d{2}$/.test(t[0][0])) reportDate=t[0][0];
  }
  return {animals,header,reportDate};
}
function ageMonths(birth){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(birth||""); if(!m) return "";
  const b=new Date(+m[1],+m[2]-1,+m[3]), n=new Date();
  const diffDays=(n.getTime()-b.getTime())/86400000;
  if(!Number.isFinite(diffDays) || diffDays<0) return "";
  const mo=Math.round((diffDays/30.4375)*10)/10;
  return String(mo);
}
const SHOW=[["number","Numeris"],["holder","Ūkis / Laikytojas"],["species","Rūšis"],["name","Vardas"],["sex","Lytis"],["breed","Veislė"],["birth_date","Gimimo data"],["_age","Amžius (mėn.)"],["passport","Paso serija ir Nr."]];

function splitAnimalNumbers(raw){
  return String(raw || "")
    .split(/[,;\n]+/)
    .map(s => norm(s).toUpperCase())
    .filter(Boolean);
}

function isTreatmentOutcomeOpen(t){
  const o = norm(t?.outcome || "").toLowerCase();
  if(/^gydymas\s+t[ęe]siam/.test(o)) return false;
  return !o || /^gydom/.test(o);
}

function getTreatmentOutcomeForAnimal(t, animalNum){
  if(!t) return "";
  const key = norm(animalNum).toUpperCase();
  if(key && t.animalOutcomes && typeof t.animalOutcomes === "object" && norm(t.animalOutcomes[key])){
    return norm(t.animalOutcomes[key]);
  }
  const nums = splitAnimalNumbers(t.animal_num);
  if(nums.length > 1 && t.animalOutcomes && typeof t.animalOutcomes === "object"){
    // Jei bendrame įraše yra tik dalinių baigčių (pvz., viena karvė išvežta, kitos dar atviros)
    if(/^gydom/i.test(norm(t.outcome || ""))) return "";
  }
  return norm(t.outcome || "");
}

function isTreatmentOutcomeOpenForAnimal(t, animalNum){
  const o = getTreatmentOutcomeForAnimal(t, animalNum).toLowerCase();
  if(/^gydymas\s+t[ęe]siam/.test(o)) return false;
  return !o || /^gydom/.test(o);
}

function summarizeGroupOutcomes(t){
  const nums = splitAnimalNumbers(t?.animal_num);
  const map = t?.animalOutcomes;
  if(nums.length <= 1 || !map || typeof map !== "object") return norm(t?.outcome || "");
  const entries = nums.map(n => [n, norm(map[n] || "")]);
  const closed = entries.filter(([, o]) => o && !/^gydom/i.test(o));
  const open = entries.filter(([, o]) => !o || /^gydom/i.test(o));
  if(!closed.length) return norm(t?.outcome || "");
  if(open.length){
    return `Gydoma (${closed.map(([n, o]) => `${n}: ${o}`).join("; ")})`;
  }
  const counts = {};
  for(const [, o] of closed) counts[o] = (counts[o] || 0) + 1;
  const unique = Object.keys(counts);
  if(unique.length === 1) return unique[0];
  unique.sort((a, b) => counts[b] - counts[a]);
  const major = unique[0];
  const rest = closed.filter(([, o]) => o !== major);
  return `${major} (${rest.map(([n, o]) => `${n}: ${o}`).join("; ")})`;
}

function treatmentsForAnimal(treatments, animal){
  if(!Array.isArray(treatments) || !animal?.number) return [];
  const targetNum = norm(animal.number).toUpperCase();
  const targetFarm = norm(animal.farm_id || "");
  return treatments
    .filter(t => {
      if(!t) return false;
      if(targetFarm && t.farm_id && t.farm_id !== targetFarm) return false;
      return splitAnimalNumbers(t.animal_num).includes(targetNum);
    })
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (Number(b.seq_no || 0) - Number(a.seq_no || 0)));
}

function isTreatmentWithdrawalFinished(t, nowMs = Date.now()){
  if(!t) return false;
  if(/^at[šs]aukt/i.test(String(t.outcome || "").trim())) return true;
  const allMeds = Array.isArray(t.meds) ? t.meds : [];
  const meds = allMeds.filter(m => !(m && m.narcoticStatus === "cancelled" && m.narcoticActualUse !== "used"));
  if(allMeds.length > 0 && !meds.length) return true;
  if(!meds.length){
    const dMs = Date.parse((t.date || "") + "T23:59:59");
    return Number.isFinite(dMs) && dMs <= nowMs;
  }
  for(const m of meds){
    if(m.withdrawalStatus === "unknown") return false;
    const lastIso = m.plannedLastDoseAt || m.firstDoseAt || (t.date ? t.date + "T12:00:00" : "");
    const lastMs = Date.parse(lastIso);
    if(Number.isFinite(lastMs) && lastMs > nowMs) return false;
    const rules = Array.isArray(m.withdrawalRulesSnapshot) ? m.withdrawalRulesSnapshot : [];
    for(const r of rules){
      if(typeof withdrawalEndAt === "function"){
        const endIso = withdrawalEndAt(lastIso, r);
        if(endIso){
          const endMs = Date.parse(endIso);
          if(Number.isFinite(endMs) && endMs > nowMs) return false;
        }
      } else if(r && r.duration !== null && r.duration !== undefined && String(r.duration).trim() !== ""){
        const dur = Number(r.duration);
        if(Number.isFinite(dur) && dur > 0 && Number.isFinite(lastMs)){
          const addMs = (r.unit === "hours" ? dur : dur * 24) * 3600000;
          if(lastMs + addMs > nowMs) return false;
        }
      }
    }
  }
  return true;
}

function evaluateFarmTreatmentOutcomesAfterImport(farmId, importedNumbers, treatments, nowMs = Date.now()){
  const present = new Set([...(importedNumbers || [])].map(n => norm(n).toUpperCase()).filter(Boolean));
  const readyRecovered = [];
  const missingBlocked = [];
  const stillActive = [];
  for(const t of (Array.isArray(treatments) ? treatments : [])){
    if(!t || (farmId && t.farm_id !== farmId)) continue;
    const nums = splitAnimalNumbers(t.animal_num);
    if(!nums.length) continue;
    const openNums = nums.filter(n => isTreatmentOutcomeOpenForAnimal(t, n));
    if(!openNums.length) continue;
    const missingNums = openNums.filter(n => !present.has(n));
    const presentOpenNums = openNums.filter(n => present.has(n));
    if(missingNums.length){
      missingBlocked.push({ treatment: t, missingNums });
    }
    if(presentOpenNums.length){
      if(isTreatmentWithdrawalFinished(t, nowMs)){
        readyRecovered.push({ treatment: t, presentOpenNums });
      } else {
        stillActive.push({ treatment: t, presentOpenNums });
      }
    }
  }
  return { readyRecovered, missingBlocked, stillActive };
}

function setTreatmentOutcomeById(treatmentId, newOutcome){
  if(!treatmentId) return false;
  const tDb = loadT();
  const tr = (tDb.treatments || []).find(x => x && x.id === treatmentId);
  if(!tr) return false;
  const val = norm(newOutcome);
  const nowIso = new Date().toISOString();
  const nums = splitAnimalNumbers(tr.animal_num);
  if(nums.length > 1 && tr.animalOutcomes && typeof tr.animalOutcomes === "object"){
    for(const n of nums){
      if(isTreatmentOutcomeOpenForAnimal(tr, n)) tr.animalOutcomes[n] = val;
    }
    tr.outcome = summarizeGroupOutcomes(tr);
  } else {
    tr.outcome = val;
  }
  tr.outcome_date = (tr.outcome && !/^gydom/i.test(tr.outcome)) ? nowIso.slice(0, 10) : null;
  tr.outcome_updated_at = nowIso;
  persist(STORE_T, tDb);
  if(typeof renderT === "function") renderT();
  renderA();
  if(activeAnimalCardKey) renderAnimalCard(activeAnimalCardKey);
  return true;
}

function setTreatmentAnimalOutcome(treatmentId, animalNums, newOutcome){
  if(!treatmentId) return false;
  const tDb = loadT();
  const tr = (tDb.treatments || []).find(x => x && x.id === treatmentId);
  if(!tr) return false;
  const allNums = splitAnimalNumbers(tr.animal_num);
  const targetNums = (Array.isArray(animalNums) ? animalNums : [animalNums])
    .map(n => norm(n).toUpperCase())
    .filter(Boolean);
  const val = norm(newOutcome);
  const nowIso = new Date().toISOString();
  if(allNums.length > 1 && targetNums.length){
    if(!tr.animalOutcomes || typeof tr.animalOutcomes !== "object") tr.animalOutcomes = {};
    for(const n of targetNums) tr.animalOutcomes[n] = val;
    tr.outcome = summarizeGroupOutcomes(tr);
  } else {
    tr.outcome = val;
  }
  tr.outcome_date = (tr.outcome && !/^gydom/i.test(tr.outcome)) ? nowIso.slice(0, 10) : null;
  tr.outcome_updated_at = nowIso;
  persist(STORE_T, tDb);
  if(typeof renderT === "function") renderT();
  renderA();
  if(activeAnimalCardKey) renderAnimalCard(activeAnimalCardKey);
  return true;
}

let activeAnimalCardKey = "";
let activeReproFormType = "";
let activeReproShowAllHistory = false;
let activeReproForceShowMale = false;

const CARD_STATUS_LABELS = {
  stebeti: "Stebėti",
  brokuotina: "Brokuotinas",
  isvyko: "Išvyko / parduotas",
  skerdykla: "Išvežtas į skerdyklą",
  nugaiso: "Nugaišo"
};

function getAnimalPen(animal){
  if(!animal) return "";
  const direct = norm(animal.pen || animal.cardMeta?.pen || "");
  if(direct) return direct;
  if(typeof loadT === "function" && animal.number){
    const pens = loadT()?.dailyTasks?.animalPens;
    if(pens && typeof pens === "object" && norm(pens[animal.number])) return norm(pens[animal.number]);
  }
  return "";
}

function syncAnimalPenToDailyTasks(animalNum, penVal){
  if(!animalNum || typeof loadT !== "function" || typeof persist !== "function") return;
  const tDb = loadT();
  const hasDaily = Boolean(tDb && tDb.dailyTasks && typeof tDb.dailyTasks === "object");
  if(!hasDaily && !penVal) return;
  if(!tDb.dailyTasks || typeof tDb.dailyTasks !== "object"){
    tDb.dailyTasks = { marks: {}, schedules: {}, checkups: [], animalPens: {} };
  }
  if(!tDb.dailyTasks.animalPens || typeof tDb.dailyTasks.animalPens !== "object"){
    tDb.dailyTasks.animalPens = {};
  }
  const prev = norm(tDb.dailyTasks.animalPens[animalNum] || "");
  const next = norm(penVal || "");
  if(prev === next) return;
  if(next) tDb.dailyTasks.animalPens[animalNum] = next;
  else delete tDb.dailyTasks.animalPens[animalNum];
  persist(STORE_T, tDb);
  if(window.vetDailyTasks && typeof window.vetDailyTasks.renderDailyTasksTab === "function"){
    window.vetDailyTasks.renderDailyTasksTab();
  }
}

function isReproCheckupScheduled(animal, dueDate, label){
  if(!animal?.number || !dueDate || typeof loadT !== "function") return false;
  const checkups = loadT()?.dailyTasks?.checkups;
  if(!Array.isArray(checkups)) return false;
  const lbl = norm(label).toLowerCase();
  return checkups.some(c =>
    c && c.status !== "done" &&
    norm(c.animalId).toUpperCase() === norm(animal.number).toUpperCase() &&
    norm(c.dueDate) === norm(dueDate) &&
    norm(c.diag).toLowerCase().includes(lbl)
  );
}

function scheduleReproCheckupInDailyTasks(animal, dueDate, label){
  if(!animal?.number || !dueDate) return false;
  if(isReproCheckupScheduled(animal, dueDate, label)) return false;
  const shortN = typeof shortAnimalNumber === "function" ? shortAnimalNumber(animal.number) : animal.number;
  const info = {
    treatmentId: "",
    farmId: animal.farm_id || "",
    animalId: animal.number,
    animalLabel: animal.name ? `${shortN} (${animal.name})` : shortN,
    pen: getAnimalPen(animal),
    diag: label,
    dueDate
  };
  if(window.vetDailyTasks && typeof window.vetDailyTasks.createControlCheckup === "function"){
    window.vetDailyTasks.createControlCheckup(info);
    if(typeof window.vetDailyTasks.renderDailyTasksTab === "function"){
      window.vetDailyTasks.renderDailyTasksTab();
    }
    return true;
  }
  if(typeof loadT === "function" && typeof persist === "function"){
    const tDb = loadT();
    if(!tDb.dailyTasks || typeof tDb.dailyTasks !== "object"){
      tDb.dailyTasks = { marks: {}, schedules: {}, checkups: [], animalPens: {} };
    }
    if(!Array.isArray(tDb.dailyTasks.checkups)) tDb.dailyTasks.checkups = [];
    tDb.dailyTasks.checkups.push({
      id: typeof uid === "function" ? uid() : ("chk_" + Date.now()),
      ...info,
      diag: `Kontrolė: ${label}`,
      status: "pending",
      createdAt: new Date().toISOString()
    });
    persist(STORE_T, tDb);
    return true;
  }
  return false;
}

function addAnimalReproEvent(animalKey, rawEvent){
  const reproApi = window.vetAnimalRepro;
  if(!animalKey || !reproApi) return { ok: false, error: "Reprodukcijos modulis neįkeltas." };
  const db = loadA(), animal = db.animals[animalKey];
  if(!animal) return { ok: false, error: "Gyvulys nerastas." };
  const res = reproApi.addReproEvent(animal, rawEvent);
  if(!res.ok) return res;
  persist(STORE_A, db);
  renderA();
  if(activeAnimalCardKey === animalKey) renderAnimalCard(animalKey);
  return res;
}

function deleteAnimalReproEvent(animalKey, eventId){
  const reproApi = window.vetAnimalRepro;
  if(!animalKey || !eventId || !reproApi) return false;
  const db = loadA(), animal = db.animals[animalKey];
  if(!animal) return false;
  const ok = reproApi.deleteReproEvent(animal, eventId);
  if(!ok) return false;
  persist(STORE_A, db);
  renderA();
  if(activeAnimalCardKey === animalKey) renderAnimalCard(animalKey);
  return true;
}

function updateAnimalReproOptions(animalKey, opts){
  const reproApi = window.vetAnimalRepro;
  if(!animalKey || !reproApi) return false;
  const db = loadA(), animal = db.animals[animalKey];
  if(!animal) return false;
  reproApi.setReproOptions(animal, opts);
  persist(STORE_A, db);
  renderA();
  if(activeAnimalCardKey === animalKey) renderAnimalCard(animalKey);
  return true;
}

function fillTable(tbl,rows,flag,opts={}){
  tbl.textContent=""; const thead=el("thead"),hr=el("tr");
  SHOW.forEach(([,h])=>hr.appendChild(el("th",h)));
  if(opts.withHistory){
    hr.appendChild(el("th","Reprodukcija"));
    hr.appendChild(el("th","Gydymai"));
  }
  thead.appendChild(hr); tbl.appendChild(thead);
  const tb=el("tbody");
  const allTreats = opts.withHistory && typeof loadT === "function" ? (loadT().treatments || []) : [];
  const farmsMap = typeof loadA === "function" ? (loadA().farms || {}) : {};
  const reproApi = opts.withHistory ? window.vetAnimalRepro : null;
  const todayStr = reproApi ? reproApi.todayIsoDate() : "";
  for(const a of rows){
    const tr=el("tr");
    const c=flag?flag(a):""; if(c) tr.className=c;
    const aKey = a.farm_id && a.number ? `${a.farm_id}::${a.number}` : "";
    if(opts.withHistory && aKey){
      tr.style.cursor = "pointer";
      if(aKey === activeAnimalCardKey) tr.style.background = "#eff6ff";
      tr.onclick = () => openAnimalCard(aKey);
    }
    SHOW.forEach(([k])=>{
      const td = el("td");
      if(k === "number" && opts.withHistory && aKey){
        const dispNum = typeof shortAnimalNumber === "function" ? shortAnimalNumber(a.number) : (a.number || "");
        const btn = el("button", dispNum, "sec");
        btn.type = "button";
        btn.title = a.number || "";
        btn.style.cssText = "padding:2px 7px;font-size:.82rem;font-weight:600;";
        btn.onclick = (e) => { e.stopPropagation(); openAnimalCard(aKey); };
        td.appendChild(btn);
        const penTxt = getAnimalPen(a);
        const subMeta = [penTxt, a.cardMeta?.tags].filter(Boolean).join(" • ");
        if(subMeta){
          const tag = el("div", subMeta, "mut");
          tag.style.fontSize = ".75rem";
          td.appendChild(tag);
        }
      } else if(k === "number"){
        const fullN = a.number || "";
        td.textContent = typeof shortAnimalNumber === "function" ? shortAnimalNumber(fullN) : fullN;
        if(fullN) td.title = fullN;
      } else if(k === "holder"){
        const shortH = a.farm_id && farmsMap[a.farm_id]?.shortName ? norm(farmsMap[a.farm_id].shortName) : "";
        const fullH = a.holder || "";
        td.textContent = shortH || fullH;
        if(shortH && fullH && shortH !== fullH) td.title = fullH;
      } else if(k === "breed"){
        const fullB = norm(a.breed || "");
        const shortB = typeof abbreviateBreed === "function" ? abbreviateBreed(fullB) : fullB;
        if(fullB && shortB !== fullB){
          const sp = el("span", shortB);
          sp.title = fullB;
          sp.style.cssText = "cursor:help;border-bottom:1px dotted #94a3b8;";
          let expanded = false;
          sp.onclick = (e) => {
            e.stopPropagation();
            expanded = !expanded;
            sp.textContent = expanded ? `${shortB} (${fullB})` : shortB;
          };
          td.appendChild(sp);
        } else {
          td.textContent = shortB;
        }
      } else {
        td.textContent = k==="_age"?ageMonths(a.birth_date):(a[k]||"");
      }
      tr.appendChild(td);
    });
    if(opts.withHistory){
      const tdRep = el("td");
      if(reproApi){
        const rSum = reproApi.computeReproSummary(a, todayStr);
        const badge = reproApi.formatReproTableBadge(rSum);
        const sp = el("span", badge || "–", `ac-repro-cell tone-${badge ? rSum.tone : "muted"}`);
        if(rSum.alerts && rSum.alerts.length){
          sp.title = rSum.alerts.map(x => x.text).join("\n");
          if(rSum.alerts.some(x => x.urgent)) sp.textContent = `⚠ ${sp.textContent}`;
        }
        tdRep.appendChild(sp);
      } else {
        tdRep.textContent = "–";
      }
      tr.appendChild(tdRep);

      const td = el("td");
      const list = treatmentsForAnimal(allTreats, a);
      const openCnt = list.filter(isTreatmentOutcomeOpen).length;
      td.textContent = list.length ? `${list.length}${openCnt ? ` (nebaigti: ${openCnt})` : ""}` : "–";
      if(openCnt) td.style.color = "#92400e";
      tr.appendChild(td);
    }
    tb.appendChild(tr);
  }
  tbl.appendChild(tb);
}

function openAnimalCard(animalKey){
  if(animalKey !== activeAnimalCardKey){
    activeReproFormType = "";
    activeReproShowAllHistory = false;
    activeReproForceShowMale = false;
  }
  activeAnimalCardKey = animalKey || "";
  renderAnimalCard(activeAnimalCardKey);
  renderA();
  $("animal-card-section")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}

function calculateAnimalMedicineSpend(history, mDb){
  let totalRaw = 0;
  let unknown = false;
  let countWithMeds = 0;
  const perTreatment = new Map();
  for(const t of (Array.isArray(history) ? history : [])){
    const meds = Array.isArray(t?.meds) ? t.meds : [];
    const animalCount = Math.max(1, splitAnimalNumbers(t?.animal_num).length);
    let rawPt = 0;
    const pt = { total: 0, unknown: false, selected: 0 };
    for(const m of meds){
      if(!m || (!m.batchId && !m.qty)) continue;
      if(m.narcoticStatus === "cancelled" && m.narcoticActualUse !== "used") continue;
      pt.selected++;
      const q = Number(m.qty);
      const batch = mDb && mDb.batches ? mDb.batches[m.batchId] : null;
      const unitCost = typeof privateBatchUnitCost === "function" ? privateBatchUnitCost(mDb, batch) : null;
      if(!(q > 0) || unitCost === null){
        pt.unknown = true;
      } else {
        rawPt += (q * unitCost) / animalCount;
      }
    }
    pt.total = Math.round(rawPt * 100) / 100;
    perTreatment.set(t?.id, pt);
    if(pt.selected > 0){
      countWithMeds++;
      if(pt.unknown) unknown = true;
      totalRaw += rawPt;
    }
  }
  return {
    total: Math.round(totalRaw * 100) / 100,
    unknown,
    countWithMeds,
    perTreatment
  };
}

function makeLabeledField(labelText, inputEl){
  const lbl = el("label");
  lbl.appendChild(el("span", labelText));
  lbl.appendChild(inputEl);
  return lbl;
}

function renderAnimalReproPanel(animalKey, animal){
  const box = $("animal-card-repro");
  if(!box) return;
  box.textContent = "";
  const reproApi = window.vetAnimalRepro;
  if(!reproApi){
    box.appendChild(el("div", "Reprodukcijos modulis neįkeltas.", "mut"));
    return;
  }

  const summary = reproApi.computeReproSummary(animal);
  const head = el("div", "", "ac-panel-head");
  head.appendChild(el("h3", "Reprodukcija"));

  if(!summary.applicable && !activeReproForceShowMale){
    head.appendChild(el("span", summary.statusLabel, "ac-pill ac-pill-muted"));
    box.appendChild(head);
    const note = el("div", "Patinams reprodukcijos sekimas nerodomas.", "mut");
    box.appendChild(note);
    const showBtn = el("button", "Vis tiek atverti (jei lytis klaidinga)", "sec ac-date-btn");
    showBtn.type = "button";
    showBtn.onclick = () => { activeReproForceShowMale = true; renderAnimalCard(animalKey); };
    const r = el("div", "", "row");
    r.appendChild(showBtn);
    box.appendChild(r);
    return;
  }

  const badgeWrap = el("div", "", "row");
  badgeWrap.style.gap = "5px";
  badgeWrap.appendChild(el("span", summary.statusLabel, `ac-pill ac-pill-${summary.tone}`));
  if(summary.doNotBreed && summary.statusCode !== "dnb"){
    badgeWrap.appendChild(el("span", "Nesėklinti po verš.", "ac-pill ac-pill-warn"));
  }
  head.appendChild(badgeWrap);
  box.appendChild(head);

  // KPI chips (Laktacija, DIM, Sėklinimai, Veršingumas / Užtrūkusi)
  const kpiRow = el("div", "", "ac-kpi-row");
  const addKpi = (lbl, val, extraNode) => {
    const k = el("div", "", "ac-kpi");
    k.appendChild(el("span", lbl + ":", "mut"));
    k.appendChild(el("b", String(val)));
    if(extraNode) k.appendChild(extraNode);
    kpiRow.appendChild(k);
  };

  const lactEditBtn = el("button", "✎", "sec ac-kpi-edit");
  lactEditBtn.type = "button";
  lactEditBtn.title = "Nustatyti pradinę laktaciją (iki įrašų)";
  lactEditBtn.onclick = () => {
    const cur = animal.repro?.baseLactation ?? summary.lactation ?? "";
    const ans = typeof prompt === "function" ? prompt("Įvesk pradinį laktacijų skaičių (0 – telyčia, tuščia – skaičiuoti tik iš įrašų):", String(cur)) : null;
    if(ans === null) return;
    const trimmed = norm(ans);
    if(trimmed === ""){
      updateAnimalReproOptions(animalKey, { baseLactation: null });
      return;
    }
    const n = Number(trimmed);
    if(Number.isFinite(n) && n >= 0 && n <= 25){
      updateAnimalReproOptions(animalKey, { baseLactation: Math.round(n) });
    }
  };
  const lactTxt = summary.lactation === null ? "–" : (summary.lactation === 0 ? "0 (telyčia)" : `${summary.lactation}`);
  addKpi("Laktacija", lactTxt, lactEditBtn);

  if(summary.dim !== null) addKpi("DIM", `${summary.dim} d.`);
  if(summary.insemCount > 0){
    const insTxt = summary.daysSinceInsem !== null ? `${summary.insemCount}× (${summary.daysSinceInsem} d.)` : `${summary.insemCount}×`;
    addKpi("Sėklinimai", insTxt);
  }
  if(summary.statusCode === "pregnant" && summary.daysPregnant !== null){
    addKpi("Veršinga", `${summary.daysPregnant} d.`);
  }
  if(summary.statusCode === "dry" && summary.dryDays !== null){
    addKpi("Užtrūkusi", `${summary.dryDays} d.`);
  }
  box.appendChild(kpiRow);

  // Automatinės planuojamos datos + 1 paspaudimo perkėlimas į Dienos darbus
  const dateRows = [];
  if(summary.statusCode === "bred" && summary.plannedPregCheckDate){
    dateRows.push({
      label: `Veršingumo patikra (+${summary.settings.pregCheckDays} d.)`,
      date: summary.plannedPregCheckDate,
      diff: summary.daysToPregCheck,
      checkupTitle: "Veršingumo patikra"
    });
  }
  if(summary.statusCode === "pregnant" && summary.plannedDryOffDate){
    dateRows.push({
      label: `Užtrūkinimas (−${summary.settings.dryOffBeforeDays} d.)`,
      date: summary.plannedDryOffDate,
      diff: summary.daysToDryOff,
      checkupTitle: "Užtrūkinimas"
    });
  }
  if(summary.expectedCalvingDate && (summary.statusCode === "pregnant" || summary.statusCode === "dry" || summary.statusCode === "bred")){
    dateRows.push({
      label: summary.statusCode === "bred" ? `Orient. veršiavimasis (+${summary.settings.gestationDays} d.)` : `Plan. veršiavimasis (+${summary.settings.gestationDays} d.)`,
      date: summary.expectedCalvingDate,
      diff: summary.daysToCalving,
      checkupTitle: ""
    });
  }
  if(dateRows.length){
    const dBox = el("div", "", "ac-dates");
    for(const dr of dateRows){
      const row = el("div", "", "ac-date-row");
      const left = el("div");
      left.appendChild(el("span", dr.label + ": ", "mut"));
      left.appendChild(el("b", dr.date));
      if(dr.diff !== null){
        const rel = dr.diff > 0 ? ` (už ${dr.diff} d.)` : (dr.diff === 0 ? " (šiandien)" : ` (praėjo ${Math.abs(dr.diff)} d.)`);
        left.appendChild(el("span", rel, "mut"));
      }
      row.appendChild(left);
      if(dr.checkupTitle){
        const already = isReproCheckupScheduled(animal, dr.date, dr.checkupTitle);
        const btn = el("button", already ? "✓ Dienos darbuose" : "+ Į Dienos darbus", "sec ac-date-btn");
        btn.type = "button";
        btn.disabled = already;
        btn.onclick = () => {
          if(scheduleReproCheckupInDailyTasks(animal, dr.date, dr.checkupTitle)){
            renderAnimalCard(animalKey);
          }
        };
        row.appendChild(btn);
      }
      dBox.appendChild(row);
    }
    box.appendChild(dBox);
  }

  // Automatiniai reprodukcijos įspėjimai
  if(summary.alerts.length){
    const aWrap = el("div", "", "ac-alerts");
    for(const al of summary.alerts){
      aWrap.appendChild(el("div", (al.urgent ? "⚠ " : "• ") + al.text, `ac-alert ${al.urgent ? "ac-alert-urgent" : "ac-alert-warn"}`));
    }
    box.appendChild(aWrap);
  }

  // 5 greiti įvykių mygtukai
  const actRow = el("div", "", "ac-repro-actions");
  const quickBtns = [
    ["calving", "+ Apsiveršiavo"],
    ["insemination", "+ Sėklinimas"],
    ["preg_check", "+ Patikra (+/−)"],
    ["dry_off", "+ Užtrūkinimas"],
    ["other", "+ Kita"]
  ];
  for(const [code, label] of quickBtns){
    const b = el("button", label, activeReproFormType === code ? "" : "sec");
    b.type = "button";
    b.onclick = () => {
      activeReproFormType = activeReproFormType === code ? "" : code;
      renderAnimalCard(animalKey);
    };
    actRow.appendChild(b);
  }
  box.appendChild(actRow);

  // Atidaryta inline įvykio forma
  if(activeReproFormType){
    const form = el("div", "", "ac-repro-form");
    const grid = el("div", "", "ac-repro-form-grid");
    const today = reproApi.todayIsoDate();

    const dateInp = el("input");
    dateInp.type = "date";
    dateInp.value = today;

    let typeSel = null, resSel = null, bullInp = null, calfSel = null, lactInp = null, pregDaysInp = null, dnbChk = null;
    const noteInp = el("input");
    noteInp.type = "text";

    if(activeReproFormType === "calving"){
      form.appendChild(el("b", "Naujas įrašas: Apsiveršiavimas"));
      lactInp = el("input");
      lactInp.type = "number";
      lactInp.min = "1";
      lactInp.max = "25";
      lactInp.value = String(summary.suggestedNextLactation || 1);

      resSel = el("select");
      [["normal","Sklandus"],["difficult","Sunkus / su pagalba"],["retained_placenta","Nuovalų susilaikymas"],["stillbirth","Negyvas veršelis"]].forEach(([v,t]) => {
        const o = el("option", t); o.value = v; resSel.appendChild(o);
      });

      calfSel = el("select");
      [["","— nenurodyta —"],["Telyčaitė","Telyčaitė"],["Buliukas","Buliukas"],["Dvyniai","Dvyniai"]].forEach(([v,t]) => {
        const o = el("option", t); o.value = v; calfSel.appendChild(o);
      });

      noteInp.placeholder = "Pvz.: krekenos geros, be komplikacijų";
      grid.appendChild(makeLabeledField("Apsiveršiavimo data", dateInp));
      grid.appendChild(makeLabeledField("Laktacijos Nr.", lactInp));
      grid.appendChild(makeLabeledField("Veršiavimosi eiga", resSel));
      grid.appendChild(makeLabeledField("Veršelis", calfSel));
      grid.appendChild(makeLabeledField("Pastaba (nebūtina)", noteInp));
    } else if(activeReproFormType === "insemination"){
      form.appendChild(el("b", "Naujas įrašas: Sėklinimas"));
      bullInp = el("input");
      bullInp.type = "text";
      bullInp.placeholder = "Pvz.: LT-123 / seksuota";
      noteInp.placeholder = "Pvz.: ryški ruja, gleivės skaidrios";
      grid.appendChild(makeLabeledField("Sėklinimo data", dateInp));
      grid.appendChild(makeLabeledField("Bulius / kodas (nebūtina)", bullInp));
      grid.appendChild(makeLabeledField("Pastaba (nebūtina)", noteInp));
    } else if(activeReproFormType === "preg_check"){
      form.appendChild(el("b", "Naujas įrašas: Veršingumo patikra"));
      resSel = el("select");
      [["pregnant","Veršinga (+)"],["open","Neveršinga (−)"],["recheck","Kartoti patikrą (?)"]].forEach(([v,t]) => {
        const o = el("option", t); o.value = v; resSel.appendChild(o);
      });
      pregDaysInp = el("input");
      pregDaysInp.type = "number";
      pregDaysInp.min = "15";
      pregDaysInp.max = "290";
      pregDaysInp.placeholder = summary.lastInsem ? "Skaičiuos iš sėklinimo" : "pvz. 45 (jei nėra sėkl. datos)";
      noteInp.placeholder = "Pvz.: echoskopija, cista, geltonkūnis";
      grid.appendChild(makeLabeledField("Patikros data", dateInp));
      grid.appendChild(makeLabeledField("Rezultatas", resSel));
      if(!summary.lastInsem){
        grid.appendChild(makeLabeledField("Veršingumas patikros d. (d.)", pregDaysInp));
      }
      grid.appendChild(makeLabeledField("Pastaba (nebūtina)", noteInp));
    } else if(activeReproFormType === "dry_off"){
      form.appendChild(el("b", "Naujas įrašas: Užtrūkinimas"));
      noteInp.placeholder = "Pvz.: selektyvus kamštukas / antibiotikas";
      grid.appendChild(makeLabeledField("Užtrūkinimo data", dateInp));
      grid.appendChild(makeLabeledField("Pastaba / priemonė", noteInp));
    } else {
      form.appendChild(el("b", "Kitas reprodukcijos įrašas"));
      typeSel = el("select");
      [["heat","Ruja"],["gyn","Ginekologinė apžiūra"],["abort","Abortas / išsimetimas"]].forEach(([v,t]) => {
        const o = el("option", t); o.value = v; typeSel.appendChild(o);
      });
      noteInp.placeholder = "Pvz.: kiaušidės cista, folikulas, išskyros";
      grid.appendChild(makeLabeledField("Įvykio tipas", typeSel));
      grid.appendChild(makeLabeledField("Data", dateInp));
      grid.appendChild(makeLabeledField("Pastaba", noteInp));

      const dnbWrap = el("label");
      dnbWrap.style.cssText = "display:flex;align-items:center;gap:6px;font-size:.84rem;margin:2px 0;";
      dnbChk = el("input");
      dnbChk.type = "checkbox";
      dnbChk.checked = summary.doNotBreed;
      dnbChk.style.width = "auto";
      dnbChk.onchange = () => updateAnimalReproOptions(animalKey, { doNotBreed: dnbChk.checked });
      dnbWrap.appendChild(dnbChk);
      dnbWrap.appendChild(document.createTextNode("Pažymėti „Nesėklinti“ (brokuoti po šios laktacijos)"));
      form.appendChild(dnbWrap);
    }

    form.appendChild(grid);
    const errMsg = el("div", "", "mut");
    errMsg.style.color = "var(--err)";
    form.appendChild(errMsg);

    const btns = el("div", "", "row");
    const saveBtn = el("button", "Išsaugoti įrašą");
    saveBtn.type = "button";
    saveBtn.style.cssText = "padding:5px 12px;font-size:.84rem;";
    saveBtn.onclick = () => {
      const evType = activeReproFormType === "other" ? (typeSel ? typeSel.value : "gyn") : activeReproFormType;
      const payload = {
        type: evType,
        date: dateInp.value,
        result: resSel ? resSel.value : "",
        bull: bullInp ? bullInp.value : "",
        calfSex: calfSel ? calfSel.value : "",
        lactationNo: lactInp && lactInp.value ? Number(lactInp.value) : null,
        pregDaysAtCheck: pregDaysInp && pregDaysInp.value ? Number(pregDaysInp.value) : null,
        note: noteInp.value
      };
      const r = addAnimalReproEvent(animalKey, payload);
      if(!r.ok){
        errMsg.textContent = r.error || "Nepavyko išsaugoti.";
        return;
      }
      activeReproFormType = "";
      renderAnimalCard(animalKey);
    };
    const cancelBtn = el("button", "Atšaukti", "sec");
    cancelBtn.type = "button";
    cancelBtn.style.cssText = "padding:5px 11px;font-size:.84rem;";
    cancelBtn.onclick = () => { activeReproFormType = ""; renderAnimalCard(animalKey); };
    btns.appendChild(saveBtn);
    btns.appendChild(cancelBtn);
    form.appendChild(btns);
    box.appendChild(form);
  }

  // Reprodukcijos istorija
  const evList = summary.eventsDesc || [];
  if(evList.length){
    const hWrap = el("div", "", "ac-repro-hist");
    const limit = activeReproShowAllHistory ? evList.length : 5;
    for(const ev of evList.slice(0, limit)){
      const item = el("div", "", "ac-repro-item");
      const main = el("div", "", "ac-repro-item-main");
      main.appendChild(el("b", ev.date));
      main.appendChild(document.createTextNode(" · " + (reproApi.EVENT_TYPES[ev.type]?.short || ev.type)));
      const detail = reproApi.formatReproEventText(ev);
      if(detail) main.appendChild(el("span", " — " + detail, "mut"));
      item.appendChild(main);

      const delBtn = el("button", "✕", "sec ac-repro-item-del");
      delBtn.type = "button";
      delBtn.title = "Ištrinti šį reprodukcijos įrašą";
      delBtn.onclick = () => {
        const ok = typeof confirm === "function"
          ? confirm(`Ištrinti įrašą (${ev.date} · ${reproApi.EVENT_TYPES[ev.type]?.label || ev.type})?`)
          : true;
        if(ok) deleteAnimalReproEvent(animalKey, ev.id);
      };
      item.appendChild(delBtn);
      hWrap.appendChild(item);
    }
    if(evList.length > 5){
      const moreBtn = el("button", activeReproShowAllHistory ? "Rodyti mažiau" : `Rodyti visus įrašus (${evList.length})`, "sec ac-date-btn");
      moreBtn.type = "button";
      moreBtn.style.alignSelf = "flex-start";
      moreBtn.onclick = () => { activeReproShowAllHistory = !activeReproShowAllHistory; renderAnimalCard(animalKey); };
      hWrap.appendChild(moreBtn);
    }
    box.appendChild(hWrap);
  } else {
    box.appendChild(el("div", "Reprodukcijos įrašų dar nėra. Paspausk mygtuką viršuje, kad pridėtum apsiveršiavimą, sėklinimą ar patikrą.", "mut"));
  }
}

function renderAnimalHealthPanel(animal, history){
  const box = $("animal-card-health");
  if(!box) return;
  box.textContent = "";
  const reproApi = window.vetAnimalRepro;
  if(!reproApi){
    box.appendChild(el("div", "Sveikatos suvestinė neįkelta.", "mut"));
    return;
  }

  const hSum = reproApi.computeAnimalHealthSummary(history, undefined, animal.number);
  const head = el("div", "", "ac-panel-head");
  head.appendChild(el("h3", "Sveikatos ir tešmens suvestinė"));
  if(hSum.openCount > 0){
    head.appendChild(el("span", `Nebaigti gydymai: ${hSum.openCount}`, "ac-pill ac-pill-warn"));
  } else if(hSum.totalCount > 0){
    head.appendChild(el("span", "Visi gydymai užbaigti", "ac-pill ac-pill-ok"));
  }
  box.appendChild(head);

  const kpiRow = el("div", "", "ac-kpi-row");
  const addKpi = (lbl, val) => {
    const k = el("div", "", "ac-kpi");
    k.appendChild(el("span", lbl + ":", "mut"));
    k.appendChild(el("b", String(val)));
    kpiRow.appendChild(k);
  };
  addKpi("Per 12 mėn.", hSum.last12mCount);
  addKpi("Iš viso įrašų", hSum.totalCount);
  addKpi("Mastitai (12 mėn.)", hSum.udderStats.last12mMastitis);
  box.appendChild(kpiRow);

  if(hSum.relapseAlerts.length){
    const aWrap = el("div", "", "ac-alerts");
    for(const al of hSum.relapseAlerts){
      aWrap.appendChild(el("div", "⚠ " + al.text, `ac-alert ${al.kind === "relapse" ? "ac-alert-urgent" : "ac-alert-warn"}`));
    }
    box.appendChild(aWrap);
  }

  const grid = el("div", "", "ac-health-grid");

  // Apvali 4 ketvirčių mastitų istorijos schema
  const udWrap = el("div", "", "ac-udder-wrap");
  const svgHolder = el("div");
  svgHolder.innerHTML = reproApi.createUdderCountsSvgHtml(hSum.udderStats);
  udWrap.appendChild(svgHolder);
  udWrap.appendChild(el("span", "Mastitai per 12 mėn.", "mut"));
  grid.appendChild(udWrap);

  const details = el("div", "", "ac-health-details");
  if(hSum.udderStats.totalMastitis > 0){
    const mLine = el("div");
    mLine.appendChild(el("b", "Tešmuo: "));
    const worst = hSum.udderStats.worstQuarter;
    mLine.appendChild(document.createTextNode(
      `iš viso ${hSum.udderStats.totalMastitis}×` +
      (worst ? `, dažniausiai ${worst} (${hSum.udderStats[worst].last12m}× / 12 mėn.)` : "") +
      (hSum.udderStats.lastMastitisDate ? `, pask. ${hSum.udderStats.lastMastitisDate}` : "")
    ));
    details.appendChild(mLine);
  } else {
    details.appendChild(el("div", "Mastitų įrašų istorijoje nėra.", "mut"));
  }

  if(hSum.lastTreatment){
    const lt = hSum.lastTreatment;
    const lLine = el("div");
    lLine.appendChild(el("b", "Paskutinis gydymas: "));
    lLine.appendChild(document.createTextNode(`${lt.date || "–"} · ${lt.diag} (${lt.outcome})`));
    details.appendChild(lLine);
  } else {
    details.appendChild(el("div", "Gydymų istorijos dar nėra.", "mut"));
  }

  if(hSum.topDiagnoses.length){
    const chips = el("div", "", "ac-diag-chips");
    for(const d of hSum.topDiagnoses){
      chips.appendChild(el("span", `${d.label} ×${d.count}`, "ac-diag-chip"));
    }
    details.appendChild(chips);
  }

  const cm = animal.cardMeta || {};
  if(cm.notes){
    const nLine = el("div");
    nLine.appendChild(el("b", "Pastaba: "));
    nLine.appendChild(document.createTextNode(cm.notes));
    details.appendChild(nLine);
  }

  grid.appendChild(details);
  box.appendChild(grid);
}

function renderAnimalCard(animalKey){
  const sec = $("animal-card-section");
  if(!sec) return;
  const db = loadA();
  const animal = animalKey ? db.animals[animalKey] : null;
  if(!animal){
    sec.classList.add("hidden");
    return;
  }
  sec.classList.remove("hidden");
  const shortNum = typeof shortAnimalNumber === "function" ? shortAnimalNumber(animal.number) : animal.number;
  $("animal-card-title").textContent = `Gyvulio kortelė — ${shortNum}${animal.name ? " (" + animal.name + ")" : ""}`;
  $("animal-card-title").title = animal.number || "";

  if($("animal-card-quick-jump")) $("animal-card-quick-jump").value = "";
  if($("animal-card-quick-list")) $("animal-card-quick-list").classList.add("hidden");

  const cm = animal.cardMeta || {};
  const penVal = getAnimalPen(animal);
  const reproApi = window.vetAnimalRepro;
  const reproSum = reproApi ? reproApi.computeReproSummary(animal) : null;

  // Viršutiniai būsenos ir saugos ženkliukai (2 sekundžių apžvalga)
  const badgesBox = $("animal-card-badges");
  if(badgesBox){
    badgesBox.textContent = "";
    const pills = [];
    if(reproSum && reproSum.applicable && reproSum.statusCode !== "none"){
      const bTxt = reproApi.formatReproTableBadge(reproSum) || reproSum.statusLabel;
      pills.push([bTxt, `ac-pill-${reproSum.tone}`]);
    }
    if(penVal) pills.push([`Gardas: ${penVal}`, "ac-pill-muted"]);
    if(cm.weightKg) pills.push([`${cm.weightKg} kg`, "ac-pill-muted"]);
    if(cm.status && CARD_STATUS_LABELS[cm.status]){
      const stTone = (cm.status === "brokuotina" || cm.status === "nugaiso") ? "ac-pill-danger" : "ac-pill-warn";
      pills.push([CARD_STATUS_LABELS[cm.status], stTone]);
    }
    if(cm.tags){
      for(const tag of cm.tags.split(/[,;]+/).map(s => norm(s)).filter(Boolean)){
        const isWarn = /spard|alerg|sunki|atsarg|įtvar|itvar|agres/i.test(tag);
        pills.push([(isWarn ? "⚠ " : "") + tag, isWarn ? "ac-pill-warn" : "ac-pill-muted"]);
      }
    }
    for(const [txt, cls] of pills){
      badgesBox.appendChild(el("span", txt, `ac-pill ${cls}`));
    }
    badgesBox.classList.toggle("hidden", pills.length === 0);
  }

  const metaBox = $("animal-card-meta");
  metaBox.textContent = "";
  const pairs = [
    ["Ūkis / Laikytojas", animal.holder],
    ["Rūšis", animal.species],
    ["Lytis", animal.sex],
    ["Veislė", animal.breed],
    ["Gimimo data", animal.birth_date],
    ["Amžius (mėn.)", ageMonths(animal.birth_date)],
    ["Paso serija ir Nr.", animal.passport],
    ["Gardas / sekcija", penVal],
    ["Paskutinė ataskaita", animal.report_date]
  ];
  for(const [lbl, val] of pairs){
    if(!val) continue;
    const d = el("div");
    d.appendChild(el("span", lbl, "mut"));
    d.appendChild(document.createTextNode(val));
    metaBox.appendChild(d);
  }

  if($("animal-card-weight")) $("animal-card-weight").value = cm.weightKg ?? "";
  if($("animal-card-pen")) $("animal-card-pen").value = penVal;
  if($("animal-card-tags")) $("animal-card-tags").value = cm.tags || "";
  if($("animal-card-status")) $("animal-card-status").value = cm.status || "";
  if($("animal-card-notes")) $("animal-card-notes").value = cm.notes || "";
  if($("animal-card-meta-msg")) $("animal-card-meta-msg").textContent = "";

  const allTreats = typeof loadT === "function" ? (loadT().treatments || []) : [];
  const history = treatmentsForAnimal(allTreats, animal);
  $("animal-card-treat-count").textContent = history.length ? `(${history.length})` : "";

  // Reprodukcijos ir Sveikatos/tešmens blokai
  renderAnimalReproPanel(animalKey, animal);
  renderAnimalHealthPanel(animal, history);

  // Privati informacinė vaistų savikaina (be PVM) šiam gyvuliui — tik ekrane, niekada spausdinime
  if(typeof wirePrivateCostToggle === "function"){
    wirePrivateCostToggle("animal-card-cost-toggle", () => renderAnimalCard(activeAnimalCardKey));
  }
  const costBox = $("animal-card-cost-summary");
  let spendInfo = null;
  if(costBox){
    costBox.textContent = "";
    if(typeof privateCostsVisible !== "undefined" && privateCostsVisible && typeof loadM === "function"){
      spendInfo = calculateAnimalMedicineSpend(history, loadM());
      if(spendInfo.countWithMeds > 0){
        const fmt = typeof privateCostFmt === "function" ? privateCostFmt : (n => `${Number(n).toFixed(2)} €`);
        costBox.textContent = spendInfo.unknown
          ? `Išleista vaistams (savikaina be PVM): žinoma dalis ${fmt(spendInfo.total)} (ne visų partijų kainos žinomos)`
          : `Išleista vaistams (savikaina be PVM): ${fmt(spendInfo.total)}`;
      } else {
        costBox.textContent = "Išleista vaistams (savikaina be PVM): 0,00 € (vaistų nenurašyta)";
      }
    }
  }

  // Active withdrawals banner (pienui ir mėsai atskirai: MAX data + neišspręstos būsenos)
  const wBox = $("animal-card-active-withhold");
  wBox.textContent = "";
  const nowMs = Date.now();
  const activeWhTreats = history.filter(t => !isTreatmentWithdrawalFinished(t, nowMs));
  if(activeWhTreats.length){
    const s1 = window.vetTreatmentStage1;
    if(s1 && typeof s1.aggregateChainWithdrawals === "function"){
      const agg = s1.aggregateChainWithdrawals(activeWhTreats);
      msg(wBox, "warn", `Aktyvios išlaukos (${activeWhTreats.length} įr.): ${s1.formatChainWithdrawalSummary(agg, nowMs)}`);
    } else {
      const activeLines = activeWhTreats.map(t => `${t.date || ""} (Nr. ${t.seq_no || "?"}): ${typeof formatTreatmentWithhold === "function" ? formatTreatmentWithhold(t) : (t.withhold || "išlauka galioja")}`);
      msg(wBox, "warn", `Aktyvios / nepasibaigusios išlaukos: ${activeLines.join(" | ")}`);
    }
  } else if(history.length){
    msg(wBox, "ok", "Šiuo metu aktyvių (nepasibaigusių) išlaukų nėra.");
  }

  const tbl = $("animal-card-history");
  const noHist = $("animal-card-no-history");
  tbl.textContent = "";
  noHist.classList.toggle("hidden", history.length > 0);
  tbl.classList.toggle("hidden", !history.length);
  if(!history.length) return;

  const showCosts = Boolean(typeof privateCostsVisible !== "undefined" && privateCostsVisible && spendInfo);
  const thead = el("thead"), hr = el("tr");
  const heads = ["Data","Nr.","Diagnozė / būklė","Vaistai ir dozavimas","Išlauka","Ligos baigtis","Gydytojas"];
  heads.forEach(h => hr.appendChild(el("th", h)));
  if(showCosts) hr.appendChild(el("th", "Savikaina (be PVM)", "private-cost"));
  thead.appendChild(hr); tbl.appendChild(thead);
  const tb = el("tbody");
  for(const t of history){
    const tr = el("tr");
    tr.appendChild(el("td", t.date || ""));
    tr.appendChild(el("td", (t.journal_status === "draft" ? "Juodr." : (t.seq_no ? String(t.seq_no) : "–")) + (t.parent_treatment_id ? " ↻" : "")));
    const tdDiag = el("td");
    const duCard = window.vetDiagnosesUdder;
    const cardQs = duCard ? duCard.normalizeUdderQuarters(t.udder_quarters || duCard.parseUdderQuartersFromDiagnosis(t.diag)) : [];
    const rawBaseDiag = duCard && cardQs.length ? (duCard.stripUdderQuartersFromDiagnosis(t.diag) || t.diag) : t.diag;
    const baseDiag = (cardQs.length || /mastit/i.test(rawBaseDiag || ""))
      ? String(rawBaseDiag || "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim()
      : rawBaseDiag;
    tdDiag.appendChild(document.createTextNode([baseDiag, t.state].filter(Boolean).join(" • ") || "–"));
    if(duCard && cardQs.length){
      const icon = duCard.createUdderMiniSvg(cardQs);
      if(icon) tdDiag.appendChild(icon);
      tdDiag.title = `${baseDiag} (${duCard.formatUdderQuartersText(cardQs)})`;
    }
    tr.appendChild(tdDiag);
    const medsTxt = typeof formatTreatmentMeds === "function" ? formatTreatmentMeds(t.meds, { omitWeight: true }) : "–";
    tr.appendChild(el("td", medsTxt));
    const whTxt = typeof formatTreatmentWithhold === "function" ? formatTreatmentWithhold(t) : (t.withhold || "–");
    tr.appendChild(el("td", whTxt));

    const tdOut = el("td");
    const curOut = getTreatmentOutcomeForAnimal(t, animal.number);
    if(curOut){
      const sp = el("div", curOut);
      sp.style.fontWeight = "600";
      tdOut.appendChild(sp);
    }
    if(isTreatmentOutcomeOpenForAnimal(t, animal.number)){
      const btnRow = el("div");
      btnRow.style.cssText = "display:flex;gap:4px;flex-wrap:wrap;margin-top:3px;";
      [["Pasveiko",""], ["Nugaišo","sec"], ["Išvežtas į skerdyklą","sec"]].forEach(([lbl, cls]) => {
        const b = el("button", lbl, cls);
        b.type = "button";
        b.style.cssText = "padding:2px 6px;font-size:.74rem;";
        b.onclick = () => setTreatmentAnimalOutcome(t.id, [animal.number], lbl);
        btnRow.appendChild(b);
      });
      if(window.vetTreatmentStage1?.startTreatmentContinuation){
        const bCont = el("button", "↻ Tęsti", "sec");
        bCont.type = "button";
        bCont.style.cssText = "padding:2px 6px;font-size:.74rem;";
        bCont.onclick = () => window.vetTreatmentStage1.startTreatmentContinuation(t.id, animal.number);
        btnRow.appendChild(bCont);
      }
      tdOut.appendChild(btnRow);
    }
    tr.appendChild(tdOut);
    tr.appendChild(el("td", t.vet || "–"));
    if(showCosts){
      const pt = spendInfo.perTreatment.get(t.id);
      const fmt = typeof privateCostFmt === "function" ? privateCostFmt : (n => `${Number(n).toFixed(2)} €`);
      const txt = !pt || !pt.selected ? "–" : (pt.unknown ? (pt.total > 0 ? `≥ ${fmt(pt.total)}` : "Nežinoma") : fmt(pt.total));
      tr.appendChild(el("td", txt, "private-cost"));
    }
    tb.appendChild(tr);
  }
  tbl.appendChild(tb);
}

function renderPostImportOutcomeReview(farmId, importedNumbers){
  const sec = $("animal-outcome-review");
  const body = $("animal-outcome-review-body");
  if(!sec || !body || typeof loadT !== "function") return;
  const res = evaluateFarmTreatmentOutcomesAfterImport(farmId, importedNumbers, loadT().treatments || [], Date.now());
  if(!res.readyRecovered.length && !res.missingBlocked.length){
    sec.classList.add("hidden");
    return;
  }
  sec.classList.remove("hidden");
  body.textContent = "";

  if(res.missingBlocked.length){
    const warn = el("div");
    warn.className = "msg err";
    warn.textContent = `Dėmesio: ${res.missingBlocked.length} gydymo įrašuose nurodytų gyvulių NEBĖRA naujame sąraše — automatiškai užbaigti kaip „Pasveiko“ neleidžiama. Nurodyk tikrąją baigtį:`;
    body.appendChild(warn);

    for(const item of res.missingBlocked){
      const t = item.treatment;
      const row = el("div");
      row.style.cssText = "border:1px solid #fca5a5;background:#fef2f2;border-radius:6px;padding:7px 9px;margin:6px 0;font-size:.86rem;";
      const info = el("div");
      const missDisp = typeof shortAnimalNumber === "function" ? shortAnimalNumber(item.missingNums.join(", ")) : item.missingNums.join(", ");
      info.appendChild(el("b", `${t.date || ""} (Nr. ${t.seq_no || "?"}) • Gyvulys: ${missDisp}`));
      info.appendChild(document.createTextNode(` • Diagnozė: ${t.diag || "–"} • Dabar: ${t.outcome || "nenurodyta"}`));
      row.appendChild(info);

      const act = el("div");
      act.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:5px;";
      const sel = el("select");
      ["", "Išvežtas į skerdyklą", "Nugaišo", "Parduotas / išvyko", "Pasveiko (patvirtinta ranka)"].forEach(v => {
        const o = el("option", v || "— pasirink baigtį —"); o.value = v; sel.appendChild(o);
      });
      const saveBtn = el("button", "Išsaugoti baigtį");
      saveBtn.type = "button";
      saveBtn.style.cssText = "padding:3px 9px;font-size:.8rem;";
      saveBtn.onclick = () => {
        if(!sel.value) return;
        setTreatmentAnimalOutcome(t.id, item.missingNums, sel.value);
        renderPostImportOutcomeReview(farmId, importedNumbers);
      };
      act.appendChild(sel);
      act.appendChild(saveBtn);
      row.appendChild(act);
      body.appendChild(row);
    }
  }

  if(res.readyRecovered.length){
    const okBox = el("div");
    okBox.style.cssText = "border:1px solid #86efac;background:#f0fdf4;border-radius:6px;padding:8px 10px;margin:8px 0;font-size:.86rem;";
    const head = el("div");
    head.appendChild(el("b", `Paruošti užbaigti kaip „Pasveiko“ (${res.readyRecovered.length}): `));
    head.appendChild(document.createTextNode("šie gyvuliai yra naujame sąraše ir jų išlaukos jau pasibaigusios."));
    okBox.appendChild(head);

    const checks = [];
    const ul = el("div");
    ul.style.margin = "6px 0";
    for(const item of res.readyRecovered){
      const t = item.treatment;
      const lbl = el("label");
      lbl.style.cssText = "display:flex;gap:6px;align-items:center;margin:3px 0;font-weight:normal;";
      const cb = el("input"); cb.type = "checkbox"; cb.checked = true;
      checks.push({ cb, id: t.id, nums: item.presentOpenNums });
      lbl.appendChild(cb);
      const presRaw = (item.presentOpenNums || []).join(", ") || t.animal_num || "–";
      const presDisp = typeof shortAnimalNumber === "function" ? shortAnimalNumber(presRaw) : presRaw;
      lbl.appendChild(document.createTextNode(`${t.date || ""} (Nr. ${t.seq_no || "?"}) • ${presDisp} • ${t.diag || "–"}`));
      ul.appendChild(lbl);
    }
    okBox.appendChild(ul);

    const confirmAll = el("button", `Patvirtinti pažymėtus kaip „Pasveiko“ (${res.readyRecovered.length})`);
    confirmAll.type = "button";
    confirmAll.onclick = () => {
      const selected = checks.filter(x => x.cb.checked);
      if(!selected.length) return;
      const tDb = loadT(), nowIso = new Date().toISOString();
      for(const item of selected){
        const tr = (tDb.treatments || []).find(x => x && x.id === item.id);
        if(!tr) continue;
        const allNums = splitAnimalNumbers(tr.animal_num);
        if(allNums.length > 1 && Array.isArray(item.nums) && item.nums.length){
          if(!tr.animalOutcomes || typeof tr.animalOutcomes !== "object") tr.animalOutcomes = {};
          for(const n of item.nums) tr.animalOutcomes[n] = "Pasveiko";
          tr.outcome = summarizeGroupOutcomes(tr);
        } else {
          tr.outcome = "Pasveiko";
        }
        tr.outcome_updated_at = nowIso;
      }
      persist(STORE_T, tDb);
      if(typeof renderT === "function") renderT();
      renderA();
      renderPostImportOutcomeReview(farmId, importedNumbers);
    };
    okBox.appendChild(confirmAll);
    body.appendChild(okBox);
  }
}

if($("animal-outcome-review-close")){
  $("animal-outcome-review-close").onclick = () => $("animal-outcome-review")?.classList.add("hidden");
}
if($("animal-card-close")){
  $("animal-card-close").onclick = () => { activeAnimalCardKey = ""; activeReproFormType = ""; $("animal-card-section")?.classList.add("hidden"); renderA(); };
}
if($("animal-card-quick-jump")){
  const jumpInp = $("animal-card-quick-jump");
  const jumpList = $("animal-card-quick-list");
  let jumpMatches = [];
  const updateJumpList = () => {
    if(!jumpList) return;
    const q = norm(jumpInp.value).toLowerCase();
    if(!q){
      jumpMatches = [];
      jumpList.classList.add("hidden");
      jumpList.textContent = "";
      return;
    }
    const db = loadA();
    const curAnimal = activeAnimalCardKey ? db.animals[activeAnimalCardKey] : null;
    const curFarm = curAnimal?.farm_id || "";
    const entries = Object.entries(db.animals || {});
    const matches = entries.filter(([, a]) => {
      if(!a) return false;
      const hay = `${a.number || ""} ${a.name || ""} ${getAnimalPen(a)}`.toLowerCase();
      return hay.includes(q);
    });
    matches.sort(([, a], [, b]) => {
      const fa = curFarm && a.farm_id === curFarm ? 0 : 1;
      const fb = curFarm && b.farm_id === curFarm ? 0 : 1;
      if(fa !== fb) return fa - fb;
      const ea = String(a.number || "").toLowerCase().endsWith(q) ? 0 : 1;
      const eb = String(b.number || "").toLowerCase().endsWith(q) ? 0 : 1;
      if(ea !== eb) return ea - eb;
      return String(a.number || "").localeCompare(String(b.number || ""));
    });
    jumpMatches = matches.slice(0, 8);
    jumpList.textContent = "";
    if(!jumpMatches.length){
      jumpList.appendChild(el("div", "Gyvulys nerastas", "mut"));
      jumpList.children[0].style.padding = "7px 10px";
    } else {
      const reproApi = window.vetAnimalRepro;
      for(const [k, a] of jumpMatches){
        const btn = el("button", "", "ac-jump-item");
        btn.type = "button";
        const disp = typeof shortAnimalNumber === "function" ? shortAnimalNumber(a.number) : a.number;
        const left = el("span");
        left.appendChild(el("b", disp));
        if(a.name) left.appendChild(document.createTextNode(" " + a.name));
        btn.appendChild(left);
        const rTxt = reproApi ? reproApi.formatReproTableBadge(reproApi.computeReproSummary(a)) : "";
        if(rTxt) btn.appendChild(el("span", rTxt, "mut"));
        btn.onclick = () => openAnimalCard(k);
        jumpList.appendChild(btn);
      }
    }
    jumpList.classList.remove("hidden");
  };
  jumpInp.oninput = updateJumpList;
  jumpInp.onkeydown = (e) => {
    if(e.key === "Enter" && jumpMatches.length){
      e.preventDefault();
      openAnimalCard(jumpMatches[0][0]);
    } else if(e.key === "Escape" && jumpList){
      jumpList.classList.add("hidden");
    }
  };
}
if($("animal-card-quick-tags") && typeof $("animal-card-quick-tags").querySelectorAll === "function"){
  for(const btn of $("animal-card-quick-tags").querySelectorAll("[data-tag]")){
    btn.onclick = () => {
      const inp = $("animal-card-tags");
      const tag = norm(btn.getAttribute ? btn.getAttribute("data-tag") : (btn.dataset?.tag || ""));
      if(!inp || !tag) return;
      const existing = norm(inp.value).split(/[,;]+/).map(s => norm(s)).filter(Boolean);
      const existsIdx = existing.findIndex(x => x.toLowerCase() === tag.toLowerCase());
      if(existsIdx >= 0) existing.splice(existsIdx, 1);
      else existing.push(tag);
      inp.value = existing.join(", ");
    };
  }
}
if($("animal-card-save-meta")){
  $("animal-card-save-meta").onclick = () => {
    if(!activeAnimalCardKey) return;
    const db = loadA(), animal = db.animals[activeAnimalCardKey];
    if(!animal) return;
    const wRaw = String($("animal-card-weight")?.value || "").replace(",", ".").trim();
    const wNum = wRaw === "" ? null : Number(wRaw);
    if(wRaw !== "" && (!Number.isFinite(wNum) || wNum <= 0)){
      $("animal-card-meta-msg").textContent = "Svoris turi būti teigiamas skaičius.";
      return;
    }
    const penVal = norm($("animal-card-pen")?.value || "");
    animal.pen = penVal;
    animal.cardMeta = {
      ...(animal.cardMeta || {}),
      weightKg: wNum,
      pen: penVal,
      tags: norm($("animal-card-tags")?.value || ""),
      status: $("animal-card-status")?.value || "",
      notes: norm($("animal-card-notes")?.value || ""),
      updated_at: new Date().toISOString()
    };
    persist(STORE_A, db);
    syncAnimalPenToDailyTasks(animal.number, penVal);
    renderAnimalCard(activeAnimalCardKey);
    if($("animal-card-meta-msg")) $("animal-card-meta-msg").textContent = "Išsaugota.";
    renderA();
  };
}
if($("animal-card-new-treat")){
  $("animal-card-new-treat").onclick = () => {
    if(!activeAnimalCardKey) return;
    const db = loadA(), animal = db.animals[activeAnimalCardKey];
    if(!animal) return;
    if(typeof switchTab === "function") switchTab("treat");
    if($("t-farm") && animal.farm_id){
      $("t-farm").value = animal.farm_id;
      if(typeof syncTreatForm === "function") syncTreatForm();
    }
    if(typeof window.selectAnimalForNewTreatment === "function"){
      window.selectAnimalForNewTreatment(activeAnimalCardKey);
    }
  };
}
if($("animal-card-print")){
  $("animal-card-print").onclick = () => {
    if(!activeAnimalCardKey) return;
    const db = loadA(), animal = db.animals[activeAnimalCardKey];
    if(!animal || !$("print-sheet")) return;
    const history = typeof loadT === "function" ? treatmentsForAnimal(loadT().treatments || [], animal) : [];
    const cm = animal.cardMeta || {};
    const penVal = getAnimalPen(animal);
    const reproApi = window.vetAnimalRepro;
    const repSum = reproApi ? reproApi.computeReproSummary(animal) : null;
    const hSum = reproApi ? reproApi.computeAnimalHealthSummary(history, undefined, animal.number) : null;

    let reproHtml = "";
    if(repSum && repSum.applicable && (repSum.statusCode !== "none" || repSum.lactation !== null)){
      const rParts = [`Būsena: <b>${esc(repSum.statusLabel)}</b>`];
      if(repSum.lactation !== null) rParts.push(`Laktacija: ${esc(repSum.lactation)}`);
      if(repSum.dim !== null) rParts.push(`DIM: ${esc(repSum.dim)} d.`);
      if(repSum.insemCount > 0) rParts.push(`Sėklinimai: ${esc(repSum.insemCount)}×`);
      if(repSum.daysPregnant !== null) rParts.push(`Veršingumas: ${esc(repSum.daysPregnant)} d.`);
      if(repSum.plannedPregCheckDate) rParts.push(`Patikra: ${esc(repSum.plannedPregCheckDate)}`);
      if(repSum.plannedDryOffDate) rParts.push(`Užtrūkinimas: ${esc(repSum.plannedDryOffDate)}`);
      if(repSum.expectedCalvingDate) rParts.push(`Plan. veršiavimasis: ${esc(repSum.expectedCalvingDate)}`);
      reproHtml = `<div class="p-meta"><b>Reprodukcija:</b> ${rParts.join(" • ")}</div>`;
      if(repSum.eventsDesc && repSum.eventsDesc.length){
        const evLines = repSum.eventsDesc.slice(0, 8).map(ev => {
          const det = reproApi.formatReproEventText(ev);
          return `${esc(ev.date)} ${esc(reproApi.EVENT_TYPES[ev.type]?.short || ev.type)}${det ? " (" + esc(det) + ")" : ""}`;
        });
        reproHtml += `<div class="p-meta"><b>Reprodukcijos įvykiai:</b> ${evLines.join("; ")}</div>`;
      }
    }

    let udderHtml = "";
    if(hSum && hSum.udderStats && hSum.udderStats.totalMastitis > 0){
      const u = hSum.udderStats;
      udderHtml = `<div class="p-meta"><b>Mastitų suvestinė (12 mėn. / iš viso):</b> KP ${u.KP.last12m}/${u.KP.total} • DP ${u.DP.last12m}/${u.DP.total} • KU ${u.KU.last12m}/${u.KU.total} • DU ${u.DU.last12m}/${u.DU.total}</div>`;
    }

    let html = `<div class="p-page">
      <h1>Gyvulio kortelė — ${esc(animal.number)}${animal.name ? " (" + esc(animal.name) + ")" : ""}</h1>
      <div class="p-meta">Laikytojas: <b>${esc(animal.holder || "–")}</b> • Rūšis: ${esc(animal.species || "–")} • Lytis: ${esc(animal.sex || "–")} • Veislė: ${esc(animal.breed || "–")} • Gim.: ${esc(animal.birth_date || "–")} (${esc(ageMonths(animal.birth_date) || "–")} mėn.) • Pasas: ${esc(animal.passport || "–")}${penVal ? ` • Gardas: ${esc(penVal)}` : ""}${cm.weightKg ? ` • Svoris: ${esc(cm.weightKg)} kg` : ""}${cm.tags ? ` • Žymos: ${esc(cm.tags)}` : ""}</div>
      ${cm.notes ? `<div class="p-meta"><b>Pastabos:</b> ${esc(cm.notes)}</div>` : ""}
      ${reproHtml}
      ${udderHtml}
      <table><thead><tr><th>Data</th><th>Nr.</th><th>Diagnozė</th><th>Vaistai ir dozavimas</th><th>Išlauka</th><th>Baigtis</th><th>Gydytojas</th></tr></thead><tbody>`;
    if(!history.length){
      html += `<tr><td colspan="7">Gydymų įrašų nėra.</td></tr>`;
    } else {
      const duPrint = window.vetDiagnosesUdder;
      for(const t of history){
        const medsTxt = typeof formatTreatmentMeds === "function" ? formatTreatmentMeds(t.meds, { omitWeight: true }) : "–";
        const whTxt = typeof formatTreatmentWithhold === "function" ? formatTreatmentWithhold(t) : (t.withhold || "–");
        const pQs = duPrint ? duPrint.normalizeUdderQuarters(t.udder_quarters || duPrint.parseUdderQuartersFromDiagnosis(t.diag)) : [];
        const rawBaseDiag = duPrint && pQs.length ? (duPrint.stripUdderQuartersFromDiagnosis(t.diag) || t.diag) : t.diag;
        const baseDiag = (pQs.length || /mastit/i.test(rawBaseDiag || ""))
          ? String(rawBaseDiag || "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim()
          : rawBaseDiag;
        const diagHtml = `${esc([baseDiag, t.state].filter(Boolean).join(" • ") || "–")}${duPrint && pQs.length ? duPrint.createUdderMiniSvgHtml(pQs, 18) : ""}`;
        html += `<tr><td>${esc(t.date || "")}</td><td>${esc(t.seq_no || "–")}</td><td>${diagHtml}</td><td>${esc(medsTxt)}</td><td>${esc(whTxt)}</td><td>${esc(t.outcome || "–")}</td><td>${esc(t.vet || "–")}</td></tr>`;
      }
    }
    html += `</tbody></table></div>`;
    $("print-sheet").innerHTML = html;
    window.print();
  };
}

let current=null;
$("file").onchange = async e=>{
  const f=e.target.files[0]; if(!f) return;
  $("fname").textContent=f.name; $("msgs").textContent=""; $("preview").classList.add("hidden"); current=null;
  try{
    const r=await parseDocx(f); r.fileName=f.name; current=r;
    const withNum=r.animals.filter(a=>a.number), seen={}, dups=new Set();
    withNum.forEach(a=>{ if(seen[a.number]) dups.add(a.number); seen[a.number]=1; });
    const noNum=r.animals.filter(a=>!a.number);
    $("head").textContent="";
    const lab={"laikytojas":"Laikytojas","valda":"Valda","banda":"Banda","asmens/įmonės kodas":"Asmens / įmonės kodas","tipas":"Tipas","rūšis":"Rūšis","laikytojo adresas":"Laikytojo adresas","įregistravimo data išregistravimo data":"Įregistravimo data","bandos adresas":"Bandos adresas"};
    for(const k of Object.keys(lab)) if(r.header[k]!==undefined){ const d=el("div"); d.appendChild(el("span",lab[k],"mut")); d.appendChild(document.createTextNode(r.header[k]||"–")); $("head").appendChild(d); }
    if(r.reportDate){ const d=el("div"); d.appendChild(el("span","Ataskaitos data","mut")); d.appendChild(document.createTextNode(r.reportDate)); $("head").appendChild(d); }
    $("checks").textContent="";
    msg($("checks"),"ok",`Perskaityta gyvulių: ${r.animals.length}. Su numeriu: ${withNum.length}.`);
    if(noNum.length) msg($("checks"),"warn",`${noNum.length} gyvuliai be numerio (pažymėti geltonai). Jie nebus išsaugoti, nes numeris yra gyvulio atpažinimo raktas.`);
    if(dups.size) msg($("checks"),"err",`Pasikartojantys numeriai: ${[...dups].join(", ")}. Išsaugoma tik paskutinė eilutė su tuo numeriu.`);
    if(!r.animals.length) msg($("checks"),"err","Lentelę radau, bet gyvulių eilučių joje nėra.");
    const previewRows = r.animals.map(a=>({...a, holder: r.header["laikytojas"]||""}));
    fillTable($("ptable"),previewRows,a=>!a.number?"warn":(dups.has(a.number)?"bad":""));
    $("save").disabled=!withNum.length; $("saveinfo").textContent=""; $("preview").classList.remove("hidden");
  }catch(err){ msg($("msgs"),"err","Nepavyko perskaityti failo: "+err.message); }
};
$("save").onclick = ()=>{
  if(!current) return;
  const db=loadA(), now=new Date().toISOString(); let added=0,updated=0;
  const holder = current.header["laikytojas"] || "Ūkis";
  const holding = current.header["valda"] || "";
  const fid = makeFarmId(holder, holding);
  const herd={farm_id:fid,holder,holding,herd:current.header["banda"]||"",holder_code:current.header["asmens/įmonės kodas"]||"",holder_address:current.header["laikytojo adresas"]||"",herd_address:current.header["bandos adresas"]||""};
  const oldFarm = db.farms[fid];
  db.farms[fid] = { id: fid, holder, holding, herd: herd.herd, holder_code: herd.holder_code, holder_address: herd.holder_address, herd_address: herd.herd_address, ...(oldFarm?.shortName ? { shortName: oldFarm.shortName } : {}) };
  const importedNums = new Set();
  for(const a of current.animals){
    if(!a.number) continue;
    importedNums.add(norm(a.number).toUpperCase());
    const aKey = fid + "::" + a.number;
    const old=db.animals[aKey];
    const rec={
      ...a,
      ...herd,
      ...(old?.cardMeta?{cardMeta:old.cardMeta}:{}),
      ...(old?.repro?{repro:old.repro}:{}),
      ...(old?.pen?{pen:old.pen}:{}),
      source:"ataskaita: "+current.fileName,
      report_date:current.reportDate,
      first_seen_at:old?old.first_seen_at:now,
      last_seen_at:now
    };
    delete rec.row_no; db.animals[aKey]=rec; old?updated++:added++;
  }
  try{ persist(STORE_A,db); }catch(e){ msg($("msgs"),"err","Nepavyko išsaugoti: "+e.message); return; }
  $("saveinfo").textContent=`Išsaugota ūkiui „${holder}“. Nauji: ${added}, atnaujinti: ${updated}.`;
  syncFarmSelectors();
  renderA();
  renderPostImportOutcomeReview(fid, importedNums);
};
function renderA(){
  const db = loadA();
  const reproApi = window.vetAnimalRepro;
  const todayStr = reproApi ? reproApi.todayIsoDate() : "";
  const all=Object.values(db.animals), q=norm($("q").value).toLowerCase(), ff=$("afarm-filter").value;
  const rows=all.filter(a=>{
    if(ff && a.farm_id!==ff) return false;
    if(!q) return true;
    if(SHOW.some(([k])=>String(a[k]||"").toLowerCase().includes(q))) return true;
    if(String(a.cardMeta?.tags||"").toLowerCase().includes(q)) return true;
    if(getAnimalPen(a).toLowerCase().includes(q)) return true;
    if(reproApi){
      const rSum = reproApi.computeReproSummary(a, todayStr);
      const rTxt = `${rSum.statusLabel} ${reproApi.formatReproTableBadge(rSum)}`.toLowerCase();
      if(rTxt.includes(q)) return true;
    }
    return false;
  }).sort((a,b)=>a.number.localeCompare(b.number));
  $("count").textContent=all.length?`(${rows.length} iš ${all.length})`:""; $("sempty").classList.toggle("hidden",rows.length>0); $("stable").classList.toggle("hidden",!rows.length);
  if(rows.length) fillTable($("stable"),rows,null,{withHistory:true});
}
$("q").oninput = renderA;
$("afarm-filter").onchange = renderA;

window.vetAnimalCards = Object.freeze({
  splitAnimalNumbers,
  isTreatmentOutcomeOpen,
  getTreatmentOutcomeForAnimal,
  isTreatmentOutcomeOpenForAnimal,
  summarizeGroupOutcomes,
  setTreatmentAnimalOutcome,
  treatmentsForAnimal,
  isTreatmentWithdrawalFinished,
  evaluateFarmTreatmentOutcomesAfterImport,
  calculateAnimalMedicineSpend,
  getAnimalPen,
  addAnimalReproEvent,
  deleteAnimalReproEvent,
  updateAnimalReproOptions,
  scheduleReproCheckupInDailyTasks,
  openAnimalCard,
  renderAnimalCard
});


