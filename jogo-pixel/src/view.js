// ===== DESENHO: tudo em pixel art feito por código =====
const $ = s => document.querySelector(s), cv = $('#cv'), C = cv.getContext('2d');
const PX = 11, PZ = 7, PY = 12, OUT = '#15151c';           // pixels por metro: comprimento, largura e altura
let VW = 480, VH = 270, SC = 3, cam = { x: 0, y: 0, sh: 0 }, time = 0;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const R = (x, y, w, h, c, g = C) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
const shade0 = (h, k) => { const n = parseInt(h.slice(1), 16), f = v => Math.round(clamp(v * k, 0, 255)); return '#' + ((1 << 24) + (f(n >> 16) << 16) + (f(n >> 8 & 255) << 8) + f(n & 255)).toString(16).slice(1); };
const SHD = new Map(), shade = (h, k) => { let m = SHD.get(k); if (!m) SHD.set(k, m = Object.create(null)); return m[h] ??= shade0(h, k); };
const KITS = [
  { n: 'The Club', s: 'CLB', a: '#2450e0', b: '#47e584', num: '#ffffff', sh: '#14246e', so: '#47e584', pat: 'ombro' },
  { n: 'Rubro-negro', s: 'RUB', a: '#d3202f', b: '#17171d', num: '#ffffff', sh: '#f2f2f2', so: '#d3202f', pat: 'h' },
  { n: 'Alvinegro', s: 'ALV', a: '#f4f4f4', b: '#1c1c24', num: '#d3202f', sh: '#1c1c24', so: '#e9e9e9', pat: 'v' },
  { n: 'Verde', s: 'VER', a: '#148a48', b: '#f2f2f2', num: '#ffffff', sh: '#f2f2f2', so: '#148a48', pat: 'ombro' },
  { n: 'Tricolor', s: 'TRI', a: '#f4f4f4', b: '#d3202f', num: '#17171d', sh: '#f4f4f4', so: '#f4f4f4', pat: 'peito' },
  { n: 'Amarelo', s: 'AMA', a: '#ffd21f', b: '#178a4a', num: '#178a4a', sh: '#2450c0', so: '#f4f4f4', pat: 'ombro' },
];
const GK = [{ a: '#ff8a1f', b: '#15151c', num: '#15151c', sh: '#26262f', so: '#ff8a1f', pat: 'ombro' }, { a: '#c04ae0', b: '#15151c', num: '#fff', sh: '#26262f', so: '#c04ae0', pat: 'ombro' }];
const SKIN = ['#ffdcb8', '#f3c48c', '#e0a96a', '#c68642', '#8d5524', '#5a3519'], HAIR = ['#17131a', '#2e1d14', '#5b3417', '#d9a73b', '#17131a'];
const BOOT = ['#f4f4f4', '#ff4f7b', '#ffd23f', '#4cc9ff', '#22222a', '#47e584'];

