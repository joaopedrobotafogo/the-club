// Salas do CT em pixel art (320 x 180). Cada uma tem 5 níveis: 1 abandonada, 2 simples, 3 arrumada, 4 profissional, 5 de elite.
// O que não se mexe é pintado uma vez (cachedArt); gente, telas, vapor e luzes vão por cima a cada quadro.
import {
  type Ctx, type DrawFn, type Person, type TimeOfDay, rect, hp, shade, mix, rng, text, textWidth, person, glow, tint, box, ball, OUTLINE,
  tex, floorShadow, baseboard, lightCone, vignette, drawCrest, crestImage, cachedArt, randomApp } from "./gfx";
import type { Appearance, KitDesign } from "@/lib/game/pixel";

export const W = 320, H = 180;
export const at = (x: number, y: number) => ({ x: (x / W) * 100, y: (y / H) * 100 });
type Cores = { p: string; s: string };
const nivel = (l: number) => Math.max(1, Math.min(5, l));
const CHAO = 100;      // linha onde a parede encontra o piso

// ------------------------------------------------------------ cores e luz
const lum = (h: string) => { const n = parseInt(h.replace("#", "").slice(0, 6), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11; };
/** cor do clube que aparece em parede escura (clube preto usa a segunda cor) */
const led = (k: Cores) => (lum(k.p) > 70 ? k.p : lum(k.s) > 70 ? k.s : "#ffd166");
/** cor do clube que aparece em parede clara */
const tinta = (k: Cores) => { const c = lum(k.p) < 190 ? k.p : lum(k.s) < 190 ? k.s : "#4b5563"; return lum(c) < 28 ? "#2b2f3b" : c; };
/** cor do clube em tapete e pano (preto puro vira grafite, senão perde o volume) */
const pano = (k: Cores) => (lum(k.p) < 28 ? "#2b2f3b" : k.p);
const sobre = (col: string) => (lum(col) > 140 ? "#1a1424" : "#ffffff");
const noite = (t: TimeOfDay) => t === "noite" || t === "madrugada";
const alfa = (c: Ctx, a: number, f: () => void) => { if (a <= 0.004) return; c.save(); c.globalAlpha = Math.min(1, a); f(); c.restore(); };
/** degradê em faixas de 2 px (sem borrão) */
function deg(c: Ctx, x: number, y: number, w: number, h: number, col: string, a0: number, a1: number) {
  const n = Math.max(1, Math.round(h / 2));
  for (let i = 0; i < n; i++) alfa(c, a0 + ((a1 - a0) * i) / Math.max(1, n - 1), () => rect(c, x, y + (h / n) * i, w, h / n, col));
}
/** sol da janela deitado no piso */
function sol(c: Ctx, x: number, w: number, tod: TimeOfDay, y0 = CHAO + 3, h = 46) {
  if (noite(tod)) return;
  const col = tod === "tarde" ? "#ffb060" : "#fff3c8";
  for (let i = 0; i < h; i += 1) alfa(c, 0.17 * (1 - i / h), () => { rect(c, x + i * 0.5, y0 + i, w / 2 - 1.5, 1, col); rect(c, x + i * 0.5 + w / 2 + 1, y0 + i, w / 2 - 1.5, 1, col); });
}
const reflexo = (c: Ctx, x: number, w: number, col: string, a = 0.12) => deg(c, x, CHAO + 2, w, 34, col, a, 0);

// ------------------------------------------------------------ peças que se repetem
const VIDRO: Record<TimeOfDay, [string, string, string]> = {
  madrugada: ["#070b1f", "#111a3a", "#1a2347"], noite: ["#0b1233", "#1b2a5a", "#141c3d"], manha: ["#9fd0ee", "#ffe3bd", "#7f9fb8"],
  dia: ["#6fbdf0", "#c9ebfb", "#7d9fb6"], tarde: ["#e07a55", "#ffcf8a", "#8a5266"],
};
/** janela com vista: prédios da cidade ou o campo do CT */
function janela(c: Ctx, x: number, y: number, w: number, h: number, tod: TimeOfDay, o: { vista?: "cidade" | "campo"; moldura?: string; colunas?: number; seed?: number; suja?: boolean } = {}) {
  const [a, b, pr] = VIDRO[tod], m = o.moldura ?? "#e8ebef", n = o.colunas ?? 2, r = rng(o.seed ?? 5);
  rect(c, x - 2, y - 2, w + 4, h + 4, OUTLINE); rect(c, x - 1.5, y - 1.5, w + 3, h + 3, m); rect(c, x - 1.5, y - 1.5, w + 3, 0.5, shade(m, 0.3));
  for (let i = 0; i < h; i += 2) rect(c, x, y + i, w, Math.min(2, h - i), mix(a, b, i / h));
  const base = y + h;
  if (o.vista === "campo") {
    const g = noite(tod) ? "#15402a" : tod === "tarde" ? "#6f8c3c" : "#4fa04a";
    rect(c, x, base - h * 0.42, w, 2, shade(pr, -0.1));
    for (let i = 0; i < w; i += 3) rect(c, x + i, base - h * 0.42 - 2 - Math.floor(r() * 3), Math.min(3, w - i), 5, shade(g, -0.35));
    for (let i = 0; i < w; i += 6) rect(c, x + i, base - h * 0.36, Math.min(6, w - i), h * 0.36, (i / 6) % 2 ? g : shade(g, 0.12));
    rect(c, x, base - h * 0.2, w, 0.5, "#ffffff"); rect(c, x + w * 0.4, base - h * 0.36 - 3, 0.5, 5, "#ffffff"); rect(c, x + w * 0.6, base - h * 0.36 - 3, 0.5, 5, "#ffffff"); rect(c, x + w * 0.4, base - h * 0.36 - 3, w * 0.2, 0.5, "#ffffff");
  } else for (let i = 0; i < w; ) {
    const bw = Math.min(5 + Math.floor(r() * 5), w - i), bh = h * (0.25 + r() * 0.4);
    rect(c, x + i, base - bh, bw, bh, shade(pr, (r() - 0.5) * 0.3));
    for (let k = 1.5; k < bh - 2; k += 3) for (let j = 1; j < bw - 1.5; j += 2) if (r() < (noite(tod) ? 0.5 : 0.25)) rect(c, x + i + j, base - bh + k, 1, 1, noite(tod) ? "#ffdf8a" : shade(pr, 0.35));
    i += bw;
  }
  alfa(c, 0.22, () => { for (let i = 0; i < h; i++) { rect(c, x + w * 0.16 + (h - i) * 0.4, y + i, 4, 1, "#ffffff"); rect(c, x + w * 0.16 + 6 + (h - i) * 0.4, y + i, 1.5, 1, "#ffffff"); } });
  if (o.suja) { alfa(c, 0.35, () => { for (let i = 0; i < 26; i++) rect(c, x + r() * (w - 3), y + r() * (h - 2), 1 + r() * 3, 1, "#5a5344"); }); }
  for (let i = 1; i < n; i++) { rect(c, x + (w / n) * i - 0.5, y, 1.5, h, m); rect(c, x + (w / n) * i + 0.5, y, 0.5, h, shade(m, -0.3)); }
  rect(c, x - 3, y + h + 1.5, w + 6, 2, OUTLINE); rect(c, x - 2.5, y + h + 1.5, w + 5, 1.5, shade(m, -0.05)); alfa(c, 0.18, () => rect(c, x - 1, y + h + 3.5, w + 4, 2, "#000000"));
}
/** rachadura na parede */
function racha(c: Ctx, x: number, y: number, n: number, seed: number, col: string) {
  const r = rng(seed); let a = x, b = y;
  for (let i = 0; i < n; i++) { rect(c, a, b, 1, 0.5, shade(col, -0.45)); rect(c, a, b + 0.5, 0.5, 0.5, shade(col, 0.15)); a += r() < 0.6 ? 0.5 : -0.5; b += 1; if (r() < 0.12) for (let k = 0; k < 5; k++) rect(c, a + k * 0.5, b + k * 0.5, 0.5, 0.5, shade(col, -0.4)); }
}
/** reboco caído mostrando o tijolo */
function reboco(c: Ctx, x: number, y: number, w: number, h: number, seed: number) {
  const r = rng(seed);
  for (let j = 0; j < h; j += 3) {
    const k = Math.sin((j / h) * Math.PI), a = x + (1 - k) * w * 0.4 + r() * 3, b = x + w - (1 - k) * w * 0.4 - r() * 3;
    rect(c, a - 0.5, y + j, b - a + 1, 3, "#3d342c");
    for (let i = a; i < b; i += 6) rect(c, i + ((j / 3) % 2 ? 0 : 1), y + j + 0.5, Math.min(5, Math.max(0, b - i - 1)), 2, ["#9a5a40", "#87492f", "#a8674b"][Math.floor(r() * 3)]);
  }
}
const mancha = (c: Ctx, x: number, y: number, w: number, h: number, col = "#3a3a24") => { for (let i = 0; i < 4; i++) deg(c, x + i * w * 0.1, y, w - i * w * 0.2, h * (0.5 + i * 0.16), col, 0.12, 0); };
/** folhagem em vaso; tipo muda o porte */
function planta(c: Ctx, x: number, y: number, alt = 22, vaso = "#c9793d") {
  floorShadow(c, x - 6, y, 13, 2, 0.28);
  const r = rng(Math.round(x * 7 + alt)), g = ["#1f6b35", "#2f8f45", "#46ad58", "#267a3c"];
  for (let i = 0; i < 9; i++) {
    const dir = (i / 8 - 0.5) * 2, len = alt * (0.6 + r() * 0.4) * (1 - Math.abs(dir) * 0.35);
    for (let k = 0; k < len; k++) { const cur = dir * (k / len) ** 1.6 * 9; rect(c, x + cur - 0.5, y - 8 - k, k > len * 0.35 && k < len * 0.85 ? 2 : 1, 1, g[i % 4]); if (k % 3 === 0) hp(c, x + cur, y - 8 - k, shade(g[i % 4], 0.3)); }
  }
  box(c, x - 5, y - 9, 10, 9, vaso); rect(c, x - 6, y - 10, 12, 2.5, OUTLINE); rect(c, x - 5.5, y - 9.5, 11, 1.5, shade(vaso, 0.15));
}
/** luz do teto por nível: lâmpada pendurada, calha, painel, trilho de spots, fita de LED */
function luzes(c: Ctx, L: number, cor: string) {
  if (L === 1) { rect(c, 160, 0, 0.5, 11, "#1a1410"); box(c, 158.5, 10, 3.5, 3, "#4a4038"); rect(c, 159, 13, 2.5, 2.5, "#fff1b0"); return; }
  if (L === 2) { for (const x of [58, 226]) { rect(c, x + 4, 0, 0.5, 5, "#333"); rect(c, x + 32, 0, 0.5, 5, "#333"); box(c, x, 5, 38, 3, "#c8ccc4"); rect(c, x + 1, 7.5, 36, 1.5, "#f6fff0"); } return; }
  rect(c, 0, 0, W, 5, L === 5 ? "#0b0e16" : L === 4 ? "#2b211a" : "#c9cdd3"); rect(c, 0, 5, W, 0.5, OUTLINE);
  if (L === 3) for (let i = 0; i < 5; i++) { rect(c, 20 + i * 62, 1.5, 34, 2.5, "#ffffff"); rect(c, 20 + i * 62, 4, 34, 0.5, "#9aa3b2"); }
  if (L === 4) for (let i = 0; i < 8; i++) { box(c, 18 + i * 39, 4, 5, 4, "#17120f"); rect(c, 19 + i * 39, 7.5, 3, 1, "#ffe9b8"); }
  if (L === 5) { rect(c, 0, 5.5, W, 1.5, cor); deg(c, 0, 7, W, 14, cor, 0.28, 0); for (let i = 0; i < 6; i++) rect(c, 24 + i * 52, 1.5, 12, 2, "#eaf6ff"); }
}
function cones(c: Ctx, L: number, t: number) {
  if (L === 1) { const k = Math.sin(t * 13) + Math.sin(t * 3.1) > 1.7 ? 0.3 : 1; glow(c, 160, 14, 30, "#ffe9a0", 0.32 * k); lightCone(c, 160.5, 15, 5, 150, 150, "#ffe9a0", 0.075 * k); }
  else if (L === 2) for (const x of [77, 245]) lightCone(c, x, 9, 36, 110, 120, "#f2ffe6", 0.04);
  else if (L === 4) for (let i = 0; i < 8; i++) lightCone(c, 20.5 + i * 39, 8, 3, 34, 84, "#ffe2a6", 0.055);
  else if (L === 5) for (let i = 0; i < 6; i++) lightCone(c, 30 + i * 52, 5, 12, 46, 130, "#dff1ff", 0.03);
}
/** goteira com balde (nível 1) */
function goteira(c: Ctx, x: number, y: number, t: number) {
  floorShadow(c, x - 4, y, 9, 1.5, 0.3); box(c, x - 4, y - 7, 9, 7, "#5c7f99"); rect(c, x - 3.5, y - 7, 8, 1, "#9fd4ef");
  const k = (t * 0.8) % 1; if (k < 0.75) rect(c, x, 2 + (y - 10) * (k / 0.75) ** 2, 1, 2, "#a9dcf5"); else { hp(c, x - 2, y - 9, "#d6f0fb"); hp(c, x + 2.5, y - 9.5, "#d6f0fb"); }
}
/** escudo: a imagem do clube ou um brasão com a sigla */
function escudo(c: Ctx, src: string | null | undefined, tag: string, x: number, y: number, s: number, k: Cores) {
  if (drawCrest(c, src, x, y, s, { pixel: true })) return;
  const w = s * 0.42;
  for (let j = 0; j < s; j++) { const ww = j < s * 0.6 ? w : w * Math.sqrt(Math.max(0, 1 - ((j - s * 0.6) / (s * 0.4)) ** 2)); rect(c, x - ww - 0.5, y - s / 2 + j, ww * 2 + 1, 1, OUTLINE); if (j > 0 && j < s - 1) { rect(c, x - ww + 0.5, y - s / 2 + j, ww * 2 - 1, 1, j < s * 0.36 ? k.s : k.p); rect(c, x - ww + 0.5, y - s / 2 + j, 1, 1, shade(j < s * 0.36 ? k.s : k.p, 0.25)); } }
  if (s >= 16) text(c, tag.slice(0, 3), x, y + s * 0.02, sobre(k.p), 1, "center");
}
/** quadro na parede: camisa emoldurada ou foto do time */
function quadro(c: Ctx, x: number, y: number, w: number, h: number, tipo: "camisa" | "foto" | "cartaz", k: Cores, moldura = "#8a6a3a") {
  alfa(c, 0.2, () => rect(c, x + 1, y + 1.5, w, h, "#000000")); box(c, x, y, w, h, moldura); rect(c, x + 1.5, y + 1.5, w - 3, h - 3, tipo === "foto" ? "#5a93b8" : tipo === "camisa" ? "#f1ece0" : k.p);
  const cx = x + w / 2, cy = y + h / 2;
  if (tipo === "camisa") { rect(c, cx - 5, cy - 5, 10, 3, k.p); rect(c, cx - 3, cy - 5, 6, 10, k.p); rect(c, cx - 1, cy - 5, 2, 1, k.s); rect(c, cx - 1, cy - 1, 2, 4, k.s); rect(c, cx + 2.5, cy - 4, 0.5, 9, shade(k.p, -0.3)); }
  else if (tipo === "foto") { rect(c, x + 1.5, y + h - 5, w - 3, 3.5, "#4a9a48"); for (let i = 0; i < Math.floor((w - 5) / 3); i++) { rect(c, x + 3 + i * 3, y + h - 8.5, 2, 1.5, i % 3 ? "#d9a06e" : "#7a4a2a"); rect(c, x + 3 + i * 3, y + h - 7, 2, 3, k.p); } }
  else { rect(c, x + 1.5, cy + 1, w - 3, 2, k.s); rect(c, cx - 1.5, y + 3, 3, 3, "#e0a96a"); rect(c, cx - 2.5, y + 6, 5, 4, k.s); }
}
/** televisão com barras, tática ou jogo */
function tela(c: Ctx, x: number, y: number, w: number, h: number, t: number, modo: "barras" | "jogo" | "chuvisco", k: Cores) {
  box(c, x, y, w, h, "#0d1018"); const X = x + 1.5, Y = y + 1.5, w2 = w - 3, h2 = h - 3;
  if (modo === "chuvisco") { rect(c, X, Y, w2, h2, "#2a3140"); for (let i = 0; i < w2 * 1.6; i++) hp(c, X + ((i * 7 + Math.floor(t * 9) * 13) % (w2 * 2)) / 2, Y + ((i * 11 + Math.floor(t * 9) * 5) % (h2 * 2)) / 2, i % 2 ? "#a7b0c0" : "#596274"); return; }
  if (modo === "jogo") {
    for (let i = 0; i < w2; i += 5) rect(c, X + i, Y, Math.min(5, w2 - i), h2, (i / 5) % 2 ? "#2f8f45" : "#37a04f"); rect(c, X + w2 / 2, Y, 0.5, h2, "#d9f5de");
    for (let i = 0; i < 8; i++) rect(c, X + 2 + ((i * 9 + Math.sin(t * 0.9 + i) * 4 + w2) % (w2 - 4)), Y + 2 + ((i * 5 + Math.cos(t * 0.7 + i * 2) * 2 + h2) % (h2 - 4)), 1, 1.5, i % 2 ? k.p : "#f8d34a");
    rect(c, X + 1, Y + 1, 12, 3, "#0d1018"); rect(c, X + 2, Y + 2, 4, 1, k.p); return;
  }
  rect(c, X, Y, w2, h2, "#101b30"); for (let i = 1; i < 4; i++) rect(c, X, Y + (h2 / 4) * i, w2, 0.5, "#1f3152");
  const n = Math.floor(w2 / 6); for (let i = 0; i < n; i++) { const b = 3 + ((Math.sin(t * 1.4 + i * 1.7) + 1) / 2) * (h2 - 6); rect(c, X + 2 + i * 6, Y + h2 - b, 4, b, i % 2 ? led(k) : "#36c46b"); rect(c, X + 2 + i * 6, Y + h2 - b, 4, 0.5, "#ffffff"); }
}
/** gente sentada: corpo do boneco com as pernas dobradas pra frente. y = linha dos pés */
export function sentado(c: Ctx, p: Person, x: number, y: number, o: { bob?: number; arms?: "up" | null } = {}) {
  person(c, p, x, y - 7, { pose: "slide", shadow: false, bob: o.bob, arms: o.arms ?? null });
  const meia = p.outfit ? "#2b2f3a" : p.kit?.socks ?? p.kit?.primary ?? "#c8102e", bota = p.outfit ? "#15110f" : p.app?.boots ?? "#111111";
  floorShadow(c, x - 6, y - 0.5, 12, 1.5, 0.28);
  for (const s of [-4.5, 1.5]) { rect(c, x + s - 0.5, y - 8, 4, 8, "#1d1410"); rect(c, x + s, y - 7.5, 3, 5, meia); rect(c, x + s + 2, y - 7.5, 1, 5, shade(meia, -0.2)); rect(c, x + s - 0.5, y - 3, 4, 2.5, bota); rect(c, x + s, y - 3, 1.5, 0.5, shade(bota, 0.4)); }
}
const chaves = (...a: unknown[]) => a.map(String).join("|");

// ============================================================ ACADEMIA
export type StationKind = "bike" | "esteira" | "colchonete" | "supino" | "halter";
const ALL_STATIONS: { x: number; y: number; kind: StationKind }[] = [
  { x: 34, y: 157, kind: "halter" }, { x: 94, y: 160, kind: "supino" }, { x: 206, y: 160, kind: "colchonete" }, { x: 240, y: 160, kind: "colchonete" },
  { x: 142, y: 124, kind: "bike" }, { x: 172, y: 124, kind: "bike" }, { x: 274, y: 157, kind: "halter" },
  { x: 66, y: 124, kind: "esteira" }, { x: 104, y: 124, kind: "esteira" }, { x: 122, y: 157, kind: "halter" },
  { x: 206, y: 124, kind: "esteira" }, { x: 242, y: 124, kind: "esteira" }, { x: 274, y: 124, kind: "bike" },
  { x: 30, y: 124, kind: "bike" }, { x: 302, y: 124, kind: "bike" }, { x: 303, y: 160, kind: "colchonete" },
];
const estacoes = (lvl: number) => ALL_STATIONS.slice(0, [4, 7, 10, 13, 16][nivel(lvl) - 1]);
export function academiaStations(lvl: number) { return estacoes(lvl).map((s) => ({ ...at(s.x, s.y), kind: s.kind })); }
export const ACADEMIA_ME = at(160, 170);

/** aparelho com (ou sem) alguém usando */
function aparelho(c: Ctx, kind: StationKind, x: number, y: number, L: number, t: number, k: Cores, p: Person | undefined, i: number) {
  const m = L === 1 ? "#8a5a3c" : L === 2 ? "#6b7280" : L >= 4 ? "#2d3340" : "#59616f", ml = shade(m, 0.35), cor = L === 1 ? "#5a6470" : tinta(k), acento = L >= 4 ? led(k) : cor, f = t + i * 0.37;
  if (kind === "esteira") {
    floorShadow(c, x - 15, y + 1, 32, 2.5, 0.35);
    box(c, x - 15, y - 4, 30, 5, m); rect(c, x - 13, y - 4, 24, 2.5, "#15171c"); for (let j = 0; j < 24; j += 4) rect(c, x - 13 + ((((j - (p ? f * 26 : 0)) % 24) + 24) % 24), y - 3.5, 1, 1.5, "#3f4550");
    if (p) person(c, p, x - 2, y - 3, { pose: "run", frame: f * 8, bob: Math.floor(f * 8) % 2 ? 1 : 0, shadow: false });
    rect(c, x + 11, y - 22, 2.5, 19, OUTLINE); rect(c, x + 11.5, y - 22, 1, 19, ml); rect(c, x + 5, y - 15, 7, 1.5, OUTLINE); rect(c, x + 5, y - 14.5, 6.5, 0.5, ml);
    box(c, x + 8, y - 27, 8, 6, "#15171c"); rect(c, x + 9, y - 26, 6, 3.5, p ? "#1c6fb0" : "#1f2937"); if (p) rect(c, x + 9 + (Math.floor(f * 4) % 5), y - 24.5, 1, 1, "#9be7ff"); rect(c, x - 15, y - 0.5, 30, 0.5, acento);
  } else if (kind === "bike") {
    floorShadow(c, x - 11, y + 0.5, 23, 2, 0.32);
    rect(c, x - 10, y - 1.5, 20, 2, OUTLINE); rect(c, x - 9.5, y - 1.5, 19, 1, m);
    rect(c, x - 5, y - 12, 2, 11, OUTLINE); rect(c, x - 4.5, y - 12, 1, 11, ml); box(c, x - 8, y - 14, 8, 2.5, "#15171c");
    const cx = x + 6, cy = y - 6; for (let a = 0; a < 20; a++) rect(c, cx + Math.cos(a * 0.314) * 4.5 - 0.5, cy + Math.sin(a * 0.314) * 4.5 - 0.5, 1.5, 1.5, OUTLINE); for (let a = 0; a < 20; a++) hp(c, cx + Math.cos(a * 0.314) * 3.5, cy + Math.sin(a * 0.314) * 3.5, acento);
    const g = p ? f * 7 : 0.6; rect(c, cx + Math.cos(g) * 2, cy + Math.sin(g) * 2, 1, 1, ml); rect(c, cx - Math.cos(g) * 2, cy - Math.sin(g) * 2, 1, 1, ml);
    if (p) person(c, p, x - 3, y - 4, { pose: "run", frame: f * 5, shadow: false });
    rect(c, x + 6, y - 20, 1.5, 11, OUTLINE); rect(c, x + 6.5, y - 20, 0.5, 11, ml); rect(c, x + 3, y - 21, 6, 2, OUTLINE); box(c, x + 6, y - 24, 5, 4, "#15171c"); if (p) hp(c, x + 8, y - 22.5, "#7dff9b");
  } else if (kind === "colchonete") {
    const col = L === 1 ? "#6a6f7a" : cor; floorShadow(c, x - 13, y + 1, 27, 2, 0.28);
    box(c, x - 13, y - 5, 26, 7, col); rect(c, x - 12, y - 4, 24, 0.5, shade(col, 0.35)); if (L === 1) { rect(c, x + 5, y - 3, 4, 2, "#d8cfae"); rect(c, x - 9, y - 1, 3, 2, "#3c4048"); }
    if (p) person(c, p, x, y - 1, { pose: "slide", arms: Math.floor(f * 0.9) % 2 ? "up" : null, shadow: false }); else { box(c, x - 13, y - 7, 5, 7, shade(col, 0.1)); }
  } else if (kind === "supino") {
    floorShadow(c, x - 27, y + 2, 38, 3, 0.35);
    for (const a of [x - 23, x + 6]) { rect(c, a, y - 2, 2.5, 5, OUTLINE); rect(c, a + 0.5, y - 2, 1, 4.5, ml); }
    box(c, x - 27, y - 13, 37, 12, L === 1 ? "#6b4a35" : "#20242d"); rect(c, x - 26, y - 12, 35, 1, L === 1 ? "#86614a" : "#3b4250"); if (L === 1) rect(c, x - 2, y - 9, 6, 3, "#c9b98a");
    if (p) person(c, p, x, y - 1, { rot: -Math.PI / 2 });
    const e = p ? Math.sin(f * 2.4) * 2 : 0, bx = x - 11 + e;
    rect(c, bx - 0.5, y - 24, 2, 32, OUTLINE); rect(c, bx, y - 24, 1, 32, "#d5dbe3");
    for (const a of [y - 27, y + 5]) { box(c, bx - 3, a, 7, 4, L === 1 ? "#7a7468" : "#15171c"); rect(c, bx - 2, a + 1.5, 5, 1, L === 1 ? "#5d574c" : acento); }
  } else {
    const sobe = !!p && Math.floor(f * 1.1) % 2 === 1;
    if (!p) { floorShadow(c, x - 12, y, 25, 2, 0.3); box(c, x - 12, y - 13, 24, 4, m); box(c, x - 12, y - 6, 24, 4, m); rect(c, x - 11, y - 2, 2, 2.5, OUTLINE); rect(c, x + 9, y - 2, 2, 2.5, OUTLINE); for (let j = 0; j < 4; j++) for (const b of [y - 15, y - 8]) { rect(c, x - 10 + j * 5.5, b, 4, 2.5, "#111318"); rect(c, x - 9 + j * 5.5, b + 0.5, 2, 1, L === 1 ? "#7a7468" : acento); } return; }
    person(c, p, x, y, { arms: sobe ? "up" : null });
    for (const d of [-8, 7]) { const hx = x + d, hy = sobe ? y - 28 : y - 8; if (L === 1) box(c, hx - 1.5, hy - 1, 5, 5, d < 0 ? "#7cc4e8" : "#8a8272"); else { rect(c, hx - 3, hy, 7, 1.5, "#c5ccd6"); box(c, hx - 4, hy - 1.5, 3, 4.5, "#15171c"); box(c, hx + 2, hy - 1.5, 3, 4.5, "#15171c"); hp(c, hx - 3, hy, acento); hp(c, hx + 3, hy, acento); } }
  }
}

function academiaFundo(c: Ctx, L: number, k: Cores, tod: TimeOfDay, crest: string | null | undefined, tag: string) {
  const cor = tinta(k), v = led(k);
  const wall = ["#837a6b", "#d8d2bf", "#e9ecef", "#cfd3d8", "#1a1f2b"][L - 1];
  if (L === 5) tex(c, "tile", 0, 0, W, CHAO, wall, { size: 26, seed: 7, alt: "#10141d" }); else tex(c, L === 1 ? "concrete" : "plaster", 0, 0, W, CHAO, wall, { seed: 7 });
  if (L === 1) { reboco(c, 6, 14, 52, 30, 4); reboco(c, 262, 48, 50, 33, 8); racha(c, 104, 20, 44, 3, wall); racha(c, 232, 6, 38, 6, wall); mancha(c, 176, 0, 44, 54); mancha(c, 66, 0, 26, 40); }
  if (L === 2) { rect(c, 0, 58, W, 42, "#6f8f7c"); rect(c, 0, 57, W, 1.5, "#4f6a5a"); deg(c, 0, 80, W, 20, "#24382e", 0, 0.25); racha(c, 300, 12, 18, 3, wall); }
  if (L === 3) { rect(c, 0, 62, W, 38, cor); rect(c, 0, 60, W, 2, sobre(cor) === "#ffffff" ? "#ffffff" : "#1a1424"); deg(c, 0, 62, W, 38, "#000000", 0.05, 0.28); }
  if (L === 4) { tex(c, "brick", 0, 5, W, 95, "#8d5a47", { seed: 9 }); deg(c, 0, 5, W, 95, "#1c0f0c", 0.12, 0.42); }
  if (L === 5) deg(c, 0, 40, W, 60, "#000000", 0, 0.35);
  // janelas
  const js: [number, number, number, number][] = L === 1 ? [[128, 18, 46, 26]] : L === 2 ? [[104, 16, 50, 28], [170, 16, 50, 28]] : L === 3 ? [[16, 14, 78, 36], [226, 14, 78, 36]] : L === 4 ? [[12, 14, 88, 40], [220, 14, 88, 40]] : [[8, 14, 96, 50], [216, 14, 96, 50]];
  js.forEach(([x, y, w, h], i) => janela(c, x, y, w, h, tod, { vista: L >= 3 ? "campo" : "cidade", moldura: ["#6b5a45", "#c9c3b4", "#f4f6f8", "#23262e", "#0c0f16"][L - 1], colunas: L >= 4 ? 3 : 2, seed: 3 + i, suja: L === 1 }));
  if (L === 1) { for (const [a, b] of [[122, 24], [124, 35]]) { rect(c, a, b, 58, 5, OUTLINE); tex(c, "wood", a + 0.5, b + 0.5, 57, 4, "#8a6238", { size: 4, seed: 2 }); rect(c, a + 3, b + 2, 1, 1, "#d6d0c4"); rect(c, a + 53, b + 2, 1, 1, "#d6d0c4"); } }
  // miolo da parede
  if (L === 1) { box(c, 190, 58, 36, 22, "#d9c79a"); text(c, "FORCA", 208, 63, "#6a3a22", 1, "center"); text(c, "E GARRA", 208, 71, "#6a3a22", 1, "center"); rect(c, 189, 57, 5, 2, "#efe7c8"); rect(c, 222, 57, 5, 2, "#efe7c8"); quadro(c, 82, 62, 16, 20, "cartaz", { p: "#8a4a3a", s: "#c9b98a" }, "#5a4a38"); }
  if (L === 2) { box(c, 26, 60, 62, 30, "#b7c7c9"); rect(c, 28, 62, 58, 26, "#a4b8bd"); quadro(c, 238, 18, 20, 26, "cartaz", k); quadro(c, 266, 18, 20, 26, "camisa", k); box(c, 232, 64, 54, 17, "#f3ead0"); text(c, "SEM DOR", 259, 67, "#a83232", 1, "center"); text(c, "SEM GANHO", 259, 74, "#33302a", 1, "center"); }
  if (L === 3) { escudo(c, crest, tag, 160, 32, 34, k); box(c, 118, 64, 84, 24, "#b9d0dc"); for (const x of [20, 224]) box(c, x, 64, 76, 24, "#b9d0dc"); }
  if (L === 4) { box(c, 116, 14, 88, 42, "#1c1e25"); escudo(c, crest, tag, 141, 35, 34, k); rect(c, 118, 54, 84, 1, v); for (const x of [8, 112, 216]) { box(c, x, 62, 96, 28, "#c5d6df"); rect(c, x, 62, 96, 1, "#ffffff"); } }
  if (L === 5) { box(c, 112, 13, 96, 52, "#0c0f16"); rect(c, 112, 13, 96, 1, v); rect(c, 112, 64, 96, 1, v); escudo(c, crest, tag, 160, 34, 32, k); for (const x of [8, 112, 216]) { box(c, x, 69, 96, 24, "#3d4d60"); rect(c, x + 1, 70, 94, 0.5, "#a6c4dc"); } rect(c, 0, 67, W, 0.5, v); }
  if (L >= 2) { const ms: [number, number, number, number][] = L === 2 ? [[28, 62, 58, 26]] : L === 3 ? [[118, 64, 84, 24], [20, 64, 76, 24], [224, 64, 76, 24]] : [[8, L === 4 ? 62 : 69, 96, L === 4 ? 28 : 24], [112, L === 4 ? 62 : 69, 96, L === 4 ? 28 : 24], [216, L === 4 ? 62 : 69, 96, L === 4 ? 28 : 24]]; for (const [x, y, w, h] of ms) alfa(c, 0.3, () => { for (let j = 1; j < h - 1; j++) for (const q of [10, 18, w * 0.62]) rect(c, x + q + (h - j) * 0.5, y + j, q === 10 ? 5 : 2, 1, "#ffffff"); }); }
  luzes(c, L, v);
  // piso
  const f = ["#6a665e", "#a57a4c", "#4a505c", "#3a3e48", "#1b1f29"][L - 1];
  if (L === 1) { tex(c, "concrete", 0, CHAO, W, 80, f, { seed: 3 }); racha(c, 200, 118, 50, 12, f); racha(c, 70, 130, 34, 15, f); mancha(c, 150, 140, 70, 26, "#1d2a30"); }
  else if (L === 2) tex(c, "wood", 0, CHAO, W, 80, f, { size: 6, seed: 3 });
  else { tex(c, "tile", 0, CHAO, W, 80, f, { size: L === 5 ? 40 : 20, seed: 3, alt: shade(f, -0.3) }); const r = rng(8); for (let i = 0; i < 420; i++) hp(c, r() * W, CHAO + r() * 80, L === 5 ? mix(f, v, 0.35) : shade(f, 0.35)); }
  if (L >= 4) { rect(c, 0, 133, W, 1, v); rect(c, 0, 131, W, 0.5, shade(v, -0.4)); }
  js.forEach(([x, , w]) => { if (L >= 2) sol(c, x + 4, w, tod); }); if (L === 5) for (let i = 0; i < 6; i++) reflexo(c, 22 + i * 52, 16, "#dff1ff", 0.13);
  deg(c, 0, CHAO, W, 10, "#000000", 0.28, 0); baseboard(c, CHAO, W, ["#4f483e", "#4f6a5a", "#f4f6f8", "#23262e", "#0c0f16"][L - 1]);
  if (L === 5) rect(c, 0, CHAO - 2.5, W, 0.5, v);
  // canto: pneu e caixas, bebedouro, plantas
  if (L === 1) { floorShadow(c, 270, 122, 34, 2, 0.35); box(c, 284, 104, 22, 18, "#a5824f"); rect(c, 285, 112, 20, 1.5, "#d8c48f"); for (const [a, b] of [[270, 122], [270, 116]]) { box(c, a - 9, b - 6, 20, 6.5, "#22242a"); for (let i = 0; i < 6; i++) rect(c, a - 7 + i * 3, b - 5, 1, 4, "#3b3e47"); } }
  if (L === 2) { floorShadow(c, 208, 120, 14, 2, 0.3); box(c, 209, 102, 11, 18, "#e6e9ea"); box(c, 210, 91, 9, 11, "#7fc3ea"); rect(c, 212, 106, 2, 2, "#3b82f6"); rect(c, 215, 106, 2, 2, "#ef4444"); }
}
export function drawAcademia(o: { lvl: number; colors: Cores; tod: TimeOfDay; clubName: string; tag?: string; crest?: string | null; people?: Person[]; me?: Person | null; treinando?: boolean }): DrawFn {
  const L = nivel(o.lvl), k = o.colors, ss = estacoes(L), tag = o.tag ?? o.clubName.slice(0, 3).toUpperCase();
  const ordem = ss.map((s, i) => ({ s, i })).sort((a, b) => a.s.y - b.s.y);
  return (c, t) => {
    cachedArt(c, chaves("acad", L, k.p, k.s, o.tod, tag, o.crest && crestImage(o.crest) ? o.crest : ""), W, H, (g) => academiaFundo(g, L, k, o.tod, o.crest, tag));
    if (L === 5) { const msg = `TREINO ${o.clubName.toUpperCase()}`, lw = textWidth(msg); c.save(); c.beginPath(); c.rect(114, 53, 92, 10); c.clip(); text(c, msg, 208 - ((t * 18) % (lw + 100)), 55, led(k)); c.restore(); }
    if (L === 4) tela(c, 164, 20, 36, 28, t, "jogo", k);
    cones(c, L, t);
    for (const { s, i } of ordem) aparelho(c, s.kind, s.x, s.y, L, t, k, o.people?.[i], i);
    if (o.me) person(c, o.me, 160, 170, o.treinando ? { pose: "run", frame: t * 8 } : { bob: Math.floor(t * 1.6) % 2 ? 0.5 : 0 });
    if (L === 1) goteira(c, 198, 122, t);
    if (L <= 2 && noite(o.tod)) tint(c, W, H, "#0b1640", 0.26);
    vignette(c, W, H, L === 1 ? 0.45 : 0.24);
  };
}

// ============================================================ VESTIÁRIO
const ARM_Y = 37;
export function lockerLayout(lvl: number) {
  const n = [8, 10, 12, 15, 18][nivel(lvl) - 1], w0 = Math.min(22, Math.floor((244 / n) * 2) / 2), x0 = 169 - (w0 * n) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * w0, y: ARM_Y, w: w0 - (lvl >= 4 ? 0 : 0.5), h: 54 }));
}
export const VEST_SPOTS = [
  { x: 38, y: 86, act: "bola" }, { x: 23, y: 66, act: "fone" }, { x: 30, y: 66, act: "conversa" }, { x: 40, y: 66, act: "sentado" }, { x: 47, y: 66, act: "celular" },
  { x: 55, y: 66, act: "conversa" }, { x: 62, y: 66, act: "sentado" }, { x: 71, y: 66, act: "fone" }, { x: 78, y: 66, act: "celular" },
  { x: 10, y: 80, act: "quadro" }, { x: 21, y: 88, act: "alonga" }, { x: 50, y: 92, act: "alonga" }, { x: 62, y: 87, act: "bola" },
  { x: 74, y: 88, act: "conversa" }, { x: 88, y: 80, act: "agua" }, { x: 29, y: 93, act: "conversa" }, { x: 84, y: 94, act: "alonga" }, { x: 5, y: 95, act: "parado" },
] as const;
export type VestPessoa = Person & { act: (typeof VEST_SPOTS)[number]["act"]; x: number; y: number; num?: number };

