// 3D model of the final Nuntius GDS (tt_um_akln0401_nuntius, IHP SG13CMOS5L), every drawn layer from Activ to Metal4.
// Data: chip3d/*.gz (published as .b64.txt) from gen/gen_chip3d.py. Top-level routing, vias, both SRAM macros and the die art are stored as
// per-layer tiles of boxes; standard cells are stored once per master and placed here.
// Units in the scene: um. Heights from the PDK's d25 stack (sg13cmos5l_beol.lyd25). True scale unless z x10 is on.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const BASE = new URL('./', import.meta.url).href;
const root = document.getElementById('chip3d');
if (root) init(root);

async function fetchGz(name, onBytes) {
  // The host serves no .gz type, so each gzip file is published as base64 text (<name>.b64.txt).
  const res = await fetch(BASE + name + '.b64.txt');
  if (!res.ok) throw new Error(name + ': HTTP ' + res.status);
  const reader = res.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onBytes(Math.round(value.length * 3 / 4)); }
  const txt = new Uint8Array(n); let o = 0; for (const p of parts) { txt.set(p, o); o += p.length; }
  const b = atob(new TextDecoder().decode(txt).trim());
  const raw = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) raw[i] = b.charCodeAt(i);
  // gzip magic: unpack here; otherwise the server already did (Content-Encoding: gzip)
  if (raw[0] !== 0x1f || raw[1] !== 0x8b) return raw;
  return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

