// Supabase prisijungimo ir sinchronizacijos modulis (vetas3.html)
// BANDOMOJI VERSIJA: nenaudoti su tikrais apskaitos duomenimis, kol nepatikrinta schema, RLS ir sinchronizavimas.
(function () {
  const SUPABASE_URL = "https://rywgcpjmivreklczzmpy.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_Lw-AY-bhMOFjo46kf2eWqA_t_-oPcWf";
  const SYNC_QUEUE_KEY = "vet_sync_queue_v1";
  const LAST_SYNC_KEY = "vet_last_sync_v1";
  if (!window.supabase || !window.supabase.createClient) {
    console.warn("Supabase JS biblioteka neužkrauta.");
    return;
  }
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  window.vetSupabase = sb;
  function mountAuthBar() {
    const topbar = document.querySelector(".topbar");
    if (!topbar || document.getElementById("sb-auth-bar")) return;
    const bar = document.createElement("div");
    bar.id = "sb-auth-bar";
    bar.className = "farmbar";
    bar.style.fontSize = "0.88rem";
    bar.innerHTML = `
      <span id="sb-status" style="color:var(--mut)">Debesis: neprisijungta</span>
      <button type="button" id="sb-sync-btn" class="sec" style="padding:4px 10px;font-size:.85rem;display:none">Sinchronizuoti</button>
      <button type="button" id="sb-login-btn" class="sec" style="padding:4px 10px;font-size:.85rem">Prisijungti</button>
      <button type="button" id="sb-logout-btn" class="sec" style="padding:4px 10px;font-size:.85rem;display:none">Atsijungti</button>
    `;
    topbar.appendChild(bar);
    document.getElementById("sb-login-btn").addEventListener("click", openLoginPrompt);
    document.getElementById("sb-sync-btn").addEventListener("click", () => syncNow(true));
    document.getElementById("sb-logout-btn").addEventListener("click", async () => {
      await sb.auth.signOut();
      updateAuthUI(null);
    });
  }
  function getQueue() {
    try { return JSON.parse(localStorage.getItem(SYNC_QUEUE_KEY) || "[]"); }
    catch { return []; }
  }
  function saveQueue(q) {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(q));
  }
  window.vetQueueSync = function (table, record) {
    const q = getQueue();
    q.push({ table, record: { ...record, updated_at: new Date().toISOString() }, queued_at: new Date().toISOString() });
    saveQueue(q);
    if (navigator.onLine) syncNow(false);
  };
  async function syncNow(manual) {
    const statusEl = document.getElementById("sb-status");
    if (!navigator.onLine) {
      if (manual) alert("Šiuo metu nėra interneto ryšio. Pakeitimai išsaugoti lokaliai.");
      return;
    }
    const { data: sessionData } = await sb.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) return;
    const q = getQueue();
    if (q.length === 0) {
      if (manual && statusEl) statusEl.textContent = "Debesis: " + user.email + " (viskas sinchronizuota)";
      return;
    }
    if (statusEl) statusEl.textContent = "Sinchronizuojama (" + q.length + ")...";
    const remaining = [];
    for (const item of q) {
      try {
        const payload = { ...item.record, user_id: user.id };
        const { error } = await sb.from(item.table).upsert(payload, { onConflict: "id" });
        if (error) remaining.push(item);
      } catch { remaining.push(item); }
    }
    saveQueue(remaining);
    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
    if (statusEl) {
      statusEl.textContent = remaining.length === 0
        ? "Debesis: " + user.email + " (sinchronizuota)"
        : "Debesis: liko " + remaining.length + " nesinchronizuotų";
    }
  }
  window.vetSyncNow = () => syncNow(true);
  async function openLoginPrompt() {
    const email = prompt("Įveskite el. paštą (prisijungimui arba registracijai):");
    if (!email) return;
    const password = prompt("Įveskite slaptažodį (bent 6 simboliai):");
    if (!password) return;
    const statusEl = document.getElementById("sb-status");
    if (statusEl) statusEl.textContent = "Jungiamasi...";
    let { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    if (error && error.message && error.message.toLowerCase().includes("invalid login")) {
      if (confirm("Paskyra nerasta arba neteisingas slaptažodis. Sukurti naują paskyrą?")) {
        const res = await sb.auth.signUp({ email: email.trim(), password });
        data = res.data; error = res.error;
        if (!error) alert("Paskyra sukurta! Patikrinkite savo el. paštą.");
      }
    }
    if (error) {
      alert("Prisijungimo klaida: " + error.message);
      updateAuthUI(null);
    } else {
      const user = data.user || (await sb.auth.getUser()).data.user;
      updateAuthUI(user);
      syncNow(false);
    }
  }
  function updateAuthUI(user) {
    const statusEl = document.getElementById("sb-status");
    const loginBtn = document.getElementById("sb-login-btn");
    const logoutBtn = document.getElementById("sb-logout-btn");
    const syncBtn = document.getElementById("sb-sync-btn");
    if (!statusEl || !loginBtn || !logoutBtn || !syncBtn) return;
    if (user) {
      const qLen = getQueue().length;
      statusEl.textContent = "Debesis: " + (user.email || "prisijungta") + (qLen ? ` (eilėje: ${qLen})` : "");
      statusEl.style.color = "var(--acc)";
      loginBtn.style.display = "none";
      logoutBtn.style.display = "inline-block";
      syncBtn.style.display = "inline-block";
    } else {
      statusEl.textContent = "Debesis: neprisijungta";
      statusEl.style.color = "var(--mut)";
      loginBtn.style.display = "inline-block";
      logoutBtn.style.display = "none";
      syncBtn.style.display = "none";
    }
  }
  async function init() {
    mountAuthBar();
    const { data } = await sb.auth.getSession();
    updateAuthUI(data?.session?.user || null);
    sb.auth.onAuthStateChange((_event, session) => updateAuthUI(session?.user || null));
    window.addEventListener("online", () => syncNow(false));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
