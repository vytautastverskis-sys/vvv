"use strict";
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const STORE_A = "vet_gyvuliai_v1", STORE_M = "vet_vaistai_v1", STORE_T = "vet_gydymai_v1", STORE_N = "vet_narkotiniai_v1", STORE_SUP = "vet_tiekejai_v1", KEYSTORE = "vet_api_key", VETSTORE = "vet_doctor_name", PROVIDER_STORE = "vet_provider_profile_v1";
if (typeof window !== "undefined") Object.assign(window, { STORE_A, STORE_M, STORE_T, STORE_N, STORE_SUP, KEYSTORE, VETSTORE, PROVIDER_STORE });
const MODEL = "claude-sonnet-5-5";
const VET_OWNER = "vet";

const KINDS = [
  "antibiotikas",
  "vakcina",
  "psichotropinis",
  "narkotinis",
  "hormoninis",
  "antiparazitinis (receptinis)",
  "receptinis",
  "antiparazitinis (nereceptinis)",
  "nereceptinis",
  "dezinfekcinis / biocidas",
  "rodenticidas (nuo graužikų)",
  "insekticidas (nuo vabzdžių)",
  "papildas / mineralai",
  "nagų priežiūra",
  "reprodukcija / sėklinimas",
  "diagnostika / testai",
  "ženklinimas",
  "priemonė",
  "įranga / instrumentas"
];
const STRICT_KINDS = new Set([
  "antibiotikas",
  "vakcina",
  "psichotropinis",
  "narkotinis",
  "hormoninis",
  "antiparazitinis (receptinis)",
  "receptinis"
]);

const RX_KINDS = new Set(["antibiotikas","vakcina","psichotropinis","hormoninis","antiparazitinis (receptinis)","receptinis"]);
const OTC_KINDS = new Set(["nereceptinis","antiparazitinis (nereceptinis)","antiparazitinis"]);
const GROUPS = [
  { id: "all", label: "Visi", title: "Visos prekės ir vaistai", kinds: null },
  { id: "rx", label: "Receptiniai vaistai", title: "Receptiniai veterinariniai vaistai (įskaitant psichotropinius)", kinds: RX_KINDS },
  { id: "otc", label: "Nereceptiniai", title: "Nereceptiniai veterinariniai vaistai", kinds: OTC_KINDS },
  { id: "narc", label: "Narkotiniai", title: "Narkotiniai vaistiniai preparatai (atskiras žurnalas)", kinds: new Set(["narkotinis"]) },
  { id: "biocides", label: "Biocidai", title: "Biocidiniai produktai (dezinfekantai, rodenticidai, insekticidai)", kinds: new Set(["dezinfekcinis / biocidas","rodenticidas (nuo graužikų)","insekticidas (nuo vabzdžių)"]) },
  { id: "other", label: "Ūkio ir darbo priemonės", title: "Ūkio ir darbo priemonės, papildai, įranga", kinds: new Set(["papildas / mineralai","nagų priežiūra","reprodukcija / sėklinimas","diagnostika / testai","ženklinimas","priemonė","įranga / instrumentas"]) }
];
const RX_OTC_KINDS = new Set(["antibiotikas","vakcina","psichotropinis","hormoninis","antiparazitinis (receptinis)","receptinis","nereceptinis","antiparazitinis (nereceptinis)","antiparazitinis"]);

function matchGroup(kind, grpId){
  if(!grpId || grpId==="all") return true;
  if(grpId==="rx_otc") return RX_OTC_KINDS.has(kind);
  const g = GROUPS.find(x=>x.id===grpId);
  return g && g.kinds ? g.kinds.has(kind) : true;
}
function groupTitle(grpId){
  if(grpId==="rx_otc") return "Receptiniai (įskaitant psichotropinius) ir nereceptiniai veterinariniai vaistai (VMVT 2 priedas)";
  const g = GROUPS.find(x=>x.id===grpId);
  return g ? g.title : "";
}

const PHARMA_GROUPS = [
  { id: "antimikrobinis", label: "Antibiotikas / antimikrobinis" },
  { id: "vakcina", label: "Vakcina / imunologinis" },
  { id: "antiparazitinis", label: "Antiparazitinis" },
  { id: "hormoninis", label: "Hormoninis" },
  { id: "nvnu_analgetikas", label: "Priešuždegiminis / analgetikas (NVNU)" },
  { id: "anestetikas_sedatyvas", label: "Anestetikas / sedatyvas" },
  { id: "vitaminai_mineralai", label: "Vitaminai / mineralai / papildas" },
  { id: "kitas_vaistas", label: "Kitas veterinarinis vaistas" },
  { id: "biocidas", label: "Biocidas / dezinfekantas / rodenticidas / insekticidas" },
  { id: "priemone", label: "Ūkio / darbo priemonė, diagnostika, įranga" }
];
const PRESCRIPTION_STATUSES = [
  { id: "receptinis", label: "Receptinis" },
  { id: "nereceptinis", label: "Nereceptinis" },
  { id: "netaikoma", label: "Netaikoma (biocidas / priemonė / papildas)" }
];
const PRESCRIPTION_STATUS_MAP = Object.fromEntries(PRESCRIPTION_STATUSES.map(x => [x.id, x.label]));
const RX_STATUSES = [
  { id: "receptinis", label: "Receptinis" },
  { id: "nereceptinis", label: "Nereceptinis" },
  { id: "tik_vet", label: "Tik veterinarijos gydytojui (receptinis)" },
  { id: "narkotinis", label: "Narkotinis (atskiras žurnalas)" },
  { id: "psichotropinis", label: "Psichotropinis (receptinis)" },
  { id: "netaikoma", label: "Netaikoma (biocidas / priemonė / papildas)" }
];
const PHARMA_GROUP_MAP = Object.fromEntries(PHARMA_GROUPS.map(x => [x.id, x.label]));
const RX_STATUS_MAP = Object.fromEntries(RX_STATUSES.map(x => [x.id, x.label]));

function isAntimicrobialAtcvet(atcvet){
  const s = String(atcvet || "").toUpperCase();
  if(!s) return false;
  return /\bQ(?:J01|J51|A07AA|G01AA|G51AA|P51AG)[A-Z0-9]*/.test(s);
}

function pharmaGroupFromAtcvet(atcvet){
  const s = String(atcvet || "").toUpperCase();
  if(!s) return "";
  if(isAntimicrobialAtcvet(s)) return "antimikrobinis";
  if(/\bQI[A-Z0-9]*/.test(s)) return "vakcina";
  if(/\bQP[A-Z0-9]*/.test(s)) return "antiparazitinis";
  if(/\bQ(?:G03|H)[A-Z0-9]*/.test(s)) return "hormoninis";
  if(/\bQM01[A-Z0-9]*/.test(s)) return "nvnu_analgetikas";
  if(/\bQN0(?:1|5)[A-Z0-9]*/.test(s)) return "anestetikas_sedatyvas";
  if(/\bQA1[12][A-Z0-9]*/.test(s)) return "vitaminai_mineralai";
  if(/\bQ[A-Z][0-9]{2}/.test(s)) return "kitas_vaistas";
  return "";
}

