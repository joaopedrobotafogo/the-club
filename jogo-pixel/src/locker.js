// ===== VESTIÁRIO DO INTERVALO: aparece para todo mundo dentro do jogo; o técnico escolhe a fala aqui mesmo =====
const LKT = { raca: ['Cobrar raça', 'Cada dividida é a última!'], calma: ['Pedir calma', 'Toca a bola, sem afobação.'], elogio: ['Elogiar o time', 'Continuem assim, tá lindo.'], bronca: ['Dar uma bronca', 'Vocês tão dormindo em campo!'], ataque: ['Ir pra cima', 'Todo mundo no ataque!'], fechar: ['Fechar a casinha', 'Linha baixa, ninguém passa.'] };
let LKB = null; FONT[','] ??= [0, 0, 0, 2, 4];
// ---------- bonecos do mini mundo: o desenho vem do próprio mundo (build.py copia o paintChar de public/mundo/index.html) ----------
const BONECO = (() => {
  const hex2rgb = h => { h = String(h || '#000000').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0); };
  function shade(h, f) { const c = hex2rgb(h).map(v => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)))); return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); }
  /*PAINTCHAR*/
  const CW = 20, CH = 28, cache = new Map();
  function outline(c) { const g = c.getContext('2d'), w = c.width, h = c.height, id = g.getImageData(0, 0, w, h), d = id.data, o = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 200) o[i] = 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (o[i] || d[i * 4 + 3] > 40) continue; if ((x > 0 && o[i - 1]) || (x < w - 1 && o[i + 1]) || (y > 0 && o[i - w]) || (y < h - 1 && o[i + w])) { d[i * 4] = 29; d[i * 4 + 1] = 20; d[i * 4 + 2] = 16; d[i * 4 + 3] = 255; } } g.putImageData(id, 0, 0); }
  // cabeça baixa: a cabeça desce 2 pixels (de lado vai 1 pra frente) e os olhos fecham olhando pro chão
  function baixa(c, g, L, side, b) {
    const t = mk(CW, 16); t.getContext('2d').drawImage(c, 0, 0, CW, 16, 0, 0, CW, 16); g.clearRect(0, 0, CW, 16); g.drawImage(t, side ? -1 : 0, 2);
    const P = (col, x, y, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(2 + x, 2 + y, w, h); };
    if (side) { P(L.skin, 2, 8 + b, 3, 4); P(L.skinD, 2, 9 + b, 2, 1); } else { P(L.skin, 4, 8 + b, 8, 4); P(L.skinD, 4, 9 + b, 2, 1); P(L.skinD, 10, 9 + b, 2, 1); P(L.skinD, 7, 11 + b, 2, 1); }
  }
  // dir: 0 de frente, 1 e 2 de lado (um é o espelho do outro), 3 de costas; fr: quadro da caminhada (0..3)
  function sheet(L, dir, fr, low) {
    const k = L.key + '|' + dir + fr + (low ? 'b' : ''); let c = cache.get(k); if (c) return c; if (cache.size > 500) cache.clear();
    c = mk(CW, CH); const g = c.getContext('2d'); paintChar(g, 2, 2, L, dir === 2 ? 1 : dir, fr); if (low && dir !== 3) baixa(c, g, L, dir !== 0, fr === 1 || fr === 3 ? 1 : 0); outline(c);
    if (dir === 2) { const m = mk(CW, CH), q = m.getContext('2d'); q.translate(CW, 0); q.scale(-1, 1); q.drawImage(c, 0, 0); c = m; }
    cache.set(k, c); return c;
  }
  const STY = { curto: 'short', espetado: 'short', topete: 'short', raspado: 'buzz', moicano: 'buzz', afro: 'afro', cacheado: 'afro', longo: 'long', careca: 'bald', degrade: 'buzz', risca: 'buzz', lado: 'short', franja: 'short', reto: 'flat', black_alto: 'flat', dreads: 'dread', trancas: 'dread', coque: 'bun', rabo: 'tail', mullet: 'long', ondulado: 'long' };
  const IDX = ['short', 'bald', 'buzz', 'long', 'short', 'short', 'afro'], cor = (v, arr, d) => typeof v === 'number' ? arr[v] || d : /^#[0-9a-f]{6}$/i.test(v || '') ? v : d;
  function look(skin, hair, style, outfit, key) {
    const sk = cor(skin, SKIN, '#c68642'), hc = cor(hair, HAIR, '#17131a'), st = typeof style === 'string' ? STY[style] || 'short' : IDX[style] || 'short';
    return { skin: sk, skinD: shade(sk, -.16), hair: hc, hairD: shade(hc, -.3), hairL: shade(hc, .25), style: st, outfit, acc: {}, key: [sk, hc, st, key].join('.') };
  }
  // jogador com o uniforme que o time está usando neste jogo (goleiro com o dele)
  function jogador(p) { const K = p.look.kit || KITS[CFG.kit[p.team]], sh = K.sh || '#f4f4f4', o = { top: 'jersey', c: K.a, cD: shade(K.a, -.2), collar: K.b, pants: sh, pantsD: shade(sh, -.18), len: 'short', socks: K.so || K.a, shoes: '#1b1b1b', ml: K.ml, mc: K.mc, pu: K.pu };
    if (K.pat === 'v') { o.pattern = 'stripes'; o.pc = K.b; } return look(p.look.skin, p.look.hair, (p.lk0 || {}).style ?? p.look.style, o, [K.a, K.b, sh, o.socks, K.pat, K.ml, K.mc, K.pu].join()); }
  // técnico de agasalho escuro com a cor do time por dentro
  function tecnico(c, K) { const lk = (c.src && c.src.look) || {}, o = { top: 'jacket', c: '#232b3d', cD: '#1a2030', inner: K.a, pants: '#1a2030', pantsD: '#121826', len: 'long', shoes: '#15151c' };
    return look(c.look.skin, c.look.hair, lk.style ?? c.look.style, o, 'tec' + K.a); }
  return { sheet, jogador, tecnico, CW, CH };
})();
const lkWrap = (s, w, k) => { const n = Math.max(8, Math.floor(w / (4 * k))), out = []; let l = ''; for (const q of String(s).split(/\s+/)) { if (l && (l + ' ' + q).length > n) { out.push(l); l = q; } else l = l ? l + ' ' + q : q; } if (l) out.push(l); return out; };
// camisa pendurada no cabide: mangas, gola em V, padrão do uniforme, sombra e número
function camisa(g, cx, y, W, H, K, num, gk) {
  const r = (x, yy, w, h, c) => R(Math.round(x), Math.round(yy), Math.round(w), Math.round(h), c, g), x0 = cx - (W >> 1), sl = Math.max(2, Math.round(W * .2)), sh = Math.round(H * (gk || K.ml ? .72 : .34)), nw = Math.max(3, Math.round(W * .3)), dk = shade(K.a, .78);
  r(cx - 1, y - 7, 2, 4, '#c9d2de'); r(cx, y - 8, 2, 1, '#c9d2de'); r(x0 - 2, y - 2, W + 4, 2, '#b98549');                          // gancho e cabide
  const body = (c, o) => { r(x0 - o, y - o, W + 2 * o, H + 2 * o, c); for (let k = 0; k < sl; k++) { r(x0 - 1 - k - o, y + k - o, 1 + 2 * o, sh + 2 * o, c); r(x0 + W + k - o, y + k - o, 1 + 2 * o, sh + 2 * o, c); } };
  body(OUT, 1); body(K.a, 0); if (K.mc && K.mc !== K.a) for (let k = 0; k < sl; k++) { r(x0 - 1 - k, y + k, 1, sh, K.mc); r(x0 + W + k, y + k, 1, sh, K.mc); }
  const pat = K.pat, b = K.b, c3 = K.c || b;
  if (pat === 'v') for (let q = x0 + 2; q < x0 + W - 1; q += 4) r(q, y, 2, H, b);
  else if (pat === 'h') for (let q = y + 3; q < y + H - 1; q += 4) r(x0, q, W, 2, b);
  else if (pat === 'metade') r(cx, y, W - (cx - x0), H, b);
  else if (pat === 'peito') r(x0, y + Math.round(H * .32), W, Math.max(2, Math.round(H * .2)), b);
  else if (pat === 'diag') for (let k = 0; k < W; k++) r(x0 + k, y + Math.round(k * H / W) - 1, 1, 3, b);
  else if (pat === 'xad') for (let q = 0; q < W; q += 3) for (let u = 0; u < H; u += 3) if ((q + u) / 3 & 1) r(x0 + q, y + u, 3, 3, b);
  else if (pat === 'tv') { r(x0 + W / 3, y, W / 3, H, b); r(x0 + 2 * W / 3, y, W - 2 * Math.round(W / 3), H, c3); }
  else if (pat === 'th') { r(x0, y + H / 3, W, H / 3, b); r(x0, y + 2 * H / 3, W, H - 2 * Math.round(H / 3), c3); }
  r(x0 + W - 2, y + 1, 2, H - 1, dk); r(x0, y + H - 2, W, 2, dk); for (let k = 0; k < sl; k++) r(x0 + W + k, y + k + sh - 2, 1, 2, K.ml && K.pu || b), r(x0 - 1 - k, y + k + sh - 2, 1, 2, K.ml && K.pu || b);   // sombra, barra e punhos
  r(cx - (nw >> 1), y, nw, 2, '#0e1424'); for (let k = 0; k < 3; k++) { r(cx - (nw >> 1) + k, y + k, 1, 1, b); r(cx + (nw >> 1) - 1 - k, y + k, 1, 1, b); } r(cx - (nw >> 1) - 1, y, 1, 1, b); r(cx + (nw >> 1), y, 1, 1, b);   // gola em V
  if (pat === 'gola') r(x0, y + 1, W, 1, b);
  const nz = W >= 22 ? 2 : 1; str(num, cx, y + Math.round(H * .3) + (nz > 1 ? 0 : 1), K.num || '#fff', nz, 'c', g);
}
// parede, armários com a camisa de cada um, banco e prancheta: desenhado uma vez só
function lkBack(L, h, G, kit) {
  const key = [VW, VH, h, kit.a, kit.b, kit.ml, kit.mc, kit.pu, G.dx, L.map(p => p.lk).join()].join('|'); if (LKB && LKB.key === key) return LKB.c; const c = mk(VW, VH), g = c.getContext('2d'), r = (x, y, w, h, q) => R(x, y, w, h, q, g), { fy, x0, cw, Z } = G;
  r(0, 0, VW, VH, '#1a2338'); r(0, 0, VW, fy, '#2c3854'); for (let y = 0, i = 0; y < fy; y += 12, i++) { r(0, y, VW, 1, '#27324b'); for (let x = i & 1 ? 12 : 0; x < VW; x += 24) r(x, y, 1, 12, '#27324b'); }
  r(0, fy - Math.round(Z * 3), VW, Math.round(Z * 3), kit.a); r(0, fy - Math.round(Z * 3) - 2, VW, 2, kit.b); r(0, fy - 2, VW, 2, '#141b2b');
  for (let y = fy, i = 0; y < VH; y += 14, i++) for (let x = -14 + (i & 1) * 14; x < VW; x += 28) { r(x, y, 14, 14, '#222d47'); r(x + 14, y, 14, 14, '#1e2840'); } r(0, fy, VW, 3, '#141b2b');
  // armários: cabine de madeira e metal, plaquinha com o nome na cor do time, camisa no cabide logo acima da cabeça de cada um
  const head = G.feet - Math.round(27 * Z), ty = Math.max(28, head - Math.round(Z * 26) - 18), lh = fy - ty - Math.round(Z * 3) - 2, wood = '#8a6238';   // cabine baixa: só um pouco acima da cabeça
  { const nm = clean5(kit.n || ''), sp = ty - 26, k = sp > 60 ? 4 : sp > 40 ? 3 : 2, mx = x0 + (VW - x0 - 6) / 2, my = 24 + Math.round((sp - 6 * k) / 2); if (nm && sp > 24) { str(nm, mx + k, my + k, '#0e1424', k, 'c', g, false); str(nm, mx, my, kit.a, k, 'c', g, false); r(Math.round(mx - 30), my + 7 * k + 2, 60, 2, kit.b); } }   // nome do clube pintado na parede
  L.forEach((p, i) => { const x = Math.round(x0 + i * cw), w = Math.floor(cw) - 2, K = p.look.kit, ph = 11, top = ty + ph + 3;
    r(x, ty, w, lh, OUT); r(x + 1, ty + 1, w - 2, lh - 2, '#5d6f94'); r(x + 1, ty + 1, 1, lh - 2, '#8397bf'); r(x + w - 2, ty + 1, 1, lh - 2, '#3d4a66');                // estrutura de metal
    r(x + 3, top, w - 6, lh - ph - 5, '#1b2540'); for (let q = x + 6; q < x + w - 4; q += 4) r(q, top, 1, lh - ph - 5, '#212c4a'); r(x + 3, top, w - 6, 3, '#0e1424');   // fundo com ripas e sombra
    r(x + 2, ty + 2, w - 4, ph, kit.a); r(x + 2, ty + 2, w - 4, 1, shade(kit.a, 1.3)); r(x + 2, ty + ph + 1, w - 4, 2, wood); r(x + 2, ty + ph + 1, w - 4, 1, '#b98549');        // plaquinha e prateleira
    r(x + 4, ty + 3, w - 8, ph - 2, '#0b1120aa'); str(clean5(p.name).slice(0, Math.max(3, (w - 8) >> 2)), x + (w >> 1), ty + 4, p.hu ? '#ffd23f' : '#ffffff', 1, 'c', g, false);
    const sw = Math.max(9, Math.min(Math.round((w - 10) / 1.45), Math.round(Z * 11))), sh = Math.round(sw * .92), sy = Math.round(Math.max(top + 9, top + (head - top) * .5 - sh));   // no meio da cabine, um pouco abaixo de onde ficava
    camisa(g, x + (w >> 1), sy, sw, sh, K, p.num, p.gk); });
  // porta por onde o técnico entra (a folha da porta é desenhada a cada quadro, para abrir)
  const { dx, dy, dw, dh } = G; r(dx - 4, dy - 4, dw + 8, dh + 4, OUT); r(dx - 3, dy - 3, dw + 6, dh + 3, '#6b4a2a'); r(dx - 3, dy - 3, dw + 6, 1, '#8a6238'); r(dx, dy, dw, dh, '#05070d'); r(dx, dy + dh - 4, dw, 4, '#141a2a');
  r(dx + (dw >> 1) - 6, dy - 11, 12, 6, '#0b1120'); r(dx + (dw >> 1) - 5, dy - 10, 10, 4, '#47e584');
  LKB = { key, c }; return c;
}
const clean5 = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
// prancheta tática na parede (separada do fundo: treme e racha quando o técnico dá o soco)
function lkBoard(bx, by, bw, bh, crack) {
  R(bx - 3, by - 3, bw + 6, bh + 6, OUT); R(bx - 2, by - 2, bw + 4, bh + 4, '#c9b184'); R(bx, by, bw, bh, '#2f8a42'); R(bx + 3, by + 3, bw - 6, 1, '#dff2e0'); R(bx + 3, by + bh - 4, bw - 6, 1, '#dff2e0'); R(bx + 3, by + 3, 1, bh - 6, '#dff2e0'); R(bx + bw - 4, by + 3, 1, bh - 6, '#dff2e0'); R(bx + (bw >> 1), by + 3, 1, bh - 6, '#dff2e0');
  for (const [u, v, q] of [[.16, .5, 0], [.3, .27, 0], [.3, .72, 0], [.45, .5, 0], [.62, .3, 1], [.66, .7, 1], [.84, .5, 1]]) { const x = bx + Math.round(bw * u), y = by + Math.round(bh * v); if (q) str('X', x, y - 2, '#ffd23f', 1, 'c', C, false); else R(x - 2, y - 2, 4, 4, '#fff'); } for (let i = 0; i < 6; i++) R(bx + bw * (.48 + i * .05), by + bh * (.46 - i * .05), 2, 2, '#ff5ad0');
  if (crack) { const x = bx + bw - 3, y = by + (bh >> 1); for (const [a, l] of [[2.7, .55], [3.35, .4], [2.2, .3], [3.85, .28], [3.05, .7]]) for (let i = 0; i < l * bw; i++) R(Math.round(x + Math.cos(a) * i), Math.round(y + Math.sin(a) * i + Math.sin(i * .8) * 1.2), 1, 1, '#0b1a10'); }
}
let LKS = null;   // o soco já fez barulho neste intervalo
// o = { team, coach, talk: [chave, efeito, frase] | null, left, h (altura livre), info, t (desde a fala), t0 (desde que o vestiário abriu), id }
// o técnico entra pela porta: vencendo, normal; empatando, de cabeça baixa; perdendo, vai até a prancheta e dá um soco nela
function lkDraw(o) {
  const L = T[o.team].slice(0, 11), kit = KITS[CFG.kit[o.team]], h = Math.max(70, o.h), x0 = Math.round(VW * (L.length > 8 ? .23 : .28)), cw = (VW - x0 - 6) / L.length;
  const PS = Math.max(1, Math.round(Math.min((cw - 3) / 17, h / 78) * 2) / 2), CS = PS, Z = PS, feet = Math.round(h - 6), fy = Math.round(feet - PS * 7);
  const dw = Math.round(17 * CS + 8), dh = Math.min(fy - 34, Math.round(28 * CS + 6)), dx = Math.round(x0 - dw - 8), dy = fy - dh, G = { fy, x0, cw, Z, feet, dx, dy, dw, dh };
  C.drawImage(lkBack(L, h, G, kit), 0, 0); const tk = o.talk, e = tk ? +tk[1] || 0 : 0, up = tk && e > .5 && o.t > 1.4, sad = tk && e < -.5;
  const spr = (c, x, y, s) => C.drawImage(c, Math.round(x - 10 * s), Math.round(y - 26 * s), BONECO.CW * s, BONECO.CH * s), sh = (x, y, w) => ell(Math.round(x), Math.round(y), Math.round(w), Math.max(1, Math.round(w * .3)), '#0a1020aa', true);
  // placar do intervalo decide a entrada do técnico
  const me = M.score[o.team], ot = M.score[1 - o.team], res = me > ot ? 1 : me < ot ? -1 : 0, t = o.t0 ?? 99, sp = (res > 0 ? 30 : res < 0 ? 46 : 15) * CS, angry = tk && (tk[0] === 'bronca' || tk[0] === 'raca' || tk[0] === 'ataque');
  const qx = 6, qw = Math.max(30, dx - 18), qh = Math.round(Math.min(qw * .62, (fy - 30) * .62)), hand = fy + 3 * CS - 14 * CS, qy = Math.round(clamp(hand - qh / 2, 28, fy - qh - 4));
  const A = [dx + dw / 2, fy - 1], B = [qx + qw + 7 * CS, fy + 3 * CS], F = [Math.round(Math.max(qx + 10 * CS, x0 * .45)), h - 4], T0 = .45, seg = (p, q, t0) => ({ p, q, t0, d: Math.max(.2, hyp(q[0] - p[0], q[1] - p[1]) / sp) });
  let w1, w2 = null, tP = 0; if (res < 0) { w1 = seg(A, B, T0); tP = w1.t0 + w1.d; w2 = seg(B, F, tP + 1.4); } else w1 = seg(A, F, T0);
  const tA = w2 ? w2.t0 + w2.d : w1.t0 + w1.d, tImp = tP + .32, hit = res < 0 && t >= tImp, shk = hit ? Math.max(0, 1 - (t - tImp) / .6) : 0;
  if (hit && t < tImp + .5 && LKS !== o.id) { LKS = o.id; sfx('tackle', 1); sfx('save', 1); }
  // porta abrindo
  const op = clamp((t - .05) / .3, 0, 1), lw = Math.max(2, Math.round(dw * (1 - op * .82))); R(dx, dy, lw, dh, '#8a6238'); R(dx + lw - 2, dy, 2, dh, '#5b3f22'); if (lw > 8) R(dx + lw - 6, dy + (dh >> 1), 2, 3, '#ffd23f');
  lkBoard(qx + Math.round(Math.sin(t * 70) * 3 * shk), qy + Math.round(Math.cos(t * 55) * 2 * shk), qw, qh, hit);
  // técnico
  let cx = A[0], cy = A[1], dir = 0, fr = 0, punch = 0; const show = t >= T0 - .1;
  const walk = (s, u) => { cx = lerp(s.p[0], s.q[0], u); cy = lerp(s.p[1], s.q[1], u); const ex = s.q[0] - s.p[0], ey = s.q[1] - s.p[1]; dir = Math.abs(ex) > Math.abs(ey) * 1.1 ? (ex < 0 ? 1 : 2) : ey < 0 ? 3 : 0; fr = Math.floor(t * (res > 0 ? 7 : res < 0 ? 11 : 4.5)) & 3; };
  if (t >= w1.t0 && t < w1.t0 + w1.d) walk(w1, (t - w1.t0) / w1.d);
  else if (w2 && t >= w1.t0 + w1.d && t < w2.t0) { cx = B[0]; cy = B[1]; dir = 1; const k = t - tP; punch = k < .32 ? -1 : k < .75 ? 1 : 0; if (punch < 0) cx += Math.round(k / .32 * 3 * CS); }
  else if (w2 && t >= w2.t0 && t < tA) walk(w2, (t - w2.t0) / w2.d);
  else if (t >= tA) { cx = F[0]; cy = F[1]; if (tk) cy -= (Math.floor(time * (angry ? 9 : 5)) & 1) * CS; }
  const lowHead = res === 0 && !(tk && t >= tA);
  if (show) { if (!o.coach.bon || o.coach.bonK !== kit.a) { o.coach.bonK = kit.a; o.coach.bon = BONECO.tecnico(o.coach, kit); }
    const inDoor = t < w1.t0 + .25; if (inDoor) { C.save(); C.beginPath(); C.rect(dx, dy, dw, dh + 40); C.clip(); }
    sh(cx, Math.round(cy), CS * 6); spr(BONECO.sheet(o.coach.bon, dir, fr, lowHead), cx, Math.round(cy), CS); if (inDoor) C.restore();
    if (punch > 0) { const hy = Math.round(cy - 13 * CS), x1 = qx + qw + 1, x2 = Math.round(cx - 3 * CS); R(x1 + 2 * CS, hy - 1, Math.max(0, x2 - x1 - 2 * CS), 2 * CS + 2, OUT); R(x1 + 2 * CS, hy, Math.max(0, x2 - x1 - 2 * CS), 2 * CS, '#232b3d'); R(x1 - 1, hy - CS - 1, 3 * CS + 2, 3 * CS + 2, OUT); R(x1, hy - CS, 3 * CS, 3 * CS, o.coach.bon.skin); }
    if (hit && t < tImp + .45) { const k = (t - tImp) / .45, X = qx + qw - 2, Y = Math.round(cy - 13 * CS); C.globalAlpha = 1 - k; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, r0 = 4 + k * 10, r1 = r0 + 5; for (let j = r0; j < r1; j++) R(Math.round(X + Math.cos(a) * j), Math.round(Y + Math.sin(a) * j), 2, 2, i & 1 ? '#ffd23f' : '#fff'); } str('POW!', X, Y - 22 - Math.round(k * 6), '#ffd23f', 2, 'c'); C.globalAlpha = 1; } }
  // jogadores em pé na frente dos armários, com o uniforme do jogo (o capitão é o da escalação; sem ele, o camisa 10 ou o primeiro de linha)
  const cap = L.find(p => o.capPid && p.pid === o.capPid) || L.find(p => !p.gk && p.num === 10) || L.find(p => !p.gk) || L[0]; let capX = 0, capY = 0;
  L.forEach((p, i) => { const x = x0 + (i + .5) * cw; let y = feet, f = 0, lo = sad, d = 0;
    if (up) { y -= Math.round(Math.abs(Math.sin(time * 7 + i * .9)) * 4 * PS); f = Math.floor(time * 7 + i) & 1 ? 1 : 3; }
    else if (hit && t < tImp + .3) y -= PS * 2;                       // levam um susto com o soco
    else if (show && t < tA) d = i < 2 ? 1 : 0;                       // os da ponta olham o técnico entrando
    if (!p.bon || p.bonK !== p.lk) { p.bonK = p.lk; p.bon = BONECO.jogador(p); }
    sh(x, feet, PS * 6); spr(BONECO.sheet(p.bon, d, f, lo), x, y, PS);
    if (p === cap) { R(Math.round(x - 6 * PS), Math.round(y - 10 * PS), Math.max(1, Math.round(PS)), Math.round(2 * PS), '#ffd23f'); capX = x; capY = Math.round(y - 27 * PS); }   // braçadeira
    if (p === M.ctrl) { const q = Math.round(y - PS * 30 - Math.abs(Math.sin(time * 4)) * 3); R(x - 4, q, 8, 3, OUT); R(x - 3, q, 6, 2, '#47e584'); R(x - 1, q + 2, 2, 2, '#47e584'); } });
  const cz = CS, ready = t >= tA;
  // faixa de cima
  R(0, 0, VW, 21, '#0b1120'); R(0, 21, VW, 2, kit.a); str('INTERVALO', 8, 6, '#ffd23f', 2); const s0 = KITS[CFG.kit[0]].s, s1 = KITS[CFG.kit[1]].s; str(`${s0} ${M.score[0]} X ${M.score[1]} ${s1}`, VW / 2, 6, '#fff', 2, 'c'); if (!tk && o.left != null) str(o.left + 'S', VW - 8, 6, o.left < 6 ? '#ff4f7b' : '#47e584', 2, 'r');
  // balão do técnico
  if (o.cap && ready) { const k = VW > 420 ? 2 : 1, txt = lkWrap(clean5(o.cap), Math.min(VW - 20, 360) - 16, k), w = Math.max(...txt.map(q => q.length)) * 4 * k + 16, bh = txt.length * 7 * k + 18, pop = Math.min(1, (t - tA) / .18), H = Math.round(bh * pop), bx = Math.round(clamp(capX - w / 2, 4, VW - w - 4)), by = Math.max(26, capY - bh - 10);
    R(bx - 2, by - 2, w + 4, H + 4, OUT); R(bx, by, w, H, '#eef2f8'); if (pop >= 1) { for (let i = 0; i < 6; i++) { R(Math.round(capX) - 3 + (i >> 1), by + bh + 1 + i, 7 - i, 1, OUT); if (i < 5) R(Math.round(capX) - 2 + (i >> 1), by + bh + i, 5 - i, 1, '#eef2f8'); }
      str('CAPITAO ' + clean5(cap.name), bx + 8, by + 5, '#5a6784', 1, 'l', C, false); txt.forEach((q, i) => str(q, bx + 8, by + 13 + i * 7 * k, '#15151c', k, 'l', C, false)); } }
  if (tk || o.info) {
  const k = VW > 420 ? 2 : 1, bw = Math.min(VW - x0 - 12, 420), txt = tk ? lkWrap(clean5(tk[2] || LKT[tk[0]] && LKT[tk[0]][1] || ''), bw - 16, k) : lkWrap(clean5(o.info), bw - 16, k), tkz = k, w = Math.max(...txt.map(s => s.length)) * 4 * tkz + 16, bh = txt.length * 7 * tkz + (tk ? 18 : 10), bx = Math.round(F[0] + 8 * CS), by = Math.max(28, Math.round(F[1] - CS * 34)), pop = ready ? Math.min(1, Math.min(o.t, t - tA) / .18) : 0, H = Math.round(bh * pop);
  if (pop > 0) { R(bx - 2, by - 2, w + 4, H + 4, OUT); R(bx, by, w, H, '#eef2f8'); for (let i = 0; i < 7; i++) { R(bx - 2 - i, by + 8, 1, 9 - i, OUT); if (i < 6) R(bx - i, by + 9, 1, 7 - i, '#eef2f8'); } }
  if (pop >= 1) { if (tk) str(o.coach.name, bx + 8, by + 5, '#5a6784', 1, 'l', C, false); txt.forEach((s, i) => str(s, bx + 8, by + (tk ? 13 : 6) + i * 7 * tkz, '#15151c', tkz, 'l', C, false)); }
  }
  if (tk && o.t > 1) { const s = e > .5 ? `TIME MOTIVADO +${Math.round(e)}%` : e < -.5 ? `TIME ABALADO ${Math.round(e)}%` : 'O TIME OUVIU', q = s.length * 4 * k + 12, x = VW - q - 8, y = Math.min(h, VH) - 8 * k - 8; R(x - 2, y - 2, q + 4, 8 * k + 8, OUT); R(x, y, q, 8 * k + 4, e > .5 ? '#47e584' : e < -.5 ? '#ff4f7b' : '#c6d0e4'); str(s, x + q / 2, y + 3 + (k > 1 ? 1 : 0), OUT, k, 'c', C, false); }
}
