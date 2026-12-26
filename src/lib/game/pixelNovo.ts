// Boneco no estilo novo (cabeça grande, olho preto comprido, contorno escuro), o mesmo da versão local do mini mundo.
// Vista de frente, 16 x 28 (14 x 26 + contorno). Moldes gerados de the-club-mundo-personagem/sprites-fonte/moldes.py.
import { CABECA, CHAPEU, PERNAS, TRONCO } from "./pixelNovoMoldes";
import { HAIR_COLORS, OUTFITS, SKINS, shirtColor, type Appearance, type KitDesign, type Pixel } from "./pixel";

export const NOVO_W = 16;
export const NOVO_H = 32; // 26 + 4 linhas pros cabelos altos + contorno

const BALD: string[] = ["....oooooo....", "...oSssssso...", "..osSsssssso..", "..osssssssso..", "..osssssssso..", "..otssssssto..", "..otssssssto..", ".otssessessto.", ".otssessessto.", "..ousessesuo..", "...oussssuo..."];
// um molde por cabelo do jogo; começa 4 linhas acima da cabeça
const HAIR: Record<string, string[]> = {"baguncado": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhhhhhhH...", "..HhiIhhhhhH..", "..HhiihhHhhhH.", ".HhhhhhhHhhhH.", ".HhhhhhHthhhH.", ".HHhHHHtuuHhH.", ".HtHhetteHHtH.", ".HtHsessesHtH.", "..HusessesuH..", "...HusssstH..."], "curto": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhiIhhhH...", "..HhiihhhHhH..", ".HhhhhhhhHhhH.", ".HhhhhhhhhHhH.", ".HhHHhhhHHHhH.", ".HH.uuhuu..HH.", "...H......H...", "...H......H..."], "espetado": ["..............", "...H...H..H...", "..HiH.HiH.HiH.", "..HihHHihHHihH", ".HhihhHihhHihH", ".HhhhhhhhhhhH.", ".HhiIhhhHhhhH.", ".HhiihhhhHhhH.", ".HhhhhhhhhhhH.", ".HhhHhhHhhHhH.", ".HH.Hu.Hu.H.H.", "...H......H...", "...H......H..."], "raspado": ["..............", "..............", "..............", "..............", "....gggggg....", "...gGGggggg...", "..gGgggggggg..", "..gggggggggg..", "..gggggggggg..", "..gggggggggg..", "..g........g..", "...g......g..."], "afro": ["..............", "..............", "...HHHHHHHH...", "..HhhihhhihH..", ".HhHHhhHHhhHH.", "HhhIihhIihhIiH", "HhhihhhihhhihH", "HHHhhHHhhHHhhH", "HiihhiihhiihhH", "HiHhhihhhihhHH", "HhHH......HHHH", "HhhH......HiiH", "HhhH......HihH", ".HHH......HHH.", "..HH......HH.."], "cacheado": ["..............", "..............", "..............", "...HhIihhIH...", "..HhhihhhihH..", ".HhHHhhHHhhHH.", "HhhIihhIihhIiH", "HhhihhhihhhihH", "HHHhhHHhhHHhhH", "HiiHhiihhiHhhH", "HiH.u......HhH", "HhhH......HHH.", ".HhH......HH..", "..H........H.."], "moicano": ["......HH......", ".....HiIH.....", ".....HihH.....", ".....HihH.....", "....gHihHg....", "...gGHhhHgg...", "..gGgHihHggg..", "..gggHhhHggg..", "..gggHhhHggg..", "..gggHhHHggg..", "..g...uu...g..", "...g......g..."], "longo": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhhiIhhH...", "..HhhiihHhhH..", ".HhhhhhHhhhhH.", ".HhhhhhHhhhhH.", ".HhhhhH.HhhhH.", ".HhhHHu.uHHhH.", ".HhH......HhH.", ".HhH......HhH.", ".Hhh......hhH.", ".HhH......HhH.", ".Hhh......hhH.", ".HhH......HhH.", ".Hih......hiH.", "..HH......HH.."], "topete": ["..............", "....HHHHH.....", "...HhiIIhH....", "..HhiihhhhHH..", "..HhhhhhhhhhH.", "..HHhhhhhhhhH.", ".HHhHHhhhhhHH.", ".HhhhhHHhhhhH.", ".HhhhhhhhhhhH.", ".HHHhhhhhhHHH.", ".HH........HH.", "...H......H...", "...H......H..."], "careca": ["..............", "..............", "..............", "..............", "..............", "....S........."], "degrade": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhiIhhhH...", "..HhiihhhhhH..", "..HhhhhHhhhH..", "..ghhhhhhhhg..", "..gHhHhhHhHg..", "..G........G..", "...G......G..."], "risca": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhiIhhhH...", "..HhiihhhhhH..", "..HhhhhhhhhH..", "..gSgghhhhhg..", "..gHhHhhHhHg..", "..G........G..", "...G......G..."], "lado": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhhiIhhH...", "..HhhiihhhhH..", ".HhhhhhhhhhhH.", ".HhhhhhhhhHHH.", ".HhhhhhhhHu.H.", ".HhhhhhhHu.HH.", ".HhhhhH.u.H...", ".HhHu.....H..."], "repartido": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhIHHIhH...", "..HhIihhiIhH..", ".HhIihHHhiIhH.", ".HhihH..HhihH.", ".HhiH....HihH.", ".HhHu....uHhH.", ".HH........HH."], "franja": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhiIhhhH...", "..HhiihhhhhH..", ".HhhhhhhhhhhH.", ".HhhhhhhhhhhH.", ".HhhhhhhhhhhH.", ".HhHhHhhHhHhH.", ".HhHu.uu.uHhH.", ".HhH......HhH.", "..HH......HH.."], "reto": ["..............", "..HHHHHHHHHH..", "..HIIiiiiiiH..", "..HhiihhhhhH..", "..HhhhhhhhHH..", "..HhhhhhhhhH..", "..HhhhhhhhHH..", "..HHhhhhhhhH..", "..gHhhhhhhHg..", "..gHHHHHHHHg..", "..g........g..", "...g......g..."], "black_alto": ["...HHHHHHHH...", "..HhhiIIhhhH..", ".HhiIIiihhhhH.", ".HhiihhhhhhhH.", ".HhihhhhhhhHH.", ".HhhhhhhhhhHH.", ".HhhhhhhhhhhH.", ".HHhhhhhhhhHH.", ".HHhhhhhhhhHH.", ".HHHhhhhhhHHH.", "..g........g..", "...g......g..."], "dreads": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhHiHhHH...", "..HhHiHhHhHH..", ".HhHhHhHhHhHH.", ".HiHhHhHiHhHH.", ".HhHhHhHhHhHH.", ".HhHHu..uHHhH.", ".HhH......HhH.", ".HiH......HiH.", ".HhH......HhH.", ".HhH......HhH.", ".HiH......HiH.", ".HhH......HhH.", ".HhH......HhH.", "..hH......Hh.."], "trancas": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HiuhuiuH...", "..HuhuiuhuiH..", "..HuiuhuiuhH..", "..HuhuiuhuiH..", "..HuiuhuiuhH..", "..H.H.H.H.H..."], "coque": ["..............", ".....HHHH.....", "....HiIhhH....", "....HhhhhH....", "...HHHHHHHH...", "...HhihhihH...", "..HhihhhihhH..", "..HhihhhihhH..", "..HhhhhhhhhH..", "..HHhhhhhhHH..", "..H........H.."], "rabo": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhihhihH...", "..HhihhhihhH..", "..HhihhhihhH..", "..HhhhhhhhhH..", "..HHhhhhhhHHH.", "..H........HhH", "...........HiH", "...........HhH", "............HH", "............Hh", "............HH"], "mullet": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhiIhhhH...", "..HhiihhhHhH..", ".HhhhhhhhHhhH.", ".HhhhhhhhhhhH.", ".HhHhhHhhHhhH.", ".HH.u..u...HH.", ".H.H......H.H.", ".H.H......H.H.", ".Hh........hH.", ".Hhh......hhH.", ".HhH......HhH.", ".Hih......hiH.", "..HH......HH.."], "ondulado": ["..............", "..............", "..............", "..............", "....HHHHHH....", "...HhiihhhH...", "..HiihhHiihH..", ".HhhHiihhhHhH.", ".HiihhhHiihhH.", ".HhhHiihhhHhH.", ".HhHu..u..uHH.", ".HiH......HiH.", ".HhH......HhH.", ".Hih......hiH.", "..HH......HH.."]};
const TOPO = 4;
const TORSO: Record<string, string[]> = {"tee": ["...zvuttuvz...", "..zwxuuuuxwz..", ".zwwwwxxwwwwz.", ".zwywwwwwwywz.", "vtuzwwwwwwzutv", "vstzxwwwwxztsv", "vssvxxwwxxvssv", "vstlkBBBBklstv"], "tank": ["...vtuttutv...", "..ovwuuuuwvo..", ".otswwxxwwsto.", ".ostwwwwwwtso.", "vtuvwwwwwwvutv", "vstvxwwwwxvtsv", "vssvxxwwxxvssv", "vstlkBBBBklstv"], "jacket": ["...zvuttuvz...", "..zwnuuuunwz..", ".zwwwnTTnwwwz.", ".zwywnTTnwywz.", "zwyzwnTTnwzywz", "zwxzxnTTnxzxwz", "zxxzxxnnxxzxxz", "vstlkBBBBklstv"], "jersey": ["...znuttunz...", "..zwnuuuunwz..", ".zwwwwxxwwwwz.", ".zwywwwwwwywz.", "vtuzwwwwwwzutv", "vstzxwwwwxztsv", "vssvxxwwxxvssv", "vstlkBBBBklstv"], "shirtless": ["...vtuttutv...", "..ovwuuuuwvo..", ".otswwxxwwsto.", ".ostwwwwwwtso.", "vtuvwwwwwwvutv", "vstvxwwwwxvtsv", "vssvxxwwxxvssv", "vstlkBBBBklstv"]};
const LEGS: Record<string, string[]> = {"long": [".vvlkkkkkklvv.", "...lkkllkkl...", "...ljkllkjl...", "...lkkllkkl...", "..oXXXooXXXo..", "..oWWWooWWWo..", "...ooo..ooo..."], "short": [".vvlkkkkkklvv.", "...lkkllkkl...", "...vstvvtsv...", "...vttvvttv...", "..oXXXooXXXo..", "..oWWWooWWWo..", "...ooo..ooo..."], "trunks": [".vvlkkkkkklvv.", "...vttvvttv...", "...vstvvtsv...", "...vttvvttv...", "..oXXXooXXXo..", "..oWWWooWWWo..", "...ooo..ooo..."], "socks": [".vvlkkkkkklvv.", "...lkkllkkl...", "...vstvvtsv...", "...qQQqqQQq...", "..oXXXooXXXo..", "..oWWWooWWWo..", "...ooo..ooo..."]};
const CAP = ["....oooooo....", "...oCcCCCCo...", "..oCCCCCCCCo..", ".oCCCCCCCCCCo.", ".oDDDDDDDDDDo."];
const STRAW = ["..............", "....oooooo....", "...oCCCCCCo...", "..oCCCCCCCCo..", "oCCCCCCCCCCCCo", "oDDDDDDDDDDDDo"];