function rxStatusFromLegalText(legalText){
  const ls = String(legalText || "").toLowerCase();
  if(!ls.trim()) return "";
  if(/narkotin/.test(ls)) return "narkotinis";
  if(/psichotrop/.test(ls)) return "psichotropinis";
  if(/tik\s+veterin/.test(ls)) return "tik_vet";
  if(/nerecept|be\s+recept/.test(ls)) return "nereceptinis";
  if(/recept/.test(ls)) return "receptinis";
  return "";
}

function normalizeControlFlagValue(v){
  if(v === true || v === "true") return true;
  if(v === false || v === "false") return false;
  return null;
}

function normalizeControlFlags(flags){
  const f = flags && typeof flags === "object" ? flags : {};
  return {
    narkotinis: normalizeControlFlagValue(f.narkotinis),
    psichotropinis: normalizeControlFlagValue(f.psichotropinis),
    tik_vet: normalizeControlFlagValue(f.tik_vet)
  };
}

// Stage 2B: validate and derive legacy rxStatus from the 3-status model + 3 independent control flags.
// Official tik_vet is never forced to true solely because narkotinis is true.
function composeLegacyRxStatus(prescriptionStatus, controlFlags){
  const basic = new Set(["receptinis", "nereceptinis", "netaikoma"]);
  const ps = basic.has(prescriptionStatus) ? prescriptionStatus : "";
  const f = normalizeControlFlags(controlFlags);
  if(f.narkotinis === true && f.psichotropinis === true){
    return { error: "Preparatas negali būti vienu metu pažymėtas kaip narkotinis (II sąrašas) ir psichotropinis (III sąrašas). Patikrink oficialų medžiagų sąrašą." };
  }
  const requiresRx = f.narkotinis === true || f.psichotropinis === true || f.tik_vet === true;
  if(requiresRx && (ps === "nereceptinis" || ps === "netaikoma")){
    return { error: "Narkotiniai, psichotropiniai ir „tik veterinarijos gydytojui“ skirti preparatai yra receptiniai – pasirink receptiškumo statusą „Receptinis“." };
  }
  const effectivePrescriptionStatus = requiresRx ? "receptinis" : ps;
  let legacyRxStatus = effectivePrescriptionStatus;
  if(f.narkotinis === true) legacyRxStatus = "narkotinis";
  else if(f.psichotropinis === true) legacyRxStatus = "psichotropinis";
  else if(f.tik_vet === true) legacyRxStatus = "tik_vet";
  return {
    error: "",
    prescriptionStatus: effectivePrescriptionStatus,
    controlFlags: f,
    rxStatus: legacyRxStatus
  };
}

