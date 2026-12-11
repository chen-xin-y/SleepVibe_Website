#!/usr/bin/env python3
"""Build data/night.json for the "A night with SleepVibe" replay.

Input: a CSV with one row per 30 s epoch and these columns (header required):
    sleepvibe, eeg            stage per epoch (required)
    hr, rr                    heart rate (bpm) and breathing rate (per min), optional

Stages may be written as numbers (0 Awake, 1 REM, 2 Light, 3 Deep) or as
labels: W / Wake / Awake, R / REM, N1 / N2 / Light, N3 / Deep.

Usage:
    uv run tools/prepare_night.py night.csv --start 23:04 -o data/night.json
"""
import argparse
import csv
import json
import sys

MAP = {"0": 0, "w": 0, "wake": 0, "awake": 0,
       "1": 1, "r": 1, "rem": 1,
       "2": 2, "n1": 2, "n2": 2, "light": 2,
       "3": 3, "n3": 3, "n4": 3, "deep": 3}


def stage(v):
    k = str(v).strip().lower()
    if k not in MAP:
        sys.exit(f"Unknown stage label: {v!r}")
    return MAP[k]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv")
    ap.add_argument("--start", default="23:00", help="clock time of the first epoch, HH:MM")
    ap.add_argument("--epoch", type=int, default=30, help="epoch length in seconds")
    ap.add_argument("-o", "--out", default="data/night.json")
    a = ap.parse_args()

    sv, eeg, hr, rr = [], [], [], []
    with open(a.csv, newline="") as fh:
        for row in csv.DictReader(fh):
            row = {k.strip().lower(): v for k, v in row.items()}
            sv.append(stage(row["sleepvibe"]))
            eeg.append(stage(row["eeg"]))
            if row.get("hr"):
                hr.append(round(float(row["hr"]), 1))
            if row.get("rr"):
                rr.append(round(float(row["rr"]), 1))

    out = {"real": True, "start": a.start, "epoch_sec": a.epoch, "sleepvibe": sv, "eeg": eeg}
    if len(hr) == len(sv):
        out["hr"] = hr
    if len(rr) == len(sv):
        out["rr"] = rr
    with open(a.out, "w") as fh:
        json.dump(out, fh, separators=(",", ":"))
    agree = sum(x == y for x, y in zip(sv, eeg)) / len(sv)
    print(f"wrote {a.out}: {len(sv)} epochs ({len(sv) * a.epoch / 3600:.1f} h), epoch agreement {agree:.1%}")


if __name__ == "__main__":
    main()
