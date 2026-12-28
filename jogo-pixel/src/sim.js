'use strict';
// ===== MOTOR (sem desenho): física da bola, corpo dos jogadores, dribles, passes, IA, regras =====
// x = comprimento, z = largura (+ = perto da câmera), y = altura. Metros e segundos.
const TAU = Math.PI * 2, DT = 1 / 60;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const hyp = Math.hypot, rnd = (a, b) => a + Math.random() * (b - a), sgn = v => v < 0 ? -1 : 1;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / .9;
const dist = (a, b) => hyp(a.x - b.x, a.z - b.z);
const angD = (a, b) => { const d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); };
const GRAV = 9.8, AIR = .011; let ROLL_A = 1.1, ROLL_B = .34;   // na areia a bola rola menos (ver club.js)

const CFG = { assist: 1, size: 11, level: 1, mins: 4, watch: 0, kit: [0, 1] };
let HX = 52.5, HZ = 34, GW = 7.32, GH = 2.44, BOX = 16.5, BOXW = 20.2;
const FORMS = {
  11: [['GOL', -.95, 0], ['LD', -.62, .7], ['ZAG', -.72, .24], ['ZAG', -.72, -.24], ['LE', -.62, -.7], ['VOL', -.34, 0], ['MEI', -.08, .36], ['MEI', -.08, -.36], ['PD', .36, .7], ['ATA', .46, 0], ['PE', .36, -.7]],
  7: [['GOL', -.94, 0], ['ZAG', -.62, .34], ['ZAG', -.62, -.34], ['ALA', -.08, .68], ['MEI', -.2, 0], ['ALA', -.08, -.68], ['ATA', .42, 0]],
};
const NUMS = { 11: [1, 2, 3, 4, 6, 5, 8, 10, 7, 9, 11], 7: [1, 3, 4, 7, 8, 11, 9] };
const NAMES = ['RAEL', 'DUDU', 'CAIO', 'NANDO', 'BIEL', 'TECO', 'MURILO', 'PIPO', 'VITINHO', 'JUCA', 'LELE', 'KAUE', 'TADEU', 'IAGO', 'FABINHO', 'ZECA', 'OTAVIO', 'BRENO', 'GUI', 'SAMU', 'NETO', 'DAVI'];
const LEVELS = [
  { spd: .9, react: .34, err: 1.6, steal: .7, skill: .25, gk: .84, gap: 3, wait: 1.9, rest: 1.3 },
  { spd: .97, react: .24, err: 1, steal: 1, skill: .5, gk: 1, gap: 2.5, wait: 1.25, rest: .9 },
  { spd: 1.02, react: .17, err: .7, steal: 1.2, skill: .8, gk: 1.1, gap: 2, wait: .7, rest: .5 },
];
let P = [], T = [[], []], ball = null, M = null;
// modo carreira do The Club: vários humanos ao mesmo tempo, cada um preso ao próprio jogador (HU = lista; null = jogo solto)
let HU = null, OB = null, ONL = null, TLV = [null, null];
const HK = ['charge', 'ck', 'curl', 'pend', 'buf', 'want', 'wantSl', 'lastSP', 'swT', 'quer', 'ultP'];
const newHuman = p => ({ p, x: 0, z: 0, sprint: false, held: {}, s: { charge: -1, curl: 0, pend: null, buf: null, want: null, wantSl: null } });
// roda uma função como se aquele humano fosse o dono dos controles
function asHuman(h, fn) {
  if (M.ctx === h) return fn(); const c = M.ctrl, x = M.ctx, i = [IN.x, IN.z, IN.sprint, IN.held], o = HK.map(k => M[k]);
  M.ctx = h; M.ctrl = h.p; for (const k of HK) M[k] = h.s[k]; IN.x = h.x; IN.z = h.z; IN.sprint = h.sprint; IN.held = h.held;
  try { return fn(); } finally { for (const k of HK) h.s[k] = M[k]; h.held = IN.held; HK.forEach((k, j) => M[k] = o[j]);[IN.x, IN.z, IN.sprint, IN.held] = i; M.ctx = x; M.ctrl = c; }
}
const hTeam = () => HU && M.ctrl ? M.ctrl.team : 0, ctl = q => { if (!HU) M.ctrl = q; };
const clearH = () => { if (HU) for (const h of HU) Object.assign(h.s, { charge: -1, pend: null, buf: null, want: null, wantSl: null }); };
let MG = null;                                 // minigame em andamento (mini.js); null = partida normal
const IN = { x: 0, z: 0, sprint: false, held: {} };
let EV = [];                                   // eventos para o desenho e o som
const ev = (type, o) => { if (EV.length < 400) EV.push({ type, ...o }); if (MG) mgOn(type, o); if (OB) OB(type, o); };
const dirOf = t => (t === 0 ? 1 : -1) * (M.half === 1 ? 1 : -1);
// ---------- ACRÉSCIMOS ----------
// cada tempo guarda quanto o jogo ficou parado (bola fora, faltas, gols, trocas); no fim do tempo normal o 4º árbitro mostra os minutos
const HALF_S = () => CFG.mins * 30;
function acrT() { if (!M.ac || M.ac.h !== M.half) M.ac = { h: M.half, stop: 0, outs: 0, fouls: 0, goals: 0, subs: 0, add: null, last: null }; return M.ac; }
function acrescimo() {
  const A = acrT(), parado = A.stop / HALF_S() * 45;      // em minutos de jogo
  const m = .5 + parado * .08 + A.fouls * .22 + A.outs * .025 + A.goals * .5 + A.subs * .3 + (M.half === 2 ? .8 : 0);
  return clamp(Math.round(m), M.half === 1 ? 1 : 2, M.half === 1 ? 5 : 8);
}
/** relógio da TV: 37:12 no tempo normal, 45+2 / 90+4 nos acréscimos */
function relogio() {
  const h = HALF_S(), t = M.clock - (M.half - 1) * h, g = (M.half - 1) * 45 + clamp(t, 0, h) / h * 45;
  if (t > h) return M.half * 45 + '+' + Math.max(1, Math.ceil((t - h) / h * 45 - 1e-6));
  return String(Math.floor(g)).padStart(2, '0') + ':' + String(Math.floor(g * 60 % 60)).padStart(2, '0');
}
/** fim do tempo: true quando o juiz apita. Se um time está atacando no campo do adversário, ele espera o último lance acabar. */
function apito() {
  if (MG || M.over || (ONL && !ONL.isHost())) return false;
  const h = HALF_S(), end0 = h * M.half, A = acrT();
  if (M.clock < end0) return false;
  if (A.add == null) { A.add = acrescimo(); ev('extra', { min: A.add, half: M.half }); }
  if (M.clock < end0 + A.add * h / 45) return false;
  const L = A.last;
  if (L) {                                                      // último lance em andamento
    if (M.state === 'goal') return false;                       // gol: comemora e apita na saída
    if (M.state !== 'play') return M.state === 'dead' || M.state === 'set' || M.state === 'kickoff';   // bola saiu, falta, ou saída depois do gol
    const o = ball.owner, d = dirOf(L.team);
    if (o && o.team !== L.team) return true;                    // o adversário recuperou
    if (ball.x * d < -3) return true;                           // a jogada voltou pro próprio campo
    return M.clock - L.t > h / 45 * 1.5 + 4;                    // tolerância tem limite
  }
  if (M.state !== 'play' || ball.y > 3) return false;
  const q = ball.owner || ball.last, t = q ? q.team : -1;
  if (t >= 0) {
    const d = dirOf(t), vx = (ball.owner ? ball.owner.vx : ball.vx) * d;
    if (ball.x * d > 0 && (vx > 1.5 || ball.x * d > HX - BOX - 8)) { A.last = { team: t, t: M.clock }; return false; }   // contra-ataque no campo deles: deixa terminar
  }
  return true;
}
const isHuman = p => HU ? !!p.hu : !CFG.watch && p.team === 0 && M.ctrl === p;
const LV = p => HU ? p.hu ? HLV : p.lv || TLV[p.team] : p.team === 0 && !CFG.watch ? { spd: 1, react: .22, err: .8, steal: 1, skill: .3, gk: 1, gap: 2.2, wait: .9, rest: .6 } : LEVELS[CFG.level];

const HLV = { spd: 1, react: .22, err: .8, steal: 1, skill: .3, gk: 1, gap: 2.2, wait: .9, rest: .6 };
// ---------- QUALIDADE DO ZAGUEIRO ----------
// 0 a 1 pela nota de defesa. A maioria dos zagueiros da liga tem nota de 2 a 5, então a régua vai de 1,5 (piso) a 8 (= 1). Só conta para rival da IA contra a bola no pé de gente; treinos e quadra da cidade ficam como eram
const muro = (o, p) => MG || !p || isHuman(o) || !isHuman(p) ? 0 : HU && HU.soft ? Math.pow(clamp((o.def - .526) / .33, 0, 1), .7) : 0.22 + 0.78 * clamp((o.def - .4425) / 0.3375, 0, 1);
const FOLGA = { corre: 1.005, vel: 1.25, bote: -.13, finta: .05 };      // ajuste fino de quanto dá para passar do zagueiro (corre: 1 = acompanha igual; vel: peso da diferença de velocidade dos dois)
const firme = (o, p) => HU && HU.soft ? 0 : muro(o, p);      // as regras novas (corrida, cobertura e bote), fora da quadra
// ---------- BOLA ----------
function stepB(b, dt) {
  const h = hyp(b.vx, b.vz);
  let bounced = 0;
  if (b.y > .01 || b.vy > .4) {
    const k = AIR * hyp(h, b.vy);
    b.vx -= b.vx * k * dt; b.vz -= b.vz * k * dt; b.vy -= (GRAV + b.vy * k + (b.top || 0) * h) * dt;
    if (b.s) turnB(b, b.s * dt);               // efeito Magnus: a curva gira a direção da bola
    b.y += b.vy * dt;
    if (b.y <= 0) {
      b.y = 0;
      if (b.vy < -1.3) { bounced = -b.vy; b.vy *= -.55; b.vx *= .84; b.vz *= .84; b.s *= .5; b.top = 0; } else b.vy = 0;
    }
  } else if (h > 0) {
    b.y = 0; b.vy = 0;
    const n = Math.max(0, h - (ROLL_A + ROLL_B * h) * dt) / h; b.vx *= n; b.vz *= n;
    if (b.s) turnB(b, b.s * .6 * dt);
  }
  b.s *= 1 - .35 * dt;
  b.x += b.vx * dt; b.z += b.vz * dt;
  return bounced;
}
function turnB(b, a) { const c = Math.cos(a), s = Math.sin(a), x = b.vx; b.vx = x * c - b.vz * s; b.vz = x * s + b.vz * c; }
const copyB = b => ({ x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, s: b.s || 0, top: b.top || 0 });
function predict() {
  const b = copyB(ball), path = []; let land = null;
  for (let i = 0; i < 70; i++) { for (let k = 0; k < 2; k++) if (stepB(b, .025) && !land) land = { x: b.x, z: b.z, t: (i + 1) * .05 }; path.push({ x: b.x, y: b.y, z: b.z, t: (i + 1) * .05 }); }
  ball.path = path; ball.land = land;
}
// velocidade para rolar d metros e chegar a va
function rollSpeed(d, va) { let v = Math.max(va, .8), t = 0; for (let x = 0; x < d; x += .5) { v += (ROLL_A + ROLL_B * v) / v * .5; t += .5 / v; } return { v, t }; }
function lobSpeed(d, ang, y0 = 0) {
  let lo = 3, hi = 42, t = 0;
  for (let i = 0; i < 13; i++) {
    const v = (lo + hi) / 2, b = { x: 0, y: y0 + .02, z: 0, vx: v * Math.cos(ang), vy: v * Math.sin(ang), vz: 0, s: 0, top: 0 };
    t = 0; while (t < 5) { t += .03; const py = b.y; if (stepB(b, .03) || (b.y <= 0 && py > 0)) break; }
    if (b.x > d) hi = v; else lo = v;
  }
  return { v: (lo + hi) / 2, t };
}

// ---------- TIMES ----------
function setup() {
  const s = CFG.size;
  if (s === 11) { HX = 60; HZ = 39; GW = 7.32; GH = 2.44; BOX = 16.5; BOXW = 20.2; }
  else { HX = 39.5; HZ = 29; GW = 6.8; GH = 2.45; BOX = 10; BOXW = 13; }
  P = []; T = [[], []];
  M = { state: 'kickoff', t: 0, clock: 0, half: 1, score: [0, 0], ctrl: null, recv: null, kickTeam: 0, set: null, off: [], stats: [0, 1].map(() => ({ sh: 0, on: 0, ps: 0, ok: 0, pos: 0, dr: 0, st: 0 })), buf: null, charge: -1, slow: 0, scorer: null };
  const names = NAMES.slice().sort(() => Math.random() - .5);
  for (let t = 0; t < 2; t++) FORMS[s].forEach((f, i) => {
    const fw = f[1] > .2, df = f[1] < -.5;
    const p = {
      id: P.length, team: t, role: f[0], gk: i === 0, bx: f[1], bz: f[2], num: NUMS[s][i], name: names[t * 11 + i],
      spd: rnd(.94, 1.03) + (fw ? .04 : 0), ctl: rnd(.5, .75) + (fw ? .15 : df ? -.1 : .08), def: rnd(.45, .65) + (df ? .22 : fw ? -.15 : .05), fin: rnd(.5, .7) + (fw ? .22 : 0), fis: rnd(.5, .75) + (df ? .06 : 0), dom: rnd(.5, .75) + (fw ? .1 : 0),
      look: { skin: Math.floor(rnd(0, 6)), hair: Math.floor(rnd(0, 5)), style: Math.floor(rnd(0, 6)) },
      x: 0, z: 0, vx: 0, vz: 0, wx: 0, wz: 0, yaw: 0, stam: 1, y: 0, vy: 0, ph: Math.random(), anim: null, at: 0,
      stun: 0, cd: 0, tcd: 0, kcd: 0, boost: 0, immune: 0, skid: 0, think: 0, run: null, runCd: rnd(0, 4), skill: null, slide: null, dive: null, down: 0, lunge: 0, hold: 0, card: 0, sinceT: 0, touchT: 0,
    };
    P.push(p); T[t].push(p);
  });
  ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, top: 0, owner: null, last: null, kind: '', spin: 0, path: [], land: null, hot: 0 };
  kickoff(0);
}
function rest(p) { Object.assign(p, { arm: null, vx: 0, vz: 0, wx: 0, wz: 0, y: 0, vy: 0, anim: null, stun: 0, cd: 0, tcd: 0, kcd: 0, boost: 0, immune: 0, skid: 0, run: null, skill: null, slide: null, dive: null, down: 0, lunge: 0, hold: 0 }); }
function put(p, x, z, look = ball) { rest(p); p.x = x; p.z = z; p.yaw = Math.atan2(look.z - z, look.x - x); }
function stopBall(x, z) { Object.assign(ball, { x, z, y: 0, vx: 0, vy: 0, vz: 0, s: 0, top: 0, owner: null, kind: '', inNet: 0 }); predict(); }
function kickoff(team) {
  stopBall(0, 0); M.off = []; M.recv = null; M.buf = null; M.charge = -1; M.kickTeam = team; M.set = null;
  for (const p of P) { const d = dirOf(p.team); put(p, Math.min(-1.2, (p.bx * .62 - .36) * HX * .75) * d, p.bz * HZ * .85); if (p.gk) put(p, -HX * .96 * d, 0); }
  const d = dirOf(team), near = T[team].filter(p => !p.gk).sort((a, b) => b.bx - a.bx);
  put(near[0], -.55 * d, 0); if (near[1]) put(near[1], -5 * d, 4.5);
  near[0].yaw = d > 0 ? 0 : Math.PI;
  ball.owner = near[0]; ball.last = near[0]; ball.x = 0;
  M.state = 'kickoff'; M.t = 0; M.taker = near[0]; clearH();
  if (team === 0) ctl(near[0]); else ctl(nearest(T[0], ball));
}
function nearest(list, pt, f) { let b = null, bd = 1e9; for (const p of list) { if (p.gk || (f && !f(p))) continue; const d = dist(p, pt); if (d < bd) { bd = d; b = p; } } return b; }
const foes = p => T[1 - p.team];
function pressure(p) { let d = 99; for (const o of foes(p)) if (o.stun <= 0 && !o.down) d = Math.min(d, dist(o, p)); return d; }
function anim(p, a) { p.anim = a; p.at = 0; }