// Stage 1 / 2B: independent classification view. Legacy rxStatus/kind and stock
// routing remain compatible with all existing journals and 6 filter pills.
function independentControlClassification(card, legacyKind, legacyRxStatus){
  const c = card && typeof card === "object" ? card : {};
  const legacy = [legacyKind, legacyRxStatus, c.kind, c.rxStatus];
  const stored = normalizeControlFlags(c.controlFlags);
  const texts = [c.registryCatalog?.legal, c.registryLegal, c.leafletData?.legal_status, c.preparationDescription?.record?.legal?.name]
    .filter(x=>typeof x==="string" && x.trim());
  const plain = s=>String(s||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase();
  // Only affirmative, explicit labels are interpreted. No ATC-based inference.
  const negated = s=>/\b(?:ne\s*yra|nepriskiriam\w*|neturi\w*|nera|be)\s+(?:narkotin|psichotrop)/.test(s) ||
    /\b(?:nenarkotin|nepsichotrop)/.test(s) || /\b(?:narkotin|psichotrop)\w*[^;,.]*(?:neturi|nera|nepriskiriam)/.test(s);
  const textSaysControlled = type => texts.some(t=>{const s=plain(t);return !negated(s)&&new RegExp("\\b"+(type==="narkotinis"?"narkotin":"psichotrop")).test(s);});
  const textSaysVetOnly = texts.some(t=>/\btik\s+vet(?:erinarijos)?\.?\s*gydytoj/.test(plain(t)));
  const controlled = type=>legacy.includes(type)||stored[type]===true||textSaysControlled(type);
  const narcotic=controlled("narkotinis"), psychotropic=controlled("psichotropinis");
  const vetOnly=legacy.includes("tik_vet")||stored.tik_vet===true||c.leafletData?.vet_only===true||textSaysVetOnly;
  const flagConflict = (stored.narkotinis===false && textSaysControlled("narkotinis")) ||
    (stored.psichotropinis===false && textSaysControlled("psichotropinis")) ||
    (stored.tik_vet===false && textSaysVetOnly);
  const basic = new Set(["receptinis","nereceptinis","netaikoma"]);
  const explicitStored = basic.has(c.prescriptionStatus) ? c.prescriptionStatus : "";
  const previous = explicitStored || (basic.has(legacyRxStatus) ? legacyRxStatus : "");
  const fromText = texts.map(rxStatusFromLegalText).filter(t=>basic.has(t));
  const evidence = new Set([previous,...fromText].filter(Boolean));
  if(narcotic||psychotropic||vetOnly) evidence.add("receptinis");
  const conflict = evidence.size>1 || (narcotic&&psychotropic) || flagConflict;
  const prescriptionStatus = narcotic||psychotropic||vetOnly ? "receptinis" : conflict ? "" : [...evidence][0]||"";
  return {
    prescriptionStatus,
    // null = not established, not proof of absence.
    controlFlags:{
      narkotinis:narcotic?true:stored.narkotinis===false?false:null,
      psichotropinis:psychotropic?true:stored.psichotropinis===false?false:null,
      tik_vet:vetOnly?true:stored.tik_vet===false||c.leafletData?.vet_only===false?false:null
    },
    restrictKeeperTransfer:narcotic||vetOnly,
    classificationNeedsReview:conflict||!prescriptionStatus||texts.some(t=>negated(plain(t)))
  };
}

function formatClassificationStatus(cl){
  if(!cl) return "–";
  const baseLabel = { receptinis: "Receptinis", nereceptinis: "Nereceptinis", netaikoma: "Netaikoma" }[cl.prescriptionStatus] || "";
  const flags = cl.controlFlags || {};
  const parts = [];
  if(baseLabel) parts.push(baseLabel);
  if(flags.narkotinis === true) parts.push("Narkotinis (II sąr.)");
  if(flags.psichotropinis === true) parts.push("Psichotropinis (III sąr.)");
  if(flags.tik_vet === true) parts.push("Tik vet. gydytojui");
  if(parts.length) return parts.join(" • ");
  return cl.rxLabel || "Nenustatyta";
}

function extractCardAtcvet(card){
  if(!card || typeof card !== "object") return "";
  if(norm(card.atcvet)) return norm(card.atcvet);
  if(norm(card.leafletData?.atcvet)) return norm(card.leafletData.atcvet);
  const cls = card.preparationDescription?.record?.classif;
  if(Array.isArray(cls) && cls.length){
    return cls.map(c => norm(c?.value || c?.code || "")).filter(Boolean).join(", ");
  }
  return "";
}

function deriveClassification(itemOrKind, card){
  const k = typeof itemOrKind === "string"
    ? norm(itemOrKind)
    : norm(itemOrKind?.kind || card?.kind || "");
  const c = card && typeof card === "object" ? card : (typeof itemOrKind === "object" ? itemOrKind : null);

  let pharmaGroup = c && PHARMA_GROUP_MAP[c.pharmaGroup] ? c.pharmaGroup : "";
  let rxStatus = c && RX_STATUS_MAP[c.rxStatus] ? c.rxStatus : "";
  const atcvet = extractCardAtcvet(c);

  if(!pharmaGroup){
    const fromAtc = pharmaGroupFromAtcvet(atcvet);
    if(fromAtc) pharmaGroup = fromAtc;
    else if(k === "antibiotikas") pharmaGroup = "antimikrobinis";
    else if(k === "vakcina") pharmaGroup = "vakcina";
    else if(k === "hormoninis") pharmaGroup = "hormoninis";
    else if(k.startsWith("antiparazitinis")) pharmaGroup = "antiparazitinis";
    else if(k === "narkotinis" || k === "psichotropinis") pharmaGroup = "anestetikas_sedatyvas";
    else if(k === "dezinfekcinis / biocidas" || k === "rodenticidas (nuo graužikų)" || k === "insekticidas (nuo vabzdžių)") pharmaGroup = "biocidas";
    else if(k === "papildas / mineralai") pharmaGroup = "vitaminai_mineralai";
    else if(k === "receptinis" || k === "nereceptinis") pharmaGroup = "kitas_vaistas";
    else if(k) pharmaGroup = "priemone";
  }

  if(!rxStatus){
    if(c?.controlFlags?.narkotinis === true || k === "narkotinis") rxStatus = "narkotinis";
    else if(c?.controlFlags?.psichotropinis === true || k === "psichotropinis") rxStatus = "psichotropinis";
    else if(c?.controlFlags?.tik_vet === true || c?.leafletData?.vet_only === true) rxStatus = "tik_vet";
    else if(c && PRESCRIPTION_STATUS_MAP[c.prescriptionStatus]) rxStatus = c.prescriptionStatus;
    else if(k === "antiparazitinis (nereceptinis)" || k === "nereceptinis") rxStatus = "nereceptinis";
    else if(RX_KINDS.has(k)) rxStatus = "receptinis";
    else if(pharmaGroup === "biocidas" || pharmaGroup === "priemone" || pharmaGroup === "vitaminai_mineralai") rxStatus = "netaikoma";
    else {
      rxStatus = rxStatusFromLegalText(c?.leafletData?.legal_status || c?.preparationDescription?.record?.legal?.name || "");
    }
  }

  const independent = independentControlClassification(c, k, rxStatus);
  const out = {
    pharmaGroup,
    pharmaLabel: PHARMA_GROUP_MAP[pharmaGroup] || "",
    rxStatus,
    rxLabel: RX_STATUS_MAP[rxStatus] || "",
    ...independent,
    atcvet
  };
  out.statusLabel = formatClassificationStatus(out);
  return out;
}

function syncLegacyKindFromClassification(pharmaGroup, rxStatus, fallbackKind){
  const fb = norm(fallbackKind);
  if(rxStatus === "narkotinis") return "narkotinis";
  if(rxStatus === "psichotropinis") return "psichotropinis";
  if(pharmaGroup === "biocidas"){
    return ["dezinfekcinis / biocidas", "rodenticidas (nuo graužikų)", "insekticidas (nuo vabzdžių)"].includes(fb) ? fb : "dezinfekcinis / biocidas";
  }
  if(pharmaGroup === "priemone"){
    return ["nagų priežiūra", "reprodukcija / sėklinimas", "diagnostika / testai", "ženklinimas", "priemonė", "įranga / instrumentas"].includes(fb) ? fb : "priemonė";
  }
  if(pharmaGroup === "vitaminai_mineralai" && (!rxStatus || rxStatus === "netaikoma")) return "papildas / mineralai";
  if(pharmaGroup === "antimikrobinis") return "antibiotikas";
  if(pharmaGroup === "vakcina") return "vakcina";
  if(pharmaGroup === "hormoninis") return "hormoninis";
  if(pharmaGroup === "antiparazitinis"){
    return rxStatus === "nereceptinis" ? "antiparazitinis (nereceptinis)" : "antiparazitinis (receptinis)";
  }
  if(rxStatus === "nereceptinis") return "nereceptinis";
  if(rxStatus === "receptinis" || rxStatus === "tik_vet") return "receptinis";
  if(fb === "narkotinis" || fb === "psichotropinis") return "receptinis";
  return fb || "receptinis";
}

function formatClassificationBadge(itemOrKind, card){
  const cl = deriveClassification(itemOrKind, card);
  const parts = [];
  if(cl.pharmaLabel) parts.push(cl.pharmaLabel);
  if(cl.statusLabel && cl.prescriptionStatus !== "netaikoma") parts.push(cl.statusLabel);
  if(cl.atcvet) parts.push(`ATCvet: ${cl.atcvet}`);
  return parts.join(" • ");
}

let sTab = "all", jTab = "all", jdTab = "all";

const $ = id=>document.getElementById(id);
const norm = s => (s||"").replace(/\s+/g," ").trim();
const key = s => norm(s).toLowerCase().replace(/[|.]/g,"").replace(/\s+/g," ").trim();
function el(tag,txt,cls){const e=document.createElement(tag); if(txt!==undefined&&txt!==null) e.textContent=txt; if(cls) e.className=cls; return e;}
function msg(box,cls,txt){box.appendChild(el("div",txt,"msg "+cls));}
function tableOf(tbl,heads,rows,rowCls){
  tbl.textContent=""; const hr=el("tr"); heads.forEach(h=>hr.appendChild(el("th",h))); const th=el("thead"); th.appendChild(hr); tbl.appendChild(th);
  const tb=el("tbody"); for(const r of rows){ const tr=el("tr"); const c=rowCls?rowCls(r):""; if(c) tr.className=c.cls||""; r.cells.forEach(x=>tr.appendChild(el("td",x))); tb.appendChild(tr); } tbl.appendChild(tb);
}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const fmtQ=q=>String(Number((+q).toFixed(3)));
const isPieceUnit=u=>/^(vnt\.?|flak\.?|but\.?|butel\.?|pak\.?|dėž\.?|dez\.?|tub\.?|švirkšt\.?|svirkst\.?|pcs\.?|unit)$/i.test(String(u||"").trim());
const isMeasureUnit=u=>/^(ml|g|l|kg)$/i.test(String(u||"").trim());
function fmtStockWithPacks(qty, unit, packSize, packUnit){
  const q=Number(qty);
  const u=String(unit||"").trim();
  if(!Number.isFinite(q)) return `${qty??""} ${u}`.trim();
  const base=`${fmtQ(q)} ${u}`.trim();
  const ps=Number(packSize);
  const pu=String(packUnit||"").trim().toLowerCase();
  if(!Number.isFinite(ps) || ps<=0 || !pu || u.toLowerCase()!==pu || q<=0) return base;
  const full=Math.floor((q+1e-9)/ps);
  const rem=Number((q-full*ps).toFixed(3));
  const hasRem=rem>0.001;
  if(full>0 && hasRem) return `${base} (${full} piln. + ${fmtQ(rem)} ${u} praimt.)`;
  if(full>0) return `${base} (${full} piln.)`;
  return `${base} (praimt.)`;
}
const num=v=>{ if(v===null||v===undefined||v==="") return NaN; return +String(v).replace(",","."); };
// Private, session-only informational cost display. Never use these helpers in official reports.
let privateCostsVisible=false;
function privateCostNumber(v){return v===null||v===undefined||v===""?NaN:Number(v);}
function privateBatchUnitCost(db,batch){
  if(!batch)return null;
  const incoming=(db.movements||[]).filter(m=>m.type==="užpajamavimas"&&m.batch===batch.id);
  if(!incoming.length)return null;
  let quantity=0,total=0;
  for(const m of incoming){
    const q=privateCostNumber(m.qty),net=privateCostNumber(m.line_net),price=privateCostNumber(m.unit_price);
    if(!(q>0)||String(m.unit||"").toLowerCase()!==String(batch.unit||"").toLowerCase())return null;
    // Older prices were rounded after conversion; reject contradictory historic quantities.
    if(!m.invoice_original&&Number.isFinite(net)&&Number.isFinite(price)&&Math.abs(q*price-net)>Math.max(.02,q*.00005+.005))return null;
    const value=Number.isFinite(net)?net:Number.isFinite(price)?q*price:NaN;
    if(!Number.isFinite(value)||value<0)return null;
    quantity+=q;total+=value;
  }
  if(!Number.isFinite(Number(batch.qty_received))||Math.abs(quantity-Number(batch.qty_received))>.001)return null;
  return total/quantity;
}
function privateCostFmt(n,unit=false){
  return Number.isFinite(n)?n.toLocaleString("lt-LT",{minimumFractionDigits:2,maximumFractionDigits:unit?6:2})+" €":"Nežinoma";
}
function privateTreatmentCost(db,rows){
  let total=0,unknown=false,selected=0;
  for(const row of rows){
    if(!row.batchId&&!row.qty)continue;
    const q=privateCostNumber(row.qty),price=privateBatchUnitCost(db,db.batches[row.batchId]);
    selected++;
    if(!(q>0)||price===null){unknown=true;continue;}
    total+=q*price;
  }
  return {total,unknown,selected};
}
function wirePrivateCostToggle(id,refresh){
  const button=$(id);if(!button)return;
  button.textContent=privateCostsVisible?"◉ Slėpti kainas":"◉ Rodyti kainas";
  button.setAttribute("aria-pressed",String(privateCostsVisible));
  button.onclick=()=>{
    privateCostsVisible=!privateCostsVisible;
    refresh();
    // Refresh all private views immediately, without changing any persisted data.
    if(id!=="stock-cost-toggle"&&typeof renderM==="function")renderM();
    if(id!=="t-cost-toggle"&&typeof renderTreatMedRows==="function")renderTreatMedRows();
    if(id!=="animal-card-cost-toggle"&&typeof renderAnimalCard==="function"&&typeof activeAnimalCardKey==="string"&&activeAnimalCardKey)renderAnimalCard(activeAnimalCardKey);
    if(id!=="farms-cost-toggle"&&typeof renderFarmsTable==="function")renderFarmsTable();
  };
}
const SUPPLY_EXPENSE_KINDS = new Set([
  "nagų priežiūra",
  "reprodukcija / sėklinimas",
  "diagnostika / testai",
  "ženklinimas",
  "priemonė",
  "įranga / instrumentas"
]);
function isSupplyKind(kind, pharmaGroup){
  if(pharmaGroup === "priemone") return true;
  return SUPPLY_EXPENSE_KINDS.has(norm(kind || "").toLowerCase());
}
function summarizeSupplyExpensesByOwner(mDb){
  const byOwner = new Map();
  const list = Array.isArray(mDb?.supplyExpenses) ? mDb.supplyExpenses : [];
  for(const item of list){
    if(!item) continue;
    const ow = item.owner || VET_OWNER;
    if(!byOwner.has(ow)) byOwner.set(ow, { total: 0, count: 0, unknown: false, items: [] });
    const entry = byOwner.get(ow);
    entry.count++;
    entry.items.push(item);
    const val = item.total_net !== null && item.total_net !== undefined && item.total_net !== "" ? Number(item.total_net) : NaN;
    if(Number.isFinite(val) && val >= 0) entry.total += val;
    else entry.unknown = true;
  }
  for(const entry of byOwner.values()){
    entry.total = Math.round(entry.total * 100) / 100;
    entry.items.sort((a, b) => String(b.date || b.at || "").localeCompare(String(a.date || a.at || "")));
  }
  return byOwner;
}
function migrateStockSuppliesToExpenses(mDb){
  const res = { movedBatches: 0, movedExpenses: 0, skippedUsed: 0, totalNet: 0 };
  if(!mDb || !mDb.batches) return res;
  if(!Array.isArray(mDb.movements)) mDb.movements = [];
  if(!Array.isArray(mDb.supplyExpenses)) mDb.supplyExpenses = [];
  const usedBatchIds = new Set(
    mDb.movements
      .filter(m => m && m.batch && m.type && m.type !== "užpajamavimas")
      .map(m => m.batch)
  );
  const movedMovementIds = new Set();
  const now = new Date().toISOString();
  for(const [bk, b] of Object.entries(mDb.batches)){
    if(!b) continue;
    const card = b.med_key ? mDb.catalog?.[b.med_key] : null;
    if(!isSupplyKind(b.kind, card?.pharmaGroup)) continue;
    if(usedBatchIds.has(bk)){
      res.skippedUsed++;
      continue;
    }
    const receipts = mDb.movements.filter(m => m && m.type === "užpajamavimas" && m.batch === bk);
    if(receipts.length){
      for(const m of receipts){
        const ln = m.line_net !== null && m.line_net !== undefined && m.line_net !== "" ? Number(m.line_net) : NaN;
        const iq = m.invoice_qty !== null && m.invoice_qty !== undefined && m.invoice_qty !== "" ? Number(m.invoice_qty) : NaN;
        const ip = m.invoice_unit_price !== null && m.invoice_unit_price !== undefined && m.invoice_unit_price !== "" ? Number(m.invoice_unit_price) : NaN;
        const up = m.unit_price !== null && m.unit_price !== undefined && m.unit_price !== "" ? Number(m.unit_price) : NaN;
        const mq = Number(m.qty);
        let totalNet = null;
        if(Number.isFinite(ln) && ln >= 0) totalNet = Math.round(ln * 100) / 100;
        else if(Number.isFinite(iq) && Number.isFinite(ip) && iq > 0 && ip >= 0) totalNet = Math.round(iq * ip * 100) / 100;
        else if(Number.isFinite(mq) && Number.isFinite(up) && mq > 0 && up >= 0) totalNet = Math.round(mq * up * 100) / 100;
        mDb.supplyExpenses.push({
          id: typeof uid === "function" ? uid() : `sup_${Date.now()}_${Math.random().toString(36).slice(2,7)}`,
          at: m.at || now,
          date: m.invoice?.date || m.received_at || (typeof todayStr === "function" ? todayStr() : ""),
          received_at: m.received_at || "",
          owner: m.owner || b.owner || VET_OWNER,
          supplier: m.invoice?.supplier || "",
          supplier_id: m.invoice?.supplier_id || "",
          supplier_code: m.invoice?.supplier_code || "",
          invoice_number: m.invoice?.number || "",
          name: norm(m.invoice_name || m.name || b.name || ""),
          kind: m.kind || b.kind || "priemonė",
          qty: Number.isFinite(iq) ? iq : (Number.isFinite(mq) ? mq : null),
          unit: norm(m.invoice_unit || m.unit || b.unit || "vnt."),
          unit_price_net: Number.isFinite(ip) ? ip : (Number.isFinite(up) ? up : null),
          total_net: totalNet,
          source: m.source || "perkelta iš likučių"
        });
        movedMovementIds.add(m.id);
        res.movedExpenses++;
        if(Number.isFinite(totalNet)) res.totalNet += totalNet;
      }
    } else {
      mDb.supplyExpenses.push({
        id: typeof uid === "function" ? uid() : `sup_${Date.now()}_${Math.random().toString(36).slice(2,7)}`,
        at: b.created_at || now,
        date: (b.created_at || "").slice(0, 10) || (typeof todayStr === "function" ? todayStr() : ""),
        received_at: "",
        owner: b.owner || VET_OWNER,
        supplier: "",
        supplier_id: "",
        supplier_code: "",
        invoice_number: "",
        name: norm(b.name || ""),
        kind: b.kind || "priemonė",
        qty: Number.isFinite(Number(b.qty_received)) ? Number(b.qty_received) : Number(b.qty_left || 0),
        unit: norm(b.unit || "vnt."),
        unit_price_net: null,
        total_net: null,
        source: "perkelta iš likučių"
      });
      res.movedExpenses++;
    }
    delete mDb.batches[bk];
    res.movedBatches++;
  }
  if(movedMovementIds.size){
    mDb.movements = mDb.movements.filter(m => !m || !movedMovementIds.has(m.id));
  }
  res.totalNet = Math.round(res.totalNet * 100) / 100;
  return res;
}
const todayStr=()=>{const d=new Date(),p=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate());};
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