// ---------- BONECO COM ESQUELETO: articulações em 3D, pintadas em pixels com profundidade ----------
const BW = 52, BH = 52, AX = 26, AY = 40, DIG = { 0: '757', 1: '262' }, N5 = [[7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 2, 2, 2], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7]];
const FR = { idle: 4, walk: 8, run: 8, sprint: 8, back: 8, kick: 7, pass: 5, control: 4, head: 5, slide: 3, dive: 4, down: 1, getup: 3, lunge: 3, stumble: 4, throw: 4, cele: 6, sad: 1, save: 2, skid: 1, pedalada: 8, corte: 3, elastico: 5, roleta: 4, vaca: 3, chapeu: 3, penteada: 4, lambreta: 5, diveN: 4, diveH: 4, diveHN: 4, diveM: 4, diveMN: 4, xis: 4, tras: 1, hino: 1, alta: 4, volley: 10, volleyS: 10, hold: 8, jockey: 4, flag: 1, flagR: 1, flagL: 1, sit: 2, sitsad: 2, talk: 4 };
for (const a of ['dive', 'diveN', 'diveH', 'diveHN', 'diveM', 'diveMN']) for (const n of [1, 2, 3]) FR[a + n] = 4;      // o mesmo pulo com os braços mirando mais para a frente
function poseOf(a, k) {                       // k 0..1. th = coxa, kn = joelho, sh = ombro, el = cotovelo, ab = abre
  const o = { tl: 0, kl: .1, al: 0, tr: 0, kr: .1, ar: 0, sl: .1, el: .5, bl: .18, sr: .1, er: .5, br: .18, lean: .06, roll: 0, pitch: 0, jump: 0 }, s = Math.sin(k * TAU), c = Math.cos(k * TAU);
  const run = (A, K, E, L) => { o.tl = s * A + .12 * L * 4; o.tr = -s * A + .12 * L * 4; o.kl = .15 + K * Math.max(0, c) + (s < 0 ? .25 * -s * A : 0); o.kr = .15 + K * Math.max(0, -c) + (s > 0 ? .25 * s * A : 0); o.sl = -s * A * 1.05; o.sr = s * A * 1.05; o.el = o.er = E; o.lean = L; o.jump = Math.abs(s) * A * 1.3; };
  if (a.startsWith('dive') && a.slice(-1) > '0' && a.slice(-1) < '4') { const q = poseOf(a.slice(0, -1), k), n = +a.slice(-1); for (const x of ['sl', 'sr']) if (q[x] > 2) q[x] -= n * .55; if (a[4] === 'M') for (const x of ['bl', 'br']) if (q[x] === .42) q[x] = .42 - n * .14; return q; }
  switch (a) {
    case 'idle': o.kl = o.kr = .16 + .06 * s; o.tl = .14; o.tr = -.06; o.bl = o.br = .3; break;
    case 'jockey': o.kl = o.kr = .7; o.tl = .45 + s * .2; o.tr = .35 - s * .2; o.al = .3; o.ar = .3; o.bl = o.br = .75; o.lean = .28; break;
    case 'walk': run(.42, .5, .5, .06); break; case 'run': run(.82, 1.25, 1.35, .16); break; case 'sprint': run(1.12, 1.75, 1.65, .34); break;
    case 'hold': run(.4, .5, 1, .06); o.sl = o.sr = 1; o.el = o.er = .9; o.bl = o.br = -.25; break;
    case 'kick': { const q = k; o.tr = q < .25 ? -1.05 : lerp(-.2, 1.5, Math.min(1, (q - .25) / .35)) * (q > .8 ? .7 : 1); o.kr = q < .25 ? 1.5 : q < .42 ? .5 : .05; o.tl = -.12; o.kl = .25; o.lean = q < .4 ? -.05 : -.2; o.sl = 1; o.bl = .9; o.el = .3; o.sr = -.9; o.br = .6; break; }
    case 'pass': o.tr = lerp(-.4, .9, Math.min(1, k * 1.8)); o.kr = k < .3 ? .7 : .12; o.ar = .25; o.tl = -.05; o.kl = .25; o.bl = .7; o.br = .6; o.sl = .5; break;
    case 'control': o.tr = .6 - k * .4; o.kr = .5; o.ar = .2; o.kl = .35; o.tl = .1; o.bl = o.br = .75; break;
    case 'head': o.lean = k < .4 ? -.3 : .4; o.kl = o.kr = .9; o.tl = -.1; o.tr = -.35; o.bl = o.br = 1; o.sl = o.sr = k < .4 ? .7 : -.3; break;
    case 'slide': o.lean = -.85; o.tr = 1.5; o.kr = .02; o.tl = 1.25; o.kl = 1.9; o.al = .4; o.sl = -.9; o.sr = -.5; o.bl = .9; o.br = .7; o.el = .2; break;
    case 'dive': o.roll = lerp(.5, 1.45, Math.min(1, k * 1.5)); o.sl = o.sr = 2.95; o.el = o.er = .1; o.bl = o.br = .1; o.tr = .3; o.kr = .7; o.tl = -.2; o.xl = o.xr = 1.15; break;
    case 'diveH': o.roll = lerp(.3, 1.02, Math.min(1, k * 1.5)); o.sl = o.sr = 3.05; o.el = o.er = .02; o.bl = .02; o.br = .12; o.tr = .25; o.kr = .9; o.tl = -.25; o.kl = .3; o.xl = o.xr = 1.7; break;      // bola alta: braços bem esticados
    case 'diveM': o.roll = lerp(.3, .98, Math.min(1, k * 1.5)); o.sl = 3.05; o.el = 0; o.bl = .42; o.xl = 1.95; o.sr = .9; o.er = 1.2; o.br = .35; o.tr = .35; o.kr = 1.1; o.tl = -.3; o.kl = .25; break;      // mão trocada: o braço de cima cruza e vai na bola
    case 'diveHN': case 'diveMN': { const q = poseOf(a.slice(0, -1), k); q.roll *= -1; for (const [x, y] of ['sl,sr', 'el,er', 'bl,br', 'xl,xr', 'tl,tr', 'kl,kr', 'al,ar'].map(s => s.split(','))) [q[x], q[y]] = [q[y], q[x]]; return q; }
    case 'alta': o.sl = o.sr = lerp(3.05, 1.05, k * 4 / 3); o.el = o.er = lerp(.05, .75, k * 4 / 3); o.bl = o.br = lerp(.06, -.2, k * 4 / 3); o.xl = o.xr = lerp(1.8, 1, k * 4 / 3); o.kl = o.kr = .3; o.tl = .15; o.lean = k < .3 ? -.08 : .05; break;      // encaixe: mãos no alto e desce com a bola para o peito
    case 'tras': o.tl = o.tr = 0; o.kl = o.kr = .02; o.al = o.ar = .06; o.lean = 0; o.sl = o.sr = -.5; o.el = o.er = .15; o.bl = o.br = .04; break;      // hino: mãos para trás
    case 'hino': o.tl = o.tr = 0; o.kl = o.kr = .02; o.al = o.ar = .06; o.lean = 0; o.sl = 0; o.el = .08; o.bl = .1; o.sr = .45; o.er = 1.75; o.br = -.6; break;      // hino: mão no peito
    case 'xis': { const e = Math.min(1, .45 + k * 1.1); o.bl = o.br = 1.4 * e; o.sl = o.sr = .25; o.el = o.er = .08; o.xl = o.xr = 1.3; o.ar = 1.45 * e; o.tr = .1; o.kr = .05; o.al = 1.15 * e; o.tl = .5; o.kl = 1.25 * e; o.lean = .12; break; }      // saída em X: braços abertos, uma perna esticada e a outra dobrada
    case 'diveN': { const q = poseOf('dive', k); q.roll *= -1; return q; }      // pulo para o outro lado
    case 'down': o.pitch = -1.5; o.tr = .7; o.kr = 1.3; o.bl = 1.1; o.br = .9; break;
    case 'getup': o.lean = .8 - k * .6; o.tl = 1.3 - k; o.kl = 1.7 - k * 1.3; o.tr = -.2; o.kr = 1.5 - k * 1.2; o.bl = .6; break;
    case 'lunge': o.tr = 1.15; o.kr = .25; o.tl = -.6; o.kl = .7; o.lean = .12; o.bl = o.br = .95; break;
    case 'stumble': o.lean = .55 - k * .2; o.roll = .25 * s; o.tl = .8 * c; o.tr = -.6 * c; o.kl = .8; o.kr = .9; o.bl = 1.3; o.br = 1.2; o.sl = .6 * s; break;
    case 'throw': o.sl = o.sr = k < .4 ? 2.9 : 1.7; o.el = o.er = k < .4 ? .9 : .1; o.bl = o.br = -.08; o.lean = k < .4 ? -.2 : .3; o.tl = .3; o.tr = -.3; break;
    case 'cele': run(.75, 1.1, .3, .05); o.sl = 2.7 + .2 * s; o.sr = 2.7 - .2 * s; o.bl = o.br = .45; o.jump = Math.abs(s) * 4; break;
    case 'flag': o.xr = 1.5; o.sr = 3; o.er = .05; o.br = .12; o.bl = .15; o.tl = o.tr = 0; break; case 'flagR': o.br = 1.5; o.er = o.sr = 0; break; case 'flagL': o.bl = 1.5; o.el = o.sl = 0; break;
    case 'sad': o.lean = .35; o.sl = o.sr = .7; o.el = o.er = 2; o.bl = o.br = -.15; break;
    case 'sit': case 'sitsad': o.tl = o.tr = 1.45; o.kl = o.kr = 1.4; o.al = o.ar = .22; o.sl = o.sr = .75; o.el = o.er = .5; o.bl = o.br = .12; o.lean = (a === 'sit' ? .1 : .5) + .03 * c; break;
    case 'talk': o.kl = o.kr = .12; o.sr = 1.45 + .45 * s; o.er = .5 + .3 * c; o.br = .35; o.sl = .5 - .3 * c; o.el = 1.1; o.bl = .3; o.lean = .12; break;
    case 'save': o.sl = o.sr = 2.6; o.bl = o.br = .5; o.kl = o.kr = .5; break;
    case 'skid': o.lean = -.5; o.tl = .95; o.kl = .15; o.tr = .55; o.kr = .55; o.bl = 1.1; o.br = 1; break;
    case 'pedalada': { o.lean = .25; o.kl = o.kr = .45; const L = k < .5, q = Math.sin((k % .5) * 2 * Math.PI), w = Math.sin((k % .5) * 4 * Math.PI); if (L) { o.tl = .45 + q * .55; o.al = .25 + w * .65; o.kl = .5; } else { o.tr = .45 + q * .55; o.ar = .25 + w * .65; o.kr = .5; } o.roll = L ? .16 : -.16; o.bl = o.br = .85; break; }
    case 'corte': o.roll = -.4; o.lean = .2; o.ar = .95; o.tr = .25; o.al = .35; o.kl = .6; o.bl = 1.1; o.br = .6; break;
    case 'elastico': o.roll = k < .4 ? .38 : -.42; o.lean = .25; o.tr = .6; o.ar = k < .4 ? .9 : -.2; o.kr = .25; o.kl = .6; o.bl = o.br = 1; break;
    case 'roleta': o.lean = .1; o.tl = .5 * c; o.tr = -.5 * c; o.kl = o.kr = .6; o.bl = o.br = 1; break;
    case 'vaca': o.tr = .9; o.kr = .1; o.tl = -.6; o.kl = .9; o.lean = .35; o.roll = -.25; o.bl = o.br = .8; break;
    case 'volley': {     // arma no ar, tesoura e cai
      const w = clamp(k / .42, 0, 1), h = clamp((k - .42) / .2, 0, 1), e = clamp((k - .72) / .28, 0, 1);
      o.roll = lerp(lerp(-.25, -1.12, w), -.2, e); o.lean = lerp(-.1, -.25, w) * (1 - e); o.ar = lerp(lerp(.3, 1.05, w), .2, e); o.tr = lerp(lerp(lerp(.1, -.85, w), 1.15, h), .2, e); o.kr = lerp(lerp(1.5, .05, h), .5, e);
      o.al = lerp(.1, .5, w) * (1 - e); o.tl = lerp(lerp(.2, .75, w), -.35, h) * (1 - e); o.kl = lerp(.5, 1.25, w) * (1 - e * .6); o.sl = lerp(.2, 1.2, w) * (1 - e); o.bl = lerp(.6, 1.35, w); o.sr = -.5 * w; o.br = lerp(.5, 1.2, w); o.el = o.er = .3; o.jump = 2 * Math.sin(Math.min(1, k * 1.2) * Math.PI); break; }
    case 'volleyS': {    // o mesmo voleio visto de lado: corpo deitado no ar, perna sobe e solta
      const w = clamp(k / .42, 0, 1), h = clamp((k - .42) / .2, 0, 1), e = clamp((k - .74) / .26, 0, 1), z = 1 - e;
      o.pitch = lerp(-.15, -1.08, w) * z; o.roll = -.28 * w * z; o.lean = lerp(.1, lerp(-.1, .45, h), w) * z; o.tr = lerp(lerp(lerp(-.2, -.75, w), 1.05, h), .25, e); o.kr = lerp(lerp(1.2, .05, h), .4, e); o.ar = .25 * w * z;
      o.tl = lerp(lerp(lerp(.3, 1.15, w), -.15, h), .1, e); o.kl = lerp(lerp(.5, 1.5, w), 1.2, h) * (1 - e * .6); o.sl = lerp(.3, 1.3, w) * z; o.bl = lerp(.6, 1.2, w); o.sr = -1 * w * z; o.br = lerp(.5, 1.1, w); o.el = o.er = .25; o.jump = 2 * Math.sin(Math.min(1, k * 1.2) * Math.PI); break; }
    case 'penteada': { const q = Math.sin(k * Math.PI); o.tr = .55; o.kr = .55; o.ar = .25 + q * .7; o.al = .2 + q * .2; o.kl = .45; o.roll = -.12 - q * .22; o.lean = .18; o.bl = 1; o.br = .8; break; }
    case 'lambreta': if (k < .5) { o.tr = -.35; o.kr = 1.1; o.tl = .25; o.kl = .5; o.lean = .4; } else { o.tr = -.8; o.kr = 1.7; o.tl = .3; o.kl = .35; o.lean = .3; } o.bl = o.br = 1.1; break;
    case 'chapeu': o.tr = .4 + k; o.kr = .5; o.tl = -.1; o.kl = .4; o.lean = -.15; o.bl = o.br = .9; break;
  }
  return o;
}
const buf = new Uint32Array(BW * BH), zb = new Float32Array(BW * BH), tmp = mk(BW, BH), tg = tmp.getContext('2d'), img = tg.createImageData(BW, BH), i32 = new Uint32Array(img.data.buffer);
const c32 = {}; const pack = h => c32[h] ??= (() => { const n = parseInt(h.length === 4 ? h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h.slice(1), 16); return (255 << 24 | (n & 255) << 16 | (n & 0xff00) | n >> 16) >>> 0; })();
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
function makeSprite(L, dir, a, k, Z = 1, flat = 0) {            // espaço do boneco: [direita da tela, para cima, para a câmera], em pixels
  const W = Math.ceil(BW * Z), big = Z !== 1, B = big ? new Uint32Array(W * W) : buf, ZB = big ? new Float32Array(W * W) : zb, ax = AX * Z, ay = AY * Z, n1 = big ? Math.ceil(.56 * Z + .3) : 1, PV = flat ? .99 : .96, PD = flat ? .16 : .5, HT = flat ? .14 : .38, HC = flat ? .99 : .92; B.fill(0); ZB.fill(-99);
  const o = poseOf(a, k), yaw = dir * TAU / 8, f0 = [Math.cos(yaw), 0, Math.sin(yaw)], s0 = [-Math.sin(yaw), 0, Math.cos(yaw)];
  // base do corpo depois de girar (frente/trás = pitch, lado = roll)
  const cr = Math.cos(o.roll), sr = Math.sin(o.roll), cp = Math.cos(o.pitch), sp = Math.sin(o.pitch), up0 = [0, 1, 0];
  let U = add(add([0, 0, 0], up0, cr * cp), s0, sr); U = add(U, f0, sp); const S = add(add([0, 0, 0], s0, cr), up0, -sr), F = add(add([0, 0, 0], f0, cp), up0, -sp);
  const at = (f, s, u) => add(add(add([0, 0, 0], F, f), S, s), U, u);
  const hip = [0, 0, 0], T = 7.6, cl = Math.cos(o.lean), sl = Math.sin(o.lean), tu = add(add([0, 0, 0], U, cl), F, sl), tf = add(add([0, 0, 0], F, cl), U, -sl), neck = add(hip, tu, T);
  const leg = (sd, th, kn, ab) => { const h = at(0, sd * 1.9, 0), q = (A, n) => { const l = Math.cos(ab * .8); return add(add(add([0, 0, 0], F, Math.sin(A) * n), S, sd * Math.sin(ab) * n * .9), U, -Math.cos(A) * l * n); }, kj = add(h, q(th, 4.6)), ft = add(kj, q(th - kn, 4.6)); return { h, kj, ft, toe: add(add(ft, F, Math.cos(th - kn) * 1.9), U, Math.sin(th - kn) * 1.6) }; };
  const l1 = leg(-1, o.tl, o.kl, o.al), l2 = leg(1, o.tr, o.kr, o.ar);
  const arm = (sd, sh, el, ab, xt = 1) => { const q = A => add(add(add([0, 0, 0], tf, Math.sin(A) * Math.cos(ab)), S, sd * Math.sin(ab)), tu, -Math.cos(A) * Math.cos(ab)), s = add(add(neck, S, sd * 3.5), tu, -1), e = add(s, q(sh), 3.6 * xt), h = add(e, q(sh + el), 3.3 * xt); return { s, e, h }; };
  const a1 = arm(-1, o.sl, o.el, o.bl, o.xl), a2 = arm(1, o.sr, o.er, o.br, o.xr), head = add(add(neck, tu, 4), tf, .5);
  let low = 0; for (const q of [l1.ft, l2.ft, l1.toe, l2.toe, l1.kj, l2.kj, hip, add(neck, tu, -1), a1.h, a2.h]) low = Math.min(low, q[1] - (q === hip || q === neck ? 1.5 : .6));
  const lift = -low + o.jump, hd = [a1.h, a2.h].map(h => [h[0], (h[1] + lift) * PV - h[2] * PD]);      // onde ficaram as mãos (esquerda, direita), medido a partir do pé
  const put = (x, y, z, c) => { const x0 = Math.round(ax + x * Z), y0 = Math.round(ay - (y + lift) * PV * Z + z * PD * Z), d = z + y * .25, q = pack(c); for (let j = 0; j < n1; j++) for (let k = 0; k < n1; k++) { const sx = x0 + k, sy = y0 + j; if (sx < 1 || sy < 1 || sx >= W - 1 || sy >= W - 1) continue; const i = sy * W + sx; if (d >= ZB[i]) { ZB[i] = d; B[i] = q; } } };
  const limb = (p, q, r, cols, bias = 0) => { const n = 12; for (let i = 0; i <= n; i++) { const t = i / n, c = typeof cols === 'function' ? cols(t) : cols, m = add(p, add(q, p, -1), t); for (let w = -r; w <= r + .01; w += .5) { put(m[0] + w, m[1], m[2] + bias, w > r * .4 ? shade(c, .8) : c); if (r > .7) put(m[0] + w, m[1] + .6, m[2] + bias, c); } } };
  const sk = SKIN[L.skin] || L.skin, hr = HAIR[L.hair] || L.hair, K = L.kit, bt = BOOT[L.boot] || L.boot;
  for (const l of [l1, l2]) { limb(l.h, l.kj, 1, t => t < .62 || K.long ? K.sh : sk); limb(l.kj, l.ft, .7, t => t < .25 && !K.long ? sk : t < .35 ? shade(K.so, 1.12) : K.so); limb(l.ft, l.toe, .7, bt, .2); }
  const ml = K.long || K.ml, mc = K.mc || K.a, pu = K.ml && K.pu || mc;      // manga longa (ml), cor da manga (mc) e do punho (pu) do uniforme do clube
  for (const r of [a1, a2]) { limb(r.s, r.e, .8, t => t < .75 ? (K.pat === 'ombro' && t < .3 ? K.b : mc) : ml ? mc : sk); limb(r.e, r.h, .6, ml ? t => t < .6 ? mc : K.long && t > .7 ? sk : pu : sk); const m = K.ml && !L.gk ? add(r.h, add(r.h, r.e, -1), .3) : r.h; put(m[0], m[1], m[2] + .5, L.gk ? '#f4f4f4' : sk); if (m !== r.h) put(m[0], m[1] - .6, m[2] + .5, sk); if (L.gk) for (const [i, j] of [[1, 0], [0, 1], [1, 1]]) put(r.h[0] + i, r.h[1] + j, r.h[2] + .6, '#f4f4f4'); }
  // tronco redondo, com padrão da camisa e número nas costas
  for (let t = -.22; t <= 1.02; t += .06) for (let q = 0; q < TAU; q += .16) {
    const w = t < .1 ? 2.9 : lerp(2.8, 3.7, t) * (t > .93 ? .75 : 1), ss = Math.cos(q), ff = Math.sin(q), m = add(add(add(hip, tu, t * T), S, ss * w), tf, ff * 2.1), nx = S[0] * ss + tf[0] * ff, nz = S[2] * ss + tf[2] * ff; if (nz < -.3) continue;
    let c = t < .1 ? K.sh : K.a;
    if (t >= .1) { const u = ss * w; if (K.pat === 'v' && (Math.floor(u + 20.5) % 3 === 0)) c = K.b; if (K.pat === 'h' && Math.floor(t * 4) % 2) c = K.b; if (K.pat === 'peito' && t > .45 && t < .72) c = t > .58 ? K.b : K.c || '#22222a'; if (K.pat === 'tv') c = [K.a, K.b, K.c][Math.floor(u + 21) % 3]; if (K.pat === 'th') c = [K.c, K.b, K.a][Math.floor(t * 6) % 3]; if (K.pat === 'diag' && Math.abs(u * Math.sign(ff || 1) - (t - .55) * 8) < 1.3) c = K.b; if (K.pat === 'metade' && u * Math.sign(ff || 1) > 0) c = K.b; if (K.pat === 'xad' && (Math.floor(u / 1.6 + 20) + Math.floor(t * 5)) % 2) c = K.b; if (K.pat === 'gola' && t > .86) c = K.b; if (K.pat === 'ombro' && (t > .9 || Math.abs(ss) > .95)) c = K.b;
      if (ff < -.5 && t > .2 && t < .86) { const row = Math.floor((.86 - t) / .132), n = String(L.num), tw = n.length === 2; const col = tw ? Math.floor(u + 3.5) : Math.floor(u + 1.5); let on = 0; if (tw) { const gi = col < 3 ? 0 : col > 3 ? 1 : -1, cc = col < 3 ? col : col - 4; if (gi >= 0 && cc >= 0 && cc < 3) on = N5[+n[gi]][row] >> (2 - cc) & 1; } else if (col >= 0 && col < 3) on = N5[+n][row] >> (2 - col) & 1; if (on) { put(m[0], m[1], m[2] + .3, K.num); continue; } } }
    put(m[0], m[1], m[2], nx > .62 ? shade(c, .76) : nx < -.55 ? shade(c, 1.14) : c);
  }
  // cabeça grande (estilo The Club): rosto e cabelo saem da direção do olhar
  const hcx = Math.round(ax + head[0] * Z), hcy = Math.round(ay - (head[1] + lift) * PV * Z + head[2] * PD * Z), hz = head[2] + head[1] * .25;
  const dt1 = (x, y, z, c) => { const sx = hcx + x, sy = hcy - y; if (sx < 1 || sy < 1 || sx >= W - 1 || sy >= W - 1) return; const i = sy * W + sx; if (hz + z >= ZB[i]) { ZB[i] = hz + z; B[i] = pack(c); } }, zi = Math.ceil(Z), dot = big ? (x, y, z, c) => { const x0 = Math.round(x * Z - zi / 2), y0 = Math.round(y * Z - zi / 2); for (let j = 0; j < zi; j++) for (let k = 0; k < zi; k++) dt1(x0 + k, y0 + j, z, c); } : dt1;
  const hs = L.style, bd = L.beard, rr = 4.1 * Z, he = Math.ceil((hs === 6 ? 6 : 5) * Z); for (let y = -he; y <= he; y++) for (let x = -he; x <= he; x++) {
    const nx = x / rr, ny = y / rr, r2 = nx * nx + ny * ny * 1.02; if (r2 > 1.12) { if (hs === 6 && r2 < 1.95 && ny > -.25) dt1(x, y, -.5, hr); continue; } const nd = Math.sqrt(Math.max(0, 1 - r2)), n = [nx, ny * HC + nd * HT, nd * HC - ny * HT], f = dot3(n, tf), u = dot3(n, tu), s = dot3(n, S);
    let c = sk; const hairTop = hs === 1 ? 2 : hs === 4 ? .62 : .42;
    if (u > hairTop || (f < .12 && u > -.45 && hs !== 1) || (hs === 3 && f < .3 && u > -.8)) c = hr; if (hs === 1 && (u > .55 || f < -.2)) c = shade(sk, .86); if (hs === 2 && Math.abs(s) > .42 && c === hr) c = shade(sk, .68); if (hs === 5 && u > .3 && f > .1 && f < .75) c = hr; if (bd && c === sk && f > .25) { if (bd === 'cheia' && u < -.3 || bd === 'cavanhaque' && u < -.45 && Math.abs(s) < .4 || bd === 'bigode' && u < -.22 && u > -.5 && Math.abs(s) < .45) c = hr; else if (bd === 'rala' && u < -.3) c = shade(sk, .76); }
    if (c === hr) c = nx < -.1 && ny > .35 ? shade(hr, big ? 1.3 : 1.7) : hr; else if (nx > .6) c = shade(c, .84);
    dt1(x, y, nd * 4, c);
  }
  if (hs === 0 || hs === 2) for (let x = -2; x <= 2; x++) dot(x, big ? 4.3 : 5, 1, hr);   // topete
  for (const s of [-.45, .45]) { const n = add(add(add([0, 0, 0], tf, .86), S, s), tu, .02), ey = n[1] * HC - n[2] * HT, ez = n[2] * HC + n[1] * HT; if (ez > -.05) { const x = Math.round(n[0] * 3.5), y = Math.round(ey * 3.6); dot(x, y, 6, '#20202a'); dot(x, y - 1, 6, '#20202a'); } }
  const ol = pack(OUT); if (big) { const c = mk(W, W), g = c.getContext('2d'), m = g.createImageData(W, W), o32 = new Uint32Array(m.data.buffer); for (let i = W; i < W * (W - 1); i++) o32[i] = B[i] || (B[i - 1] || B[i + 1] || B[i - W] || B[i + W] ? ol : 0); g.putImageData(m, 0, 0); c.hd = hd; return c; }
  i32.fill(0);
  for (let i = BW; i < BW * (BH - 1); i++) i32[i] = buf[i] || (buf[i - 1] || buf[i + 1] || buf[i - BW] || buf[i + BW] ? ol : 0);
  const out = mk(BW, BH); out.getContext('2d').putImageData(img, 0, 0); out.hd = hd; return out;
}
const SPR = new Map();
function sprite(p, dir, a, fr) { const k = p.lk + '|' + dir + a + fr; let s = SPR.get(k); if (!s) { if (SPR.size > 5000) SPR.clear(); s = makeSprite(p.look, dir, a, fr / FR[a] + .001); SPR.set(k, s); } return s; }
function dress() { for (const p of MG ? MG.all.flat() : P) { const k = p.gk ? GK[p.team] : KITS[CFG.kit[p.team]]; Object.assign(p.look, { kit: k, num: p.num, gk: p.gk, boot: p.lk0 ? p.look.boot : p.id % 6 }); p.lk = [CFG.kit[p.team], p.gk ? 'g' + p.team : '', p.num, p.look.skin, p.look.hair, p.look.style, p.look.beard || '', p.look.boot].join('.'); } SPR.clear(); }
// ---------- MÃOS DO GOLEIRO: a bola encaixada fica onde as mãos estão, e sai do ponto da defesa até lá sem pular ----------
let enc = null, solta = null;                // enc = encaixe em andamento; solta = último lugar da bola livre
function maos() {
  const h = rep ? P.find(p => p.gk && p.hold > 0) : ball.owner && ball.owner.gk && ball.owner.hold > 0 ? ball.owner : null;
  if (!h) { enc = null; solta = [ball.x, ball.y, ball.z]; return; }
  if (!enc || enc.p !== h) { const perto = solta && hyp(solta[0] - h.x, solta[2] - h.z) < 2.6; enc = { p: h, t: perto ? time : -9, de: solta || [ball.x, ball.y, ball.z], f0: perto && solta[1] - h.y > 1.75 ? 0 : perto && solta[1] - h.y > 1.35 ? 1 : 2 }; }
}
const encK = () => { const k = clamp((time - enc.t) / .2, 0, 1); return k * k * (3 - 2 * k); };
function look(p) {                           // qual animação e quadro mostrar
  if (p.id >= 90 && p.anim) return [p.anim, p.fr || 0];
  if (M.kv && !rep && p.wl && M.state === 'set') return ['sad', 0];      // barreira protegida
  if (M.state === 'walk' && !rep && p.z > -HZ * .5 && hyp(p.vx, p.vz) < .5) return [(p.id * 5 + p.team) % 3 ? 'tras' : 'hino', 0];      // alinhados antes do jogo: parados e retos, uns de mãos para trás, outros com a mão no peito
  const v = hyp(p.vx, p.vz), q = (a, k) => [a, Math.min(FR[a] - 1, Math.floor(clamp(k, 0, .999) * FR[a]))];
  if (p.down > 0) return q('down', 0); if (p.slide) return q('slide', p.slide.t / .6); if (p.dive) return p.dive.m === 3 ? q('xis', p.dive.t / .1) : q(['dive', 'diveH', 'diveM'][p.dive.m || 0], p.dive.t / .35);
  if (p.gk && enc && enc.p === p && time - enc.t < .55) return ['alta', Math.min(3, enc.f0 + Math.floor((time - enc.t) / .14))];
  if (p.gk && !ball.owner && !ball.inNet && M.state === 'play' && ball.y > 1.25 && ball.y < 3.2 && dist(p, ball) < 2.4 && (ball.x - p.x) * dirOf(p.team) > -.3) return ['alta', ball.y - p.y > 1.75 ? 0 : 1];      // estica os braços antes de a bola chegar
  if (p.skill) return q(p.skill.kind, p.skill.t / p.skill.T);
  if (p.anim === 'cele') return q('cele', p.ph + time * 1.3 % 1 - Math.floor(p.ph + time * 1.3 % 1)); if (p.anim) return q(p.anim, p.at / ANIM_T[p.anim]);
  if (M.set && M.set.type === 'throw' && M.taker === p && M.state === 'set') return q('throw', 0);
  if (p.skid > 0) return q('skid', 0); if (p.hold > 0) return q(v > .5 ? 'hold' : 'hold', v > .5 ? p.ph : 0);
  if (v < .6) return p.gk && Math.abs(ball.x - p.x) < 25 || M.ctrl === p && ball.owner !== p ? q('jockey', time * 1.2 % 1) : q('idle', (time * .7 + p.id * .13) % 1);
  return q(v > 6 ? 'sprint' : v > 2.6 ? 'run' : 'walk', Math.abs(angD(p.yaw, Math.atan2(p.vz, p.vx))) > 1.8 ? 1 - p.ph : p.ph);
}

// ---------- LETRAS 3x5 ----------
const FONT = { A: 25541 };
(() => { const S = 'A25755B65656C34443D65556E74647F74644G34553H55755I72227J11152K55655L44447M57755N65555O25552P65644Q25563R65655S34216T72222U55557V55552W55775X55255Y55222Z71247075557126227261247361216455711574616634757771222875757975716:02020!22202-00700.00002/11244?61202+02720%51245 00000>42124<12421'; for (let i = 0; i < S.length; i += 6) FONT[S[i]] = [...S.slice(i + 1, i + 6)].map(Number); })();
// cartão amarelo pendurado do lado do nome (some se for expulso)
function yellowTag(p, x, y) { if (!(p.card > 0) || (M.gone && M.gone.includes(p))) return; x = Math.round(x); y = Math.round(y); R(x - 1, y - 1, 6, 9, OUT); R(x, y, 4, 7, '#ffd23f'); R(x, y, 4, 1, '#fff27a'); }
function str(s, x, y, c, k = 1, al = 'l', g = C, sh = true) {
  s = String(s).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); x = Math.round(x); y = Math.round(y); const w = s.length * 4 * k - k; if (al === 'c') x -= w >> 1; if (al === 'r') x -= w;
  const dr = (ox, oy, col) => { g.fillStyle = col; for (let i = 0; i < s.length; i++) { const G = FONT[s[i]] || FONT['?']; for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (G[r] >> (2 - q) & 1) g.fillRect(x + ox + (i * 4 + q) * k, y + oy + r * k, k, k); } };
  if (sh) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [0, 2]]) dr(a * Math.max(1, k >> 1), b * Math.max(1, k >> 1), OUT); dr(0, 0, c); return w;
}

