/* Draws the demonstration line from the application's own result (line-model.js):
   the ground profile, the towers at their chainage and attachment height, the
   conductor curve, and for each span its length, sag and least ground clearance.
   Every figure shown is the application's. Drawing choices only: heights are
   exaggerated against the length, and the towers are symbols. */
(function () {
  var L = window.LINE, cv = document.getElementById('line'), rd = document.getElementById('lineread');
  if (!L || !cv || !cv.getContext) return;
  var ctx = cv.getContext('2d'), W = 0, H = 0, pad = { l: 44, r: 16, t: 26, b: 46 };
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var touch = window.matchMedia && matchMedia('(hover: none)').matches, verb = touch ? 'Tap' : 'Point at';
  var t0 = null, done = still, pick = -1, raf = 0, lastRead = null;
  var P = L.profile, C = L.curve, T = L.towers, S = L.spans;
  var X0 = P[0][0], X1 = P[P.length - 1][0], gmin = Infinity, gmax = -Infinity, zmax = -Infinity;
  P.forEach(function (p) { gmin = Math.min(gmin, p[1]); gmax = Math.max(gmax, p[1]); });
  C.forEach(function (p) { zmax = Math.max(zmax, p[1]); });
  T.forEach(function (t) { zmax = Math.max(zmax, t.g + t.h); });

  function sx(c) { return pad.l + (c - X0) / (X1 - X0) * (W - pad.l - pad.r); }
  function sy(z) { return pad.t + (zmax - z) / (zmax - gmin) * (H - pad.t - pad.b); }
  function lerp(A, c) {
    for (var i = 1; i < A.length; i++) if (c <= A[i][0]) {
      var a = A[i - 1], b = A[i], f = (c - a[0]) / ((b[0] - a[0]) || 1);
      return a[1] + f * (b[1] - a[1]);
    }
    return A[A.length - 1][1];
  }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(v) { return v < .5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2; }
  function fix(v, n) { return v.toFixed(n); }

  function size() {
    var r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = r.width; H = r.height;
    pad.l = 44;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function trace(A, to) {            // a polyline up to chainage `to`
    ctx.beginPath();
    for (var i = 0; i < A.length; i++) {
      if (A[i][0] > to) { ctx.lineTo(sx(to), sy(lerp(A, to))); break; }
      i ? ctx.lineTo(sx(A[i][0]), sy(A[i][1])) : ctx.moveTo(sx(A[i][0]), sy(A[i][1]));
    }
  }

  function tower(t, rise, hot) {
    var x = sx(t.x), yb = sy(t.g), yt = yb - (yb - sy(t.g + t.h)) * rise, h = yb - yt;
    if (h < 2) return;
    var wb = Math.max(2.4, Math.min(6, W / 150)), wt = wb * .3, n = 5, i;
    ctx.strokeStyle = hot ? 'rgba(233,238,246,.95)' : 'rgba(205,216,233,.62)';
    ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(x - wb, yb); ctx.lineTo(x - wt, yt); ctx.moveTo(x + wb, yb); ctx.lineTo(x + wt, yt);
    for (i = 0; i < n; i++) {        // crossed bracing, panel by panel
      var f0 = i / n, f1 = (i + 1) / n, w0 = wb + (wt - wb) * f0, w1 = wb + (wt - wb) * f1;
      var y0 = yb - h * f0, y1 = yb - h * f1;
      ctx.moveTo(x - w0, y0); ctx.lineTo(x + w1, y1); ctx.moveTo(x + w0, y0); ctx.lineTo(x - w1, y1);
    }
    ctx.stroke();
  }

  function draw(now) {
    raf = 0;
    var k = done ? 99 : t0 == null ? 0 : (now - t0) / 1000;
    var kt = clamp(k / .9), kc = ease(clamp((k - .7) / 2.6)), i, x, y;
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a1424'); bg.addColorStop(1, '#0f1c31');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.font = '10.5px "Segoe UI",system-ui,sans-serif'; ctx.textBaseline = 'middle';

    // elevation lines
    ctx.lineWidth = 1; ctx.textAlign = 'left';
    for (var z = Math.ceil(gmin / 20) * 20; z <= zmax; z += 20) {
      y = Math.round(sy(z)) + .5;
      ctx.strokeStyle = 'rgba(120,146,188,.10)'; ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke();
      ctx.fillStyle = 'rgba(169,183,204,.55)'; ctx.fillText(z + ' m', 8, y);
    }

    // ground: closed against the page colour, then tinted, then its line
    ctx.beginPath(); ctx.moveTo(sx(X0), H);
    P.forEach(function (p) { ctx.lineTo(sx(p[0]), sy(p[1])); });
    ctx.lineTo(sx(X1), H); ctx.closePath();
    ctx.fillStyle = bg; ctx.fill();
    var gg = ctx.createLinearGradient(0, sy(gmax), 0, H);
    gg.addColorStop(0, 'rgba(211,169,95,.20)'); gg.addColorStop(1, 'rgba(211,169,95,.02)');
    ctx.fillStyle = gg; ctx.fill();
    trace(P, X1); ctx.strokeStyle = 'rgba(211,169,95,.85)'; ctx.lineWidth = 1.3; ctx.stroke();

    // the clearance the conductor must keep above the ground
    ctx.save(); ctx.globalAlpha = kt;
    ctx.beginPath();
    P.forEach(function (p, j) { j ? ctx.lineTo(sx(p[0]), sy(p[1] + S[0].req)) : ctx.moveTo(sx(p[0]), sy(p[1] + S[0].req)); });
    ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(211,169,95,.40)'; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();

    // chainage
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(169,183,204,.50)';
    for (var c = 0; c <= X1; c += 1000) ctx.fillText(c ? c / 1000 + ' km' : '0', Math.max(sx(c), pad.l + 4), H - 10);

    // towers, rising one after another, and their names; two names that would touch move apart
    var at = T.map(function (t) { return sx(t.x); }), lastLabel = -99;
    for (i = 1; i < at.length; i++) { x = 19 - (at[i] - at[i - 1]); if (x > 0) { at[i - 1] -= x / 2; at[i] += x / 2; } }
    for (i = 0; i < T.length; i++) {
      var hot = pick >= 0 && (pick === i || pick === i - 1);   // an end of the span pointed at
      tower(T[i], ease(clamp(kt * 1.8 - i / T.length * .8)), hot);
      x = at[i];
      if (kt >= 1 && x - lastLabel > 18) {
        ctx.fillStyle = hot ? 'rgba(233,238,246,.95)' : 'rgba(169,183,204,.70)';
        ctx.fillText(T[i].n, x, sy(lerp(P, X0 + (x - pad.l) / (W - pad.l - pad.r) * (X1 - X0))) + 13); lastLabel = x;
      }
    }

    // conductor, strung from the first tower to the last
    if (kc > 0) {
      var to = X0 + kc * (X1 - X0);
      ctx.lineJoin = ctx.lineCap = 'round';
      trace(C, to); ctx.strokeStyle = 'rgba(124,176,255,.16)'; ctx.lineWidth = 6; ctx.stroke();
      trace(C, to); ctx.strokeStyle = '#a9ccff'; ctx.lineWidth = 1.5; ctx.stroke();
      for (i = 0; i < T.length; i++) if (T[i].x <= to) {
        ctx.beginPath(); ctx.arc(sx(T[i].x), sy(T[i].g + T[i].h), 2.1, 0, 6.2832); ctx.fillStyle = '#e6efff'; ctx.fill();
      }
      if (kc < 1) {
        x = sx(to); y = sy(lerp(C, to));
        var halo = ctx.createRadialGradient(x, y, 0, x, y, 12);
        halo.addColorStop(0, 'rgba(230,239,255,.9)'); halo.addColorStop(1, 'rgba(124,176,255,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(x, y, 12, 0, 6.2832); ctx.fill();
      }
    }

    // the span pointed at: its conductor, and its least clearance to the ground
    if (pick >= 0 && kc >= 1) {
      var s = S[pick], a = T[pick].x, b = T[pick + 1].x;
      ctx.save(); ctx.beginPath(); ctx.rect(sx(a), 0, sx(b) - sx(a), H); ctx.clip();
      trace(C, X1); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
      x = Math.round(sx(s.at)) + .5; var yg = sy(lerp(P, s.at)), yc = sy(lerp(P, s.at) + s.clr);
      ctx.strokeStyle = '#d3a95f'; ctx.lineWidth = 1.2; ctx.beginPath();
      ctx.moveTo(x, yg); ctx.lineTo(x, yc); ctx.moveTo(x - 4, yg); ctx.lineTo(x + 4, yg); ctx.moveTo(x - 4, yc); ctx.lineTo(x + 4, yc); ctx.stroke();
      ctx.font = '600 12px "Segoe UI",system-ui,sans-serif';
      var label = fix(s.clr, 2) + ' m', tw = ctx.measureText(label).width, left = s.at - a < b - s.at ? false : true;
      if (x + 10 + tw > W - pad.r) left = true;
      var lx = left ? x - 10 - tw : x + 10, ly = (yg + yc) / 2;
      ctx.fillStyle = 'rgba(10,20,36,.86)'; ctx.fillRect(lx - 4, ly - 9, tw + 8, 18);
      ctx.textAlign = 'left'; ctx.fillStyle = '#e8c88c'; ctx.fillText(label, lx, ly);
    }

    read();
    if (!done && t0 != null) { if (k > 3.5) done = true; raf = requestAnimationFrame(draw); }
  }

  function read() {
    var key = pick + '|' + Math.round(W) + '|' + done;
    if (key === lastRead) return; lastRead = key;
    if (pick >= 0 && done) {
      var s = S[pick];
      rd.innerHTML = '<b>Span ' + T[pick].n + ' to ' + T[pick + 1].n + ', ' + fix(s.l, 0) + ' m</b>' +
        '<span>Sag ' + fix(s.sag, 2) + '\u00a0m. Least ground clearance ' + fix(s.clr, 2) + '\u00a0m, ' + fix(s.req, 0) + '\u00a0m required.</span>' +
        '<small>Load case: ' + s['case'] + '. ' + verb + ' another span.</small>';
    } else {
      var ex = ((H - pad.t - pad.b) / (zmax - gmin)) / ((W - pad.l - pad.r) / (X1 - X0));
      rd.innerHTML = '<b>' + fix((X1 - X0) / 1000, 1) + ' km, ' + T.length + ' towers, ' + S.length + ' spans</b>' +
        '<span>Conductor in the ' + L.governs + ' case: ' + L.note + '. Dashed: the ' + fix(S[0].req, 0) + ' m clearance required.</span>' +
        '<small>' + verb + ' a span for its length, sag and clearance. Heights are drawn about ' + Math.round(ex) + ' times larger than lengths; the towers are symbols.</small>';
      rd.style.minHeight = ''; rd.style.minHeight = rd.offsetHeight + 'px';
    }
  }

  function ask() { if (!raf) raf = requestAnimationFrame(draw); }
  function spanAt(e) {
    var r = cv.getBoundingClientRect(), c = X0 + (e.clientX - r.left - pad.l) / (W - pad.l - pad.r) * (X1 - X0);
    for (var i = 0; i < S.length; i++) if (c >= T[i].x && c <= T[i + 1].x) return i;
    return -1;
  }
  cv.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') { var i = spanAt(e); if (i !== pick) { pick = i; ask(); } } });
  cv.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && pick !== -1) { pick = -1; ask(); } });
  cv.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') { var i = spanAt(e); pick = i === pick ? -1 : i; ask(); } });

  // the five checks and the method limits, as the application printed them
  var ul = document.getElementById('linechecks'), lim = document.getElementById('linelimits'), head = document.getElementById('linehead');
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  if (head) head.textContent = 'Line checks, ' + L.edition + ': ' + L.overall;
  if (ul) L.checks.forEach(function (c) { var li = el('li', null, c.pass ? 'ok' : 'no'); li.appendChild(el('i')); li.appendChild(el('b', c.label)); li.appendChild(el('span', c.detail)); ul.appendChild(li); });
  if (lim) L.limits.forEach(function (t) { lim.appendChild(el('li', t)); });

  size(); draw(0);
  if (window.ResizeObserver) new ResizeObserver(function () { size(); pick = -1; lastRead = null; ask(); }).observe(cv);
  else window.addEventListener('resize', function () { size(); pick = -1; lastRead = null; ask(); });
  if (!still) {
    var start = function () { if (t0 == null) { t0 = performance.now(); ask(); } };
    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { start(); io.disconnect(); } }, { threshold: .45 });
      io.observe(cv);
    } else start();
  }
})();
