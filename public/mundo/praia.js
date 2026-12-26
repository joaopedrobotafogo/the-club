/* PRAIA: quiosques, posto do salva-vidas, guarda-sóis com espreguiçadeiras, rede de futevôlei e enfeites da areia.
   Carrega antes do theclub.js; montarPraia é chamada pelo buildWorld. */
const PR_TINTA = '#20180f';

// quiosque de palha com balcão, prateleira e banquinhos
function makeQuiosquePR(nome, cor, fruta) {
  return dayNight(84, 66, (g, lit, r) => {
    // fundo e prateleira
    rect(g, lit ? '#d9964a' : '#6b4526', 10, 20, 64, 26); for (let x = 14; x < 74; x += 6) rect(g, lit ? '#c07f38' : '#5a381e', x, 20, 1, 26);
    rect(g, '#3f2614', 12, 32, 60, 1);
    for (let i = 0; i < 13; i++) { const k = ['#3fae5a', '#e2533f', '#f2b632', '#4aa3d6', '#f4f4f4'][(i * 3) % 5]; rect(g, k, 14 + i * 4 + (i > 7 ? 2 : 0), 27, 2, 5); rect(g, '#fff', 14 + i * 4 + (i > 7 ? 2 : 0), 26, 2, 1); }
    // esteios
    for (const x of [7, 73]) { rect(g, '#8a5f34', x, 18, 4, 42); rect(g, '#a97a48', x, 18, 1, 42); for (let y = 22; y < 58; y += 7) rect(g, '#6b4524', x, y, 4, 1); }
    // telhado de palha em camadas, com a beirada desfiada
    for (let y = 0; y < 19; y++) { const m = Math.max(0, 14 - Math.round(y * .8)), c = ['#d9b56a', '#cfa95c', '#e3c27c', '#c79c4e'][y % 4]; rect(g, c, m, y, 84 - m * 2, 1); }
    for (let i = 0; i < 230; i++) { const y = r() * 18 | 0, m = Math.max(0, 14 - Math.round(y * .8)); rect(g, r() < .5 ? '#a67c38' : '#f0d594', m + (r() * (84 - m * 2) | 0), y, 1, 2); }
    for (const y of [6, 12]) rect(g, '#a67c38', Math.max(0, 14 - Math.round(y * .8)), y, 84 - 2 * Math.max(0, 14 - Math.round(y * .8)), 1);
    for (let x = 0; x < 84; x += 2) rect(g, x % 4 ? '#c79c4e' : '#b0853f', x, 19, 2, 1 + (r() * 3 | 0));
    // cocos pendurados e lampadinhas
    for (let x = 14; x < 72; x += 8) { rect(g, '#4a2f18', x, 20, 1, 2); disc(g, x, 23, 1, lit ? '#ffe89a' : '#d9c48a'); }
    // balcão
    rect(g, '#e2ba7c', 3, 44, 78, 4); rect(g, '#f2d09a', 3, 44, 78, 1); rect(g, '#9a6c3a', 3, 47, 78, 1);
    rect(g, cor, 6, 48, 72, 13); for (let x = 10; x < 78; x += 6) rect(g, shade(cor, -.16), x, 48, 1, 13); rect(g, shade(cor, -.3), 6, 59, 72, 2);
    const w = textW(nome) + 8, x0 = 42 - (w >> 1); rect(g, shade(cor, -.4), x0 - 1, 49, w + 2, 10); rect(g, '#fff6e0', x0, 50, w, 8); ptext(g, nome, x0 + 4, 52, shade(cor, -.35));
    // em cima do balcão
    if (fruta === 'coco') for (const x of [10, 17, 64, 71]) { disc(g, x, 41, 3, '#4fae48'); rect(g, '#7fd06c', x - 2, 39, 2, 1); rect(g, '#f4f4ee', x - 1, 38, 3, 1); rect(g, '#e2533f', x + 1, 34, 1, 4); }
    else for (const [x, k] of [[10, '#6a2f86'], [17, '#f2992e'], [64, '#e2533f'], [71, '#6a2f86']]) { rect(g, '#eaf6fb', x - 2, 37, 6, 7); rect(g, k, x - 1, 39, 4, 5); rect(g, '#fff', x + 2, 34, 1, 4); }
    // banquinhos
    for (const x of [8, 67]) { rect(g, '#c98f55', x, 56, 9, 2); rect(g, '#e2ab6c', x, 56, 9, 1); rect(g, '#6b4524', x + 1, 58, 1, 7); rect(g, '#6b4524', x + 7, 58, 1, 7); rect(g, '#6b4524', x + 1, 61, 7, 1); }
  }, PR_TINTA);
}

