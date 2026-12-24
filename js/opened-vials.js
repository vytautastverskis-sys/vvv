"use strict";
/* Atidaromų / pradarytų flakonų (pakuočių) ir galiojimo po atidarymo logika.
   Taisyklės (pagal readme.txt):
   - Skirtingos serijos = atskiros partijos (niekada nesusimaišo).
   - Atidarymo laikas saugomas kiekvienam flakonui atskirai; kitų tos pačios partijos flakonų nekeičia.
   - Gamintojo galiojimo data NIEKADA nepratęsiama (taikoma ankstyviausia data).
   - Pasibaigusio flakono likutis įeina į fizinį likutį, bet nesiūlomas gydymui (tvarkytinas kiekis).
   - Galutinis nurašymas atliekamas tik vieną kartą ir tik su patvirtinimu.
   - Nežinomas terminas nėra neribotas; nespėliojame. */
(function (root) {
  const EPS = 0.0005;

  function round3(n) {
    return Math.round(Number(n) * 1000) / 1000;
  }

  function fallbackUid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function fmtNum(n) {
    return String(Number(Number(n).toFixed(3)));
  }

  function parseManufacturerExpiryMs(expiryStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(expiryStr || "").trim());
    if (!m) return null;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    const dt = new Date(y, mo - 1, d, 23, 59, 59, 999);
    if (Number.isNaN(dt.getTime())) return null;
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
    return dt.getTime();
  }

  function formatShelfLifeObj(unit, value, source) {
    const u = String(unit || "").trim().toLowerCase();
    if (u === "hours" || u === "days") {
      const v = Number(value);
      if (Number.isFinite(v) && v > 0) {
        return {
          unit: u,
          value: v,
          status: "timed",
          source,
          label: `${fmtNum(v)} ${u === "hours" ? "val." : "d."} po atidarymo`
        };
      }
      return null;
    }
    if (u === "immediate") {
      return {
        unit: "immediate",
        value: null,
        status: "immediate",
        source,
        label: "Sunaudoti nedelsiant"
      };
    }
    if (u === "none") {
      return {
        unit: "none",
        value: null,
        status: "none",
        source,
        label: "Papildomas terminas netaikomas (iki gamintojo datos)"
      };
    }
    return null;
  }

  function getCardOpenShelfLife(card) {
    if (card && card.openShelfLife && typeof card.openShelfLife === "object") {
      const parsed = formatShelfLifeObj(card.openShelfLife.unit, card.openShelfLife.value, "kortelė (gydytojo)");
      if (parsed) return parsed;
    }
    if (card && card.leafletData && typeof card.leafletData === "object") {
      const parsed = formatShelfLifeObj(
        card.leafletData.shelf_life_after_opening_unit,
        card.leafletData.shelf_life_after_opening_value,
        "PDF lapelis"
      );
      if (parsed) return parsed;
    }
    return {
      unit: null,
      value: null,
      status: "unknown",
      source: "",
      label: "Nenustatytas (tik gamintojo data)"
    };
  }

  function computeVialExpiry(openedAtIso, manufacturerExpiryStr, shelfLife) {
    const mfgMs = parseManufacturerExpiryMs(manufacturerExpiryStr);
    const openedMs = Date.parse(openedAtIso || "");
    const openTermUnknown = !shelfLife || shelfLife.status === "unknown";
    const immediate = Boolean(shelfLife && shelfLife.unit === "immediate");

    if (Number.isNaN(openedMs)) {
      return {
        expiresAt: mfgMs !== null ? new Date(mfgMs).toISOString() : null,
        expiresMs: mfgMs,
        limitedBy: mfgMs !== null ? "manufacturer" : null,
        openTermUnknown,
        immediate
      };
    }

    let openMs = null;
    if (shelfLife && shelfLife.unit === "hours" && Number(shelfLife.value) > 0) {
      openMs = openedMs + Number(shelfLife.value) * 3600 * 1000;
    } else if (shelfLife && shelfLife.unit === "days" && Number(shelfLife.value) > 0) {
      openMs = openedMs + Number(shelfLife.value) * 24 * 3600 * 1000;
    } else if (immediate) {
      openMs = openedMs;
    }

    let expiresMs = null;
    let limitedBy = null;
    if (mfgMs !== null && openMs !== null) {
      expiresMs = Math.min(mfgMs, openMs);
      limitedBy = mfgMs <= openMs ? "manufacturer" : "opened";
    } else if (openMs !== null) {
      expiresMs = openMs;
      limitedBy = "opened";
    } else if (mfgMs !== null) {
      expiresMs = mfgMs;
      limitedBy = "manufacturer";
    }

    return {
      expiresAt: expiresMs !== null ? new Date(expiresMs).toISOString() : null,
      expiresMs,
      limitedBy,
      openTermUnknown,
      immediate
    };
  }

  function hasTrackablePack(batch) {
    const ps = Number(batch && batch.pack_size);
    const u = String((batch && batch.unit) || "").trim().toLowerCase();
    const pu = String((batch && batch.pack_unit) || "").trim().toLowerCase();
    return Number.isFinite(ps) && ps > 0 && Boolean(u) && Boolean(pu) && u === pu;
  }

  function evaluateBatchStock(batch, card, nowMs) {
    const evalMs = Number.isFinite(nowMs) ? nowMs : Date.now();
    const totalPhysical = Math.max(0, round3(Number(batch && batch.qty_left) || 0));
    const mfgMs = parseManufacturerExpiryMs(batch && batch.expiry);
    const mfgExpired = mfgMs !== null && evalMs > mfgMs;
    const shelfLife = getCardOpenShelfLife(card);

    const openUsableVials = [];
    const openExpiredVials = [];
    const rawVials = Array.isArray(batch && batch.openedVials) ? batch.openedVials : [];

    for (const v of rawVials) {
      if (!v || v.status !== "open") continue;
      const qtyLeft = round3(Number(v.qty_left) || 0);
      if (qtyLeft <= EPS) continue;

      let effectiveRule = shelfLife;
      if (shelfLife.status === "unknown" && v.shelf_life_unit) {
        const snap = formatShelfLifeObj(v.shelf_life_unit, v.shelf_life_value, "flakono įrašas");
        if (snap) effectiveRule = snap;
      }

      const exp = computeVialExpiry(v.opened_at, batch && batch.expiry, effectiveRule);
      const openedMs = Date.parse(v.opened_at || "");
      let isExpired = false;
      if (mfgExpired) {
        isExpired = true;
      } else if (exp.immediate) {
        isExpired = Number.isFinite(openedMs) ? evalMs > openedMs : true;
      } else if (exp.expiresMs !== null) {
        isExpired = evalMs > exp.expiresMs;
      }
      const expiringSoon = !isExpired && exp.expiresMs !== null && (exp.expiresMs - evalMs) <= 48 * 3600 * 1000;

      const enriched = {
        ...v,
        qty_left: qtyLeft,
        effectiveExpiresAt: exp.expiresAt,
        effectiveExpiresMs: exp.expiresMs,
        limitedBy: exp.limitedBy,
        openTermUnknown: exp.openTermUnknown,
        immediate: exp.immediate,
        effectiveShelfLife: effectiveRule,
        isExpired,
        expiringSoon
      };
      if (isExpired) openExpiredVials.push(enriched);
      else openUsableVials.push(enriched);
    }

    openUsableVials.sort((a, b) => {
      const aExp = a.effectiveExpiresMs === null ? Infinity : a.effectiveExpiresMs;
      const bExp = b.effectiveExpiresMs === null ? Infinity : b.effectiveExpiresMs;
      if (aExp !== bExp) return aExp - bExp;
      const aOp = String(a.opened_at || "");
      const bOp = String(b.opened_at || "");
      if (aOp !== bOp) return aOp.localeCompare(bOp);
      return String(a.code || "").localeCompare(String(b.code || ""));
    });

    const openUsableQty = round3(openUsableVials.reduce((s, v) => s + v.qty_left, 0));
    const openExpiredQty = round3(openExpiredVials.reduce((s, v) => s + v.qty_left, 0));
    const unopenedQty = Math.max(0, round3(totalPhysical - openUsableQty - openExpiredQty));
    const trackable = hasTrackablePack(batch);
    const packSize = trackable ? Number(batch.pack_size) : null;
    const unopenedFullPacks = trackable ? Math.floor((unopenedQty + 1e-6) / packSize) : 0;
    let untrackedRemainder = trackable ? Math.max(0, round3(unopenedQty - unopenedFullPacks * packSize)) : 0;
    if (untrackedRemainder < 0.001) untrackedRemainder = 0;

    const unopenedUsableQty = mfgExpired ? 0 : unopenedQty;
    const unopenedExpiredQty = mfgExpired ? unopenedQty : 0;
    const usableQty = round3(openUsableQty + unopenedUsableQty);
    const expiredQty = round3(openExpiredQty + unopenedExpiredQty);

    return {
      totalPhysical,
      usableQty,
      expiredQty,
      mfgExpired,
      mfgMs,
      shelfLife,
      trackable,
      packSize,
      unopenedQty,
      unopenedUsableQty,
      unopenedExpiredQty,
      unopenedFullPacks,
      untrackedRemainder,
      openUsableQty,
      openExpiredQty,
      openUsableVials,
      openExpiredVials
    };
  }

  function usableAvailableQty(batch, card, pendingList, nowMs) {
    const pending = Array.isArray(pendingList) ? pendingList : [];
    const ev = evaluateBatchStock(batch, card, nowMs);
    const reserved = batch && batch.kind === "narkotinis"
      ? pending.filter(p => p && p.batchId === batch.id).reduce((s, p) => s + (Number(p.qty) || 0), 0)
      : 0;
    return Math.max(0, round3(ev.usableQty - reserved));
  }

  function nextVialCode(batch, offset) {
    const off = Number.isInteger(offset) && offset >= 0 ? offset : 0;
    const vials = Array.isArray(batch && batch.openedVials) ? batch.openedVials : [];
    let maxExisting = 0;
    for (const v of vials) {
      const m = /^F(\d+)$/i.exec(String((v && v.code) || "").trim());
      if (m) maxExisting = Math.max(maxExisting, Number(m[1]));
    }
    const base = Math.max(Number(batch && batch.nextVialSeq) || 1, maxExisting + 1);
    const seq = base + off;
    return { seq, code: "F" + seq };
  }

  function buildAllocationSummary(allocations, unit) {
    const u = unit || "";
    const parts = [];
    for (const a of allocations) {
      if (a.type === "open") {
        const tail = a.remainingAfter <= EPS ? "tuščias" : `liks ${fmtNum(a.remainingAfter)} ${u}`;
        parts.push(`${a.code}: ${fmtNum(a.take)} ${u} (${tail})`);
      } else if (a.type === "new") {
        const tail = a.remainingAfter <= EPS ? "tuščias" : `liks ${fmtNum(a.remainingAfter)} ${u}`;
        parts.push(`naujas ${a.code}: ${fmtNum(a.take)} ${u} (${tail})`);
      } else if (a.type === "untracked") {
        parts.push(`neprisk. praimtas likutis: ${fmtNum(a.take)} ${u}`);
      }
    }
    return parts.join(" + ");
  }

  function planVialConsumption(batch, card, qty, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const choice = options.choice || "auto";
    const evalTimeMs = Number.isFinite(options.evalTimeMs) ? options.evalTimeMs : Date.now();
    const reservedQty = Number(options.reservedQty) || 0;
    const unit = (batch && batch.unit) || "";
    const q = round3(Number(qty));

    if (!Number.isFinite(q) || q <= 0) {
      return { ok: false, error: "Įvesk teigiamą sunaudotą kiekį." };
    }

    const ev = evaluateBatchStock(batch, card, evalTimeMs);
    if (ev.mfgExpired) {
      return {
        ok: false,
        error: `Partijos „${(batch && batch.name) || "vaistas"}“ gamintojo galiojimas pasibaigęs (${batch.expiry}).`
      };
    }

    const usableFree = Math.max(0, round3(ev.usableQty - reservedQty));
    if (q > usableFree + EPS) {
      const msg = ev.expiredQty > 0
        ? `Vaisto „${(batch && batch.name) || "vaistas"}“ tinkamo likučio yra ${fmtNum(usableFree)} ${unit} (dar ${fmtNum(ev.expiredQty)} ${unit} pasibaigęs / tvarkytinas); prašoma ${fmtNum(q)} ${unit}.`
        : `Vaisto „${(batch && batch.name) || "vaistas"}“ laisvas likutis yra ${fmtNum(usableFree)} ${unit} (fizinis: ${fmtNum(ev.totalPhysical)} ${unit}); prašoma ${fmtNum(q)} ${unit}.`;
      return { ok: false, error: msg };
    }

    if (!ev.trackable && ev.openUsableVials.length === 0) {
      return {
        ok: true,
        allocations: [{ type: "batch", take: q }],
        opensNewVialsCount: 0,
        summaryText: "",
        evaluation: ev
      };
    }

    let openAt = options.openedAtIso || new Date(evalTimeMs).toISOString();
    if (Number.isNaN(Date.parse(openAt))) {
      openAt = new Date(evalTimeMs).toISOString();
    }

    let orderedOpen = [];
    let preferNewFirst = false;

    if (choice === "new") {
      if (!ev.trackable || ev.unopenedFullPacks === 0) {
        return { ok: false, error: "Nėra neatidarytų pilnų flakonų šioje partijoje." };
      }
      preferNewFirst = true;
      orderedOpen = ev.openUsableVials.slice();
    } else if (choice && choice !== "auto") {
      if (ev.openExpiredVials.some(v => v.id === choice)) {
        return { ok: false, error: "Pasirinkto flakono galiojimo terminas pasibaigęs." };
      }
      const chosen = ev.openUsableVials.find(v => v.id === choice);
      if (!chosen) {
        return { ok: false, error: "Pasirinktas flakonas nerastas arba jau tuščias." };
      }
      orderedOpen = [chosen, ...ev.openUsableVials.filter(v => v.id !== choice)];
    } else {
      orderedOpen = ev.openUsableVials.slice();
    }

    let remaining = q;
    const allocations = [];
    let packsLeft = ev.unopenedFullPacks;
    let untrackedLeft = ev.untrackedRemainder;
    let newVialOffset = 0;

    const takeFromOpen = () => {
      for (const v of orderedOpen) {
        if (remaining <= EPS) break;
        const take = round3(Math.min(remaining, v.qty_left));
        if (take <= EPS) continue;
        allocations.push({
          type: "open",
          vialId: v.id,
          code: v.code,
          take,
          remainingAfter: Math.max(0, round3(v.qty_left - take)),
          expiresAt: v.effectiveExpiresAt
        });
        remaining = round3(remaining - take);
      }
    };

    const takeFromUntracked = () => {
      if (remaining <= EPS || untrackedLeft <= EPS) return;
      const take = round3(Math.min(remaining, untrackedLeft));
      allocations.push({
        type: "untracked",
        take,
        remainingAfter: Math.max(0, round3(untrackedLeft - take))
      });
      untrackedLeft = round3(untrackedLeft - take);
      remaining = round3(remaining - take);
    };

    const takeFromNewPacks = () => {
      while (remaining > EPS && packsLeft > 0 && ev.packSize > 0) {
        const { seq, code } = nextVialCode(batch, newVialOffset);
        newVialOffset++;
        const take = round3(Math.min(remaining, ev.packSize));
        const remAfter = Math.max(0, round3(ev.packSize - take));
        const exp = computeVialExpiry(openAt, batch && batch.expiry, ev.shelfLife);
        allocations.push({
          type: "new",
          seq,
          code,
          capacity: ev.packSize,
          take,
          remainingAfter: remAfter,
          openedAt: openAt,
          expiresAt: exp.expiresAt,
          immediate: exp.immediate,
          openTermUnknown: exp.openTermUnknown
        });
        remaining = round3(remaining - take);
        packsLeft--;
      }
    };

    if (preferNewFirst) {
      takeFromNewPacks();
      takeFromOpen();
      takeFromUntracked();
    } else {
      takeFromOpen();
      takeFromUntracked();
      takeFromNewPacks();
    }

    if (remaining > EPS) {
      return { ok: false, error: "Nepakanka tinkamo likučio pakuotėse." };
    }

    return {
      ok: true,
      allocations,
      opensNewVialsCount: newVialOffset,
      summaryText: buildAllocationSummary(allocations, unit),
      evaluation: ev
    };
  }

  function applyVialConsumption(batch, card, qty, opts) {
    const plan = planVialConsumption(batch, card, qty, opts);
    if (!plan.ok) throw new Error(plan.error);

    const options = opts && typeof opts === "object" ? opts : {};
    const makeId = typeof options.uidFn === "function" ? options.uidFn : fallbackUid;
    const nowIso = new Date().toISOString();

    if (!Array.isArray(batch.openedVials)) batch.openedVials = [];
    const { seq: initialNext } = nextVialCode(batch, 0);
    batch.nextVialSeq = Math.max(Number(batch.nextVialSeq) || 1, initialNext);

    for (const a of plan.allocations) {
      if (a.type === "open") {
        const vial = batch.openedVials.find(v => v && v.id === a.vialId);
        if (!vial) throw new Error(`Nerastas praimtas flakonas ${a.code}.`);
        vial.qty_left = Math.max(0, round3((Number(vial.qty_left) || 0) - a.take));
        if (vial.qty_left <= EPS) {
          vial.qty_left = 0;
          vial.status = "empty";
          vial.emptied_at = nowIso;
        }
      } else if (a.type === "new") {
        const vial = {
          id: makeId(),
          code: a.code,
          capacity: a.capacity,
          qty_left: a.remainingAfter,
          opened_at: a.openedAt,
          expires_at: a.expiresAt,
          shelf_life_unit: plan.evaluation.shelfLife.unit,
          shelf_life_value: plan.evaluation.shelfLife.value,
          status: a.remainingAfter <= EPS ? "empty" : "open"
        };
        if (vial.status === "empty") {
          vial.qty_left = 0;
          vial.emptied_at = nowIso;
        }
        a.vialId = vial.id;
        batch.openedVials.push(vial);
        batch.nextVialSeq = Math.max(batch.nextVialSeq, (a.seq || 0) + 1);
      }
    }

    batch.qty_left = Math.max(0, round3((Number(batch.qty_left) || 0) - round3(Number(qty))));
    return {
      allocations: plan.allocations,
      summaryText: plan.summaryText
    };
  }

  function openNewVialManually(batch, card, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const openedAtIso = options.openedAtIso || new Date().toISOString();
    const openedMs = Date.parse(openedAtIso);
    if (Number.isNaN(openedMs)) throw new Error("Neteisingas atidarymo laikas.");

    const ev = evaluateBatchStock(batch, card, openedMs);
    if (ev.mfgExpired) {
      throw new Error(`Negalima atidaryti pasibaigusios partijos (${batch.expiry}).`);
    }

    const fromUntracked = Boolean(options.fromUntracked);
    const cap = Number(options.capacity) > 0 ? round3(Number(options.capacity)) : ev.packSize;
    if (!Number.isFinite(cap) || cap <= 0) {
      throw new Error("Nenurodytas pakuotės (flakono) dydis.");
    }
    if (fromUntracked) {
      if (cap > ev.untrackedRemainder + EPS) {
        throw new Error(`Nepriskirto praimto likučio nepakanka (yra ${fmtNum(ev.untrackedRemainder)} ${batch.unit}).`);
      }
    } else if (ev.unopenedQty + EPS < cap) {
      throw new Error(`Nepakanka neatidaryto likučio (yra ${fmtNum(ev.unopenedQty)} ${batch.unit}).`);
    }

    const makeId = typeof options.uidFn === "function" ? options.uidFn : fallbackUid;
    if (!Array.isArray(batch.openedVials)) batch.openedVials = [];
    const { seq, code } = nextVialCode(batch, 0);
    const exp = computeVialExpiry(openedAtIso, batch && batch.expiry, ev.shelfLife);
    const vial = {
      id: makeId(),
      code,
      capacity: cap,
      qty_left: cap,
      opened_at: openedAtIso,
      expires_at: exp.expiresAt,
      shelf_life_unit: ev.shelfLife.unit,
      shelf_life_value: ev.shelfLife.value,
      status: "open"
    };
    batch.openedVials.push(vial);
    batch.nextVialSeq = Math.max(Number(batch.nextVialSeq) || 1, seq + 1);
    return vial;
  }

  function disposeOpenedVial(batch, vialId, opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const reason = String(options.reason || "").trim();
    const actor = String(options.actor || "").trim();
    if (!reason) throw new Error("Nurodyk nurašymo priežastį.");
    if (!actor) throw new Error("Nurodyk nurašiusio asmens (gydytojo) vardą.");

    const vials = Array.isArray(batch && batch.openedVials) ? batch.openedVials : [];
    const vial = vials.find(v => v && v.id === vialId);
    if (!vial) throw new Error("Flakonas nerastas.");
    if (vial.status !== "open" || !(Number(vial.qty_left) > EPS)) {
      throw new Error("Šis flakonas jau tuščias arba jau nurašytas.");
    }

    const disposedQty = round3(Number(vial.qty_left));
    const disposedAtIso = options.disposedAtIso || new Date().toISOString();
    const makeId = typeof options.uidFn === "function" ? options.uidFn : fallbackUid;

    vial.status = "disposed";
    vial.disposed_qty = disposedQty;
    vial.qty_left = 0;
    vial.disposed_at = disposedAtIso;
    vial.disposed_reason = reason;
    vial.disposed_by = actor;

    batch.qty_left = Math.max(0, round3((Number(batch.qty_left) || 0) - disposedQty));

    return {
      id: makeId(),
      at: disposedAtIso,
      type: "nuostolis",
      owner: (batch && batch.owner) || "vet",
      received_at: disposedAtIso.slice(0, 10),
      batch: batch.id,
      name: batch.name,
      kind: batch.kind,
      serial: batch.serial || "",
      expiry: batch.expiry || "",
      qty: -disposedQty,
      unit: batch.unit || "",
      vial_id: vial.id,
      vial_code: vial.code,
      loss_reason: reason,
      vet: actor,
      source: "pradaryto flakono nurašymas"
    };
  }

  function formatBatchStockCell(batch, card, nowMs) {
    const ev = evaluateBatchStock(batch, card, nowMs);
    const u = (batch && batch.unit) || "";
    const base = `${fmtNum(ev.totalPhysical)} ${u}`.trim();
    if (ev.totalPhysical <= 0) return base;
    if (ev.expiredQty > 0) {
      return `${base} (tinkama: ${fmtNum(ev.usableQty)} · tvarkytina: ${fmtNum(ev.expiredQty)})`;
    }
    if (ev.openUsableVials.length > 0) {
      const openParts = ev.openUsableVials.map(v => `${v.code}: ${fmtNum(v.qty_left)} ${u}`);
      const unp = ev.trackable ? `${ev.unopenedFullPacks} piln.` : (ev.unopenedQty > 0 ? `${fmtNum(ev.unopenedQty)} ${u} neatid.` : "");
      const extras = [unp, ...openParts].filter(Boolean).join(" + ");
      return extras ? `${base} (${extras})` : base;
    }
    if (ev.trackable) {
      const parts = [`${ev.unopenedFullPacks} piln.`];
      if (ev.untrackedRemainder > 0) parts.push(`${fmtNum(ev.untrackedRemainder)} ${u} neprisk.`);
      return `${base} (${parts.join(" + ")})`;
    }
    return base;
  }

  function formatVialDateTime(iso) {
    if (!iso) return "–";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "–";
    const pad = n => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  root.vetOpenedVials = Object.freeze({
    round3,
    parseManufacturerExpiryMs,
    getCardOpenShelfLife,
    computeVialExpiry,
    hasTrackablePack,
    evaluateBatchStock,
    usableAvailableQty,
    nextVialCode,
    planVialConsumption,
    applyVialConsumption,
    openNewVialManually,
    disposeOpenedVial,
    formatBatchStockCell,
    formatVialDateTime
  });
})(globalThis);
