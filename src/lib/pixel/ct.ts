// Cenas do CT em pixel art (320 x 180). Cada área tem 5 níveis: do barraco (1) ao moderno (5).
import {
  type Ctx, type DrawFn, type TimeOfDay, rect, px, hp, dith, shade, mix, rng, text, textOutline, person, glow, tint, box, ball, sky, OUTLINE,
  tex, floorShadow, baseboard, lightCone, vignette, tree, drawCrest } from "./gfx";
import type { Appearance, KitDesign } from "@/lib/game/pixel";

export const W = 320, H = 180;
export type Levels = { academia: number; ala_medica: number; vestiario: number; diretoria: number; imprensa: number };
export const AREA_NAMES: Record<keyof Levels, string> = { academia: "Academia", ala_medica: "Ala médica", vestiario: "Vestiário", diretoria: "Diretoria", imprensa: "Imprensa" };

/** caixa em px da cena → % para os botões por cima */
export const pct = (x: number, y: number, w: number, h: number): [number, number, number, number] => [(x / W) * 100, (y / H) * 100, (w / W) * 100, (h / H) * 100];
export const at = (x: number, y: number) => ({ x: (x / W) * 100, y: (y / H) * 100 });

const NIGHT = (t: TimeOfDay) => t === "noite" || t === "madrugada";
function lightTint(c: Ctx, tod: TimeOfDay) {
  if (tod === "noite") tint(c, W, H, "#0b1640", 0.45);
  else if (tod === "madrugada") tint(c, W, H, "#050818", 0.6);
  else if (tod === "tarde") tint(c, W, H, "#ff7a3d", 0.12);
  else if (tod === "manha") tint(c, W, H, "#ffd59e", 0.08);
}

// ============================================================ MAPA DO CT
export const CT_LAYOUT = {
  campo: { x: 92, y: 8, w: 136, h: 64 },
  academia: { x: 10, y: 60, w: 82, h: 50 },
  vestiario: { x: 232, y: 62, w: 78, h: 46 },
  diretoria: { x: 124, y: 104, w: 74, h: 54 },
  ala_medica: { x: 14, y: 124, w: 76, h: 44 },
  imprensa: { x: 230, y: 122, w: 74, h: 46 },
};

function building(c: Ctx, b: { x: number; y: number; w: number; h: number }, lvl: number, name: string, colors: { p: string; s: string }, night: boolean, t: number, seed: number) {
  const { x, y, w, h } = b;
  const r = rng(seed);
  const roofH = Math.round(h * 0.28);
  const wallY = y + roofH, wallH = h - roofH;
  // sombra no chão (luz vem da esquerda)
  floorShadow(c, x + 3, y + h - 1, w, 4, 0.3);
  c.save(); c.globalAlpha = 0.18; rect(c, x + w, y + roofH, 3, h - roofH, "#000"); c.restore();
  if (lvl <= 1) {
    // barraco de madeira + telhado de zinco enferrujado
    rect(c, x, wallY, w, wallH, OUTLINE);
    tex(c, "woodV", x + 0.5, wallY + 0.5, w - 1, wallH - 1, "#7f5230", { size: 4, seed: seed });
    rect(c, x - 2, y + 2, w + 4, roofH, OUTLINE);
    for (let i = 0; i < w + 2; i += 3) rect(c, x - 1 + i, y + 3, 2, roofH - 2, i % 6 ? "#8d939b" : "#a3a9b0");
    for (let i = 0; i < 9; i++) px(c, x + Math.floor(r() * w), y + 3 + Math.floor(r() * (roofH - 3)), "#a8572a");
    // janela quebrada e placa torta
    box(c, x + 6, wallY + 5, 10, 8, night ? "#3d3220" : "#2a3446");
    px(c, x + 9, wallY + 7, "#cfd8e3"); px(c, x + 10, wallY + 8, "#cfd8e3"); px(c, x + 12, wallY + 7, "#cfd8e3");
    box(c, x + w - 14, wallY + wallH - 13, 9, 13, "#5a3a22");
    rect(c, x + 3, y - 4, Math.min(w - 6, name.length * 4 + 4), 7, "#c9b48a"); text(c, name, x + 5, y - 3, "#3b2a18");
    // pneu e mato
    rect(c, x + w + 1, y + h - 5, 5, 4, "#222"); px(c, x + w + 3, y + h - 4, "#555");
    for (let i = 0; i < 5; i++) px(c, x + Math.floor(r() * w), y + h, "#3f7a2a");
    if (night) glow(c, x + 11, wallY + 9, 6, "#ffcf6b", 0.3);
    return;
  }
  const wall = lvl === 2 ? "#a0522d" : lvl === 3 ? "#e8e2d4" : lvl === 4 ? "#f2f2f2" : "#dfe7ef";
  const roof = lvl === 2 ? "#b5452a" : lvl === 3 ? "#5b6170" : lvl === 4 ? colors.p : "#2b3445";
  rect(c, x, wallY, w, wallH, OUTLINE);
  if (lvl === 2) {
    tex(c, "brick", x + 0.5, wallY + 0.5, w - 1, wallH - 1, wall, { seed });
  } else {
    if (lvl === 5) tex(c, "tile", x + 0.5, wallY + 0.5, w - 1, wallH - 1, wall, { size: 10, seed, alt: shade(wall, -0.25) });   // painéis
    else tex(c, "plaster", x + 0.5, wallY + 0.5, w - 1, wallH - 1, wall, { seed });
    rect(c, x + 0.5, wallY + wallH - 4, w - 1, 3.5, shade(wall, -0.15)); rect(c, x + 0.5, wallY + wallH - 4, w - 1, 0.5, shade(wall, 0.1));
    if (lvl >= 4) rect(c, x + 0.5, wallY + 0.5, w - 1, 2, colors.p);
    if (lvl >= 4) rect(c, x + 0.5, wallY + 2.5, w - 1, 1, colors.s);
  }
  // sombra do beiral na parede
  c.save(); c.globalAlpha = 0.22; rect(c, x + 0.5, wallY + 0.5, w - 1, 1.5, "#000"); c.restore();
  // telhado
  if (lvl === 2) {
    rect(c, x - 2, y + 1, w + 4, roofH + 1, OUTLINE);
    for (let j = 0; j < roofH - 1; j += 2) rect(c, x - 1, y + 2 + j, w + 2, 1, j % 4 ? "#9c3a22" : roof);
  } else {
    rect(c, x - 1, y + roofH - 4, w + 2, 5, OUTLINE); rect(c, x, y + roofH - 3, w, 3, roof);
    if (lvl === 3) { box(c, x + w - 14, y + roofH - 9, 9, 6, "#c5cad3"); px(c, x + w - 10, y + roofH - 7, "#7b8390"); }
    if (lvl === 5) for (let i = 0; i < w - 10; i += 8) { rect(c, x + 4 + i, y + roofH - 9, 6, 5, "#1e3a5f"); rect(c, x + 5 + i, y + roofH - 8, 4, 1, "#3b6ea8"); }
  }
  // janelas
  const nwin = Math.max(2, Math.floor((w - 16) / (lvl >= 4 ? 12 : 14)));
  const gw = lvl >= 4 ? 9 : 7, gh = lvl === 5 ? wallH - 14 : lvl === 4 ? 10 : 7;
  for (let i = 0; i < nwin; i++) {
    const wx = x + 6 + i * ((w - 12 - gw) / Math.max(1, nwin - 1));
    const wy = wallY + (lvl >= 4 ? 6 : 5);
    const lit = night && (lvl >= 3 || i % 2 === 0);
    const glass = lit ? "#ffe39a" : lvl === 5 ? "#5fa8d8" : "#7fb3d5";
    box(c, wx, wy, gw, gh, glass);
    if (!lit) for (let k = 0; k < Math.min(gw, gh) - 2; k++) hp(c, wx + 1.5 + k * 0.5, wy + gh - 2 - k * 0.5, shade(glass, 0.35));   // reflexo
    rect(c, wx + gw / 2 - 0.25, wy + 0.5, 0.5, gh - 1, shade(glass, -0.4));   // caixilho
    rect(c, wx - 0.5, wy + gh, gw + 1, 1, shade(wall, 0.25)); rect(c, wx - 0.5, wy + gh + 1, gw + 1, 0.5, shade(wall, -0.3));   // peitoril
    if (lvl === 5 && !lit) { const sh = Math.floor((t * 6 + i * 3) % (gh + 6)) - 3; if (sh > 0 && sh < gh - 1) rect(c, wx + 1, wy + sh, gw - 2, 1, "#e8f6ff"); }
    if (lit) glow(c, wx + gw / 2, wy + gh / 2, 7, "#ffd27a", 0.25);
  }
  // porta
  const dw = lvl >= 4 ? 12 : 9;
  box(c, x + w / 2 - dw / 2, y + h - 12, dw, 12, lvl >= 4 ? "#3a5f86" : "#6b4423");
  if (lvl >= 4) { rect(c, x + w / 2 - 0.25, y + h - 11.5, 0.5, 11, "#1e3a5f"); hp(c, x + w / 2 - 1.5, y + h - 6, "#e5e7eb"); hp(c, x + w / 2 + 1, y + h - 6, "#e5e7eb"); }
  else { hp(c, x + w / 2 + dw / 2 - 2, y + h - 6, "#facc15"); for (let k = 2; k < 11; k += 3) rect(c, x + w / 2 - dw / 2 + 0.5, y + h - 12 + k, dw - 1, 0.5, "#5a381b"); }
  rect(c, x + w / 2 - dw / 2 - 1, y + h, dw + 2, 1, "#9aa3b2");   // degrau
  // placa
  const sw = name.length * 4 + 6;
  const sx = Math.round(x + w / 2 - sw / 2), sy = y - (lvl >= 3 ? 6 : 5);
  if (lvl >= 4) {
    const on = lvl === 5 ? Math.floor(t * 2) % 6 !== 0 : true;
    box(c, sx, sy, sw, 8, "#111827");
    text(c, name, sx + 3, sy + 2, on ? (lvl === 5 ? colors.s === "#ffffff" ? "#7df9ff" : shade(colors.s, 0.3) : "#ffffff") : "#333a4a");
    if (night && on) glow(c, sx + sw / 2, sy + 4, sw / 2, "#7df9ff", 0.18);
  } else {
    box(c, sx, sy, sw, 8, lvl === 3 ? "#ffffff" : "#e7d6b0");
    text(c, name, sx + 3, sy + 2, "#1a1424");
  }
  // detalhes por nível
  if (lvl >= 3) for (const bx of [x - 3, x + w - 1]) { rect(c, bx, y + h - 4, 4, 4, "#1f5e2b"); rect(c, bx + 0.5, y + h - 4, 3, 2.5, "#2f8f3a"); hp(c, bx + 1, y + h - 3.5, "#5fbf5f"); }
  if (lvl === 5) { rect(c, x + 2, y + h - 3, w - 4, 2, "#9aa3b2"); }
  for (let s = 0; s < lvl; s++) px(c, x + 2 + s * 3, wallY + wallH - 3, "#ffd166");   // estrelinhas do nível
}