// posto do salva-vidas: cadeirão alto de madeira branca com toldo, escadinha e boia
function makeSalvaVidas() {
  const [c, g] = cv(44, 74), B = '#f6f4ee', b = '#c9c6bd', V = '#d9342b';
  for (let y = 40; y < 72; y++) { const d = (y - 40) / 32 * 5 | 0; rect(g, B, 9 - d, y, 3, 1); rect(g, b, 11 - d, y, 1, 1); rect(g, B, 32 + d, y, 3, 1); rect(g, b, 34 + d, y, 1, 1); }   // pés abertos
  rect(g, B, 6, 56, 32, 2); rect(g, b, 6, 58, 32, 1);
  for (let i = 0; i < 12; i++) { rect(g, b, 8 + i, 44 + i, 2, 1); rect(g, b, 34 - i, 44 + i, 2, 1); }
  rect(g, '#b9854c', 17, 42, 2, 30); rect(g, '#b9854c', 25, 42, 2, 30); for (let y = 46; y < 71; y += 5) { rect(g, '#d9a566', 17, y, 10, 2); rect(g, '#8a5f34', 17, y + 2, 10, 1); }   // escadinha
  for (const x of [7, 35]) { rect(g, B, x, 10, 2, 32); rect(g, b, x + 1, 10, 1, 32); }   // hastes do toldo
  rect(g, '#2f6fd6', 11, 17, 22, 21); for (let x = 15; x < 32; x += 4) rect(g, '#2558ad', x, 17, 1, 21); rect(g, '#7fb0f2', 11, 17, 22, 1);   // encosto
  rect(g, B, 4, 38, 36, 4); rect(g, '#fff', 4, 38, 36, 1); rect(g, b, 4, 41, 36, 2);   // assento
  rect(g, B, 9, 31, 4, 2); rect(g, B, 31, 31, 4, 2);
  for (let y = 0; y < 9; y++) { const m = Math.max(0, 5 - y); for (let x = m; x < 44 - m; x++) rect(g, ((x + 2) / 6 | 0) & 1 ? V : '#fffaf0', x, y + 1, 1, 1); }   // toldo listrado
  for (let x = 0; x < 44; x += 6) rect(g, (((x + 2) / 6 | 0) & 1) ? shade(V, -.2) : '#ddd6c6', x + 1, 10, 4, 2);
  disc(g, 37, 49, 5, V); for (const [x, y] of [[-5, -1], [3, -1], [-1, -5], [-1, 3]]) rect(g, '#fff', 37 + x, 49 + y, 3, 3); disc(g, 37, 49, 1, '#8a6f4a');   // boia
  outline(c, PR_TINTA); addShadow(c, 22, 71, 19, 2, .25); return c;
}
function makeBandeiraPR() {
  const [c, g] = cv(26, 48);
  rect(g, '#d9d4c8', 3, 2, 2, 44); rect(g, '#f4f1e8', 3, 2, 1, 44); disc(g, 4, 2, 1, '#f2c230');
  for (let x = 0; x < 18; x++) { const y = 5 + Math.round(Math.sin(x / 3)); rect(g, '#2fa35a', 5 + x, y, 1, 11); rect(g, '#57c67e', 5 + x, y, 1, 1); rect(g, '#22834a', 5 + x, y + 10, 1, 1); }
  outline(c, PR_TINTA); addShadow(c, 5, 46, 5, 1, .25); return c;
}

