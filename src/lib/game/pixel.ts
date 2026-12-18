// Boneco em pixel art (16 x 24) montado em camadas: corpo, cabelo, barba, acessório e uniforme do clube.

export type Appearance = {
  skin?: number;
  hair?: string;
  hairColor?: number;
  beard?: string;
  accessory?: string;
  boots?: string;
};

export type KitDesign = {
  primary: string;
  secondary: string;
  accent?: string;
  pattern?: string;
  collar?: string;
  sleeves?: string;
  sleeveColor?: string;
  trim?: string;
  shorts?: string;
  socks?: string;
  number?: string;
  sponsor?: string;
  side?: boolean;
};

export const SKINS = ["#ffdcb8", "#f3c48c", "#e0a96a", "#c68642", "#8d5524", "#5a3519"];
export const HAIR_COLORS = ["#17151c", "#3b2314", "#6b4423", "#b5874d", "#ecc879", "#c1442e", "#d8d8de", "#f4ecc8", "#f06aa8", "#3f7fe0", "#3fae6a"];
export const HAIR_STYLES = [
  { id: "baguncado", label: "Bagunçado" }, { id: "curto", label: "Curto" }, { id: "espetado", label: "Espetado" }, { id: "raspado", label: "Raspado" },
  { id: "afro", label: "Black" }, { id: "cacheado", label: "Cacheado" }, { id: "moicano", label: "Moicano" },
  { id: "longo", label: "Longo" }, { id: "repartido", label: "Dividido no meio" }, { id: "topete", label: "Topete" }, { id: "careca", label: "Careca" },
  { id: "degrade", label: "Degradê" }, { id: "risca", label: "Risca na régua" }, { id: "lado", label: "De lado" },
  { id: "franja", label: "Franja" }, { id: "reto", label: "Reto (flat top)" }, { id: "black_alto", label: "Black alto" },
  { id: "dreads", label: "Dreads" }, { id: "trancas", label: "Trança nagô" }, { id: "coque", label: "Coque" },
  { id: "rabo", label: "Rabo de cavalo" }, { id: "mullet", label: "Mullet" }, { id: "ondulado", label: "Ondulado" },
];
export const BEARDS = [
  { id: "nenhuma", label: "Sem barba" }, { id: "rala", label: "Por fazer" }, { id: "bigode", label: "Bigode" },
  { id: "cavanhaque", label: "Cavanhaque" }, { id: "cheia", label: "Cheia" },
];
export const ACCESSORIES = [
  { id: "nenhum", label: "Nenhum" }, { id: "faixa", label: "Faixa" }, { id: "munhequeira", label: "Munhequeira" },
];
export const BOOT_COLORS = ["#111111", "#ffffff", "#ff3b30", "#ffcc00", "#00c2ff", "#39d353", "#ff6ad5", "#ff8a00"];

const W = 16;
// . vazio | O contorno | S pele | s sombra | E olho | M boca | P camisa | C gola | V manga | N calção | n sombra calção | K meião | B chuteira
const BASE = [
  "................",
  "................",
  "................",
  "....OOOOOOOO....",
  "...OSSSSSSSSO...",
  "..OSSSSSSSSSSO..",
  "..OSSSSSSSSSSO..",
  ".OSSSESSSSESSSO.",
  ".OSSSESSSSESSSO.",
  "..OSSSSSSSSSSO..",
  "..OSSSSMMSSSSO..",
  "...OSSSSSSSSO...",
  "....OOOSSOOO....",
  "..OVVPCCCCPVVO..",
  ".OVVPPPPPPPPVVO.",
  ".OVVPPPPPPPPVVO.",
  ".OSOPPPPPPPPOSO.",
  ".OSOPPPPPPPPOSO.",
  "...ONNNNNNNNO...",
  "...ONNNnnNNNO...",
  "....OSSOOSSO....",
  "....OKKOOKKO....",
  "....OKKOOKKO....",
  "...OBBBOOBBBO...",
];

