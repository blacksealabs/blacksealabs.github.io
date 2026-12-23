/* Draws the example tower from its own joints, members and results
   (tower-model.js, exported from the application). Every line is a member of
   the model and every figure is the application's. */
(function () {
  const T = window.TOWER, c = document.getElementById('tower'), read = document.getElementById('read');
  if (!T || !c) return;
  const g = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let yaw = -0.62, held = null, picked = T.governs, over = null, seen = true, lines = [], last = 0;
  const pitch = 0.16, mid = T.height / 2;
  const ramp = [[0, 63, 121, 196], [.45, 127, 195, 232], [.72, 241, 220, 169], [1, 235, 154, 45]];
  const colour = (u, a) => { let i = 1; while (i < 3 && u > ramp[i][0]) i++; const p = ramp[i - 1], q = ramp[i], t = Math.min(1, Math.max(0, (u - p[0]) / (q[0] - p[0])));
    return `rgba(${[1, 2, 3].map(k => Math.round(p[k] + t * (q[k] - p[k])))},${a})`; };
  function draw() {
    const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const room = h - 128, s = Math.min(room / (T.height * 1.1), w / 21), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const at = ([x, y, z]) => { const a = x * cy - y * sy, b = x * sy + y * cy, q = 90 / (90 + b);
      return [w / 2 + a * s * q, room / 2 + 6 - ((z - mid) * cp - b * sp) * s * q, b]; };
    // The ground the tower stands on: a 5 m grid.
    g.lineWidth = 1;
    for (let k = -15; k <= 15; k += 5) for (const [p, q] of [[[k, -15, 0], [k, 15, 0]], [[-15, k, 0], [15, k, 0]]]) {
      const a = at(p), b = at(q); g.strokeStyle = 'rgba(84,114,160,.28)'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    const pts = T.nodes.map(at);
    lines = T.members.map((m, k) => ({ k, a: pts[m[0]], b: pts[m[1]], z: pts[m[0]][2] + pts[m[1]][2] })).sort((p, q) => q.z - p.z);
    g.lineCap = 'round';
    for (const l of lines) { const m = T.members[l.k], near = Math.min(1, Math.max(0, .5 - l.z / 26));
      g.strokeStyle = colour(m[4], .5 + .5 * near); g.lineWidth = (m[2] === 'leg' ? 3 : 1.5) * (.75 + .35 * near);
      g.beginPath(); g.moveTo(l.a[0], l.a[1]); g.lineTo(l.b[0], l.b[1]); g.stroke(); }
    const l = lines.find(x => x.k === (over ?? picked));
    if (l) { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(l.a[0], l.a[1]); g.lineTo(l.b[0], l.b[1]); g.stroke(); }
  }
  function say() {
    const k = over ?? picked, m = T.members[k], [, , tag, section, u, how, at, N, R] = m;
    const name = tag.replace(/[:_]/g, ' ').replace(/^./, x => x.toUpperCase()), n = Math.abs(N).toFixed(1), r = Math.abs(R).toFixed(1);
    read.innerHTML = `<b>${name}, ${section}</b><div class="sum">${n} kN ${N >= 0 ? 'tension' : 'compression'} / ${r} kN ${how} resistance = ${u.toFixed(3)}</div>` +
      `<div>Load case: ${at}. ${k === T.governs ? 'This member governs the tower.' : ''} ${matchMedia('(hover: hover)').matches ? 'Point at any member; drag to turn.' : 'Tap any member; drag to turn.'}</div>`;
  }
  function find(e) { const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 9;
    for (const l of lines) { const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], t = Math.max(0, Math.min(1, ((x - l.a[0]) * dx + (y - l.a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(x - l.a[0] - t * dx, y - l.a[1] - t * dy); if (d < bd) { bd = d; best = l.k; } } return best; }
  c.addEventListener('pointerdown', e => { held = { x: e.clientX, yaw, moved: false }; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => {
    if (held) { if (Math.abs(e.clientX - held.x) > 4) held.moved = true; yaw = held.yaw - (e.clientX - held.x) * .008; }
    else { const k = find(e); if (k !== over) { over = k; say(); } }
    draw(); });
  c.addEventListener('pointerup', e => { if (held && !held.moved) { const k = find(e); if (k !== null) { picked = k; say(); } } held = null; draw(); });
  c.addEventListener('pointercancel', () => { held = null; });
  c.addEventListener('pointerleave', () => { over = null; say(); draw(); });
  addEventListener('resize', draw);
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(c);
  function turn(t) { const dt = Math.min(60, t - last); last = t; if (seen && !held && over === null) { yaw -= dt * .00012; draw(); } requestAnimationFrame(turn); }
  say(); draw(); if (!still) requestAnimationFrame(turn);
})();
