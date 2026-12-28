// ===== BANDEIRINHAS (impedimento) E TRANSMISSÃO DE TV =====
// Um bandeirinha em cada lateral: o de cima cuida do ataque para a direita, o de baixo do ataque para a esquerda.
// Só desenho: a regra mora no sim.js; aqui eles acompanham a linha e reagem ao apito.
let LN = null, offL = null;
const lineLook = s => ({ skin: s ? '#8d5524' : '#f3c48c', hair: '#17131a', style: s ? 1 : 4, boot: '#22222a', num: 0, gk: false, kit: { a: '#ffe23a', b: '#15151c', num: '#ffe23a', sh: '#15151c', so: '#15151c', pat: 'liso' } });
function linesReset() { offL = null; LN = [0, 1].map(i => ({ id: 90 + i, h: i ? -1 : 1, x: (i ? -1 : 1) * HX / 2, z: i ? HZ + 1.3 : -HZ - .35, vx: 0, vz: 0, y: 0, yaw: i ? -TAU / 4 : TAU / 4, ph: 0, at: 0, anim: null, ft: 0, lk: 'ln' + i, look: lineLook(i) })); }
const noLines = () => MG || kvTela() || ONL && ONL.quadra;
function whistleLines(e) {
  if (noLines() || !LN) return; const d = dirOf(e.kind === 'off' ? 1 - e.team : e.team);
  if (e.kind === 'off' && e.lx != null) { const L = LN[d > 0 ? 0 : 1]; L.anim = 'flag'; L.ft = 2.4; offL = { x: e.lx, px: e.px, pz: e.pz, t: 0, L }; excite = Math.max(excite, .5); }
  else if (e.kind === 'throw') { const L = LN[e.z > 0 ? 1 : 0]; L.anim = (d > 0) === (L.h < 0) ? 'flagR' : 'flagL'; L.ft = 1.1; }       // aponta para onde vai o lateral
}
function stepLines(dt) {
  if (noLines() || !M) return; if (!LN) linesReset(); if (offL && ((offL.t += dt) > 2.7 || M.state === 'set' || M.state === 'play' && offL.t > .4)) offL = null;
  for (const L of LN) {
    if (L.ft > 0 && (L.ft -= dt) <= 0) L.anim = null; const t = dirOf(0) === L.h ? 0 : 1; let x = offL && offL.L === L ? offL.x : clamp(lastLine(t), 0, HX) * L.h;
    const far = Math.abs(x - L.x), w = L.anim && !(offL && offL.L === L) ? 0 : clamp((x - L.x) * 4, -7.6, 7.6); L.vx += clamp(w - L.vx, -22 * dt, 22 * dt); if (far < .12 && Math.abs(L.vx) < .5) L.vx = 0; L.x += L.vx * dt;
    const run = Math.abs(L.vx) > 2.4, yw = run && !L.anim ? (L.vx > 0 ? 0 : Math.PI) : -L.h * -TAU / 4; L.yaw += angD(L.yaw, yw) * Math.min(1, dt * 12); L.ph = (L.ph + Math.abs(L.vx) * dt * .3) % 1;
  }
}
// bandeira quadriculada: abaixada na corrida, em pé no impedimento, deitada no lateral
function drawLinesman(L) {
  const x = wx(L.x), y = wy(L.z), a = L.anim; ell(x + 1, y, 6, 3, '#08240f66', true); drawPlayer(L);
  const [mx, my] = maoDe(L, a === 'flagL' ? 0 : 1);       // a bandeira sai sempre da mão que está desenhada
  if (a === 'flag') flagAt(mx, my, 0, -15, true); else if (a) { const s = mx < x ? -1 : 1; flagAt(mx, my, s * 13, -3, true); } else flagAt(mx, my, (L.vx > .5 ? -1 : 1) * 3, 9, false);
}
function flagAt(x, y, dx, dy, big) {
  const n = Math.max(Math.abs(dx), Math.abs(dy)), ex = x + dx, ey = y + dy; for (let i = 0; i <= n; i++) R(x + dx * i / n - 1, y + dy * i / n - 1, 3, 3, OUT); for (let i = 0; i <= n; i++) R(x + dx * i / n, y + dy * i / n, 1, 1, '#e8edf5');
  const q = big ? 3 : 2, up = Math.abs(dy) > Math.abs(dx) && big, s = up ? -1 : 1, ox = up ? ex + 1 : ex - q * 1.5, oy = up ? ey : ey + (big ? 0 : -q), wv = big ? Math.round(Math.sin(time * 14)) : 0;
  R(ox - 1, oy - 1, q * 3 + 2, q * 3 + 2 + Math.abs(wv), OUT); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R(ox + i * q, oy + j * q + (i === 2 ? wv : 0), q, q, (i + j) & 1 ? '#ffe23a' : '#ff3d2e');
}
function drawOffLine() {       // linha da TV: último defensor (amarela) e o atacante adiantado (vermelho)
  if (!offL || rep) return; const k = clamp(offL.t / .35, 0, 1), y0 = wy(-HZ), y1 = wy(HZ), lx = wx(offL.x), px = wx(offL.px), py = wy(offL.pz), h = (y1 - y0) * k;
  C.globalAlpha = .22; R(Math.min(lx, px), y0, Math.abs(px - lx), h, '#ff3d2e'); C.globalAlpha = .95; R(lx - 1, y0, 3, h, OUT); R(lx, y0, 1, h, '#ffe23a'); C.globalAlpha = 1;
  if (Math.floor(time * 6) & 1) { ell(px, py, 10, 6, '#ff3d2e'); ell(px, py, 8, 4, '#fff'); } else ell(px, py, 10, 6, '#ff3d2e');
}
// para onde a câmera olha enquanto a bandeira está em pé: bandeirinha e atacante na tela
function offCam() { if (!offL) return null; const L = offL.L, z = L.h > 0 ? Math.min(offL.pz, L.z + (VH * .54 - 66) / PZ) : Math.max(offL.pz, L.z - (VH * .46 - 30) / PZ); return [(offL.px + offL.x) / 2, z]; }