// Cabelos: linhas a partir do topo; "." mantém o que está embaixo
const HAIR: Record<string, string[]> = {
  curto: [
    "................", "................", "....OOOOOOOO....", "...OHHHHHHHHO...", "..OHHHHHHHHHHO..",
    "..OHH......HHO..", "..OH........HO..",
  ],
  espetado: [
    "...O..O..O..O...", "..OHOOHOOHOOHO..", "..OHHHHHHHHHHO..", ".OHHHHHHHHHHHHO.", ".OHHHHHHHHHHHHO.",
    "..OHH.HH.H.HHO..", "..OH........HO..",
  ],
  raspado: [
    "................", "................", "................", "....OOOOOOOO....", "...OHHHHHHHHO...", "..OH........HO..",
  ],
  afro: [
    "...OOOOOOOOOO...", "..OHHHHHHHHHHO..", ".OHHHHHHHHHHHHO.", "OHHHHHHHHHHHHHHO", "OHHHHHHHHHHHHHHO",
    "OHHH........HHHO", ".OHH........HHO.", "..OH........HO..",
  ],
  cacheado: [
    "................", "...O.OO.OO.O....", "..OHOHHOHHOHO...", ".OHHHHHHHHHHHHO.", ".OHHHHHHHHHHHHO.",
    ".OHH.H....H.HHO.", "..OH........HO..",
  ],
  moicano: [
    "......OOOO......", ".....OHHHHO.....", "....OOHHHHOO....", "....OOHHHHOO....", "......HHHH......",
  ],
  longo: [
    "................", "................", "....OOOOOOOO....", "...OHHHHHHHHO...", "..OHHHHHHHHHHO..",
    "..OHH......HHO..", ".OHH........HHO.", ".OHH........HHO.", ".OHH........HHO.", "..OH........HO..",
    "..OH........HO..",
  ],
  topete: [
    "................", ".....OOOOO......", "....OHHHHHOO....", "...OHHHHHHHHO...", "..OHHHHHHHHHHO..",
    "..OH........HO..",
  ],
  careca: [],
  degrade: [
    "................", "................", "....OOOOOOOO....", "...OHHHHHHHHO...", "...OHHHHHHHHO...", "...HH......HH...",
  ],
  risca: [
    "................", "................", "....OOOOOOOO....", "...OHHHHHHHHO...", "...OHHHHHHsHO...", "...HH.....s.H...",
  ],
  lado: [
    "................", "...OOOOOOO......", "..OHHHHHHHOOO...", ".OHHHHHHHHHHHO..", ".OHHHHHHHHHHHHO.",
    "..OHHHHHH...HO..", "..OHH.......HO..",
  ],
  franja: [
    "................", "................", "....OOOOOOOO....", "...OHHHHHHHHO...", "..OHHHHHHHHHHO..",
    "..OHHHHHHHHHHO..", "..OHH.HH.HHHHO..", "..OH........HO..",
  ],
  reto: [
    "..OOOOOOOOOOOO..", "..OHHHHHHHHHHO..", "..OHHHHHHHHHHO..", "..OHHHHHHHHHHO..", "...OHHHHHHHHO...", "..OH........HO..",
  ],
  black_alto: [
    "...OOOOOOOOOO...", "..OHHHHHHHHHHO..", ".OHHHHHHHHHHHHO.", ".OHHHHHHHHHHHHO.", "..OOHHHHHHHHOO..", "..OH........HO..",
  ],
  dreads: [
    "................", "...OOOOOOOOOO...", "..OHHHHHHHHHHO..", ".OHHHHHHHHHHHHO.", ".OHHHHHHHHHHHHO.", "OHHOHH....HHOHHO",
    "OHHOH......HOHHO", "OHHO........OHHO", "OHHO........OHHO", "OHHO........OHHO", ".OHHO......OHHO.", ".OHHO......OHHO.", "..OO........OO..",
  ],
  trancas: [
    "................", "................", "....OOOOOOOO....", "...OHsHHsHHsHO..", "..OHsHHsHHsHHO..", "..OH........HO..",
    ".OH..........HO.", ".OH..........HO.", ".OH..........HO.", ".OH..........HO.", ".OO..........OO.",
  ],
  coque: [
    "......OOOO......", ".....OHHHHO.....", "....OOHHHHOO....", "...OHHHHHHHHO...", "..OHHHHHHHHHHO..", "..OH........HO..",
  ],
  rabo: [
    "................", "................", "....OOOOOOOO....", "...OHHHHHHHHOOO.", "..OHHHHHHHHHHHHO", "..OH........HHHO",
    "..OH.........HHO", ".............HHO", ".............HHO", ".............HHO", ".............HO.",
  ],
  mullet: [
    "................", "................", "....OOOOOOOO....", "...OHHHHHHHHO...", "..OHHHHHHHHHHO..", "..OHH.HH.HHHHO..",
    "..OH........HO..", "..O..........O..", ".OH..........HO.", ".OHH........HHO.", ".OHH........HHO.", ".OHHH......HHHO.",
  ],
  ondulado: [
    "................", "...OOOOOOOOOO...", "..OHHHHHHHHHHO..", ".OHHHHHHHHHHHHO.", ".OHHHHH.HHHHHHO.", ".OHHH......HHHO.",
    ".OHH........HHO.", "..OHH......HHO..", ".OHH........HHO.", "..OO........OO..",
  ],
};

