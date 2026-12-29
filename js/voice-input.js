"use strict";
/* =====================================================================
   BALSO ĮVEDIMO MODULIS (ATSKIRAS, IŠJUNGIAMAS, VEIKIA IR BE INTERNETO)
   - Kol išjungtas (nustatymuose): nerodo jokių balso elementų, nejungia
     mikrofono ir neapkrauna naršyklės.
   - Įjungtas palaiko 4 variklius: auto | gemini | claude | offline.
   - Vietinis (offline) skaidytojas veikia 100 % be interneto ir be raktų.
   - Niekada pats neišsaugo ir nenurašo vaistų – tik užpildo formą peržiūrai.
   ===================================================================== */
(function initVoiceInput(root) {
  const KEY_ENABLED = "vet_voice_enabled_v1";
  const KEY_ENGINE = "vet_voice_engine_v1";
  const VALID_ENGINES = ["auto", "gemini", "claude", "offline"];

  function foldLt(s) {
    return String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s.,/-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isVoiceEnabled() {
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem(KEY_ENABLED) === "1";
    } catch { return false; }
  }

  function setVoiceEnabled(val) {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(KEY_ENABLED, val ? "1" : "0");
    } catch {}
    return Boolean(val);
  }

  function getVoiceEngine() {
    try {
      const v = typeof localStorage !== "undefined" ? localStorage.getItem(KEY_ENGINE) : "";
      return VALID_ENGINES.includes(v) ? v : "auto";
    } catch { return "auto"; }
  }

  function setVoiceEngine(engine) {
    const clean = VALID_ENGINES.includes(engine) ? engine : "auto";
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(KEY_ENGINE, clean);
    } catch {}
    return clean;
  }

  const BUILTIN_DIAGNOSES = [
    { all: ["subklinikin", "mastit"], name: "Subklinikinis mastitas" },
    { all: ["puling", "mastit"], name: "Ūminis pūlingas / fibrininis mastitas" },
    { all: ["katarin", "mastit"], name: "Ūminis katarinis mastitas" },
    { all: ["letin", "mastit"], name: "Lėtinis mastitas" },
    { any: ["mastit"], name: "Klinikinis mastitas" },
    { any: ["uztrukin"], name: "Selektyvus užtrūkinimas (be antibiotikų)" },
    { any: ["nuoval", "placent"], name: "Nuovalų susilaikymas" },
    { any: ["endometrit"], name: "Lėtinis endometritas" },
    { any: ["metrit"], name: "Ūminis metritas" },
    { any: ["piometr"], name: "Piometra" },
    { any: ["parez", "hipokalcem"], name: "Parezė po veršiavimosi (Hipokalcemija)" },
    { any: ["ketoz"], name: "Ketozė" },
    { any: ["bronchopneum", "pneumon", "plauci"], name: "Bronchopneumonija" },
    { any: ["dispeps", "diarej", "viduriav"], name: "Ūminė dispepsija / diarėja" },
    { any: ["omfalit", "bamb"], name: "Omfalitas (bambos uždegimas)" },
    { any: ["mortellar", "dermatit"], name: "Tarpupirščio dermatitas (Mortellaro)" },
    { any: ["flegmon", "panarici"], name: "Tarpupirščio flegmona (Panaricium)" },
    { any: ["pado op", "nag"], name: "Nagos pado opa" },
    { any: ["laminit"], name: "Laminitas" },
    { any: ["timpanij", "isput"], name: "Didžiojo prieskrandžio timpanija" },
    { any: ["acidoz"], name: "Didžiojo prieskrandžio acidozė" },
    { any: ["atonij"], name: "Didžiojo prieskrandžio atonija" },
    { any: ["dislokac", "sliuz"], name: "Šliužo dislokacija" },
    { any: ["vakcin"], name: "Vakcinacija" },
    { any: ["dehelmint", "kirmin"], name: "Dehelmintizacija" },
    { any: ["dezinsek", "ektoparaz"], name: "Dezinsekcija / apsauga nuo ektoparazitų" },
    { all: ["ragu", "salin"], name: "Ragų užuomazgų šalinimas" },
    { any: ["kastrac"], name: "Kastracija" }
  ];

  const ROUTE_PATTERNS = [
    { re: /\b(?:i\s+tesmen|intramam|tesmeni)/i, route: "į tešmenį" },
    { re: /\b(?:i\s+raumen|raumenis|\bim\b)/i, route: "į raumenis" },
    { re: /\b(?:po\s+oda|pood|\bsc\b)/i, route: "po oda" },
    { re: /\b(?:i\s+vena|vena|\biv\b)/i, route: "į veną" },
    { re: /\b(?:per\s+burn|gird|oral|\bpo\b)/i, route: "per burną" },
    { re: /\b(?:i\s+gimda|gimda|intrauter)/i, route: "į gimdą" },
    { re: /\b(?:isorisk|ant\s+od|pursk|pour)/i, route: "išoriškai" }
  ];

  function extractUdderQuarters(folded) {
    if (/\bvisi\s*(?:4|keturi)\b/.test(folded)) return ["KP", "DP", "KU", "DU"];
    const found = new Set();
    if (/\bkp\b|kair\w*\s+priek\w*/.test(folded)) found.add("KP");
    if (/\bdp\b|desin\w*\s+priek\w*/.test(folded)) found.add("DP");
    if (/\bku\b|kair\w*\s+(?:uzpak|galin)\w*/.test(folded)) found.add("KU");
    if (/\bdu\b|desin\w*\s+(?:uzpak|galin)\w*/.test(folded)) found.add("DU");
    return ["KP", "DP", "KU", "DU"].filter(q => found.has(q));
  }

  function extractTemperature(text) {
    const m = String(text || "").match(/(?:temp\w*|t\b)?\s*[:=]?\s*(3[5-9]|4[0-3])[.,](\d)\b/i);
    if (!m) return null;
    const val = Number(`${m[1]}.${m[2]}`);
    return Number.isFinite(val) && val >= 35 && val <= 43.5 ? val : null;
  }

  function matchAnimal(text, animals) {
    const list = Array.isArray(animals) ? animals : [];
    const raw = String(text || "");
    const ltMatch = raw.match(/\bLT\s*\d{6,14}\b/i);
    if (ltMatch) {
      const clean = ltMatch[0].replace(/\s+/g, "").toUpperCase();
      const exact = list.find(a => a && String(a.number || "").toUpperCase() === clean);
      return exact ? exact.number : clean;
    }
    const digitMatches = [...raw.matchAll(/(?:karv\w*|vers\w*|telyc\w*|bul\w*|gyvul\w*|nr\.?)?\s*#?\b(\d{3,12})\b/gi)];
    for (const m of digitMatches) {
      const digits = m[1];
      // Skip likely years (2024..2030)
      if (/^20\d{2}$/.test(digits)) continue;
      const exact = list.find(a => a && String(a.number || "").replace(/\D/g, "") === digits);
      if (exact) return exact.number;
      const suffix = list.filter(a => a && String(a.number || "").replace(/\D/g, "").endsWith(digits));
      if (suffix.length === 1) return suffix[0].number;
      if (suffix.length > 1) return suffix[0].number;
    }
    // Fallback: explicit animal keyword + number even if not in list
    const explicit = raw.match(/(?:karv\w*|vers\w*|telyc\w*|bul\w*|gyvul\w*|nr\.?)\s*#?(\d{2,12})\b/i);
    return explicit ? explicit[1] : "";
  }

  function matchDiagnosis(folded, extraDiagnoses) {
    if (Array.isArray(extraDiagnoses)) {
      for (const d of extraDiagnoses) {
        const label = typeof d === "string" ? d : (d?.name || d?.label || "");
        const f = foldLt(label);
        if (f && f.length >= 5 && folded.includes(f)) return label;
      }
    }
    for (const item of BUILTIN_DIAGNOSES) {
      if (item.all && item.all.every(stem => folded.includes(stem))) return item.name;
      if (item.any && item.any.some(stem => folded.includes(stem))) return item.name;
    }
    return "";
  }

  function matchRoute(folded) {
    for (const r of ROUTE_PATTERNS) {
      if (r.re.test(folded)) return r.route;
    }
    return "";
  }

  function matchMedicineAndDose(text, folded, batches) {
    const list = Array.isArray(batches) ? batches : [];
    let bestBatch = null;
    let bestScore = 0;
    for (const b of list) {
      if (!b || !b.name) continue;
      const nameFold = foldLt(b.name);
      const tokens = nameFold.split(/\s+/).filter(w => w.length >= 4 && !/^(ml|mg|g|kg|vnt|susp|inj|tirp|tepal|svirkst)/.test(w));
      if (!tokens.length) continue;
      let score = 0;
      for (const tok of tokens) {
        const stem = tok.slice(0, Math.min(tok.length, 6));
        if (folded.includes(tok)) score += 3;
        else if (stem.length >= 4 && folded.includes(stem)) score += 2;
      }
      if (score > bestScore) {
        bestScore = score;
        bestBatch = b;
      }
    }

    let qty = null;
    let unit = bestBatch?.unit || "";
    const qtyMatch = String(text || "").match(/(\d+(?:[.,]\d+)?)\s*(ml|l|g|mg|vnt\.?|svirkst\w*|švirkšt\w*|tab\w*|bolius\w*)/i);
    if (qtyMatch) {
      qty = Number(qtyMatch[1].replace(",", "."));
      const rawU = qtyMatch[2].toLowerCase();
      if (/svirkst|švirkšt|vnt|tab|bolius/.test(rawU)) unit = "vnt.";
      else unit = rawU;
    }

    let courseDays = null;
    let courseMode = "days";
    const daysMatch = folded.match(/(\d+)\s*(?:d\.|dien\w*|par\w*)/i);
    const timesMatch = folded.match(/(\d+)\s*(?:kart\w*|doz\w*)/i);
    if (timesMatch) {
      courseDays = Number(timesMatch[1]);
      courseMode = "doses";
    } else if (daysMatch) {
      courseDays = Number(daysMatch[1]);
      courseMode = "days";
    }

    let intervalHours = null;
    const ivMatch = folded.match(/kas\s*(\d+)\s*(?:val\w*|h\b)/i);
    if (ivMatch) intervalHours = Number(ivMatch[1]);
    else if (/2\s*kart\w*\s*(?:per|i)\s*dien/.test(folded)) intervalHours = 12;
    else if (/1\s*kart\w*\s*(?:per|i)\s*dien/.test(folded)) intervalHours = 24;

    const route = matchRoute(folded);
    if (!bestBatch && !(qty > 0)) return [];
    const totalQty = (qty > 0 && courseMode === "doses" && courseDays > 1)
      ? Math.round(qty * courseDays * 1000) / 1000
      : (qty > 0 && courseMode === "days" && courseDays > 1 && intervalHours > 0)
        ? Math.round(qty * Math.max(1, Math.ceil((courseDays * 24) / intervalHours - 1e-9)) * 1000) / 1000
        : qty;

    return [{
      batchId: bestBatch ? bestBatch.id : "",
      name: bestBatch ? bestBatch.name : "",
      qty: totalQty || qty || null,
      dosePerTime: qty || null,
      unit: bestBatch ? (bestBatch.unit || unit) : unit,
      route,
      courseDays,
      courseMode,
      intervalHours
    }];
  }

  function parseTreatmentVoiceOffline(text, context) {
    const raw = String(text || "").trim();
    const folded = foldLt(raw);
    const ctx = context && typeof context === "object" ? context : {};
    const animal_num = matchAnimal(raw, ctx.animals);
    const diag = matchDiagnosis(folded, ctx.diagnoses);
    const udder_quarters = extractUdderQuarters(folded);
    const temperature = extractTemperature(raw);
    const meds = matchMedicineAndDose(raw, folded, ctx.batches);
    return {
      source: "offline",
      transcript: raw,
      animal_num,
      diag,
      udder_quarters,
      temperature,
      meds
    };
  }

  function buildVoiceAiPrompt(transcript, context) {
    const ctx = context && typeof context === "object" ? context : {};
    const animalsSample = (Array.isArray(ctx.animals) ? ctx.animals : []).slice(0, 120).map(a => a.number).filter(Boolean);
    const batchesSample = (Array.isArray(ctx.batches) ? ctx.batches : []).slice(0, 80).map(b => `${b.id}|${b.name}|${b.unit || ""}`);
    return [
      "Iš veterinarijos gydytojo diktuoto lietuviško įrašo ištrauk gydymo formos laukus. NEIŠGALVOK duomenų, kurių nėra įraše.",
      animalsSample.length ? `Aktyvaus ūkio gyvulių Nr. sąrašas: ${animalsSample.join(", ")}` : "",
      batchesSample.length ? `Galimos vaistų partijos (id|pavadinimas|vnt): ${batchesSample.join("; ")}` : "",
      transcript ? `Tekstas: "${transcript}"` : "Išklausyk prisegtą lietuvišką garso įrašą ir ištrauk duomenis.",
      'Grąžink tik JSON be jokio papildomo teksto: {"transcript":"tikslus lietuviškas tekstas","animal_num":"","diag":"","udder_quarters":[],"temperature":null,"notes":"","meds":[{"batchId":"","name":"","qty":null,"dosePerTime":null,"route":"","courseDays":null,"courseMode":"days|doses","intervalHours":null}]}',
      'udder_quarters galimos reikšmės: "KP" (kairys priekinis), "DP" (dešinys priekinis), "KU" (kairys užpakalinis), "DU" (dešinys užpakalinis).',
      'route galimos reikšmės: "į tešmenį", "į raumenis", "po oda", "į veną", "per burną", "į gimdą", "išoriškai".'
    ].filter(Boolean).join("\n");
  }

  const api = {
    KEY_ENABLED,
    KEY_ENGINE,
    VALID_ENGINES,
    isVoiceEnabled,
    setVoiceEnabled,
    getVoiceEngine,
    setVoiceEngine,
    parseTreatmentVoiceOffline,
    buildVoiceAiPrompt
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.vetVoiceInput = api;
  if (!root.document) return;

  const $ = id => document.getElementById(id);
  let activeRecorder = null;
  let activeStream = null;
  let activeRecognition = null;
  let keepDictating = false;
  let dictationBaseText = "";
  let recordedChunks = [];

  function setStatus(kind, text) {
    const box = $("t-voice-status");
    if (!box) return;
    if (typeof root.msg === "function") {
      box.textContent = "";
      if (text) root.msg(box, kind, text);
    } else {
      box.textContent = text || "";
    }
  }

  function releaseAudioResources() {
    keepDictating = false;
    try {
      if (activeRecorder && activeRecorder.state !== "inactive") activeRecorder.stop();
    } catch {}
    activeRecorder = null;
    try {
      if (activeStream) activeStream.getTracks().forEach(t => t.stop());
    } catch {}
    activeStream = null;
    const rec = activeRecognition;
    activeRecognition = null;
    try {
      if (rec) rec.stop();
    } catch {}
    recordedChunks = [];
    const btn = $("t-voice-rec-btn");
    if (btn) {
      btn.textContent = "🎤 Diktuoti garsu";
      btn.dataset.recording = "0";
    }
  }

  function collectContext() {
    const farmId = $("t-farm")?.value || "";
    const aDb = typeof root.loadA === "function" ? root.loadA() : { animals: {} };
    const animals = Object.values(aDb.animals || {}).filter(a => a && (!farmId || a.farm_id === farmId));
    const batches = typeof root.availableBatchesForFarm === "function" ? root.availableBatchesForFarm(farmId) : [];
    return { animals, batches };
  }

  async function parseWithEngine(text, audioBlob) {
    const engine = getVoiceEngine();
    const ctx = collectContext();
    const online = typeof navigator === "undefined" ? true : navigator.onLine !== false;
    const hasGemini = Boolean(localStorage.getItem("vet_gemini_key_v1") && typeof root.callGemini === "function");
    const hasClaude = Boolean(localStorage.getItem("vet_api_key") && typeof root.callClaude === "function");

    const wantGemini = online && hasGemini && (engine === "gemini" || (engine === "auto" && (audioBlob || hasGemini)));
    const wantClaude = online && hasClaude && !audioBlob && (engine === "claude" || (engine === "auto" && !hasGemini));

    if (wantGemini) {
      const prompt = buildVoiceAiPrompt(text || "", ctx);
      const parts = [];
      if (audioBlob) {
        const buf = await audioBlob.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = "";
        for (let off = 0; off < bytes.length; off += 8192) bin += String.fromCharCode(...bytes.subarray(off, off + 8192));
        const cleanMime = String(audioBlob.type || "audio/webm").split(";")[0].trim() || "audio/webm";
        parts.push({ inline_data: { mime_type: cleanMime, data: btoa(bin) } });
      }
      parts.push({ text: prompt });
      const reply = await root.callGemini(parts, 2048);
      const parsed = JSON.parse(reply.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
      return { ...parsed, source: "gemini", transcript: parsed.transcript || text || "" };
    }

    if (wantClaude && text) {
      const prompt = buildVoiceAiPrompt(text, ctx);
      const reply = await root.callClaude([{ type: "text", text: prompt }], 2048);
      const parsed = JSON.parse(reply.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
      return { ...parsed, source: "claude", transcript: parsed.transcript || text };
    }

    if (!text) {
      throw new Error("Be interneto (arba be Gemini rakto) garso failo siųsti negalima — naudok telefono klaviatūros mikrofoną teksto laukelyje ir spausk „Išskaidyti į formą“.");
    }
    return parseTreatmentVoiceOffline(text, ctx);
  }

  async function runParseAndFill(text, audioBlob) {
    setStatus("ok", audioBlob ? "⏳ Atpažįstamas garsas ir pildoma forma…" : "⏳ Skaidomas tekstas ir pildoma forma…");
    try {
      let parsed;
      try {
        parsed = await parseWithEngine(text, audioBlob);
      } catch (aiErr) {
        if (text) {
          parsed = parseTreatmentVoiceOffline(text, collectContext());
          parsed.fallbackNote = "DI nepasiekiamas – pritaikytas vietinis (offline) skaidymas.";
        } else {
          throw aiErr;
        }
      }
      if ($("t-voice-text") && parsed.transcript) $("t-voice-text").value = parsed.transcript;
      if (typeof root.vetTreatmentVoiceApply === "function") {
        const summary = root.vetTreatmentVoiceApply(parsed, parsed.transcript || text || "");
        const engLabel = { gemini: "Gemini DI", claude: "Claude DI", offline: "Vietinis (offline)" }[parsed.source] || parsed.source;
        setStatus("ok", `${engLabel}: ${summary}${parsed.fallbackNote ? " (" + parsed.fallbackNote + ")" : ""} Patikrink laukus prieš išsaugodamas.`);
      }
    } catch (e) {
      setStatus("err", e?.message || "Nepavyko atpažinti balso įrašo.");
    }
  }

  function startBrowserDictation(targetInput, autoParseAfter) {
    const SR = root.SpeechRecognition || root.webkitSpeechRecognition;
    if (!SR) {
      setStatus("warn", "Ši naršyklė nepalaiko tiesioginio diktavimo – naudok telefono klaviatūros mikrofoną teksto laukelyje.");
      return false;
    }
    releaseAudioResources();
    const rec = new SR();
    rec.lang = "lt-LT";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    activeRecognition = rec;
    keepDictating = true;
    dictationBaseText = targetInput ? targetInput.value.trim() : "";
    const btn = $("t-voice-rec-btn");
    if (btn && autoParseAfter) {
      btn.textContent = "⏹ Sustabdyti ir užpildyti";
      btn.dataset.recording = "1";
    }
    setStatus("ok", "🎙️ Klausomasi nepertraukiamai (lt-LT)… Kalbėk ramiai, o baigęs paspausk „⏹ Sustabdyti ir užpildyti“.");
    rec.onresult = ev => {
      let finals = "";
      let interims = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const chunk = ev.results[i]?.[0]?.transcript || "";
        if (ev.results[i].isFinal) finals += (finals ? " " : "") + chunk.trim();
        else interims += (interims ? " " : "") + chunk.trim();
      }
      if (finals) {
        dictationBaseText = dictationBaseText ? `${dictationBaseText} ${finals}`.trim() : finals;
      }
      if (targetInput) {
        targetInput.value = interims
          ? (dictationBaseText ? `${dictationBaseText} ${interims}` : interims)
          : dictationBaseText;
        targetInput.dispatchEvent(new Event("input"));
      }
    };
    rec.onerror = ev => {
      if (ev.error === "no-speech" && keepDictating) return; // pauzės metu neatsijungiame
      if (ev.error === "aborted" && !keepDictating) return;
      setStatus("warn", `Diktavimas sustojo (${ev.error || "klaida"}). Gali tęsti per klaviatūros mikrofoną.`);
      releaseAudioResources();
    };
    rec.onend = () => {
      if (keepDictating && activeRecognition === rec) {
        setTimeout(() => {
          if (keepDictating && activeRecognition === rec) {
            try { rec.start(); } catch { releaseAudioResources(); }
          }
        }, 150);
        return;
      }
      releaseAudioResources();
    };
    try {
      rec.start();
    } catch (e) {
      releaseAudioResources();
      setStatus("warn", "Nepavyko paleisti diktavimo (mikrofonas gali būti užimtas kitos programos). Naudok klaviatūros mikrofoną teksto laukelyje.");
      return false;
    }
    return true;
  }

  async function toggleAudioRecording() {
    const btn = $("t-voice-rec-btn");
    if (!btn) return;
    if (btn.dataset.recording === "1") {
      if (activeRecorder && activeRecorder.state === "recording") {
        activeRecorder.stop();
      } else if (activeRecognition) {
        const finalTxt = String($("t-voice-text")?.value || "").trim();
        releaseAudioResources();
        if (finalTxt) runParseAndFill(finalTxt, null);
      } else {
        releaseAudioResources();
      }
      return;
    }
    const engine = getVoiceEngine();
    const online = typeof navigator === "undefined" ? true : navigator.onLine !== false;
    const hasGemini = Boolean(localStorage.getItem("vet_gemini_key_v1") && typeof root.callGemini === "function");
    const useAudioToGemini = online && hasGemini && (engine === "auto" || engine === "gemini") && typeof root.MediaRecorder === "function" && navigator.mediaDevices?.getUserMedia;

    if (!useAudioToGemini) {
      startBrowserDictation($("t-voice-text"), true);
      return;
    }
    try {
      activeStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      recordedChunks = [];
      const mimeType = root.MediaRecorder.isTypeSupported?.("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : (root.MediaRecorder.isTypeSupported?.("audio/webm") ? "audio/webm" : "");
      activeRecorder = mimeType ? new root.MediaRecorder(activeStream, { mimeType }) : new root.MediaRecorder(activeStream);
      activeRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) recordedChunks.push(e.data); };
      activeRecorder.onstop = () => {
        const blob = new Blob(recordedChunks, { type: activeRecorder?.mimeType || "audio/webm" });
        releaseAudioResources();
        if (blob.size > 0) runParseAndFill("", blob);
        else setStatus("warn", "Garso įrašas tuščias – patikrink, ar mikrofonas neužimtas kitos programos, arba naudok klaviatūros mikrofoną teksto laukelyje.");
      };
      activeRecorder.start();
      btn.textContent = "⏹ Sustabdyti ir užpildyti";
      btn.dataset.recording = "1";
      setStatus("ok", "🎙️ Įrašoma (triukšmo slopinimas įjungtas)… Pasakyk gydymą ir paspausk „Sustabdyti“.");
    } catch (e) {
      releaseAudioResources();
      setStatus("warn", "Nepavyko pasiekti mikrofono – naudok telefono klaviatūros mikrofoną teksto laukelyje.");
    }
  }

  function syncVoiceVisibility() {
    const enabled = isVoiceEnabled();
    const engine = getVoiceEngine();
    const panel = $("t-voice-panel");
    if (panel) panel.classList.toggle("hidden", !enabled);
    document.querySelectorAll(".voice-mic-btn").forEach(b => b.classList.toggle("hidden", !enabled));
    if (!enabled) releaseAudioResources();
    if ($("voice-enable-chk")) $("voice-enable-chk").checked = enabled;
    if ($("voice-engine-sel")) $("voice-engine-sel").value = engine;
    const badge = $("voice-engine-badge");
    if (badge) {
      const labels = {
        auto: "Automatinis (DI / offline)",
        gemini: "Gemini DI",
        claude: "Claude DI",
        offline: "Vietinis (offline)"
      };
      badge.textContent = labels[engine] || labels.auto;
    }
  }

  function init() {
    if ($("voice-enable-chk")) {
      $("voice-enable-chk").onchange = () => {
        setVoiceEnabled($("voice-enable-chk").checked);
        syncVoiceVisibility();
        if ($("voice-settings-msg") && typeof root.msg === "function") {
          $("voice-settings-msg").textContent = "";
          root.msg($("voice-settings-msg"), "ok", isVoiceEnabled()
            ? "Balso įvedimo modulis įjungtas (matomas skirtuke „Gydymai“)."
            : "Balso įvedimo modulis išjungtas – neužima vietos ir neapkrauna programos.");
        }
      };
    }
    if ($("voice-engine-sel")) {
      $("voice-engine-sel").onchange = () => {
        setVoiceEngine($("voice-engine-sel").value);
        syncVoiceVisibility();
        if ($("voice-settings-msg") && typeof root.msg === "function") {
          $("voice-settings-msg").textContent = "";
          root.msg($("voice-settings-msg"), "ok", "Balso atpažinimo variklis išsaugotas.");
        }
      };
    }
    if ($("t-voice-rec-btn")) $("t-voice-rec-btn").onclick = toggleAudioRecording;
    if ($("t-voice-parse-btn")) {
      $("t-voice-parse-btn").onclick = () => {
        const txt = String($("t-voice-text")?.value || "").trim();
        if (!txt) { setStatus("warn", "Įrašyk arba padiktuok tekstą laukelyje."); return; }
        runParseAndFill(txt, null);
      };
    }
    document.querySelectorAll(".voice-mic-btn").forEach(btn => {
      btn.onclick = () => {
        const target = $(btn.dataset.target || "");
        if (target) startBrowserDictation(target, false);
      };
    });
    syncVoiceVisibility();
  }

  api.syncVoiceVisibility = syncVoiceVisibility;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(typeof window !== "undefined" ? window : globalThis);
