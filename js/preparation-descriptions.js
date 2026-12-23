"use strict";
/* Tiesioginė vieša VMVT kortelė. Saugojimas tik prie jau užpajamuoto preparato. */
const PREP_REGISTRY="https://vetvaistai.vmvt.lt";
const PREP_PROXY="http://127.0.0.1:8765/registry";
let prepViewKey="",prepRequest=0,prepCandidate=null;
function prepText(v){return typeof v==="string"?v:typeof v==="number"?String(v):"";}
function prepName(v){return prepText(v?.name||v);}
function prepList(v){return Array.isArray(v)?v:[];}
function prepEligible(db,id){
  const card=db.catalog[id];
  return !!card&&(RX_OTC_KINDS.has(card.kind)||card.kind==="narkotinis")&&(
    Object.values(db.batches).some(b=>b.med_key===id)||
    db.movements.some(m=>m.type==="užpajamavimas"&&(m.med_key===id||db.batches[m.batch]?.med_key===id||key(m.name)===key(card.name))));
}
function prepMissing(db=loadM()){
  return Object.keys(db.catalog).filter(id=>prepEligible(db,id)&&!db.catalog[id].preparationDescription?.record?.id);
}
function prepLink(label,url){
  const a=el("a",label); a.href=url; a.target="_blank"; a.rel="noopener noreferrer"; return a;
}
function prepSource(id){return PREP_REGISTRY+"/vaistas/"+encodeURIComponent(id);}
function prepDocLinks(record){
  return prepList(record.documents).filter(doc=>/^[\da-f-]{36}$/i.test(prepText(doc.id))).map(doc=>({
    document:doc,label:[prepText(doc.lang),prepName(doc.type),prepText(doc.name),prepText(doc.date).slice(0,10)].filter(Boolean).join(" • "),
    url:PREP_REGISTRY+"/doc/"+encodeURIComponent(record.id)+"/"+encodeURIComponent(doc.id)+"?preview"
  }));
}
function prepRuleSignature(rule){return [rule.species,rule.route,rule.production].map(v=>norm(v).toLowerCase()).join("|");}
function prepRules(record){
  const decisions=new Map();
  for(const route of prepList(record.routes)){
    for(const species of prepList(route.species)){
      for(const period of prepList(species.withdrawalPeriod)){
        const routeName=prepName(route),speciesName=prepName(species),production=prepName(period.tissue);
        if(!routeName||!speciesName||!production)continue;
        const unitName=prepName(period).toLowerCase();
        const unit=/^(valanda|valandos|valandų|val\.?|h)$/.test(unitName)?"hours":/^(para|paros|parų|diena|dienos|dienų|d\.?|days?)$/.test(unitName)?"days":null;
        const duration=typeof period.num==="number"&&Number.isFinite(period.num)&&period.num>=0?period.num:null;
        const note=prepText(period.descr);
        const reason=duration===999?"Draudžiama naudoti (registro žyma)":note?"Sąlyginė išlauka: "+note:!unit||duration===null?"Nežinomas matavimo vienetas arba trukmė":"";
        const rule={id:"reg:"+record.id+":"+route.code+":"+species.code+":"+period.tissue.code,species:speciesName,route:routeName,production,duration:reason?null:duration,unit:unit||"days",source:"registry",sourceReference:prepSource(record.id),registryNote:reason,registryStatus:duration===999?"prohibited":reason?"unknown":"known"};
        const signature=prepRuleSignature(rule), old=decisions.get(signature);
        if(old&&(old.duration!==rule.duration||old.unit!==rule.unit||old.registryNote!==rule.registryNote)){
          old.duration=null;old.registryStatus="unknown";old.registryNote="Keli skirtingi registro terminai – tikrinti oficialų aprašą.";
        }else if(!old)decisions.set(signature,rule);
      }
    }
  }
  return [...decisions.values()];
}
function prepValidRecord(record,id){
  return record&&String(record.id)===String(id)&&/^\d{6,15}$/.test(String(record.id))&&norm(prepText(record.name))&&norm(prepText(record.code))&&Array.isArray(record.routes);
}
function prepShowRecord(container,record,oldRecord){
  container.textContent="";
  const grid=el("div");grid.className="kv";
  const add=(label,value,old)=>{
    const text=prepText(value);
    const wrap=el("div");wrap.appendChild(el("strong",label));
    const display=el("div",text||"Nepateikta","mut");display.style.whiteSpace="pre-wrap";display.style.overflowWrap="anywhere";wrap.appendChild(display);
    if(old!==undefined&&prepText(old)!==text)wrap.appendChild(el("div","Anksčiau: "+(prepText(old)||"Nepateikta"),"mut"));
    grid.appendChild(wrap);
  };
  add("Oficialus pavadinimas",record.name,oldRecord?.name);
  add("Registracijos numeris",record.code+(record.packRange?" "+record.packRange:""),oldRecord?oldRecord.code+(oldRecord.packRange?" "+oldRecord.packRange:""):undefined);
  add("Registracijos būsena",prepName(record.status),oldRecord?prepName(oldRecord.status):undefined);
  add("Registracijos data",record.date);
  add("Farmacinė forma",prepName(record.extension));
  add("Klasifikacija",prepName(record.legal));
  add("Registruotojas",prepName(record.holder));
  add("Gamintojai",prepList(record.mfctOps).map(prepName).join(", "));
  add("ATCvet",prepList(record.classif).map(c=>[c.value,c.name].filter(Boolean).join(" ")).join(", "));
  add("Sudėtis ir stiprumas",prepList(record.ingredients).map(i=>{
    const s=i.substance||{}, n=s.numerator||{},d=s.denominator||{};
    return [i.type,s.name,n.num!=null?n.num+" "+(n.unit||n.name||""):"",d.num!=null?"/ "+d.num+" "+(d.unit||d.name||""):""].filter(Boolean).join(" ");
  }).join("\n"));
  add("Paskirties gyvūnai",record.openData?.raw?.gyvunu_rusys||[...new Set(prepList(record.routes).flatMap(r=>prepList(r.species).map(prepName)))].join(", "));
  add("Naudojimo būdai",record.openData?.raw?.naudojimo_budas||prepList(record.routes).map(prepName).join(", "));
  add("Indikacijos",prepList(record.indications).flatMap(i=>prepList(i.text)).join("\n"));
  add("Pakuotės",prepList(record.packs).map(p=>[p.id,p.name].filter(Boolean).join(" • ")).join("\n"));
  if(record.openData){add("Išlaukos – pirminis registro tekstas",record.openData.raw.islauka);add("Išlaukų šaltinis","Rūšies, produkcijos ir naudojimo būdo sąsajos nepateiktos struktūrizuotai. Tikrinti oficialų PDF; automatiškai neperkelta.");}
  else add("Išlaukos",prepRules(record).map(r=>[r.species,r.route,r.production,r.duration===null?"Nežinoma / tikrinti":r.duration+" "+(r.unit==="hours"?"val.":"paros"),r.registryNote].filter(Boolean).join(" • ")).join("\n")||"Struktūrizuota išlauka nepateikta; jos nelaikyti nuliu.");
  container.appendChild(grid);
  const all=el("details");all.appendChild(el("summary","Išsami registro informacija (visi pirminiai laukai)"));
  const filter=el("input");filter.type="search";filter.placeholder="Ieškoti registro laukuose";all.appendChild(filter);
  const raw=el("pre");raw.style.whiteSpace="pre-wrap";raw.style.overflowWrap="anywhere";
  const showRaw=()=>{const q=filter.value.toLowerCase();raw.textContent=JSON.stringify(Object.fromEntries(Object.entries(record).filter(([k,v])=>!q||(k+" "+JSON.stringify(v)).toLowerCase().includes(q))),null,2);};
  all.appendChild(raw);all.ontoggle=()=>{if(all.open)showRaw();};filter.oninput=showRaw;container.appendChild(all);
  const links=el("div");links.appendChild(el("h3","Oficialūs dokumentai"));
  for(const doc of prepDocLinks(record)){
    const p=el("div");p.appendChild(prepLink(doc.label,doc.url));links.appendChild(p);
    if(!oldRecord&&container.closest?.("#prep-stored")&&typeof prepRenderDocumentControls==="function"){
      const details=el("details");details.appendChild(el("summary","PDF / tekstas neprisijungus"));
      let initialized=false;details.ontoggle=()=>{if(details.open&&!initialized){initialized=true;prepRenderDocumentControls(details,record,doc.document);}};
      p.appendChild(details);
    }
  }
  if(record.openData){
    links.appendChild(prepLink("Oficiali ES preparato kortelė ir PDF",prepPublicDocumentLink(record)));
    links.appendChild(el("p","VMVT atviri duomenys • CC BY 4.0","mut"));links.appendChild(prepLink("Pirminis atvirų duomenų rinkinys",record.openData.source));
    if(!oldRecord&&container.closest?.("#prep-stored")&&typeof indexedDB!=="undefined"){
      const details=el("details");details.appendChild(el("summary","PDF / debesies kopija / tekstas neprisijungus"));
      let initialized=false;details.ontoggle=()=>{if(details.open&&!initialized){initialized=true;prepRenderOpenDocuments(details,record);}};links.appendChild(details);
    }
    container.appendChild(links);return;
  }
  if(!prepDocLinks(record).length)links.appendChild(el("p","Registras dokumentų nepateikė.","mut"));
  links.appendChild(prepLink("Atidaryti originalią registro kortelę",prepSource(record.id)));
  container.appendChild(links);
}
function prepClearSearch(){
  prepRequest++;prepCandidate=null;
  $("prep-results").textContent="";$("prep-preview").textContent="";
  $("prep-accept").classList.add("hidden");$("prep-search-msg").textContent="";
  $("prep-search").disabled=false;
}
function prepRefreshMissing(db=loadM()){
  const missing=prepMissing(db).length;
  $("prep-missing").textContent=missing?"Nepapildytų užpajamuotų vaistų: "+missing:"Užpajamuotų vaistų be registro aprašo nėra.";
  $("prep-next").disabled=!missing;
}
function renderMedicineCardDescription(card){
  const db=loadM(),eligible=prepEligible(db,medicineCardKey);
  prepRefreshMissing(db);
  $("prep-search").disabled=!eligible;
  $("prep-query").disabled=!eligible;
  $("prep-next").disabled=!prepMissing(db).length;
  if(prepViewKey!==medicineCardKey){
    prepViewKey=medicineCardKey;prepClearSearch();
    $("prep-query").value=card.preparationDescription?.record?.openData?card.name:(card.preparationDescription?.record?.code||card.name);
    $("prep-search").disabled=!eligible;
  }
  const desc=card.preparationDescription, target=$("prep-stored");
  target.textContent="";
  if(desc?.record){
    target.appendChild(el("p","VMVT registro kortelė • gauta "+(desc.checkedAt||"").slice(0,10),"mut"));
    prepShowRecord(target.appendChild(el("div")),desc.record);
    if(desc.history?.length){
      const h=el("details");h.appendChild(el("summary","Ankstesnės kortelės versijos ("+desc.history.length+")"));
      h.ontoggle=()=>{if(!h.open||h.children.length>1)return;for(const old of desc.history){const d=el("details");d.appendChild(el("summary",old.checkedAt||"Rankiniai duomenys prieš importą"));d.ontoggle=()=>{if(d.open&&d.children.length===1){const pre=el("pre",JSON.stringify(old,null,2));pre.style.whiteSpace="pre-wrap";pre.style.overflowWrap="anywhere";d.appendChild(pre);}};h.appendChild(d);}};target.appendChild(h);
    }
    target.appendChild(el("p","Oficialias išlaukas galima atnaujinti iš registro. Atsisiųsti PDF ir jų tekstas prieinami šiame įrenginyje be interneto.","mut"));
  }else target.appendChild(el("p",eligible?"Registro aprašas dar nepridėtas.":"Registro paieška skirta užpajamuotiems veterinariniams vaistams.","mut"));
}
function prepRequestPath(type,params){
  if(type==="search")return "/api/med?"+new URLSearchParams({q:params.q,page:params.page,limit:"7",lang:"lt"});
  if(!/^\d{6,15}$/.test(String(params.id)))throw Error("Netinkamas registro ID");
  if(type==="card")return "/api/med/"+params.id+"?lang=lt";
  if(type==="document"&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(params.doc))return "/doc/"+params.id+"/"+params.doc+"?preview";
  throw Error("Netinkama užklausa");
}
function prepSafeFailure(err){
  if(err?.prepDiagnostic)return err.prepDiagnostic;
  if(err?.message==="Netinkamas registro atsakymas"||err?.message==="Netinkamas atsakymas")return "Registro atsakymo formatas neatitinka programos.";
  if(err?.name==="AbortError"||err?.name==="TimeoutError")return "užklausos laikas baigėsi";
  if(/^HTTP [1-5]\d{2}$/.test(String(err?.message||"")))return err.message;
  return "ryšio arba naršyklės prieigos klaida (CORS)";
}
function prepFailure(detail){
  const err=new Error("VMVT duomenų nepavyko gauti");err.prepDiagnostic=detail;return err;
}
async function prepEdgeFailure(error){
  const response=error?.context, status=Number(response?.status);
  if(Number.isInteger(status)&&status>=100&&status<=599){
    const labels={
      "Sign in required":"reikia prisijungti",
      "Invalid JWT":"nepriimtas prisijungimo žetonas",
      "Missing authorization header":"trūksta prisijungimo žetono",
      "Origin not allowed":"neleidžiamas programos adresas",
      "Invalid registry request":"registro užklausos parametrai netinkami",
      "Registry unavailable":"VMVT serveris negrąžino tinkamo atsakymo",
      "Registry upstream HTTP error":"VMVT serveris atmetė užklausą",
      "Registry empty response":"VMVT atsakymas tuščias",
      "Registry invalid JSON":"VMVT grąžino netinkamą JSON",
      "Registry request timed out":"VMVT užklausos laikas baigėsi",
      "Registry request failed":"VMVT užklausa serveryje nepavyko",
      "Registry response too large":"VMVT atsakymas per didelis",
      "Registry did not return PDF":"VMVT negrąžino PDF",
      "Function not found":"funkcija nerasta"
    };
    let detail="";
    try{const body=await response.json();detail=Object.hasOwn(labels,body?.error)?labels[body.error]:Object.hasOwn(labels,body?.message)?labels[body.message]:"";
      if(Object.hasOwn(labels,body?.error)&&Number.isInteger(body?.upstream_status)&&body.upstream_status>=100&&body.upstream_status<=599)detail+=" (VMVT HTTP "+body.upstream_status+")";
      if(!detail&&["UNAUTHORIZED_INVALID_JWT","UNAUTHORIZED_NO_AUTH_HEADER","NOT_FOUND","BOOT_ERROR","WORKER_ERROR","WORKER_RESOURCE_LIMIT","JWT_EXPIRED"].includes(body?.code))detail=body.code;
    }catch{}
    if(!detail)detail=({401:"nepavyko patvirtinti prisijungimo",403:"prieiga neleidžiama",404:"funkcija nerasta",429:"per daug užklausų",500:"serverio funkcijos klaida",502:"registro ryšio klaida",503:"serveris nepasiekiamas",504:"serverio užklausos laikas baigėsi"})[status]||"serverio atsakymo klaida";
    return "Supabase HTTP "+status+" – "+detail;
  }
  if(error?.name==="FunctionsRelayError")return "Supabase tarpinio serverio klaida";
  return "Supabase užklausos nepavyko išsiųsti (ryšys arba CORS)";
}
async function prepFetch(type,params){
  if(type!=="document"&&typeof prepOpenRegistryFetch==="function"&&typeof window!=="undefined"&&window.vetSupabase)return prepOpenRegistryFetch(type,params);
  const pdf=type==="document", query=new URLSearchParams(params),path=prepRequestPath(type,params);
  async function get(url){
    const c=new AbortController(),timer=setTimeout(()=>c.abort(),19000);
    try{const response=await fetch(url,{headers:{Accept:pdf?"application/pdf":"application/json"},credentials:"omit",signal:c.signal});
      if(!response.ok)throw Error("HTTP "+response.status);
      return pdf?await response.blob():await response.json();
    }finally{clearTimeout(timer);}
  }
  const failures=[];
  if(typeof window!=="undefined"){
    try{return await get(PREP_REGISTRY+path);}catch(e){failures.push("tiesioginis VMVT: "+prepSafeFailure(e));}
    if(window.vetSupabase){
      try{const {data,error}=await window.vetSupabase.functions.invoke("vmvt-registry",{body:{type,...params}});
        if(!error&&data)return data;
        failures.push(error?await prepEdgeFailure(error):"Supabase nepateikė atsakymo");
      }catch(e){failures.push(await prepEdgeFailure(e));}
    }else failures.push("Supabase biblioteka neįkelta");
    if(location.protocol==="https:")throw prepFailure(failures.join("; "));
  }
  try{return await get(PREP_PROXY+"/"+type+"?"+query);}catch(e){
    failures.push("vietinė jungtis: "+prepSafeFailure(e));throw prepFailure(failures.join("; "));
  }
}
function prepError(box,error){msg(box,"warn","VMVT duomenų nepavyko gauti. "+prepSafeFailure(error)+". Esami duomenys nepakeisti.");}
function prepInvalidateDocumentVersion(record,doc,hash){
  const db=loadM();
  let changed=false;
  for(const card of Object.values(db.catalog)){
    const desc=card.preparationDescription;
    if(!desc?.record||String(desc.record.id)!==String(record.id)||!prepList(desc.record.documents).some(d=>d.id===doc.id))continue;
    const hashes=desc.documentHashes||{};
    if(hashes[doc.id]===hash)continue;
    hashes[doc.id]=hash;desc.documentHashes=hashes;
    desc.version=String(Number(desc.version||0)+1);
    card.withdrawalRules=(card.withdrawalRules||[]).map(r=>({...r,sourceVersion:desc.version}));
    card.withdrawalConfirmations={};card.updated_at=new Date().toISOString();changed=true;
  }
  if(changed)persist(STORE_M,db);
}
function prepRecordFingerprint(record){
  // Canonical key order avoids version churn due to JSON serializer differences.
  function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;}
  return JSON.stringify(canonical(record));
}
async function prepOpen(id,token,key){
  const box=$("prep-search-msg");
  try{
    const record=await prepFetch("card",{id});
    if(token!==prepRequest||key!==medicineCardKey)return;
    if(!prepValidRecord(record,id))throw Error("Netinkamas registro atsakymas");
    const card=loadM().catalog[key];if(!card)return;
    prepCandidate={key,record};
    prepShowRecord($("prep-preview"),record,card.preparationDescription?.record);
    const rules=prepRules(record);
    if(record.openData)$("prep-preview").appendChild(el("p","Patvirtinus išsaugomi VMVT duomenys ir debesies kopija. Esamos išlaukų taisyklės nepakeičiamos. Išlaukų tekstą būtina sutikrinti su oficialiu PDF.","mut"));
    else $("prep-preview").appendChild(el("p","Patvirtinus pakeičiamos tik šio preparato išlaukų taisyklės ("+rules.length+"). Ankstesnės taisyklės išsaugomos kortelės versijų istorijoje. Patikrink oficialų aprašą ir duomenų atitikimą.","mut"));
    $("prep-accept").classList.remove("hidden");
    box.textContent="";
  }catch(e){if(token===prepRequest){box.textContent="";prepError(box,e);}}
}
async function prepSearch(page=1){
  const db=loadM(),key=medicineCardKey;
  if(!prepEligible(db,key))return;
  prepClearSearch();const box=$("prep-search-msg"),q=norm($("prep-query").value);
  if(q.length<2||q.length>180){msg(box,"warn","Įrašyk nuo 2 iki 180 simbolių.");return;}
  const token=prepRequest;
  $("prep-search").disabled=true;
  msg(box,"ok","Ieškoma VMVT registre…");
  try{
    const payload=await prepFetch("search",{q,page:String(page)});
    if(token!==prepRequest||key!==medicineCardKey)return;
    if(!Array.isArray(payload.data))throw Error("Netinkamas atsakymas");
    box.textContent="";
    const results=$("prep-results");
    for(const record of payload.data){
      if(!/^\d{6,15}$/.test(String(record.id))||!record.code||!record.name)continue;
      const row=el("div");row.className="row";
      row.appendChild(el("span",[record.name,record.code,record.packRange,record.holder,record.status].filter(Boolean).join(" • ")));
      const b=el("button","Peržiūrėti","sec");b.type="button";
      b.onclick=()=>{prepCandidate=null;$("prep-accept").classList.add("hidden");$("prep-preview").textContent="";box.textContent="";msg(box,"ok","Atsiunčiama oficiali kortelė…");prepOpen(record.id,++prepRequest,key);};
      row.appendChild(b);results.appendChild(row);
    }
    if(!payload.data.length){msg(box,"warn","Preparatų nerasta. Patikslink pavadinimą ar registracijos numerį.");return;}
    if(page>1){const prev=el("button","Ankstesni","sec");prev.onclick=()=>prepSearch(page-1);results.appendChild(prev);}
    if(page*7<Number(payload.total)&&payload.data.length===7){const next=el("button","Kiti","sec");next.onclick=()=>prepSearch(page+1);results.appendChild(next);}
    if(payload.approximate)msg(box,"warn","Tikslaus pavadinimo nerasta. Rodomi panašūs variantai – patikrink pavadinimą, stiprumą, formą ir registracijos numerį.");
    else msg(box,"ok","Pasirink tikslų preparatą pagal pavadinimą, stiprumą, formą ir registracijos numerį.");
  }catch(e){if(token===prepRequest){box.textContent="";prepError(box,e);}}
  finally{if(token===prepRequest)$("prep-search").disabled=false;}
}
$("prep-search").onclick=()=>prepSearch();
$("prep-next").onclick=()=>{
  const id=prepMissing()[0];if(!id)return;
  if(medicineCardDirty&&!confirm("Atmesti neišsaugotus išlaukų pakeitimus?"))return;
  medicineCardKey=id;medicineCardDirty=false;renderMedicineCards();
  $("prep-details").open=true;prepSearch();
};
$("prep-accept").onclick=async()=>{
  const selected=prepCandidate;
  if(!selected||selected.key!==medicineCardKey)return;
  if(medicineCardDirty){msg($("prep-search-msg"),"warn","Pirmiausia išsaugok arba atmesk kortelės rankinius pakeitimus.");return;}
  let db=loadM(),card=db.catalog[selected.key];if(!prepEligible(db,selected.key))return;
  if(card.preparationDescription?.record&&String(card.preparationDescription.record.id)!==String(selected.record.id)){
    msg($("prep-search-msg"),"err","Preparatas jau susietas su kitu registro įrašu. Pirmiausia patikrink tapatybę.");return;
  }
  if(Object.entries(db.catalog).some(([id,item])=>id!==selected.key&&String(item.preparationDescription?.record?.id)===String(selected.record.id))){
    msg($("prep-search-msg"),"err","Šis registro preparatas jau priskirtas kitai vietinei kortelei. Atsargų kortelės automatiškai nejungiamos.");return;
  }
  if(!confirm("Priskirti „"+selected.record.name+"“ ("+selected.record.code+") preparatui „"+card.name+"“? "+(selected.record.openData?"Esamos išlaukos nepakeičiamos; išlaukų tekstą tikrink oficialiame PDF.":"Perkeliamos oficialios išlaukos. Patikrink preparato tapatybę ir oficialų dokumentą.")))return;
  if(selected.record.openData){
    const button=$("prep-accept");if(button.disabled)return;button.disabled=true;
    const before=prepRecordFingerprint(card);
    try{const result=await prepOpenRegistrySave(selected.record);if(result?.ok!==true)throw Error("Netinkamas atsakymas");}
    catch(e){msg($("prep-search-msg"),"err","Registro kortelė neišsaugota: "+prepSafeFailure(e));return;}
    finally{button.disabled=false;}
    db=loadM();card=db.catalog[selected.key];
    if(prepCandidate!==selected||medicineCardKey!==selected.key||medicineCardDirty||!prepEligible(db,selected.key)||prepRecordFingerprint(card)!==before||Object.entries(db.catalog).some(([id,item])=>id!==selected.key&&String(item.preparationDescription?.record?.id)===String(selected.record.id))){
      msg($("prep-search-msg"),"warn","Kortelė pasikeitė. Peržiūrėk ir patvirtink dar kartą.");return;
    }
  }
  const old=card.preparationDescription;
  // Viena atsekama ankstesnė kopija, be rekursyvaus istorijos didinimo.
  const unchanged=old?.record&&prepRecordFingerprint(old.record)===prepRecordFingerprint(selected.record);
  const previous={record:old?.record||null,checkedAt:old?.checkedAt||null,version:old?.version||null,withdrawalRules:card.withdrawalRules||[]};
  const history=old?.history|| (old?.previous?[old.previous]:[]);
  if(!unchanged)history.push(previous);
  const version=unchanged?(old.version||"1"):String(Number(old?.version||0)+1);
  card.preparationDescription={record:selected.record,checkedAt:new Date().toISOString(),source:selected.record.openData?.source||prepSource(selected.record.id),version,history,documentHashes:unchanged?(old.documentHashes||{}):{}};
  if(!selected.record.openData&&(!unchanged||!old?.version)){
    card.withdrawalRules=prepRules(selected.record).map(r=>({...r,sourceVersion:version}));
    card.withdrawalConfirmations={};
  }
  card.updated_at=card.preparationDescription.checkedAt;
  try{persist(STORE_M,db);}catch(e){msg($("prep-search-msg"),"err","Nepavyko išsaugoti: "+e.message);return;}
  prepClearSearch();medicineCardDirty=false;renderMedicineCards(db);
  msg($("prep-search-msg"),"ok",selected.record.openData?"VMVT kortelė išsaugota įrenginyje ir Cloudflare. Išlaukos nepakeistos; patikrink oficialų PDF.":"Oficialus aprašas, dokumentų nuorodos ir struktūrizuotos išlaukos išsaugotos. Likučiai ir gydymų istorija nepakeisti.");
  if(!selected.record.openData&&typeof indexedDB!=="undefined"&&typeof prepAutoDownload==="function"){
    const currentKey=selected.key;
    prepAutoDownload(selected.record).then(({saved,failed})=>{
      if(currentKey!==medicineCardKey)return;
      msg($("prep-search-msg"),failed?"warn":"ok","Lietuviški PDF: išsaugota "+saved+", nepavyko atsisiųsti "+failed+". Likusius dokumentus galima atsisiųsti atskirai kortelėje.");
    }).catch(()=>{});
  }
};

