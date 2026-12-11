/* Page-wide behaviour: nav, reveals, hero, mini waves, numbers, team, BibTeX, video. */
(function () {
  const SV = window.SV, C = SV.COLORS;

  // ------------------------------------------------------------------
  // CONFIG: edit these when real assets arrive
  // ------------------------------------------------------------------
  // Paste a YouTube embed link (e.g. 'https://www.youtube.com/embed/XXXXXXXX')
  // or a local file path (e.g. 'assets/video/sleepvibe.mp4'). Empty = "coming soon".
  const VIDEO_URL = 'assets/video/sleepvibe.mp4';   // compressed from data/IMWUT.mp4 (720p, ~6 MB)

  // Team: headshots go in assets/team/<file>. Missing photos fall back to initials.
  const TEAM = [
    { name: 'Jiale Zhang', aff: 'UMich', photo: 'jiale-zhang.jpg', url: '#' },
    { name: 'Shufeng Yin', aff: 'UMich', photo: 'shufeng-yin.jpg', url: '#' },
    { name: 'Lingxiao Yang', aff: 'UMich', photo: 'lingxiao-yang.jpg', url: '#' },
    { name: 'Jisu Yim', aff: 'UMich', photo: 'jisu-yim.jpg', url: '#' },
    { name: 'Kaiyi Guo', aff: 'UMich', photo: 'kaiyi-guo.jpg', url: '#' },
    { name: 'Yuxuan Miao', aff: 'UW', photo: 'yuxuan-miao.jpg', url: '#' },
    { name: 'Daniel Vena', aff: 'BWH / HMS', photo: 'daniel-vena.jpg', url: '#' },
    { name: 'Pei Zhang', aff: 'UMich', photo: 'pei-zhang.jpg', url: '#' },
    { name: 'Yiyue Luo', aff: 'UW', photo: 'yiyue-luo.jpg', url: '#' },
    { name: 'Junyi Zhu', aff: 'UMich', photo: 'junyi-zhu.jpg', url: '#' }
  ];

  // ---------------- nav ----------------
  const nav = document.getElementById('nav');
  const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 40);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const toggle = nav.querySelector('.nav-toggle');
  const links = document.getElementById('nav-links');
  toggle.addEventListener('click', () => {
    const open = links.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open);
  });
  links.addEventListener('click', (e) => {
    if (e.target.tagName === 'A') { links.classList.remove('open'); toggle.setAttribute('aria-expanded', false); }
  });

  // highlight the section in view
  const navMap = new Map([...links.querySelectorAll('a')].map((a) => [a.getAttribute('href').slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      const a = navMap.get(e.target.id);
      if (a && e.isIntersecting) { navMap.forEach((x) => x.classList.remove('active')); a.classList.add('active'); }
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  navMap.forEach((_, id) => { const s = document.getElementById(id); s && spy.observe(s); });

  // ---------------- reveal on scroll ----------------
  const rev = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); rev.unobserve(e.target); } });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = (i % 3) * 80 + 'ms';
    rev.observe(el);
  });

  // ---------------- hero video (falls back to the SVG placeholder) ----------------
  const video = document.querySelector('.hero-video');
  if (video) {
    video.addEventListener('canplay', () => video.classList.add('ready'));
    const sources = video.querySelectorAll('source');
    let failed = 0;
    sources.forEach((s) => s.addEventListener('error', () => { if (++failed === sources.length) video.remove(); }));
    if (SV.reducedMotion) video.pause();
  }

  // ---------------- hero oscilloscope background ----------------
  (function heroScope() {
    const el = document.getElementById('hero-scope');
    if (!el) return;
    const c = SV.fitCanvas(el);
    const rnd = SV.rng(3);
    const noise = Array.from({ length: 4096 }, () => rnd() - 0.5);
    const beat = (ph) => (ph < 0.09 ? Math.exp(-ph / 0.025) * Math.sin((ph / 0.09) * Math.PI * 3) : 0);
    SV.loopWhileVisible(el, (t) => {
      const { ctx, w, h } = c;
      const tt = SV.reducedMotion ? 0 : t;
      ctx.clearRect(0, 0, w, h);
      // grid
      const g = 64;
      ctx.strokeStyle = 'rgba(42,49,60,.35)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = (w % g) / 2; x < w; x += g) { ctx.moveTo(Math.round(x) + .5, 0); ctx.lineTo(Math.round(x) + .5, h); }
      for (let y = (h % g) / 2; y < h; y += g) { ctx.moveTo(0, Math.round(y) + .5); ctx.lineTo(w, Math.round(y) + .5); }
      ctx.stroke();
      // centre ticks
      const y0 = h * (w < 720 ? 0.3 : 0.24);
      ctx.strokeStyle = 'rgba(106,115,131,.5)';
      ctx.beginPath();
      for (let x = 0; x < w; x += 8) { ctx.moveTo(x + .5, y0 - (x % 64 === 0 ? 5 : 2)); ctx.lineTo(x + .5, y0 + (x % 64 === 0 ? 5 : 2)); }
      ctx.stroke();
      const sec = w / 6; // px per second on screen
      // CH1: hum carrier with breathing envelope + heartbeat spikes
      ctx.strokeStyle = 'rgba(200,255,60,.75)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let px = 0; px <= w; px += 1) {
        const s = px / sec + tt;
        const env = 0.55 - 0.18 * Math.sin(s * 2 * Math.PI * 13 / 60);
        const hum = Math.sin(px * 0.9 + tt * 40) * env * 26;
        const hb = beat(((s * 58) / 60) % 1) * 70;
        const y = y0 - hum - hb + noise[(px + Math.floor(tt * 400)) & 4095] * 4;
        px ? ctx.lineTo(px, y) : ctx.moveTo(px, y);
      }
      ctx.stroke();
      // CH2: breathing (extracted envelope)
      ctx.strokeStyle = 'rgba(63,208,255,.4)'; ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let px = 0; px <= w; px += 2) {
        const s = px / sec + tt;
        const y = h * 0.78 - Math.sin(s * 2 * Math.PI * 13 / 60) * 26;
        px ? ctx.lineTo(px, y) : ctx.moveTo(px, y);
      }
      ctx.stroke();
      if (w < 720) return;
      ctx.fillStyle = 'rgba(106,115,131,.8)'; ctx.font = '10px "Geist Mono", monospace';
      ctx.fillText('RAW · 200 mV/div', w - 160, y0 + 52);
      ctx.fillText('CH2  BREATH ENV', w - 190, h * 0.78 - 44);
    });
  })();

  // ---------------- hero HUD ----------------
  (function hud() {
    const hEl = document.getElementById('hud-heart'), bEl = document.getElementById('hud-breath');
    if (!hEl) return;
    const hc = SV.fitCanvas(hEl), bc = SV.fitCanvas(bEl);
    const stageEl = document.getElementById('hud-stage'), hrEl = document.getElementById('hud-hr'),
      rrEl = document.getElementById('hud-rr'), clockEl = document.getElementById('hud-clock');
    // a little looping "night": stage changes every few seconds
    const cycle = [3, 3, 2, 1, 2, 3];
    const hrBy = [70, 64, 60, 56], rrBy = [16, 15, 13, 12];
    const beat = (ph) => (ph < 0.12 ? Math.sin((ph / 0.12) * Math.PI * 2) * (ph < 0.06 ? 1 : 0.55) : 0);
    let lastStage = -1;
    SV.loopWhileVisible(hEl, (t) => {
      const idx = Math.floor(t / 6) % cycle.length, st = cycle[idx];
      const hr = hrBy[st], rr = rrBy[st];
      if (st !== lastStage) {
        lastStage = st;
        stageEl.textContent = SV.STAGES[st].name.toUpperCase();
        stageEl.style.color = SV.STAGES[st].color;
        hrEl.textContent = hr;
        rrEl.textContent = rr;
      }
      const secs = 3 * 3600 + 12 * 60 + Math.floor(t * 4);
      clockEl.textContent = [secs / 3600, (secs / 60) % 60, secs % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':');
      const tt = SV.reducedMotion ? 0 : t;
      [[hc, (x) => -beat(((tt + x * 2.4) * hr / 60) % 1) * 0.8, C.amber],
       [bc, (x) => Math.sin((tt + x * 2.4) * rr / 60 * Math.PI * 2) * 0.7, C.cyan]].forEach(([c, f, col]) => {
        const { ctx, w, h } = c;
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = col; ctx.lineWidth = 1.25; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let px = 0; px <= w; px += 1) {
          const y = h / 2 + f(px / w) * h / 2;
          px ? ctx.lineTo(px, y) : ctx.moveTo(px, y);
        }
        ctx.stroke();
      });
    });
  })();

  // ---------------- "Your bed is listening" mini waves ----------------
  document.querySelectorAll('canvas.mini-wave').forEach((cv) => {
    const c = SV.fitCanvas(cv);
    const kind = cv.dataset.wave;
    const color = { heart: C.amber, breath: C.cyan, move: C.purple }[kind];
    const rnd = SV.rng(7);
    const noise = Array.from({ length: 512 }, () => rnd() - 0.5);
    const f = {
      heart: (x) => { const ph = (x * 3.2) % 1; return ph < 0.08 ? Math.sin((ph / 0.08) * Math.PI * 2) * 0.85 : 0; },
      breath: (x) => Math.sin(x * Math.PI * 2 * 1.6) * 0.7,
      move: (x) => { const ph = (x * 0.9) % 1; const env = ph > 0.35 && ph < 0.6 ? Math.sin(((ph - 0.35) / 0.25) * Math.PI) : 0; return env * noise[Math.floor(x * 180) & 511] * 1.9; }
    }[kind];
    SV.loopWhileVisible(cv, (t) => {
      const { ctx, w, h } = c;
      const off = SV.reducedMotion ? 0 : t * 0.25;
      ctx.clearRect(0, 0, w, h);
      SV.drawGrid(ctx, w, h, 12, 4);
      ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let px = 0; px <= w; px++) {
        const y = h / 2 - f(px / w + off) * h / 2;
        px ? ctx.lineTo(px, y) : ctx.moveTo(px, y);
      }
      ctx.stroke();
    });
  });

  // ---------------- numbers count-up ----------------
  const counter = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      counter.unobserve(e.target);
      const el = e.target, to = parseFloat(el.dataset.count), dec = +(el.dataset.decimals || 0), suf = el.dataset.suffix || '';
      if (SV.reducedMotion || to === 0) return;
      const t0 = performance.now(), dur = 1400;
      const step = (now) => {
        const k = SV.ease((now - t0) / dur);
        el.textContent = (to * k).toFixed(dec) + suf;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, { threshold: 0.6 });
  document.querySelectorAll('[data-count]').forEach((el) => counter.observe(el));

  // ---------------- team ----------------
  // GitHub-style identicon: a 5x5 mirrored pixel pattern from a hash of the name, in a site colour
  function identicon(name, idx) {
    let h = 2166136261;
    for (const ch of name) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const rnd = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
    const cols = ['#C8FF3C', '#3FD0FF', '#FF6B35', '#8C7BFF', '#FFC94A', '#4CE0B3'];
    const c = cols[idx % cols.length];                // neighbours never share a colour
    let cells = '';
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) {
      if (rnd() < 0.5) continue;
      [x, 4 - x].filter((v, i, a) => a.indexOf(v) === i)
        .forEach((xx) => { cells += '<rect x="' + (1 + xx) + '" y="' + (1 + y) + '" width="1" height="1"/>'; });
    }
    return '<svg viewBox="0 0 7 7" aria-hidden="true" shape-rendering="crispEdges"><rect width="7" height="7" fill="#0E1218"/><g fill="' + c + '">' + cells + '</g></svg>';
  }
  const teamEl = document.getElementById('team');
  TEAM.forEach((p, idx) => {
    const li = document.createElement('li');
    // no personal page yet ('#') -> plain, non-clickable card
    const hasUrl = p.url && p.url !== '#';
    const a = document.createElement(hasUrl ? 'a' : 'span');
    if (hasUrl) { a.href = p.url; a.target = '_blank'; a.rel = 'noopener'; } else a.className = 'tm';
    const av = document.createElement('span');
    av.className = 'avatar';
    av.classList.add('identicon');
    av.innerHTML = identicon(p.name, idx);                  // shown until (unless) a headshot loads
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.onload = () => { av.classList.remove('identicon'); av.appendChild(img); };
    img.src = 'assets/team/' + p.photo;
    const n = document.createElement('span'); n.className = 'tname'; n.textContent = p.name;
    const f = document.createElement('span'); f.className = 'taff'; f.textContent = p.aff;
    a.append(av, n, f); li.appendChild(a); teamEl.appendChild(li);
  });

  // ---------------- BibTeX copy ----------------
  const copyBtn = document.getElementById('copy-bib');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const text = document.getElementById('bib-text').textContent;
    try { await navigator.clipboard.writeText(text); copyBtn.textContent = 'Copied'; }
    catch (e) {
      const r = document.createRange(); r.selectNodeContents(document.getElementById('bib-text'));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); copyBtn.textContent = 'Press ⌘C';
    }
    setTimeout(() => (copyBtn.textContent = 'Copy'), 1800);
  });

  // ---------------- video modal ----------------
  const modal = document.getElementById('video-modal');
  const frame = document.getElementById('video-frame');
  const openVideo = () => {
    if (VIDEO_URL) {
      frame.innerHTML = '';
      if (/\.(mp4|webm)$/i.test(VIDEO_URL)) {
        const v = document.createElement('video');
        v.src = VIDEO_URL; v.controls = true; v.autoplay = true; v.playsInline = true;
        frame.appendChild(v);
      } else {
        const f = document.createElement('iframe');
        f.src = VIDEO_URL + (VIDEO_URL.includes('?') ? '&' : '?') + 'autoplay=1';
        f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        f.allowFullscreen = true;
        f.title = 'SleepVibe video';
        frame.appendChild(f);
      }
    }
    modal.showModal();
  };
  const closeVideo = () => { modal.close(); };
  modal.addEventListener('close', () => { if (VIDEO_URL) frame.innerHTML = ''; });
  document.querySelectorAll('[data-open-video]').forEach((b) => b.addEventListener('click', openVideo));
  const toTop = document.getElementById('to-top');
  if (toTop) toTop.addEventListener('click', () => (SV.jumpTo ? SV.jumpTo(0) : window.scrollTo(0, 0)));
  modal.querySelector('.modal-close').addEventListener('click', closeVideo);
  modal.addEventListener('click', (e) => { if (e.target === modal) closeVideo(); });
})();
