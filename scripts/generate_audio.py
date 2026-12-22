"""Batch generate offline MP3 pronunciation audio for Connection word packs.

Usage:
    pip install edge-tts
    python scripts/generate_audio.py --examples
    python scripts/generate_audio.py --voice en-US-AndrewNeural --examples --concurrency 6
"""

import argparse
import asyncio
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT / "src" / "data" / "packs"
AUDIO_DIR = ROOT / "public" / "audio"


async def synthesize(edge_tts, sem: asyncio.Semaphore, text: str, voice: str, out_path: Path, rate: str, label: str) -> bool:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if out_path.exists() and out_path.stat().st_size > 200:
        return False
    async with sem:
        for attempt in range(3):
            try:
                communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate)
                await communicate.save(str(out_path))
                if out_path.exists() and out_path.stat().st_size > 200:
                    print(f"  + {label}", flush=True)
                    return True
            except Exception as exc:
                if attempt == 2:
                    print(f"  ! failed {label}: {exc}", flush=True)
                await asyncio.sleep(0.8 * (attempt + 1))
    return False


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--voice", default="en-US-AriaNeural", help="edge-tts voice name")
    parser.add_argument("--rate", default="-5%", help="speech rate, e.g. -5% or +0%")
    parser.add_argument("--examples", action="store_true", help="also generate example sentence audio")
    parser.add_argument("--force", action="store_true", help="overwrite existing mp3 files")
    parser.add_argument("--concurrency", type=int, default=6, help="parallel synthesis tasks")
    args = parser.parse_args()

    try:
        import edge_tts
    except ImportError:
        raise SystemExit("edge-tts is not installed. Run: pip install edge-tts")

    pack_files = sorted(PACKS_DIR.glob("*.json"))
    if not pack_files:
        raise SystemExit(f"No JSON pack files found in {PACKS_DIR}")

    sem = asyncio.Semaphore(max(1, args.concurrency))
    tasks = []
    skipped = 0

    for pack_file in pack_files:
        pack = json.loads(pack_file.read_text(encoding="utf-8"))
        pack_id = pack["id"]
        for item in pack.get("words", []):
            word_id = item["id"]
            word_mp3 = AUDIO_DIR / pack_id / f"{word_id}.mp3"
            word_tts = item.get("ttsText") or item["word"]
            if args.force and word_mp3.exists():
                word_mp3.unlink()
            if word_mp3.exists() and word_mp3.stat().st_size > 200:
                skipped += 1
            else:
                tasks.append(synthesize(edge_tts, sem, word_tts, args.voice, word_mp3, args.rate, f"{pack_id}/{word_id}.mp3"))

            if args.examples and item.get("example"):
                ex_mp3 = AUDIO_DIR / pack_id / f"{word_id}_ex.mp3"
                ex_tts = item.get("exampleTts") or item["example"]
                if args.force and ex_mp3.exists():
                    ex_mp3.unlink()
                if ex_mp3.exists() and ex_mp3.stat().st_size > 200:
                    skipped += 1
                else:
                    tasks.append(synthesize(edge_tts, sem, ex_tts, args.voice, ex_mp3, "+0%", f"{pack_id}/{word_id}_ex.mp3"))

    print(f"Existing: {skipped}, To generate: {len(tasks)}", flush=True)
    if tasks:
        results = await asyncio.gather(*tasks)
        created = sum(1 for r in results if r)
    else:
        created = 0
    print(f"Done. Generated {created} new clips (skipped {skipped}).", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