function rgb(h: string) { const n = parseInt(h.replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function hex(r: number, g: number, b: number) { return "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join(""); }
/** amt < 0 escurece, amt > 0 clareia */
function shade(h: string, amt: number) {
  const [r, g, b] = rgb(h);
  return amt < 0 ? hex(r * (1 + amt), g * (1 + amt), b * (1 + amt)) : hex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt);
}
const ramp = (c: string) => ({ w: c, x: shade(c, -0.12), y: shade(c, -0.3), z: shade(c, -0.52) });

/** vista: f = frente, b = costas, s = de lado (olhando pra esquerda). passo: 0 parado, 1 e 3 andando, "chute" e "joelho". braços "up" (erguidos) e "taca" (juntos acima da cabeça, segurando a taça) só de frente e de costas */
export type VistaNovo = { vista?: "f" | "b" | "s"; passo?: 0 | 1 | 3 | "chute" | "joelho"; bracos?: "up" | "taca" | null; num?: number };
// cabelos do jogo -> cabeças de costas e de lado (o mesmo de/para da cidade)
const ESTILO: Record<string, string> = {
  raspado: "buzz", moicano: "buzz", degrade: "buzz", risca: "buzz", afro: "afro", cacheado: "afro", longo: "long", mullet: "long", ondulado: "long", careca: "bald",
  reto: "flat", black_alto: "flat", dreads: "dread", trancas: "dread", coque: "bun", rabo: "tail",
};
const CHUTE = ["...vllkkvvlo...", "...lkkkklll....", "..tttvvlll.....", ".QQtv..vvv.....", "WQQ....qqq.....", "WW....oXXXo....", "......oooo....."];
const DIGITOS = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001001001001", "111101111101111", "111101111001111"];

export function buildSpriteNovo(app: Appearance, kit: KitDesign, opts?: { goalkeeper?: boolean; outfit?: string | null } & VistaNovo): Pixel[] {
  const vista = opts?.vista ?? "f", passo = opts?.passo ?? 0, lado = vista === "s", costas = vista === "b", ergue = !!opts?.bracos && !lado, taca = opts?.bracos === "taca";
  const GW = lado ? 15 : 14;
  const o = opts?.outfit ? OUTFITS[opts.outfit] : undefined;
  const kc = (v: string | undefined, fb: string) => (!v ? fb : v === "kit" ? kit.primary : v === "kit2" ? kit.secondary : v);
  const skin = SKINS[app.skin ?? 1] ?? SKINS[1];
  const hair = HAIR_COLORS[app.hairColor ?? 0] ?? HAIR_COLORS[0];

  // ---- que molde de tronco/perna e que cores ----
  let top = "jersey", legs = "socks";
  let topC = kit.primary, alt = kit.secondary, pattern: string | undefined;
  let pants = kit.shorts ?? kit.secondary, shoes = app.boots ?? "#111111";
  const socks = kit.socks ?? kit.primary;
  let collar = kit.trim ?? kit.secondary, tie: string | undefined, chain: string | undefined, hat: string | undefined;
  if (o) {
    top = o.shirtless ? "shirtless" : o.sleeves === "regata" ? "tank" : o.sleeves === "longa" ? "jacket" : "tee";
    legs = o.long ? "long" : o.sunga ? "trunks" : "short";
    topC = o.shirtless ? skin : kc(o.top, "#e5e7eb"); alt = kc(o.alt, topC); pattern = o.pattern;
    pants = kc(o.pants, "#1e293b"); shoes = o.shoes; collar = kc(o.collar, topC);
    tie = o.tie ?? o.bow; chain = o.chain; hat = o.hat;
    if (top === "jacket" && !tie && collar === topC) collar = shade(topC, 0.15);
  }
  const shirt = (col: number, row: number) => {
    if (o) {
      if (pattern === "listras") return (col - 3) % 3 === 0 ? alt : topC;
      if (pattern === "flores") return ((col - 3) * 3 + (row - 12) * 5) % 7 === 0 ? alt : topC;
      if (pattern === "bolinhas") return (col + row) % 3 === 0 ? alt : topC;
      return topC;
    }
    if (lado ? row >= 13 && row <= 15 && col >= 8 : col <= 2 || col >= 11) return kit.sleeveColor ?? kit.primary;           // mangas
    return shirtColor(kit, Math.max(0, Math.min(7, col - 3)) + 4, Math.max(0, Math.min(4, row - 12)) + 13);
  };
  const sk = { s: skin, S: shade(skin, 0.18), t: shade(skin, -0.12), u: shade(skin, -0.26), v: shade(skin, -0.55) };
  const mixc = (a: string, b2: string, t: number) => { const A = rgb(a), B = rgb(b2); return hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
  const hr = { H: shade(hair, -0.34), h: hair, i: shade(hair, 0.2), I: shade(hair, 0.38), g: mixc(hair, skin, 0.45), G: mixc(hair, skin, 0.7) };
  const pr = { j: shade(pants, 0.16), k: pants, l: shade(pants, -0.25), B: shade(pants, legs === "long" ? -0.6 : -0.3) };
  const fixed: Record<string, string> = {
    o: "#1d1410", e: "#141210", n: collar, T: tie ?? collar, W: shoes, X: shade(shoes, -0.2), Q: socks, q: shade(socks, -0.18),
    C: hat ?? "#2563eb", c: shade(hat ?? "#2563eb", 0.25), D: shade(hat ?? "#2563eb", -0.3),
  };

  // ---- monta a grade 14 x 30 (4 linhas no topo pros cabelos altos) ----
  const NR = 26 + TOPO;
  const g: (string | null)[][] = Array.from({ length: NR }, () => Array(GW).fill(null));
  const paint = (rows: string[], y00: number) => rows.forEach((r, y) => [...r].forEach((ch, x) => {
    const y0 = y00 + TOPO;
    if (ch === "." || y0 + y < 0 || y0 + y >= NR || x >= GW) return;
    let c: string | undefined;
    if (ch in sk) c = sk[ch as keyof typeof sk];
    else if (ch in hr) c = hr[ch as keyof typeof hr];
    else if (ch in pr) c = pr[ch as keyof typeof pr];
    else if ("wxyz".includes(ch)) c = ramp(shirt(x, y00 + y))[ch as "w" | "x" | "y" | "z"];
    else c = fixed[ch];
    if (c) g[y0 + y][x] = c;
  }));
  const set = (x: number, y: number, c: string) => { y += TOPO; if (y >= 0 && y < NR && x >= 0 && x < GW) g[y][x] = c; };
  const has = (x: number, y: number) => !!g[y + TOPO]?.[x];
  const estilo = CABECA[ESTILO[app.hair ?? "curto"] ?? "short"], pernas = PERNAS[legs] ?? PERNAS.socks, tronco = TRONCO[top] ?? TRONCO.tee, andando = passo === 1 || passo === 3 ? passo : 0;
  if (lado) {
    paint(passo === "chute" && legs === "socks" ? CHUTE : pernas.s[passo === "chute" ? 1 : andando], 19);
    paint(tronco.s0, 11); paint(tronco.s1[andando], 17);
  } else {
    const l = passo === "joelho" ? [...(LEGS[legs] ?? LEGS.socks).slice(0, 2), "..vttvvttv...", "..vvvvvvvv..."] : andando || costas ? pernas.f[andando] : LEGS[legs] ?? LEGS.socks;
    paint(costas ? l.map((r) => r.replace(/j/g, "k")) : l, 19);
    paint(costas ? tronco.b : TORSO[top] ?? TORSO.tee, 11);
  }
  // manga comprida no uniforme: pinta os braços até o punho
  const longa = !o && kit.sleeves === "longa", punho = kit.trim ?? kit.secondary, luva = !!opts?.goalkeeper && !o;
  if (longa && !lado) for (let y = 15; y <= 17; y++) for (const x of [0, 1, 2, 11, 12, 13]) if (has(x, y)) set(x, y, ramp(y === 17 ? punho : kit.sleeveColor ?? kit.primary)[x === 0 || x === 13 ? "z" : "w"]);
  if (lado && (longa || luva)) for (let y = 15; y <= 18; y++) for (let x = 6; x < GW; x++) {      // braço de lado: só a pele vira manga, punho ou luva
    const c = g[y + TOPO][x]; if (c !== sk.s && c !== sk.t && c !== sk.u) continue;
    if (luva && y >= 17) set(x, y, "#f7f7f7"); else if (longa && y <= 17) set(x, y, y === 17 ? punho : kit.sleeveColor ?? kit.primary);
  }
  if (vista !== "f") {
    if (costas && opts?.num != null) {
      const n = String(opts.num).slice(0, 2), x0 = n.length > 1 ? 3 : 5, nc = kit.number ?? kit.secondary;
      [...n].forEach((ch, i) => { for (let k = 0; k < 15; k++) if (DIGITOS[Number(ch)]?.[k] === "1") set(x0 + i * 4 + (k % 3), 13 + Math.floor(k / 3), nc); });
    }
    paint(estilo[vista], 0);
  } else {
    paint(BALD, 0);
    const cabelo = HAIR[app.hair ?? "curto"] ?? HAIR.curto;
    paint(hat ? cabelo.slice(TOPO) : cabelo, hat ? 0 : -TOPO);  // de boné/chapéu o cabelo não passa da cabeça
  }

  // barba
  const b = shade(hair, -0.1), bl = shade(hair, 0.1);
  if (vista === "f") {
    if (app.beard === "rala") { for (const x of [4, 5, 6, 7, 8, 9]) set(x, 10, shade(skin, -0.32)); set(3, 9, shade(skin, -0.3)); set(10, 9, shade(skin, -0.3)); }
    if (app.beard === "bigode") { set(5, 10, b); set(6, 10, bl); set(7, 10, bl); set(8, 10, b); }
    if (app.beard === "cavanhaque") { set(6, 10, b); set(7, 10, b); set(6, 11, b); set(7, 11, b); }
    if (app.beard === "cheia") { for (const x of [3, 10]) { set(x, 9, b); } for (let x = 4; x <= 9; x++) set(x, 10, x === 6 || x === 7 ? bl : b); set(5, 11, b); set(6, 11, b); set(7, 11, b); set(8, 11, b); }
  } else if (lado && app.beard && app.beard !== "nenhuma") {
    const cor = app.beard === "rala" ? shade(skin, -0.32) : b;
    if (app.beard === "bigode") { set(3, 9, cor); set(4, 9, cor); } else for (let x = 4; x <= (app.beard === "cavanhaque" ? 5 : 8); x++) set(x, 10, cor);
    if (app.beard === "cheia") { set(6, 9, cor); set(7, 9, cor); set(5, 11, cor); set(6, 11, cor); }
  }
  // acessórios
  if (app.accessory === "faixa") for (let x = 1; x <= 12; x++) if (has(x, 4)) set(x, 4, x === 1 || x === 12 ? "#c9ccd2" : "#ffffff");
  if (app.accessory === "munhequeira" && !lado) for (const x of [0, 1, 2, 11, 12, 13]) if (has(x, 17)) set(x, 17, x === 0 || x === 13 ? "#c9ccd2" : "#ffffff");
  if (luva && !lado) for (const y of [17, 18]) for (const x of [0, 1, 2, 11, 12, 13]) if (has(x, y)) set(x, y, x === 0 || x === 13 ? "#bfc3c9" : "#f7f7f7");
  if (chain && vista === "f") { set(4, 12, chain); set(5, 13, chain); set(6, 14, chain); set(7, 14, chain); set(8, 13, chain); set(9, 12, chain); }
  if (hat) paint(vista === "f" ? (hat === "#e8d3a0" ? STRAW : CAP) : CHAPEU[hat === "#e8d3a0" ? "straw" : "cap"][vista], 0);

  // braços erguidos: saem os de baixo e entram dois ao lado da cabeça (passam 1 px da grade de cada lado)
  const extra = new Map<string, string>();
  if (ergue) {
    for (let y = 15; y <= 19; y++) for (const x of [0, 1, 2, 11, 12, 13]) g[y + TOPO][x] = null;
    const comprida = longa || top === "jacket", manga = o ? (top === "tee" || top === "jacket" ? topC : skin) : kit.sleeveColor ?? kit.primary, fim = longa ? punho : top === "jacket" ? collar : skin;
    for (const [a, z, ombro] of [[0, -1, 1], [13, 14, 12]]) {
      const mao = taca ? -4 : 1;      // linha onde a mão começa
      for (let y = mao; y <= 13; y++) for (const x0 of [a, z]) {
        const x = x0 + (taca && y < 2 ? Math.min(3, Math.ceil((2 - y) / 1.7)) * (a === 0 ? 1 : -1) : 0);      // com a taça o braço fecha por cima da cabeça
        const base = y <= mao + 2 ? (luva ? "#f7f7f7" : skin) : comprida ? (y === mao + 3 ? fim : manga) : y >= 11 ? manga : skin;
        extra.set(`${x},${y + TOPO}`, x0 === 14 || y === mao + 2 ? shade(base, -0.14) : base);
      }
      for (const y of [12, 13, 14]) extra.set(`${ombro},${y + TOPO}`, manga);
    }
  }

  // ---- contorno de 1 px em volta (fica 16 x 32) ----
  // a borda escura que já vem no molde (cabeça, pernas, sapatos) sai, senão somava com o contorno e ficava com 2 px
  const OL = "#1d1410";
  const vazio = (x: number, y: number) => y < 0 || y >= NR || x < 0 || x >= GW || g[y][x] === null;
  const borda: [number, number][] = [];
  for (let y = 0; y < NR; y++) for (let x = 0; x < GW; x++)
    if (g[y][x] === OL && (vazio(x - 1, y) || vazio(x + 1, y) || vazio(x, y - 1) || vazio(x, y + 1))) borda.push([x, y]);
  for (const [x, y] of borda) g[y][x] = null;
  const out: Pixel[] = [];
  const cel = (x: number, y: number) => extra.get(`${x},${y}`) ?? (y >= 0 && y < NR && x >= 0 && x < GW ? g[y][x] : null);
  const at = (x: number, y: number) => cel(x, y) !== null;
  for (let y = -1; y <= NR; y++) for (let x = -2; x <= GW + 1; x++) {
    if (at(x, y)) out.push({ x: x + 1, y: y + 1, c: cel(x, y)! });
    else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) out.push({ x: x + 1, y: y + 1, c: OL });
  }
  return out;
}
