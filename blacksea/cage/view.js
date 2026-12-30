/* Lifts the bars of four built-in samples off the sheets the program draws.
   cage/model.js holds every bar, its mark and its schedule row, exported from
   the program; cage/sheet-*.png are the program's own drawings. What this page
   adds is the picture: colour, light, motion, simplified bends and the concrete.
   No library: plain WebGL 2. */
(function () {
  const C = window.CAGES, box = document.getElementById('cage');
  if (!C || !box) return;
  const cv = box.querySelector('canvas'), gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) { box.classList.add('nogl'); return; }
  const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ORDER = ['column', 'round', 'beam', 'wall'];
  // Where each sheet stands against its element (mm), and where the camera looks for each mark.
  const SET = {
    column: { name: 'Rectangular column', src: 'cage/sheet-column.png', sheet: [-1200, -1000, 4200, 10000], view: [-1200, -900, 4200, 4300], axis: 1, near: 2050, yaw: -.62, pitch: .2, wide: 5000, rise: [1.6, 7.3], end: [.5, .10], look: { 1: 1500, 2: 1150, 3: 950, 4: 4500, 5: 8000, 6: 7300 } },
    round: { name: 'Round column', src: 'cage/sheet-round.png', sheet: [-1300, -1000, 4300, 8000], view: [-1300, -800, 4300, 3500], axis: 1, near: 2300, yaw: -.5, pitch: .24, wide: 4600, rise: [1.5, 5.9], end: [.5, .10], look: { 1: 1300, 2: 3300, 3: 6100 } },
    beam: { name: 'Beam over two spans', src: 'cage/sheet-beam.png', sheet: [-1100, -4700, 20300, 1500], view: [-1100, -3900, 9000, 1500], axis: 0, near: 1500, yaw: -.9, pitch: .32, wide: 2300, rise: [1.4, 11.6], end: [-.72, .3], seq: [1, 7, 6, 5, 4, 3, 2], look: { 1: 1500, 2: 11400, 3: 8300, 4: 7900, 5: 3000, 6: 1600, 7: 1100 } },
    wall: { name: 'Wall', src: 'cage/sheet-wall.png', sheet: [-2100, -850, 4350, 8400], view: [-2100, -1100, 4350, 8400], axis: 1, near: 2500, yaw: -.6, pitch: .2, wide: 7800, end: [.55, .10], seq: [4, 3, 1, 2], look: { 1: 2300, 2: 3200, 3: 1700, 4: 1000 } }
  };
  const FOV = 30 * Math.PI / 180, TAN = Math.tan(FOV / 2);

  // ------------------------------------------------------------------ shaders
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;\n' + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    ['aC', 'aN', 'aR', 'aI', 'aS'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  // A bar: aC its centre line, aN the direction out of it, aR its radius, aI = mark, order, sheet shift; aS = length along it, angle round it.
  const bars = program(`
    in vec3 aC, aN; in float aR; in vec3 aI; in vec2 aS;
    uniform mat4 uM; uniform vec3 uEye; uniform float uLift, uPx, uFat, uMark;
    out vec3 vN, vP; out vec2 vS; out float vMark, vOn, vR;
    void main(){
      float m = clamp(uLift * 1.9 - aI.y * .9, 0., 1.); m = m * m * (3. - 2. * m);
      vec3 c = mix(vec3(aC.x + aI.z, aC.y, 0.), aC, m);
      float hop = sin(3.14159 * m); c.z += hop * .12;
      float w = distance(c, uEye), r = max(aR, uPx * w * .62) * uFat;
      vP = c + aN * r; vN = aN; vS = aS; vMark = aI.x; vR = aR; vOn = uMark < 0. ? 0. : 1. - min(1., abs(aI.x - uMark));
      gl_Position = uM * vec4(vP, 1.); }`, `
    in vec3 vN, vP; in vec2 vS; in float vMark, vOn, vR; out vec4 o;
    uniform vec3 uEye, uKey, uFocus; uniform float uPick, uInk, uGlow, uFar; uniform vec3 uTone[12];
    void main(){
      vec3 n = normalize(vN), v = normalize(uEye - vP), base = uTone[int(vMark + .5)];
      if (uGlow > 0.) { float e = pow(max(dot(n, v), 0.), 2.); if (vOn < .5) discard; o = vec4((base * .8 + vec3(.16, .13, .06)) * e * uGlow, 0.); return; }
      // The ribs of the bar, drawn only where they are wide enough to be seen.
      float k = vS.x / (vR * 1.35), wide = fwidth(k), rib = smoothstep(.25, .45, abs(fract(k + vS.y) - .5)) * (1. - smoothstep(.25, .6, wide));
      float key = max(dot(n, uKey), 0.), sky = .5 + .5 * n.y, rim = pow(1. - max(dot(n, v), 0.), 3.);
      float spec = pow(max(dot(n, normalize(uKey + v)), 0.), 38.);
      vec3 c = base * (.20 + .26 * sky + .74 * key) * (1. - .30 * rib) + vec3(1., .96, .88) * spec * (.55 - .2 * rib) + vec3(.35, .55, 1.) * rim * .38;
      float dim = uPick * (1. - vOn); c = mix(c, c * .40 + vec3(.01, .03, .07), dim);
      c += uPick * vOn * (base * .42 + rim * .2);
      float fog = smoothstep(uFar, uFar * 3.4, distance(vP, uFocus)); c = mix(c, vec3(.045, .085, .17), fog * .86);
      o = vec4(c * uInk, uInk); }`);
  const flat = program(`
    in vec3 aC, aN; uniform mat4 uM; uniform float uBack; out vec2 vT; out vec3 vP, vN;
    void main(){ vP = aC + vec3(0., 0., uBack); vN = aN; vT = aN.xy; gl_Position = uM * vec4(vP, 1.); }`, `
    in vec2 vT; in vec3 vP, vN; out vec4 o; uniform sampler2D uTex; uniform float uMode, uA, uCut, uAxis, uSpan, uBase; uniform vec3 uEye, uKey;
    float hash(vec3 p){ return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.55); }
    void main(){
      if (uMode < .5) {                                      // the sheet
        float a = texture(uTex, vT, -.6).r, s = uCut * 1.12 - vT.x * .5 - (1. - vT.y) * .5; if (s < 0.) discard;
        float edge = exp(-s * 34.); vec3 c = mix(vec3(.74, .86, 1.), vec3(1., .82, .42), edge);
        float t = min(1., a * 1.25) * uA; o = vec4(c * t, t); return; }
      float at = ((uAxis < .5 ? vP.x : vP.y) - uBase) / uSpan; if (at > uCut) discard;   // concrete
      vec3 n = normalize(vN), v = normalize(uEye - vP); float f = pow(1. - abs(dot(n, v)), 2.), lit = .62 + .38 * abs(dot(n, uKey));
      float grain = .93 + .07 * hash(vP * 90.) + .05 * hash(vP * 22.), wet = exp(-(uCut - at) * uSpan * 7.) * step(uCut, .999);
      vec3 c = vec3(.72, .76, .82) * lit * grain; float t = uA * (.42 + .42 * f) + wet * .35 * uA; c = mix(c, vec3(1., .82, .46), wet * .75);
      o = vec4(c * t, t); }`);
  if (!bars || !flat) { box.classList.add('nogl'); return; }

  // ----------------------------------------------------------------- geometry
  const vao = (attrs, idx) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    attrs.forEach(([data, size], i) => { if (!data) return; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0); });
    if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); }
    gl.bindVertexArray(null); return v;
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const SIDES = 8;
  // A tube round a path, its rings turned as little as possible from one to the next; its ends closed.
  function tube(path) {
    const P = path.map(p => p.map(v => v / 1000)), n = P.length, T = P.map((p, i) => unit(sub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)])));
    let u = unit(cross(T[0], Math.abs(T[0][1]) < .9 ? [0, 1, 0] : [1, 0, 0])), len = 0; const rings = [], add = (i, flat) => {
      const w = cross(T[i], u); for (let k = 0; k <= SIDES; k++) { const a = 2 * Math.PI * k / SIDES, c = Math.cos(a), s = Math.sin(a); rings.push({ c: P[i], n: [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s], l: len, a: k / SIDES }); } };
    for (let i = 0; i < n; i++) { if (i) len += Math.hypot(...sub(P[i], P[i - 1])); u = unit(sub(u, T[i].map(v => v * dot(u, T[i])))); add(i); }
    return { rings, n, P };
  }
  function build(key) {
    const m = C[key], s = SET[key], tubes = m.shapes.map(tube), dia = {}; m.marks.forEach(k => { dia[k[0]] = k[3] / 2000; });
    let nv = 0, ni = 0; for (const b of m.bars) { const t = tubes[b[1]]; nv += t.rings.length; ni += (t.n - 1) * SIDES * 6 + 2 * (SIDES - 2) * 3; }
    const c = new Float32Array(3 * nv), n = new Float32Array(3 * nv), r = new Float32Array(nv), info = new Float32Array(3 * nv), st = new Float32Array(2 * nv), ix = new Uint32Array(ni); let v = 0, i = 0;
    const pick = [];
    m.bars.forEach((b, id) => {
      const [mark, sh, x, y, z, order, fx] = b, t = tubes[sh], v0 = v;
      for (const q of t.rings) { c[3 * v] = q.c[0] + x / 1000; c[3 * v + 1] = q.c[1] + y / 1000; c[3 * v + 2] = q.c[2] + z / 1000; n.set(q.n, 3 * v); r[v] = dia[mark]; info[3 * v] = mark; info[3 * v + 1] = order; info[3 * v + 2] = fx / 1000; st[2 * v] = q.l; st[2 * v + 1] = q.a; v++; }
      for (let a = 0; a + 1 < t.n; a++) for (let k = 0; k < SIDES; k++) { const p = v0 + a * (SIDES + 1) + k, q = p + SIDES + 1; ix[i++] = p; ix[i++] = q; ix[i++] = p + 1; ix[i++] = p + 1; ix[i++] = q; ix[i++] = q + 1; }
      for (const e of [v0, v0 + (t.n - 1) * (SIDES + 1)]) for (let k = 1; k + 1 < SIDES; k++) { ix[i++] = e; ix[i++] = e + k; ix[i++] = e + k + 1; }
      pick.push({ mark, id, pts: t.P.map(p => [p[0] + x / 1000, p[1] + y / 1000, p[2] + z / 1000]) });
    });
    const quad = (o, a, b, c4, d, nn) => { for (const p of [a, b, c4, a, c4, d]) { o.c.push(...p); o.n.push(...nn); } };
    const solid = list => { const o = { c: [], n: [] }, e = { c: [], n: [] }, line = (a, b) => { e.c.push(...a, ...b); e.n.push(0, 1, 0, 0, 1, 0); };
      for (const q of list) {
        if (q[0] === 'c') { const [, cx, y0, cz, R, y1] = q.map((w, k) => k ? w / 1000 : w), N = 56;
          for (let k = 0; k < N; k++) { const a = 2 * Math.PI * k / N, b = 2 * Math.PI * (k + 1) / N, A = [cx + R * Math.cos(a), cz + R * Math.sin(a)], B = [cx + R * Math.cos(b), cz + R * Math.sin(b)];
            for (const [p, y, ang] of [[A, y0, a], [B, y0, b], [B, y1, b], [A, y0, a], [B, y1, b], [A, y1, a]]) { o.c.push(p[0], y, p[1]); o.n.push(Math.cos(ang), 0, Math.sin(ang)); }
            line([A[0], y0, A[1]], [B[0], y0, B[1]]); line([A[0], y1, A[1]], [B[0], y1, B[1]]); }
        } else { const [, x0, y0, z0, x1, y1, z1] = q.map((w, k) => k ? w / 1000 : w), p = (a, b, d) => [a ? x1 : x0, b ? y1 : y0, d ? z1 : z0];
          quad(o, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), [0, 0, 1]); quad(o, p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0), [0, 0, -1]); quad(o, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), [-1, 0, 0]);
          quad(o, p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), [1, 0, 0]); quad(o, p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), [0, 1, 0]); quad(o, p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), [0, -1, 0]);
          for (const [a, b] of [[[0, 0, 0], [1, 0, 0]], [[0, 1, 0], [1, 1, 0]], [[0, 0, 1], [1, 0, 1]], [[0, 1, 1], [1, 1, 1]], [[0, 0, 0], [0, 1, 0]], [[1, 0, 0], [1, 1, 0]], [[0, 0, 1], [0, 1, 1]], [[1, 0, 1], [1, 1, 1]], [[0, 0, 0], [0, 0, 1]], [[1, 0, 0], [1, 0, 1]], [[0, 1, 0], [0, 1, 1]], [[1, 1, 0], [1, 1, 1]]]) line(p(...a), p(...b)); } }
      return { v: vao([[new Float32Array(o.c), 3], [new Float32Array(o.n), 3]]), n: o.c.length / 3, ev: vao([[new Float32Array(e.c), 3], [new Float32Array(e.n), 3]]), en: e.c.length / 3 }; };
    const [sx, sy, ex, ey] = s.sheet.map(w => w / 1000), tex = gl.createTexture(), out = { key, m, s, pick, ni, ready: false,
      v: vao([[c, 3], [n, 3], [r, 1], [info, 3], [st, 2]], ix), conc: solid(m.concrete.concat(m.slabs)),
      sheet: vao([[new Float32Array([sx, sy, 0, ex, sy, 0, ex, ey, 0, sx, sy, 0, ex, ey, 0, sx, ey, 0]), 3], [new Float32Array([0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0]), 3]]), tex };
    const tone = new Float32Array(36); m.marks.forEach(k => { const thin = /^(Ties|Diamond|Spiral|Stirrup|Pins|U-bars)/.test(k[1]); tone.set(/^Diamond|^Pins/.test(k[1]) ? [.42, .78, .74] : /^U-bars/.test(k[1]) ? [.90, .50, .36] : thin || /^Horizontal/.test(k[1]) ? [.47, .66, .95] : [.86, .66, .36], 3 * k[0]); }); out.tone = tone;
    const img = new Image(); img.onload = () => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); out.ready = true; }; img.src = s.src;
    return out;
  }
  const made = {}, get = k => made[k] || (made[k] = build(k));

  // ------------------------------------------------------------- the sequence
  const DRAW = 3.0, LIFT = 2.8, EACH = 2.1, POUR = 5.2, OUT = .5;
  let E = get('column'), t = 0, playing = !still, last = 0, seen = true, M = null, eye = [0, 0, 5], W = 1, H = 1;
  let yawBy = 0, pitchBy = 0, held = null, hover = null, chosen = null, shown = '', cam = null, dark = 0, next = null;
  const now = { lift: 0, pour: 0, draw: 0, sheet: 1, pick: 0 };
  const end = e => DRAW + LIFT + EACH * e.m.marks.length + POUR, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = v => v * v * (3 - 2 * v);
  const step = () => t < DRAW ? 'sheet' : t < DRAW + LIFT + EACH * E.m.marks.length ? 'bars' : 'concrete';
  const auto = () => { const k = Math.floor((t - DRAW - LIFT) / EACH); return k >= 0 && k < E.m.marks.length ? E.s.seq ? E.s.seq[k] : E.m.marks[k][0] : null; };
  const active = () => hover ?? chosen ?? (playing ? auto() : null);
  function aim(mk) {                                                  // where the camera wants to be
    const s = E.s, asp = W / H, st = step(), fit = (h, w) => Math.max(h, w / asp) / 2 / TAN / 1000, size = E.m.size, base = E.m.base;
    if (st === 'sheet') { const [a, b, c, d] = s.view; return { x: (a + c) / 2000, y: (b + d) / 2000, z: 0, yaw: 0, pitch: 0, d: fit((d - b) * 1.02, (c - a) * 1.03) }; }
    const mid = [size[0] / 2000, (base[1] + size[1] / 2) / 1000];
    if (st === 'concrete') { const up = ease(now.pour); const go = s.rise ? s.rise[0] + (s.rise[1] - s.rise[0]) * up : null; return { x: s.axis ? mid[0] : go, y: s.axis && go != null ? go : mid[1], z: 0, yaw: s.end[0], pitch: s.end[1], d: fit(s.wide, 3000) }; }
    const at = (s.look[mk ?? auto() ?? (s.seq ? s.seq[0] : 1)] ?? 0) / 1000;
    return s.axis ? { x: mid[0], y: at, z: 0, yaw: s.yaw, pitch: s.pitch, d: fit(s.near, s.near * .62) } : { x: at, y: mid[1], z: 0, yaw: s.yaw, pitch: s.pitch, d: fit(s.near, s.near * 1.25) };
  }
  const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let q = 0; for (let k = 0; k < 4; k++) q += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = q; } return o; };
  const project = p => { const w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return [(M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / w * W / 2 + W / 2, H / 2 - (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / w * H / 2, w]; };

  function frame(dt, time) {
    const d = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; if (!W || !H) return;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const st = step(), mk = active(), go = (k, to, rate) => { now[k] += clamp(to - now[k], -rate * dt, rate * dt); };
    if (E.ready) go('draw', 1, still ? 99 : .62);
    go('lift', st === 'sheet' ? 0 : 1, still ? 99 : .42); go('pour', st === 'concrete' ? 1 : 0, still ? 99 : st === 'concrete' ? .34 : 1.4); go('sheet', st === 'sheet' ? 1 : st === 'bars' ? .30 : 0, 1.1); go('pick', mk == null || st === 'sheet' ? 0 : 1, 4);
    const want = aim(chosen), sway = still || st === 'sheet' ? 0 : .10 * Math.sin(time * .00045), f = cam ? 1 - Math.exp(-dt * (still ? 99 : held ? 9 : 1.55)) : 1;
    want.yaw += yawBy + sway; want.pitch = clamp(want.pitch + pitchBy, -.35, 1.25);
    if (!cam) cam = want; else for (const k in want) cam[k] += (want[k] - cam[k]) * f;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), F = 1 / TAN, near = Math.max(.05, cam.d * .08), far = cam.d * 5 + 60;
    eye = [cam.x + cam.d * sy * cp, cam.y + cam.d * sp, cam.z + cam.d * cy * cp];
    const R = [cy, 0, -sy], U = [-sy * sp, cp, -cy * sp], B = [sy * cp, sp, cy * cp];
    const V = new Float32Array([R[0], U[0], B[0], 0, R[1], U[1], B[1], 0, R[2], U[2], B[2], 0, -dot(R, eye), -dot(U, eye), -dot(B, eye), 1]);
    M = mul(new Float32Array([F * H / W, 0, 0, 0, 0, F, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]), V);
    const key = unit([R[0] * -.45 + U[0] * .62 + B[0] * .64, R[1] * -.45 + U[1] * .62 + B[1] * .64, R[2] * -.45 + U[2] * .62 + B[2] * .64]);

    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(flat.p); gl.uniformMatrix4fv(flat.u.uM, false, M); gl.uniform3fv(flat.u.uEye, eye); gl.uniform3fv(flat.u.uKey, key); gl.depthMask(false);
    const lift = ease(now.lift);
    if (E.ready) { gl.uniform1f(flat.u.uMode, 0); gl.uniform1f(flat.u.uA, now.sheet); gl.uniform1f(flat.u.uCut, now.draw * 1.1); gl.uniform1f(flat.u.uBack, -lift * (E.m.size[2] / 2000 + .55)); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, E.tex); gl.uniform1i(flat.u.uTex, 0); gl.bindVertexArray(E.sheet); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    gl.uniform1f(flat.u.uBack, 0);
    gl.depthMask(true);
    if (now.lift > .001) {
      const ink = clamp(now.lift * 9, 0, 1);
      gl.useProgram(bars.p); gl.uniformMatrix4fv(bars.u.uM, false, M); gl.uniform3fv(bars.u.uEye, eye); gl.uniform3fv(bars.u.uKey, key); gl.uniform3f(bars.u.uFocus, cam.x, cam.y, cam.z);
      gl.uniform1f(bars.u.uLift, now.lift); gl.uniform1f(bars.u.uPx, 2 * TAN / H); gl.uniform1f(bars.u.uFat, 1); gl.uniform1f(bars.u.uMark, mk ?? -1); gl.uniform1f(bars.u.uPick, now.pick * (st === 'concrete' && hover == null ? 0 : 1)); gl.uniform1f(bars.u.uInk, ink); gl.uniform1f(bars.u.uGlow, 0); gl.uniform1f(bars.u.uFar, cam.d * .75); gl.uniform3fv(bars.u.uTone, E.tone);
      gl.bindVertexArray(E.v); gl.drawElements(gl.TRIANGLES, E.ni, gl.UNSIGNED_INT, 0);
      if (mk != null && now.pick > .01) { gl.depthMask(false); gl.uniform1f(bars.u.uFat, 2.7); gl.uniform1f(bars.u.uGlow, .30 * now.pick); gl.drawElements(gl.TRIANGLES, E.ni, gl.UNSIGNED_INT, 0); gl.depthMask(true); }
    }
    if (now.pour > .001) {
      gl.useProgram(flat.p); gl.depthMask(false); gl.enable(gl.CULL_FACE); gl.uniform1f(flat.u.uMode, 1); gl.uniform1f(flat.u.uA, .72 * Math.min(1, now.pour * 6)); gl.uniform1f(flat.u.uAxis, E.s.axis); gl.uniform1f(flat.u.uSpan, E.m.size[E.s.axis] / 1000); gl.uniform1f(flat.u.uBase, E.m.base[E.s.axis] / 1000); gl.uniform1f(flat.u.uCut, now.pour >= 1 ? 2 : ease(now.pour));
      gl.bindVertexArray(E.conc.v); for (const side of [gl.FRONT, gl.BACK]) { gl.cullFace(side); gl.drawArrays(gl.TRIANGLES, 0, E.conc.n); } gl.disable(gl.CULL_FACE);
      gl.depthMask(true);
    }
    gl.bindVertexArray(null);
    dark = clamp(dark + (next ? dt / .32 : -dt / .5), 0, 1); cv.style.opacity = tag.style.opacity = 1 - dark;
    if (next && dark >= 1) { E = next; next = null; cam = null; t = 0; yawBy = pitchBy = 0; hover = chosen = null; shown = ''; now.lift = now.pour = now.draw = now.pick = 0; now.sheet = 1; if (goal) { t = goal; goal = 0; } }
    words(st, mk); label(st, mk);
  }

  // -------------------------------------------------------------------- words
  const title = $('cTitle'), under = $('cSub'), read = $('cRead'), tag = $('cTag'), num = tag.querySelector('b'), wire = tag.querySelector('line'), hint = matchMedia('(hover: hover)').matches ? 'Point at a bar to read its row. Drag to turn.' : 'Tap a bar to read its row. Drag to turn.';
  const fmt = v => String(v).replace(/\B(?=(\d{3})+$)/g, '\u2009');
  function words(st, mk) {
    const k = E.key + st + mk + playing; if (k === shown) return; shown = k;
    title.textContent = `${E.s.name} ${E.key === 'beam' ? '' : E.m.mark}`.trim();
    under.textContent = { sheet: 'The sheet, as the program draws it', bars: 'The same bars, lifted off the sheet', concrete: 'The bars in the concrete' }[st];
    const r = mk != null && st !== 'sheet' ? E.m.marks.find(q => q[0] === mk) : null;
    read.innerHTML = r ? `<b>Mark ${r[0]} · ${r[1]}</b><span>${r[2]} × Ø${r[3]} ${r[5]} · L = ${fmt(r[4])} mm · ${r[6].toFixed(1)} kg</span>` : `<b>${E.m.n} bars, ${E.m.kg.toFixed(1)} kg of steel</b><span>${st === 'sheet' ? 'Counted and weighed from the drawing' : hint}</span>`;
    for (const b of box.querySelectorAll('[data-what]')) b.setAttribute('aria-pressed', String(b.dataset.what === E.key));
    for (const b of box.querySelectorAll('[data-step]')) b.setAttribute('aria-pressed', String(b.dataset.step === st));
    $('cPlay').textContent = playing ? 'Pause' : 'Play';
  }
  // The mark's circle, as on the sheet, with its line to one of the bars.
  let anchor = null, bubble = null;
  function label(st, mk) {
    if (mk == null || st === 'sheet' || now.lift < .97 || !M || next) { tag.style.visibility = 'hidden'; anchor = null; return; }
    if (!anchor || anchor.mark !== mk || anchor.key !== E.key) {
      let best = null, m = 1e9; for (const p of E.pick) if (p.mark === mk) for (const q of p.pts) { const s = project(q); if (s[2] < 0) continue; const e = Math.hypot(s[0] - W * .54, s[1] - H * .46) + s[2] * 14; if (e < m) { m = e; best = q; } }
      // A long bar has few points: take the place on it that is nearest to the middle of the picture.
      for (const p of E.pick) if (p.mark === mk) for (let i = 0; i + 1 < p.pts.length; i++) { const a = p.pts[i], b = p.pts[i + 1]; if (Math.hypot(...sub(a, b)) < .5) continue; for (let k = 0; k <= 24; k++) { const q = a.map((v, j) => v + (b[j] - v) * k / 24), s = project(q); if (s[2] < 0) continue; const e = Math.hypot(s[0] - W * .54, s[1] - H * .46) + s[2] * 14; if (e < m) { m = e; best = q; } } }
      anchor = best ? { mark: mk, key: E.key, p: best } : null; if (!anchor) return; bubble = null;
    }
    const s = project(anchor.p), r = 17, lie = !E.s.axis, wantX = clamp(s[0] + (lie ? -30 : Math.min(150, W * .2)), 30, W - 34), wantY = clamp(s[1] - (lie ? 128 : 74), 84, H - 150);
    bubble = [wantX, wantY]; const l = Math.hypot(s[0] - bubble[0], s[1] - bubble[1]) || 1;
    tag.style.visibility = 'visible'; num.textContent = mk; num.style.transform = `translate(${bubble[0] - r}px,${bubble[1] - r}px)`;
    wire.setAttribute('x1', bubble[0] + (s[0] - bubble[0]) / l * r); wire.setAttribute('y1', bubble[1] + (s[1] - bubble[1]) / l * r); wire.setAttribute('x2', s[0]); wire.setAttribute('y2', s[1]);
  }
  function find(x, y) {                                               // the bar under the pointer
    if (!M || now.lift < .97) return null; let best = null, m = 1e9;
    for (const p of E.pick) { let a = null; for (const q of p.pts) { const b = project(q); if (a && a[2] > 0 && b[2] > 0) { const dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), e = Math.hypot(x - a[0] - k * dx, y - a[1] - k * dy); if (e < 10) { const z = e * .05 + a[2] + (b[2] - a[2]) * k; if (z < m) { m = z; best = p.mark; } } } a = b; } }
    return best;
  }

  // ------------------------------------------------------------------ control
  let goal = 0;
  const show = (key, at) => { if (key === E.key && !next) { t = at || 0; cam = cam || null; if (!at) { now.draw = 0; } return; } next = get(key); goal = at || 0; };
  function tick(ms) {
    requestAnimationFrame(tick); const dt = Math.min(.05, (ms - last) / 1000 || 0); last = ms; if (!seen || document.hidden) return;
    if (playing && !held && hover == null && !next && E.ready) { t += dt; if (t >= end(E) - OUT) next = get(ORDER[(ORDER.indexOf(E.key) + 1) % ORDER.length]); }
    frame(dt, ms);
  }
  const hold = { sheet: () => DRAW * .5, bars: () => DRAW + LIFT * .5, concrete: () => end(E) - POUR + .1 };
  for (const b of box.querySelectorAll('[data-what]')) b.addEventListener('click', () => { const s = playing ? 'sheet' : step(); chosen = hover = null; next = null; const k = b.dataset.what; if (k !== E.key) { next = get(k); goal = s === 'sheet' ? 0 : s === 'bars' ? DRAW + LIFT * .5 : DRAW + LIFT + EACH * C[k].marks.length + .1; } });
  for (const b of box.querySelectorAll('[data-step]')) b.addEventListener('click', () => { playing = false; chosen = null; t = hold[b.dataset.step](); if (b.dataset.step === 'sheet') yawBy = pitchBy = 0; shown = ''; });
  $('cPlay').addEventListener('click', () => { playing = !playing; chosen = null; shown = ''; });
  const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { held = { x: e.clientX, y: e.clientY, yaw: yawBy, pitch: pitchBy, moved: false }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (held) { const dx = e.clientX - held.x, dy = e.clientY - held.y; if (Math.hypot(dx, dy) > 4) held.moved = true; if (held.moved) { yawBy = held.yaw - dx * .007; pitchBy = clamp(held.pitch + dy * .005, -.6, 1.1); hover = null; } }
    else if (e.pointerType !== 'touch') hover = find(...at(e)); });
  cv.addEventListener('pointerup', e => { if (held && !held.moved) { const k = find(...at(e)); if (e.pointerType === 'touch' || k != null) { chosen = k === chosen ? null : k; if (k != null) playing = false; shown = ''; } } held = null; });
  cv.addEventListener('pointercancel', () => { held = null; }); cv.addEventListener('pointerleave', () => { if (!held) hover = null; });
  if ('IntersectionObserver' in window) new IntersectionObserver(q => { seen = q[0].isIntersecting; }).observe(box);
  if (still) t = DRAW + LIFT * .5;
  box.classList.add('live'); requestAnimationFrame(tick);
  setTimeout(() => ORDER.forEach((k, i) => setTimeout(() => get(k), 400 * i)), 1500);
})();