// ---------- CORPO: aceleração, inércia e curva aberta em velocidade ----------
function topSpeed(p, sprint) {
  const own = ball.owner === p, l = LV(p);
  let v = sprint ? lerp(6.6, 8.1, p.stam) * p.spd : 5.1;
  if (own) v *= sprint && !(isHuman(p) && !MG && !(HU && HU.soft)) ? .9 : .93;      // gente conduz perdendo menos velocidade
  if (p.boost > 0) v = Math.max(v, 7.2) * 1.13;
  const o = ball.owner, mu = o && o.team !== p.team && dist(p, o) < 14 ? muro(p, o) : 0, atras = mu && (p.x - o.x) * dirOf(o.team) < .3;
  v *= l.spd * (mu ? 1.01 + mu * .04 : 1);               // zagueiro bom acompanha a arrancada
  if (sprint && mu && firme(p, o)) {                         // colado ele acompanha; a diferença de velocidade dos dois decide quem abre. De longe (6 m ou mais) vale só a corrida de cada um
    const R = clamp(FOLGA.corre + mu * 0.02 + (p.spd - o.spd) * FOLGA.vel, 0.88, 1.1), w = clamp((6 - dist(p, o)) / 2.5, 0, 1);
    // vindo de trás, a qualquer distância, só alcança quem é mais rápido de verdade: com notas iguais ele não encosta
    if (atras) v = Math.min(v, topSpeed(o, o.sprint) * clamp(.975 + mu * .015 + (p.spd - o.spd) * 1.5, .85, 1.07));
    else v = lerp(v, Math.min(9.4, topSpeed(o, o.sprint) * R), w);
  }
  return v;
}
function go(p, dx, dz, sprint, scale = 1) {
  const m = hyp(dx, dz);
  p.sprint = sprint && p.stam > .05;
  if (m < .01) { p.wx = p.wz = 0; return; }
  const v = topSpeed(p, p.sprint) * Math.min(1, scale); p.wx = dx / m * v; p.wz = dz / m * v;
}
function goTo(p, x, z, sprint, arrive = .3) {
  const dx = x - p.x, dz = z - p.z, d = hyp(dx, dz);
  if (d < arrive) return go(p, 0, 0);
  go(p, dx, dz, sprint && d > 2.2, clamp(d / 2.2, .22, 1));
}
function body(p, dt) {
  for (const k of ['stun', 'cd', 'tcd', 'kcd', 'boost', 'immune', 'skid', 'lunge', 'down']) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
  p.sinceT += dt;
  const v = hyp(p.vx, p.vz);
  if (p.y > 0 || p.vy > 0) { p.vy -= GRAV * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; p.vy = 0; } }
  if (p.anim) { p.at += dt; if (p.at > (ANIM_T[p.anim] || .4)) p.anim = null; }
  if (p.slide) {
    p.slide.t += dt; const k = Math.pow(.18, dt); p.vx *= k; p.vz *= k;
    if (p.slide.t > .62) { p.slide = null; p.stun = .34; anim(p, 'getup'); }
  } else if (p.dive) {
    p.dive.t += dt; if (p.dive.t > .5) { const k = Math.pow(.01, dt); p.vx *= k; p.vz *= k; }
    if (p.dive.m === 3) { const k = Math.pow(.03, dt); p.vx *= k; p.vz *= k; }
    if (p.dive.t > (p.dive.m === 3 ? .8 : 1.05)) { const ok = p.dive.ok; p.dive = null; p.stun = .15; if (ok) { p.y = 0; p.vy = 0; anim(p, 'getup'); } }
  } else if (p.down > 0) { const k = Math.pow(.03, dt); p.vx *= k; p.vz *= k; }
  else if (!p.skill) {
    let wx = p.wx, wz = p.wz;
    if (p.stun > 0) { wx = p.vx * .55; wz = p.vz * .55; }
    const ws = hyp(wx, wz), own = ball.owner === p;
    let ax = wx - p.vx, az = wz - p.vz;
    if (v > .8) {
      const ux = p.vx / v, uz = p.vz / v, lo = ax * ux + az * uz, la = -ax * uz + az * ux;
      const A = (p.boost > 0 ? 19 : 13) * Math.max(.18, 1.16 - v / Math.max(ws, 5)), D = 15;
      const L = (own ? 17 : 20) * (v > 6 ? .85 : 1) + 22 / v;             // quanto mais rápido, mais aberta a curva
      // freada seca: quem corre e muda de direção finca o pé, escorrega e levanta grama
      if (ws > 2 && v > 6.2 && (wx * ux + wz * uz) / ws < -.25 && p.skid <= 0) { p.skid = .2; ev('skid', { p, x: p.x, z: p.z, dx: ux, dz: uz }); }
      const l2 = clamp(lo, -D * dt, A * dt), s2 = clamp(la, -L * dt, L * dt);
      p.vx += ux * l2 - uz * s2; p.vz += uz * l2 + ux * s2;
    } else { const m = hyp(ax, az), k = m > 0 ? Math.min(1, 13 * dt / m) : 0; p.vx += ax * k; p.vz += az * k; }
    // corpo vira aos poucos; parado ou marcando, olha para a bola
    const nv = hyp(p.vx, p.vz); let ty = p.yaw;
    if (p.face != null) ty = p.face; else if (nv > 1.2) ty = Math.atan2(p.vz, p.vx); else if (!own) ty = Math.atan2(ball.z - p.z, ball.x - p.x); else if (ws > .2) ty = Math.atan2(wz, wx);
    const r = (nv > 6 ? 9 : 14) * dt; p.yaw += clamp(angD(p.yaw, ty), -r, r);
    const sp = p.sprint && nv > 5.6;
    p.stam = clamp(p.stam + (sp ? -.034 : nv < 3 ? .035 : .014) * dt, 0, p.en == null ? 1 : .35 + .65 * p.en);
    if (sp) { p.stepT = (p.stepT || 0) - dt; if (p.stepT <= 0) { p.stepT = .17; ev('step', { p, x: p.x, z: p.z, dx: p.vx / nv, dz: p.vz / nv, hard: p.boost > 0 }); } }
  }
  p.face = null;
  p.x = clamp(p.x + p.vx * dt, -HX - 3.4, HX + 3.4); p.z = clamp(p.z + p.vz * dt, p.wk ? -99 : -HZ - 2.6, HZ + 2.6);      // na entrada em campo ele ainda está no túnel, fora do limite do gramado
  p.ph = (p.ph + (hyp(p.vx, p.vz) * .235 + .12) * dt * 1.35) % 1;
}
const ANIM_T = { kick: .36, pass: .26, head: .5, control: .26, lunge: .34, stumble: .5, getup: .34, throw: .45, cele: 9, sad: 9, save: .5, volley: .68 };
function bodies() {          // ombro a ombro: empurra de verdade conforme a velocidade
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const a = P[i], b = P[j], dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > .8 || Math.abs(dz) > .8) continue;
    const d = hyp(dx, dz); if (d > .74 || d < .001) continue;
    if (a.down || b.down || a.immune > 0 || b.immune > 0 || a.slide || b.slide) continue;
    const nx = dx / d, nz = dz / d, o = (.74 - d) / 2, rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
    if (rv > 0) {
      const j1 = rv * .5; a.vx -= nx * j1; a.vz -= nz * j1; b.vx += nx * j1; b.vz += nz * j1;
      if (rv > 5.5 && a.team !== b.team && M.state === 'play') { const w = Math.random() < .5 ? a : b; if (ball.owner !== w || Math.random() < .35) { w.stun = .35; anim(w, 'stumble'); } ev('bump', { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }); }
    }
  }
}

// JOGO DE CORPO: quem conduz usa Força (65%) e Controle (35%); quem marca, Força (60%) e Defesa (40%). Positivo = o atacante é melhor no corpo.
// Treinos e quadra da cidade não têm essas notas e ficam como eram
const semCorpo = () => MG || HU && HU.soft;
const corpo = (p, o) => semCorpo() ? 0 : (p.fis ?? .58) * .65 + (p.dom ?? .58) * .35 - (o.fis ?? .58) * .6 - o.def * .4;
// zagueiro rival encosta em quem conduz: segura, dá o ombro e desloca. A força vem da nota de defesa (que já conta o atributo Força)
function ombro(dt) {
  const p = ball.owner; if (!p || M.state !== 'play' || p.gk || p.hold > 0 || p.immune > 0 || p.down || !isHuman(p)) return;
  for (const o of foes(p)) {
    if (o.gk || o.down || o.slide || o.stun > 0 || !rival(o)) continue;
    const dx = p.x - o.x, dz = p.z - o.z, d = hyp(dx, dz); if (d > 1.1 || d < .001) continue;
    const q = clamp((o.def - .36) / .5, 0, 1), v = hyp(p.vx, p.vz), df = corpo(p, o), k = 1 - (.5 + q * .9) * clamp(1 - df * 2, .4, 1.5) * dt;
    if (v > 2.5) { p.vx *= k; p.vz *= k; }                                   // corpo colado segura a arrancada
    if (v < 2.5 || (M.clockT || 0) < (o.omT || 0)) continue;
    const tras = v > 0 && (dx * p.vx + dz * p.vz) / d / v > .85;
    if (!semCorpo() && Math.random() < clamp(.5 + df * 1.8, .1, .9)) {       // o atacante segurou no corpo: nada aparece na tela, o zagueiro só não consegue deslocar nem roubar por um instante
      o.omT = (M.clockT || 0) + 1; o.tcd = Math.max(o.tcd, .5 + clamp(df, 0, .4)); continue;
    }
    if (tras) { if (!semCorpo()) o.omT = (M.clockT || 0) + 1; continue; }          // pelas costas seria falta
    o.omT = (M.clockT || 0) + 1; const f = 1.3 + q * 1.7; p.vx += dx / d * f; p.vz += dz / d * f; o.vx -= dx / d * f * .3; o.vz -= dz / d * f * .3;
    ev('bump', { p: o, x: (p.x + o.x) / 2, z: (p.z + o.z) / 2 });
    // a trombada só atrapalha: freia e tira do rumo, mas a bola continua no pé. Para roubar, o zagueiro precisa se refazer e dar o bote
    const fr = 1 - clamp(.16 + q * .16 - df * .4, .08, .38); p.vx *= fr; p.vz *= fr; if (p.boost > 0) p.boost = 0; o.tcd = Math.max(o.tcd, .7); o.btT = Math.max(o.btT || 0, (M.clockT || 0) + .7);
  }
}

// ---------- CONDUÇÃO: a bola é solta; cada toque a manda para onde o pé vai chegar ----------
function carry(p, dt) {
  const b = ball, v = hyp(p.vx, p.vz), ws = hyp(p.wx, p.wz);
  if (p.hold > 0) { if (p.dive) { b.x = p.x; b.z = p.z + p.dive.dir * .55; b.y = .22 + p.y * .5; } else { b.x = p.x + Math.cos(p.yaw) * .35; b.z = p.z + Math.sin(p.yaw) * .35; b.y = (p.anim === 'getup' ? .6 : 1.15) + p.y; } b.vx = b.vz = b.vy = 0; return; }
  if (p.skill) return skillBall(p, dt);
  p.touchT -= dt;
  const a = ws > .3 ? Math.atan2(p.wz, p.wx) : p.yaw, dx = Math.cos(a), dz = Math.sin(a);
  const fast = p.sprint && v > 5.4, d = dist(p, b);
  if (v < 1 && ws < .3) {           // parado: sola na bola
    const k = Math.min(1, 9 * dt); b.vx += ((p.x + dx * .5 - b.x) * 7 - b.vx) * k; b.vz += ((p.z + dz * .5 - b.z) * 7 - b.vz) * k;
    if (d > 2.4) loseBall(p); return;
  }
  const bv = hyp(b.vx, b.vz), turn = bv > .5 ? Math.abs(angD(Math.atan2(b.vz, b.vx), a)) : 3;
  if (d < 1.15 && b.y < .6 && (p.touchT <= 0 || (turn > .45 && p.sinceT > .1))) {
    const I = fast ? .25 : .28, lead = fast ? .78 : .62;
    const px = p.x + lerp(p.vx, p.wx, .55) * I + dx * lead, pz = p.z + lerp(p.vz, p.wz, .55) * I + dz * lead;
    let vx = (px - b.x) / I, vz = (pz - b.z) / I; const m = hyp(vx, vz), q = m + (ROLL_A + ROLL_B * m) * I * .5, mx = Math.min(q, 13.5);
    b.vx = vx / (m || 1) * mx; b.vz = vz / (m || 1) * mx; b.vy = fast ? .5 : 0; b.s = 0; b.top = 0;
    p.touchT = I; p.sinceT = 0; p.foot = !p.foot; b.last = p;
    ev('touch', { p, x: b.x, z: b.z, hard: fast, turn: turn > .9 && turn < 3 });
  }
  // a bola acompanha o pé o tempo todo, inclusive correndo e virando: só sai se alguém tirar
  const k = Math.min(1, (fast ? 11 : 8) * dt), ld = fast ? .72 : .62;
  b.vx += (p.vx - b.vx + (p.x + dx * ld - b.x) * 9) * k; b.vz += (p.vz - b.vz + (p.z + dz * ld - b.z) * 9) * k;
  if (d > 2.6) loseBall(p);
}
function loseBall(p) { if (ball.owner === p) { ball.owner = null; predict(); } }

// ---------- DRIBLES ----------
const SKILLS = {
  pedalada: { t: .42, cost: .05, name: 'PEDALADA' }, corte: { t: .26, cost: .04, name: 'CORTE' }, elastico: { t: .38, cost: .07, name: 'ELASTICO' },
  roleta: { t: .5, cost: .07, name: 'ROLETA' }, vaca: { t: .2, cost: .08, name: 'DRIBLE DA VACA' }, chapeu: { t: .22, cost: .09, name: 'CHAPEU' },
  penteada: { t: .34, cost: .035, name: 'PENTEADA' }, lambreta: { t: .4, cost: .09, name: 'LAMBRETA' },
};
// penteada: a sola rola a bola para o lado apontado; sem lado, foge do marcador mais perto
function sideOf(p, dx, dz) { const a = hyp(dx, dz) > .25 ? angD(p.yaw, Math.atan2(dz, dx)) : 0; return Math.abs(a) < .5 ? 0 : clamp(a, -2.7, 2.7); }
function startSkill(p, kind, rel = 0) {
  if (ball.owner !== p || p.skill || p.cd > 0 || p.stun > 0 || p.hold > 0 || p.stam < .08 || dist(p, ball) > 1.9) return false;
  const S = SKILLS[kind], f = p.yaw, near = nearest(foes(p), p), side = rel ? sgn(rel) : near && Math.sin(angD(f, Math.atan2(near.z - p.z, near.x - p.x))) > 0 ? -1 : 1;
  p.skill = { kind, t: 0, T: S.t, yaw: f, side, rel, v: hyp(p.vx, p.vz), done: 0 };
  p.stam = Math.max(0, p.stam - S.cost); p.cd = S.t + .38; p.immune = S.t * .92; p.anim = null;
  M.stats[p.team].dr++;
  ev('skill', { p, kind, name: S.name, x: p.x, z: p.z });
  // defensor perto cai na finta; quem deu o bote na hora errada cai muito mais
  let beat = 0;
  for (const o of foes(p)) {
    const d = dist(o, p); if (d > 2.9 || o.gk || o.down) continue;
    const ch = .42 + (p.ctl - o.def) * .7 + (o.lunge > 0 ? .45 : 0) + (d < 1.9 ? .12 : .02) + (kind === 'lambreta' ? .12 : kind === 'penteada' ? -.2 : 0) - muro(o, p) * .2 + (firme(o, p) && FOLGA.finta);   // zagueiro bom cai menos na finta
    if ((kind === 'chapeu' || kind === 'lambreta') && Math.random() < .75) o.kcd = kind === 'lambreta' ? 1.9 : .9;       // bola passa por cima da cabeça
    if (Math.random() < ch) { o.kcd = Math.max(o.kcd, .7); o.stun = rnd(.5, .75) + (kind === 'lambreta' ? .3 : 0); o.tcd = 1; anim(o, 'stumble'); beat++; ev('beat', { p: o, x: o.x, z: o.z }); }
  }
  p.skill.beat = beat;
  return true;
}
function skillBall(p, dt) {
  const s = p.skill, b = ball, f = s.yaw, fx = Math.cos(f), fz = Math.sin(f), sx = -fz * s.side, sz = fx * s.side;
  s.t += dt; const k = clamp(s.t / s.T, 0, 1);
  const follow = (tx, tz, g = 22) => { b.vx = (tx - b.x) * g; b.vz = (tz - b.z) * g; b.y = 0; b.vy = 0; b.s = 0; };
  const vel = (vf, vs) => { p.vx = fx * vf + sx * vs; p.vz = fz * vf + sz * vs; };
  if (s.kind === 'pedalada') { vel(Math.max(2.4, s.v * .72), Math.sin(k * TAU) * 1.5); follow(p.x + fx * .85, p.z + fz * .85); }
  else if (s.kind === 'corte') { vel(lerp(s.v * .5, 1.2, k), 6.2); follow(p.x + fx * .35 + sx * .75, p.z + fz * .35 + sz * .75, 26); }
  else if (s.kind === 'elastico') {  // bola vai para fora e volta para dentro
    if (k < .36) { vel(s.v * .8, -2.4); follow(p.x + fx * .7 - sx * .85, p.z + fz * .7 - sz * .85, 30); }
    else { vel(s.v * .7, 6.6); follow(p.x + fx * .8 + sx * .9, p.z + fz * .8 + sz * .9, 26); }
  } else if (s.kind === 'roleta') {
    const a = f + s.rel * k; p.yaw = f + s.side * k * (TAU + Math.abs(s.rel)); vel(lerp(s.v * .6, 0, k), 0); p.vx += Math.cos(f + s.rel) * 4.4 * k; p.vz += Math.sin(f + s.rel) * 4.4 * k;
    follow(p.x + Math.cos(a) * .55, p.z + Math.sin(a) * .55, 26);
  } else if (s.kind === 'vaca') {    // bola de um lado, jogador do outro
    vel(Math.max(s.v, 5), -4.2);
    if (!s.done) { s.done = 1; const v = s.v + 5.8; b.x = p.x + fx * .7 + sx * .6; b.z = p.z + fz * .7 + sz * .6; b.vx = fx * v + sx * .9; b.vz = fz * v + sz * .9; b.vy = .6; b.s = -s.side * .12; }
  } else if (s.kind === 'penteada') {  // sola em cima: a bola atravessa na frente do corpo e o jogador vai junto
    const a = f + (s.rel || s.side * 1.35), e = Math.sin(Math.min(1, k * 1.25) * Math.PI / 2), w = 2.2 + 3.6 * e; p.yaw = f;
    p.vx = Math.cos(a) * w + fx * s.v * .3 * (1 - k); p.vz = Math.sin(a) * w + fz * s.v * .3 * (1 - k);
    follow(p.x + lerp(fx * .6, Math.cos(a) * .72, e), p.z + lerp(fz * .6, Math.sin(a) * .72, e), 26);
  } else if (s.kind === 'lambreta') {  // prende atrás no calcanhar e joga por cima de todo mundo
    vel(Math.max(s.v * .9, 4), 1.8);
    if (k < .5) follow(p.x + fx * lerp(.45, -.42, k * 2), p.z + fz * lerp(.45, -.42, k * 2), 34);
    else if (!s.done) { s.done = 1; const v = Math.max(6, s.v * .62 + 3.1); b.vx = fx * v; b.vz = fz * v; b.vy = 7.5; b.y = .15; }
  } else if (s.kind === 'chapeu') {
    vel(Math.max(s.v, 4.5), 1.2);
    if (!s.done) { s.done = 1; const v = Math.max(4.6, s.v * .72 + 1.4); b.vx = fx * v; b.vz = fz * v; b.vy = 6.7; b.y = .1; }
  }
  if (s.t >= s.T) {
    p.skill = null; p.sinceT = 0; p.touchT = .1;
    if (s.kind === 'lambreta') { b.over = p; p.kcd = .3; p.vx += fx * 1.5; p.vz += fz * 1.5; }
    if (s.kind === 'vaca' || s.kind === 'chapeu' || s.kind === 'lambreta') { b.owner = null; b.last = p; M.recv = p; p.boost = 1.1; p.immune = s.kind === 'lambreta' ? .8 : .25; predict(); return; }
    const ea = s.kind === 'pedalada' ? f + clamp(s.rel, -1.2, 1.2) : s.kind === 'penteada' ? f + (s.rel || s.side * 1.35) * .8 : s.kind === 'roleta' ? f + s.rel : f + s.side * .95, ev0 = s.beat ? 6.4 : 5.2;
    p.boost = s.beat ? .85 : .4; p.vx = Math.cos(ea) * ev0; p.vz = Math.sin(ea) * ev0; p.yaw = ea; p.touchT = 0;
  }
}

