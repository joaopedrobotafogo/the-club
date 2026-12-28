// Cenas do CT em pixel art (320 x 180). Cada área tem 5 níveis: do barraco (1) ao moderno (5).
import {
  type Ctx, type DrawFn, type TimeOfDay, rect, px, hp, dith, shade, mix, rng, text, glow, tint, box, ball, sky, OUTLINE,
  tex, floorShadow, vignette, tree, drawCrest } from "./gfx";
import { W, H } from "./ctSalas";

export type Levels = { academia: number; ala_medica: number; vestiario: number; diretoria: number; imprensa: number };
export const AREA_NAMES: Record<keyof Levels, string> = { academia: "Academia", ala_medica: "Ala médica", vestiario: "Vestiário", diretoria: "Diretoria", imprensa: "Imprensa" };

/** caixa em px da cena → % para os botões por cima */
export const pct = (x: number, y: number, w: number, h: number): [number, number, number, number] => [(x / W) * 100, (y / H) * 100, (w / W) * 100, (h / H) * 100];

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

// ============================================================ SALAS (ctSalas.ts)
export * from "./ctSalas";
export { ball, mix, sky };
