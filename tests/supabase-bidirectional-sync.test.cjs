const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const code = fs.readFileSync(path.join(__dirname, "../js/supabase.js"), "utf8");
const Q = "vet_sync_queue_v1";
const CONFLICTS = "vet_sync_conflicts_v1";
const STORE_T = "vet_gydymai_v1";
const STORE_M = "vet_vaistai_v1";
const STORE_N = "vet_narkotiniai_v1";
const STORE_A = "vet_gyvuliai_v1";
const STORE_SUP = "vet_tiekejai_v1";

const userA = { id: crypto.randomUUID(), email: "vetA@example.invalid" };
const userB = { id: crypto.randomUUID(), email: "vetB@example.invalid" };

function createCloud() {
  const rows = [];
  let failInsert = null;
  let clock = Date.parse("2026-12-23T12:00:00.000Z");

  return {
    rows,
    setFailInsert(err) { failInsert = err; },
    clientFor(user) {
      return {
        auth: {
          getSession: async () => ({ data: { session: user ? { user } : null }, error: null }),
          onAuthStateChange: () => {}
        },
        from(table) {
          assert.equal(table, "vet_sync_snapshots");
          return {
            async insert(payload) {
              if (failInsert) return { error: failInsert };
              if (rows.some(r => r.id === payload.id)) {
                return { error: { code: "23505", message: "duplicate key" } };
              }
              clock += 1000;
              rows.push({
                ...structuredClone(payload),
                created_at: new Date(clock).toISOString()
              });
              return { error: null };
            },
            select() {
              const filters = {};
              let sortDesc = false;
              let limitN = null;
              const q = {
                eq(k, v) { filters[k] = v; return q; },
                order(_col, opts) { sortDesc = !(opts && opts.ascending); return q; },
                limit(n) { limitN = n; return q; },
                async maybeSingle() {
                  let list = rows.filter(r => {
                    if (user && r.user_id !== user.id) return false;
                    for (const [k, v] of Object.entries(filters)) {
                      if (r[k] !== v) return false;
                    }
                    return true;
                  });
                  if (sortDesc) {
                    list = list.slice().sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
                  }
                  if (limitN !== null) list = list.slice(0, limitN);
                  return { data: list[0] ? structuredClone(list[0]) : null, error: null };
                }
              };
              return q;
            }
          };
        }
      };
    }
  };
}

function createDevice(cloud, user, { storage = new Map(), online = true } = {}) {
  const statusNode = { textContent: "", style: {} };
  const refreshCalls = [];
  const alerts = [];
  const listeners = {};
  const nav = { onLine: online };

  const window = {
    supabase: { createClient: () => cloud.clientFor(user) },
    addEventListener(ev, fn) { listeners[ev] = fn; },
    syncFarmSelectors: () => refreshCalls.push("syncFarmSelectors"),
    renderA: () => refreshCalls.push("renderA"),
    renderM: () => refreshCalls.push("renderM"),
    renderT: () => refreshCalls.push("renderT"),
    renderN: () => refreshCalls.push("renderN"),
    renderBio: () => refreshCalls.push("renderBio"),
    renderSuppliersTable: () => refreshCalls.push("renderSuppliersTable")
  };

  const context = vm.createContext({
    window,
    document: {
      readyState: "complete",
      visibilityState: "visible",
      querySelector: () => null,
      getElementById: (id) => (id === "sb-status" ? statusNode : null),
      addEventListener: () => {}
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k)
    },
    navigator: nav,
    crypto,
    console,
    confirm: () => true,
    alert: (m) => alerts.push(m),
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: undefined
  });

  vm.runInContext(code, context);

  return {
    window,
    storage,
    statusNode,
    refreshCalls,
    alerts,
    setOnline(val) { nav.onLine = val; },
    getStore(k) { return storage.has(k) ? JSON.parse(storage.get(k)) : null; },
    saveLocal(k, val) {
      storage.set(k, JSON.stringify(val));
      window.vetQueueSync(k, val);
    },
    queue() { return storage.has(Q) ? JSON.parse(storage.get(Q)) : []; },
    conflicts() { return storage.has(CONFLICTS) ? JSON.parse(storage.get(CONFLICTS)) : []; },
    ready: () => new Promise(resolve => setImmediate(resolve))
  };
}

