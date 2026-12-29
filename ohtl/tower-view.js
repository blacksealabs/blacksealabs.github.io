/* Draws the example tower from its own joints, members and results
   (tower-model.js, exported from the application). Every member drawn is a
   member of the model and every figure is the application's. The insulator
   strings, conductors and earth wires (T.wires) hang at the example's own
   attachment joints; their length and droop are drawn schematically and carry
   no result. */
(function () {
  const T = window.TOWER, W = T.wires, c = document.getElementById('tower'), read = document.getElementById('read');
  if (!T || !c) return;
  const g = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let yaw = -0.62, held = null, picked = T.governs, over = null, seen = true, lines = [], strs = [], last = 0;
  const pitch = 0.16, mid = T.height / 2;
  const ramp = [[0, 63, 121, 196], [.45, 127, 195, 232], [.72, 241, 220, 169], [1, 235, 154, 45]];
  const colour = (u, a) => { let i = 1; while (i < 3 && u > ramp[i][0]) i++; const p = ramp[i - 1], q = ramp[i], t = Math.min(1, Math.max(0, (u - p[0]) / (q[0] - p[0])));
    return `rgba(${[1, 2, 3].map(k => Math.round(p[k] + t * (q[k] - p[k])))},${a})`; };

  // Strings and wires in model coordinates (x along the line, y across it, z up), built once.
  const wires = [];
  if (W) {
    const droop = x => 4 * W.sag * (Math.abs(x) / W.span) * (1 - Math.abs(x) / W.span);
    const run = (y, z) => { const p = []; for (let x = -W.shown; x <= W.shown + 1e-9; x += 1) p.push([x, y, z - droop(x)]); return p; };
    W.phases.forEach(([x, y, z], i) => {
      wires.push({ kind: 'string', i, pts: [[x, y, z], [x, y, z - W.string]] });
      wires.push({ kind: 'phase', pts: run(y, z - W.string) }); });
    W.earth.forEach(([x, y, z]) => wires.push({ kind: 'earth', pts: run(y, z) }));
  }

  function draw() {
    const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const room = h - 128, s = Math.min(room / (T.height * 1.1), w / 21), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const at = ([x, y, z]) => { const a = x * cy - y * sy, b = x * sy + y * cy, q = 90 / (90 + b);
      return [w / 2 + a * s * q, room / 2 + 6 - ((z - mid) * cp - b * sp) * s * q, b, q]; };
    // The ground the tower stands on: a 5 m grid.
    g.lineWidth = 1;
    for (let k = -15; k <= 15; k += 5) for (const [p, q] of [[[k, -15, 0], [k, 15, 0]], [[-15, k, 0], [15, k, 0]]]) {
      const a = at(p), b = at(q); g.strokeStyle = 'rgba(84,114,160,.28)'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    const pts = T.nodes.map(at);
    lines = T.members.map((m, k) => ({ k, a: pts[m[0]], b: pts[m[1]], z: pts[m[0]][2] + pts[m[1]][2] })).sort((p, q) => q.z - p.z);
    // One list, far to near: members, string and wire pieces together, so a wire passes behind the steel in front of it.
    const all = lines.slice(); strs = [];
    for (const v of wires) {
      const p = v.pts.map(at);
      if (v.kind === 'string') { const o = { kind: 'string', i: v.i, a: p[0], b: p[1], z: p[0][2] + p[1][2] }; all.push(o); strs.push(o); }
      else for (let n = 0; n + 1 < p.length; n++) { const xm = (v.pts[n][0] + v.pts[n + 1][0]) / 2, f = 1 - Math.pow(Math.abs(xm) / W.shown, 2.4);
        all.push({ kind: v.kind, a: p[n], b: p[n + 1], z: p[n][2] + p[n + 1][2], f }); }
    }
    all.sort((p, q) => q.z - p.z);
    g.lineCap = 'round';
    for (const l of all) {
      if (l.kind === 'string') {
        const hot = (over ?? picked) === 's' + l.i;
        g.strokeStyle = hot ? '#fff' : 'rgba(214,224,238,.85)'; g.lineWidth = hot ? 2 : 1.1;
        g.beginPath(); g.moveTo(l.a[0], l.a[1]); g.lineTo(l.b[0], l.b[1]); g.stroke();
        // The sheds of the string: flat discs seen nearly edge-on.
        const n = Math.max(4, Math.round(W.string / 0.45)), q = (l.a[3] + l.b[3]) / 2, rx = Math.max(2.2, 0.36 * s * q), ry = Math.max(.9, rx * .32);
        g.fillStyle = hot ? '#fff' : 'rgba(206,217,232,.92)';
        for (let k = 1; k < n; k++) { const t = k / n; g.beginPath(); g.ellipse(l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t, rx, ry, 0, 0, 6.2832); g.fill(); }
        g.beginPath(); g.arc(l.b[0], l.b[1], Math.max(1.6, .16 * s * q), 0, 6.2832); g.fill();   // the clamp
      } else if (l.kind) {
        const top = Math.min(1, Math.max(0, Math.min(l.a[1], l.b[1]) / 26));   // fades before the edge of the picture
        g.lineCap = 'butt';                                                  // round ends would overlap and look dotted
        g.strokeStyle = `rgba(200,209,222,${(l.kind === 'phase' ? .9 : .7) * Math.max(0, l.f) * top})`; g.lineWidth = l.kind === 'phase' ? 1.7 : 1.1;
        g.beginPath(); g.moveTo(l.a[0], l.a[1]); g.lineTo(l.b[0], l.b[1]); g.stroke(); g.lineCap = 'round';
      } else {
        const m = T.members[l.k], near = Math.min(1, Math.max(0, .5 - l.z / 26));
        g.strokeStyle = colour(m[4], .5 + .5 * near); g.lineWidth = (m[2] === 'leg' ? 3 : 1.5) * (.75 + .35 * near);
        g.beginPath(); g.moveTo(l.a[0], l.a[1]); g.lineTo(l.b[0], l.b[1]); g.stroke(); }
    }
    const l = typeof (over ?? picked) === 'number' ? lines.find(x => x.k === (over ?? picked)) : null;
    if (l) { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(l.a[0], l.a[1]); g.lineTo(l.b[0], l.b[1]); g.stroke(); }
  }
  function say() {
    const hint = matchMedia('(hover: hover)').matches ? 'Point at any member; drag to turn.' : 'Tap any member; drag to turn.';
    const v = over ?? picked;
    if (typeof v === 'string') {
      read.innerHTML = `<b>Insulator string, ${W.names[+v.slice(1)]} phase</b><div class="sum">${W.string.toFixed(1)} m, drawn schematically</div>` +
        `<div>Strings, conductors and earth wires show where the line hangs on this tower. They are not members and carry no check result. ${hint}</div>`;
      return; }
    const k = v, m = T.members[k], [, , tag, section, u, how, at, N, R] = m;
    const name = tag.replace(/[:_]/g, ' ').replace(/^./, x => x.toUpperCase()), n = Math.abs(N).toFixed(1), r = Math.abs(R).toFixed(1);
    read.innerHTML = `<b>${name}, ${section}</b><div class="sum">${n} kN ${N >= 0 ? 'tension' : 'compression'} / ${r} kN ${how} resistance = ${u.toFixed(3)}</div>` +
      `<div>Load case: ${at}. ${k === T.governs ? 'This member governs the tower.' : ''} ${hint}</div>`;
  }
  const off = (x, y, l) => { const dx = l.b[0] - l.a[0], dy = l.b[1] - l.a[1], t = Math.max(0, Math.min(1, ((x - l.a[0]) * dx + (y - l.a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - l.a[0] - t * dx, y - l.a[1] - t * dy); };
  function find(e) { const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let best = null, bd = 9;
    for (const l of strs) { const d = off(x, y, l); if (d < 6 && d < bd) { bd = d; best = 's' + l.i; } }
    if (best !== null) return best;
    for (const l of lines) { const d = off(x, y, l); if (d < bd) { bd = d; best = l.k; } } return best; }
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
