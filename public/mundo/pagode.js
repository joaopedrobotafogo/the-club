/* PAGODE DO TIO ZÉ, parte de fora: boteco de madeira com telhado colonial, deck com mesas de bar, varal de luzes e arco na entrada.
   Carrega antes do theclub.js. O salão por dentro continua no index.html. */
const PZ = { madeira: '#7a4b2c', escura: '#4a2c18', viga: '#5a3520', telha: '#a4502f', ouro: '#f3c24a', verde: '#2f7a55', creme: '#f4ead2' };

function pandeiroPZ(g, x, y, r) {
  disc(g, x, y, r, '#8a4f28'); disc(g, x, y, r - 1, '#f2e6cc'); rect(g, '#fffaf0', x - 1, y - r + 2, 2, 1);
  for (const [dx, dy] of [[-r, 0], [r, 0], [0, -r], [0, r]]) rect(g, '#ffd86b', x + dx, y + dy, 1, 1);
}
function cavacoPZ(g, x, y) {   // em pé: x,y é o alto do braço
  rect(g, '#3a2414', x + 2, y, 3, 3); rect(g, '#6b4428', x + 3, y + 3, 1, 8);
  rect(g, '#c98a45', x + 1, y + 10, 5, 3); rect(g, '#b87838', x + 2, y + 13, 3, 1); rect(g, '#c98a45', x, y + 14, 7, 5); rect(g, '#3a2414', x + 3, y + 14, 1, 2); rect(g, '#e2ab68', x + 1, y + 14, 1, 4);
}
function lousaPZ(g, x, y, l1, l2, cor) {
  rect(g, '#b98a52', x, y, 28, 21); rect(g, '#8a6236', x, y + 20, 28, 1); rect(g, '#22312b', x + 1, y + 1, 26, 19);
  ptext(g, l1, x + 14 - (textW(l1) >> 1), y + 4, '#f4f4ee'); ptext(g, l2, x + 14 - (textW(l2) >> 1), y + 11, cor);
}
function lampadasPZ(g, x, y, w, lit) {
  const cor = lit ? ['#ff5d5d', '#ffd34d', '#5dd3ff', '#7dff7a'] : ['#c24a4a', '#d8a93a', '#4a9cc0', '#58a856'];
  for (let i = 0; i < w; i++) { const b = Math.abs(((i % 16) - 8) / 8), yy = y + Math.round(3 * (1 - b * b)); rect(g, '#2a1a10', x + i, yy, 1, 1); if (i % 8 === 4) rect(g, cor[(i >> 3) % 4], x + i - 1, yy + 1, 2, 2); }
}
function makePagode() {
  return dayNight(192, 100, (g, lit, r) => {
    // parede de tábuas, vigas e rodapé de pedra
    wallTex(g, 3, 26, 186, 74, PZ.madeira, 'plank', r); rect(g, 'rgba(0,0,0,.28)', 3, 27, 186, 4);
    wallTex(g, 3, 90, 186, 10, '#8d8478', 'stone', r); rect(g, '#a79d8f', 3, 90, 186, 1); rect(g, '#5f584f', 3, 98, 186, 2);
    for (const x of [3, 34, 154, 184]) { rect(g, PZ.viga, x, 27, 5, 73); rect(g, shade(PZ.viga, .2), x, 27, 1, 73); rect(g, PZ.escura, x + 4, 27, 1, 73); }
    // telhado colonial: capas de barro com a beirada ondulada
    for (let x = 0; x < 192; x += 6) for (let y = 3; y < 25; y += 5) {
      const c = shade(PZ.telha, [0, .08, -.08, -.14][r() * 4 | 0]);
      rect(g, c, x, y, 6, 5); rect(g, shade(c, .2), x + 1, y, 2, 4); rect(g, shade(c, -.32), x + 5, y, 1, 5); rect(g, shade(c, -.22), x, y + 4, 6, 1);
    }
    for (let x = 0; x < 192; x += 6) { rect(g, shade(PZ.telha, .1), x + 1, 25, 4, 2); rect(g, '#3a1c10', x + 2, 26, 2, 1); }
    rect(g, '#7c3a22', 0, 0, 192, 4); rect(g, '#c56f48', 0, 0, 192, 1); for (let x = 5; x < 192; x += 8) rect(g, '#5a2817', x, 0, 1, 4);
    // placa entalhada, com pandeiro e cavaquinho
    rect(g, '#2a1a10', 52, 27, 2, 5); rect(g, '#2a1a10', 138, 27, 2, 5);
    rect(g, PZ.ouro, 40, 30, 112, 19); rect(g, '#2b1a10', 41, 31, 110, 17); rect(g, '#3d2616', 42, 32, 108, 1); rect(g, '#1c1009', 42, 46, 108, 1);
    pandeiroPZ(g, 50, 39, 5); pandeiroPZ(g, 141, 39, 5);
    ptext(g, 'PAGODE DO TIO ZE', 65, 38, '#120a05'); ptext(g, 'PAGODE DO TIO ZE', 64, 37, lit ? '#ffe89a' : PZ.ouro);
    // janelas com venezianas e jardineira
    for (const x of [13, 165]) {
      win(g, x, 50, 14, 19, lit, PZ.creme);
      for (const vx of [x - 6, x + 15]) { rect(g, PZ.verde, vx, 49, 5, 21); for (let y = 51; y < 69; y += 2) rect(g, shade(PZ.verde, -.25), vx + 1, y, 3, 1); rect(g, shade(PZ.verde, .25), vx, 49, 5, 1); }
      rect(g, '#6b4428', x - 4, 73, 22, 5); rect(g, '#8c5c38', x - 4, 73, 22, 1);
      for (let i = 0; i < 10; i++) { rect(g, i % 2 ? '#3f9a45' : '#2f7a34', x - 4 + i * 2 + (i > 4 ? 1 : 0), 70 + (i % 3 ? 0 : 1), 2, 3); if (i % 2) rect(g, ['#ff6b6b', '#ffd166', '#ff9ecb'][i % 3], x - 4 + i * 2, 69, 2, 2); }
    }
    lousaPZ(g, 40, 56, 'HOJE', 'SAMBA', '#ffd166'); lousaPZ(g, 125, 56, 'CHOPP', 'GELADO', '#8fe0ff');
    // porta aberta: dá pra ver o balcão e o pessoal lá dentro
    rect(g, PZ.escura, 70, 58, 52, 42); rect(g, '#8a5a34', 70, 58, 52, 1);
    rect(g, lit ? '#ffcc66' : '#5a351c', 74, 60, 44, 38); rect(g, lit ? '#e0a044' : '#442714', 74, 82, 44, 16);
    for (let i = 0; i < 9; i++) rect(g, ['#3f8f4f', '#a8642c', '#d9c48a'][i % 3], 78 + i * 4, 70, 2, 4); rect(g, lit ? '#8a5228' : '#331c0e', 76, 74, 40, 1);
    for (const [x, h, c] of [[80, 17, '#c0392b'], [90, 15, '#e8e2d4'], [101, 18, '#2f6f9f'], [110, 16, '#d8a52c']]) { const m = lit ? 0 : -.35; disc(g, x + 2, 98 - h, 2, shade('#5a3a26', m)); rect(g, shade(c, m), x, 101 - h, 6, h - 3); }
    for (const x of [70, 111]) { rect(g, '#8a5a34', x + 1, 78, 10, 16); for (let y = 80; y < 93; y += 2) rect(g, '#653f22', x + 2, y, 8, 1); }   // portinhas de vaivém
    rect(g, '#c9a46a', 68, 97, 56, 3); rect(g, '#e3c48c', 68, 97, 56, 1);
    // toldo listrado
    for (let i = 0; i < 12; i++) { const c = i % 2 ? PZ.creme : '#c0392b', x = 66 + i * 5; rect(g, c, x, 51, 5, 9); rect(g, shade(c, -.16), x, 57, 5, 3); rect(g, shade(c, -.16), x + 1, 60, 3, 1); }
    rect(g, '#7a2018', 66, 50, 60, 1);
    lampadasPZ(g, 3, 28, 37, lit); lampadasPZ(g, 152, 28, 37, lit);
  });
}