// ---------- CHUTES E PASSES ----------
function kick(p, vx, vy, vz, o = {}) {
  const b = ball; p.hold = 0; p.skill = null; b.over = null; M.pend = null; b.owner = null; b.last = p; b.vx = vx; b.vy = vy; b.vz = vz; b.s = o.s || 0; b.top = o.top || 0; b.kind = o.kind || 'pass'; b.hot = 0; b.kt = 0; b.desv = null;
  p.kcd = .38; p.sinceT = 0; if (HU ? p.hu && M.ctx === p.hu : p.team === 0) M.charge = -1;
  const a = Math.atan2(vz, vx); p.yaw += clamp(angD(p.yaw, a), -1.6, 1.6);
  anim(p, o.anim || (b.kind === 'shot' ? 'kick' : b.kind === 'lob' ? 'kick' : 'pass'));
  M.shot = null; M.buf = null;
  M.off = OFS() && !o.noOff && !MG ? T[p.team].filter(q => q !== p && offside(q)) : []; M.offC = M.off.length ? { lx: lastLine(p.team) * dirOf(p.team), at: M.off.map(q => [q.x, q.z]), snap: P.map(q => [q, q.x, q.z, q.yaw]), b: [ball.x, ball.z] } : null;
  M.cn = null; if (M.state === 'kickoff' || M.state === 'set') { const falta = M.state === 'set' && M.set && M.set.type === 'fk'; M.state = 'play'; M.set = null; if (!falta) M.off = []; }      // escanteio, lateral, tiro de meta e saída não têm impedimento; falta tem
  predict();
  ev('kick', { p, kind: b.kind, v: hyp(vx, vy, vz), x: b.x, y: b.y, z: b.z, tx: o.tx, tz: o.tz, q: o.q });
}
function lastLine(team) { const d = dirOf(team), xs = T[1 - team].map(o => o.x * d).sort((a, b) => b - a); return Math.max(xs[1] ?? 0, 0, ball.x * d); }
// impedimento vale no 11 e no 7; só a quadra da praça (e os minigames) ficam sem
const OFS = () => MG ? CFG.size === 11 : !(ONL && ONL.quadra);
const RISK = .25, offSeen = q => offside(q) && !(q.run && q.run.risk && q.x * dirOf(q.team) < lastLine(q.team) + 9);       // corrida adiantada por pouco: o companheiro não percebe
function offCall(p) {
  const i = M.off.indexOf(p), c = M.offC, q = c && c.at[i] || [p.x, p.z]; dead('off', 1 - p.team, p.x, p.z, p.name, { lx: c ? c.lx : p.x, px: q[0], pz: q[1] });
  // congela o lance no momento do passe: todo mundo volta pra onde estava, e a linha da TV passa em cima do zagueiro e do atacante
  if (c && c.snap && M.state === 'dead') {
    for (const [o, x, z, yaw] of c.snap) if (P.includes(o)) { o.x = x; o.z = z; o.yaw = yaw; o.vx = o.vz = o.wx = o.wz = 0; o.y = o.vy = 0; o.run = o.dive = o.slide = null; o.hold = 0; o.anim = null; o.down = 0; }
    ball.owner = null; ball.x = c.b[0]; ball.z = c.b[1]; ball.y = ball.vx = ball.vy = ball.vz = 0; ball.s = ball.top = 0;
  }
}
const offside = q => !MG && OFS() && q.x * dirOf(q.team) > lastLine(q.team) + .25;
// 0 = passe cortado, 1 = linha limpa
function lane(x0, z0, x1, z1, team, v) {
  const dx = x1 - x0, dz = z1 - z0, L = hyp(dx, dz) || 1; let s = 1;
  for (const o of T[1 - team]) {
    const k = ((o.x - x0) * dx + (o.z - z0) * dz) / L; if (k < .5 || k > L + 1) continue;
    const e = Math.abs((o.x - x0) * dz - (o.z - z0) * dx) / L; s = Math.min(s, clamp((e - .5) / (.7 + k / v * 4.2), 0, 1));
  }
  return s;
}
function room(pt, team) { let d = 30; for (const o of T[1 - team]) d = Math.min(d, dist(o, pt)); return d; }
// passe de gente: a direção é só uma dica, o jogo acha o companheiro livre daquele lado. Treinos e IA ficam como eram
const ajuda = p => !MG && isHuman(p);
function errOf(p, aim) {              // corpo torto, pressa e marcação atrapalham
  const tw = Math.max(0, Math.abs(angD(p.yaw, aim)) - .7), pr = pressure(p);
  return (.02 + tw * .035 + hyp(p.vx, p.vz) * .003 + (pr < 1.3 ? .03 : 0)) * (1.5 - p.ctl) * (rival(p) ? Math.min(LV(p).err, 1) : LV(p).err) * (ajuda(p) ? .45 : 1);
}
const REACH = { pass: [5, 38], thru: [8, 42], lob: [12, 55], throw: [4, 20] };
const firm = d => 6 + d * .17;          // velocidade com que o passe chega: quanto mais longo, mais forte
const powD = (kind, pw) => lerp(REACH[kind][0], REACH[kind][1], pw), dPow = (kind, d) => clamp((d - REACH[kind][0]) / (REACH[kind][1] - REACH[kind][0]), 0, 1);
// para onde a pessoa quer tocar: o direcional manda e o corpo ajuda; sem direcional vale só o corpo
function rumo(p, dx, dz) {
  if (hyp(dx, dz) <= .25) return p.yaw; const a = Math.atan2(dz, dx), e = angD(a, p.yaw); return ajuda(p) && Math.abs(e) < 1 ? a + e * .25 : a;
}
function pickMate(p, dx, dz, kind, pw) {
  if (M.force) { const q = M.force; M.force = null; if (q !== p && q.team === p.team) return q; }
  const m = hyp(dx, dz), a0 = rumo(p, dx, dz), d0 = dirOf(p.team), aj = ajuda(p); let best = null, bs = -1e9;
  for (const q of T[p.team]) {
    if (q === p || q.down) continue;
    const d = dist(p, q); if (d < 2.5 || d > (kind === 'lob' ? 55 : 38)) continue;
    const a = Math.abs(angD(a0, Math.atan2(q.z - p.z, q.x - p.x))); if (a > (aj ? kind === 'thru' ? 1.5 : 1.9 : kind === 'thru' ? 1.25 : 1.05)) continue;
    let s = (aj ? -Math.max(0, a - .2) * 2.5 : -a * 3.4) - (pw == null ? Math.abs(d - (kind === 'lob' ? aj ? 22 : 28 : 13)) * .035 : Math.abs(d - powD(kind, pw)) * .07) + (q.gk ? -1.2 : 0);
    if (kind === 'pass' || kind === 'throw') s += lane(p.x, p.z, q.x, q.z, p.team, 13) * (aj ? 3 : 1.1);
    if (aj) s += Math.min(room(q, p.team), 5) * .12 - (q.gk ? .8 : 0) - (kind === 'pass' && offside(q) ? 1.4 : 0);
    if (aj && kind === 'thru') { const t = thruPoint(p, q, m > .25 ? dz : 0, pw); s += t ? clamp(t.sc, -1, 4) * .7 : -3; }      // enfiada: conta quem chega na bola antes da zaga
    if (aj && kind === 'lob') s += Math.min(room(q, p.team), 7) * .4;
    if (kind === 'thru' || kind === 'lob') { s += (q.x * d0 - p.x * d0) * .045 + (q.run ? .9 : 0) + (q.bx > .2 ? .4 : 0); if (offside(q)) s -= 1.4; }
    if (s > bs) { bs = s; best = q; }
  }
  return best;
}
function doPass(p, dx, dz, pw) {
  const b = ball, q = pickMate(p, dx, dz, 'pass', pw); M.stats[p.team].ps++;
  if (!q) { const a = hyp(dx, dz) > .25 ? Math.atan2(dz, dx) : p.yaw; M.recv = null; const v = pw == null ? 17 : rollSpeed(powD('pass', pw), 4).v; return kick(p, Math.cos(a) * v, 0, Math.sin(a) * v, { kind: 'pass' }); }
  const riv = rival(p), fr = riv ? .8 : ajuda(p) ? 1.12 : 1, fl = riv ? .55 : .8;           // rival: passe no pé, sem força demais
  let tx = q.x, tz = q.z, r;       // mira onde o companheiro vai estar
  for (let i = 0; i < 3; i++) { const e = hyp(tx - b.x, tz - b.z); r = rollSpeed(e, firm(e) * fr); const l = Math.min(r.t, 1.2) * fl; tx = clamp(q.x + q.vx * l, -HX + 1, HX - 1); tz = clamp(q.z + q.vz * l, -HZ + 1, HZ - 1); }
  const a0 = Math.atan2(tz - b.z, tx - b.x), a = a0 + gauss() * errOf(p, a0), L0 = hyp(tx - b.x, tz - b.z), rv = pw == null ? r.v : rollSpeed(lerp(L0, powD('pass', pw), .6), firm(L0)).v, v = clamp(rv * rnd(.97, 1.05), 6.5, 32);
  kick(p, Math.cos(a) * v, v > 17 ? .9 : 0, Math.sin(a) * v, { kind: 'pass', tx, tz, q });
  M.recv = q; q.run = null; if (p.team === 0 && !CFG.watch && !q.gk) ctl(q);
  // tabela: quem passou arranca para receber de volta
  if (p.bx > -.4 && !p.gk) p.run = { t: 1.7, dx: dirOf(p.team), dz: rnd(-.35, .35) };
}
// enfiada: procura o ponto mais cedo em que o atacante alcança a bola antes da zaga
// PESO: enfiada de gente chega macia, no ritmo da corrida. max = velocidade máxima na chegada, custo = quanto evita bola forte
// atraso = folga para o companheiro chegar, longe = quanto evita bola muito comprida, borda = distância extra da linha de fundo
const PESO = { max: 6.8, custo: .2, cava: .78, atraso: .12, longe: .05, borda: 2 };
function thruPoint(p, q, aimZ, pw) {
  const aj = ajuda(p);
  const d = dirOf(q.team), b = ball, lag = .22 + .36 * (1 - clamp(q.vx * d / 6, 0, 1)) + (aj ? PESO.atraso : 0); let best = null, bs = -1e9;     // lag: quem está parado demora a arrancar
  const sp = aj ? Math.min(topSpeed(q, true), lerp(6.6, 8.1, q.stam) * q.spd) : topSpeed(q, true);      // sem contar o arranque, que dura pouco
  for (let t = .7; t < 3.1; t += .2) for (const s of [-.45, -.2, 0, .2, .45]) {
    const run = sp * Math.max(0, t - lag), ang = s + (aimZ || 0) * .3 * d, x = q.x + Math.cos(ang) * d * run + q.vx * .15, z = q.z + Math.sin(ang) * d * run * d + q.vz * .15;
    if (Math.abs(x) > HX - 2.5 - (aj ? PESO.borda : 0) || Math.abs(z) > HZ - 1.5) continue;
    const L = hyp(x - b.x, z - b.z), v = rollFor(L, t), end = (v + ROLL_A / ROLL_B) * Math.exp(-ROLL_B * t) - ROLL_A / ROLL_B; if (v > 31 || end > (aj ? PESO.max : 9.5) + Math.max(0, L - 18) * (aj ? .02 : .12) || end < 1.2 || L < 4) continue;
    const pt = { x, z }; let foe = 9;
    for (const o of T[1 - q.team]) foe = Math.min(foe, dist(o, pt) / 7.4 + .25 - t);   // folga do zagueiro
    const sc = lane(b.x, b.z, x, z, p.team, v) * 2.2 + clamp(foe, -1, 1) * 1.6 + (x * d) * .012 - t * .28 - (aj ? Math.max(0, L - 24) * PESO.longe : 0) - Math.abs(z) * .004 - (aj ? Math.max(0, end - 4.5) * PESO.custo : 0) - (pw == null ? 0 : Math.abs(L - powD('thru', pw)) * .1);
    if (sc > bs) { bs = sc; best = { x, z, v, t, sc }; }
  }
  return best;
}
// igual à rollFor, mas simulando a bola de verdade (a bola forte sai com um pulinho e anda mais que o previsto)
function rollReal(L, t, v0) { let lo = 4, hi = v0 * 1.1; for (let i = 0; i < 9; i++) { const v = (lo + hi) / 2, b = { x: 0, y: 0, z: 0, vx: v, vy: v > 17 ? .8 : 0, vz: 0, s: 0, top: 0 }; for (let k = 0; k < t * 40; k++) stepB(b, .025); if (b.x < L) lo = v; else hi = v; } return (lo + hi) / 2; }
function rollFor(L, t) { let lo = 4, hi = 33; for (let i = 0; i < 9; i++) { const v = (lo + hi) / 2, c = ROLL_A / ROLL_B, e = Math.exp(-ROLL_B * t), x = (v + c) * (1 - e) / ROLL_B - c * t; if (x < L) lo = v; else hi = v; } return hi; }
// enfiada de gente: olha todos os companheiros do lado apontado e lança o que tem melhor chance de chegar (o do círculo azul tem preferência).
// Só vira passe normal, no círculo azul, se a pessoa estiver virada para trás ou se ninguém tiver como chegar
const ENF = { min: -.25, cone: 1.05 };
function enfiadaCerta(p, dx, dz, pw) {
  const a = rumo(p, dx, dz), d = dirOf(p.team), z = hyp(dx, dz) > .25 ? dz : 0, q0 = pickMate(p, dx, dz, 'pass', pw), ja = p.enf && (M.clockT || 0) - p.enf.t < .25 ? p.enf.q : null; let best = null, bs = -1e9;      // ja: quem estava no círculo verde agora há pouco continua valendo
  if (Math.cos(a) * d > -.2) for (const q of T[p.team]) {
    if (q === p || q.gk || q.down || offside(q) || dist(p, q) < 2.5 || dist(p, q) > 38) continue;
    const pt = thruPoint(p, q, z, pw); if (!pt || pt.sc < ENF.min - (q === ja ? .8 : 0) || (pt.x - p.x) * d < 2) continue;
    const e = Math.min(Math.abs(angD(a, Math.atan2(q.z - p.z, q.x - p.x))), Math.abs(angD(a, Math.atan2(pt.z - p.z, pt.x - p.x)))); if (e > ENF.cone + (q === ja ? .2 : 0)) continue;      // vale apontar para o jogador ou para o espaço
    const n = pt.sc - Math.max(0, e - .2) * 2.2 + (q === q0 ? .8 : 0) + (q === ja ? .8 : 0); if (n > bs) { bs = n; best = { q, pt }; }
  }
  p.enf = best ? { q: best.q, t: M.clockT || 0 } : null; return best || { q: q0 };
}
function doThru(p, dx, dz, pre, pw) {
  if (!pre && ajuda(p)) { pre = enfiadaCerta(p, dx, dz, pw); if (!pre.pt) { ev('semEnf', { p, x: p.x, z: p.z }); M.force = pre.q; return doPass(p, dx, dz, pw); } }
  const b = ball, q = pre ? pre.q : pickMate(p, dx, dz, 'thru', pw); if (!q) return doPass(p, dx, dz, pw);
  const pt = pre ? pre.pt : thruPoint(p, q, hyp(dx, dz) > .25 ? dz : 0, pw); if (!pt) return doPass(p, dx, dz, pw);
  const Lp = hyp(pt.x - b.x, pt.z - b.z), Lf = pw == null ? Lp : lerp(Lp, powD('thru', pw), .5); if (pw != null) pt.v = clamp(rollFor(Lf, pt.t), 6, 32);
  M.stats[p.team].ps++;
  const a0 = Math.atan2(pt.z - b.z, pt.x - b.x), a = a0 + gauss() * errOf(p, a0) * .9, L = hyp(pt.x - b.x, pt.z - b.z), cut = lane(b.x, b.z, pt.x, pt.z, p.team, pt.v);
  if (cut < (ajuda(p) ? .3 : .12) && L > (ajuda(p) ? 10 : 14)) { const r = lobSpeed(Lf * (ajuda(p) ? PESO.cava : .86), .5); kick(p, Math.cos(a) * r.v * Math.cos(.5), r.v * Math.sin(.5), Math.sin(a) * r.v * Math.cos(.5), { kind: 'thru', tx: pt.x, tz: pt.z, q }); }  // cavada por cima da zaga
  else { const c = (a0 > 0 ? 1 : -1) * (L > 16 ? .05 : 0), v = ajuda(p) ? pw == null ? rollReal(L, pt.t, pt.v) : pt.v : pt.v * (rival(p) ? .98 : 1.03); kick(p, Math.cos(a - c) * v, v > 17 ? .8 : 0, Math.sin(a - c) * v, { kind: 'thru', s: c * 2, tx: pt.x, tz: pt.z, q }); }
  M.recv = q; q.run = { t: pt.t + .6, tx: pt.x, tz: pt.z }; q.boost = Math.max(q.boost, .35);
  if (p.team === 0 && !CFG.watch && !q.gk) ctl(q);
}
function doLob(p, dx, dz, throwIn, pw) {
  const kd = throwIn ? 'throw' : 'lob', b = ball, q = pickMate(p, dx, dz, kd, pw), m = hyp(dx, dz), a1 = m > .25 ? Math.atan2(dz, dx) : p.yaw; M.stats[p.team].ps++;
  let L = pw != null ? powD(kd, pw) : throwIn ? 10 : 24, a = a1, tx, tz;
  if (q) { const l = throwIn ? .5 : 1.1; tx = clamp(q.x + q.vx * l + (throwIn ? 0 : dirOf(p.team) * 1.5), -HX + 2, HX - 2); tz = clamp(q.z + q.vz * l, -HZ + 2, HZ - 2); L = hyp(tx - b.x, tz - b.z); a = Math.atan2(tz - b.z, tx - b.x); }
  if (pw != null && q) { L = lerp(L, powD(kd, pw), .6); tx = b.x + Math.cos(a) * L; tz = b.z + Math.sin(a) * L; }
  if (throwIn) L = Math.min(L, 20);
  const el = throwIn ? q && pressure(q) > 1.3 ? .16 : .42 : clamp(.74 - (L - 10) * .009, .48, .74), r = lobSpeed(L, el, throwIn ? 2 : 0); a += gauss() * errOf(p, a) * .9;
  if (throwIn) b.y = 2;
  kick(p, Math.cos(a) * r.v * Math.cos(el), r.v * Math.sin(el), Math.sin(a) * r.v * Math.cos(el), { kind: throwIn ? 'throw' : 'lob', top: throwIn ? 0 : -.02, tx: tx ?? b.x + Math.cos(a) * L, tz: tz ?? b.z + Math.sin(a) * L, q, anim: throwIn ? 'throw' : 0, noOff: throwIn });
  M.recv = q; if (q && p.team === 0 && !CFG.watch && !q.gk) ctl(q);
}
// assistência: escolhe sozinha a força do chute pela distância, ângulo e altura do goleiro
function autoPow(p, curl) {
  const D = hyp(HX * dirOf(p.team) - ball.x, ball.z);
  return clamp((D < 9 ? .52 : curl ? .6 + D * .006 : .62 + D * .007) + rnd(-.05, .05), .3, .86);
}
// COLOCADO: a curva tira do goleiro, mas pede pé bom e calma. Erra mais com nota de chute baixa, correndo ou apertado; treinos, quadra e rivais ficam como eram
const colocado = (p, curl) => !!curl && !MG && !(HU && HU.soft) && !rival(p);
const erroColocado = (p, pr) => 0.95 + (.82 - p.fin) * 1.3 + clamp(hyp(p.vx, p.vz) / 7, 0, 1) * 0.2 + (pr < 1.4 ? 0.2 : 0);
// chute: resolve a física até a bola passar no ponto mirado do gol, já contando curva, arrasto e gravidade
// mira do chute de gente: cima ou baixo escolhe a trave e a bola vai mesmo no canto (dedo pouco inclinado não vira chute no meio do gol). Reto = canto mais aberto
// z = canto pedido pelo arrasto do botão no celular; sem ele vale o direcional
const miraChute = z => { const v = z == null || !isFinite(z) ? IN.z : clamp(+z, -1, 1), a = Math.abs(v); return a < .2 ? null : sgn(v) * lerp(.8, 1, clamp((a - .2) / .5, 0, 1)); };
const FEN = { erro: .8 };
const cantoAberto = b => T[1 - b.team][0].z > ball.z * .15 ? -1 : 1;
// FENOMENAL: chute forte que cai no fim. Precisa armar (a barrinha enche): nesse tempo o jogador fica lento e pode ser desarmado
// COLOCADO: sai na hora, sem preparo; a barrinha azul enche junto com a batida. k: 1 = colocado, 2 = fenomenal. Passar no meio cancela (finge o chute)
const ARMA = { 1: .15, 2: .62 };      // no colocado é só o tempo do desenho da barra
function armar(p, k, z) { if (p.arm && !p.arm.fim) return; M.charge = -1; M.pend = null; if (k === 1) { M.curl = 1; act('K', p, undefined, z); M.curl = 0; return; } p.arm = { k, t: 0, T: ARMA[k], z }; M.charge = -1; M.pend = null; }
function doShot(p, pw, aimZ, curl, head) {
  const fen = curl === 2 && !head; curl = curl === 1 || curl === true;
  const b = ball, d = dirOf(p.team), gx = HX * d, D = hyp(gx - b.x, b.z), gk = T[1 - p.team][0], l = LV(p), st = M.stats[p.team]; st.sh++;
  if (aimZ == null) aimZ = cantoAberto(p);
  const near = D < 11 && curl && gk.x * -d < HX - 3.5;              // goleiro saiu: cavadinha
  const vol = head === 'volley'; let V = vol ? lerp(23, 31, pw) : head ? lerp(13, 18, pw) : near ? 12.5 : curl ? lerp(18, 24, pw) : fen ? 28 + p.fin * 5 : lerp(17, 33, pw);
  let ty = near ? 1 : vol ? rnd(.35, 2) : head ? rnd(.2, 1.6) : fen ? rnd(.7, 1.9) : pw < .22 ? .25 : lerp(.35, 2.15, clamp((pw - .22) / .62, 0, 1));
  const pr = pressure(p), tw = Math.max(0, Math.abs(angD(p.yaw, Math.atan2(-b.z, gx - b.x))) - .6);
  const e = (.28 + D * .02 + (pr < 1.4 ? .3 : 0) + tw * .5 + hyp(p.vx, p.vz) * .025) * (1.55 - p.fin) * (rival(p) ? Math.min(l.err, .65) : l.err) * (colocado(p, curl) && !near ? erroColocado(p, pr) : curl ? .7 : vol ? 1.2 : fen ? FEN.erro + (pr < 1.4 ? .35 : 0) : 1);
  let tz = aimZ * (GW / 2 - .42) + gauss() * e; ty = Math.max(.1, ty + gauss() * e * .55 + (pw > .9 ? (pw - .9) * 14 * Math.random() : 0));
  const s = curl && !near ? (tz > b.z ? -1 : 1) * d * .36 : gauss() * .03, top = curl ? .03 : fen ? .13 : pw > .55 ? .07 : 0;
  let az = Math.atan2(tz - b.z, gx - b.x), el = near ? .62 : .12;
  for (let i = 0; i < 9; i++) {
    const c = copyB(b); c.vx = Math.cos(az) * Math.cos(el) * V; c.vz = Math.sin(az) * Math.cos(el) * V; c.vy = Math.sin(el) * V; c.s = s; c.top = top;
    let t = 0; while ((gx - c.x) * d > 0 && t < 3) { stepB(c, .02); t += .02; }
    az += (tz - c.z) / D * d * .85; if (!near || i > 4) el = clamp(el + (ty - c.y) / D * .8, near ? .3 : head ? -.3 : 0, 1);
  }
  kick(p, Math.cos(az) * Math.cos(el) * V, Math.sin(el) * V, Math.sin(az) * Math.cos(el) * V, { kind: 'shot', s, top, anim: vol ? 'volley' : head ? 'head' : 'kick', noOff: 1 });
  ball.curl = !!curl; ball.hot = fen ? 2 : V > 27 ? 1 : 0; M.recv = null; if (fen) ev('fen', { p, x: p.x, z: p.z });
  M.shot = { p, team: p.team, t: 0, x0: b.x, z0: b.z, react: (l.gk ? (.2 + Math.random() * .12) / LV(gk).gk : .25) - (colocado(p, curl) && !near ? 0.02 : 0), pen: 0, col: colocado(p, curl) && !near ? 1 : 0, fen: fen ? 1 : 0 };
}