// ---------- ESTÁDIO ----------
let CROWD = .965, TURF = ['#3f8f52', '#4a8f4c', '#69a855'], LINHA = '#f4f8ee';
let bg, crowd, OX, OY, TOP = 118;
const wx = x => Math.round(OX + x * PX - cam.rx), wy = z => Math.round(OY + z * PZ - cam.ry);
// ---------- MOSAICO DA TORCIDA DA CASA ----------
// jogo decisivo (FESTA: quartas em diante, acesso e título): cada torcedor levanta um cartão e a arquibancada forma as cores, o escudo e o nome do mandante
let ESCUDO = null;                           // escudo do mandante (chega do site)
const temMosaico = () => FESTA > 0 && !MG && !(ONL && ONL.quadra), MOS = .9;      // o resto da arquibancada é da torcida visitante
let crowdP = null;                           // a mesma arquibancada antes de os papéis subirem (abertura)
// folhas do mosaico: gw x gh cartões de 5 px a partir da altura y0, na cor que cor(x, y) disser
function folhas(q, gw, gh, y0, cor, fr, rd) {
  const Q = 5, tons = new Map(), tom = h => { let t = tons.get(h); if (!t) tons.set(h, t = { f: [mix(h, '#ffffff', .05), mix(h, '#ffffff', .11), mix(h, '#d8d2c0', .16), shade(mix(h, '#ffffff', .05), .9)], luz: mix(h, '#ffffff', .34), dob: shade(h, .86), som: mix(h, '#0b1120', .4) }); return t; };
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const cc = cor(x, y); if (!cc) continue; const t = tom(cc), X = x * Q, a = rd(), b = rd(), m = rd(), s = rd(), pele = SKIN[s * 6 | 0], Y = y0 + y * Q + 1 + (fr && b < .3 ? 1 : 0);
    R(X, y0 + y * Q + 1, Q, Q, t.som, q);
    if (a < .012) { R(X + 1, Y, 3, 1, HAIR[s * 5 | 0], q); R(X + 1, Y + 1, 3, 2, pele, q); continue; }      // um ou outro ainda não levantou o papel
    // folha segura na mão: inclinada para um lado (as colunas descem ou sobem 1 px), sombra só embaixo, vinco e ponta enrolada
    const inc = b < .36 ? -1 : b < .72 ? 1 : 0, cf = t.f[m * 4 | 0];
    for (let c = 0; c < Q; c++) { const v = Y + (inc && c > 2 ? inc : 0); R(X + c, v, 1, 5, c === 4 ? shade(cf, .92) : cf, q); if (c < 4) R(X + c, v, 1, 1, t.luz, q); R(X + c, v + 4, 1, 1, t.som, q); }
    if (a > .8) R(X + 2, Y + 1, 1, 3, t.dob, q); else if (a > .66) { R(X + (inc < 0 ? 0 : 3), Y + 3, 2, 1, '#fbf8ef', q); R(X + (inc < 0 ? 0 : 4), Y + 2, 1, 1, '#fbf8ef', q); }
    if (m > .8) R(X + 1, Y + 4, 1, 1, pele, q);
  }
}
function mosaico(q, W, fr) {
  const k = KITS[CFG.kit[0]], Q = 5, alt = TOP - 34, gh = Math.floor(alt / Q), gw = Math.floor(W * MOS / Q), fim = gw * Q, meio = Math.round(OX / Q), lum = h => { const n = parseInt(h.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; }, claro = lum(k.a) > 150;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), P0 = rgb(k.a), P1 = rgb(k.b), cor = Math.abs(lum(k.b) - lum(k.a)) > 60 ? k.b : claro ? '#15151c' : '#ffffff', faixa = hyp(P0[0] - P1[0], P0[1] - P1[1], P0[2] - P1[2]) > 60 ? k.b : cor;      // cor = lê bem em cima da camisa; faixa = segunda cor do time
  // 1) o desenho, com um ponto por folha: listras em cima, escudo gigante no meio, nome dos dois lados do túnel
  const base = gh - 13, d = mk(gw, gh), g = d.getContext('2d'), r = (x, y, w, h, c) => R(x, y, w, h, c, g);
  r(0, 0, gw, gh, k.a); for (let x = 0; x < gw; x++) { const u = Math.abs(x + .5 - meio); if (u > 19 && Math.floor((u - 19) / 7) % 2 === 0) r(x, 0, 1, base - 1, faixa); }
  r(0, base - 1, gw, 1, cor);
  const nome = String(k.n || k.s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 .-]/g, '').trim(), cabe = Math.min(56, gw - meio - 8), largo = nome.length * 8 - 2 <= cabe, n = largo || nome.length * 4 <= cabe ? nome : k.s, p = n === nome && !largo ? 1 : 2, larg = n.length * 4 * p - p;
  const c1 = mk(larg, 5 * p); str(n, 0, 0, cor, p, 'l', c1.getContext('2d'), false); g.imageSmoothingEnabled = false; for (const x of [meio - 8 - larg, meio + 8]) g.drawImage(c1, x, base + 1, larg, 10);      // colado no túnel, inteiro na tela; nome comprido usa letra estreita
  // 2) cada ponto vira uma folha na mão de um torcedor: papel com borda clara, dobra, ponta virada e um pouco torto
  const D = g.getImageData(0, 0, gw, gh).data, hex = (x, y) => { const i = (y * gw + x) * 4; return '#' + ((1 << 24) + (D[i] << 16) + (D[i + 1] << 8) + D[i + 2]).toString(16).slice(1); };
  let sd = 5; const rd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  R(0, 0, fim, alt, '#131b30', q); folhas(q, gw, gh, 0, hex, fr, rd);
  // 3) o escudo: folhas menores, para o desenho dele dar para reconhecer
  const N = 50, F = 3, c2 = mk(N, N), e = c2.getContext('2d'); e.imageSmoothingQuality = 'high'; let px = null; if (ESCUDO) try { e.drawImage(ESCUDO, 0, 0, N, N); px = e.getImageData(0, 0, N, N).data; } catch { px = null; }
  const cel = (x, y) => { if (x < 0 || y < 0 || x >= N || y >= N) return null; if (px) { const i = (y * N + x) * 4; return px[i + 3] > 110 ? '#' + ((1 << 24) + (px[i] << 16) + (px[i + 1] << 8) + px[i + 2]).toString(16).slice(1) : null; }
    const w = y < 26 ? 20 : 20 - (y - 26) * .9, dx = x - 24.5; return y < 3 || Math.abs(dx) > w || w <= 0 ? null : y < 6 || Math.abs(dx) > w - 3 ? '#f4f4f4' : dx < 0 === y < 23 ? k.a : cor; };
  const cont = claro ? '#15151c' : '#ffffff', ex = Math.round(OX - N * F / 2), viz = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (let y = -1; y <= N; y++) for (let x = -1; x <= N; x++) { const c = cel(x, y) || (viz.some(([a, b]) => cel(x + a, y + b)) ? cont : null); if (!c) continue; const X = ex + x * F, Y = 6 + y * F, a = rd(), h = fr && a < .12 ? 1 : 0, w = mix(c, '#ffffff', a < .5 ? .03 : .1); R(X, Y, F, F, mix(c, '#0b1120', .22), q); R(X, Y + h, F, F - 1, w, q); if (a > .8) R(X + 2, Y + h, 1, 2, shade(w, .86), q); }
  R(fim, 0, 6, alt, '#3b4a68', q);           // escada que separa as torcidas
}
function buildStadium() {
  TOP = temMosaico() ? 260 : 118; crowdP = temMosaico() ? [] : null;      // jogo decisivo: arquibancada alta para caber o mosaico
  const est = estilo(), med = MEDIDAS[est], arg = est === 'argentino'; FX = semBanco() ? COSTA ? 30 : 0 : med.fx; BANCO = null; const mx = med.mx + (semBanco() ? 0 : PROF), W = Math.ceil(HX * 2 * PX + mx * 2), H = Math.ceil(HZ * 2 * PZ + TOP + FX + med.emb); OX = HX * PX + mx; OY = HZ * PZ + TOP + FX; bg = mk(W, H); const g = bg.getContext('2d'), r = (x, y, w, h, c) => R(x, y, w, h, c, g);
  r(0, 0, W, H, TURF[0]); const x0 = OX - HX * PX, y0 = OY - HZ * PZ, fw = HX * 2 * PX, fh = HZ * 2 * PZ, LX = COSTA ? HZ : HX, LZ = COSTA ? HX : HZ, n = LX > 40 ? 18 : 12, larg = (COSTA ? fh : fw) / n;      // LX, LZ = comprimento e largura do campo de verdade
  if (COSTA) { r(0, TOP - 30, W, H, TURF[2]); for (let i = -12; i < n + 12; i++) { const a = Math.round(y0 + i * larg), b = Math.round(y0 + (i + 1) * larg), t = Math.max(a, TOP - 30); if (b > t) r(0, t, W, b - t, TURF[i & 1 ? 1 : 2]); } }
  else for (let i = -2; i < n + 2; i++) r(x0 + i * fw / n, TOP - 30, Math.ceil(fw / n), H, TURF[i & 1 ? 1 : 2]);
  const verde = TURF[1] === '#4a8f4c'; if (verde) gramado(g, W, H, x0, larg, n);
  let seed = 7; const rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (!verde) for (let i = 0; i < W * H / 26; i++) { const x = rn() * W | 0, y = TOP - 30 + rn() * (H - TOP) | 0; g.fillStyle = rn() < .5 ? '#ffffff12' : '#0a3a1a1c'; g.fillRect(x, y, 1, rn() < .6 ? 2 : 1); }
  if (est === 'olimpico') pistaAtletismo(g, W, H);
  const L = LINHA, X = x => Math.round(OX + x * PX), Y = z => Math.round(OY + z * PZ);
  const px = (x, z) => COSTA ? X(z) : X(x), py = (x, z) => COSTA ? Y(x) : Y(z);
  const box = (a, b, c, d) => { const xa = px(a, b), xc = px(c, d), yb = py(a, b), yd = py(c, d), l = Math.min(xa, xc), t = Math.min(yb, yd), w = Math.abs(xc - xa), h = Math.abs(yd - yb); r(l, t, w + 2, 1, L); r(l, t + h, w + 2, 1, L); r(l, t, 2, h, L); r(l + w, t, 2, h, L); };
  const arc = (cx, cz, rad, a0, a1, lim) => { for (let a = a0; a < a1; a += .004) { const x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad; if (lim && !lim(x, z)) continue; r(px(x, z), py(x, z), 2, 1, L); } };
  box(-LX, -LZ, LX, LZ); if (COSTA) r(X(-HX), Y(0), fw, 1, L); else r(X(0), Y(-HZ), 2, fh, L); arc(0, 0, LX > 40 ? 9.15 : 6, 0, TAU); r(X(0) - 1, Y(0) - 1, 4, 3, L);
  for (const s of [-1, 1]) { box(s * LX, -BOXW, s * (LX - BOX), BOXW); box(s * LX, -GW / 2 - BOX / 3, s * (LX - BOX / 3), GW / 2 + BOX / 3); const pd = LX - (LX > 40 ? 11 : 8); r(px(s * pd, 0), py(s * pd, 0), 3, 2, L); if (!(ONL && ONL.quadra)) arc(s * pd, 0, LX > 40 ? 9.15 : 5.5, 0, TAU, x => x * s < LX - BOX);   // meia-lua na frente da grande área
    for (const q of [-1, 1]) {     // arco do escanteio: um quarto de círculo saindo da linha de fundo até a lateral
      const ox = s < 0 ? X(-HX) + 2 : X(HX) - 1, oy = q < 0 ? Y(-HZ) + 1 : Y(HZ) - 1, rx = 17, ry = 11; let px = -1, py = -1;
      for (let a = 0; a <= Math.PI / 2 + .001; a += .01) { const x = ox - s * Math.round(Math.cos(a) * rx), y = oy - q * Math.round(Math.sin(a) * ry); if (x !== px || y !== py) r(x, y, 1, 1, L); px = x; py = y; }
    } }   // arco do escanteio: só o quarto de dentro do campo
  if (FX && !COSTA) pintaArea(r);
  // arquibancada de cima, com mureta e placas
  crowd = [0, 1].map(fr => { const c = mk(W, TOP - 34), q = c.getContext('2d'); let sd = 11; const k = () => (sd = (sd * 16807) % 2147483647) / 2147483647; R(0, 0, W, TOP, '#131b30', q);
    for (let row = 0; row < Math.ceil((TOP - 34) / 7); row++) { const y = 2 + row * 7; R(0, y + 5, W, 2, row & 1 ? '#2a3853' : '#223049', q);
      for (let x = 2; x < W; x += 5) { if (x % 150 < 8 && (semBanco() || x > PROF + 20 && x < W - PROF - 28)) { R(x, y, 5, 7, '#3b4a68', q); continue; } const u = k(), t = KITS[CFG.kit[x < W * (temMosaico() ? MOS : .62) ? 0 : 1]], sh = u < .5 ? t.a : u < .72 ? t.b : u < .86 ? '#dfe5ee' : '#39445e', sk = SKIN[k() * 6 | 0], j = fr && k() < .55 ? -1 : 0, e = k(); if (u > (arg ? Math.max(CROWD, .9) : CROWD)) continue; R(x, y + j, 3, 2, sk, q); R(x, y - 1 + j, 3, 1, HAIR[e * 5 | 0], q); R(x - (e < .5 ? 1 : 0), y + 2 + j, 4, 4, sh, q); R(x + 2, y + 2 + j, 1, 4, shade(sh, .75), q); if (fr && e > .7) { R(x - 1, y - 2 + j, 1, 4, sk, q); R(x + 3, y - 2 + j, 1, 4, sk, q); } } }
    if (temMosaico()) { const a = mk(c.width, c.height); a.getContext('2d').drawImage(c, 0, 0); crowdP[fr] = a; mosaico(q, W, fr); }
    const gd = q.createLinearGradient(0, 0, 0, 60); gd.addColorStop(0, temMosaico() ? '#0b112040' : '#0b1120e0'); gd.addColorStop(1, '#0b112000'); q.fillStyle = gd; q.fillRect(0, 0, W, 60); if (arg) { alambrado(q, W, TOP - 34); if (!temMosaico()) faixasTorcida(q, W, TOP - 34); }
    if (est === 'olimpico') for (const o of [c, crowdP && crowdP[fr]]) if (o) { const z = o.getContext('2d'); mureta((a, b, w, h, cor) => R(PROF + CURVA.x + a, TOP - 42 + b, w, h, cor, z), W - (PROF + CURVA.x) * 2); } return c; });
  montaLados(W, H, arg); if (arg) argentino(g, W, H, TOP - 28);
  if (est === 'olimpico') mureta((a, b, w, h, cor) => r(PROF + CURVA.x + a, TOP - 42 + b, w, h, cor), W - (PROF + CURVA.x) * 2); else { r(0, TOP - 34, W, 4, '#9fb0cc'); r(0, TOP - 30, W, 2, '#54617d'); }
  // placas: do túnel (no meio) até a arquibancada de cada lado, sempre inteiras. Onde o banco de reservas taparia, vai só o painel liso
  const beira = lados ? PROF : 16, ini = FX ? BX + 54 : 27;
  if (est === 'olimpico') { placasOlimpico(g); mureta((a, b, w, h, cor) => r(PROF + CURVA.x + a, H - 1 - b - h + 1, w, h, cor), W - (PROF + CURVA.x) * 2); }
  else { r(beira, TOP - 28, W - beira * 2, 15, '#101828'); r(beira, TOP - 28, W - beira * 2, 1, '#2a3853');
  if (COSTA) fileira(g, beira, W - beira, TOP - 28, AD_DIR); else { fileira(g, OX + ini, W - beira, TOP - 28, AD_DIR); fileira(g, beira, OX - ini, TOP - 28, AD_ESQ, true); } }
  if (est === 'padrao') { r(beira, H - 18, W - beira * 2, 18, '#101828'); r(beira, H - 18, W - beira * 2, 2, '#54617d'); const n = Math.max(1, Math.round((W - beira * 2) / 92)); for (let i = 1; i < n; i++) r(Math.round(beira + i * (W - beira * 2) / n), H - 18, 2, 18, '#2a3853'); }
  if (!lados) for (const s of [-1, 1]) { const bx = s < 0 ? 0 : W - 14; r(bx, TOP - 28, 14, H, '#1a2740'); r(s < 0 ? 14 : W - 16, TOP - 28, 2, H, '#9fb0cc'); }
  if (lados && est === 'padrao') placasLado(g, W, TOP - 12, H - 18);
}
// ---------- PLACAS DE PUBLICIDADE (90x14) ----------
// cada marca tem o seu desenho: fundo, ícone e letreiro nas cores dela
// a partir do túnel: as patrocinadoras ficam perto do meio (aparecem no 7 e no 11); as da casa completam o resto
const AD_DIR = ['theclub', 'coca', 'clubfy', 'espn', 'pepsi', 'fut7', 'clubbank', 'coca'], AD_ESQ = ['netflix', 'ge', 'clubgram', 'disney', 'youtube', 'clubshop', 'clubfy', 'pepsi'];
// fileira de a até b sem cortar nenhuma: cabem n placas, e o que sobra vira margem na cor de cada uma
function fileira(g, a, b, y, ids, volta) {
  a = Math.round(a); b = Math.round(b); const n = Math.floor((b - a) / 91); if (n < 1) return;
  for (let i = 0; i < n; i++) {
    const x0 = Math.round(a + i * (b - a) / n), w = Math.round(a + (i + 1) * (b - a) / n) - x0 - 1, m = w - 90 >> 1, c = mk(90, 15); adBoard(c.getContext('2d'), 0, 0, ids[(volta ? n - 1 - i : i) % ids.length]);
    if (m > 0) g.drawImage(c, 0, 0, 1, 15, x0, y, m, 15); if (w - 90 - m > 0) g.drawImage(c, 89, 0, 1, 15, x0 + m + 90, y, w - 90 - m, 15); g.drawImage(c, x0 + m, y); R(x0 + w, y, 1, 14, '#0b1120', g);
  }
}
function adBoard(g, x, y, id) {
  const r = (a, b, w, h, c) => R(x + a, y + b, w, h, c, g), t = (s, a, b, c, k = 2, al = 'c', sh = false) => str(s, x + a, y + b, c, k, al, g, sh);
  const grad = (cs) => { for (let a = 0; a < 90; a++) { const u = a / 89 * (cs.length - 1), j = Math.min(cs.length - 2, u | 0); r(a, 0, 1, 14, mix(cs[j], cs[j + 1], u - j)); } };
  if (id === 'theclub') { r(0, 0, 90, 14, '#2450e0'); r(0, 0, 90, 1, '#4f74ff'); r(6, 3, 8, 8, '#ffd23f'); r(8, 1, 4, 12, '#ffd23f'); r(4, 5, 12, 4, '#ffd23f'); t('THE CLUB', 52, 2, '#fff'); }
  else if (id === 'coca') { r(0, 0, 90, 14, '#e41e2b'); for (let a = 0; a < 90; a++) { const w = Math.round(Math.sin(a / 9)); r(a, 12 + w, 1, 1, '#fff'); r(a, 13 + w, 1, 1, '#b5121d'); } t('COCA-COLA', 45, 0, '#fff'); }
  else if (id === 'clubfy') { r(0, 0, 90, 14, '#0b1120'); disc8(g, x + 9, y + 7, '#47e584'); r(5, 5, 8, 1, '#0b1120'); r(6, 7, 6, 1, '#0b1120'); r(7, 9, 4, 1, '#0b1120'); t('CLUBFY', 53, 2, '#47e584'); }
  else if (id === 'espn') { r(0, 0, 90, 14, '#fff'); r(0, 12, 90, 2, '#111'); t('ESPN', 45, 1, '#d71a21'); for (let a = 0; a < 4; a++) r(29 + a * 8, 1, 1, 10, '#fff'); }
  else if (id === 'pepsi') { r(0, 0, 90, 14, '#004b93'); disc8(g, x + 10, y + 7, '#fff'); r(4, 1, 12, 5, '#e32934'); r(4, 9, 12, 5, '#004b93'); disc8ring(g, x + 10, y + 7, '#fff'); r(5, 6, 10, 1, '#fff'); r(4, 7, 3, 1, '#fff'); r(13, 8, 3, 1, '#fff'); t('PEPSI', 54, 2, '#fff'); }
  else if (id === 'netflix') { r(0, 0, 90, 14, '#0a0a0a'); t('NETFLIX', 45, 2, '#e50914'); r(16, 12, 58, 1, '#5a0a0e'); }
  else if (id === 'ge') { r(0, 0, 90, 14, '#06aa48'); r(3, 1, 22, 12, '#fff'); t('GE', 14, 2, '#06aa48'); t('GLOBO', 58, 1, '#fff', 1); t('ESPORTE', 58, 7, '#fff', 1); }
  else if (id === 'clubgram') { grad(['#7b2ff7', '#e1306c', '#f77737', '#fcaf45']); r(4, 2, 10, 10, '#fff'); r(5, 3, 8, 8, '#e1306c'); r(7, 5, 4, 4, '#fff'); r(8, 6, 2, 2, '#e1306c'); r(11, 3, 1, 1, '#fff'); t('CLUBGRAM', 52, 2, '#fff'); }
  else if (id === 'disney') { grad(['#06123a', '#0f2a73', '#1d4fbf']); for (let a = -24; a <= 24; a++) r(45 + a, Math.round(a * a / 200), 1, 1, a % 3 ? '#cfe3ff' : '#ffffff'); t('DISNEY+', 45, 4, '#fff'); }
  else if (id === 'youtube') { r(0, 0, 90, 14, '#fff'); r(4, 2, 16, 10, '#ff0000'); r(3, 3, 18, 8, '#ff0000'); r(10, 4, 1, 6, '#fff'); r(11, 5, 1, 4, '#fff'); r(12, 5, 1, 4, '#fff'); r(13, 6, 1, 2, '#fff'); t('YOUTUBE', 56, 2, '#282828'); }
  else if (id === 'fut7') { r(0, 0, 90, 14, '#0b1120'); for (let a = 0; a < 90; a += 6) r(a, 13, 3, 1, '#ffd23f'); t('FUT7', 45, 2, '#ffd23f'); }
  else if (id === 'clubbank') { r(0, 0, 90, 14, '#eef2f8'); r(4, 4, 12, 7, '#2450e0'); r(4, 6, 12, 1, '#ffd23f'); t('CLUBBANK', 55, 2, '#2450e0'); }
  else { r(0, 0, 90, 14, '#ff4f7b'); r(5, 5, 10, 7, '#fff'); r(7, 3, 1, 3, '#fff'); r(12, 3, 1, 3, '#fff'); r(7, 3, 6, 1, '#fff'); t('CLUBSHOP', 55, 2, '#fff'); }
  r(0, 13, 90, 2, '#0a3a1a55'); R(x, y + 14, 90, 1, '#00000055', g);
}
const mix = (a, b, k) => { const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
function disc8(g, cx, cy, c) { for (let dy = -6; dy <= 6; dy++) { const w = Math.round(Math.sqrt(36 - dy * dy)); R(cx - w, cy + dy, w * 2, 1, c, g); } }
function disc8ring(g, cx, cy, c) { for (let a = 0; a < TAU; a += .05) R(Math.round(cx + Math.cos(a) * 6) - 1, Math.round(cy + Math.sin(a) * 6), 1, 1, c, g); }
// túnel dos vestiários no meio da arquibancada: os times entram por ele (o telhado é desenhado por cima dos jogadores)
function drawTunnel(front) {
  if (!CROWD || MG) return; const cx = wx(0), y0 = wy(-HZ) - FX - 84, yr = wy(-HZ) - FX - 38, y1 = wy(-HZ) - FX - 12, hw = 21; if (cx < -60 || cx > VW + 60) return;
  const k = KITS[CFG.kit[0]] || KITS[0];
  if (!front) {
    R(cx - hw - 4, y0, hw * 2 + 8, y1 - y0 + 2, OUT);                       // vão aberto na arquibancada e nas placas
    for (let i = 0; i < 6; i++) R(cx - hw, y0 + i * 9, hw * 2, y1 - y0 - i * 9, ['#05070d', '#0a0e18', '#10162a', '#161e33', '#1c2540', '#222c49'][i]);   // escuro lá dentro, clareando na saída
    for (let y = yr; y < y1; y++) R(cx - hw, y, hw * 2, 1, `rgba(3,4,9,${(.96 * (1 - (y - yr) / (y1 - yr))).toFixed(2)})`);      // breu debaixo da cobertura
    R(cx - 2, yr, 4, y1 - yr, '#2a3553'); for (let y = yr + 2; y < y1; y += 6) R(cx - hw + 2, y, hw * 2 - 4, 1, '#ffffff10');      // corredor
    for (const s of [-1, 1]) { const x = s < 0 ? cx - hw - 4 : cx + hw; R(x, y0, 4, y1 - y0 + 2, '#9fb0cc'); R(x + (s < 0 ? 3 : 0), y0, 1, y1 - y0 + 2, '#54617d'); }   // muretas
    return;
  }
  // cobertura do túnel (sanfona) nas cores do time da casa; quem está lá dentro fica escondido embaixo dela
  R(cx - hw - 6, y0 - 4, hw * 2 + 12, yr - y0 + 6, OUT);
  for (let y = y0 - 3, i = 0; y < yr; y += 5, i++) { R(cx - hw - 5, y, hw * 2 + 10, 5, i & 1 ? k.b : k.a); R(cx - hw - 5, y + 4, hw * 2 + 10, 1, shade(i & 1 ? k.b : k.a, .7)); }
  R(cx - hw - 5, yr - 3, hw * 2 + 10, 3, OUT); R(cx - hw - 3, yr, hw * 2 + 6, 2, '#00000066');    // boca do túnel e a sombra que ela faz
  for (const s of [-1, 1]) R(s < 0 ? cx - hw - 6 : cx + hw + 4, y0 - 4, 2, yr - y0 + 6, shade(k.a, .55));
}
let bulge = null;
function drawGoal(s, front) {
  const z0 = -GW / 2, z1 = GW / 2, x = wx(s * HX), xb = wx(s * (HX + 1.8)), h = Math.round(GH * PY), hb = Math.round(h * .72), ya = wy(z0), yb = wy(z1); if (Math.max(x, xb) < -20 || Math.min(x, xb) > VW + 20) return;
  const net = (x0, y0, dx, dy, ux, uy, nu, nv) => { C.fillStyle = '#f2f6ff88'; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { if ((i + j) % 3 && (i - j + 99) % 3) continue; let px = x0 + dx * i / nu + ux * j / nv, py = y0 + dy * i / nu + uy * j / nv; if (bulge && bulge.s === s) { const d = hyp(px - wx(bulge.x), py - (wy(bulge.z) - bulge.y * PY)); if (d < 16) px += s * (1 - d / 16) * bulge.a * 7; } C.fillRect(Math.round(px), Math.round(py), 1, 1); } };
  if (!front) {
    C.fillStyle = '#0a2a1444'; C.fillRect(Math.min(x, xb), ya, Math.abs(xb - x), yb - ya);
    net(xb, ya, 0, yb - ya, 0, -hb, yb - ya, hb); net(x, ya, xb - x, 0, 0, -hb, Math.abs(xb - x), hb); net(x, ya - h, xb - x, h - hb, 0, yb - ya, Math.abs(xb - x), yb - ya);
    R(xb, ya - hb, 1, yb - ya + hb, '#aab4c8'); R(x - 1, ya - h - 1, 4, h + 2, OUT); R(x, ya - h, 2, h, '#f8fafc');
  } else { net(x, yb, xb - x, 0, 0, -hb, Math.abs(xb - x), hb); R(x - 1, ya - h - 1, 4, yb - ya + 3, OUT); R(x - 1, yb - h - 1, 4, h + 2, OUT); R(x, ya - h, 2, yb - ya + 2, '#f8fafc'); R(x, yb - h, 2, h, '#f8fafc'); R(x + 1, yb - h + 2, 1, h - 2, '#c9d2de'); }
}

// ---------- EFEITOS ----------
let FESTA = 0;   // 0 jogo normal, 1 decisivo (quartas, semi, acesso), 2 a final: quanto maior, mais confete e fogos
// fogos de artifício por cima da torcida (na tela): sobe o rojão e estoura
// ---------- FESTA DA TORCIDA NA ENTRADA DOS TIMES ----------
// entrada em campo: chuva de confete, fogos e sinalizadores na arquibancada (mais nos jogos grandes, a final é a maior)
// depois do apito inicial: o confete fica só nas laterais do campo, pouco, na cor do time da casa
let flares = [], chao = [], festaWas = null, fAcc = {};
const cada = (k, s, dt) => { fAcc[k] = (fAcc[k] || 0) + dt; if (fAcc[k] < s) return false; fAcc[k] = 0; return true; };
const corCasa = () => { const k = KITS[CFG.kit[0]] || KITS[0]; return [k.a, k.b]; };
// confete caindo nas faixas de fora das linhas laterais (em cima, perto da torcida, e embaixo)
function sideConf(n, fall, x0) { const [a, b] = corCasa(); for (let i = 0; i < n && chao.length < (window.LEVE ? 40 : 170); i++) { const top = Math.random() < .6, z = top ? -HZ - rnd(.3, 1.6) : HZ + rnd(.4, 5); chao.push({ x: x0 == null ? rnd(-HX - 5, HX + 5) : clamp(x0 + rnd(-14, 14), -HX - 5, HX + 5), z, y: fall ? rnd(2, 6) : 0, v: rnd(1.8, 3), w: rnd(0, 6), c: i & 1 ? b : a, r: Math.random() < .5 }); } }
// sinalizadores acesos na arquibancada (a maioria na torcida da casa)
function acende(n) { const W = bg ? bg.width : 900; for (let i = 0; i < n; i++) { const home = Math.random() < .75; flares.push({ x: temMosaico() ? OX + (Math.random() < .5 ? -1 : 1) * rnd(110, OX - 24) : home ? rnd(24, W * .6) : rnd(W * .64, W - 24), y: rnd(14, TOP - 50), t: -rnd(0, 2), l: Math.max(2, WALK_T - M.t) + rnd(2, 6), s: rnd(0, 9) }); } }
function torcida(dt) {
  for (const f of flares) f.t += dt; flares = flares.filter(f => f.t < f.l);
  for (const f of chao) if (f.y > 0) f.y = Math.max(0, f.y - f.v * dt);
  if (rep) return; const walk = M.state === 'walk', lv = FESTA;
  if (walk) {
    if (festaWas !== 'walk') { chao = []; flares = []; acende(temMosaico() ? 5 : 6 + lv * 6); }
    excite = Math.max(excite, 1.1);
    if (lv && cada('wc', lv > 1 ? .05 : .08, dt)) { const [a, b] = corCasa(); for (let i = 0, n = window.LEVE ? 1 : lv > 1 ? 10 : 7; i < n; i++) fx.push({ conf: 1, x: rnd(0, 1), y: rnd(-.3, 0), t: 0, l: 4, v: rnd(.25, .5), w: rnd(0, 6), c: i & 1 ? b : a }); }   // jogo normal não tem confete
    if (cada('wf', lv > 1 ? .35 : lv ? .7 : 1.3, dt)) fogos(lv > 1 ? 2 : 1, Math.random() < .75 ? 0 : 1);
  } else if (festaWas === 'walk') { fx = fx.filter(f => !f.conf); if (lv) sideConf(50 + lv * 12, true); }   // apitou: a chuva para, o confete assenta nas laterais
  festaWas = M.state;
}
function drawFlares() {
  if (window.LEVE) return;
  for (const f of flares) { if (f.t < 0) continue; const X = Math.round(f.x - cam.rx), Y = Math.round(f.y - cam.ry), k = Math.min(1, f.t / .4) * Math.min(1, (f.l - f.t) / 1.5); if (X < -40 || X > VW + 40) continue;
    C.globalAlpha = k * .22; ell(X, Y, 18, 11, '#ff3d2e', true); C.globalAlpha = k * (.45 + Math.random() * .15); ell(X, Y, 8, 5, '#ff6a3c', true);      // a luz vermelha na galera
    for (let j = 0; j < 6; j++) { const a = (time * .45 + j / 6 + f.s) % 1, r = 2 + Math.round(a * 7); C.globalAlpha = k * .38 * (1 - a); ell(X + Math.round(Math.sin(f.s + a * 4) * a * 10), Y - 4 - Math.round(a * 40), r, r, '#c9ccd6', true); }   // fumaça subindo
    C.globalAlpha = k; R(X, Y - 1, 2, 3, '#fff6d0'); R(X - 1, Y - 2 + (Math.random() < .5 ? 0 : 1), 4, 1, '#ff9a3c'); C.globalAlpha = 1; }
}
const fogos = (n, t) => { const k = KITS[CFG.kit[t ?? 0]] || KITS[0]; for (let i = 0; i < n && fx.length < (window.LEVE ? 6 : 460); i++) fx.push({ fw: 1, x: rnd(.06, .94), y: rnd(.06, .26), t: -rnd(0, .5), l: 1.25, c: [k.a, k.b, '#ffd23f', '#ffffff', '#ff5a5a'][i % 5] }); };
let fx = [], trail = [], ghosts = [], pops = [], marks = [], lines2 = [], msg = null, wipe = 0, flashT = 0, hitstop = 0, excite = 0;
const puff = (x, z, n, cols, o = {}) => { for (let i = 0; i < n && fx.length < (window.LEVE ? 60 : 420); i++) fx.push({ x: x + rnd(-.15, .15), z: z + rnd(-.1, .1), y: o.y || 0, vx: (o.dx || 0) + rnd(-1, 1) * (o.sp || 1), vz: (o.dz || 0) + rnd(-1, 1) * (o.sp || 1), vy: rnd(.3, 1) * (o.up ?? 2), l: rnd(.5, 1) * (o.l || .45), t: 0, c: cols[Math.random() * cols.length | 0], g: o.g ?? 9, s: o.s || 1 }); };
const GRASS = ['#5fc26a', '#1d6b30', '#8a6a3a', '#2f8a42'], DUST = ['#d9e6c4', '#b8cf9e', '#e9f2da'];
const TC = { pass: ['#ffffff', '#4cc9ff'], thru: ['#d8ff5a', '#47e584'], lob: ['#ffffff', '#ffd23f'], throw: ['#ffffff', '#ffffff'], shot: ['#fff3b0', '#ff9a3c'], hot: ['#fff3b0', '#ff3d2e'], curl: ['#ffffff', '#3d9bff'], fen: ['#ffd0f4', '#d0128f'], clear: ['#fff', '#fff'] };
const pop = (s, x, z, c, k = 1) => pops.push({ s, x, z, c, k, t: 0 });
function events() {
  for (const e of EV) {
    if (e.type.startsWith('mg')) miniEvent(e); else if (e.type === 'step') { puff(e.x - e.dx * .3, e.z - e.dz * .3, e.hard ? 5 : 2, DUST, { dx: -e.dx * 2, dz: -e.dz * 2, up: 1.2, g: 3, l: .4 }); puff(e.x, e.z, e.hard ? 3 : 1, GRASS, { dx: -e.dx * 2.5, dz: -e.dz * 2.5, up: 2.6 }); if (e.hard) lines2.push({ p: e.p, t: 0, y: rnd(.3, 1.7), o: rnd(-.3, .3) }); }
    else if (e.type === 'skid') { puff(e.x + e.dx * .4, e.z + e.dz * .4, 12, DUST.concat(GRASS), { dx: e.dx * 4, dz: e.dz * 4, up: 2.4, l: .55 }); marks.push({ x: e.x, z: e.z, dx: e.dx, dz: e.dz, t: 0 }); sfx('skid'); }
    else if (e.type === 'touch') { if (e.hard || e.turn) puff(e.x, e.z, e.turn ? 6 : 3, GRASS, { up: 1.8, sp: 1.2 }); sfx('touch', e.hard ? .5 : .25); }
    else if (e.type === 'fen') { pop('FENOMENAL!', e.x, e.z, '#ff5ad0'); cam.sh = .2; }
    else if (e.type === 'semEnf') { if (e.p === M.ctrl) pop('SEM ESPACO: PASSE', e.x, e.z, '#b8f04a'); }
    else if (e.type === 'kick') {
      const k = e.kind === 'shot' ? (ball.curl ? 'curl' : ball.hot === 2 ? 'fen' : ball.hot ? 'hot' : 'shot') : e.kind; trail = []; ball.tc = TC[k] || TC.pass; const pw = e.kind === 'shot' ? 1 : e.v > 17 ? .6 : .35;
      puff(e.x, e.z, 5 + pw * 10 | 0, GRASS, { up: 1.5 + pw * 2.5, sp: 1 + pw * 2 }); fx.push({ ring: 1, x: e.x, z: e.z, y: e.y, t: 0, l: .22 + pw * .12, r: 5 + pw * 11, c: ball.tc[1] }); sfx('kick', pw);
      if (e.kind === 'shot' && e.v > 24) { cam.sh = .16; hitstop = .035; } if (e.tx != null) ball.tg = { x: e.tx, z: e.tz, x0: e.x, z0: e.z, kind: e.kind, t: 0, team: e.p.team }; else ball.tg = null;
    } else if (e.type === 'skill') { pop(e.name, e.x, e.z, '#ffd23f'); puff(e.x, e.z, 9, DUST.concat(GRASS), { sp: 2, up: 2 }); sfx('skill'); excite = Math.max(excite, .35); }
    else if (e.type === 'call') { pop('AQUI!', e.x, e.z, '#fff'); } else if (e.type === 'beat') { pop('!', e.x, e.z, '#ff4f7b', 2); puff(e.x, e.z, 6, DUST, { up: 1.5 }); }
    else if (e.type === 'steal') { puff(e.x, e.z, 10, GRASS, { sp: 2, up: 3 }); fx.push({ ring: 1, x: e.x, z: e.z, y: .3, t: 0, l: .25, r: 9, c: '#fff' }); sfx('tackle'); }
    else if (e.type === 'slide') sfx('slide'); else if (e.type === 'bump') sfx('tackle', .3); else if (e.type === 'troca') puff(e.x, e.z, 5, ['#47e584', '#fff'], { up: 1 });
    else if (e.type === 'bounce') { puff(e.x, e.z, 3 + e.v | 0, GRASS, { up: e.v * .35 }); sfx('bounce', Math.min(.6, e.v * .08)); }
    else if (e.type === 'control') { if (e.rel > 8) fx.push({ ring: 1, x: e.x, z: e.z, y: e.y, t: 0, l: .2, r: 6, c: '#fff' }); sfx('touch', .4); trail = []; }
    else if (e.type === 'save') { cam.sh = .14; puff(e.x, e.z, 10, ['#fff', '#ffd23f'], { y: e.y, sp: 2.5, up: 2 }); pop(e.big ? 'ESPALMA!' : 'DEFESA!', e.x, e.z, '#4cc9ff'); sfx('save'); excite = 1; trail = []; }
    else if (e.type === 'dive') puff(e.x, e.z, 8, GRASS, { up: 2 }); else if (e.type === 'block') { puff(e.x, e.z, 6, ['#fff'], { y: e.y, sp: 2 }); sfx('tackle', .5); trail = []; }
    else if (e.type === 'head') { sfx('touch', .7); if (e.hum) { pop('CABECADA!', e.x, e.z, '#ffd23f'); fx.push({ ring: 1, x: e.x, z: e.z, y: e.y, t: 0, l: .25, r: 9, c: '#fff' }); } }
    else if (e.type === 'jump') puff(e.x, e.z, 14, DUST.concat(GRASS), { sp: 2.4, up: 2.6 });
    else if (e.type === 'volley') { pop('VOLEIO!', e.x, e.z, '#ff9a3c', 2); for (const [q, c] of [[12, '#fff'], [20, '#ffd23f'], [28, '#ff9a3c']]) fx.push({ ring: 1, x: e.x, z: e.z, y: e.y, t: 0, l: .2 + q * .01, r: q, c }); puff(e.x, e.z, 22, ['#fff', '#ffd23f', '#ff9a3c'], { y: e.y, sp: 4, up: 3 }); flashT = .05; excite = Math.max(excite, 1.4); sfx('skill'); }
    else if (e.type === 'extra') { say('+' + e.min, e.min > 1 ? 'MINUTOS DE ACRESCIMO' : 'MINUTO DE ACRESCIMO', 2.2); }
    else if (e.type === 'post') { cam.sh = .18; puff(e.x, e.z, 8, ['#fff', '#dfe6ee'], { y: e.y, sp: 2.2, up: 1.5 }); fx.push({ ring: 1, x: e.x, z: e.z, y: e.y, t: 0, l: .25, r: 8, c: '#fff' }); if (!MG) pop(e.y > GH - .3 ? 'TRAVESSAO!' : 'NA TRAVE!', e.x, e.z, '#ffd23f', 2); sfx('post'); excite = Math.max(excite, 1.1); trail = []; }
    else if (e.type === 'net') { bulge = { s: e.sx, x: e.x, y: e.y, z: e.z, a: Math.min(1.6, e.v / 12), t: 0 }; sfx('net'); }
    else if (e.type === 'whistle') { say(e.label, e.sub, e.kind === 'off' ? 2.3 : 1.3); if (e.kind === 'off') msg.low = e.lx != null && dirOf(1 - e.team) > 0 ? .84 : .2; sfx('whistle'); whistleLines(e); } else if (e.type === 'foul') { sfx('tackle'); puff(e.x, e.z, 16, GRASS, { sp: 2, up: 3 }); } else if (e.type === 'wipe') wipe = .55;
    else if (e.type === 'goal' && MG) { cam.sh = .3; excite = 2; sfx('goal'); const c = KITS[CFG.kit[e.team]]; for (let i = 0; i < (e.team ? 0 : 45); i++) fx.push({ conf: 1, x: rnd(0, 1), y: rnd(-.5, 0), t: 0, l: 2, v: rnd(.35, .7), w: rnd(0, 6), c: [c.a, c.b, '#ffd23f'][i % 3] }); }
    else if (e.type === 'goal') { GOLDE = e.team; TV.gc = { t: 0, team: e.team, num: e.own ? 0 : e.p.num, name: e.own ? tvName(KITS[CFG.kit[e.team]]) : e.p.name, own: !!e.own, min: ONL ? ONL.min() : M.clock / (CFG.mins * 60) * 90 | 0 }; say('GOOOL!', e.p.name + (e.own ? ' (contra)' : '') + '  ' + (ONL ? ONL.min() : M.clock / (CFG.mins * 60) * 90 | 0) + ' MIN', 3.2); cam.sh = .4; flashT = .18; excite = 2.5 + FESTA * .5; sfx('goal'); if (FESTA) flashT = .26; if (!e.team && FESTA) sideConf(10 + FESTA * 5, true, e.x); }      // gol da casa: a torcida joga um pouco de confete nas laterais
  }
  EV.length = 0;
}
const say = (a, b, t) => msg = { a, b, t: 0, T: t };
function stepFx(dt) {
  stepLines(dt); stepBanco(dt); tvStep(dt); torcida(dt);
  for (const f of fx) { f.t += dt; if (f.ring || f.conf || f.fw) continue; f.vy -= f.g * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y = Math.max(0, f.y + f.vy * dt); if (f.y <= 0) { f.vx *= .85; f.vz *= .85; } }
  fx = fx.filter(f => f.t < f.l); for (const a of [pops, ghosts, marks, lines2]) for (const p of a) p.t += dt;
  pops = pops.filter(p => p.t < .9); ghosts = ghosts.filter(p => p.t < .22); marks = marks.filter(m => m.t < 6); lines2 = lines2.filter(l => l.t < .18);
  if (bulge) { bulge.t += dt; bulge.a *= Math.pow(.02, dt); if (bulge.t > 1) bulge = null; } if (ball.tg) { ball.tg.t += dt; if (ball.owner || ball.tg.t > 3) ball.tg = null; }
  if (msg && (msg.t += dt) > msg.T) msg = null; wipe = Math.max(0, wipe - dt); flashT = Math.max(0, flashT - dt); excite = Math.max(0, excite - dt * .5); cam.sh = Math.max(0, cam.sh - dt);
}

// ---------- REPLAY ----------
let rec = [], rep = null;
const F1 = ['x', 'z', 'y', 'vx', 'vz', 'yaw', 'ph', 'anim', 'at', 'down', 'skid', 'hold'];
function snap() { rec.push({ b: [ball.x, ball.y, ball.z, ball.inNet, ball.vx, ball.vz, ball.owner ? 1 : 0, ball.tc], p: P.map(p => { const o = {}; for (const k of F1) o[k] = p[k]; o.slide = p.slide && { ...p.slide }; o.dive = p.dive && { ...p.dive }; o.skill = p.skill && { ...p.skill }; return o; }) }); if (rec.length > 330) rec.shift(); }
function applySnap(s) { [ball.x, ball.y, ball.z, ball.inNet, ball.vx, ball.vz] = s.b; ball.tc = s.b[7]; P.forEach((p, i) => Object.assign(p, s.p[i])); ball.spin += hyp(ball.vx, ball.vz) * .02; if (s.b[6]) trail = []; else trail.push([ball.x, ball.y, ball.z]); }

// ---------- QUADRO ----------
const MGCAM = { cabeceio: () => [HX - 17, (MG.s || 1) * 8], lancamento: () => [ball.x + 12, ball.z * .75] };      // minigames com a câmera de longe
// escanteio: a câmera mostra a área e a bandeirinha, e acompanha a bolinha
function camEsc() {
  if (M.state !== 'set' || !M.set || M.set.type !== 'corner' || !M.taker || MG) return null; const d = dirOf(M.taker.team), c = M.cn || { x: (HX - 7) * d, z: 0 };
  return [clamp((HX - 11) * d, c.x - (VW / 2 - 40) / PX, c.x + (VW / 2 - 40) / PX), clamp(ball.z * (ball.z < 0 ? .28 : .33) + c.z * .4, c.z - (VH * .46 - 34) / PZ, c.z + (VH * .54 - 56) / PZ)];
}
let miraV = null;
function drawMira() {
  const c = M.cn, t = M.taker; if (!c || M.state !== 'set' || !t || rep || !M.ctrl || M.ctrl.team !== t.team) { miraV = null; return; }      // só o time que bate vê
  if (!miraV || hyp(miraV.x - c.x, miraV.z - c.z) > 6) miraV = { x: c.x, z: c.z }; miraV.x = lerp(miraV.x, c.x, .45); miraV.z = lerp(miraV.z, c.z, .45);
  const x = wx(miraV.x), y = wy(miraV.z), u = (time * 1.6) % 1, h = Math.round(Math.abs(Math.sin(time * 5)) * 3); ell(x, y, 9, 5, OUT); ell(x, y - 1, 9, 5, '#ffd23f'); C.globalAlpha = 1 - u; ell(x, y - 1, 9 + Math.round(u * 8), 5 + Math.round(u * 4), '#ffd23f'); C.globalAlpha = 1;
  ell(x, y - 5 - h, 4, 4, OUT, true); ell(x, y - 5 - h, 3, 3, '#ffd23f', true); R(x - 1, y - 7 - h, 2, 1, '#fff6c8');
  if (t !== M.ctrl) return; const w = 130, bx = VW - w >> 1, by = VH - 22, f = Math.round(w * MIRA.folga * cnIdeal(c)), i = Math.round(w * Math.min(1, cnIdeal(c)));      // barra de força: o verde anda com a distância
  R(bx - 2, by - 2, w + 4, 12, OUT); R(bx, by, w, 8, '#3a4358'); R(bx + i - f, by, f * 2 + 1, 8, '#47e584'); if (c.ck >= 0) { const g = Math.round(w * Math.min(1, c.ck)); R(bx, by + 2, g, 4, c.ck > cnIdeal(c) * (1 + MIRA.folga) ? '#ff3d2e' : '#ffd23f'); R(bx + g - 1, by - 1, 2, 10, '#fff'); }
}
function camera(dt, snapTo) {
  let b = ball; const me = HU && !rep && M.state !== 'goal' && M.state !== 'walk' && M.ctrl; if (me) { const f = (v, w, r) => v + clamp(Math.max(0, Math.abs(w - v) - r * .62) * sgn(w - v), -r * .55, r * .55); b = { ...ball, x: f(ball.x, me.x, VW / PX / 2), z: f(ball.z, me.z, VH / PZ / 2) }; }       // o meu jogador fica na tela quando dá
  if (M.state === 'walk' && !rep && P.length) { let z = 0; for (const p of P) z += p.z; b = { x: 0, z: INTRO && M.t < .4 ? -999 : M.t < 2.8 ? -HZ - 13 - tunLonge() : Math.max(z / P.length, -HZ * .6), vx: 0, vz: 0, owner: null }; }       // entrada em campo: primeiro o túnel e a torcida, depois a câmera acompanha a fila
  const mc = MG && !M.kv && (MG.id === 'passes' ? [0, 0] : MG.id === 'dribles' ? [ball.x + 9, ball.z * .4] : MG.id === 'finalizacao' ? [ball.x + 10, ball.z * .7] : MG.id === 'defesa' ? [ball.x - 7, ball.z * .8] : MGCAM[MG.id] && MGCAM[MG.id]()), lx = mc ? mc[0] : M.state === 'goal' && M.t > 1 && !rep ? M.scorer.x : b.x + clamp(b.vx * .28, -6, 6) + (b.owner && !rep ? dirOf(b.owner.team) * 2.5 : 0), lz = mc ? mc[1] : M.state === 'goal' && M.t > 1 && !rep ? M.scorer.z : b.z + clamp(b.vz * .12, -2, 2);
  const oc = !rep && (offCam() || camEsc() || M.kv && !M.kv.me && M.state === 'set' && [b.x + M.kv.d * 8, b.z * .75]), tx = clamp(OX + (oc ? oc[0] : lx) * PX - VW / 2, 0, Math.max(0, bg.width - VW)), ty = clamp(OY + (oc ? oc[1] : lz) * PZ - VH * .54, M.state === 'walk' ? 0 : TOP - 118, Math.max(0, bg.height - VH)), k = snapTo ? 1 : 1 - Math.exp(-dt * (INTRO && M.state === 'walk' ? 2 : 4.2));
  cam.x += ((FUNDO ? clamp(tx, 46, Math.max(46, bg.width - VW - 46)) : tx) - cam.x) * k; cam.y += (ty - cam.y) * k; if (bg.width < VW) cam.x = (bg.width - VW) / 2; if (bg.height < VH) cam.y = (bg.height - VH) / 2;
  const s = cam.sh > 0 ? cam.sh * 9 : 0; cam.rx = Math.round(cam.x + rnd(-s, s)); cam.ry = Math.round(cam.y + rnd(-s, s));
}
function ell(x, y, rx, ry, c, fill) { C.fillStyle = c; for (let j = -ry; j <= ry; j++) { const w = Math.round(rx * Math.sqrt(1 - j * j / ((ry + .4) * (ry + .4)))); if (fill) C.fillRect(x - w, y + j, w * 2 + 1, 1); else { const w2 = j === -ry || j === ry ? 0 : Math.round(rx * Math.sqrt(Math.max(0, 1 - (Math.abs(j) + 1) ** 2 / ((ry + .4) ** 2)))); const n = Math.max(1, w - w2); if (j === -ry || j === ry) C.fillRect(x - w, y + j, w * 2 + 1, 1); else { C.fillRect(x - w, y + j, n, 1); C.fillRect(x + w - n + 1, y + j, n, 1); } } } }
// de perfil a saída em X some (braços e pernas ficam um na frente do outro): mostra meio de lado
const dirBoneco2 = p => ((Math.round(p.yaw / (TAU / 8)) % 8) + 8) % 8;
const dirBoneco = p => { const d = ((Math.round(p.yaw / (TAU / 8)) % 8) + 8) % 8; return p.dive && p.dive.m === 3 ? d === 0 ? 1 : d === 4 ? 3 : d : d; };
const dirPulo = p => { if (COSTA) return Math.abs(dirBoneco2(p) - 6) < 2 ? 6 : 2; const e = p.yaw > 1 || p.yaw < -1; return p.dive.dir < 0 ? (e ? 3 : 5) : (e ? 1 : 7); };
// braços do pulo: enquanto a bola vem, escolhe a altura que deixa a mão mais perto dela; depois do toque não muda mais
function mira(p, a, f, d, bx, by, z = 1) {
  if (!ball.owner && !ball.inNet && ball.last !== p && !rep) { let m = 1e9; for (const n of ['', 1, 2, 3]) { const h = sprite(p, d, a + n, f).hd, q = a[4] === 'M' ? h[a[5] === 'N' ? 1 : 0] : [(h[0][0] + h[1][0]) / 2, (h[0][1] + h[1][1]) / 2], e = hyp(q[0] * z - bx, q[1] * z - by); if (e < m) { m = e; p.dvv = n; } } }
  return a + (p.dvv || '');
}
const mira2 = (p, a, f) => mira(p, COSTA && (p.dive.dir * COSTA > 0) !== (dirPulo(p) === 6) ? a + 'N' : a, f, dirPulo(p), wx(ball.x) - wx(p.x), wy(p.z) - wy(ball.z) + (ball.y - p.y) * PY + 2);
// ponto da tela onde está a mão: i = 0 esquerda, 1 direita, null = meio das duas
function maoDe(p, i) {
  let [a, f] = look(p); const pu = p.dive && a.startsWith('dive'); if (pu) a = mira2(p, a, f); const d = pu ? dirPulo(p) : dirBoneco(p), h = sprite(p, d, a, f).hd, q = i == null ? [(h[0][0] + h[1][0]) / 2, (h[0][1] + h[1][1]) / 2] : h[i];
  return [wx(p.x) + Math.round(q[0]), wy(p.z) - Math.round(p.y * PY) - Math.round(q[1])];
}
// entrada em campo: lá no fundo ninguém aparece; na boca do túnel sai do escuro aos poucos (0 = escondido, 1 = luz do estádio)
const luzTunel = p => M.state !== 'walk' || rep ? 1 : clamp((p.z + HZ + tunLonge() + 9.4) / 4.6, 0, 1);
const sombraC = mk(BW, BH), sombraG = sombraC.getContext('2d');
function drawPlayer(p) {
  const luz = luzTunel(p); if (luz <= 0) return;
  const x = wx(p.x), y = wy(p.z); if (x < -30 || x > VW + 30 || y < -20 || y > VH + 40) return; let [a, f] = look(p), d = dirBoneco(p), spr; if (a === 'volley' && d % 4 !== 2) a = 'volleyS';
  if (p.dive && a.startsWith('dive')) { spr = sprite(p, dirPulo(p), mira2(p, a, f), f); C.drawImage(spr, x - AX, y - AY - Math.round(p.y * PY)); return; }
  if ((a === 'penteada' || a === 'corte' || a === 'elastico' || a === 'vaca') && p.skill.side < 0) { const m = (12 - d) % 8; spr = sprite(p, m, a, f); C.save(); C.translate(x, 0); C.scale(-1, 1); C.drawImage(spr, -AX - 1, y - AY); C.restore(); }   // drible para o outro lado = espelho
  else { spr = sprite(p, d, a, f); C.drawImage(spr, x - AX, y - AY - Math.round(p.y * PY)); if (luz < 1) { sombraG.globalCompositeOperation = 'copy'; sombraG.drawImage(spr, 0, 0); sombraG.globalCompositeOperation = 'source-atop'; sombraG.fillStyle = '#030409'; sombraG.fillRect(0, 0, BW, BH); C.globalAlpha = 1 - luz; C.drawImage(sombraC, x - AX, y - AY - Math.round(p.y * PY)); C.globalAlpha = 1; } }
  if ((p.skill || p.boost > .15 || p.anim === 'volley') && !rep && !window.LEVE && Math.random() < .55) ghosts.push({ spr, x: p.x, z: p.z, t: 0, m: p.skill && p.skill.side < 0 && a !== 'pedalada' && a !== 'roleta' && a !== 'chapeu' && a !== 'lambreta' });
}
function drawBall() {
  const b = ball, q = Math.floor(b.spin) & 3; let x = wx(b.x), y = wy(b.z) - Math.round(b.y * PY); if (enc) { const [mx, my] = maoDe(enc.p), k = encK(), e = enc.de; x = Math.round(lerp(wx(e[0]), mx, k)); y = Math.round(lerp(wy(e[2]) - e[1] * PY, my + 2, k)); } R(x - 2, y - 5, 5, 6, OUT); R(x - 3, y - 4, 7, 4, OUT); R(x - 1, y - 4, 3, 4, '#fff'); R(x - 2, y - 3, 5, 2, '#fff'); R(x + 1, y - 2, 1, 2, '#c3cada'); const s = [[-1, -4], [1, -3], [0, -2], [-2, -3]][q]; R(x + s[0], y + s[1], q === 2 ? 2 : 1, 1, '#2a2a38'); R(x + [1, -1, -1, 1][q], y + [-2, -2, -4, -2][q], 1, 1, '#2a2a38');
}
function drawTrail() {
  if (trail.length < 2 || !ball.tc) return; const n = trail.length, hot = ball.tc === TC.hot || ball.tc === TC.shot || ball.tc === TC.curl || ball.tc === TC.fen;
  for (let i = 1; i < n; i++) { const a = trail[i - 1], b = trail[i], k = i / n, x0 = wx(a[0]), y0 = wy(a[2]) - a[1] * PY - 2, x1 = wx(b[0]), y1 = wy(b[2]) - b[1] * PY - 2, m = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))), w = Math.max(1, Math.round(k * (hot ? 4 : 2))); C.globalAlpha = k * (hot ? .85 : .6); C.fillStyle = k > .7 ? ball.tc[0] : ball.tc[1]; for (let j = 0; j < m; j++) C.fillRect(Math.round(lerp(x0, x1, j / m) - w / 2 + .5), Math.round(lerp(y0, y1, j / m) - w / 2 + .5), w, w); } C.globalAlpha = 1;
}
function world() {
  R(0, 0, VW, VH, '#0b1120'); C.drawImage(bg, -cam.rx, -cam.ry); const jump = excite > .3 ? Math.floor(time * 7) & 1 : Math.floor(time * 1.6) & 1; { const k = crowdP && M.state === 'walk' ? (M.t + INTRO - .7) / 1.5 : 1, c = crowd[jump];       // abertura: os papéis sobem do meio para as pontas
    if (k < 1) C.drawImage(crowdP[jump], -cam.rx, -cam.ry); if (k >= 1) C.drawImage(c, -cam.rx, -cam.ry); else if (k > 0) { const w = Math.round(OX * k); C.drawImage(c, OX - w, 0, w * 2, c.height, OX - w - cam.rx, -cam.ry, w * 2, c.height); } } drawLados(jump, crowdP && M.state === 'walk' && (M.t + INTRO - .7) / 1.5 < 1); drawFlares();
  for (const f of chao) { const x = wx(f.x) + (f.y > 0 ? Math.round(Math.sin(time * 5 + f.w) * 3) : 0), y = wy(f.z) - Math.round(f.y * PY), w = f.r ? 3 : 2, h = f.r ? 1 : 2; if (x < -4 || x > VW + 4) continue; R(x, y + h, w, 1, '#0b2a1488'); R(x, y, w, h, f.c); }   // confete nas laterais (com sombrinha pra aparecer na grama)
  if (excite > .5) for (let i = 0; i < 4; i++) if (Math.random() < .25) R(rnd(0, VW), rnd(0, TOP - 40) - cam.ry, 2, 2, '#fff');   // flashes da torcida
  for (const m of marks) { C.globalAlpha = .35 * (1 - m.t / 6); for (let i = 0; i < 9; i++) R(wx(m.x + m.dx * i * .14), wy(m.z + m.dz * i * .14) - 1, 2, 1, '#5a4020'); C.globalAlpha = 1; }
  drawTunnel(0); drawBancos(); drawOffLine(); if (MG) miniGround(); drawGoal(-1); drawGoal(1);
  const c = M.ctrl, hu = !CFG.watch && !rep; if (HU) ONL.marks();
  // caminho do passe e alvo
  const g = ball.tg; if (g && !rep) { const x0 = wx(g.x0), y0 = wy(g.z0), x1 = wx(g.x), y1 = wy(g.z), L = hyp(x1 - x0, y1 - y0), th = g.kind === 'thru', gt = g.team !== hTeam(), col = gt ? '#ffffff' : th ? '#d8ff5a' : '#4cc9ff'; C.globalAlpha = clamp(1 - g.t / 1.6, 0, 1) * (gt ? .25 : .8); const st = th ? 9 : 6; for (let i = (time * 30) % st; i < L; i += st) { const x = lerp(x0, x1, i / L), y = lerp(y0, y1, i / L); if (th) { const s = sgn(x1 - x0); R(x, y, 1, 1, col); R(x - s, y - 1, 1, 1, col); R(x - s, y + 1, 1, 1, col); R(x - 2 * s, y - 2, 1, 1, col); R(x - 2 * s, y + 2, 1, 1, col); } else R(x, y, 2, 1, col); } const r = 6 + Math.round(Math.sin(time * 9)); if (!gt) ell(x1, y1, r, Math.round(r * .6), col); C.globalAlpha = 1; }
  if (!ball.owner && ball.y > 1.2 && ball.land && !rep && !ball.inNet) { const r = 4 + Math.min(6, ball.y | 0); ell(wx(ball.land.x), wy(ball.land.z), r, Math.round(r * .6), '#ffd23f'); }
  if (hu && c && M.state !== 'goal' && luzTunel(c) === 1) { ell(wx(c.x), wy(c.z), 9, 5, OUT); ell(wx(c.x), wy(c.z) - 1, 9, 5, '#47e584');
    if (mine() && M.state !== 'kickoff') { const q = aimed(c); if (q) { const x = wx(q.x), y = wy(q.z); ell(x, y, 7, 4, '#4cc9ffbb'); } const e = alvoEnf(c); if (e) ell(wx(e.x), wy(e.z), 10, 6, '#b8f04acc'); } }
  if (LUZ.on) sombraSol(); else for (const p of P) { if (luzTunel(p) < 1) continue; const x = wx(p.x), y = wy(p.z), k = p.down || p.slide || p.dive ? 11 : 6 - Math.min(3, p.y * 2 | 0); ell(x + 1, y, k + 2, 4, '#12382a2e', true); ell(x + 1, y, k, 3, '#12382a4d', true); }
  { const k = Math.max(1, 3 - ball.y * .5 | 0); ell(wx(ball.x), wy(ball.z), k, 1, '#08240f77', true); }
  for (const h of ghosts) { C.globalAlpha = .4 * (1 - h.t / .22); const x = wx(h.x); if (h.m) { C.save(); C.translate(x, 0); C.scale(-1, 1); C.drawImage(h.spr, -AX - 1, wy(h.z) - AY); C.restore(); } else C.drawImage(h.spr, x - AX, wy(h.z) - AY); C.globalAlpha = 1; }
  maos(); const L = P.map(p => [p.z, () => drawPlayer(p)]); L.push([enc ? enc.p.z + (Math.sin(enc.p.yaw) < -.5 && !enc.p.dive ? -.1 : .12) : ball.z + (ball.owner && Math.sin(ball.owner.yaw) < -.5 ? -.1 : .12), () => { drawTrail(); drawBall(); }], [GW / 2 + .05, () => { drawGoal(-1, 1); drawGoal(1, 1); }]); if (LN && !noLines()) for (const q of LN) L.push([q.z, () => drawLinesman(q)]); if (BANCO && !semBanco()) for (const B of BANCO) L.push([B.tec.z, () => drawTecnico(B.tec)]); L.push(...micLista()); L.sort((a, b) => a[0] - b[0]); for (const l of L) l[1](); drawTunnel(1);
  // alvo do chute: mostra o canto antes de bater
  if (hu && c && !M.kv && M.state === 'play' && mine()) { const d = dirOf(c.team), gx = HX * d; if (hyp(gx - c.x, c.z) < (CFG.size === 11 ? 30 : 22) && (gx - c.x) * d > .5) { const z = (miraChute() ?? cantoAberto(c)) * (GW / 2 - .42), x = wx(gx), y = wy(z) - Math.round(GH * .45 * PY); C.globalAlpha = .9; ell(x, y, 5, 5, OUT); ell(x, y, 4, 4, '#ffd23f'); R(x, y, 1, 1, '#ffd23f'); C.globalAlpha = 1; } }
  for (const l of lines2) { const p = l.p, v = hyp(p.vx, p.vz) || 1, n = 12 + l.t * 60; C.globalAlpha = .6 * (1 - l.t / .18); for (let i = 0; i < n; i++) R(wx(p.x + l.o) - p.vx / v * (9 + i), wy(p.z) - l.y * PY - p.vz / v * (9 + i) * .6, 1, 1, '#fff'); C.globalAlpha = 1; }
  for (const f of fx) { if (f.conf || f.fw) continue; const x = wx(f.x), y = wy(f.z) - f.y * PY, k = f.t / f.l; if (f.ring) { const r = Math.round(2 + f.r * k); C.globalAlpha = 1 - k; ell(x, Math.round(y - 2), r, Math.max(2, Math.round(r * .6)), f.c); C.globalAlpha = 1; } else R(x, y, k < .6 ? 2 : 1, k < .4 ? 2 : 1, f.c); }
  if (hu && c && M.state !== 'goal' && !(M.state === 'walk' && c.z < -HZ - 5.8 - tunLonge())) { const x = wx(c.x), y = wy(c.z) - 34 - Math.round(c.y * PY) + Math.round(Math.sin(time * 6)); for (let i = 0; i < 4; i++) { R(x - 4 + i, y + i, 8 - i * 2 + 1, 1, '#47e584'); } R(x - 5, y - 1, 11, 1, OUT); yellowTag(c, x + (str(c.name, x, y - 8, '#fff', 1, 'c') >> 1) + 3, y - 9); if (M.state === 'play' && ball.owner && ball.owner !== c && ball.owner.team === c.team && offside(c)) str('IMPEDIDO', x, y - 17, '#ff7a6b', 1, 'c');
    if (!CFG.assist && M.charge >= 0) { const w = 28, v = M.charge; R(x - 15, y + 42, w + 2, 6, OUT); R(x - 14, y + 43, w, 4, '#3a4358'); R(x - 14, y + 43, Math.round(w * v), 4, M.ck !== 'K' ? { J: '#4cc9ff', L: '#b8f04a', I: '#ffd23f' }[M.ck] : M.curl ? '#3d9bff' : v > .9 ? '#ff3d2e' : v > .65 ? '#ff9a3c' : '#ffd23f'); if (M.ck === 'K') R(x - 14 + Math.round(w * .88), y + 42, 1, 6, '#fff'); else { const q = mine() && aimed(c), kd = kindOf(); if (q) { const i = x - 15 + Math.round(w * dPow(kd, dist(c, q) + (kd === 'thru' ? 7 : 0))); R(i - 1, y + 40, 4, 10, OUT); R(i, y + 41, 2, 8, '#fff'); } } str(M.ck === 'K' ? 'CHUTE' : { pass: 'PASSE', thru: 'ENFIADA', lob: 'LANCAMENTO', throw: 'LATERAL' }[kindOf()], x, y + 34, '#fff', 1, 'c'); if (M.curl) str('CURVA', x, y + 50, '#3d9bff', 1, 'c'); }
    if (mine() && M.state !== 'play' && hyp(IN.x, IN.z) > .2) for (let i = 3; i < 12; i++) R(wx(c.x + IN.x * i * .5), wy(c.z + IN.z * i * .5), 2, 1, '#ffd23f'); }
  if (!rep) for (const p of P) if (p.arm) barraChute(p);
  for (const p of pops) { const k = p.t / .9; C.globalAlpha = k > .7 ? (1 - k) / .3 : 1; str(p.s, wx(p.x), wy(p.z) - 42 - Math.round(Math.min(1, k * 3) * 10), p.c, p.k, 'c'); C.globalAlpha = 1; }
  if (HU && !rep) ONL.tags();
}
// barrinha embaixo do boneco enquanto arma: fenomenal = azul-escuro > roxo > magenta; colocado = azul-claro > azul
const BARRA = { 1: [[150, 220, 255], [70, 150, 255], [30, 80, 230]], 2: [[24, 16, 205], [122, 8, 180], [196, 0, 112]] };
function barraChute(p) {
  const w = 24, x = wx(p.x) - (w >> 1), y = wy(p.z) + 8, n = Math.round(w * clamp(p.arm.t / p.arm.T, 0, 1)), c = BARRA[p.arm.k]; R(x - 1, y - 1, w + 2, 5, '#05060c');
  for (let i = 0; i < n; i++) { const f = i / (w - 1) * 2, a = c[f | 0] , b = c[Math.min(2, (f | 0) + 1)], k = f % 1; R(x + i, y, 1, 3, `rgb(${a.map((v, j) => Math.round(lerp(v, b[j], k))).join()})`); }
}
// quem está na mira agora, conforme o botão segurado e a força
const kindOf = () => M.set && M.set.type === 'throw' && M.state === 'set' ? 'throw' : M.charge >= 0 ? { J: 'pass', L: 'thru', I: 'lob' }[M.ck] || 'pass' : 'pass';
// círculo verde: quem recebe se apertar enfiada agora (conta refeita 10 vezes por segundo, para não pesar)
let enfT = -9e9, enfQ = null;
const alvoEnf = c => { if (M.state !== 'play' || !ajuda(c)) return null; const n = performance.now(); if (n - enfT > 100 || n < enfT) { enfT = n; const r = enfiadaCerta(c, IN.x, IN.z); enfQ = r.pt ? r.q : null; } return enfQ; };
const aimed = c => pickMate(c, IN.x, IN.z, kindOf(), M.charge >= 0 && M.ck !== 'K' ? M.charge : undefined);
function hud() {
  const a = KITS[CFG.kit[0]], b = KITS[CFG.kit[1]], x = 10, y = 9, mm = relogio();
  if (tvOn()) { tvBoard(ONL ? ONL.clk() : mm); tvLogo(); if (!rep) tvCards(); } else if (ONL) ONL.board(); else { R(x - 2, y - 2, 148, 17, OUT); R(x, y, 144, 13, '#18223a'); R(x, y, 4, 13, a.a); R(x + 4, y, 2, 13, a.b); str(a.s, x + 10, y + 2, '#fff', 2, 'l', C, false); R(x + 36, y, 30, 13, '#ffd23f'); str(M.score[0], x + 44, y + 2, OUT, 2, 'c', C, false); R(x + 50, y + 5, 3, 2, OUT); str(M.score[1], x + 59, y + 2, OUT, 2, 'c', C, false); str(b.s, x + 70, y + 2, '#fff', 2, 'l', C, false); R(x + 95, y, 4, 13, b.a); R(x + 99, y, 2, 13, b.b); str(mm, x + 103, y + 2, '#47e584', 2, 'l', C, false); }
  if (rep) { if (Math.floor(time * 2) & 1) R(x, y + 57, 5, 5, '#ff4f7b'); str('REPLAY', x + 9, y + 55, '#fff', 2); return; }
  if (ONL) ONL.hud(); if (kvTela()) return;
  if (offL || tvIntro()) return;       // bandeira em pé ou abertura da TV: sem o radar na frente
  // radar
  if (!mirando()) radar(a, b);      // no escanteio, a barra de força entra no lugar do radar
  const p = M.ctrl; if (p && !CFG.watch && !document.body.classList.contains('touch')) { R(8, VH - 27, 96, 19, OUT); R(9, VH - 26, 94, 17, '#18223a'); R(9, VH - 26, 3, 17, '#47e584'); yellowTag(p, 16 + str(p.num + ' ' + p.name, 16, VH - 23, '#fff', 1, 'l', C, false) + 4, VH - 24); R(16, VH - 14, 80, 3, '#0b1120'); R(16, VH - 14, Math.round(80 * p.stam), 3, p.stam > .5 ? '#47e584' : p.stam > .25 ? '#ffd23f' : '#ff4f7b'); }
  drawMira(); if (M.state === 'set' || M.state === 'kickoff') { if (!CFG.watch && M.taker === M.ctrl) str(hint(), VW / 2, mirando() ? VH - 34 : 34, '#ffd23f', 1, 'c'); }
}
// radar no estilo dos jogos de futebol atuais: campo escuro translúcido com as linhas, bolinhas nas cores dos times,
// o seu jogador com anel branco e setinha pra onde ele olha, e a bola branca por cima
function radar(a, b) {
  const rw = VH < 250 ? 58 : 76, rh = Math.round(rw * HZ / HX), rx = (VW - rw) >> 1, ry = VH - rh - 8, sx = rw / (HX * 2), sz = rh / (HZ * 2);
  const X = x => rx + (x + HX) * sx, Y = z => ry + (z + HZ) * sz, L = 'rgba(255,255,255,.38)';
  C.globalAlpha = .62; R(rx - 3, ry - 3, rw + 6, rh + 6, '#05080f'); R(rx - 2, ry - 2, rw + 4, rh + 4, '#0c1424'); C.globalAlpha = .9;
  for (let i = 0; i < 8; i++) R(rx + Math.floor(i * rw / 8), ry, Math.ceil(rw / 8), rh, i & 1 ? '#173a26' : '#1a4229');   // listras do gramado
  C.globalAlpha = 1;
  const box = (x0, z0, x1, z1) => { const l = Math.round(Math.min(X(x0), X(x1))), t = Math.round(Y(z0)), w = Math.round(Math.abs(X(x1) - X(x0))), h = Math.round(Y(z1)) - t; R(l, t, w + 1, 1, L); R(l, t + h, w + 1, 1, L); R(l, t, 1, h, L); R(l + w, t, 1, h + 1, L); };
  box(-HX, -HZ, HX, HZ); R(Math.round(X(0)), ry, 1, rh, L);
  const cr = (HX > 40 ? 9.15 : HX > 30 ? 6 : 3) ; for (let t = 0; t < TAU; t += .05) R(Math.round(X(Math.cos(t) * cr)), Math.round(Y(Math.sin(t) * cr)), 1, 1, L);
  for (const s of [-1, 1]) { box(s * HX, -BOXW, s * (HX - BOX), BOXW); box(s * HX, -GW / 2 - BOX / 3, s * (HX - BOX / 3), GW / 2 + BOX / 3); R(Math.round(X(s * HX)) + (s > 0 ? 1 : -2), Math.round(Y(-GW / 2)), 2, Math.max(2, Math.round(GW * sz)), '#ffffffcc'); }
  const vivo = c => { const n = parseInt(c.slice(1, 7), 16), l = ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) / 255; return l < .28 ? mix(c.slice(0, 7), '#ffffff', .45) : c; };
  const cor = [vivo(a.a === '#148a48' ? '#2fd36f' : a.a), vivo(b.a)], dot = (x, y, c) => { R(x - 2, y - 1, 5, 3, '#05080f'); R(x - 1, y - 2, 3, 5, '#05080f'); R(x - 1, y - 1, 3, 3, c); };
  const mineP = new Set(HU ? HU.map(h => h.p).filter(Boolean) : M.ctrl && !CFG.watch ? [M.ctrl] : []);
  for (const p of P) { if (mineP.has(p)) continue; const x = Math.round(X(p.x)), y = Math.round(Y(p.z)); dot(x, y, p.gk ? vivo(GK[p.team].a) : cor[p.team]); }
  for (const p of mineP) { if (!P.includes(p)) continue; const x = Math.round(X(p.x)), y = Math.round(Y(p.z)), eu = p === M.ctrl;
    const fx = Math.cos(p.yaw), fz = Math.sin(p.yaw); for (let i = 3; i <= 5; i++) R(Math.round(x + fx * i), Math.round(y + fz * i * .8), 1, 1, eu ? '#fff' : '#cfd6e2');   // pra onde olha
    R(x - 3, y - 2, 7, 5, eu ? '#ffffff' : '#9aa6bb'); R(x - 2, y - 3, 5, 7, eu ? '#ffffff' : '#9aa6bb'); R(x - 1, y - 1, 3, 3, p.gk ? vivo(GK[p.team].a) : cor[p.team]); }
  const bx = Math.round(X(clamp(ball.x, -HX - 1, HX + 1))), by = Math.round(Y(clamp(ball.z, -HZ - 1, HZ + 1))); R(bx - 1, by - 1, 3, 3, '#05080f'); R(bx, by - 1, 1, 3, '#fff'); R(bx - 1, by, 3, 1, '#fff');
}
function overlay() {
  for (const f of fx) if (f.conf) R(f.x * VW + Math.sin(f.t * 3 + f.w) * 5, (f.y + f.t * f.v) * VH, Math.sin(f.t * 8 + f.w) > 0 ? 3 : 2, 2, f.c);
  for (const f of fx) { if (!f.fw || f.t < 0) continue; const X = Math.round(f.x * VW), Y = Math.round(f.y * VH);
    if (f.t < .35) { const k = f.t / .35, y = Math.round(Y + (1 - k) * VH * .3); R(X, y, 2, 3, '#fff2b0'); R(X, y + 3, 1, 4, '#ffb34766'); continue; }   // o rojão subindo
    const k = (f.t - .35) / (f.l - .35), r = 4 + k * 24, a = Math.max(0, 1 - k * k); C.globalAlpha = a;
    for (let i = 0; i < 14; i++) { const ang = i / 14 * 6.283, x = X + Math.cos(ang) * r, y = Y + Math.sin(ang) * r + k * k * 10; R(x, y, 2, 2, i % 2 ? f.c : '#ffffff'); R(x - Math.cos(ang) * 4, y - Math.sin(ang) * 4, 1, 1, f.c); }
    if (k < .2) { R(X - 3, Y - 3, 6, 6, '#ffffff'); } C.globalAlpha = 1; }
  if (msg && !rep) { const k = Math.min(1, msg.t / .18), e = msg.T - msg.t < .2 ? (msg.T - msg.t) / .2 : 1, big = msg.a.startsWith('GOOO'), s = big ? MG ? 6 : 8 : msg.low ? 3 : 5, h = Math.round((s * 5 + 30) * Math.min(k, e)), y = Math.round(VH * (msg.low || (COSTA ? .56 : kvTela() && s < 8 ? .17 : .36))); C.globalAlpha = .85; R(0, y - h / 2, VW, h, '#0b1120'); C.globalAlpha = 1; R(0, y - h / 2, VW, 2, '#ffd23f'); R(0, y + h / 2 - 2, VW, 2, '#ffd23f'); if (k === 1 && e === 1) { str(msg.a, VW / 2 + (msg.t < .3 ? rnd(-2, 2) : 0), y - s * 2.5 - (msg.b ? 5 : 0), big && Math.floor(time * 8) & 1 ? '#47e584' : '#fff', s, 'c'); if (msg.b) str(msg.b, VW / 2, y + s * 2.5 + 1, '#ffd23f', 1, 'c'); } }
  if (wipe > 0) { const k = 1 - wipe / .55, w = VW + 80, x = Math.round(lerp(-w, VW, k)); R(x, 0, w, VH, '#2450e0'); R(x - 14, 0, 10, VH, '#ffd23f'); R(x + w + 4, 0, 10, VH, '#47e584'); str('THE CLUB', x + w / 2, VH / 2 - 12, '#fff', 5, 'c'); }
  if (flashT > 0) { C.globalAlpha = flashT * 3; R(0, 0, VW, VH, '#fff'); C.globalAlpha = 1; }
}