function field(c: Ctx, f: { x: number; y: number; w: number; h: number }, lvl: number, colors: { p: string; s: string }, night: boolean, seed: number) {
  const { x, y, w, h } = f;
  const r = rng(seed);
  // arquibancadinha nos níveis altos
  if (lvl >= 3) {
    rect(c, x + 6, y - 6, w - 12, 6, OUTLINE);
    for (let i = 0; i < w - 14; i += 2) rect(c, x + 7 + i, y - 5, 1, 4, i % 4 ? colors.p : colors.s);
  }
  rect(c, x - 2, y - 2, w + 4, h + 4, lvl <= 1 ? "#7b5a36" : "#e8e8e8");
  tex(c, "grass", x, y, w, h, "#33a050", { stripes: 8, seed });
  if (lvl <= 2) for (let i = 0; i < (lvl === 1 ? 26 : 10); i++) { const a = x + r() * w, b = y + r() * h; rect(c, a, b, 3 + r() * 6, 2 + r() * 3, "#9c7a48"); }
  const line = lvl <= 1 ? "rgba(255,255,255,.45)" : "#ffffff";
  c.fillStyle = line;
  c.fillRect(x + 2, y + 2, w - 4, 1); c.fillRect(x + 2, y + h - 3, w - 4, 1); c.fillRect(x + 2, y + 2, 1, h - 4); c.fillRect(x + w - 3, y + 2, 1, h - 4);
  c.fillRect(x + w / 2, y + 2, 1, h - 4);
  for (let a = 0; a < 24; a++) { const t2 = (a / 24) * Math.PI * 2; c.fillRect(Math.round(x + w / 2 + Math.cos(t2) * 9), Math.round(y + h / 2 + Math.sin(t2) * 7), 1, 1); }
  c.fillRect(x + 2, y + h / 2 - 12, 14, 1); c.fillRect(x + 16, y + h / 2 - 12, 1, 24); c.fillRect(x + 2, y + h / 2 + 12, 14, 1);
  c.fillRect(x + w - 16, y + h / 2 - 12, 14, 1); c.fillRect(x + w - 17, y + h / 2 - 12, 1, 24); c.fillRect(x + w - 16, y + h / 2 + 12, 14, 1);
  // traves (redes rasgadas no nível 1)
  for (const gx of [x - 1, x + w - 2]) { rect(c, gx, y + h / 2 - 6, 3, 12, "#ffffff"); if (lvl >= 2) dith(c, gx + (gx < x + 5 ? -3 : 3), y + h / 2 - 5, 3, 10, "rgba(255,255,255,.5)", "rgba(0,0,0,0)"); }
  // refletores
  if (lvl >= 4) for (const [lx, ly] of [[x - 6, y - 4], [x + w + 3, y - 4], [x - 6, y + h - 2], [x + w + 3, y + h - 2]]) {
    rect(c, lx, ly - 10, 1, 12, "#9aa3b2"); box(c, lx - 2, ly - 13, 5, 4, night ? "#fff7c2" : "#d6dbe3");
    if (night) glow(c, lx, ly - 11, 18, "#fff3b0", 0.18);
  }
}

