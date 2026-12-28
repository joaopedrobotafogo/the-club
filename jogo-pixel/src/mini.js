// ===== COBRANÇA COM TELA PRÓPRIA (falta, pênalti e goleiro) + MINIGAMES. Só lógica: o desenho fica em miniview.js =====

// ---------- COBRANÇA: M.kv existe enquanto a câmera está atrás da bola (ou atrás do goleiro) ----------
const KVT = { hi: 3.3, run: .62 };
// acha a velocidade que faz a bola passar em (tz, ty) na linha do gol, contando curva, queda e vento
function aimShot(b, d, tz, ty, V, s, top) {
  const gx = HX * d, D = hyp(gx - b.x, tz - b.z); let az = Math.atan2(tz - b.z, gx - b.x), el = .12, c, path, ex = 0;
  for (let i = 0; i < 12; i++) {
    c = { x: b.x, y: .02, z: b.z, vx: Math.cos(az) * Math.cos(el) * V, vz: Math.sin(az) * Math.cos(el) * V, vy: Math.sin(el) * V, s, top }; const v = [c.vx, c.vy, c.vz]; path = [[c.x, c.y, c.z]];
    let t = 0; while ((gx - c.x) * d > 0 && t < 3) { stepB(c, DT); t += DT; path.push([c.x, c.y, c.z]); }
    ex = hyp(tz - c.z, ty - c.y); if (ex < .04) return { v, path, t }; az += (tz - c.z) / D * d * .85; el = clamp(el + (ty - c.y) / D * .8, 0, .9); if (i === 11) return { v, path, t };
  }
}
// time que cobra, keep = eu sou o goleiro, wall = nº na barreira
let kvN = 0;
function kvOpen(o = {}) {
  const tk = M.taker, t = tk.team, d = dirOf(t), gx = HX * d, b = ball, pen = !!o.pen, D = hyp(gx - b.x, b.z), side = Math.abs(b.z) > .8 ? sgn(b.z) : Math.random() < .5 ? 1 : -1;
  const a = Math.atan2(-b.z, gx - b.x), gk = T[1 - t][0], nw = pen ? 0 : o.wall || 0, rt = [-Math.sin(a), Math.cos(a)];        // rt = direita de quem cobra
  const kv = M.kv = { team: t, d, gx, D, a, rt, pen, keep: !!o.keep, open: !!o.open, side, wall: [], ax: 0, ay: 1.1, ix: 0, iz: 0, t: 0, run: null, shot: 0, ck: -1, curl: 0, sx: 0, sy: 0, wait: rnd(.9, 1.7), react: o.react, v: o.v, tg: null, tip: null, ph: rnd(0, 9), id: kvN = (kvN + 1) % 1000, bx: b.x, bz: b.z, kx: 0, kz: 0 };
  kv.back = { x: b.x - Math.cos(a) * 2.5 - rt[0] * 1.5, z: b.z - Math.sin(a) * 2.5 - rt[1] * 1.5 }; put(tk, kv.back.x, kv.back.z); tk.yaw = a + .35;
  const near = Math.atan2(side * GW * .24 - b.z, gx - b.x);       // barreira cobre a trave de cá; o goleiro fica do outro lado
  kv.wall = T[1 - t].filter(p => !p.gk).sort((p, q) => dist(p, b) - dist(q, b)).slice(0, nw);
  kv.wall.forEach((p, i) => { const k = (i - (nw - 1) / 2) * .62, w = Math.min(9.15, D - 5); put(p, b.x + Math.cos(near) * w - Math.sin(near) * k, b.z + Math.sin(near) * w + Math.cos(near) * k); p.wl = 1; });
  for (const p of T[1 - t]) if (!kv.wall.includes(p) && !p.gk && !MG && nw) { const e = dist(p, b); if (e < 10) { p.x += Math.cos(a) * (10 - e); p.z += sgn(p.z - b.z || 1) * 4; } }
  if (MG) for (const p of P) if (!p.gk && p !== tk && !kv.wall.includes(p)) put(p, 0, p.team ? 26 : -26);       // fora da linha do chute
  // na partida: ninguém na frente da câmera nem tapando o gol, igual ao minigame
  if (!MG) { let i = 0; for (const p of P) { if (p.gk || p === tk || kv.wall.includes(p)) continue; const u = (p.x - b.x) * Math.cos(a) + (p.z - b.z) * Math.sin(a), l = (p.x - b.x) * rt[0] + (p.z - b.z) * rt[1], s = Math.abs(l) > .5 ? sgn(l) : i & 1 ? 1 : -1, w = u < 2 ? 8.5 + (i % 3) * 1.4 : 5.5 + (i % 3); if (u > -16 && u < D + 2 && Math.abs(l) < w) { let z = p.z + rt[1] * (s * w - l), x = p.x + rt[0] * (s * w - l); if (Math.abs(z) > HZ - 1) { z = p.z + rt[1] * (-s * w - l); x = p.x + rt[0] * (-s * w - l); } put(p, clamp(x, -HX + 1, HX - 1), clamp(z, -HZ + 1, HZ - 1)); } i++; } }
  if (!pen) linhaFalta();
  put(gk, gx - d * (pen ? .15 : .7), pen || !nw ? clamp(b.z * .06, -1, 1) : -side * .75); gk.yaw = Math.atan2(b.z - gk.z, b.x - gk.x);
  kv.gk = gk; b.owner = tk; b.last = tk; M.state = 'set'; M.t = 0; M.charge = -1; M.pend = null; M.buf = null; const ia = !MG && !HU && t === 1 && !kv.keep; if (!HU && !ia) M.ctrl = kv.keep ? gk : tk;      // ia = a máquina bate e a máquina defende: cada um segue no seu jogador
  if (!HU && !ia && t === 1) kv.keep = true;
  // tc = gente batendo, kc = gente no gol (na partida do site é a pessoa; no jogo solto é true). keep e me são só a visão deste aparelho
  if (HU) { kv.tc = o.tc || null; kv.kc = o.kc || null; kv.me = o.me || null; } else if (ia) { kv.tc = kv.kc = false; kv.me = null; } else { kv.tc = !kv.keep; kv.kc = kv.keep; kv.me = kv.keep ? 'gk' : 'tk'; }
  return kv;
}
const kvMode = (kv, curl) => curl ? { V: kv.pen ? 19 : 19.4 + Math.max(0, kv.D - 18) * .16, k: 1, top: .02 } : { V: kv.pen ? 25 : 25 + Math.max(0, kv.D - 20) * .12, k: .1, top: .045 };
// curva: sai por fora da barreira e volta para o gol
function kvSpin(kv, tz, k) {
  const b = ball; let bul; if (kv.wall.length) { const w = kv.wall, cx = w.reduce((s, p) => s + p.x, 0) / w.length, cz = w.reduce((s, p) => s + p.z, 0) / w.length, u = (cx - b.x) / (kv.gx - b.x); bul = sgn(b.z + (tz - b.z) * u - cz || 1); } else bul = sgn(tz - b.z || 1);
  return -bul * kv.d * .34 * k;
}
const kvZ = (kv, lat) => lat * kv.d;        // direita da tela vira z do campo
function kvSolve(kv, lat, y, curl, pw) {
  const m = kvMode(kv, curl), tz = kvZ(kv, lat); let V = m.V, ty = y; if (pw != null) { V *= lerp(.72, 1.12, pw); ty += Math.max(0, pw - .85) * 9; }
  return { ...aimShot(ball, kv.d, tz, Math.max(.12, ty), V, kvSpin(kv, tz, m.k), m.top), s: kvSpin(kv, tz, m.k), top: m.top, V, tz, ty, curl };
}
// na partida do site o direcional vem de cada pessoa; quem saiu do jogo vira máquina
function kvRead() { const kv = M.kv; if (!HU) { kv.kx = kv.ix; kv.kz = kv.iz; return; } for (const q of ['tc', 'kc']) if (kv[q] && !HU.includes(kv[q])) kv[q] = null; const a = kv.tc, b = kv.kc; kv.ix = a ? a.x || 0 : 0; kv.iz = a ? a.z || 0 : 0; kv.kx = b ? b.x || 0 : 0; kv.kz = b ? b.z || 0 : 0; }
const kvMeu = () => { const kv = M.kv; return HU ? !!M.ctx && (M.ctx === kv.tc || M.ctx === kv.kc) : !!(kv.tc || kv.kc); };      // quem está com o botão participa desta cobrança?
function kvPress(k, o) {
  const kv = M.kv; if (!kv || kv.t < .25) return;
  if (!kvMeu()) return;
  if (HU ? M.ctx === kv.kc : kv.keep) { if (k === 'K' || k === 'SL' || k === 'SP' || k === 'L') kvDive(); return; }
  if (kv.run || kv.shot) return;
  if (k !== 'K') { if (kv.open && (k === 'J' || k === 'L' || k === 'I')) { const p = M.taker; kvClose(); const a = Math.atan2(ball.z - p.z, ball.x - p.x); p.x = ball.x - Math.cos(a) * .55; p.z = ball.z - Math.sin(a) * .55; p.yaw = kv.a; act(k, p); ev('wipe', {}); } return; }
  if (o.now && CFG.assist) { kv.curl = o.curl ? 1 : 0; return kvGo(null); }
  if (kv.ck >= 0 && !o.np) { kv.curl = 1; if (CFG.assist) return kvGo(null); kv.ck = 0; kv.held = 1; return; }
  if (o.np) kv.pendC = !!o.curl; kv.ck = 0; kv.held = 1; kv.curl = o.curl ? 1 : 0;
}
function kvRelease(k) { const kv = M.kv; if (k !== 'K' || !kv || !kv.tc || HU && M.ctx !== kv.tc || CFG.assist || kv.ck < 0) return; if (M.curl) { kv.curl = 1; M.curl = 0; } const pw = kv.ck; if (pw < .16 && !kv.curl && kv.held === 1) { kv.held = 0; kv.hold = .26; return; } kvGo(clamp(pw, .05, 1)); }
function kvGo(pw) { const kv = M.kv; kv.ck = -1; kv.tg = kvSolve(kv, kv.ax + kv.sx, kv.ay + kv.sy, kv.curl, pw); kv.run = { t: 0 }; ev('runup', {}); }
function kvSet(dt) {
  kvRead(); const kv = M.kv, tk = M.taker, b = ball; kv.t += dt; b.vx = b.vy = b.vz = 0; b.y = 0;
  for (const p of P) { if (p !== tk) { go(p, 0, 0); if (kv.kc && p === kv.gk) kvKeep(p); body(p, dt); } }
  if (!kv.run) {
    go(tk, 0, 0); body(tk, dt); tk.x = kv.back.x; tk.z = kv.back.z; tk.yaw = kv.a + .35;
    if (!kv.tc) { if (kv.t > kv.wait) kvAI(); return; }
    const sp = 3.1 * dt; kv.ax = clamp(kv.ax + kv.ix * sp, -GW / 2 - .9, GW / 2 + .9); kv.ay = clamp(kv.ay - kv.iz * sp * .8, .15, KVT.hi);
    const n = (.1 + kv.D * .012) * [.7, 1, 1.35][CFG.level] * (1 + Math.max(0, kv.t - 7) * .08), q = kv.t * 2.3 + kv.ph; kv.sx = Math.sin(q) * n; kv.sy = Math.sin(q * 1.63 + 1) * n * .75;       // a mira respira: escolha a hora
    if (kv.hold > 0 && (kv.hold -= dt) <= 0) { kvGo(.16); return; }
    if (kv.ck >= 0 && !kv.hold) { kv.ck += dt / (CFG.assist ? 1 : .95); if (CFG.assist && kv.ck > WIND) kvGo(null); else if (kv.ck >= 1 && !CFG.assist) kvGo(1); }
    if (kv.t > (HU ? 12 : 20) && !kv.run) kvGo(CFG.assist ? null : .6); return;
  }
  const r = kv.run; r.t += dt; const u = clamp(r.t / KVT.run, 0, 1), e = u * u * (1.6 - .6 * u), tx = b.x - Math.cos(kv.a) * .5 - kv.rt[0] * .28, tz = b.z - Math.sin(kv.a) * .5 - kv.rt[1] * .28, ox = tk.x, oz = tk.z;
  tk.x = lerp(kv.back.x, tx, e); tk.z = lerp(kv.back.z, tz, e); tk.vx = (tk.x - ox) / dt; tk.vz = (tk.z - oz) / dt; tk.yaw = Math.atan2(tz - kv.back.z, tx - kv.back.x); tk.ph = (tk.ph + dt * 2.1) % 1;
  if (u > .8 && tk.anim !== 'kick') anim(tk, 'kick');
  if (u >= 1) kvStrike();
}
function kvStrike() {
  const kv = M.kv, g = kv.tg, tk = M.taker, gk = kv.gk; tk.vx *= .35; tk.vz *= .35; M.stats[tk.team].sh++; ball.y = .02; ball.kt = 0;
  kick(tk, g.v[0], g.v[1], g.v[2], { kind: 'shot', s: g.s, top: g.top, anim: 'kick', noOff: kv.pen }); tk.at = ANIM_T.kick * .3; tk.yaw = kv.a;
  ball.curl = !!g.curl; ball.hot = g.V > 26 ? 1 : 0; M.recv = null; kv.shot = DT; kv.run = null; kv.x0 = ball.x; kv.z0 = ball.z;
  M.shot = { p: tk, team: tk.team, t: 0, x0: ball.x, z0: ball.z, react: kv.wall.length ? rnd(...[[.42, .6], [.34, .5], [.27, .4]][CFG.level]) : .3, pen: 0, mis: gauss() * [1.15, .85, .65][CFG.level], miy: gauss() * [.6, .45, .35][CFG.level] };       // a barreira tapa a visão do goleiro
  for (const p of kv.wall) { p.kcd = 2.5; p.stun = 0; p.jt = rnd(.02, .14); }
  if (kv.pen && !kv.kc) {        // pênalti: o goleiro escolhe um canto e às vezes acerta
    const z = g.tz, ok = Math.random() < [.22, .3, .46][CFG.level], mid = Math.abs(z) < .9, dir = ok ? sgn(z - gk.z || 1) : -sgn(z - gk.z || 1);
    M.shot = null; kv.gd = { t: rnd(.1, .2), dir, stay: mid ? Math.random() < [.2, .3, .42][CFG.level] : Math.random() < .04, ok, z, y: g.ty };
  }
}
function kvPlay(dt) {
  kvRead(); const kv = M.kv, gk = kv.gk; kv.shot += dt; go(M.taker, 0, 0);
  for (const p of kv.wall) if (p.jt != null && (p.jt -= dt) <= 0) { p.jt = null; p.vy = rnd(2.6, 3.1); p.y = .01; }
  if (kv.gd && !gk.dive) { const g = kv.gd; go(gk, 0, 0); M.shot = null; gk.hold || (gk.kcd = Math.max(gk.kcd, 0)); if (!g.stay && (g.t -= dt) <= 0) { const need = g.ok ? Math.abs(g.z - gk.z) : rnd(1.8, 3), sp = clamp((need - 1.2) / .34, 1.2, 5.6); gk.dive = pulo({ t: 0, rx: clamp(need - sp * .34, .5, 1.65), dir: g.dir, ay: g.ok ? clamp(g.y + gauss() * .35, .25, 2.2) : rnd(.4, 1.6), rad: .43 }); gk.vx = 0; gk.vz = g.dir * sp; if (gk.dive.ay > 1.1) { gk.vy = 2.6; gk.y = .02; } kv.gd = null; ev('dive', { p: gk, x: gk.x, z: gk.z }); } }
  if (kv.kc) {
    if (!gk.dive && gk.stun <= 0 && !gk.hold) kvKeep(gk);
    if (!ball.owner && !ball.inNet) { if (!kv.cross) { const q = kv.tg.path[kv.tg.path.length - 1]; kv.cross = { z: q[2], y: q[1], t: kv.tg.t }; } if (kv.shot > (kv.react ?? .25)) kv.tip = kv.cross; } else kv.tip = null;
    if (gk.dive) diveSave(gk);
  }
}
function kvKeep(p) { const kv = M.kv, w = kv.kx * kv.d * -1; go(p, 0, Math.abs(kv.kx) > .2 ? w : 0, false, Math.abs(kv.kx) * .72); p.face = kv.d > 0 ? Math.PI : 0; if (Math.abs(p.z) > GW / 2 && sgn(p.z) === sgn(p.wz)) p.wz = 0; }
// meu pulo: o direcional dá o lado, o botão dá a hora
function kvDive() {
  const kv = M.kv, p = kv.gk; if (p.dive || p.stun > 0 || p.hold > 0 || !kv.run && !kv.shot) return;
  const c = kv.shot ? { z: kv.tg.tz, y: kv.tg.ty } : null, dir = Math.abs(kv.kx) > .2 ? sgn(-kv.kx * kv.d) : c ? sgn(c.z - p.z || 1) : 1, left = c ? Math.max(.1, kv.tg.t - kv.shot) : .6, need = c && sgn(c.z - p.z || 1) === dir ? Math.abs(c.z - p.z) : 2.2;
  const sp = clamp((need - 1.15) / left, .8, [5.2, 4.7, 4.3][CFG.level]), hi = kv.kz < -.35 ? 1.9 : kv.kz > .35 ? .4 : null; p.dive = pulo({ t: 0, rx: clamp(need - sp * Math.min(left, .5), .6, 1.75), dir, ay: hi != null && c ? lerp(hi, c.y, .6) : c ? clamp(lerp(1, c.y, .75), .3, 2.2) : hi ?? 1, rad: [.6, .48, .4][CFG.level] });
  p.vx = 0; p.vz = dir * sp; if (p.dive.ay > 1.1) { p.vy = 2.8; p.y = .02; } p.yaw = kv.d > 0 ? Math.PI : 0; ev('dive', { p, x: p.x, z: p.z });
}
function kvAI() { const kv = M.kv, l = CFG.level, c = Math.random() < .4 ? 1 : 0, side = Math.random() < .5 ? -1 : 1, m = [.7, .88, .97][l], z = side * (kv.pen ? rnd([1.1, 1.4, 1.5][l], GW / 2 * [.8, .93, .98][l] + .3) : rnd(.9, GW / 2 * m + .5)), y = kv.pen ? rnd(.25, [1.3, 1.7, 2][l]) : rnd(.25, [1.5, 1.8, 2.1][l]); kv.curl = c; const tz = clamp(z, -GW / 2 + .35, GW / 2 - .35), V = (kv.v || (kv.pen ? 20 : 21)) * [.86, 1, 1.1][l] * (c ? .88 : 1), s = kvSpin(kv, tz, c ? 1 : .1); kv.tg = { ...aimShot(ball, kv.d, tz, y, V, s, .03), s, top: .03, V, tz, ty: y, curl: c }; kv.run = { t: 0 }; }
// a barreira bloqueia de verdade: corpo até a cabeça, mais o pulo
function kvWall() { const b = ball, kv = M.kv; if (b.owner || b.inNet || !kv.shot || kv.hit) return; for (const p of kv.wall) { const dx = b.x - p.x, dz = b.z - p.z; if (Math.abs(dx) < .3 && Math.abs(dz) < .36 && b.y < p.y + 1.88 && b.y > p.y - .1) { kv.hit = 1; const s = hyp(b.vx, b.vz) * .28; b.vx = -kv.d * s * rnd(.5, 1); b.vz = rnd(-1, 1) * s; b.vy = rnd(1, 3.5); b.s = b.top = 0; b.kind = ''; b.last = p; M.shot = null; predict(); ev('block', { x: b.x, y: b.y, z: b.z, wall: 1 }); for (const q of kv.wall) q.kcd = .4; return; } } }
function kvClose() { M.kv = null; for (const p of P) p.wl = 0; }

