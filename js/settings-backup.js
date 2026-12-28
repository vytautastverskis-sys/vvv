"use strict";
/* =====================================================================
   NUSTATYMAI
   ===================================================================== */
function clearSupplierForm(){
  ["supplier-name","supplier-code","supplier-vat","supplier-address","supplier-phone","supplier-email","supplier-notes"].forEach(id=>$(id).value="");
  $("supplier-save").dataset.id="";
  $("supplier-save").textContent="Pridėti tiekėją";
  $("supplier-cancel").classList.add("hidden");
}
function fillSupplierForm(s){
  $("supplier-name").value=s.name||"";
  $("supplier-code").value=s.company_code||"";
  $("supplier-vat").value=s.vat_code||"";
  $("supplier-address").value=s.address||"";
  $("supplier-phone").value=s.phone||"";
  $("supplier-email").value=s.email||"";
  $("supplier-notes").value=s.notes||"";
  $("supplier-save").dataset.id=s.id;
  $("supplier-save").textContent="Išsaugoti pakeitimus";
  $("supplier-cancel").classList.remove("hidden");
  $("supplier-msg").textContent="";
  $("supplier-name").scrollIntoView({behavior:"smooth",block:"center"});
}
$("supplier-save").onclick=()=>{
  const box=$("supplier-msg"); box.textContent="";
  try{
    const supplier=saveSupplierRecord({
      id:$("supplier-save").dataset.id||"",
      name:$("supplier-name").value,
      company_code:$("supplier-code").value,
      vat_code:$("supplier-vat").value,
      address:$("supplier-address").value,
      phone:$("supplier-phone").value,
      email:$("supplier-email").value,
      notes:$("supplier-notes").value
    });
    clearSupplierForm(); renderSuppliersTable();
    msg(box,"ok",`Tiekėjo kortelė „${supplier.name}“ išsaugota.`);
  }catch(e){ msg(box,"err","Nepavyko išsaugoti tiekėjo: "+e.message); }
};
$("supplier-cancel").onclick=()=>{ clearSupplierForm(); $("supplier-msg").textContent=""; };
$("supplier-msg").textContent="";
$("vetname").value = localStorage.getItem(VETSTORE) || "";
function renderProviderProfileFields(){
  if(typeof loadProviderProfile !== "function") return;
  const p = loadProviderProfile();
  if($("provider-name")) $("provider-name").value = p.providerName || "";
  if($("provider-code")) $("provider-code").value = p.providerCode || "";
  if($("provider-phone")) $("provider-phone").value = p.providerPhone || "";
  if($("provider-license")) $("provider-license").value = p.providerLicense || "";
}
renderProviderProfileFields();
$("vetsave").onclick = () => {
  const v = norm($("vetname").value);
  localStorage.setItem(VETSTORE, v);
  if($("t-vet")) $("t-vet").value = v;
  if(typeof saveProviderProfile === "function"){
    saveProviderProfile({
      providerName: $("provider-name") ? $("provider-name").value : "",
      providerCode: $("provider-code") ? $("provider-code").value : "",
      providerPhone: $("provider-phone") ? $("provider-phone").value : "",
      providerLicense: $("provider-license") ? $("provider-license").value : ""
    });
  }
  $("vetmsg").textContent = "Išsaugota.";
};