export function drawCtMap(o: { levels: Levels; colors: { p: string; s: string }; tod: TimeOfDay; tag: string; seed: number; crest?: string | null }): DrawFn {
  return (c, t) => {
    const night = NIGHT(o.tod);
    const avg = Math.round((o.levels.academia + o.levels.vestiario + o.levels.diretoria + o.levels.imprensa + o.levels.ala_medica) / 5);
    const r = rng(o.seed);
    // grama com textura
    tex(c, "grass", 0, 0, W, H, avg <= 1 ? "#5e9a3a" : "#4f9a43", { seed: o.seed });
    void r;
    // caminhos (terra nos níveis baixos, calçada nos altos)
    const path = avg <= 1 ? "#a3804f" : avg <= 3 ? "#c4b49a" : "#d0d4da";
    const pathEdge = shade(path, -0.18);
    for (const [a, b, w2, h2] of [[0, 112, W, 9], [154, 72, 12, 40], [48, 110, 10, 18], [262, 108, 10, 18], [92, 112, 4, 0]]) {
      if (!h2) continue;
      tex(c, avg <= 1 ? "dirt" : avg <= 3 ? "concrete" : "stone", a, b, w2, h2, path, { size: 4, seed: a + b });
      rect(c, a, b + h2 - 1, w2, 1, pathEdge); rect(c, a, b, w2, 0.5, shade(path, 0.12));
    }
    if (avg >= 4) for (let i = 4; i < W; i += 12) rect(c, i, 116, 6, 1, "#ffffff");
    // árvores
    const trees = [[6, 18], [26, 12], [46, 26], [70, 10], [250, 10], [272, 22], [298, 12], [306, 40], [10, 40], [300, 168], [110, 170], [212, 170]];
    for (const [tx, ty] of trees) tree(c, tx, ty, 1, Math.round(Math.sin(t * 1.5 + tx) * 1) * 0.5);
    // estacionamento com carros (mais carros = clube maior)
    tex(c, "asphalt", 204, 82, 24, 26, "#4b5160", { seed: 5 }); for (let i = 0; i < 3; i++) rect(c, 206, 88 + i * 7, 20, 0.5, "#e5e7eb");
    const carCols = ["#d62828", "#f4f4f4", "#1d4ed8", "#111827", "#facc15", "#16a34a"];
    for (let i = 0; i < Math.min(6, avg + 1); i++) {
      const cx = 207 + (i % 2) * 10, cy = 84 + Math.floor(i / 2) * 7, col = carCols[i];
      floorShadow(c, cx, cy + 5, 8, 1, 0.3);
      box(c, cx, cy, 8, 5, col); rect(c, cx + 1.5, cy + 1, 5, 2, "#9fd3f5"); rect(c, cx + 1.5, cy + 1, 5, 0.5, "#e0f2fe"); rect(c, cx + 4, cy + 1, 0.5, 2, shade(col, -0.3));
      hp(c, cx + 0.5, cy + 3.5, "#fde68a"); hp(c, cx + 7, cy + 3.5, "#ef4444");
    }

    field(c, CT_LAYOUT.campo, avg, o.colors, night, o.seed + 1);
    // bandeira do clube tremulando
    rect(c, 82, 20, 1, 34, "#cfd4dc");
    for (let i = 0; i < 12; i++) { const wv = Math.round(Math.sin(t * 6 - i * 0.7) * 1.2); rect(c, 83 + i, 21 + wv, 1, 4, o.colors.p); rect(c, 83 + i, 25 + wv, 1, 3, o.colors.s); }
    drawCrest(c, o.crest, 89, 24.5 + Math.round(Math.sin(t * 6 - 4) * 1.2), 7, { pixel: true });

    building(c, CT_LAYOUT.academia, o.levels.academia, "ACADEMIA", o.colors, night, t, o.seed + 2);
    building(c, CT_LAYOUT.vestiario, o.levels.vestiario, "VESTIARIO", o.colors, night, t, o.seed + 3);
    building(c, CT_LAYOUT.diretoria, o.levels.diretoria, "DIRETORIA", o.colors, night, t, o.seed + 4);
    building(c, CT_LAYOUT.ala_medica, o.levels.ala_medica, "ALA MEDICA", o.colors, night, t, o.seed + 5);
    building(c, CT_LAYOUT.imprensa, o.levels.imprensa, "IMPRENSA", o.colors, night, t, o.seed + 6);
    // cruz vermelha na ala médica
    const am = CT_LAYOUT.ala_medica; rect(c, am.x + am.w - 12, am.y + 14, 7, 2, "#e11d48"); rect(c, am.x + am.w - 9, am.y + 11, 2, 8, "#e11d48");
    // antena na imprensa
    const im = CT_LAYOUT.imprensa; rect(c, im.x + im.w - 8, im.y - 12, 1, 12, "#9aa3b2"); px(c, im.x + im.w - 8, im.y - 13, Math.floor(t * 2) % 2 ? "#ef4444" : "#7f1d1d");
    // aspersor girando no campo (níveis 3+)
    if (avg >= 3 && !night) { const ang = t * 3; for (let k = 1; k < 9; k++) px(c, 160 + Math.cos(ang) * k * 2, 40 + Math.sin(ang) * k, "rgba(190,230,255,.9)"); }
    // passarinhos
    if (!night) for (let i = 0; i < 3; i++) { const bx = (t * 14 + i * 110) % (W + 30) - 15, by = 22 + i * 9 + Math.sin(t * 3 + i) * 2; px(c, bx, by, "#1a1424"); px(c, bx - 1, by - 1, "#1a1424"); px(c, bx + 1, by - 1, "#1a1424"); }
    lightTint(c, o.tod);
    vignette(c, W, H, 0.25);
    // luzes voltam a brilhar por cima do escuro
    if (night) {
      for (const b of Object.values(CT_LAYOUT)) if (b !== CT_LAYOUT.campo) glow(c, b.x + b.w / 2, b.y + b.h - 4, 14, "#ffcf6b", 0.22);
      if (avg >= 4) glow(c, 160, 40, 60, "#fff3b0", 0.12);
    }
    text(c, o.tag, 4, H - 7, "rgba(255,255,255,.6)");
  };
}

