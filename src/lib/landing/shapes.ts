// Formas da página inicial: cada cena é uma lista de blocos (posição, tamanho, cor, comportamento).
// O motor (engine.ts) leva os MESMOS blocos de uma forma para a outra conforme a rolagem.
import type { Appearance, KitDesign } from "@/lib/game/pixel";
import { HAIR_COLORS } from "@/lib/game/pixel";
import { buildSpriteHD } from "@/lib/game/pixelHD";

/** comportamento de cada bloco (lido no shader) */
export const K = { fixo: 0, torcida: 1, luz: 2, bola: 3, goleiro: 4, carro: 5, corpo: 6, logo: 7, janela: 8, confete: 9, jogador: 20, pelota: 40, pelotaLogo: 41, golEsq: 42, golDir: 43, redeEsq: 44, redeDir: 45, jogadorLogo: 60 } as const;

export type Vox = { p: [number, number, number]; s: [number, number, number]; c: [number, number, number]; k: number };
export type Look = { app: Appearance; kit: KitDesign };

const rgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const mul = (c: [number, number, number], k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];
export function rng(seed: number) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

class Bag {
  v: Vox[] = [];
  add(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string | [number, number, number], k: number = K.fixo) {
    this.v.push({ p: [x, y, z], s: [sx, sy, sz], c: typeof c === "string" ? rgb(c) : c, k });
  }
}

// ------------------------------------------------------------ peças
const GRASS = ["#2fa653", "#278f47"];
function pitch(b: Bag, w: number, d: number, tile: number, z0 = 0) {
  const nx = Math.round(w / tile), nz = Math.round(d / tile);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const c = rgb(GRASS[Math.floor(i / 2) % 2]);
    b.add((i + 0.5) * tile - w / 2, -0.15, (j + 0.5) * tile - d / 2 + z0, tile, 0.3, tile, mul(c, 0.94 + ((i * 7 + j * 13) % 5) * 0.025));
  }
}
function line(b: Bag, x: number, z: number, w: number, d: number) { b.add(x, 0.02, z, w, 0.05, d, "#eef2f8"); }

function tower(b: Bag, x: number, z: number, h: number, face: number) {
  for (let i = 0; i < 6; i++) b.add(x, (i + 0.5) * (h / 6), z, 0.35, h / 6, 0.35, "#34435f");
  b.add(x, h + 0.9, z - face * 0.2, 3.4, 2.1, 0.25, "#22304a");
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.add(x + (i - 1.5) * 0.8, h + 0.25 + j * 0.65, z + face * 0.05, 0.6, 0.48, 0.3, "#fff6d8", K.luz);
}

const SKIN = ["#ffdcb8", "#f3c48c", "#e0a96a", "#c68642", "#8d5524", "#5a3519"];
/** arquibancada reta, degraus subindo para longe do campo */
function stand(b: Bag, o: { cx: number; cz: number; len: number; rows: number; ax: "x" | "z"; dir: number; gap: number; kit: KitDesign; seed: number }) {
  const r = rng(o.seed), step = 0.62, rise = 0.46;
  for (let i = 0; i < o.rows; i++) {
    const off = i * step * o.dir, y = 0.35 + i * rise, L = o.len + i * step * 1.2;
    const cx = o.ax === "x" ? o.cx : o.cx + off, cz = o.ax === "x" ? o.cz + off : o.cz;
    b.add(cx, y / 2, cz, o.ax === "x" ? L : step, y, o.ax === "x" ? step : L, i % 2 ? "#26344f" : "#2b3b59");
    const n = Math.floor(L / o.gap);
    for (let j = 0; j < n; j++) {
      if (r() < 0.12) continue;
      const t = (j + 0.5) * o.gap - L / 2;
      // mosaico: faixas largas com as cores do clube
      const band = Math.floor((j + i) / 5) % 2 === 0;
      const base = r() < 0.16 ? "#eef2f8" : band ? o.kit.primary : o.kit.secondary;
      const c = mul(rgb(base), 0.82 + r() * 0.28);
      const h = 0.3 + r() * 0.08;
      const x = o.ax === "x" ? cx + t : cx, z = o.ax === "x" ? cz : cz + t;
      b.add(x, y + h / 2, z, 0.26, h, 0.24, c, K.torcida);
      b.add(x, y + h + 0.09, z, 0.18, 0.18, 0.18, SKIN[Math.floor(r() * 6)], K.torcida);
    }
  }
}

