/* "Inside the bed": scroll to assemble. Each scroll step adds one part.
   Mode 3D (default where WebGL + modules work): js/assembly3d.js draws the real parts.
   Mode A (fallback): the vector illustration in index.html.
   Mode B: a Blender-rendered image sequence. Render the assembly animation to
   assets/assembly/frame_0001.webp ... frame_NNNN.webp and set FRAME_COUNT below. */
(function () {
  const SV = window.SV;
  const section = document.getElementById('inside');
  if (!section) return;

  // ------------------------------------------------------------------
  // CONFIG
  const FRAME_COUNT = 0;                         // e.g. 120 once the Blender frames exist
  const FRAME_PATH = (i) => 'assets/assembly/frame_' + String(i).padStart(4, '0') + '.webp';
  // ------------------------------------------------------------------

  SV.ASM_FRAMES = FRAME_COUNT;
  const STEPS = 5;
  const items = [...section.querySelectorAll('#inside-steps li')];
  const caption = document.getElementById('inside-caption');
  const stepName = document.getElementById('asm-stepname');
  const info = document.getElementById('asm-frameinfo');
  const bar = document.getElementById('asm-progress');
  const photo = document.getElementById('asm-photo');
  const svg = document.getElementById('asm-svg');
  const canvas = document.getElementById('asm-canvas');
  const parts = {
    bracket: document.getElementById('asm-bracket'), geo: document.getElementById('asm-geo'),
    exciter: document.getElementById('asm-exciter'), matt: document.getElementById('asm-matt'),
    hum: document.getElementById('asm-hum')
  };
  const callouts = {
    bracket: document.getElementById('co-bracket'), geo: document.getElementById('co-geo'),
    exciter: document.getElementById('co-exciter')
  };

  items.forEach((li, i) => li.addEventListener('click', () => SV.scrollToProgress(section, (i + 0.5) / STEPS)));

  // ---------------- frame-sequence mode ----------------
  let frames = null, cv = null;
  if (FRAME_COUNT > 0) {
    svg.style.display = 'none';
    canvas.hidden = false;
    cv = SV.fitCanvas(canvas, () => {});
    frames = new Array(FRAME_COUNT);
    for (let i = 0; i < FRAME_COUNT; i++) {
      const img = new Image();
      img.decoding = 'async';
      img.src = FRAME_PATH(i + 1);
      if (i === 0) img.onload = () => update(SV.asm ? SV.asm.f : 0.999, 0, SV.scrollProgress(section));
      frames[i] = img;
    }
  }
  function drawFrame(p) {
    const idx = Math.round(p * (FRAME_COUNT - 1));
    // nearest loaded frame
    let img = null;
    for (let d = 0; d < FRAME_COUNT && !img; d++) {
      const a = frames[idx - d], b = frames[idx + d];
      if (a && a.complete && a.naturalWidth) img = a; else if (b && b.complete && b.naturalWidth) img = b;
    }
    info.textContent = 'Blender render · frame ' + (idx + 1) + ' / ' + FRAME_COUNT;
    if (!img) return;
    const { ctx, w, h } = cv;
    const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  // ---------------- vector mode ----------------
  function place(el, k, dx, dy, baseY) {
    el.style.transform = 'translate(' + ((1 - k) * dx).toFixed(1) + 'px,' + ((1 - k) * dy + (baseY || 0)).toFixed(1) + 'px)';
    el.style.opacity = k.toFixed(3);
  }

  function update(f, step, p) {
    // f glides between finished states (SV.stepper); the scroll position only picks the step
    step = SV.clamp(Math.floor(f), 0, STEPS - 1);
    f = Math.max(0, f);
    // a part flies in over the first 60% of its step, then holds
    const k = (i) => SV.ease((f - i) / 0.6);

    items.forEach((li, i) => { li.classList.toggle('done', i < step); li.classList.toggle('cur', i === step); });
    if (caption) caption.textContent = items[step].querySelector('span > span').textContent;
    stepName.textContent = items[step].querySelector('b').textContent;
    bar.style.width = (p * 100).toFixed(1) + '%';
    photo.classList.toggle('on', f > 4.5);

    SV.asm = { f, step };
    if (frames) { drawFrame(p); return; }
    if (SV.asm3d) { info.textContent = '3D · TRUE SCALE · CAD'; return; }

    const kb = k(1), kg = k(2), ke = k(3), km = k(4);
    place(parts.bracket, kb, 0, -260);
    place(parts.geo, kg, 0, -300);
    place(parts.exciter, ke, -240, 0);
    place(parts.matt, km, 0, -260, 34); // rests on the geophones
    parts.matt.style.opacity = (km * 0.92).toFixed(3);
    parts.hum.style.opacity = SV.smooth((f - 4.4) / 0.4).toFixed(3);
    parts.hum.style.strokeDashoffset = '';
    callouts.bracket.classList.toggle('on', kb > 0.95 && f < 4.2);
    callouts.geo.classList.toggle('on', kg > 0.95 && f < 4.2);
    callouts.exciter.classList.toggle('on', ke > 0.95 && f < 4.2);
  }

  const st = SV.stepper(section, STEPS, (i) => (i === 0 ? 0 : i + 0.999), update, {   // 3.1 = whole-frame overview
    before: 0,                                              // whole-frame overview
    durOf: (a, b) => (Math.min(a, b) < 0.9 ? 900 : Math.min(700, 400 + 150 * Math.abs(b - a)))
  });
  st.update(true);
})();
