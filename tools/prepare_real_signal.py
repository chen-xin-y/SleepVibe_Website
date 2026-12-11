#!/usr/bin/env python3
"""Make data/signal.json (section 04, "Signal chain") from a real SleepVibe recording.

Input: the lab CSV format (rel_time, abs_time, type, ch0..ch3, resp_value).
Rows with type "o" are geophone samples at 5120 Hz. Rows with type "r" are the
respiration belt (reference only; used here to check the sign of the breathing trace).

    uv run tools/prepare_real_signal.py data/up_excitation_on_volume18.csv

What it does, all on real samples:
  raw         the carrier channel (default ch1, the only one where the hum follows breathing)
  heart_band  the heart channel (default ch3, the cleanest heartbeat), 1-10 Hz band
  heart_clean envelope of that band, 2 Hz low-pass; beats = its peaks
  carrier     the exciter hum (55 Hz) band of the carrier channel
  envelope    Hilbert envelope of the hum, 0.7 Hz low-pass
  breath      envelope minus its mean, normalised

This recording has no body movement. With --sim-move START DUR a movement burst is
added on top, shaped like the real oscilloscope capture of a turn (fast rise, rail-to-rail
clipping, then ringing that dies out). The JSON then says so ("sim_move"), and the page
labels it.
"""
import argparse
import json

import numpy as np
from scipy import signal


def bp(x, fs, lo, hi, order=4):
    return signal.sosfiltfilt(signal.butter(order, [lo, hi], "bandpass", fs=fs, output="sos"), x)


def lp(x, fs, fc, order=2):
    return signal.sosfiltfilt(signal.butter(order, fc, fs=fs, output="sos"), x)