/** o boneco do jogo (32x49) com volume: cada pixel vira um bloco na frente e outro atrás */
function boneco(b: Bag, look: Look, x0: number, y0: number, z0: number, u: number, k: number, back = false, gk = false) {
  const px = buildSpriteHD(look.app, look.kit, { goalkeeper: gk });
  const on = new Set(px.map((p) => p.x + p.y * 100));
  const H = 48;
  const edge = (x: number, y: number) => { for (let d = 1; d < 6; d++) if (!on.has(x - d + y * 100) || !on.has(x + d + y * 100) || (!on.has(x + (y - d) * 100) && y < 24)) return d; return 6; };
  const hair = rgb(HAIR_COLORS[look.app.hairColor ?? 0]);
  const careca = look.app.hair === "careca";
  const skin = rgb(SKIN[look.app.skin ?? 1]);
  for (const p of px) {
    if (p.y > H) continue;
    const e = edge(p.x, p.y), head = p.y < 25;
    const half = u * (head ? 1.5 + Math.min(e, 5) * 1.05 : 1.5 + Math.min(e, 4) * 0.7);
    const x = (p.x - 15.5) * u, y = (H - p.y - 0.5) * u, c = rgb(p.c);
    const f = back ? -1 : 1;
    b.add(x0 + x * f, y0 + y, z0 + (half / 2) * f, u, u, half, c, k);
    // nuca: sem rosto atrás
    const cb = head && p.y < 23 ? (careca || p.y > 19 ? mul(skin, 0.94 - (p.y % 2) * 0.02) : mul(hair, 1 + (p.x % 3) * 0.12)) : c;
    b.add(x0 + x * f, y0 + y, z0 - (half / 2) * f, u, u, half, cb, k);
  }
}

function bola(b: Bag, x: number, y: number, z: number, r: number, k: number) {
  const n = 3, u = r / (n + 0.5);
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let l = -n; l <= n; l++) {
    const d = Math.sqrt(i * i + j * j + l * l);
    if (d > n + 0.3 || d < n - 0.75) continue;
    const dark = (Math.abs(i) === n && Math.abs(j) + Math.abs(l) <= 1) || (Math.abs(j) === n && Math.abs(i) + Math.abs(l) <= 1) || (Math.abs(l) === n && Math.abs(j) + Math.abs(i) <= 1) || (Math.abs(i) === 2 && Math.abs(j) === 2 && Math.abs(l) <= 1 && l === 0);
    b.add(x + i * u, y + j * u, z + l * u, u, u, u, dark ? "#1b2436" : "#f6f8fc", k);
  }
}

