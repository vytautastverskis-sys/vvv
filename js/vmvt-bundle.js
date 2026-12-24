"use strict";
/* VMVT ZIP paketo (korteles + PDF) importas i vietine IndexedDB ir privacia R2 vet-registry saugykla.
   Niekada neliecia apskaitos localStorage ar sinchronizavimo eiles. */
(function (root) {
  const DB_NAME = "vet_vmvt_bundle_v1";
  const JSZIP_CDN = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
  const ID_RE = /^\d{6,15}$/;
  const UUID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

  function openBundleDB() {
    return new Promise((resolve, reject) => {
      const req = root.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("cards")) db.createObjectStore("cards", { keyPath: "id" });
        if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Vietinė paketo saugykla neprieinama"));
    });
  }

  async function dbTx(storeName, mode, work) {
    const db = await openBundleDB();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const req = work(tx.objectStore(storeName));
        tx.oncomplete = () => resolve(req ? req.result : undefined);
        tx.onerror = tx.onabort = () => reject(tx.error || new Error("Saugyklos klaida"));
      });
    } finally {
      db.close();
    }
  }

  const saveLocalCard = (card) => dbTx("cards", "readwrite", (s) => s.put(card));
  const getLocalCard = (id) => dbTx("cards", "readonly", (s) => s.get(String(id)));
  const saveLocalIndex = (idx) => dbTx("meta", "readwrite", (s) => s.put(idx, "index"));
  const getLocalIndex = () => dbTx("meta", "readonly", (s) => s.get("index"));

  async function ensureJSZip() {
    if (root.JSZip) return root.JSZip;
    if (!root.document) throw new Error("JSZip biblioteka neužkrauta");
    await new Promise((resolve, reject) => {
      const s = root.document.createElement("script");
      s.src = JSZIP_CDN;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Nepavyko užkrauti JSZip bibliotekos"));
      root.document.head.appendChild(s);
    });
    if (!root.JSZip) throw new Error("JSZip biblioteka nepasiekiama");
    return root.JSZip;
  }

  async function invokeBundle(body) {
    if (typeof root.prepOpenInvoke === "function") return root.prepOpenInvoke(body);
    if (!root.vetSupabase) throw new Error("Pirmiausia prisijunk prie Supabase");
    const { data, error } = await root.vetSupabase.functions.invoke("vmvt-open-registry", { body });
    if (error) throw new Error(error.message || "Debesies užklausos klaida");
    return data;
  }

  async function isSignedIn() {
    if (!root.vetSupabase?.auth?.getSession) return false;
    try {
      const { data } = await root.vetSupabase.auth.getSession();
      return Boolean(data?.session?.user);
    } catch {
      return false;
    }
  }

  async function importZipFile(file, onProgress = () => {}) {
    if (!file) throw new Error("Nepasirinktas ZIP failas");
    const JSZip = await ensureJSZip();
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const manifestEntry = zip.file("suvestine.json");
    if (!manifestEntry) throw new Error("ZIP faile nerasta suvestine.json — pasirink vmvt_paketas_...zip");
    const manifest = JSON.parse(await manifestEntry.async("string"));
    if (!manifest || !Array.isArray(manifest.items)) throw new Error("Netinkamas suvestine.json formatas");

    const uploadToCloud = await isSignedIn();
    let cardsSaved = 0;
    let pdfsSaved = 0;
    let cloudUploaded = 0;
    let cloudFailed = 0;
    const indexItems = [];

    for (let i = 0; i < manifest.items.length; i++) {
      const item = manifest.items[i];
      const id = String(item?.id || "");
      if (!ID_RE.test(id)) continue;
      onProgress(`Apdorojama ${i + 1} / ${manifest.items.length}: ${item.name || id}`);

      const cardZip = zip.file(item.card_file || `korteles/${id}.json`);
      let cardObj = null;
      if (cardZip) {
        const cardText = await cardZip.async("string");
        cardObj = JSON.parse(cardText);
        await saveLocalCard({ id, name: item.name || cardObj.name || id, code: item.code || cardObj.code || "", record: cardObj, storedAt: new Date().toISOString() });
        cardsSaved++;

        if (uploadToCloud) {
          try {
            const fd = new FormData();
            fd.append("type", "bundle-card-put");
            fd.append("id", id);
            fd.append("file", new Blob([cardText], { type: "application/json" }), `${id}.json`);
            await invokeBundle(fd);
            cloudUploaded++;
          } catch {
            cloudFailed++;
          }
        }
      }

      const savedDocs = [];
      for (const doc of Array.isArray(item.documents) ? item.documents : []) {
        const docId = String(doc?.doc_id || "");
        if (!UUID_RE.test(docId)) continue;
        const pdfZip = zip.file(doc.file || `pdf/${id}_${docId}.pdf`);
        if (!pdfZip) continue;
        const buf = await pdfZip.async("arraybuffer");
        const blob = new Blob([buf], { type: "application/pdf" });
        const docMeta = { id: docId, name: doc.name || `${docId}.pdf`, lang: doc.lang || "lt", date: doc.date || "" };
        if (typeof root.prepCacheDocument === "function") {
          await root.prepCacheDocument({ id }, docMeta, blob, "registry");
        }
        pdfsSaved++;

        if (uploadToCloud) {
          try {
            const fd = new FormData();
            fd.append("type", "bundle-pdf-put");
            fd.append("id", id);
            fd.append("docId", docId);
            fd.append("file", blob, docMeta.name);
            await invokeBundle(fd);
            cloudUploaded++;
          } catch {
            cloudFailed++;
          }
        }
        savedDocs.push({ doc_id: docId, name: docMeta.name, lang: docMeta.lang, date: docMeta.date });
      }

      indexItems.push({
        id,
        name: item.name || cardObj?.name || id,
        code: item.code || cardObj?.code || "",
        documents: savedDocs
      });
    }

    const bundleIndex = {
      version: 1,
      updatedAt: new Date().toISOString(),
      items: indexItems
    };
    await saveLocalIndex(bundleIndex);

    if (uploadToCloud) {
      try {
        const fd = new FormData();
        fd.append("type", "bundle-index-put");
        fd.append("file", new Blob([JSON.stringify(bundleIndex)], { type: "application/json" }), "index.json");
        await invokeBundle(fd);
      } catch {
        cloudFailed++;
      }
    }

    return { cardsSaved, pdfsSaved, uploadToCloud, cloudUploaded, cloudFailed, totalItems: indexItems.length };
  }

  async function downloadFromCloud(onProgress = () => {}) {
    if (!(await isSignedIn())) throw new Error("Pirmiausia prisijunk prie Supabase");
    onProgress("Tikrinamas debesies VMVT paketas…");
    const index = await invokeBundle({ type: "bundle-index-get" });
    if (!index || !Array.isArray(index.items) || !index.items.length) {
      throw new Error("Debesyje dar nėra įkelto VMVT paketo");
    }
    let cardsDownloaded = 0;
    let pdfsDownloaded = 0;
    let skipped = 0;

    for (let i = 0; i < index.items.length; i++) {
      const item = index.items[i];
      const id = String(item?.id || "");
      if (!ID_RE.test(id)) continue;
      onProgress(`Atsiunčiama ${i + 1} / ${index.items.length}: ${item.name || id}`);

      const existingCard = await getLocalCard(id);
      if (existingCard) {
        skipped++;
      } else {
        const cardObj = await invokeBundle({ type: "bundle-card-get", id });
        await saveLocalCard({ id, name: item.name || cardObj.name || id, code: item.code || cardObj.code || "", record: cardObj, storedAt: new Date().toISOString() });
        cardsDownloaded++;
      }

      for (const doc of Array.isArray(item.documents) ? item.documents : []) {
        const docId = String(doc?.doc_id || "");
        if (!UUID_RE.test(docId)) continue;
        const docMeta = { id: docId, name: doc.name || `${docId}.pdf`, lang: doc.lang || "lt", date: doc.date || "" };
        if (typeof root.prepDocumentGet === "function" && typeof root.prepDocumentKey === "function") {
          const existingPdf = await root.prepDocumentGet(root.prepDocumentKey({ id }, docMeta));
          if (existingPdf) { skipped++; continue; }
        }
        const blob = await invokeBundle({ type: "bundle-pdf-get", id, docId });
        if (typeof root.prepCacheDocument === "function") {
          await root.prepCacheDocument({ id }, docMeta, blob, "registry");
        }
        pdfsDownloaded++;
      }
    }

    await saveLocalIndex(index);
    return { cardsDownloaded, pdfsDownloaded, skipped, totalItems: index.items.length };
  }

  root.vetVmvtBundle = Object.freeze({ importZipFile, downloadFromCloud, getLocalIndex, getLocalCard });

  const doc = root.document;
  if (!doc) return;
  const byId = (id) => doc.getElementById(id);
  const uploadBtn = byId("vmvt-bundle-upload-btn");
  const fileInput = byId("vmvt-bundle-file");
  const downloadBtn = byId("vmvt-bundle-download-btn");
  const statusEl = byId("vmvt-bundle-status");
  const listEl = byId("vmvt-bundle-list");
  if (!uploadBtn || !fileInput || !downloadBtn || !statusEl || !listEl) return;

  async function renderBundleList() {
    listEl.textContent = "";
    try {
      const idx = await getLocalIndex();
      if (!idx?.items?.length) return;
      const summary = doc.createElement("p");
      summary.className = "mut";
      summary.textContent = `Įrenginyje išsaugotos VMVT kortelės ir PDF: ${idx.items.length} vaistų (atnaujinta ${new Date(idx.updatedAt).toLocaleString("lt-LT")}).`;
      listEl.appendChild(summary);
      const det = doc.createElement("details");
      const sum = doc.createElement("summary");
      sum.textContent = `Peržiūrėti išsaugotus PDF (${idx.items.length})`;
      det.appendChild(sum);
      for (const item of idx.items) {
        const row = doc.createElement("div");
        row.style.cssText = "margin:6px 0;padding:4px 0;border-bottom:1px solid var(--bd,#eee);font-size:.88rem;";
        const title = doc.createElement("span");
        title.textContent = `${item.name}${item.code ? " (" + item.code + ")" : ""} `;
        row.appendChild(title);
        for (const d of item.documents || []) {
          const btn = doc.createElement("button");
          btn.type = "button";
          btn.className = "sec";
          btn.style.cssText = "padding:2px 8px;font-size:.8rem;margin-left:4px;";
          btn.textContent = "PDF: " + (d.name || "aprašas");
          btn.onclick = async () => {
            if (typeof root.prepDocumentGet !== "function" || typeof root.prepDocumentKey !== "function") return;
            const entry = await root.prepDocumentGet(root.prepDocumentKey({ id: item.id }, { id: d.doc_id, name: d.name, date: d.date }));
            if (!entry?.blob) { statusEl.textContent = "Šio PDF įrenginyje nerasta – spausk „Atsisiųsti iš debesies“."; return; }
            const url = URL.createObjectURL(entry.blob);
            const a = doc.createElement("a");
            a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.download = entry.name || "aprasas.pdf";
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 120000);
          };
          row.appendChild(btn);
        }
        det.appendChild(row);
      }
      listEl.appendChild(det);
    } catch { /* ignore */ }
  }

  uploadBtn.onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    uploadBtn.disabled = downloadBtn.disabled = true;
    statusEl.textContent = "Atidaromas ZIP paketas…";
    try {
      const res = await importZipFile(file, (msg) => { statusEl.textContent = msg; });
      const cloudNote = res.uploadToCloud
        ? ` · Į R2 debesį įkelta failų: ${res.cloudUploaded}${res.cloudFailed ? " (nepavyko: " + res.cloudFailed + ")" : ""}`
        : " · Neprisijungta prie Supabase (išsaugota tik šiame įrenginyje)";
      statusEl.textContent = `Baigta! Išsaugota kortelių: ${res.cardsSaved}, PDF: ${res.pdfsSaved}${cloudNote}.`;
      await renderBundleList();
    } catch (e) {
      statusEl.textContent = "Paketo įkelti nepavyko: " + (e.message || "klaida");
    } finally {
      uploadBtn.disabled = downloadBtn.disabled = false;
      fileInput.value = "";
    }
  };

  downloadBtn.onclick = async () => {
    uploadBtn.disabled = downloadBtn.disabled = true;
    statusEl.textContent = "Siunčiama iš debesies…";
    try {
      const res = await downloadFromCloud((msg) => { statusEl.textContent = msg; });
      statusEl.textContent = `Atsisiųsta iš debesies! Kortelių: ${res.cardsDownloaded}, PDF: ${res.pdfsDownloaded} (jau turėta: ${res.skipped}).`;
      await renderBundleList();
    } catch (e) {
      statusEl.textContent = "Atsisiųsti nepavyko: " + (e.message || "klaida");
    } finally {
      uploadBtn.disabled = downloadBtn.disabled = false;
    }
  };

  renderBundleList();
})(globalThis);