function vestiarioFundo(c: Ctx, L: number, k: Cores, tag: string, crest: string | null | undefined) {
  const cor = tinta(k), v = led(k), arm = lockerLayout(L), wall = ["#8b9689", "#cddcdc", "#eef2f5", "#d9cdbb", "#171c27"][L - 1];
  if (L <= 3) tex(c, "tile", 0, 0, W, CHAO, wall, { size: L === 1 ? 7 : 8, seed: 11, alt: shade(wall, L === 1 ? -0.32 : -0.14) });
  else if (L === 4) { tex(c, "plaster", 0, 0, W, CHAO, wall, { seed: 11 }); tex(c, "woodV", 0, 34, W, 66, "#7d5534", { size: 9, seed: 11 }); rect(c, 0, 33, W, 1.5, "#4a2f1a"); }
  else { tex(c, "tile", 0, 0, W, CHAO, wall, { size: 26, seed: 11, alt: "#0d1119" }); deg(c, 0, 0, W, CHAO, "#000000", 0, 0.3); }
  if (L === 1) { const r = rng(11); for (let i = 0; i < 15; i++) { const x = Math.floor(r() * 45) * 7, y = Math.floor(r() * 13) * 7; rect(c, x + 0.5, y + 0.5, 6.5, 6.5, r() < 0.6 ? "#6d6455" : "#a7b1a2"); } reboco(c, 262, 2, 44, 24, 5); mancha(c, 44, 0, 50, 60); mancha(c, 214, 0, 34, 44); racha(c, 122, 2, 32, 9, wall); }
  if (L === 2) { rect(c, 0, 26, W, 3, "#4f86a8"); rect(c, 0, 30, W, 1, "#4f86a8"); }
  if (L === 3) { rect(c, 0, 26, W, 5, cor); rect(c, 0, 32, W, 1, cor); }
  // escudo no alto
  if (L === 1) { box(c, 136, 8, 48, 16, "#cdb98a"); text(c, "FOCO!", 160, 13, "#5a3a22", 1, "center"); rect(c, 134, 7, 6, 2, "#efe7c8"); }
  else { if (L === 5) glow(c, 160, 21, 36, v, 0.5); escudo(c, crest, tag, 160, L >= 4 ? 21 : 18, L >= 4 ? 27 : 22, k); }
  if (L >= 4) { const nome = L === 5 ? "JUNTOS SOMOS MAIS FORTES" : "RESPEITO E RACA", m = nome.split(" "), a = m.slice(0, Math.ceil(m.length / 2)).join(" "), b = m.slice(Math.ceil(m.length / 2)).join(" "); text(c, a, 138, 19, L === 5 ? v : "#4a2f1a", 1, "right"); text(c, b, 182, 19, L === 5 ? v : "#4a2f1a"); }
  if (L === 2 || L === 3) { quadro(c, 92, 7, 28, 17, "foto", k, L === 2 ? "#8a8f86" : "#d5a94a"); quadro(c, 200, 7, 28, 17, "foto", k, L === 2 ? "#8a8f86" : "#d5a94a"); }
  // armários: porta de lata (1), porta pintada (2), nicho aberto (3), madeira (4), nicho iluminado (5)
  const x0 = arm[0].x, x1 = arm[arm.length - 1].x + arm[0].w, corpo = ["#6e7f86", "#5b86ad", "#dfe5ea", "#6a4529", "#262d3b"][L - 1];
  if (L >= 3) { box(c, x0 - 2, ARM_Y - 4, x1 - x0 + 4, 60, L === 3 ? cor : shade(corpo, -0.15)); rect(c, x0 - 1, ARM_Y - 3, x1 - x0 + 2, 1, L === 5 ? v : shade(L === 3 ? cor : corpo, 0.3)); }
  arm.forEach((l, i) => {
    const velha = L === 1 && i % 3 === 1, b = velha ? "#8d6a4c" : corpo, mx = l.x + l.w / 2;
    if (L === 1 && i === 5) { box(c, l.x, l.y, l.w, l.h, "#1c1a18"); rect(c, l.x + 2, l.y + 26, l.w - 4, 1, "#4a453d"); return; }      // sem porta
    box(c, l.x, l.y, l.w, l.h, b);
    rect(c, l.x + 1, l.y + 7, l.w - 2, 21, OUTLINE); rect(c, l.x + 1.5, l.y + 7.5, l.w - 3, 20, L >= 3 ? shade(L === 3 ? "#93a1ae" : corpo, -0.4) : shade(b, -0.42)); deg(c, l.x + 1.5, l.y + 7.5, l.w - 3, 8, "#000000", 0.35, 0);
    rect(c, l.x + 2, l.y + 9, l.w - 4, 0.5, "#c5ccd6");       // varão
    rect(c, mx - 2.5, l.y + 2, 5, 3.5, L === 5 ? v : L === 4 ? "#d5a94a" : "#f1ece0"); rect(c, mx - 1, l.y + 3, 2, 1.5, L === 5 ? sobre(v) : "#3a3a3a");
    if (L <= 2) { for (let j = 0; j < 3; j++) { rect(c, l.x + 3, l.y + 33 + j * 2, l.w - 6, 0.5, shade(b, -0.4)); rect(c, l.x + 3, l.y + 33.5 + j * 2, l.w - 6, 0.5, shade(b, 0.2)); } rect(c, l.x + l.w - 4, l.y + 41, 1.5, 4, "#d5dbe3"); if (L === 1) { const r = rng(i + 40); for (let j = 0; j < 9; j++) rect(c, l.x + 1 + r() * (l.w - 4), l.y + 30 + r() * 22, 1 + r() * 2, 1, "#8a4a2c"); } }
    else { rect(c, l.x + 1, l.y + 30, l.w - 2, 1.5, shade(b, 0.25)); rect(c, l.x + 1, l.y + 31.5, l.w - 2, 20, shade(b, L === 3 ? -0.18 : -0.3)); rect(c, l.x + 2.5, l.y + 47, 4, 3, i % 3 ? "#f1f3f5" : "#ff8a3d"); rect(c, l.x + 6.5, l.y + 48, 3, 2, i % 3 ? "#f1f3f5" : "#ff8a3d"); if (i % 2) { rect(c, l.x + 3, l.y + 36, l.w - 6, 5, cor); rect(c, l.x + 3, l.y + 38, l.w - 6, 1, k.s); } else rect(c, l.x + l.w - 5, l.y + 34, 2.5, 6, "#6fc0ea"); }
    if (L === 5) { rect(c, l.x + 1.5, l.y + 7.5, l.w - 3, 1, "#fff0c4"); deg(c, l.x + 1.5, l.y + 8.5, l.w - 3, 14, "#ffdf9a", 0.34, 0); rect(c, l.x + 1, l.y + 52, l.w - 2, 0.5, v); }
    if (L === 4) deg(c, l.x + 1.5, l.y + 7.5, l.w - 3, 10, "#ffd89a", 0.2, 0);
  });
  // quadro tático
  const giz = L === 1; alfa(c, 0.2, () => rect(c, 7, 50, 34, 32, "#000000"));
  box(c, 5, 47, 34, 32, giz ? "#6b4a2b" : L >= 4 ? "#1c1e25" : "#aeb6bf"); rect(c, 7, 49, 30, 28, giz ? "#2f4a38" : "#2f9a50"); if (!giz) for (let i = 0; i < 30; i += 10) rect(c, 7 + i, 49, 5, 28, "#37a85a");
  const ln = giz ? "#cfd8cf" : "#dff5e4"; rect(c, 7, 63, 30, 0.5, ln); rect(c, 15, 49, 0.5, 5, ln); rect(c, 29, 49, 0.5, 5, ln); rect(c, 15, 54, 14.5, 0.5, ln); rect(c, 15, 72, 0.5, 5, ln); rect(c, 29, 72, 0.5, 5, ln); rect(c, 15, 72, 14.5, 0.5, ln);
  for (const [a, b] of [[21, 74], [11, 69], [18, 69], [25, 69], [32, 69], [14, 61], [22, 60], [30, 61], [11, 54], [22, 53], [32, 54]]) { rect(c, a, b, 2, 2, giz ? "#f1f3f5" : cor === "#4b5563" ? "#ffffff" : cor); hp(c, a, b, "#ffffff"); } for (let i = 0; i < 7; i++) hp(c, 24 + i, 59 - i * 0.6, "#ffe14d");
  // chuveiro
  box(c, 294, 28, 26, 72, giz ? "#5f6b62" : L === 5 ? "#0c1018" : "#9fb4be"); rect(c, 296, 30, 24, 70, giz ? "#454f49" : L === 5 ? "#1d3345" : "#7f9aa7"); for (let y = 36; y < 98; y += 7) rect(c, 296, y, 24, 0.5, shade(giz ? "#454f49" : L === 5 ? "#1d3345" : "#7f9aa7", -0.2));
  rect(c, 305, 34, 1.5, 7, "#d5dbe3"); rect(c, 302, 41, 8, 2, "#d5dbe3"); if (L >= 3) alfa(c, 0.3, () => { rect(c, 294, 28, 4, 72, "#d9f2fb"); rect(c, 299, 28, 1, 72, "#ffffff"); }); else { box(c, 294, 30, 9, 62, giz ? "#a7a08a" : "#e6e9ea"); for (let i = 0; i < 3; i++) rect(c, 296 + i * 2.5, 31, 0.5, 60, giz ? "#7d775f" : "#b9c1c4"); }
  luzes(c, L, v);
  // piso
  const f = ["#6b7069", "#8fa3a8", "#a9b4bd", "#6d5138", "#222834"][L - 1];
  if (L === 4) { tex(c, "wood", 0, CHAO, W, 80, f, { size: 7, seed: 4 }); } else tex(c, "tile", 0, CHAO, W, 80, f, { size: L === 5 ? 40 : 10, seed: 4, alt: shade(f, -0.24) });
  if (L === 1) { racha(c, 90, 126, 40, 5, f); racha(c, 250, 132, 36, 8, f); for (const [x, y, w] of [[70, 150, 30], [262, 128, 34], [180, 168, 24]]) { alfa(c, 0.5, () => { rect(c, x + 2, y, w - 4, 5, "#4f7288"); rect(c, x, y + 1, w, 3, "#4f7288"); }); rect(c, x + 4, y + 1.5, w * 0.4, 0.5, "#b8dcea"); } }
  if (L === 2) for (const y of [128]) { box(c, 60, y, 200, 26, "#5f8fae"); rect(c, 62, y + 2, 196, 22, "#6d9dbb"); }
  if (L >= 3) { const t0 = L === 3 ? cor : pano(k); box(c, 96, 126, 128, 42, shade(t0, -0.22)); rect(c, 98, 128, 124, 38, t0); rect(c, 100, 130, 120, 0.5, k.s); rect(c, 100, 163.5, 120, 0.5, k.s); escudo(c, crest, tag, 160, 147, 28, k); }
  if (L === 5) for (let i = 0; i < 6; i++) reflexo(c, 22 + i * 52, 16, "#dff1ff", 0.12);
  deg(c, 0, CHAO, W, 12, "#000000", 0.32, 0); baseboard(c, CHAO, W, ["#525c50", "#4f86a8", cor, "#4a2f1a", "#0c1018"][L - 1]);
  // banco
  floorShadow(c, 52, 118, 236, 4, 0.34); const bm = ["#7d5a38", "#b98a5a", cor, "#8a5a32", "#39435a"][L - 1];
  for (let x = 60; x < 286; x += 44) { rect(c, x, 111, 3, 8, OUTLINE); rect(c, x + 0.5, 111, 1, 7.5, "#9aa3b2"); }
  box(c, 52, 105, 236, 7, bm); if (L <= 2 || L === 4) tex(c, "wood", 52.5, 105.5, 235, 4, bm, { size: 2, seed: 2 }); else for (let x = 84; x < 286; x += 33) rect(c, x, 105.5, 0.5, 6, shade(bm, -0.35)); rect(c, 52.5, 105.5, 235, 0.5, shade(bm, 0.4)); if (L === 5) rect(c, 53, 111, 234, 0.5, v);
  // no canto
  if (L === 1) { box(c, 44, 92, 7, 10, "#8f9aa0"); rect(c, 46, 66, 1, 27, "#a5824f"); }
  if (L >= 2) { floorShadow(c, 284, 134, 14, 2, 0.3); box(c, 285, 117, 11, 17, "#eef1f3"); box(c, 286, 106, 9, 11, "#7fc3ea"); rect(c, 288, 120, 2, 2, "#3b82f6"); rect(c, 291, 120, 2, 2, "#ef4444"); }
  if (L >= 4) planta(c, 47, 104, 20, L === 5 ? "#11151e" : "#c9793d");
}
export function drawVestiario(o: { lvl: number; colors: Cores; tag: string; crest?: string | null; people?: VestPessoa[] }): DrawFn {
  const L = nivel(o.lvl), k = o.colors;
  const gente = o.people?.map((p, i) => ({ p, i, x: (p.x / 100) * W, y: (p.y / 100) * H })).sort((a, b) => a.y - b.y) ?? [];
  return (c, t) => {
    cachedArt(c, chaves("vest", L, k.p, k.s, o.tag, o.crest && crestImage(o.crest) ? o.crest : ""), W, H, (g) => vestiarioFundo(g, L, k, o.tag, o.crest));
    // vapor do chuveiro
    for (let i = 0; i < 9; i++) { const a = (t * 0.22 + i * 0.11) % 1; alfa(c, (1 - a) * 0.4, () => rect(c, 300 + ((i * 7) % 15) + Math.sin(t + i) * 1.5, 92 - a * 62, 2 + a * 3, 1.5 + a * 2, "#ffffff")); }
    if (L <= 3) for (let i = 0; i < 4; i++) { const a = (t * 1.8 + i * 0.25) % 1; rect(c, 303 + i * 2, 43 + a * 52, 0.5, 3, "#c9ecfa"); }
    if (L >= 3) { box(c, 246, 9, 30, 9, "#f3f5f7"); rect(c, 248, 15, 26, 0.5, "#aab3bd"); rect(c, 248, 16, 26, 0.5, "#aab3bd"); hp(c, 273, 11.5, Math.floor(t * 2) % 2 ? "#22c55e" : "#14532d"); }
    cones(c, L, t);
    for (const { p, i, x, y } of gente) {
      const f = t + i * 0.7, a = p.act, senta = a === "fone" || a === "sentado" || a === "celular" || (a === "conversa" && y < 122);
      if (senta) {
        sentado(c, p, x, y, { bob: a === "fone" ? (Math.floor(f * 3) % 2 ? 0.5 : 0) : Math.floor(f) % 3 === 0 ? 0.5 : 0 });
        if (a === "fone") { rect(c, x - 7, y - 30, 2, 5, "#e5484d"); rect(c, x + 5, y - 30, 2, 5, "#e5484d"); rect(c, x - 5, y - 32.5, 10, 1, "#1a1424"); }
        if (a === "celular") { rect(c, x - 2, y - 15, 4, 5, OUTLINE); rect(c, x - 1.5, y - 14.5, 3, 4, Math.floor(f * 2) % 3 ? "#9be7ff" : "#c9f5d0"); }
      } else if (a === "quadro") person(c, p, x, y, { back: true, num: p.num });
      else if (a === "alonga") person(c, p, x, y, { arms: Math.floor(f * 0.7) % 2 ? "up" : null });
      else if (a === "bola") { const s = Math.abs(Math.sin(f * 3.4)); person(c, p, x, y, { bob: s < 0.25 ? 0.5 : 0 }); ball(c, x + 5, y - 4 - s * 16); }
      else { person(c, p, x, y, { bob: Math.floor(f * 1.3) % 2 ? 0.5 : 0, flip: i % 2 === 0 }); if (a === "agua") { rect(c, x + 6, y - 14, 3, 5, OUTLINE); rect(c, x + 6.5, y - 13.5, 2, 4, "#8fd3f5"); } }
    }
    if (L === 1) goteira(c, 60, 134, t);
    vignette(c, W, H, L === 1 ? 0.45 : 0.22);
  };
}