// ------------------------------------------------------------ 0 · LOGO
function logoCells(): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  const put = (ox: number, oy: number, w: number, h: number, inside: (x: number, y: number) => boolean) => {
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (inside(x, y)) out.push({ x: ox + x, y: oy + y });
  };
  const cut = (dx: number, dy: number) => dx + dy >= 4 || (dx >= 2 && dy >= 1 && dx + dy >= 3);
  // y cresce para cima
  put(0, 0, 22, 20, (x, y) => cut(x, y) && cut(x, 19 - y) && !(x >= 10 && y >= 7 && y < 13));
  put(23, 0, 17, 20, (x, y) => x < 8 || y < 7);
  put(41, 0, 19, 20, (x, y) => cut(x, y) && cut(18 - x, y) && !(x >= 8 && x < 11 && y >= 7));
  put(61, 0, 19, 20, (x, y) => cut(18 - x, y) && cut(18 - x, 19 - y) && !(x >= 17 && y >= 9 && y < 12) && !(x >= 9 && x < 12 && ((y >= 5 && y < 8) || (y >= 12 && y < 15))));
  put(29, 21, 7, 9, (x, y) => y >= 6 || (x >= 2 && x < 5));
  put(37, 21, 7, 9, (x, y) => x < 3 || x >= 4 || (y >= 3 && y < 6));
  put(45, 21, 6, 9, (x, y) => x < 3 || y < 3 || y >= 7 || (y >= 4 && y < 6));
  put(11, 22, 16, 4, () => true);
  put(53, 22, 16, 4, () => true);
  return out;
}
export function logo(kit: KitDesign): Vox[] {
  const b = new Bag(), u = 0.125, cells = logoCells(), on = new Set(cells.map((c) => c.x * 100 + c.y)), D = 7, Y = 1.55;
  for (const { x, y } of cells) {
    const rim = !on.has((x - 1) * 100 + y) || !on.has((x + 1) * 100 + y) || !on.has(x * 100 + y - 1) || !on.has(x * 100 + y + 1);
    const local = y >= 21 ? (y - 21) / 9 : y / 20;
    const tone = local < 0.2 ? "#f08c12" : local < 0.45 ? "#fba51c" : "#ffb62c";
    b.add((x - 39.5) * u, Y + (y + 0.5) * u, (D / 2) * u, u, u, u, tone, K.logo);
    if (!rim) continue;
    // lateral: um bloco claro e o resto da profundidade em duas peças (menos blocos, mesmo desenho)
    b.add((x - 39.5) * u, Y + (y + 0.5) * u, (D / 2 - 1) * u, u, u, u, "#d97a0c", K.logo);
    b.add((x - 39.5) * u, Y + (y + 0.5) * u, (D / 2 - 2 - (D - 3) / 2) * u, u, u, (D - 2) * u, "#9a4c06", K.logo);
  }
  pitch(b, 34, 27, 1, 4);
  line(b, 0, 3.4, 34, 0.12); line(b, 0, -8.8, 34, 0.12);
  for (const q of [-1, 1]) {
    const k = q < 0 ? K.golEsq : K.golDir;
    gol(b, 0, q, k, q < 0 ? K.redeEsq : K.redeDir);
    b.add(0, 0.02, 0, 0.12, 0.05, 5.4, "#eef2f8", k); b.add(-q * 1.7, 0.02, 0, 0.12, 0.05, 5.4, "#eef2f8", k);
    for (const z of [-2.7, 2.7]) b.add(-q * 0.85, 0.02, z, 1.7, 0.05, 0.12, "#eef2f8", k);
  }
  times(b, kit, K.jogadorLogo); bola(b, 0, 0, 0, 0.21, K.pelotaLogo);
  stand(b, { cx: 0, cz: -11, len: 36, rows: 8, ax: "x", dir: -1, gap: 0.62, kit, seed: 3 });
  tower(b, -12.5, -9.6, 7.6, 1); tower(b, 12.5, -9.6, 7.6, 1);
  return b.v;
}

// ------------------------------------------------------------ 1 · JOGADOR
export function jogador(look: Look): Vox[] {
  const b = new Bag();
  boneco(b, look, 0, 0.12, 0, 0.1, K.corpo);
  const t = 0.42;
  for (let i = -11; i <= 11; i++) for (let j = -11; j <= 11; j++) {
    const d = Math.hypot(i, j);
    if (d > 10.6) continue;
    const rim = d > 9.5;
    b.add(i * t, rim ? -0.1 : -0.14, j * t, t, rim ? 0.5 : 0.42, t, rim ? "#ffd23f" : GRASS[(i + 40) % 4 < 2 ? 0 : 1], rim ? K.luz : K.fixo);
  }
  for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) if (Math.hypot(i, j) < 9.2) b.add(i * 0.44, -0.62, j * 0.44, 0.44, 0.55, 0.44, "#1c2943");
  bola(b, 1.75, 0.5, 1.5, 0.42, K.fixo);
  return b.v;
}

// ------------------------------------------------------------ o gol
/** Gol de Fut7 com rede de verdade. x0 = linha do gol, lado = para onde a rede vai (-1 esquerda, 1 direita).
 *  ferro/rede = comportamento dos blocos (no campo da logo o motor posiciona e balança a rede). */
