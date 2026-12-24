/* SpikeGrid V1: interactive model of how the chip computes (spikegrid.html, #snn).
   A reduced-size JavaScript model, not a netlist simulation. The rules follow the RTL:
   - mesh 4x4, tile (x,y), (0,0) bottom-left, y grows North (aer_mesh.v:29-30)
   - external spikes enter router (0,0) West; off-chip address (3,4) leaves router (3,3) North (aer_mesh.v:49-52)
   - XY routing: X first, then Y (aer_router)
   - axon decode: LUT {base, count} -> count synapse reads {target, w}, w signed 7-bit (axon_decode.v, syn_ram.v)
   - event: V <- sat12(V + w); tick sweep: refractory, leak V - (V >>> leak), threshold, V <- 0, refr <- 2 (neuron_unit.v)
   - spike_gen: one routing entry per neuron {en, dest_x, dest_y, axon} (spike_gen.v)
   - tick only when the network is drained (chip_top.v:53-56)
   - STDP: trace + 64 (sat 255); decay every 8th tick tr - max(1, tr >> 3);
     pre: w <- clamp7(w - (post_tr >> 5)); post: w <- clamp7(w + (pre_tr >> 4)) (stdp_engine.v)
   Shown size: 8 neurons, 8 axons, 24 synapses per tile (the chip: 512 neurons, 256 axons, 2,048 synapses). */
