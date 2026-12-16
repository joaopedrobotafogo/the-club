// Partida ao vivo em pixel art: estádio com torcida + campo com os bonequinhos correndo,
// cenas próprias de cada lance (chute, pênalti, falta, escanteio, passe, drible) e a cena do gol importante.
import { rect, hp, textOutline, text, shade, mix, rng, glow, vignette, person, tiny, ball, layer, drawCrest, SKIN_TONES, type Ctx, type DrawFn } from "./gfx";
import { HAIR_COLORS, type Appearance, type KitDesign } from "@/lib/game/pixel";

const W = 320, H = 180;
export type MPlayer = { id: string; name: string; app: Appearance; kit: KitDesign; gk?: boolean; human?: boolean; num: number };
export type MSide = { id: string; tag: string; colors: { p: string; s: string }; formation?: string; players: MPlayer[]; crest?: string | null };
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => { k = clamp(k); return 1 - Math.pow(1 - k, 3); };
const short = (n: string) => (n.length > 12 ? n.slice(0, 11) + "." : n);

// ------------------------------------------------------------ TORCIDA (arquibancada em fileiras)
function stands(c: Ctx, t: number, y0: number, y1: number, cols: string[], o: { heat?: number; jump?: number; scroll?: number; seed?: number; flags?: boolean } = {}) {
  const r = rng(o.seed ?? 7);
  rect(c, 0, y0, W, y1 - y0, "#141a2e");
  for (let y = y0 + 2, row = 0; y < y1 - 4; y += 6, row++) {
    rect(c, 0, y + 5, W, 1, row % 2 ? "#1d2440" : "#222a4a");          // degrau
    const off = ((o.scroll ?? 0) % 4 + 4) % 4;
    for (let x = -4 + (row % 2) * 2 - off; x < W + 4; x += 4) {
      const v = r();
      if (v < 0.06) continue;                                          // cadeira vazia
      const shirt = v < 0.55 ? cols[0] : v < 0.8 ? cols[1] : v < 0.9 ? "#e5e7eb" : "#334155";
      const sk = SKIN_TONES[Math.floor(r() * 6)];
      const ph = r() * 6.28;
      const j = (o.jump ?? 0) > 0 ? Math.max(0, Math.sin(t * 10 + ph)) * 1.6 * (o.jump ?? 0) : (o.heat ?? 0) > 0.6 && Math.sin(t * 3 + ph) > 0.7 ? 0.5 : 0;
      tiny(c, x, y - j, shirt, sk, HAIR_COLORS[Math.floor(r() * 4)], (o.jump ?? 0) > 0 && Math.sin(t * 6 + ph) > 0);
    }
  }
  if (o.flags) for (let k = 0; k < 4; k++) {                           // bandeirões
    const fx = 30 + k * 80 + Math.sin(t * 2 + k) * 2, fy = y0 + 4 + (k % 2) * 6;
    rect(c, fx, fy, 1, 14, "#cbd5e1");
    for (let i = 0; i < 14; i++) rect(c, fx + 1 + i, fy + Math.sin(t * 5 + i * 0.6 + k) * 1.2, 1, 8, i % 7 < 3 ? cols[0] : cols[1]);
  }
}
function adBoards(c: Ctx, t: number, y: number, h: number, cols: string[], scroll = 0, crest?: string | null) {
  rect(c, 0, y, W, h, "#0b0d14");
  const msgs = ["THE CLUB", "FUT7", "ANTARCTICA", "AO VIVO", "CAZETV"];
  for (let i = -1; i < 7; i++) {
    const x = i * 56 - ((t * 14 + scroll) % 56);
    rect(c, x + 1, y + 1, 54, h - 2, i % 2 ? cols[0] : "#111827");
    // placa do clube da casa: escudo + sigla
    if (i % 2 && crest && drawCrest(c, crest, x + 28, y + h / 2, h - 2, { pixel: true })) continue;
    text(c, msgs[(i + 10) % msgs.length], x + 28, y + (h - 5) / 2, i % 2 ? cols[1] : "#ffd166", 1, "center");
  }
}

// ------------------------------------------------------------ BONEQUINHO DE CAMPO (vista de cima/TV)
function mini(c: Ctx, pl: MPlayer, x: number, y: number, sc: number, frame: number, moving: boolean, arms = false) {
  const u = 0.5 * sc, R = (gx: number, gy: number, w: number, h: number, col: string) => rect(c, x + gx * u, y + gy * u, w * u, h * u, col);
  const k = pl.kit, shirt = k.primary, sec = k.secondary, shorts = k.shorts ?? sec, socks = k.socks ?? shirt;
  const sk = SKIN_TONES[pl.app?.skin ?? 1] ?? SKIN_TONES[1], hair = HAIR_COLORS[pl.app?.hairColor ?? 0] ?? HAIR_COLORS[0];
  c.save(); c.globalAlpha = 0.28; rect(c, x - 4 * u, y - u, 8 * u, 2 * u, "#000"); c.restore();
  const st = moving ? Math.sin(frame) : 0, L = "#14101c";
  // contorno
  R(-4, -10, 8, 7, L); R(-3, -15, 6, 6, L);
  // pernas
  for (const [lx, d] of [[-2.5, st], [0.5, -st]] as const) {
    R(lx + d, -4, 2, 2.6, sk); R(lx + d, -1.6, 2, 1.2, socks); R(lx + d - 0.3, -0.5, 2.4, 1, L);
  }
  R(-3, -5, 6, 2, shorts);
  R(-3, -9.5, 6, 4.6, shirt); R(-3, -9.5, 1, 4.6, shade(shirt, 0.22)); R(2, -9.5, 1, 4.6, shade(shirt, -0.3));
  if (k.pattern && k.pattern !== "liso") R(-0.5, -9.5, 1, 4.6, sec);
  if (arms) { R(-4.5, -13, 1.2, 4, sk); R(3.3, -13, 1.2, 4, sk); }
  else { R(-4.2, -9 + st * 0.6, 1.2, 3.4, sk); R(3, -9 - st * 0.6, 1.2, 3.4, sk); }
  R(-2.5, -14.5, 5, 4.6, sk); R(1.5, -12.5, 1, 2.4, shade(sk, -0.2));
  if (!["careca", "raspado"].includes(pl.app?.hair ?? "curto")) { R(-2.5, -15, 5, 1.6, hair); R(-2.5, -13.6, 1, 1.2, hair); }
  if (pl.gk) { R(-4.2, -6, 1.2, 1, "#f4f4f4"); R(3, -6, 1.2, 1, "#f4f4f4"); }
}