// mesa de bar com toalha, garrafa, copos e petisco, e um banquinho de cada lado
const makeMesaPZ = (cor, extra) => {
  const [c, g] = cv(34, 26);
  for (const x of [1, 27]) { rect(g, '#a8703c', x, 14, 6, 3); rect(g, '#c98f55', x, 14, 6, 1); rect(g, '#5a3a20', x, 17, 1, 6); rect(g, '#5a3a20', x + 5, 17, 1, 6); }
  rect(g, '#5a3a20', 9, 14, 2, 10); rect(g, '#5a3a20', 23, 14, 2, 10);
  rect(g, cor, 7, 7, 20, 8); rect(g, shade(cor, .25), 7, 7, 20, 1); rect(g, shade(cor, -.25), 7, 15, 20, 3); for (let x = 9; x < 27; x += 4) rect(g, shade(cor, -.4), x, 17, 1, 1);
  rect(g, '#6b3a16', 11, 3, 3, 8); rect(g, '#6b3a16', 12, 1, 1, 2); rect(g, PZ.creme, 11, 6, 3, 2);
  for (const x of [16, 8]) { rect(g, '#f2b632', x, 9, 2, 3); rect(g, '#fff', x, 8, 2, 1); }
  if (extra) pandeiroPZ(g, 22, 10, 3); else { rect(g, '#f4f4f4', 19, 10, 7, 3); rect(g, '#c98a35', 20, 9, 5, 2); }
  outline(c, '#20140c'); addShadow(c, 17, 23, 15, 2); return c;
};
const makeBarrilPZ = () => {
  const [c, g] = cv(18, 24);
  rect(g, '#8a5630', 3, 5, 12, 17); rect(g, '#8a5630', 2, 8, 14, 11); for (const x of [5, 9, 13]) rect(g, '#6b4022', x, 5, 1, 17);
  rect(g, '#a86f42', 3, 8, 1, 11); rect(g, '#b9bec6', 2, 8, 14, 1); rect(g, '#b9bec6', 2, 18, 14, 1); rect(g, '#c08a56', 3, 4, 12, 2);
  rect(g, '#f2b632', 6, 1, 3, 4); rect(g, '#fff', 6, 0, 3, 1); rect(g, '#f2b632', 11, 2, 2, 3); outline(c, '#20140c'); addShadow(c, 9, 22, 8, 1); return c;
};
const makeInstrumentosPZ = () => {   // surdo e cavaquinho encostados na parede
  const [c, g] = cv(30, 26);
  rect(g, '#c0392b', 3, 9, 14, 13); rect(g, '#e05a4a', 4, 9, 2, 13); rect(g, '#8f2a20', 15, 9, 2, 13); ellipse(g, 10, 8, 7, 2, '#f4ead2');
  rect(g, '#d5dae2', 3, 11, 14, 1); rect(g, '#d5dae2', 3, 21, 14, 1); for (const x of [6, 10, 14]) rect(g, '#d5dae2', x, 11, 1, 10);
  cavacoPZ(g, 21, 3); outline(c, '#20140c'); addShadow(c, 14, 23, 13, 2); return c;
};
const makeVasoPZ = () => {
  const [c, g] = cv(18, 22);
  rect(g, '#7a4b2c', 2, 12, 14, 8); rect(g, '#9a6540', 2, 12, 14, 2); rect(g, '#5a3520', 2, 16, 14, 1);
  for (const [x, y, k] of [[5, 9, '#2f7a34'], [12, 9, '#2f7a34'], [9, 6, '#3f9a45']]) disc(g, x, y, 3, k);
  for (const [x, y, k] of [[4, 7, '#ff6b6b'], [9, 4, '#ffd166'], [13, 8, '#ff9ecb'], [8, 10, '#fff']]) rect(g, k, x, y, 2, 2);
  outline(c, '#1b2416'); addShadow(c, 9, 20, 8, 1); return c;
};
const makeArcoPZ = () => dayNight(64, 50, (g, lit) => {
  for (const x of [4, 55]) { rect(g, PZ.viga, x, 8, 5, 40); rect(g, '#7a5030', x, 8, 1, 40); rect(g, PZ.escura, x + 4, 8, 1, 40); rect(g, '#8d8478', x - 1, 43, 7, 6); rect(g, '#a79d8f', x - 1, 43, 7, 1); }
  for (let x = 1; x < 63; x += 6) { rect(g, PZ.telha, x, 2, 6, 4); rect(g, shade(PZ.telha, .2), x + 1, 2, 2, 3); rect(g, shade(PZ.telha, -.35), x + 5, 2, 1, 4); }
  rect(g, PZ.ouro, 3, 7, 58, 12); rect(g, '#2b1a10', 4, 8, 56, 10); ptext(g, 'RODA DE SAMBA', 7, 11, lit ? '#ffe89a' : PZ.ouro);
  lampadasPZ(g, 9, 20, 46, lit);
});

