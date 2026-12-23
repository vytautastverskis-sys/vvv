// Supabase prisijungimo ir sinchronizacijos modulis (vetas3.html)
// Vienkryptis būsenos kopijų įkėlimas į vet_sync_snapshots; duomenų parsiuntimo dar nėra.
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
  const ALLOWED_STORES = new Set(["vet_gyvuliai_v1", "vet_vaistai_v1", "vet_gydymai_v1", "vet_narkotiniai_v1", "vet_tiekejai_v1"]);
  let activeUser = null;
  let running = false;
  let timer;
  function status(text) {
    const node = document.getElementById("sb-status");
    if (node) node.textContent = text;
  }
  function getQueue() {
    const raw = localStorage.getItem(SYNC_QUEUE_KEY);
    const q = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(q)) throw new Error("Neteisingas vietinės eilės formatas; eilė nepakeista.");
    return q;
  }
  function saveQueue(q) {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(q));
  }
  function scheduleSync() {
    clearTimeout(timer);
    timer = setTimeout(() => syncNow(false), 350);
  }
  window.vetQueueSync = function (table, record) {
    if (!ALLOWED_STORES.has(table)) return;
    try {
      const q = getQueue();
      q.push({ id: crypto.randomUUID(), table, record, user_id: activeUser?.id || null, queued_at: new Date().toISOString() });
      saveQueue(q);
      if (navigator.onLine && activeUser) scheduleSync();
    } catch (e) {
      status("Debesis: nepavyko įrašyti siuntimo eilės; vietiniai duomenys išsaugoti.");
      console.warn("Sinchronizavimo eilės klaida", e.name);
    }
  };
  function migrateLegacy(item) {
    // Sena versija masyvą pavertė objektu su skaitiniais raktais.
    const raw = item.record;
    if (item.table === "vet_tiekejai_v1" && raw && !Array.isArray(raw)) {
      const keys = Object.keys(raw).filter(k => k !== "updated_at");
      if (keys.every((k, i) => k === String(i))) return keys.map(k => raw[k]);
    }
    return raw;
  }
  const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  function canonicalJson(value) {
    if (Array.isArray(value)) return value.map(canonicalJson);
    if (value && typeof value === "object")
      return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalJson(value[key])]));
    return value;
  }
  function sameJson(a,b) { return JSON.stringify(canonicalJson(a)) === JSON.stringify(canonicalJson(b)); }
  async function insertSnapshot(item, user) {
    const record = migrateLegacy(item);
    if (record === null || typeof record !== "object")
      throw new Error("Neteisingas vietinės kopijos turinys; įrašas paliktas eilėje.");
    const payload = {
      id: item.id, user_id: user.id, store_key: item.table,
      payload: record, queued_at: item.queued_at
    };
    const { error } = await sb.from("vet_sync_snapshots").insert(payload);
    if (!error) return;
    if (error.code !== "23505") throw error;
    // Galimas pakartojimas po nutrūkusio atsakymo: pašalinti tik įsitikinus, kad ta pati kopija jau yra.
    const { data: existing, error: readError } = await sb.from("vet_sync_snapshots")
      .select("id,user_id,store_key,payload,queued_at")
      .eq("id", item.id).eq("user_id", user.id).maybeSingle();
    if (readError) throw readError;
    if (!existing || existing.user_id !== user.id || existing.store_key !== item.table ||
        !sameJson(existing.payload, record) ||
        Date.parse(existing.queued_at) !== Date.parse(item.queued_at))
      throw new Error("Kopijos ID konfliktas; vietinė eilė nepakeista.");
  }
  async function sendQueue(manual) {
    if (!navigator.onLine) { status("Debesis: nėra interneto; duomenys vietoje."); return; }
    const { data: sessionData, error: sessionError } = await sb.auth.getSession();
    if (sessionError) throw sessionError;
    const user = sessionData?.session?.user;
    if (!user || activeUser?.id !== user.id) return;
    let q = getQueue();
    const unowned = q.filter(item => ALLOWED_STORES.has(item.table) && !item.user_id);
    if (unowned.length && manual && confirm("Rasta " + unowned.length + " vietinių įrašų be paskyros. Ar įkelti juos į " + user.email + " Supabase paskyrą?")) {
      q = q.map(item => ALLOWED_STORES.has(item.table) && !item.user_id ? {
        ...item, id: item.id || crypto.randomUUID(), user_id: user.id
      } : item);
      saveQueue(q);
    }
    // Senesni eilės elementai gali neturėti UUID ar laiko. Keičiamas tik esamo naudotojo siuntimo metaduomenų formatas.
    let migrated = false;
    q = q.map(item => {
      if (!ALLOWED_STORES.has(item.table) || item.user_id !== user.id) return item;
      if (UUID.test(String(item.id || "")) && Number.isFinite(Date.parse(item.queued_at))) return item;
      migrated = true;
      return { ...item, id: UUID.test(String(item.id || "")) ? item.id : crypto.randomUUID(),
        queued_at: Number.isFinite(Date.parse(item.queued_at)) ? new Date(item.queued_at).toISOString() : new Date().toISOString() };
    });
    if (migrated) saveQueue(q);
    const eligible = q.filter(item => ALLOWED_STORES.has(item.table) && item.user_id === user.id && item.id);
    let errorText = "";
    for (const item of eligible) {
      if (activeUser?.id !== user.id) break;
      try {
        await insertSnapshot(item, user);
        // Perskaitome Naujai: siuntimo metu pridėti įrašai išlieka.
        saveQueue(getQueue().filter(x => x.id !== item.id || x.user_id !== user.id));
      } catch (e) {
        errorText = e.code ? e.code + ": " + (e.message || "") : (e.message || "Nežinoma klaida");
        break;
      }
    }
    const remaining = getQueue();
    if (activeUser?.id !== user.id) return;
    if (errorText) {
      status("Debesis: liko " + remaining.length + " – " + errorText);
      if (manual) alert("Sinchronizavimo klaida: " + errorText + "\nVietiniai duomenys ir eilė išsaugoti. Patikrinkite vet_sync_snapshots lentelės struktūrą ir prieigos taisykles.");
    } else if (remaining.length) {
      status("Debesis: liko " + remaining.length + " (nepatvirtinti arba kitos paskyros įrašai)");
    } else {
      localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
      status("Debesis: " + user.email + " (kopijos įkeltos)");
    }
  }
  async function syncNow(manual) {
    if (running) return;
    running = true;
    try {
      if (navigator.locks) {
        await navigator.locks.request("vet-sync-queue", { ifAvailable: true }, async lock => { if (lock) await sendQueue(manual); });
      } else {
        await sendQueue(manual);
      }
    } catch (e) {
      status("Debesis: nepavyko sinchronizuoti; eilė išsaugota. " + (e.message || ""));
      if (manual) alert("Sinchronizavimo klaida: " + (e.message || "") + "\nVietiniai duomenys nekeičiami.");
    } finally { running = false; }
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
      const user = data.session?.user || (await sb.auth.getSession()).data?.session?.user || null;
      updateAuthUI(user);
      syncNow(false);
    }
  }
  function updateAuthUI(user) {
    activeUser = user || null;
    const statusEl = document.getElementById("sb-status");
    const loginBtn = document.getElementById("sb-login-btn");
    const logoutBtn = document.getElementById("sb-logout-btn");
    const syncBtn = document.getElementById("sb-sync-btn");
    if (!statusEl || !loginBtn || !logoutBtn || !syncBtn) return;
    if (user) {
      let qLen = 0;
      try { qLen = getQueue().length; } catch { status("Debesis: eilės klaida; vietiniai duomenys nepakeisti."); }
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
    if (activeUser && navigator.onLine) scheduleSync();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
