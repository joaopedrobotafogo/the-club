// Cenas da vida fora de campo, estádio, troféus e itens da loja (pixel art em código).
import {
  type Ctx, type DrawFn, type TimeOfDay, type Person, rect, px, hp, dith, shade, mix, rng, text, textOutline, person, glow, tint, box, ball, sky, tiny, randomApp, SKIN_TONES, OUTLINE,
  tex, floorShadow, baseboard, lightCone, vignette, tree, drawCrest, cachedArt, plainGrid } from "./gfx";
import type { Appearance, KitDesign } from "@/lib/game/pixel";

export const VW = 320, VH = 180;
const pctBox = (x: number, y: number, w: number, h: number): [number, number, number, number] => [(x / VW) * 100, (y / VH) * 100, (w / VW) * 100, (h / VH) * 100];

// ------------------------------------------------------------ CASSINO
export const CASSINO_SPOTS = {
  slots: pctBox(8, 70, 92, 80),
  poker: pctBox(118, 96, 90, 60),
  blackjack: pctBox(222, 96, 90, 60),
};
export function drawCassino(o: { me?: Person | null }): DrawFn {
  const crowd = Array.from({ length: 6 }, (_, i) => randomApp(rng(40 + i)));
  return (c, t) => {
    // papel de parede listrado com arabesco e lambri de madeira
    rect(c, 0, 0, VW, 112, "#1a0b1f");
    for (let i = 0; i < VW; i += 20) { rect(c, i, 0, 10, 112, "#22102a"); rect(c, i + 10, 0, 0.5, 112, "#3a1a40"); }
    for (let j = 6; j < 80; j += 12) for (let i = 5; i < VW; i += 20) { const k = (j / 12) % 2 ? 10 : 0; hp(c, i + k, j, "#4a2550"); hp(c, i + k - 0.5, j + 0.5, "#4a2550"); hp(c, i + k + 0.5, j + 0.5, "#4a2550"); hp(c, i + k, j + 1, "#4a2550"); }
    tex(c, "woodV", 0, 80, VW, 32, "#3d1a14", { size: 8, seed: 51 }); rect(c, 0, 80, VW, 1, "#b8860b"); rect(c, 0, 81, VW, 0.5, "#5a3a10");
    // letreiro neon
    const on = Math.floor(t * 3) % 8 !== 0;
    box(c, 100, 8, 120, 22, "#0b0410");
    textOutline(c, "CASSINO", 160, 13, on ? "#ff4fd8" : "#4a1a40", on ? "#7a0a5e" : "#2a0a25", 2, "center");
    if (on) glow(c, 160, 19, 60, "#ff4fd8", 0.18);
    for (let i = 0; i < 24; i++) px(c, 102 + i * 5, 8, Math.floor(t * 6 + i) % 3 === 0 ? "#ffd166" : "#5a3a10");
    // lustres
    for (const lx of [40, 280]) {
      rect(c, lx, 0, 1, 8, "#b8860b"); rect(c, lx - 7, 8, 15, 1, "#b8860b"); rect(c, lx - 6, 9, 13, 3, "#ffd166"); rect(c, lx - 6, 9, 13, 0.5, "#fff4c2");
      for (let k = 0; k < 7; k++) hp(c, lx - 6 + k * 2, 12 + (k % 2) * 0.5, Math.floor(t * 4 + k) % 3 ? "#fff8dc" : "#ffd166");   // cristais
      glow(c, lx, 14, 26, "#ffd166", 0.18); lightCone(c, lx + 0.5, 12, 12, 70, 100, "#ffd166", 0.05);
    }
    // carpete
    tex(c, "carpet", 0, 112, VW, VH - 112, "#5a0f1e", { alt: "#9a6a1e", size: 12, seed: 52 });
    baseboard(c, 112, VW, "#2a0510");
    for (const [fx, fw] of [[10, 92], [120, 86], [224, 86]] as const) floorShadow(c, fx, fx < 100 ? 118 : 144, fw, 3, 0.3);
    // caça-níqueis
    for (let i = 0; i < 4; i++) {
      const sx = 12 + i * 22;
      box(c, sx, 74, 20, 44, ["#b91c1c", "#1d4ed8", "#7c3aed", "#b45309"][i]);
      box(c, sx + 3, 86, 14, 10, "#f8fafc");
      for (let k = 0; k < 3; k++) rect(c, sx + 4 + k * 4, 88 + ((Math.floor(t * 12) + k + i) % 3) * 2, 3, 2, ["#dc2626", "#facc15", "#16a34a"][(k + i + Math.floor(t * 4)) % 3]);
      rect(c, sx + 2, 77, 16, 5, Math.floor(t * 5 + i) % 2 ? "#facc15" : "#fb923c");
      rect(c, sx + 19, 88, 2, 8, "#9ca3af"); rect(c, sx + 19, 86, 3, 3, "#dc2626");
    }
    text(c, "CACA-NIQUEL", 54, 124, "#ffd166", 1, "center");
    // mesa de pôquer
    rect(c, 122, 122, 82, 22, OUTLINE); tex(c, "carpet", 124, 124, 78, 18, "#0f6b3a", { alt: "#13804a", size: 6 }); rect(c, 124, 124, 78, 2, "#8a5a32"); rect(c, 124, 124, 78, 0.5, "#c08850");
    for (let k = 0; k < 5; k++) box(c, 138 + k * 10, 129, 7, 9, "#f8fafc");
    for (let k = 0; k < 4; k++) rect(c, 130 + k * 4, 137, 3, 2, ["#dc2626", "#1d4ed8", "#16a34a", "#111"][k]);
    person(c, { app: crowd[0], outfit: "garcom" }, 163, 122, { shadow: false, bob: Math.floor(t * 2) % 2 });
    text(c, "POQUER", 163, 148, "#ffd166", 1, "center");
    // mesa de blackjack
    rect(c, 226, 122, 82, 22, OUTLINE); tex(c, "carpet", 228, 124, 78, 18, "#0f5b6b", { alt: "#137080", size: 6 }); rect(c, 228, 124, 78, 2, "#8a5a32"); rect(c, 228, 124, 78, 0.5, "#c08850");
    for (let k = 0; k < 3; k++) box(c, 252 + k * 9, 130, 7, 9, k === 1 ? "#7c2d12" : "#f8fafc");
    person(c, { app: crowd[1], outfit: "garcom" }, 267, 122, { shadow: false, bob: Math.floor(t * 2 + 1) % 2 });
    text(c, "BLACKJACK", 267, 148, "#ffd166", 1, "center");
    // roleta ao fundo
    box(c, 230, 64, 40, 30, "#3d2a1a");
    for (let k = 0; k < 12; k++) { const a = t * 4 + (k / 12) * Math.PI * 2; px(c, 250 + Math.cos(a) * 10, 79 + Math.sin(a) * 6, k % 2 ? "#dc2626" : "#111"); }
    // gente
    person(c, { app: crowd[2], outfit: "smoking" }, 110, 166, { bob: Math.floor(t * 1.5) % 2 });
    person(c, { app: crowd[3], outfit: "grife" }, 214, 170, { flip: true });
    if (o.me) person(c, o.me, 60, 172, { bob: Math.floor(t * 2) % 2 });
    vignette(c, VW, VH, 0.45);
  };
}

// ------------------------------------------------------------ FESTAS
export type FestaPlace = "pagode" | "balada" | "churrasco" | "vip";
export function drawFesta(o: { place: FestaPlace; me?: Person | null; paparazzi?: boolean }): DrawFn {
  const r0 = rng(o.place.length * 31);
  const folks = Array.from({ length: 9 }, () => ({ app: randomApp(r0), x: 20 + r0() * 280, y: 130 + r0() * 44, ph: r0() * 6 }));
  const outfits = ["camiseta", "florida", "jaqueta", "regata", "grife"];
  return (c, t) => {
    const P = o.place;
    if (P === "balada") {
      rect(c, 0, 0, VW, VH, "#08060f");
      for (let i = 0; i < 6; i++) { const a = t * 1.6 + i; c.save(); c.globalAlpha = 0.18; c.fillStyle = ["#ff4fd8", "#22d3ee", "#a3e635", "#facc15", "#f43f5e", "#818cf8"][i];
        c.beginPath(); c.moveTo(160, 0); c.lineTo(160 + Math.cos(a) * 220 - 20, 180); c.lineTo(160 + Math.cos(a) * 220 + 20, 180); c.fill(); c.restore(); }
      // pista
      for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) {
        const lit = (i + j + Math.floor(t * 4)) % 3 === 0, col = lit ? ["#ff4fd8", "#22d3ee", "#facc15"][(i + j) % 3] : "#1a1530";
        box(c, 32 + i * 16, 118 + j * 14, 15.5, 13.5, col, "#0b0814");
        if (lit) glow(c, 40 + i * 16, 124 + j * 14, 9, col, 0.25);
      }
      // DJ
      box(c, 120, 74, 80, 26, "#111827"); text(c, "DJ", 160, 82, "#22d3ee", 2, "center");
      person(c, { app: { skin: 4, hair: "moicano", hairColor: 5 }, outfit: "jaqueta" }, 160, 76, { shadow: false, arms: Math.floor(t * 4) % 2 ? "up" : null });
      // globo
      rect(c, 160, 0, 1, 14, "#666"); box(c, 154, 14, 13, 11, "#cbd5e1"); for (let k = 0; k < 6; k++) px(c, 156 + ((k * 3 + Math.floor(t * 8)) % 9), 16 + (k % 3) * 3, "#ffffff");
    } else if (P === "pagode") {
      sky(c, VW, 110, "noite");
      for (let i = 0; i < 30; i++) px(c, (i * 53) % VW, (i * 29) % 60, "#ffffff");
      tex(c, "woodV", 0, 60, VW, 50, "#6b3f24", { size: 6, seed: 61 }); rect(c, 0, 60, VW, 1.5, "#3d2414");
      tex(c, "stone", 0, 110, VW, VH - 110, "#a8a29e", { size: 14, seed: 62 });
      baseboard(c, 110, VW, "#4a2c18");
      // varal de lâmpadas
      for (let i = 0; i < 32; i++) { const lx = i * 10 + 5, ly = 24 + Math.round(Math.sin(i * 0.6) * 4); px(c, lx, ly, Math.floor(t * 2 + i) % 4 ? "#ffd166" : "#7a5a10"); }
      // roda de samba: mesa de plástico e músicos
      for (const [mx, col] of [[60, "#dc2626"], [250, "#facc15"]] as const) { box(c, mx - 14, 134, 28, 6, col); rect(c, mx - 12, 140, 2, 10, col); rect(c, mx + 10, 140, 2, 10, col); box(c, mx - 3, 128, 4, 6, "#f59e0b"); }
      box(c, 120, 122, 80, 8, "#b45309");
      for (let i = 0; i < 3; i++) { const mx = 136 + i * 24; person(c, { app: randomApp(rng(70 + i)), outfit: i === 1 ? "florida" : "camiseta" }, mx, 122, { shadow: false, bob: Math.floor(t * 4 + i) % 2 });
        if (i === 0) rect(c, mx - 6, 110 + (Math.floor(t * 8) % 2), 5, 5, "#d6c7a1"); if (i === 2) rect(c, mx + 3, 112, 8, 2, "#8a5a32"); }
      text(c, "PAGODE DO TIO ZE", 160, 66, "#ffd166", 1, "center");
    } else if (P === "churrasco") {
      sky(c, VW, 110, "tarde");
      for (let k = 0; k < 9; k++) tree(c, 10 + k * 38, 92 + (k % 2) * 3, 1.2, Math.round(Math.sin(t + k)) * 0.5, "#24572c");
      rect(c, 0, 100, VW, 12, "#3f7a2a");
      tex(c, "grass", 0, 110, VW, VH - 110, "#4f9a43", { seed: 63 });
      // piscina com borda de pedra e água
      rect(c, 206, 122, 104, 42, "#d6d0c4"); tex(c, "stone", 206.5, 122.5, 103, 41, "#d6d0c4", { size: 5, seed: 64 });
      box(c, 210, 126, 96, 34, "#38bdf8"); tex(c, "water", 210.5, 126.5, 95, 33, "#38bdf8", { seed: 65 });
      rect(c, 210.5, 126.5, 95, 2, "#1e88c8");
      for (let k = 0; k < 8; k++) rect(c, 214 + ((k * 13 + Math.floor(t * 8)) % 86), 132 + (k % 3) * 8, 4, 0.5, "#e0f2fe");
      // churrasqueira com fumaça
      box(c, 40, 100, 40, 30, "#9a3412"); rect(c, 44, 104, 32, 6, "#1f2937"); for (let k = 0; k < 5; k++) rect(c, 46 + k * 6, 106, 4, 2, "#dc2626");
      for (let k = 0; k < 8; k++) { const sy = 98 - ((t * 14 + k * 7) % 60); c.save(); c.globalAlpha = Math.max(0, sy - 30) / 90; rect(c, 56 + Math.sin(t * 2 + k) * 5 + k, sy, 4, 3, "#d4d4d4"); c.restore(); }
      person(c, { app: { skin: 1, hair: "careca", beard: "cheia" }, outfit: "regata" }, 92, 150, { bob: Math.floor(t * 2) % 2 });
      box(c, 120, 138, 30, 6, "#e5e7eb"); box(c, 124, 132, 6, 6, "#f59e0b");
    } else {
      // VIP: cobertura com piscina e a cidade à noite
      sky(c, VW, 120, "noite");
      for (let k = 0; k < 14; k++) { const bh = 30 + ((k * 23) % 50); rect(c, k * 24, 120 - bh, 22, bh, "#121a33"); for (let w2 = 0; w2 < 6; w2++) px(c, k * 24 + 3 + (w2 % 3) * 6, 120 - bh + 6 + Math.floor(w2 / 3) * 8, (k + w2 + Math.floor(t)) % 4 ? "#ffe39a" : "#1f2a4a"); }
      rect(c, 0, 116, VW, 4, "#d1d5db"); rect(c, 0, 116, VW, 0.5, "#ffffff"); for (let i = 4; i < VW; i += 10) rect(c, i, 110, 0.5, 6, "#9aa3b2"); rect(c, 0, 110, VW, 0.5, "#cbd5e1");   // guarda-corpo de vidro
      tex(c, "marble", 0, 120, VW, VH - 120, "#2a2f3a", { seed: 66 });
      box(c, 30, 132, 150, 34, "#22d3ee"); tex(c, "water", 30.5, 132.5, 149, 33, "#22d3ee", { seed: 67 });
      for (let k = 0; k < 10; k++) rect(c, 34 + ((k * 17 + Math.floor(t * 10)) % 140), 138 + (k % 3) * 9, 5, 0.5, "#e0f2fe");
      glow(c, 105, 150, 60, "#22d3ee", 0.15);
      box(c, 220, 128, 60, 10, "#111827"); for (let k = 0; k < 5; k++) { box(c, 226 + k * 10, 120, 4, 8, "#fde68a"); }
      text(c, "VIP", 290, 104, Math.floor(t * 3) % 2 ? "#ff4fd8" : "#facc15", 2, "center");
    }
    // galera dançando
    for (const [i, f] of folks.entries()) {
      if (P === "vip" && f.x > 30 && f.x < 180 && f.y < 166) continue;
      person(c, { app: f.app, outfit: outfits[i % outfits.length] }, f.x, f.y, { bob: Math.floor(t * 4 + f.ph) % 2, arms: P === "balada" && Math.floor(t * 3 + f.ph) % 2 ? "up" : null, flip: i % 2 === 0 });
    }
    if (o.me) person(c, o.me, 160, 172, { bob: Math.floor(t * 4) % 2, arms: Math.floor(t * 2) % 3 === 0 ? "up" : null, scale: 1 });
    if (P === "balada") { c.save(); c.globalAlpha = 0.08; rect(c, 0, 100, VW, 30, "#c4b5fd"); c.restore(); }   // fumaça
    vignette(c, VW, VH, P === "churrasco" ? 0.2 : 0.4);
    // paparazzo escondido
    if (o.paparazzi !== false) {
      const pxx = 300, pyy = P === "balada" ? 112 : 118;
      person(c, { app: { skin: 0, hair: "curto", hairColor: 2 }, outfit: "jaqueta" }, pxx, pyy, { flip: true, shadow: false });
      box(c, pxx - 12, pyy - 17, 6, 4, "#111");
      if (Math.floor(t * 2) % 7 === 0) glow(c, pxx - 12, pyy - 15, 14, "#ffffff", 0.8);
    }
  };
}