// ---------- SOM ----------
let AC, crowdG, nz;
function audio() { if (AC) return AC.resume(); try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } nz = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = nz.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * .96 + (Math.random() * 2 - 1) * .2; d[i] = l; } const s = AC.createBufferSource(), f = AC.createBiquadFilter(); s.buffer = nz; s.loop = true; f.type = 'bandpass'; f.frequency.value = 620; f.Q.value = .5; crowdG = AC.createGain(); crowdG.gain.value = 0; s.connect(f).connect(crowdG).connect(AC.destination); s.start(); }
function tone(f, d, v, type = 'square', f2, at = 0) { if (!AC) return; const t = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d); }
function hiss(d, v, fr) { if (!AC) return; const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), t = AC.currentTime; s.buffer = nz; f.type = 'bandpass'; f.frequency.value = fr; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(f).connect(g).connect(AC.destination); s.start(t, Math.random()); s.stop(t + d); }
function sfx(k, v = .5) { if (!AC || rep) return; ({ kick() { tone(150 + v * 60, .12, .1 + v * .16, 'triangle', 50); hiss(.06, .25 * v, 1800); }, touch() { tone(190, .05, .07 * v, 'triangle', 90); }, bounce() { tone(120, .07, .12 * v, 'triangle', 60); }, tackle() { hiss(.14, .4 * v, 700); tone(90, .09, .14 * v, 'triangle', 45); }, slide() { hiss(.4, .4, 1200); }, skid() { hiss(.16, .14, 1500); }, skill() { tone(520, .07, .035, 'square', 900); tone(780, .08, .035, 'square', 1300, .06); }, save() { tone(110, .16, .25, 'triangle', 50); hiss(.1, .4, 900); }, post() { tone(140, .09, .22, 'triangle', 70); hiss(.05, .3, 2400); for (const [f, d, g] of [[930, .9, .09], [1480, .7, .055], [2210, .5, .04], [3170, .32, .025]]) tone(f, d, g, 'sine', f * .985); }, net() { hiss(.35, .5, 2600); }, whistle() { for (const a of [0, .16]) { tone(2350, .14, .05, 'square', 2300, a); tone(2480, .14, .04, 'square', 2420, a); } }, goal() { [523, 659, 784, 1047].forEach((f, i) => tone(f, .22, .05, 'square', f, i * .1)); } })[k]?.(); }