// ------------------------------------------------------------ CAMPO EM PERSPECTIVA
const PT = 70, PB = 178;
const toScreen = (u: number, v: number) => { const y = PT + v * (PB - PT); const w = 268 + v * 70; return { x: 160 + (u - 0.5) * w, y, s: 1.3 + v * 0.5 }; };
function pitch(c: Ctx) {
  layer(c, "match-pitch-v2", 0, PT - 6, W, H - PT + 6, (cc) => {
    rect(cc, 0, PT - 6, W, H - PT + 6, "#1f6b33");
    for (let y = PT - 6; y < H; y += 0.5) {
      const v = (y - PT) / (PB - PT);
      for (let b = 0; b < 14; b++) {
        const a = toScreen(b / 14, v), z = toScreen((b + 1) / 14, v);
        const base = b % 2 ? "#2f8f45" : "#2a8240";
        rect(cc, a.x, y, z.x - a.x + 0.5, 0.5, mix(shade(base, -0.18), base, clamp(v + 0.2)));
      }
    }
    // capim (pontinhos)
    const r = rng(3);
    for (let k = 0; k < 900; k++) { const x = r() * W, y = PT + r() * (H - PT); rect(cc, x, y, 0.5, 0.5, r() < 0.5 ? "#3aa556" : "#226b35"); }
    const line = (u1: number, v1: number, u2: number, v2: number) => {
      const n = 80;
      for (let i = 0; i <= n; i++) { const p = toScreen(lerp(u1, u2, i / n), lerp(v1, v2, i / n)); rect(cc, p.x, p.y, 0.5 + p.s * 0.4, 0.5, "#e8f5e9"); }
    };
    line(0, 0, 1, 0); line(0, 1, 1, 1); line(0, 0, 0, 1); line(1, 0, 1, 1); line(0.5, 0, 0.5, 1);
    for (let a = 0; a < 6.3; a += 0.03) { const p = toScreen(0.5 + Math.cos(a) * 0.075, 0.5 + Math.sin(a) * 0.17); rect(cc, p.x, p.y, 0.7, 0.5, "#e8f5e9"); }
    for (const s of [0, 1]) {
      const d = s ? -1 : 1, u0 = s;
      line(u0, 0.22, u0 + d * 0.13, 0.22); line(u0 + d * 0.13, 0.22, u0 + d * 0.13, 0.78); line(u0 + d * 0.13, 0.78, u0, 0.78);
      line(u0, 0.36, u0 + d * 0.05, 0.36); line(u0 + d * 0.05, 0.36, u0 + d * 0.05, 0.64); line(u0 + d * 0.05, 0.64, u0, 0.64);
      const pk = toScreen(u0 + d * 0.09, 0.5); rect(cc, pk.x - 0.5, pk.y, 1, 0.5, "#fff");
    }
    const c0 = toScreen(0.5, 0.5); rect(cc, c0.x - 0.5, c0.y - 0.25, 1.5, 1, "#fff");
  });
  // gols (rede e traves) nas pontas
  for (const s of [0, 1]) {
    const a = toScreen(s, 0.4), b = toScreen(s, 0.6), d = s ? 1 : -1, hgt = 9;
    for (let i = 0; i <= 6; i++) { const yy = lerp(a.y, b.y, i / 6); rect(c, a.x + d * 5, yy - hgt, 0.5, hgt, "#cbd5e1aa"); }
    rect(c, Math.min(a.x, a.x + d * 5), a.y - hgt, 5, 0.5, "#e2e8f0"); rect(c, Math.min(b.x, b.x + d * 5), b.y - hgt, 5, 0.5, "#e2e8f0");
    for (let k = 0; k < hgt; k += 2) rect(c, a.x + d * 5, lerp(a.y, a.y - hgt, k / hgt), 0.5, b.y - a.y, "#94a3b866");
    rect(c, a.x - 0.5, a.y - hgt, 1, hgt, "#fff"); rect(c, b.x - 0.5, b.y - hgt, 1, hgt, "#fff");
    rect(c, Math.min(a.x, b.x) - 0.5, a.y - hgt, 1, b.y - a.y + 0.5, "#fff");
  }
}