// guarda-sol grande com duas espreguiçadeiras e o isopor
function makeBarracaPR(cor) {
  const [c, g] = cv(58, 48);
  for (const [x, k] of [[2, 1], [40, -1]]) {   // espreguiçadeiras
    rect(g, '#8a5f34', x + 1, 34, 1, 12); rect(g, '#8a5f34', x + 14, 34, 1, 12);
    rect(g, '#e8c48a', x, 25, 16, 9); rect(g, cor, x + 2, 25, 12, 9); rect(g, '#fafafa', x + 5, 25, 2, 9); rect(g, '#fafafa', x + 10, 25, 2, 9); rect(g, '#fff', x + 3, 25, 10, 3);
    rect(g, shade(cor, -.15), x + 1, 34, 14, 9); rect(g, '#e2e2e2', x + 5, 34, 2, 9); rect(g, '#e2e2e2', x + 10, 34, 2, 9); rect(g, '#b98a52', x, 34, 16, 1); rect(g, '#b98a52', x, 43, 16, 1);
  }
  rect(g, '#eef3f7', 21, 38, 9, 7); rect(g, '#3f8fd0', 21, 38, 9, 2); rect(g, '#c5d2dc', 21, 44, 9, 1);   // isopor
  rect(g, '#e4ded0', 31, 14, 2, 32); rect(g, '#fff', 31, 14, 1, 32);
  for (let y = 0; y < 15; y++) {   // copa em gomos
    const w = Math.round(21 * Math.sqrt(1 - ((15 - y) / 16) ** 2));
    for (let x = -w; x < w; x++) { const q = Math.floor((x / Math.max(1, w) + 1) * 3.999), k = q & 1 ? '#fafafa' : cor; rect(g, x > w * .45 ? shade(k, -.14) : y < 4 ? shade(k, .12) : k, 32 + x, 3 + y, 1, 1); }
  }
  for (let i = 0; i < 8; i++) rect(g, i & 1 ? '#dcdcdc' : shade(cor, -.25), 12 + i * 5, 18, 4, 2);
  rect(g, '#f2c230', 31, 0, 2, 3); outline(c, PR_TINTA); addShadow(c, 30, 45, 26, 2, .22); return c;
}