(async () => {
  // 1. Offline save on phone -> reopen -> interrupted retry -> PC automatically pulls
  {
    const cloud = createCloud();
    const phoneStorage = new Map();
    let phone = createDevice(cloud, userA, { storage: phoneStorage, online: false });
    await phone.ready();

    const t1 = { id: "treat-1", animal_num: "LT0001", diagnosis: "Mastitas", meds: [{ id: "m1", qty: 10 }] };
    phone.saveLocal(STORE_T, { treatments: [t1] });
    assert.equal(phone.queue().length, 1);
    assert.match(phone.statusNode.textContent, /Išsaugota įrenginyje – laukiama sinchronizavimo/);

    // Simulate closing and reopening browser on phone
    phone = createDevice(cloud, userA, { storage: phoneStorage, online: true });
    await phone.ready();

    // First upload attempt interrupted
    cloud.setFailInsert({ code: "503", message: "network timeout" });
    await phone.window.vetSyncNow();
    assert.equal(phone.queue().length, 1, "Failed upload must stay queued");
    const queuedId = phone.queue()[0].id;

    // Retry succeeds with same UUID
    cloud.setFailInsert(null);
    await phone.window.vetSyncNow();
    assert.equal(phone.queue().length, 0);
    assert.equal(cloud.rows.length, 1);
    assert.equal(cloud.rows[0].id, queuedId);
    assert.match(phone.statusNode.textContent, /Sinchronizuota/);

    // Fresh PC logs in and automatically pulls treatment
    const pc = createDevice(cloud, userA, { online: true });
    await pc.ready();
    await pc.window.vetSyncNow();
    assert.deepEqual(pc.getStore(STORE_T), { treatments: [t1] });
    assert.ok(pc.refreshCalls.includes("renderT"), "PC UI must refresh after download");
  }

  // 2. Disjoint concurrent edits on treatments -> clean 3-way merge without conflict
  {
    const cloud = createCloud();
    const phone = createDevice(cloud, userA, { online: true });
    const pc = createDevice(cloud, userA, { online: true });
    await phone.ready();
    await pc.ready();

    const t1 = { id: "t1", animal_num: "LT1", diagnosis: "A" };
    phone.saveLocal(STORE_T, { treatments: [t1] });
    await phone.window.vetSyncNow();
    await pc.window.vetSyncNow();
    assert.deepEqual(pc.getStore(STORE_T), { treatments: [t1] });

    // Phone goes offline and adds t2; PC adds t3 and syncs
    phone.setOnline(false);
    const t2 = { id: "t2", animal_num: "LT2", diagnosis: "B" };
    phone.saveLocal(STORE_T, { treatments: [t1, t2] });

    const t3 = { id: "t3", animal_num: "LT3", diagnosis: "C" };
    pc.saveLocal(STORE_T, { treatments: [t1, t3] });
    await pc.window.vetSyncNow();

    // Phone comes back online and syncs -> merges t1, t2, t3 cleanly
    phone.setOnline(true);
    await phone.window.vetSyncNow();
    assert.equal(phone.conflicts().length, 0);
    const phoneIds = phone.getStore(STORE_T).treatments.map(t => t.id).sort();
    assert.deepEqual(phoneIds, ["t1", "t2", "t3"]);

    // PC pulls merged result
    await pc.window.vetSyncNow();
    const pcIds = pc.getStore(STORE_T).treatments.map(t => t.id).sort();
    assert.deepEqual(pcIds, ["t1", "t2", "t3"]);
  }

  // 3. Same treatment edited differently on both devices -> conflict preserved & resolvable
  {
    const cloud = createCloud();
    const phone = createDevice(cloud, userA, { online: true });
    const pc = createDevice(cloud, userA, { online: true });
    await phone.ready();
    await pc.ready();

    const base = { id: "t1", animal_num: "LT1", diagnosis: "Pradinė" };
    phone.saveLocal(STORE_T, { treatments: [base] });
    await phone.window.vetSyncNow();
    await pc.window.vetSyncNow();

    phone.setOnline(false);
    phone.saveLocal(STORE_T, { treatments: [{ ...base, diagnosis: "Telefonas" }] });
    pc.saveLocal(STORE_T, { treatments: [{ ...base, diagnosis: "Kompiuteris" }] });
    await pc.window.vetSyncNow();

    phone.setOnline(true);
    await phone.window.vetSyncNow();
    const conflicts = phone.window.vetSyncConflicts();
    assert.equal(conflicts.length, 1);
    assert.equal(conflicts[0].store_key, STORE_T);
    assert.equal(phone.getStore(STORE_T).treatments[0].diagnosis, "Telefonas", "Local data must not be overwritten");
    assert.equal(conflicts[0].remote_payload.treatments[0].diagnosis, "Kompiuteris");

    // Resolve by keeping local -> uploads to cloud and PC receives it
    await phone.window.vetResolveSyncConflict(conflicts[0].id, "local");
    assert.equal(phone.window.vetSyncConflicts().length, 0);
    await pc.window.vetSyncNow();
    assert.equal(pc.getStore(STORE_T).treatments[0].diagnosis, "Telefonas");
  }

  // 4. Narcotics and medicine stock concurrent edits -> ALWAYS conflict, never double-deduct or alter approval
  {
    const cloud = createCloud();
    const phone = createDevice(cloud, userA, { online: true });
    const pc = createDevice(cloud, userA, { online: true });
    await phone.ready();
    await pc.ready();

    const baseN = { pending: [{ id: "p1", qty: 5 }], rejected: [], corrections: [], dismissedAlerts: [], withdrawals: [] };
    const baseM = { catalog: {}, batches: { b1: { id: "b1", qty_left: 100 } }, movements: [] };
    phone.saveLocal(STORE_N, baseN);
    phone.saveLocal(STORE_M, baseM);
    await phone.window.vetSyncNow();
    await pc.window.vetSyncNow();

    // PC approves narcotic withdrawal and deducts 5 ml
    pc.saveLocal(STORE_N, { pending: [], rejected: [], corrections: [], dismissedAlerts: [], withdrawals: [{ id: "w1", status: "approved", qty: 5 }] });
    pc.saveLocal(STORE_M, { catalog: {}, batches: { b1: { id: "b1", qty_left: 95 } }, movements: [{ id: "mv1", batch: "b1", qty: 5 }] });
    await pc.window.vetSyncNow();

    // Phone offline edits both narcotics and medicines concurrently
    phone.setOnline(false);
    phone.saveLocal(STORE_N, { pending: [{ id: "p1", qty: 5 }, { id: "p2", qty: 3 }], rejected: [], corrections: [], dismissedAlerts: [], withdrawals: [] });
    phone.saveLocal(STORE_M, { catalog: {}, batches: { b1: { id: "b1", qty_left: 90 } }, movements: [{ id: "mv2", batch: "b1", qty: 10 }] });

    phone.setOnline(true);
    await phone.window.vetSyncNow();
    const conflicts = phone.window.vetSyncConflicts();
    assert.equal(conflicts.length, 2);
    const conflictKeys = Array.from(conflicts, c => c.store_key).sort();
    assert.deepEqual(conflictKeys, [STORE_N, STORE_M].sort());

    // Resolve narcotics conflict with "remote" -> applies approved cloud state cleanly
    const narcConflict = conflicts.find(c => c.store_key === STORE_N);
    await phone.window.vetResolveSyncConflict(narcConflict.id, "remote");
    assert.equal(phone.getStore(STORE_N).withdrawals[0].status, "approved");
    assert.equal(phone.getStore(STORE_N).pending.length, 0);

    // Resolve medicine stock conflict by merging both movements + manual stock adjustment
    // Base 100 ml: PC deducted -5 ml (95 ml), Phone deducted -10 ml (90 ml) -> proposed 85 ml, doctor adjusts to 82.5 ml
    const medConflict = conflicts.find(c => c.store_key === STORE_M);
    // Ensure movements use signed quantities (-5 and -10) in a dedicated reconciliation check
    assert.ok(medConflict, "Medicine conflict must be present");
    const proposal = phone.window.vetMedicineConflictProposal(medConflict.id);
    assert.equal(proposal.affectedBatches.length, 1);
    await phone.window.vetResolveSyncConflict(medConflict.id, "merge_adjust", { batchAdjustments: { b1: "82.5" } });
    assert.equal(phone.window.vetSyncConflicts().length, 0);
    const mergedMeds = phone.getStore(STORE_M);
    assert.equal(mergedMeds.batches.b1.qty_left, 82.5);
    assert.deepEqual(Array.from(mergedMeds.movements, m => m.id).sort(), ["mv1", "mv2"]);
    await pc.window.vetSyncNow();
    assert.equal(pc.getStore(STORE_M).batches.b1.qty_left, 82.5);
    assert.deepEqual(Array.from(pc.getStore(STORE_M).movements, m => m.id).sort(), ["mv1", "mv2"]);
  }

  // 4b. Signed medicine deductions (-15 and -20 from 100 ml) -> proposed balance is exactly 65 ml
  {
    const cloud = createCloud();
    const phone = createDevice(cloud, userA, { online: true });
    const pc = createDevice(cloud, userA, { online: true });
    await phone.ready();
    await pc.ready();

    const baseM = { catalog: {}, batches: { b1: { id: "b1", name: "Amoksicilinas", unit: "ml", qty_left: 100 } }, movements: [] };
    phone.saveLocal(STORE_M, baseM);
    await phone.window.vetSyncNow();
    await pc.window.vetSyncNow();

    pc.saveLocal(STORE_M, {
      catalog: {},
      batches: { b1: { id: "b1", name: "Amoksicilinas", unit: "ml", qty_left: 85 } },
      movements: [{ id: "mv-pc", batch: "b1", type: "nurašymas", qty: -15, at: "2026-12-23T12:10:00Z" }]
    });
    await pc.window.vetSyncNow();

    phone.setOnline(false);
    phone.saveLocal(STORE_M, {
      catalog: {},
      batches: { b1: { id: "b1", name: "Amoksicilinas", unit: "ml", qty_left: 80 } },
      movements: [{ id: "mv-phone", batch: "b1", type: "nurašymas", qty: -20, at: "2026-12-23T12:11:00Z" }]
    });
    phone.setOnline(true);
    await phone.window.vetSyncNow();

    const c = phone.window.vetSyncConflicts()[0];
    const proposal = phone.window.vetMedicineConflictProposal(c.id);
    assert.equal(proposal.affectedBatches[0].proposedQty, 65);
    assert.equal(proposal.affectedBatches[0].shortfall, false);
  }

  // 4c. Diverging vial histories must not be merged as simple quantity deltas.
  {
    const cloud=createCloud(), phone=createDevice(cloud,userA,{online:true}), pc=createDevice(cloud,userA,{online:true});
    await phone.ready(); await pc.ready();
    const make = (left,vid) => ({catalog:{},batches:{b1:{id:"b1",qty_left:left,openedVials:vid?[{id:vid,code:"F1",capacity:100,qty_left:left,status:"open"}]:[]}},movements:vid?[{id:vid,batch:"b1",qty:left-100}]:[]});
    phone.saveLocal(STORE_M,make(100));await phone.window.vetSyncNow();await pc.window.vetSyncNow();
    pc.saveLocal(STORE_M,make(85,"pc"));await pc.window.vetSyncNow();
    phone.setOnline(false);phone.saveLocal(STORE_M,make(80,"phone"));phone.setOnline(true);await phone.window.vetSyncNow();
    const c=phone.window.vetSyncConflicts()[0];
    assert.ok(phone.window.vetMedicineConflictProposal(c.id).blockedReason);
    const snapshot=JSON.stringify(phone.getStore(STORE_M));
    await assert.rejects(()=>phone.window.vetResolveSyncConflict(c.id,"merge_adjust",{batchAdjustments:{b1:65}}));
    assert.equal(JSON.stringify(phone.getStore(STORE_M)),snapshot);
    assert.equal(phone.window.vetSyncConflicts().length,1);
    assert.equal(pc.getStore(STORE_M).batches.b1.openedVials[0].id,"pc");
  }

  // 5. Fresh device with non-empty local data vs non-empty cloud data -> conflict, no silent wipe
  {
    const cloud = createCloud();
    const pc = createDevice(cloud, userA, { online: true });
    await pc.ready();
    pc.saveLocal(STORE_SUP, [{ id: "s-cloud", name: "Debesies tiekėjas", company_code: "111" }]);
    await pc.window.vetSyncNow();

    const phoneStorage = new Map([
      [STORE_SUP, JSON.stringify([{ id: "s-local", name: "Vietinis tiekėjas", company_code: "222" }])]
    ]);
    const phone = createDevice(cloud, userA, { storage: phoneStorage, online: true });
    await phone.ready();
    await phone.window.vetSyncNow();
    assert.equal(phone.window.vetSyncConflicts().length, 1);
    assert.equal(phone.getStore(STORE_SUP)[0].id, "s-local");
  }

  // 6. Account isolation: User B never sees User A's snapshots
  {
    const cloud = createCloud();
    const devA = createDevice(cloud, userA, { online: true });
    await devA.ready();
    devA.saveLocal(STORE_A, { farms: { f1: { id: "f1", holder: "Ūkis A" } }, animals: {} });
    await devA.window.vetSyncNow();

    const devB = createDevice(cloud, userB, { online: true });
    await devB.ready();
    await devB.window.vetSyncNow();
    assert.equal(devB.getStore(STORE_A), null, "User B must not pull User A's data");
  }

  // 7. Pre-existing local medicines (not in queue) -> clicking Sync seeds cloud and second device downloads them
  {
    const cloud = createCloud();
    const pcStorage = new Map([
      [STORE_M, JSON.stringify({ catalog: { amox: { name: "Amoksicilinas" } }, batches: { b1: { id: "b1", qty_left: 50 } }, movements: [] })]
    ]);
    const pc = createDevice(cloud, userA, { storage: pcStorage, online: true });
    await pc.ready();
    await pc.window.vetSyncNow();
    assert.equal(cloud.rows.length, 1, "Pre-existing unqueued medicines must upload on Sync");

    const phone = createDevice(cloud, userA, { online: true });
    await phone.ready();
    await phone.window.vetSyncNow();
    assert.equal(phone.getStore(STORE_M).batches.b1.qty_left, 50);
  }

  console.log("PASS: offline save/reopen, retry idempotency, auto-pull to second device, 3-way disjoint merge, conflict preservation & resolution, narcotics/stock conflict protection, fresh-device guard, account isolation, unqueued local seed.");
})().catch(err => {
  console.error(err);
  process.exit(1);
});