// ---------- DEFESA ----------
// quem joga passou por cima da bola, pela frente ou pelo lado de quem conduz: fica com ela, sem sorteio. Por trás do corpo continua valendo a disputa
const cortou = (o, p) => !MG && isHuman(o) && !isHuman(p) && !o.gk && o.stun <= 0 && !o.down && !o.slide && ball.y < .8 && (M.clockT || 0) - (M.ownT || 0) > .35 && dist(o, ball) < .5
  && Math.abs(angD(Math.atan2(ball.z - p.z, ball.x - p.x), Math.atan2(o.z - p.z, o.x - p.x))) < 1.3;
function contest() {
  const p = ball.owner; if (!p || p.hold > 0 || M.state !== 'play') return;
  if (p.immune > 0) return;
  const ex = dist(p, ball);
  for (const o of foes(p)) {
    if (cortou(o, p)) { p.stun = .3; p.tcd = .5; p.cd = .4; M.stats[o.team].st++; ev('steal', { p: o, x: ball.x, z: ball.z }); take(o); return; }
    if (o.stun > 0 || o.tcd > 0 || o.down || o.slide || o.gk) continue;
    if (!isHuman(o) && (M.clockT || 0) - (M.ownT || 0) < LV(o).rest * (1 - muro(o, p) * .25)) continue;
    const db = dist(o, ball); if (db > (o.lunge > 0 ? .92 : .7) || ball.y > 1) continue;
    const a = angD(Math.atan2(ball.z - p.z, ball.x - p.x), Math.atan2(o.z - p.z, o.x - p.x)), shield = Math.abs(a) > 1.5, mu = muro(o, p);   // corpo protegendo a bola
    const rv = hyp(p.vx - o.vx, p.vz - o.vz), side = Math.abs(p.vz * Math.cos(o.yaw) - p.vx * Math.sin(o.yaw));   // passar de lado e em velocidade dificulta o bote
    const ch = (.2 + (p.sprint ? .06 : 0) - clamp(side - 2, 0, 5) * (.07 - mu * .025) - clamp(rv - 8, 0, 6) * .02 + Math.max(0, ex - .6) * .5 + (o.def - p.ctl) * .6 + (o.lunge > 0 ? .2 : 0) - (shield ? .26 : 0) + mu * .12 + (firme(o, p) && FOLGA.bote + mu * 0.06) - (rival(o) ? corpo(p, o) * (shield ? .5 : .2) : 0)) * LV(o).steal;
    o.tcd = isHuman(o) ? .55 : firme(o, p) ? 1.6 : .85;
    if (Math.random() < (!isHuman(o) && largado(p) ? .8 : clamp(ch, .04, .95))) { steal(o, p, ex > 1 || o.lunge > 0); return; }
    if (o.lunge > 0) { o.stun = .42 - mu * .14; anim(o, 'stumble'); }
  }
}
function steal(o, p, clean) {
  M.stats[o.team].st++; p.stun = .3; p.tcd = .5; p.cd = .4; ev('steal', { p: o, x: ball.x, z: ball.z });
  if (clean && Math.random() < .65) { take(o); return; }
  const a = Math.atan2(ball.z - p.z, ball.x - p.x) + rnd(-1.2, 1.2); ball.owner = null; ball.last = o; ball.vx = Math.cos(a) * 6; ball.vz = Math.sin(a) * 6; ball.vy = 1; M.recv = null; p.kcd = .3; predict();
}
function lunge(p) { if (p.tcd > 0 && p.lunge <= 0 && p.stun > 0 || p.slide || p.cd > 0) return; const a = Math.atan2(ball.z - p.z, ball.x - p.x); p.lunge = .3; p.cd = .7; p.tcd = 0; p.vx += Math.cos(a) * 3.4; p.vz += Math.sin(a) * 3.4; anim(p, 'lunge'); }
function slide(p) {
  if (p.slide || p.stun > 0 || p.cd > 0 || p.down) return; const v = hyp(p.vx, p.vz), a = v > 2 ? Math.atan2(p.vz, p.vx) : p.yaw, b = Math.atan2(ball.z - p.z, ball.x - p.x), f = a + clamp(angD(a, b), -.5, .5), s = Math.max(7.4, v + 1.8);
  p.slide = { t: 0, hit: 0 }; p.yaw = f; p.vx = Math.cos(f) * s; p.vz = Math.sin(f) * s; p.cd = 1.3; p.stam = Math.max(0, p.stam - .04); ev('slide', { p, x: p.x, z: p.z });
}
function slides() {
  for (const p of P) {
    if (!p.slide || M.state !== 'play') continue;
    const fx = p.x + Math.cos(p.yaw) * .7, fz = p.z + Math.sin(p.yaw) * .7, ow = ball.owner;
    if (!p.slide.hit && ball.y < .6 && hyp(ball.x - fx, ball.z - fz) < .8 && !(ow && (ow.hold > 0 || ow.immune > 0 && ow.team !== p.team))) {
      p.slide.hit = 1; if (ow && ow.team !== p.team) { M.stats[p.team].st++; ow.stun = .45; anim(ow, 'stumble'); }
      const s = hyp(p.vx, p.vz) * .9 + 2; ball.owner = null; ball.last = p; ball.vx = Math.cos(p.yaw + rnd(-.4, .4)) * s; ball.vz = Math.sin(p.yaw + rnd(-.4, .4)) * s; ball.vy = 1.6; p.kcd = .5; M.recv = null; predict(); ev('steal', { p, x: ball.x, z: ball.z });
    }
    for (const o of foes(p)) {
      if (o.down || o.immune > 0 || hyp(o.x - fx, o.z - fz) > .62) continue;
      if (p.slide.hit) { if (Math.random() < .5) { o.stun = .4; anim(o, 'stumble'); } p.slide.hit = 2; continue; }
      foul(p, o); return;
    }
  }
}
function foul(p, o) {
  o.down = 1.3; p.slide = null; p.stun = .6; const behind = Math.abs(angD(o.yaw, p.yaw)) < 1; const d = dirOf(o.team);
  const card = behind && Math.random() < .6; if (card) p.card++; const red = card && HU && !HU.soft && !p.gk && (p.card > 1 || Math.random() < .06); if (red) (M.gone = M.gone || []).push(p);
  ev('foul', { p, o, x: o.x, z: o.z, card, red });
  const pen = o.x * d > HX - BOX && Math.abs(o.z) < BOXW; dead(pen ? 'pen' : 'fk', o.team, o.x, o.z, red ? 'CARTAO VERMELHO' : card ? 'CARTAO AMARELO' : '');
}

// ---------- DOMÍNIO ----------
function take(p) {
  if (HU && p.hu && M.ctx !== p.hu) return asHuman(p.hu, () => take(p));
  const b = ball, rel = hyp(b.vx - p.vx, b.vz - p.vz), from = b.last, lat = b.kind === 'throw' && from && from !== p && from.team === p.team;
  if (M.off.includes(p)) { offCall(p); return; }
  if (from && from !== p && from.team === p.team && (b.kind === 'pass' || b.kind === 'thru' || b.kind === 'lob')) M.stats[p.team].ok++;
  M.off = []; M.shot = null; M.recv = null; b.owner = p; b.last = p; b.kind = ''; b.s = 0; b.top = 0; b.hot = 0; b.desv = null;
  b.over = null; if (HU) { for (const h of HU) if (h.p.team !== p.team) h.s.buf = null; } else if (p.team === 1) M.buf = null; M.ownT = M.clockT || 0; for (const o of foes(p)) o.eng = 0;      // respiro ao dominar
  // primeiro toque: bola forte em pé ruim escapa mais
  const q = clamp(from && from.team === p.team ? (rel - 8) / 22 : (rel - 5) / 16, 0, 1) * (1.3 - p.ctl), a = Math.atan2(p.wz || Math.sin(p.yaw), p.wx || Math.cos(p.yaw)) + gauss() * q * 1.1, s = 1.2 + q * 5;
  b.vx = p.vx * .9 + Math.cos(a) * s; b.vz = p.vz * .9 + Math.sin(a) * s; b.vy = b.y > .5 ? -1 : q * 2; if (b.y > .9) b.y = .9;
  p.touchT = .16; p.sinceT = 0; p.think = rnd(.3, .7); p.tcd = .3; p.back = p.sai = null; if (lat && !isHuman(p) && !p.gk) { const pr = pressure(p); if (pr < 2.6 && Math.random() < .65) { p.back = from; p.think = rnd(.12, .3); } else p.sai = { q: from, at: M.clockT }; }      // apertado: devolve de pé para quem bateu. Livre: sai jogando
  if (hyp(p.vx, p.vz) < 4) anim(p, 'control');
  if (p.team === 0 && !CFG.watch && !p.gk) { ctl(p); }
  ev('control', { p, x: b.x, y: b.y, z: b.z, rel });
  if (isHuman(p) && M.buf) { const f = M.buf; M.buf = null; if (M.clockT - f.at < 1.1) f.fn(p); }
}
const airOf = p => { const b = HU ? p.hu && (M.ctx === p.hu ? M.buf : p.hu.s.buf) : isHuman(p) && M.buf; return b && b.k === 'K' && b.air ? 1 + b.two : 0; };
function pickups() {
  const b = ball; if (b.owner || M.state !== 'play' || b.inNet) return;
  let best = null, bd = 9; const sp = hyp(b.vx, b.vz);
  for (const p of P) {
    const ab = airOf(p); if (ab === 2 && b.y > 1.75) continue;      // voleio: espera a bola descer
    if (p.kcd > 0 || p.stun > .1 || p.down || p.slide || p.dive || b.over === p && b.y > .8 || b.y > 1.3 && !ab && lateralNoPe(p)) continue;     // depois da lambreta espera a bola cair no pé
    const d = dist(p, b); let r = 0;
    if (p.gk && inOwnBox(p) && b.y < 2.6) r = .8; else if (b.y < .7) r = .66; else if (b.y < 1.5) r = .5; else if (b.y < 2.55 + p.y * .4) r = .62;
    if (!MG && !p.gk && isHuman(p) && b.y < 1.3 && sp < 11 && b.kind !== 'shot') r += .24;      // bola solta ao alcance do pé de quem joga: domina
    if (M.recv === p) r += .12; if (ab === 2 && b.y > .35) r = 1.1; if (ab === 1 && b.y > .95 && b.y < 2.6 + p.y * .4) r = .95;
    if (d < r && d / r < bd) { bd = d / r; best = p; }
  }
  if (!best) return; if (HU && best.hu) return asHuman(best.hu, () => pickup(best, sp)); pickup(best, sp);
}
// chute que acerta o adversário: não dá para dominar, rebate para o lado do corpo em que pegou.
// Em cheio abre muito e perde força; de raspão só desvia e segue rápido. Só bola já fraca (menos de 11 m/s) pode ser dominada
function chuteNoCorpo(p, sp) {
  const b = ball, de = b.last; if (b.kind !== 'shot' || !de || de.team === p.team || b.y > p.y + 1.85) return false;
  const rel = hyp(b.vx - p.vx, b.vz - p.vz); if (Math.random() > (rel - 7) / 4) return false;
  const c = (b.vx * (b.z - p.z) - b.vz * (b.x - p.x)) / (sp || 1), k = clamp(Math.abs(c) / .6, 0, 1), f = clamp((rel - 11) / 18, 0, 1);
  const a = Math.atan2(b.vz, b.vx) + (Math.abs(c) < .08 ? Math.random() < .5 ? -1 : 1 : sgn(c)) * (lerp(1.95, .6, k) + rnd(-.25, .25)), s = sp * lerp(.38, .6, k) * rnd(.85, 1.12);
  b.vx = Math.cos(a) * s; b.vz = Math.sin(a) * s; b.vy = rnd(.4, 1.8) + f * rnd(.5, 2.8); b.s = b.top = 0; b.kind = ''; b.hot = 0; b.last = p; b.desv = { de, p, at: M.clockT || 0 };
  p.kcd = .6; M.recv = null; M.shot = null; M.off = []; predict(); ev('block', { x: b.x, y: b.y, z: b.z }); return true;
}
function pickup(p, sp) {
  const b = ball, air = airOf(p);
  if (p.gk && inOwnBox(p)) return gkTouch(p, sp);
  if (air && isHuman(p)) { if (air === 2 && b.y > .35) return volley(p); if (air === 1 && b.y > .95) return header(p); }
  if (chuteNoCorpo(p, sp)) return;
  if (b.y >= 1.5) return header(p);
  const rel = hyp(b.vx - p.vx, b.vz - p.vz), mate = b.last && b.last.team === p.team && M.recv === p;
  if (M.off.includes(p)) return offCall(p);
  if (!mate && rel > 12 && Math.random() < clamp((rel - 11) / 13, .1, .88)) {       // bateu no corpo e desviou
    const a = Math.atan2(b.vz, b.vx) + Math.PI + rnd(-1.5, 1.5), s = sp * rnd(.2, .42); b.vx = Math.cos(a) * s; b.vz = Math.sin(a) * s; b.vy = rnd(.5, 3.4); b.last = p; b.kind = ''; b.s = 0; p.kcd = .4; M.recv = null; M.shot = null; M.off = []; predict(); ev('block', { x: b.x, y: b.y, z: b.z }); return;
  }
  take(p);
}
// voleio: corpo no ar, perna na altura da bola, chute forte sem deixar cair
function volley(p) {
  const b = ball; if (M.off.includes(p)) return void offCall(p);
  const z = miraChute(M.buf && M.buf.z); M.buf = null; b.y = clamp(b.y, .75, 1.6); if (p.y <= 0) { p.y = .2; p.vy = 1.6; }
  ev('volley', { p, x: b.x, y: b.y, z: b.z }); doShot(p, rnd(.6, .9), z, false, 'volley'); p.anim = 'volley'; p.at = ANIM_T.volley * .5; if (!HU) M.vol = .34;
}
function header(p) {
  const d = dirOf(p.team), b = ball, gd = hyp(HX * d - p.x, p.z); if (M.off.includes(p)) return void offCall(p);
  const low = b.y < 1.45; p.vy = low ? 1 : 2.6; if (p.y <= 0) p.y = .01; if (!low) b.y = Math.max(b.y, 1.7); ev('head', { p, hum: isHuman(p) && M.buf && M.buf.k === 'K', x: b.x, y: b.y, z: b.z });
  const hb = isHuman(p) && M.buf;
  if (hb ? hb.k === 'K' : gd < 13 && Math.abs(p.z) < 11 && !(rival(p) && Math.abs(p.z) > (HX * d - p.x) * d * .95 + 1)) { const z = isHuman(p) ? miraChute(M.buf && M.buf.z) : null; M.buf = null; return doShot(p, rnd(.4, .9), z, false, true); }
  const q = hb ? pickMate(p, IN.x, IN.z, 'pass') : T[p.team].filter(q => q !== p && !q.gk && dist(p, q) < 20 && dist(p, q) > 3).sort((x, y) => score(y) - score(x))[0];
  function score(q) { return Math.min(room(q, p.team), 8) + (q.x - p.x) * d * .25 - dist(p, q) * .2; }
  M.buf = null;
  if (q) { const D = dist(p, q), a = Math.atan2(q.z - p.z, q.x - p.x) + gauss() * .12, r = Math.min(13, 4 + D * .62); kick(p, Math.cos(a) * r, 1.5, Math.sin(a) * r, { kind: 'pass', anim: 'head', q }); M.recv = q; if (p.team === 0 && !CFG.watch) ctl(q); }
  else kick(p, d * 11, 4, rnd(-4, 4), { kind: 'clear', anim: 'head' });
}