// ---------- MINIGAMES ----------
const mgPlay = () => MG && MG.phase === 'play';
// monta um elenco pequeno: a = jogadores meus, b = rivais (os goleiros vêm sempre)
function cast(a, b) {
  const pick = (t, n, f) => { const g = T[t][0], r = MG.all[t].filter(p => !p.gk).sort(f).slice(0, n); return [g, ...r]; };
  T = [pick(0, a, (p, q) => q.fin - p.fin), pick(1, b, (p, q) => MG.id === 'defesa' ? q.fin - p.fin : q.def - p.def)]; P = [...T[0], ...T[1]]; for (const p of P) { rest(p); p.stam = 1; p.home = null; p.done = 0; p.wl = 0; p.sx = p.sz = null; }
  put(T[0][0], -HX * .97, 0); put(T[1][0], HX * .97, 0); M.kv = null; M.state = 'play'; M.recv = null; M.buf = null; M.pend = null; M.charge = -1; M.shot = null; M.want = null; M.swT = 0; M.off = []; stopBall(0, 0); ball.curl = false; ball.hot = 0;
}
function give(p) { ball.owner = p; ball.last = p; ball.x = p.x + Math.cos(p.yaw) * .6; ball.z = p.z + Math.sin(p.yaw) * .6; ball.y = 0; ball.vx = p.vx; ball.vz = p.vz; ball.kind = ''; ball.inNet = 0; M.ownT = M.clockT || 0; if (p.team === 0) M.ctrl = p; }
const face = (p, x, z) => { p.yaw = Math.atan2(z - p.z, x - p.x); };
const alive = p => !(p.down || p.stun > 0);
function mgSet(x, z) { stopBall(x, z); M.set = { type: 'fk', team: M.taker.team, x, z }; }