$("key").value=localStorage.getItem(KEYSTORE)||"";
$("keysave").onclick = ()=>{ const v=norm($("key").value); if(!v) return; localStorage.setItem(KEYSTORE,v); $("keymsg").textContent=""; msg($("keymsg"),"ok","Raktas išsaugotas šioje naršyklėje."); };
$("keyclear").onclick = ()=>{ localStorage.removeItem(KEYSTORE); $("key").value=""; $("keymsg").textContent=""; msg($("keymsg"),"ok","Raktas pašalintas."); };
$("keytest").onclick = async()=>{
  $("keymsg").textContent=""; const v=norm($("key").value); if(v) localStorage.setItem(KEYSTORE,v);
  try{ await callClaude([{type:"text",text:"Atsakyk vienu žodžiu: veikia"}],10); msg($("keymsg"),"ok","Raktas veikia."); }
  catch(e){ msg($("keymsg"),"err","Nepavyko: "+e.message); }
};
if($("geminikey")){
  $("geminikey").value=localStorage.getItem(GEMINI_KEYSTORE)||"";
  $("geminikeysave").onclick=()=>{ const v=norm($("geminikey").value); if(!v) return; localStorage.setItem(GEMINI_KEYSTORE,v); $("geminikeymsg").textContent=""; msg($("geminikeymsg"),"ok","Gemini raktas išsaugotas šioje naršyklėje."); };
  $("geminikeyclear").onclick=()=>{ localStorage.removeItem(GEMINI_KEYSTORE); $("geminikey").value=""; $("geminikeymsg").textContent=""; msg($("geminikeymsg"),"ok","Gemini raktas pašalintas."); };
  $("geminikeytest").onclick=async()=>{
    $("geminikeymsg").textContent=""; const v=norm($("geminikey").value); if(v) localStorage.setItem(GEMINI_KEYSTORE,v);
    try{ await callGemini([{text:"Atsakyk vienu žodžiu: veikia"}],20); msg($("geminikeymsg"),"ok","Gemini raktas veikia."); }
    catch(e){ msg($("geminikeymsg"),"err","Nepavyko: "+e.message); }
  };
}
function createBackupData(){
  const out = {gyvuliai:loadA(),vaistai:loadM(),gydymai:loadT(),narkotiniai:loadN(),tiekejai:loadSuppliers()};
  if(typeof loadProviderProfile === "function") out.teikejas = loadProviderProfile();
  return out;
}
function downloadBackup(){
  const blob=new Blob([JSON.stringify(createBackupData(),null,2)],{type:"application/json"});
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="vet_kopija_"+todayStr()+".json"; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
$("dl").onclick = ()=>downloadBackup();
if($("dl-all-pdfs")){
  $("dl-all-pdfs").onclick = async()=>{
    const btn=$("dl-all-pdfs"), st=$("dl-all-pdfs-msg");
    if(!window.vetCatalogWithdrawalAssist?.downloadAllLeafletsZip){ st.textContent="PDF eksporto modulis nepasiekiamas."; return; }
    btn.disabled=true; st.textContent="Ruošiamas visų vaistų PDF archyvas…";
    try{
      const res=await window.vetCatalogWithdrawalAssist.downloadAllLeafletsZip(t=>{ st.textContent=t; });
      st.textContent=`Atsisiųstas ZIP archyvas: ${res.added} PDF failų${res.failed?` (nepavyko: ${res.failed})`:""}.`;
    }catch(e){ st.textContent="Nepavyko: "+(e.message||"klaida"); }
    finally{ btn.disabled=false; }
  };
}

function backupObject(value){ return value !== null && typeof value === "object" && !Array.isArray(value); }
function validateBackupData(data){
  if(!backupObject(data)) throw new Error("Failo turinys turi būti JSON objektas.");
  const a=data.gyvuliai, m=data.vaistai, t=data.gydymai, n=data.narkotiniai;
  if(!backupObject(a) || !backupObject(a.farms) || !backupObject(a.animals)) throw new Error("Nerasti arba netinkami gyvulių duomenys.");
  if(!backupObject(m) || !backupObject(m.catalog) || !backupObject(m.batches) || !Array.isArray(m.movements)) throw new Error("Nerasti arba netinkami vaistų duomenys.");
  if(m.wasteLog !== undefined && (!Array.isArray(m.wasteLog) || m.wasteLog.some(w => !backupObject(w) || !w.id))) throw new Error("Netinkami medicininių atliekų žurnalo duomenys.");
  if(m.paraiskos !== undefined && (!Array.isArray(m.paraiskos) || m.paraiskos.some(p => !backupObject(p) || !p.id || !p.number))) throw new Error("Netinkami VVAIS paraiškų duomenys.");
  if(m.monthlyArchives !== undefined && (!Array.isArray(m.monthlyArchives) || m.monthlyArchives.some(r => !backupObject(r) || !r.ym || !r.journal_id))) throw new Error("Netinkami mėnesinio PDF archyvo duomenys.");
  if(!backupObject(t) || !Array.isArray(t.treatments)) throw new Error("Nerasti arba netinkami gydymų duomenys.");
  if(t.prescriptions !== undefined && (!Array.isArray(t.prescriptions) || t.prescriptions.some(rx => !backupObject(rx)))) throw new Error("Netinkami receptinių paskyrimų duomenys.");
  if(data.teikejas !== undefined && !backupObject(data.teikejas)) throw new Error("Netinkami paslaugų teikėjo rekvizitų duomenys.");
  if(!backupObject(n) || !Array.isArray(n.pending) || !Array.isArray(n.rejected) || !Array.isArray(n.corrections)) throw new Error("Nerasti arba netinkami narkotinių vaistų duomenys.");
  if(n.dismissedAlerts !== undefined && !Array.isArray(n.dismissedAlerts)) throw new Error("Netinkami narkotinių vaistų priminimų duomenys.");
  if(n.withdrawals !== undefined && !Array.isArray(n.withdrawals)) throw new Error("Netinkami narkotinių vaistų nurašymų duomenys.");
  if(data.tiekejai !== undefined && (!Array.isArray(data.tiekejai) || data.tiekejai.some(s => !backupObject(s) || !s.id || !s.name || !s.company_code))) throw new Error("Netinkami tiekėjų kortelių duomenys.");
  if(Object.values(a.animals).some(animal => !backupObject(animal) || typeof animal.number !== "string" || !animal.number)) throw new Error("Netinkami gyvūnų identifikavimo duomenys.");
  for(const [id,b] of Object.entries(m.batches)){
    if(!backupObject(b) || typeof b.name !== "string" || typeof b.unit !== "string" || !Number.isFinite(Number(b.qty_left)) || Number(b.qty_left)<0) throw new Error(`Netinkami vaisto likučio duomenys (${id}).`);
    if(b.openedVials !== undefined){
      if(!Array.isArray(b.openedVials) || b.openedVials.some(v => !backupObject(v) || !Number.isFinite(Number(v.qty_left)) || Number(v.qty_left) < 0)){
        throw new Error(`Netinkami pradarytų flakonų duomenys (${id}).`);
      }
      const error=window.vetOpenedVials?.stockIntegrityError(b);
      if(error) throw new Error(`Nesuderinti flakonų duomenys (${id}): ${error}`);
    }
  }
  for(const [label,rows] of [["gyvulių",Object.values(a.farms)],["gyvūnų",Object.values(a.animals)],["vaistų judėjimų",m.movements],["gydymų",t.treatments],["laukiančių narkotinių nurašymų",n.pending],["atmestų narkotinių nurašymų",n.rejected],["narkotinių korekcijų",n.corrections]]){
    if(rows.some(row => !backupObject(row))) throw new Error(`Netinkamas įrašas (${label} duomenyse).`);
  }
  if(t.treatments.some(treatment => treatment.meds !== undefined && (!Array.isArray(treatment.meds) || treatment.meds.some(med => !backupObject(med))))) throw new Error("Netinkamos gydymų vaistų eilutės.");
  if(m.movements.some(movement => movement.qty !== undefined && !Number.isFinite(Number(movement.qty)))) throw new Error("Netinkamas vaistų judėjimo kiekis.");
  if(n.pending.some(row => !row.id || !row.treatment_id || !row.batchId || !Number.isFinite(Number(row.qty)) || Number(row.qty)<=0)) throw new Error("Laukiančiame narkotinio vaisto nurašyme trūksta susiejimo ar teisingo kiekio.");
  if(n.corrections.some(row => row.qty !== undefined && !Number.isFinite(Number(row.qty)))) throw new Error("Netinkamas narkotinių vaistų korekcijos kiekis.");
  if(n.withdrawals && n.withdrawals.some(row => !backupObject(row))) throw new Error("Netinkamas narkotinio nurašymo įrašas.");
  if(n.withdrawals && n.withdrawals.some(row => !row.id)) throw new Error("Narkotinio nurašymo įraše trūksta identifikatoriaus.");
  return {
    stores: [
      [STORE_A, a],
      [STORE_M, m],
      [STORE_T, t],
      [STORE_N, { ...n, dismissedAlerts: n.dismissedAlerts || [], withdrawals: n.withdrawals || [] }]
    ],
    hasSuppliers: Array.isArray(data.tiekejai),
    suppliers: data.tiekejai,
    hasProvider: backupObject(data.teikejas),
    provider: data.teikejas
  };
}
let restoreCandidate=null, restoreCopyDownloaded=false;
function clearRestorePreview(){
  restoreCandidate=null; restoreCopyDownloaded=false;
  $("restore-preview").classList.add("hidden");
  $("restore-confirm").checked=false;
  $("restore-apply").disabled=true;
  $("restore-download-current").textContent="Pirmiausia atsisiųsti dabartinių duomenų kopiją";
}
$("restore-file").onchange = async()=>{
  clearRestorePreview(); $("restore-msg").textContent="";
  const file=$("restore-file").files && $("restore-file").files[0];
  if(!file) return;
  try{
    const parsed=validateBackupData(JSON.parse(await file.text()));
    restoreCandidate=parsed;
    const n=parsed.stores.find(([store])=>store===STORE_N)[1];
    const summary=[
      `Failas: ${file.name}`,
      `Ūkių: ${Object.keys(parsed.stores[0][1].farms).length}; gyvūnų: ${Object.keys(parsed.stores[0][1].animals).length}; vaistų partijų: ${Object.keys(parsed.stores[1][1].batches).length}; gydymų: ${parsed.stores[2][1].treatments.length}.`,
      `Laukiančių narkotinių nurašymų: ${n.pending.length}; nurašymų įrašų: ${n.withdrawals.length}.`,
      parsed.hasSuppliers ? `Tiekėjų kortelių: ${parsed.suppliers.length}.` : "Tai senesnė kopija be tiekėjų kortelių; šiuo metu esami tiekėjai liks nepakeisti."
    ];
    $("restore-summary").textContent=summary.join(" ");
    $("restore-preview").classList.remove("hidden");
  }catch(e){
    msg($("restore-msg"),"err","Kopijos atkurti negalima: "+e.message);
  }
};
$("restore-download-current").onclick = ()=>{
  try{
    downloadBackup(); restoreCopyDownloaded=true;
    $("restore-download-current").textContent="Dabartinės kopijos atsisiuntimas pradėtas";
    $("restore-apply").disabled=!$("restore-confirm").checked;
  }catch(e){ msg($("restore-msg"),"err","Nepavyko atsisiųsti dabartinės kopijos: "+e.message); }
};
$("restore-confirm").onchange = ()=>{
  $("restore-apply").disabled=!(restoreCandidate && restoreCopyDownloaded && $("restore-confirm").checked);
};
$("restore-apply").onclick = ()=>{
  if(!restoreCandidate || !restoreCopyDownloaded || !$("restore-confirm").checked) return;
  const stores=restoreCandidate.stores.slice();
  if(restoreCandidate.hasSuppliers) stores.push([STORE_SUP,restoreCandidate.suppliers]);
  if(restoreCandidate.hasProvider && typeof PROVIDER_STORE !== "undefined") stores.push([PROVIDER_STORE,restoreCandidate.provider]);
  try{
    persistMany(stores);
  }catch(e){
    msg($("restore-msg"),"err","Atkūrimas nepavyko; dabartinių duomenų nepakeista: "+e.message);
    return;
  }
  clearRestorePreview(); $("restore-file").value="";
  $("restore-download-current").textContent="Pirmiausia atsisiųsti dabartinių duomenų kopiją";
  $("restore-msg").textContent="";
  syncFarmSelectors(); renderA(); renderM(); renderT(); renderN(); renderSuppliersTable(); renderProviderProfileFields(); if(typeof renderMedicalWaste === "function") renderMedicalWaste(); if(typeof renderParaiskos === "function") renderParaiskos(); if(typeof renderMonthlyArchive === "function") renderMonthlyArchive();
  msg($("restore-msg"),"ok","Atsarginė kopija atkurta. API raktas ir gydytojo nustatymas nepakeisti.");
};
if($("wipeA")) $("wipeA").onclick = ()=>{ if(confirm("Tikrai ištrinti visą gyvulių sąrašą? Tai nebeatstatoma, nebent turi atsarginę kopiją.")){ localStorage.removeItem(STORE_A); syncFarmSelectors(); renderA(); } };
if($("wipeM")) $("wipeM").onclick = ()=>{
  if(loadN().pending.length){ alert("Pirmiausia patvirtink nurašymus arba pataisyk laukiančias narkotinių vaistų eilutes."); return; }
  if(loadM().movements.some(m=>m.kind==="narkotinis"&&m.type==="nurašymas")||loadN().withdrawals.some(w=>w.status==="approved"||w.status==="cancelled")){ alert("Vaistų ištrinti negalima, nes nurašymų lape yra išsaugotų narkotinių vaistų nurašymų. Pirminiai įrašai turi likti atsekami."); return; }
  if(confirm("Tikrai ištrinti visus vaistus, likučius ir žurnalą? Tai nebeatstatoma, nebent turi atsarginę kopiją.")){ localStorage.removeItem(STORE_M); renderM(); }
};
if($("wipeT")) $("wipeT").onclick = ()=>{
  if(loadN().pending.length){ alert("Pirmiausia patvirtink nurašymus arba pataisyk laukiančias narkotinių vaistų eilutes."); return; }
  if(loadM().movements.some(m=>m.kind==="narkotinis"&&m.type==="nurašymas")||loadN().withdrawals.some(w=>w.status==="approved"||w.status==="cancelled")){ alert("Gydymų ištrinti negalima, nes jų narkotinių vaistų nurašymų įrašai turi likti susieti ir atsekami."); return; }
  if(confirm("Tikrai ištrinti visus gydymo įrašus? (Vaistų likučiai nebus atstatyti.)")){ localStorage.removeItem(STORE_T); renderT(); }
};


// Coordinated reset of explicitly test-only accounting. Official catalogue and PDF storage untouched.
if ($("wipe-test-accounting")) {
  $("wipe-test-accounting").onclick = async () => {
    const btn=$("wipe-test-accounting"), out=$("wipe-test-accounting-msg");
    btn.disabled=true;
    let changed=false;
    try {
      if (typeof window.vetVerifyAccountingSync !== "function" || typeof window.vetSyncNow !== "function") throw new Error("Debesies modulis nepasiekiamas.");
      out.textContent="Tikrinama sinchronizacija…";
      await window.vetSyncNow();
      await window.vetVerifyAccountingSync();
      const backup=createBackupData();
      const n=backup.narkotiniai, m=backup.vaistai;
      if (n.pending.length || n.rejected.length || n.corrections.length || n.withdrawals.length ||
          m.movements.some(x=>x.kind==="narkotinis")) throw new Error("Rasta narkotinių vaistų apskaitos įrašų. Automatinis valymas blokuotas.");
      const before=JSON.stringify(backup);
      const counts="Vaistų kortelių: "+Object.keys(m.catalog).length+"; partijų: "+Object.keys(m.batches).length+"; judėjimų (įskaitant sąskaitas): "+m.movements.length+"; gydymų: "+backup.gydymai.treatments.length+".";
      if (!confirm("Valymas skirtas TIK bandomiesiems įrašams. "+counts+" Ūkiai, gyvuliai, tiekėjai, oficialus katalogas ir PDF saugykla lieka. Atsisiųsti kopiją prieš valymą?")) { out.textContent="Atšaukta."; return; }
      downloadBackup();
      if (prompt("Įsitikinkite, kad JSON kopija atsisiųsta. Uždarykite programą kituose įrenginiuose. Jei visi šie įrašai tik bandomieji, įrašykite IŠVALYTI.") !== "IŠVALYTI") { out.textContent="Atšaukta; duomenys nepakeisti."; return; }
      await window.vetVerifyAccountingSync();
      if (JSON.stringify(createBackupData())!==before) throw new Error("Duomenys pasikeitė. Pakartokite patikrą ir atsarginę kopiją.");
      persistMany([[STORE_M,{catalog:{},batches:{},movements:[]}],[STORE_T,{treatments:[]}]]);
      changed=true;
      renderM(); renderT(); renderN();
      await window.vetSyncNow();
      await window.vetVerifyAccountingSync();
      if (Object.keys(loadM().catalog).length || Object.keys(loadM().batches).length || loadM().movements.length || loadT().treatments.length) throw new Error("Po sinchronizacijos rasta įrašų; patikrinkite konfliktus.");
      out.textContent="Bandomieji vaistai, sąskaitos ir gydymai išvalyti. Tuščios apskaitos versijos patvirtintos debesyje.";
    } catch (e) {
      out.textContent=(changed?"Vietinis valymas atliktas, tačiau debesies rezultatas nepatvirtintas. Neimportuokite naujų sąskaitų, kol sinchronizacija nepatikrinta. ":"Valymas neatliktas. ")+e.message;
    } finally { btn.disabled=false; }
  };
}

// Visiškas švarus startas: ištrina asmeninius ir apskaitos duomenis, palieka neutralų vaistų katalogą (korteles / taisykles / PDF nuorodas) ir API raktus.
function buildCleanStartPayload(currentM){
  const srcCatalog = (currentM && currentM.catalog && typeof currentM.catalog === "object") ? currentM.catalog : {};
  const cleanCatalog = {};
  for(const [k, card] of Object.entries(srcCatalog)){
    if(!card || typeof card !== "object") continue;
    const copy = JSON.parse(JSON.stringify(card));
    delete copy.lastUnitCost;
    delete copy.unitCost;
    delete copy.privateCost;
    cleanCatalog[k] = copy;
  }
  return {
    animals: { farms: {}, animals: {} },
    medicines: {
      catalog: cleanCatalog,
      batches: {},
      movements: [],
      wasteLog: [],
      paraiskos: [],
      monthlyArchives: []
    },
    treatments: { treatments: [], prescriptions: [] },
    narcotics: { pending: [], rejected: [], corrections: [], dismissedAlerts: [], withdrawals: [] },
    suppliers: [],
    provider: { providerName: "", providerCode: "", providerPhone: "", providerLicense: "" }
  };
}

if($("wipe-clean-start")){
  $("wipe-clean-start").onclick = async () => {
    const btn = $("wipe-clean-start"), out = $("wipe-clean-start-msg");
    btn.disabled = true;
    let changed = false;
    try{
      const hasCloud = typeof window.vetSyncNow === "function";
      if(hasCloud){
        out.textContent = "Tikrinama debesies sinchronizacija…";
        try{ await window.vetSyncNow(); }catch(_){}
      }
      const aDb = loadA(), mDb = loadM(), tDb = loadT(), nDb = loadN(), sups = loadSuppliers();
      const summary = [
        `Ūkiai: ${Object.keys(aDb.farms || {}).length}`,
        `Gyvuliai: ${Object.keys(aDb.animals || {}).length}`,
        `Partijos: ${Object.keys(mDb.batches || {}).length}`,
        `Judėjimai/sąskaitos: ${(mDb.movements || []).length}`,
        `Gydymai: ${(tDb.treatments || []).length}`,
        `Narkotikai: ${(nDb.pending || []).length + (nDb.withdrawals || []).length}`,
        `Tiekėjai: ${sups.length}`,
        `Išliks vaistų kortelių (taisyklės/PDF): ${Object.keys(mDb.catalog || {}).length}`
      ].join("; ");

      if(!confirm(
        "VISIŠKAS ŠVARUS STARTAS (skirta bandomajai aplinkai prieš realų darbą).\n\n" +
        "BUS IŠTRINTA: ūkiai, gyvuliai, veterinaro ir teikėjo rekvizitai, tiekėjai, visi vaistų likučiai, sąskaitos, paraiškos, atliekos, mėnesiniai archyvai, gydymų ir narkotikų žurnalai.\n" +
        "IŠLIKS: oficialus VMVT katalogas, parsiųsti PDF failai, vaistų kortelių išlaukų/dozavimo taisyklės ir DI API raktai.\n\n" +
        summary + "\n\nPrieš valymą bus automatiškai atsisiųsta JSON atsarginė kopija. Tęsti?"
      )){
        out.textContent = "Atšaukta.";
        return;
      }

      downloadBackup();
      const typed = prompt("Įsitikink, kad JSON kopija atsisiųsta ir programa uždaryta kituose įrenginiuose.\nNorint visiškai išvalyti asmeninius ir apskaitos duomenis, įrašyk tiksliai: ŠVARUS STARTAS");
      if(norm(typed) !== "ŠVARUS STARTAS"){
        out.textContent = "Atšaukta; duomenys nepakeisti.";
        return;
      }

      const payload = buildCleanStartPayload(loadM());
      persistMany([
        [STORE_A, payload.animals],
        [STORE_M, payload.medicines],
        [STORE_T, payload.treatments],
        [STORE_N, payload.narcotics],
        [STORE_SUP, payload.suppliers]
      ]);
      localStorage.removeItem(VETSTORE);
      saveProviderProfile(payload.provider);
      if($("t-vet")) $("t-vet").value = "";
      if($("vet-default")) $("vet-default").value = "";
      if(typeof fillProviderProfileForm === "function") fillProviderProfileForm();
      if(typeof renderSuppliersTable === "function") renderSuppliersTable();
      if(typeof syncFarmSelectors === "function") syncFarmSelectors();
      if(typeof renderA === "function") renderA();
      if(typeof renderM === "function") renderM();
      if(typeof renderT === "function") renderT();
      if(typeof renderN === "function") renderN();
      if(typeof renderMonthlyArchive === "function") renderMonthlyArchive();
      if(typeof renderWasteLog === "function") renderWasteLog();
      changed = true;

      if(hasCloud){
        out.textContent = "Išvalyta vietoje. Sinchronizuojama su debesiu…";
        await window.vetSyncNow();
        if(typeof window.vetVerifyAccountingSync === "function"){
          await window.vetVerifyAccountingSync();
        }
        out.textContent = `Visiškas švarus startas atliktas ir patvirtintas debesyje. Išliko neutralių vaistų kortelių: ${Object.keys(payload.medicines.catalog).length}.`;
      } else {
        out.textContent = `Visiškas švarus startas atliktas vietoje. Išliko neutralių vaistų kortelių: ${Object.keys(payload.medicines.catalog).length}.`;
      }
    }catch(e){
      out.textContent = (changed ? "Vietinis valymas atliktas, bet debesies patvirtinimas nepavyko: " : "Valymas neatliktas: ") + e.message;
    }finally{
      btn.disabled = false;
    }
  };
}

window.vetCleanStart = Object.freeze({ buildCleanStartPayload });