// ============================================================ ACADEMIA
export type StationKind = "bike" | "esteira" | "colchonete" | "supino" | "halter";
const ALL_STATIONS: { x: number; y: number; kind: StationKind }[] = [
  { x: 40, y: 150, kind: "halter" }, { x: 96, y: 136, kind: "supino" }, { x: 176, y: 160, kind: "colchonete" }, { x: 206, y: 160, kind: "colchonete" },
  { x: 130, y: 124, kind: "bike" }, { x: 150, y: 124, kind: "bike" }, { x: 236, y: 160, kind: "colchonete" },
  { x: 190, y: 120, kind: "esteira" }, { x: 212, y: 120, kind: "esteira" }, { x: 66, y: 160, kind: "supino" },
  { x: 170, y: 124, kind: "bike" }, { x: 234, y: 120, kind: "esteira" }, { x: 20, y: 132, kind: "halter" },
  { x: 256, y: 120, kind: "esteira" }, { x: 266, y: 160, kind: "colchonete" }, { x: 110, y: 124, kind: "bike" },
];
export function academiaStations(lvl: number) {
  return ALL_STATIONS.slice(0, [4, 7, 10, 13, 16][Math.max(0, Math.min(4, lvl - 1))]).map((s) => ({ ...at(s.x, s.y), kind: s.kind }));
}
export const ACADEMIA_ME = at(150, 172);

function equip(c: Ctx, kind: StationKind, x: number, y: number, lvl: number, t: number, colors: { p: string; s: string }) {
  const metal = lvl <= 1 ? "#7a6a5a" : lvl >= 4 ? "#2b2f3a" : "#4b5563";
  if (kind === "esteira") {
    box(c, x - 9, y - 3, 18, 4, "#1f2937"); for (let i = 0; i < 16; i += 3) px(c, x - 8 + ((i + Math.floor(t * 12)) % 16), y - 2, "#4b5563");
    rect(c, x + 7, y - 16, 2, 13, metal); box(c, x + 4, y - 19, 7, 4, lvl >= 4 ? "#0ea5e9" : "#9ca3af");
  } else if (kind === "bike") {
    rect(c, x - 1, y - 9, 2, 9, metal); box(c, x - 4, y - 11, 6, 2, "#111"); rect(c, x + 3, y - 14, 1, 10, metal); box(c, x + 2, y - 15, 5, 2, "#111");
    rect(c, x - 6, y - 1, 12, 1, metal);
  } else if (kind === "colchonete") {
    box(c, x - 10, y - 2, 20, 3, lvl <= 1 ? "#4a5a7a" : colors.p);
  } else if (kind === "supino") {
    box(c, x - 8, y - 6, 16, 3, "#111827"); rect(c, x - 7, y - 3, 1, 3, metal); rect(c, x + 6, y - 3, 1, 3, metal);
    rect(c, x - 10, y - 16, 1, 10, metal); rect(c, x + 9, y - 16, 1, 10, metal); rect(c, x - 13, y - 15, 26, 1, "#cbd5e1");
    box(c, x - 15, y - 17, 3, 5, "#111"); box(c, x + 12, y - 17, 3, 5, "#111");
  } else {
    // halteres (no nível 1 é um pneu e um galão de água)
    if (lvl <= 1) { box(c, x - 7, y - 5, 12, 5, "#222"); rect(c, x - 4, y - 4, 6, 3, "#555"); box(c, x + 6, y - 8, 4, 8, "#7dd3fc"); }
    else { box(c, x - 12, y - 14, 24, 14, "#374151"); for (let i = 0; i < 4; i++) { rect(c, x - 10 + i * 6, y - 11, 4, 2, "#111"); rect(c, x - 10 + i * 6, y - 6, 4, 2, "#111"); } }
  }
}

export function drawAcademia(o: { lvl: number; colors: { p: string; s: string }; tod: TimeOfDay; clubName: string; crest?: string | null }): DrawFn {
  const stations = ALL_STATIONS.slice(0, [4, 7, 10, 13, 16][Math.max(0, Math.min(4, o.lvl - 1))]);
  return (c, t) => {
    const L = o.lvl;
    // parede
    const wall = L <= 1 ? "#6d665c" : L === 2 ? "#b3a48c" : L === 3 ? "#d9d4c7" : L === 4 ? "#e6e8ec" : "#1f2433";
    if (L === 1) tex(c, "concrete", 0, 0, W, 112, wall, { seed: 7 });
    else if (L === 2) tex(c, "brick", 0, 0, W, 112, "#a8714f", { seed: 7 });
    else if (L === 5) tex(c, "tile", 0, 0, W, 112, wall, { size: 20, seed: 7, alt: "#151925" });
    else tex(c, "plaster", 0, 0, W, 112, wall, { seed: 7 });
    if (L <= 1) { const r = rng(7); for (let i = 0; i < 14; i++) { const x0 = r() * W, y0 = r() * 100; for (let k = 0; k < 6; k++) px(c, x0 + k, y0 + (k % 3), "#4a453d"); } dith(c, 0, 80, W, 32, wall, "#5c564d"); }
    if (L >= 2 && L <= 4) rect(c, 0, 96, W, 16, shade(wall, -0.12));
    if (L === 5) { for (let i = 0; i < W; i += 20) rect(c, i, 0, 1, 112, "#2a3145"); rect(c, 0, 0, W, 2, o.colors.p); }
    // janelões (dia lá fora)
    if (L >= 3) {
      const out = o.tod === "noite" || o.tod === "madrugada" ? "#0d1533" : o.tod === "tarde" ? "#f59e6b" : "#8fd0f5";
      const nw = L === 5 ? 4 : L === 4 ? 3 : 2;
      for (let i = 0; i < nw; i++) { const wx = 20 + i * (280 / nw); box(c, wx, 14, 280 / nw - 18, 44, out); rect(c, wx + 1, 40, 280 / nw - 20, 17, shade(out, -0.15)); for (let k = 0; k < 4; k++) rect(c, wx + 4 + k * 12, 46 - (k % 2) * 6, 8, 12 + (k % 2) * 6, shade(out, -0.3)); }
    } else {
      box(c, 130, 20, 34, 22, "#9cb6c9"); rect(c, 146, 21, 1, 20, OUTLINE); rect(c, 131, 31, 32, 1, OUTLINE);
    }
    // escudo do clube na parede
    if (o.crest) { rect(c, 105, 18, 22, 22, "#00000022"); drawCrest(c, o.crest, 116, 29, 20, { pixel: true }); }
    // espelho / tela de LED
    if (L >= 2) { box(c, 26, 64, 70, 30, L >= 4 ? "#bcd3e6" : "#a7bccd"); px(c, 34, 70, "#ffffff"); px(c, 36, 72, "#ffffff"); }
    if (L === 5) {
      box(c, 196, 62, 100, 32, "#0b0f1a");
      const msg = `TREINO ${o.clubName.toUpperCase()}`;
      const off = Math.floor(t * 20) % (msg.length * 4 + 100);
      c.save(); c.beginPath(); c.rect(198, 64, 96, 28); c.clip();
      textOutline(c, msg, 296 - off, 72, "#7df9ff", "#0b3b4a", 2);
      c.restore();
    } else if (L >= 3) {
      box(c, 210, 66, 60, 26, "#ffffff"); text(c, "SEM DOR", 222, 72, o.colors.p); text(c, "SEM GANHO", 218, 80, "#1a1424");
    } else {
      box(c, 220, 70, 30, 18, "#e7d6b0"); text(c, "FORCA", 225, 76, "#5a3a22");
    }
    // lâmpada
    if (L <= 2) { rect(c, 160, 0, 1, 10, "#222"); rect(c, 158, 10, 5, 3, "#fff6c2"); glow(c, 160, 14, 26, "#fff2b0", 0.2); lightCone(c, 160.5, 13, 5, 90, 160, "#fff2b0", 0.07); }
    else for (let i = 0; i < 5; i++) { rect(c, 30 + i * 64, 2, 24, 2, L === 5 ? "#c4f1ff" : "#f8fafc"); rect(c, 30 + i * 64, 3.5, 24, 0.5, "#9aa3b2"); lightCone(c, 42 + i * 64, 4, 24, 60, 150, L === 5 ? "#c4f1ff" : "#fffbe6", 0.05); }
    // chão
    const floor = L <= 1 ? "#5a5a5a" : L === 2 ? "#8b6a45" : L <= 4 ? "#3a3f4a" : "#20242e";
    if (L === 1) tex(c, "concrete", 0, 112, W, H - 112, floor, { seed: 3 });
    else if (L === 2) tex(c, "wood", 0, 112, W, H - 112, floor, { size: 6, seed: 3 });
    else tex(c, "tile", 0, 112, W, H - 112, floor, { size: 16, seed: 3, alt: shade(floor, -0.25) });   // piso de borracha
    if (L === 5) rect(c, 0, 113, W, 1, o.colors.p);
    baseboard(c, 112, W, L <= 1 ? "#4a453d" : L === 5 ? "#11151f" : shade(wall, -0.35));
    // aparelhos (com sombra no chão)
    for (const s of stations) floorShadow(c, s.x - 11, s.y, 22, 2, 0.25);
    for (const s of stations) equip(c, s.kind, s.x, s.y, L, t, o.colors);
    // plantas e bebedouro (níveis altos)
    if (L >= 4) { box(c, 300, 92, 10, 20, "#d1d5db"); rect(c, 302, 94, 6, 4, "#60a5fa"); box(c, 6, 98, 8, 14, "#7c4a1e"); rect(c, 4, 88, 12, 10, "#2f8f3a"); }
    lightTint(c, o.tod === "noite" || o.tod === "madrugada" ? (L >= 3 ? "dia" : "noite") : "dia");
    vignette(c, W, H, L <= 2 ? 0.45 : 0.25);
  };
}

