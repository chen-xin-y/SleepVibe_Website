/* "Inside the bed" in 3D: one slat of the real bed, close up, and the real parts
   arriving one per scroll step (true scale, from the CAD file and datasheets):
   3.1 whole frame, then zoom to one slat · 3.2 claw bracket slides onto the slat · 3.3 SM-24 geophone
   onto the shelf · 3.4 Dayton DAEX32QMB-4 exciter stuck under the same slat, the slat hums ·
   3.5 a sandbag on the slat; sand runs in and out on a loop: more load, weaker hum.
   From 3.3 a small scope, wired to the geophone, shows what it measures.
   Scroll progress comes from assembly.js (window.SV.asm.f, 0..5). */
import * as THREE from 'three';

const SV = window.SV;
const host = document.getElementById('asm-3d');
const svg = document.getElementById('asm-svg');

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch (e) { return false; }
}
if (host && webglOK() && !(SV.ASM_FRAMES > 0)) init();

function init() {
  const COL = { line: 0x9AA3B2, dim: 0x3A4250, text: 0xE8ECF1, fill: 0x0B0E13, acc: 0xC8FF3C, breath: 0x3FD0FF, move: 0xFF6B35, white: 0xD8DDE5 };
  const mm = 0.001;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1.3, 0.01, 10);

  const lineMat = (c, o = 1) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o });
  const fillMat = (c = COL.fill, o = 0.95) => new THREE.MeshBasicMaterial({
    color: c, transparent: true, opacity: o, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
  });
  function solid(geo, edge, opts = {}) {
    const g = new THREE.Group();
    const fill = opts.fill || fillMat();
    const lines = opts.lines || lineMat(edge, opts.opacity ?? 1);
    g.add(new THREE.Mesh(geo, fill), new THREE.LineSegments(new THREE.EdgesGeometry(geo, opts.angle ?? 20), lines));
    g.userData = { fill, lines, baseFill: fill.opacity, baseLine: lines.opacity };
    return g;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  function ringGeo(r, n) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }
  // fade a whole group in/out
  function setAlpha(obj, a) {
    obj.visible = a > 0.002;
    obj.traverse((o) => {
      if (o.userData && o.userData.fill) { o.userData.fill.opacity = o.userData.baseFill * a; o.userData.lines.opacity = o.userData.baseLine * a; }
    });
  }

  // ---------------- slats (61 x 18 mm, 107.5 mm pitch, slightly arched) ----------------
  const SW = 61 * mm, ST = 18 * mm, LEN = 0.90, ARCH = 0.015, PITCH = 0.1075;
  const archY = (z) => ARCH * (1 - (z / (LEN / 2)) ** 2);
  function slatGeo() {
    const g = new THREE.BoxGeometry(SW, ST, LEN, 1, 1, 24);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + archY(p.getZ(i)));
    return g;
  }
  const slat = solid(slatGeo(), COL.text, { fill: fillMat(0x1B2028, 0.96), angle: 25 });
  scene.add(slat);

  // the whole bed frame (IKEA NEIDEN twin, as in the principle section), drawn around the
  // instrumented slat (5th from the head). Shown first, then faded away as we zoom in.
  const frame = new THREE.Group();
  {
    const SB = 0.261;                                           // slat centre height in bed coordinates
    const B = (x, y, z) => new THREE.Vector3(x + 0.43, y - SB, z);   // bed coords -> this scene
    const add = (geo, edge, at, opts) => { const o = solid(geo, edge, opts); o.position.copy(at); frame.add(o); return o; };
    const L = 1.95, W = 1.01, POST = 0.06, RAIL_T = 0.025, xIn = L / 2 - POST, zRail = W / 2 - RAIL_T / 2 - 0.005;
    [-1, 1].forEach((sd) => add(box(2 * xIn, 0.10, RAIL_T), COL.line, B(0, 0.25, sd * zRail)));
    [-1, 1].forEach((sd) => add(box(RAIL_T, 0.10, W - 2 * POST), COL.line, B(sd * (xIn + RAIL_T / 2 - 0.005), 0.25, 0)));
    [[-1, 0.65], [1, 0.30]].forEach(([a2, h]) => [-1, 1].forEach((b2) =>
      add(box(POST, h, POST), COL.line, B(a2 * (L / 2 - POST / 2), h / 2, b2 * (W / 2 - POST / 2)))));
    add(box(RAIL_T, 0.14, W - 2 * POST), COL.line, B(-(xIn + RAIL_T / 2 - 0.005), 0.55, 0));
    add(box(0.04, 0.025, W - 2 * POST), COL.dim, B(0.06, SB - ST / 2 - 0.085, 0));
    for (let i = 0; i < 17; i++) {
      const x = -0.86 + i * PITCH;
      if (i !== 4) add(slatGeo(), COL.dim, B(x, SB, 0), { fill: fillMat(0x1B2028, 0.9), angle: 25 });
      [-1, 1].forEach((sd) => add(box(SW + 0.008, 0.016, 0.04), COL.white, B(x, SB - 0.004, sd * (LEN / 2 - 0.018)), { lines: lineMat(COL.white, 0.35) }));
    }
    const grid = new THREE.GridHelper(4, 20, COL.dim, 0x161B22);
    grid.position.copy(B(0, 0, 0));
    grid.material.transparent = true;
    grid.userData = { fill: { opacity: 0 }, lines: grid.material, baseFill: 0, baseLine: 0.6 };
    frame.add(grid);
  }
  scene.add(frame);

  // ---------------- unit parts (positions are their final, assembled places) ----------------
  const GEO_Z = 0.06, EXC_Z = -0.075;
  const yTopG = ST / 2 + archY(GEO_Z), yBotE = -ST / 2 + archY(EXC_Z);
  const accLines = () => lineMat(COL.acc), accFill = () => fillMat(0x10140A, 0.95);

  // bracket: CAD profile B_c1, claw on top (y' = 61 - y), 100 mm along the slat
  const bracket = new THREE.Group();
  {
    const P = [[-3, -3], [64, -3], [64, 21], [58, 21], [58, 18], [61, 18], [61, 0], [0, 0], [0, 18], [3, 18],
      [3, 21], [0, 21], [0, 61], [61, 61], [61, 64], [-3, 64]];
    const shape = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x * mm, (61 - y) * mm)).reverse());
    const b = solid(new THREE.ExtrudeGeometry(shape, { depth: 100 * mm, bevelEnabled: false }), COL.acc, { lines: accLines(), fill: accFill() });
    b.position.set(-30.5 * mm, yTopG - 61 * mm, -50 * mm);
    bracket.add(b);
  }
  bracket.position.set(0, 0, GEO_Z);
  scene.add(bracket);
  // SM-24 geophone, Ø25.4 x 32 mm, standing on the shelf
  const geophone = solid(new THREE.CylinderGeometry(12.7 * mm, 12.7 * mm, 32 * mm, 24), COL.breath, { fill: fillMat(0x07161C, 0.95) });
  const GEO_HOME = new THREE.Vector3(0, yTopG - 61 * mm + 16 * mm, GEO_Z);
  scene.add(geophone);

  // Dayton DAEX32QMB-4: 80 mm across, 4 arms on white VHB feet, body + magnet below
  const exciter = new THREE.Group();
  {
    const footH = 0.005, armH = 0.004, R = 0.040;
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4;
      const foot = solid(new THREE.CylinderGeometry(0.008, 0.008, footH, 28), COL.white, { lines: lineMat(COL.white, 0.9) });
      foot.position.set(Math.cos(a) * (R - 0.008), -footH / 2, Math.sin(a) * (R - 0.008));
      const arm = solid(box(R - 0.012, armH, 0.012), COL.move, { fill: fillMat(0x1A0C06, 0.95) });
      arm.position.set(Math.cos(a) * (R - 0.012) / 2, -footH - armH / 2, Math.sin(a) * (R - 0.012) / 2);
      arm.rotation.y = -a;
      exciter.add(foot, arm);
    }
    const body = solid(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 28), COL.move, { fill: fillMat(0x1A0C06, 0.95) });
    body.position.y = -footH - armH / 2 - 0.003;
    const magnet = solid(new THREE.CylinderGeometry(0.019, 0.019, 0.011, 28), COL.move, { fill: fillMat(0x1A0C06, 0.95) });
    magnet.position.y = body.position.y - 0.003 - 0.0055;
    exciter.add(body, magnet);
  }
  const EXC_HOME = new THREE.Vector3(0, yBotE, EXC_Z);
  scene.add(exciter);

  // 3.5: a sandbag on the slat. Sand runs in and out on its own (no interaction), so the load
  // keeps changing; more sand = more load = weaker hum.
  const SLAT_TOP = ST / 2 + ARCH;
  const BAG_W = 0.16, BAG_H = 0.085, BAG_D = 0.12;
  function pillowGeo(w, h, d, puff) {                       // a soft, rounded sack shape, bottom at y = 0
    const g = new THREE.BoxGeometry(w, h, d, 10, 6, 8);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2), z = p.getZ(i) / (d / 2);
      const k = 1 - puff * (y * y);                          // pinched towards top and bottom seams
      p.setX(i, p.getX(i) * (1 - 0.18 * y * y) * (1 + 0.04 * (1 - z * z)));
      p.setZ(i, p.getZ(i) * (1 - 0.18 * y * y) * (1 + 0.04 * (1 - x * x)));
      p.setY(i, (p.getY(i) * (1 - 0.25 * x * x * z * z)) * k + h / 2);
    }
    return g;
  }
  const weight = new THREE.Group();
  const bag = solid(pillowGeo(BAG_W, BAG_H, BAG_D, 0.0), 0xC9B48A, {
    fill: new THREE.MeshBasicMaterial({ color: 0x1A1710, transparent: true, opacity: 0.35, depthWrite: false }), opacity: 0.85, angle: 35
  });
  const sand = solid(pillowGeo(BAG_W * 0.9, BAG_H * 0.92, BAG_D * 0.88, 0.0), 0xE0B060, {
    fill: fillMat(0x3A2A12, 0.9), opacity: 0.55, angle: 35
  });
  sand.position.y = 0.002;
  const tie = solid(new THREE.CylinderGeometry(0.005, 0.009, 0.016, 12), 0xC9B48A, { opacity: 0.85 });
  weight.add(sand, bag, tie);
  scene.add(weight);
  const load = { kg: 40 };                                  // 10..90 kg, cycles on its own
  const humAmp = () => 1 / (1 + load.kg / 45);              // heavier load -> smaller carrier amplitude

  // hum ripples under the slat (imperceptible: glow + faint rings, no shaking)
  const ripples = [0, 1, 2].map(() => {
    const r = new THREE.LineLoop(ringGeo(1, 48), lineMat(COL.move, 0));
    r.material.depthWrite = false;
    r.rotation.x = -Math.PI / 2;
    r.position.set(0, yBotE - 0.012, EXC_Z);
    scene.add(r);
    return r;
  });

  // ---------------- labels ----------------
  const tags = [
    { text: 'SLAT · 61 × 18 MM', at: () => new THREE.Vector3(0, ST / 2 + archY(0.25), 0.25), off: [-40, -46], from: 0.4, to: 1.2 },
    { text: 'BED FRAME · NEIDEN TWIN', at: () => new THREE.Vector3(0.43 + 0.9, 0.04, 0.5), off: [30, -50], from: -0.5, to: 0.25 },
    { text: 'A · AMPLIFIER BRACKET', at: () => bracket.localToWorld(new THREE.Vector3(-32 * mm, yTopG - 40 * mm, 0.05)), off: [16, 64], from: 1, to: 4.2, cls: 'c-acc' },
    { text: 'B · SM-24 GEOPHONE', at: () => geophone.position.clone(), off: [80, 36], from: 2, to: 4.2, cls: 'c-breath' },
    { text: 'C · SOUND EXCITER', at: () => exciter.position.clone().add(new THREE.Vector3(0, -0.018, 0)), off: [40, -70], from: 3, to: 4.2, cls: 'c-move' },
    { text: 'SANDBAG', at: () => weight.position.clone().add(new THREE.Vector3(BAG_W / 2, BAG_H * 0.5, 0)), off: [46, -30], from: 4, to: 9 }
  ];
  const svgNS = 'http://www.w3.org/2000/svg';
  const leaders = document.createElementNS(svgNS, 'svg');
  leaders.setAttribute('class', 'leaders3d');
  leaders.setAttribute('aria-hidden', 'true');
  host.appendChild(leaders);
  tags.forEach((t) => {
    t.el = document.createElement('span'); t.el.className = 'tag3d ' + (t.cls || ''); t.el.textContent = t.text; host.appendChild(t.el);
    t.line = document.createElementNS(svgNS, 'polyline'); t.line.setAttribute('class', 'leader ' + (t.cls || '')); leaders.appendChild(t.line);
    t.dot = document.createElementNS(svgNS, 'circle'); t.dot.setAttribute('r', '2.5'); t.dot.setAttribute('class', 'leader-dot ' + (t.cls || '')); leaders.appendChild(t.dot);
  });

  // ---------------- live scope, wired to the geophone (from 3.3) ----------------
  const scopeBox = document.createElement('div');
  scopeBox.className = 'asm-scope';
  scopeBox.innerHTML = '<div class="asm-scope-bar"><span>GEOPHONE · LIVE</span><b>quiet</b></div><canvas></canvas>';
  host.appendChild(scopeBox);
  const scopeNote = scopeBox.querySelector('b');
  const scopeCv = SV.fitCanvas(scopeBox.querySelector('canvas'));
  const wire = document.createElementNS(svgNS, 'polyline'); wire.setAttribute('class', 'leader c-breath wire'); leaders.appendChild(wire);
  const wireDot = document.createElementNS(svgNS, 'circle'); wireDot.setAttribute('r', '2.5'); wireDot.setAttribute('class', 'leader-dot c-breath'); leaders.appendChild(wireDot);
  const nrand = SV.rng(5);
  let ampShown = 0;
  function drawScope(t, target, on) {
    const { ctx, w, h } = scopeCv;
    ctx.clearRect(0, 0, w, h);
    SV.drawGrid(ctx, w, h, 8, 4);
    ampShown += (target - ampShown) * 0.12;
    const A = ampShown * h * 0.42, mid = h / 2;
    ctx.strokeStyle = SV.COLORS.cyan; ctx.lineWidth = 1.2; ctx.globalAlpha = on;
    ctx.beginPath();
    const WIN = 0.12;                                      // seconds shown: a few cycles of the 55 Hz hum
    for (let x = 0; x <= w; x += 1) {
      const tt = t + x / w * WIN;
      const y = mid - A * Math.sin(2 * Math.PI * 55 * tt) - (nrand() - 0.5) * h * 0.035;
      x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke(); ctx.globalAlpha = 1;
    return target;
  }

  // ---------------- size / takeover ----------------
  function resize() {
    const r = host.getBoundingClientRect();
    if (!r.width) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.fov = camera.aspect < 1 ? 40 : 30;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  if (svg) svg.style.display = 'none';
  host.hidden = false;
  SV.asm3d = true;
  resize();

  const ease = (x) => SV.ease(Math.max(0, Math.min(1, x)));
  const target = new THREE.Vector3(0, -0.035, -0.01);
  const v = new THREE.Vector3();
  const white = new THREE.Color(COL.text), orange = new THREE.Color(COL.move);

  SV.loopWhileVisible(host, (now) => {
    const A = SV.asm || { f: 0 };
    const f = A.f, t = now;
    const k = (i) => ease((f - i) / 0.6);
    const kb = ease((f - 0.6) / 0.7), kg = k(2), ke = k(3), kw = k(4);

    // 3.1: overview of the whole frame, then the rest fades and we zoom in to one slat
    const zf = SV.smooth(f / 0.9);                      // 3.1 rests on the overview; zoom and bracket overlap on the way to 3.2
    setAlpha(frame, 1 - SV.smooth(f / 0.5));
    // bracket slides on from the open end of the slat (it clamps on, no screws)
    bracket.position.z = GEO_Z + (1 - kb) * 0.42;
    setAlpha(bracket, Math.min(1, kb * 3));
    // geophone rises onto the shelf
    geophone.position.copy(GEO_HOME); geophone.position.y -= (1 - kg) * 0.16;
    setAlpha(geophone, Math.min(1, kg * 3));
    // exciter rises and sticks under the slat
    exciter.position.copy(EXC_HOME); exciter.position.y -= (1 - ke) * 0.16;
    setAlpha(exciter, Math.min(1, ke * 3));
    // 3.5: the weight comes down onto the slat; its height follows the load
    // sand fills and drains on a slow loop once the bag is down
    const fill = 0.5 - 0.5 * Math.cos(Math.max(0, t - (SV._bagT0 ??= t)) * (2 * Math.PI / 7));   // 0..1, 7 s period
    if (kw < 0.05) SV._bagT0 = t;                          // restart the loop each time 3.5 is reached
    load.kg = 10 + 80 * fill;
    sand.scale.set(1, 0.12 + 0.88 * fill, 1);
    bag.scale.set(1 + 0.05 * (1 - fill), 0.55 + 0.45 * fill, 1 + 0.05 * (1 - fill));   // the sack slumps as it empties
    tie.position.y = BAG_H * (0.55 + 0.45 * fill) + 0.01;
    weight.position.set(0, SLAT_TOP + (1 - kw) * 0.3, 0);
    setAlpha(weight, kw);
    // hum starts once the exciter is on (3.4); a heavier load damps it
    const hum = SV.smooth((f - 3.4) / 0.4);
    const amp = hum * (kw > 0 ? 1 - kw + kw * humAmp() : 1);
    slat.children[1].material.color.copy(white).lerp(orange, amp * 0.8);
    ripples.forEach((r, i) => {
      const q = (t * 1.2 + i / 3) % 1;
      r.scale.setScalar(0.03 + q * 0.2 * (0.4 + 0.6 * amp));
      r.material.opacity = amp * (1 - q) * 0.45;
      r.visible = r.material.opacity > 0.002;
    });

    // camera: overview first, then down to the slat; backs off a little for the weight
    // fixed 3/4 product-style view, a little above the slat, looking into the bracket's open side; no sway
    const lerp = (a2, b2, u) => a2 + (b2 - a2) * u;
    const az = lerp(0.62, 0.72, zf), el = lerp(0.62, 0.16 + 0.14 * kw, zf), dist = lerp(3.5, 0.50 + 0.2 * kw, zf);
    target.set(lerp(0.5, 0, zf), lerp(0.0, -0.03 + 0.05 * kw, zf), lerp(0, -0.01, zf));
    camera.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(target);
    renderer.render(scene, camera);

    const r = host.getBoundingClientRect();
    tags.forEach((tg) => {
      const show = f >= tg.from + 0.5 && f < tg.to;
      tg.el.style.display = tg.line.style.display = tg.dot.style.display = show ? '' : 'none';
      if (!show) return;
      v.copy(tg.at()).project(camera);
      const x = (v.x + 1) / 2 * r.width, y = (1 - v.y) / 2 * r.height;
      const lx = x + tg.off[0], ly = y + tg.off[1], right = tg.off[0] >= 0, elbow = lx + (right ? -10 : 10);
      tg.line.setAttribute('points', x.toFixed(1) + ',' + y.toFixed(1) + ' ' + elbow.toFixed(1) + ',' + ly.toFixed(1) + ' ' + lx.toFixed(1) + ',' + ly.toFixed(1));
      tg.dot.setAttribute('cx', x.toFixed(1)); tg.dot.setAttribute('cy', y.toFixed(1));
      tg.el.style.transform = 'translate(' + (right ? lx + 4 : lx - 4).toFixed(1) + 'px,' + ly.toFixed(1) + 'px) translate(' + (right ? '0' : '-100%') + ',-50%)';
          });

    // scope + wire to the geophone, from 3.3 on
    const scopeOn = SV.smooth((f - 2.5) / 0.4);
    scopeBox.style.opacity = scopeOn.toFixed(3);
    scopeBox.style.visibility = scopeOn > 0.01 ? 'visible' : 'hidden';
    wire.style.display = wireDot.style.display = scopeOn > 0.01 ? '' : 'none';
    if (scopeOn > 0.01) {
      const a = drawScope(t, amp, scopeOn);
      scopeNote.textContent = hum < 0.05 ? 'quiet · no hum yet' : 'hum amp ' + a.toFixed(2);
      v.copy(geophone.position).project(camera);
      const gx = (v.x + 1) / 2 * r.width, gy = (1 - v.y) / 2 * r.height;
      const sb = scopeBox.getBoundingClientRect();
      const sx = sb.right - r.left, sy = sb.top - r.top + 24;
      wire.setAttribute('points', sx.toFixed(1) + ',' + sy.toFixed(1) + ' ' + (sx + 18).toFixed(1) + ',' + sy.toFixed(1) + ' ' + gx.toFixed(1) + ',' + gy.toFixed(1));
      wire.style.opacity = wireDot.style.opacity = scopeOn;
      wireDot.setAttribute('cx', gx.toFixed(1)); wireDot.setAttribute('cy', gy.toFixed(1));
    }
  });
}