// ============================================================ DIRETORIA (as caixas batem com os botões da tela)
function taca(c: Ctx, x: number, y: number, tipo: number) {
  const o = tipo % 3 === 1 ? "#dfe6ee" : "#ffd24a", e = shade(o, -0.32);
  if (tipo % 3 === 2) { rect(c, x + 1, y - 9, 4, 5, OUTLINE); rect(c, x + 1.5, y - 8.5, 3, 4, "#ffffff"); hp(c, x + 2.5, y - 7, OUTLINE); rect(c, x + 2, y - 4, 2, 2, e); rect(c, x + 1, y - 2, 4, 2, "#4a2f1a"); return; }
  rect(c, x, y - 9.5, 6, 5, OUTLINE); rect(c, x + 0.5, y - 9, 5, 4, o); rect(c, x + 1, y - 9, 1, 3, "#ffffff"); rect(c, x + 4.5, y - 9, 1, 4, e); rect(c, x - 1, y - 8.5, 1, 2.5, e); rect(c, x + 6, y - 8.5, 1, 2.5, e); rect(c, x + 2.5, y - 5, 1, 3, e); rect(c, x + 1, y - 2, 4, 2, "#4a2f1a");
}
function diretoriaFundo(c: Ctx, L: number, k: Cores, trofeus: number, tod: TimeOfDay, tag: string, crest: string | null | undefined) {
  const cor = tinta(k), v = led(k), wall = ["#8e8677", "#d9ccae", "#e4e0d5", "#6b4528", "#1f2230"][L - 1], mad = ["#8a6a45", "#9b7146", "#8a5a34", "#4b2d1a", "#1c1a22"][L - 1], met = L >= 4 ? "#d5a94a" : "#aeb6bf";
  if (L === 4) { tex(c, "plaster", 0, 0, W, 60, "#234236", { seed: 21 }); tex(c, "woodV", 0, 56, W, 44, wall, { size: 8, seed: 21 }); for (let x = 2; x < W; x += 40) { alfa(c, 0.4, () => { rect(c, x, 62, 36, 34, "#3a2414"); }); rect(c, x + 1, 63, 34, 32, shade(wall, 0.05)); rect(c, x + 1, 63, 34, 0.5, shade(wall, 0.35)); } rect(c, 0, 55, W, 2, "#8a5f3a"); rect(c, 0, 55, W, 0.5, "#d5a94a"); }
  else if (L === 5) { tex(c, "marble", 0, 0, W, CHAO, "#262a3a", { seed: 21 }); for (let x = 0; x < W; x += 40) { rect(c, x, 0, 0.5, CHAO, "#d5a94a"); rect(c, x + 0.5, 0, 0.5, CHAO, "#0f111a"); } }
  else tex(c, L === 1 ? "concrete" : "plaster", 0, 0, W, CHAO, wall, { seed: 21 });
  if (L === 1) { reboco(c, 200, 8, 52, 30, 3); reboco(c, 46, 4, 40, 24, 6); racha(c, 260, 10, 40, 4, wall); racha(c, 122, 48, 28, 9, wall); mancha(c, 10, 0, 40, 40); }
  if (L === 2) { rect(c, 0, 68, W, 32, "#a88f67"); rect(c, 0, 67, W, 1.5, "#7c6642"); } if (L === 3) { rect(c, 0, 72, W, 28, cor); rect(c, 0, 70, W, 1.5, "#ffffff"); deg(c, 0, 72, W, 28, "#000000", 0.05, 0.25); }
  janela(c, 128, 10, 64, L >= 3 ? 36 : 26, tod, { vista: L >= 3 ? "campo" : "cidade", moldura: ["#6b5a45", "#c9c3b4", "#f4f6f8", "#3a2414", "#d5a94a"][L - 1], colunas: L === 5 ? 1 : L >= 3 ? 3 : 2, suja: L === 1 });
  if (L === 4) for (const [x, s] of [[118, 1], [192, -1]]) { box(c, x, 6, 10, 46, "#7a1f2a"); for (let i = 1.5; i < 9; i += 2.5) rect(c, x + i, 7, 1, 44, "#a13443"); rect(c, x + (s > 0 ? 0 : 6), 34, 4, 2, "#d5a94a"); } if (L === 4) { rect(c, 114, 5, 92, 2, "#d5a94a"); }
  // tática 6,47,38,50
  alfa(c, 0.22, () => rect(c, 8, 50, 38, 49, "#000000")); box(c, 6, 47, 38, 50, L === 1 ? "#6b4a2b" : L >= 4 ? mad : "#aeb6bf"); rect(c, 8, 49, 34, 46, L === 1 ? "#33503d" : "#2f9a50"); if (L > 1) for (let i = 0; i < 46; i += 10) rect(c, 8, 49 + i, 34, 5, "#37a85a");
  const ln = "#dff5e4"; for (const [x, y, w, h] of [[8, 72, 34, 0.5], [16, 49, 0.5, 7], [33, 49, 0.5, 7], [16, 56, 17.5, 0.5], [16, 88, 0.5, 7], [33, 88, 0.5, 7], [16, 88, 17.5, 0.5]]) rect(c, x, y, w, h, ln); for (let a = 0; a < 20; a++) hp(c, 25 + Math.cos(a * 0.314) * 5, 72 + Math.sin(a * 0.314) * 5, ln);
  for (const [a, b] of [[23.5, 90], [12, 82], [20, 83], [28, 83], [35, 82], [16, 74], [24, 76], [32, 74], [12, 62], [24, 59], [35, 62]]) { rect(c, a, b, 3, 3, OUTLINE); rect(c, a + 0.5, b + 0.5, 2, 2, L === 1 ? "#f1f3f5" : cor === "#4b5563" ? "#ffffff" : cor); hp(c, a + 0.5, b + 0.5, "#ffffff"); } for (let i = 0; i < 12; i++) rect(c, 27 + i * 0.5, 74 - i, 0.5, 1, "#ffe14d");
  // estante de troféus 58,48,36,58
  floorShadow(c, 56, 106, 41, 3, 0.35); box(c, 57, 47, 38, 59, mad); rect(c, 59, 49, 34, 55, shade(mad, -0.45)); if (L >= 4) { rect(c, 57, 47, 38, 1, met); }
  const nt = Math.min(9, trofeus); for (let s = 0; s < 3; s++) { const y = 65 + s * 18; if (L >= 3) deg(c, 59, y - 16, 34, 9, L === 5 ? "#ffe9b0" : "#ffd89a", 0.32, 0); rect(c, 59, y, 34, 2, mad); rect(c, 59, y, 34, 0.5, shade(mad, 0.35)); rect(c, 59, y + 2, 34, 1, shade(mad, -0.6)); }
  for (let i = 0; i < nt; i++) taca(c, 62 + (i % 3) * 11, 65 + Math.floor(i / 3) * 18, i); if (nt === 0) { text(c, "VAZIA", 76, 74, "#c9b98a", 1, "center"); hp(c, 90, 50, "#e8e8e8"); for (let i = 0; i < 8; i++) { hp(c, 92 - i * 0.5, 49 + i * 0.5, "#8f8a80"); hp(c, 92 - i, 49, "#8f8a80"); hp(c, 92, 49 + i, "#8f8a80"); } } else if (nt < 7) for (let i = 0; i < 6; i++) { const hh = 7 + (i % 3); rect(c, 63 + i * 4, 101 - hh, 3, hh, ["#8a3a3a", "#3a5a8a", "#4a7a4a"][i % 3]); rect(c, 63 + i * 4, 103 - hh, 3, 0.5, "#e0c98a"); }
  if (L >= 4) { alfa(c, 0.14, () => { for (let j = 0; j < 54; j++) rect(c, 62 + (54 - j) * 0.3, 49 + j, 5, 1, "#ffffff"); }); rect(c, 75.5, 49, 0.5, 55, met); }
  // brasão entre a janela e o telão
  if (L >= 2) { if (L === 5) glow(c, 228, 26, 28, v, 0.45); escudo(c, crest, tag, 228, 27, L >= 4 ? 28 : 24, k); } else quadro(c, 262, 20, 16, 20, "camisa", k, "#5a4a38");
  if (L >= 2) quadro(c, L >= 4 ? 262 : 266, 16, 38, 24, "foto", k, L >= 4 ? "#d5a94a" : "#8a6a3a"); if (L >= 3) { quadro(c, 14, 14, 20, 24, "camisa", k, L >= 4 ? "#d5a94a" : "#8a6a3a"); quadro(c, 40, 14, 34, 24, "foto", k, L >= 4 ? "#d5a94a" : "#8a6a3a"); }
  // porta 270,56 e mural de cargos 287,56
  box(c, 266, 52, 19, 49, shade(mad, -0.15)); rect(c, 268, 54, 15, 46, OUTLINE); rect(c, 268.5, 54.5, 14, 45.5, mad); for (const y of [57, 78]) { rect(c, 270.5, y, 10, 17, shade(mad, -0.25)); rect(c, 271, y + 0.5, 9, 16, shade(mad, 0.08)); } rect(c, 280, 76, 1.5, 2, met);
  alfa(c, 0.2, () => rect(c, 289, 58, 28, 38, "#000000")); box(c, 287, 56, 29, 39, L >= 4 ? "#3a2414" : "#8a6238"); rect(c, 289, 58, 25, 35, "#c79a63"); for (let i = 0; i < 4; i++) { const x = 290.5 + (i % 2) * 12, y = 60 + Math.floor(i / 2) * 17; alfa(c, 0.25, () => rect(c, x + 0.5, y + 1, 10, 13, "#000000")); rect(c, x, y, 10, 13, ["#fff6d6", "#dcebff", "#def7e3", "#ffe3e3"][i]); rect(c, x + 3, y + 2, 4, 3, ["#e0a96a", "#8d5524", "#f3c48c", "#c68642"][i]); rect(c, x + 2, y + 5, 6, 3, cor); rect(c, x + 2, y + 10, 6, 0.5, "#6b7280"); rect(c, x + 4.5, y - 0.5, 1, 1, "#e5484d"); }
  luzes(c, L, v);
  // piso
  const f = ["#74706a", "#a8814f", "#b08550", "#4b2f1c", "#2b2f3f"][L - 1];
  if (L === 1) { tex(c, "concrete", 0, CHAO, W, 80, f, { seed: 6 }); racha(c, 214, 124, 46, 9, f); racha(c, 84, 132, 30, 4, f); } else if (L === 5) { tex(c, "marble", 0, CHAO, W, 80, f, { seed: 6 }); for (let x = 0; x < W; x += 40) rect(c, x, CHAO, 0.5, 80, "#1a1d29"); rect(c, 0, 140, W, 0.5, "#1a1d29"); } else tex(c, "wood", 0, CHAO, W, 80, f, { size: 7, seed: 6 });
  if (L >= 2) { const t0 = L === 2 ? "#8a5a4a" : L === 3 ? cor : L === 4 ? "#7a1f2a" : pano(k), g = L >= 4 ? "#d5a94a" : shade(t0, 0.35); box(c, 84, 122, 152, 48, shade(t0, -0.25)); tex(c, "carpet", 86, 124, 148, 44, t0, { size: 14, alt: shade(t0, 0.1) }); rect(c, 88, 126, 144, 0.5, g); rect(c, 88, 165.5, 144, 0.5, g); rect(c, 88, 126, 0.5, 40, g); rect(c, 231.5, 126, 0.5, 40, g); for (let y = 123; y < 169; y += 2) { rect(c, 82, y, 2, 1, "#e6dcc0"); rect(c, 236, y, 2, 1, "#e6dcc0"); } }
  if (L >= 2) sol(c, 134, 60, tod, 118, 50); if (L === 5) for (let i = 0; i < 6; i++) reflexo(c, 22 + i * 52, 16, "#dff1ff", 0.12);
  deg(c, 0, CHAO, W, 10, "#000000", 0.3, 0); baseboard(c, CHAO, W, ["#5a5348", "#7c6642", "#ffffff", "#3a2414", "#d5a94a"][L - 1]);
  // cofre 11,111,27,26
  floorShadow(c, 9, 137, 32, 3, 0.38); const co = ["#6f6a5e", "#58616b", "#4b5563", "#2f3a36", "#23262f"][L - 1]; box(c, 11, 110, 28, 27, co); box(c, 14, 113, 22, 21, shade(co, 0.12)); rect(c, 12, 116, 1.5, 4, met); rect(c, 12, 127, 1.5, 4, met);
  if (L === 1) { rect(c, 28, 128, 7, 5, "#8a4a2c"); rect(c, 15, 114, 4, 3, "#8a4a2c"); }
  // canto direito: planta, sofá ou arquivo
  if (L === 1) { floorShadow(c, 286, 134, 28, 2, 0.35); box(c, 287, 108, 17, 26, "#7f8a83"); for (let i = 0; i < 3; i++) { rect(c, 289, 111 + i * 8, 13, 6, "#69746d"); rect(c, 294, 113 + i * 8, 3, 1, "#cfd4dc"); } rect(c, 300, 125, 2, 5, "#8a4a2c"); } else planta(c, 306, 134, L >= 4 ? 28 : 20, L === 5 ? "#d5a94a" : L === 4 ? "#3a2414" : "#c9793d");
  if (L >= 4) { const s = L === 4 ? "#6b2a22" : "#11141d"; floorShadow(c, 252, 136, 40, 3, 0.36); box(c, 252, 113, 40, 14, s); box(c, 250, 119, 6, 17, shade(s, 0.08)); box(c, 288, 119, 6, 17, shade(s, 0.08)); box(c, 256, 124, 16, 10, shade(s, 0.12)); box(c, 272, 124, 16, 10, shade(s, 0.12)); for (let x = 257; x < 288; x += 6) hp(c, x, 118, shade(s, 0.45)); }
}
function mesaDiretor(c: Ctx, L: number, k: Cores, tag: string, t: number) {
  const mad = ["#94703f", "#a87b4b", "#8a5a34", "#4b2d1a", "#14161f"][L - 1], v = led(k), met = L >= 4 ? "#d5a94a" : "#d5dbe3";
  floorShadow(c, 119, 126, 84, 4, 0.38);
  if (L === 1) { for (const x of [125, 192]) { rect(c, x, 112, 3, 14, OUTLINE); rect(c, x + 0.5, 112, 1.5, 13.5, mad); } box(c, 120, 96, 81, 8, mad); rect(c, 121, 104, 79, 8, shade(mad, -0.45)); rect(c, 189, 125, 9, 2, "#c9b98a"); }
  else { box(c, 123, 101, 75, 25, shade(mad, -0.12)); for (const x of [126, 175]) { box(c, x, 104, 20, 19, mad); rect(c, x + 8, 108, 4, 1, met); rect(c, x + 1, 113, 18, 0.5, shade(mad, -0.4)); rect(c, x + 8, 117, 4, 1, met); } rect(c, 148, 104, 25, 19, shade(mad, -0.25)); if (L >= 3) { box(c, 152, 106, 17, 14, L >= 4 ? shade(mad, 0.08) : k.p); text(c, tag.slice(0, 3), 160.5, 111, L >= 4 ? met : sobre(k.p), 1, "center"); } box(c, 119, 96, 83, 6, shade(mad, 0.1)); if (L === 5) rect(c, 120, 101.5, 81, 0.5, v); if (L === 4) rect(c, 120, 101, 81, 0.5, met); }
  // em cima
  rect(c, 126, 94, 11, 2.5, "#f8fafc"); rect(c, 127, 92.5, 10, 1.5, "#e5e7eb"); rect(c, 128, 94.5, 7, 0.5, "#94a3b8");
  if (L === 1) { box(c, 178, 86, 14, 11, "#c9c3b0"); rect(c, 180, 88, 10, 6, "#24402c"); hp(c, 181 + (Math.floor(t * 2) % 5), 90, "#7dff9b"); rect(c, 140, 92, 4, 4, "#c9793d"); }
  else if (L <= 3) { box(c, 178, 86, 15, 9, "#1f2430"); rect(c, 179, 87, 13, 6.5, "#2d5f8f"); rect(c, 184, 94, 3, 2, "#4b5563"); rect(c, 141, 91.5, 3, 4.5, "#f1ece0"); hp(c, 142, 90 - (Math.floor(t * 2) % 3) * 0.5, "#ffffff"); }
  else { rect(c, 178, 94, 16, 2, "#c5ccd6"); box(c, 179, 85, 14, 9.5, "#c5ccd6"); escudoMini(c, 186, 89.5, k); box(c, 141, 86, 2, 10, met); box(c, 137, 84, 10, 4, L === 4 ? "#1f6b45" : "#eaf6ff"); glow(c, 142, 90, 12, "#ffe9b0", 0.35); rect(c, 168, 92, 1, 4, met); rect(c, 169, 91.5, 5, 3, k.p); }
}
const escudoMini = (c: Ctx, x: number, y: number, k: Cores) => { rect(c, x - 1.5, y - 2, 3, 3, k.p); rect(c, x - 1, y + 1, 2, 1, k.p); rect(c, x - 1.5, y - 2, 3, 1, k.s); };
export function drawDiretoria(o: { lvl: number; colors: Cores; trophies: number; tod: TimeOfDay; tag: string; crest?: string | null; pres?: Person | null; dir?: Person | null; coach?: Person | null }): DrawFn {
  const L = nivel(o.lvl), k = o.colors;
  return (c, t) => {
    cachedArt(c, chaves("dir", L, k.p, k.s, o.tod, o.tag, Math.min(9, o.trophies), o.crest && crestImage(o.crest) ? o.crest : ""), W, H, (g) => diretoriaFundo(g, L, k, o.trophies, o.tod, o.tag, o.crest));
    const nt = Math.min(9, o.trophies); for (let i = 0; i < nt; i++) if (Math.floor(t * 2 + i * 1.7) % 7 === 0) { const x = 63.5 + (i % 3) * 11, y = 57.5 + Math.floor(i / 3) * 18; rect(c, x - 1, y, 3, 0.5, "#ffffff"); rect(c, x + 0.25, y - 1, 0.5, 3, "#ffffff"); }
    // bandeira 98,45,22,33
    rect(c, 99, 44, 1.5, 56, OUTLINE); rect(c, 99.5, 44, 0.5, 56, L >= 4 ? "#ffd24a" : "#cfd4dc"); rect(c, 98.5, 42, 2.5, 2.5, "#ffd24a"); box(c, 95.5, 98, 9, 4, "#3a2f28");
    for (let i = 0; i < 20; i++) { const w = Math.sin(t * 2.6 - i * 0.42) * 1.2 * (i / 20), s = Math.cos(t * 2.6 - i * 0.42) * 0.16; rect(c, 101 + i, 47 + w, 1, 20, OUTLINE); rect(c, 101 + i, 47.5 + w, 1, 6.5, shade(k.p, s)); rect(c, 101 + i, 54 + w, 1, 6, shade(k.s, s - 0.04)); rect(c, 101 + i, 60 + w, 1, 6.5, shade(k.p, s)); }
    tela(c, L >= 4 ? 205 : 207, 48, L >= 4 ? 46 : 42, 27, t, L === 1 ? "chuvisco" : "barras", k); if (L <= 2) { rect(c, 216, 42, 0.5, 6, "#9aa3b2"); rect(c, 238, 41, 0.5, 7, "#9aa3b2"); }
    cones(c, L, t);
    // cadeira, presidente e mesa
    const cd = ["#4a6a8a", "#4b5563", "#2f3540", "#5a1f1a", "#0f1118"][L - 1], alta = L >= 4 ? 70 : 76; box(c, 149, alta, 23, 34, cd); rect(c, 151, alta + 2, 19, 28, shade(cd, 0.12)); if (L >= 4) for (let y = alta + 5; y < 96; y += 6) for (let x = 154; x < 170; x += 6) hp(c, x, y, L === 4 ? "#d5a94a" : led(k));
    if (o.pres) person(c, o.pres, 160.5, 103, { shadow: false, bob: Math.floor(t * 0.9) % 3 === 0 ? 0.5 : 0 });
    mesaDiretor(c, L, k, o.tag, t);
    // segredo do cofre
    rect(c, 21, 119, 9, 9, OUTLINE); rect(c, 21.5, 119.5, 8, 8, "#9aa3b2"); rect(c, 23, 121, 5, 5, "#cfd4dc"); rect(c, 25.5 + Math.round(Math.cos(t * 0.8) * 4) / 2 - 0.5, 123.5 + Math.round(Math.sin(t * 0.8) * 4) / 2 - 0.5, 1, 1, OUTLINE);
    if (o.coach) person(c, o.coach, 52, 128, { bob: Math.floor(t * 1.2) % 2 ? 0.5 : 0, flip: true });
    if (o.dir) person(c, o.dir, 227, 124, { bob: Math.floor(t * 1.1 + 0.5) % 2 ? 0.5 : 0 });
    // poltronas de visita (de costas pra câmera)
    const pc = ["#e2ddcd", "#7a6a52", "#475569", "#6b2a22", "#11141d"][L - 1]; for (const x of [130, 176]) { floorShadow(c, x - 1, 153, 17, 3, 0.34); for (const a of [x + 1, x + 12]) rect(c, a, 147, 2, 6, OUTLINE); box(c, x, 131, 15, 18, pc); rect(c, x + 2, 133, 11, 9, shade(pc, L >= 4 ? 0.1 : -0.1)); if (L >= 4) for (let i = 0; i < 3; i++) hp(c, x + 4 + i * 3, 137, "#d5a94a"); }
    if (L === 1) goteira(c, 252, 128, t);
    if (noite(o.tod)) { tint(c, W, H, "#0b1640", L <= 2 ? 0.28 : 0.12); glow(c, 160, 84, 70, "#ffe39a", 0.12); }
    vignette(c, W, H, L === 1 ? 0.42 : 0.25);
  };
}