// ============================================================ VESTIÁRIO
export function lockerLayout(lvl: number) {
  const n = [8, 10, 12, 15, 18][Math.max(0, Math.min(4, lvl - 1))];
  const lw = Math.min(17, Math.floor(276 / n)), gap = lw + 0.5;
  const x0 = (W - gap * n) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: x0 + i * gap, y: 46, w: lw - 1, h: 34 }));
}
export const VEST_SPOTS = [
  { x: 37, y: 84, act: "bola" }, { x: 24, y: 61, act: "fone" }, { x: 30, y: 61, act: "conversa" }, { x: 41, y: 61, act: "sentado" }, { x: 47, y: 61, act: "celular" },
  { x: 56, y: 61, act: "conversa" }, { x: 62, y: 61, act: "sentado" }, { x: 71, y: 61, act: "fone" }, { x: 77, y: 61, act: "celular" },
  { x: 11, y: 76, act: "quadro" }, { x: 21, y: 80, act: "alonga" }, { x: 50, y: 78, act: "alonga" }, { x: 60, y: 87, act: "bola" },
  { x: 69, y: 80, act: "conversa" }, { x: 88, y: 77, act: "agua" }, { x: 28, y: 70, act: "conversa" }, { x: 81, y: 88, act: "alonga" }, { x: 43, y: 71, act: "parado" },
] as const;

