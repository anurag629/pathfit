# P11.T03: the video's voice, generated on a Colab GPU (D-053). tools/video/voice.mjs uploads this
# file and a job file (/content/tts-job.json), starts this as its own process on the VM, polls its
# log, then downloads /content/tts-out.zip. Only narration text reaches Colab: no key, no .env,
# nothing personal.
#
# Job file:
#   {"voices": [{"id": "ryan", "engine": "qwen-custom", "speaker": "Ryan", "instruct": "..."},
#               {"id": "designed", "engine": "qwen-design", "instruct": "a voice description"},
#               {"id": "cloned", "engine": "qwen-clone", "ref_audio": "/content/ref.wav",
#                "ref_text": "what ref.wav says"},
#               {"id": "heart", "engine": "kokoro", "voice": "af_heart"}],
#    "lines": [{"id": "b1-similarity", "say": "..."}]}
#
# Every voice reads every line. Output: tts-out.zip holding <voice>/<line>.wav and manifest.json
# (models, package versions, sample rates). Models: Qwen3-TTS 12Hz 1.7B (Apache-2.0), with
# Kokoro-82M (Apache-2.0) as the fallback.
import json
import os
import shutil
import subprocess
import sys
import time

JOB = "/content/tts-job.json"
OUT = "/content/tts-out"
QWEN = {
    "qwen-custom": "Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice",
    "qwen-design": "Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign",
    "qwen-clone": "Qwen/Qwen3-TTS-12Hz-1.7B-Base",
}


def pip(*packages, timeout=None):
    subprocess.run(
        [sys.executable, "-m", "pip", "install", "-q", "-U", *packages], check=True, timeout=timeout
    )


def version(name):
    from importlib.metadata import PackageNotFoundError
    from importlib.metadata import version as v

    try:
        return v(name)
    except PackageNotFoundError:
        return None


with open(JOB) as f:
    job = json.load(f)
engines = {voice["engine"] for voice in job["voices"]}

pip("soundfile")
if engines & set(QWEN):
    pip("qwen-tts")
skipped = []
if "kokoro" in engines:
    # Kokoro is the audition's fallback voice. If it won't install on this runtime's Python, the
    # audition goes on without it and the manifest says why.
    try:
        subprocess.run(["apt-get", "-qq", "install", "-y", "espeak-ng"], check=True)
        # pip can spend many minutes backtracking before it gives up, so it gets five.
        pip("kokoro", "misaki[en]", timeout=300)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as error:
        reason = f"kokoro didn't install on Python {sys.version.split()[0]}: {error}"
        print(reason, flush=True)
        skipped = [
            {"voice": v["id"], "reason": reason} for v in job["voices"] if v["engine"] == "kokoro"
        ]
        job["voices"] = [v for v in job["voices"] if v["engine"] != "kokoro"]
        engines.discard("kokoro")
if not job["voices"]:
    raise RuntimeError("no voice in the job could be set up")

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
import torch  # noqa: E402

# bf16 where the GPU has it natively (compute 8.0 and up: L4, A100); a T4 (7.5) only emulates it,
# which torch's is_bf16_supported() counts as support, so fp32 there. 1.7B in fp32 fits a T4.
native_bf16 = torch.cuda.is_available() and torch.cuda.get_device_capability(0)[0] >= 8
dtype = torch.bfloat16 if native_bf16 else torch.float32
device = "cuda:0" if torch.cuda.is_available() else "cpu"
gpu = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu"
print(f"device {gpu}, dtype {dtype}", flush=True)

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)
models = {}


def qwen(engine):
    if engine not in models:
        from qwen_tts import Qwen3TTSModel

        # One model on the GPU at a time: two 1.7B models in fp32 don't fit a T4's 15 GB.
        models.clear()
        torch.cuda.empty_cache()
        models[engine] = Qwen3TTSModel.from_pretrained(
            QWEN[engine], device_map=device, dtype=dtype, attn_implementation="sdpa"
        )
    return models[engine]


def kokoro():
    if "kokoro" not in models:
        from kokoro import KPipeline

        models["kokoro"] = KPipeline(lang_code="a")
    return models["kokoro"]


