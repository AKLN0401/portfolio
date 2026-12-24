/* SpikeGrid V1: draw a digit and the chip's network reads it (spikegrid.html, #digits). Nothing leaves the browser.
   Network: 64 pixels -> 128 neurons on 4 tiles -> 10 neurons on a fifth tile, 7-bit weights, trained by
   tools/snn_draw_train.py on MNIST and on pen strokes (UCI Pen Digits, CC BY 4.0). run() is the chip's neuron rule:
   the RTL gives the same spike counts for this network on 10,000 MNIST and 3,498 pen digits (sim/snn_mnist/run_wide.sh). */
(function () {
  'use strict';
  function weights(s) { return Int8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  var PEN = 2.5;   // pen width in the 28 x 28 frame, as in MNIST
  var W1 = weights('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');
  var W2 = weights('/wcUHz/CwRLVxfIWwfIK9cweC/3XG9QtFPcnOQPECwvB6cf9CxflKfkb/gLEDAfB/v7B2gHCwT0zOQTKwSg+wf7xCQM+wS/BGsE/wcHJNxnCGBgTH/gEAPXBBQ0JAPL3Dff6BsHBLQcgFxUcwRcAPs0WwfIhwdjCC98JEMELIMH9wd4bM+YCxiPzwcH67RP4//YR+/cD2CLyGdESLwrawRXzCgzBwcEL9BDBwhDfwT8+P8HowcEFDSDY/coGKj8Z09sR6xP/wRXswT/LExcZDgDBDiHB8AjC+BYEAfbc+ALCJx3BCRfBJRrBBCnW6MEeDQPbyvH9AhLzDw0G+RUB+QYLCMIKwRrswRQOwQ7N+wX/xt4FDhX6H8Pt8AIz7g7z5sEr+gTBIPsGEh/hyeUl6O3CNxXFCcMMGM3CPjc46cEi7MUaCgLLCxYFND/B6g3VBxzU4Bo+weTBPy3rCxv2wS/BDsEOwdgzBNYWP8EeHCjxwcITAwX1O8HC2T7BwufxJv/LHwITwzcwMPjqwibB+/3XBSbs2RP7CQUdPsfdHiMC+tHV1+3/EQAQAfkX+D/hDwsAyBX6GhHBxC8AOQbB7cE/D8HBP9oq2D/I0jLB89MUJAISDvQwKyjNDwPB9ME2BRLgBwMEFNERCsEW0P7zD8IHFhAPBsLHCBEd2gYUwTgdwcPQDz/xwfINFMHtxR8cE9kDDNLMGQ0n8uHB+cHsM8EywwzLCjrvwfwIJAYREwUOwQ7BHzgyzdUawRP/B+oH2sEhF9w/1fw5+QPCx8LNwcEt+Pf4PBYJwe0rD+PHHQPfBvPkP//wA8EjJfDwwcEcABUU8x4LwfsXGcHbwScYwfLyDPXB/cH0GssMEwUL/vD3wRcWKcQMB/UVwQ3i6sc2weMTP9om2hweFwj5wg0HwQ7nCsYfE8QXwevLBME8xu/jIxfa6hAVwQcP9dMI89Uf9Pv/9fwN8/0IBBDVCQQK6sEUEgwD5Bkf+QIP6R0W8j8QHiPBwQMc/fr19PnwFAT++f3+BcYhwRkUwQPewcEG+RkOwQIDBsLB5fcBOh0oIsHBKj7swj3B1vQK9ML2wRbxDfAANd8aLAvNAerjFA/BMv8TIx7BCMEL0BctFMsVwRHE6P0IGQTBBBkE7hYjPv0+3MEAChjMwQMN2f77CdgN/fsxCQUQ+inDB8HBK8EL5SDBwcE/wQHCAyH9wcf9Gck/BMEMwT4ZKMEKB/v8DPzd/hf28P8b78H1BOYQBjLCP9z0wcE9wuzPCCgiK8LBCDEM3wsQCsEJFcH6Ky0/GfjCzwcVG+wZxBsGAu8JAQv15yMVwfPBCC/59RD78Rz66hMnHNEEB/EBwRLBFBENASHBBxYF/SnDDMEW8/gcCcEPLNrKKj/BEsLiEsEOwvkFGAAiwQHQIws/AM0tBPM3wsHBwt82/TPCwcEvECLOwRMKNurXHffCAvjyAgHkERceEf/9Gc4FwtbpIvE/7wAlwcTBExEX4gvxwv4GywvELMEZBx3BFMEOEyARMsHPyxzE7iLB7QoBH/cJBv8GCSAZ8cHi//crAQAJwS8JIhYIwcLnDRr9weP+Dhn38f0EC/sG6xINLOTqxT8LwT7C+vo9Ky4/0cH40MEBwf/7Ffre/gMDCRQJ2gIMCsEQ5u01wfUxFhgU9MHBwcH3CAEWzhY8IPUyDME07cHB8RQcBgz1wRoEFA4=');
  var STEPS = 33, THR = 96, REST = 2;

  // Whole-number copy of the chip rule (neuron_unit.v): each spike adds its weight, the limit is checked once per
  // step, a neuron that fires goes to 0 and rests 2 steps. The leak (V >> 15) is 0 or -1. Layer 2 sees layer 1 one step later.
  function run(px, w1, w2) {
    w1 = w1 || W1; w2 = w2 || W2;
    var NH = w1.length / 64;
    var V = [new Int32Array(NH), new Int32Array(10)], R = [new Int32Array(NH), new Int32Array(10)];
    var acc = new Int32Array(64), late = [], steps = [], out = new Int32Array(10), hid = new Int32Array(NH);
    for (var t = 0; t < STEPS; t++) {
      var pix = [], i, L, j, k, step = { fired: [] };
      for (i = 0; i < 64 && t < 32; i++) {
        acc[i] += px[i];
        if (acc[i] >= 16) { acc[i] -= 16; pix.push(i); }
      }
      for (L = 0; L < 2; L++) {
        var inp = L ? late : pix, n = L ? 10 : NH, W = L ? w2 : w1, v = V[L], r = R[L], f = [];
        for (k = 0; k < inp.length; k++) for (j = 0; j < n; j++) v[j] = Math.max(-2048, Math.min(2047, v[j] + W[inp[k] * n + j]));
        for (j = 0; j < n; j++) {
          if (r[j]) { r[j]--; v[j] = 0; continue; }
          v[j] -= v[j] >> 15;
          if (v[j] >= THR) { f.push(j); (L ? out : hid)[j]++; v[j] = 0; r[j] = REST; }
        }
        step.fired.push(f);
      }
      step.pixels = pix;
      late = step.fired[0];
      steps.push(step);
    }
    return { steps: steps, out: Array.from(out), hid: Array.from(hid) };
  }

  // Same preparation as MNIST: fit into 20 x 20, centre by weight in 28 x 28, then average down to 8 x 8 levels of 0 to 16.
  function paint(strokes, s, dx, dy) {
    var q = 3, n = 28 * q, hit = new Uint8Array(n * n), rad = PEN / 2 * q;
    strokes.forEach(function (st) {
      for (var k = 0; k < st.length; k++) {
        var a = st[k ? k - 1 : 0], b = st[k];
        var ax = (a[0] * s + dx) * q, ay = (a[1] * s + dy) * q, bx = (b[0] * s + dx) * q, by = (b[1] * s + dy) * q;
        var ux = bx - ax, uy = by - ay, len = ux * ux + uy * uy;
        for (var y = Math.max(0, Math.floor(Math.min(ay, by) - rad)); y <= Math.min(n - 1, Math.max(ay, by) + rad); y++)
          for (var x = Math.max(0, Math.floor(Math.min(ax, bx) - rad)); x <= Math.min(n - 1, Math.max(ax, bx) + rad); x++) {
            var px = x + 0.5 - ax, py = y + 0.5 - ay, c = len ? Math.max(0, Math.min(1, (px * ux + py * uy) / len)) : 0;
            px -= c * ux; py -= c * uy;
            if (px * px + py * py <= rad * rad) hit[y * n + x] = 1;
          }
      }
    });
    var img = new Float64Array(784);
    for (var i = 0; i < n * n; i++) if (hit[i]) img[Math.floor(i / n / q) * 28 + Math.floor(i % n / q)] += 255 / q / q;
    return img;
  }
  function pool(img) {
    var b = new Float64Array(64), i;
    for (i = 0; i < 784; i++) b[(Math.floor(i / 28) + 2 >> 2) * 8 + (i % 28 + 2 >> 2)] += img[i] / 16;
    var top = Math.max.apply(null, b) || 1;
    return Array.from(b, function (v) {
      v = v / top * 16;
      var f = Math.floor(v);
      return v - f === 0.5 ? f + f % 2 : Math.round(v);   // ties to even, like the training script
    });
  }
  function shrink(strokes, size) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    strokes.forEach(function (st) { st.forEach(function (p) {
      x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
    }); });
    var s = (20 - PEN) / Math.max(x1 - x0, y1 - y0, size / 10);
    var dx = 14 - (x0 + x1) / 2 * s, dy = 14 - (y0 + y1) / 2 * s, img = paint(strokes, s, dx, dy), m = 0, mx = 0, my = 0;
    for (var i = 0; i < 784; i++) { m += img[i]; mx += img[i] * (i % 28 + 0.5); my += img[i] * (Math.floor(i / 28) + 0.5); }
    return pool(paint(strokes, s, dx + Math.round(14 - mx / m), dy + Math.round(14 - my / m)));
  }

  if (typeof document === 'undefined') { module.exports = { run: run, pool: pool, shrink: shrink }; return; }
  var pad = document.getElementById('dr-pad');
  if (!pad) return;
  var SIZE = 300, NS = 'http://www.w3.org/2000/svg', ORANGE = '#d9822b';
  var ctx = pad.getContext('2d'), eye = document.getElementById('dr-eye'), rows = document.getElementById('dr-rows');
  var answer = document.getElementById('dr-answer'), why = document.getElementById('dr-why');
  var playBtn = document.getElementById('dr-play'), clearBtn = document.getElementById('dr-clear');
  var strokes = [], pen = null, px = null, res = null, timer = null, queued = false;
  // One drawn example per press, for people who cannot draw with a pointer.
  var EXAMPLES = [
    [[[95, 85], [125, 60], [165, 60], [190, 85], [185, 115], [140, 143], [185, 160], [200, 195], [175, 230], [130, 238], [92, 215]]],
    [[[190, 62], [115, 62], [106, 135], [150, 122], [188, 142], [196, 185], [170, 228], [125, 236], [92, 215]]],
    [[[98, 100], [115, 68], [155, 58], [187, 82], [185, 120], [150, 165], [98, 232], [205, 230]]]
  ], example = 0;

  function el(tag, a, p) {
    var e = document.createElementNS(NS, tag);
    for (var k in a) e.setAttribute(k, a[k]);
    p.appendChild(e);
    return e;
  }
  function text(a, p, s) { var e = el('text', a, p); e.textContent = s; return e; }

  var cells = [], marks = [], names = [], counts = [], i, n, t;
  for (i = 0; i < 64; i++) cells.push(el('rect', { x: i % 8 * 10, y: Math.floor(i / 8) * 10, width: 10, height: 10, fill: '#fff', stroke: '#e6e6e6', 'stroke-width': 0.4 }, eye));
  for (n = 0; n < 10; n++) {
    var y = 26 * n + 22, m = [];
    names.push(text({ x: 2, y: y, 'class': 'dr-num' }, rows, n));
    el('line', { x1: 24, x2: 24 + STEPS * 9, y1: y + 2, y2: y + 2, stroke: '#cfccc2' }, rows);
    for (t = 0; t < STEPS; t++) m.push(el('rect', { x: 26 + t * 9, y: y - 14, width: 5, height: 16, fill: ORANGE, visibility: 'hidden' }, rows));
    marks.push(m);
    counts.push(text({ x: 356, y: y, 'class': 'dr-num', 'text-anchor': 'end' }, rows, ''));
  }

  function ink() {
    var k = pad.width / SIZE;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, SIZE, SIZE);
    if (!strokes.length) {
      ctx.fillStyle = '#5e5d59'; ctx.textAlign = 'center'; ctx.font = '500 17px "Inter Tight", sans-serif';
      ctx.fillText('Draw a digit here, 0 to 9', SIZE / 2, SIZE / 2 + 6);
    }
    ctx.strokeStyle = ctx.fillStyle = '#17191c'; ctx.lineWidth = 18; ctx.lineCap = ctx.lineJoin = 'round';
    strokes.forEach(function (s) {
      ctx.beginPath(); ctx.moveTo(s[0][0], s[0][1]);
      s.forEach(function (p) { ctx.lineTo(p[0], p[1]); });
      if (s.length === 1) ctx.lineTo(s[0][0] + 0.01, s[0][1]);
      ctx.stroke();
    });
  }

  // Everything up to and including step `upto`; `flash` marks the pixels that spike in that step.
  function show(upto, flash) {
    var c = new Array(10).fill(0), k, j;
    for (k = 0; k < 64; k++) {
      var g = px ? Math.round(255 - px[k] * 238 / 16) : 255;
      cells[k].setAttribute('fill', 'rgb(' + g + ',' + g + ',' + g + ')');
    }
    if (flash) res.steps[upto].pixels.forEach(function (q) { cells[q].setAttribute('fill', ORANGE); });
    for (j = 0; j < 10; j++) for (k = 0; k < STEPS; k++) {
      var on = !!res && k <= upto && res.steps[k].fired[1].indexOf(j) >= 0;
      marks[j][k].setAttribute('visibility', on ? 'visible' : 'hidden');
      c[j] += on;
    }
    var top = Math.max.apply(null, c), first = c.indexOf(top), order = c.slice().sort(function (a, b) { return b - a; });
    for (j = 0; j < 10; j++) {
      counts[j].textContent = res ? c[j] : '';
      names[j].setAttribute('class', 'dr-num' + (top && j === first ? ' win' : ''));
      counts[j].setAttribute('class', names[j].getAttribute('class'));
    }
    if (flash) { answer.textContent = '…'; why.textContent = 'Step ' + (upto + 1) + ' of ' + STEPS; return; }
    playBtn.disabled = clearBtn.disabled = !res;
    answer.textContent = top ? first : '?';
    var tied = c.map(function (v, d) { return v === top ? d : -1; }).filter(function (d) { return d >= 0; });
    why.textContent = !res ? 'Waiting for your digit' : !top ? 'No neuron fired' :
      tied.length > 1 ? 'A tie between ' + tied.join(' and ') + ' with ' + top + ' spikes each. The lower digit wins.' :
      'Neuron ' + first + ' fired ' + top + ' time' + (top > 1 ? 's' : '') + '. The next best fired ' + order[1] + '.';
  }

  function stop() { clearInterval(timer); timer = null; playBtn.textContent = 'Watch the spikes'; }
  function update() {
    queued = false;
    stop();
    px = strokes.length ? shrink(strokes, SIZE) : null;
    res = px && run(px);
    ink();
    show(STEPS - 1);
  }
  function later() { if (!queued) { queued = true; requestAnimationFrame(update); } }

  function at(e) {
    var b = pad.getBoundingClientRect();
    return [(e.clientX - b.left - pad.clientLeft) / pad.clientWidth * SIZE, (e.clientY - b.top - pad.clientTop) / pad.clientHeight * SIZE];
  }
  pad.addEventListener('pointerdown', function (e) {
    if (e.button || pen !== null) return;
    e.preventDefault();
    pen = e.pointerId;
    pad.setPointerCapture(pen);
    strokes.push([at(e)]);
    later();
  });
  pad.addEventListener('pointermove', function (e) {
    if (e.pointerId !== pen) return;
    var s = strokes[strokes.length - 1], p = at(e), q = s[s.length - 1];
    if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 2) { s.push(p); later(); }
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (k) {
    pad.addEventListener(k, function (e) { if (e.pointerId === pen) pen = null; });
  });
  clearBtn.addEventListener('click', function () { strokes = []; pen = null; update(); });
  document.getElementById('dr-example').addEventListener('click', function () {
    strokes = EXAMPLES[example++ % EXAMPLES.length].map(function (s) { return s.slice(); });
    update();
  });
  playBtn.addEventListener('click', function () {
    if (timer) { stop(); show(STEPS - 1); return; }
    var k = 0;
    playBtn.textContent = 'Stop';
    show(0, true);
    timer = setInterval(function () {
      if (++k < STEPS) show(k, true); else { stop(); show(STEPS - 1); }
    }, 140);
  });

  function fit() { pad.width = pad.height = Math.round(pad.clientWidth * (window.devicePixelRatio || 1)); ink(); }
  window.addEventListener('resize', fit);
  if (document.fonts) document.fonts.ready.then(ink);
  fit();
  update();
})();
