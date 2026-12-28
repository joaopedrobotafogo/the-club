// ===== COBRANÇA VISTA DAS COSTAS DE QUEM BATE =====
// O mesmo desenho do jogo visto de cima (mesmos bonecos, tamanhos, estádio e luz), só que com o campo virado: o gol fica no alto da tela e quem bate, de costas, embaixo.
// Para isso existe um segundo estádio com o campo em pé, e durante o desenho todo mundo é virado para essa posição e depois devolvido: o motor nunca vê nada disso.
let COSTA = 0, CST = null;                   // COSTA = lado do ataque (1 ou -1) enquanto a cena virada está valendo; 0 = cena normal
const kvTela = () => M && M.kv && M.kv.me;        // só quem bate (ou uma pessoa no gol) vê a tela da cobrança; os outros seguem no jogo normal
const naCosta = () => running && !rep && M && M.kv && M.kv.me === 'tk';
function trocaCena(d) {
  const o = { bg, crowd, crowdP, OX, OY, lados, ladoP, TOP, FX, BANCO, cam }; bg = CST.bg; crowd = CST.crowd; crowdP = CST.crowdP; OX = CST.OX; OY = CST.OY; lados = CST.lados; ladoP = CST.ladoP; TOP = CST.TOP; FX = CST.FX; BANCO = CST.BANCO; cam = CST.cam;
  o.de = CST.de; CST = o; [HX, HZ] = [HZ, HX]; COSTA = d;
}
// monta o estádio virado uma vez por estádio (enquanto o juiz marca a falta)
function preparaCosta() {
  if (CST && CST.de === bg) return; const de = bg; CST = { cam: { x: 0, y: 0, sh: 0, rx: 0, ry: 0 }, TOP, FX, OX, OY, de }; trocaCena(1); try { buildStadium(); } finally { trocaCena(0); } CST.de = de;
}
function comCosta(fn) {
  preparaCosta(); const kv = M.kv, d = kv.d, vira = o => { const x = o.x, z = o.z; o.x = z * d; o.z = -x * d; }, novo = o => { const q = { ...o }; vira(q); return q; };
  if (M.state === 'set' && !kv.run && (!kpv || kpv.kv !== kv || tick % 3 === 0)) { kpv = [0, 1].map(c => kvSolve(kv, kv.ax + kv.sx, kv.ay + kv.sy, c, null).path); kpv.kv = kv; }      // a conta da mira usa o campo de verdade
  const gd = [...P, ball].map(o => [o, o.x, o.z, o.vx, o.vz, o.yaw]), g0 = { trail, fx, pops, ghosts, bulge, enc, solta, marks };
  for (const [o] of gd) { vira(o); const a = o.vx, b = o.vz; o.vx = b * d; o.vz = -a * d; if (o !== ball) o.yaw -= d * Math.PI / 2; }
  trail = trail.map(([x, y, z]) => [z * d, y, -x * d]); fx = fx.map(f => f.conf || f.fw ? f : novo(f)); pops = pops.map(novo); ghosts = []; marks = []; if (bulge) bulge = novo(bulge); if (enc) enc = { ...enc, de: [enc.de[2] * d, enc.de[1], -enc.de[0] * d] };
  trocaCena(d); try { fn(); } finally { trocaCena(0); for (const [o, x, z, vx, vz, yaw] of gd) { o.x = x; o.z = z; o.vx = vx; o.vz = vz; if (o !== ball) o.yaw = yaw; } ({ trail, fx, pops, ghosts, bulge, marks } = g0); if (enc && g0.enc && enc.p === g0.enc.p) enc = g0.enc; else if (enc) { const [a, b, c] = enc.de; enc.de = [-c * d, b, a * d]; } if (solta && solta !== g0.solta) solta = [-solta[2] * d, solta[1], solta[0] * d]; }
}
function camCosta() {
  const kv = M.kv, lat = kv.bz * kv.d * PX, topo = OY - HZ * PZ - Math.round(GH * PY) - 8, pe = OY - kv.bx * kv.d * PZ + 26; cam.x = clamp(OX + lat * .5 - VW / 2, 0, Math.max(0, bg.width - VW)); cam.y = clamp((topo + pe) / 2 - VH * .5, 0, Math.max(0, bg.height - VH));
  if (bg.width < VW) cam.x = (bg.width - VW) / 2; const s = cam.sh = CST.cam.sh > 0 ? CST.cam.sh * 9 : 0; cam.rx = Math.round(cam.x + rnd(-s, s)); cam.ry = Math.round(cam.y + rnd(-s, s));
}
// gol de frente: fundo e lados da rede, travessão e traves
function golCosta(frente) {
  const h = Math.round(GH * PY), hb = Math.round(h * .72), y = wy(-HZ), x0 = wx(-GW / 2), x1 = wx(GW / 2), f = Math.round(1.8 * PZ), yb = y - f;
  if (frente) { R(x0 - 2, y - h - 1, x1 - x0 + 5, 4, OUT); for (const x of [x0, x1]) { R(x - 2, y - h - 1, 4, h + 2, OUT); R(x - 1, y - h, 2, h, '#f8fafc'); } R(x0 - 1, y - h, x1 - x0 + 2, 2, '#f8fafc'); R(x0, y - h + 2, 1, h - 2, '#c9d2de'); R(x1, y - h + 2, 1, h - 2, '#c9d2de'); return; }
  C.fillStyle = '#0a2a1455'; C.fillRect(x0, yb, x1 - x0, f); C.fillStyle = '#f2f6ff88';
  const p = (i, j, a, b) => { if ((i + j) % 3 && (i - j + 99) % 3) return; if (bulge) { const e = hyp(a - wx(bulge.x), b - (wy(bulge.z) - bulge.y * PY)); if (e < 16) b -= (1 - e / 16) * bulge.a * 6; } C.fillRect(Math.round(a), Math.round(b), 1, 1); }, w = x1 - x0;
  for (let i = 0; i <= w; i++) for (let j = 0; j <= hb; j++) p(i, j, x0 + i, yb - j);
  for (let i = 0; i <= w; i++) for (let j = 0; j <= 9; j++) p(i, j, x0 + i, lerp(y - h, yb - hb, j / 9));
  for (const x of [x0, x1]) for (let j = 0; j <= f; j++) for (let k = 0; k <= h; k += 1) if (k <= lerp(h, hb, j / f)) p(j, k, x, y - j - k);
  R(x0, yb - hb, w, 1, '#aab4c8');
}
function costaWorld() {
  const kv = M.kv, t = M.taker; camCosta(); const jump = excite > .3 ? Math.floor(time * 7) & 1 : Math.floor(time * 1.6) & 1;
  R(0, 0, VW, VH, '#0b1120'); C.drawImage(bg, -cam.rx, -cam.ry); C.drawImage(crowd[jump], -cam.rx, -cam.ry); drawLados(jump, false);
  if (excite > .5) for (let i = 0; i < 4; i++) if (Math.random() < .25) R(rnd(0, VW), rnd(0, TOP - 40) - cam.ry, 2, 2, '#fff');
  golCosta(false); ell(wx(t.x), wy(t.z), 9, 5, OUT); ell(wx(t.x), wy(t.z) - 1, 9, 5, '#47e584');
  if (LUZ.on) sombraSol(); else for (const p of P) { const x = wx(p.x), y = wy(p.z), k = p.dive ? 11 : 6 - Math.min(3, p.y * 2 | 0); ell(x + 1, y, k + 2, 4, '#12382a2e', true); ell(x + 1, y, k, 3, '#12382a4d', true); }
  ell(wx(ball.x), wy(ball.z), Math.max(1, 3 - ball.y * .5 | 0), 1, '#08240f77', true); maos();
  const L = P.map(p => [p.z, () => drawPlayer(p)]); L.push([enc ? enc.p.z + .12 : ball.z + .12, () => { drawTrail(); drawBall(); }], [-HZ, () => golCosta(true)]); L.sort((a, b) => a[0] - b[0]); for (const l of L) l[1](); ghosts.length = 0;
  if (M.state === 'set' && !kv.run) miraCosta(kv);
  for (const f of fx) { if (f.conf || f.fw) continue; const x = wx(f.x), y = wy(f.z) - f.y * PY, k = f.t / f.l; if (f.ring) { const r = Math.round(2 + f.r * k); C.globalAlpha = 1 - k; ell(x, Math.round(y - 2), r, Math.max(2, Math.round(r * .6)), f.c); C.globalAlpha = 1; } else R(x, y, k < .6 ? 2 : 1, k < .4 ? 2 : 1, f.c); }
  for (const p of pops) { const k = p.t / .9; C.globalAlpha = k > .7 ? (1 - k) / .3 : 1; str(p.s, wx(p.x), wy(p.z) - 42 - Math.round(Math.min(1, k * 3) * 10), p.c, p.k, 'c'); C.globalAlpha = 1; }
}
// mira: caminho do chute forte (amarelo) e do colocado (rosa) e o alvo no gol
function miraCosta(kv) {
  const d = kv.d, la = kv.ax + kv.sx, ly = kv.ay + kv.sy, len = [.75, .55, .35][CFG.level];
  for (const c of kv.ck >= 0 ? [kv.curl ? 1 : 0] : [1, 0]) { const p = kpv[c], n = Math.floor(p.length * len), o = Math.floor(time * 14) % 4; for (let i = 3 + o; i < n; i += 4) { const x = wx(p[i][2] * d), y = wy(-p[i][0] * d) - Math.round(p[i][1] * PY); R(x - 1, y - 1, 4, 4, OUT); R(x, y, 2, 2, c ? '#ff5ad0' : '#ffd23f'); } }
  const x = wx(la), y = wy(-HZ) - Math.round(ly * PY), ok = Math.abs(la) < GW / 2 && ly < GH, col = ok ? '#47e584' : '#ff4f7b'; ell(x, y, 6, 6, OUT); ell(x, y, 4, 4, OUT); ell(x, y, 5, 5, col); R(x - 1, y - 1, 3, 3, OUT); R(x, y, 1, 1, '#fff'); for (const [a, b] of [[7, 0], [-9, 0], [0, 7], [0, -9]]) R(x + a, y + b, a ? 3 : 1, a ? 1 : 3, col);
}
