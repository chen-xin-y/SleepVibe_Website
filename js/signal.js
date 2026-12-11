/* "From noise to sleep": scroll-driven, each step makes the signal clearer.
   Data: data/signal.json (make it with tools/prepare_signal.py from a raw recording).
   Until that file exists (or when the page is opened straight from disk),
   a synthetic sample is generated below and the "sample" flag stays visible. */
(function () {
  const SV = window.SV, C = SV.COLORS;
  const section = document.getElementById('signal');
  if (!section) return;

  const STEPS = 6;
  const items = [...section.querySelectorAll('#signal-steps li')];
  const caption = document.getElementById('signal-caption');
  const tHeart = document.getElementById('sig-t-heart'), tBreath = document.getElementById('sig-t-breath');
  const result = document.getElementById('sig-result');
  const notes = { raw: document.getElementById('sig-rawnote'), hr: document.getElementById('sig-hrnote'), rr: document.getElementById('sig-rrnote') };
  const rawName = notes.raw.previousElementSibling;
  const stageEl = document.getElementById('sig-stage');
  const bar = document.getElementById('sig-progress');
  const cRaw = SV.fitCanvas(document.getElementById('sig-raw'), () => draw(true));
  const cHeart = SV.fitCanvas(document.getElementById('sig-heart'), () => draw(true));
  const cBreath = SV.fitCanvas(document.getElementById('sig-breath'), () => draw(true));

  let D = synth();

  SV.fetchJSON('data/signal.json').then((j) => {
    if (j && j.raw && j.raw.length) {
      D = normalise(j);
      if (j.real !== false) document.getElementById('sig-flag').hidden = true;
      if (j.source) document.getElementById('sig-source').textContent = j.source;
      draw(true);
    }
  });

  let st = null;
  items.forEach((li, i) => li.addEventListener('click', () => SV.scrollToProgress(section, (i + 0.5) / STEPS)));

  // ---------------- synthetic sample ----------------
  function synth() {
    const fs = 200, dur = 30, n = fs * dur, r = SV.rng(11);
    const raw = new Float32Array(n), hb = new Float32Array(n), hc = new Float32Array(n),
      cb = new Float32Array(n), en = new Float32Array(n), br = new Float32Array(n);
    const hr = 57, rr = 13, mv = [22.2, 24.6];
    const beats = [];
    let tb = 0.35;
    while (tb < dur) { beats.push(tb); tb += 60 / hr * (1 + (r() - 0.5) * 0.06); }
    let drift = 0, pink = 0;
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      let heart = 0, clean = 0;
      for (const bt of beats) {
        const a = t - bt;
        if (a > -0.2 && a < 0.25) {
          if (a >= 0) heart += Math.exp(-a / 0.04) * Math.sin(2 * Math.PI * 10 * a);
          clean += Math.exp(-Math.pow(a / 0.045, 2));
        }
      }
      const b = 0.5 - 0.5 * Math.cos(2 * Math.PI * t * rr / 60 + 0.4 * Math.sin(t * 0.3));
      const envv = 0.55 * (1 - 0.4 * b);
      const carrier = envv * Math.sin(2 * Math.PI * 20 * t);
      drift += (r() - 0.5) * 0.02 - drift * 0.002;
      pink = 0.85 * pink + (r() - 0.5) * 0.5;
      const inMove = t > mv[0] && t < mv[1];
      const mvAmp = inMove ? Math.min(1, 6 * Math.sin((t - mv[0]) / (mv[1] - mv[0]) * Math.PI)) * 30 : 0;   // far beyond the sensor's range
      const mvN = mvAmp * Math.sin(2 * Math.PI * 3.1 * t + 2 * Math.sin(t * 7.3));
      raw[i] = heart * 0.45 + carrier + pink * 0.55 + drift * 4 + mvN;
      hb[i] = heart * 0.75 + pink * 0.45 + carrier * 0.18 + mvN * 0.7;
      hc[i] = inMove ? 0 : clean * 0.85;
      cb[i] = carrier * 1.4 + (r() - 0.5) * 0.12 + mvN * 0.6;
      en[i] = inMove ? 0 : envv * 1.4;
      br[i] = inMove ? 0 : (0.5 - b) * 1.3;
    }
    // the geophone is very sensitive: body movement drives it straight into saturation, so the
    // raw and band signals are clipped flat at the rails while the sleeper moves
    const rail = (arr) => {
      let m = 0;
      for (let i = 0; i < n; i++) { const t = i / fs; if (t < mv[0] - 0.5 || t > mv[1] + 0.5) m = Math.max(m, Math.abs(arr[i])); }
      return m * 1.15;
    };
    [raw, hb, cb].forEach((arr) => {
      const R = rail(arr);
      for (let i = 0; i < n; i++) arr[i] = Math.max(-R, Math.min(R, arr[i]));
    });
    return {
      fs, dur, raw, heart_band: hb, heart_clean: hc, carrier_band: cb, envelope: en, breath: br,
      beats: beats.filter((t) => t < mv[0] - 0.1 || t > mv[1] + 0.1), movement: [mv],
      hr, rr, stage: 'Light sleep'
    };
  }

  function normalise(j) {
    const arr = (k) => Float32Array.from(j[k] || []);
    return {
      fs: j.fs, dur: j.duration || j.raw.length / j.fs,
      raw: arr('raw'), heart_band: arr('heart_band'), heart_clean: arr('heart_clean'),
      carrier_band: arr('carrier_band'), envelope: arr('envelope'), breath: arr('breath'),
      beats: j.beats || [], movement: j.movement || [], hr: j.hr, rr: j.rr, stage: j.stage || '',
      hum: j.hum_hz, heartBand: j.heart_band_hz, simMove: !!j.sim_move, spectrum: j.spectrum || null
    };
  }

  // ---------------- drawing ----------------
  function draw() {
    if (!st) return;
    const p = st.p, F = st.f;                       // F glides between finished states, see SV.stepper
    const step = SV.clamp(Math.floor(F), 0, STEPS - 1);
    // 4.2 (spectrum) sits between raw and the split; everything after it is the old chain shifted by one.
    // f = the old chain's position: raw before 4.2, the split from 4.3 on
    const f = F >= 2 ? F - 1 : Math.min(F, 0.84);
    const specA = SV.smooth((F - 1.05) / 0.3) * (1 - SV.smooth((F - 2.5) / 0.3));   // spectrum in, then out after the split
    const bandA = SV.smooth((F - 1.3) / 0.3);    // 4.1 -> 4.2 overlaps: raw out, spectrum in, bands in
    const rawA = SV.clamp(1 - SV.smooth((F - 0.98) / 0.2) + SV.smooth((F - 2.7) / 0.25), 0, 1);
    const k2 = SV.smooth(f - 2), k3 = SV.smooth(f - 3), k1 = SV.smooth((f - 1) * 1.5), k4 = SV.smooth((f - 4) * 1.5);

    items.forEach((li, i) => { li.classList.toggle('done', i < step); li.classList.toggle('cur', i === step); });
    if (caption) caption.textContent = items[step].querySelector('span > span').textContent;
    bar.style.width = (p * 100).toFixed(1) + '%';
    tHeart.classList.toggle('off', F < 2.05);
    tBreath.classList.toggle('off', F < 2.05);
    result.classList.toggle('off', f < 4);

    notes.raw.textContent = step === 0 ? 'everything at once' : step === 1 || (specA > 0.5) ? 'spectrum · where each part lives' : 'source';
    rawName.textContent = specA > 0.5 ? 'SPECTRUM' : 'RAW';
    notes.hr.textContent = f >= 2.5 ? (D.hr ? Math.round(D.hr) + ' bpm' : 'clean') : (D.heartBand ? D.heartBand.join('–') + ' Hz band, still noisy' : '10 Hz band, still noisy');
    notes.rr.textContent = f >= 3.5 ? (D.rr ? Math.round(D.rr) + ' breaths / min' : 'clean') : (D.hum ? D.hum : 20) + ' Hz hum, breathing hidden inside';
    stageEl.textContent = D.stage;

    const dur = D.dur;
    const shade = (c) => {
      SV.drawGrid(c.ctx, c.w, c.h, 15, 4);
      if (k4 <= 0) return;
      c.ctx.fillStyle = 'rgba(255,107,53,' + (0.14 * k4) + ')';
      D.movement.forEach(([a, b]) => c.ctx.fillRect(a / dur * c.w, 0, (b - a) / dur * c.w, c.h));
    };

    // raw
    {
      const c = cRaw; c.ctx.clearRect(0, 0, c.w, c.h); shade(c);
      const col = step === 0 ? C.text : '#3A4250';
      if (rawA > 0.001) { c.ctx.globalAlpha = rawA; SV.drawBand(c.ctx, D.raw, 0, 2, c.w, c.h - 4, 0.42, col, 1); c.ctx.globalAlpha = 1; }
      if (specA > 0.001) drawSpectrum(c, specA, bandA);
      if (k4 > 0) { c.ctx.globalAlpha = k4; label(c, D.simMove ? 'MOVEMENT · SIMULATED' : 'MOVEMENT', D.movement[0]); c.ctx.globalAlpha = 1; }
    }
    // heart
    {
      const c = cHeart; c.ctx.clearRect(0, 0, c.w, c.h); shade(c);
      if (f >= 0.85) {
        const mix = lerpArr(D.heart_band, D.heart_clean, k2);
        c.ctx.globalAlpha = 1 - 0.8 * k2;
        SV.drawBand(c.ctx, mix, 0, 2, c.w, c.h - 4, 0.6, C.amber, 1);
        c.ctx.globalAlpha = k2;
        SV.drawLine(c.ctx, D.heart_clean, 0, 2, c.w, c.h - 4, 0.6, C.amber, 2);
        c.ctx.globalAlpha = 1;
        if (k2 > 0.6) {
          c.ctx.fillStyle = C.amber;
          c.ctx.globalAlpha = (k2 - 0.6) / 0.4;
          D.beats.forEach((t) => { c.ctx.beginPath(); c.ctx.arc(t / dur * c.w, 7, 3.5, 0, Math.PI * 2); c.ctx.fill(); });
          c.ctx.globalAlpha = 1;
        }
      }
    }
    // breath
    {
      const c = cBreath; c.ctx.clearRect(0, 0, c.w, c.h); shade(c);
      if (f >= 0.85) {
        c.ctx.globalAlpha = 1 - 0.8 * k3;
        SV.drawBand(c.ctx, D.carrier_band, 0, 2, c.w, c.h - 4, 0.55, k3 > 0 ? '#2B5B70' : C.cyan, 1);
        c.ctx.globalAlpha = Math.min(1, k3 * 2) * (1 - SV.smooth((f - 3.6) * 2.5));
        c.ctx.setLineDash([5, 4]);
        SV.drawLine(c.ctx, D.envelope, 0, 2, c.w, c.h - 4, 0.55, C.cyan, 1.6);
        SV.drawLine(c.ctx, D.envelope.map((v) => -v), 0, 2, c.w, c.h - 4, 0.55, C.cyan, 1.6);
        c.ctx.setLineDash([]);
        c.ctx.globalAlpha = SV.smooth((f - 3.35) * 2.5);
        SV.drawLine(c.ctx, D.breath, 0, 2, c.w, c.h - 4, 0.6, C.cyan, 2.4);
        c.ctx.globalAlpha = 1;
      }
    }
    void k1;
  }

  // 4.2: spectrum of the recording, with the heartbeat band and the hum band boxed
  function drawSpectrum(c, a, bands) {
    const S = D.spectrum, ctx = c.ctx, w = c.w, h = c.h;
    if (!S) return;
    const top = 4, base = h - 14, fx = (hz) => hz / S.fmax * w;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    SV.drawGrid(ctx, w, h, 14, 4);
    ctx.globalAlpha = a;
    ctx.beginPath(); ctx.moveTo(0, base);
    S.db01.forEach((v, i) => ctx.lineTo(fx(i * S.df), base - v * (base - top)));
    ctx.lineTo(w, base); ctx.closePath();
    ctx.fillStyle = 'rgba(154,163,178,.18)'; ctx.fill();
    ctx.beginPath();
    S.db01.forEach((v, i) => { const x = fx(i * S.df), y = base - v * (base - top); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.strokeStyle = C.text; ctx.lineWidth = 1; ctx.stroke();
    ctx.font = '9px "Geist Mono", monospace'; ctx.fillStyle = '#5A6372'; ctx.textAlign = 'center';
    for (let hz = 0; hz <= S.fmax; hz += 10) ctx.fillText(hz === 0 ? '0' : hz === S.fmax ? hz + ' Hz' : String(hz), SV.clamp(fx(hz), 8, w - 18), h - 2);
    if (bands > 0) {
      const box = (b, col, lab, right) => {
        const x0 = fx(b[0]), x1 = fx(b[1]);
        ctx.globalAlpha = a * bands;
        ctx.fillStyle = col.replace('rgb', 'rgba').replace(')', ',.12)'); ctx.fillRect(x0, top, x1 - x0, base - top);
        ctx.strokeStyle = col; ctx.setLineDash([4, 3]); ctx.strokeRect(x0 + 0.5, top + 0.5, x1 - x0 - 1, base - top - 1); ctx.setLineDash([]);
        ctx.fillStyle = col; ctx.textAlign = right ? 'right' : 'left'; ctx.font = '10px "Geist Mono", monospace';
        ctx.fillText(lab, right ? x0 - 6 : x1 + 6, top + 12);
      };
      box(S.bands.heart, 'rgb(200,255,60)', 'HEARTBEAT ' + S.bands.heart[0] + '–' + S.bands.heart[1] + ' Hz', false);
      box(S.bands.hum, 'rgb(63,208,255)', 'HUM ' + Math.round((S.bands.hum[0] + S.bands.hum[1]) / 2) + ' Hz' + ' · breathing rides on it', true);
    }
    ctx.restore();
  }

  function lerpArr(a, b, t) {
    if (t <= 0) return a; if (t >= 1) return b;
    const o = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) o[i] = a[i] + (b[i] - a[i]) * t;
    return o;
  }
  function label(c, text, range) {
    c.ctx.fillStyle = C.purple; c.ctx.font = '10px "Geist Mono", monospace'; c.ctx.textAlign = 'center';
    c.ctx.fillText(text, (range[0] + range[1]) / 2 / D.dur * c.w, 12);
  }

  // finished state of step i (0 = raw only; i >= 1 = everything up to step i complete)
  st = SV.stepper(section, STEPS, (i) => (i === 0 ? 0.95 : i === 1 ? 1.65 : i + 0.999), () => draw(), {
    durOf: (a, b) => (Math.max(a, b) < 1.7 ? 650 : Math.min(1100, 500 + 350 * Math.abs(b - a)))
  });
  st.update(true);
})();