// ---------- TRANSMISSÃO: GLOBO, PREMIERE, GE TV, CAZÉ TV ----------
const TVS = ['aberta', 'fechada', 'roxa', 'stream'], TV = { st: null, t: 0, gc: null, tag: 'AMISTOSO' };
function tvStart(st, tag) { TV.st = TVS.includes(st) ? st : TVS[Math.random() * 4 | 0]; TV.t = 0; TV.gc = null; TV.tag = tag || 'AMISTOSO'; }
function tvStep(dt) { TV.t += dt; if (TV.gc && (TV.gc.t += dt) > 8) TV.gc = null; }
const S0 = (s, x, y, c, k = 1, a = 'l') => str(s, x, y, c, k, a, C, false), rr = (x, y, w, h, c, r = 1) => { R(x + r, y, w - 2 * r, h, c); R(x, y + r, w, h - 2 * r, c); };
const lumi = c => { if (c.length === 4) c = '#' + [...c.slice(1)].map(q => q + q).join(''); const n = parseInt(c.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; }, on = c => lumi(c) > 150 ? '#15151c' : '#ffffff';
const tvName = k => clean3(k.n).slice(0, 14), clean3 = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
function tvCrest(t, x, y) { const c = ONL && ONL.crest && ONL.crest(t), k = KITS[CFG.kit[t]]; if (c) return C.drawImage(c, x, y); R(x + 1, y, 11, 13, OUT); R(x + 2, y + 1, 5, 11, k.a); R(x + 7, y + 1, 4, 11, k.b); }
// apresentador de pixel da Cazé TV: óculos quadrado, cabelo castanho e fone
function streamHost(x, y, sc, talk) {
  const P = (a, b, w, h, c) => R(x + a * sc, y + b * sc, w * sc, h * sc, c), sk = '#f2c9a0', skD = '#dcaa80', hr = '#6b4423', dk = '#16171c', fn = '#4a4d5c', big = talk && Math.floor(time * 6) % 2;
  for (const a of [[1, 3, 11, 8, sk], [0, 6, 13, 4, sk], [2, 11, 9, 1, sk], [3, 11, 7, 1, skD], [2, 1, 9, 2, hr], [3, 0, 7, 1, hr], [1, 3, 2, 1, hr], [10, 3, 2, 1, hr], [3, 3, 4, 1, hr], [4, 1, 3, 1, '#8a5a32'], [1, 0, 11, 1, fn], [0, 1, 1, 4, fn], [12, 1, 1, 4, fn], [-1, 5, 2, 4, fn], [12, 5, 2, 4, fn], [2, 4, 3, 1, '#5a3a20'], [8, 4, 3, 1, '#5a3a20'], [1, 5, 5, 4, dk], [7, 5, 5, 4, dk], [6, 6, 1, 1, dk], [2, 6, 3, 2, '#e8f2fa'], [8, 6, 3, 2, '#e8f2fa'], [3, 7, 1, 1, dk], [9, 7, 1, 1, dk], [6, 8, 1, 1, skD], [2, 9, 1, 1, '#f0a08a'], [10, 9, 1, 1, '#f0a08a'], [4, 9, 5, big ? 3 : 2, '#3a1a14'], [4, 9, 5, 1, '#fff'], [5, big ? 11 : 10, 3, 1, '#e86a6a'], [12, 9, 1, 2, fn], [10, 11, 3, 1, fn], [0, 12, 13, 2, dk], [5, 12, 3, 1, '#c9f23d']]) P(...a);
}
function tvBoard(mm) {
  const a = KITS[CFG.kit[0]], b = KITS[CFG.kit[1]], [s0, s1] = M.score, x = 10, y = 9, ck = M.half + 'T ' + mm, st = TV.st;
  if (st === 'aberta') {
    rr(x + 24, y, 76, 14, '#1c1c20'); S0(ck, x + 62, y + 2, '#fff', 2, 'c');
    for (const [i, k, c, s] of [[0, a, a.a, s0], [1, b, '#2a2b30', s1]]) { const u = x + i * 62; R(u, y + 15, 62, 21, c); R(u, y + 33, 62, 3, i ? b.a : shade0(hex6(a.a), .7)); const f = on(hex6(c)); S0(k.s, i ? u + 34 : u + 6, y + 19, f, 2); S0(s, i ? u + 15 : u + 47, y + 17, f, 3, 'c'); }
  } else if (st === 'fechada') {
    for (const [i, k, s] of [[0, a, s0], [1, b, s1]]) { const v = y + i * 16; R(x, v, 64, 15, '#f2f4f6'); R(x, v, 4, 15, k.a); R(x + 4, v, 2, 15, k.b); S0(k.s, x + 12, v + 3, '#16202c', 2); tvCrest(i, x + 45, v + 1); R(x + 64, v, 22, 15, '#0f1c3a'); S0(s, x + 76, v + 3, '#fff', 2, 'c'); }
    R(x, y + 32, 86, 14, '#31d7e8'); S0(ck, x + 43, y + 34, '#0b2730', 2, 'c');
  } else if (st === 'roxa') {
    for (const [i, k, s] of [[0, a, s0], [1, b, s1]]) { const u = x + i * 45; R(u, y, 44, 4, k.a); R(u, y + 4, 44, 14, '#7a32d6'); S0(k.s, u + 22, y + 6, '#fff', 2, 'c'); R(u, y + 18, 44, 20, '#5d1fb5'); S0(s, u + 22, y + 21, '#fff', 3, 'c'); }
    R(x + 44, y + 4, 1, 34, '#c9a8ff'); R(x, y + 38, 89, 14, '#c7f03a'); R(x, y + 38, 22, 14, '#3b1290'); S0(M.half + 'T', x + 11, y + 40, '#c7f03a', 2, 'c'); S0(mm, x + 56, y + 40, '#2a0a6b', 2, 'c');
  } else {
    rr(x, y + 2, 164, 17, '#f4f5f7', 2); tvCrest(0, x + 4, y + 4); S0(a.s, x + 21, y + 6, '#121318', 2); R(x + 48, y + 3, 5, 15, a.a); rr(x + 54, y, 56, 21, '#16171c', 2); S0(s0, x + 68, y + 3, '#fff', 3, 'c'); R(x + 81, y + 5, 2, 11, '#8a8d96'); S0(s1, x + 97, y + 3, '#fff', 3, 'c'); R(x + 111, y + 3, 5, 15, b.a); S0(b.s, x + 120, y + 6, '#121318', 2); tvCrest(1, x + 147, y + 4);
    rr(x + 44, y + 23, 76, 14, '#c9f23d', 2); S0(ck, x + 82, y + 25, '#16171c', 2, 'c');
  }
}
const hex6 = c => c.length === 4 ? '#' + [...c.slice(1)].map(q => q + q).join('') : c;
function tvLogo() {       // marca da emissora no canto de cima; desce quando há botões ali
  const st = TV.st, X = VW - 10, y = document.body.classList.contains('club') ? 9 : Math.ceil(54 / (SC / (devicePixelRatio || 1))), live = Math.floor(time * 1.6) % 2 === 0; C.globalAlpha = .88;
  if (st === 'aberta') { const u = X - 14, v = y + 13; ell(u, v, 13, 13, '#fff'); ell(u, v, 7, 5, '#fff'); R(u - 1, v - 1, 3, 3, '#fff'); str('GLOBO', u, y + 30, '#fff', 1, 'c'); }
  else if (st === 'fechada') { rr(X - 76, y, 76, 15, '#1f9b4a'); R(X - 75, y + 1, 74, 1, '#ffffff59'); S0('PREMIERE', X - 38, y + 3, '#fff', 2, 'c'); if (live) R(X - 37, y + 20, 3, 3, '#ff3d2e'); str('AO VIVO', X, y + 19, '#fff', 1, 'r'); }
  else if (st === 'roxa') { str('GE', X - 33, y + 1, '#fff', 3); R(X - 9, y + 1, 9, 15, '#fff'); S0('T', X - 6, y + 3, '#5d1fb5'); S0('V', X - 6, y + 9, '#5d1fb5'); str('AO VIVO', X, y + 20, '#fff', 1, 'r'); }
  else { rr(X - 84, y, 28, 14, '#e53935', 2); if (live) R(X - 80, y + 6, 3, 3, '#fff'); S0('VIVO', X - 74, y + 5, '#fff'); streamHost(X - 50, y, 1); str('CAZE', X - 32, y, '#fff', 2); str('TV', X - 32, y + 12, '#c9f23d', 2); }
  C.globalAlpha = 1;
}
const TVC = { aberta: ['#f4f4f4', '#15151c', '#2a2b30', '#fff'], fechada: ['#0f1c3a', '#fff', '#31d7e8', '#0b2730'], roxa: ['#5d1fb5', '#fff', '#c7f03a', '#2a0a6b'], stream: ['#f4f5f7', '#121318', '#c9f23d', '#16171c'] };
function tvCards() {
  const st = TV.st, [c0, f0, c1, f1] = TVC[st], a = KITS[CFG.kit[0]], b = KITS[CFG.kit[1]];
  if (tvIntro()) {       // abertura: confronto e competição
    const k = Math.min(1, TV.t * 3, (5 - TV.t) * 4), w = Math.round(Math.min(330, VW - 30) * k), x = (VW - w) >> 1, y = VH - 58; rr(x, y, w, 24, c0, 2); R(x, y + 2, 5, 20, a.a); R(x + w - 5, y + 2, 5, 20, b.a); rr(x + 26, y + 25, Math.max(4, w - 52), 12, c1, 2);
    if (k > .9) { S0(tvName(a), VW / 2 - 14, y + 7, f0, 2, 'r'); S0('X', VW / 2, y + 7, f0, 2, 'c'); S0(tvName(b), VW / 2 + 14, y + 7, f0, 2); S0(TV.tag, VW / 2, y + 28, f1, 1, 'c'); }
  }
  const g = TV.gc; if (g && g.t > 2.9) {       // cartão do gol
    const t = g.t - 2.9, k = Math.min(1, t * 4, (5.1 - t) * 4), x = Math.round(lerp(-170, 10, k)), y = VH - 76, h = st === 'stream' ? 38 : 0, kt = KITS[CFG.kit[g.team]]; if (h) { R(x, y - 8, 36, 40, '#2a2c36'); R(x, y - 8, 36, 2, '#c9f23d'); streamHost(x + 5, y, 2, true); }
    R(x + h, y, 118, 20, c0); R(x + h, y, 5, 32, kt.a); S0((g.num ? g.num + ' ' : '') + g.name, x + h + 11, y + 5, f0, g.name.length > 9 ? 1 : 2); R(x + h + 5, y + 20, 113, 12, c1); S0(g.own ? 'GOL CONTRA' : 'GOOOL  ' + g.min + ' MIN', x + h + 11, y + 23, f1, 1);
  }
}
const tvIntro = () => tvOn() && TV.t < 5 && M.half === 1 && !msg;
const tvOn = () => !!TV.st && !MG;