// ============================================================ ALA MÉDICA
const MACAS = [1, 2, 2, 3, 4], macaX = (i: number) => 12 + i * 58;
function medicoFundo(c: Ctx, L: number, k: Cores, tag: string, crest: string | null | undefined) {
  const cor = tinta(k), wall = ["#9da795", "#e3ecea", "#eef5f7", "#f2f6f8", "#e9f2f7"][L - 1], az = L >= 3 ? cor : "#5aa7b8";
  tex(c, "plaster", 0, 0, W, CHAO, wall, { seed: 31 }); if (L < 4) tex(c, "tile", 0, 56, W, 44, L === 1 ? "#8c9a8c" : "#d3e6ea", { size: 8, seed: 31, alt: L === 1 ? "#5d695c" : "#a9c6cd" });
  if (L === 1) { reboco(c, 234, 10, 56, 30, 3); mancha(c, 30, 0, 50, 60); mancha(c, 190, 0, 34, 40); racha(c, 106, 6, 48, 5, wall); const r = rng(9); for (let i = 0; i < 12; i++) rect(c, Math.floor(r() * 40) * 8 + 0.5, 56.5 + Math.floor(r() * 5) * 8, 7.5, 7.5, "#5f584a"); }
  if (L >= 4) { for (let x = 0; x < W; x += 58) { rect(c, x, 5, 0.5, 95, "#c2d2da"); rect(c, x + 0.5, 5, 0.5, 95, "#ffffff"); } deg(c, 0, 60, W, 40, "#5b8ba3", 0, 0.16); }
  rect(c, 0, 54, W, 2, az); if (L >= 4) { deg(c, 0, 56, W, 10, az, 0.25, 0); }
  // cruz
  if (L >= 4) glow(c, 160, 27, 26, "#ff5a6e", 0.3); alfa(c, 0.18, () => rect(c, 148, 16, 26, 26, "#000000")); box(c, 147, 14, 26, 26, L === 1 ? "#d9d5c3" : "#ffffff"); rect(c, 151, 24, 18, 6, "#e0314b"); rect(c, 157, 18, 6, 18, "#e0314b"); rect(c, 151, 24, 18, 1, "#ff6f82"); if (L === 1) { rect(c, 165, 24, 4, 3, "#d9d5c3"); rect(c, 157, 33, 3, 3, "#d9d5c3"); }
  // cartazes / corpo humano / escudo
  if (L >= 2) { box(c, 94, 12, 22, 34, "#fbfbf4"); rect(c, 103, 16, 4, 4, "#e7a58a"); rect(c, 101, 21, 8, 10, "#e58a78"); rect(c, 99, 21, 1.5, 9, "#e7a58a"); rect(c, 109.5, 21, 1.5, 9, "#e7a58a"); rect(c, 101.5, 31, 3, 11, "#d97a68"); rect(c, 105.5, 31, 3, 11, "#d97a68"); rect(c, 104.5, 21, 1, 9, "#fbe3d6"); for (let i = 0; i < 4; i++) rect(c, 111, 18 + i * 6, 4, 0.5, "#7b8794"); }
  if (L >= 3) escudo(c, crest, tag, 202, 27, 26, k); if (L === 2) { box(c, 190, 16, 26, 20, "#fff6d6"); for (let i = 0; i < 5; i++) text(c, "EFPTOZLPD".slice(i, i + 3), 203, 18 + i * 3.5, "#3a3a3a", i ? 0.5 : 1, "center"); }
  // radiografias no negatoscópio
  if (L >= 3) { box(c, 226, 14, 44, 28, "#c5d2da"); rect(c, 228, 16, 40, 24, "#eaf8ff"); for (const x of [230, 249]) { rect(c, x, 17, 17, 22, "#142536"); rect(c, x + 8, 18, 1.5, 20, "#a9cfe2"); for (let j = 0; j < 6; j++) { rect(c, x + 3, 20 + j * 3, 11.5, 0.5, "#7fa9bf"); } } if (L >= 4) glow(c, 248, 28, 30, "#dff5ff", 0.3); }
  // armário de remédio
  const ax = 8, aa = L === 1 ? "#b9b59f" : "#f8fafc"; alfa(c, 0.18, () => rect(c, ax + 1, 16, 36, 32, "#000000")); box(c, ax, 14, 36, 32, aa); rect(c, ax + 2, 16, 32, 28, L === 1 ? "#6d7466" : "#bfe0ea"); for (let s = 0; s < 3; s++) { rect(c, ax + 2, 24 + s * 9, 32, 1, aa); const r = rng(s + 60); for (let x = 0; x < 28; x += 4) if (r() < [0.35, 0.65, 0.9, 1, 1][L - 1]) { const hh = 3 + r() * 3; rect(c, ax + 4 + x, 24 + s * 9 - hh, 3, hh, ["#e0314b", "#f2b63c", "#3aa66b", "#4a83d8", "#ffffff", "#9a5fc0"][Math.floor(r() * 6)]); rect(c, ax + 4 + x, 24 + s * 9 - hh, 3, 1, "#ffffff"); } } rect(c, ax + 17.5, 16, 1, 28, aa); if (L === 1) for (let i = 0; i < 12; i++) hp(c, ax + 22 + i * 0.5, 18 + i, "#e6efe6");
  luzes(c, L, "#8fe3ff");
  // piso
  const f = ["#7f8379", "#b9ccd0", "#c9d8de", "#d3dde2", "#b9cbd6"][L - 1]; tex(c, L === 1 ? "concrete" : "tile", 0, CHAO, W, 80, f, { size: L >= 4 ? 40 : 16, seed: 32, alt: shade(f, -0.13) }); if (L === 1) { racha(c, 180, 120, 54, 5, f); racha(c, 100, 140, 30, 9, f); mancha(c, 200, 130, 60, 30, "#2a332c"); }
  if (L >= 2) for (let y = 0; y < 2; y++) rect(c, 0, 151 + y * 3, W, y ? 0.5 : 1.5, az); if (L >= 4) for (let i = 0; i < 6; i++) reflexo(c, 22 + i * 52, 18, "#ffffff", 0.4); deg(c, 0, CHAO, W, 10, "#1b2b33", 0.24, 0); baseboard(c, CHAO, W, L === 1 ? "#525c50" : az);
  // macas
  for (let i = 0; i < MACAS[L - 1]; i++) maca(c, macaX(i), L, i, cor);
  // aparelhos do canto direito
  if (L === 1) { floorShadow(c, 262, 132, 34, 2, 0.35); box(c, 264, 114, 30, 18, "#a5824f"); text(c, "GAZE", 279, 120, "#5a3a22", 1, "center"); box(c, 268, 104, 20, 10, "#b99660"); }
  if (L === 2) { floorShadow(c, 226, 136, 60, 3, 0.3); box(c, 228, 114, 56, 6, "#f3f6f7"); box(c, 230, 120, 52, 16, "#a9c6cd"); rect(c, 255.5, 121, 0.5, 14, "#6f929b"); box(c, 234, 103, 12, 11, "#c9d1d6"); box(c, 262, 107, 14, 7, "#ffffff"); rect(c, 268, 108, 2, 5, "#e0314b"); rect(c, 266.5, 109.5, 5, 2, "#e0314b"); }
  if (L === 3) { planta(c, 304, 116, 22); }
  if (L === 5) { box(c, 252, 60, 58, 2, "#8fa5b1"); }
}
function maca(c: Ctx, x: number, L: number, i: number, cor: string) {
  floorShadow(c, x, 139, 50, 3, 0.32); const l = L === 1 ? "#c9ccb4" : "#fbfdff";
  for (const a of [x + 3, x + 43]) { rect(c, a, 126, 2.5, 13, OUTLINE); rect(c, a + 0.5, 126, 1, 12, "#b9c3cb"); if (L >= 3) rect(c, a - 0.5, 137, 4, 2.5, "#2b2f3a"); }
  box(c, x, 111, 49, 16, L === 1 ? "#7f7a68" : "#8fa5b1"); rect(c, x + 1, 112, 47, 12, l); rect(c, x + 1, 124, 47, 2, shade(l, -0.14)); box(c, x + 2, 112.5, 11, 11, L === 1 ? "#b9bb9f" : "#e3f0f6"); if (L === 1) { rect(c, x + 34, 115, 7, 4, "#a89f7c"); rect(c, x + 22, 119, 5, 3, "#b3ab8a"); }
  if (L >= 2) { rect(c, x + 34, 112, 14, 14, L >= 4 ? cor : "#7fb9c8"); rect(c, x + 34, 112, 1, 14, "#ffffff"); }
  if (L >= 3) { rect(c, x + 5, 62, 1, 48, "#8fa5b1"); rect(c, x + 1, 62, 9, 1, "#8fa5b1"); box(c, x + 1, 64, 5, 8, "#cfeefb"); rect(c, x + 1.5, 68, 4, 3.5, "#7fc8ea"); for (let j = 0; j < 38; j++) hp(c, x + 3.5 + Math.sin(j * 0.16) * 2, 72 + j, "#a9dcf0"); }
  if (L >= 4 && i > 0) { rect(c, x - 6, 58, 1, 78, "#8fa5b1"); alfa(c, 0.8, () => { for (let j = 0; j < 4; j++) rect(c, x - 7 + j * 1.5, 60, 1.5, 70, j % 2 ? "#bfe3ee" : "#dff3f8"); }); }
}
export function drawAlaMedica(o: { lvl: number; colors: Cores; me?: { app: Appearance; kit: KitDesign | null; lying: boolean } | null; doctor: Appearance; crest?: string | null; tag?: string; outros?: Person[] }): DrawFn {
  const L = nivel(o.lvl), k = o.colors, n = MACAS[L - 1], tag = o.tag ?? "CT";
  const deitados: (Person | undefined)[] = Array.from({ length: n }, (_, i) => (i === 0 ? (o.me?.lying ? { app: o.me.app, kit: o.me.kit } : undefined) : o.outros?.[i - 1]));
  return (c, t) => {
    cachedArt(c, chaves("med", L, k.p, k.s, tag, o.crest && crestImage(o.crest) ? o.crest : ""), W, H, (g) => medicoFundo(g, L, k, tag, o.crest));
    cones(c, L, t);
    for (let i = 0; i < n; i++) {
      const x = macaX(i), p = deitados[i];
      if (p) { person(c, p, x + 32, 124, { rot: -Math.PI / 2 }); const m = L === 1 ? "#8d8f74" : L >= 4 ? tinta(k) : "#7fb9c8"; box(c, x + 24, 110.5, 24, 16, m); rect(c, x + 24.5, 111, 3, 15, "#ffffff"); alfa(c, 0.2, () => rect(c, x + 34, 113, 1, 11, "#000000")); }
      if (L >= 3) { box(c, x + 18, 74, 24, 17, "#1d2430"); rect(c, x + 19.5, 75.5, 21, 14, "#07131a"); for (let j = 0; j < 40; j++) { const u = (j + Math.floor(t * 24)) % 20, y = p ? (u === 8 ? -4 : u === 9 ? -6 : u === 10 ? 3 : u === 11 ? 1 : 0) : 0; hp(c, x + 20 + j * 0.5, 83 + y * 0.8, j === 39 ? "#ffffff" : p ? "#36e07f" : "#1f5a3a"); } if (p) text(c, String(68 + (Math.floor(t) % 4)), x + 40, 76, "#ffd24a", 1, "right"); rect(c, x + 29, 91, 2, 19, "#8fa5b1"); }
    }
    if (L === 3 || L === 4) banheira(c, 246, 128, t); if (L === 5) { crio(c, 262, t); banheira(c, 192, 160, t); }
    if (o.me && !o.me.lying) person(c, { app: o.me.app, kit: o.me.kit }, 150, 168, { bob: Math.floor(t * 2) % 2 ? 0.5 : 0 });
    const dx = L === 1 ? 82 : 74; person(c, { app: o.doctor, outfit: "jaleco" }, dx, 170, { bob: Math.floor(t * 1.5) % 2 ? 0.5 : 0, flip: true }); box(c, dx - 10, 153, 6, 8, "#8a5a32"); rect(c, dx - 9, 154.5, 4, 5.5, "#ffffff"); rect(c, dx - 8.5, 156, 3, 0.5, "#6b7280");
    if (L === 1) goteira(c, 236, 128, t);
    vignette(c, W, H, L === 1 ? 0.42 : 0.16);
  };
}
function banheira(c: Ctx, x: number, y: number, t: number) {
  floorShadow(c, x, y + 14, 56, 3, 0.32); box(c, x, y - 6, 56, 20, "#e8eef2"); rect(c, x + 2, y - 4, 52, 8, "#4fb4dc"); for (let i = 0; i < 9; i++) { const a = x + 5 + i * 5.4, b = y - 3 + (i % 3) * 2 + Math.sin(t * 1.6 + i) * 0.5; rect(c, a, b, 3, 2.5, "#dff5ff"); rect(c, a, b, 3, 0.5, "#ffffff"); } text(c, "GELO", x + 28, y + 6.5, "#2b7fa8", 1, "center");
  for (let i = 0; i < 6; i++) { const a = (t * 0.25 + i / 6) % 1; alfa(c, (1 - a) * 0.4, () => rect(c, x + 6 + i * 8 + Math.sin(t + i) * 2, y - 7 - a * 14, 4, 2, "#ffffff")); }
}
function crio(c: Ctx, x: number, t: number) {
  floorShadow(c, x - 2, 142, 42, 3, 0.35); box(c, x, 64, 38, 78, "#d9e4ea"); box(c, x + 5, 72, 28, 62, "#0f5f8f"); deg(c, x + 5.5, 72.5, 27, 61, "#9be7ff", 0.65, 0.1); alfa(c, 0.3, () => { for (let j = 0; j < 60; j++) rect(c, x + 8 + (60 - j) * 0.22, 73 + j, 4, 1, "#ffffff"); });
  for (let i = 0; i < 12; i++) { const a = (t * 0.3 + i / 12) % 1; alfa(c, 0.7 * (1 - a), () => rect(c, x + 8 + ((i * 7) % 21), 130 - a * 54, 1 + (i % 2), 1, "#ffffff")); } rect(c, x + 5, 67, 28, 1, "#8fe3ff"); text(c, "-110", x + 19, 136, "#0f5f8f", 1, "center"); glow(c, x + 19, 100, 26, "#8fe3ff", 0.2);
}