function gol(b: Bag, x0: number, lado: number, ferro: number, rede: number) {
  const L = 3.8, A = 2, P = 0.16, topo = 0.62, pe = 1.25, branco = "#ffffff", cinza = "#aab6cc", fio = "#e3eaf6", n = 7;
  const fundo = (y: number) => topo + (pe - topo) * Math.pow(1 - y / A, 1.5);   // a rede abre para trás perto do chão
  const X = (d: number) => x0 + d * lado;
  for (const s of [-1, 1]) {
    const z = (s * L) / 2;
    for (let i = 0; i < 5; i++) b.add(X(0), (i + 0.5) * (A / 5), z, P, A / 5, P, branco, ferro);          // trave
    b.add(X(0), 0.05, z, P * 1.9, 0.1, P * 1.9, cinza, ferro);                                              // sapata
    b.add(X(0), A + P / 2, z, P, P, P, branco, ferro);
    b.add(X(topo / 2), A + 0.04, z, topo, 0.08, 0.08, cinza, ferro);                                        // braço de cima
    b.add(X(pe / 2), 0.05, z, pe, 0.09, 0.09, cinza, ferro);                                                // base lateral
    for (let i = 0; i < n; i++) { const y = ((i + 0.5) * A) / n; b.add(X(fundo(y)), y, z, 0.08, A / n + 0.02, 0.08, cinza, ferro); }
  }
  for (let i = 0; i < 8; i++) b.add(X(0), A + P / 2, ((i + 0.5) / 8 - 0.5) * (L - P), P, P, (L - P) / 8, branco, ferro);   // travessão
  b.add(X(pe), 0.05, 0, 0.09, 0.09, L, cinza, ferro); b.add(X(topo), A + 0.04, 0, 0.08, 0.08, L, cinza, ferro);
  // malha: fundo, teto e laterais
  const f = 0.026, m = 0.2, nz = Math.round(L / m), ny = Math.round(A / m);
  for (let i = 1; i < nz; i++) {
    const z = i * m - L / 2;
    for (let j = 0; j < n; j++) { const y = ((j + 0.5) * A) / n; b.add(X(fundo(y)), y, z, f, A / n + 0.03, f, fio, rede); }
    b.add(X(topo / 2), A + 0.06, z, topo, f, f, fio, rede);
  }
  for (let j = 1; j < ny; j++) {
    const y = j * m, d = fundo(y);
    for (let q = 0; q < 6; q++) b.add(X(d), y, ((q + 0.5) / 6 - 0.5) * L, f, f, L / 6, fio, rede);
    for (const s of [-1, 1]) b.add(X(d / 2), y, (s * L) / 2, d, f, f, fio, rede);
  }
  for (const k of [0.2, 0.4]) b.add(X(k), A + 0.06, 0, f, f, L, fio, rede);
  for (const s of [-1, 1]) for (const k of [0.2, 0.4, 0.6, 0.8, 1]) { const h = k <= topo ? A : A * (1 - Math.pow((k - topo) / (pe - topo), 1 / 1.5)); b.add(X(k), h / 2, (s * L) / 2, f, h, f, fio, rede); }
}

