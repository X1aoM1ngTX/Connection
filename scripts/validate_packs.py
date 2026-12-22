"""Validate word pack JSON files.

Usage:
    python scripts/validate_packs.py                       # validate all packs + cross-pack duplicates
    python scripts/validate_packs.py src/data/packs/xx.json  # validate single file
"""

import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT / "src" / "data" / "packs"

PACK_REQUIRED = ["id", "level", "stage", "title", "subtitle", "words"]
WORD_REQUIRED = ["id", "word", "phonetic", "pos", "meaning", "example", "exampleZh"]
WORD_OPTIONAL = {"ttsText", "exampleTts", "etymology", "pitfall", "code"}
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]*$")


def validate_file(path: Path):
    errors, warnings = [], []
    try:
        pack = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:  # noqa: BLE001
        return None, [f"JSON parse error: {exc}"], []

    for key in PACK_REQUIRED:
        if key not in pack:
            errors.append(f"pack missing field: {key}")
    if errors:
        return pack, errors, warnings

    seen = set()
    for idx, w in enumerate(pack["words"]):
        label = f"[{idx}] {w.get('id', '?')}"
        for key in WORD_REQUIRED:
            if not isinstance(w.get(key), str) or not w[key].strip():
                errors.append(f"{label}: missing/empty '{key}'")
        unknown = set(w.keys()) - set(WORD_REQUIRED) - WORD_OPTIONAL
        if unknown:
            warnings.append(f"{label}: unknown fields {sorted(unknown)}")
        wid = w.get("id", "")
        if not ID_RE.match(wid):
            errors.append(f"{label}: id must match [a-z0-9-]+ (got {wid!r})")
        if wid in seen:
            errors.append(f"{label}: duplicate id in pack")
        seen.add(wid)
        ph = w.get("phonetic", "")
        if ph and not (ph.startswith("/") and ph.endswith("/")):
            warnings.append(f"{label}: phonetic should be wrapped in /.../ (got {ph!r})")
        if len(w.get("word", "")) > 48:
            warnings.append(f"{label}: word longer than 48 chars")
    return pack, errors, warnings


def main():
    args = [Path(a) for a in sys.argv[1:]]
    files = args if args else sorted(PACKS_DIR.glob("*.json"))
    total_err = 0
    word_index = defaultdict(list)
    total_words = 0
    for f in files:
        pack, errors, warnings = validate_file(f)
        count = len(pack["words"]) if pack and "words" in pack else 0
        total_words += count
        status = "OK " if not errors else "ERR"
        print(f"{status} {f.name}: {count} words, {len(errors)} errors, {len(warnings)} warnings")
        for e in errors:
            print(f"   ERROR   {e}")
        for w in warnings:
            print(f"   warn    {w}")
        total_err += len(errors)
        if pack and "words" in pack:
            for w in pack["words"]:
                word_index[w.get("word", "").strip().lower()].append(pack.get("id"))

    if not args:
        dups = {k: v for k, v in word_index.items() if len(v) > 1}
        print(f"\nTotal words: {total_words}; cross-pack duplicate words: {len(dups)}")
        for word, packs in sorted(dups.items()):
            print(f"   DUP {word!r}: {packs}")
    sys.exit(1 if total_err else 0)


if __name__ == "__main__":
    main()
