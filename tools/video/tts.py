# P11.T03: the video's voice, generated on a Colab GPU (D-053). tools/video/voice.mjs uploads a
# job file to /content/tts-job.json and runs this with `colab exec -f`, then downloads
# /content/tts-out.zip. Only narration text reaches Colab: no key, no .env, nothing personal.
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


def pip(*packages):
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-U", *packages], check=True)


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
if "kokoro" in engines:
    subprocess.run(["apt-get", "-qq", "install", "-y", "espeak-ng"], check=True)
    pip("kokoro", "misaki[en]")

import numpy as np  # noqa: E402
import soundfile as sf  # noqa: E402
import torch  # noqa: E402

# bf16 where the GPU has it (L4, A100); a T4 doesn't, so fp32 there. 1.7B in fp32 fits a T4.
dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float32
device = "cuda:0" if torch.cuda.is_available() else "cpu"
gpu = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu"
print(f"device {gpu}, dtype {dtype}", flush=True)

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)
models = {}


def qwen(engine):
    if engine not in models:
        from qwen_tts import Qwen3TTSModel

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


made = []
for voice in job["voices"]:
    os.makedirs(f"{OUT}/{voice['id']}", exist_ok=True)
    for line in job["lines"]:
        started = time.time()
        audio, sr = speak(voice, line["say"])
        audio = np.asarray(audio, dtype=np.float32)
        if not np.isfinite(audio).all() or np.abs(audio).max() < 1e-4:
            raise RuntimeError(f"{voice['id']}/{line['id']}: silent or broken audio")
        path = f"{OUT}/{voice['id']}/{line['id']}.wav"
        sf.write(path, audio, sr)
        seconds = len(audio) / sr
        made.append({"voice": voice["id"], "line": line["id"], "seconds": round(seconds, 3)})
        print(f"{voice['id']}/{line['id']}: {seconds:.1f} s in {time.time() - started:.1f} s", flush=True)

# Word times for captions and cues: faster-whisper on the same GPU, when the job asks.
if job.get("align"):
    pip("faster-whisper")
    from faster_whisper import WhisperModel

    whisper = WhisperModel(
        "small.en",
        device="cuda" if torch.cuda.is_available() else "cpu",
        compute_type="float16" if torch.cuda.is_available() else "int8",
    )
    for item in made:
        segments, _ = whisper.transcribe(
            f"{OUT}/{item['voice']}/{item['line']}.wav", language="en", word_timestamps=True
        )
        item["words"] = [
            {"w": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)}
            for seg in segments
            for w in seg.words
        ]
        print(f"aligned {item['line']}: {len(item['words'])} words", flush=True)

manifest = {
    "gpu": gpu,
    "dtype": str(dtype),
    "models": {e: QWEN.get(e, "hexgrad/Kokoro-82M") for e in sorted(engines)},
    "versions": {
        p: version(p) for p in ["qwen-tts", "kokoro", "torch", "transformers", "faster-whisper"]
    },
    "voices": [{k: v for k, v in voice.items() if k != "prompt"} for voice in job["voices"]],
    "made": made,
}
with open(f"{OUT}/manifest.json", "w") as f:
    json.dump(manifest, f, indent=2)
shutil.make_archive("/content/tts-out", "zip", OUT)
print("wrote /content/tts-out.zip", flush=True)
