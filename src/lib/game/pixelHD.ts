// Boneco em pixel art HD (32 x 49): mesmas escolhas do criador (pele, cabelo, barba, uniforme, roupas),
// mas desenhado em formas com luz vindo de cima/esquerda: cada parte tem brilho, cor base e sombra,
// contorno colorido (não preto chapado) e rosto com olhos, sobrancelha, nariz e bochecha.
import { SKINS, HAIR_COLORS, OUTFITS, type Appearance, type KitDesign, type Pixel } from "./pixel";

export const HD_W = 32;
export const HD_H = 49;

// ------------------------------------------------------------ cores
function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function hex([r, g, b]: number[]) {
  return `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)}`;
}
export function mixHex(a: string, b: string, t: number) {
  const A = rgb(a), B = rgb(b);
  return hex(A.map((v, i) => v + (B[i] - v) * t));
}
// sombra puxa pro roxo e brilho pro amarelo (fica mais "pintado" que só escurecer)
const hi = (c: string, t = 0.3) => mixHex(c, "#fff6d8", t);
const lo = (c: string, t = 0.3) => mixHex(c, "#2b1b4a", t);
function lum(c: string) { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
const lo2 = (c: string) => mixHex(c, "#1c1030", 0.52);
const line = (c: string) => mixHex(c, "#120a1e", 0.8);

type Shade = "sphere" | "hair" | "cyl" | "flat" | "flatlo" | "boot";
type Cell = { r: string; c: string; fixed?: boolean };
const SHADE: Record<string, Shade> = {
  hairB: "hair", hairF: "hair", hat: "hair", head: "sphere", ear: "flatlo", neck: "flatlo",
  shirt: "cyl", sleeveL: "cyl", sleeveR: "cyl", armL: "cyl", armR: "cyl", handL: "cyl", handR: "cyl",
  shorts: "cyl", legL: "cyl", legR: "cyl", bootL: "boot", bootR: "boot", buzz: "flat",
};
const SIDE = new Set(["sleeveL", "sleeveR", "armL", "armR", "handL", "handR"]);

// ------------------------------------------------------------ formas
const HCX = 16, HCY = 14.5, HRX = 8.7, HRY = 8.6;
function inHead(x: number, y: number, grow = 0) {
  const px = x + 0.5, py = y + 0.5;
  const dy = (py - HCY) / (HRY + grow);
  const taper = dy > 0 ? 1 - 0.2 * dy : 1;
  const dx = (px - HCX) / ((HRX + grow) * taper);
  return dx * dx + dy * dy <= 1;
}
function inEll(x: number, y: number, cx: number, cy: number, rx: number, ry: number) {
  const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
  return dx * dx + dy * dy <= 1;
}
const span = (a: number, b: number) => (x: number) => x >= a && x <= b;

// cabelo da frente: topo da cabeça + costeletas, com franja ondulada
function capMask(x: number, y: number, grow = 1, fringe = 10, side = 14) {
  if (!inHead(x, y, grow)) return false;
  const wave = fringe + ((x * 7) % 4 === 0 ? 1 : 0) + (x >= 9 && x <= 13 ? 1 : 0);
  return y <= wave || ((x <= 8 || x >= 23) && y <= side);
}
type HairFn = { back?: (x: number, y: number) => boolean; front?: (x: number, y: number) => boolean; buzz?: (x: number, y: number) => boolean; curls?: boolean };
const HAIR_HD: Record<string, HairFn> = {
  curto: { front: (x, y) => capMask(x, y) },
  espetado: {
    front: (x, y) => {
      if (capMask(x, y)) return true;
      if (y < 1 || y > 7) return false;
      return [9, 12.5, 16, 19.5, 23].some((c, i) => Math.abs(x + 0.5 - c) <= (y - 1 - (i % 2)) * 0.55);
    },
  },
  raspado: { buzz: (x, y) => inHead(x, y) && (y <= 11 || ((x <= 8 || x >= 23) && y <= 14)) },
  afro: { back: (x, y) => inEll(x, y, 16, 11, 12.4, 10.2), front: (x, y) => inHead(x, y, 1) && (y <= 9 || ((x <= 8 || x >= 23) && y <= 15)), curls: true },
  cacheado: {
    front: (x, y) => {
      if (inEll(x, y, 16, 12, 10.4, 9.4) && (y <= 11 || ((x <= 8 || x >= 23) && y <= 15))) return !(y <= 3 && x % 3 === 1);
      return false;
    },
    curls: true,
  },
  moicano: {
    front: (x, y) => x >= 13 && x <= 18 && y >= 1 && (y <= 11 || false) && (inHead(x, y, 1) || y < 8) && !(y === 1 && (x === 13 || x === 18)),
    buzz: (x, y) => inHead(x, y) && y <= 12 && (x < 13 || x > 18),
  },
  longo: {
    back: (x, y) => (inEll(x, y, 16, 13, 10.2, 9.5) && y <= 14) || ((x >= 6 && x <= 9) || (x >= 22 && x <= 25)) && y >= 10 && y <= 27,
    front: (x, y) => capMask(x, y, 1, 9) && !(x >= 15 && x <= 16 && y >= 8),
  },
  topete: { front: (x, y) => capMask(x, y) || (inEll(x, y, 14.5, 6.5, 7.5, 4.2) && y <= 8) },
  careca: {},
  degrade: { front: (x, y) => inHead(x, y, 1) && y <= 8 && x >= 9 && x <= 22, buzz: (x, y) => inHead(x, y) && (y <= 9 || ((x <= 8 || x >= 23) && y <= 14)) },
  risca: {
    front: (x, y) => inHead(x, y, 1) && y <= 9 && x >= 9 && x <= 22 && !(x >= 19 && x <= 20 && y >= 5),
    buzz: (x, y) => inHead(x, y) && !(x >= 19 && x <= 20) && (y <= 10 || ((x <= 8 || x >= 23) && y <= 14)),
  },
  lado: { front: (x, y) => (inHead(x, y, 1) && (y <= 7 + Math.max(0, 19 - x) * 0.42 || ((x <= 8 || x >= 23) && y <= 14))) || (inEll(x, y, 13, 6.2, 8.2, 4) && y <= 8) },
  franja: { front: (x, y) => capMask(x, y, 1, 11, 16) && !(y === 12 && x % 4 === 2) },
  reto: {
    front: (x, y) => (x >= 8 && x <= 23 && y >= 1 && y <= 7 && !(y === 1 && (x === 8 || x === 23))) || (inHead(x, y, 1) && y <= 9),
    buzz: (x, y) => inHead(x, y) && (x <= 8 || x >= 23) && y <= 14,
  },
  black_alto: { front: (x, y) => (inEll(x, y, 16, 5.8, 9.6, 5.6) && y <= 9) || (inHead(x, y, 1) && y <= 9 && x >= 8 && x <= 23), buzz: (x, y) => inHead(x, y) && (x <= 8 || x >= 23) && y <= 14, curls: true },
  dreads: {
    back: (x, y) => (inEll(x, y, 16, 12, 10.8, 10) && y <= 13) || (((x >= 4 && x <= 9) || (x >= 22 && x <= 27)) && x % 3 !== 0 && y >= 9 && y <= 24 + ((x * 5) % 4)),
    front: (x, y) => capMask(x, y, 1.4, 8, 12) && !(y >= 8 && x % 3 === 0),
    curls: true,
  },
  trancas: {
    back: (x, y) => ((x >= 6 && x <= 7) || (x >= 24 && x <= 25)) && y >= 12 && y <= 25 && !((y % 3 === 0) && (x === 6 || x === 25)),
    front: (x, y) => inHead(x, y, 0.7) && y <= 10 && (x + Math.floor((y - 6) * (x < 16 ? -0.35 : 0.35))) % 3 !== 0,
    buzz: (x, y) => inHead(x, y) && y <= 10,
  },
  coque: { front: (x, y) => capMask(x, y, 0.8, 8, 12) || inEll(x, y, 16, 3.4, 3.8, 3.2), back: (x, y) => inEll(x, y, 16, 3.4, 3.8, 3.2) },
  rabo: { front: (x, y) => capMask(x, y, 0.8, 8, 12), back: (x, y) => inEll(x, y, 25.6, 9, 3, 3) || (x >= 25 && x <= 28 - (y > 20 ? 1 : 0) && y >= 9 && y <= 23) },
  mullet: {
    front: (x, y) => capMask(x, y, 1, 10, 12),
    back: (x, y) => ((x >= 6 && x <= 11) || (x >= 20 && x <= 25)) && y >= 15 && y <= 26 - (x % 3 === 0 ? 1 : 0) && !(x === 6 || x === 25 ? y < 19 : false),
  },
  ondulado: {
    back: (x, y) => inEll(x, y, 16, 14, 11, 10.4) && y >= 4 && y <= 22 && !(y >= 21 && x % 4 === 0),
    front: (x, y) => capMask(x, y, 1.6, 9, 17) && !(x >= 18 && x <= 19 && y >= 7),
    curls: true,
  },
};

function isJacket(id?: string | null) {
  return !!id && (id.startsWith("terno") || id.startsWith("smoking") || ["blazer", "jaqueta", "jaqueta_jeans", "jaqueta_college"].includes(id));
}

export function buildSpriteHD(app: Appearance, kit: KitDesign, opts?: { goalkeeper?: boolean; outfit?: string | null }): Pixel[] {
  const oid = opts?.outfit ?? null;
  const o = oid ? OUTFITS[oid] : undefined;
  const g: (Cell | null)[][] = Array.from({ length: HD_H }, () => Array(HD_W).fill(null));
  const put = (x: number, y: number, r: string, c: string, fixed = false) => {
    if (x >= 0 && x < HD_W && y >= 0 && y < HD_H) g[y][x] = { r, c, fixed };
  };
  const fill = (r: string, c: string | ((x: number, y: number) => string), mask: (x: number, y: number) => boolean) => {
    for (let y = 0; y < HD_H; y++) for (let x = 0; x < HD_W; x++) if (mask(x, y)) put(x, y, r, typeof c === "string" ? c : c(x, y));
  };

  const skin = SKINS[app.skin ?? 1] ?? SKINS[1];
  const hair = HAIR_COLORS[app.hairColor ?? 0] ?? HAIR_COLORS[0];
  const kc = (v: string | undefined, fb: string) => (!v ? fb : v === "kit" ? kit.primary : v === "kit2" ? kit.secondary : v);

  // ---------- cores de cada parte
  const trim = kit.trim ?? "#ffffff";
  let shirtC: (x: number, y: number) => string;
  let sleeveC: string, armC = skin, shortsC: string, legC = skin, sockC: string, bootC: string, collarC: string;
  let longSleeve = false, longPants = false, sunga = false;
  if (o) {
    const top = o.shirtless ? skin : kc(o.top, "#e5e7eb");
    const alt = kc(o.alt, top);
    shirtC = (x, y) => {
      const cx = x - 9, cy = y - 24;
      if (o.pattern === "listras") return cx % 4 < 1 ? alt : top;
      if (o.pattern === "flores") return (cx * 3 + cy * 5) % 9 === 0 || (cx * 3 + cy * 5) % 9 === 1 && cy % 2 === 0 ? alt : top;
      if (o.pattern === "bolinhas") return (cx % 3 === 1 && cy % 3 === 1) ? alt : top;
      return top;
    };
    sleeveC = o.shirtless || o.sleeves === "regata" ? skin : top;
    longSleeve = o.sleeves === "longa";
    if (longSleeve) armC = top;
    shortsC = kc(o.pants, "#1e293b");
    longPants = o.long;
    sunga = !!o.sunga;
    legC = longPants ? shortsC : skin;
    sockC = longPants ? shortsC : skin;
    bootC = o.shoes;
    collarC = o.shirtless ? skin : kc(o.collar, top);
  } else {
    const p = kit.primary, s = kit.secondary, a = kit.accent ?? kit.secondary;
    shirtC = (x, y) => {
      const cx = x - 9, cy = y - 24; // 0..13 x 0..10
      switch (kit.pattern) {
        case "listras_v": return Math.floor(cx / 2) % 2 === 0 ? p : s;
        case "listras_h": return Math.floor(cy / 2) % 2 === 0 ? p : s;
        case "tricolor_v": return [p, s, a][Math.min(2, Math.floor((cx / 14) * 3))];
        case "tricolor_h": return [p, s, a][Math.min(2, Math.floor((cy / 11) * 3))];
        case "faixa_diagonal": { const d = cx - cy * 1.1; return d >= 2 && d < 6 ? s : p; }
        case "faixa_peito": return cy >= 4 && cy <= 5 ? s : cy === 6 ? a : p;
        case "metade": return cx < 7 ? p : s;
        case "xadrez": return (Math.floor(cx / 2) + Math.floor(cy / 2)) % 2 === 0 ? p : s;
        case "gola_faixa": return cy <= 2 ? s : p;
        default: return p;
      }
    };
    sleeveC = kit.sleeveColor ?? p;
    longSleeve = kit.sleeves === "longa" || !!opts?.goalkeeper;
    if (longSleeve) armC = sleeveC;
    shortsC = kit.shorts ?? s;
    sockC = kit.socks ?? p;
    bootC = app.boots ?? "#111111";
    collarC = trim;
  }

  // ---------- corpo (de trás pra frente)
  const hs = HAIR_HD[app.hair ?? "curto"] ?? HAIR_HD.curto;
  if (hs.back && !o?.hat) fill("hairB", hair, hs.back);
  fill("neck", skin, (x, y) => y >= 21 && y <= 24 && span(13, 18)(x));
  // tronco
  fill("shirt", shirtC, (x, y) => (y === 24 && span(10, 21)(x)) || (y >= 25 && y <= 34 && span(9, 22)(x)));
  // mangas e braços
  const shoulder = (r: string, c: string, a: number, b: number, top: number) => fill(r, c, (x, y) => (y === 24 && span(top, top + 1)(x)) || (y >= 25 && y <= 29 && span(a, b)(x)));
  shoulder("sleeveL", sleeveC, 6, 8, 8);
  shoulder("sleeveR", sleeveC, 23, 25, 22);
  fill("armL", armC, (x, y) => y >= 30 && y <= 33 && span(6, 8)(x));
  fill("armR", armC, (x, y) => y >= 30 && y <= 33 && span(23, 25)(x));
  const glove = !o && opts?.goalkeeper;
  fill("handL", glove ? "#f4f4f4" : skin, (x, y) => (y >= 34 && y <= 35 && span(6, 8)(x)) || (!!glove && y === 36 && span(6, 8)(x)) || (!!glove && y >= 34 && y <= 35 && x === 5));
  fill("handR", glove ? "#f4f4f4" : skin, (x, y) => (y >= 34 && y <= 35 && span(23, 25)(x)) || (!!glove && y === 36 && span(23, 25)(x)) || (!!glove && y >= 34 && y <= 35 && x === 26));
  // calção / calça
  if (sunga) {
    fill("shorts", shortsC, (x, y) => (y >= 35 && y <= 36 && span(10, 21)(x)) || (y === 37 && (span(10, 13)(x) || span(18, 21)(x))));
    fill("legL", skin, (x, y) => (y === 37 && span(14, 15)(x)) || (y >= 38 && y <= 44 && span(11, 14)(x)));
    fill("legR", skin, (x, y) => (y === 37 && span(16, 17)(x)) || (y >= 38 && y <= 44 && span(17, 20)(x)));
  } else {
    fill("shorts", shortsC, (x, y) => (y >= 35 && y <= 37 && span(10, 21)(x)) || (y >= 38 && y <= 39 && (span(10, 14)(x) || span(17, 21)(x))));
    fill("legL", (x, y) => (y >= 42 && !longPants ? sockC : legC), (x, y) => y >= 40 && y <= 44 && span(11, 14)(x));
    fill("legR", (x, y) => (y >= 42 && !longPants ? sockC : legC), (x, y) => y >= 40 && y <= 44 && span(17, 20)(x));
  }
  // chuteira / sapato
  fill("bootL", bootC, (x, y) => (y === 45 && span(11, 14)(x)) || (y === 46 && span(10, 14)(x)) || (y === 47 && span(9, 14)(x)));
  fill("bootR", bootC, (x, y) => (y === 45 && span(17, 20)(x)) || (y === 46 && span(17, 21)(x)) || (y === 47 && span(17, 22)(x)));

  // ---------- detalhes da roupa / uniforme
  if (o) {
    if (o.shirtless) {
      for (const x of [11, 12, 13, 18, 19, 20]) put(x, 28, "shirt", lo(skin), true); // peitoral
      for (const y of [30, 32]) for (const x of [14, 17]) put(x, y, "shirt", lo(skin), true); // tanquinho
    } else if (isJacket(oid)) {
      const shirtIn = o.collar ?? "#ffffff";
      const vee: [number, number, number][] = [[24, 13, 18], [25, 14, 17], [26, 14, 17], [27, 15, 16], [28, 15, 16], [29, 15, 16]];
      for (const [y, a, b] of vee) for (let x = a; x <= b; x++) put(x, y, "shirt", shirtIn, true);
      for (const [y, a, b] of vee) { put(a - 1, y, "shirt", lo2(kc(o.top, "#333")), true); put(b + 1, y, "shirt", lo2(kc(o.top, "#333")), true); } // lapela
      for (const y of [31, 33]) put(16, y, "shirt", lo2(kc(o.top, "#333")), true); // botões
    } else {
      for (let x = 13; x <= 18; x++) put(x, 24, "shirt", lo(collarC), true); // gola redonda
    }
    if (o.tie) {
      put(15, 25, "shirt", lo(o.tie), true); put(16, 25, "shirt", lo(o.tie), true);
      for (let y = 26; y <= 31; y++) { put(15, y, "shirt", hi(o.tie), true); put(16, y, "shirt", o.tie, true); }
      put(15, 32, "shirt", o.tie, true); put(16, 32, "shirt", lo(o.tie), true);
    }
    if (o.bow) { for (const x of [13, 14, 17, 18]) put(x, 25, "shirt", o.bow, true); put(15, 25, "shirt", lo(o.bow), true); put(16, 25, "shirt", lo(o.bow), true); for (const x of [13, 18]) put(x, 26, "shirt", lo(o.bow), true); }
    if (o.chain) {
      for (const [x, y] of [[12, 25], [19, 25], [13, 26], [18, 26], [14, 27], [17, 27]] as const) put(x, y, "shirt", o.chain, true);
      put(15, 28, "shirt", hi(o.chain), true); put(16, 28, "shirt", o.chain, true); put(15, 29, "shirt", o.chain, true); put(16, 29, "shirt", lo(o.chain), true);
    }
    if (o.sleeves === "regata" && !o.shirtless) { put(10, 24, "shirt", kc(o.top, "#fff"), true); put(21, 24, "shirt", kc(o.top, "#fff"), true); }
  } else {
    // gola
    if (kit.collar === "v") { for (const [x, y] of [[12, 24], [19, 24], [13, 25], [18, 25], [14, 26], [17, 26], [15, 27], [16, 27]] as const) put(x, y, "shirt", trim, true); for (const [x, y] of [[13, 24], [14, 24], [15, 24], [16, 24], [17, 24], [18, 24], [14, 25], [15, 25], [16, 25], [17, 25], [15, 26], [16, 26]] as const) put(x, y, "neck", lo(skin), true); }
    else if (kit.collar === "polo") { for (const [x, y] of [[11, 24], [12, 24], [13, 24], [18, 24], [19, 24], [20, 24], [12, 25], [13, 25], [14, 25], [17, 25], [18, 25], [19, 25]] as const) put(x, y, "shirt", trim, true); for (const y of [25, 26, 27]) put(15, y, "shirt", lo2(kit.primary), true); put(14, 24, "neck", lo(skin), true); put(15, 24, "neck", lo(skin), true); put(16, 24, "neck", lo(skin), true); put(17, 24, "neck", lo(skin), true); }
    else { for (let x = 13; x <= 18; x++) put(x, 24, "shirt", trim, true); for (const x of [12, 19]) put(x, 25, "shirt", lo(trim), true); }
    // escudo no peito
    const crest = kit.accent && kit.accent !== kit.primary ? kit.accent : kit.secondary;
    put(18, 27, "shirt", hi(crest), true); put(19, 27, "shirt", crest, true); put(18, 28, "shirt", crest, true); put(19, 28, "shirt", lo(crest), true);
    // barra da manga
    if (!longSleeve) for (const x of [6, 7, 8, 23, 24, 25]) put(x, 29, x < 16 ? "sleeveL" : "sleeveR", trim);
    // faixa lateral do calção e do meião
    if (kit.side) for (let y = 35; y <= 39; y++) { put(10, y, "shorts", trim); put(21, y, "shorts", trim); }
    for (const x of [11, 12, 13, 14, 17, 18, 19, 20]) put(x, 42, x < 16 ? "legL" : "legR", trim);
  }
  if (app.accessory === "munhequeira") for (const y of [32, 33]) for (const x of [6, 7, 8, 23, 24, 25]) put(x, y, x < 16 ? "armL" : "armR", trim);

  // ---------- cabeça
  fill("head", skin, (x, y) => inHead(x, y));
  for (const y of [14, 15, 16]) { put(6, y, "ear", skin); put(25, y, "ear", skin); }
  put(7, 15, "head", lo(skin), true); put(24, 15, "head", lo(skin), true);
  if (hs.buzz && !o?.hat) fill("buzz", (x, y) => ((x * 3 + y * 7) % 5 === 0 ? mixHex(hair, skin, 0.55) : mixHex(hair, skin, 0.3)), hs.buzz);
  // rosto
  const brow = lo2(hair);
  const eye = "#1a1424";
  for (const [x0] of [[11], [19]]) {
    put(x0, 15, "head", "#ffffff", true); put(x0 + 1, 15, "head", eye, true);
    put(x0, 16, "head", eye, true); put(x0 + 1, 16, "head", eye, true);
  }
  for (const x of [10, 11, 12]) put(x, 13, "head", brow, true);
  for (const x of [19, 20, 21]) put(x, 13, "head", brow, true);
  put(16, 18, "head", lo(skin), true);
  put(15, 18, "head", mixHex(skin, "#fff6d8", 0.15), true);
  put(10, 18, "head", mixHex(skin, "#ff6f6f", 0.22), true); put(21, 18, "head", mixHex(skin, "#ff6f6f", 0.22), true);
  const mouth = mixHex(skin, "#5a1f25", 0.55);
  for (const x of [14, 15, 16, 17]) put(x, 20, "head", mouth, true);
  put(13, 19, "head", lo(skin), true); put(18, 19, "head", lo(skin), true);

  // barba
  const beard = app.beard ?? "nenhuma";
  const face = (x: number, y: number) => inHead(x, y) && g[y][x]?.r === "head";
  const notMouth = (x: number, y: number) => !(y === 20 && x >= 14 && x <= 17);
  if (beard === "rala") fill("buzz", mixHex(skin, hair, 0.3), (x, y) => face(x, y) && y >= 19 && (x * 2 + y) % 3 !== 0 && notMouth(x, y));
  if (beard === "bigode") { for (let x = 13; x <= 18; x++) put(x, 19, "hairF", hair); put(13, 20, "hairF", hair); put(18, 20, "hairF", hair); }
  if (beard === "cavanhaque") { for (let x = 14; x <= 17; x++) { put(x, 19, "hairF", hair); put(x, 21, "hairF", hair); put(x, 22, "hairF", hair); } }
  if (beard === "cheia") fill("hairF", hair, (x, y) => face(x, y) && ((y >= 17 && (x <= 10 || x >= 21)) || y >= 19) && notMouth(x, y));

  // cabelo da frente / chapéu / faixa
  if (o?.hat) {
    fill("hat", o.hat, (x, y) => (inEll(x, y, 16, 9, 8.6, 5.6) && y <= 10) || (y === 10 && span(5, 26)(x)));
    for (let x = 5; x <= 26; x++) put(x, 11, "hat", lo2(o.hat), true);
  } else if (hs.front) fill("hairF", hair, hs.front);
  if (app.accessory === "faixa") for (let x = 0; x < HD_W; x++) for (const y of [9, 10]) if (inHead(x, y, 1)) put(x, y, "hat", trim);
  if ((app.hair ?? "curto") === "careca" && !o?.hat) { put(12, 8, "head", "#ffffff", true); put(13, 8, "head", hi(skin), true); put(12, 9, "head", hi(skin), true); }

  // ---------- luz e sombra por parte
  const ext = new Map<string, Map<number, [number, number]>>();
  for (let y = 0; y < HD_H; y++) for (let x = 0; x < HD_W; x++) {
    const c = g[y][x]; if (!c) continue;
    let m = ext.get(c.r); if (!m) ext.set(c.r, (m = new Map()));
    const e = m.get(y); if (!e) m.set(y, [x, x]); else { e[0] = Math.min(e[0], x); e[1] = Math.max(e[1], x); }
  }
  const out: Pixel[] = [];
  for (let y = 0; y < HD_H; y++) for (let x = 0; x < HD_W; x++) {
    const cell = g[y][x];
    if (!cell) continue;
    let col = cell.c;
    if (!cell.fixed) {
      const kind = SHADE[cell.r] ?? "flat";
      const [a, b] = ext.get(cell.r)!.get(y)!;
      const t = (x - a + 0.5) / (b - a + 1);
      if (kind === "sphere") {
        const d = Math.hypot((x + 0.5 - 12.4) / 8.7, (y + 0.5 - 10) / 8.6);
        col = d < 0.32 ? hi(col, 0.16) : d > 1.12 || y >= 22 ? lo(col, 0.24) : col;
      } else if (kind === "hair") {
        // cabelo escuro ganha brilho azulado e fraco (senão vira cinza)
        const dark = lum(cell.c) < 0.22;
        const shine = (c: string) => (dark ? mixHex(c, "#6b7bb0", 0.28) : hi(c, 0.24));
        const d = Math.hypot((x + 0.5 - 12) / 10, (y + 0.5 - 5) / 9);
        const band = d > 0.3 && d < 0.52 && cell.r !== "hat"; // reflexo em arco
        col = band ? shine(col) : d > 1.05 ? lo(col, dark ? 0.15 : 0.3) : col;
        if (hs.curls && cell.r !== "hat") {
          if ((x * 3 + y * 5) % 7 === 0) col = lo(cell.c, dark ? 0.2 : 0.3);
          else if ((x * 5 + y * 3) % 11 === 0) col = shine(cell.c);
        } else if (cell.r === "hairF" && y >= 7 && x % 3 === 0 && !band) col = lo(cell.c, dark ? 0.15 : 0.25); // fios da franja
      } else if (kind === "cyl") {
        col = b - a < 3 ? (x === a ? hi(col) : x === b ? lo(col) : col) : t < 0.2 ? hi(col) : t > 0.74 ? lo(col) : col;
        if (cell.r === "shirt" && y >= 33) col = lo(cell.c);
        if (cell.r === "shorts" && y >= 39) col = lo(cell.c);
        if (SIDE.has(cell.r)) {
          const inner = cell.r.endsWith("L") ? x + 1 : x - 1;
          if (g[y][inner]?.r === "shirt") col = lo2(cell.c);
        }
      } else if (kind === "flatlo") {
        col = cell.r === "neck" && y === 23 ? lo2(col) : lo(col);
      } else if (kind === "boot") {
        col = y === 47 ? lo2(col) : x === a && y <= 46 ? hi(col) : col;
        if (y === 46 && (x === a + 2)) col = hi(cell.c);
      }
    }
    out.push({ x, y, c: col });
  }
  // contorno colorido: pixel vazio colado num preenchido vira a borda daquele pedaço
  for (let y = 0; y < HD_H; y++) for (let x = 0; x < HD_W; x++) {
    if (g[y][x]) continue;
    const n = [g[y - 1]?.[x], g[y + 1]?.[x], g[y][x - 1], g[y][x + 1]].find(Boolean);
    if (n) out.push({ x, y, c: line(n.c) });
  }
  return out;
}