// ------------------------------------------------------------ 2 · ESTÁDIO
/** cor do visitante: a que mais se afasta do uniforme da casa */
export function corVisitante(kit: KitDesign) {
  const a = rgb(kit.primary);
  return ["#f4f6fb", "#ffc61a", "#1f5fd6", "#d3122f"].map((c) => ({ c, d: rgb(c).reduce((s, v, i) => s + (v - a[i]) ** 2, 0) })).sort((x, y) => y.d - x.d)[0].c;
}
/** jogador pequeno de blocos, olhando para +z; o motor anda com ele e balança as pernas */
function atleta(b: Bag, k: number, camisa: string, faixa: string, calcao: string, meiao: string, pele: string, cabelo: string) {
  b.add(0, 0.05, 0, 0.62, 0.03, 0.5, "#1c6e38", k);
  for (const [s, part] of [[-1, 0.25], [1, 0.5]]) {
    b.add(s * 0.11, 0.32, 0, 0.16, 0.36, 0.17, meiao, k + part); b.add(s * 0.11, 0.11, 0.04, 0.17, 0.12, 0.27, "#12151f", k + part);
  }
  b.add(0, 0.58, 0, 0.42, 0.22, 0.26, calcao, k);
  b.add(0, 0.87, 0, 0.46, 0.38, 0.28, camisa, k); b.add(0, 0.87, 0, 0.47, 0.11, 0.29, faixa, k);
  for (const s of [-1, 1]) { b.add(s * 0.295, 0.95, 0, 0.13, 0.22, 0.17, camisa, k); b.add(s * 0.295, 0.76, 0, 0.11, 0.18, 0.14, pele, k); }
  b.add(0, 1.25, 0, 0.36, 0.36, 0.34, pele, k);
  b.add(0, 1.44, -0.02, 0.4, 0.13, 0.4, cabelo, k); b.add(0, 1.3, -0.16, 0.39, 0.24, 0.1, cabelo, k);
}
function trave(b: Bag, x: number, z: number, w: number, h: number, ax: "x" | "z", dir: number, t = 0.16) {
  const at = (u: number, y: number, su: number, sy: number) => ax === "x" ? b.add(x + u, y, z, su, sy, t, "#ffffff") : b.add(x, y, z + u, t, sy, su, "#ffffff");
  at(-w / 2, h / 2, t, h); at(w / 2, h / 2, t, h); at(0, h, w + t, t);
  void dir;
}
function times(b: Bag, kit: KitDesign, k0: number) {
  const fora = corVisitante(kit), r = rng(8), cab = ["#17151c", "#3b2314", "#6b4423", "#ecc879", "#c1442e"];
  for (let i = 0; i < 14; i++) {
    const pele = SKIN[Math.floor(r() * 6)], cabelo = cab[Math.floor(r() * 5)], k = k0 + i;
    if (i % 7 === 0) { const g = i ? "#ff7a2f" : "#b04cff"; atleta(b, k, g, "#12151f", "#12151f", g, pele, cabelo); }
    else if (i < 7) atleta(b, k, kit.primary, kit.secondary, kit.shorts ?? kit.secondary, kit.socks ?? kit.primary, pele, cabelo);
    else atleta(b, k, fora, fora, fora === "#f4f6fb" ? "#26344f" : "#f4f6fb", fora, pele, cabelo);
  }
}
export function estadio(kit: KitDesign): Vox[] {
  const b = new Bag(), W = 18, D = 11;
  pitch(b, W + 1.5, D + 1.5, 0.75);
  line(b, 0, D / 2, W, 0.1); line(b, 0, -D / 2, W, 0.1); line(b, W / 2, 0, 0.1, D); line(b, -W / 2, 0, 0.1, D); line(b, 0, 0, 0.1, D);
  for (let a = 0; a < 28; a++) { const g = (a / 28) * Math.PI * 2; b.add(Math.cos(g) * 1.7, 0.02, Math.sin(g) * 1.7, 0.26, 0.05, 0.26, "#eef2f8"); }
  for (const s of [-1, 1]) {
    line(b, s * (W / 2 - 2.4), 0, 0.1, 6); line(b, s * (W / 2 - 1.2), 3, 2.4, 0.1); line(b, s * (W / 2 - 1.2), -3, 2.4, 0.1);
    gol(b, (s * W) / 2, s, K.fixo, K.fixo);
  }
  times(b, kit, K.jogador); bola(b, 0, 0, 0, 0.21, K.pelota);
  const g = 0.56;
  stand(b, { cx: 0, cz: -D / 2 - 1.4, len: W, rows: 8, ax: "x", dir: -1, gap: g, kit, seed: 11 });
  stand(b, { cx: 0, cz: D / 2 + 1.4, len: W, rows: 4, ax: "x", dir: 1, gap: g, kit, seed: 12 });
  stand(b, { cx: -W / 2 - 1.4, cz: 0, len: D, rows: 7, ax: "z", dir: -1, gap: g, kit, seed: 13 });
  stand(b, { cx: W / 2 + 1.4, cz: 0, len: D, rows: 7, ax: "z", dir: 1, gap: g, kit, seed: 14 });
  // cobertura e faixa de luz do setor principal
  for (let i = 0; i < 14; i++) {
    const x = (i - 6.5) * 1.75;
    b.add(x, 6.5, -D / 2 - 5, 1.7, 0.2, 4.2, i % 2 ? "#dfe6f2" : kit.primary);
    b.add(x, 6.3, -D / 2 - 2.95, 1.2, 0.18, 0.18, "#fff6d8", K.luz);
    if (i % 3 === 0) b.add(x, 3.2, -D / 2 - 6.9, 0.3, 6.5, 0.3, "#34435f");
  }
  tower(b, -13.6, -8.4, 8, 1); tower(b, 13.6, -8.4, 8, 1);
  return b.v;
}

