/* "Feel the bed breathe": interactive principle animation.
   Illustration only. The physics is simplified so a visitor can *play* the idea:
   - heartbeat = short ~10 Hz jolts the geophone hears directly
   - breathing is too slow to hear, so an exciter hums the frame (55 Hz)
   - each breath shifts the sleeper's weight, which changes the hum's amplitude
   - the hum's envelope therefore traces the breath */
(function () {
  const SV = window.SV, C = SV.COLORS;
  const section = document.getElementById('breathe');
  if (!section) return;

  const sceneEl = document.getElementById('b-scene');
  const sigEl = document.getElementById('b-signal');
  const stepBtns = [...section.querySelectorAll('.bstep')];
  const turnBtn = document.getElementById('b-turn');
  // the simulation runs sped up by default (a real breath takes ~5 s); one button returns to real time
  const FAST = 3;
  const speedBtn = document.getElementById('b-speed');
  const out = {
    step: document.getElementById('b-steplabel'), sig: document.getElementById('b-siglabel'),
    hr: document.getElementById('b-hr'), rr: document.getElementById('b-rr'),
    amp: document.getElementById('b-amp')
  };
  const STEP_TITLES = ['Shhh, listen.', 'Hum the bed.', 'Take a deep breath.'];
  const NSTEPS = STEP_TITLES.length;

  // ---------------- state ----------------
  const S = {
    speed: FAST, step: 0, hum: false, holding: false, lastManual: -99, depth: 2,
    b: 0, breathPhase: 0, heartPhase: 0, beatAge: 9,
    hrDrift: 0, rrDrift: 0, move: null, flip: 1, t: 0, lastClickStep: -99
  };
  const HR = [72, 66, 60, 54], RR = [16, 15, 13, 11];

  // ---------------- signal buffers ----------------
  const FS = 1000, WIN = 6, N = FS * WIN;
  const sig = new Float32Array(N), env = new Float32Array(N);
  let head = 0, simClock = 0;
  const rnd = SV.rng(42);

  // ---------------- UI wiring ----------------
  function setStep(i, fromClick) {
    S.step = i;
    if (fromClick) S.lastClickStep = performance.now();
    if (i === 0) S.hum = false;
    if (i >= 1) S.hum = true;
    stepBtns.forEach((b, k) => b.classList.toggle('active', k === i));
    out.step.textContent = '2.' + (i + 1) + ' · ' + STEP_TITLES[i];
  }
  stepBtns.forEach((b, i) => b.addEventListener('click', () => {
    setStep(i, true);
    if (mq.matches) { scrollStep = i; SV.scrollToProgress(section, (i + 0.5) / NSTEPS); }
  }));
  speedBtn.addEventListener('click', () => {
    S.speed = S.speed === 1 ? FAST : 1;
    const fast = S.speed !== 1;
    speedBtn.textContent = fast ? FAST + '× speed' : 'Real time';
    speedBtn.setAttribute('aria-pressed', fast);
    speedBtn.classList.toggle('on', fast);
  });
  turnBtn.addEventListener('click', () => { S.move = { t0: S.t, dur: 1.6, amp: 1, flip: true }; });

  // Desktop: the section is a scrolly like the others; each scroll step activates the next step.
  // Buttons inside the stage still work; scrolling only takes over when you cross into a new step.
  const mq = window.matchMedia('(min-width: 721px)');
  let scrollStep = -1;
  function onScroll() {
    if (!mq.matches || performance.now() - S.lastClickStep < 900) return;
    const p = SV.scrollProgress(section);
    if (p <= 0 || p >= 1) { if (p <= 0) scrollStep = -1; return; }
    const i = Math.min(NSTEPS - 1, Math.floor(p * NSTEPS));
    if (i !== scrollStep) { scrollStep = i; setStep(i, false); }
  }
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return; ticking = true;
    requestAnimationFrame(() => { ticking = false; onScroll(); });
  }, { passive: true });

  // ---------------- canvases ----------------
  const scene = SV.fitCanvas(sceneEl);
  const plot = SV.fitCanvas(sigEl);

  // ---------------- simulation ----------------
  function simulate(dt) {
    S.t += dt;
    const d = S.depth;
    // slow random walks give REM / awake their irregularity
    const irregular = d === 1 ? 1 : d === 0 ? 0.5 : 0.1;
    S.hrDrift += (rnd() - 0.5) * dt * 30 * irregular - S.hrDrift * dt * 0.5;
    S.rrDrift += (rnd() - 0.5) * dt * 10 * irregular - S.rrDrift * dt * 0.5;
    const hr = HR[d] + S.hrDrift * 6;
    const rr = RR[d] + S.rrDrift * 3;
    S.hr = hr; S.rr = rr;

    // breathing: manual (hold) in step 3+, otherwise automatic
    S.breathPhase += dt * rr / 60;
    const auto = 0.5 - 0.5 * Math.cos(S.breathPhase * Math.PI * 2);
    const manual = S.holding || S.t - S.lastManual < 3.5 * S.speed;   // a held breath follows the visitor in real time
    const target = manual ? (S.holding ? 1 : 0) : auto;
    const k = manual ? (S.holding ? 1.6 : 2.2) / S.speed : 8;
    S.b += (target - S.b) * Math.min(1, dt * k);

    // no spontaneous fidgets: movement only when the visitor presses "Turn over"
    let m = 0;
    if (S.move) {
      const u = (S.t - S.move.t0) / S.move.dur;
      if (u >= 1) { if (S.move.flip) S.flip *= -1; S.move = null; }
      else m = Math.sin(u * Math.PI) * S.move.amp;
    }
    S.moveNow = m;
    // geophone drive during movement, shaped like the real scope capture of a turn:
    // a fast exponential rise, rail-to-rail clipping while the body moves, then the bed
    // keeps ringing (~4 Hz) and dies out over a second or so
    if (S.move) { S.mvA = Math.min(40, Math.max(S.mvA || 0, 0.4) * Math.exp(dt / 0.07)); S.mvEnd = S.t; }
    else S.mvA = (S.mvA || 0) * Math.exp(-dt / 0.42);
    if (S.mvA < 0.02) S.mvA = 0;
    S.saturated = S.mvA > 1.1;
    const ringW = S.move ? 0 : Math.min(1, (S.t - (S.mvEnd || -9)) / 0.4);

    // generate signal samples for this frame
    if (S.step === 0) S.hum = false;                         // 2.1 is always "listen only"
    const humA = S.hum ? 1 - 0.38 * S.b : 0;
    S.humA = humA;
    const nSamp = Math.round((simClock + dt) * FS) - Math.round(simClock * FS);
    for (let i = 0; i < nSamp; i++) {
      const tt = simClock + i / FS;
      S.heartPhase += hr / 60 / FS;
      if (S.heartPhase >= 1) { S.heartPhase -= 1; S.beatAge = 0; }
      S.beatAge += 1 / FS;
      const a = S.beatAge;
      const heart = a < 0.18 ? Math.exp(-a / 0.035) * Math.sin(2 * Math.PI * 10 * a) * 0.55 : 0;
      const hum = humA * 0.55 * Math.sin(2 * Math.PI * 55 * tt);
      // movement swamps the (very sensitive) geophone: the signal saturates, clipped at the rails
      let mv = 0;
      if (S.mvA > 0) {
        const burst = (Math.sin(2 * Math.PI * 6.1 * tt + 1.5 * Math.sin(tt * 2.2)) + 0.8 * Math.sin(2 * Math.PI * 11.3 * tt + 1.1)
          + 0.7 * Math.sin(2 * Math.PI * 17.2 * tt + 1.5 * Math.sin(tt * 3.7)) + 0.6 * Math.sin(2 * Math.PI * 23.5 * tt + 2.3)) / 2;
        const ring = Math.sin(2 * Math.PI * 7.5 * tt);
        mv = S.mvA * ((1 - ringW) * burst + ringW * ring + (rnd() - 0.5) * 0.5);
      }
      // background: fine, dense jitter with the odd spike (like the real geophone at rest)
      S.nz = 0.6 * (S.nz || 0) + (rnd() - 0.5) * 0.16;
      const spike = rnd() < 0.0008 ? (rnd() - 0.5) * 0.5 : 0;
      const v = heart + hum + mv + S.nz + spike;
      sig[head] = SV.clamp(v, -1.1, 1.1);
      env[head] = humA * 0.55;
      head = (head + 1) % N;
    }
    simClock += dt;
  }

  // ---------------- drawing ----------------
  function drawScene() {
    const { ctx, w, h } = scene;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.scale(w / 760, h / 250);
    ctx.translate(0, -20);
    const hum = S.hum && S.step >= 1, b = S.b, m = S.moveNow || 0;
    const LINE = '#9AA3B2', DIM = '#3A4250';
    ctx.lineWidth = 1.2; ctx.lineJoin = 'round';

    // floor + dimension line
    ctx.strokeStyle = DIM; ctx.setLineDash([2, 4]);
    line(ctx, 20, 258, 740, 258);
    ctx.setLineDash([]);

    // bed frame, side view (scale 328 px/m): side rail behind, 17 slats seen end-on (61 x 18 mm)
    const vib = 0;                                          // the hum is imperceptible: no visible shake
    const PX = 328, X0 = 380;                               // bed centre
    const sx = (m_) => X0 + m_ * PX;
    ctx.strokeStyle = DIM;
    ctx.strokeRect(sx(-0.915), 184, 0.915 * 2 * PX, 30);   // far side rail (20–30 cm)
    ctx.strokeStyle = LINE;
    ctx.strokeRect(sx(-0.975), 70, 20, 188);                // head post + headboard
    ctx.strokeRect(sx(0.915), 184, 20, 74);                 // foot post
    ctx.strokeRect(60, 150, 640, 34);                       // mattress
    const slatX = Array.from({ length: 17 }, (_, i) => -0.86 + i * 0.1075);
    const UNIT = [4, 7];
    slatX.forEach((x, i) => {
      const on = UNIT.includes(i);
      ctx.strokeStyle = on ? (hum ? C.purple : '#E8ECF1') : LINE;
      if (on && hum) { ctx.shadowColor = 'rgba(255,107,53,.6)'; ctx.shadowBlur = 8; }
      ctx.strokeRect(sx(x) - 10, 184 + (on ? vib : 0), 20, 6);
      ctx.shadowBlur = 0;
    });
    // units: claw over the slat, long wall down to the shelf with the SM-24; exciter behind (dashed)
    UNIT.forEach((i) => {
      const cx = sx(slatX[i]), top = 184 + vib;
      ctx.strokeStyle = C.amber; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + 10, top + 6); ctx.lineTo(cx + 11, top + 6); ctx.lineTo(cx + 11, top - 1);
      ctx.lineTo(cx - 11, top - 1); ctx.lineTo(cx - 11, top + 21); ctx.lineTo(cx + 11, top + 21);
      ctx.stroke();
      ctx.strokeStyle = C.cyan; ctx.fillStyle = C.cyan + '22';
      ctx.fillRect(cx - 4, top + 10.5, 8, 10.5); ctx.strokeRect(cx - 4, top + 10.5, 8, 10.5);
      ctx.strokeStyle = hum ? C.purple : DIM; ctx.setLineDash([2, 2]);
      ctx.strokeRect(cx + 16, top + 7, 26, 3); ctx.strokeRect(cx + 23, top + 10, 12, 4);
      ctx.setLineDash([]); ctx.lineWidth = 1.2;
      if (hum) {
        ctx.strokeStyle = C.purple; ctx.lineWidth = 1;
        for (let r = 0; r < 3; r++) {
          const rr = ((S.t * 1.6 + r / 3) % 1);
          ctx.globalAlpha = 1 - rr;
          ctx.beginPath(); ctx.arc(cx + 29, top + 12, 8 + rr * 30, Math.PI * 0.1, Math.PI * 0.9); ctx.stroke();
        }
        ctx.globalAlpha = 1; ctx.lineWidth = 1.2;
      }
    });

    // sleeper (outline)
    const jx = m * (Math.sin(S.t * 53) * 6), jy = m * (Math.cos(S.t * 47) * 4);
    ctx.save();
    ctx.translate(jx, jy);
    ctx.strokeStyle = '#E8ECF1';
    ctx.fillStyle = 'rgba(232,236,241,.04)';
    ctx.beginPath(); ctx.rect(86, 134, 74, 16); ctx.stroke();               // pillow
    ctx.beginPath(); ctx.ellipse(130, 124, 26, 20, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); // head
    const pulse = S.beatAge < 0.12 ? (1 - S.beatAge / 0.12) : 0;
    const chest = 100 + b * 6 - pulse * 1.5, belly = 112 - b * 14;   // one body: belly swells, chest settles
    ctx.beginPath();
    ctx.moveTo(158, 150);
    ctx.bezierCurveTo(170, 120, 200, chest + 6, 250, chest);
    ctx.bezierCurveTo(300, chest - 2, 330, belly, 380, belly + 2);
    ctx.bezierCurveTo(450, belly + 6, 520, 118, 590, 124);
    ctx.bezierCurveTo(630, 126, 660, 130, 672, 142);
    ctx.lineTo(672, 150);
    ctx.fill(); ctx.stroke();
    // chest displacement marker
    ctx.strokeStyle = DIM; ctx.setLineDash([2, 3]);
    line(ctx, 250, 86, 250, chest);
    ctx.setLineDash([]);
    if (pulse > 0) {
      ctx.strokeStyle = 'rgba(200,255,60,' + pulse + ')';
      ctx.beginPath(); ctx.arc(250, chest + 16, 4 + pulse * 8, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    // airflow at the nose: dashes stream in on a breath in, out on a breath out
    const db = (b - (drawScene.pb ?? b)) * 60; drawScene.pb = b;
    drawScene.flow = (drawScene.flow || 0) + (SV.clamp(db * 2.2, -1, 1) - (drawScene.flow || 0)) * 0.1;
    const fl = drawScene.flow;
    drawScene.ph = (drawScene.ph || 0) - fl * 0.015;
    if (Math.abs(fl) > 0.05) {
      ctx.save(); ctx.strokeStyle = C.cyan; ctx.lineWidth = 1.4;
      [-1, 0, 1].forEach((k) => {
        for (let i = 0; i < 3; i++) {
          const u = ((drawScene.ph + i / 3 + (k + 1) / 9) % 1 + 1) % 1;
          const p0 = [130 + k * 14 * u, 102 - 60 * u], p1 = [130 + k * 14 * (u + 0.1), 102 - 60 * (u + 0.1)];
          ctx.globalAlpha = Math.min(1, Math.abs(fl) * 1.6) * Math.sin(Math.PI * u);
          line(ctx, p0[0], p0[1], p1[0], p1[1]);
        }
      });
      ctx.restore();
    }

    // centre of mass marker
    if (S.step >= 2) {
      const cx = 372 + b * 30;
      ctx.strokeStyle = C.cyan; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - 7, 167); ctx.lineTo(cx + 7, 167); ctx.moveTo(cx, 160); ctx.lineTo(cx, 174); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, 167, 4, 0, Math.PI * 2); ctx.stroke();
      label(ctx, 'COM  Δx ' + (b * 12).toFixed(1) + ' mm', cx + 12, 171, C.cyan, 'left');
    }
    if (S.step === 0) label(ctx, 'CHEST  Δy ' + (b * 8).toFixed(1) + ' mm', 262, 92, LINE, 'left');
    label(ctx, 'UNIT 1', X0 + slatX[4] * PX, 240, '#6A7383', 'center');
    label(ctx, 'UNIT 2', X0 + slatX[7] * PX, 240, '#6A7383', 'center');
    label(ctx, 'GEOPHONE IN BRACKET · EXCITER BEHIND', X0 + slatX[7] * PX + 40, 254, '#6A7383', 'left');
    ctx.restore();
  }

  function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function sensor(ctx, x, y, w, h, col, tag) {
    ctx.strokeStyle = col; ctx.fillStyle = col === '#3A4250' ? 'transparent' : col + '22';
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
  }
  function label(ctx, text, x, y, color, align) {
    ctx.fillStyle = color; ctx.font = '10px "Geist Mono", monospace'; ctx.textAlign = align || 'center';
    ctx.fillText(text, x, y);
  }

  function drawSignal() {
    const { ctx, w, h } = plot;
    ctx.clearRect(0, 0, w, h);
    // unroll ring buffer
    const lin = new Float32Array(N), le = new Float32Array(N);
    for (let i = 0; i < N; i++) { lin[i] = sig[(head + i) % N]; le[i] = env[(head + i) % N]; }
    SV.drawGrid(ctx, w, h, 12, 4);
    SV.drawBand(ctx, lin, 0, 4, w, h - 8, 0.85, C.amber, 1);
    if (S.step >= 2 && S.hum) {
      ctx.setLineDash([6, 5]);
      SV.drawLine(ctx, le, 0, 4, w, h - 8, 0.85, C.cyan, 1.5);
      SV.drawLine(ctx, le.map((v) => -v), 0, 4, w, h - 8, 0.85, C.cyan, 1.5);
      ctx.setLineDash([]);
    }
  }

  let lastStats = 0;
  function updateStats(t) {
    if (t - lastStats < 0.25) return;
    lastStats = t;
    out.hr.textContent = Math.round(S.hr) + ' bpm';
    out.rr.textContent = S.step >= 2 && S.hum ? Math.round(S.rr) + ' cpm' : '—';
    out.amp.textContent = S.hum ? S.humA.toFixed(2) : 'off';

    out.sig.textContent = S.saturated ? 'movement · sensor saturated' :
      !S.hum ? 'heartbeat only, no breathing' :
      S.step >= 2 ? 'hum envelope = weight shift = breathing' : 'heartbeat + 55 Hz hum';
  }

  SV.breathState = S;
  setStep(0, false);
  SV.loopWhileVisible(section, (t, dt) => {
    simulate((dt || 1 / 60) * S.speed);
    if (!SV.scene3d) drawScene();
    drawSignal();
    updateStats(t);
  });
})();