/* ---------- skirtukai ---------- */
window.switchTab = function(tabName){
  document.querySelectorAll("#main-nav button").forEach(x=>x.classList.toggle("on",x.dataset.tab===tabName));
  for(const t of ["animals","meds","treat","daily","narc","biocides","settings"]){
    const elTab = $("tab-"+t);
    if(elTab) elTab.classList.toggle("hidden",t!==tabName);
  }
  if(tabName==="treat"){ syncTreatForm(); renderT(); }
  if(tabName==="daily" && typeof renderDailyTasksTab === "function"){ renderDailyTasksTab(); }
  if(tabName==="narc"){ renderN(); }
  if(tabName==="biocides"){ renderBio(); }
  if(tabName==="settings"){ renderSuppliersTable(); }
};

for(const selId of ["skind","uzkind"]){
  const sel=$(selId);
  for(const k of KINDS){ const o=el("option",k); o.value=k; sel.appendChild(o); }
}

function renderPills(containerId, activeId, items, onPick){
  const box = $(containerId); box.textContent = "";
  for(const g of GROUPS){
    if(g.id === "biocides" || g.id === "narc") continue;
    const cnt = items.filter(x => matchGroup(x.kind, g.id)).length;
    const b = el("button", `${g.label} (${cnt})`, g.id === activeId ? "on" : "");
    b.type = "button";
    b.onclick = () => onPick(g.id);
    box.appendChild(b);
  }
}

