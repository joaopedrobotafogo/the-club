// Motor de pixel art: tudo desenhado em código, num canvas pequeno ampliado sem suavização.
// As cenas usam coordenadas "lógicas" (ex.: 320 x 180); o canvas real tem RES vezes isso, então
// meio pixel (0,5) é o detalhe mais fino: contornos, texturas e o boneco HD usam essa grade.
import { ehNatal } from "@/lib/natal";
import { DEFAULT_KIT, OUTFITS, SKINS, HAIR_COLORS, type Appearance, type KitDesign, type Pixel } from "@/lib/game/pixel";
import { buildSpriteHD, HD_W, HD_H } from "@/lib/game/pixelHD";

export type Ctx = CanvasRenderingContext2D;
export type DrawFn = (c: Ctx, t: number, frame: number) => void;

export const RES = 2;
const q = (v: number) => Math.round(v * RES) / RES;
const HP = 1 / RES;
export const rect = (c: Ctx, x: number, y: number, w: number, h: number, col: string) => {
  const x0 = q(x), y0 = q(y);
  c.fillStyle = col; c.fillRect(x0, y0, Math.max(HP, q(x + w) - x0), Math.max(HP, q(y + h) - y0));
};
export const px = (c: Ctx, x: number, y: number, col: string) => rect(c, x, y, 1, 1, col);
/** meio pixel (o menor ponto possível) */
export const hp = (c: Ctx, x: number, y: number, col: string) => rect(c, x, y, HP, HP, col);

/** o quadro está na grade normal (só a escala RES e deslocamento inteiro, sem transparência)? então dá para colar imagem pronta */
export function plainGrid(c: Ctx) {
  if (typeof c.getTransform !== "function" || c.globalAlpha !== 1 || c.globalCompositeOperation !== "source-over") return false;
  const m = c.getTransform();
  return m.a === RES && m.d === RES && m.b === 0 && m.c === 0 && Math.abs(m.e - Math.round(m.e)) < 1e-6 && Math.abs(m.f - Math.round(m.f)) < 1e-6;
}
// xadrez pronto (2 x 2 pixels de tela) por cor e fase: uma pintura só no lugar de milhares de pontinhos
const dithPats = new WeakMap<Ctx, Map<string, CanvasPattern | null>>();
function dithPattern(c: Ctx, b: string, odd: boolean) {
  let m = dithPats.get(c);
  if (!m) { m = new Map(); dithPats.set(c, m); }
  const k = b + (odd ? "|1" : "|0");
  if (!m.has(k)) {
    let pat: CanvasPattern | null = null;
    if (typeof document !== "undefined") {
      const cv = document.createElement("canvas"); cv.width = 2; cv.height = 2;
      const g = cv.getContext("2d");
      if (g) { g.fillStyle = b; if (odd) { g.fillRect(1, 0, 1, 1); g.fillRect(0, 1, 1, 1); } else { g.fillRect(0, 0, 1, 1); g.fillRect(1, 1, 1, 1); } pat = c.createPattern(cv, "repeat"); }
    }
    m.set(k, pat);
  }
  return m.get(k) ?? null;
}
/** xadrez de 2 cores no meio pixel (textura/meio-tom) */
export function dith(c: Ctx, x: number, y: number, w: number, h: number, a: string, b: string, phase = 0) {
  rect(c, x, y, w, h, a);
  const x0 = q(x), y0 = q(y), nx = Math.ceil(w * RES), ny = Math.ceil(h * RES);
  const pat = plainGrid(c) && typeof DOMMatrix !== "undefined" ? dithPattern(c, b, phase % 2 === 1) : null;
  if (pat) {
    // mesma grade do desenho ponto a ponto: cada célula do padrão = 1 pixel de tela, começando em (x0, y0)
    pat.setTransform(new DOMMatrix([HP, 0, 0, HP, x0, y0]));
    c.fillStyle = pat; c.fillRect(x0, y0, nx * HP, ny * HP);
    return;
  }
  c.fillStyle = b;
  for (let j = 0; j < h * RES; j++) for (let i = (j + phase) % 2; i < w * RES; i += 2) c.fillRect(x0 + i * HP, y0 + j * HP, HP, HP);
}

