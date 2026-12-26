/* AUTOCLUB: a concessionária da cidade. Fachada de vidro com os carros à mostra, pátio e showroom por dentro.
   Carrega antes do theclub.js (que prepara todas as SCENES). A compra é a do app AutoClub do celular. */
const AC = { azul: '#1b2e72', azul2: '#4b6de2', claro: '#8fb0ff', branco: '#f3f6fa', grafite: '#262d38' };

// carro de lado (uns 50x18), pra vitrine e pro telão: a silhueta é uma lista de [x, altura]
const AC_PERFIL = {
  sport: { p: [[0, 6], [2, 10], [10, 11], [17, 16], [27, 16], [36, 10], [47, 7], [49, 4]], cinta: 10 },
  sedan: { p: [[0, 7], [2, 12], [10, 13], [16, 18], [29, 18], [37, 12], [47, 10], [49, 5]], cinta: 12 },
  suv: { p: [[0, 8], [1, 15], [4, 20], [30, 20], [37, 13], [47, 12], [49, 6]], cinta: 13 },
};
function carroDeLado(g, x, base, cor, tipo) {
  const { p, cinta } = AC_PERFIL[tipo];
  rect(g, 'rgba(0,0,0,.28)', x + 1, base, 48, 2);
  for (let i = 0; i < 50; i++) {
    let k = 0; while (k < p.length - 2 && p[k + 1][0] < i) k++;
    const [a, ha] = p[k], [b, hb] = p[k + 1], h = Math.round(ha + (hb - ha) * Math.min(1, (i - a) / (b - a)));
    rect(g, cor, x + i, base - h, 1, h - 2);
    rect(g, shade(cor, -.3), x + i, base - 5, 1, 3);
    rect(g, shade(cor, .35), x + i, base - h, 1, 1);
    if (h > cinta + 2 && i > 5 && i !== 23) rect(g, i < 23 ? '#22384d' : '#31516c', x + i, base - h + 2, 1, h - cinta - 2);
  }
  for (const c of [10, 39]) { disc(g, x + c, base - 3, 3, '#14161b'); rect(g, '#c9d0da', x + c - 1, base - 4, 3, 3); rect(g, '#6d7684', x + c, base - 3, 1, 1); }
  rect(g, '#fff6c0', x + 47, base - 7, 2, 2); rect(g, '#ff4a4a', x, base - 7, 2, 2); rect(g, shade(cor, -.45), x + 19, base - 9, 3, 1);
}
function emblemaAC(g, cx, cy, r) {   // volante estilizado
  disc(g, cx, cy, r, '#ffffff'); disc(g, cx, cy, r - 2, AC.azul); rect(g, '#ffffff', cx - r + 2, cy - 1, r * 2 - 3, 2); rect(g, '#ffffff', cx - 1, cy, 2, r - 1); disc(g, cx, cy, 2, '#ffffff');
}