function makeRedePR(w) {
  const [c, g] = cv(w, 34);
  for (let y = 9; y < 20; y += 2) rect(g, 'rgba(24,30,42,.6)', 5, y, w - 10, 1); for (let x = 6; x < w - 5; x += 3) rect(g, 'rgba(24,30,42,.5)', x, 8, 1, 12);
  rect(g, '#fdfdfd', 4, 5, w - 8, 3); rect(g, '#cfd6de', 4, 7, w - 8, 1); rect(g, '#f2c230', 4, 20, w - 8, 2);
  const t = 'THE CLUB', tw = textW(t); rect(g, '#1f4fae', (w - tw >> 1) - 4, 3, tw + 8, 7); ptext(g, t, w - tw >> 1, 4, '#fff');
  for (const x of [0, w - 5]) { rect(g, '#b98a52', x + 1, 0, 3, 33); rect(g, '#2f6fd6', x, 10, 5, 21); rect(g, '#5b93ea', x, 10, 1, 21); rect(g, '#fff', x, 15, 5, 2); rect(g, '#fff', x, 24, 5, 2); }
  for (const x of [22, w - 24]) for (let y = 0; y < 8; y++) rect(g, y >> 1 & 1 ? '#fff' : '#e23b3b', x, y - 0, 1, 1);
  outline(c, PR_TINTA); return c;
}
function makePlacaPR() {
  const t = 'FUTEVOLEI', W = textW(t) + 12, [c, g] = cv(W, 38);
  rect(g, '#6b4428', 6, 14, 3, 23); rect(g, '#6b4428', W - 9, 14, 3, 23);
  rect(g, '#b98352', 0, 7, W, 14); rect(g, '#d6a06a', 0, 7, W, 1); rect(g, '#8f6038', 0, 13, W, 1); rect(g, '#8f6038', 0, 20, W, 1); rect(g, '#1f4fae', 2, 9, W - 4, 10); ptext(g, t, 6, 11, '#fff');
  disc(g, W >> 1, 5, 4, '#f7f3e6'); rect(g, '#f2c230', (W >> 1) - 3, 3, 3, 2); rect(g, '#2f6fd6', (W >> 1) + 1, 5, 3, 2); outline(c, PR_TINTA); addShadow(c, W >> 1, 36, 18, 1, .22); return c;
}
function makePranchasPR() {
  const [c, g] = cv(36, 46);
  [['#f2f2ee', '#e2533f', 0], ['#ffd34d', '#2f6fd6', -3], ['#4fc3c9', '#fff', 1]].forEach(([k, f, dy], i) => {
    const x = 7 + i * 11; for (let y = 0; y < 36; y++) { const w = Math.round(4 * Math.sin(Math.min(1, (y + 2) / 20) * Math.PI / 2)); rect(g, k, x - w, 5 + dy + y, w * 2 + 1, 1); rect(g, shade(k, -.18), x + w, 5 + dy + y, 1, 1); }
    rect(g, f, x, 7 + dy, 1, 33); rect(g, f, x - 3, 18 + dy, 7, 2);
  });
  rect(g, '#8a5f34', 0, 32, 36, 3); rect(g, '#b98a52', 0, 32, 36, 1); rect(g, '#6b4524', 1, 32, 2, 12); rect(g, '#6b4524', 33, 32, 2, 12);
  outline(c, PR_TINTA); addShadow(c, 18, 43, 16, 2, .22); return c;
}
// chuveiro: poste, base no chão e água são desenhos separados, pra dar pra ficar embaixo dela
function makeDuchaPR() {
  const [c, g] = cv(32, 54);
  rect(g, '#cfd6de', 2, 49, 11, 4); rect(g, '#eef2f6', 2, 49, 11, 1); rect(g, '#4aa3d6', 5, 12, 5, 38); rect(g, '#8ccdf0', 5, 12, 1, 38); rect(g, '#2f7fae', 9, 12, 1, 38); rect(g, '#fff', 5, 18, 5, 2); rect(g, '#fff', 5, 42, 5, 2);
  rect(g, '#aeb6c0', 7, 3, 2, 10); rect(g, '#dfe5ea', 7, 3, 17, 1); rect(g, '#aeb6c0', 7, 4, 18, 1); rect(g, '#aeb6c0', 23, 4, 2, 4); rect(g, '#8a929c', 19, 8, 10, 2); rect(g, '#6a727c', 20, 10, 8, 1);
  rect(g, '#e23b3b', 10, 29, 3, 3); rect(g, '#ff8a80', 10, 29, 1, 1); outline(c, PR_TINTA); return c;
}
function makeBaseDuchaPR() {
  const [c, g] = cv(24, 14);
  rect(g, '#9aa4ae', 0, 1, 24, 12); rect(g, '#d5dce2', 1, 1, 22, 10); for (let y = 3; y < 11; y += 3) rect(g, '#b7c0c9', 1, y, 22, 1); for (let x = 5; x < 23; x += 6) rect(g, '#b7c0c9', x, 1, 1, 10); rect(g, '#4c555f', 10, 5, 4, 2); return c;
}
const makeAguaPR = (f) => {
  const [c, g] = cv(24, 50);
  rect(g, 'rgba(120,200,240,.30)', 3, 41, 18, 6); rect(g, 'rgba(120,200,240,.30)', 1, 43, 22, 3);
  // de baixo do bocal (y 8) até o piso (y 46)
  for (let i = 0; i < 9; i++) for (let y = 4 + (i * 5 + f * 2) % 8; y < 46; y += 8) {
    const a = Math.max(8, y), b = Math.min(46, y + 4), d = Math.round((i - 4) * (a - 8) / 38);
    if (b > a) rect(g, i % 3 ? 'rgba(150,215,248,.80)' : 'rgba(240,252,255,.92)', 8 + i + d, a, 1, b - a);
  }
  for (const [x, k] of [[4, 0], [8, 2], [12, 1], [16, 3], [19, 1]]) { const h = (f + k) % 4; if (h < 3) { rect(g, '#eaf9ff', x - h, 46 - h, 1, 1); rect(g, '#bfe8fb', x + h, 47 - h, 1, 1); } }
  return c;
};
function porDuchaPR(tx, ty) {
  const cx = (tx + 1.5) * TS, chao = ty * TS + 15;
  placeSprite(makeDuchaPR(), tx * TS, chao, {}); setSolid(tx, ty, 1, 1); reserve(tx, ty, 2, 2);
  placeSprite(makeBaseDuchaPR(), cx - 12, chao + 1, { key: -1 });
  const agua = placeSprite(cv(24, 50)[0], cx - 12, chao + 1, { key: chao + 3 }), quadros = [0, 1, 2, 3].map(makeAguaPR);
  const it = addInteract({ x: cx, y: chao - 2, r: 22, kind: 'flavor' });
  const rotulo = (on) => { it.title = on ? '🚿 Chuveiro ligado' : '🚿 Chuveiro'; it.label = on ? 'Desligar a água' : 'Ligar a água'; };
  it.acao = () => { const on = !agua.fr; if (on) agua.fr = quadros; else delete agua.fr; rotulo(on); try { sndInit(); tone(on ? 520 : 380, .05, { type: 'square', vol: .04 }); if (on) noise(.7, { vol: .05, ft: 'bandpass', f: 3200 }); } catch (_) { /* sem som */ } };
  rotulo(false);
}
function makeBarcoPR() {   // barquinho de pesca puxado pra areia
  const [c, g] = cv(72, 34);
  for (let y = 0; y < 16; y++) { const a = Math.round(y * .8), k = y < 3 ? '#f6f1e2' : y < 8 ? '#2f7fc4' : y < 10 ? '#f2c230' : '#e8e2d0'; rect(g, k, 3 + a, 14 + y, 66 - a * 2 + (y < 5 ? 0 : -y >> 2), 1); }
  rect(g, '#7a5230', 7, 11, 58, 4); rect(g, '#5a3a20', 9, 12, 54, 2); for (const x of [20, 36, 51]) { rect(g, '#c98f55', x, 10, 5, 5); rect(g, '#e2ab6c', x, 10, 5, 1); }
  rect(g, '#f6f1e2', 1, 10, 6, 5); rect(g, '#f6f1e2', 65, 11, 6, 4); for (let i = 0; i < 26; i++) rect(g, '#b98a52', 26 + i, 9 - (i >> 2), 1, 2); rect(g, '#d9a566', 51, 1, 6, 3);
  ptext(g, 'IARA', 26, 18, '#fff'); rect(g, '#8a5f34', 14, 30, 8, 3); rect(g, '#8a5f34', 48, 30, 8, 3); outline(c, PR_TINTA); addShadow(c, 36, 31, 30, 2, .25); return c;
}
function makeCasteloPR() {
  const [c, g] = cv(30, 24), A = '#d9b06a', a = '#b98d49', l = '#f0d090';
  for (const [x, y, w] of [[2, 9, 6], [16, 9, 6], [8, 4, 8]]) { rect(g, A, x, y, w, 21 - y); rect(g, l, x, y, 1, 21 - y); rect(g, a, x + w - 1, y, 1, 21 - y); for (let i = 0; i < w; i += 3) rect(g, A, x + i, y - 2, 2, 2); }
  rect(g, A, 7, 13, 10, 8); rect(g, '#7a5a2c', 10, 15, 4, 6); rect(g, '#6b4524', 12, 0, 1, 3); rect(g, '#e2533f', 13, 0, 4, 2);
  rect(g, '#e2533f', 23, 15, 6, 6); rect(g, '#ff8a75', 23, 15, 6, 1); outline(c, '#5a4020'); addShadow(c, 14, 21, 13, 2, .2); return c;
}
function makeLixeirasPR() {
  const [c, g] = cv(30, 24);
  [['#2f6fd6', 2], ['#e23b3b', 11], ['#2fa35a', 20]].forEach(([k, x]) => { rect(g, k, x, 7, 8, 14); rect(g, shade(k, .3), x, 7, 1, 14); rect(g, shade(k, -.3), x + 7, 7, 1, 14); rect(g, shade(k, -.35), x, 4, 8, 3); rect(g, '#fff', x + 3, 12, 2, 3); });
  outline(c, PR_TINTA); addShadow(c, 15, 21, 14, 1, .22); return c;
}
function makeMesaPR(cor) {   // mesa do quiosque com guarda-sol pequeno e duas cadeiras
  const [c, g] = cv(40, 42);
  for (const [x, e] of [[2, 0], [30, 7]]) { rect(g, cor, x + e, 22, 1, 10); rect(g, cor, x, 30, 8, 3); rect(g, shade(cor, -.25), x, 33, 1, 7); rect(g, shade(cor, -.25), x + 7, 33, 1, 7); }
  rect(g, '#f4f4f0', 11, 28, 18, 4); rect(g, '#cfcfc8', 11, 32, 18, 1); rect(g, '#cfcfc8', 13, 33, 1, 7); rect(g, '#cfcfc8', 26, 33, 1, 7); disc(g, 15, 26, 2, '#4fae48'); rect(g, '#e2533f', 16, 22, 1, 3); rect(g, '#f2b632', 24, 25, 2, 4);
  rect(g, '#e4ded0', 19, 10, 2, 19); for (let y = 0; y < 10; y++) { const w = Math.round(16 * Math.sqrt(1 - ((10 - y) / 11) ** 2)); for (let x = -w; x < w; x++) rect(g, Math.floor((x / Math.max(1, w) + 1) * 2.999) & 1 ? '#fafafa' : cor, 20 + x, 2 + y, 1, 1); }
  outline(c, PR_TINTA); addShadow(c, 20, 39, 17, 2, .22); return c;
}