def speak(voice, text):
    engine = voice["engine"]
    if engine == "qwen-custom":
        wavs, sr = qwen(engine).generate_custom_voice(
            text=text,
            language="English",
            speaker=voice["speaker"],
            instruct=voice.get("instruct", ""),
        )
        return wavs[0], sr
    if engine == "qwen-design":
        wavs, sr = qwen(engine).generate_voice_design(
            text=text, language="English", instruct=voice["instruct"]
        )
        return wavs[0], sr
    if engine == "qwen-clone":
        model = qwen(engine)
        if "prompt" not in voice:
            voice["prompt"] = model.create_voice_clone_prompt(
                ref_audio=voice["ref_audio"], ref_text=voice["ref_text"]
            )
        wavs, sr = model.generate_voice_clone(
            text=text, language="English", voice_clone_prompt=voice["prompt"]
        )
        return wavs[0], sr
    if engine == "kokoro":
        parts = [audio for _, _, audio in kokoro()(text, voice=voice["voice"], speed=1.0)]
        return np.concatenate([np.asarray(p) for p in parts]), 24000
    raise ValueError(f"unknown engine {engine}")


# Word times for captions and cues: faster-whisper, when the job asks. On the CPU, because its
# GPU backend (CTranslate2) needs CUDA 12's cuBLAS and Colab's runtime is on CUDA 13. small.en
# in int8 on two cores aligns a 15 s line in about 10 s.
whisper = None
if job.get("align"):
    pip("faster-whisper")
    from math import gcd

    from faster_whisper import WhisperModel
    from scipy.signal import resample_poly

    whisper = WhisperModel("small.en", device="cpu", compute_type="int8", cpu_threads=os.cpu_count())


def heard(audio, sr):
    """What Whisper hears, word by word with times. It gets the samples, not a path: it opens
    files through PyAV, and the PyAV on Colab no longer takes an argument it passes."""
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    step = gcd(16000, sr)
    audio = resample_poly(audio, 16000 // step, sr // step).astype(np.float32)
    segments, _ = whisper.transcribe(audio, language="en", word_timestamps=True)
    return [
        {"w": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)}
        for seg in segments
        for w in seg.words
    ]


def words_of(text):
    return [w for w in "".join(c if c.isalnum() else " " for c in text.lower()).split() if w]


def starts_clean(words, say):
    """The model sometimes makes a sound before the first word (a laugh, an "ugh"). Then the
    first word Whisper hears isn't one of the line's first three."""
    first = words_of(words[0]["w"]) if words else []
    return bool(first) and first[0] in words_of(say)[:3]


TRIES = 3
made = []
for voice in job["voices"]:
    os.makedirs(f"{OUT}/{voice['id']}", exist_ok=True)
    for line in job["lines"]:
        for attempt in range(1, TRIES + 1):
            started = time.time()
            audio, sr = speak(voice, line["say"])
            audio = np.asarray(audio, dtype=np.float32)
            if not np.isfinite(audio).all() or np.abs(audio).max() < 1e-4:
                raise RuntimeError(f"{voice['id']}/{line['id']}: silent or broken audio")
            seconds = len(audio) / sr
            print(
                f"{voice['id']}/{line['id']}: {seconds:.1f} s in {time.time() - started:.1f} s",
                flush=True,
            )
            words = heard(audio, sr) if whisper else None
            if words is None or starts_clean(words, line["say"]) or attempt == TRIES:
                break
            first = words[0]["w"] if words else "nothing"
            print(f"{voice['id']}/{line['id']}: heard {first!r} first, voicing it again", flush=True)
        sf.write(f"{OUT}/{voice['id']}/{line['id']}.wav", audio, sr)
        item = {"voice": voice["id"], "line": line["id"], "seconds": round(seconds, 3)}
        if words is not None:
            item["words"] = words
            item["tries"] = attempt
            item["clean_start"] = starts_clean(words, line["say"])
        made.append(item)

manifest = {
    "gpu": gpu,
    "dtype": str(dtype),
    "models": {e: QWEN.get(e, "hexgrad/Kokoro-82M") for e in sorted(engines)},
    "versions": {
        p: version(p) for p in ["qwen-tts", "kokoro", "torch", "transformers", "faster-whisper"]
    },
    "voices": [{k: v for k, v in voice.items() if k != "prompt"} for voice in job["voices"]],
    "skipped": skipped,
    "made": made,
}
with open(f"{OUT}/manifest.json", "w") as f:
    json.dump(manifest, f, indent=2)
shutil.make_archive("/content/tts-out", "zip", OUT)
print("wrote /content/tts-out.zip", flush=True)
