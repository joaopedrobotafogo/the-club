// Cenários dos programas, atrás do apresentador: Casa CazéTV e Os Donos da Bola.
// Desenhados num palco de 320 x 200; telas mais estreitas veem o miolo.
import { rect, text, textOutline, rng, shade, type Ctx, type DrawFn } from "./gfx";

export const EST_W = 320, EST_H = 200;

export function drawEstudio(ch: "cazetv" | "donos", w = EST_W): DrawFn {
  const scene = ch === "cazetv" ? caze : donos;
  return (c, t) => { c.save(); c.translate(Math.round((w - EST_W) / 2), 0); scene(c, t); c.restore(); };
}

/** treliça de metal */
function truss(c: Ctx, x: number, y: number, w: number, h: number, col: string) {
  rect(c, x, y, w, 2, col); rect(c, x, y + h - 2, w, 2, col);
  for (let i = 0; i < w; i += h) for (let k = 0; k < h; k++) { rect(c, x + i + k, y + k, 1, 1, col); rect(c, x + i + h - k, y + k, 1, 1, col); }
}
function disc(c: Ctx, cx: number, cy: number, r: number, col: string) {
  for (let y = -r; y <= r; y++) { const s = Math.floor(Math.sqrt(r * r - y * y)); rect(c, cx - s, cy + y, s * 2 + 1, 1, col); }
}
function star(c: Ctx, x: number, y: number, col: string) {
  rect(c, x + 2, y, 1, 5, col); rect(c, x, y + 1, 5, 2, col); rect(c, x + 1, y + 3, 1, 2, col); rect(c, x + 3, y + 3, 1, 2, col);
}

