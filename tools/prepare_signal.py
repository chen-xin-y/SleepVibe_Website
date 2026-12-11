#!/usr/bin/env python3
"""Turn a raw geophone recording into data/signal.json for the
"From noise to sleep" section of the SleepVibe page.

Usage
-----
    uv run tools/prepare_signal.py RAW_FILE --fs 1000 --start 3600 \
        --stage "Light sleep" -o data/signal.json

RAW_FILE can be:
  * .npy   1-D array of geophone samples
  * .csv / .txt  one column of samples, or several columns (pick one with --col)
  * .wav   mono or first channel

Pick a 30 s window (--start, --dur) that contains a few clear breaths and,
ideally, one short movement so the last step has something to flag.

The filter settings below are reasonable defaults, NOT the paper's exact
pipeline. Change --heart-band / --hum-freq / --hum-bw / --breath-lp to match
what SleepVibe really uses.

Dependencies are in pyproject.toml (run with `uv run`).
"""
import argparse
import json
import sys

import numpy as np
from scipy import signal


def load(path, col, fs_arg):
    if path.endswith(".npy"):
        x = np.load(path)
    elif path.endswith(".wav"):
        from scipy.io import wavfile
        fs_wav, x = wavfile.read(path)
        fs_arg = fs_arg or fs_wav
        if x.ndim > 1:
            x = x[:, 0]
    else:
        x = np.genfromtxt(path, delimiter=None if path.endswith(".txt") else ",", comments="#")
        if x.ndim > 1:
            x = x[:, col]
        x = x[~np.isnan(x)]
    if x.ndim > 1:
        x = x[:, col]
    if not fs_arg:
        sys.exit("Please give the sampling rate with --fs")
    return x.astype(float), float(fs_arg)


def bandpass(x, fs, lo, hi, order=4):
    sos = signal.butter(order, [lo, hi], btype="band", fs=fs, output="sos")
    return signal.sosfiltfilt(sos, x)


def lowpass(x, fs, fc, order=4):
    sos = signal.butter(order, fc, btype="low", fs=fs, output="sos")
    return signal.sosfiltfilt(sos, x)


def norm(x, scale=1.0):
    m = np.max(np.abs(x)) or 1.0
    return x / m * scale


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("raw")
    ap.add_argument("--fs", type=float, help="sampling rate of the raw file (Hz)")
    ap.add_argument("--col", type=int, default=0, help="column to use for CSV input")
    ap.add_argument("--start", type=float, default=0.0, help="window start (s)")
    ap.add_argument("--dur", type=float, default=30.0, help="window length (s)")
    ap.add_argument("--heart-band", type=float, nargs=2, default=[5.0, 15.0])
    ap.add_argument("--hum-freq", type=float, default=20.0, help="exciter frequency (Hz)")
    ap.add_argument("--hum-bw", type=float, default=3.0, help="half bandwidth around the hum (Hz)")
    ap.add_argument("--breath-lp", type=float, default=0.7, help="low-pass on the hum envelope (Hz)")
    ap.add_argument("--invert-breath", action="store_true", help="flip the breathing trace")
    ap.add_argument("--movement", type=float, nargs=2, action="append",
                    help="movement window in seconds relative to --start (repeatable); default: auto-detect")
    ap.add_argument("--stage", default="Light sleep", help="stage label shown in the last step")
    ap.add_argument("--source", default="Geophone under the chest · 30 s window")
    ap.add_argument("--out-fs", type=float, default=200.0, help="sample rate stored in the JSON")
    ap.add_argument("-o", "--out", default="data/signal.json")
    a = ap.parse_args()

    x, fs = load(a.raw, a.col, a.fs)
    pad = int(2 * fs)  # filter on a slightly longer segment to avoid edge effects
    i0 = int(a.start * fs)
    i1 = i0 + int(a.dur * fs)
    lo, hi = max(0, i0 - pad), min(len(x), i1 + pad)
    seg = signal.detrend(x[lo:hi])
    cut = slice(i0 - lo, i0 - lo + (i1 - i0))

    heart_band = bandpass(seg, fs, *a.heart_band)
    heart_env = lowpass(np.abs(signal.hilbert(heart_band)), fs, 3.0)
    carrier = bandpass(seg, fs, a.hum_freq - a.hum_bw, a.hum_freq + a.hum_bw)
    envelope = lowpass(np.abs(signal.hilbert(carrier)), fs, a.breath_lp)

    raw, heart_band, heart_env, carrier, envelope = (v[cut] for v in (seg, heart_band, heart_env, carrier, envelope))
    t = np.arange(len(raw)) / fs

    # movement: manual windows, or 1 s RMS above 4x the median
    if a.movement:
        moves = [[float(s), float(e)] for s, e in a.movement]
    else:
        win = int(fs)
        rms = np.sqrt(np.convolve(raw ** 2, np.ones(win) / win, mode="same"))
        mask = rms > 4 * np.median(rms)
        moves, start = [], None
        for i, m in enumerate(mask):
            if m and start is None:
                start = i
            if not m and start is not None:
                if i - start > 0.3 * fs:
                    moves.append([round(start / fs, 2), round(i / fs, 2)])
                start = None
        if start is not None:
            moves.append([round(start / fs, 2), round(len(mask) / fs, 2)])
    in_move = np.zeros(len(raw), bool)
    for s, e in moves:
        in_move[(t >= s) & (t <= e)] = True

    # beats and rates (ignoring movement)
    he = heart_env.copy()
    he[in_move] = 0
    peaks, _ = signal.find_peaks(he, distance=int(0.4 * fs), prominence=0.3 * np.percentile(he, 95))
    beats = t[peaks]
    hr = float(60.0 / np.median(np.diff(beats))) if len(beats) > 2 else None
    br = envelope - np.mean(envelope[~in_move]) if (~in_move).any() else envelope - envelope.mean()
    if a.invert_breath:
        br = -br
    f, p = signal.periodogram(np.where(in_move, 0, br), fs)
    band = (f > 0.1) & (f < 0.6)
    rr = float(f[band][np.argmax(p[band])] * 60) if band.any() else None

    # resample for the page
    out_fs = min(a.out_fs, fs)
    def rs(v):
        if out_fs == fs:
            return v
        from fractions import Fraction
        fr = Fraction(out_fs / fs).limit_denominator(1000)
        return signal.resample_poly(v, fr.numerator, fr.denominator)

    c_scale = np.max(np.abs(carrier)) or 1.0
    data = {
        "real": True,
        "source": a.source,
        "fs": out_fs,
        "duration": a.dur,
        "raw": norm(rs(raw)),
        "heart_band": norm(rs(heart_band)),
        "heart_clean": norm(rs(heart_env), 0.9),
        "carrier_band": rs(carrier) / c_scale,
        "envelope": rs(envelope) / c_scale,
        "breath": norm(rs(br), 0.85),
        "beats": [round(float(b), 3) for b in beats],
        "movement": moves,
        "hr": round(hr, 1) if hr else None,
        "rr": round(rr, 1) if rr else None,
        "stage": a.stage,
    }
    for k, v in data.items():
        if isinstance(v, np.ndarray):
            data[k] = [round(float(z), 3) for z in v]
    with open(a.out, "w") as fh:
        json.dump(data, fh, separators=(",", ":"))
    print(f"wrote {a.out}: {len(data['raw'])} samples @ {out_fs:g} Hz, "
          f"{len(beats)} beats, HR={data['hr']}, RR={data['rr']}, movement={moves}")


if __name__ == "__main__":
    main()