// ---------- CONTROLES ----------
const FENK = { KeyG: 1, KeyV: 1 };      // chute fenomenal no teclado
const KM = { KeyC: 'J', KeyF: 'K', KeyE: 'L', KeyR: 'L', KeyQ: 'I', Space: 'SP' }, MV = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' }, dn = {}; let st = { x: 0, z: 0, id: null }, pad = {};
const tch = { run: 0 }; let dev = matchMedia('(pointer:coarse)').matches ? 'touch' : 'kb', padId = '';
const isX = () => /xbox|xinput|045e|microsoft/i.test(padId);
const NM = () => dev === 'touch' ? ['PASSE', 'CHUTE', 'ENFIADA P/ CIMA'] : dev === 'pad' ? isX() ? ['A', 'X', 'B'] : ['X', 'QUADRADO', 'BOLA'] : ['BOTAO DIREITO', 'CLIQUE', 'Q'];
function hint() { const [a, k, i] = NM(), v = CFG.assist ? 'aperte' : 'segure', f = CFG.assist ? '' : ' e solte', t = M.set && M.set.type; if (mirando()) return `leve a bolinha, segure ${k} e solte no verde`; return M.state === 'kickoff' ? `${v} ${a}${f}` : t === 'throw' ? `mire, ${v} ${a}${f}` : t === 'pen' ? `mire, ${v} ${k}${f}` : `mire e ${v}: ${a} passe  ${i} cruza  ${k} chuta`; }
// controle: X passa, quadrado chuta (R1 + quadrado = colocado), triângulo enfia, bola lança, R2 corre, R3 pedalada, L1 lambreta. Sem a bola: L2 marca, R2 + quadrado carrinho
// eixo travado (controle virtual, drift ou volante parado num valor) não pode andar sozinho nem tirar o teclado:
// o repouso de cada eixo é o primeiro valor lido; só conta quando sai dele, e volta a 0 quando o analógico centraliza
const padRest = {};
function eixo(g, i) { const v = g.axes[i] || 0, k = g.index + ':' + i; if (!(k in padRest) || Math.abs(v) < .15) padRest[k] = Math.abs(v) < .15 ? 0 : v; return Math.abs(v - padRest[k]) > .25 ? v : 0; }
// botão que já vem apertado quando o controle aparece (controle preso embaixo de algo, Bluetooth com estado velho)
// fica ignorado até ser solto uma vez
const padPreso = {};
function botao(g, i) { const q = g.buttons[i], on = !!q && (q.pressed || q.value > .3), k = g.index + ':' + i; if (!(k in padPreso) || !on) padPreso[k] = on; return on && !padPreso[k]; }
function padRead() {
  const gs = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [], g = gs.find(q => q.mapping === 'standard') || gs[0]; if (!g) return null; padId = g.id;
  const sw = g.mapping !== 'standard' && /sony|054c|wireless controller|dualshock|playstation/i.test(g.id), b = i => botao(g, i);
  return { x: eixo(g, 0), z: eixo(g, 1), d: [b(12), b(13), b(14), b(15)], J: b(0), I: b(1), K: b(sw ? 3 : 2), L: b(sw ? 2 : 3), LAM: b(4), R1: b(5), PED: b(11), L2: b(6), R2: b(7), ST: b(9) };
}
function padUI() {       // menu, pausa e replay pelo controle
  const g = padRead(); if (!g) return; const hit = k => g[k] && !pad[k]; if (menuPad(g, hit)) { pad = g; return; }
  if (rep) { if (hit('J') || hit('ST')) endRep(); } else if (!running) { if (hit('J') || hit('ST')) { dev = 'pad'; start(0); } } else if (paused) { if (hit('J') || hit('ST')) $('#cont').click(); } else if (hit('ST')) pauseIt(true); else return;
  pad = g;
}
function readIn() {
  let x = (dn.r ? 1 : 0) - (dn.l ? 1 : 0), z = (dn.d ? 1 : 0) - (dn.u ? 1 : 0); if (x && z) { x *= .707; z *= .707; } let sp = !!dn.sh || !!tch.run; if (st.id != null) { x = st.x; z = st.z; }
  const g = padRead();
  if (g) {
    if (!(dn.u || dn.d || dn.l || dn.r) && st.id == null && hyp(g.x, g.z) > .25) { x = g.x; z = g.z; dev = 'pad'; } else if (!(dn.u || dn.d || dn.l || dn.r) && g.d.some(Boolean)) { x = g.d[3] - g.d[2]; z = g.d[1] - g.d[0]; if (x && z) { x *= .707; z *= .707; } dev = 'pad'; }
    if (g.R2) sp = true; IN.x = x; IN.z = z; IN.sprint = sp;
    for (const k of ['J', 'I', 'L', 'LAM', 'PED']) { if (g[k] && !pad[k]) { dev = 'pad'; if (k !== 'J' || mine() || coming()) press(k); } if (!g[k] && pad[k] && k !== 'J') release(k); if (k === 'J' && !g.J && pad.J) { release('J'); if (g.L2) IN.held.J = 1; } }
    if (g.LAM && !pad.LAM || g.R1 && !pad.R1 && !coming()) trocar();      // L1 ou R1 sem a bola: troca de jogador
    // R1 segurado + quadrado: chute colocado
    if (g.K && !pad.K) { dev = 'pad'; press('K', { now: 1, np: 1, pad: 1, curl: g.R1 && !g.L2, fen: g.L2 ? 1 : 0 }); } if (!g.K && pad.K) { if (g.R1 && M.ck === 'K') M.curl = 1; release('K', { np: 1 }); }
    if (g.L2) { if (!pad.L2 && !mine() && !coming()) press('J'); IN.held.J = 1; } else if (pad.L2) IN.held.J = 0;
    pad = g;
  }
  IN.x = x; IN.z = z; IN.sprint = sp;
}
// TREINO RÁPIDO, só para testar: jogo solto aberto no próprio computador (localhost). No endereço publicado, nas partidas do site e nos minigames não existe: 1 = falta de um lugar sorteado perto do gol, 2 = escanteio, 3 = pênalti, sempre a favor de quem joga
const BOLAS = { Digit1: 'fk', Numpad1: 'fk', Digit2: 'corner', Numpad2: 'corner', Digit3: 'pen', Numpad3: 'pen' };
const TESTE = ['localhost', '127.0.0.1'].includes(location.hostname); if (TESTE) document.querySelectorAll('.so-teste').forEach(e => e.classList.remove('hidden'));
function bolaParada(type) {
  if (!TESTE || ONL || MG || CFG.watch || rep || !M || M.over || !['play', 'dead', 'wipe', 'set', 'kickoff'].includes(M.state)) return;
  const d = dirOf(0), lado = Math.random() < .5 ? -1 : 1; let x = HX * d, z = HZ * lado; if (type === 'fk') { const D = rnd(BOX + 5, 27), a = rnd(-.85, .85); x = (HX - Math.max(BOX + 1.5, Math.cos(a) * D)) * d; z = Math.sin(a) * D; }
  if (M.kv) kvClose(); M.cn = null; clearH(); for (const p of P) { p.dive = p.slide = p.skill = p.arm = null; p.hold = p.down = p.stun = 0; }
  stopBall(x, z); Object.assign(M, { state: 'dead', t: .3, off: [], offC: null, shot: null, recv: null, buf: null, pend: null, quer: null, call: null, charge: -1, taker: null, set: { type, team: 0, x, z } }); offL = null; trail = []; msg = null;
}
addEventListener('keydown', e => { if (!running) return; dev = 'kb'; if (e.code === 'Escape' && !e.repeat) return pauseIt(!paused); if (paused) return; if (e.code === 'Tab') e.preventDefault(); if (KM[e.code] || MV[e.code]) e.preventDefault(); if (e.repeat) return; if (TESTE && BOLAS[e.code]) return bolaParada(BOLAS[e.code]); if (rep && (KM[e.code] || FENK[e.code])) return endRep(); if (e.code === 'KeyX' || e.code === 'Tab') { e.preventDefault(); if (!rep) trocar(); return; } if (FENK[e.code]) { e.preventDefault(); press('K', { now: 1, np: 1, fen: 1 }); release('K'); } if (KM[e.code]) press(KM[e.code]); if (MV[e.code]) dn[MV[e.code]] = 1; if (e.key === 'Shift') dn.sh = 1; });
addEventListener('keyup', e => { if (KM[e.code]) release(KM[e.code]); if (MV[e.code]) dn[MV[e.code]] = 0; if (e.key === 'Shift') dn.sh = 0; });
addEventListener('blur', () => { for (const k in dn) dn[k] = 0; IN.held = {}; if (M) M.charge = -1; if (running && !M.over) pauseIt(true); if (ONL) ONL.blur(); });
if (matchMedia('(pointer:coarse)').matches) document.body.classList.add('touch');
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touch'); }, true);
{ const zn = $('#zone'), sk = $('#stick'), dot = $('#stick i'); let o; zn.onpointerdown = e => { zn.setPointerCapture(e.pointerId); st.id = e.pointerId; o = { x: e.clientX, y: e.clientY }; sk.style.left = o.x - 60 + 'px'; sk.style.bottom = innerHeight - o.y - 60 + 'px'; }; zn.onpointermove = e => { if (e.pointerId !== st.id) return; const dx = (e.clientX - o.x) / 50, dy = (e.clientY - o.y) / 50, m = Math.max(1, hyp(dx, dy)); st.x = dx / m; st.z = dy / m; dot.style.transform = `translate(${st.x * 40}px,${st.z * 40}px)`; }; zn.onpointerup = zn.onpointercancel = () => { solto = { z: st.z, t: performance.now() }; st = { x: 0, z: 0, id: null }; dot.style.transform = ''; };
}
// tirou o dedo do analógico um instante antes de chutar: ainda vale a direção que estava
let solto = { z: 0, t: -9e9 };
const zSolto = () => st.id == null && performance.now() - solto.t < 350 ? { z: solto.z } : {};
// botões do celular: mudam sozinhos com e sem a bola
const TB = { r: $('#bR'), c: $('#bC'), p: $('#bP'), e: $('#bE') }; let att = true, swapT = 0, runT = -9e9, layK = '';
function layout() {
  $('#bT').classList.toggle('hidden', !podeTrocar());
  const kv = M && kvTela() && M.kv, a = kv ? !kv.keep : !M || possTeam() === hTeam(), key = (kv ? 'k' : '') + a + (kv && kv.open); if (key === layK) return; layK = key; if (a !== att) swapT = performance.now(); att = a; $('#touch').classList.toggle('kv', !!kv && !kv.open); $('#touch').classList.toggle('kvo', !!kv);
  if (kv) { TB.c.innerHTML = a ? 'CHUTE<small>↓ colocado</small>' : 'PULAR'; TB.p.innerHTML = 'PASSE'; TB.e.classList.toggle('hidden', !a); $('#touch').classList.toggle('def', !a); return; }
  TB.c.innerHTML = a ? 'CHUTE<small>↑↓ colocado<br>→ fenomenal</small>' : 'CARRINHO'; TB.p.innerHTML = a ? 'PASSE' : 'MARCAR<small>segure</small>'; TB.r.lastChild.textContent = a ? '↔ penteada · 2x lambreta' : 'segure'; TB.e.classList.toggle('hidden', !a); $('#touch').classList.toggle('def', !a);
}
for (const id in TB) {
  const b = TB[id]; let o = null;
  b.onpointerdown = e => {
    e.preventDefault(); if (rep) return endRep(); dev = 'touch'; b.setPointerCapture(e.pointerId); const now = performance.now(), a = now - swapT < 130 ? !att : att; o = { x: e.clientX, y: e.clientY, a, k: null, done: 0 }; b.classList.add('dn');
    if (id === 'r') { tch.run = 1; if (now - runT < 330) { press('LAM'); o.done = 1; runT = -9e9; } else runT = now; return; }
    if (a !== att && !a) { o.done = 1; return; }                 // ia marcar e a bola acabou de chegar: não solta passe sem querer
    if (id === 'p') { o.k = 'J'; press('J'); return; }
    if (id === 'c' && !a) { o.done = 1; press('SL'); release('SL'); return; }
    if (mirando()) { o.k = 'K'; o.mira = 1; press('K', { np: 1 }); return; }      // escanteio: segura para dar força
    if (!CFG.assist) { o.k = id === 'c' ? 'K' : 'L'; press(o.k, { np: 1 }); }
  };
  b.onpointermove = e => {
    if (!o) return; const dx = e.clientX - o.x, dy = e.clientY - o.y, m = hyp(dx, dy), q = Math.min(1, 18 / (m || 1)); b.style.transform = `translate(${dx * q}px,${dy * q}px)`; if (o.done || o.mira) return;
    if (id === 'r' && m > 24) { o.done = 1; runT = -9e9; press('PEN', { x: dx / m, z: dy / m }); release('PEN'); }
    if (id === 'c' && !(M && M.kv) && dx > 24 && dx > Math.abs(dy)) { o.done = 1; o.k = null; if (M) M.charge = -1; press('K', { now: 1, np: 1, fen: 1 }); release('K'); return; }      // arrastou para a direita: fenomenal
    if (id === 'c' && (M && M.kv ? dy : Math.abs(dy) > Math.abs(dx) ? Math.abs(dy) : 0) > 24) { o.done = 1; const z = sgn(dy); if (o.k) { M.curl = 1; o.z = z; } else { press('K', M && M.kv ? { now: 1, curl: 1 } : { now: 1, curl: 1, z }); release('K'); } }      // arrastou: colocado no canto de cima ou no de baixo
    if (id === 'e' && dy < -24) { o.done = 1; if (o.k) { if (M.charge >= 0 && M.ck === 'L') M.ck = 'I'; o.k = 'I'; release('L'); } else { press('I'); release('I'); } }
  };
  b.onpointerup = b.onpointercancel = e => {
    b.style.transform = ''; b.classList.remove('dn'); if (id === 'r') tch.run = 0; if (!o) return; const q = o; o = null;
    if (q.k) return release(q.k, { np: 1, ...(q.k === 'K' ? q.z ? { z: q.z } : zSolto() : {}) }); if (q.done || id === 'r' || e.type === 'pointercancel') return;
    const k = id === 'c' ? 'K' : 'L'; press(k, { now: 1, ...(k === 'K' ? zSolto() : {}) }); release(k);
  };
}
$('#bT').onpointerdown = e => { e.preventDefault(); if (rep) return endRep(); dev = 'touch'; trocar(); };
// mouse: esquerdo = chute (igual ao F, 2x = colocado), direito = passe/marcar (igual ao C)
const MB = { 0: 'K', 1: 'L', 2: 'J' }, mdn = {};
cv.onpointerdown = e => { if (rep) return endRep(); if (e.pointerType !== 'mouse' || !running || paused || !MB[e.button]) return; dev = 'kb'; };
cv.addEventListener('mousedown', e => { const k = MB[e.button]; if (!k || rep || !running || paused || document.body.classList.contains('touch') && dev === 'touch') return; e.preventDefault(); mdn[k] = 1; press(k); });
addEventListener('mouseup', e => { const k = MB[e.button]; if (k && mdn[k]) { mdn[k] = 0; release(k); } });
addEventListener('contextmenu', e => { if (running) e.preventDefault(); });

