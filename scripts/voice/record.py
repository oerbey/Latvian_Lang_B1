"""Records the missing texts with the Latvian Piper voice Aivars. Runs in record-voice.yml.

Usage: node scripts/voice/texts.mjs --missing > jobs.json
       python scripts/voice/record.py jobs.json lv_LV-aivars-medium.onnx
"""

import json
import os
import subprocess
import sys
from itertools import pairwise

import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

# The voice learned from audio books, which are too fast for a learner.
WORD = SynthesisConfig(length_scale=1.15, noise_scale=0.5, noise_w_scale=0.5)
SENTENCE = SynthesisConfig(length_scale=1.2, sentence_silence=0.4)
SILENCE = 0.012
LOUDNESS = 0.11
PEAK = 0.89
LONGEST_PAUSE = 0.6


def polish(audio: np.ndarray, rate: int) -> np.ndarray:
    """Cut the silence around the speech and bring every recording to the same loudness."""
    window = rate // 100
    level = np.sqrt(np.convolve(audio**2, np.ones(window) / window, mode="same"))
    loud = np.flatnonzero(level > SILENCE)
    if not loud.size:
        raise ValueError("silent recording")
    # The voice sometimes stops in the middle of a sentence, so longer pauses are cut short.
    keep = np.ones(audio.size, dtype=bool)
    for start, end in pairwise(loud):
        extra = end - start - int(LONGEST_PAUSE * rate)
        if extra > 0:
            middle = (start + end) // 2
            keep[middle - extra // 2 : middle + extra // 2] = False
    keep[: max(0, loud[0] - rate // 25)] = False
    keep[loud[-1] + rate // 12 :] = False
    audio = audio[keep]
    rms = np.sqrt(np.mean(audio[np.abs(audio) > SILENCE] ** 2))
    audio = audio * min(LOUDNESS / rms, PEAK / np.abs(audio).max())
    fade = np.linspace(0, 1, rate // 200)
    audio[: fade.size] *= fade
    audio[-fade.size :] *= fade[::-1]
    return np.concatenate([np.zeros(rate // 20), audio, np.zeros(rate // 10)])


def encode(audio: np.ndarray, rate: int, file: str) -> None:
    pcm = (audio * 32767).astype("<i2").tobytes()
    command = f"ffmpeg -v error -y -f s16le -ar {rate} -ac 1 -i - -c:a libmp3lame -b:a 32k".split()
    subprocess.run([*command, "-map_metadata", "-1", file], input=pcm, check=True)


def main(jobs_file: str, model: str) -> None:
    with open(jobs_file, encoding="utf-8") as source:
        jobs = json.load(source)
    os.makedirs("assets/voice", exist_ok=True)
    voice = PiperVoice.load(model)
    pace = []
    for job in jobs:
        config = SENTENCE if job["sentence"] else WORD
        parts = []
        for chunk in voice.synthesize(job["text"], syn_config=config):
            rate = chunk.sample_rate
            pause = np.zeros(int(rate * (config.sentence_silence or 0)))
            parts += [chunk.audio_float_array.astype(np.float64), pause]
        audio = polish(np.concatenate(parts), rate)
        encode(audio, rate, job["file"])
        pace.append((audio.size / rate / len(job["text"]), audio.size / rate, job["text"]))
    print(f"{len(jobs)} recordings, {sum(seconds for _, seconds, _ in pace) / 60:.1f} minutes")
    # A recording far off the usual pace has probably lost or repeated a sound.
    pace.sort()
    for per_letter, seconds, text in pace[:15] + pace[-15:]:
        print(f"{per_letter:.3f} s per letter, {seconds:.2f} s: {text}")


if __name__ == "__main__":
    main(*sys.argv[1:])