function init(root) {
  const stage = root.querySelector('.k3d-stage'), tagLayer = root.querySelector('.k3d-tags');
  const $ = s => root.querySelector(s);
  const barTxt = $('#k3d-load-txt');
  const fail = msg => { root.classList.add('k3d-nogl'); $('#k3d-loadbox').style.display = ''; $('.k3d-loadbar').style.display = 'none'; barTxt.textContent = msg; };
  if (typeof DecompressionStream === 'undefined') return fail('This browser cannot unpack the layout data (DecompressionStream is missing). Try a current Chrome, Firefox or Safari.');
  let renderer;
  try {
    const c = document.createElement('canvas');
    if (!(c.getContext('webgl2') || c.getContext('webgl'))) throw new Error('no WebGL');
    renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
  } catch (e) { return fail('The 3D view needs WebGL, which this browser has turned off.'); }
  const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;      // the shadow map is drawn only for photo-mode frames
  stage.prepend(renderer.domElement);
  const canvas = renderer.domElement;
  // photo mode accumulates frames in a half-float target, which needs float render targets
  const photoOK = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d1016);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const amb = new THREE.AmbientLight(0xffffff, 0.5); scene.add(amb);
  const KEY = new THREE.Vector3(-0.4, -0.6, 1).normalize();
  const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.copy(KEY); scene.add(sun);       // fast renderer
  const psun = new THREE.DirectionalLight(0xffffff, 0); psun.castShadow = true; scene.add(psun, psun.target);   // photo mode
  const SMAP = Math.min(coarse ? 2048 : 4096, renderer.capabilities.maxTextureSize);
  psun.shadow.mapSize.set(SMAP, SMAP);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 1e6);

  // ------------------------------------------------------------ camera: trackball orbit about the point under the cursor
  const target = new THREE.Vector3(), q = new THREE.Quaternion();
  let R = 3000;
  const RMIN = 0.5, RMAX = 9000;
  const Z = new THREE.Vector3(0, 0, 1), ORIGIN = new THREE.Vector3();
  const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
  const _plane = new THREE.Plane(), _hit = new THREE.Vector3(), _s = new THREE.Vector2();
  let goal = null;
  function qFrom(phi, theta) {   // phi from +z, theta azimuth, looking at the target with +z up
    _m.lookAt(_v.set(Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi)), ORIGIN, Z);
    return new THREE.Quaternion().setFromRotationMatrix(_m);
  }
  q.copy(qFrom(0.75, -Math.PI / 2));
  function placeCamera() {
    camera.quaternion.copy(q);
    camera.position.set(0, 0, R).applyQuaternion(q).add(target);
    camera.near = Math.max(0.002, R / 3000); camera.far = R * 30 + 20000; camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function groundPoint(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    _plane.set(Z, -target.z);
    return ray.ray.intersectPlane(_plane, _hit);
  }
  // yaw about world z, pitch about the camera's right axis, both through the pivot; no clamp, so the chip can be turned over
  function rotate(dx, dy, pivot) {
    _a.set(1, 0, 0).applyQuaternion(q);
    _q.setFromAxisAngle(_a, -dy * 0.005);
    _q2.setFromAxisAngle(Z, -dx * 0.005).multiply(_q);
    q.premultiply(_q2).normalize();
    target.sub(pivot).applyQuaternion(_q2).add(pivot);
  }
  function pan(dx, dy) {
    const s = R * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.max(1, canvas.clientHeight);
    target.addScaledVector(_a.setFromMatrixColumn(camera.matrixWorld, 0), -dx * s).addScaledVector(_v.setFromMatrixColumn(camera.matrixWorld, 1), dy * s);
    if (goal && goal.kind === 'zoom') goal.t.copy(target);
  }
  function zoomAt(k, cx, cy) {
    const cur = goal && goal.kind === 'zoom' ? goal : { kind: 'zoom', r: R, t: target.clone() };
    const r1 = THREE.MathUtils.clamp(cur.r * k, RMIN, RMAX);
    const p = groundPoint(cx, cy);
    const t1 = cur.t.clone();
    if (p && p.distanceTo(target) < 4 * R) t1.lerp(p, 1 - r1 / cur.r);     // keep the point under the cursor fixed
    goal = { kind: 'zoom', r: r1, t: t1 };
  }
  function flyTo(t, r, qb, ms = 1200) { goal = { kind: 'fly', t0: performance.now(), ms, a: { t: target.clone(), r: R, q: q.clone() }, b: { t, r, q: qb } }; bump(); }
  function stepCamera(now) {
    if (goal.kind === 'zoom') {
      const f = 0.2;
      R = Math.exp(Math.log(R) + (Math.log(goal.r) - Math.log(R)) * f);
      target.lerp(goal.t, f);
      if (Math.abs(Math.log(R / goal.r)) < 1e-3 && target.distanceTo(goal.t) < R * 1e-4) goal = null;
    } else {
      let u = Math.min(1, (now - goal.t0) / goal.ms); u = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      const { a, b } = goal;
      R = Math.exp(Math.log(a.r) + (Math.log(b.r) - Math.log(a.r)) * u);
      target.lerpVectors(a.t, b.t, u);
      q.slerpQuaternions(a.q, b.q, u);
      if (u >= 1) goal = null;
    }
  }

  // input: events only record deltas; the frame loop applies them once per frame
  const ptrs = new Map(), pivot = new THREE.Vector3(), pend = { dx: 0, dy: 0, px: 0, py: 0 };
  let drag = null, pinch0 = null, inertia = null;
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) * 0.0022), e.clientX, e.clientY); bump(); }, { passive: false });
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    inertia = null;
    if (goal && goal.kind === 'fly') goal = null;
    if (ptrs.size === 1) {
      drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, t: performance.now(), vx: 0, vy: 0 };
      const p = drag.pan ? null : groundPoint(e.clientX, e.clientY);
      pivot.copy(p && p.distanceTo(target) < 3 * R ? p : target);
    } else { drag = null; pinch0 = null; }
    bump();
  });
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 2) {     // two fingers: pinch to zoom, move to pan
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (pinch0) { zoomAt(pinch0.d / Math.max(d, 1), mx, my); pend.px += mx - pinch0.mx; pend.py += my - pinch0.my; }
      pinch0 = { d, mx, my }; bump(); return;
    }
    if (!drag) return;
    const now = performance.now(), dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(1, now - drag.t);
    drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
    drag.vx = 0.5 * drag.vx + 0.5 * dx / dt; drag.vy = 0.5 * drag.vy + 0.5 * dy / dt;
    if (drag.pan) { pend.px += dx; pend.py += dy; } else { pend.dx += dx; pend.dy += dy; }
    bump();
  });
  const up = e => {
    ptrs.delete(e.pointerId); pinch0 = null;
    if (drag && !drag.pan && performance.now() - drag.t < 60 && Math.hypot(drag.vx, drag.vy) > 0.05) inertia = { vx: drag.vx, vy: drag.vy };
    drag = null; kick();
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  function applyInput(dt) {
    let moved = false;
    if (pend.dx || pend.dy) { rotate(pend.dx, pend.dy, pivot); pend.dx = pend.dy = 0; moved = true; }
    if (pend.px || pend.py) { pan(pend.px, pend.py); pend.px = pend.py = 0; moved = true; }
    if (inertia && !drag) {
      const t = Math.min(dt, 50);
      rotate(inertia.vx * t, inertia.vy * t, pivot);
      const k = Math.exp(-t / 160); inertia.vx *= k; inertia.vy *= k;
      if (Math.hypot(inertia.vx, inertia.vy) < 0.01) inertia = null;
      moved = true;
    }
    return moved;
  }

  // ------------------------------------------------------------ instanced boxes
  // aRect = (x0, y0, w, h) in tile-local units; z runs 0..1 and the layer group places and scales it
  let IDX = null, LIB = null, U = 0.005, TILE_UM = 100;
  const unitCube = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5);
  const patch = sh => {
    sh.vertexShader = 'attribute vec4 aRect;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      `vec3 transformed = vec3((aRect.xy + position.xy * aRect.zw) * ${U.toFixed(6)}, position.z);`);
  };
  function rectMaterial(color, o = {}) {
    const m = new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.55, ...o });
    m.onBeforeCompile = patch;
    m.customProgramCacheKey = () => 'k3dRect';
    return m;
  }
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });   // shadow pass with the same box transform
  depthMat.onBeforeCompile = patch;
  depthMat.customProgramCacheKey = () => 'k3dRectDepth';
  let shadowsOn = false;
  function tileOrigin(t) { return [(t % IDX.nx) * TILE_UM, Math.floor(t / IDX.nx) * TILE_UM]; }
  function tileMesh(t, attr, mat) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = unitCube.index; g.setAttribute('position', unitCube.attributes.position); g.setAttribute('normal', unitCube.attributes.normal);
    g.setAttribute('aRect', new THREE.InstancedBufferAttribute(attr, 4)); g.instanceCount = attr.length / 4;
    const half = TILE_UM / 2;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(half, half, 0.5), half * 1.6);    // per-tile frustum culling
    const mesh = new THREE.Mesh(g, mat); const [ox, oy] = tileOrigin(t); mesh.position.set(ox, oy, 0);
    mesh.castShadow = true; mesh.receiveShadow = shadowsOn; mesh.customDepthMaterial = depthMat;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    return mesh;
  }
  function planes(buf, counts, dtypes) {     // -> per tile arrays of columns
    const out = []; let off = 0;
    for (const n of counts) {
      const cols = [];
      for (const dt of dtypes) { const bytes = dt.BYTES_PER_ELEMENT * n; cols.push(new dt(buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + bytes))); off += bytes; }
      out.push(cols);
    }
    return out;
  }
  const interleave = ([x, y, w, h]) => { const a = new Uint16Array(x.length * 4); for (let i = 0; i < x.length; i++) { a[4 * i] = x[i]; a[4 * i + 1] = y[i]; a[4 * i + 2] = w[i]; a[4 * i + 3] = h[i]; } return a; };

  // ------------------------------------------------------------ layers
  const groups = {}, mats = {}, show = {}, fileTiles = {};
  let CELLS = [];
  const base = new THREE.Mesh(unitCube, new THREE.MeshStandardMaterial({ color: 0x1b1f29, roughness: 0.9 }));
  base.receiveShadow = false;
  scene.add(base);
  // standard-cell orientation: KLayout code, mirror at x first (bit 2), then rotate by 90 deg steps (bits 0-1)
  function tf(x, y, c) { if (c & 4) y = -y; switch (c & 3) { case 0: return [x, y]; case 1: return [-y, x]; case 2: return [-x, -y]; default: return [y, -x]; } }
  function placeRects(out, rects, x, y, o) {
    for (let j = 0; j < rects.length; j += 4) {
      const [ax, ay] = tf(rects[j], rects[j + 1], o), [bx, by] = tf(rects[j + 2], rects[j + 3], o);
      out.push(x + Math.min(ax, bx), y + Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    }
  }
  function libRects(t, key) {
    const c = CELLS[t], out = [];
    if (c) for (let i = 0; i < c.x.length; i++) placeRects(out, LIB[c.m[i]][key], c.x[i], c.y[i], c.o[i]);
    return new Float32Array(out);
  }
  function addCells() {
    const logic = rectMaterial(IDX.layers[0].color, { metalness: 0.05, roughness: 0.8 }), fill = rectMaterial(0x2a303d, { metalness: 0.05, roughness: 0.8 });
    CELLS.forEach((c, t) => {
      const per = [[], []];
      for (let i = 0; i < c.x.length; i++) { const M = LIB[c.m[i]]; placeRects(per[M.fill ? 1 : 0], M.pr, c.x[i], c.y[i], c.o[i]); }
      if (per[0].length) groups.cells.add(tileMesh(t, new Float32Array(per[0]), logic));
      if (per[1].length) groups.cells.add(tileMesh(t, new Float32Array(per[1]), fill));
    });
  }
  const LIBL = ['activ', 'poly', 'm1'];
  function addLayer(L, buf) {
    const tiles = planes(buf, L.counts, [Uint16Array, Uint16Array, Uint16Array, Uint16Array]).map(interleave);
    if (L.id === 'conta' || L.id === 'contp') { fileTiles[L.id] = tiles; return; }    // contacts: built near the camera only
    tiles.forEach((a, t) => { if (a.length) groups[L.id].add(tileMesh(t, a, mats[L.id])); });
    if (LIBL.includes(L.id)) {      // standard-cell internals in their own group, so the moving renderer can drop them
      const lg = new THREE.Group(); groups[L.id].add(lg); groups[L.id].userData.lib = lg;
      CELLS.forEach((c, t) => { const a = libRects(t, L.id); if (a.length) lg.add(tileMesh(t, a, mats[L.id])); });
    }
  }
  // 2.5 million contacts: drawn for the 3 x 3 tiles (300 um square) around the view centre once zoomed in
  const CONT_R = 160;
  const contNear = new Map();
  function updateCont() {
    const want = new Set();
    if (IDX && fileTiles.contp && R < CONT_R && (show.conta || show.contp)) {
      const tx = Math.floor(target.x / TILE_UM), ty = Math.floor(target.y / TILE_UM);
      for (let j = ty - 1; j <= ty + 1; j++) for (let i = tx - 1; i <= tx + 1; i++) if (i >= 0 && j >= 0 && i < IDX.nx && j < IDX.ny) want.add(j * IDX.nx + i);
    }
    for (const [t, ms] of contNear) if (!want.has(t)) { for (const m of ms) { m.parent.remove(m); m.geometry.dispose(); } contNear.delete(t); }
    for (const t of want) {
      if (contNear.has(t)) continue;
      const ms = [];
      for (const id of ['conta', 'contp']) for (const a of [fileTiles[id][t], libRects(t, id)]) if (a.length) { const m = tileMesh(t, a, mats[id]); groups[id].add(m); ms.push(m); }
      contNear.set(t, ms);
    }
  }

  // explode and vertical stretch: layer z = z_pdk * stretch + stack index * gap
  let gap = 0, stretch = 1;
  function applyZ() {
    for (const L of IDX.layers) { const g = groups[L.id]; g.position.z = L.z[0] * stretch + L.stack * gap; g.scale.z = (L.z[1] - L.z[0]) * stretch; }
    base.position.z = -1.1 * stretch - gap; base.scale.z = stretch;
  }
  const topZ = () => IDX.layers.at(-1).z[1] * stretch + IDX.layers.at(-1).stack * gap;

  // ------------------------------------------------------------ quality levels
  // moving: lower pixel ratio and fewer layers, stepped by measured frame time; still: everything at full resolution
  const HEAVY = ['v1', 'v2', 'v3', 'm1', 'activ', 'poly'];
  const MOVE = [
    { pr: 1.0, hide: new Set(['conta', 'contp']) },
    { pr: 0.75, hide: new Set(['conta', 'contp', ...HEAVY]) },
    { pr: 0.55, hide: new Set(['conta', 'contp', ...HEAVY]) },
  ];
  let level = coarse ? 1 : 0, quality = '', ema = 16.7, good = 0, mframes = 0;
  const dpr = () => window.devicePixelRatio || 1;
  function applyVis() {
    if (!IDX) return;
    const moving = quality === 'move', hide = MOVE[level].hide;
    // never hide everything: if only heavy layers are shown, keep them while moving
    const keep = moving && IDX.layers.some(L => show[L.id] && !hide.has(L.id));
    for (const L of IDX.layers) {
      const g = groups[L.id];
      g.visible = show[L.id] && !(keep && hide.has(L.id));
      if (g.userData.lib) g.userData.lib.visible = !keep;
    }
  }
  function setQuality(qq) {
    if (quality === qq) return;
    if (qq === 'move') mframes = 0;
    quality = qq;
    const pr = qq === 'move' ? Math.min(dpr(), MOVE[level].pr) : Math.min(dpr(), 1.75);
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    fastLights();
    applyVis();
  }
  function adapt(dt) {
    if (++mframes < 4) return;            // skip the first frames after a quality change
    ema = ema * 0.85 + Math.min(dt, 200) * 0.15;
    if (ema > 34 && level < MOVE.length - 1) { level++; ema = 22; good = 0; quality = ''; }
    else if (ema < 19) { if (++good > 90 && level > 0) { level--; good = 0; quality = ''; } }
    else good = 0;
  }
  function setShadows(on) { if (shadowsOn === on) return; shadowsOn = on; scene.traverse(o => { if (o.isMesh) o.receiveShadow = on; }); }
  function fastLights() { setShadows(false); sun.intensity = 1.2; amb.intensity = 0.5; psun.intensity = 0; camera.clearViewOffset(); }

  // ------------------------------------------------------------ photo mode: progressive accumulation of jittered frames
  // Each frame takes one light direction (half the frames near the key light for soft shadows, half from the sky
  // hemisphere for ambient occlusion) and a sub-pixel camera jitter (anti-aliasing); the running average converges.
  const PHOTO_N = coarse ? 24 : 40;
  let photoOn = photoOK, photoN = 0, loadedAll = false, rtF = null, accA = null, accB = null;
  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fsScene = new THREE.Scene();
  const fsVert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const blendMat = new THREE.ShaderMaterial({ uniforms: { tCur: { value: null }, tPrev: { value: null }, w: { value: 1 } }, vertexShader: fsVert, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D tCur, tPrev; uniform float w; varying vec2 vUv; void main() { gl_FragColor = mix(texture2D(tPrev, vUv), texture2D(tCur, vUv), w); }' });
  const showMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: fsVert, depthTest: false, depthWrite: false,
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv;\nvoid main() {\n  gl_FragColor = texture2D(t, vUv);\n  #include <colorspace_fragment>\n}' });
  const fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blendMat); fsq.frustumCulled = false; fsScene.add(fsq);
  const ind = document.createElement('div'); ind.className = 'k3d-refine'; ind.hidden = true; stage.appendChild(ind);
  function ensureTargets() {
    renderer.getDrawingBufferSize(_s);
    if (rtF && rtF.width === _s.x && rtF.height === _s.y) return;
    for (const t of [rtF, accA, accB]) if (t) t.dispose();
    rtF = new THREE.WebGLRenderTarget(_s.x, _s.y, { type: THREE.HalfFloatType });
    accA = new THREE.WebGLRenderTarget(_s.x, _s.y, { type: THREE.HalfFloatType, depthBuffer: false });
    accB = new THREE.WebGLRenderTarget(_s.x, _s.y, { type: THREE.HalfFloatType, depthBuffer: false });
  }
  let seed = 1;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let lightDist = 1000;
  function fitShadow() {
    const [x0, y0, x1, y1] = IDX.die.map(v => v * U);
    const ext = THREE.MathUtils.clamp(R * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.max(camera.aspect, 1) * 1.4, 3, 0.55 * Math.hypot(x1 - x0, y1 - y0));
    lightDist = ext * 3 + topZ() + 50;
    const sc = psun.shadow.camera;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 2 * lightDist; sc.updateProjectionMatrix();
    psun.shadow.bias = 0; psun.shadow.normalBias = 3 * ext / SMAP;
  }
  function photoStep() {
    if (photoN === 0) { seed = 1; ensureTargets(); setShadows(true); fitShadow(); sun.intensity = 0; amb.intensity = 0.15; }
    if (photoN === 0) _v.copy(KEY);
    else if (photoN % 2 === 0) _v.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.22).add(KEY).normalize();
    else { const u = rnd() * 0.82, a = 2 * Math.PI * rnd(), s = Math.sqrt(u); _v.set(s * Math.cos(a), s * Math.sin(a), Math.sqrt(1 - u)); }   // sky, elevation >= 25 deg
    psun.intensity = photoN % 2 === 0 ? 2.2 : 1.4;
    psun.position.copy(target).addScaledVector(_v, lightDist); psun.target.position.copy(target);
    psun.updateMatrixWorld(); psun.target.updateMatrixWorld();
    renderer.shadowMap.needsUpdate = true;
    if (photoN > 0) camera.setViewOffset(_s.x, _s.y, rnd() - 0.5, rnd() - 0.5, _s.x, _s.y);
    renderer.setRenderTarget(rtF); renderer.render(scene, camera);
    camera.clearViewOffset();
    fsq.material = blendMat; blendMat.uniforms.tCur.value = rtF.texture; blendMat.uniforms.tPrev.value = accA.texture; blendMat.uniforms.w.value = 1 / (photoN + 1);
    renderer.setRenderTarget(accB); renderer.render(fsScene, fsCam);
    [accA, accB] = [accB, accA];
    fsq.material = showMat; showMat.uniforms.t.value = accA.texture;
    renderer.setRenderTarget(null); renderer.render(fsScene, fsCam);
    photoN++;
    ind.hidden = photoN >= PHOTO_N; ind.textContent = `refining… ${Math.round(100 * photoN / PHOTO_N)}%`;
  }

  // ------------------------------------------------------------ labels, HUD
  const tags = []; let tagsOn = true;
  const tag = (txt, x, y) => { const el = document.createElement('span'); el.className = 'k3d-tag'; el.textContent = txt; tagLayer.appendChild(el); tags.push({ el, x, y }); };
  const fmt = n => n >= 1 ? n.toFixed(n >= 10 ? 0 : 1) + ' µm' : (n * 1000).toFixed(0) + ' nm';
  const hudEl = { level: $('#k3d-level'), scale: $('#k3d-scale') };
  const setText = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const _t = new THREE.Vector3();
  function hud() {
    const w = 2 * R * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    setText(hudEl.scale, `field of view ≈ ${fmt(w)} wide` + (stretch > 1 ? ' · heights ×10' : ''));
    setText(hudEl.level, R > 1200 ? 'Whole die, 1724 × 711 µm'
      : R > CONT_R ? 'Routing, standard-cell rows and SRAM arrays' + ((show.conta || show.contp) ? '; contacts appear when you zoom in further' : '')
      : 'Transistor level: Activ, GatPoly and contacts');
    const r = canvas.getBoundingClientRect(), z = topZ();
    for (const t of tags) {
      if (!tagsOn || R < 80) { t.el.style.display = 'none'; continue; }
      _t.set(t.x, t.y, z).project(camera);
      if (_t.z > 1 || Math.abs(_t.x) > 1.1 || Math.abs(_t.y) > 1.1) { t.el.style.display = 'none'; continue; }
      t.el.style.display = ''; t.el.style.transform = `translate(${(_t.x * 0.5 + 0.5) * r.width}px, ${(-_t.y * 0.5 + 0.5) * r.height}px) translate(-50%, -50%)`;
    }
  }

  // ------------------------------------------------------------ frame loop: runs only while something moves or refines
  let raf = 0, lastMove = -1e9, lastT = performance.now(), dirty = true, onScreen = true;
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function bump() { lastMove = performance.now(); photoN = 0; dirty = true; kick(); }        // camera or scene in motion
  function invalidate() { photoN = 0; dirty = true; kick(); }                               // a still change (layer toggle, load)
  function frame(now) {
    raf = 0;
    const dt = now - lastT; lastT = now;
    if (!onScreen || document.hidden) return;        // the observers kick again on return
    let moved = applyInput(dt);
    if (goal) { stepCamera(now); moved = true; }
    if (moved) { lastMove = now; photoN = 0; }
    if (now - lastMove < 200) {
      setQuality('move'); adapt(dt);
      placeCamera(); if (IDX) hud();
      renderer.setRenderTarget(null); renderer.render(scene, camera);
      ind.hidden = true; dirty = true; kick(); return;
    }
    setQuality('still');
    if (dirty) { placeCamera(); if (IDX) { updateCont(); applyVis(); hud(); } }
    if (photoOn && loadedAll) {
      if (photoN < PHOTO_N) { photoStep(); kick(); }
    } else if (dirty) { fastLights(); ind.hidden = true; renderer.setRenderTarget(null); renderer.render(scene, camera); }
    dirty = false;
  }

  // ------------------------------------------------------------ UI
  let mid = new THREE.Vector3();
  function rFit() {
    const [x0, y0, x1, y1] = IDX.die.map(v => v * U), t2 = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return 1.12 * Math.max((x1 - x0) / camera.aspect, y1 - y0) / t2;
  }
  $('#k3d-reset').onclick = () => IDX && flyTo(mid.clone(), rFit(), qFrom(0.75, -Math.PI / 2));
  $('#k3d-top').onclick = () => IDX && flyTo(target.clone(), R, qFrom(1e-4, -Math.PI / 2));
  $('#k3d-explode').oninput = e => { gap = +e.target.value / 100 * 30; $('#k3d-explode-out').textContent = gap ? gap.toFixed(0) + ' µm per layer' : 'off (true scale)'; if (IDX) { applyZ(); bump(); } };
  $('#k3d-stretch').onchange = e => { stretch = e.target.checked ? 10 : 1; if (IDX) { applyZ(); invalidate(); } };
  $('#k3d-tags-btn').onclick = e => { tagsOn = !tagsOn; e.target.setAttribute('aria-pressed', tagsOn); invalidate(); };
  const photoBox = $('#k3d-photo');
  if (photoBox) {
    photoBox.checked = photoOK; photoBox.disabled = !photoOK;
    if (!photoOK) photoBox.parentElement.title = 'Needs WebGL 2 with float render targets';
    photoBox.onchange = () => { photoOn = photoBox.checked; invalidate(); };
  }
  function syncList() { root.querySelectorAll('[data-layer]').forEach(b => { b.checked = show[b.dataset.layer]; }); invalidate(); }
  $('#k3d-all').onclick = () => { for (const k in show) show[k] = true; syncList(); };
  function buildList() {
    const list = $('#k3d-layerlist');
    for (const L of [...IDX.layers].reverse()) {
      const row = document.createElement('div'); row.className = 'k3d-row';
      row.innerHTML = `<label><input type="checkbox" checked data-layer="${L.id}"><i class="k3d-sw" style="background:${L.color}"></i><span>${L.name}</span></label><button type="button" data-only="${L.id}" aria-label="Show only ${L.name}">only</button>`;
      list.appendChild(row);
    }
    list.querySelectorAll('[data-layer]').forEach(b => b.onchange = () => { show[b.dataset.layer] = b.checked; invalidate(); });
    list.querySelectorAll('[data-only]').forEach(b => b.onclick = () => { for (const k in show) show[k] = k === b.dataset.only; syncList(); });
  }

  function resize() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); invalidate(); }
  new ResizeObserver(resize).observe(stage);
  renderer.setPixelRatio(Math.min(dpr(), 1.75)); resize();
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; if (onScreen) invalidate(); }).observe(stage);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) invalidate(); });

  // ------------------------------------------------------------ loading
  const bar = $('#k3d-load');
  let loaded = 0, totalBytes = 1;
  const tick = n => { loaded += n; bar.style.width = Math.min(100, 100 * loaded / totalBytes).toFixed(1) + '%'; barTxt.textContent = `loading layout ${(loaded / 1e6).toFixed(1)} / ${(totalBytes / 1e6).toFixed(1)} MB`; };
  // metals and vias reflect the room environment; the die art is copper (cat) and gold (name)
  const PBR = id => id === 'cells' ? { metalness: 0.05, roughness: 0.8 }
    : id === 'activ' || id === 'poly' ? { metalness: 0.15, roughness: 0.5 }
    : /^v|^cont/.test(id) ? { metalness: 0.85, roughness: 0.3 }
    : id === 'cat' || id === 'name' ? { metalness: 0.9, roughness: 0.28, emissiveIntensity: 0.12 }
    : { metalness: 0.7, roughness: 0.36 };
  const start = async () => {
    IDX = await (await fetch(BASE + 'index.json')).json();
    U = IDX.unit_nm / 1000; TILE_UM = IDX.tile * U;
    totalBytes = Object.values(IDX.files).reduce((a, b) => a + b, 0);
    const [x0, y0, x1, y1] = IDX.die.map(v => v * U);
    mid = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0);
    target.copy(mid); R = rFit();
    base.scale.set(x1 - x0, y1 - y0, 1); base.position.set(x0, y0, -1.1);
    for (const L of IDX.layers) {
      groups[L.id] = new THREE.Group(); scene.add(groups[L.id]); show[L.id] = true;
      const o = PBR(L.id); if (o.emissiveIntensity) o.emissive = L.color;
      mats[L.id] = rectMaterial(L.color, o);
    }
    applyZ(); buildList();
    IDX.srams.forEach(b => tag('SRAM 256×32', (b[0] + b[2]) / 2, (b[1] + b[3]) / 2));
    tag('cat (Metal2)', (IDX.cat[0] + IDX.cat[2]) / 2, IDX.cat[3] - 30);
    LIB = JSON.parse(new TextDecoder().decode(await fetchGz('lib.json.gz', tick))).masters;
    CELLS = planes(await fetchGz(IDX.cells.file, tick), IDX.cells.counts, [Uint16Array, Uint16Array, Uint8Array, Uint8Array]).map(([x, y, m, o]) => ({ x, y, m, o }));
    addCells(); applyVis(); invalidate();
    // top down, so the upper layers show first
    for (const L of [...IDX.layers].reverse()) if (L.file) { addLayer(L, await fetchGz(L.file, tick)); applyVis(); invalidate(); }
    $('#k3d-loadbox').style.display = 'none';
    loadedAll = true; invalidate();
  };
  // start downloading only when the viewer comes near the screen
  let started = false;
  const go = () => { if (started) return; started = true; start().catch(err => fail('Could not load the layout: ' + err.message)); };
  if ('IntersectionObserver' in window) new IntersectionObserver((es, ob) => { if (es.some(e => e.isIntersecting)) { ob.disconnect(); go(); } }, { rootMargin: '400px' }).observe(root);
  else go();
}