const AC_PORTA = 208;   // centro da porta dentro do desenho da fachada (272 de largura)
function makeAutoClub() {
  return dayNight(272, 150, (g, lit) => {
    const gente = (x, by, c) => { rect(g, '#2a2f3a', x + 1, by - 5, 1, 5); rect(g, '#2a2f3a', x + 3, by - 5, 1, 5); rect(g, c, x, by - 12, 5, 7); rect(g, '#c68642', x + 1, by - 16, 3, 4); rect(g, '#241a14', x + 1, by - 17, 3, 2); };
    const planta = (x, by) => { rect(g, '#f4f6f8', x, by - 5, 6, 5); for (const [a, b, h] of [[0, 9, 6], [2, 13, 9], [4, 10, 7]]) rect(g, a === 2 ? '#3c9a4c' : '#2c7d3e', x + a, by - 4 - b, 2, h); };
    // ---- dentro: aparece pelo vidro ----
    const parede = lit ? '#fff0cf' : '#c4d4e0', fundo = lit ? '#f2dcae' : '#a9bdcd';
    rect(g, parede, 4, 46, 264, 96);
    for (let x = 4; x < 268; x += 22) rect(g, fundo, x, 48, 1, 80);
    for (const y of [48, 95]) for (let x = 10; x < 176; x += 28) { rect(g, '#5d6876', x, y, 18, 1); rect(g, lit ? '#ffffff' : '#eef8ff', x, y + 1, 18, 2); }
    // andar de cima: carros e mesa de vendas
    rect(g, lit ? '#d9c08c' : '#8fa3b4', 4, 84, 172, 4);
    carroDeLado(g, 14, 84, '#f2c81e', 'sport'); carroDeLado(g, 116, 84, '#15171c', 'suv');
    rect(g, '#ffffff', 76, 76, 26, 2); rect(g, '#5d6876', 78, 78, 2, 6); rect(g, '#5d6876', 98, 78, 2, 6); rect(g, '#1c2430', 86, 70, 9, 6); gente(80, 84, AC.azul2); planta(106, 84);
    rect(g, '#f7fafc', 4, 88, 172, 5); rect(g, '#aab6c2', 4, 92, 172, 1);   // laje
    // térreo: piso polido e os carros da vitrine
    rect(g, lit ? '#e9cf98' : '#dfe8ef', 4, 129, 264, 13); rect(g, lit ? '#fff4d8' : '#f6fafc', 4, 129, 264, 1);
    carroDeLado(g, 10, 137, '#d9242b', 'sport'); carroDeLado(g, 66, 137, '#f97316', 'suv'); carroDeLado(g, 121, 137, '#2563d8', 'sedan');
    gente(60, 131, '#2b2f3a'); planta(246, 138); planta(258, 138); gente(250, 131, '#e9edf2');
    // ---- vidro: tom, reflexos do céu e montantes finos ----
    rect(g, lit ? 'rgba(255,214,130,.10)' : 'rgba(96,170,216,.24)', 4, 46, 264, 96);
    if (!lit) rect(g, 'rgba(214,240,255,.22)', 4, 46, 264, 16);
    g.fillStyle = lit ? 'rgba(255,255,255,.10)' : 'rgba(255,255,255,.27)';
    for (const [x0, w] of [[36, 12], [54, 4], [132, 16], [154, 4], [262, 9]]) for (let y = 0; y < 96; y++) { const x = x0 - (y >> 1), a = Math.max(4, x), b = Math.min(268, x + w); if (b > a) g.fillRect(a, 46 + y, b - a, 1); }
    for (let x = 32; x < 176; x += 28) { rect(g, '#333c48', x, 46, 1, 96); rect(g, 'rgba(255,255,255,.45)', x + 1, 46, 1, 96); }
    rect(g, '#333c48', 254, 46, 1, 96); rect(g, '#333c48', 240, 92, 28, 1);
    rect(g, '#333c48', 4, 140, 264, 2);
    // ---- casca: painel branco em balanço, com letreiro ----
    rect(g, '#7d8794', 34, 5, 60, 9); rect(g, '#97a1ae', 34, 5, 60, 2); for (let x = 38; x < 90; x += 5) rect(g, '#5f6976', x, 8, 3, 5);
    rect(g, AC.branco, 1, 13, 270, 31); rect(g, '#ffffff', 1, 13, 270, 2); rect(g, '#cfd7e0', 1, 39, 270, 2);
    for (let x = 35; x < 270; x += 34) rect(g, '#d9e0e8', x, 15, 1, 24);
    rect(g, lit ? '#7fa2ff' : AC.azul2, 1, 41, 270, 2); rect(g, '#1a202a', 1, 43, 270, 3);
    for (let x = 14; x < 268; x += 14) rect(g, lit ? '#fff3c4' : '#8c97a5', x, 44, 3, 1);
    rect(g, AC.branco, 1, 44, 4, 100); rect(g, '#cfd7e0', 4, 46, 1, 96); rect(g, AC.branco, 267, 44, 4, 100); rect(g, '#cfd7e0', 267, 46, 1, 96);
    emblemaAC(g, 22, 27, 9);
    const nome = 'AUTOCLUB'; ptext(g, nome, 40, 19, '#b9c4d2', 4); ptext(g, nome, 39, 18, lit ? '#3f6bff' : AC.azul, 4);
    if (lit) ptext(g, nome, 39, 18, 'rgba(190,210,255,.35)', 4);
    // ---- portal azul da entrada ----
    const px = AC_PORTA - 32;
    rect(g, AC.azul, px, 1, 64, 45); rect(g, AC.azul, px, 46, 8, 96); rect(g, AC.azul, px + 56, 46, 8, 96);
    rect(g, shade(AC.azul, .25), px, 1, 64, 2); rect(g, shade(AC.azul, .2), px, 1, 2, 141); rect(g, shade(AC.azul, -.35), px + 62, 1, 2, 141); rect(g, shade(AC.azul, -.4), px + 8, 44, 48, 3);
    rect(g, lit ? '#a9c2ff' : AC.azul2, px + 7, 47, 1, 95); rect(g, lit ? '#a9c2ff' : AC.azul2, px + 56, 47, 1, 95);
    emblemaAC(g, AC_PORTA, 23, 14);
    // vidro alto sobre a porta, marquise e portas de correr
    rect(g, '#333c48', px + 8, 90, 48, 2); rect(g, '#ffffff', px + 8, 92, 48, 7); ptext(g, 'SHOWROOM', AC_PORTA - (textW('SHOWROOM') >> 1), 93, AC.azul);
    rect(g, '#333c48', AC_PORTA - 1, 47, 1, 43);
    rect(g, lit ? '#ffe3a4' : '#b7cbd8', px + 8, 99, 48, 43); rect(g, lit ? '#e9cf98' : '#dfe8ef', px + 8, 130, 48, 12);
    rect(g, lit ? 'rgba(255,255,255,.18)' : 'rgba(110,185,228,.45)', px + 8, 99, 15, 43); rect(g, lit ? 'rgba(255,255,255,.18)' : 'rgba(110,185,228,.45)', px + 41, 99, 15, 43);
    for (const x of [px + 8, px + 22, px + 41, px + 55]) rect(g, '#3d4754', x, 99, 1, 43);
    rect(g, '#dfe5ec', px + 20, 116, 1, 12); rect(g, '#dfe5ec', px + 43, 116, 1, 12);
    // soleira
    rect(g, '#c7ced7', 0, 142, 272, 4); rect(g, '#eef2f6', 0, 142, 272, 1); rect(g, '#98a2ae', 0, 146, 272, 4);
    rect(g, '#3a4250', px + 8, 142, 48, 8); for (let x = px + 10; x < px + 54; x += 4) rect(g, '#4c5564', x, 143, 2, 6);
  }, '#141a24');
}