// ------------------------------------------------------------ PRAIA: futevôlei com Romário e Renato Gaúcho
export const ROMARIO: Appearance = { skin: 4, hair: "raspado", hairColor: 0, beard: "nenhuma" };
export const RENATO: Appearance = { skin: 1, hair: "topete", hairColor: 6, beard: "nenhuma" };
export function drawPraia(o: { me?: Person | null; partner?: Appearance; tod?: TimeOfDay; rally?: number }): DrawFn {
  return (c, t) => {
    sky(c, VW, 84, o.tod ?? "manha");
    // sol nascendo
    const sx = 260, sy = 40;
    rect(c, sx - 8, sy - 8, 16, 16, "#ffe08a"); rect(c, sx - 10, sy - 5, 20, 10, "#ffe08a"); glow(c, sx, sy, 30, "#ffd166", 0.25);
    // Cristo / morro ao fundo
    // morro com mata: contorno irregular, luz da esquerda e copas pontilhadas
    const hill = (i: number) => 22 + Math.sin(i * 0.05) * 6 + (i > 35 && i < 85 ? 12 * Math.sin(((i - 35) / 50) * Math.PI) : 0) + Math.sin(i * 0.9) * 0.8;
    cachedArt(c, "praia:morro", 132, 85, (c) => { for (let i = 0; i < 132; i += 0.5) {
      const hh = Math.max(0, hill(i) - (i > 118 ? (i - 118) * 2 : 0));
      rect(c, i, 84 - hh, 0.5, hh, "#3a6652");
      rect(c, i, 84 - hh, 0.5, 1, i < 60 ? "#5a9478" : "#4a7f66");
      for (let j = 2; j < hh; j += 2) { const r = (Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1; if (Math.abs(r) < 0.18) hp(c, i, 84 - hh + j, i < 60 ? "#4f8a6e" : "#2f5646"); else if (Math.abs(r) > 0.9) hp(c, i, 84 - hh + j, "#2a4d3e"); }
    } });
    rect(c, 58.5, 37, 1.5, 11, "#f1f5f9"); rect(c, 54.5, 39.5, 9.5, 1, "#f1f5f9"); rect(c, 59.5, 37, 0.5, 11, "#cbd5e1");
    // mar com ondas
    for (let j = 0; j < 22; j++) rect(c, 0, 84 + j, VW, 1, j < 8 ? "#1e6fa8" : j < 16 ? "#2b86c5" : "#4aa3d9");
    for (let k = 0; k < 18; k++) { const wx = (k * 41 + t * 12) % (VW + 20) - 10; rect(c, wx, 88 + (k % 4) * 4, 8, 1, "#d7efff"); }
    const swimmers: [number, number, number, Appearance][] = [
      [54, 95, 0.8, { skin: 4, hair: "curto", hairColor: 0 }],
      [118, 101, 1, { skin: 1, hair: "longo", hairColor: 3 }],
      [132, 100, 1, { skin: 2, hair: "careca", hairColor: 0, beard: "rala" }],
      [214, 93, 0.75, { skin: 0, hair: "afro", hairColor: 2 }],
    ];
    swimmers.forEach(([sx2, wy, sc, app], i) => {
      const bobY = Math.round(Math.sin(t * 2 + i * 1.7) * 1);
      const sxw = sx2 + Math.sin(t * 0.4 + i) * 4;
      c.save(); c.beginPath(); c.rect(0, 0, VW, wy + bobY); c.clip();
      person(c, { app, outfit: "sunga" }, sxw, wy + bobY + 13 * sc, { scale: sc, shadow: false, flip: i % 2 === 1 });
      c.restore();
      rect(c, sxw - 6 * sc, wy + bobY, 12 * sc, 1, "#d7efff");
      if (Math.floor(t * 3 + i) % 2) { hp(c, sxw - 7 * sc, wy + bobY - 1, "#ffffff"); hp(c, sxw + 7 * sc, wy + bobY - 1.5, "#ffffff"); }
    });
    const foam = Math.round(Math.sin(t * 1.2) * 3);
    rect(c, 0, 106 + foam, VW, 3, "#e0f2fe"); dith(c, 0, 109 + foam, VW, 2, "#e0f2fe", "#e9d8a6");
    // areia
    tex(c, "sand", 0, 110, VW, VH - 110, "#e9d8a6", { seed: 71 });
    for (let k = 0; k < 14; k++) { const fx = (k * 61) % VW, fy = 130 + ((k * 37) % 44); hp(c, fx, fy, "#c9b27a"); hp(c, fx + 1, fy, "#c9b27a"); hp(c, fx + 0.5, fy - 0.5, "#c9b27a"); }   // pegadas
    // quadra: linhas de fita na areia
    const seg = (x0: number, y0: number, x1: number, y1: number, col: string) => {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2));
      for (let i = 0; i <= n; i++) hp(c, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, col);
    };
    seg(70, 128, 250, 128, "#2563eb"); seg(40, 172, 284, 172, "#2563eb"); seg(70, 128, 40, 172, "#2563eb"); seg(250, 128, 284, 172, "#2563eb");
    // rede (vai do fundo para a frente, no meio da quadra)
    const sway = Math.sin(t * 1.6) * 0.4;
    const P = (u: number) => { const base = 128 + 44 * u, sc = 0.7 + 0.3 * u; return { x: 178 - 34 * u, base, top: base - 34 * sc, h: 11 * sc }; };   // u: 0 fundo, 1 frente
    // sombra da rede na areia
    c.save(); c.globalAlpha = 0.16;
    for (let u = 0; u <= 1; u += 0.01) { const q = P(u); rect(c, q.x + 4 + u * 6, q.base - 0.5, 3 + u * 2, 0.5, "#000"); }
    c.restore();
    // malha
    c.save(); c.globalAlpha = 0.6;
    for (let u = 0.02; u < 0.99; u += 0.03) {            // fios verticais
      const q = P(u), sw = sway * Math.sin(u * Math.PI);
      seg(q.x + sw, q.top + 1, q.x + sw * 1.3, q.top + q.h, "#1f2937");
    }
    for (let k = 1; k < 6; k++) {                         // fios horizontais
      const a = P(0), b = P(1), f = k / 6;
      seg(a.x, a.top + a.h * f, b.x + sway, b.top + b.h * f, "#1f2937");
    }
    c.restore();
    // faixas de cima e de baixo
    for (let u = 0; u <= 1; u += 0.008) {
      const q = P(u), sw = sway * Math.sin(u * Math.PI);
      rect(c, q.x + sw - 0.25, q.top - 0.5, 0.5, 2, "#1a1424"); hp(c, q.x + sw, q.top, "#ffffff"); hp(c, q.x + sw, q.top + 0.5, "#ffffff"); hp(c, q.x + sw, q.top + 1, "#cbd5e1");
      hp(c, q.x + sw * 1.3, q.top + q.h, "#f1f5f9");
    }
    // postes com sombra, base enterrada e antenas listradas
    for (const u of [0, 1]) {
      const q = P(u), w = 1 + u;
      floorShadow(c, q.x - 1, q.base, 6 + u * 4, 1.5, 0.25);
      rect(c, q.x - w / 2 - 0.5, q.top - 3, w + 1, q.base - q.top + 3, "#1a1424");
      rect(c, q.x - w / 2, q.top - 2.5, w, q.base - q.top + 2.5, "#c9d1dc");
      rect(c, q.x - w / 2, q.top - 2.5, w / 2, q.base - q.top + 2.5, "#f1f5f9");
      rect(c, q.x - w / 2 - 1, q.base - 1.5, w + 2, 1.5, "#d4bd85");          // areia em volta
      for (let j = 0; j < 7; j++) rect(c, q.x - 0.25, q.top - 9 + j, 0.5, 1, j % 2 ? "#ffffff" : "#dc2626");   // antena
    }
    // lata de Antarctica
    const lata = (x: number, y: number) => { rect(c, x, y - 3, 2, 3, "#1e40af"); rect(c, x, y - 2, 2, 1, "#ffffff"); hp(c, x + 0.5, y - 2, "#dc2626"); rect(c, x, y - 3.5, 2, 0.5, "#cbd5e1"); };
    // cadeira de praia (de lado), listrada
    const cadeira = (x: number, y: number, a: string, b2: string, flip = false) => {
      const X = (dx: number) => (flip ? x - dx : x + dx);
      for (let i = 0; i < 9; i++) rect(c, X(i * 0.35) - (flip ? 2.5 : 0), y - 13 + i, 2.5, 1, i % 3 === 2 ? b2 : a);   // encosto
      rect(c, Math.min(X(3), X(12)), y - 5, 9, 2, a); rect(c, Math.min(X(6), X(9)), y - 5, 3, 2, b2);                  // assento
      rect(c, Math.min(X(3), X(11)), y - 8, 8, 0.5, "#94a3b8");                                                        // braço
      rect(c, X(2.5), y - 4, 0.5, 4, "#94a3b8"); rect(c, X(11), y - 3, 0.5, 3, "#94a3b8"); rect(c, X(4), y - 5, 0.5, 5, "#64748b");
      floorShadow(c, X(7), y, 14, 1.5, 0.18);
    };
    cadeira(281, 156, "#f97316", "#fde047");
    cadeira(312, 156, "#0ea5e9", "#ffffff", true);
    lata(287, 148); lata(299, 155); lata(302, 155.5);
    // carrinho de praia da Antarctica (isopor azul)
    floorShadow(c, 26, 176, 50, 3, 0.2);
    rect(c, 1, 156, 48, 17, "#0b1f4d"); rect(c, 2, 157, 46, 15, "#1e40af"); rect(c, 2, 157, 46, 3, "#2f5fd8"); rect(c, 2, 169, 46, 3, "#173a96");
    rect(c, 2, 161, 46, 7, "#ffffff"); text(c, "ANTARCTICA", 25, 162, "#1e40af", 1, "center");
    rect(c, 0, 154, 50, 2, "#e2e8f0");                                   // tampa
    for (let i = 0; i < 6; i++) lata(5 + i * 7, 154);                     // latas em cima
    for (const wx of [9, 41]) { rect(c, wx - 2, 172, 4, 4, "#1a1424"); hp(c, wx, 173.5, "#94a3b8"); }
    rect(c, 49, 158, 4, 1, "#94a3b8"); rect(c, 52, 158, 1, 12, "#94a3b8"); // alça
    // turma conversando na areia, cada hora um fala
    const talk = [
      { app: { skin: 3, hair: "cacheado", hairColor: 0 } as Appearance, outfit: "praia_grife", x: 14 },
      { app: { skin: 1, hair: "longo", hairColor: 4 } as Appearance, outfit: "regata", x: 28 },
      { app: { skin: 5, hair: "curto", hairColor: 0, beard: "cheia" } as Appearance, outfit: "florida", x: 44 },
    ];
    const who = ((Math.floor((t || 0) / 1.6) % talk.length) + talk.length) % talk.length;   // t pode vir negativo no 1º quadro
    talk.forEach((p2, i) => {
      person(c, { app: p2.app, outfit: p2.outfit }, p2.x, 132, { flip: i === 2 || (i === 1 && who === 2), bob: i === who ? Math.floor(t * 4) % 2 : 0 });
      if (i !== who) lata(p2.x + (i === 2 ? -5 : 4), 122);
    });
    const sp = talk[who].x, bub = 98;
    rect(c, sp - 6, bub, 12, 7, "#1a1424"); rect(c, sp - 5, bub + 1, 10, 5, "#ffffff"); rect(c, sp - 1, bub + 7, 2, 1.5, "#1a1424"); hp(c, sp - 0.5, bub + 6.5, "#ffffff");
    for (let k = 0; k < 3; k++) if (Math.floor(t * 3) % 4 > k) rect(c, sp - 3.5 + k * 3, bub + 3, 1, 1, "#1a1424");
    // jogadores: você + parceiro x Romário + Renato
    const b = Math.floor(t * 3) % 2;
    if (o.me) person(c, o.me, 96, 160, { bob: b });
    person(c, { app: o.partner ?? { skin: 2, hair: "cacheado" }, outfit: "regata" }, 128, 146, { bob: 1 - b });
    person(c, { app: ROMARIO, outfit: "sunga" }, 196, 150, { flip: true, bob: b });
    person(c, { app: RENATO, outfit: "regata" }, 232, 162, { flip: true, bob: 1 - b });
    textOutline(c, "ROMARIO", 196, 118, "#ffd166", "#1a1424", 1, "center");
    textOutline(c, "RENATO", 232, 130, "#ffd166", "#1a1424", 1, "center");
    // bola em arco de um lado pro outro
    const ph = (t * 0.6) % 2, k = ph < 1 ? ph : 2 - ph;
    const bx = 100 + k * 130, by = 140 - Math.sin(k * Math.PI) * 48;
    ball(c, bx, by);
    rect(c, Math.round(bx) - 2, 166, 5, 1, "rgba(0,0,0,.2)");
    // guarda-sol
    floorShadow(c, 274, 160, 32, 3, 0.18);
    rect(c, 290, 120, 1, 40, "#6b4423"); for (let i = 0; i < 26; i += 0.5) rect(c, 277 + i, 118 - Math.sin((i / 26) * Math.PI) * 8, 0.5, 4, (i % 6 < 3 ? (i % 6 < 0.5 ? "#b91c1c" : "#ef4444") : "#ffffff"));
    // canga
    rect(c, 290, 168, 24, 8, "#0ea5e9"); for (let i = 0; i < 24; i += 4) rect(c, 290 + i, 168, 2, 8, "#facc15");
    vignette(c, VW, VH, 0.18);
  };
}

