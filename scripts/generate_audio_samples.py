#!/usr/bin/env python3
"""
Generates sculpted, multi-layered Ogg Vorbis (.ogg) audio sample assets for Driftspire
into assets/audio/*.ogg using pure Python PCM synthesis + ffmpeg libvorbis encoding.
"""

import math
import random
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "audio"
FFMPEG_BIN = "/opt/homebrew/bin/ffmpeg"
SAMPLE_RATE = 48000


def env_ad(t, dur, attack=0.008, power=2.0):
    if t < 0 or t > dur:
        return 0.0
    if t < attack:
        return t / max(1e-6, attack)
    rem = (dur - t) / max(1e-6, dur - attack)
    return max(0.0, rem) ** power


def write_ogg(name: str, samples: list[float]):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    peak = max((abs(s) for s in samples), default=1.0)
    scale = 0.88 / max(1.0, peak)
    pcm = bytearray()
    for s in samples:
        v = max(-1.0, min(1.0, s * scale))
        pcm += struct.pack("<h", int(v * 32767))

    out_ogg = OUT_DIR / f"{name}.ogg"
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp:
        with wave.open(tmp.name, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SAMPLE_RATE)
            wf.writeframes(pcm)
        subprocess.run(
            [
                FFMPEG_BIN,
                "-y",
                "-loglevel",
                "error",
                "-i",
                tmp.name,
                "-c:a",
                "libopus",
                "-b:a",
                "64k",
                str(out_ogg),
            ],
            check=True,
        )
    print(f"Generated {out_ogg.relative_to(ROOT)} ({out_ogg.stat().st_size} bytes)")


def synth_samples(duration: float, fn, seed: int = 101):
    rng = random.Random(seed)
    n = int(SAMPLE_RATE * duration)
    return [fn(i / SAMPLE_RATE, duration, rng) for i in range(n)]