const BEARD: Record<string, string[]> = {
  nenhuma: [],
  rala: ["", "", "", "", "", "", "", "", "", "", "...ss......ss...", "....ssssssss...."],
  bigode: ["", "", "", "", "", "", "", "", "", "......HHHH......"],
  cavanhaque: ["", "", "", "", "", "", "", "", "", "", "......H..H......", "......HHHH......"],
  cheia: ["", "", "", "", "", "", "", "", "", "..OH........HO..", "..OHHHH..HHHHO..", "...OHHHHHHHHO..."],
};

function darken(hex: string, amt = 0.22) {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - amt)));
  const g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - amt)));
  const b = Math.max(0, Math.round((n & 255) * (1 - amt)));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function shirtColor(kit: KitDesign, x: number, y: number): string {
  const p = kit.primary, s = kit.secondary, a = kit.accent ?? kit.secondary;
  const cx = x - 4, cy = y - 13; // 0..7 x 0..4
  switch (kit.pattern) {
    case "listras_v": return cx % 2 === 0 ? p : s;
    case "listras_h": return cy % 2 === 0 ? p : s;
    case "tricolor_v": return [p, s, a][cx % 3];
    case "tricolor_h": return [p, s, a][cy % 3];
    case "faixa_diagonal": { const d = cx - cy * 1.5; return d >= 0.5 && d < 2.5 ? s : p; }
    case "faixa_peito": return cy === 1 ? s : cy === 2 ? a : p;
    case "metade": return cx < 4 ? p : s;
    case "xadrez": return (cx + cy) % 2 === 0 ? p : s;
    case "gola_faixa": return cy === 0 ? s : p;
    default: return p;
  }
}

export type Pixel = { x: number; y: number; c: string };