// ---------- GOLEIRO ----------
const inOwnBox = p => { const d = dirOf(p.team); return -p.x * d > HX - BOX && Math.abs(p.z) < BOXW && -ball.x * d > HX - BOX - .5; };
// jeito do pulo: 0 = duas mãos embaixo, 1 = duas mãos no alto, 2 = mão trocada (só o braço de cima vai na bola alta e espalma)
const pulo = d => { d.m = (d.ay || 0) > 1.15 ? Math.random() < .42 ? 2 : 1 : 0; return d; };
function gkTouch(p, sp) {
  const b = ball, l = LV(p), troca = p.dive && p.dive.m === 2 && sp > 6; if (!p.dive && b.y > 1.7 && p.y <= 0) { p.vy = 2; p.y = .01; }      // bola alta: sobe para buscar
  if (b.last && b.last.team !== p.team && b.kind === 'shot') M.stats[b.last.team].on++;
  if (troca || p.dive && p.dive.m === 3 && sp > 9 || sp > 21 / (2 - l.gk) && Math.random() < .75 || sp > 15 && p.dive && Math.random() < .6) {          // espalma
    const d = dirOf(p.team), s = sp * rnd(.25, .4); if (!parryOut(p, b, d)) { b.vx = d * s * rnd(.2, .8); b.vz = (sgn(b.z - p.z + rnd(-.2, .2))) * s; b.vy = rnd(1.5, 4); } b.s = 0; b.top = 0; b.last = p; b.kind = ''; b.hot = 0; p.kcd = .5; M.shot = null; M.recv = null; M.off = []; predict(); ev('save', { p, x: b.x, y: b.y, z: b.z, big: 1 }); anim(p, 'save'); return;
  }
  M.off = []; M.shot = null; M.recv = null; b.owner = p; b.last = p; b.kind = ''; b.s = b.top = 0; b.hot = 0; p.hold = 1.5; b.vx = b.vy = b.vz = 0; ev('save', { p, x: b.x, y: b.y, z: b.z });
  if (p.dive) { p.dive.t = Math.max(p.dive.t, .7); p.dive.ok = 1; p.vx *= .3; p.vz *= .3; p.hold = 1.9; }        // encaixe no mergulho: abraça a bola no chão e levanta
}
// parte das espalmadas vai para fora: por cima do travessão ou pela linha de fundo, longe da trave (vira escanteio)
function parryOut(p, b, d) {
  if (Math.random() > .12) return false; const gl = -HX * d, t = (Math.abs(b.x - gl) + .4) / 5.5, side = sgn(b.z - p.z) || (Math.random() < .5 ? -1 : 1);
  if (b.y > 1.4) { const vy = rnd(6.5, 8), y = b.y + vy * t - GRAV / 2 * t * t; if (y > GH + .7) { b.vx = -d * 5.5; b.vy = vy; b.vz = side * rnd(0, 1.5); return true; } }
  const vz = side * rnd(9, 12), z = b.z + vz * t; if (Math.abs(z) > GW / 2 + .9 && Math.abs(z) < HZ - 1) { b.vx = -d * 5.5; b.vz = vz; b.vy = rnd(.6, 1.8); return true; }
  return false;
}
function keeper(p, dt) {
  const d = dirOf(p.team), gx = -HX * d, b = ball, l0 = LV(p), l = M.shot && M.shot.p && !p.hu && rival(M.shot.p) ? { ...l0, gk: l0.gk * .92 } : l0;
  if (b.owner === p) {
    if (p.hold > 0) {
      p.hold -= dt; go(p, d, -p.z * .1, false, p.x * d < -HX + BOX - 3 ? .35 : 0); p.face = d > 0 ? 0 : Math.PI;
      if (p.hold <= 0) { p.hold = .001; distribute(p); }
    } else { go(p, d, 0, false, .5); p.think -= dt; if (p.think < 0 || pressure(p) < 5) distribute(p); }
    return;
  }
  if (p.dive) return diveSave(p);
  const s = M.shot; if (querX(p, s)) return saidaX(p);
  if (s && s.team !== p.team && !b.owner) {
    s.t += dt; let at = null; for (const q of b.path) if ((q.x - p.x) * d <= .15) { at = q; break; }
    if (at && s.t > s.react) {
      if (Math.abs(at.z) < GW / 2 + 1.1 && at.y < GH + .7) {
        if (s.mis == null) { const far = s.p ? hyp(s.x0 - gx, s.z0) : 12, e = clamp(1.25 - far * .025, .5, 1.1) / l.gk / l.gk * (s.col ? 0.9 : s.fen ? 1 + clamp((far - 11) / 9, 0, 1) * .7 : 1); s.mis = gauss() * e; s.miy = gauss() * e * .5; }      // leitura do chute: de longe ele enxerga melhor
        const dz = at.z + s.mis - p.z, need = Math.abs(dz), lead = clamp(.3 + (need - 1.4) * .14, .3, .58);
        if (need < .65 && at.y < 2) { go(p, 0, dz, false, .6); p.face = d > 0 ? 0 : Math.PI; return; }
        if (at.t < lead || s.pen) { const sp = clamp((need - 1.1) / Math.max(.12, at.t), .2, 5.4 * l.gk); p.dive = pulo({ t: 0, rx: clamp(need - sp * at.t, .25, 1.75), dir: sgn(dz), hi: at.y > 1.2, ay: clamp(at.y + s.miy, .25, 2.3) }); p.vx = 0; p.vz = sgn(dz) * sp; if (at.y > 1.1) { p.vy = 2.8; p.y = .02; } p.yaw = d > 0 ? 0 : Math.PI; ev('dive', { p, x: p.x, z: p.z }); return; }
        const bk = hyp(s.x0 - gx, s.z0) > 18 ? gx + d * .5 - p.x : 0; go(p, bk, clamp(need - .9, 0, 1.5) * sgn(dz), false, clamp(Math.max(need - .9, Math.abs(bk)), 0, 1)); p.face = d > 0 ? 0 : Math.PI; return;
      }
    } else { const bk = hyp(s.x0 - gx, s.z0) > 18 && s.t > s.react ? gx + d * .5 - p.x : 0; go(p, bk, 0, false, clamp(Math.abs(bk), 0, 1)); p.face = d > 0 ? 0 : Math.PI; return; }
  }
  const o = b.owner;
  if (!o && M.state === 'play') {        // sai na bola solta dentro da área
    const me = reach(p, b.path), bx = -b.x * d;
    if (me && -me.x * d > HX - BOX && Math.abs(me.z) < BOXW && bx > HX - BOX - 14) { let f = 9; for (const q of foes(p)) { const r = reach(q, b.path); if (r) f = Math.min(f, r.t); } if (me.t < f + (M.buf && M.buf.air ? -.25 : .05)) return goTo(p, me.x, me.z, true, .1); }
  }
  if (o && o.team !== p.team && !o.immune && M.state === 'play') {        // atacante com a bola na área, perto: sai nos pés dele
    const ox = -o.x * d, inBox = ox > HX - BOX - .5 && Math.abs(o.z) < BOXW, near = dist(p, o);
    const cover = T[p.team].some(q => q !== p && !q.gk && -q.x * d > ox - .3 && dist(q, o) < 2);
    if (inBox && (near < 6 || !cover && hyp(o.x - gx, o.z) < BOX)) {
      goTo(p, o.x + o.vx * .2, o.z + o.vz * .2, true, 0); p.face = Math.atan2(b.z - p.z, b.x - p.x);
      if (dist(p, b) < 1.35 && b.y < 1 && inOwnBox(p) && Math.random() < .2) { o.stun = .4; gkTouch(p, 5); }
      return;
    }
  }
  let adv = 1.2; const bd = hyp(b.x - gx, b.z);
  if (bd > 40) adv = CFG.size === 11 ? 11 : 6; else if (bd < 24) adv = clamp(5.2 - bd * .1, 1, 4.4);
  if (o && o.team !== p.team && bd < 15 && !T[p.team].some(q => q !== p && -q.x * d > -o.x * d - .5 && dist(q, o) < 5)) adv = Math.min(bd - 1.2, 8);   // cara a cara: fecha o ângulo
  const a = Math.atan2(b.z, b.x - gx); goTo(p, gx + Math.cos(a) * adv, clamp(Math.sin(a) * adv, -GW / 2 + .4, GW / 2 - .4), bd < 15, .15); p.face = Math.atan2(b.z - p.z, b.x - p.x);
  if (o && o.team !== p.team && !o.immune && dist(p, b) < 1.15 && b.y < 1 && inOwnBox(p) && Math.random() < .18) { o.stun = .4; gkTouch(p, 5); }
}
// ---------- SAÍDA EM X: atacante chegando muito perto, o goleiro cresce na frente dele com braços e pernas abertos ----------
function querX(p, s) {
  if (MG || HU && HU.soft || p.dive || p.cd > 0 || p.stun > 0 || M.state !== 'play' || !inOwnBox(p) || ball.y > 1.2) return false;
  const d = dirOf(p.team), o = ball.owner, D = dist(p, ball); if ((ball.x - p.x) * d < .3) return false;
  if (o) { const v = hyp(o.vx, o.vz), e = dist(p, o) || 1; return o.team !== p.team && !(o.immune > 0) && D < 1.9 && (!!o.arm || v > 1.5 && ((p.x - o.x) * o.vx + (p.z - o.z) * o.vz) / e / v > .85); }      // vem reto para cima dele ou já arma o chute; se está contornando, ele vai na bola
  if (!s || s.team === p.team || s.pen || s.t <= .03 || D > 4 || hyp(s.x0 - p.x, s.z0 - p.z) > 4.5 || (p.x + HX * d) * d < 1.6) return false;      // chute à queima-roupa com ele já fora do gol
  const v = hyp(ball.vx, ball.vz) || 1, t = D / v; return Math.abs(ball.vx * (p.z - ball.z) - ball.vz * (p.x - ball.x)) / v < 1.15 && ball.y + ball.vy * t - GRAV / 2 * t * t < 1.15;      // só se a bola passa ao alcance do X; senão pula normal
}
function saidaX(p) {
  const a = Math.atan2(ball.z - p.z, ball.x - p.x), v = Math.min(3.4, hyp(p.vx, p.vz) + 1.2);
  p.dive = { t: 0, dir: 0, m: 3, rx: 0, ay: .8, w: rnd(.3, .9) };      // w: umas saídas fecham mais o gol que outras
  p.yaw = a; p.vx = Math.cos(a) * v; p.vz = Math.sin(a) * v; p.cd = 2; ev('dive', { p, x: p.x, z: p.z });
}
function salvaX(p) {
  const b = ball, o = b.owner, c = Math.cos(p.yaw), n = Math.sin(p.yaw), dx = b.x - p.x, dz = b.z - p.z, f = dx * c + dz * n, l = Math.abs(dz * c - dx * n), k = clamp(.65 + p.dive.t * 3.5, .65, 1) * (p.dive.w || 1) * Math.min(1.08, LV(p).gk);
  if (p.kcd > 0 || M.state !== 'play' || p.dive.t > .62 || o && (o.team === p.team || o.immune > 0) || f < -.3 || f > .65 || l > 1.4 * k || b.y > (l < .4 ? 1.7 : 1.15)) return;      // por cima, por fora ou no drible ele é batido
  if (o) { o.stun = .4; b.owner = null; } gkTouch(p, o ? 5 : hyp(b.vx, b.vz));
}
function diveSave(p) {
  if (p.dive.m === 3) return salvaX(p);
  const b = ball; if (b.owner || p.kcd > 0 || M.state !== 'play') return; const k = clamp(p.dive.t / .3, 0, 1);
  const hx = p.x, hz = p.z + p.dive.dir * lerp(Math.min(.4, p.dive.rx), p.dive.rx, k), hy = lerp(1.1 + p.y, p.dive.ay, k);
  const t = clamp(((b.z - p.z) * (hz - p.z) + (b.y - .7) * (hy - .7)) / ((hz - p.z) ** 2 + (hy - .7) ** 2), 0, 1), cz = lerp(p.z, hz, t), cy = lerp(.6, hy, t);
  if (Math.abs(b.x - hx) < .6 && hyp(b.z - cz, b.y - cy) < (p.dive.rad || .5 * Math.min(1.08, LV(p).gk))) gkTouch(p, hyp(b.vx, b.vz));
}
function distribute(p, gkick) {
  const d = dirOf(p.team); let best = null, bs = 1;
  const tight = T[1 - p.team].some(o => dist(o, p) < 10), long = Math.random() < (gkick ? .45 : .3) + (tight ? .25 : 0);
  if (!long) for (const q of T[p.team]) { if (q === p) continue; const D = dist(p, q); if (D > 34 || D < 5) continue; const s = lane(p.x, p.z, q.x, q.z, p.team, 14) * 2 + Math.min(room(q, p.team), 9) * .16 - D * .01; if (s > bs) { bs = s; best = q; } }
  ball.y = 0; p.hold = 0;
  if (best) doPass(p, best.x - p.x, best.z - p.z); else longKick(p);
}
// chutão: bola longa pelo alto na direção do mais adiantado
function longKick(p) {
  const d = dirOf(p.team), b = ball, F = T[p.team].filter(q => q !== p && !q.gk).sort((a, c) => (c.x - a.x) * d)[0];
  const tx = F ? F.x + d * 3 : b.x + d * HX * .95, tz = F ? F.z * .8 : rnd(-HZ * .4, HZ * .4), L = clamp(hyp(tx - b.x, tz - b.z), HX * .6, HX * 1.25);
  const a0 = Math.atan2(tz - b.z, tx - b.x), a = a0 + gauss() * errOf(p, a0) * 1.4, el = .6, r = lobSpeed(L, el); M.stats[p.team].ps++; b.y = 0;
  kick(p, Math.cos(a) * r.v * Math.cos(el), r.v * Math.sin(el), Math.sin(a) * r.v * Math.cos(el), { kind: 'lob', top: -.02, tx: b.x + Math.cos(a0) * L, tz: b.z + Math.sin(a0) * L, q: F });
  M.recv = F || null; if (F && p.team === 0 && !CFG.watch) ctl(F);
}