function montarPraia() {
  const B = HR[NH] + 7, cx0 = 20, cx1 = 32; reserve(cx0 - 1, B, cx1 - cx0 + 3, 7);
  // encosta a base do desenho no fim do quadrado e fecha só os quadrados que ele ocupa no chão
  const poe = (spr, x, y, w) => { if (!spr) return; placeSprite(spr, x * TS + ((w * TS - (spr.day || spr).width) >> 1), y * TS + 15, {}); setSolid(x, y, w, 1); reserve(x, y, w, 1); };
  courtLines.push([cx0, B + .4, cx1 - cx0, 5.6]);
  placeSprite(makeRedePR((cx1 - cx0) * TS), cx0 * TS, (B + 3) * TS + 8, {});
  addInteract({ x: (cx0 - 1) * TS, y: (B + 3) * TS, r: 30, kind: 'place', id: 'praia' });
  placeSprite(makePlacaPR(), (cx0 - 3) * TS, (B + 2) * TS, {});
  for (const [x, nome, cor, f, mesa] of [[43, 'COCO GELADO', '#2fa35a', 'coco', 41], [71, 'ACAI E SUCOS', '#8a4bb0', 'suco', 76]]) {
    poe(makeQuiosquePR(nome, cor, f), x, B + 1, 5); lights.push({ x: (x + 2.5) * TS, y: (B + 1) * TS, r: 62, col: '#ffcf7a' });
    poe(makeMesaPR(cor), mesa, B + 3, 2); poe(makeLixeirasPR(), x + 5, B, 2);
  }
  poe(makeSalvaVidas(), 56, B + 3, 2); poe(makeBandeiraPR(), 59, B + 3, 1);
  for (const x of [4, 10, 37, 40, 52, 61, 64, 79, 84]) if (!occ[(B + 3) * MW + x]) trees.push([x, B + ((x * 7) % 3), 'palm']);
  for (const [x, y, c] of [[8, 3, '#e23b3b'], [38, 4, '#2f6fd6'], [50, 4, '#f2b632'], [62, 4, '#2fa35a'], [82, 4, '#ff7aa8'], [14, 4, '#9b59b6']]) poe(makeBarracaPR(c), x - 1, B + y, 3);
  poe(makePranchasPR(), 12, B + 1, 2); porDuchaPR(34, B); poe(makeBarcoPR(), 66, B + 4, 4); poe(makeCasteloPR(), 54, B + 5, 1);
  towels.push([5, B + 5, '#4fc3c9', 0], [35, B + 3, '#e2533f', 0], [46, B + 4, '#8a4bb0', 0], [78, B + 5, '#f2992e', 0]);
}