// ---------- PARTIDA ----------
let running = false, paused = false, last = 0, acc = 0, tick = 0;
const endRep = () => { rep = null; rec = []; trail = []; wipe = .4; kickoff(M.concede); camera(0, true); };
function pauseIt(v, end) { if (ONL) return; if (MG) return miniPause(v); paused = v; $('#pause').classList.toggle('hidden', !v); tch.run = 0; $('#pz').classList.toggle('hidden', v); if (!v) { last = performance.now(); return; } for (const k in dn) dn[k] = 0; const [a, b] = M.stats, t = a.pos + b.pos || 1, pc = s => s.ps ? Math.round(s.ok / s.ps * 100) : 0; $('#pt').textContent = (end || 'PAUSA') + '  ' + M.score.join(' x '); $('#st').textContent = [['Impedimentos', a.of || 0, b.of || 0], ['Posse', Math.round(a.pos / t * 100) + '%', Math.round(b.pos / t * 100) + '%'], ['Chutes (no gol)', `${a.sh} (${a.on})`, `${b.sh} (${b.on})`], ['Passes certos', pc(a) + '%', pc(b) + '%'], ['Dribles', a.dr, b.dr], ['Desarmes', a.st, b.st]].map(r => `${r[0]}: ${r[1]} x ${r[2]}`).join('\n'); if (crowdG) crowdG.gain.value = 0; }
function start(w) { CFG.watch = w ? 1 : 0; audio(); setup(); if (!ONL && !MG && !w) walkout(); LN = null; offL = null; tvStart(); dress(); buildStadium(); resize(); fx = []; flares = []; chao = []; festaWas = null; trail = []; rec = []; rep = null; ghosts = []; pops = []; marks = []; lines2 = []; msg = null; wipe = 0; EV = []; IN.held = {}; running = true; paused = false; $('#menu').classList.add('hidden'); $('#pause').classList.add('hidden'); $('#pz').classList.remove('hidden'); camera(0, true); sfx('whistle'); if (document.activeElement) document.activeElement.blur(); }
function toMenu() { running = false; $('#pause').classList.add('hidden'); $('#pz').classList.add('hidden'); $('#menu').classList.remove('hidden'); demo(); }
function demo() { CFG.watch = 1; setup(); dress(); buildStadium(); camera(0, true); EV = []; msg = null; rep = null; }
function update(dt) {
  if (ONL && !ONL.cfg) return;       // site: espera os times chegarem
  if (ONL && ONL.role === 'client') return ONL.client(dt);
  if (rep) { rep.i += .5; const s = rec[rep.i | 0]; if (!s) return endRep(); applySnap(s); camera(dt); stepFx(dt); return; }
  if (running) { readIn(); if (ONL) ONL.input(); layout(); kvInput(dt); } if (hitstop > 0) { hitstop -= dt; return; }
  if (M.state === 'goal' && M.slow > 0) { M.slow -= dt; if (tick % 3) { camera(dt); stepFx(dt); tick++; return; } }
  if (M.vol > 0) { M.vol -= dt / 2; if (tick & 1) { camera(dt); stepFx(dt); tick++; return; } }       // câmera lenta do voleio
  step(); events(); tick++; ball.spin += hyp(ball.vx, ball.vz) * .035; if (ball.owner || M.state === 'set') trail = []; else if (M.state === 'play' || M.state === 'goal') { trail.push([ball.x, ball.y, ball.z]); if (trail.length > 16) trail.shift(); }
  if (MG) { if (mgTick(dt)) return miniResult(); camera(dt, MG.cut); MG.cut = 0; stepFx(dt); if (crowdG) crowdG.gain.value = lerp(crowdG.gain.value, .05 + Math.min(1, excite) * .3, .05); return; }
  if (ONL) ONL.post(dt); if (tick % 2 === 0 && (M.state === 'play' || M.state === 'goal' && M.t < 1.1)) snap();
  if (M.state === 'kickoff' && M.t < .05) { rec = []; } if (M.state === 'goal' && M.t > 3.4) { if (running && !(ONL && ONL.many())) { const n = Math.max(0, rec.length - 190); rec = rec.slice(n); rep = { i: 0 }; trail = []; wipe = .4; applySnap(rec[0]); camera(0, true); return; } kickoff(M.concede); }
  if (running && apito()) { if (ONL) ONL.half(); else { sfx('whistle'); if (M.half === 1) { M.half = 2; M.clock = HALF_S(); say('INTERVALO', M.score.join(' x '), 2.4); wipe = .55; for (const p of P) p.stam = Math.min(1, p.stam + .35); kickoff(1); rec = []; camera(0, true); } else { M.over = 1; M.state = 'end'; pauseIt(true, 'FIM DE JOGO'); } } }
  camera(dt); stepFx(dt);
  if (crowdG && running) crowdG.gain.value = lerp(crowdG.gain.value, .05 + Math.min(1, excite) * .3 + (Math.abs(ball.x) > HX - 18 ? .05 : 0), .05);
}
function render() { if (naCosta() && !(ONL && ONL.room && ONL.room())) return comCosta(() => { pintaQuadro(); LUZ.fim(); }); pintaQuadro(); LUZ.fim(); }
function pintaQuadro() { if (COSTA) { costaWorld(); LUZ.pinta(); if (MG) miniHud(); else hud(); kvHud(); overlay(); return; } if (FUNDO) pops = []; if (running && ONL && ONL.room && ONL.room()) return overlay(); if (kvTela()) kvWorld(); else world(); LUZ.pinta(); if (running) { if (MG) miniHud(); else hud(); if (M.kv) kvHud(); overlay(); } }
let desenhou = 0;   // gráfico leve: o jogo calcula 60x por segundo e desenha 30x
function frame(now) { requestAnimationFrame(frame); if (FUNDO && (innerWidth !== telaW || innerHeight !== telaH)) { resize(); render(); } let d = Math.min(.1, (now - last) / 1000); last = now; if (!FUNDO) padUI(); if (paused) return; if (running) LUZ.mede(d * 1000); time += d; acc += d; let n = 0; while (acc >= DT && n++ < 5) { acc -= DT; update(DT); if (paused) break; } if (n >= 5) acc = 0; if (n && !(window.LEVE && now - desenhou < 28)) { desenhou = now; render(); } }
const FUNDO = new URLSearchParams(location.search).get('fundo') === '1';
let telaW = 0, telaH = 0;       // tamanho usado no último resize: o fundo da página inicial pode carregar antes de o quadro ter o tamanho certo, e o aviso se perde
function resize() { telaW = innerWidth; telaH = innerHeight; const dpr = devicePixelRatio || 1, w = innerWidth * dpr, h = innerHeight * dpr; const big = Math.max(1, Math.round(Math.min(h / 262, w / 420))); SC = CFG.cam || MG && !MGCAM[MG.id] ? big : Math.max(1, Math.min(big, Math.round(Math.min(h / 345, w / 600)))); if (FUNDO) SC = Math.max(SC, Math.ceil(h / 560), Math.ceil(w / 960)); VW = Math.ceil(w / SC); VH = Math.ceil(h / SC); cv.width = VW; cv.height = VH; cv.style.width = VW * SC / dpr + 'px'; cv.style.height = VH * SC / dpr + 'px'; C.imageSmoothingEnabled = false; if (bg && M) camera(0, true); }
addEventListener('resize', resize);
// tela cheia: no celular também deita a tela, quando o aparelho deixa
{ const b = $('#fs'), D = document, E = D.documentElement, is = () => D.fullscreenElement || D.webkitFullscreenElement, req = E.requestFullscreen || E.webkitRequestFullscreen;
  if (navigator.standalone || matchMedia('(display-mode:standalone)').matches) b.classList.add('hidden');
  const help = () => { $('#fsm').classList.remove('hidden'); setTimeout(() => $('#fsm').classList.add('hidden'), 7000); };
  b.onclick = async () => { b.blur(); if (is()) return (D.exitFullscreen || D.webkitExitFullscreen).call(D); if (!req) return help(); try { await req.call(E, { navigationUI: 'hide' }); } catch { return; } try { await screen.orientation.lock('landscape'); } catch { } };
  const ch = () => { b.classList.toggle('on', !!is()); b.title = is() ? 'Sair da tela cheia' : 'Tela cheia'; b.setAttribute('aria-label', b.title); resize(); }; D.addEventListener('fullscreenchange', ch); D.addEventListener('webkitfullscreenchange', ch); }
