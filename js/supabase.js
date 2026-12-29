// Supabase prisijungimo ir abipusio sinchronizavimo modulis (vetas3.html)
// Naudoja esamą vet_sync_snapshots lentelę (RLS: tik savo user_id).
// Palaiko darbą neprisijungus, automatinį įkėlimą/parsisiuntimą, 3 krypčių sujungimą ir konfliktų peržiūrą.
(function () {
  const SUPABASE_URL = "https://rywgcpjmivreklczzmpy.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_Lw-AY-bhMOFjo46kf2eWqA_t_-oPcWf";
  const SYNC_QUEUE_KEY = "vet_sync_queue_v1";
  const LAST_SYNC_KEY = "vet_last_sync_v1";
  const SYNC_META_KEY = "vet_sync_meta_v1";
  const SYNC_CONFLICTS_KEY = "vet_sync_conflicts_v1";
  const POLL_INTERVAL_MS = 60000;
  const VISIBILITY_THROTTLE_MS = 15000;

  if (!window.supabase || !window.supabase.createClient) {
    console.warn("Supabase JS biblioteka neužkrauta.");
    return;
  }
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  window.vetSupabase = sb;

  const ALLOWED_STORES = new Set([
    "vet_gyvuliai_v1",
    "vet_vaistai_v1",
    "vet_gydymai_v1",
    "vet_narkotiniai_v1",
    "vet_tiekejai_v1"
  ]);
  const STORE_LABELS = {
    vet_gyvuliai_v1: "Gyvuliai ir ūkiai",
    vet_vaistai_v1: "Vaistai, partijos ir likučiai",
    vet_gydymai_v1: "Gydymų žurnalas",
    vet_narkotiniai_v1: "Narkotiniai vaistai",
    vet_tiekejai_v1: "Tiekėjų katalogas"
  };

  let activeUser = null;
  let running = false;
  let timer;
  let pollTimer;
  let lastAutoPullAt = 0;

  function status(text) {
    const node = document.getElementById("sb-status");
    if (node) node.textContent = text;
  }

  function safeJsonParse(raw, fallback) {
    if (!raw) return fallback;
    try { return JSON.parse(raw); } catch { return fallback; }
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

  function getMetaAll() {
    const m = safeJsonParse(localStorage.getItem(SYNC_META_KEY), {});
    return m && typeof m === "object" && !Array.isArray(m) ? m : {};
  }

  function getUserMeta(userId) {
    const all = getMetaAll();
    const u = all[userId];
    return u && typeof u === "object" && !Array.isArray(u) ? u : {};
  }

  function setStoreMeta(userId, storeKey, entry) {
    const all = getMetaAll();
    if (!all[userId] || typeof all[userId] !== "object") all[userId] = {};
    all[userId][storeKey] = entry;
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(all));
  }

  function getConflictsAll() {
    const c = safeJsonParse(localStorage.getItem(SYNC_CONFLICTS_KEY), []);
    return Array.isArray(c) ? c : [];
  }

  function saveConflictsAll(list) {
    localStorage.setItem(SYNC_CONFLICTS_KEY, JSON.stringify(list));
  }

  function getUserConflicts(userId) {
    if (!userId) return [];
    return getConflictsAll().filter(c => c && c.user_id === userId);
  }

  function scheduleSync() {
    clearTimeout(timer);
    timer = setTimeout(() => syncNow(false), 350);
  }

  function migrateLegacyValue(storeKey, raw) {
    if (storeKey === "vet_tiekejai_v1" && raw && !Array.isArray(raw)) {
      const keys = Object.keys(raw).filter(k => k !== "updated_at");
      if (keys.every((k, i) => k === String(i))) return keys.map(k => raw[k]);
    }
    return raw;
  }

  function migrateLegacy(item) {
    return migrateLegacyValue(item.table, item.record);
  }

  const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

  function canonicalJson(value) {
    if (Array.isArray(value)) return value.map(canonicalJson);
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.keys(value).sort().map(key => [key, canonicalJson(value[key])])
      );
    }
    return value;
  }

  function canonicalStr(value) {
    return JSON.stringify(canonicalJson(value));
  }

  function sameJson(a, b) {
    return canonicalStr(a) === canonicalStr(b);
  }

  function quickHash(value) {
    const s = canonicalStr(value) || "";
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 0x01000193);
      h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
    }
    return (h1 >>> 0).toString(16).padStart(8, "0") +
      (h2 >>> 0).toString(16).padStart(8, "0") +
      ":" + s.length;
  }

  function defaultStoreValue(storeKey) {
    if (storeKey === "vet_gyvuliai_v1") return { farms: {}, animals: {} };
    if (storeKey === "vet_vaistai_v1") return { catalog: {}, batches: {}, movements: [] };
    if (storeKey === "vet_gydymai_v1") return { treatments: [] };
    if (storeKey === "vet_narkotiniai_v1") {
      return { pending: [], rejected: [], corrections: [], dismissedAlerts: [], withdrawals: [] };
    }
    if (storeKey === "vet_tiekejai_v1") return [];
    return null;
  }

  function readLocalStore(storeKey) {
    const raw = localStorage.getItem(storeKey);
    if (!raw) return defaultStoreValue(storeKey);
    try {
      return migrateLegacyValue(storeKey, JSON.parse(raw));
    } catch {
      return null;
    }
  }

  function isEmptyStore(storeKey, val) {
    if (!val || typeof val !== "object") return true;
    if (storeKey === "vet_gyvuliai_v1") {
      return Object.keys(val.farms || {}).length === 0 && Object.keys(val.animals || {}).length === 0;
    }
    if (storeKey === "vet_vaistai_v1") {
      return Object.keys(val.catalog || {}).length === 0 &&
        Object.keys(val.batches || {}).length === 0 &&
        (val.movements || []).length === 0;
    }
    if (storeKey === "vet_gydymai_v1") {
      return (val.treatments || []).length === 0;
    }
    if (storeKey === "vet_narkotiniai_v1") {
      return (val.pending || []).length === 0 &&
        (val.rejected || []).length === 0 &&
        (val.corrections || []).length === 0 &&
        (val.withdrawals || []).length === 0;
    }
    if (storeKey === "vet_tiekejai_v1") {
      return Array.isArray(val) ? val.length === 0 : Object.keys(val).length === 0;
    }
    return false;
  }

  function summarizeStore(storeKey, val) {
    if (!val || typeof val !== "object") return "tuščia";
    if (storeKey === "vet_gyvuliai_v1") {
      return `ūkių: ${Object.keys(val.farms || {}).length}, gyvulių: ${Object.keys(val.animals || {}).length}`;
    }
    if (storeKey === "vet_vaistai_v1") {
      return `kataloge: ${Object.keys(val.catalog || {}).length}, partijų: ${Object.keys(val.batches || {}).length}, judėjimų: ${(val.movements || []).length}`;
    }
    if (storeKey === "vet_gydymai_v1") {
      return `gydymų: ${(val.treatments || []).length}`;
    }
    if (storeKey === "vet_narkotiniai_v1") {
      return `laukiančių: ${(val.pending || []).length}, nurašymų: ${(val.withdrawals || []).length}`;
    }
    if (storeKey === "vet_tiekejai_v1") {
      return `tiekėjų: ${Array.isArray(val) ? val.length : 0}`;
    }
    return "duomenys";
  }

  function mergeObjectByKey(baseObj, localObj, remoteObj) {
    const b = baseObj && typeof baseObj === "object" ? baseObj : {};
    const l = localObj && typeof localObj === "object" ? localObj : {};
    const r = remoteObj && typeof remoteObj === "object" ? remoteObj : {};
    const keys = new Set([...Object.keys(b), ...Object.keys(l), ...Object.keys(r)]);
    const out = {};
    for (const k of keys) {
      const hasB = Object.prototype.hasOwnProperty.call(b, k);
      const hasL = Object.prototype.hasOwnProperty.call(l, k);
      const hasR = Object.prototype.hasOwnProperty.call(r, k);
      const lSameB = hasL === hasB && (!hasL || sameJson(l[k], b[k]));
      const rSameB = hasR === hasB && (!hasR || sameJson(r[k], b[k]));
      if (lSameB && rSameB) {
        if (hasB) out[k] = b[k];
      } else if (lSameB) {
        if (hasR) out[k] = r[k];
      } else if (rSameB) {
        if (hasL) out[k] = l[k];
      } else if (hasL && hasR && sameJson(l[k], r[k])) {
        out[k] = r[k];
      } else if (!hasL && !hasR) {
        // Abu pašalino tą patį įrašą
      } else {
        return { conflict: true, key: k };
      }
    }
    return { merged: out };
  }

  function mergeArrayById(baseArr, localArr, remoteArr) {
    const bList = Array.isArray(baseArr) ? baseArr : [];
    const lList = Array.isArray(localArr) ? localArr : [];
    const rList = Array.isArray(remoteArr) ? remoteArr : [];
    const toMap = (list) => {
      const m = new Map();
      for (const item of list) {
        if (!item || typeof item !== "object" || !item.id) return null;
        if (m.has(item.id)) return null;
        m.set(item.id, item);
      }
      return m;
    };
    const bMap = toMap(bList);
    const lMap = toMap(lList);
    const rMap = toMap(rList);
    if (!bMap || !lMap || !rMap) return { conflict: true };

    const orderedIds = [];
    const seen = new Set();
    for (const list of [rList, lList, bList]) {
      for (const item of list) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          orderedIds.push(item.id);
        }
      }
    }

    const out = [];
    for (const id of orderedIds) {
      const hasB = bMap.has(id);
      const hasL = lMap.has(id);
      const hasR = rMap.has(id);
      const lSameB = hasL === hasB && (!hasL || sameJson(lMap.get(id), bMap.get(id)));
      const rSameB = hasR === hasB && (!hasR || sameJson(rMap.get(id), bMap.get(id)));
      if (lSameB && rSameB) {
        if (hasB) out.push(bMap.get(id));
      } else if (lSameB) {
        if (hasR) out.push(rMap.get(id));
      } else if (rSameB) {
        if (hasL) out.push(lMap.get(id));
      } else if (hasL && hasR && sameJson(lMap.get(id), rMap.get(id))) {
        out.push(rMap.get(id));
      } else if (!hasL && !hasR) {
        // Abu pašalino
      } else {
        return { conflict: true, id };
      }
    }
    return { merged: out };
  }

  function tryThreeWayMerge(storeKey, base, local, remote) {
    if (local === null || typeof local !== "object" || remote === null || typeof remote !== "object") {
      return { conflict: true, reason: "Neteisingas vietinių arba debesies duomenų formatas." };
    }
    if (sameJson(local, remote)) return { merged: remote };
    if (!base) {
      if (isEmptyStore(storeKey, local)) return { merged: remote };
      if (isEmptyStore(storeKey, remote)) return { merged: local };
      return {
        conflict: true,
        reason: "Įrenginyje ir debesyje rasti skirtingi duomenys be bendros ankstesnės versijos."
      };
    }
    if (sameJson(local, base)) return { merged: remote };
    if (sameJson(remote, base)) return { merged: local };

    // Apskaitos kritiniai registrai: abipusis lygiagretus keitimas visada reikalauja peržiūros,
    // kad nebūtų dvigubo nurašymo arba narkotinio vaisto būsenos pakeitimo be gydytojo.
    if (storeKey === "vet_narkotiniai_v1") {
      return {
        conflict: true,
        reason: "Narkotinių vaistų žurnalas pakeistas abiejuose įrenginiuose. Būtina gydytojo peržiūra."
      };
    }
    if (storeKey === "vet_vaistai_v1") {
      return {
        conflict: true,
        reason: "Vaistų likučiai arba judėjimai pakeisti abiejuose įrenginiuose. Būtina peržiūra, kad nebūtų dvigubo nurašymo."
      };
    }
    if (storeKey === "vet_gydymai_v1") {
      const res = mergeArrayById(base.treatments, local.treatments, remote.treatments);
      if (res.conflict) {
        return { conflict: true, reason: "Tas pats gydymo įrašas pakeistas abiejuose įrenginiuose." };
      }
      return { merged: { ...remote, treatments: res.merged } };
    }
    if (storeKey === "vet_tiekejai_v1") {
      const res = mergeArrayById(base, local, remote);
      if (res.conflict) {
        return { conflict: true, reason: "Tas pats tiekėjas pakeistas abiejuose įrenginiuose." };
      }
      return { merged: res.merged };
    }
    if (storeKey === "vet_gyvuliai_v1") {
      const farmsRes = mergeObjectByKey(base.farms, local.farms, remote.farms);
      if (farmsRes.conflict) {
        return { conflict: true, reason: "Tas pats ūkis pakeistas abiejuose įrenginiuose." };
      }
      const animalsRes = mergeObjectByKey(base.animals, local.animals, remote.animals);
      if (animalsRes.conflict) {
        return { conflict: true, reason: "Tas pats gyvulio įrašas pakeistas abiejuose įrenginiuose." };
      }
      return { merged: { farms: farmsRes.merged, animals: animalsRes.merged } };
    }
    return { conflict: true, reason: "Nesuderinami pakeitimai abiejuose įrenginiuose." };
  }

  function refreshAppUI() {
    const fns = [
      "syncFarmSelectors",
      "renderA",
      "renderM",
      "renderT",
      "renderN",
      "renderBio",
      "renderSuppliersTable"
    ];
    for (const name of fns) {
      try {
        if (typeof window[name] === "function") window[name]();
      } catch (e) {
        console.warn("UI atnaujinimo klaida:", name, e.message);
      }
    }
  }

  function addConflictRecord(user, storeKey, remoteRow, localPayload, reason) {
    const list = getConflictsAll();
    const exists = list.some(
      c => c.user_id === user.id && c.store_key === storeKey && c.remote_id === remoteRow.id
    );
    if (exists) return;
    list.push({
      id: crypto.randomUUID(),
      user_id: user.id,
      store_key: storeKey,
      detected_at: new Date().toISOString(),
      reason,
      remote_id: remoteRow.id,
      remote_queued_at: remoteRow.queued_at || remoteRow.created_at || "",
      local_payload: localPayload,
      remote_payload: remoteRow.payload
    });
    saveConflictsAll(list);
  }

  function updateConflictButton() {
    const btn = document.getElementById("sb-conflicts-btn");
    if (!btn) return;
    const count = activeUser ? getUserConflicts(activeUser.id).length : 0;
    if (count > 0) {
      btn.style.display = "inline-block";
      btn.textContent = `Konfliktai (${count})`;
    } else {
      btn.style.display = "none";
    }
  }

  function downloadConflictJson(conflict) {
    const blob = new Blob([JSON.stringify({
      store_key: conflict.store_key,
      label: STORE_LABELS[conflict.store_key] || conflict.store_key,
      detected_at: conflict.detected_at,
      reason: conflict.reason,
      local_version: conflict.local_payload,
      cloud_version: conflict.remote_payload
    }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `konfliktas_${conflict.store_key}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function roundQty(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  function cloneJson(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function buildMedicineConflictProposal(conflict) {
    const local = conflict.local_payload && typeof conflict.local_payload === "object" ? conflict.local_payload : {};
    const remote = conflict.remote_payload && typeof conflict.remote_payload === "object" ? conflict.remote_payload : {};
    for(const field of ["biocideCredentials","supplyExpenses"]){if(!sameJson(local[field]||[],remote[field]||[]))return {blockedReason:"Skiriasi dokumentų arba sąskaitų išlaidų įrašai. Atsisiųsk abi versijas ir suderink jas, automatinis likučių sujungimas išjungtas.",affectedBatches:[],mergedPayload:null};}
    const catalog = { ...(remote.catalog || {}), ...(local.catalog || {}) };

    const localMvs = Array.isArray(local.movements) ? local.movements : [];
    const remoteMvs = Array.isArray(remote.movements) ? remote.movements : [];
    const remoteMvIds = new Set(remoteMvs.map(m => m && m.id).filter(Boolean));
    const localMvIds = new Set(localMvs.map(m => m && m.id).filter(Boolean));

    const invoiceIdentity=m=>m?.type==="užpajamavimas"&&m.invoice?.number&&m.invoice_line?JSON.stringify([String(m.invoice.supplier_code||m.invoice.supplier_id||m.invoice.supplier||"").toLowerCase(),String(m.invoice.number).trim().toLowerCase(),m.invoice_line]):null;
    const otherReceipts=new Set(remoteMvs.filter(m=>m.id&&!localMvIds.has(m.id)).map(invoiceIdentity).filter(Boolean));
    if(localMvs.some(m=>m.id&&!remoteMvIds.has(m.id)&&otherReceipts.has(invoiceIdentity(m))))return {blockedReason:"Abiejuose įrenginiuose aptikta ta pati sąskaitos eilutė. Nepajamuok antrą kartą; suderink dokumentą ir likutį.",affectedBatches:[],mergedPayload:null};
    const mergedMvs = [];
    const seenMv = new Set();
    for (const m of [...remoteMvs, ...localMvs]) {
      if (!m || typeof m !== "object") continue;
      if (m.id) {
        if (seenMv.has(m.id)) continue;
        seenMv.add(m.id);
      }
      mergedMvs.push(cloneJson(m));
    }
    mergedMvs.sort((a, b) => Date.parse(a.at || 0) - Date.parse(b.at || 0));

    const localBatches = local.batches && typeof local.batches === "object" ? local.batches : {};
    const remoteBatches = remote.batches && typeof remote.batches === "object" ? remote.batches : {};
    const batchIds = new Set([...Object.keys(remoteBatches), ...Object.keys(localBatches)]);
    const mergedBatches = {};
    const affectedBatches = [];

    for (const bid of batchIds) {
      const lb = localBatches[bid] || null;
      const rb = remoteBatches[bid] || null;
      const baseBatch = cloneJson(rb || lb);
      const localOnlyMvs = localMvs.filter(m => m && m.batch === bid && m.id && !remoteMvIds.has(m.id));
      const remoteOnlyMvs = remoteMvs.filter(m => m && m.batch === bid && m.id && !localMvIds.has(m.id));

      // Bendro kiekio sujungimas negali suderinti dviejų flakonų istorijų (ar jų galiojimo).
      const tracked = [lb, rb].some(b=>b && (Array.isArray(b.openedVials) ? b.openedVials.length>0 : b.openedVials!=null));
      if(tracked && (!lb || !rb || !sameJson(lb,rb) || localOnlyMvs.length || remoteOnlyMvs.length)){
        return {blockedReason:"Skiriasi pradarytų flakonų duomenys. Atsisiųsk abi versijas ir suderink faktiškus flakonus; bendro likučio sujungimas išjungtas.",affectedBatches:[],mergedPayload:null};
      }

      let proposedQty = Number(baseBatch.qty_left);
      let rawProposedQty = proposedQty;
      if (lb && rb) {
        const localOnlyDelta = localOnlyMvs.reduce((s, m) => s + (Number(m.qty) || 0), 0);
        rawProposedQty = roundQty((Number(rb.qty_left) || 0) + localOnlyDelta);
        proposedQty = Math.max(0, rawProposedQty);
      } else {
        proposedQty = Math.max(0, roundQty(Number(baseBatch.qty_left) || 0));
        rawProposedQty = proposedQty;
      }

      baseBatch.qty_left = proposedQty;
      mergedBatches[bid] = baseBatch;

      const qtyDiffers = !lb || !rb || roundQty(lb.qty_left) !== roundQty(rb.qty_left);
      if (qtyDiffers || localOnlyMvs.length > 0 || remoteOnlyMvs.length > 0) {
        affectedBatches.push({
          id: bid,
          name: baseBatch.name || bid,
          serial: baseBatch.serial || "",
          unit: baseBatch.unit || "",
          localQty: lb ? roundQty(lb.qty_left) : null,
          remoteQty: rb ? roundQty(rb.qty_left) : null,
          proposedQty,
          shortfall: rawProposedQty < 0,
          localOnlyMvs,
          remoteOnlyMvs
        });
      }
    }

    return {
      mergedPayload: { catalog, batches: mergedBatches, movements: mergedMvs, ...(local.biocideCredentials||remote.biocideCredentials?{biocideCredentials:local.biocideCredentials||remote.biocideCredentials}:{}), ...(local.supplyExpenses||remote.supplyExpenses?{supplyExpenses:local.supplyExpenses||remote.supplyExpenses}:{}) },
      affectedBatches
    };
  }

  async function resolveConflict(conflictId, choice, options) {
    if (!activeUser) return false;
    const all = getConflictsAll();
    const idx = all.findIndex(c => c.id === conflictId && c.user_id === activeUser.id);
    if (idx < 0) return false;
    const conflict = all[idx];
    const storeKey = conflict.store_key;

    if (choice === "remote") {
      localStorage.setItem(storeKey, JSON.stringify(conflict.remote_payload));
      saveQueue(getQueue().filter(x => !(x.table === storeKey && x.user_id === activeUser.id)));
      setStoreMeta(activeUser.id, storeKey, {
        syncedId: conflict.remote_id,
        syncedAt: conflict.remote_queued_at || new Date().toISOString(),
        syncedHash: quickHash(conflict.remote_payload)
      });
      all.splice(idx, 1);
      saveConflictsAll(all);
      refreshAppUI();
      updateConflictButton();
      renderConflictModal();
      status("Debesis: pritaikyta debesies versija (" + (STORE_LABELS[storeKey] || storeKey) + ").");
      return true;
    }

    if (choice === "local") {
      const currentLocal = readLocalStore(storeKey);
      setStoreMeta(activeUser.id, storeKey, {
        syncedId: conflict.remote_id,
        syncedAt: conflict.remote_queued_at || new Date().toISOString(),
        syncedHash: quickHash(conflict.remote_payload)
      });
      all.splice(idx, 1);
      saveConflictsAll(all);
      const q = getQueue().filter(x => !(x.table === storeKey && x.user_id === activeUser.id));
      q.push({
        id: crypto.randomUUID(),
        table: storeKey,
        record: currentLocal,
        user_id: activeUser.id,
        queued_at: new Date().toISOString()
      });
      saveQueue(q);
      updateConflictButton();
      renderConflictModal();
      if (navigator.onLine) await syncNow(false);
      return true;
    }

    if (choice === "merge_adjust" && storeKey === "vet_vaistai_v1") {
      const proposal = buildMedicineConflictProposal(conflict);
      if(proposal.blockedReason) throw new Error(proposal.blockedReason);
      const merged = proposal.mergedPayload;
      const adjustments = (options && options.batchAdjustments && typeof options.batchAdjustments === "object")
        ? options.batchAdjustments
        : {};
      for (const [bid, rawVal] of Object.entries(adjustments)) {
        if (!merged.batches[bid]) continue;
        const parsed = Number(String(rawVal).replace(",", "."));
        if (!Number.isFinite(parsed) || parsed < 0) {
          throw new Error("Neteisingas koreguotas likutis partijai: " + (merged.batches[bid].name || bid));
        }
        if(Array.isArray(merged.batches[bid].openedVials) && merged.batches[bid].openedVials.length && roundQty(parsed)!==roundQty(merged.batches[bid].qty_left)) throw new Error("Pradarytą flakoną koreguok tik inventorizacijos skiltyje.");
        merged.batches[bid].qty_left = roundQty(parsed);
      }

      localStorage.setItem(storeKey, JSON.stringify(merged));
      setStoreMeta(activeUser.id, storeKey, {
        syncedId: conflict.remote_id,
        syncedAt: conflict.remote_queued_at || new Date().toISOString(),
        syncedHash: quickHash(conflict.remote_payload)
      });
      all.splice(idx, 1);
      saveConflictsAll(all);
      const q = getQueue().filter(x => !(x.table === storeKey && x.user_id === activeUser.id));
      q.push({
        id: crypto.randomUUID(),
        table: storeKey,
        record: merged,
        user_id: activeUser.id,
        queued_at: new Date().toISOString()
      });
      saveQueue(q);
      refreshAppUI();
      updateConflictButton();
      renderConflictModal();
      if (navigator.onLine) await syncNow(false);
      status("Debesis: vaistų judėjimai sujungti, koreguoti likučiai išsaugoti.");
      return true;
    }

    return false;
  }

  function renderConflictModal() {
    if (typeof document === "undefined" || typeof document.createElement !== "function" || !document.body) return;
    let modal = document.getElementById("sb-conflict-modal");
    const conflicts = activeUser ? getUserConflicts(activeUser.id) : [];
    if (!conflicts.length) {
      if (modal) modal.remove();
      return;
    }
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "sb-conflict-modal";
      modal.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;";
      document.body.appendChild(modal);
    }
    modal.textContent = "";
    const box = document.createElement("div");
    box.style.cssText = "background:var(--bg,#fff);color:var(--fg,#111);max-width:720px;width:100%;max-height:85vh;overflow:auto;border-radius:10px;padding:18px;box-shadow:0 10px 30px rgba(0,0,0,.25);";
    const h = document.createElement("h3");
    h.style.marginTop = "0";
    h.textContent = "Sinchronizavimo konfliktų peržiūra";
    box.appendChild(h);
    const intro = document.createElement("p");
    intro.style.fontSize = ".9rem";
    intro.textContent = "Aptikti skirtingi pakeitimai šiame įrenginyje ir debesyje. Kol nepasirinksi sprendimo, šių skilčių duomenys nėra perrašomi.";
    box.appendChild(intro);

    for (const c of conflicts) {
      const card = document.createElement("div");
      card.style.cssText = "border:1px solid var(--bd,#ccc);border-radius:8px;padding:12px;margin:10px 0;";
      const title = document.createElement("div");
      title.innerHTML = `<b>${STORE_LABELS[c.store_key] || c.store_key}</b>`;
      card.appendChild(title);
      const reason = document.createElement("div");
      reason.style.cssText = "font-size:.88rem;margin:4px 0;color:var(--mut,#555);";
      reason.textContent = c.reason || "Skirtingi pakeitimai.";
      card.appendChild(reason);
      const stats = document.createElement("div");
      stats.style.cssText = "font-size:.85rem;margin:6px 0;";
      stats.textContent =
        `Šiame įrenginyje: ${summarizeStore(c.store_key, c.local_payload)} | ` +
        `Debesyje: ${summarizeStore(c.store_key, c.remote_payload)}`;
      card.appendChild(stats);

      if (c.store_key === "vet_vaistai_v1") {
        const proposal = buildMedicineConflictProposal(c);
        const inputs = {};
        if (proposal.blockedReason) {
          const warning=document.createElement("div");
          warning.style.cssText="font-weight:600;color:var(--err,#b00020);margin:8px 0;";
          warning.textContent=proposal.blockedReason;
          card.appendChild(warning);
        }
        if (proposal.affectedBatches.length) {
          const hint = document.createElement("div");
          hint.style.cssText = "font-size:.86rem;margin:8px 0 4px;font-weight:600;";
          hint.textContent = "Sujungus abiejų įrenginių judėjimus, gali pakoreguoti faktinį likutį:";
          card.appendChild(hint);

          const tbl = document.createElement("table");
          tbl.style.cssText = "width:100%;border-collapse:collapse;font-size:.84rem;margin:6px 0;";
          const thead = document.createElement("thead");
          const htr = document.createElement("tr");
          ["Vaistas / serija", "Įrenginyje", "Debesyje", "Faktinis likutis (koreguoti)"].forEach(txt => {
            const th = document.createElement("th");
            th.style.cssText = "text-align:left;border-bottom:1px solid var(--bd,#ccc);padding:4px;";
            th.textContent = txt;
            htr.appendChild(th);
          });
          thead.appendChild(htr);
          tbl.appendChild(thead);

          const tbody = document.createElement("tbody");
          for (const b of proposal.affectedBatches) {
            const tr = document.createElement("tr");
            const tdName = document.createElement("td");
            tdName.style.padding = "4px";
            tdName.textContent = b.name + (b.serial ? ` (${b.serial})` : "");
            if (b.shortfall) {
              const warn = document.createElement("div");
              warn.style.cssText = "color:var(--err,#b00020);font-size:.8rem;";
              warn.textContent = "Dėmesio: bendri nurašymai viršijo likutį — patikrink faktinį kiekį.";
              tdName.appendChild(warn);
            }
            const tdLoc = document.createElement("td");
            tdLoc.style.padding = "4px";
            tdLoc.textContent = b.localQty !== null ? `${b.localQty} ${b.unit}` : "–";
            const tdRem = document.createElement("td");
            tdRem.style.padding = "4px";
            tdRem.textContent = b.remoteQty !== null ? `${b.remoteQty} ${b.unit}` : "–";
            const tdAdj = document.createElement("td");
            tdAdj.style.padding = "4px";
            const inp = document.createElement("input");
            inp.type = "number";
            inp.step = "any";
            inp.min = "0";
            inp.value = String(b.proposedQty);
            inp.style.cssText = "width:90px;padding:3px 6px;";
            inputs[b.id] = inp;
            tdAdj.appendChild(inp);
            if (b.unit) tdAdj.appendChild(document.createTextNode(" " + b.unit));
            tr.appendChild(tdName);
            tr.appendChild(tdLoc);
            tr.appendChild(tdRem);
            tr.appendChild(tdAdj);
            tbody.appendChild(tr);
          }
          tbl.appendChild(tbody);
          card.appendChild(tbl);
        }

        const mergeRow = document.createElement("div");
        mergeRow.style.cssText = "margin:8px 0;";
        const btnMerge = document.createElement("button");
        btnMerge.type = "button";
        btnMerge.disabled=Boolean(proposal.blockedReason);
        btnMerge.textContent = "Sujungti judėjimus ir išsaugoti koreguotus likučius";
        btnMerge.onclick = async () => {
          const batchAdjustments = {};
          for (const [bid, inp] of Object.entries(inputs)) batchAdjustments[bid] = inp.value;
          try {
            await resolveConflict(c.id, "merge_adjust", { batchAdjustments });
          } catch (e) {
            alert(e.message || "Nepavyko išsaugoti koreguotų likučių.");
          }
        };
        mergeRow.appendChild(btnMerge);
        card.appendChild(mergeRow);
      }

      const row = document.createElement("div");
      row.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;";

      const btnLocal = document.createElement("button");
      btnLocal.type = "button";
      btnLocal.className = c.store_key === "vet_vaistai_v1" ? "sec" : "";
      btnLocal.textContent = "Palikti šio įrenginio versiją";
      btnLocal.onclick = () => resolveConflict(c.id, "local");

      const btnRemote = document.createElement("button");
      btnRemote.type = "button";
      btnRemote.className = "sec";
      btnRemote.textContent = "Naudoti debesies versiją";
      btnRemote.onclick = () => {
        if (confirm("Pakeisti šio įrenginio duomenis debesies versija? Prieš tai gali atsisiųsti abi versijas.")) {
          resolveConflict(c.id, "remote");
        }
      };

      const btnDl = document.createElement("button");
      btnDl.type = "button";
      btnDl.className = "sec";
      btnDl.textContent = "Atsisiųsti abi (JSON)";
      btnDl.onclick = () => downloadConflictJson(c);

      row.appendChild(btnLocal);
      row.appendChild(btnRemote);
      row.appendChild(btnDl);
      card.appendChild(row);
      box.appendChild(card);
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sec";
    closeBtn.textContent = "Uždaryti";
    closeBtn.style.marginTop = "8px";
    closeBtn.onclick = () => modal.remove();
    box.appendChild(closeBtn);
    modal.appendChild(box);
  }

  function mountAuthBar() {
    const topbar = document.querySelector(".topbar");
    if (!topbar || document.getElementById("sb-auth-bar")) return;
    const bar = document.createElement("div");
    bar.id = "sb-auth-bar";
    bar.className = "farmbar";
    bar.style.fontSize = "0.88rem";
    bar.innerHTML = `
      <span id="sb-status" style="color:var(--mut)">Debesis: neprisijungta</span>
      <button type="button" id="sb-conflicts-btn" class="danger" style="padding:4px 10px;font-size:.85rem;display:none">Konfliktai</button>
      <button type="button" id="sb-sync-btn" class="sec" style="padding:4px 10px;font-size:.85rem;display:none">Sinchronizuoti</button>
      <button type="button" id="sb-login-btn" class="sec" style="padding:4px 10px;font-size:.85rem">Prisijungti</button>
      <button type="button" id="sb-logout-btn" class="sec" style="padding:4px 10px;font-size:.85rem;display:none">Atsijungti</button>
    `;
    topbar.appendChild(bar);
    document.getElementById("sb-login-btn").addEventListener("click", openLoginPrompt);
    document.getElementById("sb-sync-btn").addEventListener("click", () => syncNow(true));
    document.getElementById("sb-conflicts-btn").addEventListener("click", renderConflictModal);
    document.getElementById("sb-logout-btn").addEventListener("click", async () => {
      await sb.auth.signOut();
      updateAuthUI(null);
    });
  }

  window.vetQueueSync = function (table, record) {
    if (!ALLOWED_STORES.has(table)) return;
    try {
      const q = getQueue();
      q.push({
        id: crypto.randomUUID(),
        table,
        record,
        user_id: activeUser?.id || null,
        queued_at: new Date().toISOString()
      });
      saveQueue(q);
      if (!navigator.onLine) {
        status(`Išsaugota įrenginyje – laukiama sinchronizavimo (eilėje: ${q.length})`);
      } else if (activeUser) {
        status(`Laukiama sinchronizavimo (eilėje: ${q.length})`);
        scheduleSync();
      }
    } catch (e) {
      status("Debesis: nepavyko įrašyti siuntimo eilės; vietiniai duomenys išsaugoti.");
      console.warn("Sinchronizavimo eilės klaida", e.name);
    }
  };

  async function fetchLatestRemoteMeta(userId, storeKey) {
    const query = sb.from("vet_sync_snapshots")
      .select("id,user_id,store_key,queued_at,created_at")
      .eq("user_id", userId)
      .eq("store_key", storeKey);
    if (typeof query.order !== "function" || typeof query.limit !== "function") {
      return { unsupported: true };
    }
    const { data, error } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    return { data: data || null };
  }

  async function fetchSnapshotById(userId, snapshotId) {
    const { data, error } = await sb.from("vet_sync_snapshots")
      .select("id,user_id,store_key,payload,queued_at,created_at")
      .eq("id", snapshotId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  async function pullRemoteChanges(user) {
    let uiNeedsRefresh = false;
    const userMeta = getUserMeta(user.id);
    const unresolvedStores = new Set(getUserConflicts(user.id).map(c => c.store_key));

    for (const storeKey of ALLOWED_STORES) {
      if (activeUser?.id !== user.id) break;
      if (unresolvedStores.has(storeKey)) continue;

      const metaRes = await fetchLatestRemoteMeta(user.id, storeKey);
      if (metaRes.unsupported) return { supported: false, uiNeedsRefresh: false };
      const remoteMeta = metaRes.data;
      const storeMeta = userMeta[storeKey] || null;
      const currentQueue = getQueue();
      const hasQueued = currentQueue.some(x => x.table === storeKey && x.user_id === user.id);
      const localVal = readLocalStore(storeKey);
      const localHash = localVal !== null ? quickHash(localVal) : "";

      if (!remoteMeta) {
        if (!hasQueued && localVal !== null && !isEmptyStore(storeKey, localVal)) {
          currentQueue.push({
            id: crypto.randomUUID(),
            table: storeKey,
            record: localVal,
            user_id: user.id,
            queued_at: new Date().toISOString()
          });
          saveQueue(currentQueue);
        }
        continue;
      }

      if (storeMeta && storeMeta.syncedId === remoteMeta.id) {
        if (!hasQueued && localVal !== null && storeMeta.syncedHash && localHash !== storeMeta.syncedHash) {
          currentQueue.push({
            id: crypto.randomUUID(),
            table: storeKey,
            record: localVal,
            user_id: user.id,
            queued_at: new Date().toISOString()
          });
          saveQueue(currentQueue);
        }
        continue;
      }

      const remoteRow = await fetchSnapshotById(user.id, remoteMeta.id);
      if (!remoteRow || remoteRow.user_id !== user.id || remoteRow.store_key !== storeKey) continue;
      const remotePayload = migrateLegacyValue(storeKey, remoteRow.payload);
      if (remotePayload === null || typeof remotePayload !== "object") continue;

      const localChanged = hasQueued || (storeMeta ? localHash !== storeMeta.syncedHash : !isEmptyStore(storeKey, localVal));

      if (!localChanged) {
        // Švarus parsisiuntimas (fast-forward): įrenginyje vietinių pakeitimų nėra.
        localStorage.setItem(storeKey, JSON.stringify(remotePayload));
        setStoreMeta(user.id, storeKey, {
          syncedId: remoteRow.id,
          syncedAt: remoteRow.queued_at || remoteRow.created_at || new Date().toISOString(),
          syncedHash: quickHash(remotePayload)
        });
        uiNeedsRefresh = true;
        continue;
      }

      if (localVal !== null && sameJson(localVal, remotePayload)) {
        // Turinys identiškas: nereikia nei konflikto, nei perrašymo.
        saveQueue(currentQueue.filter(x => !(x.table === storeKey && x.user_id === user.id)));
        setStoreMeta(user.id, storeKey, {
          syncedId: remoteRow.id,
          syncedAt: remoteRow.queued_at || remoteRow.created_at || new Date().toISOString(),
          syncedHash: quickHash(remotePayload)
        });
        continue;
      }

      let basePayload = null;
      if (storeMeta && storeMeta.syncedId) {
        const baseRow = await fetchSnapshotById(user.id, storeMeta.syncedId);
        if (baseRow && baseRow.user_id === user.id && baseRow.store_key === storeKey) {
          basePayload = migrateLegacyValue(storeKey, baseRow.payload);
        }
      }

      const mergeResult = tryThreeWayMerge(storeKey, basePayload, localVal, remotePayload);
      if (mergeResult.conflict) {
        addConflictRecord(user, storeKey, { ...remoteRow, payload: remotePayload }, localVal, mergeResult.reason);
        unresolvedStores.add(storeKey);
        continue;
      }

      const merged = mergeResult.merged;
      localStorage.setItem(storeKey, JSON.stringify(merged));
      setStoreMeta(user.id, storeKey, {
        syncedId: remoteRow.id,
        syncedAt: remoteRow.queued_at || remoteRow.created_at || new Date().toISOString(),
        syncedHash: quickHash(remotePayload)
      });
      uiNeedsRefresh = true;

      const latestQueue = getQueue().filter(x => !(x.table === storeKey && x.user_id === user.id));
      if (!sameJson(merged, remotePayload)) {
        latestQueue.push({
          id: crypto.randomUUID(),
          table: storeKey,
          record: merged,
          user_id: user.id,
          queued_at: new Date().toISOString()
        });
      }
      saveQueue(latestQueue);
    }

    return { supported: true, uiNeedsRefresh };
  }

  async function insertSnapshot(item, user) {
    const record = migrateLegacy(item);
    if (record === null || typeof record !== "object") {
      throw new Error("Neteisingas vietinės kopijos turinys; įrašas paliktas eilėje.");
    }
    const payload = {
      id: item.id,
      user_id: user.id,
      store_key: item.table,
      payload: record,
      queued_at: item.queued_at
    };
    const { error } = await sb.from("vet_sync_snapshots").insert(payload);
    if (!error) return record;
    if (error.code !== "23505") throw error;
    // Galimas pakartojimas po nutrūkusio atsakymo: pašalinti tik įsitikinus, kad ta pati kopija jau yra.
    const { data: existing, error: readError } = await sb.from("vet_sync_snapshots")
      .select("id,user_id,store_key,payload,queued_at")
      .eq("id", item.id).eq("user_id", user.id).maybeSingle();
    if (readError) throw readError;
    if (!existing || existing.user_id !== user.id || existing.store_key !== item.table ||
      !sameJson(existing.payload, record) ||
      Date.parse(existing.queued_at) !== Date.parse(item.queued_at)) {
      throw new Error("Kopijos ID konfliktas; vietinė eilė nepakeista.");
    }
    return record;
  }

  async function sendQueue(manual) {
    if (!navigator.onLine) {
      let qLen = 0;
      try { qLen = getQueue().length; } catch { /* ignore */ }
      status(qLen
        ? `Išsaugota įrenginyje – laukiama sinchronizavimo (eilėje: ${qLen})`
        : "Debesis: nėra interneto; duomenys vietoje.");
      return;
    }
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
      return {
        ...item,
        id: UUID.test(String(item.id || "")) ? item.id : crypto.randomUUID(),
        queued_at: Number.isFinite(Date.parse(item.queued_at)) ? new Date(item.queued_at).toISOString() : new Date().toISOString()
      };
    });
    if (migrated) saveQueue(q);

    let errorText = "";
    let uiNeedsRefresh = false;

    // 1. Pirmiausia patikriname ir parsisiunčiame naujesnius debesies įrašus (su 3 krypčių sujungimu).
    try {
      const pullRes = await pullRemoteChanges(user);
      uiNeedsRefresh = pullRes.uiNeedsRefresh;
      lastAutoPullAt = Date.now();
    } catch (e) {
      errorText = e.code ? e.code + ": " + (e.message || "") : (e.message || "Nepavyko patikrinti debesies duomenų");
    }

    // 2. Siunčiame eilėje esančius šio naudotojo įrašus (praleidžiame tik tas skiltis, kuriose yra neišspręstas konfliktas).
    if (!errorText) {
      const conflictedStores = new Set(getUserConflicts(user.id).map(c => c.store_key));
      const eligible = getQueue().filter(
        item => ALLOWED_STORES.has(item.table) &&
          item.user_id === user.id &&
          item.id &&
          !conflictedStores.has(item.table)
      );
      for (const item of eligible) {
        if (activeUser?.id !== user.id) break;
        try {
          const uploadedRecord = await insertSnapshot(item, user);
          setStoreMeta(user.id, item.table, {
            syncedId: item.id,
            syncedAt: item.queued_at,
            syncedHash: quickHash(uploadedRecord)
          });
          // Perskaitome naujai: siuntimo metu pridėti įrašai išlieka.
          saveQueue(getQueue().filter(x => x.id !== item.id || x.user_id !== user.id));
        } catch (e) {
          errorText = e.code ? e.code + ": " + (e.message || "") : (e.message || "Nežinoma klaida");
          break;
        }
      }
    }

    if (activeUser?.id !== user.id) return;
    if (uiNeedsRefresh) refreshAppUI();
    updateConflictButton();

    const conflicts = getUserConflicts(user.id);
    const remaining = getQueue();
    if (errorText) {
      status("Debesis: liko " + remaining.length + " – " + errorText);
      if (manual) alert("Sinchronizavimo klaida: " + errorText + "\nVietiniai duomenys ir eilė išsaugoti. Patikrinkite vet_sync_snapshots lentelės struktūrą ir prieigos taisykles.");
    } else if (conflicts.length) {
      status(`Debesis: aptikti konfliktai (${conflicts.length}) – paspausk „Konfliktai“`);
      if (manual) renderConflictModal();
    } else if (remaining.length) {
      status("Debesis: liko " + remaining.length + " (nepatvirtinti arba kitos paskyros įrašai)");
    } else {
      localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
      const mVal = readLocalStore("vet_vaistai_v1");
      const tVal = readLocalStore("vet_gydymai_v1");
      const batchCnt = mVal && mVal.batches ? Object.keys(mVal.batches).length : 0;
      const treatCnt = tVal && Array.isArray(tVal.treatments) ? tVal.treatments.length : 0;
      status(`Debesis: ${user.email} – Sinchronizuota (vaistų partijų: ${batchCnt}, gydymų: ${treatCnt})`);
    }
  }

  async function syncNow(manual) {
    if (running) return;
    running = true;
    try {
      if (navigator.locks) {
        await navigator.locks.request("vet-sync-queue", { ifAvailable: true }, async lock => {
          if (lock) await sendQueue(manual);
        });
      } else {
        await sendQueue(manual);
      }
    } catch (e) {
      status("Debesis: nepavyko sinchronizuoti; eilė išsaugota. " + (e.message || ""));
      if (manual) alert("Sinchronizavimo klaida: " + (e.message || "") + "\nVietiniai duomenys nekeičiami.");
    } finally {
      running = false;
    }
  }

  // A reset must begin/end with a verified current snapshot, not an unsynced local deletion.
  window.vetVerifyAccountingSync = async function () {
    const user = activeUser;
    if (!user || !navigator.onLine || running) throw new Error("Prisijunkite prie debesies ir palaukite sinchronizavimo pabaigos.");
    const keys = ["vet_vaistai_v1", "vet_gydymai_v1", "vet_narkotiniai_v1"];
    const check = () => {
      if (activeUser?.id !== user.id || running || getQueue().some(x => keys.includes(x.table)) ||
          getUserConflicts(user.id).some(x => keys.includes(x.store_key))) {
        throw new Error("Apskaitos sinchronizavimas nebaigtas arba yra konfliktų.");
      }
    };
    check();
    for (const key of keys) {
      const result = await fetchLatestRemoteMeta(user.id, key);
      check();
      if (result.unsupported) throw new Error("Negalima patikrinti debesies versijos.");
      const value = readLocalStore(key);
      const meta = getUserMeta(user.id)[key];
      if (value === null || (result.data
          ? meta?.syncedId !== result.data.id || meta.syncedHash !== quickHash(value)
          : !isEmptyStore(key, value))) throw new Error("Vietiniai ir debesies duomenys nesutampa. Sinchronizuokite dar kartą.");
    }
    check();
  };
  window.vetSyncNow = () => syncNow(true);
  window.vetSyncConflicts = () => activeUser ? getUserConflicts(activeUser.id) : [];
  window.vetResolveSyncConflict = (conflictId, choice, options) => resolveConflict(conflictId, choice, options);
  window.vetMedicineConflictProposal = (conflictId) => {
    const c = activeUser ? getUserConflicts(activeUser.id).find(x => x.id === conflictId) : null;
    return c && c.store_key === "vet_vaistai_v1" ? buildMedicineConflictProposal(c) : null;
  };
  window.vetOpenSyncConflicts = () => renderConflictModal();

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
    updateConflictButton();
    if (!statusEl || !loginBtn || !logoutBtn || !syncBtn) return;
    if (user) {
      let qLen = 0;
      try { qLen = getQueue().length; } catch { status("Debesis: eilės klaida; vietiniai duomenys nepakeisti."); }
      const cLen = getUserConflicts(user.id).length;
      if (cLen) {
        statusEl.textContent = `Debesis: aptikti konfliktai (${cLen}) – reikalinga peržiūra`;
      } else if (!navigator.onLine && qLen) {
        statusEl.textContent = `Išsaugota įrenginyje – laukiama sinchronizavimo (eilėje: ${qLen})`;
      } else {
        statusEl.textContent = "Debesis: " + (user.email || "prisijungta") + (qLen ? ` (eilėje: ${qLen})` : "");
      }
      statusEl.style.color = cLen ? "var(--err, #b00020)" : "var(--acc)";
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

  function startBackgroundPolling() {
    if (pollTimer || typeof setInterval !== "function") return;
    pollTimer = setInterval(() => {
      if (!activeUser || !navigator.onLine || running) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      syncNow(false);
    }, POLL_INTERVAL_MS);
  }

  async function init() {
    mountAuthBar();
    const { data } = await sb.auth.getSession();
    updateAuthUI(data?.session?.user || null);
    sb.auth.onAuthStateChange((_event, session) => {
      const prevId = activeUser?.id || null;
      const nextUser = session?.user || null;
      updateAuthUI(nextUser);
      if (nextUser && nextUser.id !== prevId && navigator.onLine) scheduleSync();
    });
    window.addEventListener("online", () => syncNow(false));
    window.addEventListener("offline", () => {
      let qLen = 0;
      try { qLen = getQueue().length; } catch { /* ignore */ }
      status(qLen
        ? `Išsaugota įrenginyje – laukiama sinchronizavimo (eilėje: ${qLen})`
        : "Debesis: nėra interneto; duomenys vietoje.");
    });
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && activeUser && navigator.onLine) {
          if (Date.now() - lastAutoPullAt >= VISIBILITY_THROTTLE_MS) syncNow(false);
        }
      });
    }
    startBackgroundPolling();
    if (activeUser && navigator.onLine) scheduleSync();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