// ------------------------------------------------------------ PARTIDA AO VIVO
export type LiveState = {
  home: MSide | null; away: MSide | null; running: boolean;
  attack: "home" | "away" | null; carrier: string | null;
  goal: { side: "home" | "away"; at: number } | null;   // at = performance.now()/1000
  heat: number;
};
type Pos = { u: number; v: number; mv: boolean };
function basePositions(side: MSide, home: boolean) {
  const ps = side.players;
  const out: Record<string, { u: number; v: number }> = {};
  const nums = (side.formation ?? "").split("-").map(Number).filter((n) => n > 0);
  const outfield = ps.filter((p) => !p.gk);
  const lines = nums.length ? [...nums] : [2, 3, 1];
  const sum = lines.reduce((a, b) => a + b, 0);
  if (sum < outfield.length) lines[lines.length - 1] += outfield.length - sum;
  const U = lines.length === 2 ? [0.22, 0.42] : lines.length === 3 ? [0.18, 0.32, 0.45] : [0.16, 0.26, 0.36, 0.46];
  let i = 0;
  lines.forEach((n, li) => { for (let k = 0; k < n && i < outfield.length; k++, i++) { const u = U[li] ?? 0.45; out[outfield[i].id] = { u: home ? u : 1 - u, v: (k + 1) / (n + 1) }; } });
  for (; i < outfield.length; i++) out[outfield[i].id] = { u: home ? 0.4 : 0.6, v: 0.5 };
  const gk = ps.find((p) => p.gk); if (gk) out[gk.id] = { u: home ? 0.03 : 0.97, v: 0.5 };
  return out;
}
export function drawPartidaAoVivo(get: () => LiveState): DrawFn {
  const pos = new Map<string, Pos>();
  const bs = { from: "", to: "", start: 0, dur: 0.6, hold: 1 };
  let last = 0;
  const r = rng(11);
  return (c, t) => {
    const S = get(), now = performance.now() / 1000, dt = last ? Math.min(0.1, now - last) : 0.016; last = now;
    const hc = S.home?.colors ?? { p: "#c8102e", s: "#fff" }, ac = S.away?.colors ?? { p: "#1d4ed8", s: "#fff" };
    const goalAge = S.goal ? now - S.goal.at : 99;
    // céu, refletores e arquibancada
    for (let j = 0; j < 12; j++) rect(c, 0, j, W, 1, mix("#070a18", "#141a33", j / 12));
    stands(c, t, 6, 58, [hc.p, hc.s], { heat: S.heat, jump: goalAge < 5 && S.goal?.side === "home" ? 1 : 0, flags: true });
    rect(c, 258, 6, 62, 52, "#00000055");                                   // setor visitante
    for (let x = 262; x < 318; x += 4) for (let y = 10; y < 54; y += 6) if ((x * 7 + y) % 5 < 3) tiny(c, x, y - (goalAge < 5 && S.goal?.side === "away" ? Math.max(0, Math.sin(t * 10 + x)) * 1.5 : 0), ac.p, SKIN_TONES[(x + y) % 6], "#1a1424", goalAge < 5 && S.goal?.side === "away");
    for (const lx of [40, 280]) { rect(c, lx - 0.5, 0, 1, 8, "#475569"); rect(c, lx - 9, 0, 18, 3, "#e2e8f0"); glow(c, lx, 2, 40, "#fff7d6", 0.18); }
    adBoards(c, t, 58, 7, [hc.p, hc.s], 0, S.home?.crest);
    pitch(c);
    { const mc = toScreen(0.5, 0.5); drawCrest(c, S.home?.crest, mc.x, mc.y, 15, { pixel: true, alpha: 0.35 }); }   // escudo pintado no círculo central
    if (!S.home || !S.away) { textOutline(c, "ESCALACOES SAEM NO APITO INICIAL", 160, 120, "#ffffff", "#0b0d14", 1, "center"); vignette(c, W, H, 0.3); return; }
    // posições-base e times
    const bh = basePositions(S.home, true), ba = basePositions(S.away, false);
    const all = [...S.home.players.map((p) => ({ p, home: true })), ...S.away.players.map((p) => ({ p, home: false }))];
    const attack = S.attack ?? (Math.floor(now / 7) % 2 ? "home" : "away");
    const atkTeam = (attack === "home" ? S.home : S.away).players.filter((p) => !p.gk);
    for (const { p } of all) if (!pos.has(p.id)) { const b = bh[p.id] ?? ba[p.id] ?? { u: 0.5, v: 0.5 }; pos.set(p.id, { ...b, mv: false }); }
    // bola: troca de passes do time que ataca
    if (S.running && goalAge > 5) {
      const ids = atkTeam.map((p) => p.id);
      if (!ids.includes(bs.to)) { bs.from = bs.to && pos.has(bs.to) ? bs.to : ids[0]; bs.to = S.carrier && ids.includes(S.carrier) ? S.carrier : ids[Math.floor(r() * ids.length)]; bs.start = now; bs.dur = 0.5; }
      else if (S.carrier && ids.includes(S.carrier) && bs.to !== S.carrier && now > bs.start + bs.dur) { bs.from = bs.to; bs.to = S.carrier; bs.start = now; bs.dur = 0.55; }
      else if (now > bs.start + bs.dur + bs.hold) {
        const opts = ids.filter((id) => id !== bs.to);
        const fwd = opts.sort((a, b) => (attack === "home" ? 1 : -1) * ((pos.get(b)?.u ?? 0) - (pos.get(a)?.u ?? 0)));
        bs.from = bs.to; bs.to = fwd[Math.floor(Math.pow(r(), 1.6) * fwd.length)] ?? bs.to; bs.start = now;
        const pa = pos.get(bs.from)!, pb = pos.get(bs.to)!; bs.dur = 0.35 + Math.hypot(pa.u - pb.u, pa.v - pb.v) * 1.4; bs.hold = 0.6 + r() * 1.2;
      }
    }
    const pf = pos.get(bs.from), pt2 = pos.get(bs.to);
    const bk = ease((now - bs.start) / bs.dur);
    let bu = 0.5, bv = 0.5, bh2 = 0;
    if (S.running && pf && pt2) { bu = lerp(pf.u, pt2.u, bk) + (attack === "home" ? 0.012 : -0.012); bv = lerp(pf.v, pt2.v, bk); bh2 = Math.sin(bk * Math.PI) * Math.min(6, Math.hypot(pf.u - pt2.u, pf.v - pt2.v) * 18); }
    if (goalAge < 5 && S.goal) { bu = S.goal.side === "home" ? 1.012 : -0.012; bv = 0.5 + Math.sin(now * 3) * 0.02; bh2 = 0; }
    // alvo de cada um
    for (const { p, home } of all) {
      const b = (home ? bh : ba)[p.id] ?? { u: 0.5, v: 0.5 };
      const myAtk = (attack === "home") === home, dir = home ? 1 : -1;
      let tu = b.u, tv = b.v;
      if (!S.running) { tu = home ? Math.min(b.u, 0.48) : Math.max(b.u, 0.52); }
      else if (goalAge < 5 && S.goal) {
        const scorer = (S.goal.side === "home") === home;
        if (scorer && !p.gk) { tu = home ? 0.93 : 0.07; tv = 0.06 + (Math.abs(Math.sin(p.num)) * 0.12); } else { tu = b.u; }
      } else {
        tu += myAtk ? dir * 0.16 : -dir * 0.08;
        if (!p.gk) { tu += (bu - 0.5) * 0.35; tv += (bv - 0.5) * 0.3; }
        tu += Math.sin(now * 0.8 + p.num * 1.7) * 0.02; tv += Math.cos(now * 0.6 + p.num) * 0.03;
        if (p.id === bs.to && bk >= 1) { tu = (pos.get(p.id)?.u ?? tu) + dir * 0.02; }
      }
      if (p.gk) { tu = home ? 0.03 + (bu < 0.3 ? 0.03 : 0) : 0.97 - (bu > 0.7 ? 0.03 : 0); tv = 0.5 + (bv - 0.5) * 0.25; }
      const cur = pos.get(p.id)!;
      const nu = lerp(cur.u, clamp(tu, -0.01, 1.01), clamp(dt * 1.8)), nv = lerp(cur.v, clamp(tv, 0.03, 0.97), clamp(dt * 1.8));
      pos.set(p.id, { u: nu, v: nv, mv: Math.hypot(nu - cur.u, nv - cur.v) > 0.0006 });
    }
    // marcação: o mais perto da bola aperta
    if (S.running && goalAge > 5) {
      const def = (attack === "home" ? S.away : S.home).players.filter((p) => !p.gk);
      let best = def[0], bd = 9;
      for (const p of def) { const q = pos.get(p.id)!; const d = Math.hypot(q.u - bu, q.v - bv); if (d < bd) { bd = d; best = p; } }
      if (best) { const q = pos.get(best.id)!; pos.set(best.id, { u: lerp(q.u, bu + (attack === "home" ? 0.05 : -0.05), clamp(dt * 1.2)), v: lerp(q.v, bv + 0.06, clamp(dt * 1.2)), mv: true }); }
    }
    // desenha em ordem de profundidade
    const ballS = toScreen(bu, bv);
    const list = all.map(({ p, home }) => ({ p, home, q: pos.get(p.id)! })).sort((a, b) => a.q.v - b.q.v);
    let ballDrawn = false;
    const drawBall = () => {
      c.save(); c.globalAlpha = 0.35; rect(c, ballS.x - 1, ballS.y - 0.5, 2.5, 1, "#000"); c.restore();
      ball(c, ballS.x, ballS.y - 1.5 - bh2); ballDrawn = true;
    };
    for (const { p, home, q } of list) {
      if (!ballDrawn && q.v > bv) drawBall();
      const s = toScreen(q.u, q.v);
      const celebrate = goalAge < 5 && S.goal && (S.goal.side === "home") === home && !p.gk;
      mini(c, p, s.x, s.y, s.s, now * 11 + p.num, q.mv, !!celebrate && Math.sin(now * 8 + p.num) > -0.3);
      if (p.human) { const yy = s.y - 9 * s.s - 3; rect(c, s.x - 1, yy, 2, 1, "#ffd166"); rect(c, s.x - 0.5, yy + 1, 1, 0.5, "#ffd166"); }
    }
    if (!ballDrawn) drawBall();
    // nome de quem está com a bola (e dos humanos, mais discreto)
    const carrier = all.find(({ p }) => p.id === bs.to);
    if (carrier && S.running && goalAge > 5) {
      const q = pos.get(carrier.p.id)!, s = toScreen(q.u, q.v);
      const nm = short(carrier.p.name).toUpperCase(), w = nm.length * 4 + 3;
      rect(c, s.x - w / 2, s.y - 9 * s.s - 11, w, 7, "#0b0d14cc"); rect(c, s.x - w / 2, s.y - 9 * s.s - 11, 1, 7, carrier.home ? hc.p : ac.p);
      text(c, nm, s.x + 0.5, s.y - 9 * s.s - 10, "#ffffff", 1, "center");
    }
    if (goalAge < 3) { c.save(); c.globalAlpha = Math.max(0, 0.35 - goalAge * 0.12); rect(c, 0, 0, W, H, "#fff7d6"); c.restore(); }
    vignette(c, W, H, 0.28);
  };
}