// pátio: piso claro, faixa até a porta e as vagas dos carros em exposição
const AC_VAGAS = [[168, 'sport'], [216, 'lux'], [264, 'f40'], [391, 'blindado']];   // centro x no mundo, modelo
function makePatioAC(x0) {
  const W = 18 * TS, H = 9 * TS, [c, g] = cv(W, H), r = mulberry(12), B = 7, px = 352 - x0;
  // placas grandes de porcelanato, assentadas em meia junta, com veio e quina polida
  rect(g, '#8d97a4', 0, 0, W, H);
  const TOM = ['#c9d0d9', '#d3d9e1', '#c1c9d3', '#cdd5de'];
  for (let j = 0, y = B; y < H - B; j++, y += 20) for (let i = -1; i < 9; i++) {
    const x = B + i * 40 + (j % 2) * 20, a = Math.max(B, x), z = Math.min(W - B, x + 39), h = Math.min(19, H - B - y); if (z <= a) continue;
    const cor = TOM[(r() * 4) | 0]; rect(g, cor, a, y, z - a, h);
    let vx = a + r() * (z - a), vy = y + 2; while (vy < y + h - 1) { if (vx > a && vx < z - 1) rect(g, shade(cor, -.08), vx | 0, vy | 0, 2, 1); vx += r() * 5 - 1; vy += 1; }
    rect(g, shade(cor, .4), a, y, z - a, 1); rect(g, shade(cor, .22), a, y, 1, h); rect(g, shade(cor, -.14), a, y + h - 1, z - a, 1);
  }
  // brilho do piso: reflexo da fachada de vidro perto do prédio
  g.fillStyle = 'rgba(255,255,255,.13)';
  for (const [x, w] of [[30, 16], [54, 5], [120, 20], [148, 5], [258, 14]]) for (let y = B; y < 44; y++) g.fillRect(x - (y >> 1), y, w, 1);
  // moldura de granito escuro com fio de LED
  const granito = (x, y, w, h) => { rect(g, '#39424f', x, y, w, h); for (let k = 0; k < w * h / 9; k++) rect(g, r() < .5 ? '#465160' : '#2d3541', x + (r() * w | 0), y + (r() * h | 0), 1, 1); };
  granito(0, 0, W, B); granito(0, H - B, W, B); granito(0, 0, B, H); granito(W - B, 0, B, H);
  for (const [x, y, w, h] of [[B, B, W - 2 * B, 1], [B, H - B - 1, W - 2 * B, 1], [B, B, 1, H - 2 * B], [W - B - 1, B, 1, H - 2 * B]]) rect(g, '#7f9dff', x, y, w, h);
  rect(g, 'rgba(10,16,28,.28)', TS, 0, W - TS, 5);   // sombra do prédio
  // passarela de granito até a porta, com setas de luz
  granito(px - 17, 0, 34, H); for (let y = 11; y < H; y += 12) rect(g, '#262d38', px - 16, y, 32, 1);
  for (const x of [px - 17, px + 16]) { rect(g, '#7f9dff', x, 0, 1, H); rect(g, 'rgba(127,157,255,.3)', x - 1, 0, 3, H); }
  for (let y = 16; y < H - 8; y += 24) for (let k = 0; k < 5; k++) { rect(g, '#dfe8ff', px - 1 - k, y + k, 2, 2); rect(g, '#dfe8ff', px - 1 + k, y + k, 2, 2); }
  // plataformas dos carros: base escura, tampo claro e luz embutida
  for (const [x] of AC_VAGAS) {
    const X = x - x0; rect(g, 'rgba(10,16,28,.3)', X - 16, 48, 34, 53); rect(g, '#2d3541', X - 17, 45, 34, 54); rect(g, '#7f9dff', X - 16, 46, 32, 50);
    rect(g, '#f4f7fa', X - 15, 47, 30, 48); rect(g, '#dbe2ea', X - 13, 49, 26, 44); for (let y = 53; y < 92; y += 5) rect(g, '#d0d8e2', X - 13, y, 26, 1);
    for (const [a, b] of [[-12, 50], [10, 50], [-12, 90], [10, 90]]) rect(g, '#ffffff', X + a, b, 2, 2);
  }
  return c;
}
function makeTotemAC() {
  return dayNight(30, 84, (g, lit) => {
    rect(g, '#8b95a2', 3, 78, 24, 5); rect(g, AC.azul, 5, 2, 20, 77); rect(g, shade(AC.azul, .25), 5, 2, 2, 77); rect(g, lit ? '#a9c2ff' : AC.azul2, 23, 2, 2, 77);
    emblemaAC(g, 15, 14, 8); const t = 'AUTOCLUB'; for (let i = 0; i < t.length; i++) ptext(g, t[i], 14, 27 + i * 6, lit ? '#ffffff' : '#e8eeff');
  }, '#0d1430');
}
function makeBandeiraAC(cor) {
  const [c, g] = cv(22, 64); rect(g, '#d3dae2', 3, 2, 2, 60); rect(g, '#8b95a2', 1, 60, 6, 3);
  for (let y = 0; y < 36; y++) rect(g, y % 9 === 8 ? shade(cor, -.15) : cor, 5, 4 + y, 13 + Math.round(Math.sin(y / 5)), 1);
  if (cor !== AC.azul2) disc(g, 11, 14, 7, AC.azul); emblemaAC(g, 11, 14, 5); outline(c, '#141a24'); return c;
}