// ------------------------------------------------------------ CASA CAZÉTV
function caze(c: Ctx, t: number) {
  // galpão escuro com cobertura de ferro e refletores
  rect(c, 0, 0, 320, 200, "#14103a");
  rect(c, 0, 0, 320, 40, "#191422");
  for (let x = -20; x < 320; x += 40) for (let k = 0; k < 22; k++) { rect(c, x + k * 2, 22 - k, 2, 1, "#3a3048"); rect(c, x + 80 - k * 2, 22 - k, 2, 1, "#3a3048"); }
  truss(c, 0, 24, 320, 8, "#4a4060");
  for (let i = 0; i < 9; i++) {
    const x = 14 + i * 36, on = (i + Math.floor(t * 2)) % 5 !== 0;
    rect(c, x, 32, 6, 5, "#2a2438"); rect(c, x + 1, 36, 4, 3, on ? "#dff0ff" : "#6b7a99");
    if (on) { c.save(); c.globalAlpha = 0.1; for (let k = 0; k < 16; k++) rect(c, x + 1 - k / 2, 39 + k * 2, 4 + k, 2, "#bcd8ff"); c.restore(); }
  }
  // parede curva de telões com fita de luz azul
  const curva = (x: number) => Math.round(Math.pow((x - 160) / 160, 2) * 10);
  for (let x = 0; x < 320; x += 2) {
    const d = curva(x);
    rect(c, x, 48 - d, 2, 96 + d * 2, "#221a5c");
    rect(c, x, 46 - d, 2, 3, "#7aa8ff"); rect(c, x, 49 - d, 2, 2, "#3450d8");
  }
  const tela = (x: number, y: number, w: number, h: number, col: string) => {
    rect(c, x - 1, y - 1, w + 2, h + 2, "#0c0a26"); rect(c, x, y, w, h, col); rect(c, x, y, w, 1, shade(col, 0.45));
  };
  // fileira de cima
  tela(44, 56, 46, 22, "#37c25a"); text(c, "ES TU", 67, 60, "#fff", 1, "center"); text(c, "BRASIL", 67, 68, "#ffe14a", 1, "center");
  tela(96, 58, 20, 22, "#f28ab2"); disc(c, 106, 69, 8, "#3a2418"); disc(c, 106, 71, 5, "#f2c29a"); rect(c, 103, 69, 2, 2, "#111"); rect(c, 108, 69, 2, 2, "#111");
  tela(122, 58, 20, 22, "#3f36b8"); disc(c, 132, 69, 6, "#ffd23f"); disc(c, 132, 69, 3, "#3f36b8");
  tela(148, 59, 40, 20, "#a86ae0"); text(c, "ESQUECE!", 168, 66, "#fff", 1, "center");
  tela(194, 58, 46, 21, "#2ea6e8"); disc(c, 204, 68, 6, "#111"); disc(c, 204, 69, 4, "#f2c29a"); text(c, "TV TM1", 226, 66, "#fff", 1, "center");
  tela(246, 56, 30, 58, "#2b3fbe"); text(c, "COPA DO", 261, 60, "#ffd23f", 1, "center"); text(c, "MUNDO", 261, 105, "#fff", 1, "center");
  disc(c, 261, 74, 5, "#ffd23f"); rect(c, 258, 78, 7, 6, "#e8b325"); rect(c, 260, 84, 3, 9, "#ffd23f"); rect(c, 256, 93, 11, 4, "#d49a1a");
  // fileira de baixo
  tela(16, 62, 20, 24, "#e8564a"); star(c, 24, 72, "#ffe14a");
  tela(44, 86, 22, 24, "#8f7ae8"); star(c, 53, 96, "#2a1a66");
  tela(72, 86, 30, 24, "#ffd23f"); rect(c, 78, 99, 16, 6, "#1f4fd0"); rect(c, 87, 94, 7, 6, "#1f4fd0"); for (let i = 0; i < 4; i++) rect(c, 79 + i * 4, 106, 2, 2, "#1f4fd0");
  tela(108, 86, 22, 30, "#1d8f86"); rect(c, 115, 90, 8, 12, "#111"); rect(c, 118, 102, 2, 10, "#111"); text(c, "TV", 119, 93, "#fff", 1, "center");
  tela(136, 86, 34, 24, "#2f6b3a"); text(c, "O TIME", 153, 95, "#fff", 1, "center");
  tela(176, 86, 26, 24, "#37c2e8"); star(c, 180, 91, "#ffe14a"); star(c, 193, 91, "#ffe14a"); star(c, 186, 100, "#ffe14a");
  tela(208, 86, 32, 24, "#e8722a"); text(c, "RESENHA", 224, 92, "#fff", 1, "center"); text(c, "E GOL", 224, 101, "#fff", 1, "center");
  tela(284, 62, 22, 24, "#f28ab2"); tela(282, 92, 24, 22, "#ffd23f");
  // piso azul brilhante
  rect(c, 0, 150, 320, 50, "#2438d0"); rect(c, 0, 144, 320, 6, "#4a5cf0"); rect(c, 0, 150, 320, 1, "#9fb4ff");
  for (let i = 0; i < 14; i++) rect(c, (i * 53) % 320, 154 + ((i * 17) % 40), 22, 1, "#3d55ee");
  // cadeiras e bancada da casa
  for (const x of [112, 150, 204, 238]) { rect(c, x, 112, 18, 24, "#4b4763"); rect(c, x + 2, 114, 14, 3, "#6b668a"); }
  for (let x = 96; x < 268; x += 2) {
    const d = Math.round(Math.pow((x - 182) / 86, 2) * 8);
    rect(c, x, 130 - d, 2, 5, "#ffffff"); rect(c, x, 135 - d, 2, 36, x < 106 || x > 256 ? "#c9bcd8" : "#f3e6dc"); rect(c, x, 171 - d, 2, 3, "#9a86d8");
  }
  disc(c, 156, 148, 6, "#3a2418"); disc(c, 156, 150, 4, "#f2c29a");
  textOutline(c, "CASA", 188, 142, "#ffffff", "#2a1a12", 1, "center");
  textOutline(c, "CAZETV", 188, 151, "#ffffff", "#2a1a12", 1, "center");
}