/** Roupas fora de campo (festa, praia, cassino, terno, treino) */
export type Outfit = {
  top?: string; alt?: string; pattern?: "flores" | "listras" | "bolinhas"; collar?: string;
  sleeves?: "curta" | "longa" | "regata"; pants: string; long: boolean; shoes: string;
  tie?: string; bow?: string; hat?: string; shirtless?: boolean; sunga?: boolean; chain?: string;
};
export const OUTFITS: Record<string, Outfit> = {
  terno_cinza: { top: "#6b7280", collar: "#f4f4f4", sleeves: "longa", pants: "#4b5563", long: true, shoes: "#1a1424", tie: "#b91c1c" },
  terno_preto: { top: "#232634", collar: "#ffffff", sleeves: "longa", pants: "#232634", long: true, shoes: "#0b0b10", tie: "#0b0b10" },
  terno_azul: { top: "#1e3a8a", collar: "#ffffff", sleeves: "longa", pants: "#1e3a8a", long: true, shoes: "#3b2314", tie: "#f59e0b" },
  terno_branco: { top: "#f3f4f6", collar: "#e5e7eb", sleeves: "longa", pants: "#f3f4f6", long: true, shoes: "#d4a017", tie: "#d4a017" },
  camiseta: { top: "#e5e7eb", collar: "#e5e7eb", sleeves: "curta", pants: "#2b4c7e", long: true, shoes: "#ffffff" },
  florida: { top: "#f97316", alt: "#fde047", pattern: "flores", collar: "#f97316", sleeves: "curta", pants: "#d6c7a1", long: true, shoes: "#7c4a1e" },
  jaqueta: { top: "#1c1917", collar: "#e5e7eb", sleeves: "longa", pants: "#1e293b", long: true, shoes: "#0b0b10", chain: "#facc15" },
  grife: { top: "#7e22ce", alt: "#facc15", pattern: "listras", collar: "#facc15", sleeves: "longa", pants: "#111827", long: true, shoes: "#facc15", chain: "#facc15" },
  regata: { top: "#22c55e", collar: "#22c55e", sleeves: "regata", pants: "#0ea5e9", long: false, shoes: "#f59e0b" },
  sunga: { shirtless: true, sunga: true, pants: "#dc2626", long: false, shoes: "#facc15", hat: "#2563eb" },
  praia_grife: { top: "#fef3c7", alt: "#0ea5e9", pattern: "flores", collar: "#fef3c7", sleeves: "curta", pants: "#ffffff", long: false, shoes: "#92400e", hat: "#e8d3a0" },
  blazer: { top: "#374151", collar: "#e5e7eb", sleeves: "longa", pants: "#111827", long: true, shoes: "#0b0b10" },
  smoking: { top: "#0b0b10", collar: "#ffffff", sleeves: "longa", pants: "#0b0b10", long: true, shoes: "#0b0b10", bow: "#0b0b10" },
  smoking_ouro: { top: "#b8860b", collar: "#ffffff", sleeves: "longa", pants: "#0b0b10", long: true, shoes: "#0b0b10", bow: "#0b0b10", chain: "#fde047" },
  terno_vinho: { top: "#6b1530", collar: "#ffffff", sleeves: "longa", pants: "#6b1530", long: true, shoes: "#1a1424", tie: "#1a1424" },
  terno_bege: { top: "#c8a97e", collar: "#ffffff", sleeves: "longa", pants: "#c8a97e", long: true, shoes: "#6b4423", tie: "#3b2314" },
  terno_verde: { top: "#1f4d3a", collar: "#f4f4f4", sleeves: "longa", pants: "#1f4d3a", long: true, shoes: "#3b2314", tie: "#d4a017" },
  terno_risca: { top: "#1f2937", alt: "#6b7a90", pattern: "listras", collar: "#ffffff", sleeves: "longa", pants: "#1f2937", long: true, shoes: "#0b0b10", tie: "#b91c1c" },
  polo: { top: "#0f766e", collar: "#ffffff", sleeves: "curta", pants: "#e2d4b0", long: true, shoes: "#7c4a1e" },
  moletom: { top: "#9ca3af", alt: "#9ca3af", collar: "#4b5563", sleeves: "longa", pants: "#1f2937", long: true, shoes: "#f4f4f4" },
  jaqueta_jeans: { top: "#3f6ea5", collar: "#f4f4f4", sleeves: "longa", pants: "#111827", long: true, shoes: "#c2703d" },
  jaqueta_college: { top: "#9f1239", collar: "#fef3c7", sleeves: "longa", pants: "#1e293b", long: true, shoes: "#ffffff", chain: "#e5e7eb" },
  streetwear: { top: "#111111", alt: "#a3e635", pattern: "bolinhas", collar: "#a3e635", sleeves: "curta", pants: "#4d5d3a", long: true, shoes: "#a3e635", hat: "#111111", chain: "#e5e7eb" },
  linho: { top: "#f1e7d0", collar: "#f1e7d0", sleeves: "longa", pants: "#8a9a86", long: true, shoes: "#92400e" },
  surfista: { top: "#0ea5e9", alt: "#ffffff", pattern: "listras", collar: "#0ea5e9", sleeves: "regata", pants: "#f97316", long: false, shoes: "#facc15" },
  regata_brasil: { top: "#facc15", collar: "#16a34a", sleeves: "regata", pants: "#1d4ed8", long: false, shoes: "#16a34a" },
  tropical: { top: "#be185d", alt: "#fde68a", pattern: "flores", collar: "#be185d", sleeves: "curta", pants: "#fef3c7", long: false, shoes: "#7c4a1e", hat: "#e8d3a0" },
  smoking_vinho: { top: "#7f1d3a", collar: "#ffffff", sleeves: "longa", pants: "#0b0b10", long: true, shoes: "#0b0b10", bow: "#0b0b10" },
  smoking_branco: { top: "#f8fafc", collar: "#e5e7eb", sleeves: "longa", pants: "#0b0b10", long: true, shoes: "#0b0b10", bow: "#0b0b10" },
  smoking_veludo: { top: "#1e2a78", collar: "#ffffff", sleeves: "longa", pants: "#0b0b10", long: true, shoes: "#0b0b10", bow: "#facc15", chain: "#facc15" },
  corta_vento: { top: "kit", alt: "kit2", pattern: "listras", collar: "kit2", sleeves: "longa", pants: "#1a1424", long: true, shoes: "#39d353" },
  regata_treino: { top: "kit", collar: "kit2", sleeves: "regata", pants: "kit2", long: false, shoes: "#ff3b30" },
  jaleco: { top: "#f4f4f4", collar: "#93c5fd", sleeves: "longa", pants: "#93c5fd", long: true, shoes: "#ffffff" },
  garcom: { top: "#ffffff", collar: "#ffffff", sleeves: "curta", pants: "#111111", long: true, shoes: "#0b0b10", bow: "#b91c1c" },
  agasalho: { top: "kit", collar: "kit2", sleeves: "longa", pants: "kit", long: true, shoes: "#ffffff" },
  agasalho_premium: { top: "kit", alt: "#facc15", pattern: "listras", collar: "#facc15", sleeves: "longa", pants: "kit", long: true, shoes: "#facc15" },
};
/** roupa padrão de cada ocasião (de graça) */
export const DEFAULT_OUTFIT: Record<string, string> = { social: "terno_cinza", festa: "camiseta", praia: "regata", cassino: "blazer", treino: "agasalho" };