def movement_burst(n, fs, s, dur, seed=7):
    """Unit-free burst: huge during the move, then a decaying ring. Clip it later."""
    rng = np.random.default_rng(seed)
    t = np.arange(n) / fs
    a = np.zeros(n)
    rise = (t >= s - 0.35) & (t < s)
    a[rise] = 40 * np.exp((t[rise] - s) / 0.09)              # fast exponential lead-in
    hold = (t >= s) & (t < s + dur)
    a[hold] = 40 * (0.7 + 0.3 * np.abs(np.sin(t[hold] * 2.3)))
    tail = t >= s + dur
    a[tail] = 25 * np.exp(-(t[tail] - s - dur) / 0.42)        # ringing dies out
    osc = np.zeros(n)
    for f in (3.1, 4.4, 6.7, 9.2, 13.5):                      # broadband, irregular
        osc += rng.uniform(0.5, 1) * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.3) + 1.5 * np.sin(t * rng.uniform(1, 4)))
    ring = np.sin(2 * np.pi * 4.3 * t)                        # bed resonance in the tail
    w = np.clip((t - s - dur) / 0.4, 0, 1)
    osc = (1 - w) * osc / 2 + w * ring + rng.normal(0, 0.25, n)
    return a * osc


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv")
    ap.add_argument("--carrier-ch", default="ch1")
    ap.add_argument("--heart-ch", default="ch3", help="ch3 has the cleanest heartbeat; ch1 misses beats")
    ap.add_argument("--heart-band", type=float, nargs=2, default=[1.0, 10.0])
    ap.add_argument("--hum", type=float, default=55.0)
    ap.add_argument("--start", type=float, default=15.0)
    ap.add_argument("--dur", type=float, default=30.0)
    ap.add_argument("--out-fs", type=int, default=500)
    ap.add_argument("--sim-move", type=float, nargs=2, default=[20.6, 2.0], metavar=("START", "DUR"),
                    help="add a simulated movement burst (seconds into the window); --sim-move 0 0 for none")
    ap.add_argument("--stage", default="Light sleep")
    ap.add_argument("-o", "--out", default="data/signal.json")
    a = ap.parse_args()

    import csv
    rows = list(csv.DictReader(open(a.csv)))
    o = [r for r in rows if r["type"] == "o"]
    belt = np.array([[float(r["rel_time"]), float(r["resp_value"])] for r in rows if r["type"] == "r"])
    t_all = np.array([float(r["rel_time"]) for r in o])
    fs = round(1 / np.median(np.diff(t_all)))
    xc = np.array([float(r[a.carrier_ch]) for r in o]); xc -= xc.mean()
    xh = np.array([float(r[a.heart_ch]) for r in o]); xh -= xh.mean()

    carrier = bp(xc, fs, a.hum - 2, a.hum + 2)
    env = lp(np.abs(signal.hilbert(carrier)), fs, 0.7)
    hb = bp(xh, fs, *a.heart_band)
    hclean = lp(np.abs(signal.hilbert(hb)), fs, 2.0)

    i0, i1 = int(a.start * fs), int((a.start + a.dur) * fs)
    cut = slice(i0, i1)
    t = np.arange(i1 - i0) / fs
    raw, carrier, env, hb, hclean = (v[cut] for v in (xc, carrier, env, hb, hclean))
    # spectrum (Welch, 0.25 Hz bins, 0-70 Hz) of the heart channel: it shows both the heartbeat band and the 55 Hz hum.
    # dB, scaled 0..1 over a 60 dB range
    sf, sp = signal.welch(xh[cut], fs, nperseg=4 * fs)
    keep = sf <= 70
    sdb = 10 * np.log10(sp[keep] + 1e-20)
    spec = np.clip((sdb - (sdb.max() - 60)) / 60, 0, 1)

    # breathing sign: match the belt (breathing in = up)
    bt = np.interp(t + a.start, belt[:, 0], belt[:, 1])
    br = env - env.mean()
    if np.corrcoef(br, bt)[0, 1] < 0:
        br = -br
    mod = (env.max() - env.min()) / 2 / env.mean()

    # scale like the page expects (see js/signal.js draw scales)
    R_RAW, R_HB, R_CB = 2.3, 1.6, 1.75                       # rails = panel edges
    raw = raw / np.percentile(np.abs(raw), 99.9) * 0.65             # leave headroom: movement hits the rails
    hb = hb / np.percentile(np.abs(hb), 99.9)
    cs = np.percentile(np.abs(carrier), 99.9)
    carrier, env = carrier / cs * 0.75, env / cs * 0.75
    hclean = (hclean - np.percentile(hclean, 5)) / (np.percentile(hclean, 99.5) - np.percentile(hclean, 5)) * 0.9
    br = br / np.max(np.abs(br)) * 0.65

    moves, flag = [], np.zeros(len(t), bool)
    if a.sim_move[1] > 0:
        s, d = a.sim_move
        burst = movement_burst(len(t), fs, s, d)
        raw = raw + burst
        hb = hb + bp(burst, fs, *a.heart_band) * 0.8
        carrier = carrier + bp(burst, fs, 0.5, 60) * 0.6
        e = s + d + 1.3
        moves = [[round(s - 0.3, 2), round(e, 2)]]
        flag = (t >= s - 0.3) & (t <= e)
    raw, hb, carrier = np.clip(raw, -R_RAW, R_RAW), np.clip(hb, -R_HB, R_HB), np.clip(carrier, -R_CB, R_CB)

    pk, _ = signal.find_peaks(np.where(flag, 0, hclean), distance=int(0.7 * fs), prominence=0.07)
    beats = t[pk]
    hr = 60 / np.median(np.diff(beats))
    bpk, _ = signal.find_peaks(np.where(flag, np.nan, br), distance=int(2 * fs), prominence=0.3)
    rr = 60 / np.median(np.diff(t[bpk]))
    hclean[flag], env[flag], br[flag] = 0, 0, 0

    from fractions import Fraction
    fr = Fraction(a.out_fs, fs)
    rs = lambda v: signal.resample_poly(v, fr.numerator, fr.denominator)
    clip_after = lambda v, r: np.clip(rs(v), -r, r)
    data = {
        "real": True,
        "sim_move": bool(moves),
        "source": "Real recording · geophone · 30 s" + (" · movement simulated" if moves else ""),
        "fs": a.out_fs, "duration": a.dur, "hum_hz": a.hum, "heart_band_hz": [int(a.heart_band[0]), int(a.heart_band[1])],
        "raw": clip_after(raw, R_RAW), "heart_band": clip_after(hb, R_HB), "heart_clean": rs(hclean),
        "carrier_band": clip_after(carrier, R_CB), "envelope": rs(env), "breath": rs(br),
        "spectrum": {"df": float(sf[1] - sf[0]), "fmax": 70, "db01": [round(float(v), 3) for v in spec],
                     "bands": {"heart": [int(a.heart_band[0]), int(a.heart_band[1])], "hum": [a.hum - 2.5, a.hum + 2.5]},},
        "beats": [round(float(b), 3) for b in beats], "movement": moves,
        "hr": round(float(hr), 1), "rr": round(float(rr), 1), "stage": a.stage,
    }
    for k, v in data.items():
        if isinstance(v, np.ndarray):
            data[k] = [round(float(z), 3) for z in v]
    json.dump(data, open(a.out, "w"), separators=(",", ":"))
    print(f"wrote {a.out}: fs {fs}->{a.out_fs}, {len(beats)} beats, HR {data['hr']}, RR {data['rr']}, "
          f"hum modulation +/-{mod*100:.1f}%, movement {moves}")


if __name__ == "__main__":
    main()