const SEL = { hora: 1, estadio: 0, op: 40, assist: 1, cam: 0, size: 11, kit0: 0, kit1: 1, level: 1, mins: 4 }; try { Object.assign(SEL, JSON.parse(localStorage.tcpixel || '{}')); } catch { }
for (const k of ['kit0', 'kit1']) KITS.forEach((t, i) => { const b = document.createElement('button'); b.dataset.v = i; b.textContent = t.n; b.style.borderLeft = '8px solid ' + t.a; document.querySelector(`[data-o=${k}]`).append(b); });
function paint() { for (const r of document.querySelectorAll('[data-o]')) for (const b of r.querySelectorAll('button')) b.classList.toggle('on', +b.dataset.v === SEL[r.dataset.o]); if (!/[?&]estadio=/.test(location.search)) ESTADIO = ESTADIOS[SEL.estadio] || 'padrao'; if (!/[?&]hora=/.test(location.search)) LUZ.hora = ['dia', 'tarde', 'noite'][SEL.hora] || 'tarde'; { const o = SEL.op / 100, s = document.body.style, w = o < .5; s.setProperty('--op', o); s.setProperty('--bd', Math.min(1, o + .3)); s.setProperty('--tx', w ? '#fff' : '#0b1120'); s.setProperty('--ts', w ? '1px 1px 0 #0b1120,-1px 1px 0 #0b1120,1px -1px 0 #0b1120,-1px -1px 0 #0b1120' : 'none'); }
  CFG.assist = SEL.assist; if (M) M.charge = -1; document.body.classList.toggle('auto', !!SEL.assist); CFG.size = SEL.size; CFG.level = SEL.level; CFG.mins = SEL.mins; if (CFG.cam !== SEL.cam) { CFG.cam = SEL.cam; resize(); } CFG.kit = [SEL.kit0, SEL.kit1]; try { localStorage.tcpixel = JSON.stringify(SEL); } catch { } }