// ---------- IA ----------
// lateral: sem ninguém colado, quem recebe espera a bola descer e domina com o pé; marcado em cima, disputa no alto
const lateralNoPe = p => ball.kind === 'throw' && M.recv === p && pressure(p) > 1.3;
function reach(p, path, top = lateralNoPe(p) ? 1 : 2.1) {           // primeiro ponto do caminho da bola que o jogador alcança
  const sp = topSpeed(p, true); for (const q of path) { if (q.y > top) continue; if (hyp(q.x - p.x - p.vx * .12, q.z - p.z - p.vz * .12) < sp * Math.max(0, q.t - .12) + .4) return q; }
  return null;
}
function shape(p) {
  const d = dirOf(p.team), att = possTeam() === p.team, bx = ball.x * d, n = CFG.size;
  let x = p.bx * HX * .62 + bx * .62 + (att ? 7 : -5) + (M.sty ? { def: -4, eq: 0, of: 4 }[M.sty[p.team]] || 0 : 0), z = p.bz * HZ * (att ? .88 : .66) + ball.z * (att ? .16 : .34);
  if (p.bx < -.5) x = Math.min(x, att ? bx - 9 : Math.max(bx - 11, -HX + 9 + (p.bx + .72) * 8));
  if (att && p.bx > .2) x = Math.max(x, Math.min(bx + 11, HX - 9));
  if (att && OFS()) x = Math.min(x, lastLine(p.team) - 1.2);
  return { x: clamp(x, -HX + 4, HX - 5) * d, z: clamp(z, -HZ + 2, HZ - 2) };
}
function possTeam() { return ball.owner ? ball.owner.team : M.recv ? M.recv.team : ball.last ? ball.last.team : 0; }
function teamAI(dt) {
  const own = ball.owner;
  for (let t = 0; t < 2; t++) {
    const att = possTeam() === t, d = dirOf(t), L = T[t].filter(p => !p.gk);
    const free = L.filter(p => p.stun <= 0 && !p.down && !p.hu);
    // chute do adversário no ar: a bola que já passou é do goleiro. O zagueiro só corta se der para alcançar na frente da pequena área; senão segura a posição e espera o rebote
    const tiro = !own && !MG && M.shot && M.shot.team !== t && ball.kind === 'shot' && hyp(ball.vx, ball.vz) > 8, naFrente = q => q.x * d > -HX + 5.5;
    const rota = tiro ? ball.path.slice(0, (ball.path.findIndex(q => !naFrente(q)) + 1 || ball.path.length + 1) - 1) : ball.path;
    // linha da zaga: quem não está no bote não afunda até o goleiro. Segura na altura da área e só recua junto com a bola (0 = sem limite: bola na linha de fundo)
    const fundoB = HX + ball.x * d, linha = !MG && !att && OFS() ? clamp(Math.min(BOX * .95, fundoB - 3.5), 0, BOX) : 0;
    let chase = [];
    if (!own) { if (M.recv && M.recv.team === t) chase = [M.recv]; const r = free.map(p => [p, (reach(p, rota) || { t: tiro ? 99 : 5 + dist(p, ball) / 8 }).t]).filter(a => a[1] < 99).sort((a, b) => a[1] - b[1]); for (const [p] of r) { if (chase.length >= 1) break; chase.push(p); } }
    else if (!att && own.gk && inOwnBox(own)) chase = [];        // goleiro com a bola: ninguém encosta
    else if (!att) {                   // pressiona quem está mais perto pelo lado do gol
      const K = M.apt || (M.apt = []), r = free.map(p => [p, dist(p, own) + ((p.x - own.x) * d > .5 ? 3 : 0) - (K[t] === p ? 1.5 : 0)]).sort((a, b) => a[1] - b[1]).map(a => a[0]); chase = r.slice(0, 2); K[t] = r[0];      // quem já está no bote continua nele: os dois não ficam se revezando
    }
    for (const p of T[t]) {
      if (p.gk && M.kv && M.kv.kc && M.kv.gk === p) continue;       // na cobrança, alguém está no lugar do goleiro
      if (p.gk) { if (HU ? !(p.hu && gkHuman(p, dt)) : M.ctrl !== p || CFG.watch) keeper(p, dt); continue; }
      if (p.slide || p.skill || p.down || p.stun > 0) continue;
      if (isHuman(p)) continue;
      if (MG && mgAI(p, dt)) continue;
      if (own === p) { aiCarry(p, dt); continue; }
      const i = chase.indexOf(p), humanPress = t === 0 && !CFG.watch && M.ctrl && chase.includes(M.ctrl) ? 1 : 0;
      if (!own && i >= 0) { const q = reach(p, rota) || ball.path[ball.path.length - 1]; goTo(p, q.x, q.z, true, .12); continue; }
      if (tiro) { const rx = Math.max(p.x * d, -HX + 7); go(p, rx * d - p.x, 0, false, clamp((rx - p.x * d) / 2, 0, .8)); p.run = null; p.face = Math.atan2(ball.z - p.z, ball.x - p.x); continue; }
      if (own && !att && (i === 0)) { aiPress(p, own, d, dt); continue; }
      const batido = !!own && (p.x - own.x) * d > .5;
      if (own && !att && i === 1 && firme(p, own) && !batido && (chase[0].x - own.x) * d > .5 && dist(p, own) < 9) { aiPress(p, own, d, dt); continue; }      // só sai da cobertura para o bote se o primeiro foi batido: um aperta, o outro cobre
      if (own && !att && i === 1) { const gx = -HX * d, a = Math.atan2(-own.z, gx - own.x), lz = batido ? sgn(p.z - own.z) * 4.5 : 0; const cb = MG ? 7 : clamp(hyp(gx - own.x, own.z) * .52, 2.5, 7), ab = MG || batido ? 0 : clamp((21 - hyp(gx - own.x, own.z)) / 7, 0, 1) * 3 * (own.z > 0 ? -1 : 1); goTo(p, own.x + Math.cos(a) * cb, clamp(own.z + Math.sin(a) * cb + lz + ab, -HZ + 1, HZ - 1), batido || dist(p, own) > 13 || firme(p, own) && hyp(own.vx, own.vz) > 5, .5);      // o batido volta por fora, sem colar em quem o driblou; a cobertura recua no ritmo da jogada
        p.face = Math.atan2(ball.z - p.z, ball.x - p.x); continue; }
      const s = shape(p); p.runCd -= dt * (own && own !== p && own.team === p.team && ajuda(own) && own.sprint ? 2.5 : 1);      // gente correndo com a bola: os companheiros arrancam mais
      if (att) {
        if (p.run) {
          p.run.t -= dt; if (p.run.t <= 0 || (own && own === p)) p.run = null;
          else if (p.run.tx != null) { goTo(p, p.run.tx, p.run.tz, true, .3); continue; }
          else { const line = lastLine(t) - .4, over = OFS() && !p.run.risk && p.x * d > line; go(p, over ? -.2 * p.run.dx : p.run.dx, p.run.dz + (over ? sgn(p.run.dz || 1) * .6 : 0), !over); if (Math.abs(p.z) > HZ - 2.5) p.run.dz *= -1; if (p.x * d > HX - 5) p.run = null; continue; }
        }
        const ahead = own && (p.x - own.x) * d;
        if (own && p.runCd <= 0 && p.bx > -.5 && ahead > -8 && ahead < 26) { p.runCd = rnd(2.5, 6) * (p.bx > .2 ? .8 : 1.5); p.run = { t: rnd(1.3, 2.3), dx: d, dz: clamp(-p.z / HZ * .4 + rnd(-.45, .45), -.6, .6), risk: OFS() && Math.random() < RISK }; continue; }
        if (own && dist(p, own) < 7) { const a = Math.atan2(p.z - own.z, p.x - own.x); s.x = own.x + Math.cos(a) * 9; s.z = clamp(own.z + Math.sin(a) * 9, -HZ + 2, HZ - 2); }   // abre espaço
        const lin = OFS() ? lastLine(t) - 1.2 : HX; if (s.x * d > lin) s.x = lin * d;   // nunca se posiciona na frente da linha
        goTo(p, s.x, s.z, dist(p, s) > 9 || OFS() && p.x * d > lastLine(t), .8);
      } else {
        p.run = null; let m = null, md = CFG.size === 11 ? 10 : 8; for (const o of foes(p)) { if (o.gk || o === own) continue; const q = hyp(o.x - s.x, o.z - s.z); if (q < md) { md = q; m = o; } }
        if (m) { const a = Math.atan2(-m.z, -HX * d - m.x), g = (-m.x * d > HX - 26 ? 1.3 : 3); s.x = lerp(s.x, m.x + Math.cos(a) * g, .75); s.z = lerp(s.z, m.z + Math.sin(a) * g, .75); }
        if (own && !own.gk) { const e = hyp(s.x - own.x, s.z - own.z), R = 5; if (e < R) { const a = e > .1 ? Math.atan2(s.z - own.z, s.x - own.x) : Math.atan2(-own.z, -HX * d - own.x); s.x = own.x + Math.cos(a) * R; s.z = clamp(own.z + Math.sin(a) * R, -HZ + 2, HZ - 2); } }   // quem não está no bote guarda distância da bola
        if (own && own.gk) { const e = hyp(s.x - own.x, s.z - own.z), R = 11; if (e < R) { const a = e > .1 ? Math.atan2(s.z - own.z, s.x - own.x) : (d > 0 ? Math.PI : 0); s.x = own.x + Math.cos(a) * R; s.z = clamp(own.z + Math.sin(a) * R, -HZ + 2, HZ - 2); } }   // abre na frente do goleiro
        if (linha) s.x = Math.max(s.x * d, -HX + linha) * d;
        goTo(p, s.x, s.z, dist(p, s) > 5, .6); if (dist(p, s) < 3) p.face = Math.atan2(ball.z - p.z, ball.x - p.x);
      }
    }
  }
}
// FINALIZAÇÃO DO RIVAL (doShot, aiCarry, header, keeper): chuta como os companheiros de quem joga, nunca melhor que gente.
// Entra para o meio, evita chute de longe e sem ângulo; a nota de chute (fin) continua decidindo a pontaria
// ---------- CARRINHO DO RIVAL: último recurso ----------
const rival = p => !MG && !isHuman(p) && (HU ? HU.some(h => h.p && h.p.team !== p.team) : !CFG.watch && p.team === 1);
// imagina o carrinho: 1 = chega na bola, -1 = acerta o jogador antes, 0 = não alcança
function preveCarrinho(p, o) {
  const v = hyp(p.vx, p.vz), a = v > 2 ? Math.atan2(p.vz, p.vx) : p.yaw, f = a + clamp(angD(a, Math.atan2(ball.z - p.z, ball.x - p.x)), -.5, .5), c = Math.cos(f), n = Math.sin(f);
  let s = Math.max(7.4, v + 1.8), x = p.x, z = p.z; const vx = (o.vx + ball.vx) / 2, vz = (o.vz + ball.vz) / 2;
  for (let t = .033; t < .5; t += .033) {
    s *= Math.pow(.18, .033); x += c * s * .033; z += n * s * .033; const fx = x + c * .7, fz = z + n * .7;
    if (hyp(ball.x + vx * t - fx, ball.z + vz * t - fz) < .62) return 1;
    if (hyp(o.x + o.vx * t - fx, o.z + o.vz * t - fz) < .74) return -1;
  }
  return 0;
}
function carrinhoRival(p, o, d, db, dt) {
  if (p.cd > 0 || o.immune > 0 || o.hold > 0 || ball.y > .5 || db > 3.2 || (M.clockT || 0) < Math.max(p.slT || 0, M.slT && M.slT[p.team] || 0)) return false;
  if (-o.x * d > HX - BOX - .5 && Math.abs(o.z) < BOXW + 1) return false;                     // na área não arrisca o pênalti
  if (-o.vx * d < 3.5 || (p.x - o.x) * d < .2) return false;                                  // só se foi batido e o atacante dispara para o gol
  if (T[p.team].some(q => q !== p && !q.gk && !q.down && q.stun <= 0 && (o.x - q.x) * d > 1 && dist(q, o) < 7)) return false;   // tem cobertura: não precisa
  const r = preveCarrinho(p, o), q = clamp((p.def - .36) / .5, 0, 1); if (!r) return false;
  if (r < 0 && (p.card || Math.random() > dt * (1 - q) * .2)) return false;                   // só o zagueiro ruim erra a leitura e arrisca a falta
  if (r > 0 && Math.random() > .2 + q * .15) { p.slT = (M.clockT || 0) + 4; return false; }    // decide uma vez por jogada: ou vai, ou continua correndo atrás
  p.slT = (M.clockT || 0) + 8; (M.slT || (M.slT = []))[p.team] = (M.clockT || 0) + 20; slide(p); return true;      // no máximo um carrinho do time a cada 20 s
}
// JOGADOR LARGADO: gente com a bola no pé e sem mandar nenhum comando. Passado esse tempo o rival para de cercar, contorna o corpo e toma a bola
const LARGOU = 1.5, largado = o => !MG && isHuman(o) && ball.owner === o && !(o.hold > 0) && (M.semCmd || 0) > LARGOU;
function contaLargado(dt) {
  const o = ball.owner, quieto = o && isHuman(o) && hyp(o.wx, o.wz) < .3 && !o.skill && !o.arm && !(M.charge >= 0 && M.ctrl === o) && !(o.hu && o.hu.s.charge >= 0);
  M.semCmd = quieto && M.semP === o ? (M.semCmd || 0) + dt : 0; M.semP = o;
}
function tomaLargado(p, o) {
  const f = Math.atan2(ball.z - o.z, ball.x - o.x), g = angD(f, Math.atan2(p.z - o.z, p.x - o.x)), volta = Math.abs(g) > .9;
  // do outro lado do corpo: dá a volta por fora; do lado da bola: vai nela
  const b = volta ? f + g - sgn(g) * .8 : f + g * .3, R = volta ? 1.25 : .95; goTo(p, o.x + Math.cos(b) * R, o.z + Math.sin(b) * R, dist(p, o) > 3, .05);
  if (dist(p, o) < 4) p.face = Math.atan2(ball.z - p.z, ball.x - p.x);
}
function aiPress(p, o, d, dt) {
  if (!isHuman(p) && largado(o)) return tomaLargado(p, o);
  const mu = muro(p, o), l0 = LV(p), l = mu ? { ...l0, rest: l0.rest * (1 - mu * .25), wait: l0.wait * (firme(p, o) ? 0.95 - mu * 0.05 : 1), steal: l0.steal * (1 + mu * .2) } : l0;   // zagueiro bom reage antes, mas não encosta cedo (senão é ultrapassado)
  const gx = -HX * d, a = Math.atan2(-o.z, gx - o.x), D = dist(p, o), db = dist(p, ball); p.think -= dt; const riv = rival(p);
  if (riv && carrinhoRival(p, o, d, db, dt)) return;
  if (!isHuman(p)) {                   // cerca primeiro, ataca a bola depois
    const since = (M.clockT || 0) - (M.ownT || 0), danger = -o.x * d > HX - BOX - 4;      // perto do gol dele aperta antes
    if (D < l.gap + 1.2) p.eng = (p.eng || 0) + dt * (danger ? 1.8 : 1); else if (D > 7) p.eng = 0;
    if (since < l.rest || (p.eng || 0) < l.wait) {
      const g = l.gap * (danger ? .75 : 1), cor = mu > 0 && hyp(o.vx, o.vz) > 5, ld = .3 + (cor ? mu * .05 : 0), tx = o.x + o.vx * ld + Math.cos(a) * g, tz = o.z + o.vz * ld + Math.sin(a) * g;
      const past = (o.x - p.x) * d < -.6;                                                   // já passou por ele: aí é corrida
      if (D < g + 1.6 && !past) { const ex = tx - p.x, ez = tz - p.z, e = hyp(ex, ez); const cola = (cor || o.sprint) && firme(p, o), junto = (p.x - o.x) * -d < 1.2; go(p, e < .3 ? 0 : ex, ez, cola, clamp(e / (cola ? 1.2 : 2), .2, cola ? junto ? 1 : 0.62 + mu * 0.05 : cor ? .8 + mu * .1 : .8)); }      // recua de costas, mais devagar que quem vem correndo
      else goTo(p, tx, tz, past || since > l.rest && (D > 9 || hyp(o.vx, o.vz) > 5.5), .35);
       if (D < 6 && hyp(o.vx, o.vz) < 5) p.face = Math.atan2(ball.z - p.z, ball.x - p.x); p.think = Math.max(p.think, .1); return;
    }
    if (p.eng > l.wait + 1.1) p.eng = l.wait * .35;                                        // tentou e não tirou: recua e cerca de novo
  }
  const k = D > 5 ? .55 : .25; let tx = o.x + o.vx * k + Math.cos(a) * 1.25, tz = o.z + o.vz * k + Math.sin(a) * 1.25;
  if (p.think <= 0 && db < 1.75 && o.hold <= 0) {
    p.think = (riv ? rnd(.8, 1.5) : rnd(.45, .95)) / l.steal;
    if (riv ? (db < 1.45 && (M.clockT || 0) > (p.btT || 0) && Math.random() < (dist(o, ball) > .95 ? .7 : .35)) : dist(o, ball) > .95 || Math.random() < .5) { p.btT = (M.clockT || 0) + 2.5; lunge(p); return; }      // rival: poucos botes, e só perto da bola; no resto do tempo cerca em pé
  }
  if (!riv && p.think <= 0 && db < 2.6 && db > 1.4 && p.x * d > o.x * d + .4 && Math.random() < .012 * l.steal && -o.x * d < HX - BOX) { slide(p); return; }
  if (p.think < .12 && D < 2) { tx = ball.x; tz = ball.z; }
  if (o.sprint && D < 4 && firme(p, o)) { const ex = tx - p.x, ez = tz - p.z; go(p, ex, ez, true, clamp(hyp(ex, ez) / .8, .3, 1)); }      // na corrida não freia ao chegar perto da bola
  else goTo(p, tx, tz, D > 2.6 || hyp(o.vx, o.vz) > 5, .1); if (D < 3 && hyp(o.vx, o.vz) < 4) p.face = Math.atan2(ball.z - p.z, ball.x - p.x);
}
// companheiro humano pediu a bola: quem está com ela toca se der
function answer(p) {
  const c = M.call, q = c.p, w = M.clockT - c.t; if (w > 2 || q.down) { M.call = null; return false; } if (w < .22 || p.skill || p.stun > 0) return false;
  if (c.k === 'L') { const pt = thruPoint(p, q); if (pt && pt.sc > 1.2) { M.call = null; doThru(p, 0, 0, { q, pt }); return true; } }
  const D = dist(p, q), ln = lane(ball.x, ball.z, q.x, q.z, p.team, 14); if (D < 2.5 || D > 45) return false;
  if (c.k === 'I' || ln < .15 && D > 12) { M.call = null; M.force = q; doLob(p, q.x - p.x, q.z - p.z); return true; } if (ln < .15) return false;
  M.call = null; M.force = q; doPass(p, q.x - p.x, q.z - p.z); return true;
}
// goleiro humano: anda e pula quando quiser; sem mexer, ele se posiciona sozinho
function gkHuman(p, dt) {
  const h = p.hu; if (M.kv && M.kv.gk === p) return true;
  if (ball.owner === p && p.hold > 0) { p.hold -= dt * .25; if (p.hold <= .05) return false; go(p, h.x, h.z, false, .6); const d = dirOf(p.team); if (-(p.x + p.vx * .1) * d < HX - BOX + 1 && p.wx * d > 0) p.wx = 0; p.face = hyp(h.x, h.z) > .2 ? Math.atan2(h.z, h.x) : d > 0 ? 0 : Math.PI; return true; }
  if (p.dive) { diveSave(p); return true; } if (hyp(h.x, h.z) < .25) return false; go(p, h.x, h.z, h.sprint, hyp(h.x, h.z)); if (dist(p, ball) < 25) p.face = Math.atan2(ball.z - p.z, ball.x - p.x); return true;
}
function gkDive(p) {
  if (p.dive || p.stun > 0 || p.cd > 0 || !inOwnBoxP(p)) return; if (querX(p, M.shot)) return saidaX(p); const d = dirOf(p.team); let at = null; if (!ball.owner) for (const q of ball.path) if ((q.x - p.x) * d <= .15) { at = q; break; }
  const dir = Math.abs(IN.z) > .3 ? sgn(IN.z) : sgn((at ? at.z : ball.z) - p.z || 1), need = at && sgn(at.z - p.z || 1) === dir ? Math.abs(at.z - p.z) : 1.8, left = at ? Math.max(.12, at.t) : .5, sp = clamp((need - 1.1) / left, .6, 5);
  p.dive = pulo({ t: 0, rx: clamp(need - sp * Math.min(left, .5), .5, 1.7), dir, ay: at ? clamp(at.y, .3, 2.2) : .8, rad: .52 }); p.vx = 0; p.vz = dir * sp; p.cd = 1.3; if (p.dive.ay > 1.1) { p.vy = 2.8; p.y = .02; } p.yaw = d > 0 ? 0 : Math.PI; ev('dive', { p, x: p.x, z: p.z });
}
const inOwnBoxP = p => -p.x * dirOf(p.team) > HX - BOX && Math.abs(p.z) < BOXW;
function aiCarry(p, dt) {
  const d = dirOf(p.team), gx = HX * d, l = LV(p), D = hyp(gx - p.x, p.z), pr = pressure(p); p.think -= dt;
  if (M.call && M.call.p.team === p.team && M.call.p !== p && answer(p)) return;
  if (p.back && p.think <= 0) {       // recebeu o lateral apertado: toca de volta com o pé para quem bateu
    const q = p.back, e = dist(p, q); p.back = null; if (T[p.team].includes(q) && !q.down && e > 2.5 && e < 20 && lane(ball.x, ball.z, q.x, q.z, p.team, 13) > .4) { M.force = q; return doPass(p, q.x - p.x, q.z - p.z); }
  }
  if (p.think <= 0) {
    p.think = rnd(.25, .5) * (l.react / .24); const ang = Math.abs(Math.atan2(p.z, (gx - p.x) * d));
    const block = lane(ball.x, ball.z, gx, 0, p.team, 40);
    const riv = rival(p), sv = (D < 11 ? 1 : D < 15 ? riv ? .95 : .7 : D < 17 ? riv ? .4 : .7 : D < 25 ? riv ? .05 : .24 : 0) * (ang < (riv ? .75 : .9) ? 1 : riv ? .12 : .25) * (.35 + block);
    if (Math.random() < sv && hyp(p.vx, p.vz) < 9) { const c = D > 10 && D < 22 && Math.random() < .35; return doShot(p, riv ? clamp(D / 40 + rnd(.28, .42), .4, .8) : clamp(D / 34 + rnd(.15, .4), .25, .92), null, c); }
    // enfiada para quem está arrancando
    if (Math.random() < .55) for (const q of T[p.team]) {
      if (q === p || q.gk || q.bx < -.5 || (q.x - p.x) * d < -3 || dist(p, q) > 32 || offSeen(q)) continue;
      const pt = thruPoint(p, q); if (pt && pt.sc > (rival(p) ? 3.2 : 2.9) && (pt.x - p.x) * d > 5) return doThru(p, 0, 0, { q, pt });
    }
    const n = nearest(foes(p), p, o => o.stun <= 0);
    if (n && dist(n, p) < 2.7 && Math.abs(angD(p.yaw, Math.atan2(n.z - p.z, n.x - p.x))) < 1 && Math.random() < l.skill * .6) { const r = Math.random(), s = Math.random() < .5 ? -1 : 1; if (startSkill(p, r < .3 ? 'pedalada' : r < .55 ? 'corte' : r < .75 ? 'elastico' : r < .88 ? 'vaca' : r < .93 ? 'chapeu' : 'roleta', r > .3 && r < .75 ? s : r >= .93 ? s * 1.2 : 0)) return; }
    let best = null, bs = pr < 1.9 ? 1.1 : pr < 3.5 ? 1.85 : 2.55;
    for (const q of T[p.team]) {
      if (q === p || offSeen(q)) continue; const e = dist(p, q); if (e < 4 || e > 34) continue;
      const s = lane(ball.x, ball.z, q.x, q.z, p.team, 14) * 1.5 + clamp((q.x - p.x) * d, -14, 20) * .05 + Math.min(room(q, p.team), 7) * .09 - (q.gk ? 1 : 0) - Math.abs(e - 13) * .01 + rnd(-.15, .15) - (Math.abs(angD(p.yaw, Math.atan2(q.z - p.z, q.x - p.x))) > 2 ? .35 : 0) - (p.sai && p.sai.q === q && M.clockT - p.sai.at < 3 ? 1.1 : 0);
      if (s > bs) { bs = s; best = q; }
    }
    if (best) return doPass(p, best.x - p.x, best.z - p.z);
    if (Math.abs(p.z) > HZ * .55 && D < 26 && (gx - p.x) * d < 17 && Math.random() < .4) return doLob(p, d * .3, -sgn(p.z));
  }
  // conduz para o gol desviando de quem fecha
  let vx = d, vz = (clamp(p.z, -GW, GW) * .4 - p.z) / Math.max(8, D) * (D < 30 ? rival(p) ? 2.4 : 1.5 : .3);
  for (const o of foes(p)) { const dx = o.x - p.x, dz = o.z - p.z, e = hyp(dx, dz); if (e > 7 || dx * d < -1) continue; const k = (7 - e) / 7; vz -= sgn(dz || rnd(-1, 1)) * k * 1.5; vx -= d * k * .3; }
  if (Math.abs(p.z) > HZ - 3) vz -= sgn(p.z) * 1.2; if ((gx - p.x) * d < 5) { vx *= .2; vz = -sgn(p.z); }
  go(p, vx, vz, pr > 2.4 && (gx - p.x) * d > 8);
}

