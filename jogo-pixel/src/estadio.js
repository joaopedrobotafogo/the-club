// ---------- ESTILOS DE ESTÁDIO ----------
// padrao = o de sempre · olimpico = pista de atletismo em volta do campo · argentino = alambrado e torcida colados no gramado.
// Quadra e treinos usam sempre o padrão. Tudo é pintado uma vez só, no fundo do estádio: não pesa durante o jogo
const ESTADIOS = ['padrao', 'olimpico', 'argentino'];
let ESTADIO = (/[?&]estadio=(padrao|olimpico|argentino)/.exec(location.search) || [])[1] || 'padrao';
const estilo = () => semBanco() ? 'padrao' : ESTADIO;
// medidas em pixels do desenho. fx = da lateral de cima até as placas; mx = dos lados, até a arquibancada; emb = embaixo
const MEDIDAS = { padrao: { fx: 30, mx: 78, emb: 62 }, olimpico: { fx: 79, mx: 134, emb: 114 }, argentino: { fx: 30, mx: 50, emb: 50 } };
const PISTA = { x: 61, cima: 52, baixo: 46, raias: 6, lx: 11, ly: 8, a: 108, b: 74 };      // folga até o campo, raias e curva dos cantos
function pistaAtletismo(g, W, H) {
  const c = mk(W, H), q = c.getContext('2d'), fw = HX * PX, fh = HZ * PZ, cy = OY + (PISTA.baixo - PISTA.cima) / 2, hx = fw + PISTA.x, hy = fh + (PISTA.cima + PISTA.baixo) / 2;
  // retângulo de cantos redondos, linha por linha: k raias para fora, i pixels para dentro
  const forma = (k, i, cor) => {
    const A = hx + k * PISTA.lx - i * 2, B = hy + k * PISTA.ly - i, a = PISTA.a + k * PISTA.lx - i * 2, b = PISTA.b + k * PISTA.ly - i; if (cor) q.fillStyle = cor; else q.globalCompositeOperation = 'destination-out';
    for (let y = Math.ceil(-B); y < B; y++) { const v = Math.max(0, Math.abs(y + .5) - (B - b)) / b, w = Math.round(A - a + a * Math.sqrt(Math.max(0, 1 - v * v))); q.fillRect(Math.round(OX) - w, Math.round(cy) + y, w * 2, 1); }
    q.globalCompositeOperation = 'source-over';
  };
  const n = PISTA.raias; forma(n + .35, 0, '#6f4238');
  for (let k = n; k > 0; k--) { forma(k, 0, '#efd9cb'); forma(k, 1, k & 1 ? '#a4604f' : '#9b5848'); }
  forma(0, 0, '#efd9cb'); forma(0, 1, null);
  // granulado do piso
  let sd = 19; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647; q.globalCompositeOperation = 'source-atop'; for (let i = 0; i < W * H / 60; i++) R(rn() * W | 0, rn() * H | 0, 1 + (rn() * 2 | 0), 1, rn() < .5 ? '#7a3c2f40' : '#c98a7638', q); q.globalCompositeOperation = 'source-over';
  // reta de baixo: largada e chegada quadriculada, com o número de cada raia
  const y0 = Math.round(cy + hy), X = Math.round(OX + fw * .42); for (let y = 0; y < n * PISTA.ly; y++) for (let x = 0; x < 6; x++) R(X + x, y0 + y, 1, 1, (x >> 1) + (y >> 1) & 1 ? '#ffffff' : '#22222a', q);
  for (let k = 0; k < n; k++) { str(k + 1, X + 12, y0 + k * PISTA.ly + 2, '#fff2e8', 1, 'l', q, false); str(k + 1, Math.round(OX - fw * .42), y0 + k * PISTA.ly + 2, '#fff2e8', 1, 'l', q, false); } R(Math.round(OX - fw * .42) + 8, y0, 2, n * PISTA.ly, '#ffffff', q);
  const yt = Math.round(cy - hy) - n * PISTA.ly; for (const f of [-.55, .55]) R(Math.round(OX + fw * f), yt, 2, n * PISTA.ly, '#ffffff', q);
  g.drawImage(c, 0, 0);
}
// placas de pé, na frente da arquibancada de cada lado, viradas para o campo
function placasLado(g, W, y0, y1) {
  const ids = ['clubgram', 'coca', 'youtube', 'theclub', 'pepsi', 'netflix', 'clubshop', 'espn', 'clubfy', 'disney'];
  for (const s of [-1, 1]) { g.save(); g.translate(s < 0 ? PROF : W - PROF, s < 0 ? y1 : y0); g.rotate(s * Math.PI / 2); fileira(g, 0, y1 - y0, 0, ids); g.restore(); }
}
// distância (em pixels) de um ponto até uma beirada de canto redondo: dx, dy = quanto ele passou do começo da curva; a, b = raios. Positivo = para fora
function foraDaCurva(dx, dy, a, b) {
  if (dx <= 0) return dy - b; if (dy <= 0) return dx - a; const f = Math.hypot(dx / a, dy / b); return (f - 1) * f / Math.hypot(dx / a / a, dy / b / b);
}
// olímpico: as placas dão a volta no campo por dentro da pista, sem emenda, inclusive nas curvas; só abrem na saída do túnel
function placasOlimpico(g) {
  const fw = HX * PX, fh = HZ * PZ, A = PISTA.a - 4, B = PISTA.b - 4, ini = BX + 54, X = x => Math.round(OX + x), Y = y => Math.round(OY + y);
  const rx = fw + PISTA.x - PISTA.a, ct = -(fh + PISTA.cima - PISTA.b), cb = fh + PISTA.baixo - PISTA.b, yt = Y(ct) - B, yb = Y(cb) + B - 15;      // fim das retas e centro das curvas
  const x0 = X(-rx), x1 = X(rx), y0 = Y(ct), y1 = Y(cb), chao = (x, y, w) => R(x, y, w, 3, '#0a2a1866', g);
  if (COSTA) chao(x0, yt + 15, x1 - x0); else { chao(x0, yt + 15, X(-30) - x0); chao(X(30), yt + 15, x1 - X(30)); } chao(x0, yb + 15, x1 - x0);
  if (!COSTA) for (const s of [-1, 1]) { const a = s < 0 ? X(-ini) : X(30); R(a, yt, ini - 30, 15, '#101828', g); R(a, yt, ini - 30, 1, '#2a3853', g); }      // painel liso atrás dos bancos
  if (COSTA) fileira(g, x0, x1, yt, AD_DIR); else { fileira(g, x0, X(-ini), yt, AD_ESQ, true); fileira(g, X(ini), x1, yt, AD_DIR); } fileira(g, x0, x1, yb, ['fut7', 'coca', 'disney', 'clubfy', 'theclub', 'espn', 'youtube', 'pepsi', 'clubbank', 'netflix', 'ge', 'clubgram']);
  for (const s of [-1, 1]) { g.save(); g.translate(s < 0 ? x0 - A : x1 + A, s < 0 ? y1 : y0); g.rotate(s * Math.PI / 2); fileira(g, 0, y1 - y0, 0, ['coca', 'theclub', 'youtube', 'espn', 'clubgram']); g.restore(); }
  // curvas: a placa é desenhada reta e depois dobrada no arco
  const N = 400, L = [0]; for (let i = 1; i <= N; i++) { const p = (i - 1) / N * Math.PI / 2, q = i / N * Math.PI / 2; L[i] = L[i - 1] + Math.hypot((A - 7) * (Math.cos(q) - Math.cos(p)), (B - 7) * (Math.sin(q) - Math.sin(p))); }
  const T = Math.round(L[N]);
  [[-1, -1, 'pepsi'], [1, -1, 'clubshop'], [-1, 1, 'clubgram'], [1, 1, 'coca']].forEach(([sx, sy, id]) => {
    const f = mk(T, 15), fg = f.getContext('2d'); fileira(fg, 0, T, 0, [id]); const S = fg.getImageData(0, 0, T, 15).data, cx = sx < 0 ? x0 : x1, cy = sy < 0 ? y0 : y1;
    const im = mk(A, B), ig = im.getContext('2d'), I = ig.createImageData(A, B);
    for (let y = 0; y < B; y++) for (let x = 0; x < A; x++) {
      const dx = sx < 0 ? A - x - .5 : x + .5, dy = sy < 0 ? B - y - .5 : y + .5, t = Math.floor(-foraDaCurva(dx, dy, A, B)); if (t < 0 || t > 14) continue;
      const l = L[Math.round(Math.atan2(dy / B, dx / A) / (Math.PI / 2) * N)], u = clamp(Math.floor(sx < 0 ? l : T - l), 0, T - 1), j = ((sy < 0 ? t : 14 - t) * T + u) * 4, o = (y * A + x) * 4; I.data[o] = S[j]; I.data[o + 1] = S[j + 1]; I.data[o + 2] = S[j + 2]; I.data[o + 3] = 255;
    }
    ig.putImageData(I, 0, 0); g.drawImage(im, sx < 0 ? cx - A : cx, sy < 0 ? cy - B : cy);
  });
}
// MURETA de concreto entre a torcida e a pista, só no olímpico: 14 px, dos quais 8 na frente da primeira fila. f(ao longo, da torcida para o campo, comprimento, espessura, cor)
const MURETA = 14;
function mureta(f, n) {
  f(0, 0, n, MURETA, '#a3aec1'); f(0, 0, n, 3, '#dbe2ec'); f(0, 3, n, 1, '#717d95'); f(0, 9, n, 1, '#95a1b5'); f(0, 12, n, 2, '#56627b');
  for (let a = 30; a < n; a += 32) { f(a, 3, 1, 9, '#717d95'); f(a + 1, 3, 1, 9, '#b9c3d3'); }
}
// ARQUIBANCADAS ATRÁS DOS GOLS: PROF pixels de fundura. É a mesma arquibancada de cima fazendo a curva: mesma grade de torcedores, e os degraus dão a volta no canto.
// O desenho de cada lado vai do alto do estádio até embaixo e cobre o canto. Dois desenhos por lado (a torcida pula junto com a de cima)
const PROF = 156; let lados = null, ladoP = null;      // ladoP = o lado da casa antes de os papéis do mosaico subirem
function torcedor(q, x, y, fr, rn, k, cheio) {
  const u = rn(), a = rn(), e = rn(), jp = rn(), j = fr && jp < .55 ? -1 : 0; if (u > cheio) return; const cor = u < .5 ? k.a : u < .72 ? k.b : u < .86 ? '#dfe5ee' : '#39445e', pele = SKIN[a * 6 | 0];
  R(x, y + j, 3, 2, pele, q); R(x, y - 1 + j, 3, 1, HAIR[e * 5 | 0], q); R(x - (e < .5 ? 1 : 0), y + 2 + j, 4, 4, cor, q); R(x + 2, y + 2 + j, 1, 4, shade(cor, .75), q); if (fr && e > .7) { R(x - 1, y - 2 + j, 1, 4, pele, q); R(x + 3, y - 2 + j, 1, 4, pele, q); }
}
function arquibancadaLado(s, fr, W, H, arg, mos) {
  if (estilo() === 'olimpico') return ladoCurvo(s, fr, W, H, mos);
  const c = mk(PROF, H), q = c.getContext('2d'), k = KITS[CFG.kit[s]] || KITS[0], alt = TOP - 34, x0 = s ? W - PROF : 0; let sd = 31 + s * 12; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const X = (d, w) => s ? d : PROF - d - w, r = (d, y, w, h, cor) => R(X(d, w), y, w, h, cor, q);      // d = distância da beira do campo
  const topo = mos ? alt : 0, sobra = alt % 7, deg = n => n & 1 ? '#2a3853' : '#223049'; r(0, topo, PROF, H, '#131b30');
  for (let d = sobra; d < PROF; d += 7) r(d, alt, 2, H, deg((d - sobra) / 7));
  if (!mos) for (let y = 0; y < alt; y++) for (let d = 0; d < PROF; d++) { const e = Math.hypot(d + .5, alt - y - .5) - sobra; if (e >= 0 && e % 7 < 2) r(d, y, 1, 1, deg(e / 7 | 0)); }      // degraus em curva no canto
  const cheio = arg ? Math.max(CROWD, .9) : CROWD;
  if (mos) folhas(q, Math.ceil(PROF / 5), Math.ceil((H - alt) / 5), alt, (x, y) => (y + 6) % 14 < 5 ? k.b : k.a, fr, rn);      // o mosaico continua na curva, com faixas nas cores do time
  else for (let l = 0; 2 + l * 7 < H; l++) { const y = 2 + l * 7;
    if (y > alt + 60 && (y - alt - 60) % 154 < 7) { r(0, y - 1, PROF, 8, '#3b4a68'); for (let d = 3; d < PROF; d += 7) r(d, y - 1, 1, 8, '#54648a'); continue; }      // escadas
    for (let gx = 2 + Math.ceil((x0 - 1) / 5) * 5; gx < x0 + PROF - 1; gx += 5) {
      torcedor(q, gx - x0, y, fr, rn, k, cheio);
    } }
  if (arg && !mos) for (let y = alt + 40, i = 0; y < H - 20; y += 77, i++) for (let d = 30; d < PROF; d++) { const o = Math.round(Math.sin(d / 11 + i) * 1.4); r(d, y + o, 1, 3, k.a); r(d, y + 3 + o, 1, 3, k.b); r(d, y + 6 + o, 1, 3, k.a); r(d, y + 9 + o, 1, 1, '#0b112066'); }      // tirantes
  if (!mos) { const gt = q.createLinearGradient(0, 0, 0, 60); gt.addColorStop(0, temMosaico() ? '#0b112040' : '#0b1120e0'); gt.addColorStop(1, '#0b112000'); q.fillStyle = gt; q.fillRect(0, 0, PROF, 60); }      // a mesma sombra da de cima
  const gd = q.createLinearGradient(X(0, 0), 0, X(PROF, 0), 0); gd.addColorStop(0, '#0b112000'); gd.addColorStop(.4, '#0b112010'); gd.addColorStop(1, '#0b1120a0'); q.fillStyle = gd; q.fillRect(0, 0, PROF, H);
  if (arg) {      // o alambrado também faz a curva
    const y0 = alt - 34; tela(q, X(0, 28), y0, 28, H); r(0, y0, 28, 1, '#dfe7f2'); r(27, y0, 1, H, '#dfe7f2'); r(14, y0 + 17, 1, H, '#aab6c8'); r(0, y0 + 17, 14, 1, '#aab6c8'); r(26, y0 - 7, 4, 12, OUT); r(27, y0 - 6, 2, 10, '#b9c5d6');
    for (let y = alt + 26; y < H; y += 46) { r(0, y - 1, 34, 4, OUT); r(0, y, 33, 2, '#b9c5d6'); }
    const casa = s ? ['SIEMPRE CON VOS', limpo(k.n || k.s) || 'VISITANTE', 'LA VISITANTE'] : ['LA BANDA', limpo(k.n || k.s) || 'THE CLUB', 'DALE CAMPEON', 'LOCOS POR VOS'];
    for (let y = alt + 8, i = 0; ; i++) { const t = casa[i % casa.length], w = t.length * 4 + 11; if (y + w > H - 24) break; q.save(); if (s) { q.translate(17, y); q.rotate(Math.PI / 2); } else { q.translate(PROF - 17, y + w); q.rotate(-Math.PI / 2); } trapo(q, 0, 0, t, k); q.restore(); y += w + 16; }
    r(0, alt, 3, H, OUT); r(1, alt, 1, H, '#dfe7f2');
  } else { r(0, alt, 4, H, '#9fb0cc'); r(4, alt, 2, H, '#54617d'); }
  return c;
}
// OLÍMPICO: a mureta e a torcida fazem o canto redondo, acompanhando a curva da pista
const CURVA = { x: 181, y: 129 };
function ladoCurvo(s, fr, W, H, mos) {
  const w = PROF + CURVA.x, c = mk(w, H), q = c.getContext('2d'), k = KITS[CFG.kit[s]] || KITS[0], alt = TOP - 34, yt = TOP - 28, yb = H - 14, x0 = s ? W - w : 0; let sd = 31 + s * 12; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const fora = (x, y) => foraDaCurva(s ? x + .5 : w - x - .5, Math.max(yt + CURVA.y - y - .5, y + .5 - yb + CURVA.y), CURVA.x, CURVA.y);      // distância até a beira de dentro da mureta
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), chao = mk(w, H), muro = mk(w, H), cg = chao.getContext('2d'), mg = muro.getContext('2d'), D = cg.createImageData(w, H), E = mg.createImageData(w, H);
  const FUND = rgb('#131b30'), DEG = [rgb('#223049'), rgb('#2a3853')], MU = Array.from({ length: MURETA }, (_, b) => rgb(b < 3 ? '#dbe2ec' : b < 4 ? '#717d95' : b === 9 ? '#95a1b5' : b > 11 ? '#56627b' : '#a3aec1')), J0 = rgb('#717d95'), J1 = rgb('#b9c3d3');
  const poe = (I, x, y, p) => { const o = (y * w + x) * 4; I.data[o] = p[0]; I.data[o + 1] = p[1]; I.data[o + 2] = p[2]; I.data[o + 3] = 255; };
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
    const t = fora(x, y); if (t < 0) continue;
    if (t < MURETA) {      // emendas do concreto: a cada 32 px, também ao longo do arco
      const b = MURETA - 1 - Math.floor(t), dx = s ? x + .5 : w - x - .5, dy = Math.max(yt + CURVA.y - y - .5, y + .5 - yb + CURVA.y), reta = dy <= 0, a = reta ? y : Math.atan2(dy / CURVA.y, dx / CURVA.x) * 155, m = Math.floor(a) % 32; poe(E, x, y, b > 2 && b < 12 && m < 2 ? m ? J1 : J0 : MU[b]); continue;
    }
    if (mos && y < alt) continue; const v = Math.floor(yt - t), m = ((v % 7) + 7) % 7; poe(D, x, y, m < 2 ? DEG[(Math.floor(v / 7) + 1) & 1] : FUND);
  }
  cg.putImageData(D, 0, 0); mg.putImageData(E, 0, 0); q.drawImage(chao, 0, 0);
  if (mos) folhas(q, Math.ceil(w / 5), Math.ceil((H - alt) / 5), alt, (x, y) => fora(x * 5 + 2, alt + y * 5 + 3) < MURETA ? null : (y + 6) % 14 < 5 ? k.b : k.a, fr, rn);
  else for (let l = 0; 2 + l * 7 < H; l++) { const y = 2 + l * 7;
    if (y > alt + 150 && y < H - 170 && (y - alt - 150) % 154 < 7) { const a = s ? CURVA.x : 0; R(a, y - 1, PROF, 8, '#3b4a68', q); for (let d = 3; d < PROF; d += 7) R(a + d, y - 1, 1, 8, '#54648a', q); continue; }
    for (let gx = 2 + Math.ceil((x0 - 1) / 5) * 5; gx < x0 + w - 3; gx += 5) { const x = gx - x0; if (fora(x + 1, y + 3) > MURETA) torcedor(q, x, y, fr, rn, k, CROWD); } }
  q.drawImage(muro, 0, 0); if (!mos) { const gt = q.createLinearGradient(0, 0, 0, 60); gt.addColorStop(0, temMosaico() ? '#0b112040' : '#0b1120e0'); gt.addColorStop(1, '#0b112000'); q.fillStyle = gt; q.fillRect(0, 0, w, 60); }
  const gd = q.createLinearGradient(s ? CURVA.x : PROF, 0, s ? w : 0, 0); gd.addColorStop(0, '#0b112000'); gd.addColorStop(.4, '#0b112010'); gd.addColorStop(1, '#0b1120a0'); q.fillStyle = gd; q.fillRect(s ? CURVA.x : 0, 0, PROF, H);
  return c;
}
const limpo = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 .-]/g, '').trim();
const claridade = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; };
function trapo(q, x, y, s, k) {
  const w = s.length * 4 + 11, tinta = Math.abs(claridade(k.b) - claridade(k.a)) > 60 ? k.b : claridade(k.a) > 140 ? '#15151c' : '#ffffff';
  R(x, y, w, 13, OUT, q); R(x + 1, y + 1, w - 2, 11, k.a, q); R(x + 1, y + 1, w - 2, 1, shade(k.a, 1.2), q); R(x + 1, y + 11, w - 2, 1, shade(k.a, .7), q); str(s, x + 6, y + 4, tinta, 1, 'l', q, false); for (const e of [x, x + w - 2]) R(e, y - 2, 2, 2, '#dfe7f2', q);
}
function montaLados(W, H, arg) { lados = semBanco() ? null : [0, 1].map(fr => [0, 1].map(s => arquibancadaLado(s, fr, W, H, arg, temMosaico() && !s))); ladoP = lados && temMosaico() ? [0, 1].map(fr => arquibancadaLado(0, fr, W, H, arg, false)) : null; }
function drawLados(fr, antes) {
  if (!lados) return; const y = -cam.ry, e = antes && ladoP ? ladoP[fr] : lados[fr][0], d = lados[fr][1], a = -cam.rx, b = bg.width - d.width - cam.rx; if (a + e.width > 0) C.drawImage(e, a, y); if (b < VW) C.drawImage(d, b, y);
}
// tela de arame com postes, na frente de quem está na arquibancada
function tela(q, x0, y0, w, h) {
  q.fillStyle = '#c9d4e24d'; for (let y = 0; y < h; y++) for (let x = (y & 3); x < w; x += 4) q.fillRect(x0 + x, y0 + y, 1, 1); for (let y = 0; y < h; y++) for (let x = 3 - (y & 3); x < w; x += 4) q.fillRect(x0 + x, y0 + y, 1, 1);
}
function alambrado(q, W, alt) {      // vai no desenho da torcida, por cima dela; nos cantos ele continua no desenho dos lados
  const h = 34, y0 = alt - h, a = PROF, b = W - PROF; tela(q, a, y0, b - a, h); R(a, y0, b - a, 1, '#dfe7f2', q); R(a, y0 + (h >> 1), b - a, 1, '#aab6c8', q);
  for (let x = a + 18; x < b; x += 46) { R(x - 1, y0 - 7, 4, h + 7, OUT, q); R(x, y0 - 6, 2, h + 6, '#b9c5d6', q); }
  for (let x = a; x < b; x += 7) { R(x + 1, y0 - 6, 3, 1, '#dfe7f2', q); R(x, y0 - 5, 1, 3, '#8f9bb0', q); R(x + 4, y0 - 5, 1, 3, '#dfe7f2', q); R(x + 1, y0 - 2, 3, 1, '#8f9bb0', q); }      // arame farpado em rolo
}
function faixasTorcida(q, W, alt) {
  const K = KITS[CFG.kit[0]] || KITS[0], V = KITS[CFG.kit[1]] || KITS[1];
  const fim = W * .62, livre = x => Math.abs(x - OX) > 46;
  // tirantes: tiras compridas descendo do alto da arquibancada, nas cores do time
  for (let x = PROF + 24, i = 0; x < W - PROF - 20; x += 58, i++) { const k = x < fim ? K : V; if (!livre(x) || !livre(x + 9)) continue; for (let y = 0; y < alt - 40; y++) { const o = Math.round(Math.sin(y / 11 + i) * 1.4); R(x + o, y, 3, 1, k.a, q); R(x + 3 + o, y, 3, 1, k.b, q); R(x + 6 + o, y, 3, 1, k.a, q); R(x + 9 + o, y, 1, 1, '#0b112066', q); } }
  // trapos: faixas de pano amarradas no alambrado
  const casa = [limpo(K.n || K.s) || 'THE CLUB', 'DALE CAMPEON', 'LA BANDA', 'HASTA LA MUERTE', 'LOCOS POR VOS'], fora = [limpo(V.n || V.s) || 'VISITANTE', 'SIEMPRE CON VOS', 'LA VISITANTE'];
  for (let x = PROF + 8, i = 0, j = 0; x < W - PROF - 74;) { const c = x < fim, k = c ? K : V, s = c ? casa[i++ % casa.length] : fora[j++ % fora.length], w = s.length * 4 + 11; if (x + w > OX - 34 && x < OX + 34) { x = OX + 36; continue; } trapo(q, x, alt - 15, s, k); x += w + 13; }
}
// estádio argentino: grade de baixo e papel picado na beira do campo
function argentino(g, W, H, y0) {
  let sd = 23; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  // grade de baixo, por onde a câmera olha
  const yb = H - 20; R(0, yb + 2, W, 18, '#131b30', g); for (let x = 2; x < W; x += 5) { const u = rn(), k = KITS[CFG.kit[x < W * .62 ? 0 : 1]] || KITS[0]; R(x, yb + 9, 3, 3, HAIR[rn() * 5 | 0], g); R(x - 1, yb + 12, 5, 8, u < .5 ? k.a : u < .8 ? k.b : '#dfe5ee', g); }
  tela(g, 0, yb, W, 20); R(0, yb, W, 3, OUT, g); R(0, yb + 1, W, 1, '#dfe7f2', g); for (let x = 6; x < W; x += 46) { R(x - 1, yb - 3, 4, 24, OUT, g); R(x, yb - 2, 2, 22, '#b9c5d6', g); }
  // papelitos: só fora das linhas, mais juntos perto da grade
  const fx0 = OX - HX * PX, fx1 = OX + HX * PX, fy0 = OY - HZ * PZ, fy1 = OY + HZ * PZ;
  for (let i = 0; i < 1500; i++) { let x, y; if (rn() < .45) { x = PROF + 6 + rn() * (W - PROF * 2 - 12); y = rn() < .55 ? fy0 - 3 - Math.pow(rn(), .7) * (fy0 - y0 - 18) : fy1 + 4 + Math.pow(rn(), .6) * (yb - fy1 - 8); } else { const e = Math.pow(rn(), .6) * (fx0 - PROF - 8); x = rn() < .5 ? fx0 - 4 - e : fx1 + 4 + e; y = fy0 + rn() * (fy1 - fy0); } R(x, y + 1, 2, 1, '#1d4a2a66', g); R(x, y, 1 + (rn() * 2 | 0), 1, rn() < .72 ? '#f4f1e6' : rn() < .5 ? KITS[CFG.kit[0]].a : '#cfd6df', g); }
}
