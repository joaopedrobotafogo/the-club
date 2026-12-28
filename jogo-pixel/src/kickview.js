// ===== TELA DA COBRANÇA: câmera atrás da bola (ou atrás do goleiro), tudo em perspectiva =====
let KC = null, KSPR = new Map();
function kvCam() {
  const kv = M.kv, keep = kv.keep, a = keep ? kv.a + Math.PI : kv.a, S = (keep ? Math.min(.6 * VW, 1.75 * VH) : Math.min(.36 * VW, .92 * VH)) / GW, cb = keep ? 8.5 : 6 + .42 * kv.D;
  const F = keep ? [-kv.d, 0] : [Math.cos(a), Math.sin(a)], c = { F, r: [-F[1], F[0]], keep };
  if (keep) { c.x = kv.gx + kv.d * cb; c.z = 0; c.K = S * cb; const far = c.K / (cb + kv.D); c.h = (.9 - .5) * VH / (S - far); c.hor = .9 * VH - c.h * S; }
  else { c.x = kv.bx - F[0] * cb; c.z = kv.bz - F[1] * cb; c.K = S * (kv.D + cb); const nr = c.K / cb; c.h = (.8 - .5) * VH / (nr - S); c.hor = .5 * VH - c.h * S; }
  c.cx = VW / 2; c.gs = S; return c;
}
// mundo -> tela: x, y e pixels por metro
function kp(x, y, z) { const c = KC, dx = x - c.x, dz = z - c.z, f = Math.max(.6, dx * c.F[0] + dz * c.F[1]), s = c.K / f; return [c.cx + (dx * c.r[0] + dz * c.r[1]) * s + c.ox, c.hor - (y - c.h) * s + c.oy, s, f]; }
function kvLine(x0, y0, x1, y1, w, col, g = C, skip = 1) { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); if (n > 4000) return; g.fillStyle = col; for (let i = 0; i <= n; i += skip) g.fillRect(Math.round(lerp(x0, x1, i / n) - w / 2 + .5), Math.round(lerp(y0, y1, i / n) - w / 2 + .5), w, w); }
// fundo: gramado calculado ponto a ponto, placas e torcida coluna a coluna
function kvBuild() {
  KC = kvCam(); KC.ox = KC.oy = 0; KC.kv = M.kv; KC.w = VW; KC.vh = VH; KSPR.clear(); const c = KC, g0 = mk(VW, VH), g = g0.getContext('2d'), im = g.createImageData(VW, VH), o = new Uint32Array(im.data.buffer), n = HX > 40 ? 18 : 12, pd = HX - (HX > 40 ? 11 : 8);
  const c1 = pack('#2f8a42'), c2 = pack('#37984b'), c3 = pack('#256b34'), c4 = pack('#2a7539'), L = pack('#e8f4e6'), hs = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return q - Math.floor(q); };
  const tint = (p, k) => { const f = v => clamp(Math.round(v * k), 0, 255); return (255 << 24 | f(p >> 16 & 255) << 16 | f(p >> 8 & 255) << 8 | f(p & 255)) >>> 0; };
  for (let y = Math.max(0, Math.ceil(c.hor + 1)); y < VH; y++) {
    const f = c.h * c.K / (y - c.hor), px = f / c.K, py = f * f / (c.h * c.K), lw = Math.max(.07, px * .7), lh = Math.max(.07, py * .55);
    for (let x = 0; x < VW; x++) {
      const r = (x - c.cx) * px, X = c.x + c.F[0] * f + c.r[0] * r, Z = c.z + c.F[1] * f + c.r[1] * r, ax = Math.abs(X), az = Math.abs(Z), out = ax > HX || az > HZ; const wX = Math.abs(c.F[0]) * lh + Math.abs(c.r[0]) * lw, wZ = Math.abs(c.F[1]) * lh + Math.abs(c.r[1]) * lw;
      let q = Math.floor((X + HX) / (HX * 2) * n) & 1 ? (out ? c3 : c1) : out ? c4 : c2; const cell = Math.max(.07, px * 1.5), t = hs(Math.floor(X / cell), Math.floor(Z / cell)); if (t > .86) q = tint(q, 1.13); else if (t < .13) q = tint(q, .88);
      if (!out || ax < HX + wX && az < HZ + wZ) {
        const e = (v, w) => Math.abs(v) < w, d = hyp(ax - pd, Z), dc = hyp(X, Z), rr = HX > 40 ? 9.15 : 6, rw = (wX + wZ) * .6;
        if (e(ax - HX, wX) && az < HZ || e(az - HZ, wZ) || e(X, wX) || e(dc - rr, rw) || e(ax - (HX - BOX), wX) && az < BOXW || e(az - BOXW, wZ) && ax > HX - BOX || e(ax - (HX - BOX / 3), wX) && az < GW / 2 + BOX / 3 || e(az - GW / 2 - BOX / 3, wZ) && ax > HX - BOX / 3 || d < .16 + rw * .5 || HX > 40 && e(d - 9.15, rw) && ax < HX - BOX) q = L;
      } o[y * VW + x] = q;
    }
  }
  g.putImageData(im, 0, 0);
  // placas com nome
  const ads = ['THE CLUB', 'CLUBFY', 'FUT7', 'CLUBBANK', 'CLUBSHOP', 'CLUBGRAM'], col = [['#2450e0', '#fff'], ['#47e584', '#0b1120'], ['#0b1120', '#ffd23f'], ['#eef2f8', '#2450e0'], ['#ff4f7b', '#fff'], ['#ffd23f', '#0b1120']], ad = mk(92 * 6, 16), ag = ad.getContext('2d'); ads.forEach((s, i) => { R(i * 92, 0, 92, 16, col[i][0], ag); R(i * 92, 14, 92, 2, shade(col[i][0], .6), ag); str(s, i * 92 + 46, 3, col[i][1], 2, 'c', ag, false); });
  const WX = HX + 6, WZ = HZ + 5, AM = .07, CM = .1, ch = crowd[0].height, cw = crowd[0].width;
  KC.bg = crowd.map(cr => {
    const m = mk(VW, VH), q = m.getContext('2d'); R(0, 0, VW, VH, '#0b1120', q); q.drawImage(g0, 0, 0); q.imageSmoothingEnabled = false; if (c.hor > 0) R(0, 0, VW, Math.ceil(c.hor) + 1, '#0b1120', q);
    for (let i = 0; i < 70; i++) R(hs(i, 3) * VW, hs(i, 8) * Math.max(0, c.hor), 1, 1, '#8fa3c8', q);
    for (let x = 0; x < VW; x++) {
      const s = (x - c.cx) / c.K, vx = c.F[0] + c.r[0] * s, vz = c.F[1] + c.r[1] * s, tx = Math.abs(vx) < 1e-6 ? 1e9 : (sgn(vx) * WX - c.x) / vx, tz = Math.abs(vz) < 1e-6 ? 1e9 : (sgn(vz) * WZ - c.z) / vz, f = Math.min(tx, tz); if (!(f > 0) || f > 1e8) continue;
      const u = tx < tz ? (c.z + vz * f) * sgn(vx) : -(c.x + vx * f) * sgn(vz), k = c.K / f, y = h => c.hor - (h - c.h) * k, yb = y(0), y1 = y(16 * AM), yc = y(16 * AM + ch * CM), dk = tx < tz ? 0 : .22;
      q.drawImage(cr, ((Math.floor(u / CM) % cw) + cw) % cw, 0, 1, ch, x, Math.round(yc), 1, Math.ceil(yb - yc)); q.globalAlpha = .38; R(x, Math.round(yc), 1, Math.ceil(y1 - yc), '#0b1120', q); q.globalAlpha = 1; R(x, Math.round(yc) - 2, 1, 2, '#54617d', q);
      q.drawImage(ad, ((Math.floor(u / AM) % 552) + 552) % 552, 0, 1, 16, x, Math.round(y1), 1, Math.ceil(yb - y1)); R(x, Math.round(y1) - 2, 1, 2, '#9fb0cc', q); if (dk) { q.globalAlpha = dk; R(x, Math.round(yc), 1, Math.ceil(yb - yc), '#0b1120', q); q.globalAlpha = 1; }
    }
    return m;
  });
  if (c.keep) for (const b of KC.bg) kvGoal(-M.kv.d, b.getContext('2d')); KC.net = null;
}
// gol: rede em pontos e traves grossas. A rede estufa onde a bola bateu
function kvNet(s, g) {
  const D = 1.8, hb = GH * .78, w = GW / 2, near = KC.keep && s === M.kv.d, st = near ? .36 : .34, B = bulge && bulge.s === s ? bulge : null, col = near ? '#f2f6ff66' : '#f2f6ffa0';
  const pt = (x, y, z) => { if (B) { const e = hyp(z - B.z, y - B.y, (x - B.x) * .6); if (e < 1.5) { const k = (1 - e / 1.5) * B.a * .55; x += s * k; y += k * .25; } } return kp(x, y, z); };
  const ln = (a, b, n) => { let p = pt(...a); for (let i = 1; i <= n; i++) { const t = i / n, q = pt(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)); kvLine(p[0], p[1], q[0], q[1], 1, col, g, near ? 2 : 1); p = q; } };
  const x0 = s * HX, x1 = s * (HX + D), nz = Math.round(GW / st), ny = Math.round(GH / st), m = B ? 8 : 1;
  for (let i = 0; i <= nz; i++) { const z = lerp(-w, w, i / nz); ln([x1, 0, z], [x1, hb, z], m); ln([x1, hb, z], [x0, GH, z], B ? 4 : 1); } for (let j = 0; j <= ny; j++) { const y = hb * j / ny; ln([x1, y, -w], [x1, y, w], B ? 18 : 1); }
  for (const z of [-w, w]) { for (let j = 0; j <= ny; j++) ln([x0, GH * j / ny, z], [x1, hb * j / ny, z], 1); for (let i = 1; i < 5; i++) ln([lerp(x0, x1, i / 5), 0, z], [lerp(x0, x1, i / 5), lerp(GH, hb, i / 5), z], 1); } ln([lerp(x0, x1, .5), lerp(GH, hb, .5), -w], [lerp(x0, x1, .5), lerp(GH, hb, .5), w], 1);
}
function kvPosts(s, g) { const w = GW / 2, a = kp(s * HX, 0, -w), b = kp(s * HX, GH, -w), c = kp(s * HX, GH, w), d = kp(s * HX, 0, w), T = Math.max(2, Math.round(a[2] * .12)); for (const [t, q] of [[T + 2, OUT], [T, '#f8fafc']]) { kvLine(a[0], a[1], b[0], b[1], t, q, g); kvLine(c[0], c[1], d[0], d[1], t, q, g); kvLine(b[0], b[1], c[0], c[1], t, q, g); } if (T > 2) { kvLine(a[0] + T / 2 - 1, a[1], b[0] + T / 2 - 1, b[1] + T, 1, '#b9c4d4', g); kvLine(d[0] + T / 2 - 1, d[1], c[0] + T / 2 - 1, c[1] + T, 1, '#b9c4d4', g); } }
function kvGoal(s, g) { kvNet(s, g); kvPosts(s, g); }
function kvSpr(p, dir, a, f, Z) { const k = p.lk + '|' + dir + a + f + '|' + Z; let s = KSPR.get(k); if (!s) { if (KSPR.size > 260) KSPR.clear(); s = makeSprite(p.look, dir, a, f / FR[a] + .001, Z, 1); KSPR.set(k, s); } return s; }
const zOf = s => { const z = s / PY; return z < 2 ? Math.max(.5, Math.round(z * 4) / 4) : z < 3.5 ? Math.round(z * 2) / 2 : Math.round(z); };
// prepara os bonecos grandes da corrida enquanto o jogador mira, um por quadro
function kvWarm() {
  const kv = M.kv, t = M.taker; if (kv.warm == null) { kv.warm = []; const a0 = Math.atan2(KC.F[1], KC.F[0]) + Math.PI / 2, d16 = y => ((Math.round((y - a0) / (TAU / 16)) % 16) + 16) % 16 / 2, e = [kv.bx - Math.cos(kv.a) * .5 - kv.rt[0] * .28, kv.bz - Math.sin(kv.a) * .5 - kv.rt[1] * .28], ya = Math.atan2(e[1] - kv.back.z, e[0] - kv.back.x), z0 = zOf(kp(kv.back.x, 0, kv.back.z)[2]), z1 = zOf(kp(e[0], 0, e[1])[2]);
    for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z += z < 3.5 ? .5 : 1) for (let i = 0; i < 8; i++) kv.warm.push([d16(ya), 'run', i, z]); for (let i = 0; i < 7; i++) kv.warm.push([d16(kv.a), 'kick', i, z1], [d16(ya), 'kick', i, z1]); }
  const q = kv.warm.pop(); if (q) kvSpr(t, ...q);
}
function kvQuadro(p, s) {
  const Z = zOf(s); let [a, fr] = look(p), rel = p.yaw - Math.atan2(KC.F[1], KC.F[0]) - Math.PI / 2, dir = ((Math.round(rel / (TAU / 16)) % 16) + 16) % 16 / 2;
  if (p === M.taker && M.kv.run && a !== 'kick') { a = 'run'; fr = p.ph * 8 | 0; } if (p.wl && M.state === 'set') { a = 'sad'; fr = 0; }
  if (p === M.kv.gk && !p.dive && a === 'idle') { a = 'jockey'; fr = time * 4 & 3; }
  if (p.dive && a.startsWith('dive')) { const right = p.dive.dir * KC.r[1] > 0, away = Math.abs(dir - 6) < 2; dir = away ? 6 : 2; if (right !== away) a += 'N'; const g = kp(p.x, 0, p.z), b = kp(ball.x, ball.y + .16, ball.z); a = mira(p, a, fr, dir, b[0] - g[0], g[1] - p.y * g[2] - b[1], Z); }
  return [kvSpr(p, dir, a, fr, Z), Z];
}
function kvPlayer(p) {
  const [x, y, s, f] = kp(p.x, 0, p.z); if (f < 2 || x < -s * 2 || x > VW + s * 2) return; const [spr, Z] = kvQuadro(p, s);
  C.drawImage(spr, Math.round(x - AX * Z), Math.round(y - AY * Z - p.y * s));
}
function kvShadow(x, z, w, h = 0) { const [sx, sy, s] = kp(x, 0, z), k = 1 / (1 + h * .35), rx = Math.round(w * s * k), ry = Math.max(1, Math.round(rx * KC.h / kp(x, 0, z)[3] * .9)); if (rx < 400) ell(Math.round(sx), Math.round(sy), rx, ry, '#08240f66', true); }
function kvBall() {
  const b = ball; let [x, y, s] = enc ? kp(enc.de[0], enc.de[1] + .16, enc.de[2]) : kp(b.x, b.y + .16, b.z);
  if (enc) { const p = enc.p, g = kp(p.x, 0, p.z), [spr, Z] = kvQuadro(p, g[2]), h = spr.hd, q = encK(); x = lerp(x, g[0] + (h[0][0] + h[1][0]) / 2 * Z, q); y = lerp(y, g[1] - p.y * g[2] - (h[0][1] + h[1][1]) / 2 * Z, q); s = lerp(s, g[2], q); }
  const r = Math.max(2, Math.round(s * .17)), X = Math.round(x), Y = Math.round(y); ell(X, Y, r + 1, r + 1, OUT, true); ell(X, Y, r, r, '#fff', true);
  const q = b.spin * .9; C.fillStyle = '#2a2a38'; const w = Math.max(1, Math.round(r * .5)); for (const [u, v] of [[0, 0], [1.9, 1.1], [-1.9, -.6], [.6, 2.6], [-.8, -2.4]]) { const yy = Math.sin(v + q), c = Math.cos(v + q); if (c < -.1) continue; const px = Math.sin(u) * .75 * r, py = yy * .75 * r; if (hyp(px, py) < r - w * .4) C.fillRect(Math.round(X + px - w / 2), Math.round(Y + py - w / 2), w, Math.max(1, Math.round(w * Math.max(.4, c)))); }
  if (r > 4) { C.globalAlpha = .25; ell(X, Y + Math.round(r * .55), Math.round(r * .7), Math.max(1, Math.round(r * .3)), '#1a2740', true); C.globalAlpha = 1; R(X - r * .45, Y - r * .55, Math.max(1, r * .25 | 0), Math.max(1, r * .25 | 0), '#fff'); }
}
let kpv = null;
function kvWorld() {
  const kv = M.kv; if (!KC || KC.kv !== kv || KC.w !== VW || KC.vh !== VH) { kvBuild(); kpv = null; } const sh = cam.sh > 0 ? cam.sh * 9 : 0; KC.ox = Math.round(rnd(-sh, sh)); KC.oy = Math.round(rnd(-sh, sh)); const jump = excite > .3 ? Math.floor(time * 7) & 1 : Math.floor(time * 1.6) & 1;
  R(0, 0, VW, VH, '#0b1120'); C.drawImage(KC.bg[jump], KC.ox, KC.oy); const gs = kv.d, inside = Math.abs(ball.x) > HX + .05 && sgn(ball.x) === gs;
  if (excite > .5) for (let i = 0; i < 4; i++) if (Math.random() < .25) R(rnd(0, VW), rnd(0, VH * .3), 2, 2, '#fff');
  // a rede parada fica guardada; só redesenha quando estufa
  const net = () => { if (bulge || sh) return kvNet(gs, C); if (!KC.net) { KC.net = mk(VW, VH); kvNet(gs, KC.net.getContext('2d')); } C.drawImage(KC.net, 0, 0); };
  for (const p of P) { const e = kp(p.x, 0, p.z); if (e[3] > 2) kvShadow(p.x, p.z, p.dive ? .75 : .42, p.y); } kvShadow(ball.x, ball.z, .17, ball.y);
  if (!KC.keep) { net(); if (inside) kvBall(); kvPosts(gs, C); }
  if (M.state === 'set' && !kv.run) { kvWarm(); if (kv.me === 'tk') kvAim(); }
  maos(); const L = P.map(p => [kp(p.x, 0, p.z)[3], () => kvPlayer(p)]); if (!inside) L.push([enc ? kp(enc.p.x, 0, enc.p.z)[3] - .1 : kp(ball.x, 0, ball.z)[3], () => { kvTrail(); kvBall(); }]); L.sort((a, b) => b[0] - a[0]); for (const l of L) l[1]();
  if (KC.keep) { if (inside) kvBall(); net(); kvPosts(gs, C); }
  for (const f of fx) { if (f.conf) continue; const [x, y, s, d] = kp(f.x, f.y, f.z), k = f.t / f.l; if (d < 1.5) continue; if (f.ring) { const r = Math.round((2 + f.r * k) * s / 14); C.globalAlpha = 1 - k; ell(Math.round(x), Math.round(y), r, r, f.c); C.globalAlpha = 1; } else { const w = Math.max(1, Math.round(s * .05 * (k < .6 ? 1.4 : 1))); R(x, y, w, w, f.c); } }
  if (kv.me === 'gk' && kv.tip && !ball.owner) { const [x, y, s] = kp(kv.gx, kv.tip.y, kv.tip.z), r = Math.round(s * (.22 + .5 * clamp(1 - kv.shot / kv.tip.t, 0, 1))); for (const [k, c] of [[2, OUT], [0, '#ffd23f'], [1, '#ffd23f']]) ell(Math.round(x), Math.round(y), r + k, r + k, c); }
  for (const p of pops) { const k = p.t / .9, [x, y, s] = kp(p.x, 2.1, p.z); C.globalAlpha = k > .7 ? (1 - k) / .3 : 1; str(p.s, clamp(x, 60, VW - 60), clamp(y - 14 - Math.min(1, k * 3) * 10, 40, VH - 30), p.c, p.k + 1, 'c'); C.globalAlpha = 1; }
}
function kvTrail() { if (trail.length < 2 || !ball.tc) return; const n = trail.length; for (let i = 1; i < n; i++) { const a = kp(trail[i - 1][0], trail[i - 1][1] + .15, trail[i - 1][2]), b = kp(trail[i][0], trail[i][1] + .15, trail[i][2]), k = i / n; C.globalAlpha = k * .6; kvLine(a[0], a[1], b[0], b[1], Math.max(1, Math.round(b[2] * .16 * k)), k > .7 ? ball.tc[0] : ball.tc[1]); } C.globalAlpha = 1; }
// mira: caminho do chute forte (amarelo) e do colocado (rosa), alvo balançando no gol
function kvAim() {
  const kv = M.kv, la = kv.ax + kv.sx, ly = kv.ay + kv.sy, len = [.75, .55, .35][CFG.level]; if (!kpv || (tick % 3) === 0) kpv = [0, 1].map(c => kvSolve(kv, la, ly, c, null).path);
  for (const c of kv.ck >= 0 ? [kv.curl ? 1 : 0] : [1, 0]) { const p = kpv[c], n = Math.floor(p.length * len), o = Math.floor(time * 14) % 4; for (let i = 3 + o; i < n; i += 4) { const [x, y, s] = kp(...p[i]), w = Math.max(2, Math.round(s * .055)); R(x - w / 2 - 1, y - w / 2 - 1, w + 2, w + 2, OUT); R(x - w / 2, y - w / 2, w, w, c ? '#ff5ad0' : '#ffd23f'); } }
  const [x, y, s] = kp(kv.gx, ly, kvZ(kv, la)), X = Math.round(x), Y = Math.round(y), r = Math.round(s * .3), ok = Math.abs(la) < GW / 2 && ly < GH, col = ok ? '#47e584' : '#ff4f7b'; for (const [k, c] of [[1, OUT], [-1, OUT], [0, col]]) ell(X, Y, r + k, r + k, c);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { R(X + dx * (r + 2) - (dy ? 1 : dx < 0 ? 4 : 0), Y + dy * (r + 2) - (dx ? 1 : dy < 0 ? 4 : 0), dy ? 3 : 5, dx ? 3 : 5, OUT); R(X + dx * (r + 2) - (dy ? 0 : dx < 0 ? 3 : -1), Y + dy * (r + 2) - (dx ? 0 : dy < 0 ? 3 : -1), dy ? 1 : 3, dx ? 1 : 3, col); } R(X - 1, Y - 1, 3, 3, OUT); R(X, Y, 1, 1, '#fff');
}
function kvHud() {
  const kv = M.kv, n = NM()[1], y = VH - 26; if (M.state === 'set' && !kv.run) {
    const t = !kv.me ? M.taker.name + ' VAI BATER' : kv.me === 'gk' ? dev === 'touch' ? 'ANALOGICO PARA O LADO + PULAR NA HORA DO CHUTE' : `LADO + ${n} NA HORA DO CHUTE` : dev === 'touch' ? 'MIRE   CHUTE: FORTE   PARA BAIXO: COM CURVA' : dev === 'pad' ? `MIRE   ${n}: FORTE   ${isX() ? 'LT' : 'L2'} + ${n}: COM CURVA` : `MIRE   ${n}: FORTE   2X ${n}: COM CURVA`, w = t.length * 4 + 12, ty = dev === 'touch' || !kv.me ? 34 : VH - 12; R((VW - w) / 2, ty - 5, w, 15, '#0b1120cc'); str(t, VW / 2, ty, '#ffd23f', 1, 'c');
    if (kv.me === 'tk') { const dt = kv.D.toFixed(0) + ' M'; str(dt, VW - 14, VH - (dev === 'touch' ? 14 : 26), '#fff', 2, 'r'); }
    if (kv.ck >= 0 && !CFG.assist) { const w = 120, x = (VW - w) / 2, yy = ty + (dev === 'touch' ? 16 : -18); R(x - 2, yy - 2, w + 4, 11, OUT); R(x, yy, w, 7, '#3a4358'); R(x + w * .6, yy, w * .25, 7, '#2f8a42'); R(x, yy, Math.round(w * Math.min(1, kv.ck)), 7, kv.curl ? '#ff5ad0' : kv.ck > .85 ? '#ff3d2e' : '#ffd23f'); }
  }
}
// o direcional vira mira (ou passo do goleiro). Na partida, entra e sai desta tela sozinho
let kvOut = 0;
function kvInput(dt) {
  if (!M.kv && !MG && !CFG.watch && M.state === 'set' && M.set && M.taker && !M.set.seen) {
    const s = M.set, t = M.taker.team, D = hyp(HX * dirOf(M.taker.team) - ball.x, ball.z); s.seen = 1; if (HU && HU.soft) return;
    if (s.type === 'pen' || s.type === 'fk' && D < (M.taker.hu || !HU && !t ? 30 : 26) && D > 12) {
      const pen = s.type === 'pen', o = { pen, keep: !HU && t === 1 && M.ctrl === T[0][0], open: !pen, wall: Math.min(D < 22 ? 4 : 3, T[1 - t].length - 2), react: pen ? .12 : .2, v: pen ? 0 : 21 + Math.max(0, D - 16) * .6 };
      // no site: bate quem é gente do time; só o goleiro de verdade defende (e só ele vê a tela de trás do gol)
      if (HU) { const g = T[1 - t][0], me = ONL.me, my = me && me.p.team; o.tc = M.taker.hu; o.kc = g.hu || null; o.me = me && (me === o.tc ? 'tk' : me === o.kc ? 'gk' : null); o.keep = o.me === 'gk'; }
      const kv = kvOpen(o); kvOut = 0; say(kv.me === 'gk' ? 'DEFENDA!' : pen ? 'PENALTI' : 'FALTA', pen ? '' : D.toFixed(0) + ' METROS', 1); }
  }
  if (M.state === 'dead' && M.set && (M.set.type === 'fk' || M.set.type === 'pen') && !MG && !(ONL && ONL.quadra)) preparaCosta();
  const kv = M.kv; if (!kv) return; if (!HU && !kv.tc && !kv.kc && !MG && kv.shot) { if (M.state !== 'play' || ball.owner || kv.shot > 2.2) kvClose(); return; } kv.ix = IN.x; kv.iz = IN.z; IN.x = IN.z = 0; IN.sprint = false; if (MG) return;
  if (kv.shot) { const over = M.state !== 'play' || ball.owner || kv.shot > 2.2; if (over && (kvOut += dt) > (M.state === 'goal' ? 1.3 : .55)) { const g = kv.gk; const v = kv.me; kvClose(); if (!HU && kv.keep && M.ctrl === g) M.ctrl = nearest(T[0], ball); if (v) { wipe = .55; camera(0, true); } } }
}