export function drawVestiario(o: { lvl: number; colors: { p: string; s: string }; tag: string; crest?: string | null }): DrawFn {
  const lockers = lockerLayout(o.lvl);
  return (c, t) => {
    const L = o.lvl;
    const wall = L <= 1 ? "#7b8a8b" : L === 2 ? "#cfd8dc" : L === 3 ? "#e7edf2" : L === 4 ? "#f3f4f6" : "#141a26";
    // azulejos
    if (L <= 3) tex(c, "tile", 0, 0, W, 104, wall, { size: 8, seed: 11, alt: shade(wall, -0.14) });
    else if (L === 4) { tex(c, "plaster", 0, 0, W, 104, wall, { seed: 11 }); tex(c, "woodV", 0, 60, W, 44, "#8a6a4a", { size: 6, seed: 11 }); rect(c, 0, 60, W, 1, "#5a3d22"); }
    else tex(c, "tile", 0, 0, W, 104, wall, { size: 12, seed: 11, alt: "#0d1119" });
    if (L <= 1) { const r = rng(11); for (let i = 0; i < 30; i++) rect(c, r() * W, r() * 40, 2, 2, "#5e6b5a"); dith(c, 0, 86, W, 18, wall, "#5f6d63"); }
    if (L >= 4) { rect(c, 0, 0, W, 6, o.colors.p); rect(c, 0, 6, W, 2, o.colors.s); }
    // escudo pintado na parede (níveis 3+)
    if (o.crest && drawCrest(c, o.crest, 160, 24, 30, { pixel: true })) {
      if (L === 5) glow(c, 160, 24, 30, o.colors.p, 0.25);
    } else if (L >= 3) {
      const cx = 160, cy = 24;
      rect(c, cx - 14, cy - 13, 28, 24, OUTLINE); rect(c, cx - 13, cy - 12, 26, 20, o.colors.p); rect(c, cx - 11, cy + 8, 22, 2, o.colors.p); rect(c, cx - 7, cy + 10, 14, 2, o.colors.p);
      rect(c, cx - 13, cy - 4, 26, 4, o.colors.s);
      text(c, o.tag, cx, cy - 10, o.colors.s === "#ffffff" ? "#ffffff" : shade(o.colors.s, 0.4), 1, "center");
      if (L === 5) glow(c, cx, cy, 30, o.colors.p, 0.25);
    } else {
      box(c, 140, 14, 40, 14, "#e7d6b0"); text(c, "FOCO!", 160, 18, "#5a3a22", 1, "center");
    }
    // armários
    for (const [i, l] of lockers.entries()) {
      const body = L <= 1 ? (i % 3 ? "#6b7a8a" : "#7f6d5a") : L === 2 ? "#5b7da8" : L === 3 ? "#2d5b8c" : L === 4 ? "#6b4a2b" : "#3d2a1a";
      floorShadow(c, l.x, l.y + l.h, l.w + 1, 1.5, 0.2);
      box(c, l.x, l.y, l.w, l.h, body);
      for (let k = 0; k < 3; k++) { rect(c, l.x + 2, l.y + 2 + k * 1.5, l.w - 4, 0.5, shade(body, -0.35)); rect(c, l.x + 2, l.y + 2.5 + k * 1.5, l.w - 4, 0.5, shade(body, 0.15)); }   // ventilação
      rect(c, l.x + l.w - 3, l.y + 14, 1, 4, shade(body, 0.4)); hp(c, l.x + l.w - 3, l.y + 14, "#ffffff");   // puxador
      rect(c, l.x + l.w / 2 - 2, l.y + 9, 4, 2.5, "#f1ece0"); rect(c, l.x + l.w / 2 - 1, l.y + 10, 2, 0.5, "#6b7280");   // plaquinha
      if (L <= 1 && i % 4 === 1) { rect(c, l.x + l.w - 3, l.y + 6, 2, 10, "#3a3a3a"); }    // porta torta
      if (L === 5) { rect(c, l.x + 1, l.y + l.h - 3, l.w - 2, 1, "#ffd166"); glow(c, l.x + l.w / 2, l.y + l.h - 2, 4, "#ffd166", 0.25); }
      rect(c, l.x, l.y + l.h, l.w, 4, shade(body, -0.35));
    }
    // quadro tático
    box(c, 6, 54, 34, 26, L <= 1 ? "#2f3b2f" : "#f8fafc");
    const ink = L <= 1 ? "#e5e7eb" : "#1d4ed8";
    for (const [a, b] of [[12, 60], [20, 66], [30, 60], [16, 72], [28, 72]]) { px(c, a, b, ink); px(c, a + 1, b, ink); }
    for (let k = 0; k < 8; k++) px(c, 14 + k, 62 + Math.floor(k / 2), "#dc2626");
    // banco comprido
    // chão
    const floor = L <= 1 ? "#6b7280" : L <= 3 ? "#9ca3af" : L === 4 ? "#d1d5db" : "#2a2f3a";
    tex(c, L <= 1 ? "concrete" : "tile", 0, 104, W, H - 104, floor, { size: 12, seed: 4, alt: shade(floor, -0.2) });
    baseboard(c, 104, W, L === 5 ? "#0d1119" : shade(wall, -0.3));
    floorShadow(c, 20, 117, 280, 3, 0.25);
    rect(c, 20, 110, 280, 4, OUTLINE);
    tex(c, "wood", 20.5, 110.5, 279, 2.5, L <= 1 ? "#8a5a32" : L >= 4 ? "#a16207" : "#b98a5a", { size: 3, seed: 2 });
    for (let i = 26; i < 300; i += 40) { rect(c, i, 114, 2, 6, "#4b5563"); rect(c, i, 114, 0.5, 6, "#9aa3b2"); }
    if (L <= 1) { const r = rng(5); for (let i = 0; i < 4; i++) rect(c, 40 + r() * 240, 140 + r() * 30, 10, 2, "#7dd3fc"); }    // poça
    if (L === 5) { rect(c, 110, 140, 100, 24, shade(o.colors.p, -0.2)); rect(c, 112, 142, 96, 20, o.colors.p); text(c, o.tag, 160, 149, o.colors.s, 1, "center"); }
    // chuveiro e vapor
    box(c, 296, 40, 22, 64, L >= 4 ? "#94a3b8" : "#a8b3bd");
    for (let k = 0; k < 5; k++) { const vy = 40 - ((t * 10 + k * 9) % 30); px(c, 300 + ((k * 5) % 14), vy + 30, "rgba(255,255,255,.6)"); }
    // ventilador / ar-condicionado
    if (L <= 2) { rect(c, 160, 0, 1, 6, "#444"); const a = t * 10; rect(c, 160 + Math.round(Math.cos(a) * 6), 6, 2, 1, "#555"); rect(c, 160 - Math.round(Math.cos(a) * 6), 6, 2, 1, "#555"); }
    else { box(c, 250, 12, 30, 9, "#f8fafc"); for (let k = 0; k < 4; k++) rect(c, 252, 17 + k * 0.5 + (k > 1 ? 0.5 : 0), 26, 0.5, "#cbd5e1"); hp(c, 276, 14, Math.floor(t * 2) % 2 ? "#22c55e" : "#14532d"); }
    vignette(c, W, H, L <= 1 ? 0.45 : 0.22);
  };
}