// ------------------------------------------------------------ CENAS DOS LANCES
export type SceneType = "chute" | "penalti" | "falta" | "escanteio" | "passe" | "drible";
export type SceneResult = "gol" | "defesa" | "fora" | "certo" | "errado";
export type Scene = {
  type: SceneType; result: SceneResult; minute?: number;
  actor: MPlayer; target?: MPlayer | null; gk?: MPlayer | null; def?: MPlayer | null;
  mates?: MPlayer[]; foes?: MPlayer[];
  option?: string; label?: string; decidedBy?: string | null; gkChoice?: string | null; header?: boolean;
  colors: { p: string; s: string }; foeColors: { p: string; s: string };
  /** escudos (foto) de quem ataca e do rival, para as placas */
  crest?: string | null; foeCrest?: string | null;
  /** prévia da decisão: congela a jogada nesse instante (a torcida continua) */
  freeze?: number;
};
/** quando o resultado aparece e quanto dura a cena (s) */
export const sceneTiming = (s: Pick<Scene, "type">) => s.type === "escanteio" ? { reveal: 2.3, total: 4.2 } : s.type === "passe" || s.type === "drible" ? { reveal: 1.8, total: 3.4 } : { reveal: 1.95, total: 4 };

/** fundo atrás do gol: arquibancada, placas, rede e gramado em perspectiva */
function goalBackdrop(c: Ctx, t: number, home: { p: string; s: string }, jump: number, bulge: number, crest?: string | null) {
  for (let j = 0; j < 8; j++) rect(c, 0, j, W, 1, mix("#070a18", "#141a33", j / 8));
  stands(c, t, 4, 52, [home.p, home.s], { jump, heat: 0.7, seed: 21, flags: true });
  adBoards(c, t, 52, 8, [home.p, home.s], 0, crest);
  for (let y = 60; y < H; y++) { const k = (y - 60) / (H - 60); rect(c, 0, y, W, 1, (Math.floor((y - 60) / (6 + k * 14)) % 2) ? mix("#226b35", "#2f8f45", k) : mix("#1f6331", "#2a8240", k)); }
  rect(c, 0, 112, W, 1, "#e8f5e9"); for (let x = 0; x < W; x++) if (x < 60 || x > 260) continue;
  // pequena área em perspectiva
  for (let i = 0; i <= 40; i++) { const k = i / 40; rect(c, lerp(70, 40, k), lerp(112, 140, k), 1, 0.5, "#e8f5e9"); rect(c, lerp(250, 280, k), lerp(112, 140, k), 1, 0.5, "#e8f5e9"); }
  rect(c, 40, 140, 240, 1, "#e8f5e9");
  // rede
  const gx0 = 96, gx1 = 224, gy = 56, gb = 112, back = 8 + bulge * 6;
  rect(c, gx0, gy, gx1 - gx0, gb - gy, "#0e1a14aa");
  for (let x = gx0; x <= gx1; x += 4) { const bx = x + (x - 160) * 0.06 * bulge; rect(c, bx, gy + back * 0.3, 0.5, gb - gy - back * 0.3, "#cbd5e199"); }
  for (let y = gy + 2; y < gb; y += 4) { const sag = Math.sin(((y - gy) / (gb - gy)) * Math.PI) * bulge * 3; rect(c, gx0 + 2, y + sag, gx1 - gx0 - 4, 0.5, "#cbd5e177"); }
  // traves (com volume)
  rect(c, gx0 - 3, gy - 3, gx1 - gx0 + 6, 3, "#0b0d14"); rect(c, gx0 - 2.5, gy - 2.5, gx1 - gx0 + 5, 2, "#f8fafc"); rect(c, gx0 - 2.5, gy - 1, gx1 - gx0 + 5, 0.5, "#cbd5e1");
  for (const px of [gx0 - 3, gx1]) { rect(c, px, gy - 3, 3, gb - gy + 3, "#0b0d14"); rect(c, px + 0.5, gy - 2.5, 2, gb - gy + 2.5, "#f8fafc"); rect(c, px + 2, gy - 2.5, 0.5, gb - gy + 2.5, "#cbd5e1"); }
}
/** alvo da bola no gol pela opção escolhida */
function aimOf(opt: string | undefined, result: SceneResult, seed: number) {
  const o = opt ?? "";
  let x = o.includes("esq") ? 116 : o.includes("dir") ? 204 : o.includes("meio") ? 160 : seed % 2 ? 118 + (seed % 7) : 200 - (seed % 9);
  let y = o.includes("alto") || o.includes("angulo") || o === "forte" || o === "cavadinha" ? 66 : o.includes("rasteiro") ? 104 : 84 + (seed % 14);
  if (result === "fora") { if (seed % 2) y = 40; else x = x < 160 ? 80 : 240; }
  return { x, y };
}
function hashS(s: string) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }

