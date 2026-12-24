#!/usr/bin/env python3
"""Paketinis VMVT vaistu korteliu ir oficialiu PDF parsiuntejas (veikia tavo Windows/Linux kompiuteryje).

Nereikia jokiu papildomu biblioteku – tik standartinio Python 3.
Parsiuncia pilnas VMVT korteles (/api/med/<id>?lang=lt) ir PDF dokumentus (/doc/<id>/<doc_id>?preview),
issaugo juos aplanke vmvt_duomenys/ ir supakuoja i viena ZIP paketa.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import sys
import time
import zipfile
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen

DEFAULT_BASE_URL = "https://vetvaistai.vmvt.lt"
USER_AGENT = "Veterinarine-programa-VMVT-parsiuntejas/1.0"
ID_RE = re.compile(r"^\d{6,15}$")
UUID_RE = re.compile(r"^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$")
MAX_JSON_BYTES = 2 * 1024 * 1024
MAX_PDF_BYTES = 25 * 1024 * 1024


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def norm_text(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def fold_key(value: Any) -> str:
    return re.sub(r"[^a-z0-9ąčęėįšųūž]+", "", norm_text(value).lower())


def fetch_bytes(
    base_url: str,
    path: str,
    accept: str,
    max_bytes: int,
    timeout: float,
    allowed_host: str | None,
) -> bytes:
    url = base_url.rstrip("/") + path
    req = Request(url, headers={"Accept": accept, "User-Agent": USER_AGENT})
    with urlopen(req, timeout=timeout) as resp:
        final_host = urlsplit(resp.geturl()).hostname
        if allowed_host and final_host != allowed_host:
            raise ValueError(f"Netiketas peradresavimo adresas: {final_host}")
        body = resp.read(max_bytes + 1)
        if len(body) > max_bytes:
            raise ValueError("Atsakymas virsija leidziama dydi.")
        return body


def fetch_json(
    base_url: str,
    path: str,
    timeout: float,
    allowed_host: str | None,
) -> Any:
    raw = fetch_bytes(base_url, path, "application/json", MAX_JSON_BYTES, timeout, allowed_host)
    return json.loads(raw.decode("utf-8"))


def extract_search_items(payload: Any) -> list[dict[str, Any]]:
    if isinstance(payload, list):
        return [x for x in payload if isinstance(x, dict)]
    if isinstance(payload, dict):
        for key in ("data", "items", "results", "rows"):
            val = payload.get(key)
            if isinstance(val, list):
                return [x for x in val if isinstance(x, dict)]
    return []


def extract_targets_from_file(input_path: Path) -> list[dict[str, str]]:
    """Nuskaito sarasa is .txt, programos atsargines kopijos (.json) arba data.gov.lt JSON."""
    text = input_path.read_text(encoding="utf-8")
    targets: list[dict[str, str]] = []
    seen: set[str] = set()

    def add_target(med_id: str = "", query: str = "", label: str = "") -> None:
        med_id = norm_text(med_id)
        query = norm_text(query)
        label = norm_text(label) or query or med_id
        key = f"id:{med_id}" if med_id else f"q:{fold_key(query)}"
        if not med_id and not query:
            return
        if key in seen:
            return
        seen.add(key)
        targets.append({"id": med_id, "query": query, "label": label})

    if input_path.suffix.lower() == ".json":
        data = json.loads(text)
        # 1. data.gov.lt oficialus JSON ({ "_data": [...] })
        if isinstance(data, dict) and isinstance(data.get("_data"), list):
            for row in data["_data"]:
                if not isinstance(row, dict):
                    continue
                mid = norm_text(row.get("med_id"))
                name = norm_text(row.get("medikamento_pavadinimas"))
                if ID_RE.match(mid):
                    add_target(med_id=mid, query=name, label=name or mid)
            return targets

        # 2. Programos JSON atsargine kopija (vet_kopija_*.json)
        meds = None
        if isinstance(data, dict):
            if isinstance(data.get("meds"), dict):
                meds = data["meds"]
            elif isinstance(data.get("vet_vaistai_v1"), dict):
                meds = data["vet_vaistai_v1"]
            elif isinstance(data.get("catalog"), dict) or isinstance(data.get("batches"), dict):
                meds = data

        if isinstance(meds, dict):
            catalog = meds.get("catalog") if isinstance(meds.get("catalog"), dict) else {}
            batches = meds.get("batches") if isinstance(meds.get("batches"), dict) else {}
            for _ck, card in catalog.items():
                if not isinstance(card, dict):
                    continue
                desc = card.get("preparationDescription") if isinstance(card.get("preparationDescription"), dict) else {}
                rec = desc.get("record") if isinstance(desc.get("record"), dict) else {}
                mid = norm_text(rec.get("id"))
                name = norm_text(card.get("name") or rec.get("name"))
                if ID_RE.match(mid):
                    add_target(med_id=mid, query=name, label=name or mid)
                elif name:
                    add_target(query=name, label=name)
            for _bk, batch in batches.items():
                if not isinstance(batch, dict):
                    continue
                name = norm_text(batch.get("name"))
                if name:
                    add_target(query=name, label=name)
            return targets

        # 3. Paprastas JSON masyvas su ID arba pavadinimais
        if isinstance(data, list):
            for entry in data:
                if isinstance(entry, str):
                    s = norm_text(entry)
                    if ID_RE.match(s):
                        add_target(med_id=s, label=s)
                    elif s:
                        add_target(query=s, label=s)
                elif isinstance(entry, dict):
                    mid = norm_text(entry.get("id") or entry.get("med_id"))
                    name = norm_text(entry.get("name") or entry.get("medikamento_pavadinimas"))
                    if ID_RE.match(mid):
                        add_target(med_id=mid, query=name, label=name or mid)
                    elif name:
                        add_target(query=name, label=name)
            return targets

    # Tekstinis failas: po viena ID arba pavadinima eiluteje
    for raw_line in text.splitlines():
        line = norm_text(raw_line)
        if not line or line.startswith("#"):
            continue
        if ID_RE.match(line):
            add_target(med_id=line, label=line)
        else:
            add_target(query=line, label=line)
    return targets


def load_catalog_lookup(catalog_path: Path | None) -> list[dict[str, str]]:
    if not catalog_path or not catalog_path.exists():
        return []
    data = json.loads(catalog_path.read_text(encoding="utf-8"))
    rows = data.get("_data") if isinstance(data, dict) else []
    out: list[dict[str, str]] = []
    if not isinstance(rows, list):
        return out
    for r in rows:
        if not isinstance(r, dict):
            continue
        mid = norm_text(r.get("med_id"))
        name = norm_text(r.get("medikamento_pavadinimas"))
        if ID_RE.match(mid) and name:
            out.append({"id": mid, "name": name, "key": fold_key(name)})
    return out


def resolve_id_via_catalog(query: str, catalog_rows: list[dict[str, str]]) -> tuple[str | None, str]:
    if not catalog_rows:
        return None, ""
    qk = fold_key(query)
    if len(qk) < 2:
        return None, "per trumpa uzklausa"
    exact = [r for r in catalog_rows if r["key"] == qk]
    if len(exact) == 1:
        return exact[0]["id"], "katalogas (tikslus)"
    partial = [r for r in catalog_rows if qk in r["key"]]
    if len(partial) == 1:
        return partial[0]["id"], "katalogas (vienintelis)"
    if len(partial) > 1:
        return None, f"dviprasmis atitikmuo kataloge ({len(partial)} variantai)"
    return None, ""


def resolve_id_via_api(
    query: str,
    base_url: str,
    timeout: float,
    allowed_host: str | None,
) -> tuple[str | None, str]:
    path = "/api/med?" + urlencode({"q": query, "page": 1, "limit": 7, "lang": "lt"})
    payload = fetch_json(base_url, path, timeout, allowed_host)
    items = extract_search_items(payload)
    valid = [x for x in items if ID_RE.match(norm_text(x.get("id")))]
    if not valid:
        return None, "nerasta VMVT paieskoje"
    qk = fold_key(query)
    exact = [x for x in valid if fold_key(x.get("name")) == qk]
    if len(exact) == 1:
        return norm_text(exact[0]["id"]), "VMVT paieska (tikslus)"
    if len(valid) == 1:
        return norm_text(valid[0]["id"]), "VMVT paieska (vienintelis)"
    return None, f"dviprasmis atitikmuo VMVT paieskoje ({len(valid)} variantai – patikrink rankiniu budu)"


def extract_documents(card: dict[str, Any], only_lt: bool = False) -> list[dict[str, str]]:
    docs = card.get("documents")
    if not isinstance(docs, list):
        return []
    out: list[dict[str, str]] = []
    seen: set[str] = set()
    for d in docs:
        if not isinstance(d, dict):
            continue
        doc_id = norm_text(d.get("id"))
        if not UUID_RE.match(doc_id) or doc_id.lower() in seen:
            continue
        lang = norm_text(d.get("lang")).lower()
        if only_lt and lang and not lang.startswith("lt"):
            continue
        seen.add(doc_id.lower())
        out.append({
            "id": doc_id,
            "name": norm_text(d.get("name")) or f"{doc_id}.pdf",
            "lang": norm_text(d.get("lang")),
            "date": norm_text(d.get("date")),
        })
    return out


def run_batch(
    input_path: Path,
    out_dir: Path,
    base_url: str = DEFAULT_BASE_URL,
    catalog_path: Path | None = None,
    delay_sec: float = 1.2,
    timeout: float = 20.0,
    limit: int | None = None,
    only_lt: bool = False,
    make_zip: bool = True,
) -> dict[str, Any]:
    targets = extract_targets_from_file(input_path)
    if limit is not None and limit > 0:
        targets = targets[:limit]

    catalog_rows = load_catalog_lookup(catalog_path)
    allowed_host = urlsplit(base_url).hostname
    cards_dir = out_dir / "korteles"
    pdfs_dir = out_dir / "pdf"
    cards_dir.mkdir(parents=True, exist_ok=True)
    pdfs_dir.mkdir(parents=True, exist_ok=True)

    manifest: dict[str, Any] = {
        "version": 1,
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "source": base_url,
        "input_file": input_path.name,
        "total_targets": len(targets),
        "cards_ok": 0,
        "pdfs_ok": 0,
        "skipped_existing": 0,
        "needs_review": [],
        "items": [],
    }

    last_request_at = 0.0

    def wait_rate_limit() -> None:
        nonlocal last_request_at
        if delay_sec > 0 and last_request_at > 0:
            elapsed = time.monotonic() - last_request_at
            if elapsed < delay_sec:
                time.sleep(delay_sec - elapsed)
        last_request_at = time.monotonic()

    for idx, target in enumerate(targets, 1):
        med_id = target["id"]
        label = target["label"]
        resolve_note = "tiesioginis ID"

        if not med_id:
            cid, cnote = resolve_id_via_catalog(target["query"], catalog_rows)
            if cid:
                med_id, resolve_note = cid, cnote
            elif cnote:
                manifest["needs_review"].append({"label": label, "reason": cnote})
                print(f"[{idx}/{len(targets)}] PRALEISTA ({label}): {cnote}")
                continue
            else:
                try:
                    wait_rate_limit()
                    aid, anote = resolve_id_via_api(target["query"], base_url, timeout, allowed_host)
                    if not aid:
                        manifest["needs_review"].append({"label": label, "reason": anote})
                        print(f"[{idx}/{len(targets)}] PRALEISTA ({label}): {anote}")
                        continue
                    med_id, resolve_note = aid, anote
                except (HTTPError, URLError, TimeoutError, ValueError, OSError) as exc:
                    reason = f"paieskos klaida: {exc}"
                    manifest["needs_review"].append({"label": label, "reason": reason})
                    print(f"[{idx}/{len(targets)}] KLAIDA ({label}): {reason}")
                    continue

        card_path = cards_dir / f"{med_id}.json"
        card_data: dict[str, Any]
        if card_path.exists() and card_path.stat().st_size > 2:
            card_data = json.loads(card_path.read_text(encoding="utf-8"))
            manifest["skipped_existing"] += 1
            print(f"[{idx}/{len(targets)}] KORTELĖ JAU YRA: {med_id} ({label})")
        else:
            try:
                wait_rate_limit()
                card_data = fetch_json(base_url, f"/api/med/{med_id}?lang=lt", timeout, allowed_host)
                if not isinstance(card_data, dict):
                    raise ValueError("Korteles atsakymas nera JSON objektas.")
                card_path.write_text(json.dumps(card_data, ensure_ascii=False, indent=2), encoding="utf-8")
                print(f"[{idx}/{len(targets)}] ATSIŲSTA KORTELĖ: {med_id} ({card_data.get('name') or label})")
            except (HTTPError, URLError, TimeoutError, ValueError, OSError) as exc:
                reason = f"korteles klaida: {exc}"
                manifest["needs_review"].append({"id": med_id, "label": label, "reason": reason})
                print(f"[{idx}/{len(targets)}] KLAIDA ({med_id}): {reason}")
                continue

        manifest["cards_ok"] += 1
        card_bytes = card_path.read_bytes()
        docs = extract_documents(card_data, only_lt=only_lt)
        downloaded_docs: list[dict[str, Any]] = []

        for doc in docs:
            pdf_rel = f"pdf/{med_id}_{doc['id']}.pdf"
            pdf_path = out_dir / pdf_rel
            if pdf_path.exists() and pdf_path.stat().st_size > 5 and pdf_path.read_bytes().startswith(b"%PDF-"):
                pdf_bytes = pdf_path.read_bytes()
                manifest["skipped_existing"] += 1
            else:
                try:
                    wait_rate_limit()
                    pdf_bytes = fetch_bytes(
                        base_url,
                        f"/doc/{med_id}/{doc['id']}?preview",
                        "application/pdf",
                        MAX_PDF_BYTES,
                        timeout,
                        allowed_host,
                    )
                    if not pdf_bytes.startswith(b"%PDF-"):
                        raise ValueError("Serveris negrazino galiojancio PDF failo.")
                    pdf_path.write_bytes(pdf_bytes)
                    print(f"    + PDF: {pdf_rel} ({len(pdf_bytes) // 1024} KB)")
                except (HTTPError, URLError, TimeoutError, ValueError, OSError) as exc:
                    reason = f"PDF {doc['id']} klaida: {exc}"
                    manifest["needs_review"].append({"id": med_id, "label": label, "reason": reason})
                    print(f"    ! PDF KLAIDA ({doc['id']}): {exc}")
                    continue

            manifest["pdfs_ok"] += 1
            downloaded_docs.append({
                "doc_id": doc["id"],
                "name": doc["name"],
                "lang": doc["lang"],
                "date": doc["date"],
                "file": pdf_rel,
                "size": len(pdf_bytes),
                "sha256": sha256_bytes(pdf_bytes),
            })

        manifest["items"].append({
            "id": med_id,
            "name": norm_text(card_data.get("name")) or label,
            "code": norm_text(card_data.get("code")),
            "resolved_via": resolve_note,
            "card_file": f"korteles/{med_id}.json",
            "card_sha256": sha256_bytes(card_bytes),
            "documents": downloaded_docs,
        })

    manifest_path = out_dir / "suvestine.json"
    zip_path: Path | None = None
    if make_zip:
        today = dt.date.today().isoformat()
        zip_path = out_dir / f"vmvt_paketas_{today}.zip"
        manifest["zip_file"] = zip_path.name

    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    if zip_path is not None:
        with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.write(manifest_path, arcname="suvestine.json")
            for p in sorted(cards_dir.glob("*.json")):
                zf.write(p, arcname=f"korteles/{p.name}")
            for p in sorted(pdfs_dir.glob("*.pdf")):
                zf.write(p, arcname=f"pdf/{p.name}")

    return manifest


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Atsisiuncia VMVT vaistu korteles ir oficialius PDF failus is tavo kompiuterio."
    )
    parser.add_argument("input", type=Path, help="Programos JSON kopija, data.gov.lt JSON arba .txt sarasas")
    parser.add_argument("--out", type=Path, default=Path("vmvt_duomenys"), help="Isvesties aplankas (numatyta: vmvt_duomenys)")
    parser.add_argument("--catalog", type=Path, default=None, help="Pasirenkamas data.gov.lt JSON katalogas tikslesniam ID radimui")
    parser.add_argument("--delay", type=float, default=1.2, help="Pauze sekundemis tarp uzklausu (numatyta: 1.2)")
    parser.add_argument("--timeout", type=float, default=20.0, help="Uzklausos laukimo laikas sekundemis")
    parser.add_argument("--limit", type=int, default=None, help="Apriboti pirmu N vaistu skaiciu (pvz. bandymui)")
    parser.add_argument("--only-lt", action="store_true", help="Siustis tik lietuviskus PDF dokumentus")
    parser.add_argument("--no-zip", action="store_true", help="Nekurti ZIP paketo")
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL, help=argparse.SUPPRESS)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv if argv is not None else sys.argv[1:])
    if not args.input.exists():
        print(f"KLAIDA: failas nerastas: {args.input}", file=sys.stderr)
        return 1
    result = run_batch(
        input_path=args.input,
        out_dir=args.out,
        base_url=args.base_url,
        catalog_path=args.catalog,
        delay_sec=max(0.0, args.delay),
        timeout=max(1.0, args.timeout),
        limit=args.limit,
        only_lt=args.only_lt,
        make_zip=not args.no_zip,
    )
    print("\n=== SUVESTINĖ ===")
    print(f"Iš viso sąraše: {result['total_targets']}")
    print(f"Kortelių paruošta: {result['cards_ok']}")
    print(f"PDF dokumentų paruošta: {result['pdfs_ok']}")
    print(f"Praleista (jau atsisiųsta anksčiau): {result['skipped_existing']}")
    print(f"Reikia peržiūrėti rankiniu būdu: {len(result['needs_review'])}")
    if result.get("zip_file"):
        print(f"ZIP paketas: {result['zip_file']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