const MINI = {
  falta: {
    n: 'FALTA', sub: 'Passe a barreira', rounds: 5, semFaixa: 1, stars: [150, 320, 500], pose: ['kick', 3, 6], desc: 'Cinco faltas, cada uma mais difícil. A mira balança: espere a hora certa de bater.',
    how: { kb: ['WASD mira', 'Clique: chute forte', '2x clique colocado, com curva'], touch: ['Analógico mira', 'CHUTE: forte', 'CHUTE para baixo: com curva'], pad: ['Analógico mira', 'Quadrado: forte', 'R1 + Quadrado: com curva'] },
    round(i) { const R = [[19, 0, 3], [20, 7, 3], [22, -9, 4], [25, 5, 4], [28, -4, 5]][i]; cast(1, R[2]); M.taker = T[0][1]; const z = R[1] + rnd(-1.5, 1.5); mgSet(HX - Math.sqrt(R[0] ** 2 - z * z), z); kvOpen({ wall: R[2] }); MG.D = R[0]; return R[0] + ' METROS'; },
    on(e, o) { kickRes(e, o, () => 80 + (MG.D - 18) * 6); }, step: kickTime,
  },
  penaltis: {
    n: 'PENALTIS', sub: 'Disputa: bata e defenda', rounds: 99, stars: [1, 200, 400], pose: ['kick', 2, 6], desc: 'Disputa de verdade: você bate, depois vira goleiro e defende. Cinco para cada lado e morte súbita.',
    how: { kb: ['WASD mira', 'Clique forte · 2x clique colocado', 'No gol: A/D escolhe o lado e clique pula'], touch: ['Analógico mira', 'CHUTE · para baixo: colocado', 'No gol: analógico e PULAR'], pad: ['Analógico mira', 'Quadrado · R1 + Quadrado colocado', 'No gol: analógico e Quadrado'] },
    round(i) { const me = i % 2 === 0; MG.me = me; cast(1, 1); M.taker = T[me ? 0 : 1][1]; mgSet((HX - 11) * (me ? 1 : -1), 0); kvOpen({ pen: 1, keep: !me, react: .12 }); return me ? 'SUA VEZ DE BATER' : 'DEFENDA!'; },
    on(e, o) { if (MG.me) kickRes(e, o, () => 60); else keepRes(e, o, 80); }, step: kickTime,
    end() { const s = [0, 1].map(t => MG.pen[t].reduce((a, b) => a + b, 0)), n = MG.pen.map(a => a.length); if (n[0] <= 5 && n[1] <= 5) { const l = [5 - n[0], 5 - n[1]]; return s[0] > s[1] + l[1] || s[1] > s[0] + l[0] || n[0] === 5 && n[1] === 5 && s[0] !== s[1]; } return n[0] === n[1] && s[0] !== s[1]; },
  },
  goleiro: {
    n: 'GOLEIRO', sub: 'Feche o gol', rounds: 7, stars: [300, 500, 660], pose: ['dive', 2, 2], desc: 'Agora você é o goleiro. O alvo mostra onde a bola vai: ajeite o corpo e pule na hora.',
    how: { kb: ['A/D anda na linha', 'A ou D + clique pula para o lado', 'W/S junto: alto ou rasteiro'], touch: ['Analógico anda na linha', 'Analógico + PULAR'], pad: ['Analógico anda na linha', 'Analógico + Quadrado pula'] },
    round(i) { cast(1, 1); M.taker = T[1][1]; const D = [22, 20, 19, 18, 17, 16, 15][i], z = rnd(-1, 1) * D * .5; mgSet(-HX + Math.sqrt(D * D - z * z), z); kvOpen({ keep: 1, react: .22, v: 22 + i * 1.2 }); M.kv.wait = rnd(.7, 1.6); return 'CHUTE ' + (i + 1) + ' DE 7'; },
    on(e, o) { keepRes(e, o, 100); }, step: kickTime,
  },
  finalizacao: {
    n: 'FINALIZACAO', sub: 'Faça o gol', rounds: 6, stars: [200, 350, 520], pose: ['kick', 1, 4], desc: 'Seis chances diferentes: cara a cara, de fora da área, de primeira e com zagueiro na cola.',
    how: { kb: ['WASD move · Shift corre', 'Clique chuta · 2x clique colocado', 'Espaço penteada · 2x lambreta'], touch: ['Analógico · CORRER', 'CHUTE · para baixo: colocado', 'CORRER para o lado: penteada'], pad: ['Analógico · R2 corre', 'Quadrado · R1 + Quadrado colocado', 'R3 pedalada · L1 lambreta'] },
    round(i) {
      const s = Math.random() < .5 ? -1 : 1, C = [['CARA A CARA', 27, 4, 0], ['ZAGUEIRO NA COLA', 30, 9, 1], ['DE FORA DA AREA', 27, 1, 1], ['DE PRIMEIRA', 13, 2, 1], ['SEM ANGULO', 17, 14, 1], ['DOIS NA MARCACAO', 29, 3, 2]][i];
      cast(i === 3 ? 2 : 1, C[3]); const me = T[0][1]; put(me, HX - C[1], C[2] * s, { x: HX, z: 0 }); M.ctrl = me; MG.lim = i === 3 ? 7 : 6.5; MG.golaco = 0;
      const df = T[1].slice(1); if (i === 1) put(df[0], me.x - 2.6, me.z - 1.6 * s); if (i === 2) put(df[0], me.x + 6, me.z * .5); if (i === 3) put(df[0], HX - 8, -1.5 * s); if (i === 4) put(df[0], HX - 9, 5 * s); if (i === 5) { put(df[0], me.x + 7, 2.2); put(df[1], me.x + 8, -2.8); }
      if (i === 3) { const q = T[0][2]; put(q, HX - 12, 24 * s, me); give(q); M.ctrl = me; MG.feed = 1; } else { me.vx = 4.5 * Math.cos(me.yaw); me.vz = 4.5 * Math.sin(me.yaw); give(me); } return C[0];
    },
    ai(p, dt) { if (p.team === 0) { go(p, 0, 0); return 1; } if (MG.i === 3 && !ball.owner && !MG.sh && !p.gk) { goTo(p, p.sx ?? (p.sx = p.x), p.sz ?? (p.sz = p.z), false, .3); return 1; } return 0; },
    step() { if (MG.feed && MG.t > .8) { MG.feed = 0; const q = T[0][2], me = T[0][1]; doPass(q, me.x - q.x, me.z - q.z); M.ctrl = me; M.recv = me; } if (MG.t > MG.lim && !M.shot) mgEnd(0, 'TEMPO!'); },
    shot: (s, l) => keeperEye(s, l, [.28, .22, .14], [1.9, 1.6, 1.25]),
    on(e, o) { if (e === 'kick' && o.kind === 'shot' && o.p.team === 0) { const D = hyp(HX - ball.x, ball.z); MG.golaco = D > 17 ? 1 : 0; MG.sh = M.clockT; } sideRes(e, o, () => 80 + (MG.golaco ? 40 : 0) + (ball.curl ? 20 : 0)); },
  },
  dribles: {
    n: 'DRIBLES', sub: 'Passe por todo mundo', lives: 3, time: 75, stars: [250, 600, 900], pose: ['lambreta', 1, 2], desc: 'Seis marcadores em fila dentro do corredor. Drible vale mais que correr. Você tem três bolas.',
    how: { kb: ['WASD move · Shift corre', 'Espaço: penteada para o lado', '2x Espaço: lambreta'], touch: ['Analógico · CORRER', 'CORRER para o lado: penteada', '2x CORRER: lambreta'], pad: ['Analógico · R2 corre', 'R3 pedalada · L1 lambreta'] },
    W: 8, xs: [-30, -18, -6, 6, 18, 30],
    init() { cast(1, 6); MG.at = 0; MG.dr = -9; T[1].slice(1).forEach(p => { p.def += [.05, .15, .3][CFG.level]; p.spd += [0, .02, .05][CFG.level]; }); T[1].slice(1).forEach((p, i) => { p.home = { x: this.xs[i], z: (i % 2 ? 1 : -1) * 1.5 }; }); this.round(); return 'PASSE PELOS 6'; },
    round() { const me = T[0][1]; for (const p of P) if (!p.gk) rest(p); T[1].slice(1).forEach(p => put(p, p.home.x, p.home.z)); put(me, this.xs[MG.at] - 11, 0, { x: HX, z: 0 }); stopBall(me.x, 0); give(me); M.buf = M.recv = M.shot = M.want = null; MG.hold = .5; },
    ai(p, dt) { if (p.team === 0) return 0; const me = T[0][1], i = T[1].indexOf(p) - 1; if (i === MG.at && !p.done && me.x > p.home.x - 8.5) { if (ball.owner !== me && dist(p, ball) > 7) return goTo(p, p.home.x, p.home.z), 1; p.eng = LV(p).wait + .4; return 0; } goTo(p, p.home.x, p.home.z, false, .4); if (dist(p, p.home) < 1) p.face = Math.atan2(me.z - p.z, me.x - p.x); return 1; },
    step() {
      const me = T[0][1], p = T[1][MG.at + 1]; if (Math.abs(me.z) > this.W + .3 || Math.abs(ball.z) > this.W + 1.5) return this.lose('SAIU DO CORREDOR');
      if (p && me.x > Math.max(p.x + .9, p.home.x - 4) && (ball.owner === me || M.recv === me)) { p.done = 1; MG.at++; const sk = M.clockT - MG.dr < 1.8, v = 100 + (sk ? 50 : 0); mgPts(v, sk ? 'DRIBLE +' + v : '+' + v); if (MG.at >= 6) { MG.lap = 1; say('CORRA!', 'ate a linha', .9); } }
      if (MG.lap && me.x > 41) { const b = Math.round(MG.left) * 5; mgPts(b, 0); mgOver('PERCURSO COMPLETO!', 'bonus de tempo +' + b); }
    },
    lose(t) { if (--MG.lives <= 0) return mgOver('ACABARAM AS BOLAS', 'passou por ' + MG.at + ' de 6'); say(t, 'restam ' + MG.lives, 1); ev('wipe', {}); MG.at = Math.min(MG.at, 5); MG.lap = 0; T[1].slice(1).forEach((p, i) => p.done = i < MG.at ? 1 : 0); this.round(); },
    on(e, o) { if (e === 'skill') MG.dr = M.clockT; if (e === 'steal' && o.p.team === 1 || e === 'control' && o.p.team === 1) this.lose('PERDEU A BOLA'); if (e === 'out' || e === 'goal' || e === 'save') this.lose('BOLA FORA'); if (e === 'foul') say('FALTA!', '', .8); },
  },
  passes: {
    n: 'PASSES', sub: 'Roda de bobinho', lives: 3, time: 60, stars: [700, 1300, 2000], pose: ['pass', 1, 2], desc: 'Toque no companheiro marcado de amarelo sem deixar os bobinhos pegarem. Sequência multiplica os pontos.',
    how: { kb: ['WASD aponta para o companheiro', 'Botão direito: passe'], touch: ['Analógico aponta', 'PASSE'], pad: ['Analógico aponta', 'X passe'] },
    R: 13,
    init() { cast(6, [2, 2, 3][CFG.level]); MG.combo = 0; T[0].slice(1).forEach((p, i) => { const a = i * TAU / 6 + .3; p.home = { x: Math.cos(a) * this.R, z: Math.sin(a) * this.R * .92, a }; }); this.round(); return 'TOQUE E CONTE'; },
    round() { T[0].slice(1).forEach(p => put(p, p.home.x, p.home.z, { x: 0, z: 0 })); T[1].slice(1).forEach((p, i) => put(p, i * 1.6 - 1.6, i * 2 - 2)); stopBall(0, 0); M.recv = M.shot = M.buf = null; give(T[0][1]); this.next(); MG.hold = .5; },
    next() { const o = ball.owner || M.ctrl, L = T[0].slice(1).filter(p => p !== o && dist(p, o) > 8); MG.tgt = L[Math.random() * L.length | 0]; MG.from = o; },
    ai(p, dt) {
      if (p.team === 0) { if (M.recv === p) return 0; const t = MG.t * .12; goTo(p, Math.cos(p.home.a + t) * this.R, Math.sin(p.home.a + t) * this.R * .92, false, .6); p.face = Math.atan2(ball.z - p.z, ball.x - p.x); return 1; }
      const o = ball.owner, L = T[1].slice(1).sort((a, b) => dist(a, ball) - dist(b, ball)), k = [.55, .68, .78][CFG.level];
      if (!o) { const q = reach(p, ball.path); if (q && p === L[0]) { goTo(p, q.x, q.z, true, .1); return 1; } goTo(p, ball.x * .5, ball.z * .5, false, .5); return 1; }
      if (p === L[0]) go(p, ball.x - p.x, ball.z - p.z, false, dist(p, ball) < 1 ? .3 : k); else { const q = MG.tgt || T[0][1], f = L.indexOf(p) === 1 ? .45 : .3; goTo(p, lerp(o.x, q.x, f) + Math.sin(MG.t * 1.3) * 2.6, lerp(o.z, q.z, f) + Math.cos(MG.t * 1.1) * 2.6, false, .4); } return 1;
    },
    step() { if (ball.owner && ball.owner.team === 0 && hyp(ball.x, ball.z) > this.R + 6) this.lose('SAIU DA RODA'); },
    lose(t) { MG.combo = 0; if (--MG.lives <= 0) return mgOver('OS BOBINHOS VENCERAM', MG.n + ' passes certos'); say(t, 'restam ' + MG.lives, 1); ev('wipe', {}); this.round(); },
    on(e, o) {
      if (e === 'control' && o.p.team === 0 && !o.p.gk && o.p !== MG.from) { const hit = o.p === MG.tgt; if (hit) { MG.combo++; MG.n++; const x = 1 + Math.min(4, MG.combo / 3 | 0); mgPts(50 * x, x > 1 ? '+' + 50 * x + ' X' + x : '+50'); } else { MG.combo = 0; mgPts(10, '+10'); } this.next(); }
      if ((e === 'steal' || e === 'control') && o.p.team === 1 || e === 'block') this.lose('PEGARAM A BOLA'); if (e === 'out') this.lose('BOLA FORA');
    },
  },
  lancamento: {
    n: 'LANCAMENTO', sub: 'Nas costas da zaga', rounds: 6, stars: [250, 500, 800], pose: ['pass', 7, 4], desc: 'Ache o atacante nas costas da zaga: uma vez com enfiada, outra com lançamento. Depois, finalize.',
    how: { kb: ['WASD aponta o lado', 'E bola enfiada · Q lançamento', 'Clique finaliza'], touch: ['Analógico aponta', 'ENFIADA · para cima: lançamento', 'CHUTE finaliza'], pad: ['Analógico aponta', 'Triângulo enfiada · Bola lançamento', 'Quadrado finaliza'] },
    round(i) {
      const lob = i % 2; cast(3, 3); const me = T[0][1], x0 = lob ? 2 : 14, s = Math.random() < .5 ? -1 : 1; MG.k = lob ? 'lob' : 'thru'; MG.got = 0; MG.gave = 0; MG.s = s;
      put(me, x0, lob ? -s * 12 : rnd(-4, 4), { x: HX, z: 0 }); const ln = MG.ln = x0 + (lob ? 22 : 13); put(T[0][2], ln - 2, s * (lob ? 17 : 8)); put(T[0][3], ln - 2, -s * (lob ? 4 : 9));
      T[1].slice(1).forEach((p, j) => put(p, ln + .5, [s * (lob ? 11 : 5), -s * 6, 0][j])); give(me); return lob ? 'LANCAMENTO' : 'BOLA ENFIADA';
    },
    ai(p, dt) {
      if (p.team === 0) { if (p.run || M.recv === p || MG.got) return 0; const j = T[0].indexOf(p); if (j === 1) { go(p, .4, 0); return 1; } goTo(p, MG.ln - 1.4 + Math.sin(MG.t * 2 + j * 2) * 1.6, p.z + (j === 2 ? MG.s : -MG.s) * .1, false, .3); p.face = 0; return 1; }
      if (MG.gave) return 0; const j = T[1].indexOf(p), me = T[0][1]; if (j === 3 && MG.t > 1) { goTo(p, me.x + 1.2, me.z, MG.t > 3.5, .3); return 1; } const q = T[0][j + 1] || me; goTo(p, MG.ln + .6, lerp(q.z, 0, .22), false, .5); p.face = Math.PI; return 1;
    },
    step() { if (!MG.gave && MG.t > 6.5) return mgEnd(0, 'DEMOROU!'); if (MG.got && M.clockT - MG.got > 6 && !M.shot) mgEnd(1, 'BOA!', MG.rp, 'faltou o gol'); if (MG.gave && !MG.got && M.clockT - MG.gave > 4.5) mgEnd(0, 'PASSOU DO PONTO'); },
    on(e, o) {
      if (e === 'kick' && o.p === T[0][1] && !MG.gave) { MG.gave = M.clockT; MG.kd = o.kind; }
      if (e === 'control' && o.p.team === 0 && o.p !== T[0][1] && !MG.got) { if (MG.kd !== MG.k) return mgEnd(0, MG.k === 'lob' ? 'ERA LANCAMENTO' : 'ERA ENFIADA'); MG.got = M.clockT; MG.rp = 80; mgPts(80, '+80 FINALIZE!'); return; }
      if (e === 'goal') return mgEnd(1, 'GOOOL!', 80); if (MG.got) { if (e === 'save' || e === 'out' || (e === 'steal' || e === 'control') && o.p.team === 1) mgEnd(1, e === 'save' ? 'DEFENDEU!' : 'QUASE!', 0, 'passe +80'); } else if (e === 'save' || e === 'out' || (e === 'steal' || e === 'control' || e === 'head') && o.p.team === 1) mgEnd(0, 'CORTARAM!');
    },
  },
  cabeceio: {
    n: 'PELO ALTO', sub: 'Cabeçada e voleio', rounds: 6, stars: [160, 300, 480], pose: ['volley', 1, 4], desc: 'A bola vem cruzada. Aperte chute uma vez para cabecear ou duas para o voleio, que vale mais.',
    how: { kb: ['WASD ajusta o corpo e o canto', 'Clique 1x antes de chegar: cabeçada', 'Clique 2x: voleio'], touch: ['Analógico ajusta', 'CHUTE 1x: cabeçada', 'CHUTE 2x: voleio'], pad: ['Analógico ajusta', 'Quadrado 1x: cabeçada', 'Quadrado 2x: voleio'] },
    round(i) { const s = i % 2 ? -1 : 1; cast(2, CFG.level ? 2 : 1); const me = T[0][1], q = T[0][2]; MG.s = s; put(q, HX - rnd(6, 12), s * 27, { x: HX - 9, z: 0 }); put(me, HX - rnd(13, 16), -s * rnd(1, 4), { x: HX, z: 0 }); put(T[1][1], HX - 6, s * 2); if (T[1][2]) put(T[1][2], HX - 8, -s * 6); give(q); M.ctrl = me; MG.feed = 1; MG.vl = 0; return s > 0 ? 'CRUZAMENTO DE BAIXO' : 'CRUZAMENTO DE CIMA'; },
    ai(p, dt) { if (p.team === 0) { go(p, 0, 0); return 1; } if (ball.owner || !ball.owner && ball.y > .8) { const me = T[0][1], j = T[1].indexOf(p); goTo(p, j === 1 ? Math.max(HX - 5, me.x + 2) : HX - 7, j === 1 ? me.z * .5 + MG.s * 1.5 : -MG.s * 7, false, .5); p.face = Math.atan2(ball.z - p.z, ball.x - p.x); return 1; } return 0; },
    step() {
      if (MG.feed && MG.t > 1) { MG.feed = 0; const q = T[0][2], me = T[0][1], tx = HX - rnd(8.5, 11), tz = -MG.s * rnd(0, 2.5), L = hyp(tx - ball.x, tz - ball.z), a = Math.atan2(tz - ball.z, tx - ball.x), r = lobSpeed(L, .62); kick(q, Math.cos(a) * r.v * Math.cos(.62), r.v * Math.sin(.62), Math.sin(a) * r.v * Math.cos(.62), { kind: 'lob', noOff: 1, tx, tz, q: me }); M.recv = me; M.ctrl = me; MG.air = M.clockT; }
      if (MG.t > 7 && !M.shot) mgEnd(0, 'PASSOU!');
    },
    on(e, o) { if (e === 'volley') MG.vl = 1; if (e === 'head' && o.p.team === 0) MG.hd = 1; if (e === 'block' || e === 'control' && o.p.team === 1 || e === 'head' && o.p.team === 1) return mgEnd(0, 'A ZAGA TIROU'); sideRes(e, o, () => MG.vl ? 130 : 90); if (e === 'control' && o.p === M.ctrl && mgPlay()) pops2('FINALIZE!', o.p); },
  },
  defesa: {
    n: 'DEFESA', sub: 'Roube a bola', rounds: 6, stars: [200, 380, 540], pose: ['slide', 1, 1], desc: 'O atacante vem para cima. Marque, espere a hora e dê o bote. Falta não vale.',
    how: { kb: ['Botão direito segure: marcar', 'Clique: bote · Shift + clique carrinho'], touch: ['MARCAR: segure', 'CARRINHO'], pad: ['L2 marca', 'R2 + Quadrado carrinho'] },
    round(i) { const two = i > 3; cast(1, two ? 2 : 1); const z = rnd(-9, 9), a = T[1][1], me = T[0][1]; put(a, -HX + 44, z, { x: -HX, z: 0 }); a.vx = -4; give(a); if (two) put(T[1][2], -HX + 42, z > 0 ? z - 13 : z + 13, { x: -HX, z: 0 }); put(me, -HX + 30, z * .6, a); M.ctrl = me; return two ? 'DOIS CONTRA UM' : 'UM CONTRA UM'; },
    step() { if (ball.owner && ball.owner.team === 1) MG.lo = M.clockT; if (MG.t > 15) mgEnd(1, 'SEGUROU!', 60); },
    on(e, o) {
      if (e === 'goal') mgEnd(0, 'TOMOU O GOL'); else if (e === 'foul' && o.p.team === 0) mgEnd(0, 'FALTA!'); else if (e === 'steal' && o.p.team === 0) mgEnd(1, 'DESARME!', 100); else if (e === 'control' && o.p.team === 0 && !o.p.gk) mgEnd(1, 'BOLA SUA!', 100); else if (e === 'save') mgEnd(1, 'O GOLEIRO SALVOU', 40); else if (e === 'block') mgEnd(1, 'BLOQUEOU!', 90); else if (e === 'out') mgEnd(1, 'PRA FORA!', 60);
    },
  },
};
const MINIS = Object.keys(MINI);
// o goleiro rival dos minigames de lado: demora mais para reagir e lê pior o canto quanto mais fácil o nível
function keeperEye(s, l, rd, sd) { s.react += rd[l]; s.mis = gauss() * sd[l]; s.miy = gauss() * sd[l] * .5; }
let pops2 = () => { };                          // o desenho troca por texto na tela
function kickRes(e, o, pts) { if (e === 'goal') { const c = Math.abs(o.z) > GW / 2 - .85 && o.y > GH - .75; mgEnd(1, c ? 'NO ANGULO!' : 'GOOOL!', pts() + (c ? 50 : 0), ball.curl ? 'colocado' : ''); } else if (e === 'save') mgEnd(0, o.big ? 'ESPALMOU!' : 'DEFENDEU!'); else if (e === 'block') mgEnd(0, 'NA BARREIRA!'); else if (e === 'post') mgEnd(0, 'NA TRAVE!'); else if (e === 'out') mgEnd(0, 'PRA FORA!'); }
function keepRes(e, o, pts) { if (e === 'goal') mgEnd(0, 'GOL DELES'); else if (e === 'save') mgEnd(1, 'DEFENDEU!', pts + (o.big ? 0 : 20), o.big ? '' : 'agarrou firme'); else if (e === 'post') mgEnd(1, 'NA TRAVE!', pts / 2); else if (e === 'out') mgEnd(1, 'PRA FORA!', pts / 2); }
function sideRes(e, o, pts) { if (e === 'goal') mgEnd(1, 'GOOOL!', pts(), MG.vl ? 'de voleio' : MG.golaco ? 'de longe' : ball.curl ? 'colocado' : ''); else if (e === 'save') mgEnd(0, 'DEFENDEU!'); else if (e === 'out') mgEnd(0, 'PRA FORA!'); else if (e === 'post') mgEnd(0, 'NA TRAVE!'); else if ((e === 'steal' || e === 'control') && o.p.team === 1) mgEnd(0, 'PERDEU A BOLA'); else if (e === 'block' && MG.sh) mgEnd(0, 'BLOQUEADO!'); }
function kickTime() { const kv = M.kv; if (kv && kv.shot > 2.6) mgEnd(kv.keep ? 1 : 0, kv.keep ? 'SALVOU!' : 'PERDEU', kv.keep ? 50 : 0); }

