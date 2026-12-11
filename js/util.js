/* Shared helpers for the SleepVibe page. Plain JS, no build step. */
(function () {
  const SV = (window.SV = window.SV || {});

  // amber/cyan/purple keep their old key names but now map to the instrument palette:
  // amber = signal accent (heartbeat), cyan = breathing, purple = movement
  SV.COLORS = {
    bg: '#050608', bg2: '#080A0E', surface: '#0D1016', line: '#1A1F27', line2: '#2A313C',
    text: '#E8ECF1', muted: '#9AA3B2', dim: '#6A7383',
    amber: '#C8FF3C', cyan: '#3FD0FF', purple: '#FF6B35', blue: '#5B7BFF'
  };
  // Stage codes used everywhere: 0 Awake, 1 REM, 2 Light, 3 Deep
  SV.STAGES = [
    { name: 'Awake', long: 'Awake', color: '#FF6B35', desc: 'Restless. Frequent movement, faster breathing.' },
    { name: 'REM', long: 'REM sleep', color: '#B18CFF', desc: 'Dreaming. Body still, heart and breath irregular.' },
    { name: 'Light', long: 'Light sleep', color: '#3FD0FF', desc: 'Settling in. Breathing evens out.' },
    { name: 'Deep', long: 'Deep sleep', color: '#5B7BFF', desc: 'Slow, steady breathing. Almost no movement.' }
  ];

  SV.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  SV.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  SV.lerp = (a, b, t) => a + (b - a) * t;
  SV.ease = (t) => 1 - Math.pow(1 - SV.clamp(t, 0, 1), 3);
  SV.smooth = (t) => { t = SV.clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  // Deterministic pseudo-random generator (mulberry32)
  SV.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /** Keep a canvas's backing store matched to its CSS size and devicePixelRatio.
   *  Calls onResize(ctx, w, h) with CSS-pixel dimensions. */
  SV.fitCanvas = function (canvas, onResize) {
    const ctx = canvas.getContext('2d');
    const state = { ctx, w: 0, h: 0 };
    let ready = false;
    const apply = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(r.width));
      const h = Math.max(1, Math.round(r.height));
      if (w === state.w && h === state.h) return;
      state.w = w; state.h = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (ready && onResize) onResize(ctx, w, h);
    };
    new ResizeObserver(apply).observe(canvas);
    apply();
    // first callback after the calling script has finished setting up
    queueMicrotask(() => { ready = true; onResize && onResize(ctx, state.w, state.h); });
    return state;
  };

  /** requestAnimationFrame loop that only runs while `el` is on screen. */
  SV.loopWhileVisible = function (el, frame) {
    let visible = false, raf = 0, last = 0;
    const tick = (now) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      frame(now / 1000, dt);
      raf = visible ? requestAnimationFrame(tick) : 0;
    };
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (visible && !raf) { last = 0; raf = requestAnimationFrame(tick); }
    }, { rootMargin: '100px' }).observe(el);
  };

  /** Progress 0..1 of scrolling through a tall `.scrolly` section. */
  SV.scrollProgress = function (section) {
    const r = section.getBoundingClientRect();
    const total = r.height - window.innerHeight;
    return total > 0 ? SV.clamp(-r.top / total, 0, 1) : 0;
  };

  /** Discrete steps for a `.scrolly` section: the scroll position only picks WHICH step is
      showing (step i owns progress [i/N, (i+1)/N)); the visuals then glide to that step's
      state on a timed ease, so nothing ever rests half-way. targetOf(i) is the animation value
      of a finished step i; onFrame(f, step, p) draws it. */
  SV.stepper = function (section, N, targetOf, onFrame, opts = {}) {
    const before = opts.before ?? targetOf(0);          // value while the section is still below
    const st = { f: before, step: -1, p: 0 };
    let from = st.f, to = st.f, t0 = 0, dur = 0, raf = 0;
    const easeIO = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
    function tick(now) {
      const u = dur ? Math.min(1, (now - t0) / dur) : 1;
      st.f = from + (to - from) * easeIO(u);
      onFrame(st.f, Math.max(0, st.step), st.p);
      raf = u < 1 ? requestAnimationFrame(tick) : 0;
    }
    st.update = function (jump) {
      // while a wheel/key step is scrolling, judge by where the scroll will END, so the
      // section's animation starts with the scroll instead of after it
      const off = SV.scrollGoal != null ? SV.scrollGoal - window.scrollY : 0;
      const r = section.getBoundingClientRect(), topAt = r.top - off, total = r.height - window.innerHeight;
      st.p = total > 0 ? SV.clamp(-topAt / total, 0, 1) : 0;
      const notYet = topAt > 1;
      const i = notYet ? -1 : SV.clamp(Math.floor(st.p * N), 0, N - 1);
      if (i !== st.step) {
        st.step = i;
        from = st.f; to = i < 0 ? before : targetOf(i);
        if (jump || SV.reducedMotion || SV.jumping) { st.f = to; dur = 0; onFrame(st.f, Math.max(0, i), st.p); return; }
        dur = opts.durOf ? opts.durOf(from, to) : Math.min(700, 400 + 150 * Math.abs(to - from));
        t0 = performance.now();
        if (!raf) raf = requestAnimationFrame(tick);
      } else if (!raf) onFrame(st.f, Math.max(0, st.step), st.p);
    };
    st.goTo = (i) => SV.scrollToProgress(section, (i + 0.5) / N);
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => { ticking = false; st.update(false); });
    }, { passive: true });
    window.addEventListener('resize', () => { st.step = -1; st.update(true); });
    return st;
  };

  /** Wheel stepping (desktop): one wheel/trackpad gesture moves the page to the next whole
      state, with a smooth timed scroll; it never rests half-way. Stops are every section's top
      and the middle of each scrolly step. Sections taller than the screen scroll freely
      inside, and step out at their ends. Keyboard, scrollbar and touch are left alone. */
  (function wheelStepper() {
    const mq = window.matchMedia('(min-width: 721px)');
    let freeGesture = false, freeTop = Infinity, stepTop = 0, stops = [], zones = [], anim = null, lastWheel = 0, locked = false, acc = 0, recent = [];
    const NAV = 0;
    function build() {
      stops = []; zones = [];
      const vh = window.innerHeight, maxY = document.documentElement.scrollHeight - vh;
      const els = [...document.querySelectorAll('.hero, .section, .scrolly, .footer')];
      const lastSec = els.filter((e) => !e.classList.contains('footer')).pop();
      // only 02-04 step; above 02 and from 05 on the page scrolls freely.
      // one stop at each edge of the stepped part, a free zone on either side
      const docTop = (el) => Math.min(maxY, Math.round(el.getBoundingClientRect().top + window.scrollY));
      const stepEl = document.getElementById('breathe'), freeEl = document.getElementById('night');
      stepTop = stepEl ? docTop(stepEl) : 0;
      freeTop = freeEl ? docTop(freeEl) : Infinity;
      if (freeEl) { stops.push(freeTop); zones.push([freeTop, maxY]); }
      els.forEach((el) => {
        const top = el.getBoundingClientRect().top + window.scrollY - NAV;
        if (top >= freeTop - 4 || top < stepTop - 4) return;
        // the last section owns the footer too, so the page never ends with a tiny extra step
        const h = el === lastSec ? maxY + vh - top : el.offsetHeight;
        if (el.classList.contains('scrolly') && h > vh + 4) {
          const N = +el.dataset.steps || 1, total = h - vh;
          for (let i = 0; i < N; i++) stops.push(top + NAV + total * (i + 0.5) / N);
        } else if (el.classList.contains('footer')) {
          stops.push(maxY);
        } else {
          const over = h - vh;
          if (over > vh * 0.35) {                           // much taller than the screen: page through it in screen-sized steps
            const n = Math.ceil(over / (vh * 0.8));
            for (let k = 0; k <= n; k++) stops.push(top + over * k / n);
          } else if (over > 0) {
            stops.push(top + over / 2);                     // only a little taller: one stop that centres it (no tiny second step)
          } else stops.push(top);
        }
      });
      stops = stops.map((y) => Math.max(0, Math.min(maxY, Math.round(y)))).sort((x, y) => x - y)
        .filter((y, i, a) => i === 0 || y - a[i - 1] > 8);
      // the free top part runs straight into 02's first step (02 is pinned, so it already shows 2.1)
      if (stepEl && stops.length) { stepTop = stops[0]; if (stepTop > 0) zones.unshift([0, stepTop]); }
    }
    const easeIO = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
    function go(y) {
      const y0 = window.scrollY, d = y - y0;
      const dur = Math.min(500, 300 + Math.abs(d) * 0.07);
      const t0 = performance.now();
      const html = document.documentElement, prev = html.style.scrollBehavior;
      html.style.scrollBehavior = 'auto';
      locked = true;
      cancelAnimationFrame(anim);
      SV.scrollGoal = y;
      window.dispatchEvent(new Event('scroll'));             // steppers pick their new step now
      const tick = (now) => {
        const u = Math.min(1, (now - t0) / dur);
        window.scrollTo({ top: y0 + d * easeIO(u), left: 0, behavior: 'instant' });
        if (u < 1) anim = requestAnimationFrame(tick);
        else { html.style.scrollBehavior = prev; anim = null; SV.scrollGoal = null; }
      };
      anim = requestAnimationFrame(tick);
    }
    window.addEventListener('wheel', (e) => {
      if (!mq.matches || SV.reducedMotion || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (e.target.closest && e.target.closest('input, textarea, select, dialog, .no-step')) return;
      const now = performance.now(), gap = now - lastWheel, mag = Math.abs(e.deltaY);
      lastWheel = now;
      // a trackpad keeps sending decaying "inertia" events after a swipe; a fresh swipe shows up
      // as a gap, or as the deltas suddenly growing again
      const avg = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : 0;
      const fresh = gap > 200 || (mag > 15 && mag > avg * 2);
      recent.push(mag); if (recent.length > 4) recent.shift();
      if (gap > 200) recent = [mag];
      const dir = Math.sign(e.deltaY), y = window.scrollY;
      // free scrolling inside a tall section, until its edge
      if (!anim && (!locked || fresh)) {                     // a new swipe may leave a step straight into a free part
        if (fresh) locked = false;
        const z = zones.find(([a, b]) => y >= a - 2 && y <= b + 2);
        if (z && ((dir > 0 && y < z[1] - 2) || (dir < 0 && y > z[0] + 2))) {
          // a native scroll that would slide into the stepped part stops at its edge instead
          const edge = dir < 0 && z[0] === freeTop && y + e.deltaY < freeTop ? freeTop
            : dir > 0 && z[1] === stepTop && y + e.deltaY > stepTop ? stepTop : null;
          if (edge !== null) {
            e.preventDefault(); locked = true;
            window.scrollTo({ top: edge, left: 0, behavior: 'instant' });
          }
          freeGesture = true;                                  // this swipe is scrolling natively; don't let its tail step
          return;
        }
      }
      e.preventDefault();
      // one gesture = one step: wait for the wheel to go quiet before the next step
      if (anim || ((locked || freeGesture) && !fresh)) return;
      locked = false; freeGesture = false;
      acc += e.deltaY;
      if (Math.abs(acc) < 6) return;
      acc = 0;
      const target = dir > 0 ? stops.find((s) => s > y + 4) : [...stops].reverse().find((s) => s < y - 4);
      if (target === undefined) return;
      go(target);
    }, { passive: false });
    // keyboard: arrow / page keys step through the same stops, with the same animation
    window.addEventListener('keydown', (e) => {
      if (!mq.matches || SV.reducedMotion || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target;
      if (t && t.closest && t.closest('input, textarea, select, dialog, [contenteditable]')) return;
      const k = e.key;
      if (k === ' ' && t.closest && t.closest('button, a, summary')) return;
      const dir = k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey) ? 1
        : k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey) ? -1 : 0;
      if (!dir) return;
      const y = window.scrollY;
      const z = zones.find(([a, b]) => y >= a - 2 && y <= b + 2);
      if (z && ((dir > 0 && y < z[1] - 2) || (dir < 0 && y > z[0] + 2))) {   // free scroll inside a tall section
        const jumpLen = k.startsWith('Arrow') ? 80 : window.innerHeight * 0.9;
        if (dir < 0 && z[0] === freeTop && y - jumpLen < freeTop) { e.preventDefault(); if (!anim) go(freeTop); }
        if (dir > 0 && z[1] === stepTop && y + jumpLen > stepTop) { e.preventDefault(); if (!anim) go(stepTop); }
        return;
      }
      e.preventDefault();
      if (anim) return;
      const target = dir > 0 ? stops.find((s) => s > y + 4) : [...stops].reverse().find((s) => s < y - 4);
      if (target !== undefined) go(target);
    });
    window.addEventListener('load', build);
    // images, fonts and the 3D canvases change the page height after load: keep the stops in step
    if (window.ResizeObserver) new ResizeObserver(() => { clearTimeout(build.t); build.t = setTimeout(build, 150); }).observe(document.body);
    window.addEventListener('resize', () => { clearTimeout(build.t); build.t = setTimeout(build, 150); });
    if (document.readyState !== 'loading') setTimeout(build, 0); else document.addEventListener('DOMContentLoaded', build);
    SV.rebuildStops = build;
    SV._stops = () => ({ stops, zones, stepTop, freeTop });
    // Nav links and "back to top": a quick fade, an instant jump, and the target section already
    // in its finished state, instead of a smooth scroll that replays every animation on the way
    const veil = document.createElement('div');
    veil.className = 'jump-veil';
    document.body.appendChild(veil);
    SV.jumpTo = function (y) {
      cancelAnimationFrame(anim); anim = null; locked = false; SV.scrollGoal = null;
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      y = Math.max(0, Math.min(maxY, Math.round(y)));
      if (SV.reducedMotion) { window.scrollTo(0, y); return; }
      veil.classList.add('on');
      setTimeout(() => {
        SV.jumping = true;
        window.scrollTo({ top: y, left: 0, behavior: 'instant' });   // beats html{scroll-behavior:smooth}
        setTimeout(() => { SV.jumping = false; veil.classList.remove('on'); }, 160);
      }, 150);
    };
    SV.jumpToEl = function (el) {
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      if (!stops.length) build();
      const first = stops.find((s) => s >= top - 4);
      SV.jumpTo(first !== undefined && first < top + el.offsetHeight ? first : top >= freeTop - 4 || top < stepTop - 4 ? top : top - 64);
    };
    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const id = a.getAttribute('href').slice(1);
      if (!id) return;
      if (id === 'top') { e.preventDefault(); SV.jumpTo(0); return; }
      const el = document.getElementById(id);
      if (!el || !el.closest('section, .hero')) return;
      e.preventDefault();
      SV.jumpToEl(el.matches('section, .hero') ? el : el.closest('section, .hero'));
    });
  })();

  /** Scroll the page so a `.scrolly` section shows progress p. */
  SV.scrollToProgress = function (section, p) {
    const top = section.getBoundingClientRect().top + window.scrollY;
    const total = section.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + total * p, behavior: SV.reducedMotion ? 'auto' : 'smooth' });
  };

  /** Draw a dense signal as a min/max band per pixel column (no aliasing). */
  SV.drawBand = function (ctx, data, x0, y0, w, h, scale, color, lineW) {
    const n = data.length;
    if (!n) return;
    const mid = y0 + h / 2;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW || 1;
    const perPx = n / w;
    ctx.beginPath();
    if (perPx <= 1) {
      for (let i = 0; i < n; i++) {
        const x = x0 + (i / (n - 1)) * w;
        const y = mid - data[i] * scale * h / 2;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      return;
    }
    for (let px = 0; px < w; px++) {
      const a = Math.floor(px * perPx), b = Math.min(n, Math.floor((px + 1) * perPx) + 1);
      let mn = Infinity, mx = -Infinity;
      for (let i = a; i < b; i++) { const v = data[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      const x = x0 + px + 0.5;
      ctx.moveTo(x, mid - mx * scale * h / 2);
      ctx.lineTo(x, mid - mn * scale * h / 2 + 0.5);
    }
    ctx.stroke();
  };

  /** Draw a smooth (already low-frequency) signal as a polyline. */
  SV.drawLine = function (ctx, data, x0, y0, w, h, scale, color, lineW, offset) {
    const n = data.length;
    const mid = y0 + h / 2 + (offset || 0);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW || 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const step = Math.max(1, Math.floor(n / (w * 1.5)));
    for (let i = 0; i < n; i += step) {
      const x = x0 + (i / (n - 1)) * w;
      const y = mid - data[i] * scale * h / 2;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  };

  /** Oscilloscope-style grid. */
  SV.drawGrid = function (ctx, w, h, cols, rows) {
    ctx.strokeStyle = 'rgba(42,49,60,.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < cols; i++) { const x = Math.round(i * w / cols) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let j = 1; j < rows; j++) { const y = Math.round(j * h / rows) + 0.5; ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
  };

  SV.fetchJSON = async function (url) {
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok) return null;
      return await r.json();
    } catch (e) { return null; }
  };

  SV.fmtClock = function (minutesFromMidnight) {
    let m = Math.round(minutesFromMidnight) % 1440; if (m < 0) m += 1440;
    const h24 = Math.floor(m / 60), mm = m % 60;
    const h = h24 % 12 === 0 ? 12 : h24 % 12;
    return h + ':' + String(mm).padStart(2, '0') + ' ' + (h24 < 12 ? 'AM' : 'PM');
  };
})();