function shotScene(sc: Scene): DrawFn {
  const seed = hashS(sc.actor.id + (sc.option ?? ""));
  const aim = aimOf(sc.option, sc.result, seed);
  const pen = sc.type === "penalti", fk = sc.type === "falta", head = !!sc.header;
  const kickAt = pen ? 1.25 : fk ? 1.1 : 0.95, fly = pen ? 0.45 : 0.6;
  const gkSide = sc.result === "defesa" ? Math.sign(aim.x - 160) || 1 : (sc.gkChoice ? (sc.gkChoice.includes("esq") ? -1 : sc.gkChoice.includes("dir") ? 1 : 0) : (seed % 3) - 1) || (aim.x > 160 ? -1 : 1);
  const startX = pen ? 160 : fk ? 150 : 122, startY = pen ? 160 : fk ? 158 : 150;
  return (c, t0) => {
    const tc = t0, t = sc.freeze != null ? sc.freeze + Math.sin(t0 * 2.4) * 0.03 : t0;
    const k = clamp((t - kickAt) / fly);
    const goalIn = sc.result === "gol" && t > kickAt + fly;
    goalBackdrop(c, tc, sc.foeColors, goalIn ? 1 : 0, goalIn ? Math.max(0, 1 - (t - kickAt - fly) * 1.2) : 0, sc.foeCrest);
    // goleiro
    if (sc.gk) {
      const dk = clamp((t - kickAt + 0.05) / 0.35);
      const gx = 160 + gkSide * ease(dk) * (sc.result === "defesa" ? Math.abs(aim.x - 160) : 38), gy = 112 - Math.sin(dk * Math.PI) * 10 - (aim.y < 80 && sc.result === "defesa" ? dk * 14 : 0);
      person(c, { app: sc.gk.app, kit: sc.gk.kit, gk: true }, gx, gy + (dk > 0 ? 6 : 0), { scale: 1.5, rot: gkSide * ease(dk) * 1.25, arms: dk > 0.1 || t < kickAt - 0.5 ? "up" : null, bob: t < kickAt ? Math.abs(Math.sin(t * 5)) : 0 });
    }
    // barreira
    if (fk && sc.foes) sc.foes.slice(0, 4).forEach((f, i) => {
      const jmp = t > kickAt - 0.1 && t < kickAt + 0.5 ? Math.sin(clamp((t - kickAt + 0.1) / 0.6) * Math.PI) * 9 : 0;
      person(c, { app: f.app, kit: f.kit }, 128 + i * 16, 142, { scale: 1.7, bob: jmp, arms: null });
    });
    // marcador chegando (chute de jogo)
    if (sc.type === "chute" && sc.def) person(c, { app: sc.def.app, kit: sc.def.kit }, lerp(250, 196, ease(t / 1.1)), 150, { scale: 1.9, flip: true, pose: t > 0.9 ? "slide" : "run", frame: t * 10, arms: null });
    // bola
    const bx = t < kickAt ? startX + (head ? lerp(-90, 0, ease(t / kickAt)) : 0) : lerp(startX, aim.x, ease(k)) + (fk ? Math.sin(k * Math.PI) * -26 : 0);
    let by = t < kickAt ? (head ? lerp(60, startY - 36, ease(t / kickAt)) : startY) : lerp(head ? startY - 36 : startY, aim.y, ease(k)) - Math.sin(k * Math.PI) * (fk ? 26 : 10);
    let bxx = bx;
    if (t > kickAt + fly) {
      const a = t - kickAt - fly;
      if (sc.result === "gol") { by = Math.min(110, aim.y + a * a * 60); bxx = aim.x + Math.sin(a * 3) * 2; }
      else if (sc.result === "defesa") { bxx = aim.x + (aim.x > 160 ? 1 : -1) * a * 120; by = aim.y - a * 50 + a * a * 80; }
      else { bxx = aim.x + (aim.x > 160 ? 1 : -1) * a * 40; by = aim.y - a * 30; }
    }
    const bs = t < kickAt ? 2.2 : lerp(2.2, 1, ease(k));
    c.save(); c.translate(bxx, by); c.scale(bs, bs); ball(c, 0, 0); c.restore();
    // batedor de costas (em primeiro plano)
    const runIn = clamp(t / kickAt);
    const sx = lerp(startX + (pen ? 26 : 34), startX + 6, ease(runIn)), sy = lerp(H + 30, startY + 24, ease(runIn));
    const kickT = clamp((t - kickAt + 0.18) / 0.3);
    person(c, { app: sc.actor.app, kit: sc.actor.kit }, sx, sy - (head && t > kickAt - 0.3 && t < kickAt + 0.4 ? Math.sin(clamp((t - kickAt + 0.3) / 0.7) * Math.PI) * 26 : 0),
      { scale: pen ? 2.6 : 2.5, back: true, pose: head ? undefined : t < kickAt - 0.18 ? "run" : "kick", kickT, frame: t * 9, num: sc.actor.num, arms: head && t > kickAt - 0.3 && t < kickAt + 0.3 ? "up" : null });
    if (t < kickAt - 0.18 && !head) {/* correndo: pernas alternam */}
    // de costas sem kick: desenha número (o "back" só vale fora do chute)
    if (goalIn) { c.save(); c.globalAlpha = Math.max(0, 0.5 - (t - kickAt - fly) * 0.5); rect(c, 0, 0, W, H, "#fff7d6"); c.restore(); }
    vignette(c, W, H, 0.3);
  };
}