// ------------------------------------------------------------ OS DONOS DA BOLA
function donos(c: Ctx, t: number) {
  // parede de tijolinho
  rect(c, 0, 0, 320, 146, "#b08a6a");
  const r = rng(13);
  for (let y = 0, l = 0; y < 146; y += 6, l++) for (let x = l % 2 ? -7 : 0; x < 320; x += 14) rect(c, x, y, 13, 5, ["#a2633f", "#8f5636", "#b0704a", "#96603f"][(r() * 4) | 0]);
  truss(c, 0, 6, 320, 14, "#4f3428");
  // mural com a foto da torcida
  rect(c, 70, 34, 150, 92, "#171310");
  const pele = ["#f2c29a", "#d99a6c", "#a86b44", "#7a4a2e"], roupa = ["#e8564a", "#2f6fd0", "#f2f2f2", "#2f9a52", "#1d1d24", "#ffd23f"], cabelo = ["#1a120c", "#4a2c18", "#c9a04a", "#9a9a9a"];
  const p = rng(77), pick = (a: string[]) => a[(p() * a.length) | 0];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) {
    const x = 73 + i * 18, y = 37 + j * 22;
    rect(c, x, y, 17, 20, pick(["#7fa8c9", "#c9b48f", "#8f9a8a", "#d8d2c8", "#6b5a7a"]));
    disc(c, x + 8, y + 8, 5, pick(cabelo)); rect(c, x + 5, y + 7, 7, 7, pick(pele));
    rect(c, x + 6, y + 9, 1, 1, "#111"); rect(c, x + 10, y + 9, 1, 1, "#111"); rect(c, x + 3, y + 15, 11, 5, pick(roupa));
  }
  rect(c, 199, 37, 17, 20, "#f2f2f2"); text(c, "I", 207, 39, "#111", 1, "center");
  rect(c, 203, 47, 3, 3, "#e0102a"); rect(c, 209, 47, 3, 3, "#e0102a"); rect(c, 203, 49, 9, 2, "#e0102a"); rect(c, 205, 51, 5, 2, "#e0102a"); rect(c, 207, 53, 1, 2, "#e0102a");
  // quadro da esquerda
  rect(c, 6, 40, 56, 72, "#efe6d2"); rect(c, 8, 42, 52, 68, "#c9551a");
  ["PRONTO", "PRA", "JOGAR", "BOLA"].forEach((s, i) => textOutline(c, s, 34, 50 + i * 14, "#fff", "#3a1c08", 1, "center"));
  // placa amarela de jogador
  for (let k = -17; k <= 17; k++) { const s = 17 - Math.abs(k); rect(c, 243 - s, 44 + k, s * 2 + 1, 1, "#f5b915"); }
  disc(c, 245, 36, 3, "#111"); rect(c, 241, 40, 6, 8, "#111"); rect(c, 236, 47, 8, 3, "#111"); rect(c, 245, 47, 3, 9, "#111"); disc(c, 236, 54, 3, "#111");
  // pôster do apresentador
  rect(c, 226, 66, 44, 58, "#f4ecd8"); rect(c, 228, 68, 40, 13, "#2b2f8f"); text(c, "CRAQUE", 248, 69, "#fff", 1, "center"); text(c, "NETO", 248, 75, "#ffd23f", 1, "center");
  for (let i = 0; i < 5; i++) star(c, 232 + i * 7, 85, "#d4a017");
  text(c, "GOOL!", 248, 98, "#c0392b", 2, "center"); disc(c, 248, 115, 5, "#111"); disc(c, 248, 115, 2, "#fff");
  // estante vermelha com troféus
  rect(c, 276, 72, 40, 74, "#c0261c"); rect(c, 279, 75, 34, 68, "#7a140e");
  for (const y of [96, 119]) rect(c, 279, y, 34, 3, "#e0453a");
  for (const [x, y] of [[286, 80], [303, 80], [294, 103], [287, 126], [304, 126]]) { rect(c, x - 3, y, 8, 5, "#ffd23f"); rect(c, x, y + 5, 2, 6, "#e8b325"); rect(c, x - 2, y + 11, 6, 3, "#b8862a"); }
  rect(c, 292, 52, 8, 16, "#9aa0ab"); rect(c, 289, 68, 14, 4, "#555a66");
  // quadra de futsal
  rect(c, 0, 146, 320, 54, "#b9b4ae"); rect(c, 0, 146, 320, 3, "#6b625c");
  for (let y = 150; y < 190; y++) { const k = Math.round((y - 150) * 0.7); rect(c, 30 - k, y, 260 + k * 2, 1, "#1d1f24"); rect(c, 30 - k, y, 2, 1, "#fff"); rect(c, 288 + k, y, 2, 1, "#fff"); }
  rect(c, 30, 150, 260, 1, "#fff"); rect(c, 3, 189, 314, 1, "#fff"); rect(c, 160, 150, 2, 40, "#fff");
  for (let a = 0; a < 80; a++) rect(c, 161 + Math.cos((a / 80) * Math.PI * 2) * 34, 168 + Math.sin((a / 80) * Math.PI * 2) * 11, 2, 1, "#fff");
  const q = Math.abs(Math.sin(t * 1.6)) * 2;
  disc(c, 118, 162 - q, 6, "#eef4ff"); disc(c, 118, 162 - q, 3, "#2f6fd0");
}