// ------------------------------------------------------------ CHEGAR CEDO: campo do CT ao amanhecer
export function drawAmanhecer(o: { me?: Person | null; coach?: Appearance | null; colors: { p: string; s: string } }): DrawFn {
  return (c, t) => {
    sky(c, VW, 90, "manha");
    rect(c, 150, 70, 20, 20, "#ffe08a"); glow(c, 160, 80, 40, "#ffcf6b", 0.25);
    rect(c, 0, 76, VW, 14, "#3f6e5a");
    tex(c, "grass", 0, 90, VW, 90, "#33a050", { stripes: 16, seed: 81 });
    for (let k = 0; k < 7; k++) tree(c, 12 + k * 50, 72 + (k % 2) * 2, 1, 0, "#2b5a44");
    rect(c, 0, 92, VW, 1, "#ffffff");
    // névoa
    for (let k = 0; k < 6; k++) { c.save(); c.globalAlpha = 0.18; rect(c, ((k * 70 + t * 6) % (VW + 80)) - 60, 96 + k * 6, 70, 4, "#ffffff"); c.restore(); }
    // cones e bolas
    for (let k = 0; k < 6; k++) { rect(c, 40 + k * 40, 150, 4, 5, "#f97316"); px(c, 41 + k * 40, 149, "#f97316"); }
    for (let k = 0; k < 4; k++) ball(c, 60 + k * 55, 168);
    // você correndo de um lado pro outro
    const ph = (t * 0.15) % 2, k = ph < 1 ? ph : 2 - ph;
    if (o.me) person(c, o.me, 40 + k * 240, 140, { bob: Math.floor(t * 8) % 2, flip: ph >= 1 });
    if (o.coach) { person(c, { app: o.coach, outfit: "agasalho", kit: { primary: o.colors.p, secondary: o.colors.s } as KitDesign }, 290, 120, { flip: true }); box(c, 278, 104, 6, 8, "#f8fafc"); }
    // relógio: 06:00
    box(c, 6, 6, 34, 11, "#111827"); text(c, "06:00", 10, 9, "#22c55e");
    vignette(c, VW, VH, 0.2);
  };
}

// ------------------------------------------------------------ ESTÁDIO: torcida do mandante
export function drawTorcida(o: { home: { p: string; s: string; tag: string }; away: { p: string; s: string; tag: string }; fill: number; heat: number; /** performance.now() do último gol do mandante */ goalAt?: number | null; score?: string; minute?: number; night?: boolean }): DrawFn {
  const SW = 320, SH = 100;
  const r = rng(hashColor(o.home.p));
  const seats: { x: number; y: number; away: boolean; ph: number; sk: string; on: boolean }[] = [];
  for (let row = 0; row < 7; row++) for (let i = 0; i < 62; i++) {
    const x = 4 + i * 5 + (row % 2) * 2, y = 18 + row * 9;
    const away = i > 52;
    seats.push({ x, y, away, ph: r() * 6, sk: SKIN_TONES[Math.floor(r() * 6)], on: r() < (away ? 0.55 : Math.max(0.15, o.fill)) });
  }
  return (c, t) => {
    const night = o.night ?? true;
    rect(c, 0, 0, SW, SH, night ? "#0a0f1f" : "#7ec8f2");
    // refletores
    if (night) for (const lx of [30, 290]) { rect(c, lx - 8, 2, 16, 4, "#fff7d6"); glow(c, lx, 6, 30, "#fff3b0", 0.18); }
    // arquibancada (degraus)
    for (let row = 0; row < 7; row++) { tex(c, "concrete", 0, 20 + row * 9, SW, 8, row % 2 ? "#3a3f4a" : "#454b57", { seed: row }); rect(c, 0, 20 + row * 9, SW, 0.5, "#5b6373"); rect(c, 0, 27.5 + row * 9, SW, 1, "#262a33"); }
    const goal = o.goalAt != null && performance.now() - o.goalAt < 4500;
    const intensity = goal ? 1 : Math.min(1, 0.25 + o.heat);
    for (const s of seats) {
      if (!s.on) continue;
      const shirt = s.away ? (Math.floor(s.ph * 10) % 3 ? o.away.p : o.away.s) : (Math.floor(s.ph * 10) % 3 ? o.home.p : o.home.s);
      const jump = Math.sin(t * (goal ? 14 : 6) + s.ph) > 1 - intensity * 1.2 ? 1 : 0;
      tiny(c, s.x, s.y - jump, shirt, s.sk, "#1a1424", goal || (jump === 1 && intensity > 0.6));
    }
    // bandeirão e bandeiras
    for (let i = 0; i < 5; i++) {
      const fx = 20 + i * 46, wv = Math.sin(t * 5 + i);
      rect(c, fx, 10, 1, 14, "#d1d5db");
      for (let k = 0; k < 10; k++) rect(c, fx + 1 + k, 10 + Math.round(Math.sin(t * 6 - k * 0.6 + i) * 1.2 * (0.5 + intensity)), 1, 6, k % 4 < 2 ? o.home.p : o.home.s);
      void wv;
    }
    // bandeirão gigante descendo
    const bw = 70; const bx = 110;
    rect(c, bx, 22, bw, 22, o.home.p); rect(c, bx, 30, bw, 6, o.home.s);
    textOutline(c, o.home.tag, bx + bw / 2, 31, o.home.p, o.home.s, 1, "center");
    // setor visitante
    rect(c, 266, 16, 1, 66, "#9ca3af"); text(c, o.away.tag, 292, 12, o.away.s === "#ffffff" ? "#ffffff" : o.away.p, 1, "center");
    // sinalizadores e fumaça no gol
    if (goal) for (let k = 0; k < 14; k++) { const fx = (k * 23 + 7) % 250, fy = 14 + (k % 5) * 12; glow(c, fx, fy, 6, "#ff4d4d", 0.6); px(c, fx, fy, "#ffd166"); }
    // gramado e placar
    tex(c, "grass", 0, 84, SW, 16, "#33a050", { stripes: 10, seed: 91 });
    rect(c, 0, 82, SW, 2, "#1f2937"); for (let i = 0; i < SW; i += 40) { rect(c, i + 2, 82, 36, 2, Math.floor(t / 3 + i / 40) % 2 ? o.home.p : "#111827"); }   // placas de publicidade
    rect(c, 0, 84, SW, 1, "#ffffff");
    if (o.score) { box(c, 124, 86, 72, 12, "#0b0f1a"); text(c, `${o.home.tag} ${o.score} ${o.away.tag}`, 160, 89, "#facc15", 1, "center"); }
    if (o.minute != null) text(c, `${o.minute}'`, 200, 89, "#ffffff");
    if (goal) textOutline(c, "GOOOL!", 160, 46, "#ffd166", "#1a1424", 3, "center");
  };
}
function hashColor(s: string) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }

// ------------------------------------------------------------ TROFÉUS (48 x 56)
export type TrophyKind = "serie_a" | "serie_b" | "serie_c" | "serie_d" | "copa_brasil" | "libertadores" | "sulamericana" | "supercopa";
export const TW = 48, TH = 56;
/** linha de metal com brilho (cilindro): luz forte à esquerda, reflexo e sombra à direita */
function metalRow(c: Ctx, cx: number, y: number, half: number, col: string, h = 1) {
  if (half <= 0) return;
  // as faixas de meio pixel da mesma cor viram um retângulo só (mesma área coberta, mesmo desenho)
  const tone = (t: number) => (t < 0.08 ? 0 : t < 0.2 ? 1 : t < 0.32 ? 2 : t < 0.42 ? 3 : t > 0.9 ? 4 : t > 0.72 ? 5 : 6);
  const cols = [shade(col, -0.45), shade(col, 0.15), shade(col, 0.55), shade(col, 0.25), shade(col, -0.5), shade(col, -0.25), col];
  if (!plainGrid(c)) {   // taça encolhida/girada: faixa por faixa, como sempre foi
    for (let x = -half; x < half; x += 0.5) rect(c, cx + x, y, 0.5, h, cols[tone((x + half) / (half * 2))]);
  } else {
  let runX = -half, runK = tone(0);
  for (let x = -half; x < half; x += 0.5) {
    const k = tone((x + half) / (half * 2));
    if (k !== runK) { metalRun(c, cx + runX, cx + x, y, h, cols[runK]); runX = x; runK = k; }
  }
  metalRun(c, cx + runX, cx + Math.ceil((half * 2) / 0.5) * 0.5 - half, y, h, cols[runK]);
  }
  rect(c, cx - half - 0.5, y, 0.5, h, "#1a1424"); rect(c, cx + half, y, 0.5, h, "#1a1424");
}
/** faixas de meio pixel de a até b (b = início da próxima): cobre de q(a) até q(b), igual às faixas separadas */
function metalRun(c: Ctx, a: number, b: number, y: number, h: number, col: string) {
  const R = 2, x0 = Math.round(a * R) / R, x1 = Math.round(b * R) / R;
  if (x1 > x0) rect(c, x0, y, x1 - x0, h, col);
}
/** perfil de taça: meia-largura por linha (de cima pra baixo) */
function cupShape(c: Ctx, cx: number, y0: number, halves: number[], col: string) {
  rect(c, cx - halves[0] - 0.5, y0 - 0.5, halves[0] * 2 + 1, 0.5, "#1a1424");
  halves.forEach((hw, i) => metalRow(c, cx, y0 + i, hw, col));
  const last = halves[halves.length - 1];
  rect(c, cx - last - 0.5, y0 + halves.length, last * 2 + 1, 0.5, "#1a1424");
}
function handle(c: Ctx, cx: number, y: number, dir: 1 | -1, col: string, r = 5) {
  for (let a = -Math.PI / 2; a <= Math.PI / 2; a += 0.12) {
    const x = cx + dir * Math.cos(a) * r, yy = y + Math.sin(a) * r * 1.2;
    rect(c, x - 0.75, yy - 0.75, 1.5, 1.5, "#1a1424");
  }
  for (let a = -Math.PI / 2; a <= Math.PI / 2; a += 0.12) {
    const x = cx + dir * Math.cos(a) * r, yy = y + Math.sin(a) * r * 1.2;
    hp(c, x - 0.25, yy - 0.25, a < 0 ? shade(col, 0.35) : shade(col, -0.2));
  }
}
function pedestal(c: Ctx, col: string, band: string) {
  floorShadow(c, 9, 53, 30, 2, 0.35);
  rect(c, 11, 44, 26, 10, "#1a1424");
  tex(c, "wood", 11.5, 44.5, 25, 9, col, { size: 3, seed: 2 });
  rect(c, 11.5, 44.5, 25, 0.5, shade(col, 0.3));
  rect(c, 14, 47.5, 20, 3, "#1a1424"); for (let x = 14.5; x < 33.5; x += 0.5) rect(c, x, 48, 0.5, 2, x < 18 ? shade(band, 0.45) : x > 30 ? shade(band, -0.3) : band);
}
export function drawTrophy(kind: TrophyKind): DrawFn {
  // a taça é parada: desenha uma vez e cola; só o brilho pisca por cima
  const body = (c: Ctx) => {
    const gold = "#e8b83a", silver = "#c9d1dc", bronze = "#c47a3a", copper = "#b0663b";
    if (kind === "libertadores") {
      pedestal(c, "#5a3a22", gold);
      cupShape(c, 24, 36, [7, 7, 6.5, 6, 6, 6, 6, 6], silver);                    // base prateada
      cupShape(c, 24, 16, [8, 8, 7.5, 7, 6, 5, 4, 3.5, 3, 3, 3, 3, 3, 3, 3, 3, 3.5, 4, 4.5, 5], silver);
      cupShape(c, 24, 7, [2.5, 3, 3.5, 3.5, 3, 2.5, 2, 2, 2], silver);           // jogadorzinho
      rect(c, 22.5, 4, 3, 3, "#1a1424"); metalRow(c, 24, 4.5, 1, silver, 2);
      handle(c, 16, 20, -1, silver, 4); handle(c, 32, 20, 1, silver, 4);
    } else if (kind === "sulamericana") {
      pedestal(c, "#1e3a8a", silver);
      cupShape(c, 24, 26, [5, 4.5, 4, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 4, 4.5, 5, 6, 6.5, 7, 7.5], silver);
      for (let j = -9; j <= 9; j += 0.5) { const hw = Math.sqrt(81 - j * j); metalRow(c, 24, 15 + j, hw, "#d7e3f0", 0.5); }   // globo
      for (let a = 0; a < Math.PI * 2; a += 0.2) hp(c, 24 + Math.cos(a) * 9, 15 + Math.sin(a) * 9, "#1a1424");
      for (let j = -8; j <= 8; j += 4) rect(c, 24 - Math.sqrt(81 - j * j) + 0.5, 15 + j, Math.sqrt(81 - j * j) * 2 - 1, 0.5, "#8a94a3");
    } else if (kind === "copa_brasil") {
      pedestal(c, "#14532d", gold);
      cupShape(c, 24, 34, [3, 3, 3, 3.5, 4.5, 5.5, 6.5, 7, 7, 7], gold);
      cupShape(c, 24, 10, [10, 10, 9.5, 9.5, 9, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5, 4.5, 4, 3.5, 3, 3, 3, 3, 3, 3, 3, 3], gold);
      handle(c, 14, 16, -1, gold, 5); handle(c, 34, 16, 1, gold, 5);
      rect(c, 19, 5, 10, 5, "#1a1424"); rect(c, 19.5, 5.5, 9, 2, "#16a34a"); rect(c, 19.5, 7.5, 9, 2, "#facc15"); rect(c, 19.5, 5.5, 9, 0.5, "#4ade80");
    } else if (kind === "supercopa") {
      pedestal(c, "#111827", gold);
      cupShape(c, 24, 12, [4, 5, 6, 6.5, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7.5, 8, 8, 8], gold);
      for (let k = 0; k < 5; k++) rect(c, 18, 18 + k * 5, 12, 0.5, shade(gold, -0.4));
      cupShape(c, 24, 6, [2, 3, 3.5, 3.5, 3, 2.5], "#fde68a");
    } else {
      const col = kind === "serie_a" ? gold : kind === "serie_b" ? silver : kind === "serie_c" ? bronze : copper;
      pedestal(c, "#0b3d2e", col);
      cupShape(c, 24, 30, [2.5, 2.5, 2.5, 3, 3.5, 4.5, 5.5, 6.5, 7, 7, 7, 7, 7, 7], col);
      cupShape(c, 24, 7, [12, 12, 11.5, 11.5, 11, 11, 10.5, 10, 9.5, 9, 8.5, 8, 7.5, 7, 6, 5, 4, 3.5, 3, 3, 3, 3, 2.5], col);
      handle(c, 12, 12, -1, col, 5); handle(c, 36, 12, 1, col, 5);
      const letter = kind === "serie_a" ? "A" : kind === "serie_b" ? "B" : kind === "serie_c" ? "C" : "D";
      text(c, letter, 25, 11, shade(col, -0.5), 2, "center"); text(c, letter, 24.5, 10.5, shade(col, 0.2), 2, "center");
    }
  };
  const [sx, sy] = kind === "libertadores" ? [21, 18] : kind === "sulamericana" ? [20, 10] : kind === "copa_brasil" ? [18, 13] : kind === "supercopa" ? [20, 14] : [16, 10];
  return (c, t) => {
    cachedArt(c, "taca:" + kind, TW, TH, body);
    if (Math.floor(t * 2) % 7 === 0) { hp(c, sx, sy, "#ffffff"); hp(c, sx - 0.5, sy + 0.5, "#ffffff"); hp(c, sx + 0.5, sy + 0.5, "#ffffff"); hp(c, sx, sy + 1, "#ffffff"); hp(c, sx, sy + 0.5, "#fffbe6"); }
  };
}

