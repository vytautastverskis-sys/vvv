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
    label:[prepText(doc.lang),prepName(doc.type),prepText(doc.name),prepText(doc.date).slice(0,10)].filter(Boolean).join(" • "),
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
        const rule={id:"reg:"+record.id+":"+route.code+":"+species.code+":"+period.tissue.code,species:speciesName,route:routeName,production,duration:reason?null:duration,unit:unit||"days",source:"registry",sourceReference:prepSource(record.id),registryNote:reason};
        const signature=prepRuleSignature(rule), old=decisions.get(signature);
        if(old&&(old.duration!==rule.duration||old.unit!==rule.unit||old.registryNote!==rule.registryNote)){
          old.duration=null;old.registryNote="Keli skirtingi registro terminai – tikrinti oficialų aprašą.";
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
  add("Paskirties gyvūnai", [...new Set(prepList(record.routes).flatMap(r=>prepList(r.species).map(prepName)))].join(", "));
  add("Naudojimo būdai",prepList(record.routes).map(prepName).join(", "));
  add("Indikacijos",prepList(record.indications).flatMap(i=>prepList(i.text)).join("\n"));
  add("Pakuotės",prepList(record.packs).map(p=>[p.id,p.name].filter(Boolean).join(" • ")).join("\n"));
  add("Išlaukos",prepRules(record).map(r=>[r.species,r.route,r.production,r.duration===null?"Nežinoma / tikrinti":r.duration+" "+(r.unit==="hours"?"val.":"paros"),r.registryNote].filter(Boolean).join(" • ")).join("\n")||"Struktūrizuota išlauka nepateikta; jos nelaikyti nuliu.");
  container.appendChild(grid);
  const links=el("div");links.appendChild(el("h3","Oficialūs dokumentai"));
  for(const doc of prepDocLinks(record)){const p=el("p");p.appendChild(prepLink(doc.label,doc.url));links.appendChild(p);}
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
    $("prep-query").value=card.preparationDescription?.record?.code||card.name;
    $("prep-search").disabled=!eligible;
  }
  const desc=card.preparationDescription, target=$("prep-stored");
  target.textContent="";
  if(desc?.record){
    target.appendChild(el("p","VMVT registro kortelė • gauta "+(desc.checkedAt||"").slice(0,10),"mut"));
    prepShowRecord(target.appendChild(el("div")),desc.record);
    target.appendChild(el("p","Oficialias išlaukas galima atnaujinti iš registro. Dokumentų nuorodoms reikia interneto.","mut"));
  }else target.appendChild(el("p",eligible?"Registro aprašas dar nepridėtas.":"Registro paieška skirta užpajamuotiems veterinariniams vaistams.","mut"));
}
async function prepFetch(type,params){
  const query=new URLSearchParams(params),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),19000);
  try{
    // Vietinėje HTML programoje užklausa eina per tik viešiems VMVT duomenims skirtą jungtį.
    const response=await fetch(PREP_PROXY+"/"+type+"?"+query,{headers:{Accept:"application/json"},credentials:"omit",signal:controller.signal});
    if(!response.ok)throw Error("HTTP "+response.status);
    return await response.json();
  }finally{clearTimeout(timer);}
}
function prepError(box){msg(box,"warn","VMVT duomenų nepavyko gauti. Patikrink internetą ir ar paleista „Paleisti_registro_jungti.bat“. Esami duomenys nepakeisti.");}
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
    $("prep-preview").appendChild(el("p","Patvirtinus pakeičiamos tik šio preparato išlaukų taisyklės ("+rules.length+"). Ankstesnės taisyklės išsaugomos kortelės ankstesnėje versijoje. Patikrink oficialų aprašą ir duomenų atitikimą.","mut"));
    $("prep-accept").classList.remove("hidden");
    box.textContent="";
  }catch(e){if(token===prepRequest){box.textContent="";prepError(box);}}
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
    msg(box,"ok","Pasirink tikslų preparatą pagal pavadinimą, stiprumą, formą ir registracijos numerį.");
  }catch(e){if(token===prepRequest){box.textContent="";prepError(box);}}
  finally{if(token===prepRequest)$("prep-search").disabled=false;}
}
$("prep-search").onclick=()=>prepSearch();
$("prep-next").onclick=()=>{
  const id=prepMissing()[0];if(!id)return;
  if(medicineCardDirty&&!confirm("Atmesti neišsaugotus išlaukų pakeitimus?"))return;
  medicineCardKey=id;medicineCardDirty=false;renderMedicineCards();
  $("prep-details").open=true;prepSearch();
};
$("prep-accept").onclick=()=>{
  const selected=prepCandidate;
  if(!selected||selected.key!==medicineCardKey)return;
  if(medicineCardDirty){msg($("prep-search-msg"),"warn","Pirmiausia išsaugok arba atmesk kortelės rankinius pakeitimus.");return;}
  const db=loadM(),card=db.catalog[selected.key];if(!prepEligible(db,selected.key))return;
  if(card.preparationDescription?.record&&String(card.preparationDescription.record.id)!==String(selected.record.id)){
    msg($("prep-search-msg"),"err","Preparatas jau susietas su kitu registro įrašu. Pirmiausia patikrink tapatybę.");return;
  }
  if(!confirm("Priskirti „"+selected.record.name+"“ ("+selected.record.code+") preparatui „"+card.name+"“ ir perkelti oficialias išlaukas? Patikrink preparato tapatybę ir oficialų dokumentą."))return;
  const old=card.preparationDescription;
  // Viena atsekama ankstesnė kopija, be rekursyvaus istorijos didinimo.
  const previous={record:old?.record||null,checkedAt:old?.checkedAt||null,withdrawalRules:card.withdrawalRules||[]};
  card.preparationDescription={record:selected.record,checkedAt:new Date().toISOString(),source:prepSource(selected.record.id),previous};
  card.withdrawalRules=prepRules(selected.record);
  card.updated_at=card.preparationDescription.checkedAt;
  try{persist(STORE_M,db);}catch(e){msg($("prep-search-msg"),"err","Nepavyko išsaugoti: "+e.message);return;}
  prepClearSearch();medicineCardDirty=false;renderMedicineCards(db);
  msg($("prep-search-msg"),"ok","Oficialus aprašas, dokumentų nuorodos ir struktūrizuotos išlaukos išsaugotos. Likučiai ir gydymų istorija nepakeisti.");
};
