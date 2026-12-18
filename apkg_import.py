"""Parse Anki .apkg deck packages (cards, cloze notes, tags, and embedded images) into Freezlit decks."""
from __future__ import annotations

import base64
import html
import io
import json
import re
import sqlite3
import tempfile
import uuid
import zipfile
from pathlib import Path
from urllib.parse import unquote

MAX_APKG_BYTES = 100 * 1024 * 1024
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_TOTAL_MEDIA_BYTES = 80 * 1024 * 1024
MAX_CARDS = 50000

_STYLE_SCRIPT_RE = re.compile(r"<(style|script)\b[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)
_IMG_RE = re.compile(r"""<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))""", re.IGNORECASE)
_SOUND_RE = re.compile(r"\[sound:[^\]]*\]", re.IGNORECASE)
_BLOCK_BREAK_RE = re.compile(r"<(?:br\s*/?|/p|/div|/li|/tr|/h[1-6])>", re.IGNORECASE)
_LI_OPEN_RE = re.compile(r"<li\b[^>]*>", re.IGNORECASE)
_TAG_RE = re.compile(r"<[^>]+>")
_CLOZE_RE = re.compile(r"\{\{c(\d+)::((?:(?!\}\}|::).)+)(?:::([^}]*))?\}\}", re.DOTALL)


def _detect_image_mime(raw: bytes) -> str | None:
    if len(raw) < 12 or len(raw) > MAX_IMAGE_BYTES:
        return None
    if raw.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if raw.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if raw.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
        return "image/webp"
    return None


def _clean_field(raw_html: str) -> tuple[str, list[str]]:
    if not raw_html:
        return "", []
    text = _STYLE_SCRIPT_RE.sub("", raw_html)
    images: list[str] = []
    for match in _IMG_RE.finditer(text):
        src = html.unescape(match.group(1) or match.group(2) or match.group(3) or "").strip()
        if src:
            images.append(src)
    text = _SOUND_RE.sub("", text)
    text = _LI_OPEN_RE.sub("• ", text)
    text = _BLOCK_BREAK_RE.sub("\n", text)
    text = _TAG_RE.sub("", text)
    text = html.unescape(text).replace("\xa0", " ")
    lines = [line.strip() for line in text.splitlines()]
    cleaned = "\n".join(line for line in lines if line)
    return cleaned, images


def _load_media_map(zf: zipfile.ZipFile) -> dict[str, str]:
    """Return mapping from original media filename -> zip entry key ('0', '1', ...)."""
    if "media" not in zf.namelist():
        return {}
    raw = zf.read("media")
    if not raw:
        return {}
    try:
        parsed = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return {}
    if not isinstance(parsed, dict):
        return {}
    by_name: dict[str, str] = {}
    for zip_key, filename in parsed.items():
        if isinstance(zip_key, str) and isinstance(filename, str) and filename:
            by_name[filename] = zip_key
            by_name[unquote(filename)] = zip_key
    return by_name


def _extract_db_bytes(zf: zipfile.ZipFile) -> bytes:
    names = set(zf.namelist())
    for candidate in ("collection.anki21", "collection.anki2"):
        if candidate in names:
            data = zf.read(candidate)
            if data.startswith(b"SQLite format 3\x00"):
                return data
    if "collection.anki21b" in names:
        try:
            import zstandard  # type: ignore

            raw = zf.read("collection.anki21b")
            dctx = zstandard.ZstdDecompressor()
            with dctx.stream_reader(io.BytesIO(raw)) as reader:
                data = reader.read(MAX_APKG_BYTES)
            if data.startswith(b"SQLite format 3\x00"):
                return data
        except ImportError:
            raise ValueError(
                "This .apkg uses Anki's newer compressed format (collection.anki21b). "
                "In Anki, re-export the deck with 'Support older Anki versions' checked, then import it here."
            ) from None
        except Exception as exc:
            raise ValueError(f"Could not decompress Anki collection database: {exc}") from None
    raise ValueError("This file does not contain a readable Anki collection database.")


def _read_decks_and_models(conn: sqlite3.Connection) -> tuple[dict[int, str], set[int]]:
    deck_names: dict[int, str] = {}
    cloze_models: set[int] = set()
    tables = {row[0] for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}

    if "col" in tables:
        row = conn.execute("SELECT decks, models FROM col LIMIT 1").fetchone()
        if row:
            decks_raw, models_raw = row
            if decks_raw:
                try:
                    for did_str, info in json.loads(decks_raw).items():
                        if isinstance(info, dict) and isinstance(info.get("name"), str):
                            deck_names[int(did_str)] = info["name"].replace("\x1f", " :: ")
                except (ValueError, TypeError):
                    pass
            if models_raw:
                try:
                    for mid_str, info in json.loads(models_raw).items():
                        if isinstance(info, dict) and info.get("type") == 1:
                            cloze_models.add(int(mid_str))
                except (ValueError, TypeError):
                    pass

    if not deck_names and "decks" in tables:
        try:
            for did, name in conn.execute("SELECT id, name FROM decks"):
                if isinstance(name, str):
                    deck_names[int(did)] = name.replace("\x1f", " :: ")
        except sqlite3.Error:
            pass

    return deck_names, cloze_models


def _expand_cloze(passage: str, cloze_num: int) -> tuple[str, str, str]:
    answers: list[str] = []

    def replace_prompt(match: re.Match[str]) -> str:
        idx = int(match.group(1))
        ans = match.group(2).strip()
        hint = (match.group(3) or "").strip()
        if idx == cloze_num:
            answers.append(ans)
            return f"[ {hint} ]" if hint else "[ … ]"
        return ans

    prompt = _CLOZE_RE.sub(replace_prompt, passage).strip()
    full_passage = _CLOZE_RE.sub(lambda m: m.group(2).strip(), passage).strip()
    answer = " / ".join(a for a in answers if a)
    return prompt, answer, full_passage


def parse_apkg(raw_bytes: bytes, fallback_title: str = "Imported Anki deck") -> dict:
    """Parse an Anki .apkg archive into a Freezlit version-1 library dict."""
    if not raw_bytes or len(raw_bytes) > MAX_APKG_BYTES:
        raise ValueError("Anki package must be non-empty and smaller than 100 MB.")

    try:
        zf = zipfile.ZipFile(io.BytesIO(raw_bytes))
    except zipfile.BadZipFile as exc:
        raise ValueError("That file is not a valid Anki .apkg archive.") from exc

    with zf:
        db_bytes = _extract_db_bytes(zf)
        media_map = _load_media_map(zf)
        media_cache: dict[str, str] = {}
        total_media_bytes = 0

        def resolve_image(img_refs: list[str]) -> str:
            nonlocal total_media_bytes
            for ref in img_refs:
                if ref in media_cache:
                    return media_cache[ref]
                zip_key = media_map.get(ref) or media_map.get(unquote(ref)) or media_map.get(Path(ref).name)
                if not zip_key or zip_key not in zf.namelist():
                    continue
                try:
                    info = zf.getinfo(zip_key)
                    if info.file_size > MAX_IMAGE_BYTES or total_media_bytes + info.file_size > MAX_TOTAL_MEDIA_BYTES:
                        continue
                    raw = zf.read(zip_key)
                except (KeyError, zipfile.BadZipFile, OSError):
                    continue
                mime = _detect_image_mime(raw)
                if not mime:
                    continue
                total_media_bytes += len(raw)
                data_url = f"data:{mime};base64,{base64.b64encode(raw).decode('ascii')}"
                media_cache[ref] = data_url
                return data_url
            return ""

        tmp_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(prefix="freezlit-apkg-", suffix=".sqlite", delete=False) as tmp:
                tmp_path = Path(tmp.name)
                tmp.write(db_bytes)

            conn = sqlite3.connect(f"file:{tmp_path}?mode=ro", uri=True)
            try:
                deck_names, cloze_models = _read_decks_and_models(conn)
                notes_by_id: dict[int, tuple[int, str, str]] = {}
                for nid, mid, tags, flds in conn.execute("SELECT id, mid, tags, flds FROM notes"):
                    notes_by_id[int(nid)] = (int(mid), str(tags or ""), str(flds or ""))

                grouped: dict[int, list[dict]] = {}
                seen_basic_notes: set[tuple[int, int]] = set()
                seen_cloze_cards: set[tuple[int, int]] = set()
                card_count = 0

                rows = conn.execute("SELECT nid, did, ord FROM cards ORDER BY did, id").fetchall()
                if not rows and notes_by_id:
                    rows = [(nid, 1, 0) for nid in notes_by_id]

                for nid, did, ord_val in rows:
                    if card_count >= MAX_CARDS:
                        break
                    note = notes_by_id.get(int(nid))
                    if not note:
                        continue
                    mid, tags_str, flds_str = note
                    fields = flds_str.split("\x1f")
                    tags = [t.strip() for t in tags_str.split() if t.strip()]
                    first_raw = fields[0] if len(fields) > 0 else ""
                    second_raw = fields[1] if len(fields) > 1 else ""
                    extra_raws = fields[2:] if len(fields) > 2 else []

                    is_cloze = mid in cloze_models or bool(_CLOZE_RE.search(first_raw))
                    if is_cloze:
                        cloze_num = int(ord_val) + 1
                        key = (int(nid), cloze_num)
                        if key in seen_cloze_cards:
                            continue
                        seen_cloze_cards.add(key)
                        first_text, first_imgs = _clean_field(first_raw)
                        extra_text, extra_imgs = _clean_field(second_raw)
                        prompt, answer, full_passage = _expand_cloze(first_text, cloze_num)
                        if not answer:
                            continue
                        note_parts = [p for p in [full_passage, extra_text] if p]
                        for extra in extra_raws:
                            et, _ = _clean_field(extra)
                            if et:
                                note_parts.append(et)
                        term_img = resolve_image(first_imgs)
                        def_img = resolve_image(extra_imgs)
                        card = {
                            "id": str(uuid.uuid4()),
                            "term": prompt,
                            "definition": answer,
                            "termImage": term_img,
                            "definitionImage": def_img,
                            "notes": "\n\n".join(note_parts),
                            "additionalInfo": "",
                            "tags": list(dict.fromkeys([*tags, "cloze"])),
                            "starred": False,
                            "suspended": False,
                            "schedule": {},
                        }
                    else:
                        # Avoid duplicating reversed template cards of the same note since Freezlit supports reversible study.
                        key = (int(did), int(nid))
                        if key in seen_basic_notes:
                            continue
                        seen_basic_notes.add(key)
                        term_text, term_imgs = _clean_field(first_raw)
                        def_text, def_imgs = _clean_field(second_raw)
                        extra_notes: list[str] = []
                        extra_imgs: list[str] = []
                        for extra in extra_raws:
                            et, ei = _clean_field(extra)
                            if et:
                                extra_notes.append(et)
                            extra_imgs.extend(ei)
                        term_img = resolve_image(term_imgs)
                        def_img = resolve_image(def_imgs or extra_imgs)
                        if not any((term_text, def_text, term_img, def_img)):
                            continue
                        card = {
                            "id": str(uuid.uuid4()),
                            "term": term_text,
                            "definition": def_text,
                            "termImage": term_img,
                            "definitionImage": def_img,
                            "notes": "\n\n".join(extra_notes),
                            "additionalInfo": "",
                            "tags": tags,
                            "starred": False,
                            "suspended": False,
                            "schedule": {},
                        }

                    grouped.setdefault(int(did), []).append(card)
                    card_count += 1
            finally:
                conn.close()
        finally:
            if tmp_path is not None:
                tmp_path.unlink(missing_ok=True)

    if not grouped:
        raise ValueError("No importable cards were found in that Anki package.")

    clean_fallback = (fallback_title or "Imported Anki deck").strip() or "Imported Anki deck"
    decks = []
    for did, deck_cards in grouped.items():
        if not deck_cards:
            continue
        raw_name = (deck_names.get(did) or "").strip()
        if not raw_name or (raw_name.lower() == "default" and len(grouped) == 1):
            title = clean_fallback
        else:
            title = raw_name
        decks.append({
            "id": str(uuid.uuid4()),
            "title": title[:200],
            "description": "Imported from Anki (.apkg)",
            "color": "green",
            "cards": deck_cards,
        })

    return {
        "version": 1,
        "decks": decks,
        "settings": {},
        "history": [],
        "records": {},
    }
