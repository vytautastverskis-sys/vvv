"use strict";
/* =====================================================================
   VVAIS VETERINARINIŲ VAISTŲ PARAIŠKŲ IMPORTAS IR SUTIKRINIMAS
   (VMVT B1-200 / B1-119, B1-201 / B1-35)
   - Paraiška NĖRA užpajamavimas į sandėlį (sandėlis pildomas tik iš sąskaitos).
   - Galiojimo trukmė (pvz., 5 ar 10 d.) skaitoma iš pačios paraiškos, niekada nespėjama.
   - Kiekiai lyginami pirminėmis pakuotėmis, ne tiesiog ml/g su vnt.
   - Palaiko 1:N ir N:1 sąskaitų–paraiškų susiejimą ir dalinį išdavimą.
   ===================================================================== */
(function initParaiskos(root) {
  function cleanStr(v) { return String(v || "").replace(/\s+/g, " ").trim(); }
  function validDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return "";
    const [y, m, d] = String(s).split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return !Number.isNaN(dt.getTime()) && dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d ? String(s) : "";
  }
  function round3(v) { return Math.round(Number(v) * 1000) / 1000; }
  function toNum(v) {
    if (v === null || v === undefined || v === "") return NaN;
    return Number(String(v).replace(",", "."));
  }
  function regBase(code) {
    const m = cleanStr(code).toUpperCase().match(/\b(?:LT|EU)\/\d+\/\d+\/\d+\b/);
    return m ? m[0] : "";
  }
  function foldName(s) {
    return cleanStr(s).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9% ]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function makeId() {
    if (typeof root.uid === "function") return root.uid();
    return "par_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function parsePackFromText(txt) {
    let m, last = null;
    const re = /(\d+(?:[.,]\d+)?)\s*(ml|l|g|kg|vnt)\b/gi;
    while ((m = re.exec(String(txt || "")))) last = m;
    if (!last) return { pack_size: "", pack_unit: "" };
    let size = Number(last[1].replace(",", "."));
    let unit = last[2].toLowerCase();
    if (unit === "l") { size = round3(size * 1000); unit = "ml"; }
    if (unit === "kg") { size = round3(size * 1000); unit = "g"; }
    return { pack_size: Number.isFinite(size) && size > 0 ? size : "", pack_unit: unit };
  }

  // Decode VVAIS PDF shifted ASCII spans (+29 offset seen in some JasperReports/OpenPDF exports).
  function looksShiftedVvais(line) {
    return /9\(7\(5,1\$|9HWHULQDUL|6Ą6\.\$,726|JDOLRMD|SDUDLãN|3DNHWơOLV|3LUPLQơV|PJ.PO|LQMHNFLQơ/i.test(String(line || ""));
  }
  function decodeVvaisShiftedLine(line) {
    const s = String(line || "");
    if (!looksShiftedVvais(s)) return s;
    const mapSpecial = { "ơ": "ė", "ǐ": "ų", "ǌ": "ū", "ã": "š", "þ": "č", "Ƴ": "į", "ä": "Ž", "â": "Š" };
    let out = "";
    for (const ch of s) {
      if (ch === " ") { out += " "; continue; }
      if (mapSpecial[ch]) { out += mapSpecial[ch]; continue; }
      const c = ch.charCodeAt(0);
      if (c >= 3 && c <= 95) out += String.fromCharCode(c + 29);
      else out += ch;
    }
    return out;
  }

  function parseParaiskaText(rawText) {
    const rawLines = String(rawText || "").replace(/\r\n?/g, "\n").split("\n").map(l => decodeVvaisShiftedLine(l).replace(/[\x00-\x1f]/g, " ").trim()).filter(Boolean);
    const full = rawLines.join("\n");
    const warnings = [];
    const data = {
      number: "",
      issue_date: "",
      validity_days: null,
      invoice_number: "",
      holder_name: "",
      holder_code: "",
      doctor_name: "",
      doctor_license: "",
      supplier_name: "",
      supplier_code: "",
      dispensed_date: "",
      lines: []
    };

    // Issue date + Paraiška Nr. (e.g. "2026-12-21 Nr. AB12CD34" or "Nr. AB12CD34")
    let m = full.match(/(20\d{2}[-./]\d{2}[-./]\d{2})\s+Nr\.?\s*[:#]?\s*([A-Z0-9-]{4,32})/i);
    if (m) {
      data.issue_date = validDate(m[1].replace(/[./]/g, "-"));
      data.number = m[2].trim();
    } else {
      const mNr = full.match(/(?:Paraišk(?:a|os)\s*)?Nr\.?\s*[:#]?\s*([A-Z0-9-]{4,32})/i);
      if (mNr) data.number = mNr[1].trim();
      const mIss = full.match(/(20\d{2}[-./]\d{2}[-./]\d{2})\s*(?:\n|\s)*\(išrašymo data\)/i) ||
        full.match(/išrašymo data\s*[: ]*(20\d{2}[-./]\d{2}[-./]\d{2})/i);
      if (mIss) data.issue_date = validDate(mIss[1].replace(/[./]/g, "-"));
    }

    // Validity days: STRICTLY read from document text ("paraiška galioja X d."). Never guess if missing!
    m = full.match(/paraiška\s+galioja\s+(\d{1,2})\s*(?:k\.?\s*)?(?:d\.|dien)/i);
    if (m) {
      const days = Number(m[1]);
      if (Number.isInteger(days) && days > 0 && days <= 30) data.validity_days = days;
    } else {
      warnings.push("Paraiškoje nepavyko tiksliai nuskaityti galiojimo trukmės (5 ar 10 d.) – patvirtink ranka pagal dokumentą.");
    }

    // Invoice number (may be blank on paraiška)
    m = full.match(/SĄSKAITOS\s+NR\.?\s*[:]?\s*([A-Z0-9/_-]{2,40})/i);
    if (m && !/^(?:Veterinarini|išdavė|Licencijos)$/i.test(m[1])) data.invoice_number = m[1].trim();

    // Dispensed date ("išdavimo data: 2026-12-22")
    m = full.match(/išdavimo\s+data\s*[: ]+(20\d{2}[-./]\d{2}[-./]\d{2})/i);
    if (m) data.dispensed_date = validDate(m[1].replace(/[./]/g, "-"));

    // License number ("Licencijos Nr. VP - 1 2 3 4" -> "VP-1234")
    m = full.match(/Licencijos\s+Nr\.?\s*[: ]*([A-Z]{1,4}\s*[-]?\s*(?:\d\s*){3,8})/i);
    if (m) data.doctor_license = m[1].replace(/\s+/g, "").replace(/^([A-Z]+)-?(\d+)$/, "$1-$2");

    // Holder (before "VETERINARINIŲ VAISTŲ PARAIŠKA") and Supplier (after "išdavė:")
    const upperIdx = full.search(/VETERINARINIŲ\s+VAISTŲ\s+PARAIŠKA/i);
    const holderBlock = upperIdx > 0 ? full.slice(0, upperIdx) : "";
    const hm = holderBlock.match(/pavadinimas,\s*kodas\s*\/\s*vardas,\s*pavardė\s*[: ]+(.+)/i);
    if (hm) {
      const hVal = cleanStr(hm[1]);
      const hCode = hVal.match(/,?\s*(\d{7,11})\s*$/);
      if (hCode) {
        data.holder_code = hCode[1];
        data.holder_name = cleanStr(hVal.slice(0, hCode.index).replace(/,\s*$/, ""));
      } else {
        data.holder_name = hVal;
      }
    }

    const dispIdx = full.search(/vaistinius\s+preparatus\s+išdavė/i);
    const dispBlock = dispIdx >= 0 ? full.slice(dispIdx) : "";
    if (dispBlock) {
      const sm = dispBlock.match(/juridinio\s+asmens\s+pavadinimas\s*[: ]+(.+)/i);
      if (sm) data.supplier_name = cleanStr(sm[1]);
      const sc = dispBlock.match(/juridinio\s+asmens\s+kodas\s*[: ]+(\d{6,12})/i);
      if (sc) data.supplier_code = sc[1];
    }

    const docIdx = full.search(/paraišką\s+surašė/i);
    if (docIdx >= 0) {
      const docSlice = full.slice(docIdx, dispIdx > docIdx ? dispIdx : docIdx + 250);
      const dm = docSlice.match(/veterinarijos\s+gydytojo\s+vardas,\s*pavardė\s*[: ]+([^\n]+)/i);
      if (dm) data.doctor_name = cleanStr(dm[1].replace(/\(parašas\)/gi, ""));
    }

    // Table lines: match rows anchored by official registration number (EU/... or LT/...)
    // Handles both single-line rows and multi-line OCR/PDF rows.
    const regRe = /\b((?:EU|LT)\/\d+\/\d+\/\d+(?:\/\d+)?)\b(?:\s*,\s*(\d+))?/gi;
    const regMatches = [];
    let rm;
    while ((rm = regRe.exec(full)) !== null) {
      regMatches.push({ index: rm.index, end: rm.index + rm[0].length, reg: rm[1].toUpperCase(), innerQty: rm[2] ? Number(rm[2]) : 1 });
    }
    const tableEndIdx = (() => {
      const cuts = [full.search(/SĄSKAITOS\s+NR/i), full.search(/paraišką\s+surašė/i), full.search(/galioja\s+\d/i)].filter(i => i > 0);
      return cuts.length ? Math.min(...cuts) : full.length;
    })();
    const tableStartIdx = (() => {
      const mHead = full.match(/tinkamumo\s+naudoti\s+laikas/i);
      return mHead ? mHead.index + mHead[0].length : 0;
    })();

    for (let i = 0; i < regMatches.length; i++) {
      const cur = regMatches[i];
      if (cur.index > tableEndIdx) break;
      const prevBoundary = i === 0 ? tableStartIdx : (() => {
        const prevSlice = full.slice(regMatches[i - 1].end, cur.index);
        const prevExp = prevSlice.match(/20\d{2}[-./]\d{2}[-./]\d{2}(?:\s+\d{2}:\d{2}:\d{2})?/);
        return prevExp ? regMatches[i - 1].end + prevExp.index + prevExp[0].length : regMatches[i - 1].end;
      })();
      const nextBoundary = i + 1 < regMatches.length ? regMatches[i + 1].index : tableEndIdx;
      const before = cleanStr(full.slice(prevBoundary, cur.index)).replace(/^\d{2}:\d{2}:\d{2}\s*/, "");
      const afterRaw = full.slice(cur.end, nextBoundary);
      const expMatch = afterRaw.match(/(20\d{2}[-./]\d{2}[-./]\d{2})(?:\s+\d{2}:\d{2}:\d{2})?/);
      const expiry = expMatch ? validDate(expMatch[1].replace(/[./]/g, "-")) : "";
      const between = cleanStr(expMatch ? afterRaw.slice(0, expMatch.index) : afterRaw);

      // Extract line_no + medicine name from "before"
      let lineNo = i + 1, medName = before;
      const numLead = before.match(/^(\d{1,2})\s+(.+)$/);
      if (numLead) { lineNo = Number(numLead[1]); medName = cleanStr(numLead[2]); }

      // Extract requested_packs, issued_packs, form_and_size, serial from "between"
      // Typical format: "1 1.00 Flakonas 100 ml SER001" or "20 20.00 Paketėlis 1000 g SER002"
      let requested = null, issued = null, formAndSize = "", serial = "";
      const qtyMatch = between.match(/^(\d+(?:[.,]\d+)?)\s+(\d+(?:[.,]\d+)?)\s*(.*)$/);
      if (qtyMatch) {
        requested = toNum(qtyMatch[1]);
        issued = toNum(qtyMatch[2]);
        let rest = cleanStr(qtyMatch[3]);
        // Serial is usually the last alphanumeric token without spaces after size/unit
        const serMatch = rest.match(/^(.*?\b(?:ml|l|g|kg|vnt)\b)\s+([A-Z0-9][A-Z0-9._/-]{1,24})$/i);
        if (serMatch) {
          formAndSize = cleanStr(serMatch[1]);
          serial = cleanStr(serMatch[2]);
        } else {
          const toks = rest.split(" ");
          if (toks.length >= 2 && /[A-Z0-9]{3,}/i.test(toks[toks.length - 1]) && !/^(ml|l|g|kg|vnt)$/i.test(toks[toks.length - 1])) {
            serial = toks.pop();
            formAndSize = toks.join(" ");
          } else {
            formAndSize = rest;
          }
        }
      } else {
        formAndSize = between;
      }

      const pk = parsePackFromText(formAndSize || medName);
      data.lines.push({
        id: makeId(),
        line_no: lineNo,
        name: medName || cur.reg,
        reg_number: cur.reg,
        pack_inner_qty: cur.innerQty || 1,
        requested_packs: Number.isFinite(requested) ? round3(requested) : null,
        issued_packs: Number.isFinite(issued) ? round3(issued) : null,
        form_and_size: formAndSize,
        pack_size: pk.pack_size,
        pack_unit: pk.pack_unit,
        serial,
        expiry,
        matched_packs: 0,
        links: []
      });
    }

    if (!data.lines.length) warnings.push("Lentelėje nepavyko atpažinti vaistų eilučių – patikrink tekstą arba įvesk eilutes ranka.");
    return { data, warnings };
  }

  // Note: Exact day-counting rule (inclusive vs exclusive first day) is marked unverified in 2027_atitikties_registras.md.
  function computeValidityEnd(issueDate, validityDays) {
    const iso = validDate(issueDate);
    const days = Number(validityDays);
    if (!iso || !Number.isInteger(days) || days <= 0) return "";
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
  }

  function checkParaiskaDateWindow(paraiska, invoiceDate) {
    const iss = validDate(paraiska?.issue_date);
    const invDt = validDate(invoiceDate);
    const days = Number(paraiska?.validity_days);
    if (!iss) return { ok: false, needsReview: true, message: "Paraiškoje trūksta išrašymo datos." };
    if (!Number.isInteger(days) || days <= 0) {
      return { ok: false, needsReview: true, message: "Paraiškoje nepatvirtinta galiojimo trukmė (5 ar 10 d.) – nespėjama automatiškai." };
    }
    const validUntil = computeValidityEnd(iss, days);
    if (!invDt) return { ok: false, needsReview: true, validUntil, message: "Sąskaitoje trūksta sąskaitos datos." };
    if (invDt < iss) {
      return { ok: false, needsReview: true, validUntil, message: `Sąskaitos data (${invDt}) ankstesnė už paraiškos išrašymo datą (${iss}).` };
    }
    if (invDt > validUntil) {
      return { ok: false, needsReview: true, validUntil, message: `Sąskaitos data (${invDt}) viršija paraiškos ${days} d. galiojimą (iki ${validUntil}).` };
    }
    if (validDate(paraiska?.dispensed_date) && (paraiska.dispensed_date < iss || paraiska.dispensed_date > validUntil)) {
      return { ok: false, needsReview: true, validUntil, message: `Paraiškos išdavimo data (${paraiska.dispensed_date}) nepatenka į ${days} d. galiojimo intervalą (${iss} – ${validUntil}).` };
    }
    return { ok: true, needsReview: false, validUntil, message: `Galiojimas OK (${iss} – ${validUntil}, ${days} d.).` };
  }

  // Primary packs from an invoice line: uses package count/factor, NEVER raw ml/g vs vnt!
  function invoiceLinePrimaryPacks(line) {
    if (!line || typeof line !== "object") return { packs: null, note: "trūksta duomenų" };
    const invQty = toNum(line.invoice_qty);
    const invUnit = cleanStr(line.invoice_unit).toLowerCase();
    const qty = toNum(line.qty);
    const packSize = toNum(line.pack_size);
    const packUnit = cleanStr(line.pack_unit || line.unit).toLowerCase();
    const pieceRe = /^(vnt\.?|flak\.?|but\.?|butel\.?|pak\.?|dėž\.?|dez\.?|tub\.?|švirkšt\.?|svirkst\.?|pcs\.?|unit)$/i;
    if (Number.isFinite(invQty) && invQty > 0 && pieceRe.test(invUnit)) {
      return { packs: round3(invQty), note: `${round3(invQty)} pirmin. pak. (iš sąskaitos kiekio)` };
    }
    if (Number.isFinite(qty) && qty > 0 && Number.isFinite(packSize) && packSize > 0 && cleanStr(line.unit).toLowerCase() === packUnit) {
      return { packs: round3(qty / packSize), note: `${round3(qty / packSize)} pirmin. pak. (${round3(qty)} ${packUnit} / ${round3(packSize)} ${packUnit})` };
    }
    if (Number.isFinite(qty) && qty > 0 && cleanStr(line.unit).toLowerCase() === "vnt") {
      return { packs: round3(qty), note: `${round3(qty)} vnt.` };
    }
    return { packs: null, note: "neaiškus pirminių pakuočių koeficientas" };
  }

  function lineRequiresParaiska(line, card) {
    const kind = cleanStr(line?.kind || card?.kind || "");
    if (["narkotinis", "psichotropinis", "antibiotikas", "vakcina", "hormoninis", "antiparazitinis (receptinis)", "receptinis"].includes(kind)) return true;
    const cl = typeof root.deriveClassification === "function" ? root.deriveClassification(kind, card) : null;
    if (!cl) return false;
    return cl.prescriptionStatus === "receptinis" || cl.controlFlags?.narkotinis === true || cl.controlFlags?.psichotropinis === true || cl.controlFlags?.tik_vet === true;
  }

  function paraiskaLineAllowedPacks(pl) {
    if (Number.isFinite(Number(pl?.issued_packs)) && Number(pl.issued_packs) >= 0) return round3(Number(pl.issued_packs));
    if (Number.isFinite(Number(pl?.requested_packs)) && Number(pl.requested_packs) > 0) return round3(Number(pl.requested_packs));
    return null;
  }

  function paraiskaLineRemainingPacks(pl) {
    const allowed = paraiskaLineAllowedPacks(pl);
    if (allowed === null) return null;
    const used = Number.isFinite(Number(pl?.matched_packs)) ? Number(pl.matched_packs) : 0;
    return round3(Math.max(0, allowed - used));
  }

  function linesMatch(invLine, pLine, card) {
    const invReg = regBase(invLine?._registry?.row?.code || invLine?.registry_number || card?.regNumber || "");
    const pReg = regBase(pLine?.reg_number || "");
    const regMatched = !!(invReg && pReg && invReg === pReg);
    if (invReg && pReg && invReg !== pReg) return false;
    const invSerial = cleanStr(invLine?.serial).toLowerCase();
    const pSerial = cleanStr(pLine?.serial).toLowerCase();
    if (invSerial && pSerial && invSerial !== pSerial) return false;
    if (regMatched) return true;
    const a = foldName(invLine?.name || ""), b = foldName(pLine?.name || "");
    if (!a || !b) return false;
    return a.split(" ")[0] === b.split(" ")[0] && a.split(" ")[0].length >= 3;
  }

  function matchInvoiceWithParaiskos(invoiceDraft, selectedParaiskos, catalog) {
    const list = Array.isArray(selectedParaiskos) ? selectedParaiskos.filter(Boolean) : [];
    const lines = Array.isArray(invoiceDraft?.lines) ? invoiceDraft.lines : [];
    const cat = catalog && typeof catalog === "object" ? catalog : {};
    const errors = [];
    const warnings = [];
    const matches = [];

    // Virtual remaining tracker so multiple invoice lines can consume from same/multiple paraiškos accurately.
    const remMap = new Map();
    for (const p of list) {
      const w = checkParaiskaDateWindow(p, invoiceDraft?.invoice_date);
      if (!w.ok) errors.push(`Paraiška Nr. ${p.number || "?"}: ${w.message}`);
      if (p.supplier_code && invoiceDraft?.supplier_code && cleanStr(p.supplier_code) !== cleanStr(invoiceDraft.supplier_code)) {
        warnings.push(`Paraiškos Nr. ${p.number} tiekėjo kodas (${p.supplier_code}) nesutampa su sąskaitos tiekėjo kodu (${invoiceDraft.supplier_code}).`);
      }
      if (p.owner && invoiceDraft?.owner && p.owner !== invoiceDraft.owner) {
        warnings.push(`Paraiška Nr. ${p.number} priskirta kitam sandėliui / ūkiui (B1-200 23 p. – patikrink laikytoją).`);
      }
      for (const pl of (p.lines || [])) {
        remMap.set(p.id + "::" + pl.id, paraiskaLineRemainingPacks(pl));
      }
    }

    for (let idx = 0; idx < lines.length; idx++) {
      const L = lines[idx];
      const card = (L._registry?.row?.id ? cat["vmvt:" + L._registry.row.id] : null) || Object.values(cat).find(c => c && foldName(c.name) === foldName(L.name)) || null;
      const needs = lineRequiresParaiska(L, card);
      const packInfo = invoiceLinePrimaryPacks(L);
      const candidates = [];
      for (const p of list) {
        for (const pl of (p.lines || [])) {
          if (linesMatch(L, pl, card)) candidates.push({ p, pl, key: p.id + "::" + pl.id });
        }
      }
      if (!candidates.length) {
        if (needs && list.length > 0) {
          errors.push(`Eil. ${idx + 1} (${L.name || "vaistas"}): receptiniam / kontroliuojamam preparatui pasirinktose paraiškose nerasta atitinkančios eilutės.`);
        } else if (needs && list.length === 0) {
          warnings.push(`Eil. ${idx + 1} (${L.name || "vaistas"}): receptinis / kontroliuojamas preparatas – jei įsigyta pagal VVAIS paraišką, pasirink ją susiejimui.`);
        }
        continue;
      }
      if (packInfo.packs === null) {
        errors.push(`Eil. ${idx + 1} (${L.name || "vaistas"}): nepavyko nustatyti pirminių pakuočių kiekio palyginimui su paraiška (${packInfo.note}).`);
        continue;
      }
      let toCover = packInfo.packs;
      for (const c of candidates) {
        if (toCover <= 1e-6) break;
        const rem = remMap.get(c.key);
        if (rem === null) {
          warnings.push(`Paraiškoje Nr. ${c.p.number} nenurodytas leistinas kiekis (${c.pl.name}) – patikrink ranka.`);
          continue;
        }
        if (rem <= 1e-6) continue;
        // Pack size consistency warning if both known and mismatched
        const invPk = toNum(L.pack_size), pPk = toNum(c.pl.pack_size);
        if (Number.isFinite(invPk) && invPk > 0 && Number.isFinite(pPk) && pPk > 0 && cleanStr(L.pack_unit).toLowerCase() === cleanStr(c.pl.pack_unit).toLowerCase() && Math.abs(invPk - pPk) > 0.01) {
          warnings.push(`Eil. ${idx + 1} (${L.name}): sąskaitos pakuotė (${invPk} ${L.pack_unit}) skiriasi nuo paraiškos (${pPk} ${c.pl.pack_unit}).`);
        }
        const take = round3(Math.min(toCover, rem));
        remMap.set(c.key, round3(rem - take));
        toCover = round3(toCover - take);
        matches.push({
          invoice_line_index: idx,
          invoice_line_name: L.name,
          paraiska_id: c.p.id,
          paraiska_number: c.p.number,
          paraiska_line_id: c.pl.id,
          packs_used: take,
          qty_stock: toNum(L.qty),
          unit_stock: cleanStr(L.unit)
        });
      }
      if (toCover > 1e-6) {
        errors.push(`Eil. ${idx + 1} (${L.name}): sąskaitos kiekis (${packInfo.packs} pirmin. pak.) viršija likusį faktiškai išduotą / norimą kiekį pasirinktose paraiškose (trūksta ${toCover} pak.).`);
      }
      if (cleanStr(L.kind) === "psichotropinis") {
        warnings.push(`Eil. ${idx + 1} (${L.name}): psichotropinis (III sąr.) pagal paraišką turi būti įrašytas į vaistų žurnalą tą pačią dieną (SAM V-854 14 p.).`);
      }
    }

    return { ok: errors.length === 0, errors, warnings, matches };
  }

  function ensureParaiskos(db) {
    if (!db || typeof db !== "object") throw new Error("Nerasta vaistų duomenų bazė.");
    if (!Array.isArray(db.paraiskos)) db.paraiskos = [];
    return db.paraiskos;
  }

  function saveParaiska(db, draftParaiska, opts) {
    const list = ensureParaiskos(db);
    const p = draftParaiska && typeof draftParaiska === "object" ? draftParaiska : {};
    const number = cleanStr(p.number);
    if (!number) throw new Error("Įrašyk paraiškos numerį.");
    const issueDate = validDate(p.issue_date);
    if (!issueDate) throw new Error("Įrašyk teisingą paraiškos išrašymo datą (MMMM-MM-DD).");
    const validityDays = Number(p.validity_days);
    if (!Number.isInteger(validityDays) || validityDays <= 0 || validityDays > 30) {
      throw new Error("Patvirtink paraiškos galiojimo trukmę dienomis (pvz. 5 ar 10 d. pagal dokumentą; nespėjama automatiškai).");
    }
    const lines = Array.isArray(p.lines) ? p.lines.filter(l => l && cleanStr(l.name)) : [];
    if (!lines.length) throw new Error("Paraiškoje turi būti bent viena vaisto eilutė.");
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      const req = toNum(l.requested_packs), iss = l.issued_packs === "" || l.issued_packs === null || l.issued_packs === undefined ? null : toNum(l.issued_packs);
      if (req !== null && (!Number.isFinite(req) || req <= 0)) throw new Error(`Eil. ${i + 1}: norimas pirminių pakuočių skaičius turi būti > 0.`);
      if (iss !== null && (!Number.isFinite(iss) || iss < 0)) throw new Error(`Eil. ${i + 1}: faktiškai išduotas kiekis negali būti neigiamas.`);
      if (iss !== null && Number.isFinite(req) && iss > req + 1e-6) {
        throw new Error(`Eil. ${i + 1} (${l.name}): faktiškai išduotas kiekis (${iss}) negali viršyti norimo (${req}).`);
      }
      if (l.expiry && !validDate(l.expiry)) throw new Error(`Eil. ${i + 1}: neteisinga vaisto tinkamumo data.`);
    }
    const existingIdx = list.findIndex(x => x && x.id === p.id);
    const dup = list.find(x => x && cleanStr(x.number).toLowerCase() === number.toLowerCase() && x.id !== p.id);
    if (dup) throw new Error(`Paraiška Nr. ${number} jau įkelta – dublikatas neleidžiamas.`);

    const nowIso = new Date().toISOString();
    const record = {
      id: existingIdx >= 0 ? list[existingIdx].id : (opts && typeof opts.uidFn === "function" ? opts.uidFn() : makeId()),
      owner: cleanStr(p.owner) || (typeof root.VET_OWNER !== "undefined" ? root.VET_OWNER : "vet"),
      number,
      issue_date: issueDate,
      validity_days: validityDays,
      valid_until: computeValidityEnd(issueDate, validityDays),
      invoice_number: cleanStr(p.invoice_number),
      holder_name: cleanStr(p.holder_name),
      holder_code: cleanStr(p.holder_code),
      doctor_name: cleanStr(p.doctor_name),
      doctor_license: cleanStr(p.doctor_license),
      supplier_name: cleanStr(p.supplier_name),
      supplier_code: cleanStr(p.supplier_code),
      dispensed_date: validDate(p.dispensed_date),
      source_file: cleanStr(p.source_file),
      source_saved: Boolean(p.source_saved),
      lines: lines.map((l, idx) => {
        const prevLine = existingIdx >= 0 ? (list[existingIdx].lines || []).find(x => x.id === l.id) : null;
        const pk = l.pack_size && l.pack_unit ? { pack_size: toNum(l.pack_size), pack_unit: cleanStr(l.pack_unit).toLowerCase() } : parsePackFromText(l.form_and_size || l.name);
        return {
          id: l.id || makeId(),
          line_no: Number(l.line_no) || (idx + 1),
          name: cleanStr(l.name),
          reg_number: cleanStr(l.reg_number).toUpperCase(),
          pack_inner_qty: Number(l.pack_inner_qty) || 1,
          requested_packs: Number.isFinite(toNum(l.requested_packs)) ? round3(toNum(l.requested_packs)) : null,
          issued_packs: l.issued_packs === "" || l.issued_packs === null || l.issued_packs === undefined ? null : round3(toNum(l.issued_packs)),
          form_and_size: cleanStr(l.form_and_size),
          pack_size: pk.pack_size,
          pack_unit: pk.pack_unit,
          serial: cleanStr(l.serial),
          expiry: validDate(l.expiry),
          matched_packs: prevLine ? (Number(prevLine.matched_packs) || 0) : (Number(l.matched_packs) || 0),
          links: prevLine && Array.isArray(prevLine.links) ? prevLine.links : (Array.isArray(l.links) ? l.links : [])
        };
      }),
      created_at: existingIdx >= 0 ? list[existingIdx].created_at : nowIso,
      updated_at: nowIso
    };
    if (existingIdx >= 0) list[existingIdx] = record;
    else list.push(record);
    return record;
  }

  function applyParaiskaInvoiceLinks(db, invoiceRef, matches) {
    const list = ensureParaiskos(db);
    const invKey = cleanStr(invoiceRef?.key || [invoiceRef?.supplier_id || invoiceRef?.supplier || "", invoiceRef?.number || ""].join("|")).toLowerCase();
    const nowIso = new Date().toISOString();
    // Validate first before mutating so operation is atomic
    const planned = [];
    for (const m of (matches || [])) {
      const p = list.find(x => x && x.id === m.paraiska_id);
      if (!p) throw new Error(`Paraiška nerasta (${m.paraiska_number || m.paraiska_id}).`);
      const pl = (p.lines || []).find(x => x && x.id === m.paraiska_line_id);
      if (!pl) throw new Error(`Paraiškos eilutė nerasta (${p.number}).`);
      if (Array.isArray(pl.links) && pl.links.some(lk => lk.invoice_key === invKey && lk.invoice_line_index === m.invoice_line_index)) {
        throw new Error(`Ši sąskaitos eilutė jau susieta su paraiška Nr. ${p.number}.`);
      }
      const rem = paraiskaLineRemainingPacks(pl);
      const usedNow = planned.filter(x => x.pl === pl).reduce((s, x) => s + x.take, 0);
      const take = round3(Number(m.packs_used) || 0);
      if (!(take > 0)) continue;
      if (rem !== null && round3(usedNow + take) > round3(rem) + 1e-6) {
        throw new Error(`Paraiškoje Nr. ${p.number} (${pl.name}) nebeužtenka likusio kiekio (liko ${rem} pak.).`);
      }
      planned.push({ p, pl, m, take });
    }
    for (const item of planned) {
      item.pl.matched_packs = round3((Number(item.pl.matched_packs) || 0) + item.take);
      if (!Array.isArray(item.pl.links)) item.pl.links = [];
      item.pl.links.push({
        invoice_key: invKey,
        invoice_line_index: item.m.invoice_line_index,
        invoice_number: cleanStr(invoiceRef?.number),
        invoice_date: validDate(invoiceRef?.date),
        supplier: cleanStr(invoiceRef?.supplier),
        packs_used: item.take,
        qty_stock: Number.isFinite(Number(item.m.qty_stock)) ? round3(Number(item.m.qty_stock)) : null,
        unit_stock: cleanStr(item.m.unit_stock),
        linked_at: nowIso
      });
      item.p.updated_at = nowIso;
    }
    return planned.length;
  }

  function deleteParaiska(db, paraiskaId) {
    const list = ensureParaiskos(db);
    const idx = list.findIndex(x => x && x.id === paraiskaId);
    if (idx < 0) throw new Error("Paraiška nerasta.");
    const p = list[idx];
    if ((p.lines || []).some(l => (Number(l.matched_packs) || 0) > 0 || (Array.isArray(l.links) && l.links.length > 0))) {
      throw new Error("Negalima ištrinti paraiškos, kuri jau susieta su užpajamuota sąskaita.");
    }
    list.splice(idx, 1);
  }

  /* --- UI (naršyklė) --- */
  let paraiskaDraft = null;
  let paraiskaReaderFrame = null;
  let paraiskaPreviewUrl = null;
  let paraiskaSelectedFile = null;

  function paraiskaFileDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("vet-paraiska-files-v1", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("files", { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function paraiskaFileOperation(mode, action) {
    const db = await paraiskaFileDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction("files", mode);
        const request = action(tx.objectStore("files"));
        let value;
        request.onsuccess = () => { value = request.result; };
        request.onerror = () => reject(request.error);
        tx.oncomplete = () => resolve(value);
        tx.onabort = () => reject(tx.error);
      });
    } finally { db.close(); }
  }
  const paraiskaFileGet = id => paraiskaFileOperation("readonly", store => store.get(id));
  const paraiskaFilePut = entry => paraiskaFileOperation("readwrite", store => store.put(entry));
  const paraiskaFileDelete = id => paraiskaFileOperation("readwrite", store => store.delete(id));
  function downloadParaiskaBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function downloadParaiskaFile(record) {
    const entry = await paraiskaFileGet(record.id);
    if (!entry?.blob) throw new Error("Šio įrašo originalaus failo šiame įrenginyje nėra.");
    downloadParaiskaBlob(entry.blob, entry.name || `${record.issue_date}_${record.number}.pdf`);
  }
  async function downloadParaiskosRange(from, to) {
    if (from && to && from > to) throw new Error("Pradžios data vėlesnė už pabaigos datą.");
    const records = (root.loadM().paraiskos || []).filter(p => p.source_saved && (!from || p.issue_date >= from) && (!to || p.issue_date <= to));
    if (!records.length) throw new Error("Pasirinktame intervale paraiškų su išsaugotais failais nėra.");
    const Zip = root.JSZip || (typeof root.loadJSZip === "function" ? await root.loadJSZip() : null);
    if (!Zip) throw new Error("ZIP kūrimo biblioteka nepasiekiama.");
    const zip = new Zip();
    let count = 0;
    for (const p of records) {
      const entry = await paraiskaFileGet(p.id);
      if (!entry?.blob) continue;
      const extension = /\.([a-z0-9]{2,5})$/i.exec(entry.name || "")?.[1] || "pdf";
      const safeNumber = String(p.number || p.id).replace(/[^a-z0-9_-]/gi, "_");
      zip.file(`${p.issue_date}_${safeNumber}.${extension}`, entry.blob);
      count++;
    }
    if (!count) throw new Error("Pasirinktų paraiškų failų šiame įrenginyje nėra.");
    downloadParaiskaBlob(await zip.generateAsync({ type: "blob" }), `paraiskos_${from || "pradzia"}_${to || "pabaiga"}.zip`);
    return count;
  }

  function showParaiskaSource(file) {
    const wrap = document.getElementById("paraiska-source-preview");
    const frame = document.getElementById("paraiska-source-frame");
    const open = document.getElementById("paraiska-source-open");
    if (!wrap || !frame || !open) return;
    if (paraiskaPreviewUrl) URL.revokeObjectURL(paraiskaPreviewUrl);
    paraiskaPreviewUrl = file ? URL.createObjectURL(file) : null;
    frame.src = paraiskaPreviewUrl || "about:blank";
    open.href = paraiskaPreviewUrl || "#";
    wrap.classList.toggle("hidden", !paraiskaPreviewUrl);
  }

  async function readParaiskaFileLocal(file, onProgress) {
    const isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
    const buf = isPdf ? await file.arrayBuffer() : null;
    if (!paraiskaReaderFrame) {
      paraiskaReaderFrame = document.createElement("iframe");
      paraiskaReaderFrame.src = "invoice-reader.html";
      paraiskaReaderFrame.sandbox = "allow-scripts";
      paraiskaReaderFrame.style.display = "none";
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Skaitytuvas neatsiliepia.")), 15000);
        const onReady = e => {
          if (e.source === paraiskaReaderFrame.contentWindow && e.data?.type === "invoice-reader-ready") {
            clearTimeout(timer); window.removeEventListener("message", onReady); resolve();
          }
        };
        window.addEventListener("message", onReady);
        document.body.appendChild(paraiskaReaderFrame);
      });
    }
    const reqId = "par_" + Date.now();
    return new Promise((resolve, reject) => {
      const onMsg = e => {
        if (e.source !== paraiskaReaderFrame.contentWindow || e.data?.id !== reqId) return;
        if (e.data.type === "invoice-progress" && onProgress) onProgress(e.data.text || "");
        else if (e.data.type === "invoice-result") { window.removeEventListener("message", onMsg); resolve(e.data.text || ""); }
        else if (e.data.type === "invoice-error") { window.removeEventListener("message", onMsg); reject(new Error(e.data.text || "Nepavyko perskaityti failo.")); }
      };
      window.addEventListener("message", onMsg);
      paraiskaReaderFrame.contentWindow.postMessage({ type: "invoice-read", id: reqId, pdf: isPdf, data: isPdf ? buf : file, forceOcr: false }, "*", isPdf ? [buf] : []);
    });
  }

  function renderParaiskaReview() {
    if (typeof document === "undefined") return;
    const wrap = document.getElementById("paraiska-review");
    if (!wrap) return;
    if (!paraiskaDraft) { wrap.classList.add("hidden"); wrap.textContent = ""; return; }
    wrap.classList.remove("hidden");
    wrap.textContent = "";

    const d = paraiskaDraft;
    const h = document.createElement("h3");
    h.textContent = "Paraiškos peržiūra prieš išsaugant (sandėlio likučių NEKEIČIA)";
    h.style.marginTop = "0";
    wrap.appendChild(h);

    if (d._warnings?.length) {
      for (const w of d._warnings) {
        const div = document.createElement("div"); div.className = "msg warn"; div.textContent = w; wrap.appendChild(div);
      }
    }
    if (!d.validity_days) {
      const div = document.createElement("div"); div.className = "msg err";
      div.textContent = "Dėmesio: paraiškos galiojimo trukmė (5 ar 10 d.) turi būti patvirtinta ranka pagal dokumentą.";
      wrap.appendChild(div);
    }

    const kv = document.createElement("div"); kv.className = "kv";
    const addInp = (label, field, type = "text", placeholder = "") => {
      const lab = document.createElement("label");
      const sp = document.createElement("span"); sp.textContent = label;
      const inp = document.createElement("input"); inp.type = type; inp.value = d[field] ?? ""; if (placeholder) inp.placeholder = placeholder;
      inp.oninput = () => { d[field] = type === "number" ? (inp.value === "" ? null : Number(inp.value)) : inp.value; };
      lab.appendChild(sp); lab.appendChild(inp); kv.appendChild(lab);
    };

    // Owner selector
    {
      const lab = document.createElement("label");
      const sp = document.createElement("span"); sp.textContent = "Kam skirta (sandėlis / ūkis, B1-200 23 p.)";
      const sel = document.createElement("select");
      const vetOwn = typeof root.VET_OWNER !== "undefined" ? root.VET_OWNER : "vet";
      const o0 = document.createElement("option"); o0.value = vetOwn; o0.textContent = "Mano (veterinaro) sandėlis"; sel.appendChild(o0);
      const farms = typeof root.loadA === "function" ? Object.values(root.loadA().farms || {}) : [];
      for (const f of farms) {
        const o = document.createElement("option"); o.value = f.id; o.textContent = "Ūkis: " + f.holder + (f.holding ? ` (${f.holding})` : ""); sel.appendChild(o);
      }
      sel.value = d.owner || vetOwn;
      sel.onchange = () => { d.owner = sel.value; };
      lab.appendChild(sp); lab.appendChild(sel); kv.appendChild(lab);
    }

    addInp("Paraiškos Nr. *", "number", "text", "pvz. AB12CD34");
    addInp("Išrašymo data *", "issue_date", "date");
    addInp("Galioja (kalendor. d. pagal dokumentą: 5 ar 10) *", "validity_days", "number", "5 arba 10");
    addInp("Išdavimo data", "dispensed_date", "date");
    addInp("Sąskaitos Nr. (jei nurodyta)", "invoice_number");
    addInp("Gavėjas / ūkio pavadinimas", "holder_name");
    addInp("Gavėjo įm. kodas", "holder_code");
    addInp("Tiekėjas (išdavė)", "supplier_name");
    addInp("Tiekėjo įm. kodas", "supplier_code");
    addInp("Paraišką surašęs gydytojas", "doctor_name");
    addInp("Licencijos Nr.", "doctor_license", "text", "pvz. VP-1234");
    wrap.appendChild(kv);

    // Editable lines table
    const tblWrap = document.createElement("div"); tblWrap.className = "tw"; tblWrap.style.marginTop = "10px";
    const tbl = document.createElement("table");
    const thead = document.createElement("thead"); const hr = document.createElement("tr");
    ["Pavadinimas *", "Reg. Nr.", "Norėta (pak.)", "Išduota (pak.)", "Forma ir dydis", "Serija", "Tinkamumo data", ""].forEach(t => {
      const th = document.createElement("th"); th.textContent = t; hr.appendChild(th);
    });
    thead.appendChild(hr); tbl.appendChild(thead);
    const tbody = document.createElement("tbody");
    d.lines.forEach((L, idx) => {
      const tr = document.createElement("tr");
      const cell = (field, type = "text", w = "") => {
        const td = document.createElement("td");
        const i = document.createElement("input"); i.type = type; if (type === "number") i.step = "0.01";
        i.value = L[field] ?? ""; if (w) i.style.width = w;
        i.oninput = () => {
          L[field] = i.value;
          if (field === "form_and_size") {
            const pk = parsePackFromText(i.value); L.pack_size = pk.pack_size; L.pack_unit = pk.pack_unit;
          }
        };
        td.appendChild(i); tr.appendChild(td);
      };
      cell("name", "text", "190px");
      cell("reg_number", "text", "130px");
      cell("requested_packs", "number", "75px");
      cell("issued_packs", "number", "75px");
      cell("form_and_size", "text", "120px");
      cell("serial", "text", "90px");
      cell("expiry", "date", "130px");
      const tdDel = document.createElement("td");
      const del = document.createElement("button"); del.type = "button"; del.className = "sec"; del.textContent = "×";
      del.onclick = () => { d.lines.splice(idx, 1); renderParaiskaReview(); };
      tdDel.appendChild(del); tr.appendChild(tdDel);
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody); tblWrap.appendChild(tbl); wrap.appendChild(tblWrap);

    const row = document.createElement("div"); row.className = "row"; row.style.marginTop = "10px";
    const addLineBtn = document.createElement("button"); addLineBtn.type = "button"; addLineBtn.className = "sec"; addLineBtn.textContent = "+ Pridėti vaisto eilutę";
    addLineBtn.onclick = () => { d.lines.push({ id: makeId(), line_no: d.lines.length + 1, name: "", reg_number: "", requested_packs: "", issued_packs: "", form_and_size: "", pack_size: "", pack_unit: "", serial: "", expiry: "", matched_packs: 0, links: [] }); renderParaiskaReview(); };
    const saveBtn = document.createElement("button"); saveBtn.type = "button"; saveBtn.textContent = "Išsaugoti paraišką (be užpajamavimo)";
    const msgEl = document.createElement("div");
    saveBtn.onclick = async () => {
      msgEl.textContent = "";
      const live = root.loadM();
      let storedFileId = null;
      try {
        const file = paraiskaSelectedFile;
        const record = saveParaiska(live, { ...d, source_saved: Boolean(file) });
        if (file) {
          await paraiskaFilePut({ id: record.id, name: file.name, blob: file, saved_at: new Date().toISOString() });
          storedFileId = record.id;
        }
        root.persist(root.STORE_M, live);
        paraiskaDraft = null;
        paraiskaSelectedFile = null;
        showParaiskaSource(null);
        renderParaiskaReview();
        renderParaiskos();
        const pm = document.getElementById("paraiska-msg");
        if (pm) { pm.textContent = `Paraiška Nr. ${d.number} išsaugota. Dabar ją galima susieti su sąskaita.`; }
      } catch (e) {
        if (storedFileId) await paraiskaFileDelete(storedFileId).catch(() => {});
        msgEl.className = "msg err"; msgEl.textContent = e.message || "Nepavyko išsaugoti paraiškos.";
      }
    };
    const cancelBtn = document.createElement("button"); cancelBtn.type = "button"; cancelBtn.className = "sec"; cancelBtn.textContent = "Atšaukti";
    cancelBtn.onclick = () => { paraiskaDraft = null; paraiskaSelectedFile = null; showParaiskaSource(null); renderParaiskaReview(); };
    row.appendChild(addLineBtn); row.appendChild(saveBtn); row.appendChild(cancelBtn);
    wrap.appendChild(row);
    wrap.appendChild(msgEl);
  }

  function renderParaiskos() {
    if (typeof document === "undefined" || typeof root.loadM !== "function") return;
    const tbl = document.getElementById("paraiska-table");
    const emptyEl = document.getElementById("paraiska-empty");
    const cntEl = document.getElementById("paraiska-count");
    if (!tbl) return;
    const db = root.loadM();
    const ownerFilter = document.getElementById("paraiska-owner")?.value || "";
    const list = (db.paraiskos || []).filter(p => p && (!ownerFilter || (p.owner || root.VET_OWNER) === ownerFilter))
      .sort((a, b) => String(b.issue_date || "").localeCompare(String(a.issue_date || "")));

    if (cntEl) cntEl.textContent = list.length ? `(${list.length})` : "";
    if (emptyEl) emptyEl.classList.toggle("hidden", list.length > 0);
    tbl.classList.toggle("hidden", list.length === 0);
    tbl.textContent = "";

    const thead = document.createElement("thead"); const hr = document.createElement("tr");
    ["Nr.", "Išrašymo data", "Galioja", "Tiekėjas / Išdavė", "Vaistai (susieta / išduota / norėta pak.)", "Susietos sąskaitos", ""].forEach(h => {
      const th = document.createElement("th"); th.textContent = h; hr.appendChild(th);
    });
    thead.appendChild(hr); tbl.appendChild(thead);
    const tbody = document.createElement("tbody");

    for (const p of list) {
      const tr = document.createElement("tr");
      const td = txt => { const c = document.createElement("td"); c.textContent = txt; tr.appendChild(c); return c; };
      td(p.number || "–");
      td(p.issue_date || "–");
      td(`${p.validity_days || "?"} d. (iki ${p.valid_until || "–"})`);
      td([p.supplier_name, p.dispensed_date ? `išduota ${p.dispensed_date}` : ""].filter(Boolean).join(" • ") || "–");
      const linesTd = document.createElement("td");
      for (const l of (p.lines || [])) {
        const div = document.createElement("div");
        const allowed = paraiskaLineAllowedPacks(l);
        const rem = paraiskaLineRemainingPacks(l);
        div.textContent = `${l.name}${l.reg_number ? ` [${l.reg_number}]` : ""}${l.form_and_size ? ` (${l.form_and_size})` : ""}: susieta ${l.matched_packs || 0} / išduota ${l.issued_packs ?? "–"} / norėta ${l.requested_packs ?? "–"} pak.${rem !== null ? ` (liko ${rem})` : ""}`;
        div.style.fontSize = ".84rem";
        linesTd.appendChild(div);
      }
      tr.appendChild(linesTd);

      const invNums = [...new Set((p.lines || []).flatMap(l => (l.links || []).map(lk => lk.invoice_number).filter(Boolean)))];
      td(invNums.length ? invNums.join(", ") : (p.invoice_number ? `Paraiškoje nurodyta: ${p.invoice_number} (dar nesusieta)` : "Dar nesusieta"));

      const actTd = document.createElement("td");
      if (p.source_saved) {
        const download = document.createElement("button"); download.type = "button"; download.className = "sec"; download.textContent = "Atsisiųsti originalą";
        download.onclick = async () => { try { await downloadParaiskaFile(p); } catch (e) { alert(e.message || "Nepavyko atsisiųsti failo."); } };
        actTd.appendChild(download);
      }
      const hasLinks = (p.lines || []).some(l => (Number(l.matched_packs) || 0) > 0);
      if (!hasLinks) {
        const del = document.createElement("button"); del.type = "button"; del.className = "sec"; del.textContent = "Šalinti";
        del.onclick = async () => {
          if (!confirm(`Pašalinti paraišką Nr. ${p.number}?`)) return;
          const live = root.loadM();
          try { deleteParaiska(live, p.id); root.persist(root.STORE_M, live); if (p.source_saved) await paraiskaFileDelete(p.id); renderParaiskos(); }
          catch (e) { alert(e.message || "Nepavyko pašalinti."); }
        };
        actTd.appendChild(del);
      } else {
        actTd.textContent = "Susieta";
      }
      tr.appendChild(actTd);
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
  }

  function wireParaiskosUI() {
    if (typeof document === "undefined") return;
    const exportBtn = document.getElementById("paraiska-export-range");
    if (exportBtn) exportBtn.onclick = async () => {
      const st = document.getElementById("paraiska-msg");
      try {
        const n = await downloadParaiskosRange(document.getElementById("paraiska-export-from")?.value || "", document.getElementById("paraiska-export-to")?.value || "");
        if (st) st.textContent = `Paruoštas ${n} paraiškų failų ZIP archyvas.`;
      } catch (e) { if (st) st.textContent = e.message || "Nepavyko paruošti ZIP archyvo."; }
    };
    const ownerSel = document.getElementById("paraiska-owner");
    if (ownerSel) ownerSel.onchange = renderParaiskos;

    const fileInp = document.getElementById("paraiska-file");
    if (fileInp) {
      fileInp.onchange = async e => {
        const f = e.target.files?.[0];
        if (!f) return;
        paraiskaSelectedFile = f;
        showParaiskaSource(f);
        const st = document.getElementById("paraiska-msg");
        if (st) st.textContent = "Skaitoma paraiška vietiniu naršyklės OCR (be DI)…";
        try {
          const text = await readParaiskaFileLocal(f, t => { if (st) st.textContent = t; });
          const txtArea = document.getElementById("paraiska-raw-text");
          if (txtArea) txtArea.value = text;
          const parsed = parseParaiskaText(text);
          paraiskaDraft = {
            ...parsed.data,
            owner: document.getElementById("active-farm")?.value || root.VET_OWNER || "vet",
            source_file: f.name,
            _warnings: parsed.warnings
          };
          if (st) st.textContent = `Paraiška nuskaityta (${parsed.data.lines.length} eil.). Patikrink laukus ir patvirtink.`;
          renderParaiskaReview();
        } catch (err) {
          if (st) st.textContent = "Nepavyko nuskaityti: " + (err.message || "klaida") + ". Gali įklijuoti tekstą arba įvesti ranka.";
        }
      };
    }
    const parseTextBtn = document.getElementById("paraiska-parse-text");
    if (parseTextBtn) {
      parseTextBtn.onclick = () => {
        const raw = document.getElementById("paraiska-raw-text")?.value || "";
        const parsed = parseParaiskaText(raw);
        paraiskaDraft = {
          ...parsed.data,
          owner: document.getElementById("active-farm")?.value || root.VET_OWNER || "vet",
          source_file: "įklijuotas tekstas",
          _warnings: parsed.warnings
        };
        renderParaiskaReview();
      };
    }
    const manualBtn = document.getElementById("paraiska-new-manual");
    if (manualBtn) {
      manualBtn.onclick = () => {
        paraiskaSelectedFile = null;
        showParaiskaSource(null);
        paraiskaDraft = {
          owner: document.getElementById("active-farm")?.value || root.VET_OWNER || "vet",
          number: "",
          issue_date: typeof root.todayStr === "function" ? root.todayStr() : new Date().toISOString().slice(0, 10),
          validity_days: null,
          invoice_number: "",
          holder_name: "",
          holder_code: "",
          doctor_name: typeof root.VETSTORE !== "undefined" ? (localStorage.getItem(root.VETSTORE) || "") : "",
          doctor_license: "",
          supplier_name: "",
          supplier_code: "",
          dispensed_date: "",
          source_file: "rankinis įvedimas",
          lines: [{ id: makeId(), line_no: 1, name: "", reg_number: "", requested_packs: "", issued_packs: "", form_and_size: "", pack_size: "", pack_unit: "", serial: "", expiry: "", matched_packs: 0, links: [] }],
          _warnings: []
        };
        renderParaiskaReview();
      };
    }
    renderParaiskos();
  }

  root.vetParaiskos = {
    decodeVvaisShiftedLine,
    parseParaiskaText,
    computeValidityEnd,
    checkParaiskaDateWindow,
    invoiceLinePrimaryPacks,
    lineRequiresParaiska,
    paraiskaLineAllowedPacks,
    paraiskaLineRemainingPacks,
    matchInvoiceWithParaiskos,
    saveParaiska,
    applyParaiskaInvoiceLinks,
    deleteParaiska,
    renderParaiskos
  };
  root.renderParaiskos = renderParaiskos;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wireParaiskosUI);
    else wireParaiskosUI();
  }
})(typeof window !== "undefined" ? window : globalThis);
