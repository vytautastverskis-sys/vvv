"use strict";
// This device is the designated source; no unattended browser-to-browser reconciliation.
(function(){
  const panel=$("auto-backup-panel"),box=$("auto-backup-status"),enable=$("auto-backup-enable"),
    pause=$("auto-backup-pause"),runBtn=$("auto-backup-run"),versions=$("auto-backup-version"),download=$("auto-backup-download");
  if(!panel||!box||!enable||!pause||!runBtn||!versions||!download)return;
  const KEY="vet_backup_primary_v1",MAX=5*1024*1024;
  let busy=false, sizeMiB=null;
  const stores=[["gyvuliai",STORE_A],["vaistai",STORE_M],["gydymai",STORE_T],["narkotiniai",STORE_N],["tiekejai",STORE_SUP]];
  const day=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Vilnius",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const readLocal=()=>{try{return JSON.parse(localStorage.getItem(KEY)||"null");}catch{return null;}};
  const saveLocal=x=>localStorage.setItem(KEY,JSON.stringify(x));
  function capture(){
    const backup={};
    for(const [name,key] of stores){
      const raw=localStorage.getItem(key);
      if(raw===null)throw Error("missing");
      backup[name]=JSON.parse(raw);
    }
    if(!Array.isArray(backup.tiekejai))throw Error("suppliers");
    validateBackupData(backup);
    const bytes=new TextEncoder().encode(JSON.stringify(backup)).length;
    sizeMiB=bytes/(1024*1024);
    if(bytes>MAX)throw Error("size");
    return backup;
  }
  function display(type,text){box.textContent="";msg(box,type,text);}
  function setBusy(v){busy=v;for(const b of [enable,pause,runBtn,download])b.disabled=v;}
  const labels={farms:"ūkiai",animals:"gyvuliai",catalog:"preparatai",batches:"partijos",movements:"vaistų judėjimai",treatments:"gydymai",withdrawals:"narkotinių nurašymai",corrections:"korekcijos",suppliers:"tiekėjai"};
  const resultLabels={"ready":"Paruošta","r2-saved":"Cloudflare kopija patikrinta","monthly-saved":"Supabase mėnesinė kopija patikrinta","unchanged":"Duomenys nepasikeitė – nauja kopija nereikalinga","blocked":"Kopijavimas sustabdytas","not-enabled":"Neįjungta"};
  function render(d,local,user){
    if(!d||d.ok!==true)throw Error("response");
    const selected=versions.value;
    versions.textContent="";
    const base=el("option","Pasirinkti kopiją");base.value="";versions.appendChild(base);
    for(const c of d.copies||[]){
      const title=c.kind==="monthly"?"Supabase mėnesinė":c.kind==="weekly"?"Cloudflare savaitinė":"Cloudflare kasdienė";
      const item=el("option",title+" – "+c.day);item.value=c.id;versions.appendChild(item);
    }
    if([...versions.options].some(o=>o.value===selected))versions.value=selected;
    if(local?.user===user.id&&d.primary){saveLocal({...local,enabled:d.enabled===true&&!d.blocked,lastDay:d.lastDay||"",blocked:d.blocked===true});}
    if(d.blocked){
      const details=(d.warning||[]).filter(k=>Object.hasOwn(labels,k)).map(k=>labels[k]).join(", ");
      const note="Aptiktas duomenų sumažėjimas ("+(details||"apskaita")+"). Automatinės kopijos sustabdytos; ankstesnės kopijos išsaugotos.";
      display("warn",note);panel.open=true;
      if(local?.user===user.id&&!local.blocked)alert(note);
    }else if(d.enabled&&!d.primary)display("warn","Automatinės kopijos įjungtos kitame pagrindiniame įrenginyje.");
    else display(d.enabled?"ok":"warn",(d.enabled?"Įjungta. ":"Sustabdyta / neįjungta. ")+(resultLabels[d.result]||"")+(d.lastDay?" ("+d.lastDay+")":"")+(sizeMiB!==null?" Vietinė kopija: "+sizeMiB.toFixed(2)+" MiB."+(sizeMiB>=4?" Artėja 5 MiB riba; reikės padidinti kopijos limitą.":""):""));
  }
  async function errorMessage(error){
    const labels={"Verified first backup required":"Pirmiausia reikia patikrintos pirmosios debesies kopijos.","Different primary device":"Kopijų šaltinis jau pasirinktas kitame įrenginyje.","Backup already running":"Kopija jau tikrinama.","Backup too large":"Kopija viršija šio etapo 5 MiB ribą.","Backup not found":"Kopija nerasta.","Sign in required":"Prisijunk prie Supabase."};
    let text="Debesies kopijų veiksmas nepavyko. Ankstesnės kopijos neperrašytos.";
    try{const p=await error.context.json();if(Object.hasOwn(labels,p?.error))text=labels[p.error];}catch{}
    display("warn",text);
  }
  async function digest(b){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(b)))),x=>x.toString(16).padStart(2,"0")).join("");}
  async function work(action,manual=false){
    if(busy||!navigator.onLine||!window.vetSupabase){if(manual&&!busy)display("warn","Reikalingas interneto ryšys ir prisijungimas.");return;}
    let local=readLocal();
    if(!manual&&(!local?.enabled||local.lastDay===day()||local.blocked))return;
    setBusy(true);
    try{
      const sb=window.vetSupabase,{data,error}=await sb.auth.getSession(),user=data?.session?.user;
      if(error||!user){if(manual)display("warn","Pirmiausia prisijunk.");return;}
      if(!manual&&local?.user!==user.id)return;
      if(action==="enable"){
        if(local&&local.user!==user.id){display("warn","Ši naršyklė susieta su kita paskyra. Nenaudok svetimos vietinės apskaitos.");return;}
        if(!confirm("Ar šiame įrenginyje yra naujausi ir visi tavo apskaitos duomenys? Įjungti automatines kopijas paskyrai "+(user.email||"")+" tik šiame įrenginyje?"))return;
        try{capture();}catch{display("warn","Ne visos vietinės duomenų dalys tinkamos arba kopija per didelė.");return;}
        if(!local){
          local={user:user.id,device:crypto.randomUUID(),enabled:false,lastDay:""};
          // Persist device ID first so a lost response does not strand the primary binding.
          saveLocal(local);
        }
      }
      const device=local?.user===user.id?local.device:crypto.randomUUID();
      const invoke=async body=>sb.functions.invoke("vet-backup-auto",{body:{...body,device}});
      if(action==="run"&&local?.user!==user.id){action="status";}
      let request={action};
      if(action==="run"){
        try{request.backup=capture();}catch(e){display("warn",e?.message==="size"?"Kopija viršija dabartinę 5 MiB ribą. Naujų kopijų nekuriama, išsaugok vietinį JSON ir pranešk DI.":"Nepavyko patikrinti visų vietinių duomenų dalių. Nieko neišsiųsta.");panel.open=true;return;}
      }
      if(action==="download"){
        if(!versions.value){display("warn","Pasirink kopiją sąraše.");return;}
        request.id=versions.value;
      }
      const result=await invoke(request);
      if(result.error){if(manual||action==="run")await errorMessage(result.error);return;}
      if(action==="download"){
        const d=result.data;validateBackupData(d.backup);
        if(d.ok!==true||d.verified!==true||!Array.isArray(d.backup.tiekejai)||await digest(d.backup)!==d.sha256)throw Error("integrity");
        const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(d.backup,null,2)],{type:"application/json"}));
        a.download="vet_debesies_kopija_"+(versions.value.replace(/[^a-z0-9:-]/gi,"").replace(":","-"))+".json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
        display("ok","Patikrinta kopija atsisiųsta. Apskaitos duomenys nepakeisti.");return;
      }
      render(result.data,local,user);
      if(action==="enable"&&result.data.enabled&&result.data.primary&&!result.data.blocked){
        setBusy(false);return await work("run",true);
      }
    }catch{display("warn","Nepavyko atlikti debesies kopijos veiksmo. Vietiniai duomenys nepakeisti.");}
    finally{setBusy(false);}
  }
  enable.onclick=()=>work("enable",true);
  pause.onclick=()=>work("pause",true);
  runBtn.onclick=()=>work("run",true);
  download.onclick=()=>work("download",true);
  panel.addEventListener("toggle",()=>{if(panel.open)work("status",true);});
  // No continuous transfers: at most one successful check per Vilnius calendar day.
  setTimeout(()=>work("run"),15000);
  setInterval(()=>work("run"),30*60*1000);
  window.addEventListener("online",()=>work("run"));
})();