// ============================================================ DIRETORIA (as caixas batem com os botões da tela)
export function drawDiretoria(o: { lvl: number; colors: { p: string; s: string }; trophies: number; tod: TimeOfDay; tag: string; crest?: string | null }): DrawFn {
  return (c, t) => {
    const L = o.lvl;
    const wall = L <= 1 ? "#8c8576" : L === 2 ? "#c9b99a" : L === 3 ? "#e9e3d6" : L === 4 ? "#6b4a2b" : "#2a2230";
    if (L === 4) tex(c, "woodV", 0, 0, W, 112, wall, { size: 10, seed: 21 });
    else if (L === 5) rect(c, 0, 0, W, 112, wall);
    else tex(c, L <= 1 ? "concrete" : "plaster", 0, 0, W, 112, wall, { seed: 21 });
    if (L === 5) { for (let i = 0; i < W; i += 16) rect(c, i, 0, 8, 112, "#30283a"); rect(c, 0, 30, W, 1, "#b8860b"); }
    if (L <= 1) { dith(c, 0, 0, 60, 30, wall, "#6f6a5e"); dith(c, 250, 70, 70, 40, wall, "#6f6a5e"); }
    // janela com a cidade (fundo)
    const out = o.tod === "noite" || o.tod === "madrugada" ? "#0d1533" : o.tod === "tarde" ? "#f59e6b" : "#8fd0f5";
    box(c, 128, 8, 64, L >= 3 ? 34 : 24, out);
    for (let k = 0; k < 7; k++) { const bh = 6 + ((k * 7) % 13); rect(c, 130 + k * 9, (L >= 3 ? 41 : 31) - bh, 7, bh, shade(out, -0.35)); if (o.tod === "noite") px(c, 132 + k * 9, (L >= 3 ? 37 : 27) - (k % 3) * 2, "#ffe39a"); }
    // tática (quadro) 6,47,38,50
    box(c, 6, 47, 38, 50, L <= 1 ? "#2f3b2f" : "#f8fafc");
    rect(c, 9, 50, 32, 44, L <= 1 ? "#334533" : "#2f9a4c");
    for (const [a, b] of [[14, 56], [30, 56], [22, 66], [14, 78], [30, 78], [22, 88]]) rect(c, a, b, 3, 3, "#ffffff");
    for (let k = 0; k < 9; k++) px(c, 16 + k, 70 - Math.floor(k / 2), "#facc15");
    // estante de troféus 58,48,36,58
    box(c, 58, 48, 36, 58, L >= 4 ? "#3d2a1a" : "#7c5a3a");
    for (let s = 0; s < 3; s++) rect(c, 60, 66 + s * 18, 32, 2, shade(L >= 4 ? "#3d2a1a" : "#7c5a3a", -0.3));
    const nt = Math.min(9, o.trophies);
    for (let i = 0; i < nt; i++) { const tx = 63 + (i % 3) * 10, ty = 64 + Math.floor(i / 3) * 18; rect(c, tx, ty - 9, 6, 5, "#facc15"); rect(c, tx + 2, ty - 4, 2, 3, "#d4a017"); rect(c, tx + 1, ty - 1, 4, 1, "#d4a017"); if (Math.floor(t * 2 + i) % 5 === 0) px(c, tx + 1, ty - 8, "#ffffff"); }
    if (nt === 0) text(c, "VAZIA", 76, 74, "#e7d6b0", 1, "center");
    if (L === 5) glow(c, 76, 70, 22, "#ffd166", 0.12);
    // flâmula 98,45,22,33
    rect(c, 108, 45, 1, 33, "#cfd4dc");
    for (let i = 0; i < 11; i++) { const wv = Math.round(Math.sin(t * 4 - i * 0.6)); const hh = Math.max(2, 20 - i * 1.6); rect(c, 98 + i, 48 + wv, 1, hh, o.colors.p); rect(c, 98 + i, 48 + wv + hh / 2 - 1, 1, 2, o.colors.s); }
    if (!drawCrest(c, o.crest, 110, 84, 10, { pixel: true })) text(c, o.tag, 110, 80, L >= 4 ? "#ffd166" : "#1a1424", 1, "center");
    if (o.crest) { rect(c, 225, 12, 26, 26, L >= 4 ? "#00000033" : "#ffffff33"); drawCrest(c, o.crest, 238, 25, 24, { pixel: true }); }
    // telão 207,48,42,26
    box(c, 207, 48, 42, 26, "#0b0f1a");
    if (L <= 1) { rect(c, 209, 50, 38, 22, "#26303f"); for (let i = 0; i < 20; i++) px(c, 209 + ((i * 7 + Math.floor(t * 30)) % 38), 50 + ((i * 11) % 22), "#9aa3b2"); }
    else { for (let k = 0; k < 5; k++) { const bh = 4 + Math.round((Math.sin(t * 2 + k) + 1) * 6); rect(c, 211 + k * 7, 70 - bh, 5, bh, k % 2 ? o.colors.p : "#22c55e"); } }
    // mural de cargos 287,56,29,39
    box(c, 287, 56, 29, 39, "#b98a5a");
    for (let i = 0; i < 4; i++) rect(c, 290 + (i % 2) * 13, 59 + Math.floor(i / 2) * 17, 11, 14, ["#fef3c7", "#dbeafe", "#dcfce7", "#fee2e2"][i]);
    // porta 270,56,15,45
    box(c, 270, 56, 15, 45, L >= 4 ? "#3d2a1a" : "#7c5a3a"); px(c, 281, 80, "#facc15");
    // cofre 11,111,27,26
    box(c, 11, 111, 27, 26, L <= 1 ? "#6b6b6b" : "#374151");
    rect(c, 13, 113, 23, 22, L <= 1 ? "#7d7d7d" : "#4b5563");
    rect(c, 22, 120, 6, 6, "#9ca3af"); px(c, 25 + Math.round(Math.cos(t) * 1.5), 123 + Math.round(Math.sin(t) * 1.5), "#111827");
    // chão
    const floor = L <= 1 ? "#7a7a7a" : L === 2 ? "#9b7a52" : L === 3 ? "#b9925f" : L === 4 ? "#7a2e2e" : "#1b1520";
    if (L <= 1) tex(c, "concrete", 0, 112, W, H - 112, floor, { seed: 6 });
    else if (L <= 3) tex(c, "wood", 0, 112, W, H - 112, floor, { size: 5, seed: 6 });
    else if (L === 4) { tex(c, "wood", 0, 112, W, H - 112, "#5a3a22", { size: 5, seed: 6 }); tex(c, "carpet", 90, 128, 140, 44, floor, { alt: "#b8860b", size: 10 }); rect(c, 90, 128, 140, 1, "#b8860b"); rect(c, 90, 171, 140, 1, "#b8860b"); }
    else { tex(c, "marble", 0, 112, W, H - 112, "#2a2230", { seed: 6 }); tex(c, "carpet", 90, 128, 140, 44, "#3a1a2a", { alt: "#b8860b", size: 12 }); }
    baseboard(c, 112, W, L >= 4 ? "#3d2a1a" : shade(wall, -0.3));
    for (const [fx, fy, fw] of [[6, 98, 38], [58, 106, 36], [270, 101, 15], [287, 96, 29], [11, 137, 27], [122, 126, 77], [302, 132, 10]] as const) floorShadow(c, fx, fy, fw, 2, 0.22);
    // cadeira do presidente e mesa 122,96,77,18
    box(c, 152, 72, 16, 22, L >= 4 ? "#111" : L <= 1 ? "#2563eb" : "#4b5563");
    box(c, 122, 96, 77, 18, L <= 1 ? "#a3895f" : L >= 4 ? "#4a2f1a" : "#7c5a3a");
    rect(c, 126, 114, 3, 12, "#2a1a0f"); rect(c, 192, 114, 3, 12, "#2a1a0f");
    box(c, 130, 92, 14, 5, "#f8fafc"); box(c, 178, 90, 8, 7, "#1f2937");
    if (L >= 3) { rect(c, 166, 92, 3, 5, "#7c2d12"); px(c, 167, 91, "#f8fafc"); }
    // poltronas / cadeiras de visita
    for (const vx of [138, 176]) box(c, vx, 128, 12, 14, L <= 1 ? "#e5e7eb" : L >= 4 ? "#5a1a1a" : "#475569");
    // planta
    box(c, 302, 118, 10, 14, "#7c4a1e"); rect(c, 300, 104, 14, 14, "#2f8f3a");
    if (o.tod === "noite" || o.tod === "madrugada") { tint(c, W, H, "#0b1640", 0.25); glow(c, 160, 60, 70, "#ffe39a", 0.12); }
    vignette(c, W, H, 0.28);
  };
}

