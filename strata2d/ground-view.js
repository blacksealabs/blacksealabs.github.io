/* Draws the Staged Excavation demonstration from the application's own results
   (ground-model.js): its mesh, which elements stand at each stage, and the
   movement at the end of each stage. Every figure shown is the application's.
   What this page adds is the picture: the section is drawn with a length along
   the wall, the movement is drawn larger, and the motion between two solved
   stages is animation. No library: plain WebGL. */
(function () {
  const G = window.GROUND, box = document.getElementById('ground');
  if (!G || !box) return;
  const c = box.querySelector('canvas');
  const gl = c.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) { box.classList.add('nogl'); const v = box.querySelector('video'); if (v) { v.muted = true; v.loop = true; v.controls = true; } return; }
  const $ = id => document.getElementById(id);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------------------------------------------------------- the model
  const N = G.xy.length / 2, T = G.tri, E = T.length / 3;
  const EX = 60;                      // movement is drawn this many times larger
  const HZ = 8;                       // half the length drawn along the wall, m
  const CX = G.width / 2, CY = G.depth / 2;
  const X = i => G.xy[2 * i], D = i => G.xy[2 * i + 1];
  const U = [new Float32Array(2 * N)].concat(G.u.map(a => Float32Array.from(a)));   // mm: right, down
  const SCALE = parseFloat(G.peak[G.peak.length - 1]);                               // colour scale, mm
  const nearest = (x, d, only) => { let b = -1, m = 1e9; for (let i = 0; i < N; i++) { if (only && !only(i)) continue; const q = (X(i) - x) ** 2 + (D(i) - d) ** 2; if (q < m) { m = q; b = i; } } return b; };

  // A part is a list of vertices: a mesh node (or -1 for a fixed point), an offset from it, a normal, a layer.
  const part = () => ({ node: [], off: [], nor: [], lay: [] });
  const vert = (P, i, dx, dy, z, nx, ny, nz, lay) => { P.node.push(i); P.off.push(dx, dy, z); P.nor.push(nx, ny, nz); P.lay.push(lay || 0); };
  const quad = (P, a, b, c2, d, n, lay) => { for (const v of [a, b, c2, a, c2, d]) vert(P, v[0], v[1], v[2], v[3], n[0], n[1], n[2], lay); };
  function seal(P) {
    const n = P.n = P.node.length;
    P.pos = new Float32Array(3 * n); P.val = new Float32Array(n);
    const base = new Float32Array(n);
    for (let k = 0; k < n; k++) base[k] = P.node[k] < 0 ? P.off[3 * k] + CX : X(P.node[k]) + P.off[3 * k];
    const fixed = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
    P.bNor = fixed(new Float32Array(P.nor)); P.bLay = fixed(new Float32Array(P.lay)); P.bBase = fixed(base);
    P.bPos = gl.createBuffer(); P.bVal = gl.createBuffer();
    return P;
  }
  // The ground standing at a stage: its face, its skin (ground surface, sides, the pit) and its element edges.
  function solid(keep) {
    const F = part(), S = part(), L = part(), edges = new Map();
    for (let e = 0; e < E; e++) {
      if (!keep(e)) continue;
      const a = T[3 * e], b = T[3 * e + 1], c3 = T[3 * e + 2], lay = G.layer[e];
      for (const n of [a, b, c3]) vert(F, n, 0, 0, HZ, 0, 0, 1, lay);
      for (const [p, q, r] of [[a, b, c3], [b, c3, a], [c3, a, b]]) {
        const key = p < q ? p * N + q : q * N + p, k = edges.get(key);
        if (k) k.count++; else edges.set(key, { p, q, r, lay, count: 1 });
      }
    }
    for (const { p, q, r, lay, count } of edges.values()) {
      vert(L, p, 0, 0, HZ + .03, 0, 0, 1); vert(L, q, 0, 0, HZ + .03, 0, 0, 1);
      if (count !== 1) continue;
      const ex = X(q) - X(p), ey = -(D(q) - D(p)), len = Math.hypot(ex, ey) || 1;
      let nx = ey / len, ny = -ex / len;
      if (nx * (X(r) - X(p)) + ny * -(D(r) - D(p)) > 0) { nx = -nx; ny = -ny; }
      quad(S, [p, 0, 0, HZ], [q, 0, 0, HZ], [q, 0, 0, -HZ], [p, 0, 0, -HZ], [nx, ny, 0], lay);
    }
    return { F: seal(F), S: seal(S), L: seal(L) };
  }
  const before = solid(e => true), after = solid(e => G.stands[e] === 7), spoil = solid(e => G.stands[e] !== 7);
  const stands = new Uint8Array(N); for (let e = 0; e < E; e++) if (G.stands[e] === 7) for (let k = 0; k < 3; k++) stands[T[3 * e + k]] = 1;

  // The walls: a line of mesh nodes each, drawn 0.9 m thick so that it can be seen.
  const walls = part();
  for (const w of G.walls) {
    const t = .45, f = HZ + .05, ids = w.nodes;
    for (let k = 0; k + 1 < ids.length; k++) {
      const a = ids[k], b = ids[k + 1], ya = k === 0 ? .6 : 0;
      quad(walls, [a, -t, ya, f], [a, t, ya, f], [b, t, 0, f], [b, -t, 0, f], [0, 0, 1]);
      quad(walls, [a, -t, ya, f], [b, -t, 0, f], [b, -t, 0, -HZ], [a, -t, ya, -HZ], [-1, 0, 0]);
      quad(walls, [a, t, ya, f], [b, t, 0, f], [b, t, 0, -HZ], [a, t, ya, -HZ], [1, 0, 0]);
    }
    quad(walls, [ids[0], -t, .6, f], [ids[0], t, .6, f], [ids[0], t, .6, -HZ], [ids[0], -t, .6, -HZ], [0, 1, 0]);
  }
  seal(walls);
  // The anchor, on the face.
  const anchor = part();
  {
    const [x1, d1, x2, d2] = G.anchor, a = nearest(x1, d1), b = nearest(x2, d2), l = Math.hypot(x2 - x1, d2 - d1), px = (d2 - d1) / l * .22, py = (x2 - x1) / l * .22, f = HZ + .07;
    quad(anchor, [a, px, py, f], [a, -px, -py, f], [b, -px, -py, f], [b, px, py, f], [0, 0, 1]);
    seal(anchor);
  }
  // The surcharge: arrows standing on the ground surface.
  const arrows = part();
  {
    const top = i => D(i) < 1e-6, [x1, x2] = G.load;
    for (let z = -6; z <= 6; z += 3) {
      for (let x = x1 + .5; x < x2; x += 1) {
        const n = nearest(x, 0, top), dx = x - X(n);
        for (const [p, q] of [[[dx, 2.6], [dx, .15]], [[dx - .25, .7], [dx, .15]], [[dx + .25, .7], [dx, .15]]]) { vert(arrows, n, p[0], p[1], z, 0, 1, 0); vert(arrows, n, q[0], q[1], z, 0, 1, 0); }
      }
      const a = nearest(x1, 0, top), b = nearest(x2, 0, top);
      vert(arrows, a, x1 - X(a), 2.6, z, 0, 1, 0); vert(arrows, b, x2 - X(b), 2.6, z, 0, 1, 0);
    }
    seal(arrows);
  }
  // The water level entered in the model, outside the walls.
  const water = part();
  {
    const y = CY - G.water, f = HZ + .04, l = G.walls[0].x - CX, r = G.walls[1].x - CX;
    for (const [a, b] of [[[-CX, y, f], [l - .5, y, f]], [[r + .5, y, f], [CX, y, f]], [[-CX - .02, y, f], [-CX - .02, y, -HZ]], [[CX + .02, y, f], [CX + .02, y, -HZ]]]) { vert(water, -1, a[0], a[1], a[2], 0, 0, 1); vert(water, -1, b[0], b[1], b[2], 0, 0, 1); }
    seal(water);
  }

  // The floor the block stands on: a 5 m grid.
  const floor = part();
  for (let k = -40; k <= 40; k += 5) { const y = -CY - .6; vert(floor, -1, k, y, -40, 0, 1, 0); vert(floor, -1, k, y, 40, 0, 1, 0); vert(floor, -1, -40, y, k, 0, 1, 0); vert(floor, -1, 40, y, k, 0, 1, 0); }
  seal(floor);

  // Where every vertex of a part is at stage position p (0 = before construction, 1..3 = the end of a stage).
  function place(P, p) {
    const s = Math.min(U.length - 2, Math.floor(p)), f = p - s, a = U[s], b = U[s + 1], k = EX / 1000, pos = P.pos, val = P.val;
    for (let v = 0; v < P.n; v++) {
      const i = P.node[v], o = 3 * v;
      if (i < 0) { pos[o] = P.off[o]; pos[o + 1] = P.off[o + 1]; pos[o + 2] = P.off[o + 2]; val[v] = 0; continue; }
      const ux = a[2 * i] + f * (b[2 * i] - a[2 * i]), ud = a[2 * i + 1] + f * (b[2 * i + 1] - a[2 * i + 1]);
      pos[o] = X(i) - CX + P.off[o] + ux * k; pos[o + 1] = CY - D(i) + P.off[o + 1] - ud * k; pos[o + 2] = P.off[o + 2];
      val[v] = Math.min(1, Math.hypot(ux, ud) / SCALE);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, P.bPos); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, P.bVal); gl.bufferData(gl.ARRAY_BUFFER, val, gl.DYNAMIC_DRAW);
  }

  // ------------------------------------------------------------------ drawing
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, `
    attribute vec3 aPos, aNor; attribute float aVal, aLay, aBase;
    uniform mat4 uM; uniform vec3 uShift;
    varying vec3 vNor; varying float vVal, vLay, vBase;
    void main(){ vNor = aNor; vVal = aVal; vLay = aLay; vBase = aBase; gl_Position = uM * vec4(aPos + uShift, 1.0); }`));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying vec3 vNor; varying float vVal, vLay, vBase;
    uniform vec3 uLight, uColor; uniform float uMode, uBlend, uAlpha, uReveal;
    vec3 ramp(float t){ t = clamp(t, 0., 1.);
      vec3 a = vec3(.15,.25,.52), b = vec3(.16,.45,.72), c = vec3(.13,.68,.63), d = vec3(.52,.84,.36), e = vec3(1.,.89,.29);
      return t < .25 ? mix(a, b, t*4.) : t < .5 ? mix(b, c, (t-.25)*4.) : t < .75 ? mix(c, d, (t-.5)*4.) : mix(d, e, (t-.75)*4.); }
    vec3 layer(float k){ return k < .5 ? vec3(.78,.60,.28) : k < 1.5 ? vec3(.65,.37,.21) : k < 2.5 ? vec3(.28,.65,.53) : k < 3.5 ? vec3(.77,.67,.24) : vec3(.31,.50,.75); }
    void main(){
      if (vBase > uReveal) discard;
      float sh = .56 + .44 * abs(dot(normalize(vNor), uLight));
      vec3 col = uMode < .5 ? mix(layer(vLay), ramp(vVal), uBlend) * sh : uMode < 1.5 ? uColor * sh : uColor;
      gl_FragColor = vec4(col, uAlpha); }`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { box.classList.add('nogl'); return; }
  gl.useProgram(prog);
  const A = {}, Un = {};
  for (const n of ['aPos', 'aNor', 'aVal', 'aLay', 'aBase']) { A[n] = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(A[n]); }
  for (const n of ['uM', 'uShift', 'uLight', 'uColor', 'uMode', 'uBlend', 'uAlpha', 'uReveal']) Un[n] = gl.getUniformLocation(prog, n);
  function draw(P, kind, o) {
    if (!P.n) return;
    const bind = (buf, loc, size) => { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); };
    bind(P.bPos, A.aPos, 3); bind(P.bNor, A.aNor, 3); bind(P.bVal, A.aVal, 1); bind(P.bLay, A.aLay, 1); bind(P.bBase, A.aBase, 1);
    gl.uniform1f(Un.uMode, o.mode); gl.uniform1f(Un.uBlend, o.blend || 0); gl.uniform1f(Un.uAlpha, o.alpha == null ? 1 : o.alpha);
    gl.uniform1f(Un.uReveal, o.reveal == null ? 1e9 : o.reveal); gl.uniform3fv(Un.uColor, o.color || [1, 1, 1]); gl.uniform3fv(Un.uShift, o.shift || [0, 0, 0]);
    gl.drawArrays(kind, 0, P.n);
  }
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };
  let M = null, yaw = -.5, pitch = .5, t = 0, playing = !still, held = null, seen = true, last = 0, hover = null, pointer = null, shown = '';

  // ------------------------------------------------------------- the sequence
  const clamp = v => Math.min(1, Math.max(0, v)), ease = v => v * v * (3 - 2 * v), ramp = (a, b) => ease(clamp((t - a) / (b - a)));
  const HOLD = { ground: 2.1, mesh: 4.1, 1: 6.3, 2: 10.3, 3: 17.3 }, END = 18.6;
  function frame() {
    const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
    gl.viewport(0, 0, c.width, c.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const sway = still ? 0 : .26 * Math.sin(performance.now() / 1000 * .32), ya = yaw + sway, cy = Math.cos(ya), sy = Math.sin(ya), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const fov = 30 * Math.PI / 180, f = 1 / Math.tan(fov / 2), asp = w / h, R = 19.5, dist = R * f * Math.max(1, 1.35 / asp), near = 4, far = 400;
    const P = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
    const V = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -.4, -dist, 1]);
    const Rx = new Float32Array([1, 0, 0, 0, 0, cp, sp, 0, 0, -sp, cp, 0, 0, 0, 0, 1]), Ry = new Float32Array([cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1]);
    const Rm = mul(Rx, Ry); M = mul(P, mul(V, Rm));
    gl.uniformMatrix4fv(Un.uM, false, M);
    const lv = [.32, .74, .59]; gl.uniform3fv(Un.uLight, [Rm[0] * lv[0] + Rm[1] * lv[1] + Rm[2] * lv[2], Rm[4] * lv[0] + Rm[5] * lv[1] + Rm[6] * lv[2], Rm[8] * lv[0] + Rm[9] * lv[1] + Rm[10] * lv[2]]);

    // Where the sequence stands.
    const p = ramp(4.4, 6.0) + ramp(6.8, 9.4) + ramp(11.2, 13.4);                    // stage position, 0 to 3
    const fill = -1 + (G.width + 2) * ramp(.1, 1.7), mesh = -1 + (G.width + 2) * ramp(2.2, 3.8), blend = ramp(6.6, 8.6);
    const wallIn = ramp(4.3, 5.7), lift = ramp(6.4, 8.8), load = ramp(10.4, 11.5), out = 1 - ramp(END - .9, END);
    c.style.opacity = out;
    const body = t < 6.4 ? before : after;

    draw(floor, gl.LINES, (place(floor, 0), { mode: 2, color: [.45, .58, .82], alpha: .22 }));
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
    place(body.F, p); place(body.S, p);
    draw(body.F, gl.TRIANGLES, { mode: 0, blend, reveal: fill }); draw(body.S, gl.TRIANGLES, { mode: 0, blend, reveal: fill });
    if (wallIn > 0) { place(walls, p); draw(walls, gl.TRIANGLES, { mode: 1, color: [.86, .89, .94], shift: [0, (1 - wallIn) * 19, 0] }); }
    if (wallIn > .6) { place(anchor, p); draw(anchor, gl.TRIANGLES, { mode: 1, color: [1, .80, .32], alpha: clamp((wallIn - .6) / .4) }); }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    if (mesh > -1) { place(body.L, p); draw(body.L, gl.LINES, { mode: 2, color: [.86, .93, 1], alpha: .2, reveal: mesh }); }
    draw(water, gl.LINES, (place(water, 0), { mode: 2, color: [.45, .80, 1], alpha: .9 * ramp(.9, 1.8) }));
    if (load > 0) { place(arrows, p); draw(arrows, gl.LINES, { mode: 2, color: [1, .45, .33], alpha: load, shift: [0, (1 - load) * 7, 0] }); }
    if (t >= 6.4 && lift < 1) {                                                        // the excavated ground leaves the pit
      const o = { mode: 0, blend: 0, alpha: 1 - ease(clamp((lift - .35) / .65)), shift: [0, lift * 15, 0] };
      place(spoil.F, 1); place(spoil.S, 1); place(spoil.L, 1);
      draw(spoil.F, gl.TRIANGLES, o); draw(spoil.S, gl.TRIANGLES, o); draw(spoil.L, gl.LINES, { mode: 2, color: [.86, .93, 1], alpha: .2 * o.alpha, shift: o.shift });
    }
    words(p);
    probe(p, w, h);
  }

  // -------------------------------------------------------------------- words
  const title = $('gTitle'), sub = $('gSub'), num = $('gNum'), tip = $('gProbe'), dot = $('gDot');
  function words(p) {
    const s = Math.round(p), solved = Math.abs(p - s) < 1e-4;
    let a, b, n = '', on;
    if (t < 2.2) { a = 'The ground'; b = `${G.layers.length} layers, ${G.width} m wide and ${G.depth} m deep. Water ${G.water} m down.`; on = 'ground'; }
    else if (t < 4.3) { a = 'The mesh'; b = `${E.toLocaleString('en-GB')} elements.`; on = 'mesh'; }
    else {
      const k = Math.max(1, Math.ceil(p - 1e-4)); a = `Stage ${k} of ${G.stages.length}`; b = G.stages[k - 1]; on = String(k);
      n = solved && s === k ? `Largest movement <b>${G.peak[k - 1]} mm</b> · largest surface settlement <b>${G.settlement[k - 1]} mm</b>` : 'Animation between solved stages';
    }
    const key = a + b + n + on + playing;
    if (key === shown) return; shown = key;
    title.textContent = a; sub.textContent = b; num.innerHTML = n;
    for (const el of box.querySelectorAll('[data-go]')) el.setAttribute('aria-pressed', String(el.dataset.go === on));
    $('gPlay').textContent = playing ? 'Pause' : 'Play'; $('gPlay').setAttribute('aria-pressed', String(playing));
  }
  // The node under the pointer, and what the application found there at the last stage solved.
  function probe(p, w, h) {
    if (!pointer || !M) { tip.textContent = ''; dot.style.display = 'none'; return; }
    const s = Math.min(G.stages.length, Math.floor(p + 1e-4)), dug = t >= 6.4, a = U[s], k = EX / 1000;
    let best = -1, m = 22 * 22, bx = 0, by = 0;
    for (let i = 0; i < N; i++) {
      if (dug && !stands[i]) continue;
      const x = X(i) - CX + a[2 * i] * k, y = CY - D(i) - a[2 * i + 1] * k, z = HZ;
      const cw = M[3] * x + M[7] * y + M[11] * z + M[15], px = (M[0] * x + M[4] * y + M[8] * z + M[12]) / cw, py = (M[1] * x + M[5] * y + M[9] * z + M[13]) / cw;
      const sx = (px * .5 + .5) * w, sy = (1 - (py * .5 + .5)) * h, q = (sx - pointer[0]) ** 2 + (sy - pointer[1]) ** 2;
      if (q < m) { m = q; best = i; bx = sx; by = sy; }
    }
    if (best < 0 || Math.abs(p - Math.round(p)) > 1e-4) { tip.textContent = ''; dot.style.display = 'none'; return; }
    const ux = a[2 * best], ud = a[2 * best + 1], lay = (G.layers.find(l => D(best) <= l[2] + 1e-9) || G.layers[G.layers.length - 1])[0];
    const where = `x ${X(best).toFixed(1)} m · depth ${D(best).toFixed(1)} m · ${lay}`;
    tip.textContent = s < 1 ? `${where} · before construction` : `${where} · moves ${Math.hypot(ux, ud).toFixed(1)} mm (${Math.abs(ux).toFixed(1)} ${ux >= 0 ? 'right' : 'left'}, ${Math.abs(ud).toFixed(1)} ${ud >= 0 ? 'down' : 'up'}) at the end of stage ${s}`;
    dot.style.display = 'block'; dot.style.left = bx + 'px'; dot.style.top = by + 'px';
  }

  // ------------------------------------------------------------------ control
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    if (!seen || document.hidden) return;
    if (playing && !held) { t += dt; if (t >= END) t = 0; }
    frame();
  }
  for (const el of box.querySelectorAll('[data-go]')) el.addEventListener('click', () => { t = HOLD[el.dataset.go]; playing = false; shown = ''; });
  $('gPlay').addEventListener('click', () => { playing = !playing; if (playing && t >= HOLD[3]) t = 0; shown = ''; });
  const at = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c.addEventListener('pointerdown', e => { held = [e.clientX, e.clientY, yaw, pitch]; c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => {
    pointer = e.pointerType === 'touch' && !held ? null : at(e);
    if (held) { yaw = Math.min(1.15, Math.max(-1.15, held[2] + (e.clientX - held[0]) * .006)); pitch = Math.min(1.1, Math.max(.08, held[3] + (e.clientY - held[1]) * .004)); }
  });
  const drop = () => { held = null; };
  c.addEventListener('pointerup', drop); c.addEventListener('pointercancel', drop);
  c.addEventListener('pointerleave', () => { if (!held) pointer = null; });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { seen = es[0].isIntersecting; }).observe(box);
  if (still) t = HOLD[3];
  box.classList.add('live');
  requestAnimationFrame(tick);
})();