// Escanteio: câmera atrás da bandeirinha, olhando na diagonal pela linha de fundo até o gol.
// gx = metros pela linha de fundo a partir da bandeirinha; gy = metros pra dentro do campo.
const CP = (gx: number, gy: number) => ({ x: 36 + gx * 11 - gy * 9.5, y: 170 - gx * 4 - gy * 4.4, s: clamp(2.5 - (gx + gy) * 0.034, 0.9, 2.6) });
function poly(c: Ctx, pts: { x: number; y: number }[], col: string) { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))); c.closePath(); c.fill(); }
function cline(c: Ctx, g1: [number, number], g2: [number, number], col = "#e8f5e9") {
  for (let i = 0; i <= 90; i++) { const k = i / 90, p = CP(lerp(g1[0], g2[0], k), lerp(g1[1], g2[1], k)); rect(c, p.x, p.y, 1, 0.5, col); }
}
function cornerScene(sc: Scene): DrawFn {
  const mates = (sc.mates?.length ? sc.mates : [sc.target ?? sc.actor]).slice(0, 4);
  const foes = (sc.foes ?? []).slice(0, 4);
  const spots: [number, number][] = [[15.5, 3.2], [19, 6.5], [22.5, 3.5], [16, 8.5]];      // 1º pau, marca do pênalti, 2º pau, entrada da área
  const ti = Math.max(0, mates.findIndex((m) => m.id === sc.target?.id));
  const kickAt = 1.15, fly = 1.0;
  return (c, t0) => {
    const tc = t0, t = sc.freeze != null ? sc.freeze + Math.sin(t0 * 2.4) * 0.03 : t0;
    // fundo: arquibancada do outro lado e gramado com faixas paralelas à linha de fundo
    for (let j = 0; j < 8; j++) rect(c, 0, j, W, 1, mix("#070a18", "#141a33", j / 8));
    rect(c, 0, 0, W, H, "#1f6331");
    for (let g = 40; g >= 0; g -= 2.5) {
      const col = Math.floor(g / 2.5) % 2 ? "#2a8240" : "#2f8f45";
      poly(c, [CP(-10, g), CP(60, g), CP(60, g + 2.5), CP(-10, g + 2.5)], mix("#1f6331", col, clamp(1 - g / 50)));
    }
    stands(c, tc, 0, 22, [sc.colors.p, sc.colors.s], { seed: 33, heat: 0.7, flags: true });
    rect(c, 0, 22, W, 3, "#0b0d14");
    // além da linha de fundo: pista e placas de propaganda seguindo a linha
    poly(c, [CP(-6, 0), CP(60, 0), CP(60, -6), CP(-6, -6)], "#16492a");
    poly(c, [CP(-4, -3.2), CP(60, -3.2), { x: CP(60, -3.2).x, y: CP(60, -3.2).y - 7 }, { x: CP(-4, -3.2).x, y: CP(-4, -3.2).y - 9 }], "#0b0d14");
    for (let i = 0; i < 9; i++) {
      const g0 = -2 + i * 7, p0 = CP(g0, -3.2), p1 = CP(g0 + 6.6, -3.2), h0 = 8.5 - g0 * 0.05, h1 = 8.5 - (g0 + 6.6) * 0.05;
      poly(c, [p0, p1, { x: p1.x, y: p1.y - h1 }, { x: p0.x, y: p0.y - h0 }], i % 2 ? sc.colors.p : "#111827");
    }
    // linhas: fundo, lateral, grande área, pequena área, marca do pênalti, arco da bandeirinha
    cline(c, [-2, 0], [55, 0]); cline(c, [0, 0], [0, 30]);
    cline(c, [10, 0], [10, 10]); cline(c, [10, 10], [30, 10]); cline(c, [30, 10], [30, 0]);
    cline(c, [16, 0], [16, 3.5]); cline(c, [16, 3.5], [24, 3.5]); cline(c, [24, 3.5], [24, 0]);
    { const pk = CP(20, 7.5); rect(c, pk.x - 0.5, pk.y, 1.5, 1, "#ffffff"); }
    for (let a = 0; a <= 1.57; a += 0.08) { const p = CP(Math.cos(a) * 1.2, Math.sin(a) * 1.2); rect(c, p.x, p.y, 0.7, 0.5, "#e8f5e9"); }
    // gol em cima da linha de fundo (traves, travessão e rede pra trás)
    const P1 = CP(17.5, 0), P2 = CP(22.5, 0), B1 = CP(17.5, -2), B2 = CP(22.5, -2), gh = 24;
    poly(c, [{ x: P1.x, y: P1.y - gh }, { x: P2.x, y: P2.y - gh * 0.95 }, { x: B2.x, y: B2.y - gh * 0.7 }, { x: B1.x, y: B1.y - gh * 0.72 }], "#0e1a14aa");
    poly(c, [{ x: P2.x, y: P2.y - gh * 0.95 }, P2, B2, { x: B2.x, y: B2.y - gh * 0.7 }], "#0e1a1499");
    for (let k = 0; k <= 8; k++) { const q = { x: lerp(P1.x, P2.x, k / 8), y: lerp(P1.y, P2.y, k / 8) }, r2 = { x: lerp(B1.x, B2.x, k / 8), y: lerp(B1.y, B2.y, k / 8) }; rect(c, r2.x, r2.y - gh * 0.7, 0.5, gh * 0.7, "#cbd5e177"); rect(c, q.x, q.y - gh, 0.5, 0.5, "#cbd5e1"); }
    for (let k = 1; k < 6; k++) { const yy = (k / 6) * gh; for (let i = 0; i <= 20; i++) { const x = lerp(B1.x, B2.x, i / 20), y = lerp(B1.y, B2.y, i / 20) - gh * 0.7 + yy * 0.7; rect(c, x, y, 0.6, 0.5, "#cbd5e155"); } }
    for (const p of [P1, P2]) { rect(c, p.x - 1, p.y - gh, 2, gh, "#0b0d14"); rect(c, p.x - 0.5, p.y - gh, 1.2, gh, "#f8fafc"); }
    for (let i = 0; i <= 30; i++) { const x = lerp(P1.x, P2.x, i / 30), y = lerp(P1.y - gh, P2.y - gh * 0.95, i / 30); rect(c, x, y - 0.5, 1, 1.5, "#f8fafc"); }
    // goleiro na pequena área
    const GK = CP(20.5, 1.3);
    // jogadores (de trás pra frente na tela)
    type D = { y: number; f: () => void };
    const ds: D[] = [];
    if (sc.gk) ds.push({ y: GK.y, f: () => person(c, { app: sc.gk!.app, kit: sc.gk!.kit, gk: true }, GK.x, GK.y, { scale: GK.s * 0.85, arms: t > kickAt + 0.3 ? "up" : null, bob: t < kickAt ? Math.abs(Math.sin(t * 4)) : 0 }) });
    const kH = clamp((t - kickAt - fly + 0.25) / 0.5);
    mates.forEach((m, i) => {
      const [gx, gy] = spots[i], isT = i === ti;
      const run = clamp((t - 0.3) / 1.6), mp = CP(gx + (1 - run) * 3, gy + (1 - run) * 2), f = foes[i];
      const jump = isT && sc.result === "certo" ? Math.sin(kH * Math.PI) * 13 : 0;
      const fJump = isT && sc.result === "errado" ? Math.sin(kH * Math.PI) * 14 : 0;
      if (f) { const fp = CP(gx - 0.8 + (1 - run) * 2.5, gy - 1.2 + (1 - run) * 1.5); ds.push({ y: fp.y, f: () => person(c, { app: f.app, kit: f.kit }, fp.x, fp.y, { scale: fp.s * 0.9, bob: fJump, arms: fJump > 3 ? "up" : null, pose: run < 1 ? "run" : undefined, frame: t * 9 + i }) }); }
      ds.push({ y: mp.y + 0.1, f: () => {
        person(c, { app: m.app, kit: m.kit }, mp.x, mp.y, { scale: mp.s * 0.9, bob: jump, arms: jump > 3 ? "up" : null, pose: run < 1 ? "run" : undefined, frame: t * 9 + i * 2, flip: true });
        const hot = sc.freeze == null && isT && t < kickAt + fly + 0.3, top = mp.y - 24 * mp.s * 0.9 - 5 - jump;
        textOutline(c, short(m.name).toUpperCase(), mp.x, top, hot ? "#ffd166" : "#ffffff", "#0b0d14", 1, "center");
        if (hot && Math.floor(t * 4) % 2 === 0) { rect(c, mp.x - 1.5, top - 5, 4, 2, "#ffd166"); rect(c, mp.x - 0.5, top - 3, 2, 1, "#ffd166"); }
      } });
    });
    ds.sort((a, b) => a.y - b.y).forEach((d) => d.f());
    // bola: sai da bandeirinha em curva (com efeito) até a cabeça do alvo
    const [tgx, tgy] = spots[ti], tp = CP(tgx, tgy), head = { x: tp.x, y: tp.y - 22 * tp.s * 0.9 - 2 };
    const B0 = CP(0.6, 0.6), k = clamp((t - kickAt) / fly);
    let bx = t < kickAt ? B0.x : lerp(B0.x, head.x, k) + Math.sin(k * Math.PI) * 10, by = t < kickAt ? B0.y - 1 : lerp(B0.y - 1, head.y, k) - Math.sin(k * Math.PI) * 46;
    let bsz = t < kickAt ? 1.7 : lerp(1.7, 1, k);
    const G = CP(19 + (ti % 3), 0);
    if (t > kickAt + fly) {
      const a2 = t - kickAt - fly; bsz = 1;
      if (sc.result === "certo") { const q = clamp(a2 * 2.2); bx = lerp(head.x, G.x, q); by = lerp(head.y, G.y - 8, q); }
      else { bx = head.x - a2 * 120; by = head.y - a2 * 70 + a2 * a2 * 40; }
    }
    c.save(); c.globalAlpha = 0.3; const sh = t < kickAt ? B0 : { x: lerp(B0.x, head.x, k), y: lerp(B0.y, tp.y, k) }; rect(c, sh.x - 1.5, sh.y, 3, 1, "#000"); c.restore();
    c.save(); c.translate(bx, by); c.scale(bsz, bsz); ball(c, 0, 0); c.restore();
    // bandeirinha no canto e o batedor de costas, encostado na linha de fundo
    const F = CP(0, 0); rect(c, F.x - 0.5, F.y - 26, 1, 26, "#e2e8f0");
    for (let i = 0; i < 9; i++) rect(c, F.x + 0.5 + i, F.y - 26 + Math.sin(t * 6 + i * 0.7), 1, 6, i % 3 === 0 ? "#facc15" : "#ef4444");
    const run2 = ease(t / kickAt), S0 = CP(-2.6, -1.6), S1 = CP(-0.5, -0.3);
    person(c, { app: sc.actor.app, kit: sc.actor.kit }, lerp(S0.x, S1.x, run2), lerp(S0.y, S1.y, run2) + 2, { scale: 2.1, back: true, pose: t < kickAt - 0.2 ? "run" : "kick", kickT: clamp((t - kickAt + 0.2) / 0.3), frame: t * 9, num: sc.actor.num });
    vignette(c, W, H, 0.3);
  };
}