function outfitColor(o: Outfit, kit: KitDesign, v: string | undefined, fb: string) {
  if (!v) return fb;
  if (v === "kit") return kit.primary;
  if (v === "kit2") return kit.secondary;
  return v;
}

export function buildSprite(app: Appearance, kit: KitDesign, opts?: { goalkeeper?: boolean; outfit?: string | null }): Pixel[] {
  const o = opts?.outfit ? OUTFITS[opts.outfit] : undefined;
  const grid: string[][] = BASE.map((r) => r.padEnd(W, ".").slice(0, W).split(""));
  const overlay = (rows: string[]) =>
    rows.forEach((row, y) => row.split("").forEach((ch, x) => { if (ch !== "." && row && y < grid.length && x < W) grid[y][x] = ch; }));
  overlay(HAIR[app.hair ?? "curto"] ?? HAIR.curto);
  overlay(BEARD[app.beard ?? "nenhuma"] ?? []);
  if (app.accessory === "faixa") overlay(["", "", "", "", "..OWWWWWWWWWWO.."]);
  if (app.accessory === "munhequeira") overlay(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ".OWO........OWO."]);
  if (opts?.goalkeeper && !o) overlay(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ".OGO........OGO.", ".OGO........OGO."]);
  if (o?.hat) overlay(["", "", "....OOOOOOOO....", "...OXXXXXXXXO...", "..OXXXXXXXXXXXO."]);
  if (o?.tie) overlay(["", "", "", "", "", "", "", "", "", "", "", "", "", ".......TT.......", ".......TT.......", ".......TT.......", "........T......."]);
  if (o?.bow) overlay(["", "", "", "", "", "", "", "", "", "", "", "", "", "......TTTT......"]);
  if (o?.chain) overlay(["", "", "", "", "", "", "", "", "", "", "", "", "", "", "......LLLL......", ".......LL......."]);

  const skin = SKINS[app.skin ?? 1] ?? SKINS[1];
  const hair = HAIR_COLORS[app.hairColor ?? 0] ?? HAIR_COLORS[0];
  const sleeve = kit.sleeveColor ?? kit.primary;
  const out: Pixel[] = [];
  if (o) {
    const top = o.shirtless ? skin : outfitColor(o, kit, o.top, "#e5e7eb");
    const alt = outfitColor(o, kit, o.alt, top);
    const pants = outfitColor(o, kit, o.pants, "#1e293b");
    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < W; x++) {
        const ch = grid[y][x];
        let c: string | null = null;
        switch (ch) {
          case "O": c = "#1a1424"; break;
          case "S": c = (y === 20 && o.long) ? pants : (y >= 16 && y <= 17 && (x === 2 || x === 13) && o.sleeves === "longa") ? top : skin; break;
          case "s": c = darken(skin, 0.18); break;
          case "E": c = "#1a1424"; break;
          case "M": c = darken(skin, 0.35); break;
          case "H": c = hair; break;
          case "P": {
            if (o.shirtless) { c = y >= 16 && (x === 7 || x === 8) && y < 17 ? darken(skin, 0.12) : skin; break; }
            const cx = x - 4, cy = y - 13;
            c = o.pattern === "listras" ? (cx % 3 === 0 ? alt : top)
              : o.pattern === "flores" ? ((cx * 3 + cy * 5) % 7 === 0 ? alt : top)
              : o.pattern === "bolinhas" ? ((cx + cy) % 3 === 0 ? alt : top) : top;
            if (o.tie || o.bow) { if (x === 6 || x === 9) c = darken(top, 0.25); }
            break;
          }
          case "C": c = o.shirtless ? skin : outfitColor(o, kit, o.collar, top); break;
          case "V": c = o.shirtless || o.sleeves === "regata" ? skin : top; break;
          case "N": c = o.sunga && y === 19 ? skin : pants; break;
          case "n": c = o.sunga ? skin : darken(pants, 0.18); break;
          case "K": c = o.long ? pants : skin; break;
          case "B": c = o.shoes; break;
          case "W": c = kit.trim ?? "#ffffff"; break;
          case "T": c = o.tie ?? o.bow ?? "#111"; break;
          case "X": c = o.hat ?? "#2563eb"; break;
          case "L": c = o.chain ?? "#facc15"; break;
        }
        if (c) out.push({ x, y, c });
      }
    }
    return out;
  }
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < W; x++) {
      const ch = grid[y][x];
      let c: string | null = null;
      switch (ch) {
        case "O": c = "#1a1424"; break;
        case "S": c = skin; break;
        case "s": c = darken(skin, 0.18); break;
        case "E": c = "#1a1424"; break;
        case "M": c = darken(skin, 0.35); break;
        case "H": c = hair; break;
        case "P": c = shirtColor(kit, x, y); break;
        case "C": c = kit.trim ?? kit.secondary; break;
        case "V": c = kit.sleeves === "longa" || y < 16 ? sleeve : skin; break;
        case "N": c = kit.shorts ?? kit.secondary; break;
        case "n": c = darken(kit.shorts ?? kit.secondary, 0.18); break;
        case "K": c = kit.socks ?? kit.primary; break;
        case "B": c = app.boots ?? "#111111"; break;
        case "W": c = kit.trim ?? "#ffffff"; break;
        case "G": c = "#f7f7f7"; break;
      }
      if (c) out.push({ x, y, c });
    }
  }
  // sombra lateral para dar volume na camisa
  return out;
}

export const SPRITE_W = W;
export const SPRITE_H = BASE.length;

export const DEFAULT_KIT: KitDesign = {
  primary: "#2fb75c", secondary: "#ffffff", accent: "#111111", pattern: "liso", collar: "redonda", sleeves: "curta",
  sleeveColor: "#2fb75c", trim: "#ffffff", shorts: "#ffffff", socks: "#2fb75c", number: "#ffffff",
};
