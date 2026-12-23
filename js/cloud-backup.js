"use strict";
// Pirmoji visa debesies kopija. Neskaitoma per load*() – jos gali tyliai grąžinti tuščius duomenis.
(function () {
  const create = $("cloud-backup-create"), download = $("cloud-backup-download"), box = $("cloud-backup-status");
  if (!create || !download || !box) return;
  const stores = [["gyvuliai", STORE_A], ["vaistai", STORE_M], ["gydymai", STORE_T], ["narkotiniai", STORE_N], ["tiekejai", STORE_SUP]];
  const maxBytes = 5 * 1024 * 1024;
  const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
  function capture() {
    const backup = {};
    for (const [part, key] of stores) {
      const raw = localStorage.getItem(key);
      if (raw === null) throw new Error("Trūksta vietinių duomenų dalies: " + part + ". Kopija nesukurta.");
      try { backup[part] = JSON.parse(raw); }
      catch { throw new Error("Netinkamas vietinių duomenų formatas: " + part + ". Kopija nesukurta."); }
    }
    if (!Array.isArray(backup.tiekejai)) throw new Error("Netinkami tiekėjų duomenys.");
    validateBackupData(backup);
    if (!object(backup.gyvuliai.farms) || !object(backup.vaistai.batches)) throw new Error("Netinkami kopijos duomenys.");
    const bytes = new TextEncoder().encode(JSON.stringify(backup)).length;
    if (bytes > maxBytes) throw new Error("Kopija per didelė šiam bandymui (5 MB). Naudok vietinį JSON eksportą.");
    return backup;
  }
  async function digest(backup) {
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(backup)));
    return Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,"0")).join("");
  }
  const descriptions = {
    "Backup not found":"Debesyje dar nėra pirmosios kopijos.",
    "Invalid backup":"Kopijos duomenys netinkami.",
    "Backup too large":"Kopija viršija šio bandymo dydžio ribą.",
    "Backup integrity check failed":"Kopijos vientisumo patikra nepavyko. Ankstesnė kopija neperrašyta.",
    "Backup storage unavailable":"Cloudflare saugykla nepasiekiama.",
    "Backup configuration missing":"Nesukonfigūruota debesies saugykla.",
    "Sign in required":"Pirmiausia prisijunk prie Supabase.",
  };
  async function showError(error) {
    const response = error?.context, status = response?.status;
    let message = status === 401 ? descriptions["Sign in required"] : status === 404 ? "Kopija nerasta arba debesies funkcija dar neįdiegta." : "Debesies kopijos veiksmas nepavyko.";
    try {
      const payload = await response.json();
      if (Object.hasOwn(descriptions, payload?.error)) message = descriptions[payload.error];
    } catch {}
    msg(box, "warn", message + (Number.isInteger(status) && status >= 100 && status <= 599 ? " (HTTP " + status + ")" : ""));
  }
  async function run(action) {
    if (create.disabled || download.disabled) return;
    box.textContent = "";
    if (!navigator.onLine || !window.vetSupabase) { msg(box, "warn", "Debesies jungčiai reikalingas internetas."); return; }
    create.disabled = download.disabled = true;
    try {
      const sb = window.vetSupabase;
      const {data:sessionData,error:sessionError} = await sb.auth.getSession();
      const user = sessionData?.session?.user;
      if (sessionError || !user) { msg(box,"warn",descriptions["Sign in required"]); return; }
      let body = {action};
      if (action === "create") {
        let backup;
        try { backup = capture(); } catch { msg(box,"warn","Nepavyko patikrinti visų penkių vietinių duomenų dalių arba kopija per didelė. Nieko neišsiųsta. Pirmiausia atsisiųsk vietinį JSON ir patikrink duomenis."); return; }
        if (!confirm("Įkelti visų penkių apskaitos dalių kopiją į privačią Cloudflare saugyklą, susietą su paskyra " + (user.email || "") + "? Esama kopija nebus perrašyta.")) return;
        body.backup = backup;
      }
      msg(box,"ok","Tikrinama debesies kopija…");
      const {data,error} = await sb.functions.invoke("vet-backup-first",{body});
      box.textContent = "";
      if (error) { await showError(error); return; }
      if (!data || data.ok !== true || data.verified !== true || !/^[a-f0-9]{64}$/.test(data.sha256 || "")) {
        msg(box,"warn","Debesies kopija nepatvirtinta."); return;
      }
      if (action === "create") {
        if (data.existing !== true && await digest(body.backup) !== data.sha256) { msg(box,"warn","Kopijos kontrolinė suma nesutampa."); return; }
        msg(box,"ok",data.existing === true ? "Pirmoji debesies kopija jau yra ir patikrinta. Ji neperrašyta." : "Pilna debesies kopija įrašyta ir nuskaityta. Vientisumas patvirtintas.");
      } else {
        validateBackupData(data.backup);
        if (!Array.isArray(data.backup.tiekejai) || await digest(data.backup) !== data.sha256) { msg(box,"warn","Kopijos vientisumo patikra nepavyko. Failas neatsisiųstas."); return; }
        const blob = new Blob([JSON.stringify(data.backup,null,2)],{type:"application/json"});
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "vet_debesies_pirmoji_kopija.json";
        a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),1000);
        msg(box,"ok","Patikrinta debesies kopija atsisiųsta. Apskaitos duomenys nepakeisti.");
      }
    } catch {
      box.textContent = "";
      msg(box,"warn","Kopijos veiksmas nepavyko. Vietiniai apskaitos duomenys nepakeisti.");
    } finally { create.disabled = download.disabled = false; }
  }
  create.onclick = ()=>run("create");
  download.onclick = ()=>run("download");
})();
