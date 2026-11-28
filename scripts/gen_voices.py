"""Бесплатная локальная озвучка (Chatterbox Multilingual) для Kassen-Trainer.

Использует уже установленное окружение и голоса из проекта «prüfung test» (только чтение).
Вход: JSON-список [{"id": "...", "text": "...", "voice": "M1|M2|F1|F2"}].
Выход: <out>/<id>.mp3 + <out>/manifest.json. Уже готовые клипы с тем же текстом пропускаются.

Запуск:  $PRUEF/.audio-work/venv/bin/python scripts/gen_voices.py lines.json public/audio
"""
import hashlib
import json
import logging
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from unittest.mock import patch

PRUEF = Path("/Users/clueone/Documents/prüfung test/.worktrees/deutsch-testtrainer/dtz-berufstrainer")
AW = PRUEF / ".audio-work"
os.environ.setdefault("HF_HOME", str(AW / "huggingface"))
os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
MODEL_REVISION = "5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18"
DEVICE = os.environ.get("TTS_DEVICE", "cpu")
REFS = {k: PRUEF / v for k, v in json.loads((AW / "references/four-voices.json").read_text()).items()}


def main():
    lines = json.loads(Path(sys.argv[1]).read_text())
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    man_path = out / "manifest.json"
    manifest = json.loads(man_path.read_text()) if man_path.exists() else {}

    def key(l):
        return hashlib.sha1(f"{l['voice']}|{l['text']}".encode()).hexdigest()[:12]

    todo = [l for l in lines if manifest.get(l["id"], {}).get("key") != key(l) or not (out / f"{l['id']}.mp3").exists()]
    print(f"{len(lines)} lines, {len(todo)} to generate", flush=True)
    if not todo:
        return

    import torch
    import soundfile as sf
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    from chatterbox.models.tokenizers import tokenizer as tokenizer_module
    from huggingface_hub import snapshot_download

    torch.set_num_threads(6)
    model_path = snapshot_download(repo_id="ResembleAI/chatterbox", revision=MODEL_REVISION,
                                   allow_patterns=["ve.pt", "t3_mtl23ls_v2.safetensors", "s3gen.pt", "grapheme_mtl_merged_expanded_v1.json", "conds.pt", "Cangjie5_TC.json"])
    original_load = torch.load

    def load_on_cpu(*a, **kw):
        kw["map_location"] = "cpu"
        return original_load(*a, **kw)

    def no_chinese(_t):
        raise ValueError("German only")

    with patch.object(torch, "load", load_on_cpu), patch.object(tokenizer_module, "ChineseCangjieConverter", lambda _p: no_chinese):
        model = ChatterboxMultilingualTTS.from_local(model_path, device=DEVICE)

    # проверка каждого клипа локальным Whisper: повторы, «хвосты», чужие слова → другой seed
    import librosa
    import re as _re
    from difflib import SequenceMatcher
    from transformers import pipeline as hf_pipeline
    asr = hf_pipeline("automatic-speech-recognition", model="openai/whisper-base", device="cpu")

    def norm(t):
        t = t.lower().replace("ß", "ss")
        t = _re.sub(r"[^\w\s]", " ", t)
        return _re.sub(r"\s+", " ", t).strip()

    def qa(samples, text):
        audio = librosa.resample(samples.astype("float32"), orig_sr=model.sr, target_sr=16000)
        got = asr(audio, generate_kwargs={"language": "german", "task": "transcribe"})["text"]
        a, b = norm(text), norm(got)
        ratio = SequenceMatcher(None, a, b).ratio()
        digits = bool(_re.search(r"\d", b))
        extra = len(b.split()) - len(a.split())
        ok = (ratio >= 0.8 and extra <= 0) or (digits and abs(extra) <= 1 and ratio >= 0.45)
        return ok, ratio, got

    for n, l in enumerate(todo, 1):
        warnings = []

        class H(logging.Handler):
            def emit(self, r):
                m = r.getMessage()
                # «long_tail» срабатывает почти всегда в конце фразы; перегенерируем только при повторах
                if "alignment_repetition=tensor(True)" in m or "token_repetition=True" in m:
                    warnings.append(m)

        best, best_score, qa_ok, heard = None, -1.0, False, ""
        short = len(l["text"]) < 22
        for attempt in range(4):
            warnings.clear()
            h = H()
            logging.getLogger().addHandler(h)
            t0 = time.monotonic()
            retry = manifest.get(l["id"], {}).get("retry", 0)
            torch.manual_seed(1234 + attempt * 97 + retry * 7919 + int(hashlib.sha1(l["id"].encode()).hexdigest()[:6], 16))
            try:
                wav = model.generate(l["text"], language_id="de", audio_prompt_path=str(REFS[l["voice"]]),
                                     exaggeration=0.35 if short else 0.4, cfg_weight=0.5,
                                     temperature=0.6 if short else 0.8, repetition_penalty=2.0)
            finally:
                logging.getLogger().removeHandler(h)
            samples = wav.detach().cpu().squeeze().numpy()
            ok, score, got = qa(samples, l["text"])
            if score > best_score:
                best, best_score, heard = samples, score, got
            if ok:
                qa_ok = True
                best, heard = samples, got
                break
        with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
            sf.write(tmp.name, best, model.sr)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", tmp.name, "-af",
                            "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse",
                            "-ac", "1", "-ar", "24000", "-b:a", "40k", str(out / f"{l['id']}.mp3")], check=True)
        manifest[l["id"]] = {"key": key(l), "text": l["text"], "voice": l["voice"], "sec": round(len(best) / model.sr, 2),
                             "warnings": len(warnings), "retry": manifest.get(l["id"], {}).get("retry", 0),
                             "qa": "ok" if qa_ok else "best-effort", "heard": heard.strip()}
        man_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
        print(f"[{n}/{len(todo)}] {l['id']} {'OK' if qa_ok else 'BEST-EFFORT'} | {heard.strip()}", flush=True)


if __name__ == "__main__":
    main()
