// Scroll dive, rendered from the SpikeGrid layout (frames: Neuromorphic_4x4/features/dive): the scroll position picks a camera on the path in cams.js; the nearest rendered frame is moved to fit it exactly.
(() => {
  const root = document.getElementById('dive'), tall = innerHeight > innerWidth, set = tall ? 'phone' : 'desk', { W, H, stops, cams } = window.DIVE[set], TAN = Math.tan(12 * Math.PI / 180), N = cams.length;
  const GLIDE = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : .16, TOUCH = matchMedia('(pointer: coarse)').matches;      // the dive is for everyone; with reduced motion it follows the scroll directly, without gliding on
  root.classList.add('live');
  const cv = root.querySelector('canvas'), cx = cv.getContext('2d'), finger = root.querySelector('.dive-finger'), notes = [...root.querySelectorAll('.dive-note')], bar = root.querySelector('.dive-scale'), stage = root.querySelector('.dive-stage');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  // scroll share -> frame; flat pieces are the places to stop and look
  const MAP = [[0, 0], [.05, 0], [.17, stops[1]], [.21, stops[1]], [.36, stops[2]], [.45, stops[3]], [.90, N - 1], [1, N - 1]];
  const frameAt = p => { let i = 1; while (i < MAP.length - 1 && p > MAP[i][0]) i++; const [a, u] = MAP[i - 1], [b, v] = MAP[i]; return lerp(u, v, clamp((p - a) / (b - a), 0, 1)); };
  const camAt = t => { const i = Math.min(N - 2, Math.floor(t)), f = t - i, a = cams[i], b = cams[i + 1], c = a.map((v, k) => lerp(v, b[k], f)); c[2] = a[2] * (b[2] / a[2]) ** f; return c; };
  function project([x, y, view, az, el], px, py) { // point on the chip surface (um) -> picture, in picture heights from the centre
    const ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(az), sa = Math.sin(az), d = view / (2 * TAN), u = px - x, v = py - y, across = -sa * u + ca * v, away = -(ca * u + sa * v), w = d + away * ce;
    return [across / (2 * w * TAN), -away * se / (2 * w * TAN)];
  }
  // files: every frame, downloaded once. img: the unpacked ones, 15 MB each, so only a coarse set and the frames around the camera are kept, fewer on phones and tablets (Safari stops near 384 MB)
  const COARSE = TOUCH ? 16 : 8, REACH = TOUCH ? 3 : 5, tries = {}, img = new Array(N), files = new Array(N), opening = new Set(), pics = [...new Set(stops)], asked = new Set(pics), add = steps => { for (const s of steps) for (let i = 0; i < N; i += s) if (!asked.has(i)) { asked.add(i); pics.push(i); } };
  const keep = i => i % COARSE === 0 || stops.includes(i) || Math.abs(i - Math.max(now, 0)) <= REACH;
  function open(i) { if (img[i] || !files[i] || opening.has(i) || !keep(i)) return; opening.add(i); createImageBitmap(files[i]).then(b => { if (keep(i)) { img[i] = b; dirty = true; } else b.close(); }, () => { if (i === 0) root.classList.remove('live'); }).then(() => opening.delete(i)); }
  function tidy() { for (let i = 0; i < N; i++) if (img[i] && !keep(i)) { img[i].close(); img[i] = undefined; } else open(i); }
  let busy = 0; const next = () => { while (busy < 6 && pics.length) { const i = pics.shift(); busy++; fetch(`assets/dive/${set}/${String(i).padStart(2, '0')}.webp?v=cg1`).then(q => { if (!q.ok) throw new Error(q.status); return q.blob(); }).then(b => { files[i] = b; open(i); }).catch(() => { tries[i] = (tries[i] || 0) + 1; if (tries[i] < 5) setTimeout(() => { pics.unshift(i); next(); }, 1000 * tries[i]); else if (i === 0) root.classList.remove('live'); }).then(() => { busy--; next(); }); } };
  const nearest = i => { for (let d = 0; d < N; d++) { if (img[i - d]) return i - d; if (img[i + d]) return i + d; } return -1; };

  function put(i, cam, w, h, S) { // affine map that carries frame i to the wanted camera, exact at the point in the middle
    const a = cams[i], r = cam[2] * .2, s = Math.sin(cam[3]), c = Math.cos(cam[3]), P = [[0, 0], [-s * r, c * r], [-c * r, -s * r]].map(q => [cam[0] + q[0], cam[1] + q[1]]);
    const A = P.map(p => project(a, ...p)), B = P.map(p => project(cam, ...p)), x1 = A[1][0] - A[0][0], y1 = A[1][1] - A[0][1], x2 = A[2][0] - A[0][0], y2 = A[2][1] - A[0][1], D = x1 * y2 - x2 * y1;
    const m = k => { const p = B[1][k] - B[0][k], q = B[2][k] - B[0][k]; return [(p * y2 - q * y1) / D, (q * x1 - p * x2) / D]; }, [a11, a12] = m(0), [a21, a22] = m(1);
    cx.setTransform(a11, a21, a12, a22, w / 2 + S * (B[0][0] - a11 * A[0][0] - a12 * A[0][1]), h / 2 + S * (B[0][1] - a21 * A[0][0] - a22 * A[0][1])); const g = S * img[i].width / img[i].height; cx.drawImage(img[i], -g / 2, -S / 2, g, S);
  }
  const DIE = [[0, H], [W, H], [W, 0], [0, 0]], PHOTO = [[.4069, .1263], [.8988, .2219], [.7351, .5646], [.2216, .4594]];     // chip corners in the fingertip picture, from its camera
  function square([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) { // homography: unit square -> quad (Heckbert)
    const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, D = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / D, h = (dx1 * sy - sx * dy1) / D;
    return [[x1 - x0 + g * x1, x3 - x0 + h * x3, x0], [y1 - y0 + g * y1, y3 - y0 + h * y3, y0], [g, h, 1]];
  }
  const inv = m => { const [[a, b, c], [d, e, f], [g, h, i]] = m; return [[e * i - f * h, c * h - b * i, b * f - c * e], [f * g - d * i, a * i - c * g, c * d - a * f], [d * h - e * g, b * g - a * h, a * e - b * d]]; }, mul = (a, b) => a.map(r => [0, 1, 2].map(k => r[0] * b[0][k] + r[1] * b[1][k] + r[2] * b[2][k]));
  function pin(cam, w, h, S) { // hold the fingertip picture on the four corners of the chip
    const q = DIE.map(p => project(cam, ...p)).map(p => [w / 2 + S * p[0], h / 2 + S * p[1]]), iw = 1600, ih = 2000, M = mul(square(q), inv(square(PHOTO.map(p => [p[0] * iw, p[1] * ih])))), k = M[2][2], m = M.map(r => r.map(v => v / k));
    finger.style.transform = `matrix3d(${[m[0][0], m[1][0], 0, m[2][0], m[0][1], m[1][1], 0, m[2][1], 0, 0, 1, 0, m[0][2], m[1][2], 0, 1].join()})`;
  }
  const fmt = um => um >= 1000 ? um / 1000 + ' mm' : um >= 1 ? um + ' µm' : +(um * 1000).toPrecision(2) + ' nm';
  let now = -1, at = -1, dirty = true, note = -1;
  function draw(t, share) {
    const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2), first = img[0]; if (!first) return; const S = 1.05 * Math.max(h, w * first.height / first.width), cam = camAt(t);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cx.imageSmoothingQuality = 'high'; }
    const i = Math.min(N - 2, Math.floor(t)), closer = cams[i + 1][2] <= cams[i][2], a = nearest(closer ? i : i + 1), b = nearest(closer ? i + 1 : i);
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); if (b !== a) put(b, cam, cv.width, cv.height, S * dpr); put(a, cam, cv.width, cv.height, S * dpr);
    const o = 1 - clamp((t / stops[1] - .09) / .5, 0, 1); finger.style.opacity = o; finger.style.visibility = o ? 'visible' : 'hidden'; if (o) pin(cam, w, h, S);
    const um = cam[2] / S, p = 10 ** Math.floor(Math.log10(um * 150)), n = [5, 2, 1].find(q => q * p <= um * 150) * p; bar.firstElementChild.textContent = fmt(+n.toPrecision(1)); bar.lastElementChild.style.width = n / um + 'px';
    let k = -1; notes.forEach((e, j) => { if (share >= +e.dataset.from && share <= +e.dataset.to) k = j; }); if (k !== note) { notes.forEach((e, j) => e.classList.toggle('on', j === k)); note = k; }
  }
  function loop() {
    const r = root.getBoundingClientRect(), room = r.height - stage.clientHeight, top = parseFloat(getComputedStyle(stage).top) || 0;
    if (r.top < innerHeight && r.bottom > 0) { const p = clamp((top - r.top) / room, 0, 1), want = frameAt(p); let t = now < 0 ? want : now + (want - now) * GLIDE; if (Math.abs(want - t) < .004) t = want; if (t !== now || p !== at || dirty) { const step = Math.round(t) !== Math.round(now); now = t; at = p; dirty = false; if (step) tidy(); draw(t, p); } }
    requestAnimationFrame(loop);
  }
  addEventListener('resize', () => { dirty = true; }); loop();
  const when = (rootMargin, act) => new IntersectionObserver((e, io) => { if (e.some(x => x.isIntersecting)) { io.disconnect(); act(); next(); } }, { rootMargin }).observe(root);
  when('60% 0px', () => add([16]));                // close by: a few frames, enough to start
  when('0px 0px -45% 0px', () => add([8, 4, 2, 1]));      // in it: all of them
  window.DIVE.loaded = () => files.filter(Boolean).length + '/' + N + ' open ' + img.filter(Boolean).length;
})();