/* ---------- saugykla ir ūkių migracija ---------- */
function makeFarmId(holder, holding){
  const h = key(holding), n = key(holder);
  return h ? ("f_" + h) : (n ? ("f_" + n) : "f_default");
}
function loadA(){
  let raw;
  try{ raw = JSON.parse(localStorage.getItem(STORE_A)) || {}; }catch(e){ raw = {}; }
  const farms = raw.farms || {};
  const animals = raw.animals || {};
  let changed = false;
  for(const [k, a] of Object.entries(animals)){
    if(!a.farm_id){
      const fid = makeFarmId(a.holder, a.holding);
      a.farm_id = fid;
      if(!farms[fid]) farms[fid] = { id: fid, holder: a.holder || "Ūkis", holding: a.holding || "", herd: a.herd || "", holder_code: a.holder_code || "", holder_address: a.holder_address || "", herd_address: a.herd_address || "" };
      changed = true;
    }
    if(k === a.number && a.farm_id){
      const newKey = a.farm_id + "::" + a.number;
      if(!animals[newKey]){ animals[newKey] = a; delete animals[k]; changed = true; }
    }
  }
  const db = { farms, animals };
  if(changed) persist(STORE_A, db);
  return db;
}
function loadM(){
  let m;
  try{ m = JSON.parse(localStorage.getItem(STORE_M)) || {}; }catch(e){ m = {}; }
  return {
    catalog: m.catalog || {},
    batches: m.batches || {},
    movements: m.movements || [],
    wasteLog: Array.isArray(m.wasteLog) ? m.wasteLog : [],
    paraiskos: Array.isArray(m.paraiskos) ? m.paraiskos : [],
    monthlyArchives: Array.isArray(m.monthlyArchives) ? m.monthlyArchives : []
  };
}
function loadT(){
  let t;
  try{ t = JSON.parse(localStorage.getItem(STORE_T)) || {}; }catch(e){ t = {}; }
  return {
    treatments: t.treatments || [],
    prescriptions: Array.isArray(t.prescriptions) ? t.prescriptions : [],
    ...(t.dailyTasks && typeof t.dailyTasks === "object" ? { dailyTasks: t.dailyTasks } : {})
  };
}
function loadProviderProfile(){
  let p;
  try{ p = JSON.parse(localStorage.getItem(PROVIDER_STORE)) || {}; }catch(e){ p = {}; }
  if(!p || typeof p !== "object" || Array.isArray(p)) p = {};
  return {
    providerName: norm(p.providerName),
    providerCode: norm(p.providerCode),
    providerPhone: norm(p.providerPhone),
    providerLicense: norm(p.providerLicense)
  };
}
function saveProviderProfile(data){
  const p = data && typeof data === "object" ? data : {};
  const clean = {
    providerName: norm(p.providerName),
    providerCode: norm(p.providerCode),
    providerPhone: norm(p.providerPhone),
    providerLicense: norm(p.providerLicense)
  };
  localStorage.setItem(PROVIDER_STORE, JSON.stringify(clean));
  return clean;
}
function loadN(){
  let n;
  try{ n = JSON.parse(localStorage.getItem(STORE_N)) || {}; }catch(e){ n = {}; }
  return { pending: n.pending || [], rejected: n.rejected || [], corrections: n.corrections || [], dismissedAlerts: n.dismissedAlerts || [], withdrawals: n.withdrawals || [] };
}
function loadSuppliers(){
  let raw;
  try{ raw = JSON.parse(localStorage.getItem(STORE_SUP)) || []; }catch(e){ raw = []; }
  return Array.isArray(raw) ? raw.filter(s=>s&&s.id&&s.name&&s.company_code) : [];
}
function supplierCodeKey(code){ return norm(code).toLowerCase().replace(/[^a-z0-9]/g,""); }
function saveSupplierRecord(data){
  const name=norm(data.name), company_code=norm(data.company_code);
  if(!name) throw new Error("Įrašyk įmonės pavadinimą.");
  if(!company_code) throw new Error("Įrašyk įmonės kodą.");
  const suppliers=loadSuppliers(), codeKey=supplierCodeKey(company_code);
  if(!codeKey) throw new Error("Įmonės kode turi būti bent vienas skaitmuo arba raidė.");
  const duplicate=suppliers.find(s=>supplierCodeKey(s.company_code)===codeKey&&s.id!==data.id);
  if(duplicate) throw new Error(`Tiekėjas su šiuo įmonės kodu jau yra sąraše: ${duplicate.name}.`);
  const existing=data.id ? suppliers.find(s=>s.id===data.id) : null;
  if(data.id&&!existing) throw new Error("Redaguojama tiekėjo kortelė nerasta. Atnaujink puslapį ir bandyk dar kartą.");
  const supplier={
    id: existing ? existing.id : uid(),
    name,
    company_code,
    vat_code: norm(data.vat_code),
    address: norm(data.address),
    phone: norm(data.phone),
    email: norm(data.email),
    notes: norm(data.notes),
    created_at: existing ? (existing.created_at||new Date().toISOString()) : new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  const index=suppliers.findIndex(s=>s.id===supplier.id);
  if(index<0) suppliers.push(supplier); else suppliers[index]=supplier;
  persist(STORE_SUP,suppliers);
  return supplier;
}
function renderSuppliersTable(){
  const table=$("supplier-table");
  if(!table) return;
  const suppliers=loadSuppliers().slice().sort((a,b)=>a.name.localeCompare(b.name));
  table.textContent="";
  const heads=["Įmonės pavadinimas","Įmonės kodas","PVM kodas","Adresas","Kontaktai","Pastabos","Veiksmai"];
  const hr=el("tr"); heads.forEach(x=>hr.appendChild(el("th",x)));
  const thead=el("thead"); thead.appendChild(hr); table.appendChild(thead);
  const tbody=el("tbody");
  for(const s of suppliers){
    const tr=el("tr");
    [s.name,s.company_code,s.vat_code||"–",s.address||"–",[s.phone,s.email].filter(Boolean).join(" / ")||"–",s.notes||"–"].forEach(x=>tr.appendChild(el("td",x)));
    const td=el("td"), edit=el("button","Redaguoti","sec");
    edit.type="button"; edit.style.padding="3px 8px"; edit.style.fontSize=".82rem";
    edit.onclick=()=>fillSupplierForm(s);
    td.appendChild(edit); tr.appendChild(td); tbody.appendChild(tr);
  }
  if(!suppliers.length){
    const tr=el("tr"), td=el("td","Tiekėjų kortelių dar nėra.");
    td.colSpan=heads.length; tr.appendChild(td); tbody.appendChild(tr);
  }
  table.appendChild(tbody);
}
function persist(k,db){ localStorage.setItem(k, JSON.stringify(db)); if(typeof window.vetQueueSync==="function") window.vetQueueSync(k, db); }
function persistMany(entries){
  const previous = entries.map(([store]) => [store, localStorage.getItem(store)]);
  try{
    for(const [store, db] of entries) localStorage.setItem(store, JSON.stringify(db));
  }catch(e){
    const restoreErrors = [];
    for(let i=previous.length-1;i>=0;i--){
      const [store, value] = previous[i];
      try{
        if(value === null) localStorage.removeItem(store);
        else localStorage.setItem(store, value);
      }catch(restoreError){
        restoreErrors.push(`${store}: ${restoreError.message}`);
      }
    }
    if(restoreErrors.length) throw new Error(`Nepavyko išsaugoti (${e.message}), o ankstesnių duomenų atkūrimas nepavyko: ${restoreErrors.join("; ")}`);
    throw e;
  }
  if(typeof window.vetQueueSync==="function") for(const [store, db] of entries) window.vetQueueSync(store, db);
}
function pendingNarcQty(batchId, pending = loadN().pending){
  return pending.filter(p => p.batchId === batchId).reduce((sum, p) => sum + num(p.qty), 0);
}
function availableQty(batch, pending = loadN().pending){
  const reserved = batch.kind === "narkotinis" ? pendingNarcQty(batch.id, pending) : 0;
  return Math.max(0, Math.round((batch.qty_left - reserved) * 1000) / 1000);
}

function farmDisplayName(f){
  if(!f) return "";
  const sn = norm(f.shortName || "");
  if(sn) return sn;
  return (f.holder || "") + (f.holding ? " (" + f.holding + ")" : "");
}

function shortAnimalNumber(raw){
  const s = norm(raw || "");
  if(!s) return "";
  return s.replace(/\bLT0000(?=\d)/gi, "");
}

function abbreviateBreed(breed){
  const raw = norm(breed || "");
  if(!raw) return "";
  if(/^[A-ZĄČĘĖĮŠŲŪŽ0-9]{1,4}$/.test(raw)) return raw;
  const words = raw
    .replace(/[()[\],.;:/\\-]+/g, " ")
    .split(/\s+/)
    .map(w => w.trim())
    .filter(w => w && !/^[x×]$/i.test(w));
  if(!words.length) return raw;
  return words.map(w => w[0].toLocaleUpperCase("lt")).join("");
}

const VET_SHORT_NAME_STORE = "vet_warehouse_short_name_v1";
function vetWarehouseDisplayName(){
  try{
    const sn = norm(localStorage.getItem(VET_SHORT_NAME_STORE) || "");
    if(sn) return sn;
  }catch(_){}
  return "Mano (veterinaro) sandėlis";
}

function ownerLabel(ownerId, farms){
  if(!ownerId || ownerId === VET_OWNER) return vetWarehouseDisplayName();
  const f = (farms || loadA().farms)[ownerId];
  return f ? farmDisplayName(f) : "Ūkio sandėlis";
}

function syncFarmSelectors(){
  const aDb = loadA();
  const farms = Object.values(aDb.farms).sort((a,b)=>farmDisplayName(a).localeCompare(farmDisplayName(b)));
  const vetLbl = vetWarehouseDisplayName();
  const topSel = $("active-farm"), prevTop = topSel.value || VET_OWNER;
  topSel.textContent = "";
  topSel.appendChild(el("option", vetLbl)).value = VET_OWNER;
  for(const f of farms){
    const o = el("option", "Ūkis: " + farmDisplayName(f));
    o.value = f.id;
    topSel.appendChild(o);
  }
  if([...topSel.options].some(o=>o.value===prevTop)) topSel.value = prevTop;

  const af = $("afarm-filter"), prevAf = af.value;
  af.textContent = "";
  af.appendChild(el("option", "Visi ūkiai")).value = "";
  for(const f of farms){
    const o = el("option", farmDisplayName(f));
    o.value = f.id;
    af.appendChild(o);
  }
  if([...af.options].some(o=>o.value===prevAf)) af.value = prevAf;

  for(const id of ["sowner", "jowner", "jdowner", "waste-owner", "paraiska-owner"]){
    const s = $(id);
    if(!s) continue;
    const prev = s.value;
    s.textContent = "";
    s.appendChild(el("option", "Visi sandėliai (Mano + Ūkių)")).value = "";
    s.appendChild(el("option", vetLbl)).value = VET_OWNER;
    for(const f of farms){
      const o = el("option", "Ūkis: " + farmDisplayName(f));
      o.value = f.id;
      s.appendChild(o);
    }
    if([...s.options].some(o=>o.value===prev)) s.value = prev;
  }

  for(const id of ["bio-owner", "bio-log-owner"]){
    const s = $(id), prev = s.value || (id==="bio-owner" ? prevTop : "");
    s.textContent = "";
    if(id==="bio-log-owner") s.appendChild(el("option", "Visi sandėliai (Mano + Ūkių)")).value = "";
    s.appendChild(el("option", vetLbl)).value = VET_OWNER;
    for(const f of farms){
      const o = el("option", "Ūkis: " + farmDisplayName(f));
      o.value = f.id;
      s.appendChild(o);
    }
    if([...s.options].some(o=>o.value===prev)) s.value = prev;
    else if(id==="bio-owner" && [...s.options].some(o=>o.value===prevTop)) s.value = prevTop;
  }

  for(const id of ["t-farm", "tview-farm"]){
    const s = $(id), prev = s.value;
    s.textContent = "";
    if(id==="tview-farm") s.appendChild(el("option", "Visi ūkiai")).value = "";
    for(const f of farms){
      const o = el("option", farmDisplayName(f));
      o.value = f.id;
      s.appendChild(o);
    }
    if([...s.options].some(o=>o.value===prev)) s.value = prev;
  }
  renderFarmsTable();
}

$("active-farm").onchange = () => {
  const v = $("active-farm").value;
  $("afarm-filter").value = v === VET_OWNER ? "" : v;
  $("sowner").value = v;
  $("jowner").value = v;
  $("jdowner").value = v;
  if($("waste-owner")) $("waste-owner").value = v;
  if($("paraiska-owner")) $("paraiska-owner").value = v;
  $("bio-owner").value = v;
  if(v !== VET_OWNER){
    if([...$("t-farm").options].some(o=>o.value===v)) $("t-farm").value = v;
    if([...$("tview-farm").options].some(o=>o.value===v)) $("tview-farm").value = v;
  }
  renderA();
  renderM();
  renderT();
  renderBio();
  if(typeof renderMedicalWaste === "function") renderMedicalWaste();
  if(typeof renderParaiskos === "function") renderParaiskos();
};

let activeSupplyExpenseOwner = "";

function renderSupplyExpensesPanel(ownerId, ownerName, entry){
  const panel = $("farms-supply-expenses-panel");
  if(!panel) return;
  if(!privateCostsVisible || !ownerId || !entry || !entry.items.length){
    panel.classList.add("hidden");
    panel.textContent = "";
    return;
  }
  panel.classList.remove("hidden");
  panel.textContent = "";
  const box = el("div");
  box.style.cssText = "border:1px solid var(--line);border-radius:8px;padding:10px 12px;background:var(--bg);";
  const head = el("div");
  head.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;";
  const title = el("b", `Ūkio priemonių išlaidos — ${ownerName}: ${entry.unknown ? "≥ " : ""}${privateCostFmt(entry.total)} (${entry.count} įr., be PVM)`);
  const bClose = el("button", "Uždaryti", "sec");
  bClose.type = "button";
  bClose.style.cssText = "padding:2px 8px;font-size:.78rem;";
  bClose.onclick = () => { activeSupplyExpenseOwner = ""; renderSupplyExpensesPanel("", "", null); };
  head.appendChild(title);
  head.appendChild(bClose);
  box.appendChild(head);

  const tw = el("div", null, "tw");
  tw.style.maxHeight = "260px";
  const tbl = el("table");
  const thead = el("thead"), hr = el("tr");
  ["Data","Tiekėjas / Sąskaita","Priemonė","Kiekis","Suma (be PVM)",""].forEach(h => hr.appendChild(el("th", h)));
  thead.appendChild(hr); tbl.appendChild(thead);
  const tb = el("tbody");
  for(const item of entry.items){
    const tr = el("tr");
    tr.appendChild(el("td", item.date || item.received_at || "–"));
    tr.appendChild(el("td", [item.supplier, item.invoice_number ? `Nr. ${item.invoice_number}` : ""].filter(Boolean).join(" • ") || "–"));
    tr.appendChild(el("td", item.name || "–"));
    tr.appendChild(el("td", item.qty != null ? `${fmtQ(item.qty)} ${item.unit || ""}`.trim() : "–"));
    tr.appendChild(el("td", item.total_net != null ? privateCostFmt(item.total_net) : "Nežinoma"));
    const tdDel = el("td");
    const bDel = el("button", "Pašalinti", "sec");
    bDel.type = "button";
    bDel.style.cssText = "padding:2px 6px;font-size:.74rem;";
    bDel.onclick = () => {
      if(!confirm(`Pašalinti ūkio priemonės išlaidų įrašą „${item.name || ""}“?`)) return;
      const mDb = loadM();
      mDb.supplyExpenses = (Array.isArray(mDb.supplyExpenses) ? mDb.supplyExpenses : []).filter(x => x && x.id !== item.id);
      persist(STORE_M, mDb);
      renderFarmsTable();
    };
    tdDel.appendChild(bDel);
    tr.appendChild(tdDel);
    tb.appendChild(tr);
  }
  tbl.appendChild(tb);
  tw.appendChild(tbl);
  box.appendChild(tw);
  panel.appendChild(box);
}

function renderFarmsTable(){
  wirePrivateCostToggle("farms-cost-toggle", renderFarmsTable);
  const aDb = loadA();
  const farms = Object.values(aDb.farms).sort((a,b)=>farmDisplayName(a).localeCompare(farmDisplayName(b)));
  const mDbCur = typeof loadM === "function" ? loadM() : null;
  const supplyByOwner = (privateCostsVisible && mDbCur) ? summarizeSupplyExpensesByOwner(mDbCur) : new Map();
  const migBtn = $("farms-migrate-supplies");
  if(migBtn && mDbCur){
    const legacyCnt = Object.values(mDbCur.batches || {}).filter(b => b && isSupplyKind(b.kind, mDbCur.catalog?.[b.med_key]?.pharmaGroup)).length;
    migBtn.classList.toggle("hidden", legacyCnt === 0);
    if(legacyCnt > 0){
      migBtn.textContent = `Perkelti senas ūkio priemones iš likučių (${legacyCnt})`;
      migBtn.onclick = () => {
        if(!confirm(`Perkelti ${legacyCnt} senų ūkio/darbo priemonių partijų iš sandėlio likučių į privačias ūkio priemonių išlaidas? Vaistai ir biocidai nebus paliesti.`)) return;
        const freshM = loadM();
        const r = migrateStockSuppliesToExpenses(freshM);
        persist(STORE_M, freshM);
        privateCostsVisible = true;
        if(typeof renderM === "function") renderM();
        if(typeof renderBio === "function") renderBio();
        renderFarmsTable();
        const fmsg = $("farmmsg");
        if(fmsg){
          fmsg.textContent = "";
          msg(fmsg, "ok", `Perkelta ūkio priemonių partijų: ${r.movedBatches} (išlaidų įrašų: ${r.movedExpenses}, suma be PVM: ${privateCostFmt(r.totalNet)})${r.skippedUsed ? `. Praleista jau nurašytų: ${r.skippedUsed}.` : "."}`);
        }
      };
    }
  }
  // Skaičiuojame vieną kartą, o ne perrenkame gyvulius kiekvienam ūkiui.
  const animalCounts = new Map();
  for(const animal of Object.values(aDb.animals)){
    animalCounts.set(animal.farm_id, (animalCounts.get(animal.farm_id) || 0) + 1);
  }
  const tbl = $("farmtable"); tbl.textContent = "";
  const hr = el("tr");
  ["Oficialus laikytojas","Trumpas pavadinimas (ekrane)","Valda","Adresas","Gyvulių sk."].forEach(h=>hr.appendChild(el("th",h)));
  if(privateCostsVisible) hr.appendChild(el("th","Ūkio priemonės (be PVM)","private-cost"));
  hr.appendChild(el("th","Veiksmai"));
  const th = el("thead"); th.appendChild(hr); tbl.appendChild(th);
  const tb = el("tbody");

  const makeSupplyCell = (ownerId, ownerName) => {
    const td = el("td", null, "private-cost");
    const entry = supplyByOwner.get(ownerId);
    if(!entry || !entry.count){
      td.textContent = "0,00 €";
      return td;
    }
    const lbl = `${entry.unknown ? "≥ " : ""}${privateCostFmt(entry.total)} (${entry.count})`;
    const btn = el("button", lbl, activeSupplyExpenseOwner === ownerId ? "" : "sec");
    btn.type = "button";
    btn.style.cssText = "padding:2px 7px;font-size:.8rem;";
    btn.title = "Peržiūrėti ūkio priemonių sąrašą";
    btn.onclick = () => {
      activeSupplyExpenseOwner = activeSupplyExpenseOwner === ownerId ? "" : ownerId;
      renderFarmsTable();
    };
    td.appendChild(btn);
    return td;
  };

  const vetTr = el("tr");
  vetTr.appendChild(el("td","Mano (veterinaro) sandėlis"));
  const tdVetShort = el("td");
  const vetWrap = el("div");
  vetWrap.style.cssText = "display:flex;gap:4px;align-items:center;";
  const vetInp = document.createElement("input");
  vetInp.type = "text";
  try{ vetInp.value = norm(localStorage.getItem(VET_SHORT_NAME_STORE) || ""); }catch(_){ vetInp.value = ""; }
  vetInp.placeholder = "pvz. Mano sandėlis";
  vetInp.style.cssText = "min-width:120px;max-width:180px;padding:3px 6px;font-size:.84rem;";
  const bVetSave = el("button", "Išsaugoti", "sec");
  bVetSave.type = "button";
  bVetSave.style.cssText = "padding:3px 8px;font-size:.78rem;";
  const saveVetShort = () => {
    const val = norm(vetInp.value);
    try{
      if(val) localStorage.setItem(VET_SHORT_NAME_STORE, val);
      else localStorage.removeItem(VET_SHORT_NAME_STORE);
    }catch(_){}
    syncFarmSelectors();
    if(typeof renderM === "function") renderM();
    if(typeof renderT === "function") renderT();
    if(typeof renderBio === "function") renderBio();
  };
  bVetSave.onclick = saveVetShort;
  vetInp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); saveVetShort(); } };
  vetWrap.appendChild(vetInp);
  vetWrap.appendChild(bVetSave);
  tdVetShort.appendChild(vetWrap);
  vetTr.appendChild(tdVetShort);
  vetTr.appendChild(el("td","–"));
  vetTr.appendChild(el("td","Bendras veterinaro krepšys (galima nurašyti visiems ūkiams)"));
  vetTr.appendChild(el("td","–"));
  if(privateCostsVisible) vetTr.appendChild(makeSupplyCell(VET_OWNER, ownerLabel(VET_OWNER, aDb.farms)));
  vetTr.appendChild(el("td","Pagrindinis"));
  tb.appendChild(vetTr);

  for(const f of farms){
    const tr = el("tr");
    const cnt = animalCounts.get(f.id) || 0;
    tr.appendChild(el("td", f.holder || "–"));

    const tdShort = el("td");
    const wrap = el("div");
    wrap.style.cssText = "display:flex;gap:4px;align-items:center;";
    const inp = document.createElement("input");
    inp.type = "text";
    inp.value = f.shortName || "";
    inp.placeholder = "pvz. Jono ūkis";
    inp.style.cssText = "min-width:120px;max-width:180px;padding:3px 6px;font-size:.84rem;";
    const bSave = el("button", "Išsaugoti", "sec");
    bSave.type = "button";
    bSave.style.cssText = "padding:3px 8px;font-size:.78rem;";
    const saveShort = () => {
      const d = loadA();
      if(!d.farms[f.id]) return;
      const val = norm(inp.value);
      if(val) d.farms[f.id].shortName = val;
      else delete d.farms[f.id].shortName;
      persist(STORE_A, d);
      syncFarmSelectors();
      if(typeof renderA === "function") renderA();
      if(typeof renderM === "function") renderM();
      if(typeof renderT === "function") renderT();
      if(typeof renderBio === "function") renderBio();
    };
    bSave.onclick = saveShort;
    inp.onkeydown = e => { if(e.key === "Enter"){ e.preventDefault(); saveShort(); } };
    wrap.appendChild(inp);
    wrap.appendChild(bSave);
    tdShort.appendChild(wrap);
    tr.appendChild(tdShort);

    tr.appendChild(el("td", f.holding || "–"));
    tr.appendChild(el("td", f.herd_address || f.holder_address || "–"));
    tr.appendChild(el("td", String(cnt)));
    if(privateCostsVisible) tr.appendChild(makeSupplyCell(f.id, farmDisplayName(f) || f.holder || "Ūkis"));
    const tdAct = el("td");
    const bDel = el("button", "Pašalinti ūkį", "danger");
    bDel.type = "button";
    bDel.style.padding = "3px 8px";
    bDel.style.fontSize = ".82rem";
    bDel.onclick = () => {
      if(!confirm(`Pašalinti ūkį „${f.holder}“ iš sąrašo? (Jo gyvuliai ir vaistai išliks duomenų bazėje, bet ūkio kortelė bus pašalinta.)`)) return;
      const d = loadA(); delete d.farms[f.id]; persist(STORE_A, d); syncFarmSelectors();
    };
    tdAct.appendChild(bDel);
    tr.appendChild(tdAct);
    tb.appendChild(tr);
  }
  tbl.appendChild(tb);

  if(privateCostsVisible && activeSupplyExpenseOwner){
    const ownerName = activeSupplyExpenseOwner === VET_OWNER
      ? ownerLabel(VET_OWNER, aDb.farms)
      : (farmDisplayName(aDb.farms[activeSupplyExpenseOwner]) || aDb.farms[activeSupplyExpenseOwner]?.holder || "Ūkis");
    renderSupplyExpensesPanel(activeSupplyExpenseOwner, ownerName, supplyByOwner.get(activeSupplyExpenseOwner));
  } else {
    renderSupplyExpensesPanel("", "", null);
  }
}

$("addfarm").onclick = () => {
  const fmsg = $("farmmsg"); fmsg.textContent = "";
  const holder = norm($("newfarm-name").value);
  const holding = norm($("newfarm-holding").value);
  const addr = norm($("newfarm-addr").value);
  if(!holder){ msg(fmsg, "err", "Įrašyk ūkio arba laikytojo pavadinimą."); return; }
  const db = loadA();
  const fid = makeFarmId(holder, holding);
  const oldFarm = db.farms[fid];
  db.farms[fid] = { id: fid, holder, holding, herd: "", holder_code: "", holder_address: addr, herd_address: addr, ...(oldFarm?.shortName ? { shortName: oldFarm.shortName } : {}) };
  persist(STORE_A, db);
  $("newfarm-name").value = ""; $("newfarm-holding").value = ""; $("newfarm-addr").value = "";
  msg(fmsg, "ok", `Ūkis „${holder}“ pridėtas.`);
  syncFarmSelectors();
};


