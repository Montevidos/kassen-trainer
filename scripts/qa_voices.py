"""Проверка озвучки: распознаёт каждый клип локальным Whisper и сравнивает с текстом.
Плохие клипы помечаются на перегенерацию (gen_voices.py возьмёт другой seed).

Запуск: $PRUEF/.audio-work/venv/bin/python scripts/qa_voices.py public/audio [--mark]
"""
import json
import os
import re
import sys
from difflib import SequenceMatcher
from pathlib import Path

AW = Path("/Users/clueone/Documents/prüfung test/.worktrees/deutsch-testtrainer/dtz-berufstrainer/.audio-work")
os.environ.setdefault("HF_HOME", str(AW / "huggingface"))
os.environ.setdefault("HF_HUB_OFFLINE", "1")

import librosa  # noqa: E402
from transformers import pipeline  # noqa: E402

NUM = {"null": "0"}


def norm(t: str) -> str:
    t = t.lower().replace("ß", "ss").replace("’", "'")
    t = re.sub(r"[^\w\s]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def main():
    out = Path(sys.argv[1])
    mark = "--mark" in sys.argv
    man_path = out / "manifest.json"
    manifest = json.loads(man_path.read_text())
    asr = pipeline("automatic-speech-recognition", model="openai/whisper-base", device="cpu")
    bad = []
    for i, (cid, m) in enumerate(manifest.items(), 1):
        f = out / f"{cid}.mp3"
        if not f.exists():
            continue
        audio, _ = librosa.load(str(f), sr=16000, mono=True)
        got = asr(audio, generate_kwargs={"language": "german", "task": "transcribe"})["text"]
        a, b = norm(m["text"]), norm(got)
        # цифры Whisper пишет цифрами — сравниваем без них по длине слов
        ratio = SequenceMatcher(None, a, b).ratio()
        words_extra = len(b.split()) - len(a.split())
        digits = bool(re.search(r"\d", b))
        ok = ratio >= 0.72 or (digits and abs(words_extra) <= 2 and ratio >= 0.45)
        too_long = m["sec"] > 1.2 + len(m["text"]) / 9  # подозрительно длинный клип (хвост/повтор)
        if not ok or too_long or words_extra > 3:
            bad.append(cid)
            print(f"BAD {cid}: {ratio:.2f} sec={m['sec']} | {m['text']} | {got}", flush=True)
            if mark:
                m["key"] = "redo"
                m["retry"] = m.get("retry", 0) + 1
        if i % 25 == 0:
            print(f"... {i}/{len(manifest)}", flush=True)
    if mark:
        man_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
    print(f"{len(bad)} bad of {len(manifest)}")


if __name__ == "__main__":
    main()