// ------------------------------------------------------------ ITENS DA LOJA (64 x 44)
export const IW = 64, IH = 44;
export function drawItem(id: string, me?: Person | null): DrawFn {
  return (c, t) => {
    rect(c, 0, 0, IW, IH, "#141f3d");
    for (let k = 0; k < 9; k++) hp(c, (k * 23) % IW, (k * 11) % 26, "#2a3a66");
    const ground = () => { tex(c, "grass", 0, 38, IW, 6, "#2f9a4c", { seed: 3 }); rect(c, 0, 38, IW, 0.5, "#4fbf6a"); };
    const win = (x: number, y: number, w: number, h: number, lit = false) => {
      box(c, x, y, w, h, lit ? "#fde68a" : "#7fb3d5");
      if (!lit) { hp(c, x + 1, y + h - 2, "#d7ecf9"); hp(c, x + 1.5, y + h - 2.5, "#d7ecf9"); }
      rect(c, x + w / 2 - 0.25, y + 0.5, 0.5, h - 1, "#3a5f86"); rect(c, x - 0.5, y + h, w + 1, 0.5, "#e5e7eb");
    };
    const house = (w: number, h: number, wall: string, roof: string, kind: "brick" | "plaster" = "plaster", extra?: () => void) => {
      ground(); const x = 32 - w / 2, y = 38 - h;
      floorShadow(c, x + 1, 38, w + 2, 1.5, 0.3);
      rect(c, x, y + 6, w, h - 6, "#1a1424");
      tex(c, kind, x + 0.5, y + 6.5, w - 1, h - 7, wall, { seed: w });
      // telhado de telha
      for (let j = 0; j < 7; j += 0.5) { const ww = w + 4 - (6.5 - j) * 0.6; rect(c, 32 - ww / 2, y + j, ww, 0.5, j === 0 ? "#1a1424" : Math.floor(j * 2) % 3 === 0 ? shade(roof, -0.25) : j < 2 ? shade(roof, 0.15) : roof); }
      rect(c, x - 2, y + 6.5, w + 4, 0.5, "#1a1424");
      c.save(); c.globalAlpha = 0.2; rect(c, x + 0.5, y + 7, w - 1, 1, "#000"); c.restore();
      box(c, 30, 38 - 9, 5, 9, "#6b4423"); hp(c, 33.5, 38 - 5, "#facc15");
      win(x + 3, y + 10, 5, 5); if (w > 20) win(x + w - 8, y + 10, 5, 5);
      extra?.();
    };
    const car = (body: string, long: number, low: boolean, extra?: () => void) => {
      ground(); const x = 32 - long / 2, y = low ? 28 : 24, bh = low ? 8 : 10;
      floorShadow(c, x + 1, 38, long - 2, 1.5, 0.4);
      // cabine arredondada
      const cab = low ? 5 : 7, cx0 = x + long * 0.22, cw = long * 0.5;
      for (let j = 0; j < cab; j += 0.5) { const inset = Math.max(0, (cab - j) * 0.6 - 0.5); rect(c, cx0 + inset - 0.5, y - cab + j, cw - inset * 2 + 1, 0.5, "#1a1424"); rect(c, cx0 + inset, y - cab + j, cw - inset * 2, 0.5, j < 1 ? shade(body, 0.25) : shade(body, -0.05)); }
      rect(c, cx0 + 2, y - cab + 1.5, cw * 0.42, cab - 2, "#9fd3f5"); rect(c, cx0 + cw * 0.52, y - cab + 1.5, cw * 0.4, cab - 2, "#7fb8dc");
      for (let k = 0; k < cab - 2; k += 0.5) hp(c, cx0 + 2.5 + k, y - 1.5 - k, "#e0f2fe");
      // carroceria com brilho
      rect(c, x, y, long, bh, "#1a1424");
      for (let j = 0.5; j < bh - 0.5; j += 0.5) rect(c, x + 0.5, y + j, long - 1, 0.5, j < 1.5 ? shade(body, 0.35) : j < 3 ? shade(body, 0.1) : j > bh - 2.5 ? shade(body, -0.3) : body);
      rect(c, x + 2, y + bh * 0.45, long - 4, 0.5, shade(body, -0.35));   // friso
      rect(c, x + long - 2, y + 2, 1.5, 1.5, "#fde68a"); rect(c, x + 0.5, y + 2, 1, 1.5, "#ef4444");
      for (const wx of [x + 3, x + long - 10]) {
        rect(c, wx, y + bh - 3, 7, 7, "#1a1424"); rect(c, wx + 0.5, y + bh - 2.5, 6, 6, "#1f2023");
        rect(c, wx + 2, y + bh - 1, 3, 3, "#9aa3b2"); hp(c, wx + 2, y + bh - 1, "#e5e7eb"); hp(c, wx + 3, y + bh, "#4b5563");
      }
      extra?.();
    };
    switch (id) {
      case "kitnet": house(18, 20, "#c4b49a", "#7c5a3a", "plaster"); break;
      case "apartamento": {
        ground(); floorShadow(c, 20, 38, 26, 1.5, 0.3);
        rect(c, 20, 4, 24, 34, "#1a1424"); tex(c, "tile", 20.5, 4.5, 23, 33, "#94a3b8", { size: 4, seed: 9, alt: "#7c8aa0" });
        for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) win(23 + i * 7, 8 + j * 7, 4, 4, (i + j) % 2 === 1);
        rect(c, 20.5, 4.5, 23, 1, "#cbd5e1"); break;
      }
      case "casa": house(30, 26, "#f3e8d0", "#b5452a", "brick", () => { tree(c, 7, 30, 0.6, 0, "#2f7a3a"); }); break;
      case "casa_praia": {
        sky(c, IW, 30, "dia");
        rect(c, 0, 30, IW, 8, "#2b86c5"); tex(c, "water", 0, 30, IW, 8, "#2b86c5", { seed: 5 });
        tex(c, "sand", 0, 38, IW, 6, "#e9d8a6", { seed: 5 });
        floorShadow(c, 14, 38, 32, 1.5, 0.25);
        box(c, 14, 16, 30, 22, "#ffffff"); win(18, 21, 7, 6); win(32, 21, 7, 6);
        rect(c, 11, 11, 36, 5.5, "#1a1424"); rect(c, 11.5, 11.5, 35, 4.5, "#0ea5e9"); rect(c, 11.5, 11.5, 35, 1, "#7dd3fc");
        rect(c, 51, 17, 1.5, 21, "#6b4423"); for (let k = -3; k <= 3; k++) rect(c, 51.5 + k * 1.6, 15 + Math.abs(k) * 0.8, 2, 1, k % 2 ? "#2f8f3a" : "#3fa84a");
        break;
      }
      case "mansao": house(52, 32, "#f8fafc", "#1f2937", "plaster", () => {
        rect(c, 7, 36.5, 50, 1.5, "#38bdf8"); rect(c, 7, 36.5, 50, 0.5, "#bae6fd");
        for (let k = 0; k < 4; k++) { rect(c, 12 + k * 12, 16, 2, 20, "#e5e7eb"); rect(c, 12 + k * 12, 16, 0.5, 20, "#ffffff"); rect(c, 13.5 + k * 12, 16, 0.5, 20, "#9aa3b2"); }
        glow(c, 32, 20, 18, "#fde68a", 0.15);
      }); break;
      case "bike": {
        ground();
        for (const bx of [20, 42]) { for (let a = 0; a < 40; a++) { const an = (a / 40) * Math.PI * 2; hp(c, bx + Math.cos(an) * 6, 31 + Math.sin(an) * 6, "#111"); hp(c, bx + Math.cos(an) * 5.5, 31 + Math.sin(an) * 5.5, "#374151"); }
          for (let k = 0; k < 4; k++) { const an = (k / 4) * Math.PI + t * 4; for (let r = 0; r < 5; r += 0.5) hp(c, bx + Math.cos(an) * r, 31 + Math.sin(an) * r, "#9aa3b2"); } }
        rect(c, 22, 26, 20, 1, "#dc2626"); rect(c, 22, 26, 20, 0.5, "#f87171"); rect(c, 30, 22, 1, 6, "#dc2626"); rect(c, 27, 21, 6, 1, "#111"); rect(c, 40, 22, 1, 5, "#9aa3b2"); rect(c, 38, 21, 4, 1, "#111");
        break;
      }
      case "moto": car("#dc2626", 30, true); break;
      case "popular": car("#9ca3af", 36, false); break;
      case "seda": car("#1f2937", 44, false); break;
      case "suv": car("#f1f5f9", 46, false); break;
      case "esportivo": car("#ef4444", 50, true, () => { rect(c, 5, 25, 5, 1.5, "#1a1424"); rect(c, 7, 26.5, 1, 2, "#1a1424"); }); break;
      case "importado": car("#facc15", 52, true, () => glow(c, 32, 30, 20, "#fde68a", 0.2)); break;
      case "oculos": {
        for (const lx of [13, 35]) {
          rect(c, lx, 15, 16, 12, "#1a1424");
          for (let j = 0.5; j < 11.5; j += 0.5) rect(c, lx + 0.5, 15 + j, 15, 0.5, mix("#0b0f1a", "#3b4a6b", j / 12));
          for (let k = 0; k < 6; k += 0.5) hp(c, lx + 3 + k, 17 + k * 0.6, "#c7d2fe");
        }
        rect(c, 29, 17, 6, 2, "#1a1424"); rect(c, 29, 17, 6, 0.5, "#6b7280"); break;
      }
      case "cordao": {
        for (let a = 0; a < 60; a++) { const an = (a / 60) * Math.PI; const xx = 32 + Math.cos(an) * 16, yy = 6 + Math.sin(an) * 22; rect(c, xx - 0.5, yy - 0.5, 1.5, 1.5, "#7a5a10"); hp(c, xx, yy, a % 2 ? "#fde68a" : "#e8b83a"); }
        rect(c, 27.5, 27.5, 10, 10, "#7a5a10"); for (let j = 0; j < 9; j += 0.5) metalRow(c, 32.5, 28 + j, 4.5, "#e8b83a", 0.5);
        text(c, "10", 32.5, 30, "#7a5a10", 1, "center");
        if (Math.floor(t * 2) % 5 === 0) { hp(c, 30, 29, "#ffffff"); hp(c, 30.5, 29.5, "#ffffff"); } break;
      }
      case "relogio": {
        for (let j = 3; j < 41; j += 0.5) metalRow(c, 32.5, j, 4.5, "#4b5563", 0.5);
        rect(c, 22, 12, 21, 19, "#1a1424"); for (let j = 0; j < 18; j += 0.5) metalRow(c, 32.5, 12.5 + j, 10, "#e8b83a", 0.5);
        rect(c, 25, 15, 15, 13, "#1a1424"); rect(c, 25.5, 15.5, 14, 12, "#0b0f1a");
        for (let k = 0; k < 12; k++) { const an = (k / 12) * Math.PI * 2; hp(c, 32.5 + Math.cos(an) * 5.5, 21.5 + Math.sin(an) * 5, "#e8b83a"); }
        for (let r = 0; r < 4; r += 0.5) hp(c, 32.5, 21.5 - r, "#e5e7eb");
        for (let r = 0; r < 5; r += 0.5) hp(c, 32.5 + Math.cos(t) * r, 21.5 + Math.sin(t) * r, "#ef4444");
        hp(c, 32.5, 21.5, "#ffffff"); break;
      }
      case "loft": house(34, 30, "#9c5a3c", "#2a2e36", "brick", () => { for (let k = 0; k < 3; k++) win(18 + k * 10, 17, 7, 6, k === 1); }); break;
      case "sobrado": house(28, 34, "#d9e3ea", "#7c3f2a", "plaster", () => { win(21, 13, 5, 5, true); win(38, 13, 5, 5); rect(c, 18, 24, 28, 1, "#f4f4f4"); for (let k = 0; k < 14; k++) rect(c, 18.5 + k * 2, 21, 0.5, 3, "#f4f4f4"); }); break;
      case "sitio": house(32, 22, "#f3ead2", "#8a4a2a", "plaster", () => {
        tree(c, 6, 32, 0.7, 0, "#2f7a3a"); tree(c, 58, 34, 0.6, 1, "#3c8f3d");
        rect(c, 40, 39, 22, 4, "#1a1424"); rect(c, 40.5, 39.5, 21, 3, "#3d8fc6"); for (let k = 0; k < 4; k++) rect(c, 42 + ((k * 5 + t * 3) % 17), 40 + (k % 3), 2.5, 0.5, "#9bd4f2");
        for (let k = 0; k < 6; k++) { rect(c, 2 + k * 5, 35, 1, 5, "#a8774b"); } rect(c, 2, 36, 27, 0.5, "#a8774b"); rect(c, 2, 38, 27, 0.5, "#a8774b");
      }); break;
      case "cobertura": {
        sky(c, IW, IH, "tarde");
        for (let k = 0; k < 9; k++) { const h = 8 + ((k * 13) % 14); rect(c, k * 7.5, IH - h, 6.5, h, "#2b2350"); for (let j = 2; j < h; j += 3) for (let i = 1; i < 6; i += 2) if ((k + i + j) % 3) hp(c, k * 7.5 + i, IH - h + j, "#fde68a"); }
        rect(c, 10, 26, 44, 18, "#1a1424"); rect(c, 10.5, 26.5, 43, 17.5, "#e6edf2"); for (let j = 0; j < 2; j++) for (let i = 0; i < 5; i++) win(13 + i * 8, 30 + j * 7, 5, 4, (i + j) % 2 === 0);
        rect(c, 8, 24, 48, 2.5, "#1a1424"); rect(c, 8.5, 24.5, 47, 1.5, "#f8fafc");
        rect(c, 12, 20.5, 22, 3.5, "#1a1424"); rect(c, 12.5, 21, 21, 3, "#38bdf8"); rect(c, 12.5 + ((t * 4) % 16), 21.5, 4, 0.5, "#e0f7ff");
        rect(c, 40, 12, 14, 12, "#1a1424"); rect(c, 40.5, 12.5, 13, 11.5, "#f8fafc"); win(42, 15, 10, 6, true);
        rect(c, 36.5, 14, 1, 10, "#6b4423"); for (let k = -3; k <= 3; k++) rect(c, 36.5 + k * 1.5, 12.5 + Math.abs(k) * 0.7, 2, 1, "#3fa84a");
        break;
      }
      case "fazenda": house(44, 28, "#f8f4ea", "#a3372c", "plaster", () => {
        for (let k = 0; k < 2; k++) win(20 + k * 18, 20, 5, 5);
        for (const [vx, d] of [[6, 0], [56, 1.5]] as const) { const b = Math.sin(t * 2 + d) > 0.6 ? 0.5 : 0; rect(c, vx - 3, 36, 7, 4, "#1a1424"); rect(c, vx - 2.5, 36.5, 6, 3, "#f8fafc"); rect(c, vx - 1, 36.5, 2, 1.5, "#1a1424"); rect(c, vx + 3, 35 + b, 3, 2.5, "#f8fafc"); hp(c, vx + 5, 35.5 + b, "#1a1424"); rect(c, vx - 2, 40, 1, 2, "#e5e7eb"); rect(c, vx + 2, 40, 1, 2, "#e5e7eb"); }
      }); break;
      case "ilha": {
        sky(c, IW, 26, "dia"); tex(c, "water", 0, 24, IW, 20, "#1f9ad0", { seed: 8 });
        for (let k = 0; k < 7; k++) rect(c, (k * 11 + t * 2) % 62, 27 + (k * 5) % 16, 4, 0.5, "#bdeeff");
        for (let j = 0; j < 9; j += 0.5) { const w = 48 * Math.sqrt(1 - Math.pow((j - 4) / 5.2, 2)); rect(c, 32 - w / 2, 30 + j, w, 0.5, j > 7 ? "#c9ad6c" : "#f0dca0"); }
        box(c, 22, 18, 20, 14, "#ffffff"); win(25, 22, 5, 5); win(34, 22, 5, 5, true);
        for (let j = 0; j < 5; j += 0.5) { const w = 12 + j * 3; rect(c, 32 - w / 2, 13 + j, w, 0.5, j % 1 ? "#b8863a" : "#dba94e"); }
        for (const [px0, d] of [[14, 1], [50, -1]] as const) { for (let j = 0; j < 16; j += 0.5) rect(c, px0 + d * j * 0.12, 34 - j, 1.5, 0.5, "#7b5532"); for (let k = -4; k <= 4; k++) rect(c, px0 + d * 2 + k * 1.5 + Math.sin(t * 1.5) * 0.5, 17 + Math.abs(k) * 0.9, 2.5, 1.5, k % 2 ? "#2f8f3a" : "#58b84a"); }
        rect(c, 48, 38, 12, 1.5, "#8a5a32"); for (let k = 0; k < 4; k++) rect(c, 49 + k * 3, 39, 0.5, 3, "#5a3a20");
        break;
      }
      case "patinete": {
        ground();
        for (const bx of [22, 42]) { rect(c, bx - 2.5, 34, 5, 5, "#1a1424"); rect(c, bx - 1.5, 35, 3, 3, "#6b7280"); hp(c, bx + Math.cos(t * 6), 36.5 + Math.sin(t * 6), "#ffffff"); }
        rect(c, 22, 33, 20, 2, "#1a1424"); rect(c, 22.5, 33.2, 19, 1, "#39c27a");
        for (let j = 0; j < 22; j += 0.5) rect(c, 41 - j * 0.12, 33 - j, 1.5, 0.5, "#4b5563"); rect(c, 35, 10.5, 7, 1.5, "#1a1424"); hp(c, 41, 13, "#fde68a"); glow(c, 43, 14, 8, "#fde68a", 0.25);
        break;
      }
      case "moto_esportiva": {
        ground(); floorShadow(c, 14, 38, 36, 1.5, 0.4);
        for (const bx of [19, 45]) { for (let r = 5.5; r > 0; r -= 0.5) for (let a = 0; a < 44; a++) { const an = (a / 44) * Math.PI * 2; hp(c, bx + Math.cos(an) * r, 33 + Math.sin(an) * r, r > 3.5 ? "#1a1424" : r > 3 ? "#9aa3b2" : "#2a2e36"); } for (let k = 0; k < 3; k++) { const an = t * 5 + (k / 3) * 6.28; for (let r = 0; r < 3; r += 0.5) hp(c, bx + Math.cos(an) * r, 33 + Math.sin(an) * r, "#cbd5e1"); } }
        for (let j = 0; j < 8; j += 0.5) { const w = 24 - j * 1.2; rect(c, 21 + j * 0.8, 24 + j, w, 0.5, j < 1 ? "#7cc4ff" : j > 5 ? "#12509c" : "#1f7ae0"); }
        rect(c, 14, 22, 12, 2, "#1a1424"); rect(c, 38, 18, 6, 6, "#1f7ae0"); rect(c, 42, 16, 3, 5, "#a6dcff"); rect(c, 36, 17, 5, 1, "#1a1424"); rect(c, 24, 32, 12, 1.5, "#9aa3b2"); hp(c, 45, 22, "#fde68a"); glow(c, 46, 22, 9, "#fde68a", 0.3);
        break;
      }
      case "fusca": {
        ground(); floorShadow(c, 12, 38, 40, 1.5, 0.4);
        for (let j = 0; j < 22; j += 0.5) { const w = j < 11 ? 22 * Math.sqrt(1 - Math.pow((11 - j) / 11.5, 2)) + 2 : 40 * Math.sqrt(1 - Math.pow((j - 17) / 9, 2)); rect(c, 32 - w / 2 - 0.5, 14 + j, w + 1, 0.5, "#1a1424"); rect(c, 32 - w / 2, 14 + j, w, 0.5, j < 3 ? "#a5e3fa" : j > 18 ? "#2f7fa0" : "#4fb3d9"); }
        rect(c, 24, 18, 7, 6, "#e0f2fe"); rect(c, 33, 18, 7, 6, "#bfe2f8"); rect(c, 31.5, 17, 1, 18, "#2f7fa0"); rect(c, 12, 34, 40, 1, "#e5e7eb"); rect(c, 49, 28, 2.5, 2.5, "#fde68a"); rect(c, 12.5, 28, 1.5, 2, "#ef4444");
        for (const wx of [17, 40]) { rect(c, wx, 32, 8, 8, "#1a1424"); rect(c, wx + 2, 34, 4, 4, "#f4f4f4"); rect(c, wx + 3, 35, 2, 2, "#9aa3b2"); }
        break;
      }
      case "hatch": car("#f97316", 38, false, () => { rect(c, 22, 16.5, 18, 1, "#1a1424"); rect(c, 13, 27, 38, 0.5, "#1a1424"); }); break;
      case "picape": car("#7a1f2b", 52, false, () => { rect(c, 6, 22, 14, 2, "#1a1424"); rect(c, 18, 15, 1.5, 9, "#4b5563"); rect(c, 6, 24, 14, 0.5, "#b23a48"); }); break;
      case "jipe": car("#5b6b3a", 42, false, () => { rect(c, 9, 25, 4, 7, "#1a1424"); rect(c, 10, 26, 2, 5, "#4b5563"); rect(c, 20, 15.5, 22, 1.5, "#1a1424"); for (let k = 0; k < 4; k++) hp(c, 22 + k * 5, 15, "#fde68a"); }); break;
      case "conversivel": car("#f5f5f4", 48, true, () => { rect(c, 18, 21, 24, 4, "#9a3b2a"); rect(c, 19, 22, 10, 3, "#c2553f"); rect(c, 31, 22, 8, 3, "#c2553f"); for (let j = 0; j < 6; j += 0.5) rect(c, 42 - j * 0.6, 27 - j, 1, 0.5, "#bfe2f8"); }); break;
      case "eletrico": car("#64748b", 46, true, () => { rect(c, 9, 30, 46, 0.5, "#38bdf8"); glow(c, 32, 31, 22, "#38bdf8", 0.2 + Math.sin(t * 3) * 0.08); text(c, "E", 14, 30, "#e0f2fe", 1, "center"); }); break;
      case "blindado": car("#15171c", 54, false, () => { rect(c, 20, 18.5, 26, 4.5, "#2a3340"); rect(c, 5.5, 28, 53, 1, "#8d99ab"); glow(c, 58, 27, 12, "#fff6d8", 0.3); }); break;
      case "alfa_spider": car("#c8102e", 46, true, () => { rect(c, 17, 21, 26, 7, "#3a2418"); rect(c, 19, 22, 9, 5, "#c9a06a"); rect(c, 30, 22, 9, 5, "#c9a06a"); for (let j = 0; j < 6; j += 0.5) rect(c, 43 - j * 0.6, 28 - j, 1, 0.5, "#bfe2f8"); rect(c, 9, 32, 46, 0.5, "#e5e7eb"); rect(c, 53, 29, 2, 2, "#fde68a"); rect(c, 9.5, 29, 1.5, 2, "#ef4444"); }); break;
      case "corvette63": car("#121318", 50, true, () => { rect(c, 31.5, 23, 1, 5, "#121318"); rect(c, 8, 31.5, 48, 0.5, "#cfd8e6"); rect(c, 7.5, 29, 1.5, 1.5, "#ef4444"); rect(c, 7.5, 31, 1.5, 1.5, "#ef4444"); rect(c, 46, 27.5, 8, 0.5, "#3a3e48"); glow(c, 32, 34, 26, "#cfd8e6", 0.12 + Math.sin(t * 2) * 0.05); }); break;
      case "f40": car("#d40000", 52, true, () => { rect(c, 3, 21, 10, 1.5, "#1a1424"); rect(c, 4, 21.5, 8, 0.5, "#d40000"); rect(c, 5, 22.5, 1, 6, "#1a1424"); rect(c, 10, 22.5, 1, 6, "#1a1424"); for (let k = 0; k < 4; k++) rect(c, 13 + k * 2, 25, 1, 3, "#1a1424"); rect(c, 22, 30, 6, 1.5, "#1a1424"); rect(c, 52, 30.5, 2, 1, "#fde68a"); rect(c, 44, 30, 1.5, 1.5, "#facc15"); glow(c, 32, 34, 28, "#ef4444", 0.2 + Math.sin(t * 4) * 0.08); }); break;
      case "hipercarro": car("#7c3aed", 54, true, () => { rect(c, 4, 22, 8, 1.5, "#1a1424"); rect(c, 7, 23.5, 1, 4, "#1a1424"); rect(c, 20, 29, 20, 2, "#1a1424"); rect(c, 21, 29.5, 16, 0.5, "#c4b5fd"); glow(c, 32, 34, 28, "#a78bfa", 0.25 + Math.sin(t * 4) * 0.1); for (let k = 0; k < 3; k++) rect(c, 3 - ((t * 8 + k * 3) % 4), 31 + k, 3, 0.5, "#fb923c"); }); break;
      case "bone_grife": {
        for (let j = 0; j < 14; j += 0.5) { const w = 30 * Math.sqrt(1 - Math.pow((14 - j) / 14.5, 2)) + 2; rect(c, 30 - w / 2 - 0.5, 11 + j, w + 1, 0.5, "#0b0b10"); rect(c, 30 - w / 2, 11 + j, w, 0.5, j < 3 ? "#4b4b56" : "#26262e"); }
        rect(c, 13, 25, 42, 3.5, "#0b0b10"); rect(c, 14, 25.5, 40, 2, "#e8b83a"); rect(c, 14, 25.5, 40, 0.5, "#fde68a"); rect(c, 29, 10, 2, 1.5, "#e8b83a"); text(c, "TC", 30, 17, "#e8b83a", 1, "center"); break;
      }
      case "mochila": {
        rect(c, 26, 5, 12, 5, "#1a1424"); rect(c, 28, 7, 8, 4, "#d9dfeb");
        box(c, 18, 9, 28, 31, "#8a5a32"); rect(c, 18.5, 9.5, 27, 12, "#6b4423"); rect(c, 18.5, 21, 27, 1, "#3b2314"); rect(c, 30, 19, 4, 5, "#e8b83a"); rect(c, 30, 19, 4, 1, "#fde68a"); box(c, 22, 26, 20, 11, "#7a4d2a"); for (let k = 0; k < 18; k += 2) hp(c, 23 + k, 27, "#d9a066"); break;
      }
      case "pulseira": case "corrente_prata": {
        const ouro = id === "pulseira", base = ouro ? "#e8b83a" : "#cfd8e6", luz = ouro ? "#fde68a" : "#ffffff", som = ouro ? "#7a5a10" : "#5b6678";
        const n = ouro ? 26 : 34;
        for (let a = 0; a < n; a++) { const an = ouro ? (a / n) * Math.PI * 2 : (a / (n - 1)) * Math.PI; const xx = 32 + Math.cos(an) * (ouro ? 17 : 20), yy = ouro ? 22 + Math.sin(an) * 12 : 5 + Math.sin(an) * 25; rect(c, xx - 2, yy - 2, 4, 4, som); rect(c, xx - 1.5, yy - 1.5, 3, 3, base); rect(c, xx - 1, yy - 1, 1, 1, luz); if (!ouro && (a + Math.floor(t * 5)) % 7 === 0) hp(c, xx, yy, "#7dd3fc"); }
        if (!ouro) { rect(c, 27, 30, 11, 11, som); rect(c, 27.5, 30.5, 10, 10, "#e8eef7"); text(c, "TC", 32.5, 33, "#3b4a6b", 1, "center"); }
        if (Math.floor(t * 2) % 3 === 0) { rect(c, 44, 12, 3, 0.5, "#ffffff"); rect(c, 45, 11, 0.5, 3, "#ffffff"); } break;
      }
      case "oculos_ouro": {
        for (const lx of [13, 35]) { rect(c, lx, 14, 16, 14, "#7a5a10"); rect(c, lx + 0.5, 14.5, 15, 13, "#e8b83a"); rect(c, lx + 1.5, 15.5, 13, 11, "#7a5a10"); for (let j = 0; j < 10; j += 0.5) rect(c, lx + 2, 16 + j, 12, 0.5, mix("#3a1d08", "#c2703d", j / 10)); for (let k = 0; k < 5; k += 0.5) hp(c, lx + 4 + k, 17 + k * 0.7, "#fde8c8"); }
        rect(c, 29, 17, 6, 1.5, "#e8b83a"); rect(c, 29, 17, 6, 0.5, "#fde68a"); break;
      }
      case "brinco": {
        for (const ex of [22, 42]) { rect(c, ex - 0.5, 8, 1, 8, "#cfd8e6"); for (let j = 0; j < 14; j += 0.5) { const w = j < 5 ? 8 + j * 1.4 : 15 * (1 - (j - 5) / 9); rect(c, ex - w / 2 - 0.5, 16 + j, w + 1, 0.5, "#3b6f94"); rect(c, ex - w / 2, 16 + j, w, 0.5, j < 2 ? "#ffffff" : j < 5 ? "#bff4ff" : "#7dd3fc"); rect(c, ex - w / 6, 16 + j, w / 3, 0.5, "#e6fbff"); } }
        if (Math.floor(t * 3) % 2) { rect(c, 26, 14, 4, 0.5, "#fff"); rect(c, 27.5, 12.5, 0.5, 4, "#fff"); } break;
      }
      case "relogio_diamante": {
        for (let j = 2; j < 42; j += 0.5) metalRow(c, 32.5, j, 5, "#cfd8e6", 0.5);
        for (let a = 0; a < 28; a++) { const an = (a / 28) * 6.28; const xx = 32.5 + Math.cos(an) * 11, yy = 22 + Math.sin(an) * 11; rect(c, xx - 1.5, yy - 1.5, 3, 3, "#5b7f99"); rect(c, xx - 1, yy - 1, 2, 2, (a + Math.floor(t * 6)) % 5 ? "#bff4ff" : "#ffffff"); }
        for (let j = -9; j < 9; j += 0.5) { const w = 18 * Math.sqrt(1 - Math.pow(j / 9.2, 2)); rect(c, 32.5 - w / 2, 22 + j, w, 0.5, "#14213d"); }
        for (let k = 0; k < 12; k++) hp(c, 32.5 + Math.cos(k / 12 * 6.28) * 7, 22 + Math.sin(k / 12 * 6.28) * 7, "#e6fbff");
        for (let r = 0; r < 5; r += 0.5) hp(c, 32.5, 22 - r, "#fff"); for (let r = 0; r < 6; r += 0.5) hp(c, 32.5 + Math.cos(t) * r, 22 + Math.sin(t) * r, "#e8b83a"); break;
      }
      case "videogame": {
        box(c, 14, 4, 36, 22, "#14161d"); rect(c, 16, 6, 32, 18, "#2f9a4c"); rect(c, 31.5, 6, 1, 18, "#d9f3df"); rect(c, 16 + ((t * 9) % 30), 13 + Math.sin(t * 3) * 4, 2, 2, "#ffffff"); rect(c, 20 + Math.sin(t) * 3, 11, 2, 3, "#ef4444"); rect(c, 42 - Math.sin(t) * 3, 16, 2, 3, "#facc15"); rect(c, 30, 26, 4, 3, "#14161d");
        rect(c, 18, 31, 28, 9, "#1a1424"); rect(c, 18.5, 31.5, 27, 8, "#f1f5f9"); rect(c, 22, 34, 5, 1.5, "#1a1424"); rect(c, 23.8, 32.5, 1.5, 5, "#1a1424"); hp(c, 39, 33, "#ef4444"); hp(c, 41, 35, "#3b82f6"); hp(c, 39, 37, "#22c55e"); hp(c, 37, 35, "#facc15"); break;
      }
      case "cachorro": {
        ground(); const b = Math.floor(t * 2) % 2 * 0.5, r = Math.sin(t * 12) * 1.5;
        rect(c, 20, 25 + b, 22, 9, "#5a3a1a"); rect(c, 20.5, 25.5 + b, 21, 8, "#d99a4e"); rect(c, 20.5, 31 + b, 21, 2.5, "#f2d3a0"); for (const lx of [22, 26, 35, 39]) { rect(c, lx, 33, 3, 6, "#5a3a1a"); rect(c, lx + 0.5, 33, 2, 5.5, "#d99a4e"); }
        rect(c, 38, 15 + b, 13, 12, "#5a3a1a"); rect(c, 38.5, 15.5 + b, 12, 11, "#e0a558"); rect(c, 46, 20 + b, 7, 5, "#5a3a1a"); rect(c, 46, 20.5 + b, 6.5, 4, "#f2d3a0"); rect(c, 51, 20 + b, 2, 2, "#1a1424"); rect(c, 44, 18 + b, 1.5, 2, "#1a1424"); rect(c, 37, 14 + b, 4, 8, "#a8682c"); rect(c, 48, 25 + b, 2, 2.5, "#f472b6");
        rect(c, 38, 26 + b, 10, 1.5, "#dc2626"); rect(c, 43, 27 + b, 2, 2, "#facc15"); for (let j = 0; j < 7; j += 0.5) rect(c, 19 - j * 0.4 + r * (j / 7), 25 - j, 2, 0.5, "#a8682c"); break;
      }
      case "sinuca": {
        for (const lx of [14, 46]) { rect(c, lx, 30, 4, 11, "#1a1424"); rect(c, lx + 0.5, 30, 3, 10.5, "#6b3a1c"); } floorShadow(c, 12, 40, 40, 2, 0.25);
        box(c, 8, 15, 48, 17, "#7a3f1d"); rect(c, 11, 18, 42, 10, "#15803d"); rect(c, 11, 18, 42, 1, "#0d5c2b"); for (const [a, b] of [[11, 18], [31, 18], [51, 18], [11, 26], [31, 26], [51, 26]]) rect(c, a, b, 2, 2, "#0b0b10");
        const bx = 17 + ((t * 8) % 16); rect(c, bx, 22, 2, 2, "#ffffff"); (["#facc15", "#ef4444", "#3b82f6", "#1a1424", "#f97316", "#a855f7"]).forEach((k, i) => rect(c, 38 + Math.floor((i + 1) / 2) * 2.2, 22 + ((i % 3) - 1) * 2.2, 2, 2, k)); for (let j = 0; j < 20; j += 0.5) hp(c, bx - 2 - j, 23 + j * 0.35, "#e7c48a"); break;
      }
      case "adega": {
        box(c, 15, 3, 34, 38, "#4a2512"); for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { rect(c, 17.5 + i * 7.5, 5.5 + j * 9, 6.5, 7.5, "#1c0d06"); const k = ["#7f1d3a", "#1f4d3a", "#b8860b", "#3b1030"][(i + j) % 4]; rect(c, 19 + i * 7.5, 7.5 + j * 9, 3.5, 3.5, k); hp(c, 19.5 + i * 7.5, 8 + j * 9, "#f5d7de"); } glow(c, 32, 6, 22, "#fde68a", 0.18); break;
      }
      case "jetski": {
        sky(c, IW, 24, "dia"); tex(c, "water", 0, 23, IW, 21, "#1f8fd0", { seed: 15 }); const b = Math.sin(t * 3);
        for (let j = 0; j < 8; j += 0.5) rect(c, 14 + j, 25 + j + b, 38 - j * 1.4 + (j < 3 ? 4 : 0), 0.5, j < 1 ? "#fca5a5" : j < 4 ? "#ef4444" : "#f8fafc"); rect(c, 22, 20 + b, 15, 5, "#1a1424"); rect(c, 39, 17 + b, 7, 8, "#ef4444"); rect(c, 37, 16 + b, 6, 1.5, "#1a1424");
        for (let k = 0; k < 10; k++) rect(c, 13 - ((t * 14 + k * 3) % 13), 32 + (k % 4) - ((t * 9 + k * 2) % 8), 1.5, 1.5, "#e0f7ff"); rect(c, 4, 34, 54, 1, "#bdeeff"); break;
      }
      case "lancha": case "iate": {
        const i = id === "iate"; sky(c, IW, 26, i ? "tarde" : "dia"); tex(c, "water", 0, 25, IW, 19, i ? "#274b86" : "#1f8fd0", { seed: 16 }); const b = Math.sin(t * 2) * 0.5, x0 = i ? 4 : 10, w0 = i ? 56 : 44;
        for (let j = 0; j < 9; j += 0.5) rect(c, x0 + j * 0.5, 25 + j + b, w0 - j * 1.7, 0.5, j < 0.5 ? "#1a1424" : j < 5 ? "#ffffff" : i ? "#1f2a44" : "#dc2626");
        if (i) { rect(c, 12, 18 + b, 36, 7, "#1a1424"); rect(c, 12.5, 18.5 + b, 35, 6.5, "#f8fafc"); rect(c, 18, 12 + b, 24, 6, "#1a1424"); rect(c, 18.5, 12.5 + b, 23, 5.5, "#f8fafc"); for (let k = 0; k < 8; k++) rect(c, 14.5 + k * 4, 20.5 + b, 2.5, 2, "#fde68a"); for (let k = 0; k < 5; k++) rect(c, 20.5 + k * 4, 14 + b, 2.5, 2, "#fde68a"); rect(c, 29, 5 + b, 1, 7, "#cbd5e1"); rect(c, 26, 7 + b, 7, 1, "#cbd5e1"); }
        else { for (let j = 0; j < 6; j += 0.5) rect(c, 26 + j * 0.8, 25 - j + b, 12 - j, 0.5, "#8fd0f5"); rect(c, 14, 22 + b, 10, 3, "#b91c1c"); rect(c, 12, 15 + b, 1, 10, "#cbd5e1"); rect(c, 8, 15 + b, 4, 3, "#16a34a"); }
        for (let k = 0; k < 8; k++) rect(c, (k * 9 + t * 6) % 62, 36 + (k * 3) % 7, 5, 0.5, "#bdeeff"); break;
      }
      case "helicoptero": case "jatinho": {
        sky(c, IW, IH, "dia"); for (let k = 0; k < 3; k++) { const cx = ((k * 26 - t * 6) % 84 + 84) % 84 - 14; rect(c, cx, 8 + k * 12, 14, 3, "#ffffff"); rect(c, cx + 3, 6 + k * 12, 7, 3, "#ffffff"); } const b = Math.sin(t * 2);
        if (id === "jatinho") {
          for (let j = 0; j < 9; j += 0.5) { const k = Math.sqrt(1 - Math.pow((j - 4.5) / 4.8, 2)); rect(c, 8 + (1 - k) * 8, 18 + j + b, 48 * k, 0.5, j < 1 ? "#1a1424" : j < 5 ? "#ffffff" : "#d4dbe6"); } rect(c, 9, 23 + b, 45, 1, "#e8b83a"); for (let k = 0; k < 6; k++) rect(c, 21 + k * 4.5, 20 + b, 2, 2, "#1f3a5f"); rect(c, 50, 19 + b, 4, 2, "#1f3a5f");
          for (let j = 0; j < 9; j += 0.5) rect(c, 8 + j * 0.7, 18 - 9 + j + b, 5, 0.5, "#14213d"); for (let j = 0; j < 8; j += 0.5) rect(c, 24 - j * 0.9, 26 + j + b, 14 - j * 0.8, 0.5, "#aeb8c6"); box(c, 15, 16 + b, 9, 4, "#8d99ab");
        } else {
          const L = 22 + Math.sin(t * 40) * 8; rect(c, 36 - L, 9 + b, L * 2, 1, "#4b5563"); rect(c, 35.5, 10 + b, 1.5, 5, "#1a1424");
          for (let j = 0; j < 14; j += 0.5) { const w = 24 * Math.sqrt(1 - Math.pow((j - 7) / 7.4, 2)); rect(c, 37 - w / 2 - 0.5, 15 + j + b, w + 1, 0.5, "#1a1424"); rect(c, 37 - w / 2, 15 + j + b, w, 0.5, j < 4 ? "#ef4444" : j < 8 ? "#dc2626" : "#f8fafc"); } rect(c, 40, 18 + b, 8, 5, "#bfe8ff"); rect(c, 7, 19 + b, 20, 3, "#1a1424"); rect(c, 7, 19.5 + b, 20, 2, "#dc2626"); const k = Math.sin(t * 30) * 4; rect(c, 7, 20 - Math.abs(k) + b, 1, Math.abs(k) * 2 + 1, "#4b5563"); rect(c, 26, 32 + b, 24, 1, "#1a1424"); rect(c, 31, 29 + b, 1, 3, "#1a1424"); rect(c, 43, 29 + b, 1, 3, "#1a1424");
        } break;
      }
      case "fone": {
        for (let a = 0; a < 60; a++) { const an = Math.PI + (a / 60) * Math.PI; rect(c, 32 + Math.cos(an) * 14 - 0.5, 26 + Math.sin(an) * 16 - 0.5, 1.5, 1.5, "#1a1424"); hp(c, 32 + Math.cos(an) * 14, 26 + Math.sin(an) * 16, "#374151"); }
        for (const ex of [13, 41]) { box(c, ex, 21, 10, 14, "#dc2626"); rect(c, ex + 2, 23, 6, 10, "#991b1b"); rect(c, ex + 2, 23, 1, 10, "#ef4444"); }
        break;
      }
      case "airpods": {
        // dois fones com a haste + o estojo fechado com a luz verde
        const disco = (cx: number, cy: number, r: number, cor: string) => { for (let j = -r; j < r; j += 0.5) { const w = Math.sqrt(Math.max(0, r * r - (j + 0.25) ** 2)); rect(c, cx - w, cy + j, w * 2, 0.5, cor); } };
        floorShadow(c, 8, 39, 50, 1.5, 0.3);
        for (const [cx, cy, lado] of [[17, 12, 1], [31, 10, -1]] as const) {
          rect(c, cx - 2, cy + 2, 4, 20, "#1a1424"); rect(c, cx - 1.5, cy + 2, 3, 19.5, "#f1f5f9"); rect(c, cx + 0.5 * lado, cy + 4, 1, 16, "#d4dae2"); rect(c, cx - 1.5, cy + 19.5, 3, 1.5, "#9ca3af");
          disco(cx, cy, 5.5, "#1a1424"); disco(cx, cy, 5, "#f8fafc"); disco(cx - 1.5 * lado, cy - 1.5, 1.5, "#ffffff");
          disco(cx + 2.5 * lado, cy + 1, 1.5, "#374151");
        }
        box(c, 40, 23, 18, 15, "#f8fafc"); rect(c, 41, 24, 16, 1, "#ffffff"); rect(c, 41, 28, 16, 0.5, "#cbd5e1"); rect(c, 41, 35, 16, 2, "#e2e8f0");
        hp(c, 48.5, 31, Math.floor(t * 1.5) % 2 ? "#4ade80" : "#166534");
        if (Math.floor(t * 2) % 5 === 0) { hp(c, 15, 9, "#ffffff"); hp(c, 15.5, 9.5, "#ffffff"); }
        break;
      }
      default:
        // roupa: mostra o próprio personagem vestindo
        if (me) person(c, { ...me, outfit: id }, 32, 42, { bob: Math.floor(t * 2) % 2, scale: 1.5 });
    }
  };
}