// ------------------------------------------------------------ 3 · O LANCE
export const BOLA0: [number, number, number] = [1.1, 0.42, 4.2];
export const GOL_Z = -5;
export function lance(look: Look): Vox[] {
  const b = new Bag(), GW = 13, GH = 5.4;
  pitch(b, 30, 17, 1, 1.5);
  line(b, 0, GOL_Z, 28, 0.14); line(b, 0, 0.6, 17, 0.14); line(b, -8.5, -2.2, 0.14, 5.6); line(b, 8.5, -2.2, 0.14, 5.6);
  trave(b, 0, GOL_Z, GW, GH, "x", 1, 0.28);
  for (let i = 1; i < 22; i++) b.add(-GW / 2 + (i * GW) / 22, GH / 2, GOL_Z - 1.8, 0.045, GH, 0.045, "#b9c6dc");
  for (let j = 0; j < 10; j++) b.add(0, (j + 0.5) * (GH / 10), GOL_Z - 1.8, GW, 0.045, 0.045, "#b9c6dc");
  const gkKit: KitDesign = { primary: "#ffcc33", secondary: "#111111", pattern: "liso", shorts: "#111111", socks: "#ffcc33", trim: "#111111", sleeves: "longa" };
  boneco(b, { app: { skin: 4, hair: "afro", hairColor: 0, boots: "#ff3b30" }, kit: gkKit }, 0, 0.05, GOL_Z + 0.5, 0.083, K.goleiro, false, true);
  boneco(b, look, -1.15, 0.05, 5, 0.083, K.fixo, true);
  bola(b, ...BOLA0, 0.4, K.bola);
  stand(b, { cx: 0, cz: GOL_Z - 4, len: 32, rows: 9, ax: "x", dir: -1, gap: 0.64, kit: look.kit, seed: 21 });
  return b.v;
}