function sideScene(sc: Scene): DrawFn {
  const pass = sc.type === "passe";
  const ok = sc.result === "certo";
  return (c, t0) => {
    const tc = t0, t = sc.freeze != null ? sc.freeze + Math.sin(t0 * 2.4) * 0.03 : t0;
    const scroll = t * 30;
    for (let j = 0; j < 6; j++) rect(c, 0, j, W, 1, mix("#070a18", "#141a33", j / 6));
    stands(c, tc, 2, 70, [sc.colors.p, sc.colors.s], { scroll, seed: 44, heat: 0.7, flags: true });
    adBoards(c, tc, 70, 9, [sc.colors.p, sc.colors.s], scroll * 2, sc.crest);
    for (let y = 79; y < H; y++) { const k = (y - 79) / (H - 79); rect(c, 0, y, W, 1, mix("#226b35", "#2f8f45", k)); }
    for (let i = -1; i < 12; i++) { const x = i * 32 - (scroll % 32) * 2; rect(c, x, 79, 16, H - 79, "#ffffff08"); }
    const gy = 160;
    if (pass) {
      const kickAt = 0.8, fly = 0.9;
      const tgt = sc.target ?? sc.actor;
      person(c, { app: sc.actor.app, kit: sc.actor.kit }, 70, gy, { scale: 2.6, pose: t < kickAt - 0.2 ? "run" : "kick", kickT: clamp((t - kickAt + 0.2) / 0.3), frame: t * 10 });
      if (sc.def) person(c, { app: sc.def.app, kit: sc.def.kit }, 168, gy + 4, { scale: 2.4, flip: true, pose: !ok && t > kickAt + 0.3 ? "slide" : "run", frame: t * 9, bob: 0 });
      person(c, { app: tgt.app, kit: tgt.kit }, 262, gy, { scale: 2.6, flip: true, pose: "run", frame: t * 8, arms: ok && t > kickAt + fly ? "up" : null });
      textOutline(c, short(tgt.name).toUpperCase(), 262, gy - 70, "#ffd166", "#0b0d14", 1, "center");
      const k = clamp((t - kickAt) / fly);
      const end = ok ? 250 : 170;
      const bx = t < kickAt ? 82 : lerp(82, end, ease(k)), by = gy - 2 - (sc.option === "lancamento" || sc.option === "cruzamento" ? Math.sin(k * Math.PI) * 40 : 0);
      c.save(); c.translate(bx, by); c.scale(2, 2); ball(c, 0, 0); c.restore();
    } else {
      const meet = 1.3;
      const ax = lerp(40, ok ? 250 : 150, ease(t / (ok ? 2.4 : meet)));
      const fall = !ok && t > meet ? clamp((t - meet) / 0.4) : 0;
      if (sc.def) person(c, { app: sc.def.app, kit: sc.def.kit }, ok && t > meet ? lerp(170, 150, clamp(t - meet)) : 170, gy + 3, { scale: 2.5, flip: true, pose: ok && t > meet - 0.2 ? "slide" : "run", frame: t * 6 });
      person(c, { app: sc.actor.app, kit: sc.actor.kit }, ax, gy, { scale: 2.6, pose: "run", frame: t * 12, rot: fall * 1.3, arms: ok && t > 2 ? "up" : null });
      const bxx = !ok && t > meet ? lerp(150, 200, clamp(t - meet)) : ax + 10 + Math.abs(Math.sin(t * 6)) * 2;
      c.save(); c.translate(bxx, gy - 2); c.scale(2, 2); ball(c, 0, 0); c.restore();
    }
    vignette(c, W, H, 0.3);
  };
}

export function drawLanceScene(sc: Scene): DrawFn {
  if (sc.type === "escanteio") return cornerScene(sc);
  if (sc.type === "passe" || sc.type === "drible") return sideScene(sc);
  return shotScene(sc);
}

