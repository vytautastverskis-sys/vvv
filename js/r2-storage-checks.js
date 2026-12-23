"use strict";
// Rankinis dviejų R2 saugyklų ryšio bandymas. Jokie apskaitos įrašai nesiunčiami.
(function () {
  const button = $("r2-storage-check"), box = $("r2-storage-status");
  if (!button || !box) return;
  const checks = [
    ["r2-registry-check", "Preparatų aprašai (vet-registry)"],
    ["r2-backups-check", "Atsarginės kopijos (vet-backups)"]
  ];
  const stages = {write:"įrašymas", read:"skaitymas", verify:"turinio patikra", cleanup:"bandomojo failo pašalinimas", connection:"prisijungimas"};
  const reasons = {"R2 secrets missing":"trūksta saugyklos konfigūracijos", "R2 endpoint invalid":"netinkamas ES R2 adresas", "Sign in required":"reikia prisijungti", "R2 connection test failed":"R2 bandymas nepavyko"};
  const httpCode = n => Number.isInteger(n) && n >= 100 && n <= 599;
  async function check(sb, name, label) {
    try {
      const {data, error} = await sb.functions.invoke(name, {body:{type:"check"}});
      if (!error && data?.ok === true && data.write === true && data.read === true && data.cleanup === true) {
        msg(box, "ok", label + ": veikia – bandomasis failas įrašytas, nuskaitytas ir pašalintas.");
        return;
      }
      const response = error?.context, status = response?.status;
      let detail = "";
      try {
        const payload = await response.json();
        if (Object.hasOwn(reasons, payload?.error)) detail = reasons[payload.error];
        if (Object.hasOwn(stages, payload?.stage)) detail += (detail ? " – " : "") + stages[payload.stage];
        if (httpCode(payload?.r2_status)) detail += " (R2 HTTP " + payload.r2_status + ")";
        if (payload?.cleanup === false) detail += ". Galėjo likti bandomasis failas.";
      } catch {}
      if (!detail && status === 401) detail = "reikia prisijungti";
      if (!detail && status === 404) detail = "funkcija dar neįdiegta";
      msg(box, "warn", label + ": patikra nepavyko" + (httpCode(status) ? " (Supabase HTTP " + status + ")" : "") + (detail ? " – " + detail : "."));
    } catch {
      msg(box, "warn", label + ": patikra nepavyko. Patikrink interneto ryšį.");
    }
  }
  button.onclick = async () => {
    if (button.disabled) return;
    box.textContent = "";
    if (navigator.onLine === false) { msg(box, "warn", "Nėra interneto ryšio."); return; }
    const sb = window.vetSupabase;
    if (!sb) { msg(box, "warn", "Nepavyko užkrauti debesies jungties. Atnaujink puslapį."); return; }
    button.disabled = true;
    const original = button.textContent;
    button.textContent = "Tikrinama…";
    try {
      const {data, error} = await sb.auth.getSession();
      if (error || !data?.session?.user) { msg(box, "warn", "Pirmiausia prisijunk prie Supabase programėlėje."); return; }
      for (const [name, label] of checks) await check(sb, name, label);
    } catch {
      msg(box, "warn", "Nepavyko patikrinti prisijungimo. Bandyk dar kartą.");
    } finally {
      button.disabled = false;
      button.textContent = original;
    }
  };
})();