// ---------- JOGADOR HUMANO ----------
const WIND = .27;       // na força automática o chute arma este tempinho: dá para mirar e dar o 2º toque (colocado)
const mine = () => ball.owner && ball.owner === M.ctrl;
const coming = () => !ball.owner && M.state === 'play' && M.ctrl && (M.recv === M.ctrl || dist(M.ctrl, ball) < 6 || ball.last && ball.last.team === hTeam() && ball.land && ball.y > 1 && dist(M.ctrl, ball.land) < 8) && !(M.recv && M.recv.team !== hTeam());
function act(k, p, pw, z) {
  if (k === 'K' && M.curl) p.arm = { k: M.curl, t: M.curl === 1 ? 0 : ARMA[2], T: ARMA[M.curl], fim: M.curl === 1 ? .4 : .3 }; else p.arm = null;      // a barra cheia fica um instante depois da batida
  if (k !== 'K') M.ultP = M.clockT;
  const t = M.set && M.set.type === 'throw'; p.skill = null; if (p.hold > 0) ball.y = 0; if (CFG.assist || pw === undefined) pw = k === 'K' && !t ? autoPow(p, M.curl === 1) : undefined;
  if (t) return doLob(p, IN.x, IN.z, true, pw);
  if (k === 'J') doPass(p, IN.x, IN.z, pw); else if (k === 'L') doThru(p, IN.x, IN.z, null, pw); else if (k === 'I') doLob(p, IN.x, IN.z, false, pw);
  else if (k === 'K') doShot(p, pw, miraChute(z), M.curl);
}
// o: now = chuta já, curl = colocado, np = não espera 2º toque, pad = controle, x/z = lado do arrasto
const SKILL_KEY = { SP: 1, PEN: 1, PED: 1, LAM: 1 };
function press(k, o = {}) {
  if (ONL && !M.ctx) return ONL.cmd('p', k, o);
  if (M && M.kv && !CFG.watch && (!M.kv.shot || kvMeu())) return kvPress(k, o);
  if (!M || CFG.watch) return; IN.held[k] = 1; const p = M.ctrl; if (!p) return;
  if ((k === 'J' || k === 'L' || k === 'I') && !MG && M.clockT - (M.ultP ?? -9) < .35) return;       // aperto repetido do mesmo passe: não vira outro passe de quem recebe
  if (mirando()) { if (k === 'J') { if (M.t > .3 && !M.cn.run) M.cn.run = { t: 0, k: 'J' }; } else if ((k === 'K' || k === 'L' || k === 'I') && !o.fen && !M.cn.run && M.cn.ck < 0 && M.t > .3) { M.cn.ck = 0; M.cn.k = k; } return; }
  const can = mine() && (M.state === 'play' || ((M.state === 'set' || M.state === 'kickoff') && M.taker === p)), thr = M.set && M.set.type === 'throw' && M.state === 'set';
  if (can && (p.stun <= 0 || k === 'J' || k === 'L' || k === 'I')) {       // trombando com a bola no pé ainda dá para passar
    if (k === 'SL') return; if (SKILL_KEY[k]) return M.state === 'play' ? dribble(p, k, o) : undefined;
    if (M.state === 'kickoff' && k === 'K' || CFG.assist && M.state !== 'play' && M.t < (k === 'K' ? .3 : .12)) { if (k !== 'K') M.quer = { k, t: M.clockT }; return; }
    if (k === 'K' && p.arm && !p.arm.fim) return;      // já está armando
    if (k === 'K' && !thr && (o.fen || o.curl && CFG.assist)) return armar(p, o.fen ? 2 : 1, o.z);
    if (k === 'K' && !thr && o.now && CFG.assist) { M.pend = null; M.charge = -1; M.curl = o.curl ? 1 : 0; act(k, p, undefined, o.z); M.curl = 0; return; }
    if (k === 'K' && !thr && !o.np && (M.pend || M.charge >= 0 && M.ck === 'K')) { M.pend = null; if (CFG.assist) return armar(p, 1, o.z); M.curl = 1; M.charge = 0; return; }     // 2º toque: colocado
    M.pend = null; if (CFG.assist && (k !== 'K' || thr)) { M.charge = -1; return act(k, p); }
    M.charge = 0; M.ck = k; M.curl = o.curl ? 1 : 0; return;
  }
  if ((k === 'L' || k === 'I') && !MG && CFG.assist && !coming() && !(ball.owner && ball.owner !== p && ball.owner.team === p.team)) M.quer = { k, t: M.clockT };       // apertou um instante antes de ter a bola: sai assim que ela chegar no pé
  if (M.state !== 'play' || SKILL_KEY[k] || k === 'K' && M.shot && M.shot.team === hTeam()) return;
  if (k === 'SL') { if (p.gk) return gkDive(p); if (!(ball.owner && ball.owner.team === hTeam())) { if (p.stun > 0) M.wantSl = M.clockT; else slide(p); } return; }
  if (coming()) {            // de primeira: guarda o comando até a bola chegar. No alto, chute 1x = cabeçada, 2x = voleio
    const alta = ball.y > 1.1 || ball.vy > 3, two = k === 'K' && (o.fen ? alta : M.buf && M.buf.k === 'K') ? 1 : 0, air = k === 'K' && (two && M.buf.air || ball.y > 1.1 || ball.vy > 3) ? 1 : 0, c = two || o.curl ? 1 : 0;
    if (o.fen && !air) { M.charge = -1; M.buf = { k, at: M.clockT + .4, fn: q => armar(q, 2, o.z) }; return; }      // domina e já arma
    if (!CFG.assist && !air) { if (two) M.buf = null; M.charge = 0; M.ck = k; M.curl = c; return; }
    M.charge = -1; M.buf = { k, two, air, z: o.z, at: M.clockT + (air ? 2.8 : k === 'K' ? .4 : 1), fn: q => { M.curl = c; act(k, q, undefined, o.z); M.curl = 0; } }; return;
  }
  if (HU && ball.owner && ball.owner.team === p.team) { if (k !== 'K') { M.call = { p, k, t: M.clockT }; ev('call', { p, x: p.x, z: p.z }); } return; }       // pede a bola
  if (possTeam() === hTeam() && ball.owner) return; if (p.gk && k === 'K') return gkDive(p);
  if (k === 'K') { if (IN.sprint) slide(p); else if (!o.pad) lunge(p); }
  else if (k === 'J' && !HU && !(M.swT > 1)) { const n = nearest(T[0], ball, q => !q.down); if (n && n !== p && dist(n, ball) < dist(p, ball) - 3) switchP(); }       // marcar já passa para quem está mais perto
}
// teclado: espaço = penteada, 2x = lambreta. Celular e controle têm comando próprio para cada drible
function dribble(p, k, o) {
  const now = M.clockT, two = k === 'SP' && now - (M.lastSP ?? -9) < .36; M.lastSP = two ? -9 : now; M.charge = -1; M.pend = null;
  const kind = two || k === 'LAM' ? 'lambreta' : k === 'PED' ? 'pedalada' : 'penteada', r = kind === 'lambreta' ? 0 : sideOf(p, o.x ?? IN.x, o.z ?? IN.z);
  if (kind === 'lambreta' && p.skill && p.skill.kind === 'penteada') { p.skill = null; p.cd = 0; M.stats[p.team].dr--; }
  if (!startSkill(p, kind, r)) M.want = { k: kind, r, at: now };
}
function release(k, o = {}) {
  if (ONL && !M.ctx) return ONL.cmd('r', k, o);
  if (M && M.kv && (!M.kv.shot || kvMeu())) return kvRelease(k);
  IN.held[k] = 0; if (mirando()) { if (!M.cn.run && M.cn.ck >= 0 && k === M.cn.k) cnBate(clamp(M.cn.ck, .05, 1)); return; } if (CFG.assist || !M || k !== M.ck || M.charge < 0) return; const pw = clamp(M.charge, k === 'K' ? .05 : 0, 1), p = M.ctrl, curl = M.curl; M.charge = -1;
  if (mine() && (p.stun <= 0 || k !== 'K')) {
    if (k === 'K' && !curl && !o.np && pw < .24 && M.state === 'play') { M.pend = { t: .25, pw }; return; }       // toque curto: espera para ver se vem o segundo
    M.curl = curl; act(k, p, pw, o.z); M.curl = 0;
  } else if (coming()) M.buf = { k, at: M.clockT, fn: q => { M.curl = curl; act(k, q, pw, o.z); M.curl = 0; } };
}
// troca pedida por quem joga (só no jogo solto; no The Club cada um é preso ao próprio jogador): vai para o mais perto da bola,
// e apertando de novo em seguida passa para o próximo. Depois a troca automática espera 3 s para não desfazer a escolha
const podeTrocar = () => !HU && !ONL && !MG && !CFG.watch && !!M && !!M.ctrl && !M.kv && !M.over && (M.state === 'play' ? !mine() && !(M.recv && M.recv.team === 0) : (M.state === 'set' || M.state === 'kickoff') && M.taker !== M.ctrl);
function trocar() {
  if (!podeTrocar()) return false; const c = M.ctrl, S = M.trk && M.clockT - M.trk.at < 1.5 ? M.trk.v : [];
  const L = T[0].filter(p => !p.gk && p !== c && !p.down).sort((a, b) => dist(a, ball) - dist(b, ball)); if (!L.length) return false;
  let q = L.find(p => !S.includes(p)); if (!q) { S.length = 0; q = L[0]; }
  if (!S.includes(c)) S.push(c); M.trk = { at: M.clockT, v: S }; M.ctrl = q; M.swT = 3; M.charge = -1; M.buf = M.want = M.wantSl = null; ev('troca', { p: q, x: q.x, z: q.z }); return true;
}
function switchP() { const c = M.ctrl, q = T[0].filter(p => !p.gk && p !== c && !p.down).map(p => [p, dist(p, ball) + ((p.x - ball.x) * dirOf(0) > 1 ? 3 : 0)]).sort((a, b) => a[1] - b[1])[0]; if (q) { M.ctrl = q[0]; M.swT = 1; } }
// carrega a força (manual) ou só arma o chute (automática)
function charge(dt) {
  { const p = M.ctrl, a = p && p.arm;
    if (a && !a.fim) {
      if (!mine() || p.stun > 0 || p.down || p.skill) p.arm = null;
      else { if ((a.t += dt) >= a.T) { M.curl = a.k; act('K', p, undefined, a.z); M.curl = 0; } return; }
    } }
  if (M.quer) {
    const w = M.quer, e = M.clockT - w.t, p = M.ctrl;
    if (e > (IN.held[w.k] ? 1.4 : .6)) M.quer = null;
    else if (mine() && (M.state === 'play' || M.taker === p && M.t >= .12)) { M.quer = null; M.charge = -1; act(w.k, p); return; }
  }
  if (M.pend && (M.pend.t -= dt) <= 0) { const w = M.pend.pw; M.pend = null; if (mine() && M.ctrl.stun <= 0) { M.curl = 0; act('K', M.ctrl, w); } return; }
  if (M.charge < 0) return;
  if (!CFG.assist) { M.charge = Math.min(1, M.charge + dt / (M.ck === 'K' ? .85 : .75)); return; }
  M.charge += dt; if (M.charge < WIND && !M.curl) return; const p = M.ctrl, c = M.curl; M.charge = -1;
  if (mine() && p.stun <= 0) { M.curl = c; act('K', p); M.curl = 0; }
}
// BOLA EM DISPUTA: solta e a uma distância parecida (ou menor) da do rival, o jogador de quem joga também vai nela.
// Corre para onde a bola vai estar, como a IA faz; o direcional continua mandando se apontar para longe dela
function disputa(p, m) {
  if (MG || ball.owner || M.state !== 'play' || p.gk || p.kcd > 0 || M.recv && M.recv !== p && M.recv.team === p.team || ball.kind === 'shot' && ball.last && ball.last.team === p.team) return false;
  const q = reach(p, ball.path); if (!q || q.t > 1.8) return false;
  let r = 9; for (const o of foes(p)) { if (o.down || o.stun > .3) continue; const e = reach(o, ball.path); if (e) r = Math.min(r, e.t); } if (q.t > r + .35) return false;      // o rival chega bem antes: a escolha é de quem joga
  const dx = q.x - p.x, dz = q.z - p.z, e = hyp(dx, dz) || 1, bx = ball.x - p.x, bz = ball.z - p.z, be = hyp(bx, bz) || 1;
  if (m > .2 && Math.max((dx * IN.x + dz * IN.z) / e, (bx * IN.x + bz * IN.z) / be) < m * .35) return false;      // está indo para outro lado de propósito
  const w = m > .2 ? clamp(e / 12, .1, .45) : 0; go(p, dx / e + IN.x * w, dz / e + IN.z * w, e > 1 || IN.sprint, clamp(e / .8, .45, 1)); return true;
}
function human(dt) {
  const p = M.ctrl; if (!p || CFG.watch) return; if (M.swT > 0) M.swT -= dt;
  charge(dt); if (M.charge >= 0 && !mine() && !coming()) M.charge = -1; if (M.ctrl !== p) return;
  // troca sozinho para quem está mais perto quando o rival tem a bola
  if (!HU && M.state === 'play' && ball.owner && ball.owner.team === 1 && !(M.swT > 0) && dist(p, ball) > 13) switchP();
  if (!HU && M.state === 'play' && !ball.owner && !M.recv && !(M.swT > 0)) { const r = T[0].filter(q => !q.gk && !q.down).map(q => [q, (reach(q, ball.path) || { t: 9 }).t]).sort((a, b) => a[1] - b[1])[0]; if (r && r[0] !== p && r[1] < ((reach(p, ball.path) || { t: 9 }).t) - .35) { M.ctrl = r[0]; M.swT = .5; } }
  if (p.slide || p.skill || p.down || p.stun > 0) return;
  if (M.wantSl != null) { const ok = M.clockT - M.wantSl < .45; M.wantSl = null; if (ok && !(ball.owner && ball.owner.team === hTeam())) { slide(p); return; } }     // tropeçou: o carrinho sai assim que firmar
  const m = hyp(IN.x, IN.z);
  if (mine()) { if (M.want && M.clockT - M.want.at < .25) { if (startSkill(p, M.want.k, M.want.r)) M.want = null; } else M.want = null; go(p, IN.x, IN.z, IN.sprint && !(p.arm && p.arm.k === 2), p.arm && !p.arm.fim ? (p.arm.k === 2 ? .62 : .85) : M.charge >= 0 ? (M.ck === 'K' ? .75 : .92) : Math.max(.45, m)); return; }
  if (!ball.owner && M.buf && M.buf.air && M.buf.two && coming()) {       // voleio: chega embaixo da bola e salta na hora certa
    const q = reach(p, ball.path, 1.6) || ball.path[ball.path.length - 1], dx = q.x - p.x, dz = q.z - p.z, e = hyp(dx, dz);
    if (q.t < .32 && q.y > .3 && e < 1.6 && p.anim !== 'volley') { anim(p, 'volley'); p.vy = 2.9; p.y = .01; p.yaw = Math.atan2(-p.z, HX * dirOf(p.team) - p.x); if (!HU) M.vol = .62; ev('jump', { p, x: p.x, z: p.z }); }
    e < .2 ? go(p, 0, 0) : go(p, dx, dz, e > 2, clamp(e / 1.2, .3, 1)); return;
  }
  if (!ball.owner && (M.recv === p || M.buf && M.buf.air && coming()) || (m < .2 && coming())) {     // recebendo: vai sozinho na bola, e o direcional só ajusta
    const q = p.run && p.run.tx != null && ball.kind === 'thru' ? reach(p, ball.path) || { x: p.run.tx, z: p.run.tz } : reach(p, ball.path) || ball.path[ball.path.length - 1];
    const dx = q.x - p.x, dz = q.z - p.z, e = hyp(dx, dz) || 1, w = m > .3 ? clamp((e - 1.5) / 5, 0, .25) : 0; if (e < .25 && m < .2) go(p, 0, 0); else go(p, dx / e + IN.x * w, dz / e + IN.z * w, e > 2 || IN.sprint, clamp(e / 1.4, .3, 1)); return;
  }
  if (IN.held.J && ball.owner && ball.owner.team !== p.team) { aiPress(p, ball.owner, dirOf(p.team), dt); return; }
  if (disputa(p, m)) return;
  go(p, IN.x, IN.z, IN.sprint, m); if (!IN.sprint && ball.owner && dist(p, ball) < 6 && m > 0) p.face = Math.atan2(ball.z - p.z, ball.x - p.x);
}