// quadra 3, lado direito: chamada pelo buildWorld
function montarPagode() {
  reserve(28, 39, 15, 20);
  const pg = addBuilding(makePagode(), 29, 41, 12, 5, { path: false, glow: 60, glowCol: '#ffb35a' });
  fillG(29, 46, 12, 5, T_.DECK); fillG(34, 51, 2, 8, T_.PAVER);
  addInteract({ x: pg.door.x, y: pg.door.y, r: 24, kind: 'place', id: 'pagode' });
  const poe = (spr, tx, ty, w = 1) => { placeSprite(spr, tx * TS + ((w * TS - (spr.day || spr).width) >> 1), ty * TS + 15, {}); setSolid(tx, ty, w, 1); };
  // beirada do deck, com o degrau na passagem
  const [b, bg] = cv(192, 5); rect(bg, '#5a3820', 0, 0, 192, 4); rect(bg, '#c08c5c', 0, 0, 192, 1); rect(bg, 'rgba(0,0,0,.25)', 0, 4, 192, 1); rect(bg, '#a79d8f', 80, 0, 32, 4); rect(bg, '#c9c0b2', 80, 0, 32, 1);
  placeSprite(b, 29 * TS, 51 * TS + 3, { key: -1 });
  for (const [x, y, cor, p] of [[30, 48, '#c0392b', 0], [38, 48, '#e0b030', 1], [30, 50, '#e0b030', 1], [38, 50, '#c0392b', 0]]) poe(makeMesaPZ(cor, p), x, y, 2);
  poe(makeBarrilPZ(), 29, 46); poe(makeBarrilPZ(), 40, 46); poe(makeInstrumentosPZ(), 37, 46, 2);
  const vaso = makeVasoPZ(); for (const [x, y] of [[32, 50], [37, 50], [33, 54], [36, 54]]) poe(vaso, x, y);
  // varal de luzes por cima das mesas e o arco na calçada
  placeSprite(makeVaral(12 * TS), 29 * TS, 51 * TS + 1, {}); setSolid(29, 50, 1, 1); setSolid(40, 50, 1, 1);
  for (const x of [32, 35, 38]) lights.push({ x: x * TS, y: 43 * TS - 6, r: 26, col: '#ffcf7a' });   // luz da placa
  for (const x of [31, 35, 39]) lights.push({ x: x * TS, y: 48 * TS + 8, r: 40, col: '#ffd98a' });
  placeSprite(makeArcoPZ(), 33 * TS, 58 * TS + 14, {}); setSolid(33, 58, 1, 1); setSolid(36, 58, 1, 1);
  lights.push({ x: 35 * TS, y: 57 * TS, r: 38, col: '#ffcf7a' });
  trees.push([29, 55, 'round'], [40, 55, 'round']);
  for (const x of [30, 39]) poe(makeBancoPraca(), x, 57, 2);   // bancos de frente pra rua, do tamanho dos da praça
}