def build_all():
    # 1. bridge_place: masonry lock + harmonic stone click
    write_ogg(
        "bridge_place",
        synth_samples(
            0.22,
            lambda t, d, r: (
                0.7 * math.sin(2 * math.pi * (145 * math.exp(-t * 9) + 65) * t) * env_ad(t, 0.16, 0.004, 2.2)
                + 0.45 * math.sin(2 * math.pi * (420 + 180 * t) * t) * env_ad(t, 0.12, 0.002, 2.8)
                + 0.3 * (r.uniform(-1, 1)) * env_ad(t, 0.05, 0.001, 3.0)
            ),
            seed=11,
        ),
    )

    # 2. bridge_crumble: cracking stone + low tumbling rubble
    write_ogg(
        "bridge_crumble",
        synth_samples(
            0.48,
            lambda t, d, r: (
                0.65 * math.sin(2 * math.pi * (120 * math.exp(-t * 3.5) + 38) * t) * env_ad(t, d, 0.01, 1.5)
                + 0.5 * (r.uniform(-1, 1)) * env_ad(t, d, 0.005, 1.8) * (0.5 + 0.5 * math.sin(2 * math.pi * 24 * t))
                + 0.25 * math.sin(2 * math.pi * 210 * t) * env_ad(t, 0.09, 0.002, 2.5)
            ),
            seed=12,
        ),
    )

    # 3. structure_build: anvil strike + rising Aether harmonic
    write_ogg(
        "structure_build",
        synth_samples(
            0.34,
            lambda t, d, r: (
                0.6 * math.sin(2 * math.pi * 196 * t) * env_ad(t, 0.22, 0.003, 2.2)
                + 0.4 * math.sin(2 * math.pi * (293.66 + 110 * t) * t) * env_ad(t, d, 0.015, 1.8)
                + 0.3 * math.sin(2 * math.pi * 587.33 * t) * env_ad(t, 0.28, 0.01, 2.4)
                + 0.2 * (r.uniform(-1, 1)) * env_ad(t, 0.04, 0.001, 3.0)
            ),
            seed=13,
        ),
    )

    # 4. shard_chime: crystalline Aether Shard triad shimmer
    write_ogg(
        "shard_chime",
        synth_samples(
            0.36,
            lambda t, d, r: (
                0.5 * math.sin(2 * math.pi * 587.33 * t) * env_ad(t, d, 0.005, 2.0)
                + 0.4 * math.sin(2 * math.pi * 880.0 * t) * env_ad(t, d, 0.01, 2.2)
                + 0.3 * math.sin(2 * math.pi * 1174.66 * t) * env_ad(t, d * 0.85, 0.015, 2.5)
            ),
            seed=14,
        ),
    )

    # 5. combat_stone: heavy Basalt Mortar cannon thump + splash rumble
    write_ogg(
        "combat_stone",
        synth_samples(
            0.34,
            lambda t, d, r: (
                0.85 * math.sin(2 * math.pi * (170 * math.exp(-t * 11) + 42) * t) * env_ad(t, d, 0.003, 1.8)
                + 0.55 * (r.uniform(-1, 1)) * env_ad(t, 0.22, 0.002, 2.2)
            ),
            seed=15,
        ),
    )

    # 6. combat_wind: snappy twin Gale Repeater bolt whip
    write_ogg(
        "combat_wind",
        synth_samples(
            0.22,
            lambda t, d, r: (
                0.55 * math.sin(2 * math.pi * (820 * math.exp(-t * 12) + 220) * t) * env_ad(t, 0.11, 0.002, 2.2)
                + 0.5 * math.sin(2 * math.pi * (920 * math.exp(-max(0, t - 0.08) * 12) + 240) * max(0, t - 0.08))
                * env_ad(t - 0.08, 0.13, 0.002, 2.2)
                + 0.25 * (r.uniform(-1, 1)) * env_ad(t, d, 0.004, 2.0)
            ),
            seed=16,
        ),
    )

    # 7. combat_rain: crisp Hailcaster cryo-shard crackle
    write_ogg(
        "combat_rain",
        synth_samples(
            0.26,
            lambda t, d, r: (
                0.5 * math.sin(2 * math.pi * (1240 - 460 * t) * t) * env_ad(t, d, 0.003, 2.2)
                + 0.35 * math.sin(2 * math.pi * 1680 * t) * env_ad(t, 0.16, 0.002, 3.0)
                + 0.35 * (r.uniform(-1, 1)) * env_ad(t, 0.12, 0.002, 2.8)
            ),
            seed=17,
        ),
    )

    # 8. combat_thunder: Arc Pylon chain lightning crack + electric buzz
    write_ogg(
        "combat_thunder",
        synth_samples(
            0.32,
            lambda t, d, r: (
                0.65 * (r.uniform(-1, 1)) * env_ad(t, 0.18, 0.001, 2.2)
                + 0.45 * math.sin(2 * math.pi * (460 * math.exp(-t * 7) + 90) * t) * env_ad(t, d, 0.002, 1.8)
                + 0.3 * math.sin(2 * math.pi * 140 * t) * math.sin(2 * math.pi * 45 * t) * env_ad(t, d, 0.004, 1.5)
            ),
            seed=18,
        ),
    )

    # 9. warden_stun: descending ward shatter gong
    write_ogg(
        "warden_stun",
        synth_samples(
            0.55,
            lambda t, d, r: (
                0.65 * math.sin(2 * math.pi * (440 * math.exp(-t * 2.2) + 110) * t) * env_ad(t, d, 0.006, 1.5)
                + 0.35 * math.sin(2 * math.pi * (660 * math.exp(-t * 2.6) + 165) * t) * env_ad(t, d * 0.8, 0.005, 1.8)
                + 0.25 * (r.uniform(-1, 1)) * env_ad(t, 0.08, 0.001, 2.5)
            ),
            seed=19,
        ),
    )

    # 10. altar_binding: deep ceremonial Aether binding chord + sky thunder
    write_ogg(
        "altar_binding",
        synth_samples(
            0.85,
            lambda t, d, r: (
                0.55 * math.sin(2 * math.pi * 110.0 * t) * env_ad(t, d, 0.05, 1.3)
                + 0.4 * math.sin(2 * math.pi * (220.0 + 110.0 * t) * t) * env_ad(t, d, 0.08, 1.4)
                + 0.35 * math.sin(2 * math.pi * 329.63 * t) * env_ad(t, d, 0.1, 1.6)
                + 0.25 * math.sin(2 * math.pi * 440.0 * t) * env_ad(t, d, 0.14, 1.8)
                + 0.25 * (r.uniform(-1, 1)) * env_ad(t, 0.3, 0.02, 2.0)
            ),
            seed=20,
        ),
    )

    # 11. tech_unlock: ascending harmonic fanfare
    write_ogg(
        "tech_unlock",
        synth_samples(
            0.48,
            lambda t, d, r: (
                0.5 * math.sin(2 * math.pi * (329.63 if t < 0.15 else (440.0 if t < 0.30 else 659.25)) * t)
                * env_ad(t, d, 0.008, 1.6)
                + 0.3 * math.sin(2 * math.pi * 659.25 * t) * env_ad(t - 0.15, 0.33, 0.01, 1.8)
            ),
            seed=21,
        ),
    )

    # 12. spell_cast: sweeping Aspect surge
    write_ogg(
        "spell_cast",
        synth_samples(
            0.45,
            lambda t, d, r: (
                0.55 * math.sin(2 * math.pi * (220 + 520 * t) * t) * env_ad(t, d, 0.03, 1.5)
                + 0.4 * (r.uniform(-1, 1)) * env_ad(t, d, 0.04, 1.8)
            ),
            seed=22,
        ),
    )

    # 13. aerial_launch: sky barge/wing propulsion lift
    write_ogg(
        "aerial_launch",
        synth_samples(
            0.38,
            lambda t, d, r: (
                0.5 * math.sin(2 * math.pi * (160 + 260 * t) * t) * env_ad(t, d, 0.04, 1.6)
                + 0.45 * (r.uniform(-1, 1)) * env_ad(t, d, 0.05, 1.7)
            ),
            seed=23,
        ),
    )

    # --- Horizon G9: Bridge Stress & Collapse Layered Samples ---
    # 14. bridge_crack_light: subtle hairline masonry creak
    write_ogg(
        "bridge_crack_light",
        synth_samples(
            0.18,
            lambda t, d, r: (
                0.55 * math.sin(2 * math.pi * (520 - 160 * t) * t) * env_ad(t, 0.09, 0.002, 2.8)
                + 0.35 * (r.uniform(-1, 1)) * env_ad(t, 0.06, 0.001, 3.2)
            ),
            seed=24,
        ),
    )

    # 15. bridge_crack_medium: sharper fracture groan + pebble rattle
    write_ogg(
        "bridge_crack_medium",
        synth_samples(
            0.30,
            lambda t, d, r: (
                0.65 * math.sin(2 * math.pi * (290 * math.exp(-t * 4.0) + 110) * t) * env_ad(t, 0.22, 0.003, 2.0)
                + 0.45 * (r.uniform(-1, 1)) * env_ad(t, d, 0.004, 2.2) * (0.4 + 0.6 * abs(math.sin(2 * math.pi * 18 * t)))
            ),
            seed=25,
        ),
    )

    # 16. bridge_crack_heavy: deep structural split + straining grind
    write_ogg(
        "bridge_crack_heavy",
        synth_samples(
            0.42,
            lambda t, d, r: (
                0.75 * math.sin(2 * math.pi * (165 * math.exp(-t * 2.5) + 52) * t) * env_ad(t, d, 0.005, 1.5)
                + 0.55 * (r.uniform(-1, 1)) * env_ad(t, d, 0.004, 1.7) * (0.5 + 0.5 * math.sin(2 * math.pi * 30 * t))
                + 0.30 * math.sin(2 * math.pi * 380 * t) * env_ad(t, 0.14, 0.002, 2.6)
            ),
            seed=26,
        ),
    )

    # 17. bridge_collapse_snap: sharp final structural break
    write_ogg(
        "bridge_collapse_snap",
        synth_samples(
            0.24,
            lambda t, d, r: (
                0.85 * (r.uniform(-1, 1)) * env_ad(t, 0.07, 0.001, 2.5)
                + 0.70 * math.sin(2 * math.pi * (620 * math.exp(-t * 16) + 95) * t) * env_ad(t, 0.18, 0.001, 2.4)
            ),
            seed=27,
        ),
    )

    # 18. bridge_collapse_debris: cascading masonry & stone gravel tumble
    write_ogg(
        "bridge_collapse_debris",
        synth_samples(
            0.55,
            lambda t, d, r: (
                0.65 * (r.uniform(-1, 1)) * env_ad(t, d, 0.015, 1.4) * (0.45 + 0.55 * abs(math.sin(2 * math.pi * 14 * t)))
                + 0.35 * math.sin(2 * math.pi * (240 * math.exp(-t * 3.0) + 75) * t) * env_ad(t, d * 0.8, 0.01, 1.8)
            ),
            seed=28,
        ),
    )

    # 19. bridge_collapse_impact: deep low-end impact & Squall resonance
    write_ogg(
        "bridge_collapse_impact",
        synth_samples(
            0.60,
            lambda t, d, r: (
                0.90 * math.sin(2 * math.pi * (92 * math.exp(-t * 5.0) + 32) * t) * env_ad(t, d, 0.004, 1.4)
                + 0.40 * (r.uniform(-1, 1)) * env_ad(t, 0.32, 0.003, 2.0)
            ),
            seed=29,
        ),
    )

    # --- Horizon G10: Unit & Hauler Select, Hit, Death & Idle Loops ---
    # 20. select_warden: noble resonant chime
    write_ogg(
        "select_warden",
        synth_samples(
            0.26,
            lambda t, d, r: (
                0.55 * math.sin(2 * math.pi * 523.25 * t) * env_ad(t, d, 0.005, 2.0)
                + 0.40 * math.sin(2 * math.pi * 783.99 * t) * env_ad(t, d * 0.9, 0.012, 2.2)
            ),
            seed=30,
        ),
    )

    # 21. select_hauler: heavy stone-servo clunk + ready hum
    write_ogg(
        "select_hauler",
        synth_samples(
            0.24,
            lambda t, d, r: (
                0.65 * math.sin(2 * math.pi * (135 + 45 * t) * t) * env_ad(t, d, 0.006, 1.8)
                + 0.30 * (r.uniform(-1, 1)) * env_ad(t, 0.05, 0.002, 3.0)
            ),
            seed=31,
        ),
    )

    # 22. select_basalt_barge: deep basalt hull horn + lift pulse
    write_ogg(
        "select_basalt_barge",
        synth_samples(
            0.32,
            lambda t, d, r: (
                0.70 * math.sin(2 * math.pi * 98.0 * t) * env_ad(t, d, 0.02, 1.5)
                + 0.35 * math.sin(2 * math.pi * 146.83 * t) * env_ad(t, d, 0.03, 1.7)
            ),
            seed=32,
        ),
    )

    # 23. select_kestrel_wing: crisp wind-wing snap + high whistle
    write_ogg(
        "select_kestrel_wing",
        synth_samples(
            0.22,
            lambda t, d, r: (
                0.50 * math.sin(2 * math.pi * (680 + 360 * t) * t) * env_ad(t, d, 0.004, 2.2)
                + 0.35 * (r.uniform(-1, 1)) * env_ad(t, 0.14, 0.005, 2.2)
            ),
            seed=33,
        ),
    )

    # 24. select_sleet_drake: icy crystalline trill
    write_ogg(
        "select_sleet_drake",
        synth_samples(
            0.26,
            lambda t, d, r: (
                0.50 * math.sin(2 * math.pi * (940 + 120 * math.sin(2 * math.pi * 22 * t)) * t) * env_ad(t, d, 0.006, 2.0)
                + 0.30 * math.sin(2 * math.pi * 1410 * t) * env_ad(t, 0.16, 0.004, 2.5)
            ),
            seed=34,
        ),
    )

    # 25. select_ion_kite: electric arc chirp
    write_ogg(
        "select_ion_kite",
        synth_samples(
            0.24,
            lambda t, d, r: (
                0.50 * math.sin(2 * math.pi * (420 + 620 * t) * t) * env_ad(t, d, 0.003, 2.0)
                + 0.35 * (r.uniform(-1, 1)) * env_ad(t, 0.12, 0.002, 2.4)
            ),
            seed=35,
        ),
    )

    # 26. unit_hit_armor: heavy kinetic armor thud
    write_ogg(
        "unit_hit_armor",
        synth_samples(
            0.16,
            lambda t, d, r: (
                0.75 * math.sin(2 * math.pi * (180 * math.exp(-t * 14) + 55) * t) * env_ad(t, d, 0.002, 2.4)
                + 0.45 * (r.uniform(-1, 1)) * env_ad(t, 0.07, 0.001, 2.8)
            ),
            seed=36,
        ),
    )

    # 27. unit_hit_shield: crystalline Aether ward deflection ping
    write_ogg(
        "unit_hit_shield",
        synth_samples(
            0.20,
            lambda t, d, r: (
                0.55 * math.sin(2 * math.pi * (1120 - 240 * t) * t) * env_ad(t, d, 0.002, 2.5)
                + 0.35 * math.sin(2 * math.pi * 1680 * t) * env_ad(t, 0.12, 0.002, 3.0)
            ),
            seed=37,
        ),
    )

    # 28. unit_death: descending power-down + shatter
    write_ogg(
        "unit_death",
        synth_samples(
            0.44,
            lambda t, d, r: (
                0.70 * math.sin(2 * math.pi * (240 * math.exp(-t * 4.5) + 42) * t) * env_ad(t, d, 0.004, 1.6)
                + 0.55 * (r.uniform(-1, 1)) * env_ad(t, 0.28, 0.003, 1.9)
            ),
            seed=38,
        ),
    )

    # 29. loop_generator: seamless 1.0s warm Aether harmonic hum (integer cycles at 60/120/180 Hz)
    write_ogg(
        "loop_generator",
        synth_samples(
            1.0,
            lambda t, d, r: (
                0.42 * math.sin(2 * math.pi * 60.0 * t)
                + 0.25 * math.sin(2 * math.pi * 120.0 * t)
                + 0.14 * math.sin(2 * math.pi * 180.0 * t) * (0.7 + 0.3 * math.sin(2 * math.pi * 2.0 * t))
            ),
            seed=39,
        ),
    )

    # 30. loop_barge: seamless 1.0s deep sky-barge thruster lift drone (integer cycles at 48/96 Hz)
    write_ogg(
        "loop_barge",
        synth_samples(
            1.0,
            lambda t, d, r: (
                0.48 * math.sin(2 * math.pi * 48.0 * t)
                + 0.26 * math.sin(2 * math.pi * 96.0 * t) * (0.75 + 0.25 * math.sin(2 * math.pi * 3.0 * t))
                + 0.08 * (r.uniform(-1, 1))
            ),
            seed=40,
        ),
    )

    # 31. loop_hauler: seamless 1.0s rhythmic mechanical-stone locomotion hum (integer cycles at 72/144 Hz)
    write_ogg(
        "loop_hauler",
        synth_samples(
            1.0,
            lambda t, d, r: (
                0.38 * math.sin(2 * math.pi * 72.0 * t) * (0.65 + 0.35 * math.sin(2 * math.pi * 4.0 * t))
                + 0.18 * math.sin(2 * math.pi * 144.0 * t)
            ),
            seed=41,
        ),
    )

    # --- Horizon G13: Storm & Lightning Fidelity Audio ---
    # 32. squall_thunder: crisp lightning crack + deep rolling thunderclap
    write_ogg(
        "squall_thunder",
        synth_samples(
            1.15,
            lambda t, d, r: (
                0.85 * (r.uniform(-1, 1)) * env_ad(t, 0.14, 0.001, 2.4)
                + 0.80 * math.sin(2 * math.pi * (86 * math.exp(-t * 2.1) + 28) * t) * env_ad(t, d, 0.015, 1.3)
                + 0.50 * (r.uniform(-1, 1)) * env_ad(t - 0.08, d - 0.08, 0.04, 1.5) * (0.55 + 0.45 * math.sin(2 * math.pi * 6.5 * t))
            ),
            seed=42,
        ),
    )

    # 33. squall_funnel_wind: sweeping howling sky-funnel gust
    write_ogg(
        "squall_funnel_wind",
        synth_samples(
            0.85,
            lambda t, d, r: (
                0.60 * (r.uniform(-1, 1)) * env_ad(t, d, 0.14, 1.4)
                + 0.45 * math.sin(2 * math.pi * (190 + 180 * math.sin(math.pi * t / d)) * t) * env_ad(t, d, 0.16, 1.5)
            ),
            seed=43,
        ),
    )


if __name__ == "__main__":
    build_all()