// ============================================================ SALA DE IMPRENSA
const PLATEIA = [3, 5, 7, 9, 11], ROUPAS = ["terno_cinza", "terno_azul", "terno_preto"];
function imprensaFundo(c: Ctx, L: number, k: Cores, sponsor: string | null, tag: string, crest: string | null | undefined) {
  const v = led(k), cor = tinta(k), wall = ["#867d6e", "#cfc8b8", "#d5dbe2", "#3b3430", "#141823"][L - 1], y1 = 112;
  tex(c, L === 1 ? "concrete" : L >= 4 ? "woodV" : "plaster", 0, 0, W, y1, wall, { seed: 41, size: L === 5 ? 14 : 8 }); if (L === 1) { reboco(c, 4, 30, 34, 34, 4); racha(c, 300, 8, 60, 5, wall); mancha(c, 284, 0, 30, 50); } if (L >= 4) deg(c, 0, 0, W, y1, "#000000", 0, 0.35); if (L === 3) { rect(c, 0, 74, W, 38, cor); deg(c, 0, 74, W, 38, "#000000", 0.05, 0.25); }
  // painel de patrocínio
  const bx = 48, bw = 224, by = 11, bh = 78; alfa(c, 0.3, () => rect(c, bx + 3, by + 3, bw, bh, "#000000")); const pf = L === 1 ? "#d9c79a" : L === 5 ? "#0d111b" : "#ffffff"; box(c, bx, by, bw, bh, pf); if (L >= 4) { rect(c, bx, by, bw, 1.5, v); rect(c, bx, by + bh - 1.5, bw, 1.5, v); }
  if (L === 1) { for (const [x, y] of [[bx - 2, by - 1], [bx + bw - 6, by - 1], [bx - 2, by + bh - 3], [bx + bw - 6, by + bh - 3]]) rect(c, x, y, 9, 3, "#efe7c8"); alfa(c, 0.18, () => { rect(c, bx + 74, by + 1, 0.5, bh - 2, "#000000"); rect(c, bx + 150, by + 1, 0.5, bh - 2, "#000000"); }); }
  // cada casa do painel: escudo ou patrocinador, sem cortar o nome
  const sp = (sponsor ?? "SEU PATROCINIO").toUpperCase().split(" "), curto = sp[0].length < 4 && sp[1] ? `${sp[0]} ${sp[1]}` : sp[0], nome = sponsor ? curto : "ANUNCIE", cel = 224 / 5;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) { const x = bx + cel * (i + 0.5), y = by + 10.5 + j * 19; if ((i + j) % 2 === 0) escudo(c, crest, tag, x, y, 15, k); else text(c, nome.slice(0, 10), x, y - 2, L === 5 ? (sponsor ? "#e8eef7" : "#56607a") : sponsor ? (L === 1 ? "#5a3a22" : "#1f2937") : "#b3a688", 1, "center"); }
  luzes(c, L, v);
  const f = ["#6b665d", "#8f7a5c", "#3d4656", "#2b2521", "#161a25"][L - 1]; if (L === 1) { tex(c, "concrete", 0, y1, W, H - y1, f, { seed: 42 }); racha(c, 40, 124, 40, 6, f); } else if (L === 2) tex(c, "wood", 0, y1, W, H - y1, f, { size: 7, seed: 42 }); else tex(c, "carpet", 0, y1, W, H - y1, f, { size: 12, alt: L >= 4 ? mix(f, v, 0.22) : shade(f, 0.12) });
  // tablado
  if (L >= 2) { floorShadow(c, 50, 131, 220, 3, 0.4); const tb = ["", "#a87b4b", "#59616f", "#5a3a22", "#0d111b"][L - 1]; box(c, 50, 114, 220, 17, tb); if (L === 2 || L === 4) tex(c, "wood", 50.5, 114.5, 219, 9, tb, { size: 4, seed: 3 }); rect(c, 50.5, 124, 219, 6.5, shade(tb, -0.35)); rect(c, 50.5, 123.5, 219, 0.5, L >= 4 ? v : shade(tb, 0.4)); }
  deg(c, 0, y1, W, 8, "#000000", 0.25, 0); baseboard(c, y1, L >= 2 ? 50 : W, L >= 4 ? "#0d0b0a" : shade(wall, -0.35)); if (L >= 2) baseboard(c, y1, 50, L >= 4 ? "#0d0b0a" : shade(wall, -0.35), 270);
  if (L >= 3) { planta(c, 26, 130, 26, L >= 4 ? "#15171c" : "#c9793d"); planta(c, 294, 130, 26, L >= 4 ? "#15171c" : "#c9793d"); }
}
export function drawImprensa(o: { lvl: number; colors: Cores; sponsor: string | null; tag: string; crest?: string | null; speaker?: { app: Appearance; outfit: string } | null }): DrawFn {
  const L = nivel(o.lvl), k = o.colors, v = led(k), n = PLATEIA[L - 1], r = rng(77);
  const plateia: Person[] = Array.from({ length: n }, (_, i) => ({ app: randomApp(r), outfit: ROUPAS[i % 3] }));
  const passo = Math.min(46, 268 / Math.max(1, n - 1)), x0 = 160 - (passo * (n - 1)) / 2;
  return (c, t) => {
    cachedArt(c, chaves("imp", L, k.p, k.s, o.sponsor, o.tag, o.crest && crestImage(o.crest) ? o.crest : ""), W, H, (g) => imprensaFundo(g, L, k, o.sponsor, o.tag, o.crest));
    if (L >= 4) for (const x of [6, 284]) tela(c, x, 34, 30, 22, t, "jogo", k);
    cones(c, L, t);
    // quem fala, atrás da mesa
    const pe = L === 1 ? 110 : 109; box(c, 149, pe - 26, 23, 24, L >= 4 ? "#15171c" : "#4b5563"); if (o.speaker) person(c, { app: o.speaker.app, outfit: o.speaker.outfit }, 160.5, pe, { shadow: false, bob: Math.floor(t * 3) % 2 ? 0.5 : 0 });
    // mesa com pano e microfones
    const m = ["#94703f", "#8a5a34", tinta(k), "#4b2d1a", "#0d111b"][L - 1]; if (L === 1) { floorShadow(c, 96, 129, 130, 3, 0.35); for (const x of [102, 214]) rect(c, x, 112, 3, 17, OUTLINE); box(c, 96, 103, 128, 10, m); } else { box(c, 84, 107, 152, 19, m); rect(c, 85, 109, 150, 0.5, shade(m, 0.3)); box(c, 80, 103, 160, 5, shade(m, 0.12)); if (L >= 3) { if (L >= 4) rect(c, 81, 107, 158, 0.5, v); escudo(c, o.crest, o.tag, 160, 117, 15, k); } }
    const mics = [1, 3, 5, 7, 9][L - 1]; for (let i = 0; i < mics; i++) { const mx = 160 + (i - (mics - 1) / 2) * 6 + (i % 2 ? 0.5 : 0), a = Math.abs(i - (mics - 1) / 2), my = 98.5 + a * 0.3; rect(c, mx, my + 3, 1, 104 - my - 3, "#15171c"); box(c, mx - 1.5, my - 1, 4, 4.5, ["#dc2626", "#2563eb", "#16a34a", "#f59e0b", "#7c3aed", "#0ea5e9", "#e11d8f", "#f8fafc", "#14b8a6"][i]); }
    for (const x of L >= 2 ? [94, 220] : [112]) { rect(c, x, 96, 4, 7, OUTLINE); rect(c, x + 0.5, 97.5, 3, 5, "#a9dcf5"); rect(c, x + 1, 95.5, 2, 1.5, "#2563eb"); }
    // câmeras de TV nas pontas
    const cams = L >= 4 ? [30, 290] : L >= 2 ? [290] : []; for (const x of cams) { for (const d of [-6, 0, 6]) for (let j = 0; j < 22; j++) rect(c, x + (d * j) / 22, 146 + j, 1, 1, "#0d0f14"); box(c, x - 9, 134, 18, 12, "#23262f"); box(c, x - 5, 130, 9, 5, "#15171c"); box(c, x + (x < 160 ? 8 : -13), 137, 5, 6, "#0d0f14"); rect(c, x - 7, 140, 6, 1, v); if (Math.floor(t * 2) % 2) rect(c, x + 5, 136, 1.5, 1.5, "#ff3b4e"); }
    // jornalistas de costas, com cadeira
    plateia.forEach((p, i) => {
      const x = x0 + i * passo, y = 176 + (i % 2) * 6; if (cams.some((q) => Math.abs(q - x) < 14)) return;
      person(c, p, x, y, { back: true, bob: Math.floor(t * 1.3 + i * 0.6) % 4 === 0 ? 0.5 : 0 }); const cad = ["#e2ddcd", "#7a6a52", tinta(k), "#6b2a22", "#1d2433"][L - 1]; box(c, x - 8, y - 11, 17, 12, cad); rect(c, x - 6, y - 9, 13, 1, shade(cad, 0.25));
      if (i % 3 === 1) { rect(c, x + 6, y - 33, 2, 14, "#8a5a32"); rect(c, x + 5, y - 37, 4, 5, OUTLINE); rect(c, x + 5.5, y - 36.5, 3, 4, "#f59e0b"); }
    });
    const fl = Math.floor(t * 4); if (L >= 2 && (fl * 7) % 11 < (L >= 4 ? 3 : 1)) { const x = x0 + (((fl * 5) % n) * passo); rect(c, x - 2, 143, 5, 3, "#ffffff"); glow(c, x, 144, 24, "#ffffff", 0.75); }
    vignette(c, W, H, L === 1 ? 0.42 : 0.24);
  };
}