document.querySelectorAll('[data-o]').forEach(r => r.onclick = e => { if (e.target.dataset.v == null) return; const k = r.dataset.o, v = +e.target.dataset.v; if (k === 'kit0' && v === SEL.kit1) SEL.kit1 = SEL.kit0; if (k === 'kit1' && v === SEL.kit0) SEL.kit0 = SEL.kit1; SEL[k] = v; paint(); if (k === 'estadio' && running) { buildStadium(); camera(0, true); render(); return; } if (k === 'hora') { if (running) render(); return; } if (!running) demo(); });
$('#play').onclick = () => start(0); $('#watch').onclick = () => start(1); $('#pz').onclick = () => pauseIt(true); $('#cont').onclick = () => M.over ? start(CFG.watch) : pauseIt(false); $('#quit').onclick = toMenu;
const tab = k => { for (const b of document.querySelectorAll('#ct button')) b.classList.toggle('on', b.dataset.c === k); for (const d of document.querySelectorAll('.keys[data-c]')) d.classList.toggle('hidden', d.dataset.c !== k); };
$('#ct').onclick = e => e.target.dataset.c && tab(e.target.dataset.c); tab(dev); addEventListener('gamepadconnected', () => tab('pad'));
// ---------- FUNDO DA PÁGINA INICIAL (?fundo=1): só a partida rolando sozinha, sem menu, placar, som nem controles ----------
// dois times sorteados, com cores que não se confundem, num momento qualquer do jogo
function fundo() {
  for (const [a, b, num, sh, so, pat] of [['#1f5fd6', '#ffffff', '#ffffff', '#ffffff', '#1f5fd6', 'peito'], ['#8a1c3c', '#0b6e3d', '#ffffff', '#ffffff', '#8a1c3c', 'v'], ['#ff7a1a', '#17171d', '#17171d', '#17171d', '#ff7a1a', 'ombro'], ['#6a35c9', '#ffffff', '#ffffff', '#6a35c9', '#ffffff', 'diag'], ['#1b1b22', '#ffd23f', '#ffd23f', '#1b1b22', '#1b1b22', 'v'], ['#69c3f0', '#ffffff', '#15151c', '#15151c', '#ffffff', 'v']]) KITS.push({ n: '', s: '', a, b, num, sh, so, pat });
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), dif = (i, j) => { const p = rgb(KITS[i].a), q = rgb(KITS[j].a); return hyp(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }, um = () => Math.floor(Math.random() * KITS.length);
  let a = um(), b = um(); for (let i = 0; i < 60 && dif(a, b) < 170; i++) { a = um(); b = um(); }
  CFG.kit = [a, b]; CFG.size = 7; CFG.level = 1; demo(); resize();
  const n = Math.floor(rnd(300, 1800)); for (let i = 0; i < n || M.state !== 'play' && i < n + 1200; i++) { step(); if (M.state === 'goal' && M.t > 3.4) kickoff(M.concede); EV.length = 0; }
  { const e = document.createElement('div'); e.id = 'luz'; document.body.append(e); }
  trail = []; camera(0, true); render(); if (matchMedia('(prefers-reduced-motion:reduce)').matches) paused = true;
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('pronto')));       // campo já desenhado: sai do preto
}
resize(); paint(); if (FUNDO) fundo(); else demo(); requestAnimationFrame(t => { last = t; frame(t); });
