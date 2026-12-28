"use strict";

function currentLocalTimeValue(){
  const now = new Date();
  return `${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;
}

function localDateTimeToIso(date, time){
  if(!date || !time) return "";
  const value = new Date(`${date}T${time}`);
  return Number.isNaN(value.valueOf()) ? "" : value.toISOString();
}

function localDateTimeInputToIso(value){
  if(!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : date.toISOString();
}

function isoToLocalDateTime(value){
  if(!value) return "";
  const date = new Date(value);
  if(Number.isNaN(date.valueOf())) return "";
  const pad = n => String(n).padStart(2,"0");
  return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function plannedLastDoseAt(firstDoseAt, courseDays, intervalHours, courseMode = "days"){
  const start = new Date(firstDoseAt);
  const days = Number(courseDays), interval = Number(intervalHours);
  if(Number.isNaN(start.valueOf()) || !Number.isSafeInteger(days) || days < 1 || !Number.isFinite(interval) || interval <= 0) return "";
  const doseCount = courseMode === "doses" ? days : Math.ceil((days * 24) / interval - 1e-9);
  const lastDoseTime=start.getTime()+(doseCount-1)*interval*60*60*1000;
  if(!Number.isSafeInteger(doseCount)||!Number.isFinite(lastDoseTime)||Math.abs(lastDoseTime)>8640000000000000) return "";
  return new Date(lastDoseTime).toISOString();
}

function normalizeWithdrawalMatch(value){
  return String(value || "").trim().replace(/\s+/g," ").toLowerCase();
}

function normalizeWithdrawalSpecies(value){
  const s = normalizeWithdrawalMatch(value);
  if(s === "galvijai" || s === "galvijas") return "galvijas";
  if(s === "kiaulės" || s === "kiaules" || s === "kiaulė" || s === "kiaule") return "kiaulė";
  if(s === "avys" || s === "avis") return "avis";
  if(s === "ožkos" || s === "ozkos" || s === "ožka" || s === "ozka") return "ožka";
  if(s === "žirgai" || s === "zirgai" || s === "žirgas" || s === "zirgas" || s === "arkliai" || s === "arklys") return "arklys";
  if(s === "šunys" || s === "sunys" || s === "šuo" || s === "suo") return "šuo";
  if(s === "katės" || s === "kates" || s === "katė" || s === "kate") return "katė";
  return s;
}

function normalizeWithdrawalRoute(value){
  const s = normalizeWithdrawalMatch(value);
  if(/^(?:i\/?m\b|leisti į raumenis|į raumenis)/.test(s) || /\(į raumenis\)/.test(s)) return "im";
  if(/^(?:s\/?c\b|leisti po oda|po oda)/.test(s) || /\(po oda\)/.test(s)) return "sc";
  if(/^(?:i\/?v\b|leisti į veną|į veną)/.test(s) || /\(į veną\)/.test(s)) return "iv";
  if(/^(?:i\/?mamm\b|į tešmenį)/.test(s) || /\(į tešmenį\)/.test(s)) return "imamm";
  if(/^(?:i\/?u\b|į gimdą)/.test(s) || /\(į gimdą\)/.test(s)) return "iu";
  if(/^(?:p\/?o\b|sušerti)/.test(s) || /\(sušerti\)/.test(s)) return "po";
  if(/^(?:pour-?on\b|užpilti ant nugaros)/.test(s) || /\(užpilti ant nugaros\)/.test(s)) return "pouron";
  if(/^(?:i\/?p\b|į pilvo ertmę)/.test(s) || /\(į pilvo ertmę\)/.test(s)) return "ip";
  if(/^(?:i\/?a\b|į sąnarį)/.test(s) || /\(į sąnarį\)/.test(s)) return "ia";
  return s;
}

function matchingWithdrawalRules(card, species, route){
  if(!card || !Array.isArray(card.withdrawalRules)) return [];
  const speciesKey = normalizeWithdrawalSpecies(species), routeKey = normalizeWithdrawalRoute(route);
  if(!speciesKey || !routeKey) return [];
  return card.withdrawalRules
    .filter(rule => normalizeWithdrawalSpecies(rule.species) === speciesKey
      && normalizeWithdrawalRoute(rule.route) === routeKey)
    .map(rule => ({
      id: rule.id || "",
      species: String(rule.species || ""),
      route: String(rule.route || ""),
      production: String(rule.production || ""),
      duration: rule.duration === null || rule.duration === "" || rule.duration === undefined ? null : Number(rule.duration),
      unit: rule.unit === "hours" ? "hours" : "days",
      source: rule.source === "registry" ? "registry" : "manual",
      sourceReference: String(rule.sourceReference || ""),
      registryNote: String(rule.registryNote || ""),
      registryStatus: String(rule.registryStatus || ""),
      sourceVersion: String(rule.sourceVersion || ""),
      ...(rule.condition ? { condition: String(rule.condition) } : {}),
      ...(rule.needsConfirmation ? { needsConfirmation: true } : {}),
      ...(rule.conditionConfirmed ? { conditionConfirmed: true } : {}),
      ...(rule.quote ? { quote: String(rule.quote) } : {}),
      ...(rule.page ? { page: Number(rule.page) } : {})
    }));
}

function hasKnownWithdrawalDuration(rule){
  if(!rule || rule.duration===null || rule.duration===undefined) return false;
  if(rule.registryStatus==="prohibited") return false;
  // A conditional AI-extracted rule applies only after the doctor confirmed the condition.
  if(rule.needsConfirmation && !rule.conditionConfirmed) return false;
  if(typeof rule.duration==="string"&&!rule.duration.trim()) return false;
  const duration=Number(rule.duration);
  return Number.isFinite(duration)&&duration>=0;
}

function withdrawalEndAt(lastDoseAt, rule){
  const lastDose = new Date(lastDoseAt);
  const duration = rule && rule.duration;
  if(Number.isNaN(lastDose.valueOf()) || !hasKnownWithdrawalDuration(rule)) return "";
  if(rule.unit !== "hours" && rule.unit !== "days") return "";
  const hours = Number(duration) * (rule.unit === "days" ? 24 : 1);
  const endTime=lastDose.getTime()+hours*60*60*1000;
  if(!Number.isFinite(endTime)||Math.abs(endTime)>8640000000000000) return "";
  return new Date(endTime).toISOString();
}

function formatWithdrawalDateTime(value){
  if(!value) return "nežinoma";
  const date = new Date(value);
  if(Number.isNaN(date.valueOf())) return "nežinoma";
  return new Intl.DateTimeFormat("lt-LT", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit"
  }).format(date);
}

// The current source version and exact matching conditions define the confirmation.
function withdrawalConfirmationKey(rule){
  return JSON.stringify([rule.sourceVersion||"",rule.id||"",rule.species,rule.route,rule.production,rule.duration,rule.unit,rule.registryNote||""]);
}
function confirmRegistryWithdrawalRules(card,med,now){
  if(!card?.preparationDescription?.record)return true;
  const rules=(med.withdrawalRulesSnapshot||[]).filter(rule=>rule.source==="registry"&&hasKnownWithdrawalDuration(rule));
  const confirmations=card.withdrawalConfirmations||{};
  for(const rule of rules){
    const signature=withdrawalConfirmationKey(rule);
    if(!confirmations[signature]){
      if(!confirm("Patikrink oficialią išlauką: "+med.name+" — "+rule.species+", "+rule.route+", "+rule.production+": "+rule.duration+" "+(rule.unit==="hours"?"val.":"par.")+". Patvirtink tik jei ji tinka šioms gydymo sąlygoms ir atitinka oficialų aprašą."))return false;
      confirmations[signature]=now;
    }
  }
  card.withdrawalConfirmations=confirmations;
  return true;
}