export function hex(h: string) {
  if (!h.startsWith("#")) return [128, 128, 128];
  const n = parseInt(h.replace("#", "").slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function toHex(r: number, g: number, b: number) {
  const cl = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${((1 << 24) | (cl(r) << 16) | (cl(g) << 8) | cl(b)).toString(16).slice(1)}`;
}
/** amt > 0 clareia, < 0 escurece */
export function shade(h: string, amt: number) {
  const [r, g, b] = hex(h);
  return amt >= 0 ? toHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt) : toHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
}
export function mix(a: string, b: string, t: number) {
  const A = hex(a), B = hex(b);
  return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}

/** números aleatórios com semente (sempre o mesmo desenho) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashStr(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// ------------------------------------------------------------ FONTE 3x5
const G: Record<string, string> = {
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100",
  G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010", K: "101101110101101", L: "100100100100111",
  M: "101111111101101", N: "110101101101101", O: "010101101101010", P: "110101110100100", Q: "010101101110011", R: "110101110101101",
  S: "011100010001110", T: "111010010010010", U: "101101101101111", V: "101101101101010", W: "101101111111101", X: "101101010101101",
  Y: "101101010010010", Z: "111001010100111", "0": "111101101101111", "1": "010110010010111", "2": "110001010100111", "3": "110001010001110",
  "4": "101101111001001", "5": "111100110001110", "6": "011100111101111", "7": "111001010010010", "8": "111101111101111", "9": "111101111001110",
  " ": "000000000000000", "!": "010010010000010", "?": "110001010000010", ".": "000000000000010", ",": "000000000010100", "-": "000000111000000",
  "+": "000010111010000", "/": "001001010100100", ":": "000010000010000", "'": "010010000000000", "$": "011110010011110", "%": "101001010100101",
  "&": "010101010101011", "x": "000101010101000", "*": "000101010101000", "º": "010101010000000",
};
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/X(?=\d)/g, "x");
export function textWidth(s: string, scale = 1) { return norm(s).length * 4 * scale - scale; }
const textCache = new Map<string, HTMLCanvasElement>();
export function text(c: Ctx, s: string, x: number, y: number, col: string, scale = 1, align: "left" | "center" | "right" = "left") {
  const str = norm(s);
  let cx = align === "left" ? x : align === "center" ? x - textWidth(s, scale) / 2 : x - textWidth(s, scale);
  // frase pronta: cada ponto cai em Math.round(cx) + inteiro, então colar na posição arredondada dá o mesmo desenho
  if (Number.isInteger(scale) && scale > 0 && str.length && plainGrid(c) && typeof document !== "undefined") {
    const key = `${str}|${col}|${scale}`;
    let cv = textCache.get(key);
    if (!cv) {
      cv = document.createElement("canvas"); cv.width = str.length * 4 * scale * RES; cv.height = 5 * scale * RES;
      const g = cv.getContext("2d");
      if (g) {
        g.setTransform(RES, 0, 0, RES, 0, 0); g.fillStyle = col;
        let gx = 0;
        for (const ch of str) { const gl = G[ch] ?? G["?"]; for (let i = 0; i < 15; i++) if (gl[i] === "1") g.fillRect(gx + (i % 3) * scale, Math.floor(i / 3) * scale, scale, scale); gx += 4 * scale; }
        textCache.set(key, cv);
        if (textCache.size > 800) textCache.delete(textCache.keys().next().value!);
      } else cv = undefined;
    }
    if (cv) { c.drawImage(cv, Math.round(cx), Math.round(y), cv.width / RES, cv.height / RES); return; }
  }
  c.fillStyle = col;
  for (const ch of str) {
    const g = G[ch] ?? G["?"];
    for (let i = 0; i < 15; i++) if (g[i] === "1") c.fillRect(Math.round(cx + (i % 3) * scale), Math.round(y + Math.floor(i / 3) * scale), scale, scale);
    cx += 4 * scale;
  }
}
/** texto com contorno (placas e balões) */
export function textOutline(c: Ctx, s: string, x: number, y: number, col: string, outline: string, scale = 1, align: "left" | "center" | "right" = "left") {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) text(c, s, x + dx, y + dy, outline, scale, align);
  text(c, s, x, y, col, scale, align);
}

// ------------------------------------------------------------ PESSOAS
const spriteCache = new Map<string, Pixel[]>();
export type Person = { app?: Appearance | null; kit?: KitDesign | null; outfit?: string | null; gk?: boolean };
const spriteKey = (p: Person) => JSON.stringify([p.app ?? {}, p.kit ?? null, p.outfit ?? null, !!p.gk]);
export function spriteOf(p: Person) {
  const key = spriteKey(p);
  let s = spriteCache.get(key);
  if (!s) { s = buildSpriteHD(p.app ?? {}, p.kit ?? DEFAULT_KIT, { goalkeeper: p.gk, outfit: p.outfit }); spriteCache.set(key, s); }
  return s;
}
export const SPRITE_W = HD_W / 2, SPRITE_H = (HD_H - 1) / 2;   // tamanho do boneco em pixels lógicos (16 x 24)
/** cor da manga comprida da roupa (null = braço de fora) */
export function mangaDe(p: Person): { cor: string; punho: string } | null {
  const o = p.outfit && !p.gk ? OUTFITS[p.outfit] : null;
  if (!o || o.sleeves !== "longa" || !o.top) return null;
  const kit = p.kit ?? DEFAULT_KIT, cor = (v: string) => (v === "kit" ? kit.primary : v === "kit2" ? kit.secondary : v);
  return { cor: cor(o.top), punho: cor(o.collar ?? o.top) };
}
/** desenha a pessoa (boneco HD) com o pé em (x, y). pose: bob (sobe 1px), flip (olha pra esquerda), scale, braços pra cima */
export type Pose = "kick" | "run" | "back" | "slide";
/** pose: kick (perna direita chutando), run (pernas alternando pelo frame), back (de costas, com número), slide (de joelhos deslizando). rot gira o boneco (goleiro voando) */
export function person(c: Ctx, p: Person, x: number, y: number, o: { flip?: boolean; bob?: number; scale?: number; shadow?: boolean; arms?: "up" | null; pose?: Pose; frame?: number; num?: number; rot?: number; kickT?: number; back?: boolean } = {}) {
  if (o.rot) {
    c.save(); c.translate(x, y - 6 * (o.scale ?? 1)); c.rotate(o.rot); c.translate(-x, -(y - 6 * (o.scale ?? 1)));
    personBody(c, p, x, y, { ...o, shadow: false });
    c.restore(); return;
  }
  personBody(c, p, x, y, o);
}
function personBody(c: Ctx, p: Person, x: number, y: number, o: { flip?: boolean; bob?: number; scale?: number; shadow?: boolean; arms?: "up" | null; pose?: Pose; frame?: number; num?: number; kickT?: number; back?: boolean }) {
  const S = o.scale ?? 1, s = S / 2;                       // cada pixel do boneco HD = meio pixel lógico
  const left = q(x - (HD_W * s) / 2), top = q(y - (HD_H - 1) * s - (o.bob ?? 0) + (o.pose === "slide" ? 7 * s : 0));
  if (o.shadow !== false) {
    c.save(); c.fillStyle = "#000";
    c.globalAlpha = 0.16; c.fillRect(q(x - 6 * S), q(y - 1), q(12 * S), HP * 2);
    c.globalAlpha = 0.2; c.fillRect(q(x - 4.5 * S), q(y - 1) + HP * 0.5, q(9 * S), HP);
    c.restore();
  }
  // boneco pronto: o corpo é desenhado uma vez numa imagem escondida e depois só colado.
  // left/top já caem na grade do meio pixel, então a imagem colada é idêntica ponto a ponto.
  // (correndo e chutando a perna muda todo quadro: esses seguem desenhados ponto a ponto)
  if (o.pose !== "run" && o.pose !== "kick" && plainGrid(c) && typeof document !== "undefined") {
    const key = `${spriteKey(p)}|${S}|${o.flip ? 1 : 0}|${o.arms === "up" ? 1 : 0}|${o.pose ?? ""}|${o.back ? 1 : 0}|${o.num ?? ""}`;
    let cv = bodyCache.get(key);
    if (!cv) {
      cv = document.createElement("canvas");
      cv.width = Math.ceil((HD_W * s + BODY_PAD * 2) * RES); cv.height = Math.ceil((HD_H * s + BODY_PAD * 2) * RES);
      const cc = cv.getContext("2d");
      if (!cc) return personCells(c, p, left, top, s, o);
      cc.imageSmoothingEnabled = false;
      cc.setTransform(RES, 0, 0, RES, BODY_PAD * RES, BODY_PAD * RES);
      personCells(cc, p, 0, 0, s, o);
      bodyCache.set(key, cv);
      if (bodyCache.size > 600) bodyCache.delete(bodyCache.keys().next().value!);
    } else { bodyCache.delete(key); bodyCache.set(key, cv); }
    c.drawImage(cv, left - BODY_PAD, top - BODY_PAD, cv.width / RES, cv.height / RES);
    return;
  }
  personCells(c, p, left, top, s, o);
}
const BODY_PAD = 12;
const bodyCache = new Map<string, HTMLCanvasElement>();
function personCells(c: Ctx, p: Person, left: number, top: number, s: number, o: { flip?: boolean; arms?: "up" | null; pose?: Pose; frame?: number; num?: number; kickT?: number; back?: boolean }) {
  const up = o.arms === "up";
  const sk = SKINS[p.app?.skin ?? 1] ?? SKINS[1];
  const X = (hx: number) => (o.flip ? HD_W - 1 - hx : hx);
  const cell = (hx: number, hy: number, col: string) => {
    const xx = X(hx);
    const x0 = q(left + xx * s), y0 = q(top + hy * s);
    c.fillStyle = col; c.fillRect(x0, y0, Math.max(HP, q(left + (xx + 1) * s) - x0), Math.max(HP, q(top + (hy + 1) * s) - y0));
  };
  const pose = o.pose;
  const cellF = (fx: number, fy: number, col: string) => {     // célula em posição quebrada (perna girada): um pouco maior p/ não abrir buraco
    const xx = o.flip ? HD_W - 1 - fx : fx;
    c.fillStyle = col; c.fillRect(left + xx * s - s * 0.2, top + fy * s - s * 0.2, Math.max(HP, s * 1.4), Math.max(HP, s * 1.4));
  };
  const pts = spriteOf(p);
  // de costas: o rosto vira cabelo (ou careca) e a camisa ganha número
  let backFill: ((x: number, y: number) => string | null) | null = null;
  if (pose === "back" || o.back) {
    const hairC = HAIR_COLORS[p.app?.hairColor ?? 0] ?? HAIR_COLORS[0];
    const bald = ["careca", "raspado"].includes(p.app?.hair ?? "curto");
    const rows = new Map<number, [number, number]>();
    for (const pt of pts) if (pt.y >= 3 && pt.y <= 20) { const r = rows.get(pt.y); rows.set(pt.y, r ? [Math.min(r[0], pt.x), Math.max(r[1], pt.x)] : [pt.x, pt.x]); }
    backFill = (hx, hy) => {
      const r = rows.get(hy); if (!r || hx <= r[0] || hx >= r[1]) return null;
      if (bald || hy >= 17) return shade(sk, hy >= 17 ? -0.12 : (hx - r[0]) / (r[1] - r[0]) < 0.3 ? 0.1 : -0.05);
      return shade(hairC, (hx + hy) % 5 === 0 ? 0.15 : (hx - r[0]) / (r[1] - r[0]) > 0.7 ? -0.18 : 0);
    };
  }
  const swing = pose === "run" ? Math.sin((o.frame ?? 0) * 1.6) : 0;
  const kickA = pose === "kick" ? -0.2 + (o.kickT ?? 1) * 1.45 : 0;
  for (const pt of pts) {
    if (up && (pt.x <= 8 || pt.x >= 23) && pt.y >= 25 && pt.y <= 37) continue;   // some com os braços de baixo
    let col = pt.c;
    if (backFill && pt.y >= 3 && pt.y <= 20) col = backFill(pt.x, pt.y) ?? col;
    if (pose === "run" && pt.y >= 38) {
      const dir = pt.x <= 15 ? 1 : -1, k = (pt.y - 37) / 10;
      cellF(pt.x + dir * swing * 3 * k, pt.y - (dir * swing > 0 ? 1.2 * k : 0), col); continue;
    }
    if (pose === "kick" && pt.y >= 37 && pt.x >= 16) {
      const dx = pt.x - 18, dy = pt.y - 37, ca = Math.cos(kickA), sa = Math.sin(kickA);
      cellF(18 + dx * ca + dy * sa, 37 - dx * sa + dy * ca, col); continue;
    }
    if (pose === "slide" && pt.y >= 38) {
      const k = pt.y - 38; cellF(pt.x - k * 1.1, 38 + k * 0.3, col); continue;
    }
    cell(pt.x, pt.y, col);
  }
  if ((pose === "back" || o.back) && o.num != null) {
    const n = String(o.num), nc = p.kit?.secondary ?? "#ffffff", w = n.length * 4 - 1;
    const G2: Record<string, string> = { "0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001111001111", "4": "101101111001001", "5": "111100111001111", "6": "111100111101111", "7": "111001001001001", "8": "111101111101111", "9": "111101111001111" };
    [...n].forEach((ch, i) => { const g = G2[ch]; for (let k = 0; k < 15; k++) if (g[k] === "1") cell(16 - Math.ceil(w / 2) + i * 4 + (k % 3), 27 + Math.floor(k / 3), nc); });
  }
  if (up) {
    const line = "#241626", manga = mangaDe(p);
    for (const [a, b] of [[4, 8], [23, 27]]) {
      for (let yy = 10; yy <= 26; yy++) for (let xx = a; xx <= b; xx++) {
        const edge = xx === a || xx === b || yy === 10;
        const pele = !manga || yy <= 13, tom = pele ? sk : manga.cor;
        cell(xx, yy, edge ? line : manga && yy === 14 ? manga.punho : pele && yy <= 13 ? shade(sk, 0.12) : xx === a + 1 ? shade(tom, 0.15) : xx === b - 1 ? shade(tom, -0.18) : tom);
      }
    }
    for (let yy = 25; yy <= 34; yy++) { cell(8, yy, line); cell(23, yy, line); }
  }
}

/** pessoinha pequena (torcida, plateia): 3x5, desenhada no meio pixel (cabelo, rosto, camisa com luz) */
const tinyCache = new Map<string, HTMLCanvasElement>();
export function tiny(c: Ctx, x: number, y: number, shirt: string, skin: string, hair = "#1a1424", up = false) {
  // todas as partes ficam a múltiplos de meio pixel de (x, y): o desenho pronto colado em q(x), q(y) é igual ponto a ponto
  if (plainGrid(c) && typeof document !== "undefined") {
    const key = `${shirt}|${skin}|${hair}|${up ? 1 : 0}`;
    let cv = tinyCache.get(key);
    if (!cv) {
      cv = document.createElement("canvas"); cv.width = 5 * RES; cv.height = 6 * RES;
      const g = cv.getContext("2d");
      if (g) { g.setTransform(RES, 0, 0, RES, RES, RES); tinyCells(g, 0, 0, shirt, skin, hair, up); tinyCache.set(key, cv); if (tinyCache.size > 800) tinyCache.delete(tinyCache.keys().next().value!); }
      else cv = undefined;
    }
    if (cv) { c.drawImage(cv, q(x) - 1, q(y) - 1, cv.width / RES, cv.height / RES); return; }
  }
  tinyCells(c, x, y, shirt, skin, hair, up);
}
function tinyCells(c: Ctx, x: number, y: number, shirt: string, skin: string, hair: string, up: boolean) {
  rect(c, x + 0.5, y, 2, 0.5, hair); rect(c, x + 0.5, y + 0.5, 2, 0.5, shade(hair, 0.15));
  rect(c, x + 0.5, y + 1, 2, 1, skin); hp(c, x + 2, y + 1.5, shade(skin, -0.2));
  rect(c, x, y + 2, 3, 2.5, shirt);
  rect(c, x, y + 2, 0.5, 2.5, shade(shirt, 0.22)); rect(c, x + 2.5, y + 2, 0.5, 2.5, shade(shirt, -0.28));
  rect(c, x + 0.5, y + 4, 2, 0.5, shade(shirt, -0.18));
  if (up) { rect(c, x - 0.5, y - 0.5, 0.5, 2.5, skin); rect(c, x + 3, y - 0.5, 0.5, 2.5, skin); }
}

export const SKIN_TONES = ["#ffdcb8", "#f3c48c", "#e0a96a", "#c68642", "#8d5524", "#5a3519"];
export const HAIRS = ["curto", "espetado", "raspado", "afro", "cacheado", "moicano", "longo", "topete", "careca",
  "degrade", "risca", "lado", "franja", "reto", "black_alto", "dreads", "trancas", "coque", "rabo", "mullet", "ondulado"];
export function randomApp(r: () => number): Appearance {
  return { skin: Math.floor(r() * 6), hair: HAIRS[Math.floor(r() * HAIRS.length)], hairColor: Math.floor(r() * 6), beard: r() < 0.3 ? "rala" : "nenhuma" };
}

// ------------------------------------------------------------ LUZ E CÉU
export type TimeOfDay = "madrugada" | "manha" | "dia" | "tarde" | "noite";
export function timeOfDay(d = new Date()): TimeOfDay {
  const h = Number(d.toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" })) % 24;
  if (h < 5) return "madrugada"; if (h < 9) return "manha"; if (h < 16) return "dia"; if (h < 19) return "tarde"; return "noite";
}
export const SKY: Record<TimeOfDay, string[]> = {
  madrugada: ["#05060f", "#0a0e22", "#121a3a"],
  manha: ["#7ec8f2", "#b5e0f5", "#ffd9a8"],
  dia: ["#3f9be0", "#69b6ec", "#a6d8f5"],
  tarde: ["#3b3b8f", "#c45a7a", "#ff9e5e"],
  noite: ["#070b1d", "#0d1533", "#1b2552"],
};
/** céu em degradê com pontilhado (cacheado: não pesa a animação) */
export function sky(c: Ctx, w: number, h: number, tod: TimeOfDay) {
  layer(c, `sky:${tod}:${w}x${h}`, 0, 0, w, h, (cc) => {
    const bands = SKY[tod];
    const N = 12; // tons
    const cols = Array.from({ length: N }, (_, k) => { const f = (k / (N - 1)) * (bands.length - 1), i = Math.min(bands.length - 2, Math.floor(f)); return mix(bands[i], bands[i + 1], f - i); });
    const B = [0, 0.5, 0.75, 0.25];
    for (let j = 0; j < h * RES; j++) {
      const f = (j / (h * RES - 1)) * (N - 1), k = Math.min(N - 2, Math.floor(f)), fr = f - k;
      cc.fillStyle = cols[k]; cc.fillRect(0, j * HP, w, HP);
      cc.fillStyle = cols[k + 1];
      for (let i = 0; i < w * RES; i++) if (B[(j % 2) * 2 + (i % 2)] < fr) cc.fillRect(i * HP, j * HP, HP, HP);
    }
    if (tod === "noite" || tod === "madrugada") { const r = rng(w * 7 + h); for (let k = 0; k < (w * h) / 260; k++) { cc.fillStyle = r() < 0.2 ? "#ffffff" : "#9fb0d8"; cc.fillRect(q(r() * w), q(r() * h * 0.75), HP, HP); } }
  });
  if (ehNatal()) neve(c, w, h);
}
/** brilho redondo em pixels (lâmpadas, neon) */
export function glow(c: Ctx, x: number, y: number, r: number, col: string, alpha = 0.35) {
  c.save();
  c.fillStyle = col;
  const step = Math.max(HP, q(r / 7));
  for (let i = r; i > 0; i -= step) {
    c.globalAlpha = (alpha * (r - i + step)) / r / 3.2;
    c.fillRect(q(x - i), q(y - i / 1.6), q(i * 2), q((i * 2) / 1.6));
  }
  c.restore();
}
/** escurece a cena inteira (noite) */
export function tint(c: Ctx, w: number, h: number, col: string, alpha: number) {
  c.save(); c.globalAlpha = alpha; c.fillStyle = col; c.fillRect(0, 0, w, h); c.restore();
}

/** caixa com contorno (móveis, prédios) */
export function box(c: Ctx, x: number, y: number, w: number, h: number, fill: string, line = "#1a1424", topLight = true) {
  rect(c, x, y, w, h, line);
  rect(c, x + HP, y + HP, w - 2 * HP, h - 2 * HP, fill);
  if (!fill.startsWith("#") || w < 2 || h < 2) return;
  // volume: parte de baixo um pouco mais escura, borda de luz em cima/esquerda e sombra embaixo/direita
  if (h >= 6) rect(c, x + HP, y + h * 0.62, w - 2 * HP, h * 0.38 - 2 * HP, shade(fill, -0.06));
  if (topLight) { rect(c, x + HP, y + HP, w - 2 * HP, HP, shade(fill, 0.32)); rect(c, x + HP, y + HP, HP, h - 2 * HP, shade(fill, 0.14)); }
  rect(c, x + HP, y + h - 2 * HP, w - 2 * HP, HP, shade(fill, -0.26));
  rect(c, x + w - 2 * HP, y + 2 * HP, HP, h - 4 * HP, shade(fill, -0.14));
}

/** bola */
export function ball(c: Ctx, x: number, y: number) {
  rect(c, x - 1, y - 0.5, 3, 2, "#1a1424"); rect(c, x - 0.5, y - 1, 2, 3, "#1a1424");
  rect(c, x - 0.5, y - 0.5, 2, 2, "#f4f4f4"); hp(c, x - 0.5, y - 0.5, "#ffffff");
  hp(c, x + 0.5, y, "#1a1424"); hp(c, x, y + 0.5, "#9aa3b2"); hp(c, x + 1, y + 1, "#c9ced6");
}

export const OUTLINE = "#1a1424";

// ------------------------------------------------------------ CAMADAS CACHEADAS E TEXTURAS
const layers = new Map<string, HTMLCanvasElement>();
/** desenha uma vez num canvas escondido e depois só copia (fundos parados: texturas, céu) */
export function layer(c: Ctx, key: string, x: number, y: number, w: number, h: number, paint: (cc: Ctx) => void) {
  let cv = layers.get(key);
  if (!cv) {
    cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.ceil(w * RES)); cv.height = Math.max(1, Math.ceil(h * RES));
    const cc = cv.getContext("2d")!;
    cc.imageSmoothingEnabled = false;
    cc.setTransform(RES, 0, 0, RES, -x * RES, -y * RES);
    paint(cc);
    layers.set(key, cv);
    if (layers.size > 400) layers.delete(layers.keys().next().value!);
  }
  c.drawImage(cv, q(x), q(y), cv.width / RES, cv.height / RES);
}

const artCache = new Map<string, HTMLCanvasElement>();
/** arte parada desenhada a partir de (0, 0) do quadro atual: pinta uma vez e cola.
 *  Só cola quando a grade é a normal (senão desenha como antes, para não mudar nada no visual). */
export function cachedArt(c: Ctx, key: string, w: number, h: number, paint: (cc: Ctx) => void) {
  if (!plainGrid(c) || typeof document === "undefined") { paint(c); return; }
  let cv = artCache.get(key);
  if (!cv) {
    cv = document.createElement("canvas"); cv.width = Math.ceil(w * RES); cv.height = Math.ceil(h * RES);
    const cc = cv.getContext("2d");
    if (!cc) { paint(c); return; }
    cc.imageSmoothingEnabled = false; cc.setTransform(RES, 0, 0, RES, 0, 0);
    paint(cc);
    artCache.set(key, cv);
    if (artCache.size > 200) artCache.delete(artCache.keys().next().value!);
  }
  c.drawImage(cv, 0, 0, cv.width / RES, cv.height / RES);
}

/** ruído fixo por posição (0..1) */
export function noise(x: number, y: number, s = 0) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ------------------------------------------------------------ NATAL (src/lib/natal.ts)
const FLOCOS = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, v: 7 + (i % 5) * 3, s: i % 5 ? HP : 1 }));
/** neve caindo na área da cena */
export function neve(c: Ctx, w: number, h: number) {
  const t = performance.now() / 1000;
  for (const f of FLOCOS) rect(c, (f.x * w + Math.sin(t + f.x * 20) * 4 + w) % w, (f.y * h + t * f.v) % h, f.s, f.s, "#ffffff");
}
export type TexKind = "grass" | "dirt" | "sand" | "concrete" | "plaster" | "wood" | "woodV" | "tile" | "brick" | "carpet" | "metal" | "marble" | "asphalt" | "water" | "stone";
/** preenche a área com textura em meio pixel. size: tamanho do piso/tábua/tijolo; alt: 2ª cor (rejunte, desenho) */
export function tex(c: Ctx, kind: TexKind, x: number, y: number, w: number, h: number, base: string, o: { size?: number; seed?: number; alt?: string; stripes?: number } = {}) {
  if ((kind === "grass" || kind === "sand") && ehNatal()) base = mix(base, "#eef5fc", kind === "sand" ? 0.85 : 0.5);
  layer(c, `tx:${kind}:${x},${y},${w},${h}:${base}:${o.size ?? ""}:${o.seed ?? ""}:${o.alt ?? ""}:${o.stripes ?? ""}`, x, y, w, h, (cc) => paintTex(cc, kind, x, y, w, h, base, o));
}
function paintTex(c: Ctx, kind: TexKind, x: number, y: number, w: number, h: number, base: string, o: { size?: number; seed?: number; alt?: string; stripes?: number }) {
  const sd = o.seed ?? 1;
  c.fillStyle = base; c.fillRect(x, y, w, h);
  const W2 = Math.ceil(w * RES), H2 = Math.ceil(h * RES);
  const dot = (i: number, j: number, col: string) => { c.fillStyle = col; c.fillRect(x + i * HP, y + j * HP, HP, HP); };
  const hi = shade(base, 0.12), hi2 = shade(base, 0.22), lo = shade(base, -0.1), lo2 = shade(base, -0.22);
  if (kind === "grass") {
    const st = o.stripes ?? 0;
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      const band = st ? Math.floor(i / (st * RES)) % 2 : 0;
      const b = band ? shade(base, 0.07) : base;
      const r = noise(i, j, sd);
      if (band) dot(i, j, b);
      if (r < 0.1) dot(i, j, shade(b, -0.12));
      else if (r > 0.93) { dot(i, j, shade(b, 0.16)); if (j > 0) dot(i, j - 1, shade(b, 0.1)); }   // folhinha
      else if (r > 0.88 && r < 0.9) dot(i, j, shade(b, -0.2));
    }
  } else if (kind === "dirt" || kind === "sand" || kind === "concrete" || kind === "plaster" || kind === "asphalt") {
    const p = kind === "plaster" ? [0.06, 0.97] : kind === "sand" ? [0.16, 0.9] : kind === "dirt" ? [0.14, 0.92] : kind === "asphalt" ? [0.2, 0.95] : [0.1, 0.95];
    const amt = kind === "plaster" ? 0.04 : kind === "asphalt" ? 0.12 : 0.09;
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      const r = noise(i, j, sd);
      if (r < p[0]) dot(i, j, shade(base, -amt));
      else if (r > p[1]) dot(i, j, shade(base, amt * 1.3));
    }
    if (kind === "dirt") for (let k = 0; k < (w * h) / 60; k++) { const a = noise(k, 1, sd) * W2, b = noise(k, 2, sd) * H2; dot(a | 0, b | 0, lo2); dot((a | 0) + 1, b | 0, hi); }
    if (kind === "concrete") for (let k = 0; k < (w * h) / 900; k++) { let a = noise(k, 3, sd) * W2, b = noise(k, 4, sd) * H2; for (let s = 0; s < 14; s++) { dot(a | 0, b | 0, lo2); a += noise(k, s, 9) < 0.5 ? 1 : 0; b += 1; } }
  } else if (kind === "wood" || kind === "woodV") {
    const sz = (o.size ?? 4) * RES;
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      const [u, v] = kind === "wood" ? [i, j] : [j, i];
      const pk = Math.floor(v / sz), pos = v % sz;
      const len = 28 * RES, off = Math.floor(noise(pk, 5, sd) * len);
      const joint = (u + off) % len === 0;
      const tone = (noise(pk, 7, sd) - 0.5) * 0.14 + (noise(Math.floor((u + off) / len), pk, sd) - 0.5) * 0.06;
      let col = shade(base, tone);
      if (pos === 0 || joint) col = shade(base, -0.34);
      else if (pos === 1) col = shade(base, tone + 0.1);
      else if (noise(Math.floor(u / 5), v, sd + 3) < 0.13) col = shade(base, tone - 0.09);   // veio da madeira
      dot(i, j, col);
    }
  } else if (kind === "tile" || kind === "stone") {
    const sz = (o.size ?? 8) * RES, grout = o.alt ?? shade(base, -0.18);
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      const ti = Math.floor(i / sz), tj = Math.floor(j / sz), a = i % sz, b = j % sz;
      const tone = (noise(ti, tj, sd) - 0.5) * (kind === "stone" ? 0.16 : 0.06);
      let col = shade(base, tone);
      if (a === 0 || b === 0) col = grout;
      else if (a === 1 || b === 1) col = shade(base, tone + 0.1);
      else if (a === sz - 1 || b === sz - 1) col = shade(base, tone - 0.07);
      else if (kind === "stone" && noise(i, j, sd) < 0.08) col = shade(base, tone - 0.08);
      dot(i, j, col);
    }
  } else if (kind === "brick") {
    const bh = 3 * RES, bw = 8 * RES, mortar = o.alt ?? mix(base, "#d6d0c4", 0.55);
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      const row = Math.floor(j / bh), off = row % 2 ? bw / 2 : 0;
      const a = (i + off) % bw, b = j % bh, bi = Math.floor((i + off) / bw);
      const tone = (noise(bi, row, sd) - 0.5) * 0.18;
      let col = shade(base, tone);
      if (a === 0 || b === 0) col = mortar;
      else if (b === 1) col = shade(base, tone + 0.12);
      else if (b === bh - 1) col = shade(base, tone - 0.1);
      else if (noise(i, j, sd) < 0.06) col = shade(base, tone - 0.12);
      dot(i, j, col);
    }
  } else if (kind === "carpet") {
    const alt = o.alt ?? shade(base, 0.12), sz = (o.size ?? 8) * RES;
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      const a = i % sz, b = j % sz, cx = Math.abs(a - sz / 2), cy = Math.abs(b - sz / 2);
      if (cx + cy === Math.floor(sz / 3)) dot(i, j, alt);
      else if (cx + cy < 2) dot(i, j, shade(alt, 0.1));
      else if (noise(i, j, sd) < 0.12) dot(i, j, lo);
    }
  } else if (kind === "metal") {
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      const r = noise(i, Math.floor(j / 6), sd);
      if (r < 0.2) dot(i, j, lo); else if (r > 0.85) dot(i, j, hi);
    }
  } else if (kind === "marble") {
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      const v = Math.sin((i + j * 0.6) * 0.09 + noise(i >> 3, j >> 3, sd) * 3) + (noise(i, j, sd) - 0.5) * 0.4;
      if (v > 0.97) dot(i, j, lo2); else if (v > 0.9) dot(i, j, lo); else if (noise(i, j, sd + 1) > 0.996) dot(i, j, hi2);
    }
  } else if (kind === "water") {
    for (let j = 0; j < H2; j++) for (let i = 0; i < W2; i++) {
      const v = Math.sin(i * 0.25 + Math.sin(j * 0.7) * 2 + noise(i >> 4, j >> 2, sd) * 4);
      if (v > 0.93) dot(i, j, hi2); else if (v < -0.9) dot(i, j, lo);
    }
  }
}

/** sombra macia no chão (embaixo de móveis e pessoas) */
export function floorShadow(c: Ctx, x: number, y: number, w: number, h = 2, alpha = 0.28) {
  c.save(); c.fillStyle = "#000";
  c.globalAlpha = alpha * 0.55; c.fillRect(q(x - 1), q(y), q(w + 2), q(h));
  c.globalAlpha = alpha; c.fillRect(q(x), q(y), q(w), q(h * 0.55));
  c.restore();
}
/** encontro parede/chão: rodapé + sombra (dá profundidade) */
export function baseboard(c: Ctx, y: number, w: number, col: string, x = 0) {
  rect(c, x, y - 2, w, 2, col); rect(c, x, y - 2, w, 0.5, shade(col, 0.25)); rect(c, x, y - 0.5, w, 0.5, shade(col, -0.35));
  c.save(); c.fillStyle = "#000"; c.globalAlpha = 0.22; c.fillRect(q(x), q(y), q(w), 1); c.globalAlpha = 0.1; c.fillRect(q(x), q(y + 1), q(w), 1.5); c.restore();
}
/** cone de luz de uma lâmpada (para baixo) */
export function lightCone(c: Ctx, x: number, y: number, top: number, bottom: number, h: number, col: string, alpha = 0.12) {
  c.save(); c.fillStyle = col;
  for (let k = 0; k < 4; k++) {
    c.globalAlpha = alpha * (0.45 + k * 0.2);
    const sh = 1 - k * 0.22;
    c.beginPath(); c.moveTo(x - (top / 2) * sh, y); c.lineTo(x + (top / 2) * sh, y); c.lineTo(x + (bottom / 2) * sh, y + h); c.lineTo(x - (bottom / 2) * sh, y + h); c.fill();
  }
  c.restore();
}
/** cantos mais escuros (clima de cena): degradê em faixas, só perto das bordas */
export function vignette(c: Ctx, w: number, h: number, strength = 0.35) {
  layer(c, `vig2:${w}x${h}:${strength}`, 0, 0, w, h, (cc) => {
    for (let j = 0; j < h * RES; j++) for (let i = 0; i < w * RES; i++) {
      const dx = (i / (w * RES) - 0.5) * 2, dy = (j / (h * RES) - 0.5) * 2;
      const d = Math.max(0, Math.hypot(dx * 0.8, dy * 0.9) - 0.82) / 0.45;
      if (d <= 0) continue;
      const a = Math.round(Math.min(1, d) * 4) / 4 * strength * 0.7;   // 4 faixas
      if (a <= 0) continue;
      cc.fillStyle = `rgba(5,3,10,${a.toFixed(3)})`; cc.fillRect(i * HP, j * HP, HP, HP);
    }
  });
}
/** árvore com copa em camadas e luz */
export function tree(c: Ctx, x: number, y: number, size = 1, sway = 0, dark = "#1f5e2b") {
  const S = size;
  floorShadow(c, x - 5 * S, y + 9 * S, 12 * S, 2, 0.25);
  rect(c, x - 0.5, y + 3 * S, 2, 7 * S, "#3d2614"); rect(c, x, y + 3 * S, 0.5, 7 * S, "#6b4423");
  const mid = shade(dark, 0.18), lt = shade(dark, 0.36), hl = shade(dark, 0.55);
  const blob = (cx: number, cy: number, r: number, col: string) => { for (let j = -r; j <= r; j += 0.5) { const ww = Math.sqrt(Math.max(0, r * r - j * j)); rect(c, cx - ww + sway, cy + j, ww * 2, 0.5, col); } };
  blob(x + 0.5, y, 6 * S, "#14301c"); blob(x + 0.5, y - 0.5, 5.5 * S, dark);
  blob(x - 1, y - 1.5 * S, 4 * S, mid); blob(x - 2, y - 2.5 * S, 2.5 * S, lt); blob(x - 2.5, y - 3 * S, 1 * S, hl);
  blob(x + 3 * S, y + 1.5 * S, 2.5 * S, shade(dark, -0.12));
  if (ehNatal()) {   // neve na copa e bolinhas coloridas
    blob(x - 1, y - 4 * S, 2.5 * S, "#f4f9fd"); blob(x + 2 * S, y - 2.5 * S, 1.5 * S, "#dfeaf5");
    [[-3, 1, "#ff4d5e"], [0, 2.5, "#ffd23f"], [3, 0.5, "#4cc9ff"], [-1, -0.5, "#47e584"], [2, 3.5, "#ff8ad1"]].forEach(([a, b, k]) => rect(c, x + Number(a) * S + sway, y + Number(b) * S, 1, 1, String(k)));
  }
}

// ------------------------------------------------------------ ESCUDO DO CLUBE (foto enviada) dentro das cenas
const crestCache = new Map<string, HTMLImageElement>();
/** carrega (uma vez) e devolve a imagem do escudo quando já estiver pronta */
export function crestImage(src: string | null | undefined): HTMLImageElement | null {
  if (!src || typeof Image === "undefined") return null;
  let img = crestCache.get(src);
  if (!img) { img = new Image(); img.decoding = "async"; img.referrerPolicy = "no-referrer"; img.src = src; crestCache.set(src, img); }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
/** desenha o escudo centralizado em (cx, cy) no tamanho size; devolve false se ainda não carregou (aí a cena usa o desenho padrão) */
export function drawCrest(c: Ctx, src: string | null | undefined, cx: number, cy: number, size: number, o: { pixel?: boolean; alpha?: number } = {}) {
  const img = crestImage(src);
  if (!img) return false;
  const k = Math.min(size / img.naturalWidth, size / img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  c.save();
  c.imageSmoothingEnabled = !o.pixel;
  if (o.alpha != null) c.globalAlpha = o.alpha;
  c.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  c.restore();
  return true;
}
