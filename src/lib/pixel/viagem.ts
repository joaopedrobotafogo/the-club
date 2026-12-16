// Viagem para o jogo fora de casa: o avião do clube pousa no aeroporto do estado do rival e o time desce com as malas do clube.
import { type Ctx, type DrawFn, type Person, type TimeOfDay, RES, drawCrest, floorShadow, glow, hp, lightCone, mix, neve, person, rect, rng, shade, sky, text, textOutline, vignette } from "./gfx";

import { ehNatal } from "@/lib/natal";

const VW = 320, VH = 180;
type Marco = "cristo" | "estaiada" | "serra" | "gasometro" | "araucarias" | "ponte" | "farol" | "coqueiros" | "congresso" | "teatro" | "mercado" | "chapada" | "floresta" | "convento" | "dunas" | "obelisco" | "andes" | "predios";
export type Aeroporto = { nome: string; cidade: string; lugar: string; marco: Marco };

const BR: Record<string, Aeroporto> = {
  SP: { nome: "Guarulhos", cidade: "São Paulo", lugar: "SP", marco: "estaiada" },
  RJ: { nome: "Galeão", cidade: "Rio de Janeiro", lugar: "RJ", marco: "cristo" },
  MG: { nome: "Confins", cidade: "Belo Horizonte", lugar: "MG", marco: "serra" },
  RS: { nome: "Salgado Filho", cidade: "Porto Alegre", lugar: "RS", marco: "gasometro" },
  PR: { nome: "Afonso Pena", cidade: "Curitiba", lugar: "PR", marco: "araucarias" },
  SC: { nome: "Hercílio Luz", cidade: "Florianópolis", lugar: "SC", marco: "ponte" },
  BA: { nome: "Salvador", cidade: "Salvador", lugar: "BA", marco: "farol" },
  PE: { nome: "Guararapes", cidade: "Recife", lugar: "PE", marco: "coqueiros" },
  CE: { nome: "Pinto Martins", cidade: "Fortaleza", lugar: "CE", marco: "dunas" },
  GO: { nome: "Santa Genoveva", cidade: "Goiânia", lugar: "GO", marco: "predios" },
  DF: { nome: "Brasília", cidade: "Brasília", lugar: "DF", marco: "congresso" },
  AM: { nome: "Eduardo Gomes", cidade: "Manaus", lugar: "AM", marco: "teatro" },
  PA: { nome: "Val-de-Cans", cidade: "Belém", lugar: "PA", marco: "mercado" },
  MT: { nome: "Marechal Rondon", cidade: "Cuiabá", lugar: "MT", marco: "chapada" },
  MS: { nome: "Campo Grande", cidade: "Campo Grande", lugar: "MS", marco: "floresta" },
  ES: { nome: "Vitória", cidade: "Vitória", lugar: "ES", marco: "convento" },
  AL: { nome: "Zumbi dos Palmares", cidade: "Maceió", lugar: "AL", marco: "coqueiros" },
  RN: { nome: "Aluízio Alves", cidade: "Natal", lugar: "RN", marco: "dunas" },
  PB: { nome: "Castro Pinto", cidade: "João Pessoa", lugar: "PB", marco: "farol" },
  SE: { nome: "Santa Maria", cidade: "Aracaju", lugar: "SE", marco: "coqueiros" },
  PI: { nome: "Petrônio Portella", cidade: "Teresina", lugar: "PI", marco: "ponte" },
  MA: { nome: "Cunha Machado", cidade: "São Luís", lugar: "MA", marco: "dunas" },
  TO: { nome: "Palmas", cidade: "Palmas", lugar: "TO", marco: "chapada" },
  RO: { nome: "Jorge Teixeira", cidade: "Porto Velho", lugar: "RO", marco: "floresta" },
  AC: { nome: "Plácido de Castro", cidade: "Rio Branco", lugar: "AC", marco: "floresta" },
  AP: { nome: "Alberto Alcolumbre", cidade: "Macapá", lugar: "AP", marco: "floresta" },
  RR: { nome: "Boa Vista", cidade: "Boa Vista", lugar: "RR", marco: "serra" },
};
const FORA: Record<string, Aeroporto> = {
  argentina: { nome: "Ezeiza", cidade: "Buenos Aires", lugar: "Argentina", marco: "obelisco" },
  uruguai: { nome: "Carrasco", cidade: "Montevidéu", lugar: "Uruguai", marco: "farol" },
  chile: { nome: "Arturo Merino", cidade: "Santiago", lugar: "Chile", marco: "andes" },
  colombia: { nome: "El Dorado", cidade: "Bogotá", lugar: "Colômbia", marco: "andes" },
  equador: { nome: "Mariscal Sucre", cidade: "Quito", lugar: "Equador", marco: "andes" },
  peru: { nome: "Jorge Chávez", cidade: "Lima", lugar: "Peru", marco: "andes" },
  paraguai: { nome: "Silvio Pettirossi", cidade: "Assunção", lugar: "Paraguai", marco: "predios" },
  bolivia: { nome: "El Alto", cidade: "La Paz", lugar: "Bolívia", marco: "andes" },
  venezuela: { nome: "Simón Bolívar", cidade: "Caracas", lugar: "Venezuela", marco: "serra" },
};
export const ESTADOS = Object.keys(BR);
type Origem = { state?: string | null; country?: string | null; city?: string | null };
const limpa = (s?: string | null) => (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const estrangeiro = (c: Origem) => { const p = limpa(c.country); return !!p && p !== "brasil" && p !== "br" && p !== "brazil"; };
/** aeroporto onde o time desce para jogar na casa desse clube */
export function aeroportoDe(c: Origem): Aeroporto {
  if (estrangeiro(c)) return FORA[limpa(c.country)] ?? { nome: "Internacional", cidade: c.city ?? c.country ?? "", lugar: c.country ?? "", marco: "predios" };
  return BR[(c.state ?? "").trim().toUpperCase()] ?? { nome: "Aeroporto", cidade: c.city ?? "Cidade do rival", lugar: c.state ?? "BR", marco: "predios" };
}
/** só tem voo quando o rival é de outro estado (ou de outro país) */
export function precisaVoar(eu: Origem, rival: Origem) {
  if (estrangeiro(eu) || estrangeiro(rival)) return limpa(eu.country) !== limpa(rival.country);
  const a = (eu.state ?? "").trim().toUpperCase(), b = (rival.state ?? "").trim().toUpperCase();
  return !!a && !!b && a !== b;
}

/** pinta uma vez num canvas escondido; depois é só colar */
function arte(w: number, h: number, paint: (c: Ctx) => void) {
  let cv: HTMLCanvasElement | null = null;
  return () => {
    if (cv) return cv;
    cv = document.createElement("canvas"); cv.width = w * RES; cv.height = h * RES;
    const c = cv.getContext("2d")!; c.imageSmoothingEnabled = false; c.setTransform(RES, 0, 0, RES, 0, 0); paint(c);
    return cv;
  };
}
const q = (v: number) => Math.round(v * RES) / RES;
const cola = (c: Ctx, cv: HTMLCanvasElement, x: number, y: number) => c.drawImage(cv, q(x), q(y), cv.width / RES, cv.height / RES);
const ease = (k: number) => { const z = Math.max(0, Math.min(1, k)); return z * z * (3 - 2 * z); };

// ------------------------------------------------------------ HORIZONTE DE CADA ESTADO
const HW = 400, HH = 84;   // a base fica em y = HH
function morro(c: Ctx, cx: number, w: number, h: number, col: string, pot = 1.6) {
  for (let x = -w / 2; x < w / 2; x += 0.5) { const k = 1 - Math.pow(Math.abs(x) / (w / 2), pot); const t = h * k + Math.sin(x * 0.5 + cx) * 0.7; if (t > 0) { rect(c, cx + x, HH - t, 0.5, t, col); rect(c, cx + x, HH - t, 0.5, 1, shade(col, 0.16)); } }
}
function coqueiro(c: Ctx, x: number, h: number, col: string) {
  for (let j = 0; j < h; j += 0.5) rect(c, x + Math.sin(j / 9) * 1.5, HH - j, 1.5, 0.5, shade(col, -0.15));
  const tx = x + Math.sin(h / 9) * 1.5;
  for (const [dx, dy] of [[-1, 0.15], [1, 0.15], [-0.8, -0.5], [0.8, -0.5], [0.1, -0.9]]) for (let k = 0; k < 8; k += 0.5) rect(c, tx + dx * k, HH - h + dy * k + k * k * 0.07, 1.5, 1, k % 2 ? col : shade(col, 0.18));
}
function horizonte(marco: Marco, tod: TimeOfDay) {
  return arte(HW, HH, (c) => {
    const noite = tod === "noite" || tod === "madrugada", tarde = tod === "tarde";
    const longe = noite ? "#1c2850" : tarde ? "#7a4a78" : "#7fb0d4", meio = noite ? "#16203f" : tarde ? "#5b3763" : "#5f93b8";
    const verde = noite ? "#17332f" : tarde ? "#3d4a44" : "#4d8f5a", claro = noite ? "#8f9bc4" : tarde ? "#f0c7a0" : "#f2f5f8", agua = noite ? "#1a3a66" : tarde ? "#c97b6a" : "#58a9d8";
    const r = rng(marco.length * 97 + marco.charCodeAt(0));
    const predios = (a: number, b: number, hmax: number, col: string) => {
      for (let x = a; x < b;) { const w = 7 + Math.floor(r() * 10), h = hmax * (0.35 + r() * 0.65); rect(c, x, HH - h, w, h, col); rect(c, x, HH - h, w, 0.5, shade(col, 0.25)); rect(c, x, HH - h, 0.5, h, shade(col, 0.15)); rect(c, x + w - 1, HH - h, 1, h, shade(col, -0.15));
        if (r() < 0.3) rect(c, x + w / 2, HH - h - 5, 0.5, 5, col);
        for (let j = 2; j < h - 2; j += 3) for (let i = 1.5; i < w - 2; i += 2.5) if (r() < (noite ? 0.45 : 0.6)) rect(c, x + i, HH - h + j, 1, 1.5, noite ? (r() < 0.8 ? "#ffd98a" : "#bfe2ff") : shade(col, 0.22));
        x += w + (r() < 0.3 ? 2 : 0); }
    };
    if (marco === "cristo") {
      morro(c, 60, 150, 32, longe); morro(c, 150, 120, 58, meio, 1.2); morro(c, 330, 46, 50, meio, 3); morro(c, 290, 56, 22, meio, 2.4); predios(0, 250, 20, longe);
      for (let j = 0; j < 12; j += 0.5) rect(c, 149 + (j < 2 ? 0.5 : 0), 14 + j, j < 2 ? 2 : 3, 0.5, claro); rect(c, 143, 17, 15, 1.5, claro); rect(c, 148, 26, 5, 2, shade(claro, -0.2)); if (noite) glow(c, 150, 20, 16, "#fff3c4", 0.4);
      for (let k = 0; k < 46; k++) hp(c, 284 + k, 63 - Math.round(k * 0.62) * 1, shade(meio, -0.3)); rect(c, 305, 47, 4, 2.5, "#e23b3b"); rect(c, 0, HH - 7, HW, 7, agua); for (let k = 0; k < 40; k++) rect(c, r() * HW, HH - 6 + r() * 5, 5, 0.5, shade(agua, 0.25));
    } else if (marco === "estaiada") {
      predios(0, HW, 38, longe); predios(0, 190, 50, meio); predios(270, HW, 54, meio);
      for (const s of [-1, 1]) for (let j = 0; j < 62; j += 0.5) rect(c, 230 + s * (2 + Math.abs(j - 30) * 0.28), HH - j, 2, 0.5, claro); for (let k = 0; k < 12; k++) for (let j = 0; j < 40; j++) { const z = j / 40; hp(c, 230 - (8 + k * 4) * z, 26 + k * 1.5 + z * (44 - k * 1.5), "#f2c230"); hp(c, 230 + (8 + k * 4) * z, 26 + k * 1.5 + z * (44 - k * 1.5), "#f2c230"); } rect(c, 168, 70, 124, 2.5, claro);
    } else if (marco === "serra") { morro(c, 80, 220, 44, longe); morro(c, 240, 240, 54, longe, 1.3); morro(c, 350, 170, 38, meio); morro(c, 130, 190, 28, verde); predios(150, 290, 26, meio);
      for (let k = 0; k < 4; k++) for (let x = -7; x < 7; x += 0.5) { const h = (k === 0 ? 22 : 13) * Math.sqrt(1 - Math.pow(x / 7, 2)); rect(c, 316 + k * 13 + x, HH - h, 0.5, h, k % 2 ? claro : shade(claro, -0.1)); } rect(c, 302, HH - 30, 3, 30, claro);
    } else if (marco === "gasometro") { morro(c, 300, 260, 20, longe); predios(0, 200, 38, longe); predios(250, HW, 26, longe); rect(c, 205, HH - 26, 44, 19, claro); for (let k = 0; k < 8; k++) rect(c, 208 + k * 5, HH - 22, 3, 10, noite ? "#ffd98a" : shade(claro, -0.3)); rect(c, 236, HH - 64, 6, 45, claro); rect(c, 236, HH - 64, 6, 2, shade(claro, -0.3)); rect(c, 0, HH - 7, HW, 7, agua); for (let k = 0; k < 40; k++) rect(c, r() * HW, HH - 6 + r() * 5, 6, 0.5, shade(agua, 0.25));
    } else if (marco === "araucarias") { morro(c, 120, 260, 22, longe); predios(90, 320, 40, longe); for (let k = 0; k < 14; k++) { const x = 8 + k * 29 + r() * 8, h = 26 + r() * 16; rect(c, x, HH - h, 1.5, h, shade(verde, -0.35)); for (let a = 0; a < 3; a++) { const w = 18 - a * 5, y = HH - h + a * 4 - 2; rect(c, x + 0.5 - w / 2, y, w, 2, verde); rect(c, x - w / 2 - 1, y - 1, 3, 1.5, verde); rect(c, x + w / 2 - 1, y - 1, 3, 1.5, verde); rect(c, x - w / 2, y, w, 0.5, shade(verde, 0.2)); } }
    } else if (marco === "ponte") { morro(c, 60, 200, 36, meio); morro(c, 350, 190, 42, meio); predios(0, 110, 26, longe); predios(300, HW, 24, longe); rect(c, 0, HH - 12, HW, 12, agua); for (const x of [140, 250]) { rect(c, x, 22, 3, 54, claro); rect(c, x + 6, 22, 3, 54, claro); for (let j = 24; j < 72; j += 6) rect(c, x, j, 9, 1, claro); } for (let x = 84; x < 310; x += 0.5) { const k = x < 144 ? (144 - x) / 60 : x > 254 ? (x - 254) / 56 : 0; const y = k ? 24 + k * 36 : 24 + (1 - Math.pow((x - 199) / 55, 2)) * 26; rect(c, x, y, 0.5, 1, claro); if (Math.round(x * 2) % 10 === 0) rect(c, x, y, 0.5, Math.max(0, 61 - y), claro); } rect(c, 80, 61, 234, 2.5, claro);
    } else if (marco === "farol" || marco === "coqueiros" || marco === "dunas" || marco === "convento") {
      predios(0, 170, marco === "dunas" ? 24 : 36, longe); predios(marco === "farol" ? 270 : 220, HW, 30, longe);
      if (marco === "dunas") { const areia = noite ? "#5a5670" : tarde ? "#e0a070" : "#f0dca8"; morro(c, 210, 200, 24, shade(areia, -0.08), 1.8); morro(c, 320, 190, 32, areia, 1.7); }
      if (marco === "convento") { morro(c, 220, 130, 48, verde, 2.2); rect(c, 206, HH - 60, 28, 13, claro); rect(c, 214, HH - 67, 8, 20, claro); for (let j = 0; j < 4; j += 0.5) rect(c, 213 + j, HH - 71 + j, 10 - j * 2, 0.5, "#b5452a"); for (let k = 0; k < 4; k++) rect(c, 208 + k * 7, HH - 56, 2, 4, noite ? "#ffd98a" : "#5f93b8"); }
      if (marco === "farol") { morro(c, 220, 70, 14, verde, 3); for (let j = 0; j < 36; j += 0.5) { const w = 6 + j * 0.12; rect(c, 220 - w / 2, HH - 50 + j, w, 0.5, Math.floor(j / 6) % 2 ? "#1a1424" : claro); } rect(c, 216, HH - 56, 8, 6, "#fde68a"); rect(c, 215, HH - 58, 10, 2, "#b91c1c"); glow(c, 220, HH - 53, noite ? 30 : 12, "#fff3c4", 0.4); }
      rect(c, 0, HH - 9, HW, 9, agua); for (let k = 0; k < 46; k++) rect(c, r() * HW, HH - 8 + r() * 7, 6, 0.5, shade(agua, 0.28)); for (let k = 0; k < (marco === "convento" ? 5 : 13); k++) coqueiro(c, 12 + k * 31 + r() * 8, 20 + r() * 16, verde);
      if (marco === "dunas") { for (const x of [120, 260]) { rect(c, x, HH - 8, 14, 2, "#7b4a2a"); for (let j = 0; j < 14; j += 0.5) rect(c, x + 7, HH - 22 + j, j * 0.7, 0.5, claro); } }
    } else if (marco === "congresso") { predios(0, 130, 16, longe); predios(300, HW, 16, longe); rect(c, 150, HH - 14, 120, 10, claro); for (let k = 0; k < 20; k++) rect(c, 153 + k * 6, HH - 11, 3, 6, noite ? "#ffd98a" : "#8fb3cc"); for (const x of [204, 212]) { rect(c, x, HH - 58, 6, 46, claro); for (let j = 0; j < 42; j += 3) rect(c, x + 1, HH - 55 + j, 4, 1, noite ? "#ffd98a" : "#8fb3cc"); } rect(c, 209, HH - 36, 4, 4, claro); for (let j = 0; j < 8; j += 0.5) { const w = 26 * Math.sqrt(1 - Math.pow(1 - j / 8, 2)); rect(c, 178 - w / 2, HH - 22 + j, w, 0.5, claro); const u = 26 * Math.sqrt(1 - Math.pow(j / 8, 2)); rect(c, 244 - u / 2, HH - 22 + j, u, 0.5, claro); } rect(c, 0, HH - 4, HW, 4, verde);
    } else if (marco === "teatro") { for (let k = 0; k < 60; k++) morro(c, r() * HW, 30 + r() * 30, 14 + r() * 14, k % 2 ? verde : shade(verde, -0.12), 2); rect(c, 168, HH - 28, 76, 26, noite ? "#a86a7a" : "#e59aa8"); for (let k = 0; k < 10; k++) rect(c, 172 + k * 7, HH - 24, 3, 18, claro); rect(c, 166, HH - 30, 80, 2.5, claro); for (let j = 0; j < 18; j += 0.5) { const w = 34 * Math.sqrt(1 - Math.pow(1 - j / 18, 2)); rect(c, 206 - w / 2, HH - 48 + j, w, 0.5, ["#15803d", "#facc15", "#1d4ed8"][Math.floor(j / 1.5) % 3]); } rect(c, 205.5, HH - 53, 1, 5, claro);
    } else if (marco === "mercado") { predios(0, 130, 40, longe); predios(280, HW, 36, longe); rect(c, 150, HH - 24, 110, 18, noite ? "#34507a" : "#4f86b8"); for (const x of [148, 252]) { rect(c, x, HH - 38, 11, 32, noite ? "#3f5f8c" : "#5f9acb"); for (let j = 0; j < 14; j += 0.5) rect(c, x + 5.5 - j * 0.4, HH - 52 + j, j * 0.8, 0.5, claro); } for (let k = 0; k < 14; k++) rect(c, 163 + k * 6.3, HH - 20, 3, 10, noite ? "#ffd98a" : claro); rect(c, 0, HH - 7, HW, 7, noite ? "#2b3348" : "#a58a5a"); for (let k = 0; k < 5; k++) { rect(c, 30 + k * 76, HH - 8, 16, 2.5, "#7b3f1d"); rect(c, 37 + k * 76, HH - 20, 0.5, 12, "#5a3a20"); }
    } else if (marco === "chapada") { const pedra = noite ? "#4a2f45" : tarde ? "#a04a3a" : "#c9744a"; for (const [x, w, h] of [[20, 110, 46], [150, 70, 34], [240, 130, 54], [350, 60, 30]]) { for (let i = 0; i < w; i += 0.5) { const t = h - Math.max(0, 6 - i) * 2 - Math.max(0, i - w + 6) * 2 + Math.sin(i * 0.4) * 0.8; rect(c, x + i, HH - t, 0.5, t, pedra); rect(c, x + i, HH - t, 0.5, 2, verde); } for (let j = 8; j < h; j += 7) rect(c, x + 3, HH - h + j, w - 6, 1, shade(pedra, -0.15)); } for (let k = 0; k < 30; k++) morro(c, r() * HW, 24, 8 + r() * 6, verde, 2);
    } else if (marco === "floresta") { for (let k = 0; k < 90; k++) morro(c, r() * HW, 22 + r() * 26, 14 + r() * 22, [verde, shade(verde, -0.12), shade(verde, 0.1)][k % 3], 2.2); rect(c, 0, HH - 5, HW, 5, agua); predios(150, 240, 24, longe);
    } else if (marco === "obelisco") { predios(0, 190, 42, longe); predios(230, HW, 46, longe); for (let j = 0; j < 68; j += 0.5) { const w = j < 6 ? j * 1.2 : 7 + j * 0.03; rect(c, 210 - w / 2, HH - 68 + j, w, 0.5, claro); } rect(c, 211, HH - 62, 2.5, 62, shade(claro, -0.12));
    } else if (marco === "andes") { for (const [x, w, h] of [[40, 160, 66], [150, 180, 78], [270, 170, 70], [370, 150, 62]]) { for (let i = -w / 2; i < w / 2; i += 0.5) { const t = h * (1 - Math.abs(i) / (w / 2)) + Math.sin(i * 0.7) * 2; if (t <= 0) continue; rect(c, x + i, HH - t, 0.5, t, i > 0 ? longe : shade(longe, 0.1)); const n = t - h * 0.55 + Math.sin(i * 1.3) * 3; if (n > 0) rect(c, x + i, HH - t, 0.5, n, i > 0 ? shade("#ffffff", -0.14) : "#ffffff"); } } predios(0, HW, 24, meio);
    } else { morro(c, 200, 400, 18, longe); predios(0, HW, 42, longe); predios(60, 330, 30, meio); }
    for (let x = 0; x < HW; x += 6) rect(c, x, HH - 2 - r() * 2, 7, 5, shade(verde, -0.2));
  });
}

// ------------------------------------------------------------ AVIÃO DO CLUBE (de lado, nariz para a direita)
type Cores = { p: string; s: string };
const escuro = (h: string) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 70; };
/** S = tamanho. A imagem tem 160*S de largura; o chão (roda) fica em y = 64*S */
function aviao(S: number, cor: Cores, tag: string, tod: TimeOfDay, porta: boolean) {
  const W = 160 * S, H = 66 * S, R = (c: Ctx, x: number, y: number, w: number, h: number, k: string) => rect(c, x * S, y * S, w * S, h * S, k);
  const noite = tod === "noite" || tod === "madrugada", st = 0.5 / S;
  const base = noite ? "#cdd5e4" : "#f8fafc", p = cor.p, s = cor.s === "#ffffff" && !escuro(cor.p) ? "#1a1424" : cor.s;
  const top = 32, h = 20, nose = 156, OUT = "#1a1424";
  const borda = (j: number): [number, number] => {
    const k = (j - h * 0.52) / (h * 0.52);
    return [j > h * 0.4 ? 8 + Math.pow((j - h * 0.4) / (h * 0.6), 1.3) * 44 : 6 + (h * 0.4 - j) * 0.3, nose - 20 * (1 - Math.sqrt(Math.max(0, 1 - k * k)))];
  };
  return arte(W, H, (c) => {
    // leme (cor do clube, com faixa da segunda cor)
    for (let j = 0; j < 27; j += st) { const a = 3 + j * 0.12, b = 15 + j * 0.8; R(c, a - 0.5, top - 25 + j, b - a + 1, st, OUT); R(c, a, top - 25 + j, b - a, st, j < 1 ? shade(p, 0.3) : j > 12 && j < 17 ? s : shade(p, j > 20 ? -0.12 : 0)); }
    // asa de trás (longe)
    for (let j = 0; j < 9; j += st) R(c, 78 - j * 1.6, top + 6 - j, 18 - j, st, "#8d99ab");
    // corpo
    for (let j = -0.5; j < h + 0.5; j += st) { const [a, b] = borda(Math.max(0, Math.min(h, j))); R(c, a - 0.6, top + j, b - a + 1.2, st, OUT); }
    for (let j = 0; j < h; j += st) {
      const [a, b] = borda(j);
      const k = j < 1.2 ? "#ffffff" : j < 11 ? base : j < 12.4 ? s : j < 16 ? p : shade(p, -0.22);
      R(c, a, top + j, b - a, st, noite && j < 1.2 ? "#e6ecf6" : k);
    }
    // profundor
    for (let j = 0; j < 4; j += st) R(c, 4 + j * 1.6, top + 4 + j, 20 - j * 2.4, st, j < 0.6 ? "#e8edf5" : "#aab4c4");
    // janelas
    for (let x = 34; x < 126; x += 4.5) { if (porta && x > 111) continue; R(c, x, top + 5, 2.4, 3.2, OUT); R(c, x + 0.4, top + 5.4, 1.6, 2.4, noite ? "#ffdf95" : "#3a6a96"); if (!noite) R(c, x + 0.4, top + 5.4, 0.6, 1, "#bfe2f8"); }
    // cabine de comando
    for (let j = 0; j < 5; j += st) R(c, 141 + j * 0.4, top + 3 + j, 9 + j * 0.7, st, OUT); for (let j = 0.6; j < 4.4; j += st) R(c, 141.8 + j * 0.4, top + 3 + j, 7.4 + j * 0.7, st, j < 2 ? "#a9d6f2" : "#4e86b5"); R(c, 146, top + 3, 0.6, 5, OUT);
    // portas
    R(c, 30, top + 4, 5, 9, shade(base, -0.18)); R(c, 30.5, top + 4.5, 4, 8, base);
    if (porta) { R(c, 116, top + 2.6, 10, 14.4, OUT); R(c, 117, top + 3.4, 8, 13.6, "#3a2c22"); R(c, 117, top + 3.4, 8, 3, "#ffdf95"); R(c, 126, top + 2.6, 2, 14, shade(base, -0.15)); }
    else { R(c, 117, top + 3.4, 7, 11, shade(base, -0.18)); R(c, 117.5, top + 4, 6, 10, base); }
    // nome do clube na fuselagem
    if (porta) text(c, tag, 96 * S, (top + 0.4) * S + 1.2, p.toLowerCase() === "#ffffff" ? "#1a1424" : p, 1, "center");
    // asa da frente e turbina
    for (let j = 0; j < 13; j += st) { R(c, 60 - j * 1.9 - 0.5, top + 12 + j, 32 - j * 1.35 + 1, st, OUT); R(c, 60 - j * 1.9, top + 12 + j, 32 - j * 1.35, st, j < 1 ? "#f1f5f9" : j < 6 ? "#c3ccd9" : "#a4afbf"); } R(c, 35, top + 23, 4, 2, p);
    for (let j = 0; j < 8; j += st) { const k = Math.sqrt(1 - Math.pow((j - 4) / 4.3, 2)); R(c, 73 - 0.5, top + 16 + j, 19 * (0.75 + k * 0.25) + 1, st, OUT); R(c, 73, top + 16 + j, 19 * (0.75 + k * 0.25), st, j < 1.5 ? shade(p, 0.35) : j > 6 ? shade(p, -0.3) : p); } R(c, 89, top + 17, 3, 6, "#e5e7eb"); R(c, 90.5, top + 17.6, 1.2, 4.8, OUT);
    // trem de pouso
    for (const x of [66, 134]) { R(c, x + 2, top + h - 1, 1.6, 9, "#6b7280"); for (const d of x === 66 ? [0, 5.5] : [0.5]) { R(c, x + d - 0.5, 64 - 5.4, 5.4, 5.4, OUT); R(c, x + d + 1.4, 64 - 3.6, 1.8, 1.8, "#cbd5e1"); } }
  });
}