// ============================================================ ALA MÉDICA
export function drawAlaMedica(o: { lvl: number; colors: { p: string; s: string }; me?: { app: Appearance; kit: KitDesign | null; lying: boolean } | null; doctor: Appearance }): DrawFn {
  return (c, t) => {
    const L = o.lvl;
    const wall = L <= 1 ? "#a7b0a3" : L <= 3 ? "#e8f1f5" : "#f4fbff";
    tex(c, "plaster", 0, 0, W, 108, wall, { seed: 31 });
    if (L >= 2) tex(c, "tile", 0, 62, W, 46, shade(wall, -0.04), { size: 6, seed: 31, alt: shade(wall, -0.16) });
    if (L <= 1) { dith(c, 0, 70, W, 38, wall, "#8f998b"); const r = rng(9); for (let i = 0; i < 12; i++) rect(c, r() * W, r() * 60, 3, 1, "#7a8476"); }
    rect(c, 0, 60, W, 2, L >= 4 ? o.colors.p : "#93c5fd");
    // cruz
    box(c, 148, 14, 24, 24, "#ffffff"); rect(c, 152, 23, 16, 6, "#e11d48"); rect(c, 157, 18, 6, 16, "#e11d48");
    // chão
    const floor = L <= 1 ? "#8a8f86" : "#d7e3ea";
    tex(c, L <= 1 ? "concrete" : "tile", 0, 108, W, H - 108, floor, { size: 20, seed: 32, alt: shade(floor, -0.12) });
    baseboard(c, 108, W, L >= 4 ? o.colors.p : "#94a3b8");
    // macas (mais no nível alto)
    const beds = [1, 2, 2, 3, 4][Math.max(0, Math.min(4, L - 1))];
    for (let i = 0; i < beds; i++) {
      const bx = 14 + i * 56;
      floorShadow(c, bx, 142, 44, 2, 0.22);
      rect(c, bx + 2, 128, 2, 14, "#6b7280"); rect(c, bx + 40, 128, 2, 14, "#6b7280");
      box(c, bx, 120, 44, 9, L <= 1 ? "#cbd5c0" : "#ffffff"); box(c, bx + 1, 116, 10, 6, "#e0f2fe");
      if (L >= 3) { box(c, bx + 34, 90, 10, 14, "#1f2937"); const beat = Math.floor(t * 8) % 10; for (let k = 0; k < 8; k++) px(c, bx + 35 + k, 97 - (k === beat % 8 ? 3 : 0), "#22c55e"); rect(c, bx + 38, 104, 2, 16, "#6b7280"); }
    }
    // banheira de gelo (3+), câmara de crio (5)
    if (L >= 3) { box(c, 236, 134, 40, 18, "#93c5fd"); rect(c, 238, 136, 36, 4, "#e0f2fe"); for (let k = 0; k < 4; k++) px(c, 242 + k * 8, 137 + Math.round(Math.sin(t * 3 + k)), "#ffffff"); }
    if (L >= 5) { box(c, 284, 70, 28, 74, "#cbd5e1"); rect(c, 288, 76, 20, 56, "#0ea5e9"); for (let k = 0; k < 6; k++) px(c, 290 + ((k * 5 + Math.floor(t * 9)) % 16), 80 + ((k * 13 + Math.floor(t * 20)) % 50), "#e0f2fe"); text(c, "CRIO", 298, 136, "#1e3a5f", 1, "center"); }
    if (L >= 2) { box(c, 6, 66, 26, 34, "#f8fafc"); for (let s = 0; s < 3; s++) rect(c, 9, 72 + s * 9, 20, 1, "#94a3b8"); rect(c, 10, 68, 4, 3, "#ef4444"); rect(c, 18, 77, 4, 3, "#22c55e"); }
    // paciente (você) e médico
    if (o.me) {
      if (o.me.lying) {
        // deitado: desenha girado (simplificado: corpo na horizontal)
        c.save(); c.translate(36, 120); c.rotate(-Math.PI / 2);
        person(c, { app: o.me.app, kit: o.me.kit }, 0, 0, { shadow: false });
        c.restore();
      } else person(c, { app: o.me.app, kit: o.me.kit }, 120, 160, { bob: Math.floor(t * 2) % 2 });
    }
    person(c, { app: o.doctor, outfit: "jaleco" }, 80, 158, { bob: Math.floor(t * 1.5) % 2, flip: true });
    if (L <= 1) { rect(c, 160, 0, 1, 8, "#333"); rect(c, 158, 8, 5, 3, "#fff6c2"); lightCone(c, 160.5, 11, 5, 60, 90, "#fff6c2", 0.05); }
    vignette(c, W, H, L <= 1 ? 0.4 : 0.18);
  };
}

// ============================================================ SALA DE IMPRENSA
export function drawImprensa(o: { lvl: number; colors: { p: string; s: string }; sponsor: string | null; tag: string; crest?: string | null; speaker?: { app: Appearance; outfit: string } | null }): DrawFn {
  return (c, t) => {
    const L = o.lvl;
    tex(c, L <= 1 ? "concrete" : "plaster", 0, 0, W, 124, L <= 1 ? "#7b7468" : "#d9dde3", { seed: 41 });
    // painel de patrocínio (backdrop)
    box(c, 40, 10, 240, 86, L <= 1 ? "#e7d6b0" : "#ffffff");
    const sp = (o.sponsor ?? "SEU PATROCINIO AQUI").toUpperCase();
    for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) {
      const isTag = (i + j) % 2 === 0;
      const label = isTag ? o.tag : sp.split(" ")[0];
      if (!(isTag && drawCrest(c, o.crest, 70 + i * 60, 18 + j * 16, 12, { pixel: true })))
        text(c, label, 70 + i * 60, 16 + j * 16, isTag ? o.colors.p : o.sponsor ? "#1a1424" : "#b0a58c", 1, "center");
    }
    if (L >= 4) rect(c, 40, 92, 240, 4, o.colors.p);
    // mesa com microfones
    box(c, 70, 104, 180, 16, L <= 1 ? "#8a5a32" : "#1f2937");
    rect(c, 70, 120, 180, 4, shade(L <= 1 ? "#8a5a32" : "#1f2937", -0.3));
    const mics = [2, 3, 4, 6, 8][Math.max(0, Math.min(4, L - 1))];
    for (let i = 0; i < mics; i++) { const mx = 110 + i * (100 / Math.max(1, mics - 1)) - (mics === 1 ? 0 : 0); rect(c, mx, 96, 1, 8, "#111"); box(c, mx - 2, 93, 5, 4, ["#dc2626", "#2563eb", "#16a34a", "#f59e0b", "#7c3aed", "#0ea5e9", "#111", "#db2777"][i]); }
    // quem fala
    if (o.speaker) person(c, { app: o.speaker.app, outfit: o.speaker.outfit }, 160, 104, { shadow: false, bob: Math.floor(t * 3) % 2 });
    // chão e câmeras
    if (L <= 1) tex(c, "concrete", 0, 124, W, H - 124, "#6b6b6b", { seed: 42 });
    else tex(c, "carpet", 0, 124, W, H - 124, "#2f3542", { alt: L >= 4 ? shade(o.colors.p, -0.3) : "#3a4252", size: 10 });
    baseboard(c, 124, W, "#2a2f3a");
    const cams = [1, 2, 3, 4, 5][Math.max(0, Math.min(4, L - 1))];
    for (let i = 0; i < cams; i++) {
      const cx = 30 + i * (260 / Math.max(1, cams - 1 || 1)) * (cams === 1 ? 0 : 1) + (cams === 1 ? 130 : 0);
      rect(c, cx, 150, 1, 22, "#111"); rect(c, cx - 5, 170, 11, 1, "#111"); box(c, cx - 7, 140, 14, 10, "#1f2937"); box(c, cx + 6, 143, 4, 4, "#111827");
      if (Math.floor(t * 2 + i) % 3 === 0) px(c, cx - 5, 142, "#ef4444");
    }
    // flashes
    if (L >= 2 && Math.floor(t * 5) % 9 === 0) { glow(c, 60 + ((Math.floor(t * 5) * 37) % 200), 150, 16, "#ffffff", 0.5); }
    if (L >= 4) for (const lx of [10, 306]) { rect(c, lx, 20, 2, 100, "#111"); box(c, lx - 5, 14, 12, 8, "#f8fafc"); glow(c, lx, 22, 20, "#fff7d6", 0.15); lightCone(c, lx + 1, 22, 10, 70, 90, "#fff7d6", 0.05); }
    vignette(c, W, H, 0.25);
  };
}

export { ball, mix, sky };
