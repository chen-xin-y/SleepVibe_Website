# SleepVibe

**Sleep Stage Monitoring Through Active Bed-Frame Vibration**

*Proc. ACM IMWUT, Vol. 10, No. 4, Article 276 · December 2026*

Jiale Zhang, Shufeng Yin, Lingxiao Yang, Jisu Yim, Kaiyi Guo, Yuxuan Miao, Daniel Vena, Pei Zhang, Yiyue Luo, Junyi Zhu

University of Michigan · University of Washington · Brigham and Women's Hospital / Harvard Medical School

---

Your bed is the one thing that stays with you all night. It feels every heartbeat, every breath, every restless turn. **SleepVibe** turns an ordinary bed frame into a sleep tracker: no wearables, no cameras, nothing you can feel.

## How it works

A bed frame already carries three signals:

- **Heartbeat** (~10 Hz): tiny jolts travel from your chest into the frame.
- **Breathing** (~0.2 Hz): each breath slowly shifts your weight toward the foot of the bed.
- **Movement** (broadband): turning over sends big, sudden shakes through the whole bed.

Heartbeat and movement can be heard passively. Breathing is too slow for vibration sensors to hear, so SleepVibe gently **hums the bed** at 55 Hz, too softly to feel, and listens to how your shifting weight changes the hum. From these signals it classifies each 30-second window into a sleep stage: Awake, REM, Light, or Deep.

## Hardware

Just a few parts clipped onto the slatted frame you already own. Nothing is replaced.

- **Amplifier bracket**: clips onto a slat and makes heartbeat jolts bigger.
- **Geophone** (SM-24): an earthquake sensor sitting on the bracket's shelf.
- **Sound exciter**: stuck under the same slat, hums it too softly to feel.

## Results

136 hours of real sleep in a bedroom (19 nights), plus 26 more sleepers in a second study.

| | |
|---|---|
| **78%** | Four-stage sleep classification (balanced accuracy vs. a consumer EEG headband), 11 points above mmWave radar |
| **4×** | More accurate heart rate than mmWave radar: 3.3 bpm vs. 12.1 bpm error |
| **0** | Overnight sleepers who noticed the vibration |

It works through blankets, in any sleeping posture, and through mattresses up to 14 in thick.

## Paper

- Paper PDF: *to appear*
- ACM Digital Library: *to appear* (DOI [10.1145/3857933](https://doi.org/10.1145/3857933))

```bibtex
@article{zhang2026sleepvibe,
  author    = {Zhang, Jiale and Yin, Shufeng and Yang, Lingxiao and Yim, Jisu and Guo, Kaiyi and Miao, Yuxuan and Vena, Daniel and Zhang, Pei and Luo, Yiyue and Zhu, Junyi},
  title     = {SleepVibe: Sleep Stage Monitoring Through Active Bed-Frame Vibration},
  journal   = {Proc. ACM Interact. Mob. Wearable Ubiquitous Technol.},
  volume    = {10},
  number    = {4},
  articleno = {276},
  year      = {2026},
  month     = dec,
  doi       = {10.1145/3857933}
}
```

## Acknowledgments

Supported in part by NSF Awards 2409138 and 2412522, and NIH NHLBI award R01HL180582.

---

<sub>This repository hosts the SleepVibe project page (plain HTML/CSS/JS, served by GitHub Pages).</sub>