(function () {
  'use strict';
  var root = document.getElementById('snn');
  if (!root) return;
  var NS = 'http://www.w3.org/2000/svg';
  var MX = 4, MY = 4, NN = 8, NA = 8, TH = 50, LEAK = 4, REFR = 2;
  var ACC = '#e8a33d', INK = '#17191c', MUT = '#8a887f', NEG = '#3d74c9';

  function el(tag, a, p) {
    var e = document.createElementNS(NS, tag);
    for (var k in a) e.setAttribute(k, a[k]);
    if (p) p.appendChild(e);
    return e;
  }
  function sat12(v) { return v > 2047 ? 2047 : (v < -2048 ? -2048 : v); }
  function clamp7(v) { return v > 63 ? 63 : (v < -64 ? -64 : v); }
  var seed = 1;
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

  // ---------------------------------------------------------------- model
  var tiles, packets, st, tickNo, quiet, sinceTick;
  function build() {
    seed = 20261113;
    tiles = []; packets = [];
    st = { sop: 0, spk: 0, pkt: 0, off: 0, stdp: 0, inp: 0 };
    tickNo = 0; quiet = 0; sinceTick = 0;
    for (var y = 0; y < MY; y++) for (var x = 0; x < MX; x++) {
      var t = { x: x, y: y, id: y * MX + x, V: [], refr: [], post: [], pre: [], syn: [], lut: [], route: [],
                flash: [], inq: [], busy: null, stage: [0, 0, 0, 0, 0] };
      for (var n = 0; n < NN; n++) { t.V.push(0); t.refr.push(0); t.post.push(0); t.flash.push(0); }
      for (var a = 0; a < NA; a++) {
        t.pre.push(0);
        var base = t.syn.length, tg = [a, (a + 1) % NN, (a + 3) % NN];
        for (var k = 0; k < 3; k++)
          t.syn.push({ src: a, tgt: tg[k], w: k < 2 ? 25 + Math.floor(rnd() * 20) : -(8 + Math.floor(rnd() * 15)) });
        t.lut.push({ base: base, count: 3 });
      }
      var nx = t.id + 1;                                   // relay chain in tile order 0..15
      for (n = 0; n < NN; n++) {
        if (n === NN - 1 || t.id === MX * MY - 1) t.route.push({ en: 1, dx: MX - 1, dy: MY, ax: 0 });   // off-chip (3,4)
        else t.route.push({ en: 1, dx: nx % MX, dy: Math.floor(nx / MX), ax: n });
      }
      tiles.push(t);
    }
  }
  function tileAt(x, y) { return tiles[y * MX + x]; }

  // ---------------------------------------------------------------- geometry (mesh SVG, 600 x 600)
  var G0 = 70, P = 120, TS = 104;
  function tx0(x) { return G0 + x * P; }
  function ty0(y) { return G0 + (MY - 1 - y) * P; }
  function rc(x, y) { return [tx0(x) + 19, ty0(y) + 19]; }          // router centre
  function cc(x, y) { return [tx0(x) + 66, ty0(y) + 68]; }          // core (local port) centre

  // ---------------------------------------------------------------- packets
  function newPacket(x, y, dx, dy, ax, from, ext) {
    var p = { x: x, y: y, dx: dx, dy: dy, ax: ax, a: from, b: rc(x, y), t: 0, mode: 'in', ext: ext, dot: null };
    packets.push(p); st.pkt++;
    return p;
  }
  function nextHop(p) {                                    // at router (p.x, p.y): XY routing
    var from = rc(p.x, p.y);
    if (p.dx > p.x) { p.x++; p.a = from; p.b = rc(p.x, p.y); p.mode = 'hop'; }
    else if (p.dx < p.x) { p.x--; p.a = from; p.b = rc(p.x, p.y); p.mode = 'hop'; }
    else if (p.dy > p.y) {
      if (p.y === MY - 1) { p.a = from; p.b = [from[0], 6]; p.mode = 'out'; }      // North port of (3,3): off-chip
      else { p.y++; p.a = from; p.b = rc(p.x, p.y); p.mode = 'hop'; }
    }
    else if (p.dy < p.y) { p.y--; p.a = from; p.b = rc(p.x, p.y); p.mode = 'hop'; }
    else { p.a = from; p.b = cc(p.x, p.y); p.mode = 'local'; }
    p.t = 0;
  }

  // ---------------------------------------------------------------- core: event integration and STDP pre
  function coreCycle(t) {
    if (!t.busy && t.inq.length) {                         // axon decode: LUT read
      var ax = t.inq.shift(), l = t.lut[ax];
      t.busy = { ax: ax, i: l.base, end: l.base + l.count };
      t.stage[0] = 1;
      return;
    }
    if (!t.busy) return;
    var s = t.syn[t.busy.i];                               // one synapse read per cycle
    t.V[s.tgt] = sat12(t.V[s.tgt] + s.w);
    st.sop++; t.stage[1] = 1; t.stage[2] = 1; s.hl = 1;
    if (stdpOn) {                                          // pre event: depress by the target's post trace
      var nw = clamp7(s.w - (t.post[s.tgt] >> 5));
      s.w = nw; st.stdp++;
    }
    t.busy.i++;
    if (t.busy.i >= t.busy.end) { t.pre[t.busy.ax] = Math.min(255, t.pre[t.busy.ax] + 64); t.busy = null; }
  }

  // ---------------------------------------------------------------- tick: LIF sweep, spikes out, STDP post, inputs
  function tick() {
    tickNo++; sinceTick = 0;
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      for (var n = 0; n < NN; n++) {
        if (t.refr[n]) { t.refr[n]--; t.V[n] = 0; continue; }
        var vl = t.V[n] - (t.V[n] >> LEAK);
        if (vl >= TH) {
          t.V[n] = 0; t.refr[n] = REFR; t.flash[n] = 1; st.spk++;
          t.stage[3] = 1; t.stage[4] = 1;
          if (stdpOn) {                                    // post event: potentiate by the source's pre trace
            for (var k = 0; k < t.syn.length; k++) {
              var s = t.syn[k];
              if (s.tgt === n) { s.w = clamp7(s.w + (t.pre[s.src] >> 4)); s.hl = 1; st.stdp++; }
            }
          }
          t.post[n] = Math.min(255, t.post[n] + 64);
          var r = t.route[n];
          if (r.en) newPacket(t.x, t.y, r.dx, r.dy, r.ax, cc(t.x, t.y), false);
        } else t.V[n] = vl;
      }
      if (tickNo % 8 === 0) {                              // trace decay every 8th tick
        for (n = 0; n < NN; n++) if (t.post[n]) t.post[n] -= Math.max(1, t.post[n] >> 3);
        for (var a = 0; a < NA; a++) if (t.pre[a]) t.pre[a] -= Math.max(1, t.pre[a] >> 3);
      }
    }
    for (var j = 0; j < rate; j++) sendInput();
  }
  function sendInput() {
    var d = Math.floor(rnd() * MX * MY);                   // the host may address any tile; all inputs enter at (0,0)
    newPacket(0, 0, d % MX, Math.floor(d / MX), Math.floor(rnd() * NA), [8, rc(0, 0)[1]], true);
    st.inp++;
  }

  // ---------------------------------------------------------------- one simulation frame
  var hopF = 10, rate = 6, stdpOn = true, running = true, frame = 0;
  var SPEEDS = [26, 16, 10, 6, 3];
  function simFrame() {
    frame++;
    var dt = 1 / hopF;
    for (var i = packets.length - 1; i >= 0; i--) {
      var p = packets[i];
      p.t += dt;
      if (p.t < 1) continue;
      if (p.mode === 'local') { tileAt(p.x, p.y).inq.push(p.ax); kill(i); continue; }
      if (p.mode === 'out') { st.off++; outFlash = 1; kill(i); continue; }
      if (p.mode === 'in' && p.ext) inFlash = 1;
      nextHop(p);
    }
    var busy = packets.length > 0;
    if (frame % Math.max(1, Math.round(hopF / 4)) === 0) {
      for (var j = 0; j < tiles.length; j++) { coreCycle(tiles[j]); }
    }
    for (j = 0; j < tiles.length; j++) if (tiles[j].busy || tiles[j].inq.length) busy = true;
    sinceTick++;
    if (busy) quiet = 0; else quiet++;
    if (!busy && quiet >= hopF * 2) { tick(); quiet = 0; return true; }      // tick only when drained
    return false;
  }
  function kill(i) { var p = packets[i]; if (p.dot) p.dot.remove(); packets.splice(i, 1); }

  // ---------------------------------------------------------------- mesh view
  var mesh = document.getElementById('snn-mesh');
  var core = document.getElementById('snn-core');
  var sel = 0, tileEls = [], inFlash = 0, outFlash = 0, gPk, inArrow, outArrow;
  function drawMesh() {
    mesh.textContent = '';
    var gL = el('g', {}, mesh);
    for (var y = 0; y < MY; y++) for (var x = 0; x < MX; x++) {
      var r = rc(x, y);
      if (x < MX - 1) el('line', { x1: r[0], y1: r[1], x2: r[0] + P, y2: r[1], class: 'snn-link' }, gL);
      if (y < MY - 1) el('line', { x1: r[0], y1: r[1], x2: r[0], y2: r[1] - P, class: 'snn-link' }, gL);
    }
    var a = rc(0, 0), b = rc(MX - 1, MY - 1);
    inArrow = el('line', { x1: 8, y1: a[1], x2: a[0] - 13, y2: a[1], class: 'snn-io', 'marker-end': 'url(#snn-ar)' }, gL);
    outArrow = el('line', { x1: b[0], y1: b[1] - 13, x2: b[0], y2: 8, class: 'snn-io', 'marker-end': 'url(#snn-ar)' }, gL);
    var d = el('defs', {}, mesh), m = el('marker', { id: 'snn-ar', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto' }, d);
    el('path', { d: 'M0,1 L10,5 L0,9 z', fill: INK }, m);
    el('text', { x: 10, y: a[1] - 9, class: 'snn-lab' }, gL).textContent = 'Spikes in';
    el('text', { x: b[0] + 10, y: 18, class: 'snn-lab' }, gL).textContent = 'Spikes out';
    tileEls = [];
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i], X = tx0(t.x), Y = ty0(t.y);
      var g = el('g', { class: 'snn-tile', tabindex: 0, role: 'button', 'aria-label': 'Tile (' + t.x + ',' + t.y + ')' }, mesh);
      var box = el('rect', { x: X, y: Y, width: TS, height: TS, rx: 3, class: 'snn-tbox' }, g);
      el('rect', { x: X + 8, y: Y + 8, width: 22, height: 22, rx: 2, class: 'snn-router' }, g);
      el('text', { x: X + 19, y: Y + 23, class: 'snn-rlab', 'text-anchor': 'middle' }, g).textContent = 'R';
      el('text', { x: X + TS - 5, y: Y + 19, class: 'snn-tlab', 'text-anchor': 'end' }, g).textContent = '(' + t.x + ',' + t.y + ')';
      el('line', { x1: X + 36, y1: Y + 40, x2: X + 98, y2: Y + 40, class: 'snn-thr' }, g);
      var bars = [];
      for (var n = 0; n < NN; n++) bars.push(el('rect', { x: X + 37 + n * 7.6, y: Y + 96, width: 5.6, height: 0, class: 'snn-bar' }, g));
      (function (k) {
        g.addEventListener('click', function () { select(k); });
        g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(k); } });
      })(i);
      tileEls.push({ box: box, bars: bars });
    }
    gPk = el('g', {}, mesh);
  }
  function select(k) {
    sel = k;
    for (var i = 0; i < tileEls.length; i++) tileEls[i].box.setAttribute('class', 'snn-tbox' + (i === k ? ' sel' : ''));
    document.getElementById('snn-tile').textContent = 'Tile (' + tiles[k].x + ',' + tiles[k].y + ')';
    drawCore();
    if (statsEl) render();
  }

  // ---------------------------------------------------------------- core view (380 x 600)
  var cv = {};
  var STAGES = ['look up', 'weight', 'neuron', 'queue', 'send'];
  function drawCore() {
    core.textContent = '';
    cv = { st: [], bars: [], vt: [], cells: [], ct: [], pre: [], post: [] };
    for (var i = 0; i < 5; i++) {
      var x = 4 + i * 75;
      cv.st.push(el('rect', { x: x, y: 18, width: 68, height: 26, rx: 3, class: 'snn-stage' }, core));
      el('text', { x: x + 34, y: 35, 'text-anchor': 'middle', class: 'snn-small' }, core).textContent = STAGES[i];
      if (i < 4) el('path', { d: 'M' + (x + 69) + ',31 l5,0', stroke: INK, 'stroke-width': 1.2 }, core);
    }
    el('text', { x: 4, y: 10, class: 'snn-h' }, core).textContent = 'Steps for each spike';
    el('text', { x: 4, y: 70, class: 'snn-h' }, core).textContent = 'Voltage of 8 neurons (fires at the dashed line, ' + TH + ')';
    var base = 200;
    el('line', { x1: 40, y1: base - 110, x2: 330, y2: base - 110, class: 'snn-thr' }, core);
    el('line', { x1: 40, y1: base, x2: 330, y2: base, stroke: INK, 'stroke-width': 1 }, core);
    for (var n = 0; n < NN; n++) {
      var bx = 44 + n * 36;
      cv.bars.push(el('rect', { x: bx, y: base, width: 26, height: 0, class: 'snn-bar' }, core));
      cv.vt.push(el('text', { x: bx + 13, y: base + 30, 'text-anchor': 'middle', class: 'snn-small' }, core));
      el('text', { x: bx + 13, y: base + 44, 'text-anchor': 'middle', class: 'snn-small mut' }, core).textContent = 'n' + n;
    }
    el('text', { x: 4, y: 270, class: 'snn-h' }, core).textContent = 'Weights: from input (row) to neuron (column)';
    var X0 = 40, Y0 = 288, C = 34;
    for (var a = 0; a < NA; a++) {
      el('text', { x: X0 - 6, y: Y0 + a * C + 21, 'text-anchor': 'end', class: 'snn-small mut' }, core).textContent = 'a' + a;
      for (n = 0; n < NN; n++) el('rect', { x: X0 + n * C + 1, y: Y0 + a * C + 1, width: C - 2, height: C - 2, class: 'snn-cell0' }, core);
      cv.pre.push(el('rect', { x: X0 + NN * C + 6, y: Y0 + a * C + 9, width: 0, height: 14, fill: INK, opacity: 0.55 }, core));
    }
    var t = tiles[sel];
    for (var k = 0; k < t.syn.length; k++) {
      var s = t.syn[k];
      cv.cells.push(el('rect', { x: X0 + s.tgt * C + 1, y: Y0 + s.src * C + 1, width: C - 2, height: C - 2 }, core));
      cv.ct.push(el('text', { x: X0 + s.tgt * C + C / 2, y: Y0 + s.src * C + 21, 'text-anchor': 'middle', class: 'snn-small' }, core));
    }
    var PY = Y0 + NA * C + 6;
    for (n = 0; n < NN; n++) cv.post.push(el('rect', { x: X0 + n * C + 10, y: PY, width: 14, height: 0, fill: INK, opacity: 0.55 }, core));
    el('text', { x: X0 + NN * C + 6, y: Y0 - 4, class: 'snn-small mut' }, core).textContent = 'recent';
    el('text', { x: X0 - 6, y: PY + 14, 'text-anchor': 'end', class: 'snn-small mut' }, core).textContent = 'recent';
  }
  function wcol(w) {
    var f = Math.min(1, Math.abs(w) / 127);
    return w >= 0 ? 'rgba(232,163,61,' + (0.12 + 0.88 * f).toFixed(3) + ')' : 'rgba(61,116,201,' + (0.12 + 0.88 * f).toFixed(3) + ')';
  }

  // ---------------------------------------------------------------- render
  function render() {
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i], e = tileEls[i];
      for (var n = 0; n < NN; n++) {
        var h = Math.max(0, Math.min(1, t.V[n] / TH)) * 56, b = e.bars[n];
        b.setAttribute('y', ty0(t.y) + 96 - h); b.setAttribute('height', h);
        b.setAttribute('class', t.flash[n] > 0.05 ? 'snn-bar fire' : (t.refr[n] ? 'snn-bar refr' : 'snn-bar'));
        if (t.flash[n] > 0.05) { b.setAttribute('y', ty0(t.y) + 40); b.setAttribute('height', 56); }
      }
    }
    for (i = 0; i < packets.length; i++) {
      var p = packets[i], q = Math.min(1, p.t);
      if (!p.dot) p.dot = el('circle', { r: 4.6, class: p.ext ? 'snn-pk ext' : 'snn-pk' }, gPk);
      p.dot.setAttribute('cx', p.a[0] + (p.b[0] - p.a[0]) * q);
      p.dot.setAttribute('cy', p.a[1] + (p.b[1] - p.a[1]) * q);
    }
    inArrow.setAttribute('class', inFlash > 0.05 ? 'snn-io on' : 'snn-io');
    outArrow.setAttribute('class', outFlash > 0.05 ? 'snn-io on' : 'snn-io');
    // core view
    var c = tiles[sel], base = 200;
    for (var s = 0; s < 5; s++) cv.st[s].setAttribute('fill', 'rgba(232,163,61,' + (c.stage[s] * 0.9).toFixed(3) + ')');
    for (n = 0; n < NN; n++) {
      var v = c.V[n], hh = Math.max(-1, Math.min(1.1, v / TH)) * 110, bb = cv.bars[n];
      bb.setAttribute('y', hh >= 0 ? base - hh : base); bb.setAttribute('height', Math.abs(hh));
      bb.setAttribute('class', c.flash[n] > 0.05 ? 'snn-bar fire' : (c.refr[n] ? 'snn-bar refr' : 'snn-bar'));
      if (c.flash[n] > 0.05) { bb.setAttribute('y', base - 110); bb.setAttribute('height', 110); }
      cv.vt[n].textContent = c.flash[n] > 0.05 ? 'spike' : (c.refr[n] ? 'rest ' + c.refr[n] : v);
      cv.post[n].setAttribute('height', c.post[n] / 255 * 30);
    }
    for (var a = 0; a < NA; a++) cv.pre[a].setAttribute('width', c.pre[a] / 255 * 30);
    for (var k = 0; k < c.syn.length; k++) {
      var sy = c.syn[k];
      cv.cells[k].setAttribute('fill', wcol(sy.w));
      cv.cells[k].setAttribute('stroke', sy.hl > 0.05 ? INK : 'none');
      cv.cells[k].setAttribute('stroke-width', 2);
      cv.ct[k].textContent = sy.w;
    }
    statsEl.textContent = 'step ' + tickNo + ' · input spikes ' + st.inp + ' · synapses crossed ' + st.sop + ' · neuron spikes ' + st.spk +
      ' · packets ' + st.pkt + ' · left the chip ' + st.off + ' · weight changes ' + st.stdp;
  }
  function fade() {
    var f = 0.9;
    inFlash *= f; outFlash *= f;
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      for (var n = 0; n < NN; n++) t.flash[n] *= 0.93;
      for (var s = 0; s < 5; s++) t.stage[s] *= 0.9;
      for (var k = 0; k < t.syn.length; k++) if (t.syn[k].hl) t.syn[k].hl *= 0.9;
    }
  }

  // ---------------------------------------------------------------- controls and loop
  var statsEl = document.getElementById('snn-stats');
  var playB = document.getElementById('snn-play');
  function setRun(on) { running = on; playB.textContent = on ? 'Pause' : 'Play'; playB.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  playB.addEventListener('click', function () { setRun(!running); });
  document.getElementById('snn-step').addEventListener('click', function () {
    setRun(false);
    for (var i = 0; i < 20000; i++) if (simFrame()) break;
    render();
  });
  document.getElementById('snn-send').addEventListener('click', function () { sendInput(); render(); });
  document.getElementById('snn-reset').addEventListener('click', function () {
    for (var i = packets.length - 1; i >= 0; i--) kill(i);
    build(); drawMesh(); select(sel); render();
  });
  var rateI = document.getElementById('snn-rate'), rateO = document.getElementById('snn-rate-out');
  rateI.addEventListener('input', function () { rate = +rateI.value; rateO.textContent = rate; });
  var spI = document.getElementById('snn-speed');
  spI.addEventListener('input', function () { hopF = SPEEDS[+spI.value - 1]; });
  var stdpI = document.getElementById('snn-stdp');
  stdpI.addEventListener('change', function () { stdpOn = stdpI.checked; });

  var visible = true;
  if ('IntersectionObserver' in window)
    new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(root);
  function loop() {
    if (running && visible) { simFrame(); fade(); render(); }
    requestAnimationFrame(loop);
  }
  build(); drawMesh(); select(0); tick(); render();
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) setRun(false);
  requestAnimationFrame(loop);
})();