// ------------------------------------------------------------ CENA DO GOL IMPORTANTE
export type GoalCut = { scorer: MPlayer; mates: MPlayer[]; gk?: MPlayer | null; colors: { p: string; s: string }; foeColors: { p: string; s: string }; option?: string; crest?: string | null };
export const GOAL_CUT_SECONDS = 8.6;
export function drawGolCutscene(g: GoalCut): DrawFn {
  const shot = shotScene({ type: "chute", result: "gol", actor: g.scorer, gk: g.gk, colors: g.colors, foeColors: g.foeColors, option: g.option ?? "colocado" });
  const R = rng(5);
  const confetti = Array.from({ length: 120 }, () => ({ x: R() * W, y: -R() * 200, v: 20 + R() * 30, w: R() * 6.28, c: [g.colors.p, g.colors.s, "#ffd166", "#ffffff"][Math.floor(R() * 4)] }));
  const mates = g.mates.slice(0, 4);
  return (c, t) => {
    if (t < 2.6) { shot(c, t, 0); }
    else if (t < 4.8) {
      // corrida: câmera acompanhando de lado
      const tt = t - 2.6, scroll = tt * 160;
      for (let j = 0; j < 6; j++) rect(c, 0, j, W, 1, mix("#070a18", "#141a33", j / 6));
      stands(c, t, 2, 76, [g.colors.p, g.colors.s], { scroll: scroll * 0.5, jump: 1, seed: 52, flags: true });
      adBoards(c, t, 76, 10, [g.colors.p, g.colors.s], scroll, g.crest);
      for (let y = 86; y < H; y++) rect(c, 0, y, W, 1, mix("#226b35", "#2f8f45", (y - 86) / (H - 86)));
      for (let i = -1; i < 14; i++) { const x = i * 28 - (scroll % 28); rect(c, x, 86, 14, H - 86, "#ffffff0a"); }
      for (let i = 0; i < 14; i++) rect(c, ((i * 53 - scroll * 1.6) % 340 + 340) % 340 - 10, 120 + (i * 17) % 50, 6, 0.5, "#ffffff22"); // riscos de velocidade
      person(c, { app: g.scorer.app, kit: g.scorer.kit }, 150 + Math.sin(tt * 2) * 6, 172, { scale: 4.2, pose: "run", frame: tt * 14, arms: "up", bob: Math.abs(Math.sin(tt * 14)) * 2 });
      const z = ease(tt / 0.4);
      textOutline(c, "GOOOOL!", 160, 22, "#ffd166", "#1a1424", Math.round(2 + z * 3), "center");
      if (tt < 0.15) { c.save(); c.globalAlpha = 1 - tt / 0.15; rect(c, 0, 0, W, H, "#ffffff"); c.restore(); }
    } else {
      // comemoração na bandeirinha com o time
      const tt = t - 4.8;
      for (let j = 0; j < 8; j++) rect(c, 0, j, W, 1, mix("#070a18", "#141a33", j / 8));
      stands(c, t, 2, 66, [g.colors.p, g.colors.s], { jump: 1, seed: 61, flags: true });
      adBoards(c, t, 66, 9, [g.colors.p, g.colors.s], 0, g.crest);
      for (let y = 75; y < H; y++) { const k = (y - 75) / (H - 75); rect(c, 0, y, W, 1, (Math.floor((y - 75) / (6 + k * 12)) % 2) ? mix("#226b35", "#2f8f45", k) : mix("#1f6331", "#2a8240", k)); }
      rect(c, 0, 92, W, 1, "#e8f5e9"); rect(c, 290, 92, 1, H, "#e8f5e9");
      rect(c, 292, 70, 1, 24, "#e2e8f0"); for (let i = 0; i < 9; i++) rect(c, 293 + i, 70 + Math.sin(t * 6 + i * 0.7), 1, 6, i % 2 ? "#facc15" : "#ef4444");
      // fotógrafos
      for (let k = 0; k < 5; k++) { const fx = 30 + k * 60; rect(c, fx, 80, 6, 8, "#1f2937"); rect(c, fx + 1, 79, 4, 3, "#0b0d14"); if ((Math.floor(t * 7) + k * 3) % 9 === 0) glow(c, fx + 3, 80, 22, "#ffffff", 0.6); }
      const sx = lerp(60, 236, ease(tt / 1.1));
      // companheiros chegando e pulando em volta
      mates.forEach((m, i) => {
        const arrive = 0.6 + i * 0.25, k = ease((tt - arrive + 0.7) / 0.9);
        const fx = lerp(-30 - i * 20, 210 + [-34, 30, -18, 16][i], k), fy = 160 + [6, 4, -14, -16][i];
        const there = tt > arrive + 0.2;
        person(c, { app: m.app, kit: m.kit }, fx, fy, { scale: 3, pose: there ? undefined : "run", frame: tt * 12, arms: there ? "up" : null, bob: there ? Math.max(0, Math.sin(tt * 9 + i)) * 7 : 0 });
      });
      person(c, { app: g.scorer.app, kit: g.scorer.kit }, sx, 168, { scale: 3.6, pose: tt < 1.2 ? "slide" : undefined, arms: "up", bob: tt > 1.2 ? Math.max(0, Math.sin(tt * 8)) * 5 : 0 });
      if (tt < 1.1) for (let i = 0; i < 6; i++) rect(c, sx - 20 - i * 6, 168 - (i % 3), 4, 1, "#d4e8c4");   // grama levantando
      for (const p of confetti) { const y = ((p.y + tt * p.v) % 200) - 10, x = p.x + Math.sin(t * 2 + p.w) * 4; rect(c, x, y, Math.abs(Math.sin(t * 6 + p.w)) * 2 + 0.5, 1.5, p.c); }
      if (tt < 0.15) { c.save(); c.globalAlpha = 1 - tt / 0.15; rect(c, 0, 0, W, H, "#ffffff"); c.restore(); }
      vignette(c, W, H, 0.3);
    }
    const out = GOAL_CUT_SECONDS - t;
    if (out < 0.4) { c.save(); c.globalAlpha = clamp(1 - out / 0.4); rect(c, 0, 0, W, H, "#000"); c.restore(); }
    if (t < 0.3) { c.save(); c.globalAlpha = 1 - t / 0.3; rect(c, 0, 0, W, H, "#000"); c.restore(); }
    hp(c, -1, -1, "#000");
  };
}

// ============================================================ INTERVALO: VESTIÁRIO (todos veem)
/** mood: como o time reagiu à fala (sobe/desce/igual). talking: o treinador já está falando */
export type HalftimeState = { side: MSide | null; coach: { app: Appearance | null; outfit?: string | null } | null; talking: boolean; mood: "up" | "down" | "flat" | null; score: string; tone: string | null };
export function drawIntervalo(bg: DrawFn, get: () => HalftimeState): DrawFn {
  return (c, t, frame) => {
    const S = get();
    bg(c, t, frame);
    // placar do intervalo no topo
    rect(c, 4, 4, 70, 13, "#0b0d14ee"); rect(c, 4, 16, 70, 1, "#e3b458");
    textOutline(c, "INTERVALO " + S.score, 39, 8, "#ffffff", "#0b0d14", 1, "center");
    drawCrest(c, S.side?.crest, 82, 10, 12, { pixel: true });
    if (!S.side) return;
    // jogadores sentados no banco (de frente pra câmera), reagindo à fala
    const ps = S.side.players.slice(0, 7);
    ps.forEach((p, i) => {
      const x = 52 + i * 30 + (i % 2 ? 2 : 0), y = 113;
      const react = S.mood === "up" ? Math.abs(Math.sin(t * 6 + i)) * 2 : S.mood === "down" ? -0.5 : 0;
      const nod = S.talking && !S.mood ? (Math.floor(t * 1.5 + i * 0.7) % 4 === 0 ? 1 : 0) : 0;
      person(c, { app: p.app, kit: p.kit, gk: p.gk }, x, y - react, { scale: 1.25, bob: nod, arms: S.mood === "up" && (i + Math.floor(t * 2)) % 3 === 0 ? "up" : null, flip: i > 3 });
      if (S.mood === "down" && i % 2 === 0) rect(c, x - 4, y - 32, 8, 1, "#00000055");      // cabeça baixa
    });
    // garrafinhas e toalhas no chão
    for (let i = 0; i < 6; i++) { const bx = 64 + i * 37; rect(c, bx, 124, 2, 5, i % 2 ? "#38bdf8" : "#f8fafc"); rect(c, bx, 123, 2, 1, "#1d4ed8"); }
    // treinador em pé na frente, gesticulando
    const cx = 160 + Math.sin(t * 0.8) * (S.talking ? 26 : 4), cy = 172;
    const gesture = S.talking && Math.floor(t * 3) % 2 === 0;
    person(c, { app: S.coach?.app ?? {}, outfit: S.coach?.outfit ?? "terno_preto" }, cx, cy, { scale: 1.9, arms: gesture ? "up" : null, flip: Math.sin(t * 0.8) < 0, shadow: true });
    // prancheta
    rect(c, cx + 8, cy - 30, 7, 9, "#8a5a32"); rect(c, cx + 9, cy - 29, 5, 7, "#f8fafc"); rect(c, cx + 10, cy - 27, 3, 0.6, "#1d4ed8"); rect(c, cx + 10, cy - 25, 2, 0.6, "#dc2626");
    // "..." pensando enquanto decide
    if (!S.talking) for (let k = 0; k < 3; k++) { const on = Math.floor(t * 3) % 4 > k; rect(c, cx - 4 + k * 4, cy - 52, 2, 2, on ? "#ffffff" : "#ffffff44"); }
    if (S.mood === "up") for (let k = 0; k < 10; k++) { const a = (t * 1.2 + k * 0.37) % 1; hp(c, 40 + ((k * 53) % 240), 100 - a * 60, k % 2 ? S.side.colors.p : "#facc15"); }
    vignette(c, W, H, 0.28);
  };
}
