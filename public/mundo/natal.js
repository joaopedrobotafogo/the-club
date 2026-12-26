/* NATAL NA CIDADE (10 a 25/12, regra em /natal.js): neve no chão e nos telhados, praia vazia, árvore gigante e pisca-pisca.
   Fora da época este arquivo não faz nada. */
(() => {
  'use strict';
  setInterval(() => { if (window.ehNatal() !== window.NATAL && !INT && !player.inVeh) { saveState(); location.reload(); } }, 60000);   // virou o dia com a cidade aberta
  if (!window.NATAL) return;
  const CORES = ['#ff4d5e', '#ffd23f', '#47e584', '#4cc9ff', '#ff8ad1'];
  const macio = (x, y, n) => {   // manchas arredondadas, sem quadrados
    const a = Math.floor(x / n), b = Math.floor(y / n), u = x / n - a, v = y / n - b, k = u * u * (3 - 2 * u), l = v * v * (3 - 2 * v);
    return (hash2(a, b) * (1 - k) + hash2(a + 1, b) * k) * (1 - l) + (hash2(a, b + 1) * (1 - k) + hash2(a + 1, b + 1) * k) * l;
  };
  const ruido = (x, y) => macio(x, y, 26) * .55 + macio(x + 90, y + 40, 9) * .33 + hash2(x, y) * .12;
  const ler = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height);
  const copia = (c) => { const [n, g] = cv(c.width, c.height); g.drawImage(c, 0, 0); return n; };
  const NEVE = ['#dbe6f1', '#e6eef7', '#f1f7fc', '#ffffff'].map(hex2rgb);

  // ---------- chão ----------
  function nevarChao(c, tipo) {
    const g = c.getContext('2d'), id = ler(c), d = id.data, W = c.width;
    const mistura = (i, k) => { d[i] += (240 - d[i]) * k; d[i + 1] += (246 - d[i + 1]) * k; d[i + 2] += (252 - d[i + 2]) * k; };
    for (let y = 0; y < c.height; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4; if (d[i + 3] < 200) continue;
      const t = tipo(x, y), verde = d[i + 1] > d[i] + 10 && d[i + 1] > d[i + 2] + 10, n = ruido(x, y);
      if (t === T_.FIELD) { mistura(i, n > .6 ? .75 : .4); continue; }
      if (t === T_.GRASS || t === T_.SAND || t === T_.PATH) {
        if (verde ? d[i + 1] < 120 : t === T_.GRASS) { mistura(i, verde ? .42 : n > .62 ? .45 : .06); continue; }
        if (t !== T_.GRASS && n < (t === T_.SAND ? .3 : .42)) { mistura(i, .25); continue; }
        const s = NEVE[hash2(x, y) > .97 ? 3 : n < .36 ? 0 : n < .62 ? 1 : 2]; d[i] = s[0]; d[i + 1] = s[1]; d[i + 2] = s[2]; continue;
      }
      if (t === T_.ROAD || t === T_.ASPH) { if (n > .64) mistura(i, .3); continue; }
      if (t === T_.POOL || t === T_.LAKE) { mistura(i, .55); continue; }
      if (t === T_.SEA) continue;
      if (n > .6) mistura(i, .75); else if (n > .56) mistura(i, .35);
    }
    g.putImageData(id, 0, 0);
  }

  // ---------- telhados, árvores e placas ----------
  window.natalNeve = (c, esp) => c && nevar(c, esp);
  function nevar(c, esp) {
    const n = copia(c), g = n.getContext('2d'), id = ler(c), d = id.data, W = c.width, H = c.height, op = (x, y) => y >= 0 && y < H && d[(y * W + x) * 4 + 3] > 200;
    for (let x = 1; x < W - 1; x++) { let topo = true; for (let y = 0; y < H - 5; y++) {
      if (!op(x, y) || op(x, y - 1)) continue;
      let k = 0; while (k < 6 && op(x, y + k)) k++; if (k < 6) continue;
      const h = topo ? 2 + (hash2(x >> 1, 7) * esp | 0) : 1 + (hash2(x >> 1, y) * 1.5 | 0); topo = false;
      rect(g, '#f6fbff', x, y + 1, 1, h); rect(g, '#c9d9ea', x, y + 1 + h, 1, 1);
    } }
    return n;
  }
  const brilho = (c) => { const g = c.getContext('2d'), id = ler(c), d = id.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && d[i + 1] >= 138 && d[i + 1] > d[i] + 10 && d[i + 1] > d[i + 2] + 10) { d[i] = 232; d[i + 1] = 242; d[i + 2] = 251; } g.putImageData(id, 0, 0); return c; };
  function luzes(c, q) {   // pisca-pisca no contorno do telhado
    const n = copia(c), g = n.getContext('2d'), d = ler(c).data, W = c.width; let k = 0;
    for (let x = 4; x < W - 4; x += 6, k++) { let y = 0; while (y < c.height && d[(y * W + x) * 4 + 3] < 200) y++; if (y > c.height * .6) continue; const on = (k + q) % 2, cor = CORES[k % 5]; rect(g, '#1c3a2a', x - 2, y + 5, 5, 1); rect(g, on ? cor : shade(cor, -.5), x - 1, y + 6, 2, 3); if (on) rect(g, '#fff', x - 1, y + 6, 1, 1); }
    return n;
  }

  const arvore = makeTree;
  makeTree = function (seed, kind) {
    const c = brilho(arvore(seed, kind)); if (kind !== 'pine') return c;
    const g = c.getContext('2d');   // todo pinheiro vira árvore de Natal
    for (const [x, y, k] of [[13, 12, 0], [17, 15, 1], [11, 20, 3], [18, 23, 4], [14, 26, 1], [9, 30, 0], [20, 31, 2], [15, 33, 3]]) { rect(g, CORES[k], x, y, 2, 2); rect(g, '#fff', x, y, 1, 1); }
    rect(g, '#ffd23f', 13, 2, 4, 2); rect(g, '#ffd23f', 14, 1, 2, 4); rect(g, '#fff6c8', 14, 2, 1, 1); return c;
  };
  for (const [nome, x, y] of [['makeLamp', 5, 14], ['makeLampiao', 12, 22]]) {   // laço e festão nos postes
    const f = nome === 'makeLamp' ? makeLamp : makeLampiao;
    const novo = function (v) { const c = f(v); for (const alvo of [c, c.night]) { if (!alvo) continue; const g = alvo.getContext('2d'); for (let k = 0; k < 14; k += 2) rect(g, k % 4 ? '#2fa35a' : '#e23b3b', x + (k / 2 % 3), y + 6 + k, 2, 2); rect(g, '#e23b3b', x - 3, y, 3, 4); rect(g, '#e23b3b', x + 3, y, 3, 4); rect(g, '#ffd23f', x, y + 1, 3, 3); } return c; };
    if (nome === 'makeLamp') makeLamp = novo; else makeLampiao = novo;
  }
  makeBarracaPR = makeMesaPR = () => null;   // ninguém abre guarda-sol na neve

  function arvoreGigante(q) {
    const [c, g] = cv(96, 138), X = 48; rect(g, '#5a3a22', X - 5, 112, 10, 14); rect(g, '#7a5230', X - 5, 112, 3, 14);
    for (let i = 0; i < 6; i++) { const y = 14 + i * 16, w = 14 + i * 6; for (let k = 0; k < 22; k++) { const m = w * (k + 3) / 25 | 0; for (let x = -m; x < m; x++) { const h = hash2(x + i * 31, y + k); rect(g, k > 18 ? '#1d5a30' : h < .25 ? '#24703a' : h < .8 ? '#2f8a48' : '#46a85e', X + x, y + k, 1, 1); } if (k % 3 === 0) { rect(g, '#f2f8fd', X - m, y + k, 3, 2); rect(g, '#dbe8f4', X + m - 2, y + k, 2, 2); } } }
    for (let i = 0; i < 5; i++) { const y = 30 + i * 17, w = 10 + i * 6.4; for (let x = -w | 0; x <= w; x++) rect(g, x % 3 ? '#ffd23f' : '#fff2b8', X + x, y + Math.round((1 - (x / w) ** 2) * 5), 1, 2); }
    let n = 0; for (let y = 26; y < 110; y += 9) { const w = (y - 8) * .37; for (let x = -w + 4 + (n % 2) * 4; x < w - 3; x += 10, n++) { const on = (n + q) % 2, cor = CORES[n % 5]; disc(g, X + x | 0, y, 2, on ? cor : shade(cor, -.35)); if (on) rect(g, '#fff', (X + x | 0) - 1, y - 1, 1, 1); } }
    rect(g, '#ffd23f', X - 7, 7, 14, 3); for (let k = 0; k < 8; k++) { rect(g, '#ffd23f', X - (k >> 1) - 1, k, (k >> 1) * 2 + 2, 1); } rect(g, '#ffd23f', X - 5, 10, 4, 4); rect(g, '#ffd23f', X + 1, 10, 4, 4); rect(g, q ? '#fff' : '#fff2b8', X - 2, 5, 3, 4);
    for (const [x, y, w, h, a, b] of [[8, 116, 15, 13, '#d8283a', '#ffd23f'], [25, 119, 12, 10, '#2f6fd6', '#fff'], [59, 117, 14, 12, '#2fa35a', '#ffd23f'], [75, 120, 11, 9, '#9b59b6', '#fff'], [40, 122, 10, 8, '#f4f4f4', '#d8283a']]) { rect(g, a, x, y, w, h); rect(g, shade(a, .25), x, y, w, 2); rect(g, b, x + (w >> 1) - 1, y, 2, h); rect(g, b, x, y + (h >> 1), w, 2); rect(g, b, x + (w >> 1) - 3, y - 2, 2, 2); rect(g, b, x + (w >> 1) + 1, y - 2, 2, 2); }
    outline(c, '#0f2417'); addShadow(c, X, 130, 42, 6); return c;
  }
  function papaiNoel(q) {
    const [c, g] = cv(78, 44), R = '#d8283a';   // trenó, saco de presentes e o bom velhinho acenando
    rect(g, '#e0b54a', 2, 38, 44, 2); rect(g, '#e0b54a', 45, 34, 2, 5); for (const x of [10, 34]) rect(g, '#e0b54a', x, 34, 2, 5); rect(g, '#a01c2c', 4, 22, 38, 13); rect(g, R, 4, 22, 38, 3); rect(g, '#ffd23f', 4, 30, 38, 1); rect(g, '#a01c2c', 0, 16, 6, 14);
    disc(g, 14, 16, 8, '#8a5a32'); rect(g, '#a8774b', 9, 10, 5, 8); rect(g, '#2f6fd6', 18, 5, 8, 8); rect(g, '#fff', 21, 5, 2, 8); rect(g, '#2fa35a', 8, 4, 7, 7); rect(g, '#ffd23f', 11, 4, 1, 7); rect(g, '#ffd23f', 27, 11, 8, 10); rect(g, R, 30, 11, 2, 10);
    const x = 55; rect(g, '#1a1a20', x, 38, 6, 4); rect(g, '#1a1a20', x + 8, 38, 6, 4); rect(g, R, x, 33, 14, 6); rect(g, R, x - 2, 22, 18, 13); rect(g, '#fff', x + 6, 22, 3, 13); rect(g, '#fff', x - 2, 34, 18, 2); rect(g, '#1a1a20', x - 2, 29, 18, 3); rect(g, '#ffd23f', x + 5, 29, 4, 3);
    rect(g, '#f3c48c', x + 1, 13, 12, 8); rect(g, '#fff', x - 1, 17, 16, 5); rect(g, '#fff', x + 2, 21, 10, 4); rect(g, '#1a1a20', x + 4, 14, 1, 2); rect(g, '#1a1a20', x + 9, 14, 1, 2); rect(g, '#e88', x + 6, 16, 2, 1); rect(g, '#c0392b', x + 5, 19, 4, 1);
    rect(g, '#fff', x - 1, 10, 16, 3); rect(g, R, x + 1, 5, 12, 5); rect(g, R, x + 4, 2, 10, 4); rect(g, '#fff', x + 13, 4, 4, 4);
    if (q) { rect(g, R, x + 15, 12, 4, 11); rect(g, '#fff', x + 15, 11, 4, 2); rect(g, '#1a1a20', x + 15, 7, 4, 4); } else { rect(g, R, x + 16, 20, 5, 4); rect(g, '#1a1a20', x + 19, 16, 3, 5); } rect(g, R, x - 5, 23, 4, 9); rect(g, '#1a1a20', x - 5, 31, 4, 3);
    outline(c, '#1a1012'); addShadow(c, 38, 41, 34, 2); return c;
  }
  function bonecoDeNeve(k) {
    const [c, g] = cv(30, 40), cor = CORES[k % 5]; disc(g, 15, 28, 8, '#f4f9fd'); disc(g, 15, 15, 6, '#fbfdff'); rect(g, '#cddceb', 18, 30, 4, 4); rect(g, '#cddceb', 17, 18, 3, 2);
    rect(g, cor, 9, 19, 12, 3); rect(g, shade(cor, -.2), 18, 21, 3, 7); rect(g, '#1a1a20', 12, 13, 2, 2); rect(g, '#1a1a20', 17, 13, 2, 2); rect(g, '#ff8a2a', 15, 15, 5, 2); for (const y of [25, 29, 33]) rect(g, '#1a1a20', 14, y, 2, 2);
    rect(g, '#1a1a20', 8, 8, 14, 2); rect(g, '#2a2a34', 11, 1, 8, 8); rect(g, cor, 11, 6, 8, 2); rect(g, '#6b4428', 2, 22, 6, 2); rect(g, '#6b4428', 2, 19, 2, 4); rect(g, '#6b4428', 22, 22, 6, 2); rect(g, '#6b4428', 26, 18, 2, 5); outline(c, '#33465c'); addShadow(c, 15, 37, 10, 2); return c;
  }

  const piscam = [];
  const montar = buildWorld;
  buildWorld = function () {
    montar();
    const sai = (o) => { const tx = (o.x + o.w / 2) / TS, ty = o.key / TS; return tx > 28 && tx < 37 && ty > 9 && ty < 15; };   // abre espaço pra árvore gigante
    for (const lista of [statics, ...chunks]) for (let i = lista.length - 1; i >= 0; i--) if (sai(lista[i])) lista.splice(i, 1);
    setSolid(28, 9, 8, 5, 0);
    const feitos = new Map(), uma = (c, esp) => { if (!c) return c; if (!feitos.has(c)) feitos.set(c, nevar(c, esp)); return feitos.get(c); };
    for (const o of statics) {
      if (o.fr || o.w < 8 || o.ct) continue;      // o CT é repintado com as cores do clube (theclub.js) e neva lá
      const predio = o.w >= 60 && o.h >= 44; o.img = uma(o.img, predio ? 4 : 2); o.imgN = uma(o.imgN, predio ? 4 : 2);
      if (predio) { const a = [0, 1].map((q) => luzes(o.img, q)), b = o.imgN ? [0, 1].map((q) => luzes(o.imgN, q)) : null; piscam.push([o, a, b]); }
    }
    const por = (fr, px, by) => { placeSprite(fr[0], px, by, {}); piscam.push([statics[statics.length - 1], fr, null]); };
    por([0, 1].map(arvoreGigante), 33 * TS - 48, 13 * TS + 14); setSolid(31, 12, 4, 2); lights.push({ x: 33 * TS, y: 9 * TS, r: 90, col: '#ffe3a0' });
    por([0, 1].map(papaiNoel), 33 * TS - 39, 16 * TS + 12); setSolid(31, 16, 4, 1);
    [[10, 68], [17, 70], [35, 69], [47, 70], [66, 68], [78, 70], [28, 24], [17, 26], [40, 17], [50, 9]].forEach(([x, y], i) => { if (solid[y * MW + x]) return; placeSprite(bonecoDeNeve(i), x * TS - 7, y * TS + 15, {}); setSolid(x, y, 1, 1); });
    const z = zones.find((q) => q.name === 'Praia'); if (z) z.sub = 'Coberta de neve e vazia até o dia 25';
  };
  setInterval(() => { const q = (performance.now() / 450 | 0) % 2; for (const [o, a, b] of piscam) { o.img = a[q]; if (b) o.imgN = b[q]; } }, 450);

  const chao = renderGround;
  renderGround = function () {
    towels.length = 0; chao();
    nevarChao(groundCanvas, (x, y) => ground[(y >> 4) * MW + (x >> 4)]);
    const g = miniBase.getContext('2d'), d = ler(miniBase).data;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { const i = (y * MW + x) * 4; if (d[i + 1] > d[i] + 10 && d[i + 1] > d[i + 2] + 10) rect(g, d[i + 1] < 120 ? '#8fb3a0' : '#e6eef7', x, y, 1, 1); else if (ground[y * MW + x] === T_.SAND) rect(g, '#f1f3f4', x, y, 1, 1); }
  };
  const mar = renderSea;
  renderSea = function () { mar(); for (const c of seaFrames) { const g = c.getContext('2d'); g.globalCompositeOperation = 'source-atop'; rect(g, 'rgba(84,112,146,.34)', 0, 0, c.width, c.height); } };

  // ---------- gente: praia vazia, todo mundo agasalhado e de gorro ----------
  const sorteio = randLook; randLook = (r, k) => sorteio(r, k === 'beach' ? 'city' : k);
  const gente = spawnNPCs;
  spawnNPCs = function () {
    gente();
    for (let i = npcs.length - 1; i >= 0; i--) if (npcs[i].y > (HR[NH] + 7) * TS) npcs.splice(i, 1);
    swimmers.length = 0; npcs.forEach((n, i) => { if (i % 3) n.look.gorro = 1; });
    beach.ball.x = beach.ball.y = -9999;
  };
  updateBeach = () => {};
  const folha = getSheet, gorros = new WeakMap();
  getSheet = function (L) {
    const s = folha(L); if (!L.gorro) return s; let n = gorros.get(s); if (n) return n;
    n = copia(s); gorros.set(s, n); const g = n.getContext('2d'), d = ler(s).data;
    for (let f = 0; f < 4; f++) for (let r = 0; r < 4; r++) {
      const X = f * CW, Y = r * CH, op = (x, y) => d[((Y + y) * s.width + X + x) * 4 + 3] > 200; let t = 0; while (t < 12 && ![...Array(CW).keys()].some((x) => op(x, t))) t++;
      const y = t + 4; let a = CW, b = 0; for (let x = 0; x < CW; x++) if (op(x, y)) { a = Math.min(a, x); b = Math.max(b, x); } if (b <= a) continue;
      const w = b - a + 1, lado = r === 1 ? 1 : -1;
      rect(g, '#1d1410', X + a, Y + Math.max(0, t - 1), w, 5); rect(g, '#d8283a', X + a + 1, Y + Math.max(0, t), w - 2, 4); rect(g, '#f0556a', X + a + 2, Y + Math.max(0, t), 3, 1);
      rect(g, '#ffffff', X + a, Y + y - 1, w, 2); rect(g, '#c9d9ea', X + a, Y + y, w, 1); rect(g, '#ffffff', X + (lado > 0 ? b - 1 : a - 1), Y + t + 1, 3, 2);
    }
    return n;
  };

  // ---------- neve caindo ----------
  const flocos = Array.from({ length: 170 }, (_, i) => ({ x: Math.random() * 900, y: Math.random() * 700, v: 16 + Math.random() * 30, f: Math.random() * 6, p: .5 + (i % 3) * .3, s: i % 6 === 0 ? 2 : 1 }));
  function nevando() {
    if (window.LEVE) return;   // gráfico leve: fica a neve no chão, sai a que cai
    const t = performance.now() / 1000, m = (v, n) => ((v % n) + n) % n;
    for (const q of flocos) { ctx.fillStyle = q.s === 2 ? '#ffffff' : 'rgba(255,255,255,.8)'; ctx.fillRect(m(q.x + Math.sin(t * .8 + q.f) * 10 + t * 7 - camX * q.p, VW) | 0, m(q.y + t * q.v - camY * q.p, VH) | 0, q.s, q.s); }
  }
  const rua = render; render = function () { rua(); nevando(); };
  const dentro = renderInterior, comNeve = new WeakSet();
  renderInterior = function () {
    if (INT.outdoor) { INT.swim.length = 0; if (!comNeve.has(INT)) { comNeve.add(INT); if (INT.bg && INT.bg.getContext) nevarChao(INT.bg, () => T_.GRASS); } }
    dentro(); if (INT && INT.outdoor) nevando();
  };
})();