async function prepR2Check(){
  const button=$("prep-r2-check"),box=$("prep-r2-status");
  if(button.disabled)return;
  box.textContent="";
  if(typeof window==="undefined"||!window.vetSupabase){msg(box,"warn","Pirmiausia prisijunk prie Supabase programėlėje.");return;}
  button.disabled=true;msg(box,"ok","Tikrinamas Cloudflare R2 ryšys…");
  try{
    const {data,error}=await window.vetSupabase.functions.invoke("r2-registry-check",{body:{type:"check"}});
    box.textContent="";
    if(!error&&data?.ok===true&&data.write===true&&data.read===true&&data.cleanup===true){
      msg(box,"ok","Cloudflare R2 veikia: bandomasis failas įrašytas, nuskaitytas ir pašalintas.");return;
    }
    const response=error?.context,code=Number(response?.status);
    let detail="";
    try{
      const payload=await response.json();
      const names={"R2 secrets missing":"trūksta Supabase R2 slaptųjų laukų","R2 endpoint invalid":"netinkamas ES R2 adresas","Sign in required":"reikia prisijungti","R2 connection test failed":"R2 bandymas nepavyko"};
      const stages={write:"įrašymas",read:"skaitymas",verify:"turinio patikra",cleanup:"bandomojo failo pašalinimas",connection:"prisijungimas"};
      if(Object.hasOwn(names,payload?.error))detail=names[payload.error];
      if(Object.hasOwn(stages,payload?.stage))detail+=" – "+stages[payload.stage];
      if(Number.isInteger(payload?.r2_status)&&payload.r2_status>=100&&payload.r2_status<=599)detail+=" (R2 HTTP "+payload.r2_status+")";
      if(payload?.cleanup===false)detail+=". Saugykloje galėjo likti tik bandomasis failas";
    }catch{}
    if(code===404&&!detail)detail="dar neįdiegta r2-registry-check funkcija";
    if(code===401&&!detail)detail="reikia prisijungti";
    msg(box,"warn","Cloudflare R2 patikra nepavyko"+(Number.isInteger(code)&&code>=100&&code<=599?" (Supabase HTTP "+code+")":"")+(detail?": "+detail:"")+". Apskaitos duomenys nepakeisti.");
  }catch{
    box.textContent="";msg(box,"warn","Cloudflare R2 patikra nepavyko. Apskaitos duomenys nepakeisti.");
  }finally{button.disabled=false;}
}
$("prep-r2-check").onclick=prepR2Check;