function mgStart(id) {
  MG = null; CFG.size = 11; CFG.watch = 0; setup(); const D = MINI[id]; MG = { id, def: D, i: -1, res: [], pen: [[], []], pts: 0, n: 0, t: 0, phase: 'ready', all: T.map(t => t.slice()), lives: D.lives || 0, left: D.time || 0 }; mgNext();
}
function mgNext() { const D = MG.def; MG.i++; MG.t = 0; MG.hold = 0; MG.sh = 0; MG.vl = MG.hd = MG.golaco = 0; MG.phase = 'play'; const txt = D.init ? D.init() : D.round(MG.i); M.t = 0; MG.label = txt; ev('mground', { txt }); }
function mgPts(v, s) { MG.pts += v; if (s) ev('mgpts', { s, x: M.ctrl.x, z: M.ctrl.z }); }
function mgEnd(ok, txt, pts = 0, sub = '') { if (!mgPlay()) return; MG.phase = 'done'; MG.t = 0; MG.pts += Math.round(pts); MG.res.push(ok ? 1 : 0); if (MG.id === 'penaltis') MG.pen[MG.me ? 0 : 1].push(MG.me ? ok : ok ? 0 : 1); ev('mgend', { ok, txt, pts: Math.round(pts), sub }); }
function mgOver(txt, sub) { if (!mgPlay()) return; MG.phase = 'over'; MG.t = 0; MG.why = txt; ev('mgend', { ok: MG.def.lives ? MG.lives > 0 : 1, txt, pts: 0, sub }); }
function mgOn(e, o) { if (mgPlay() && e.slice(0, 2) !== 'mg') MG.def.on && MG.def.on(e, o); }
const mgAI = (p, dt) => !!(MG.def.ai && MG.def.ai(p, dt));
function mgStep(dt) { if (!mgPlay()) return; MG.t += dt; if (M.shot && !M.shot.ad && M.shot.team === 0 && MG.def.shot) { M.shot.ad = 1; MG.def.shot(M.shot, CFG.level); } if (MG.def.time && (MG.left -= dt) <= 0) { MG.left = 0; return mgOver('TEMPO!', MG.id === 'passes' ? MG.n + ' passes certos' : 'passou por ' + MG.at + ' de 6'); } MG.def.step && MG.def.step(dt); }
// anda mesmo com a jogada encerrada; devolve 1 quando o minigame acabou
function mgTick(dt) {
  if (MG.hold > 0) MG.hold -= dt; if (MG.phase === 'play') return 0; MG.t += dt; if (MG.phase === 'over') return MG.t > 1.9 ? 1 : 0;
  if (MG.t > 1.55) { const D = MG.def; if (D.end ? D.end() : MG.i + 1 >= D.rounds) { MG.phase = 'over'; MG.t = 1.5; return 0; } ev('wipe', {}); mgNext(); } return 0;
}
function mgStars() { const s = MG.def.stars, n = s.filter(v => MG.pts >= v).length; if (MG.id === 'penaltis') { const [a, b] = MG.pen.map(q => q.reduce((x, y) => x + y, 0)); return a > b ? Math.max(1, Math.min(3, a - b)) : 0; } return n; }
