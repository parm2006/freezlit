import base64
import io
import json
import sqlite3
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

from apkg_import import parse_apkg
from server import FreezlitServer

# Minimal valid 1x1 PNG bytes.
TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK9sAAAAASUVORK5CYII="
)


def make_apkg(
    *,
    db_name: str = "collection.anki21",
    decks: dict | None = None,
    models: dict | None = None,
    notes: list[tuple[int, int, str, str]] | None = None,
    cards: list[tuple[int, int, int, int]] | None = None,
    media: dict[str, tuple[str, bytes]] | None = None,
) -> bytes:
    decks = decks or {
        "1": {"id": 1, "name": "Default"},
        "42": {"id": 42, "name": "Biology::Cells"},
    }
    models = models or {
        "100": {"id": 100, "name": "Basic", "type": 0},
        "200": {"id": 200, "name": "Cloze", "type": 1},
    }
    notes = notes or [
        (1, 100, " exam bio ", '<div>Mitochondria<br><img src="cell.png"></div>\x1fPowerhouse of the cell&nbsp;[sound:clip.mp3]\x1fExtra detail'),
        (2, 200, " cloze_tag ", "The {{c1::ribosome::organelle}} builds {{c2::proteins}}.\x1fFound in cytoplasm"),
    ]
    cards = cards or [
        (10, 1, 42, 0),
        (11, 1, 42, 1),  # Reversed template of same basic note should deduplicate
        (12, 2, 42, 0),
        (13, 2, 42, 1),
    ]
    media = media if media is not None else {"0": ("cell.png", TINY_PNG)}

    with tempfile.NamedTemporaryFile(suffix=".sqlite", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        conn = sqlite3.connect(tmp_path)
        conn.execute("CREATE TABLE col (decks TEXT, models TEXT)")
        conn.execute("INSERT INTO col (decks, models) VALUES (?, ?)", (json.dumps(decks), json.dumps(models)))
        conn.execute("CREATE TABLE notes (id INTEGER PRIMARY KEY, mid INTEGER, tags TEXT, flds TEXT)")
        conn.executemany("INSERT INTO notes (id, mid, tags, flds) VALUES (?, ?, ?, ?)", notes)
        conn.execute("CREATE TABLE cards (id INTEGER PRIMARY KEY, nid INTEGER, did INTEGER, ord INTEGER)")
        conn.executemany("INSERT INTO cards (id, nid, did, ord) VALUES (?, ?, ?, ?)", cards)
        conn.commit()
        conn.close()
        db_bytes = tmp_path.read_bytes()
    finally:
        tmp_path.unlink(missing_ok=True)

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(db_name, db_bytes)
        media_index = {key: name for key, (name, _) in media.items()}
        zf.writestr("media", json.dumps(media_index))
        for key, (_, payload) in media.items():
            zf.writestr(key, payload)
    return buf.getvalue()


class ApkgImportTests(unittest.TestCase):
    def test_parses_basic_cloze_media_and_tags(self):
        lib = parse_apkg(make_apkg(), fallback_title="Fallback")
        self.assertEqual(lib["version"], 1)
        self.assertEqual(len(lib["decks"]), 1)
        deck = lib["decks"][0]
        self.assertEqual(deck["title"], "Biology::Cells")
        # 1 deduplicated basic card + 2 cloze cards = 3 cards
        self.assertEqual(len(deck["cards"]), 3)

        basic = deck["cards"][0]
        self.assertEqual(basic["term"], "Mitochondria")
        self.assertEqual(basic["definition"], "Powerhouse of the cell")
        self.assertEqual(basic["notes"], "Extra detail")
        self.assertEqual(basic["tags"], ["exam", "bio"])
        self.assertTrue(basic["termImage"].startswith("data:image/png;base64,"))

        c1, c2 = deck["cards"][1], deck["cards"][2]
        self.assertEqual(c1["term"], "The [ organelle ] builds proteins.")
        self.assertEqual(c1["definition"], "ribosome")
        self.assertIn("Found in cytoplasm", c1["notes"])
        self.assertIn("cloze", c1["tags"])

        self.assertEqual(c2["term"], "The ribosome builds [ … ].")
        self.assertEqual(c2["definition"], "proteins")

    def test_default_deck_uses_filename_fallback(self):
        raw = make_apkg(
            db_name="collection.anki2",
            decks={"1": {"id": 1, "name": "Default"}},
            notes=[(1, 100, "", "Front\x1fBack")],
            cards=[(1, 1, 1, 0)],
            media={},
        )
        lib = parse_apkg(raw, fallback_title="Japanese Vocab")
        self.assertEqual(lib["decks"][0]["title"], "Japanese Vocab")

    def test_rejects_bad_zip_and_explains_anki21b(self):
        with self.assertRaises(ValueError):
            parse_apkg(b"not a zip")

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("collection.anki21b", b"fake-zstd-bytes")
        with self.assertRaises(ValueError) as ctx:
            parse_apkg(buf.getvalue())
        self.assertIn("anki21b", str(ctx.exception).lower())

    def test_server_import_apkg_endpoint(self):
        with tempfile.TemporaryDirectory() as tmp:
            server = FreezlitServer(port=0, folder=tmp)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                port = server.server_port
                url = f"http://127.0.0.1:{port}/api/import/apkg"
                req = urllib.request.Request(
                    url,
                    data=make_apkg(),
                    method="POST",
                    headers={
                        "Origin": f"http://127.0.0.1:{port}",
                        "Content-Type": "application/octet-stream",
                        "X-Freezlit-Filename": "Bio%20Deck.apkg",
                    },
                )
                with urllib.request.urlopen(req) as resp:
                    self.assertEqual(resp.status, 200)
                    payload = json.loads(resp.read().decode("utf-8"))
                self.assertEqual(payload["version"], 1)
                self.assertEqual(len(payload["decks"][0]["cards"]), 3)

                # Reject cross-origin requests.
                bad_req = urllib.request.Request(
                    url,
                    data=make_apkg(),
                    method="POST",
                    headers={"Origin": "https://evil.example"},
                )
                with self.assertRaises(urllib.error.HTTPError) as err:
                    urllib.request.urlopen(bad_req)
                self.assertEqual(err.exception.code, 403)
            finally:
                server.shutdown()
                server.server_close()


if __name__ == "__main__":
    unittest.main()