// chegar perto de um carro à venda: test drive ou compra (a janela fica no theclub.js)
const ofertaAC = (id) => ({ title: '🚗 ' + VEH[id].nome, label: 'Test drive ou comprar', loja: 'autoclub', modelo: id, msg: 'Abra a cidade pelo The Club' });

// quadra 3, lado esquerdo: chamada pelo buildWorld
function montarAutoClub() {
  zone('AutoClub', 7, 38, 20, 22, 'Concessionária: carros novos e clássicos');
  reserve(8, 39, 19, 20);
  fillG(8, 50, 18, 9, T_.PLAZA);
  fences.push([26, 39, 20, 'v']);   // cerca branca separando do pagode
  placeSprite(makePatioAC(8 * TS), 8 * TS, 59 * TS, { key: 50 * TS - 1, ct: 1 });
  const ac = addBuilding(makeAutoClub(), 9, 41, 17, 9, { path: false, doorDX: AC_PORTA - 136, glow: 60, glowCol: '#cfe0ff' });
  addInteract({ x: ac.door.x, y: ac.door.y, r: 24, kind: 'place', id: 'autoclub' });
  for (const x of [172, 228, 284]) lights.push({ x, y: 50 * TS - 34, r: 50, col: '#c99b52' });
  lights.push({ x: 236, y: 50 * TS - 122, r: 60, col: '#8fb0ff' }, { x: 352, y: 50 * TS - 122, r: 50, col: '#8fb0ff' }, { x: 144, y: 57 * TS, r: 40, col: '#8fb0ff' });
  for (const [x, t] of AC_VAGAS) { addInteract({ x, y: 50 * TS + 100, r: 24, kind: 'flavor', ...ofertaAC(t) }); parked.push([x, 50 * TS + 71, t, -Math.PI / 2, 1]); lights.push({ x, y: 50 * TS + 70, r: 34, col: '#e6f0ff' }); }
  placeSprite(makeTotemAC(), 8 * TS + 1, 58 * TS + 10, {}); setSolid(8, 57, 2, 1);
  for (const [x, cor] of [[19, AC.azul2], [25, '#f2f5f9']]) { placeSprite(makeBandeiraAC(cor), x * TS, 58 * TS + 10, {}); setSolid(x, 58, 1, 1); }
  for (const x of [8, 11, 14, 17, 20, 23]) trees.push([x, 39, x % 2 ? 'bush' : 'round']);
  for (const y of [42, 44, 46, 48]) trees.push([8, y, 'bush']);
}

