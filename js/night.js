/* "A night with SleepVibe": hypnogram replay, SleepVibe vs. EEG headband.
   Data: data/night.json, see README for the format (tools/prepare_night.py builds it).
   Without that file a synthetic night is shown and the "sample" flag stays visible. */
(function () {
  const SV = window.SV, C = SV.COLORS;
  const section = document.getElementById('night');
  if (!section) return;

  const rows = document.getElementById('hypno');
  const cvSV = document.getElementById('hyp-sv'), cvEEG = document.getElementById('hyp-eeg');
  const range = document.getElementById('hyp-range');
  const cursor = document.getElementById('hyp-cursor'), timeEl = document.getElementById('hyp-time');
  const axis = document.getElementById('hyp-axis');
  const playBtn = document.getElementById('hyp-play');
  const nowEls = section.querySelectorAll('.t-now');
  const out = { hr: document.getElementById('nd-hr'), rr: document.getElementById('nd-rr'), stage: document.getElementById('nd-stage'), desc: document.getElementById('nd-desc') };

  let N = synth();
  const cSV = SV.fitCanvas(cvSV, () => layout());
  const cEEG = SV.fitCanvas(cvEEG, () => layout());

  SV.fetchJSON('data/night.json').then((j) => {
    if (j && j.sleepvibe && j.sleepvibe.length) {
      N = {
        start: typeof j.start === 'string' ? toMin(j.start) : j.start,
        epoch: j.epoch_sec || 30, sv: j.sleepvibe, eeg: j.eeg || j.sleepvibe,
        hr: j.hr || null, rr: j.rr || null
      };
      if (j.real !== false) document.getElementById('hyp-flag').hidden = true;
      layout();
    }
  });

  function toMin(s) { const [h, m] = s.split(':').map(Number); return h * 60 + m; }

  // ---------------- synthetic night ----------------
  function synth() {
    // 0 Awake, 1 REM, 2 Light, 3 Deep; durations in minutes
    const plan = [[0, 12], [2, 20], [3, 45], [2, 18], [1, 14], [2, 22], [3, 38], [2, 16], [1, 22], [0, 3],
      [2, 30], [3, 20], [2, 24], [1, 30], [2, 28], [0, 4], [2, 26], [1, 34], [2, 20], [0, 8]];
    const sv = [], eeg = [], r = SV.rng(5);
    plan.forEach(([st, min]) => { for (let i = 0; i < min * 2; i++) eeg.push(st); });
    for (let i = 0; i < eeg.length; i++) {
      let s = eeg[i];
      // SleepVibe mostly agrees, with realistic confusions at boundaries (Light<->Deep, Light<->REM)
      const boundary = eeg[i - 3] !== eeg[i] || eeg[i + 3] !== eeg[i];
      if (boundary && r() < 0.5) s = eeg[i - 3] ?? s;
      else if (r() < 0.04) s = s === 2 ? (r() < 0.5 ? 3 : 1) : 2;
      sv.push(s);
    }
    // smooth single-epoch flips
    for (let i = 1; i < sv.length - 1; i++) if (sv[i - 1] === sv[i + 1]) sv[i] = sv[i - 1];
    const hrBy = [68, 63, 58, 54], rrBy = [16, 15, 13, 12];
    const hr = eeg.map((s, i) => hrBy[s] + Math.sin(i / 40) * 2 + (s === 1 ? Math.sin(i * 1.7) * 3 : 0));
    const rr = eeg.map((s, i) => rrBy[s] + Math.sin(i / 55) * 0.8 + (s === 1 ? Math.sin(i * 2.3) * 1.5 : 0));
    return { start: 23 * 60, epoch: 30, sv, eeg, hr, rr };
  }

  // ---------------- drawing ----------------
  const ROW_Y = [0.12, 0.37, 0.62, 0.87];
  function drawHyp(c, seq, alpha) {
    const { ctx, w, h } = c;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(42,49,60,.5)'; ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    ROW_Y.forEach((y) => { ctx.beginPath(); ctx.moveTo(0, Math.round(y * h) + 0.5); ctx.lineTo(w, Math.round(y * h) + 0.5); ctx.stroke(); });
    ctx.setLineDash([]);
    const n = seq.length;
    // step line
    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = '#9AA3B2'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = i / n * w, y = ROW_Y[seq[i]] * h;
      if (i === 0) ctx.moveTo(x, y); else { ctx.lineTo(x, ROW_Y[seq[i - 1]] * h); ctx.lineTo(x, y); }
    }
    ctx.lineTo(w, ROW_Y[seq[n - 1]] * h);
    ctx.stroke();
    // stage bars
    ctx.globalAlpha = alpha;
    let i = 0;
    while (i < n) {
      let j = i; while (j < n && seq[j] === seq[i]) j++;
      const s = seq[i];
      ctx.fillStyle = SV.STAGES[s].color;
      ctx.fillRect(i / n * w, ROW_Y[s] * h - 3, Math.max(1, (j - i) / n * w), 6);
      i = j;
    }
    ctx.globalAlpha = 1;
  }

  function layout() {
    drawHyp(cSV, N.sv, 1);
    drawHyp(cEEG, N.eeg, 0.75);
    // axis labels on whole hours
    const total = N.sv.length * N.epoch / 60;
    axis.innerHTML = '';
    const every = total > 300 ? 120 : 60;
    for (let m = Math.ceil(N.start / every) * every; m <= N.start + total; m += every) {
      const pos = (m - N.start) / total;
      if (pos < 0.03 || pos > 0.97) continue;
      const s = document.createElement('span');
      s.textContent = SV.fmtClock(m).replace(':00', '');
      s.style.left = (pos * 100) + '%';
      axis.appendChild(s);
    }
    // overlay the range input exactly on the canvases
    const rr = rows.getBoundingClientRect(), cr = cvSV.getBoundingClientRect();
    range.style.left = (cr.left - rr.left) + 'px';
    range.style.width = cr.width + 'px';
    setCursor(+range.value / 1000);
  }

  let frac = 0.52;
  function setCursor(fr) {
    frac = SV.clamp(fr, 0, 1);
    const rr = rows.getBoundingClientRect(), cr = cvSV.getBoundingClientRect();
    cursor.style.left = (cr.left - rr.left + frac * cr.width) + 'px';
    const idx = Math.min(N.sv.length - 1, Math.floor(frac * N.sv.length));
    const clock = SV.fmtClock(N.start + idx * N.epoch / 60);
    timeEl.textContent = clock;
    nowEls.forEach((e) => (e.textContent = clock));
    const st = N.sv[idx];
    out.stage.textContent = SV.STAGES[st].long;
    out.stage.style.color = SV.STAGES[st].color;
    out.desc.textContent = SV.STAGES[st].desc + (N.eeg[idx] !== st ? ' (EEG says ' + SV.STAGES[N.eeg[idx]].name + ' here.)' : '');
    cur.hr = N.hr ? N.hr[idx] : [68, 63, 58, 54][st];
    cur.rr = N.rr ? N.rr[idx] : [16, 15, 13, 12][st];
    cur.stage = st;
    out.hr.textContent = Math.round(cur.hr) + ' bpm';
    out.rr.textContent = Math.round(cur.rr) + ' cpm';
    range.setAttribute('aria-valuetext', clock + ', ' + SV.STAGES[st].long);
  }
  const cur = { hr: 56, rr: 12, stage: 3 };

  range.addEventListener('input', () => { stop(); setCursor(+range.value / 1000); });

  // ---------------- replay ----------------
  let playing = false, raf = 0, t0 = 0, f0 = 0;
  const DURATION = 24; // seconds for a full night
  function play() {
    playing = true; playBtn.setAttribute('aria-pressed', true); playBtn.querySelector('span').textContent = 'Pause';
    if (frac >= 0.999) frac = 0;
    t0 = performance.now(); f0 = frac;
    const step = (now) => {
      const fr = f0 + (now - t0) / 1000 / DURATION;
      range.value = Math.round(Math.min(1, fr) * 1000);
      setCursor(fr);
      if (fr >= 1) return stop();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  function stop() {
    if (!playing) return;
    playing = false; cancelAnimationFrame(raf);
    playBtn.setAttribute('aria-pressed', false); playBtn.querySelector('span').textContent = 'Replay the night';
  }
  playBtn.addEventListener('click', () => (playing ? stop() : play()));

  // ---------------- live mini waveforms ----------------
  const cH = SV.fitCanvas(document.getElementById('nd-heart'));
  const cB = SV.fitCanvas(document.getElementById('nd-breath'));
  SV.loopWhileVisible(section, (t) => {
    const tt = SV.reducedMotion ? 0 : t;
    const win = 6; // seconds shown
    [[cH, C.amber, (s) => { const ph = (s * cur.hr / 60) % 1; return ph < 0.1 ? Math.sin(ph / 0.1 * Math.PI * 2) * (ph < 0.05 ? 0.9 : 0.5) : 0; }],
     [cB, C.cyan, (s) => Math.sin(s * cur.rr / 60 * Math.PI * 2) * (cur.stage === 1 ? 0.55 + 0.25 * Math.sin(s * 0.7) : 0.75)]]
      .forEach(([c, col, f]) => {
        const { ctx, w, h } = c;
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let px = 0; px <= w; px++) {
          const y = h / 2 - f(tt + px / w * win) * h / 2;
          px ? ctx.lineTo(px, y) : ctx.moveTo(px, y);
        }
        ctx.stroke();
      });
  });

  window.addEventListener('resize', layout);
  layout();
})();
