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
      if (Number.isFinite(v) && v > 0 && v * (u==="hours"?3600000:86400000) <= 8e15) {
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
      label: "Nenustatytas — pradarytas likutis netinkamas, kol nepatikslinta"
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

    // A corrupted, unrepresentable duration must not crash the stock view.
    if(openMs!==null && !Number.isFinite(new Date(openMs).getTime())) openMs=null;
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
    if(batch?.stock_pack_mode==="individual")return false;
    const ps = Number(batch && batch.pack_size);
    const u = String((batch && batch.unit) || "").trim().toLowerCase();
    const pu = String((batch && batch.pack_unit) || "").trim().toLowerCase();
    return Number.isFinite(ps) && ps > 0 && Boolean(u) && Boolean(pu) && u === pu;
  }

  // Negalima laikyti neegzistuojančių ml tinkamais net po ankstesnės klaidingos korekcijos.
  // Duomenų netaisome spėliodami: visa nesuderinta partija blokuojama iki faktinės inventorizacijos.
  function stockIntegrityError(batch) {
    if (!batch || batch.qty_left == null || batch.qty_left === "" || !Number.isFinite(Number(batch.qty_left)) || Number(batch.qty_left) < 0) return "Netinkamas partijos likutis.";
    if (batch.stock_pack_mode === "individual" && !Number.isInteger(Number(batch.qty_left))) return "Vienetais apskaitomos partijos likutis turi būti sveikasis skaičius. Reikia inventorizuoti.";
    if (batch.openedVials !== undefined && !Array.isArray(batch.openedVials)) return "Netinkami flakonų duomenys.";
    const ids = new Set(), codes = new Set();
    let open = 0;
    for (const v of batch.openedVials || []) {
      if (!v || !v.id || !v.code || ids.has(v.id) || codes.has(v.code)) return "Trūksta flakono ID arba rastas dublikatas.";
      ids.add(v.id); codes.add(v.code);
      const q = Number(v.qty_left), cap = Number(v.capacity);
      if (v.qty_left == null || v.qty_left === "" || !Number.isFinite(q) || !Number.isFinite(cap) || q < 0 || cap <= 0 || q > cap + EPS) return "Netinkamas flakono kiekis arba talpa.";
      if (!["open", "empty", "disposed"].includes(v.status) || (v.status !== "open" && q > EPS)) return "Nesuderinta flakono būklė.";
      if (v.status === "open") open += q;
    }
    return round3(open) > Number(batch.qty_left) + EPS ? "Pradarytų flakonų suma viršija fizinį partijos likutį. Reikia inventorizuoti." : "";
  }

  function effectiveVialExpiry(v, batch, shelfLife) {
    const snapshot = formatShelfLifeObj(v.shelf_life_unit, v.shelf_life_value, "flakono įrašas");
    const rules = [shelfLife, snapshot].filter(r => r && r.status !== "unknown");
    const candidates = rules.map(r => ({ rule:r, exp:computeVialExpiry(v.opened_at, batch.expiry, r) }));
    const savedMs = Date.parse(v.expires_at || "");
    candidates.sort((a,b) => (a.exp.expiresMs ?? Infinity) - (b.exp.expiresMs ?? Infinity));
    const selected = candidates[0] || { rule:shelfLife, exp:computeVialExpiry(v.opened_at, batch.expiry, shelfLife) };
    const exp = {...selected.exp};
    // Anksčiau užfiksuotas galiojimas yra viršutinė riba; kortelės redagavimas jo nepratęsia.
    if (Number.isFinite(savedMs) && (exp.expiresMs === null || savedMs < exp.expiresMs)) {
      exp.expiresMs = savedMs; exp.expiresAt = new Date(savedMs).toISOString(); exp.limitedBy = "recorded";
    }
    return { exp, rule:selected.rule, unknown:rules.length === 0 };
  }

  function preserveVialLimits(batches, medKey, oldCard, newCard) {
    for (const batch of Object.values(batches || {})) {
      if (batch.med_key !== medKey || !Array.isArray(batch.openedVials)) continue;
      for (const v of batch.openedVials) {
        if (!v || v.status !== "open" || !Number.isFinite(Date.parse(v.opened_at || ""))) continue;
        const old = effectiveVialExpiry(v,batch,getCardOpenShelfLife(oldCard));
        const next = effectiveVialExpiry(v,batch,getCardOpenShelfLife(newCard));
        const limits = [old.exp.expiresMs,next.exp.expiresMs].filter(Number.isFinite);
        if (limits.length) v.expires_at=new Date(Math.min(...limits)).toISOString();
        // Jei taisyklė anksčiau buvo nežinoma, patvirtinta nauja taisyklė gali ją užpildyti.
        if (!v.shelf_life_unit) {
          const known = [old.rule,next.rule].find(r=>r && r.status!=="unknown");
          if (known) {v.shelf_life_unit=known.unit;v.shelf_life_value=known.value;}
        }
      }
    }
  }

  function evaluateBatchStock(batch, card, nowMs) {
    const evalMs = Number.isFinite(nowMs) ? nowMs : Date.now();
    const totalPhysical = Math.max(0, round3(Number(batch && batch.qty_left) || 0));
    const mfgMs = parseManufacturerExpiryMs(batch && batch.expiry);
    const mfgExpired = mfgMs !== null && evalMs > mfgMs;
    // Calendar dates (local day), not 24-hour durations across DST.
    const calendarDay=ms=>{const d=new Date(ms);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());};
    const mfgDaysLeft=mfgMs===null?null:Math.round((calendarDay(mfgMs)-calendarDay(evalMs))/86400000);
    const mfgWarning=mfgExpired||mfgDaysLeft===null?"":mfgDaysLeft<=14?"urgent":mfgDaysLeft<=30?"soon":"";
    const shelfLife = getCardOpenShelfLife(card);
    const integrityError = stockIntegrityError(batch);
    const invalidExpiry = Boolean(batch && batch.expiry && mfgMs === null);
    const openUsableVials = [], openExpiredVials = [], openBlockedVials = [];
    const rawVials = Array.isArray(batch && batch.openedVials) ? batch.openedVials : [];
    for (const v of rawVials) {
      if (!v || v.status !== "open") continue;
      const qtyLeft = round3(Number(v.qty_left) || 0);
      if (qtyLeft <= EPS) continue;
      const {exp, rule, unknown} = effectiveVialExpiry(v, batch, shelfLife);
      const openedMs = Date.parse(v.opened_at || "");
      const isExpired = mfgExpired || (exp.expiresMs !== null && evalMs > exp.expiresMs);
      let blockedReason = "";
      if (integrityError) blockedReason = integrityError;
      else if (invalidExpiry) blockedReason = "Neteisinga gamintojo galiojimo data.";
      else if (!Number.isFinite(openedMs)) blockedReason = "Nežinoma faktinė atidarymo data.";
      else if (v.expires_at && !Number.isFinite(Date.parse(v.expires_at))) blockedReason = "Neteisingas išsaugotas flakono galiojimo laikas.";
      else if (openedMs > evalMs) blockedReason = "Flakonas atidarytas po nurodyto panaudojimo laiko.";
      else if (unknown) blockedReason = "Nežinomas tinkamumo terminas po atidarymo.";
      const enriched = {...v, qty_left:qtyLeft, effectiveExpiresAt:exp.expiresAt, effectiveExpiresMs:exp.expiresMs,
        limitedBy:exp.limitedBy, openTermUnknown:unknown, immediate:exp.immediate, effectiveShelfLife:rule,
        isExpired, blockedReason, expiringSoon:!isExpired && !blockedReason && exp.expiresMs !== null && exp.expiresMs - evalMs <= 48 * 3600000};
      if (isExpired) openExpiredVials.push(enriched);
      else if (blockedReason) openBlockedVials.push(enriched);
      else openUsableVials.push(enriched);
    }
    openUsableVials.sort((a,b) => (a.effectiveExpiresMs ?? Infinity) - (b.effectiveExpiresMs ?? Infinity) ||
      String(a.opened_at || "").localeCompare(String(b.opened_at || "")) || String(a.code || "").localeCompare(String(b.code || "")));
    const sum = list => round3(list.reduce((acc,v) => acc + v.qty_left,0));
    const openUsableQty = sum(openUsableVials), openExpiredQty = sum(openExpiredVials), openBlockedQty = sum(openBlockedVials);
    const unopenedQty = Math.max(0, round3(totalPhysical - openUsableQty - openExpiredQty - openBlockedQty));
    const trackable = hasTrackablePack(batch);
    const packSize = trackable ? Number(batch.pack_size) : null;
    const unopenedFullPacks = trackable ? Math.floor((unopenedQty + 1e-6) / packSize) : 0;
    const untrackedRemainder = trackable ? Math.max(0, round3(unopenedQty - unopenedFullPacks * packSize)) : 0;
    // Senas nepriskirtas likutis be datos tinkamas tik aiškiai patvirtinus, kad papildomas terminas netaikomas.
    const untrackedUsableQty = shelfLife.status === "none" ? untrackedRemainder : 0;
    const unopenedUsableQty = mfgExpired || integrityError || invalidExpiry ? 0
      : trackable ? round3(unopenedFullPacks * packSize + untrackedUsableQty) : unopenedQty;
    const unopenedExpiredQty = mfgExpired ? unopenedQty : 0;
    const expiredQty = Math.min(totalPhysical, round3(openExpiredQty + unopenedExpiredQty));
    const usableQty = integrityError || invalidExpiry ? 0 : Math.min(totalPhysical, round3(openUsableQty + unopenedUsableQty));
    const blockedQty = Math.max(0, round3(totalPhysical - usableQty - expiredQty));
    return {totalPhysical, usableQty, expiredQty, blockedQty, unavailableQty:round3(expiredQty + blockedQty),
      integrityError, invalidExpiry, mfgExpired, mfgMs, mfgDaysLeft, mfgWarning, shelfLife, trackable, packSize, unopenedQty, unopenedUsableQty,
      unopenedExpiredQty, unopenedFullPacks, untrackedRemainder, untrackedUsableQty, openUsableQty, openExpiredQty,
      openBlockedQty, openUsableVials, openExpiredVials, openBlockedVials};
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
    const reservedQty = Math.max(0, Number(options.reservedQty) || 0);
    const unit = (batch && batch.unit) || "";
    const q = round3(Number(qty));

    if (!Number.isFinite(q) || q <= 0 || Math.abs(Number(qty)-q)>1e-8) {
      return { ok: false, error: "Įvesk teigiamą sunaudotą kiekį." };
    }

    if(batch?.stock_pack_mode==="individual"&&!Number.isInteger(q))return {ok:false,error:"Šiam preparatui įrašyk sveiką švirkštų / vienetų skaičių."};
    const ev = evaluateBatchStock(batch, card, evalTimeMs);
    if (ev.integrityError || ev.invalidExpiry) return {ok:false,error:ev.integrityError || "Neteisinga gamintojo galiojimo data."};
    if (ev.mfgExpired) {
      return {
        ok: false,
        error: `Partijos „${(batch && batch.name) || "vaistas"}“ gamintojo galiojimas pasibaigęs (${batch.expiry}).`
      };
    }

    const usableFree = Math.max(0, round3(ev.usableQty - reservedQty));
    if (q > usableFree + EPS) {
      const msg = ev.unavailableQty > 0
        ? `Vaisto „${(batch && batch.name) || "vaistas"}“ tinkamo likučio yra ${fmtNum(usableFree)} ${unit} (dar ${fmtNum(ev.unavailableQty)} ${unit} pasibaigęs / tikslintinas); prašoma ${fmtNum(q)} ${unit}.`
        : `Vaisto „${(batch && batch.name) || "vaistas"}“ laisvas likutis yra ${fmtNum(usableFree)} ${unit} (fizinis: ${fmtNum(ev.totalPhysical)} ${unit}); prašoma ${fmtNum(q)} ${unit}.`;
      return { ok: false, error: msg };
    }

    if (!ev.trackable && ev.openUsableVials.length === 0 && ev.openBlockedVials.length === 0 && ev.openExpiredVials.length === 0) {
      if(choice!=="auto")return {ok:false,error:"Nebėra pasirinktos pakuotės; patikslink pasirinkimą."};
      return {
        ok: true,
        allocations: [{ type: "batch", take: q }],
        opensNewVialsCount: 0,
        summaryText: "",
        evaluation: ev
      };
    }

    const openAt = options.openedAtIso ?? new Date(evalTimeMs).toISOString();
    const openAtMs = Date.parse(openAt);
    let allocationError = "";

    let orderedOpen = [];
    let preferNewFirst = false;

    if (choice === "new") {
      if (!ev.trackable || ev.unopenedFullPacks === 0) {
        return { ok: false, error: "Nėra neatidarytų pilnų flakonų šioje partijoje." };
      }
      preferNewFirst = true;
      orderedOpen = ev.openUsableVials.slice();
    } else if (choice && choice !== "auto") {
      if (ev.openBlockedVials.some(v => v.id === choice)) return {ok:false,error:ev.openBlockedVials.find(v=>v.id===choice).blockedReason};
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
    let untrackedLeft = ev.untrackedUsableQty;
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
        if (!Number.isFinite(openAtMs) || openAtMs > evalTimeMs) {
          allocationError = "Naujo flakono atidarymo laikas neteisingas arba vėlesnis už panaudojimą."; return;
        }
        const exp = computeVialExpiry(openAt, batch.expiry, ev.shelfLife);
        if ((exp.expiresMs !== null && evalTimeMs > exp.expiresMs) ||
            (ev.shelfLife.status === "unknown" && openAtMs !== evalTimeMs)) {
          allocationError = "Naujas flakonas panaudojimo metu nebetinkamas arba jo tinkamumo terminas nepatvirtintas."; return;
        }
        const { seq, code } = nextVialCode(batch, newVialOffset);
        newVialOffset++;
        const take = round3(Math.min(remaining, ev.packSize));
        const remAfter = Math.max(0, round3(ev.packSize - take));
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

    if (allocationError) return {ok:false,error:allocationError};
    if (remaining > EPS && !ev.trackable && remaining <= ev.unopenedUsableQty + EPS) {
      allocations.push({type:"batch",take:remaining}); remaining = 0;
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

    if (plan.allocations.every(a=>a.type==="batch" || a.type==="untracked")) {
      batch.qty_left=round3(Number(batch.qty_left)-round3(Number(qty)));
      return {allocations:plan.allocations,summaryText:plan.summaryText};
    }
    if (!Array.isArray(batch.openedVials)) batch.openedVials = [];
    const { seq: initialNext } = nextVialCode(batch, 0);
    batch.nextVialSeq = Math.max(Number(batch.nextVialSeq) || 1, initialNext);

    for (const a of plan.allocations) {
      if (a.type === "open") {
        const vial = batch.openedVials.find(v => v && v.id === a.vialId);
        if (!vial) throw new Error(`Nerastas praimtas flakonas ${a.code}.`);
        if(a.expiresAt) vial.expires_at=a.expiresAt;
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
    const openedAtIso = options.openedAtIso ?? new Date().toISOString();
    const openedMs = Date.parse(openedAtIso);
    if (Number.isNaN(openedMs)) throw new Error("Neteisingas atidarymo laikas.");

    if (openedMs > (Number.isFinite(options.nowMs)?options.nowMs:Date.now())) throw new Error("Atidarymo laikas negali būti ateityje.");
    const ev = evaluateBatchStock(batch, card, openedMs);
    if (ev.integrityError || ev.invalidExpiry) throw new Error(ev.integrityError || "Neteisinga gamintojo galiojimo data.");
    if (ev.mfgExpired) {
      throw new Error(`Negalima atidaryti pasibaigusios partijos (${batch.expiry}).`);
    }

    const fromUntracked = Boolean(options.fromUntracked);
    const cap = Number(options.capacity) > 0 ? round3(Number(options.capacity)) : ev.packSize;
    if (!Number.isFinite(cap) || cap <= 0) {
      throw new Error("Nenurodytas pakuotės (flakono) dydis.");
    }
    if (Number(options.reservedQty)>0) throw new Error("Pirmiausia patvirtink arba pataisyk laukiančius šios partijos nurašymus.");
    if (fromUntracked) {
      if (!ev.trackable || cap > ev.untrackedRemainder + EPS) {
        throw new Error(`Nepriskirto praimto likučio nepakanka (yra ${fmtNum(ev.untrackedRemainder)} ${batch.unit}).`);
      }
    } else if (!ev.trackable || ev.unopenedFullPacks < 1 || Math.abs(cap - ev.packSize) > EPS) {
      throw new Error("Naujas flakonas turi atitikti vieną pilną neatidarytą pakuotę.");
    }

    const makeId = typeof options.uidFn === "function" ? options.uidFn : fallbackUid;
    if (!Array.isArray(batch.openedVials)) batch.openedVials = [];
    const { seq, code } = nextVialCode(batch, 0);
    const exp = computeVialExpiry(openedAtIso, batch && batch.expiry, ev.shelfLife);
    const vial = {
      id: makeId(),
      code,
      capacity: fromUntracked ? ev.packSize : cap,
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

  function markDisposedVial(vial, qty, at, reason, actor) {
    Object.assign(vial,{status:"disposed",disposed_qty:qty,qty_left:0,disposed_at:at,disposed_reason:reason,disposed_by:actor});
  }

  function stockLossMovement(batch, qty, at, reason, actor, options, extra) {
    const makeId = typeof options.uidFn === "function" ? options.uidFn : fallbackUid;
    return {
      id: makeId(), at, type:"nuostolis", owner:batch.owner || "vet",
      received_at:formatVialDateTime(at).slice(0,10), batch:batch.id, med_key:batch.med_key || "",
      ...(batch.accountingProduct ? { accountingProduct: batch.accountingProduct } : {}),
      name:batch.name, kind:batch.kind, serial:batch.serial || "", expiry:batch.expiry || "",
      qty:-qty, unit:batch.unit || "", loss_reason:reason, vet:actor, ...extra
    };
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

    const integrityError = stockIntegrityError(batch);
    if (integrityError) throw new Error(integrityError);
    const disposedQty = round3(Number(vial.qty_left));
    if (Number(options.reservedQty) > 0) throw new Error("Pirmiausia sutvarkyk rezervuotus nurašymus.");
    const disposedAtIso = options.disposedAtIso || new Date().toISOString();
    if(!Number.isFinite(Date.parse(disposedAtIso)) || Date.parse(disposedAtIso)<Date.parse(vial.opened_at)) throw new Error("Nurašymo data negali būti ankstesnė už atidarymą.");
    const movement=stockLossMovement(batch,disposedQty,disposedAtIso,reason,actor,options,{
      vial_id:vial.id,vial_code:vial.code,source:"pradaryto flakono nurašymas"
    });
    markDisposedVial(vial,disposedQty,disposedAtIso,reason,actor);
    batch.qty_left = Math.max(0, round3(Number(batch.qty_left)-disposedQty));
    return movement;
  }

  // Entire ordinary expired batch, one movement; preserve the individual vial trail.
  function disposeExpiredBatch(batch, card, opts) {
    const options=opts || {};
    const actor=String(options.actor || "").trim();
    if(!actor) throw new Error("Nurodyk nurašiusį asmenį.");
    const reason="Pasibaigė gamintojo nustatytas galiojimas";
    const error=stockIntegrityError(batch);
    if(error) throw new Error(error);
    if(options.specialHandling || ["narkotinis","psichotropinis","dezinfekcinis / biocidas","rodenticidas (nuo graužikų)","insekticidas (nuo vabzdžių)"].includes(batch.kind) ||
      ["narkotinis","psichotropinis"].includes(card?.rxStatus) || card?.controlFlags?.narkotinis===true || card?.controlFlags?.psichotropinis===true)
      throw new Error("Šiai partijai reikia atskiros apskaitos nurašymo tvarkos.");
    if(Number(options.reservedQty)>0) throw new Error("Pirmiausia sutvarkyk rezervuotus nurašymus.");
    const at=options.disposedAtIso || new Date().toISOString();
    const ms=Date.parse(at);
    if(!Number.isFinite(ms) || ms>Date.now()) throw new Error("Neteisinga nurašymo data.");
    const ev=evaluateBatchStock(batch,card,ms);
    if(!ev.mfgExpired || ev.invalidExpiry || ev.totalPhysical<=EPS) throw new Error("Partija dar nepasibaigusi, nepatikslinta arba jau tuščia.");
    const open=(batch.openedVials||[]).filter(v=>v.status==="open");
    if(open.some(v=>!Number.isFinite(Date.parse(v.opened_at)) || Date.parse(v.opened_at)>ms)) throw new Error("Patikslink faktinį flakonų atidarymo laiką.");
    const disposedVials=open.map(v=>({id:v.id,code:v.code,qty:round3(v.qty_left)}));
    const movement=stockLossMovement(batch,ev.totalPhysical,at,reason,actor,options,{
      used_at:at,source:"pasibaigusios partijos nurašymas",disposedVials,unopened_qty:ev.unopenedQty,
      manufacture_date:batch.manufacture_date||""
    });
    for(const v of open)markDisposedVial(v,round3(v.qty_left),at,reason,actor);
    batch.qty_left=0;
    return movement;
  }

  function detectSpecialBatchCategory(batch, card) {
    if (!batch) return "";
    if (batch.kind === "narkotinis" || card?.rxStatus === "narkotinis" || card?.controlFlags?.narkotinis === true) return "narkotinis";
    if (batch.kind === "psichotropinis" || card?.rxStatus === "psichotropinis" || card?.controlFlags?.psichotropinis === true) return "psichotropinis";
    if (["dezinfekcinis / biocidas", "rodenticidas (nuo graužikų)", "insekticidas (nuo vabzdžių)"].includes(batch.kind)) return "biocidas";
    return "";
  }

  // Dedicated expired-batch write-off for narcotics (II), psychotropics (III), and biocides.
  // Requires explicit matching specialCategory and zero pending reservations; never bypasses special journals.
  function disposeSpecialExpiredBatch(batch, card, opts) {
    const options = opts || {};
    const actualCat = detectSpecialBatchCategory(batch, card);
    const requestedCat = String(options.specialCategory || "").trim();
    if (!actualCat || actualCat !== requestedCat) {
      throw new Error("Specialaus nurašymo kategorija nesutampa su partijos apskaitos rūšimi.");
    }
    const actor = String(options.actor || "").trim();
    if (!actor) throw new Error("Nurodyk nurašiusį asmenį.");
    const reason = String(options.reason || "").trim() || "Pasibaigė gamintojo nustatytas galiojimas";
    const error = stockIntegrityError(batch);
    if (error) throw new Error(error);
    if (Number(options.reservedQty) > 0) throw new Error("Pirmiausia sutvarkyk laukiančius (rezervuotus) narkotinių vaistų nurašymus.");
    const at = options.disposedAtIso || new Date().toISOString();
    const ms = Date.parse(at);
    if (!Number.isFinite(ms) || ms > Date.now()) throw new Error("Neteisinga nurašymo data.");
    const ev = evaluateBatchStock(batch, card, ms);
    if (!ev.mfgExpired || ev.invalidExpiry || ev.totalPhysical <= EPS) {
      throw new Error("Partija dar nepasibaigusi, nepatikslinta arba jau tuščia.");
    }
    const open = (batch.openedVials || []).filter(v => v.status === "open");
    if (open.some(v => !Number.isFinite(Date.parse(v.opened_at)) || Date.parse(v.opened_at) > ms)) {
      throw new Error("Patikslink faktinį flakonų atidarymo laiką.");
    }
    const sourceMap = {
      narkotinis: "pasibaigusios narkotinės partijos nurašymas",
      psichotropinis: "pasibaigusios psichotropinės partijos nurašymas",
      biocidas: "pasibaigusio biocido nurašymas"
    };
    const disposedVials = open.map(v => ({ id: v.id, code: v.code, qty: round3(v.qty_left) }));
    const movement = stockLossMovement(batch, ev.totalPhysical, at, reason, actor, options, {
      used_at: at,
      source: sourceMap[actualCat],
      special_category: actualCat,
      disposedVials,
      unopened_qty: ev.unopenedQty,
      manufacture_date: batch.manufacture_date || ""
    });
    for (const v of open) markDisposedVial(v, round3(v.qty_left), at, reason, actor);
    batch.qty_left = 0;
    return movement;
  }

  // Fizinis koregavimas privalo nurodyti konkrečią pakuotę; niekada nekeisti vien bendro kiekio.
  function correctBatchStock(batch, delta, options = {}) {
    const error = stockIntegrityError(batch);
    if (error) throw new Error(error);
    const q = round3(Number(delta)), next = round3(Number(batch.qty_left) + q);
    if (!Number.isFinite(q) || q === 0 || Math.abs(Number(delta)-q)>1e-8 || next < 0) throw new Error("Netinkamas korekcijos kiekis.");
    if (batch.stock_pack_mode === "individual" && (!Number.isInteger(q) || !Number.isInteger(next))) throw new Error("Vienetais apskaitomo preparato korekcija turi būti sveikais vienetais.");
    if (Number(options.reservedQty)>0) throw new Error("Po korekcijos neužtektų rezervuotiems nurašymams.");
    const ev = evaluateBatchStock(batch, null);
    const vial = options.vialId ? (batch.openedVials || []).find(v=>v.id===options.vialId) : null;
    if (options.vialId) {
      if (!vial || vial.status !== "open") throw new Error("Pasirink aktyvų pradarytą flakoną.");
      const vNext = round3(Number(vial.qty_left) + q);
      if (vNext < 0 || vNext > Number(vial.capacity) + EPS) throw new Error("Korekcija viršija flakono likutį arba talpą.");
      vial.qty_left = vNext;
      if (vNext === 0) { vial.status="empty"; vial.emptied_at=options.at || new Date().toISOString(); }
    } else {
      if (q < 0 && -q > ev.unopenedQty + EPS) throw new Error("Koreguojamas pradarytas kiekis: pasirink konkretų flakoną.");
      if (ev.trackable && Math.abs(q / ev.packSize - Math.round(q / ev.packSize)) > 1e-6)
        throw new Error("Neatidarytų pakuočių korekcija turi būti pilnomis pakuotėmis. Daliniam kiekiui pasirink flakoną.");
    }
    batch.qty_left = next;
    return vial ? {vial_id:vial.id,vial_code:vial.code} : {};
  }

  // Atšaukiant tikrai nepanaudotą nurašymą atkuriamas tik identifikuotas, nesunaikintas likutis.
  function returnVialConsumption(batch, movement, at = new Date().toISOString()) {
    const error = stockIntegrityError(batch);
    if (error) throw new Error(error);
    if(Number(movement.qty)>=0) throw new Error("Grąžinti galima tik nurašytą kiekį.");
    const qty = round3(Math.abs(Number(movement.qty)));
    if (!Number.isFinite(qty) || qty <= 0) throw new Error("Netinkamas grąžinimo kiekis.");
    const allocations = movement.vialAllocations;
    if (!Array.isArray(allocations) || !allocations.length) {
      if (hasTrackablePack(batch) || (batch.openedVials || []).length) throw new Error("Pirminiame nurašyme nėra flakonų atsekamumo. Reikia inventorizacijos korekcijos.");
      batch.qty_left=round3(Number(batch.qty_left)+qty); return;
    }
    if (allocations.some(a=>!a || !Number.isFinite(Number(a.take)) || Number(a.take)<=0) ||
        Math.abs(round3(allocations.reduce((s,a)=>s+Number(a.take),0))-qty)>EPS) throw new Error("Nesutampa grąžinimo ir flakonų kiekiai.");
    const totals = new Map();
    for (const a of allocations) {
      if (a.type === "batch" || a.type === "untracked") {
        if (hasTrackablePack(batch) || (batch.openedVials || []).length) throw new Error("Neatsekama dalinė pakuotė. Reikia inventorizacijos korekcijos.");
        continue;
      }
      const v=(batch.openedVials || []).find(v=>v.id===a.vialId);
      if (!v || v.status === "disposed" || !["open","new"].includes(a.type)) throw new Error("Flakonas nerastas arba jau nurašytas. Automatiškai grąžinti negalima.");
      totals.set(v,round3((totals.get(v)||0)+Number(a.take)));
    }
    for (const [v,q] of totals) if (Number(v.qty_left)+q>Number(v.capacity)+EPS) throw new Error("Grąžinimas viršytų flakono talpą.");
    for (const [v,q] of totals) {v.qty_left=round3(Number(v.qty_left)+q);v.status="open";delete v.emptied_at;v.last_corrected_at=at;}
    batch.qty_left=round3(Number(batch.qty_left)+qty);
  }

  function treatmentTimeMs(pending, linked) {
    const text = pending?.firstDoseAt || linked?.med?.firstDoseAt || linked?.treatment?.firstDoseAt;
    const ms = Date.parse(text || "");
    return Number.isFinite(ms) ? ms : null;
  }

  // Dabartinis likutis nėra istorinis. Jei vėlesnis judėjimas jau įvyko, reikia atsekamos korekcijos.
  function laterStockMovement(movements, batchId, evalMs, day) {
    return (movements || []).find(m => {
      if (!m || (m.batch || m.batchId) !== batchId) return false;
      const precise = Date.parse(m.used_at || "");
      if (Number.isFinite(precise)) return precise > evalMs;
      const date = String(m.received_at || m.date || "").slice(0,10);
      if (day && date) {
        if (date !== day) return date > day;
        // Tą pačią dieną senas nurašymas be faktinio laiko gali būti vėlesnis.
        return m.type !== "užpajamavimas" && (!Number.isFinite(Date.parse(m.at || "")) || Date.parse(m.at) > evalMs);
      }
      const at = Date.parse(m.at || "");
      return Number.isFinite(at) && at > evalMs;
    }) || null;
  }

  function formatBatchStockCell(batch, card, nowMs) {
    const ev = evaluateBatchStock(batch, card, nowMs);
    const u = (batch && batch.unit) || "";
    const base = `${fmtNum(ev.totalPhysical)} ${u}`.trim();
    if (ev.integrityError) return `${base} (NEATITIKIMAS — reikia inventorizuoti)`;
    if (ev.totalPhysical <= 0) return base;
    if (ev.unavailableQty > 0) {
      return `${base} (tinkama: ${fmtNum(ev.usableQty)} · pasibaigę: ${fmtNum(ev.expiredQty)} · tikslintina: ${fmtNum(ev.blockedQty)})`;
    }
    if (ev.openUsableVials.length > 0) {
      const openParts = ev.openUsableVials.map(v => `${v.code}: ${fmtNum(v.qty_left)} ${u}`);
      const unp = ev.trackable ? `${ev.unopenedFullPacks} piln.` : (ev.unopenedQty > 0 ? `${fmtNum(ev.unopenedQty)} ${u} neatid.` : "");
      const extras = [unp, ...openParts].filter(Boolean).join(" + ");
      return extras ? `${base} (${extras})` : base;
    }
    if(batch?.stock_pack_mode==="individual"&&Number(batch.pack_size)>0){
      const ps=Number(batch.pack_size),full=Math.floor(ev.totalPhysical/ps),rem=round3(ev.totalPhysical-full*ps);
      return base+" ("+full+" piln. pak."+ (rem>0?" + "+fmtNum(rem)+" "+u+" pradėtoje pakuotėje":"")+")";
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
    stockIntegrityError,
    preserveVialLimits,
    correctBatchStock,
    returnVialConsumption,
    treatmentTimeMs,
    laterStockMovement,
    evaluateBatchStock,
    usableAvailableQty,
    nextVialCode,
    planVialConsumption,
    applyVialConsumption,
    openNewVialManually,
    disposeOpenedVial,
    disposeExpiredBatch,
    detectSpecialBatchCategory,
    disposeSpecialExpiredBatch,
    formatBatchStockCell,
    formatVialDateTime
  });
})(globalThis);