// ------------------------------------------------------------ MALA DO CLUBE
function mala(c: Ctx, x: number, y: number, cor: Cores, crest: string | null | undefined, tag: string, tipo: number, t: number, naMao: boolean) {
  const s = cor.s.toLowerCase() === cor.p.toLowerCase() ? "#ffffff" : cor.s;
  if (tipo === 1) {   // bolsa esportiva
    const yy = y - 10; rect(c, x - 8.5, yy, 17, 8.5, "#1a1424"); rect(c, x - 8, yy + 0.5, 16, 7.5, cor.p); rect(c, x - 8, yy + 0.5, 16, 1, shade(cor.p, 0.3)); rect(c, x - 8, yy + 6, 16, 2, shade(cor.p, -0.25)); rect(c, x - 6, yy + 0.5, 1.5, 7.5, s); rect(c, x + 4.5, yy + 0.5, 1.5, 7.5, s);
    for (let k = -4; k <= 4; k += 0.5) hp(c, x + k, yy - 2.5 + Math.abs(k) * 0.6, "#1a1424");
    if (!drawCrest(c, crest, x, yy + 4.2, 6)) text(c, tag.slice(0, 1), x, yy + 2, s, 1, "center");
    return;
  }
  const yy = y - 15 - (naMao ? 3 : 0);   // mala de rodinha
  rect(c, x - 1, yy - 6, 0.5, 6, "#9aa3b2"); rect(c, x + 3, yy - 6, 0.5, 6, "#9aa3b2"); rect(c, x - 1.5, yy - 6.5, 5.5, 1, "#1a1424");
  rect(c, x - 5.5, yy, 13, 14, "#1a1424"); rect(c, x - 5, yy + 0.5, 12, 13, cor.p); rect(c, x - 5, yy + 0.5, 12, 1, shade(cor.p, 0.32)); rect(c, x - 5, yy + 0.5, 0.5, 13, shade(cor.p, 0.2)); rect(c, x + 6, yy + 1, 1, 12.5, shade(cor.p, -0.28)); rect(c, x - 5, yy + 11, 12, 1, s);
  for (const k of [-3, 4]) rect(c, x + k, yy + 2, 0.5, 8, shade(cor.p, -0.18));
  if (!drawCrest(c, crest, x + 1, yy + 6, 8)) text(c, tag.slice(0, 1), x + 1.5, yy + 4, s, 1, "center");
  for (const k of [-4, 4]) { rect(c, x + k, yy + 13.5, 2, 2, "#1a1424"); if (!naMao && Math.floor(t * 12) % 2) hp(c, x + k + 0.5, yy + 14, "#9aa3b2"); }
}

