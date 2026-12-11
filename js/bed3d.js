/* 3D view for "Feel the bed breathe": an oblique look at the slatted bed with
   two SleepVibe units, each hung under a torso slat: a top cap and C-bracket
   holding the geophone, and a sound exciter on standoff pads beside it. The simulation itself lives in breathe.js; this
   module only draws what that state says (window.SV.breathState).
   three.js r187 is vendored in js/vendor/three (loaded through the import map in index.html). */
import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';

const SV = window.SV;
const host = document.getElementById('b-scene3d');
const fallback = document.getElementById('b-scene');

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch (e) { return false; }
}

if (host && webglOK()) init();

function init() {
  const COL = {
    line: 0x9AA3B2, dim: 0x3A4250, text: 0xE8ECF1, fill: 0x0B0E13,
    acc: 0xC8FF3C, breath: 0x3FD0FF, move: 0xFF6B35
  };

  // ---------------- renderer / camera ----------------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 2, 0.05, 50);
  const HOME = new THREE.Vector3(0.66, 1.48, 1.52);
  const TARGET = new THREE.Vector3(-0.2, 0.46, 0.0);   // a little higher, so the breath at the nose stays in frame
  camera.position.copy(HOME);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(TARGET);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.7;
  controls.minAzimuthAngle = -0.2; controls.maxAzimuthAngle = 1.6;
  // touch devices: keep one-finger drags for page scrolling
  if (window.matchMedia('(pointer: coarse)').matches) controls.enabled = false;
  controls.update();

  // ---------------- helpers ----------------
  const lineMat = (c, o = 1) => new THREE.LineBasicMaterial({ color: c, transparent: o < 1, opacity: o });
  const fillMat = (c = COL.fill, o = 0.92) => new THREE.MeshBasicMaterial({
    color: c, transparent: o < 1, opacity: o, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1
  });
  // solid dark faces + crisp edges = hidden-line drawing
  function solid(geo, edgeColor, opts = {}) {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(geo, opts.fill || fillMat());
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, opts.angle ?? 20), opts.lines || lineMat(edgeColor, opts.opacity ?? 1));
    g.add(mesh, edges);
    g.userData.edges = edges;
    return g;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  function place(obj, x, y, z) { obj.position.set(x, y, z); scene.add(obj); return obj; }

  // ---------------- floor ----------------
  const grid = new THREE.GridHelper(5, 25, COL.dim, 0x161B22);
  grid.material.transparent = true; grid.material.opacity = 0.6;
  scene.add(grid);

  // ---------------- bed frame (metres; x = length, head at -x, camera on the +z side) ----------------
  // The real test bed is an IKEA NEIDEN twin frame in pine: 195 x 101 cm outside, headboard 65 cm,
  // footboard 30 cm, 20 cm clear underneath. 17 arched slats sit inside the rails in white holders,
  // a cross bar under the middle, and two SleepVibe units hang under two torso slats.
  const L = 1.95, W = 1.01, POST = 0.06, RAIL_LO = 0.20, RAIL_HI = 0.30, RAIL_T = 0.025;
  const RAIL_Y = (RAIL_LO + RAIL_HI) / 2, RAIL_H = RAIL_HI - RAIL_LO;
  const railTop = RAIL_HI;
  const xIn = L / 2 - POST, zRail = W / 2 - RAIL_T / 2 - 0.005;
  // the near rail is ghosted so the hardware under the slats stays visible
  const ghost = { fill: new THREE.MeshBasicMaterial({ color: 0x1A1F27, transparent: true, opacity: 0.05, depthWrite: false }), opacity: 0.4 };
  place(solid(box(2 * xIn, RAIL_H, RAIL_T), COL.line), 0, RAIL_Y, -zRail);                            // far side rail
  place(solid(box(2 * xIn, RAIL_H, RAIL_T), COL.line, ghost), 0, RAIL_Y, zRail);                       // near side rail (ghosted)
  [-1, 1].forEach((s) => place(solid(box(RAIL_T, RAIL_H, W - 2 * POST), COL.line), s * (xIn + RAIL_T / 2 - 0.005), RAIL_Y, 0)); // end rails
  [[-1, 0.65], [1, 0.30]].forEach(([a, h]) => [-1, 1].forEach((b) =>
    place(solid(box(POST, h, POST), COL.line, b > 0 ? ghost : {}), a * (L / 2 - POST / 2), h / 2, b * (W / 2 - POST / 2))));  // posts
  place(solid(box(RAIL_T, 0.14, W - 2 * POST), COL.line), -(xIn + RAIL_T / 2 - 0.005), 0.55, 0);           // headboard plank
  // ledge battens inside the side rails carry the slats
  [-1, 1].forEach((s) => place(solid(box(2 * xIn, 0.02, 0.02), COL.dim, s > 0 ? ghost : {}), 0, RAIL_LO + 0.03, s * (zRail - RAIL_T / 2 - 0.01)));

  // slats (板条): thin, slightly arched, resting in holders on the inside of the side rails
  const N_SLATS = 17, SW = 0.061, ST = 0.018, ARCH = 0.015;
  const SLAT_LEN = W - 0.11;
  const SLAT_X = Array.from({ length: N_SLATS }, (_, i) => -0.86 + i * (1.72 / (N_SLATS - 1)));  // 107.5 mm pitch, ~47 mm gaps
  const slatBase = RAIL_LO + 0.04 + 0.012 + ST / 2;         // on holders on the ledge battens, inside the rails
  const archY = (z) => ARCH * (1 - (z / (SLAT_LEN / 2)) ** 2);
  function slatGeo() {
    const g = new THREE.BoxGeometry(SW, ST, SLAT_LEN, 1, 1, 24);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + archY(p.getZ(i)));
    g.computeVertexNormals();
    return g;
  }
  const UNIT_SLATS = [4, 7];                               // chest and lower torso, as in the photos
  const slatFill = fillMat(0x1B2028, 0.96);                 // solid boards, so the 50 mm gaps read as gaps
  const slats = SLAT_X.map((x, i) => {
    const on = UNIT_SLATS.includes(i);
    const s = solid(slatGeo(), on ? COL.text : COL.dim, { fill: slatFill, angle: 25 });
    return place(s, x, slatBase, 0);
  });
  // white slat holders on the ledge battens
  const holderMat = lineMat(0xD8DDE5, 0.35);
  SLAT_X.forEach((x) => [-1, 1].forEach((s) =>
    place(solid(box(SW + 0.008, 0.016, 0.04), 0xD8DDE5, { lines: holderMat }), x, slatBase - 0.004, s * (SLAT_LEN / 2 - 0.018))));
  // cross bar under the middle (NEIDEN steps 12–13), hung below the slats
  place(solid(box(0.04, 0.025, W - 2 * POST), COL.dim), 0.06, slatBase - ST / 2 - 0.085, 0);

  // mattress: solid enough to read as a mattress, still lets the slats show through faintly
  const MATT_H = 0.20;
  const mattBottom = slatBase + ST / 2 + ARCH;
  const matt = solid(box(2 * xIn - 0.04, MATT_H, W - 0.07), COL.line, {
    fill: new THREE.MeshBasicMaterial({ color: 0x252C38, transparent: true, opacity: 0.55, depthWrite: false }),
    opacity: 0.8
  });
  place(matt, 0, mattBottom + MATT_H / 2, 0);
  // quilting lines on the top face
  {
    const pts = [], mx = xIn - 0.02, mz = (W - 0.07) / 2, y = mattBottom + MATT_H + 0.001;
    for (let x = -mx + 0.15; x < mx; x += 0.15) pts.push(new THREE.Vector3(x, y, -mz), new THREE.Vector3(x, y, mz));
    for (let z = -mz + 0.16; z < mz; z += 0.16) pts.push(new THREE.Vector3(-mx, y, z), new THREE.Vector3(mx, y, z));
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat(COL.line, 0.18)));
  }
  const mattTop = mattBottom + MATT_H;

  // ---------------- SleepVibe units, hung under the slat, at real size ----------------
  // Bracket = the real CAD profile (B_c1.step): 3 mm walls, 64 x 67 mm section, extruded 100 mm
  // along the slat. Its top plate is screwed up under the slat through a cap on top; the geophone
  // (SM-24) stands on the bottom shelf. The exciter hangs from the same slat on white standoffs.
  const GEO_Z = 0.06, EXC_Z = -0.075;
  const cMat = lineMat(COL.acc), cFill = fillMat(0x10140A, 0.95);
  const padMat = lineMat(0xD8DDE5, 0.9);
  const mm = 0.001;
  // CAD profile flipped so the claw is on top: plate on the slat, both walls down its edges,
  // 3 mm lips hooking under it; the long wall drops to the shelf that carries the geophone.
  // y' = 61 - y puts the plate's underside (slat top) at y' = 61 and the shelf top at y' = 0.
  const bracketGeo = (() => {
    const P = [[-3, -3], [64, -3], [64, 21], [58, 21], [58, 18], [61, 18], [61, 0], [0, 0], [0, 18], [3, 18],
      [3, 21], [0, 21], [0, 61], [61, 61], [61, 64], [-3, 64]];
    const shape = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x * mm, (61 - y) * mm)).reverse());
    return new THREE.ExtrudeGeometry(shape, { depth: 100 * mm, bevelEnabled: false });
  })();
  function buildUnit(slat) {
    const g = new THREE.Group();                           // local origin = slat centre (before arch)
    const yTopG = ST / 2 + archY(GEO_Z);
    const D = 100 * mm;
    // bracket: slat sits in the claw (inner width 61 mm = slat width), centred under/over the slat
    const brMesh = solid(bracketGeo, COL.acc, { lines: cMat, fill: cFill });
    brMesh.position.set(-30.5 * mm, yTopG - 61 * mm, GEO_Z - D / 2);
    g.add(brMesh);
    // two screws through the plate into the slat
    [-1, 1].forEach((k) => {
      const sc = solid(new THREE.CylinderGeometry(0.004, 0.004, 0.002, 12), COL.text, { opacity: 0.9 });
      sc.position.set(k * 0.012, yTopG + 0.004, GEO_Z + k * 0.03);
      g.add(sc);
    });
    const cap = new THREE.Object3D();                      // label anchor: top of the claw
    cap.position.set(0, yTopG + 0.003, GEO_Z);
    g.add(cap);
    const br = new THREE.Object3D();                       // label anchor: the long wall
    br.position.set(-32 * mm, yTopG - 40 * mm, GEO_Z + D / 2);
    g.add(br);
    const gh = 0.033;
    const geophone = solid(new THREE.CylinderGeometry(0.0127, 0.0127, gh, 20), COL.breath, { fill: fillMat(0x07161C, 0.95) });
    geophone.position.set(0, yTopG - 61 * mm + gh / 2, GEO_Z);
    g.add(geophone);
    // sound exciter: Dayton Audio DAEX32QMB-4 (80 mm across, 22 mm tall). Four arms end in
    // white VHB feet stuck to the slat underside; the round body and magnet hang below.
    const yBotE = -ST / 2 + archY(EXC_Z);
    const footH = 0.005, armH = 0.004, R = 0.040;
    const disk = new THREE.Group();
    [0, 1, 2, 3].forEach((k) => {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4;
      const foot = solid(new THREE.CylinderGeometry(0.008, 0.008, footH, 28), 0xD8DDE5, { lines: padMat });
      foot.position.set(Math.cos(a) * (R - 0.008), yBotE - footH / 2, EXC_Z + Math.sin(a) * (R - 0.008));
      g.add(foot);
      const arm = solid(box(R - 0.012, armH, 0.012), COL.move, { fill: fillMat(0x1A0C06, 0.95) });
      arm.position.set(Math.cos(a) * (R - 0.012) / 2, 0, Math.sin(a) * (R - 0.012) / 2);
      arm.rotation.y = -a;
      disk.add(arm);
    });
    const body = solid(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 28), COL.move, { fill: fillMat(0x1A0C06, 0.95) });
    body.position.y = -0.003;
    const magnet = solid(new THREE.CylinderGeometry(0.019, 0.019, 0.011, 28), COL.move, { fill: fillMat(0x1A0C06, 0.95), opacity: 0.8 });
    magnet.position.y = -0.006 - 0.0055;
    disk.add(body, magnet);
    disk.position.set(0, yBotE - footH - armH / 2, EXC_Z);
    g.add(disk);
    // hum ripples spreading from the exciter along the slat underside
    const ripples = [0, 1, 2].map(() => {
      const r = new THREE.LineLoop(ringGeo(1, 40), lineMat(COL.move, 0));
      r.material.depthWrite = false;
      r.rotation.x = -Math.PI / 2;
      r.position.set(0, yBotE - 0.001, EXC_Z);
      g.add(r);
      return r;
    });
    slat.add(g);
    return { geophone, disk, ripples, cap, bracket: br };
  }
  const units = UNIT_SLATS.map((i) => buildUnit(slats[i]));
  const unitSlats = UNIT_SLATS.map((i) => slats[i]);
  const exc = units[0].disk, geo = units[0].geophone;

  // ---------------- sleeper ----------------
  const person = new THREE.Group();
  const pLines = lineMat(COL.text, 0.45);
  const pFill = fillMat(0x0B0E13, 0.88);
  const wire = (geo) => solid(geo, COL.text, { lines: pLines, fill: pFill, angle: 1 });
  const head = wire(new THREE.SphereGeometry(0.095, 10, 7));
  head.position.set(-0.78, 0.1, 0);
  // one torso. When breathing, its upper half (chest) and lower half (belly) swell in opposite phase:
  // breathing in, the belly rises and the chest settles, so weight moves toward the feet.
  // The capsule is deformed per vertex (same function on mesh and edge buffers) so it stays one body.
  const TR = 0.15, TLEN = 0.40, TX = -0.39, TY = 0.1, TZS = 0.72;
  const torsoGeo = new THREE.CapsuleGeometry(TR, TLEN, 4, 12, 8);
  torsoGeo.rotateZ(Math.PI / 2);                            // length along x, head side at -x
  torsoGeo.scale(1, 1, TZS);
  const torso = wire(torsoGeo);
  torso.position.set(TX, TY, 0);
  const torsoBufs = [torso.children[0].geometry, torso.userData.edges.geometry].map((g) => {
    const pos = g.attributes.position;
    return { g, pos, base: Float32Array.from(pos.array) };
  });
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function breatheTorso(b) {
    const sc = 1 - 0.08 * b, sb = 1 + 0.16 * b;            // chest settles, belly swells
    for (const { g, pos, base } of torsoBufs) {
      const a = pos.array;
      for (let i = 0; i < a.length; i += 3) {
        const x = base[i], y = base[i + 1], z = base[i + 2];
        const w = sstep(-0.12, 0.12, x);                     // 0 = chest half, 1 = belly half
        const s = sc + (sb - sc) * w;
        a[i] = x;
        a[i + 1] = -TR + (y + TR) * s;                       // back stays on the mattress
        a[i + 2] = z * (1 + (s - 1) * 0.35);
      }
      pos.needsUpdate = true;
      g.computeBoundingSphere();
    }
  }
  const legs = [-1, 1].map((s) => {
    const l = wire(new THREE.CapsuleGeometry(0.07, 0.72, 2, 8));
    l.rotation.z = Math.PI / 2;
    l.position.set(0.32, 0.07, s * 0.095);
    return l;
  });
  const pillow = solid(box(0.28, 0.06, 0.5), COL.line, { opacity: 0.6 });
  pillow.position.set(-0.8, 0.03, 0);
  person.add(pillow, head, torso, ...legs);
  person.position.set(0, mattTop, 0);
  scene.add(person);

  // heartbeat ping above the chest
  const ping = new THREE.LineLoop(ringGeo(1, 40), lineMat(COL.acc, 0));
  ping.material.depthWrite = false;
  ping.rotation.x = -Math.PI / 2;
  place(ping, -0.46, mattTop + 0.26, 0);

  // airflow at the nose: dashes stream into the nose on a breath in, out of it on a breath out
  const NOSE = new THREE.Vector3(-0.80, 0.1 + 0.095, 0);    // face up, top of the head (person coords)
  const dashGeo = new THREE.CylinderGeometry(0.0035, 0.0035, 1, 6, 1, false).translate(0, 0.5, 0);
  const yUp = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  const flows = [-1, -0.5, 0, 0.5, 1].map((k) => {
    const end = NOSE.clone().add(new THREE.Vector3(0.03 + 0.05 * k, 0.12, -0.2));
    const mid = NOSE.clone().add(new THREE.Vector3(0.01 * k, 0.1, -0.06));
    const curve = new THREE.QuadraticBezierCurve3(NOSE.clone().add(new THREE.Vector3(0, 0.012, 0)), mid, end);
    const dashes = [0, 1, 2, 3].map(() => {
      // a thin tube per dash (WebGL lines are always 1 px, too faint here)
      const l = new THREE.Mesh(dashGeo, new THREE.MeshBasicMaterial({ color: COL.breath, transparent: true, opacity: 0, depthWrite: false }));
      person.add(l);
      return l;
    });
    return { curve, dashes, phase: (k + 1) / 10 };
  });
  let prevB = 0, flow = 0, airPhase = 0;
  function updateAir(b, dt) {
    const db = (b - prevB) / Math.max(dt, 1e-3);
    prevB = b;
    flow += (SV.clamp(db * 2.2, -1, 1) - flow) * Math.min(1, dt * 6);   // >0 breathing in, <0 breathing out
    airPhase += -flow * dt * 0.9;                                         // in: dashes travel toward the nose
    const strength = Math.min(1, Math.abs(flow) * 1.6);
    const pa = new THREE.Vector3(), pb = new THREE.Vector3();
    flows.forEach((fl) => fl.dashes.forEach((d, i) => {
      const u = ((airPhase + fl.phase + i / 4) % 1 + 1) % 1;
      const u2 = Math.min(1, u + 0.12);
      fl.curve.getPoint(u, pa); fl.curve.getPoint(u2, pb);
      dir.subVectors(pb, pa);
      const len = dir.length() || 1e-4;
      d.position.copy(pa);
      d.quaternion.setFromUnitVectors(yUp, dir.multiplyScalar(1 / len));
      d.scale.set(1, len, 1);
      d.material.opacity = strength * Math.sin(Math.PI * u) * 0.95;      // fade in and out along the path
    }));
    return flow;
  }

  // centre-of-mass marker on the mattress
  const com = new THREE.Group();
  const comRing = new THREE.LineLoop(ringGeo(0.05, 32), lineMat(COL.breath));
  comRing.rotation.x = -Math.PI / 2;
  const cross = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.08, 0, 0), new THREE.Vector3(0.08, 0, 0), new THREE.Vector3(0, 0, -0.08), new THREE.Vector3(0, 0, 0.08)
  ]), lineMat(COL.breath));
  com.add(comRing, cross);
  place(com, -0.18, mattTop + 0.005, 0);

  // breathing shifts body weight (paper, Fig. 3): inhale moves the weight centre toward the foot,
  // loading the hip slat and unloading the chest slat; exhale moves it back. More load on a slat
  // = smaller hum amplitude there, so the hum envelope follows the breath.
  const COM_X0 = -0.30, COM_DX = 0.09;                     // drawn larger than life so it reads
  const track = new THREE.Group();
  const tY = mattTop + 0.004;
  track.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(COM_X0 - 0.02, tY, 0), new THREE.Vector3(COM_X0 + COM_DX + 0.05, tY, 0),
    new THREE.Vector3(COM_X0 + COM_DX + 0.05, tY, 0), new THREE.Vector3(COM_X0 + COM_DX + 0.02, tY, -0.025),
    new THREE.Vector3(COM_X0 + COM_DX + 0.05, tY, 0), new THREE.Vector3(COM_X0 + COM_DX + 0.02, tY, 0.025)
  ]), lineMat(COL.breath, 0.45)));
  scene.add(track);
  // load on each instrumented slat, drawn like a pressure map: a disc on the mattress whose size
  // follows the load, and an arrow pushing down through the mattress onto that slat
  function loadMark(x) {
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: COL.breath, transparent: true, opacity: 0.18, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = mattTop + 0.003;
    const rim = new THREE.LineLoop(ringGeo(1, 40), lineMat(COL.breath, 0.9));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = mattTop + 0.004;
    const yTop = mattTop - 0.01, yTip = slatBase + ST / 2 + ARCH + 0.004;
    const shaft = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, yTop, 0), new THREE.Vector3(0, yTip + 0.035, 0)]), lineMat(COL.breath, 0.9));
    const head = solid(new THREE.ConeGeometry(0.016, 0.035, 12), COL.breath, { fill: fillMat(0x07161C, 0.9) });
    head.rotation.x = Math.PI;
    head.position.y = yTip + 0.0175;
    g.add(disc, rim, shaft, head);
    g.position.set(x, 0, 0);
    scene.add(g);
    return { g, disc, rim, head, shaft, x };
  }
  const loads = UNIT_SLATS.map((i) => loadMark(SLAT_X[i]));
  function setLoad(l, v) {                                   // v in ~[0.4, 1]
    const r = 0.10 + 0.14 * v;
    l.disc.scale.setScalar(r); l.rim.scale.setScalar(r);
    l.disc.material.opacity = 0.08 + 0.22 * v;
    l.head.scale.setScalar(0.6 + 0.8 * v);
    l.shaft.material.opacity = 0.3 + 0.7 * v;
  }

  function ringGeo(r, n) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  // ---------------- labels (HTML, projected each frame) ----------------
  // each label sits at a fixed pixel offset from its 3D anchor, joined by a leader line
  const W3 = (o) => o.getWorldPosition(new THREE.Vector3());
  const labels = [
    { text: 'SLAT', at: () => new THREE.Vector3(SLAT_X[UNIT_SLATS[0]] - 0.01, slatBase + ST / 2, SLAT_LEN / 2 - 0.1), off: [-46, 46], cls: '' },
    { text: 'UNIT 1', at: () => W3(units[0].cap), off: [-60, -44], cls: '' },
    { text: 'UNIT 2', at: () => W3(units[1].cap), off: [-20, -70], cls: '' },
    { text: 'BREATH IN', at: () => person.localToWorld(NOSE.clone().add(new THREE.Vector3(0.03, 0.12, -0.2))), off: [44, 6], cls: 'c-breath', when: () => Math.abs(flow) > 0.12, textOf: () => (flow > 0 ? 'BREATH IN' : 'BREATH OUT') },
    { text: 'BODY WEIGHT CENTRE', at: () => com.position.clone(), off: [70, -40], cls: 'c-breath', when: (S) => S.step >= 2 },
    { text: 'CHEST LOAD', at: () => new THREE.Vector3(loads[0].x, mattTop, 0.1 + 0.14 * loads[0].v), off: [-60, 30], cls: 'c-breath', when: (S) => S.step >= 2 },
    { text: 'HIP LOAD', at: () => new THREE.Vector3(loads[1].x, mattTop, 0.1 + 0.14 * loads[1].v), off: [40, 34], cls: 'c-breath', when: (S) => S.step >= 2 },
    { text: 'EXCITER', at: () => W3(exc), off: [-30, -40], cls: 'c-move', cam: 'detail' },
    { text: 'SM-24 GEOPHONE', at: () => W3(geo), off: [56, 26], cls: 'c-breath', cam: 'detail' },
    { text: 'BRACKET', at: () => W3(units[0].bracket), off: [26, 60], cls: '', cam: 'detail' }
  ];
  const svgNS = 'http://www.w3.org/2000/svg';
  const leaderSvg = document.createElementNS(svgNS, 'svg');
  leaderSvg.setAttribute('class', 'leaders3d');
  leaderSvg.setAttribute('aria-hidden', 'true');
  host.appendChild(leaderSvg);
  labels.forEach((l) => {
    l.el = document.createElement('span');
    l.el.className = 'tag3d ' + l.cls;
    l.el.textContent = l.text;
    host.appendChild(l.el);
    l.line = document.createElementNS(svgNS, 'polyline');
    l.line.setAttribute('class', 'leader ' + l.cls);
    leaderSvg.appendChild(l.line);
    l.dot = document.createElementNS(svgNS, 'circle');
    l.dot.setAttribute('r', '2.5');
    l.dot.setAttribute('class', 'leader-dot ' + l.cls);
    leaderSvg.appendChild(l.dot);
  });

  // ---------------- size & visibility ----------------
  function resize() {
    const r = host.getBoundingClientRect();
    if (!r.width) return;
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }
  // close-up camera on unit 1, looking from the foot side, just under the slats
  const inset = document.createElement('div');
  inset.className = 'inset3d';
  inset.dataset.title = 'DETAIL · UNIT 1 · 1:1 CAD';
  host.appendChild(inset);
  const dcam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
  const dTarget = new THREE.Vector3();
  function aimDetail() {
    const c = W3(units[0].cap);
    dTarget.set(c.x - 0.01, c.y - 0.045, -0.01);
    dcam.position.set(c.x + 0.17, c.y - 0.035, 0.3);
    dcam.lookAt(dTarget);
  }
  new ResizeObserver(resize).observe(host);
  resize();

  // the 3D view takes over from the 2D fallback drawing
  if (fallback) fallback.hidden = true;
  host.hidden = false;
  SV.scene3d = true;

  const v = new THREE.Vector3();
  const white = new THREE.Color(COL.text), orange = new THREE.Color(COL.move);

  SV.loopWhileVisible(host, () => {
    const S = SV.breathState;
    if (!S) return;
    const t = S.t, b = S.b || 0, m = S.moveNow || 0;
    updateAir(b, Math.min(0.1, t - (updateAir.t ?? t)) || 1 / 60); updateAir.t = t;

    // breathing: chest expands, weight shifts toward the foot
    breatheTorso(b);                                         // one body: belly swells, chest settles
    // movement / turning over
    const roll = S.move && S.move.flip ? Math.sin(Math.min(1, (t - S.move.t0) / S.move.dur) * Math.PI) * 0.7 : 0;
    person.rotation.x = roll;
    person.position.x = m * Math.sin(t * 53) * 0.015;
    person.position.z = m * Math.cos(t * 47) * 0.015;

    // heartbeat ping
    const a = S.beatAge ?? 9;
    if (a < 0.35) { const k = a / 0.35; ping.scale.setScalar(0.03 + k * 0.12); ping.material.opacity = 1 - k; }
    else ping.material.opacity = 0;

    // hum: the instrumented slats glow and vibrate, ripples leave both exciters
    const hum = !!S.hum && S.step >= 1;                   // 2.1: exciter off, no ripples, no glow
    unitSlats.forEach((sl, i) => {
      sl.userData.edges.material.color.copy(hum ? orange : white);
      sl.position.y = slatBase;                            // imperceptible hum: no visible shaking, only the glow and ripples
    });
    units.forEach((u, j) => {
      const amp = S.step >= 2 ? 1.25 - 0.5 * (j === 0 ? 1 - b : b) : 1;   // heavier slat -> weaker hum
      // the exciter itself trembles a little (about 1 mm, real-time clock): visible up close, never a shake
      const d = u.disk; d.userData.y0 ??= d.position.y;
      const now = performance.now() / 1000;
      d.position.y = d.userData.y0 + (hum ? 0.0009 * Math.min(1, amp) * Math.sin(now * 2 * Math.PI * 7) : 0);
      u.ripples.forEach((r, i) => {
        const k = (t * 1.4 + i / 3) % 1;
        r.scale.setScalar((0.03 + k * 0.22) * amp);
        r.material.opacity = hum ? (1 - k) * 0.6 * Math.min(1, amp) : 0;
        r.visible = r.material.opacity > 0.002;              // an invisible ring still writes depth and cuts gaps in the slat lines
      });
    });

    // centre of mass
    const shift = S.step >= 2;
    com.visible = track.visible = shift;
    com.position.x = COM_X0 + COM_DX * b;
    // load on each instrumented slat: inhale (b -> 1) moves weight from chest to hip
    loads[0].v = 1 - 0.6 * b; loads[1].v = 0.4 + 0.6 * b;
    loads.forEach((l) => { l.g.visible = shift; setLoad(l, l.v); });

    controls.update();
    const hr = host.getBoundingClientRect();
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, hr.width, hr.height);
    renderer.render(scene, camera);
    // inset (CSS px, origin bottom-left); dropped on narrow screens
    const narrow = hr.width < 560;
    inset.style.display = narrow ? 'none' : '';
    const ir = inset.getBoundingClientRect();
    const ix = ir.left - hr.left, iy = hr.bottom - ir.bottom;
    if (!narrow) {
    aimDetail();
    dcam.aspect = ir.width / ir.height; dcam.updateProjectionMatrix();
    renderer.setScissorTest(true);
    renderer.setScissor(ix, iy, ir.width, ir.height);
    renderer.setViewport(ix, iy, ir.width, ir.height);
    renderer.setClearColor(0x050608, 1);
    person.visible = matt.visible = false; loads.forEach((l) => { l.vis = l.g.visible; l.g.visible = false; });               // keep the close-up uncluttered
    // seen at a grazing angle, the arched slat edges fan out into curves that read like waves:
    // hide the other slats and dim the instrumented one's outline in the close-up
    const se = slats[UNIT_SLATS[0]].userData.edges.material, seO = se.opacity;
    slats.forEach((sl, i) => { if (i !== UNIT_SLATS[0]) sl.visible = false; });
    se.opacity = seO * 0.3;
    renderer.render(scene, dcam);
    se.opacity = seO;
    slats.forEach((sl) => { sl.visible = true; });
    person.visible = matt.visible = true; loads.forEach((l) => { l.g.visible = l.vis; });
    renderer.setClearColor(0x000000, 0);
    renderer.setScissorTest(false);
    }

    // labels
    const r = host.getBoundingClientRect();
    labels.forEach((l) => {
      const show = (!l.when || l.when(S)) && !(narrow && (l.cam === 'detail' || l.text === 'SLAT'));
      l.el.style.display = l.line.style.display = l.dot.style.display = show ? '' : 'none';
      if (!show) return;
      if (l.textOf) { const tx = l.textOf(); if (l.el.textContent !== tx) l.el.textContent = tx; }
      let x, y;
      if (l.cam === 'detail') {
        v.copy(l.at()).project(dcam);
        x = ix + (v.x + 1) / 2 * ir.width; y = (hr.height - iy - ir.height) + (1 - v.y) / 2 * ir.height;
        if (Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) { l.el.style.display = l.line.style.display = l.dot.style.display = 'none'; return; }
      } else {
        v.copy(l.at()).project(camera);
        x = (v.x + 1) / 2 * r.width; y = (1 - v.y) / 2 * r.height;
      }
      const lx = x + l.off[0], ly = y + l.off[1];
      const right = l.off[0] >= 0;
      const elbow = lx + (right ? -10 : 10);
      l.line.setAttribute('points', x.toFixed(1) + ',' + y.toFixed(1) + ' ' + elbow.toFixed(1) + ',' + ly.toFixed(1) + ' ' + lx.toFixed(1) + ',' + ly.toFixed(1));
      l.dot.setAttribute('cx', x.toFixed(1)); l.dot.setAttribute('cy', y.toFixed(1));
      l.el.style.transform = 'translate(' + (right ? lx + 4 : lx - 4).toFixed(1) + 'px,' + ly.toFixed(1) + 'px) translate(' + (right ? '0' : '-100%') + ',-50%)';
    });
  });

  // double-click resets the view
  renderer.domElement.addEventListener('dblclick', () => { camera.position.copy(HOME); controls.target.copy(TARGET); controls.update(); });
}
