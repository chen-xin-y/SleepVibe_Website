# SleepVibe 项目网站

IMWUT 2026 论文 *SleepVibe: Sleep Stage Monitoring Through Active Bed-Frame Vibration* 的单页项目网站。纯 HTML / CSS / JS，没有构建步骤，可以直接放到 GitHub Pages。

## 本地预览

```bash
cd SleepVibe-Page
uv sync                              # 第一次运行：创建 .venv，安装 numpy / scipy
uv run python -m http.server 8000
# 浏览器打开 http://localhost:8000
```

直接双击 `index.html` 也能看，但浏览器会拦截读取 `data/*.json`，此时页面会自动用示例数据。

## 页面结构

| # | 板块 | 文件 | 说明 |
|---|------|------|------|
| 1 | Hero | `index.html`, `js/main.js` | 背景视频 + 右侧实时读数（示意） |
| 2 | Your bed is listening | `js/main.js` | 三张卡片，波形循环动画 |
| 3 | Feel the bed breathe | `js/breathe.js` | 原理交互动画：激振、按住呼吸、翻身、睡眠阶段滑块 |
| 3b | From noise to sleep | `js/signal.js` | 滚动驱动，每一步信号更清晰 |
| 4 | A night with SleepVibe | `js/night.js` | 整晚睡眠图回放，可拖动 / 自动回放 |
| 5 | Invisible by design | `index.html` | 六个图标格子 |
| 6 | Inside the bed | `js/assembly.js` | 滚动组装床架，每一步加一个部件 |
| 7 | By the numbers | `index.html`, `js/main.js` | 四个大数字，进入视口时计数 |
| 8 | What's next + Paper | `index.html`, `js/main.js` | 团队、论文按钮、BibTeX 一键复制 |

## 需要替换的占位内容

把文件放到对应路径即可，页面会自动用上，不需要改代码（除非特别注明）。

| 内容 | 放在哪里 | 备注 |
|------|---------|------|
| Hero 循环视频 | `assets/video/hero-loop.mp4`（可选再加 `.webm`）| 8–10 秒，静音，建议 1920×1080、< 8 MB |
| Hero 视频封面 | `assets/video/hero-poster.jpg` | 视频第一帧 |
| 项目视频 | 改 `js/main.js` 顶部的 `VIDEO_URL` | YouTube embed 链接或本地 mp4 |
| 论文 PDF | `assets/paper/SleepVibe_IMWUT2026.pdf` | |
| 作者头像 | `assets/team/<名字>.jpg` | 文件名见 `js/main.js` 的 `TEAM`；同处可填个人主页链接 |
| 学校 / 实验室 Logo | `assets/logos/` | 然后把 `index.html` 页脚的 `logo-slot` 换成 `<img>` |
| 真实安装照片 | `assets/img/install-photo.jpg` | 在“Inside the bed”最后一步出现 |
| Blender 组装序列帧 | `assets/assembly/frame_0001.webp` … | 然后把 `js/assembly.js` 的 `FRAME_COUNT` 改成帧数 |
| 分享卡片图 | `assets/img/og-cover.jpg` | 1200×630 |
| 信号数据 | `data/signal.json` | 见下文 |
| 整晚睡眠数据 | `data/night.json` | 见下文 |

## 数据

两个数据板块在没有真实数据时会显示示例数据，并在角落标注 “Sample · real data coming soon”。放入 JSON 后该标注自动消失。

### From noise to sleep → `data/signal.json`

现在用的是真实数据 `data/up_excitation_on_volume18.csv`（5120 Hz，ch1 = 55 Hz 激振载波，ch3 = 心跳）：

```bash
uv run tools/prepare_real_signal.py data/up_excitation_on_volume18.csv
```

- 这段录音里没有体动，所以脚本默认在 20.6 s 处叠加一段**模拟**体动（按真实示波器录像的形状：快速上升、满幅削顶、振铃衰减），网页上会标 “MOVEMENT · SIMULATED”。有真实体动数据后用 `--sim-move 0 0` 关掉
- 换通道：`--carrier-ch`、`--heart-ch`；换窗口：`--start`

旧的通用脚本（单通道）：

用原始检波器数据生成（依赖写在 `pyproject.toml`，`uv run` 会自动装好）：

```bash
uv run tools/prepare_signal.py raw.npy --fs 1000 --start 3600 --stage "Light sleep" -o data/signal.json
```

- 支持 `.npy`、`.csv`、`.txt`、`.wav`
- 选一个 30 秒的窗口，最好有几次清楚的呼吸和一小段体动
- 滤波参数（心跳 5–15 Hz、激振 20 Hz ± 3 Hz、呼吸包络低通 0.7 Hz）是默认值，**请按论文实际流程调整**：`--heart-band`、`--hum-freq`、`--hum-bw`、`--breath-lp`
- 体动区间默认自动检测，也可以用 `--movement 21.5 24` 手动指定

### A night with SleepVibe → `data/night.json`

准备一个每 30 秒一行的 CSV（`sleepvibe,eeg` 两列必填，`hr,rr` 可选；分期可以写 0–3 或 W/REM/N1/N2/N3）：

```bash
uv run tools/prepare_night.py night.csv --start 23:04 -o data/night.json
```

## 部署到 GitHub Pages

1. 在 GitHub 上新建仓库（例如 `SleepVibe`），把本文件夹内容推上去
2. 仓库 Settings → Pages → Source 选 `main` 分支、根目录
3. 网址为 `https://<你的用户名>.github.io/SleepVibe/`

`.nojekyll` 已经放好，GitHub 不会用 Jekyll 处理文件。
# SleepVibe_Website