export { box, rect, text, tint, dith };

// ------------------------------------------------------------ SALA DE CASA COM A TV (a tela fica em 56,13 → 265,123)
export function drawSala(o: { me?: Person | null; tod: TimeOfDay }): DrawFn {
  return (c, t) => {
    const night = o.tod === "noite" || o.tod === "madrugada";
    tex(c, "plaster", 0, 0, VW, 140, "#3a3550", { seed: 95 });
    for (let i = 0; i < VW; i += 12) rect(c, i, 0, 0.5, 140, "#342f49");
    baseboard(c, 140, VW, "#2a2540");
    // janela
    box(c, 6, 20, 40, 50, night ? "#0d1533" : o.tod === "tarde" ? "#f59e6b" : "#8fd0f5");
    rect(c, 25, 21, 1, 48, OUTLINE); rect(c, 7, 44, 38, 1, OUTLINE);
    if (night) for (let k = 0; k < 6; k++) px(c, 9 + ((k * 7) % 34), 24 + ((k * 11) % 40), "#ffffff");
    rect(c, 2, 16, 4, 60, "#7c2d12"); rect(c, 46, 16, 4, 60, "#7c2d12");
    // painel e TV
    rect(c, 48, 6, 224, 124, "#241f33");
    box(c, 52, 9, 217, 118, "#0b0b10");
    rect(c, 140, 127, 40, 3, "#111"); rect(c, 120, 130, 80, 4, "#4b3a2a");
    // brilho da TV na sala
    glow(c, 160, 70, 120, "#4cc9f0", 0.08 + Math.sin(t * 3) * 0.02);
    // estante e planta
    box(c, 278, 40, 36, 96, "#5a3d22"); for (let s = 0; s < 4; s++) rect(c, 280, 60 + s * 20, 32, 2, "#3d2a1a");
    for (let k = 0; k < 6; k++) rect(c, 282 + k * 5, 50 - (k % 3) * 2, 3, 8 + (k % 3) * 2, ["#dc2626", "#2563eb", "#facc15", "#16a34a", "#f4f4f4", "#7c3aed"][k]);
    rect(c, 286, 72, 8, 8, "#facc15"); rect(c, 289, 80, 2, 3, "#b8860b");
    box(c, 296, 74, 12, 6, "#f8fafc"); ball(c, 302, 96);
    // chão e tapete
    tex(c, "wood", 0, 140, VW, 40, "#6b4a2b", { size: 5, seed: 96 });
    baseboard(c, 140, 48, "#2a2540"); baseboard(c, 140, 48, "#2a2540", 272);
    floorShadow(c, 60, 176, 200, 2, 0.25);
    rect(c, 60, 150, 200, 26, "#5a1414"); tex(c, "carpet", 61, 151, 198, 24, "#7f1d1d", { alt: "#c2873a", size: 12 });
    floorShadow(c, 84, 168, 152, 3, 0.3);
    // sofá
    box(c, 90, 140, 140, 28, "#334155"); box(c, 84, 134, 12, 34, "#334155"); box(c, 224, 134, 12, 34, "#334155");
    rect(c, 96, 146, 128, 2, "#475569");
    if (o.me) person(c, o.me, 160, 160, { shadow: false, bob: Math.floor(t * 0.7) % 2 });
    // abajur
    rect(c, 22, 112, 2, 28, "#9ca3af"); rect(c, 16, 104, 14, 8, "#fde68a"); if (night) glow(c, 23, 110, 22, "#fde68a", 0.25);
    if (night) tint(c, VW, VH, "#0b1640", 0.25);
    vignette(c, VW, VH, 0.35);
  };
}
export const CAZE: Appearance = { skin: 2, hair: "cacheado", hairColor: 0, beard: "cheia" };
export const NETO: Appearance = { skin: 1, hair: "careca", hairColor: 4, beard: "nenhuma" };