// ------------------------------------------------------------ 4 · CIDADE
const F35: Record<string, string> = { A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111", G: "011100101101011", I: "111010010010111", L: "100100100100111", N: "101111111111101", O: "010101101101010", P: "110101110100100", R: "110101110101101", U: "101101101101111", F: "111100110100100", S: "011100010001110", V: "101101101101010", T: "111010010010010" };
function neon(b: Bag, s: string, x: number, y: number, z: number, u: number, c: string) {
  [...s].forEach((ch, i) => [...(F35[ch] ?? "")].forEach((on, n) => {
    if (on === "1") b.add(x + ((n % 3) + i * 4 - (s.length * 4 - 1) / 2) * u, y + (4 - Math.floor(n / 3)) * u, z, u * 0.94, u * 0.94, u * 0.6, c, K.luz);
  }));
}
/** emPe = celular: os lugares ficam em duas colunas, todos dentro da tela estreita */
export function cidade(emPe: boolean): Vox[] {
  const b = new Bag(), r = rng(77), S = 4.2;
  const tones = ["#2a3a5c", "#33335e", "#23405a", "#3a3557", "#2c4a5e"];
  const lights = ["#ffd98a", "#ffe9b8", "#9fdcff", "#ffc24d"];
  b.add(0, -0.3, 0, 36, 0.4, 32, "#151e31");
  const signs: Record<string, [string, string]> = emPe
    ? { "-1,1": ["PAGODE", "#ffd23f"], "0,1": ["BALADA", "#ff4f7b"], "-1,0": ["CASSINO", "#47e584"], "0,0": ["FUTSAL", "#eef2f8"], "-1,-1": ["PRAIA", "#4cc9ff"], "0,-1": ["VIP", "#ff9a3c"] }
    : { "-1,1": ["PAGODE", "#ffd23f"], "1,1": ["BALADA", "#ff4f7b"], "0,0": ["CASSINO", "#47e584"], "-2,0": ["VIP", "#ff9a3c"], "1,0": ["FUTSAL", "#eef2f8"], "0,-1": ["PRAIA", "#4cc9ff"] };
  for (let i = -4; i <= 4; i++) for (let j = -3; j <= 2; j++) {
    const cx = i * S, cz = j * S, key = `${i},${j}`;
    b.add(cx, -0.02, cz, 3, 0.2, 3, "#26334d");
    const lugar = signs[key]?.[0];
    if (lugar === "FUTSAL") {   // quadra com refletores
      b.add(cx, 0.12, cz, 3, 0.1, 2.8, "#2a6fd0"); b.add(cx, 0.18, cz, 2.7, 0.03, 2.4, "#3b86ea");
      b.add(cx, 0.21, cz, 0.06, 0.03, 2.4, "#eef2f8"); b.add(cx, 0.21, cz, 0.7, 0.03, 0.06, "#eef2f8");
      for (const t of [-1.3, 1.3]) { b.add(cx + t, 0.5, cz, 0.07, 0.07, 0.9, "#ffffff"); for (const q of [-0.45, 0.45]) b.add(cx + t, 0.33, cz + q, 0.07, 0.4, 0.07, "#ffffff"); }
      for (const [t, q, c] of [[-0.7, 0.4, "#ff4f7b"], [-0.3, -0.6, "#ff4f7b"], [0.5, 0.2, "#ffd23f"], [0.9, -0.5, "#ffd23f"]] as const) { b.add(cx + t, 0.42, cz + q, 0.16, 0.3, 0.14, c, K.torcida); b.add(cx + t, 0.65, cz + q, 0.15, 0.15, 0.15, "#c68642", K.torcida); }
      for (const t of [-1.35, 1.35]) b.add(cx + t, 0.9, cz - 1.2, 0.08, 1.7, 0.08, "#8b98b3");
      neon(b, lugar, cx, 1.75, cz - 1.2, 0.155, signs[key][1]); continue;
    }
    if (lugar === "PRAIA") {   // areia, mar e guarda-sóis
      b.add(cx, 0.12, cz + 0.5, 3.2, 0.12, 2, "#e9cf94"); b.add(cx, 0.1, cz - 1, 3.2, 0.1, 1.2, "#2f9fe0"); b.add(cx, 0.17, cz - 0.42, 3.2, 0.04, 0.12, "#ffffff", K.torcida);
      for (const [t, q, c] of [[-1, 0.7, "#ff4f7b"], [0.1, 0.9, "#ffd23f"], [1.1, 0.5, "#47e584"]] as const) { b.add(cx + t, 0.5, cz + q, 0.06, 0.7, 0.06, "#ffffff"); b.add(cx + t, 0.88, cz + q, 0.8, 0.12, 0.8, c); b.add(cx + t, 0.98, cz + q, 0.4, 0.1, 0.4, "#ffffff"); }
      for (const t of [-1.2, 1.2]) b.add(cx + t, 0.75, cz - 1.2, 0.08, 1.3, 0.08, "#8b98b3");
      neon(b, lugar, cx, 1.45, cz - 1.2, 0.17, signs[key][1]); continue;
    }
    if (key === "2,1" || key === "-3,1") {   // praça arborizada
      b.add(cx, 0.12, cz, 2.8, 0.1, 2.8, GRASS[0]);
      for (const t of [-1, 0, 1]) for (const q of [-1, 1]) { b.add(cx + t, 0.4, cz + q, 0.14, 0.6, 0.14, "#6b4423"); b.add(cx + t, 0.95, cz + q, 0.6, 0.6, 0.6, "#2c7a45"); }
      continue;
    }
    const sign = signs[key];
    const h = sign ? 1.5 + (1 - j) * 0.35 : 1.6 + r() * (emPe ? (j < -1 ? 6 : j < 1 && (i < -1 || i > 0) ? 2.4 : 0.6) : j < -1 ? 6 : j < 1 ? 2.2 : 0.9) * (1 - Math.abs(i) * 0.06);
    const w = 2.3 + r() * 0.4, tone = tones[Math.floor(r() * tones.length)];
    b.add(cx, h / 2, cz, w, h, w, tone);
    b.add(cx, h + 0.08, cz, w + 0.14, 0.16, w + 0.14, mul(rgb(tone), 1.35));
    if (!sign && r() < 0.6) b.add(cx + 0.5, h + 0.45, cz - 0.4, 0.7, 0.6, 0.7, mul(rgb(tone), 0.8));
    const ny = Math.floor((h - 0.5) / 0.55);
    for (let y = 0; y < ny; y++) for (let q = 0; q < 4; q++) for (const side of [0, 1, 2]) {
      if (r() < 0.42) continue;
      const u = (q - 1.5) * 0.52, yy = 0.55 + y * 0.55, c = lights[Math.floor(r() * 4)];
      if (side === 0) b.add(cx + u, yy, cz + w / 2, 0.26, 0.28, 0.06, c, K.janela);
      else b.add(cx + (side === 1 ? w / 2 : -w / 2), yy, cz + u, 0.06, 0.28, 0.26, c, K.janela);
    }
    if (sign) neon(b, sign[0], cx, h + 0.35, cz + w / 2 - 0.2, sign[0].length > 6 ? 0.142 : sign[0].length > 3 ? 0.165 : 0.24, sign[1]);
  }
  // ruas com carros
  const cars = ["#ff4f7b", "#ffd23f", "#4cc9ff", "#eef2f8", "#47e584", "#ff9a3c"];
  for (let j = -3; j <= 2; j++) {
    const z = (j + 0.5) * S;
    for (let q = -9; q < 9; q++) b.add(q * 2 + 1, -0.08, z, 0.7, 0.04, 0.07, "#8b98b3");
    for (let n = 0; n < 5; n++) {
      const dir = n % 2 ? 1 : -1, x = -17 + r() * 34, zz = z + dir * 0.3, c = cars[Math.floor(r() * 6)];
      b.add(x, 0.12, zz, 0.75, 0.22, 0.36, c, K.carro + dir * 0.2);
      b.add(x, 0.3, zz, 0.4, 0.18, 0.32, "#16203a", K.carro + dir * 0.2);
      b.add(x + dir * 0.38, 0.13, zz, 0.06, 0.1, 0.3, "#fff6d8", K.carro + dir * 0.2);
    }
  }
  return b.v;
}

// ------------------------------------------------------------ 5 · TAÇA
export function taca(kit: KitDesign): Vox[] {
  const b = new Bag(), u = 0.115, r = rng(5);
  const perfil = [12, 12, 11.5, 11.5, 11, 11, 10.5, 10, 9.5, 9, 8.5, 8, 7.5, 7, 6, 5, 4, 3.5, 3, 3, 3, 3, 2.5, 2.5, 3, 3.5, 4.5, 5.5, 6.5, 7, 7];
  const H = perfil.length, Y = 1.3;
  perfil.forEach((hw, i) => {
    const y = Y + (H - i - 0.5) * u, R = Math.ceil(hw);
    const inner = i < 12 ? hw - 1.7 : hw - 1.3;
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z);
      if (d > hw || d < inner) continue;
      const a = Math.atan2(z, x), shine = 0.86 + 0.2 * Math.cos(a * 2 - 1) + (i < 2 ? 0.12 : 0);
      b.add(x * u, y, z * u, u, u, u, mul(rgb(i % 9 === 3 ? "#ffdf7a" : "#f5b829"), shine), K.corpo);
    }
  });
  for (const s of [-1, 1]) for (let a = -1.45; a <= 1.5; a += 0.16) for (const z of [-0.5, 0.5])
    b.add(s * (10.4 + Math.cos(a) * 5.4) * u, Y + (H - 7.5 - Math.sin(a) * 6) * u, z * u, u * 1.35, u * 1.35, u, a < 0 ? "#ffd04a" : "#d8930f", K.corpo);
  // A da série A
  ["01110", "10001", "11111", "10001", "10001"].forEach((row, y) => [...row].forEach((o, x) => { if (o === "1") b.add((x - 2) * u * 1.1, Y + (H - 4.5 - y) * u * 1, (11.2 - y * 0.35) * u, u * 1.1, u, u, "#8a5200", K.corpo); }));
  // pedestal
  for (let y = 0; y < 5; y++) for (let x = -5; x <= 5; x++) for (let z = -5; z <= 5; z++) if (Math.max(Math.abs(x), Math.abs(z)) === 5 || y === 4)
    b.add(x * 0.21, 0.14 + y * 0.25, z * 0.21, 0.21, 0.25, 0.21, y === 2 && Math.abs(x) < 4 && z === 5 ? "#ffd23f" : (x + y) % 2 ? "#123d30" : "#155040", K.corpo);
  pitch(b, 30, 16, 1, -1);
  stand(b, { cx: 0, cz: -9.6, len: 32, rows: 8, ax: "x", dir: -1, gap: 0.66, kit, seed: 31 });
  const cc = ["#ffd23f", "#ff4f7b", "#4cc9ff", "#47e584", "#eef2f8", kit.primary];
  for (let i = 0; i < 620; i++) b.add((r() - 0.5) * 22, r() * 11, (r() - 0.5) * 13 - 1, 0.15, 0.15, 0.04, cc[Math.floor(r() * 6)], K.confete);
  return b.v;
}

/** poeira de blocos: de onde a logo nasce quando a página abre */
export function poeira(n: number): Vox[] {
  const b = new Bag(), r = rng(9), c = ["#ffb62c", "#f08c12", "#2fa653", "#4cc9ff", "#26344f"];
  for (let i = 0; i < n; i++) { const a = r() * 6.28, d = 5 + r() * 16; b.add(Math.cos(a) * d, r() * 14 - 2, Math.sin(a) * d * 0.7 - 3, 0.09, 0.09, 0.09, c[Math.floor(r() * 5)]); }
  return b.v;
}