// ---------- REGRAS ----------
const LABEL = { throw: 'LATERAL', corner: 'ESCANTEIO', goalkick: 'TIRO DE META', fk: 'FALTA', pen: 'PENALTI', off: 'IMPEDIMENTO' };
function dead(type, team, x, z, sub = '', ex) {
  if (M.state !== 'play') return; if (MG) return ev('out', { kind: type, team, x, z }); { const A = acrT(); if (type === 'fk' || type === 'pen') A.fouls++; else if (type === 'off') A.fouls += .5; else A.outs++; } M.state = 'dead'; M.t = type === 'throw' || type === 'goalkick' ? .75 : type === 'off' ? 2.5 : 1.35; M.off = []; M.shot = null; M.recv = null; M.buf = null; M.charge = -1; if (ball.owner) { ball.vx = ball.owner.vx; ball.vz = ball.owner.vz; } ball.owner = null;
  if (type === 'off') { const o = M.stats[1 - team]; o.of = (o.of || 0) + 1; } M.set = { type: type === 'off' ? 'fk' : type, team, x, z }; ev('whistle', { label: LABEL[type], sub, kind: type, team, z, ...ex });
}
// FALTA: a zaga segura uma linha (nunca dentro da pequena área) e quem ataca espera atrás dela, em posição legal
function linhaFalta() {
  const s = M.set, tk = M.taker; if (!OFS() || MG || !s || s.type !== 'fk' || !tk) return; const d = dirOf(tk.team), fundo = HX - ball.x * d;
  if (fundo < 30) { const L = HX - clamp(fundo - 9, 7.5, BOX + 1); for (const p of T[1 - tk.team]) if (!p.gk && !p.wl && p.x * d > L) p.x = (L - rnd(0, .5)) * d; }
  const l = lastLine(tk.team) - .7; for (const p of T[tk.team]) if (p !== tk && !p.gk && p.x * d > l) p.x = (l - rnd(0, 1.2)) * d;
}
function placeSet() {
  if (M.gone && M.gone.length) { P = P.filter(p => !M.gone.includes(p)); T = T.map(t => t.filter(p => !M.gone.includes(p))); M.gone = []; } clearH(); M.call = null;
  M.cn = null; const s = M.set, d = dirOf(s.team), def = 1 - s.team; let x = clamp(s.x, -HX + .4, HX - .4), z = clamp(s.z, -HZ + .3, HZ - .3);
  if (s.type === 'throw') z = sgn(z) * (HZ - .05); if (s.type === 'corner') { x = HX * d - .4 * d; z = sgn(z) * (HZ - .4); }
  if (s.type === 'goalkick') { x = -(HX - 5.5) * d; z = sgn(z) * 4; } if (s.type === 'pen') { x = (HX - (CFG.size === 11 ? 11 : 8)) * d; z = 0; }
  stopBall(x, z); ball.last = null;
  const deep = s.type === 'corner' || (s.type === 'fk' && x * d > HX - 26); ball.last = T[s.team][0];
  for (const p of P) {
    let q = shape(p); if (p.gk) q = { x: -HX * .97 * dirOf(p.team), z: 0 };
    else if (s.type === 'pen') q = { x: (HX - BOX - 2 - Math.abs(p.bx) * 8) * d, z: p.bz * HZ * .55 + (p.team ? 1.4 : -1.4) };
    else if (deep && (p.team === def || p.bx > -.4)) q = { x: (HX - rnd(4, 13)) * d, z: rnd(-9, 9) };
    if (p.team === def && !p.gk) { const m = s.type === 'throw' ? 4 : 9.2, e = hyp(q.x - x, q.z - z); if (e < m) { const a = Math.atan2(q.z - z, q.x - x); q.x = x + Math.cos(a) * m; q.z = z + Math.sin(a) * m; } }
    put(p, clamp(q.x, -HX + .5, HX - .5), clamp(q.z, -HZ + 1, HZ - 1));
  }
  const hk = HU && (s.type === 'pen' || s.type === 'fk' && (deep || hyp(HX * d - x, z) < 30)) && T[s.team].filter(p => p.hu && !p.gk).sort((a, b) => b.fin - a.fin)[0];       // falta perigosa e pênalti: quem é gente bate
  const hc = HU && s.type === 'corner' && T[s.team].filter(p => p.hu && !p.gk).sort((a, b) => b.ctl - a.ctl)[0];       // escanteio também é de quem é gente (o que passa melhor)
  const tk = hk || hc ? hk || hc : s.type === 'goalkick' ? T[s.team][0] : s.type === 'pen' || s.type === 'fk' && deep ? T[s.team].filter(p => !p.gk).sort((a, b) => b.fin - a.fin)[0] : nearest(T[s.team], ball);
  const a = s.type === 'throw' ? -sgn(z) * Math.PI / 2 : Math.atan2(-z, HX * d - x); rest(tk); tk.x = x - Math.cos(a) * .55; tk.z = z - Math.sin(a) * .55; tk.yaw = a;
  if (s.type === 'fk' && hyp(HX * d - x, z) < 30) { const w = T[def].filter(p => !p.gk).sort((p, q) => dist(p, ball) - dist(q, ball)).slice(0, CFG.size === 11 ? 4 : 2); w.forEach((p, i) => put(p, x + Math.cos(a) * 8.5 - Math.sin(a) * (i - 1.5) * .75, z + Math.sin(a) * 8.5 + Math.cos(a) * (i - 1.5) * .75)); }
  ball.owner = tk; ball.last = tk; M.taker = tk; M.state = 'set'; M.t = 0; M.wait = rnd(.8, 1.4); if (s.team === 0 && !CFG.watch && !tk.gk) ctl(tk); else if (!CFG.watch) ctl(nearest(T[0], ball, q => q !== tk));
  if (s.type === 'corner' && isHuman(tk)) cnAbre(tk); linhaFalta();
}
function takeSet(p) {
  const s = M.set, d = dirOf(p.team);
  if (M.state === 'kickoff') { const q = T[p.team].filter(q => q !== p && !q.gk).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (!q) { M.state = 'play'; M.set = null; return; } return doPass(p, q.x - p.x, q.z - p.z); }
  if (s.type === 'throw') { const nota = q => Math.min(room(q, p.team), 6) * .3 + lane(p.x, p.z, q.x, q.z, p.team, 12) * 3 - dist(p, q) * .08, f = T[p.team].filter(q => q !== p && !q.gk && !q.down && dist(p, q) > 3.5 && dist(p, q) < 18).sort((a, b) => nota(b) - nota(a))[0]; if (f) { M.force = f; return doLob(p, f.x - p.x, f.z - p.z, true); } }      // lateral: procura o mais livre
  if (s.type === 'throw') return doLob(p, (nearest(T[p.team], p, q => q !== p && dist(p, q) > 4) || { x: p.x + d * 4 }).x - p.x, -sgn(p.z) * 6, true);
  if (s.type === 'pen') { doShot(p, rnd(.35, .75), Math.random() < .5 ? -1 : 1, false); if (M.shot) M.shot.pen = 1; return; }
  if (s.type === 'corner') return cross(p, d);
  if (s.type === 'fk' && hyp(HX * d - p.x, p.z) < 27) return doShot(p, rnd(.5, .7), null, true);
  if (s.type === 'goalkick') return distribute(p, true);
  return aiFree(p);
}
function aiFree(p) { const q = T[p.team].filter(q => q !== p && !q.gk).sort((a, b) => lane(p.x, p.z, b.x, b.z, p.team, 13) * 5 - dist(p, b) * .1 - lane(p.x, p.z, a.x, a.z, p.team, 13) * 5 + dist(p, a) * .1)[0] || T[p.team][0]; doPass(p, q.x - p.x, q.z - p.z); }
// ---------- ESCANTEIO DE GENTE ----------
// A bolinha amarela marca onde a bola deve cair. O direcional leva a bolinha, que fica sempre escapando para o lado aberto (para longe do gol);
// segurar o botão enche a força, e a força certa depende da distância: no verde cai na bolinha, menos cai antes, mais passa do ponto
const MIRA = { vel: 8.5, abre: [1.4, 1.9, 2.4], enche: 1.15, folga: .07, alto: 1.5 };
const RECUO = 2, CORRE = .5;      // quem bate fica 2 m atrás da bola e corre meio segundo
function corrida(p, a, u, dt) { const e = u * u * (1.6 - .6 * u), L = lerp(RECUO, .5, e), ox = p.x, oz = p.z; p.x = ball.x - Math.cos(a) * L; p.z = ball.z - Math.sin(a) * L; p.yaw = a; if (u > 0) { p.vx = (p.x - ox) / dt; p.vz = (p.z - oz) / dt; p.ph = (p.ph + dt * 2.1) % 1; if (u > .8 && p.anim !== 'kick') anim(p, 'kick'); } }
const cnMax = () => HZ * 1.72, cnIdeal = c => hyp(c.x - ball.x, c.z - ball.z) / cnMax();
const mirando = () => !!(M && M.cn && M.state === 'set' && M.taker && M.taker === M.ctrl);
function cnAbre(tk) { const d = dirOf(tk.team); M.cn = { x: (HX - Math.min(7, BOX * .7)) * d, z: -sgn(ball.z), ck: -1, k: null, t: 0, f: rnd(0, 6) }; }
function cnStep(dt) {
  const c = M.cn, p = M.taker, d = dirOf(p.team); if (c.run) { c.run.t += dt; const u = clamp(c.run.t / CORRE, 0, 1); corrida(p, Math.atan2(c.z - ball.z, c.x - ball.x), u, dt); if (u >= 1) { p.vx *= .3; p.vz *= .3; if (c.run.k) { M.cn = null; IN.x = IN.z = 0; act(c.run.k, p); } else cnChuta(c.run.pw); } return; } c.t += dt; const foge = MIRA.abre[HU ? 1 : CFG.level] * (1 + .4 * Math.sin(c.t * 1.9 + c.f));
  c.x = clamp(c.x * d + (IN.x * d * MIRA.vel - foge) * dt, HX - BOX - 7, HX - 1.2) * d; c.z = clamp(c.z + IN.z * MIRA.vel * dt, -HZ * .5, HZ * .5);
  corrida(p, Math.atan2(c.z - ball.z, c.x - ball.x), 0, dt);
  if (c.ck >= 0 && (c.ck += dt / MIRA.enche) >= 1) return cnBate(1); if (c.t > 12) cnBate(cnIdeal(c) * rnd(.88, 1.12));      // demorou demais: sai sozinho
}
const cnBate = pw => { const c = M.cn; if (!c.run) { c.run = { t: 0, pw }; if (c.ck >= 0) c.ck = pw; } };
function cnChuta(pw) {
  const c = M.cn, p = M.taker, b = ball, d = dirOf(p.team), D = hyp(c.x - b.x, c.z - b.z), q = pw / cnIdeal(c), k = Math.abs(q - 1) < MIRA.folga ? 1 : clamp(q, .4, 1.5), a0 = Math.atan2(c.z - b.z, c.x - b.x), L = D * k, el = .6, s = -sgn(b.z) * d * .12;      // efeito aberto
  let a = a0, v = lobSpeed(L, el).v; const tx = b.x + Math.cos(a0) * L, tz = b.z + Math.sin(a0) * L;
  for (let i = 0; i < 7; i++) {      // acerta a batida para a bola passar no ponto na altura da cabeça, já contando a curva
    const w = { x: b.x, y: .02, z: b.z, vx: Math.cos(a) * v * Math.cos(el), vy: v * Math.sin(el), vz: Math.sin(a) * v * Math.cos(el), s, top: 0 }; let t = 0; while (t < 5) { t += .02; stepB(w, .02); if (w.vy < 0 && w.y <= MIRA.alto) break; }
    a -= angD(a0, Math.atan2(w.z - b.z, w.x - b.x)); v *= Math.pow(L / Math.max(1, hyp(w.x - b.x, w.z - b.z)), .6);
  }
  M.cn = null; M.stats[p.team].ps++; kick(p, Math.cos(a) * v * Math.cos(el), v * Math.sin(el), Math.sin(a) * v * Math.cos(el), { kind: 'lob', noOff: 1, tx, tz, s });
  const r = nearest(T[p.team], { x: tx, z: tz }, o => o !== p && !o.gk && !o.down); if (r && hyp(r.x - tx, r.z - tz) < 9) { M.recv = r; if (p.team === 0 && !CFG.watch) ctl(r); }
}
function cross(p, d) { const L = hyp(HX * d - 8 * d - p.x, p.z), a = Math.atan2(-p.z + rnd(-3, 3), HX * d - rnd(6, 10) * d - p.x), r = lobSpeed(L, .6); M.stats[p.team].ps++; kick(p, Math.cos(a) * r.v * Math.cos(.6), r.v * Math.sin(.6), Math.sin(a) * r.v * Math.cos(.6), { kind: 'lob', noOff: 1, tx: p.x + Math.cos(a) * L, tz: p.z + Math.sin(a) * L, s: sgn(p.z) * d * .12 }); }
function lines() {
  const b = ball; if (b.inNet) { netBall(); return; } if (M.state !== 'play') return;
  if (Math.abs(b.x) > HX) {
    const sx = sgn(b.x), az = Math.abs(b.z), r = .17, px = b.x - b.vx * DT;
    if (Math.abs(px) <= HX) {
      const post = Math.abs(az - GW / 2) < r && b.y < GH + .1, bar = Math.abs(b.y - GH) < r && az < GW / 2;
      if (post || bar) { b.owner = null; b.x = sx * (HX - .05); b.vx *= -.62; if (post) b.vz = -b.vz * .5 + sgn(b.z) * (az < GW / 2 ? -3 : 3) * Math.random(); else b.vy = b.y < GH ? -Math.abs(b.vy) - 1.5 : Math.abs(b.vy) + 2; b.kind = ''; b.s = 0; M.shot = null; predict(); ev('post', { x: b.x, y: b.y, z: b.z }); return; }
      if (az < GW / 2 && b.y < GH) return goal(sx);
    }
    const att = dirOf(0) === sx ? 0 : 1, last = b.last ? b.last.team : att;
    return last === att ? dead('goalkick', 1 - att, b.x, b.z) : dead('corner', att, b.x, b.z);
  }
  if (Math.abs(b.z) > HZ + .1) dead('throw', b.last ? 1 - b.last.team : 0, b.x, b.z);
}
function netBall() { const b = ball, D = 1.75, sx = b.inNet; if (Math.abs(b.x) > HX + D) { if (Math.abs(b.vx) > 3) ev('net', { x: b.x, y: b.y, z: b.z, v: Math.abs(b.vx), sx }); b.x = sx * (HX + D); b.vx *= -.12; b.vz *= .3; b.vy *= .3; } if (Math.abs(b.z) > GW / 2 - .1) { b.z = sgn(b.z) * (GW / 2 - .1); b.vz *= -.2; } if (b.y > GH - .1) { b.y = GH - .1; b.vy = -1; } if (Math.abs(b.x) < HX + .25) { b.x = sx * (HX + .25); b.vx = 0; } }
function goal(sx) {
  const t = dirOf(0) === sx ? 0 : 1, b = ball;
  if (MG) { b.inNet = sx; b.owner = null; M.shot = null; M.recv = null; ev('goal', { team: t, p: b.last || T[t][0], x: b.x, y: b.y, z: b.z, v: hyp(b.vx, b.vz) }); return; }
  M.score[t]++; b.inNet = sx; b.owner = null; const dv = b.desv && b.desv.p === b.last && b.desv.de.team === t && (M.clockT || 0) - b.desv.at < 4; if (dv) b.last = b.desv.de;      // desviou na zaga e entrou: gol de quem chutou
  const own = b.last && b.last.team !== t; const sc = b.last; if (b.kind === 'shot' || dv) M.stats[t].on++;
  M.state = 'goal'; acrT().goals++; M.t = 0; M.scorer = own ? T[t].slice().sort((a, c) => dist(a, b) - dist(c, b))[0] : sc; M.shot = null; M.recv = null; M.charge = -1; M.concede = 1 - t; M.slow = .9;
  ev('goal', { team: t, p: M.scorer, own, x: b.x, y: b.y, z: b.z, v: hyp(b.vx, b.vz) });
}
function celebrate(dt) {
  const s = M.scorer, t = s.team, cx = sgn(ball.inNet) * (HX - 5), cz = sgn(s.z || 1) * (HZ - 4);
  for (const p of P) { if (p.slide || p.dive) continue; if (p === s) { goTo(p, cx, cz, true, 1); if (M.t > .5) p.anim = 'cele', p.at = 0; } else if (p.team === t && !p.gk) { goTo(p, s.x + Math.cos(p.id) * 1.6, s.z + Math.sin(p.id * 2) * 1.4, true, .8); if (dist(p, s) < 4) { p.anim = 'cele'; p.at = 0; } } else { go(p, 0, 0); if (p.team !== t && M.t > .4) { p.anim = 'sad'; p.at = 0; } } }
}
// ---------- ENTRADA EM CAMPO: os dois times saem do túnel em fila e alinham no meio-campo (11,5 s) ----------
const tunLonge = () => (MEDIDAS[estilo()].fx - 30) / PZ;      // no estádio olímpico o túnel fica depois da pista: metros a mais
const WALK_T = 11.5, WALK_GO = 7.9;
let INTRO = 0;       // segundos mostrando o mosaico da arquibancada antes de os times saírem do túnel (só em jogo decisivo)
function walkout() {
  stopBall(0, 0); M.state = 'walk'; M.t = -INTRO; M.taker = null; M.set = null; M.wz = -HZ * .3;
  for (const t of [0, 1]) {       // quem sai na frente vai para a ponta da fila; todos no mesmo passo, chegam juntos
    const n = T[t].length, sd = t ? 1 : -1, z0 = -HZ - 10.3 - tunLonge(), L = T[t].map((p, i) => [i * 1.7, sd * (1.15 + (n - 1 - i) * 1.3)]), v = clamp(Math.max(...L.map(([q, sx]) => M.wz - z0 + q + Math.abs(sx - sd * .85))) / WALK_GO, 2.2, 7.5);
    T[t].forEach((p, i) => { const [q, sx] = L[i]; put(p, sd * .85, z0, { x: sd * .85, z: 0 }); p.wk = { sx, sd, ph: 0, v, wait: q / v }; });      // saem do túnel um atrás do outro
  }
}
function walkStep(dt) {
  if (M.t < 0) return;      // a câmera ainda está na torcida
  const zL = M.wz;
  for (const p of P) {
    const w = p.wk; if (!w) { go(p, 0, 0); body(p, dt); continue; }
    if (w.wait > 0) { w.wait -= dt; p.wx = p.wz = 0; body(p, dt); continue; }
    const tx = w.ph === 0 ? w.sd * .85 : w.sx, tz = zL, ex = tx - p.x, ez = tz - p.z, e = hyp(ex, ez);
    if (w.ph === 0 && p.z > zL - .45) w.ph = 1;
    if (w.ph === 1 && hyp(w.sx - p.x, zL - p.z) < .2) { w.ph = 2; p.x = w.sx; p.z = zL; }
    if (w.ph === 2 || e < .01) { p.wx = p.wz = 0; p.sprint = false; } else { p.sprint = false; p.wx = ex / e * w.v; p.wz = ez / e * w.v; }
    if (w.ph === 2) { p.vx = p.vz = 0; p.x = w.sx; p.z = zL; p.face = Math.PI / 2; }      // no lugar dele: parado, alinhado e de frente para a câmera
    body(p, dt);
  }
  if (M.t >= WALK_T) { for (const p of P) p.wk = null; kickoff(0); }
}
function step() {
  const dt = DT; M.clockT = (M.clockT || 0) + dt; M.t += M.state === 'dead' ? 0 : dt;
  if (M.state === 'walk') return walkStep(dt);
  for (const p of P) if (p.arm && (p.arm.fim ? (p.arm.t = Math.min(p.arm.T, p.arm.t + dt), p.arm.fim -= dt) <= 0 : ball.owner !== p)) p.arm = null;
  if ((M.state === 'dead' || M.state === 'set' || M.state === 'goal') && !MG) acrT().stop += dt;      // tempo parado vira acréscimo
  if (M.state === 'play') { M.clock += dt; M.stats[possTeam()].pos += dt; if (!ball.owner && (M.pt = (M.pt || 0) - dt) <= 0) { predict(); M.pt = .07; } }
  if (M.kv && M.state === 'set') return kvSet(dt);
  if (M.state === 'kickoff' || M.state === 'set') {
    if (HU && M.taker.hu && M.ctx !== M.taker.hu) return asHuman(M.taker.hu, () => setStep(dt)); return setStep(dt);
  }
  return liveStep(dt);
}
function setStep(dt) {
    const p = M.taker, hum = isHuman(p); for (const q of P) go(q, 0, 0); p.vx = p.vz = 0; ball.vx = ball.vz = 0;
    if (hum && M.cn) { cnStep(dt); if (M.state === 'play') return; for (const q of P) if (q !== p) body(q, dt); return; } M.cn = null;
    if (hum && hyp(IN.x, IN.z) > .3) { const a = Math.atan2(IN.z, IN.x); p.yaw += clamp(angD(p.yaw, a), -.1, .1); p.x = ball.x - Math.cos(p.yaw) * .55; p.z = ball.z - Math.sin(p.yaw) * .55; }
    if (M.set && M.set.type === 'throw') { ball.y = 2; }
    if (hum) { charge(dt); if (M.state === 'play') return; }
    if (M.set && M.set.type === 'corner' && !hum) { const w = Math.max(M.wait || .9, .8), a = Math.atan2(-ball.z, (HX - 8) * dirOf(p.team) - ball.x); corrida(p, a, clamp((M.t - w + CORRE) / CORRE, 0, 1), dt); }      // a máquina também pega distância
    if (hum ? M.t > (HU ? 7 : 9) : M.t > (M.wait || .9)) takeSet(p);
    for (const q of P) if (q !== p) body(q, dt);
}
function liveStep(dt) {
  if (M.state === 'dead') { M.t -= dt; for (const p of P) { if (!p.down) go(p, 0, 0); body(p, dt); } const bn = stepB(ball, dt); if (bn > 1.5) ev('bounce', { x: ball.x, z: ball.z, v: bn }); if (M.t <= 0) { M.state = 'wipe'; M.t = 0; ev('wipe', {}); } return; }
  if (M.state === 'wipe') { if (M.t > .22) placeSet(); return; }
  if (M.state === 'goal') { celebrate(dt); for (const p of P) body(p, dt); stepB(ball, dt); lines(); return; }
  if (M.state !== 'play') return;
  const kv = M.kv; if (kv) kvPlay(dt); if (HU) { for (const h of HU) if (h.p && P.includes(h.p) && !(kv && (h === kv.tc || h === kv.kc))) asHuman(h, () => h.p.gk ? charge(dt) : human(dt)); } else if (!kv || !kv.tc && !kv.kc) human(dt);
  contaLargado(dt); teamAI(dt); if (M.state !== 'play') return;
  for (const p of P) body(p, dt); bodies(); ombro(dt);
  const o = ball.owner; if (o) carry(o, dt);
  if (!(ball.owner && ball.owner.hold > 0)) { ball.kt = (ball.kt || 0) + dt; const bn = stepB(ball, dt); if (bn > 1.2) ev('bounce', { x: ball.x, z: ball.z, v: bn }); }
  if (M.recv && (M.recv.down || ball.kt > 4)) M.recv = null;
  if (M.kv) kvWall();
  contest(); slides(); pickups(); lines(); if (MG) mgStep(dt);
}