// ------------------------------------------------------------ CAMPEÃO: cena de levantar a taça (cutscene)
// Linha do tempo: 0–1.6s time no palco e a taça no peito do capitão; 1.6–2.6s ele levanta;
// depois todo mundo pula, confete caindo e fogos estourando.
export function drawCampeao(o: { kind: TrophyKind; me?: Person | null; mates: Person[]; colors: { p: string; s: string }; tag: string; crest?: string | null }): DrawFn {
  const trophy = drawTrophy(o.kind);
  const R = rng(91);
  const confetti = Array.from({ length: 110 }, () => ({ x: R() * VW, y: -R() * 200, v: 14 + R() * 22, w: R() * 6.28, c: [o.colors.p, o.colors.s, "#ffd166", "#ffffff", "#ffd166"][Math.floor(R() * 5)] }));
  const crowd = Array.from({ length: 420 }, (_, i) => ({ x: (i * 37) % VW, y: 58 + ((i * 53) % 52), c: i % 3 === 0 ? o.colors.s : i % 3 === 1 ? o.colors.p : "#cbd5e1", ph: R() * 6 }));
  const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.pow(1 - k, 3));
  return (c, t) => {
    // céu e estádio à noite
    for (let j = 0; j < 60; j++) rect(c, 0, j, VW, 1, mix("#0b1026", "#1e1b4b", j / 60));
    for (let k = 0; k < 40; k++) hp(c, (k * 83) % VW, (k * 29) % 40, (k + Math.floor(t * 2)) % 5 ? "#c7d2fe" : "#ffffff");
    rect(c, 0, 52, VW, 62, "#151a33");
    for (const p of crowd) { const jump = t > 2.6 ? Math.max(0, Math.sin(t * 9 + p.ph)) * 1.5 : 0; rect(c, p.x, p.y - jump, 1.5, 1.5, p.c); }
    for (const lx of [24, 296]) { rect(c, lx - 1, 18, 2, 40, "#334155"); rect(c, lx - 8, 12, 16, 6, "#e2e8f0"); glow(c, lx, 15, 46, "#fff7d6", 0.22); }
    // fogos
    for (let f = 0; f < 4; f++) {
      const per = 1.6, start = 2.2 + f * 0.45, k = ((t - start) % per) / per;
      if (t < start) continue;
      const n = Math.floor((t - start) / per);
      const fx = 50 + ((f * 97 + n * 61) % 220), fy = 18 + ((f * 41 + n * 23) % 30), col = [o.colors.p, "#ffd166", o.colors.s, "#f472b6"][(f + n) % 4];
      if (k < 0.25) { rect(c, fx, fy + (1 - k * 4) * 40, 1, 3, "#fde68a"); continue; }
      const rad = ease((k - 0.25) / 0.75) * 22;
      c.save(); c.globalAlpha = 1 - (k - 0.25) / 0.75;
      for (let a = 0; a < 16; a++) { const an = (a / 16) * Math.PI * 2; rect(c, fx + Math.cos(an) * rad, fy + Math.sin(an) * rad + k * 4, 1.5, 1.5, col); hp(c, fx + Math.cos(an) * rad * 0.6, fy + Math.sin(an) * rad * 0.6, "#ffffff"); }
      c.restore();
    }
    // telão "CAMPEÃO" atrás do palco
    rect(c, 159, 0, 2, 16, "#334155");
    rect(c, 96, 14, 128, 30, "#0b0d14"); rect(c, 97, 15, 126, 28, o.colors.p);
    for (let x = 97; x < 223; x += 6) rect(c, x, 15, 3, 28, shade(o.colors.p, -0.12));
    textOutline(c, "CAMPEOES", 160, 19, "#ffd166", "#1a1424", 2, "center");
    if (!drawCrest(c, o.crest, 160, 38, 12, { pixel: true })) text(c, o.tag, 160, 35, o.colors.s, 1, "center");
    // palco
    rect(c, 0, 112, VW, VH - 112, "#2a1d3a");
    for (let x = 0; x < VW; x += 8) rect(c, x, 112, 4, VH - 112, "#2f2142");
    rect(c, 30, 150, 260, 16, "#0b0d14"); rect(c, 31, 151, 258, 14, "#c9a227"); rect(c, 31, 151, 258, 2, "#f3d27a"); rect(c, 31, 163, 258, 2, "#8a6d16");
    for (let x = 40; x < 282; x += 20) hp(c, x, 157, "#fff7d6");
    lightCone(c, 160, 0, 30, 150, 132, "#fff7d6", 0.08);
    // time no palco
    const lift = ease((t - 1.6) / 1);
    const party = t > 2.6;
    const spots = [64, 108, 212, 256];
    o.mates.slice(0, 4).forEach((m, i) => {
      const hop = party ? Math.max(0, Math.sin(t * 8 + i * 1.3)) * 4 : 0;
      person(c, m, spots[i], 151, { flip: i >= 2, bob: hop, arms: t > 1.8 && (!party || Math.floor(t * 3 + i) % 2 === 0) ? "up" : null, scale: 1.6 });
    });
    // capitão (você) no meio
    const meHop = party ? Math.max(0, Math.sin(t * 7)) * 3 : 0;
    if (o.me) person(c, o.me, 160, 151, { bob: meHop, arms: lift > 0.2 ? "up" : null, scale: 2 });
    // a taça: do peito até acima da cabeça
    const ty = 122 - lift * 43 - meHop, tx = 160 + (party ? Math.sin(t * 5) * 2 : 0);
    if (lift > 0.6) glow(c, tx, ty, 46 + Math.sin(t * 6) * 4, "#ffd166", 0.25 + lift * 0.15);
    // braços esticados segurando a taça (do ombro até a base da taça)
    if (o.me && lift > 0.2) {
      const sk = SKIN_TONES[o.me.app?.skin ?? 1] ?? SKIN_TONES[1];
      const handY = 113 - meHop, cupY = ty + 16;
      for (const [hx, cx2] of [[160 - 10, tx - 5], [160 + 10, tx + 5]] as const) {
        const n = 24;
        for (let i = 0; i <= n; i++) { const k = i / n, x = hx + (cx2 - hx) * k, y = handY + (cupY - handY) * k; rect(c, x - 2, y - 0.5, 4, 1.5, "#241626"); }
        for (let i = 0; i <= n; i++) { const k = i / n, x = hx + (cx2 - hx) * k, y = handY + (cupY - handY) * k; rect(c, x - 1.5, y, 3, 1, i < 3 ? shade(sk, -0.15) : sk); }
      }
    }
    c.save(); c.translate(tx - 20.4, ty - 18.7); c.scale(0.85, 0.85);
    c.beginPath(); c.rect(0, 0, 48, 44); c.clip();
    trophy(c, t, 0);
    c.restore();
    // brilho de estrela na taça
    if (lift >= 1 && Math.floor(t * 4) % 3 === 0) { const sx = tx - 7, sy = ty - 12; rect(c, sx - 2, sy, 5, 1, "#ffffff"); rect(c, sx, sy - 2, 1, 5, "#ffffff"); }
    // flashes dos fotógrafos
    for (let k = 0; k < 6; k++) if ((Math.floor(t * 6) + k * 3) % 11 === 0) { glow(c, 20 + k * 56, 172, 18, "#ffffff", 0.5); rect(c, 18 + k * 56, 168, 5, 4, "#1a1424"); }
    // confete
    if (t > 2.4) for (const p of confetti) {
      const y = ((p.y + (t - 2.4) * p.v) % 200) - 10, x = p.x + Math.sin(t * 2 + p.w) * 4;
      rect(c, x, y, Math.abs(Math.sin(t * 6 + p.w)) * 2 + 0.5, 1.5, p.c);
    }
    // entrada: fade do preto
    if (t < 0.6) { c.save(); c.globalAlpha = 1 - t / 0.6; rect(c, 0, 0, VW, VH, "#000"); c.restore(); }
    vignette(c, VW, VH, 0.25);
  };
}