// ------------------------------------------------------------ A CENA
export const VIAGEM_DESCE = 6.4;    // quando corta para o desembarque
const SAI = 7.4, INTERVALO = 1.05, VEL = 34;
export const viagemDura = (n: number) => SAI + (n - 1) * INTERVALO + 8;
export function drawViagem(o: { aero: Aeroporto; tod: TimeOfDay; colors: Cores; tag: string; crest?: string | null; time: Person[]; eu?: number }): DrawFn {
  const { aero, tod, colors, tag, crest } = o;
  const noite = tod === "noite" || tod === "madrugada";
  const chao = noite ? "#2c3346" : tod === "tarde" ? "#6b5f6e" : "#8a929e", grama = noite ? "#1b3a2c" : tod === "tarde" ? "#5d6b3a" : "#5da04c", neva = ehNatal(), gramado = neva ? mix(grama, "#eef5fc", 0.75) : grama;
  const fundo = horizonte(aero.marco, tod), voando = aviao(0.95, colors, tag, tod, false), parado = aviao(1.75, colors, tag, tod, true);
  const POUSO = 2.9, PISTA = 146;
  const nuvens = Array.from({ length: 6 }, (_, i) => ({ x: i * 67, y: 12 + ((i * 29) % 38), w: 20 + ((i * 13) % 22) }));
  const anda = (t: number) => (t < POUSO ? t * 130 : POUSO * 130 + (() => { const k = Math.min(3.4, t - POUSO); return 130 * k - (k * k * 106) / 6.8; })());

  const torre = arte(46, 84, (c) => {
    rect(c, 16, 24, 14, 60, "#1a1424"); rect(c, 16.5, 24, 13, 60, noite ? "#7f8aa6" : "#e6eaf0"); rect(c, 26, 24, 3.5, 60, noite ? "#646f8c" : "#c4ccd8"); for (let j = 34; j < 80; j += 10) rect(c, 20, j, 3, 4, noite ? "#ffdf95" : "#6f93b3");
    rect(c, 8, 10, 30, 14, "#1a1424"); for (let j = 0; j < 9; j += 0.5) rect(c, 9 + j * 0.3, 11 + j, 28 - j * 0.6, 0.5, noite ? mix("#ffe9ad", "#d99a4e", j / 9) : mix("#bfe8ff", "#4f86b0", j / 9)); for (const x of [15, 22.5, 30]) rect(c, x, 11, 0.5, 9, "#1a1424"); rect(c, 10, 20, 26, 3.5, colors.p === "#ffffff" ? "#cbd5e1" : "#cbd5e1"); rect(c, 6, 8, 34, 2.5, "#4b5563"); rect(c, 22.5, 0, 1, 8, "#9aa3b2");
  });
  const predioTerminal = (perto: boolean) => arte(196, 92, (c) => {
    const parede = noite ? "#56617e" : "#dfe5ec";
    rect(c, 0, 24, 196, 68, "#1a1424"); rect(c, 0.5, 24.5, 195, 67.5, parede); for (let x = 0; x < 196; x += 0.5) rect(c, x, 17 + Math.sin((x / 196) * Math.PI * 3) * 3.5, 0.5, 9, "#1a1424"); for (let x = 0; x < 196; x += 0.5) { const y = 17.5 + Math.sin((x / 196) * Math.PI * 3) * 3.5; rect(c, x, y, 0.5, 7, noite ? "#8793b4" : "#f8fafc"); rect(c, x, y + 5, 0.5, 2, noite ? "#5f6a8a" : "#b6c0cd"); }
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { const x = 5 + i * 15.8, y = 45 + j * 21; rect(c, x, y, 14, 19, "#1a1424"); for (let k = 0; k < 18; k += 0.5) rect(c, x + 0.5, y + 0.5 + k, 13, 0.5, noite ? mix("#ffe9ad", "#c9853f", k / 18) : mix("#c9ecff", "#5b96c2", k / 18)); for (let k = 0; k < 7; k += 0.5) hp(c, x + 2 + k, y + 11 - k, noite ? "#fff7dd" : "#f2fbff"); rect(c, x + 7, y + 0.5, 0.5, 18, "#4b5563"); if ((i + j) % 3 === 0) { rect(c, x + 3, y + 11, 3, 7.5, noite ? "#3b2a1a" : "#34506e"); rect(c, x + 3.5, y + 9, 2, 2, noite ? "#3b2a1a" : "#34506e"); } }
    const nome = `AEROPORTO ${aero.nome === "Aeroporto" ? "" : aero.nome}`.trim(), w = Math.max(96, nome.length * 4 + 14); rect(c, 98 - w / 2, 27, w, 17, "#0b1222"); rect(c, 98 - w / 2 + 1, 28, w - 2, 15, "#12305c"); if (perto) { text(c, nome, 98, 30, "#ffffff", 1, "center"); text(c, `${aero.cidade} - ${aero.lugar}`, 98, 37, "#ffd166", 1, "center"); }
    else { rect(c, 98 - w / 2 + 8, 31, w - 16, 3, "#ffffff"); rect(c, 98 - w / 2 + 14, 37, w - 28, 3, "#ffd166"); }
  });
  const terminal = predioTerminal(true), terminalLonge = predioTerminal(false);
  // escada encostada na porta: o patamar fica na soleira (y 126 na tela) e os degraus descem até o pátio
  const escada = arte(66, 44, (c) => {
    const degrau = noite ? "#5c6780" : "#94a0b2";
    rect(c, 9, 8, 3, 26, "#4b5563"); rect(c, 30, 20, 3, 14, "#4b5563");                                   // colunas
    rect(c, 1, 6, 19, 3, "#1a1424"); rect(c, 1.5, 6.5, 18, 1, "#e5e7eb"); rect(c, 1.5, 7.5, 18, 1, degrau);  // patamar
    for (let k = 0; k < 8; k++) { const x = 18 + k * 5, y = 8 + k * 3.4; rect(c, x, y, 6, 2, "#1a1424"); rect(c, x, y, 5.5, 1, "#e5e7eb"); rect(c, x, y + 1, 5.5, 3, degrau); }
    // corrimão na cor do clube: reto no patamar e descendo junto dos degraus
    for (let x = 1; x < 19; x += 0.5) { rect(c, x, 0, 0.5, 1.5, "#1a1424"); rect(c, x, 0.3, 0.5, 0.8, colors.p); }
    for (let k = 0; k < 40; k += 0.5) { rect(c, 19 + k, 0.3 + k * 0.68, 0.5, 1.5, "#1a1424"); rect(c, 19 + k, 0.6 + k * 0.68, 0.5, 0.8, colors.p); }
    for (const [x, y] of [[1, 1], [10, 1], [19, 1], [33, 10], [47, 19.5]]) rect(c, x, y, 1, 6, "#1a1424");
    rect(c, 4, 33, 56, 4, "#1a1424"); rect(c, 4.5, 33.5, 55, 2.5, "#f2c230"); for (const x of [8, 48]) { rect(c, x, 35, 7, 7, "#1a1424"); rect(c, x + 2.5, 37.5, 2, 2, "#cbd5e1"); }
  });
  const onibus = arte(92, 58, (c) => {
    rect(c, 0, 2, 92, 48, "#1a1424"); rect(c, 0.5, 2.5, 91, 47, colors.p); rect(c, 0.5, 2.5, 91, 1.5, shade(colors.p, 0.35)); rect(c, 0.5, 33, 91, 3, colors.s); rect(c, 0.5, 44, 91, 5.5, shade(colors.p, -0.3));
    rect(c, 22, 8, 70, 17, "#1a1424"); for (let k = 0; k < 5; k++) { for (let j = 0; j < 15; j += 0.5) rect(c, 23 + k * 14, 9 + j, 13, 0.5, noite ? mix("#ffe1a0", "#a8672e", j / 15) : mix("#9fd0ee", "#2f5878", j / 15)); for (let j = 0; j < 6; j += 0.5) hp(c, 25 + k * 14 + j, 17 - j, "#e8f6ff"); }
    rect(c, 4, 7, 14, 42, "#1a1424"); rect(c, 5, 8, 12, 40, "#2b2230"); rect(c, 5, 8, 12, 5, "#ffdf95"); rect(c, 5, 42, 12, 3, "#4b5563"); text(c, tag.slice(0, 11), 43, 27.5, colors.s, 1, "center");
    for (const x of [26, 70]) { rect(c, x, 43, 15, 15, "#1a1424"); rect(c, x + 4, 47, 7, 7, "#9aa3b2"); rect(c, x + 6, 49, 3, 3, "#f1f5f9"); } rect(c, 0, 36, 2, 5, "#fde68a");
  });

  const pouso = (c: Ctx, t: number) => {
    const s = anda(t);
    sky(c, VW, 112, tod);
    if (noite) { rect(c, 262, 16, 10, 10, "#f5f1d8"); rect(c, 265, 16, 7, 7, "#0f1838"); } else { const sy = tod === "tarde" ? 74 : 18; glow(c, 262, sy, 34, tod === "tarde" ? "#ffd08a" : "#fff3c4", 0.35); for (let j = -8; j < 8; j += 0.5) { const w = 16 * Math.sqrt(1 - (j / 8) ** 2); rect(c, 262 - w / 2, sy + j, w, 0.5, tod === "tarde" ? "#ffe0a3" : "#fffbe6"); } }
    for (const n of nuvens) { const x = ((n.x - s * 0.04) % 400 + 400) % 400 - 40, k = noite ? "#26335e" : tod === "tarde" ? "#f0a98c" : "#ffffff"; rect(c, x, n.y, n.w, 3, k); rect(c, x + 4, n.y - 2, n.w * 0.6, 3, k); rect(c, x + 2, n.y + 3, n.w - 6, 1, shade(k, -0.08)); }
    const hx = -(s * 0.1) - 4; cola(c, fundo(), hx, 112 - HH); if (hx + HW < VW) cola(c, fundo(), hx + HW, 112 - HH);
    // gramado, torre, terminal ao longe
    rect(c, 0, 111, VW, 20, gramado); rect(c, 0, 111, VW, 1, shade(gramado, 0.18)); for (let k = 0; k < 60; k++) { const x = ((k * 47 - s * 0.6) % 340 + 340) % 340 - 10; rect(c, x, 114 + (k * 7) % 15, 2, 1, shade(gramado, k % 2 ? 0.14 : -0.14)); }
    cola(c, torre(), 370 - s * 0.45, 34); c.save(); c.globalAlpha = 1; c.drawImage(terminalLonge(), q(430 - s * 0.45), 62, 118, 56); c.restore();
    for (let k = 0; k < 9; k++) { const x = ((k * 44 - s * 0.8) % 396 + 396) % 396 - 30; rect(c, x, 127, 5, 4, "#1a1424"); rect(c, x + 0.5, 127.5, 4, 3, k % 2 ? "#f2c230" : "#e23b3b"); }
    // pista
    rect(c, 0, 131, VW, 49, noite ? "#1d2230" : "#4b5059"); rect(c, 0, 131, VW, 1.5, "#f1f5f9"); for (let k = 0; k < 90; k++) { const x = ((k * 61 - s * (1 + (k % 5) * 0.06)) % 330 + 330) % 330 - 4; rect(c, x, 134 + (k * 11) % 44, 3, 0.5, noite ? "#2b3346" : "#5c626d"); }
    for (let k = 0; k < 8; k++) { const x = ((k * 56 - s * 1.1) % 448 + 448) % 448 - 60; rect(c, x, 158, 32, 3.5, "#f1f5f9"); }
    for (let k = 0; k < 14; k++) { const x = ((k * 28 - s) % 392 + 392) % 392 - 30; rect(c, x, 132, 2, 2, "#fff7d6"); glow(c, x + 1, 132.5, noite ? 11 : 4, k % 2 ? "#fde68a" : "#a7f3d0", noite ? 0.5 : 0.25); }
    // avião: vem de cima, encosta e freia
    const d = Math.min(1, t / POUSO), alt = t < POUSO ? Math.pow(1 - d, 1.55) * 96 : 0, pula = t > POUSO && t < POUSO + 0.5 ? Math.sin(((t - POUSO) / 0.5) * Math.PI) * 2 : 0;
    const x = t < POUSO ? -150 + ease(d * 0.94) * 222 : 70.5 + ease((t - POUSO) / 3.4) * 26, y = PISTA - 61 - alt - pula;
    const incl = t < POUSO ? 0.11 - d * 0.02 : 0.09 * Math.max(0, 1 - (t - POUSO) / 0.9);
    c.save(); c.globalAlpha = 0.32 * (1 - alt / 130); rect(c, x + 14 + alt * 0.2, PISTA - 1 + 1, 132, 2, "#000"); rect(c, x + 40, PISTA + 2, 70, 1.5, "#000"); c.restore();
    const cv = voando(), n = Math.ceil(cv.width / 8);
    for (let i = 0; i < n; i++) { const sx = i * 8, dy = q(((sx / RES - 66) * -incl)); c.drawImage(cv, sx, 0, 8, cv.height, q(x) + sx / RES, q(y + dy), 8 / RES, cv.height / RES); }
    // luzes: farol no nariz, asa e cauda piscando
    if (Math.floor(t * 3) % 2) { glow(c, x + 8, y + 8 + incl * 60, 9, "#ff4d4d", 0.6); glow(c, x + 36, y + 53, 7, "#4dff88", 0.5); } if (noite) lightCone(c, x + 148, y + 44 - incl * 80, 5, 46, 26, "#fff7d6", 0.16);
    // fumaça dos pneus
    for (let k = 0; k < 22; k++) { const z = t - POUSO - (k % 7) * 0.05; if (z < 0 || z > 1.5) continue; const w = 3 + z * 9; c.save(); c.globalAlpha = 0.6 * (1 - z / 1.5); rect(c, 136 - z * (70 + (k * 13) % 60) + (k * 7) % 12, PISTA - 3 - z * (5 + (k * 5) % 12), w, w * 0.55, k % 3 ? "#e5e7eb" : "#cbd5e1"); c.restore(); }
    // ar deslocado pelas turbinas freando
    if (t > POUSO + 0.5) for (let k = 0; k < 8; k++) rect(c, x + 60 - ((t * 120 + k * 17) % 60), y + 48 + (k * 3) % 9, 9, 0.5, noite ? "#5f6a8a" : "#e5e7eb");
  };

  const desce = (c: Ctx, t: number) => {
    const z = t - VIAGEM_DESCE;
    sky(c, VW, 100, tod); cola(c, fundo(), -60, 98 - HH); cola(c, torre(), 108, 22); cola(c, terminal(), 136, 34);
    if (noite) for (const x of [150, 206, 262, 312]) glow(c, x, 98, 30, "#ffd98a", 0.2);
    // pátio
    rect(c, 0, 125, VW, 55, chao); rect(c, 0, 125, VW, 1, shade(chao, 0.2)); for (let k = 0; k < 6; k++) { rect(c, 0, 132 + k * 9, VW, 0.5, shade(chao, -0.14)); } for (let k = 0; k < 9; k++) for (let j = 0; j < 55; j += 0.5) hp(c, k * 44 - 10 + j * 0.5, 125 + j, shade(chao, -0.14)); for (let x = 0; x < VW; x += 0.5) rect(c, x, 171 + Math.sin(x / 40) * 1.5, 0.5, 1.5, "#f2c230");
    // carrinho de bagagem ao fundo
    const bx = ((z * 15) % 420) - 60; for (let k = 0; k < 3; k++) { rect(c, bx - k * 19, 120, 16, 7, "#1a1424"); rect(c, bx - k * 19 + 0.5, 120.5, 15, 5, k ? "#8d99ab" : "#f2c230"); if (k) { rect(c, bx - k * 19 + 1, 115, 6, 5.5, colors.p); rect(c, bx - k * 19 + 7.5, 113, 6, 7.5, colors.s); rect(c, bx - k * 19 + 7.5, 113, 6, 1, shade(colors.s, -0.2)); } else rect(c, bx + 8, 113, 5, 7, "#1a1424"); rect(c, bx - k * 19 + 2, 125, 4, 4, "#1a1424"); rect(c, bx - k * 19 + 10, 125, 4, 4, "#1a1424"); }
    // avião parado, porta aberta
    floorShadow(c, 0, 150, 132, 5, 0.3); floorShadow(c, 0, 153, 100, 3, 0.2); cola(c, parado(), -128, 40); if (Math.floor(t * 1.6) % 2) glow(c, 60, 92, 7, "#ff4d4d", 0.5);
    glow(c, 86, 108, 18, "#ffe7a8", 0.2);
    cola(c, escada(), 76, 118);
    // balizador com os bastões
    { const u = Math.floor(t * 2) % 2; person(c, { app: { skin: 3, hair: "curto", hairColor: 0 }, outfit: "jaleco" }, 24, 168, { scale: 1.05, arms: u ? "up" : null }); rect(c, 18.5, 150, 11, 8, "#f97316"); rect(c, 18.5, 153, 11, 1.5, "#fef08a"); for (const sx of [17, 30]) { const yy = u ? 138 : 158; rect(c, sx, yy, 1.5, 6, "#ff7a1a"); glow(c, sx + 0.5, yy + 2, 7, "#ff9d4d", 0.45); } }
    // o time: desce a escada, pega o pátio e vai para o ônibus
    const lista = o.time.map((p, i) => ({ p, i, d: (z - (SAI - VIAGEM_DESCE) - i * INTERVALO) * VEL })).filter((g) => g.d > 0 && g.d < 206).sort((a, b) => (a.i % 2) - (b.i % 2));
    // sai pela porta (soleira em y 126), anda o patamar e desce os degraus até o pátio (y 152)
    const ESC = 56, oni = 252;
    for (const { p, i, d } of lista) {
      const nsc = d < ESC, k = nsc ? d / ESC : 1, desc = Math.max(0, (k - 0.22) / 0.78);
      const px = nsc ? 85 + k * 46 : 131 + (d - ESC), fim = 6 + (i % 2) * 5, py = nsc ? 126 + desc * 26 - (Math.floor(d / 5) % 2) * 0.5 * (desc > 0 ? 1 : 0) : 152 + Math.min(1, (d - ESC) / 22) * fim;
      if (px > oni + 18) continue;
      const tipo = i % 3 === 1 ? 1 : 0, passo = d * 0.17;
      const entra = nsc ? Math.min(1, d / 5) : 1;
      c.save(); c.globalAlpha = entra;
      if (!nsc) floorShadow(c, px - 22, py - 0.5, 30, 1.5, 0.22);
      if (tipo === 0) { mala(c, px - 12, py + (nsc ? -4 : 0), colors, crest, tag, 0, t, nsc); if (!nsc) for (let g = 0; g < 8; g += 0.5) hp(c, px - 11 + g, py - 21 + g * 0.9, "#9aa3b2"); }
      person(c, p, px, py, { pose: "run", frame: passo * 2.4, scale: 1.2, shadow: false, bob: Math.abs(Math.sin(passo * 1.9)) * 0.8 });
      if (tipo === 1) { for (let g = 0; g < 14; g += 0.5) hp(c, px + 4 - g, py - 17 + g * 0.65, "#1a1424"); mala(c, px - 8, py - 3, colors, crest, tag, 1, t, true); }
      if (i === (o.eu ?? -1) && !nsc) { const yy = py - 36 + Math.sin(t * 5) * 1; rect(c, px - 7, yy - 1, 15, 7, "#1a1424"); text(c, "VOCE", px + 0.5, yy, "#ffd166", 1, "center"); rect(c, px, yy + 6, 2, 1.5, "#1a1424"); }
      c.restore();
    }
    cola(c, onibus(), oni, 116); drawCrest(c, crest, oni + 56, 157, 10); glow(c, oni, 154, 9, "#fde68a", 0.4);
    // fotógrafos na frente
    for (const [fx, k] of [[176, 0], [214, 1]] as const) { person(c, { app: { skin: k ? 4 : 1, hair: k ? "afro" : "lado", hairColor: 0 }, outfit: k ? "moletom" : "polo" }, fx, 194, { scale: 1.25, back: true, shadow: false }); rect(c, fx - 4, 168, 8, 5, "#1a1424"); if ((Math.floor(t * 7) + k * 5) % 13 === 0 && z > 1.5) { glow(c, fx, 168, 28, "#ffffff", 0.75); rect(c, fx - 2, 165, 4, 4, "#ffffff"); } }
    // faixa de boas-vindas
    const e = ease((z - 0.5) / 0.8); if (e > 0) { const y = -18 + e * 24; rect(c, 50, y, 220, 17, "#0b1222"); rect(c, 51, y + 1, 218, 15, "#12305c"); rect(c, 51, y + 14, 218, 2, colors.p); textOutline(c, `CHEGAMOS: ${aero.cidade} - ${aero.lugar}`, 160, y + 5, "#ffd166", "#0b1222", 1, "center"); }
  };

  return (c, t) => {
    if (t < VIAGEM_DESCE) pouso(c, t); else desce(c, t);
    if (neva) neve(c, VW, VH);
    vignette(c, VW, VH, 0.22);
    // cortina entre as duas partes e entrada
    const k = t < 0.5 ? 1 - t / 0.5 : Math.abs(t - VIAGEM_DESCE) < 0.4 ? 1 - Math.abs(t - VIAGEM_DESCE) / 0.4 : 0;
    if (k > 0) { c.save(); c.globalAlpha = k; rect(c, 0, 0, VW, VH, "#05070f"); c.restore(); }
  };
}