// ---------------- por dentro ----------------
SCENES.autoclub = function () {
  const r = mulberry(411);
  const S = mkRoom({ id: 'autoclub', name: 'AutoClub', sub: 'Concessionária: escolha o seu próximo carro', w: 28, h: 18, wallH: 4, floor: 'tile', f1: '#e6ebf1', f2: '#dde4ec', wall: '#eef2f6', wallTex: 'panel', side: '#46525f', dark: .06, mat: AC.azul });
  const g = S.g, W = S.W, H = S.H, wh = 64, M = W / 2;
  // teto com fitas de LED e parede azul da marca
  for (let x = 14; x < W - 30; x += 44) { rect(g, '#8b95a2', x, 4, 32, 1); rect(g, '#ffffff', x, 5, 32, 2); }
  rect(g, shade(AC.azul, -.3), M - 78, 8, 156, wh - 10); rect(g, AC.azul, M - 76, 8, 152, wh - 12); rect(g, AC.azul2, M - 76, 8, 152, 1);
  emblemaAC(g, M - 58, 28, 11); ptext(g, 'AUTOCLUB', M - 39, 22, AC.azul2, 3); ptext(g, 'AUTOCLUB', M - 40, 21, '#ffffff', 3);
  // telão com o lançamento e parede de rodas e cores
  rect(g, '#10141b', 22, 12, 96, 40); rect(g, '#16265c', 24, 14, 92, 36); rect(g, '#22398a', 24, 40, 92, 10); carroDeLado(g, 45, 46, '#7c3aed', 'sport'); ptext(g, 'LANÇAMENTO', 70 - (textW('LANÇAMENTO') >> 1), 18, '#ffffff');
  for (let i = 0; i < 4; i++) { const x = W - 106 + i * 24; disc(g, x, 24, 9, '#1b1f27'); disc(g, x, 24, 6, ['#c9d0da', '#d9b45a', '#6d7684', '#eef2f6'][i]); rect(g, '#1b1f27', x - 5, 24, 11, 1); rect(g, '#1b1f27', x, 19, 1, 11); disc(g, x, 24, 1, '#ffffff'); }
  ['#d9242b', '#f2c81e', '#2563d8', '#15171c', '#eef0f4', '#2f9d5a', '#f97316', '#7c3aed'].forEach((c, i) => { rect(g, '#aeb8c4', W - 116 + i * 12, 39, 9, 9); rect(g, c, W - 115 + i * 12, 40, 7, 7); });
  // laterais de vidro
  for (const x of [0, W - 6]) { rect(g, '#9fd0ea', x, wh, 6, H - wh); rect(g, '#d8f0fb', x + 2, wh, 1, H - wh); for (let y = wh; y < H; y += 32) rect(g, '#333c48', x, y, 6, 2); }
  // tapete azul da porta ao palco giratório
  rect(g, '#c3ccd8', M - 18, 196, 36, H - 204); rect(g, AC.azul2, M - 18, 196, 1, H - 204); rect(g, AC.azul2, M + 17, 196, 1, H - 204);
  // carros em exposição; os do catálogo abrem o app AutoClub
  const oferta = (id, x, y, raio) => S.act(x, y, 'flavor', { r: raio, ...ofertaAC(id) });
  const palco = (x, y, rx, ry) => { ellipse(g, x, y + 4, rx, ry, '#8f9baa'); ellipse(g, x, y, rx, ry, '#ffffff'); ellipse(g, x, y, rx - 2, ry - 2, AC.azul2); ellipse(g, x, y, rx - 3, ry - 3, '#d3dce6'); };
  for (const [id, x, y, a] of [['sport', 66, 126, -.9], ['lux', 66, 194, -.9], ['f40', W - 66, 126, -2.2], ['corvette63', W - 66, 194, -2.2], ['suv', 138, 150, -.9], ['eletrico', W - 138, 150, -2.2]]) {
    palco(x, y, 27, 19); const spr = vehSprites(id, false), D = spr.D; S.deco(spr[rotIdx(a)], x - D / 2, y - D / 2, y + 8);
    S.block(x - 15, y - 8, 30, 16); oferta(id, x, y + 14, 27); S.light(x, y, 46, '#ffffff');
  }
  palco(M, 158, 37, 26); S.block(M - 20, 144, 40, 28); oferta('hipercarro', M, 178, 30); S.light(M, 156, 70, '#dfe9ff');
  S.fx = (c, cx, cy, t) => { const spr = vehSprites('hipercarro', false), D = spr.D; c.drawImage(spr[rotIdx(t / 2600 % (Math.PI * 2))], Math.round(M - D / 2 - cx), Math.round(158 - D / 2 - cy)); };
  // recepção, espera e vendas
  const balcao = F(84, 26, (q) => { rect(q, '#ffffff', 1, 2, 82, 8); rect(q, '#dfe6ee', 1, 9, 82, 1); rect(q, AC.azul, 1, 10, 82, 13); rect(q, AC.azul2, 1, 20, 82, 1); rect(q, '#1c2430', 14, 0, 11, 6); rect(q, '#1c2430', 58, 0, 11, 6); });
  S.put(balcao, M - 42, 106, 14);
  S.act(M, 114, 'flavor', { r: 26, title: '🔑 Test drive', label: 'Escolher entre todos os carros', loja: 'autoclub', msg: 'Abra a cidade pelo The Club' });
  const vendedor = (cor) => { const l = randLook(r, 'city'); l.outfit = { top: 'jacket', c: cor, cD: shade(cor, -.25), inner: '#ffffff', tie: AC.azul2, pants: '#1d2230', pantsD: '#141824', len: 'long', shoes: '#111111' }; return l; };
  S.npc(M - 22, 86, 0, 'stand', vendedor(AC.azul), { turnT: 1e9 }); S.npc(M + 22, 86, 0, 'stand', vendedor(AC.azul), { turnT: 1e9 });
  S.put(sofa(56, '#39455a'), 22, 254, 12); S.put(coffeeTable(), 34, 272, 8); S.put(plant(true), 82, 256, 8);
  const mesa = F(44, 26, (q) => { rect(q, '#ffffff', 1, 6, 42, 8); rect(q, '#cfd8e2', 1, 13, 42, 2); rect(q, '#5d6876', 4, 15, 2, 8); rect(q, '#5d6876', 38, 15, 2, 8); rect(q, '#1c2430', 16, 1, 12, 7); rect(q, '#7fb8ff', 17, 2, 10, 4); });
  S.put(mesa, W - 78, 262, 12); S.npc(W - 56, 240, 0, 'stand', vendedor('#2b3140'), { turnT: 1e9 }); S.put(plant(true), W - 110, 256, 8);
  S.npc(100, 176, 1, 'stand', randLook(r, 'fancy')); S.npc(W - 100, 176, 2, 'stand', randLook(r, 'fancy')); S.npc(150, 214, 0, 'wander', randLook(r, 'city')); S.npc(W - 150, 214, 0, 'wander', randLook(r, 'fancy'));
  S.light(M, 60, 90, '#dfe9ff'); S.light(60, 240, 60, '#ffffff'); S.light(W - 60, 240, 60, '#ffffff'); S.light(M, H - 30, 60, '#ffffff');
  // parede da frente toda de vidro, vista por dentro (transparente, por cima de tudo)
  const [v, q] = cv(W, 34);
  for (const [a, b] of [[0, M - 16], [M + 16, W]]) {
    rect(q, 'rgba(130,200,236,.26)', a, 2, b - a, 32); rect(q, '#46525f', a, 0, b - a, 2); rect(q, '#46525f', a, 31, b - a, 3); rect(q, 'rgba(255,255,255,.5)', a, 2, b - a, 1);
    q.fillStyle = 'rgba(255,255,255,.28)'; for (let x = a + 20; x < b - 24; x += 64) for (let y = 3; y < 31; y++) { q.fillRect(x + 14 - (y >> 1), y, 7, 1); q.fillRect(x + 25 - (y >> 1), y, 2, 1); }
    for (let x = a; x <= b; x += 32) rect(q, '#46525f', Math.min(x, b - 2), 0, 2, 34);
  }
  rect(q, AC.azul, M - 20, 0, 4, 34); rect(q, AC.azul, M + 16, 0, 4, 34);
  S.fxTop = (c, cx, cy) => c.drawImage(v, -cx, H - 34 - cy);
  return S;
};
