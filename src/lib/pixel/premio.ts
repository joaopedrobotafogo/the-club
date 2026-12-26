// Melhor jogador do campeonato: a letra de ouro da série, a noite de gala com os 3 indicados e a prateleira da sala de troféus.
import { rect, hp, text, textOutline, textWidth, shade, mix, rng, hashStr, person, glow, lightCone, vignette, layer, tex, floorShadow, SKIN_TONES, mangaDe, RES, type Ctx, type DrawFn, type Person } from "./gfx";
import { drawTrophy, VW, VH, TW, TH, type TrophyKind } from "./vida";

export type Letra = "A" | "B" | "C" | "D";
const OURO = "#e8b83a", LINHA = "#1a1424";
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const ease = (k: number) => 1 - Math.pow(1 - clamp01(k), 3);

// ------------------------------------------------------------ A LETRA DE OURO
/** está dentro da letra? (x e y de 0 a 1) */
function naLetra(l: Letra, x: number, y: number): boolean {
  if (x < 0 || x > 1 || y < 0 || y > 1) return false;
  const el = (cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const barriga = (y0: number, y1: number, x1: number) => {   // haste + curva, com o miolo vazado
    const m = (y0 + y1) / 2, r = (y1 - y0) / 2, cx = x1 - Math.min(0.55, r * 1.1), e = 0.17;
    const fora = y >= y0 && y <= y1 && (x <= cx || el(cx, m, x1 - cx, r));
    const miolo = x > 0.27 && y > y0 + e && y < y1 - e && (x <= cx || el(cx, m, x1 - cx - 0.25, r - e));
    return fora && !miolo;
  };
  if (l === "D") return barriga(0, 1, 1);
  if (l === "B") return x <= 0.27 || barriga(0, 0.56, 0.93) || barriga(0.42, 1, 1);
  if (l === "C") return el(0.52, 0.5, 0.52, 0.5) && !el(0.54, 0.5, 0.27, 0.32) && !(x > 0.6 && Math.abs(y - 0.5) < 0.17);
  const meia = 0.15 + 0.35 * y, d = Math.abs(x - 0.5);
  return d <= meia && (y < 0.2 || d >= meia - 0.25 || (y > 0.58 && y < 0.76));
}
/** letra de ouro com volume: contorno, chanfro claro em cima/esquerda, escuro embaixo/direita e a lateral. desenhada a partir de (0, 0), com altura h */
function letraOuro(c: Ctx, l: Letra, h: number) {
  const w = h * 0.86, fundo = Math.max(1.5, h * 0.07);
  layer(c, `letra:${l}:${h}`, 0, 0, w + fundo + 2, h + 2, (cc) => {
    const n = Math.round(h * RES), m = Math.round(w * RES), f = Math.round(fundo * RES), b = Math.max(2, Math.round(n * 0.045));
    const dentro = (i: number, j: number) => naLetra(l, (i + 0.5) / m, (j + 0.5) / n);
    const ponto = (i: number, j: number, col: string) => rect(cc, 1 + i / RES, 1 + j / RES, 1 / RES, 1 / RES, col);
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) if (dentro(i, j)) for (let y = -1; y <= 1; y++) for (let x = -1; x <= f + 1; x++) ponto(i + x, j + y, LINHA);
    for (let k = f; k > 0; k--) for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) if (dentro(i, j)) ponto(i + k, j, shade(OURO, -0.55 + (j / n) * 0.12));
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) {
      if (!dentro(i, j)) continue;
      const claro = !dentro(i - b, j) || !dentro(i, j - b), escuro = !dentro(i + b, j) || !dentro(i, j + b);
      const faixa = Math.abs(((i + j * 0.6) / (m + n * 0.6)) - 0.36) < 0.05;   // reflexo atravessado
      ponto(i, j, claro && !escuro ? "#fff0b0" : escuro && !claro ? "#a8741c" : faixa ? "#ffe28a" : mix("#f7cf5a", "#d9a02c", j / n));
    }
  });
}
/** troféu inteiro no quadro TW x TH: letra sobre a base de mármore preto com placa */
export function drawLetra(l: Letra): DrawFn {
  return (c, t) => {
    floorShadow(c, 11, 54, 26, 2, 0.35);
    c.save(); c.translate(24 - 13.5, 18); letraOuro(c, l, 28); c.restore();
    rect(c, 12, 46.5, 24, 8, LINHA); tex(c, "marble", 12.5, 47, 23, 7, "#2b2735", { size: 5, seed: 4 });
    rect(c, 12.5, 47, 23, 1, "#5b5470"); rect(c, 16, 49, 16, 3.5, LINHA);
    for (let x = 16.5; x < 31.5; x += 0.5) rect(c, x, 49.5, 0.5, 2.5, x < 20 ? shade(OURO, 0.4) : x > 28 ? shade(OURO, -0.3) : OURO);
    const k = (t * 0.6) % 3;
    if (k < 0.5) { const x = l === "A" ? 23 : 14, y = 22; rect(c, x - 1.5, y, 3.5, 0.5, "#ffffff"); rect(c, x, y - 1.5, 0.5, 3.5, "#ffffff"); }
  };
}

// ------------------------------------------------------------ NOITE DE GALA (cerimônia)
export type Indicado = { id: string; nome: string; clube: string; cor: string; pessoa: Person; jogos: number; gols: number; assistencias: number; nota: number; craque: number; vencedor: boolean };
export const GALA = { abre: 1.8, indicados: 3.4, cada: 3.6, suspense: 14.2, revela: 18.4, ergue: 20.6, fim: 22 };

function terno(p: Person, i: number): Person {
  const serve = p.outfit && /^(terno|smoking)/.test(p.outfit);
  return { ...p, gk: false, outfit: serve ? p.outfit : ["terno_preto", "terno_azul", "terno_vinho"][i % 3] };
}
/** corta o texto para caber */
const cabe = (s: string, max: number, esc = 1) => { let r = s; while (r.length > 1 && textWidth(r, esc) > max) r = r.slice(0, -1); return r; };

export function drawGala(o: { letra: Letra; ano: number; indicados: Indicado[] }): DrawFn {
  // a ordem no palco não entrega o vencedor
  const lista = [...o.indicados].sort((a, b) => hashStr(a.id + o.ano) - hashStr(b.id + o.ano)).slice(0, 3).map((x, i) => ({ ...x, pessoa: terno(x.pessoa, i) }));
  const iv = Math.max(0, lista.findIndex((x) => x.vencedor)), venc = lista[iv];
  const vagas = lista.length === 3 ? [82, 160, 238] : lista.length === 2 ? [110, 210] : [160];
  const trofeu = drawLetra(o.letra);
  const R = rng(77), papel = Array.from({ length: 120 }, () => ({ x: R() * VW, y: R() * 200, v: 16 + R() * 20, f: R() * 6, c: ["#ffe28a", "#e8b83a", "#fff7d6", "#c9942a"][Math.floor(R() * 4)] }));
  const lampadas: [number, number][] = [];   // o letreiro do fundo é a letra feita de lâmpadas
  for (let j = 0; j < 13; j++) for (let i = 0; i < 11; i++) if (naLetra(o.letra, (i + 0.5) / 11, (j + 0.5) / 13)) lampadas.push([i, j]);
  const chao = 150;

  const cenario = (c: Ctx, t: number, brilho: number) => {
    layer(c, "gala:fundo", 0, 0, VW, VH, (cc) => {
      for (let y = 0; y < 118; y++) rect(cc, 0, y, VW, 1, mix("#0d1330", "#27204f", y / 118));
      for (let x = 0; x < VW; x += 20) { rect(cc, x, 0, 1, 118, "#0a0e24"); rect(cc, x + 1, 0, 1, 118, "#31295e"); }
      tex(cc, "wood", 0, 118, VW, VH - 118, "#3a2233", { size: 6, seed: 3 });
      rect(cc, 0, 118, VW, 1, "#d9a02c"); rect(cc, 0, 119, VW, 1, "#5a3a1a");
      for (let y = 120; y < VH; y++) { const m = 34 + (y - 120) * 0.75; rect(cc, 160 - m, y, m * 2, 1, y % 6 === 0 ? "#123f7a" : "#17498c"); rect(cc, 160 - m, y, 1.5, 1, "#e8b83a"); rect(cc, 160 + m - 1.5, y, 1.5, 1, "#e8b83a"); }   // tapete azul
    });
    lampadas.forEach(([i, j], k) => {
      const on = brilho > 0 && (Math.floor(t * 5) + k * 7) % 9 !== 0, x = 160 - 38 + i * 7, y = 25 + j * 7;
      rect(c, x, y, 5, 5, "#120d22"); rect(c, x + 1, y + 1, 3, 3, on ? "#ffd766" : "#5b4a2a"); if (on) hp(c, x + 1.5, y + 1.5, "#ffffff");
    });
    if (brilho > 0) glow(c, 160, 70, 74, "#ffd166", 0.16 * brilho);
  };
  const cortina = (c: Ctx, k: number) => {   // k: 0 fechada, 1 aberta
    const larg = 160 - 149 * ease(k);
    for (const lado of [0, 1]) for (let x = 0; x < larg; x += 1) {
      const dobra = Math.sin((x / larg) * Math.PI * (larg > 60 ? 9 : 1.5)), col = mix("#4a0d22", "#a11d3f", (dobra + 1) / 2);
      rect(c, lado ? VW - 1 - x : x, 0, 1, 146, col);
      rect(c, lado ? VW - 1 - x : x, 143, 1, 3, "#d9a02c");
    }
    for (let x = 0; x < VW; x += 1) { const b = 15 + Math.abs(Math.sin((x / VW) * Math.PI * 7)) * 7; rect(c, x, 0, 1, b, mix("#5c1029", "#8e1a38", Math.abs(Math.sin(x * 0.22)))); rect(c, x, b, 1, 1.5, "#e8b83a"); }
  };
  const plateia = (c: Ctx, t: number, palmas: boolean) => {
    for (let i = 0; i < 23; i++) {
      const x = i * 14.5 + 2, y = 170 + (i % 2) * 3 - (palmas ? Math.max(0, Math.sin(t * 10 + i)) * 1.5 : 0);
      rect(c, x, y, 7, 7, "#0b0916"); rect(c, x - 2.5, y + 6, 12, 14, "#0f0c1d"); rect(c, x + 1, y, 5, 0.5, "#2d2748");
      if (palmas && Math.floor(t * 9 + i) % 2) { rect(c, x - 3, y - 2, 2, 5, "#1a1530"); rect(c, x + 8, y - 2, 2, 5, "#1a1530"); }
    }
    for (let k = 0; k < 6; k++) if ((Math.floor(t * 6) + k * 5) % 17 === 0) glow(c, 24 + k * 54, 168, 16, "#ffffff", 0.5);
  };
  const faixa = (c: Ctx, y: number, h: number) => { c.save(); c.globalAlpha = 0.82; rect(c, 0, y, VW, h, "#0b0916"); c.restore(); rect(c, 0, y, VW, 1, "#e8b83a"); rect(c, 0, y + h - 1, VW, 1, "#e8b83a"); };

  return (c, t) => {
    if (!venc) { rect(c, 0, 0, VW, VH, "#0b0916"); return; }
    const G = GALA, n = Math.min(lista.length - 1, Math.floor((t - G.indicados) / G.cada));
    const fimInd = G.indicados + G.cada * lista.length;
    cenario(c, t, t > G.abre ? 1 : 0);

    if (t >= G.indicados && t < fimInd) {   // ------ um indicado por vez, com os números do ano
      const p = lista[n], k = t - G.indicados - n * G.cada, entra = ease(k / 0.7), sai = ease((k - (G.cada - 0.35)) / 0.35);
      const x = 78 - (1 - entra) * 120 - sai * 130;
      tintar(c, 0.45); lightCone(c, 78, 0, 18, 92, 166, "#fff3c9", 0.16);
      person(c, p.pessoa, x, 162, { scale: 4, pose: entra < 0.95 && k < 0.7 ? "run" : undefined, frame: t * 9 });
      const px = 142 + (1 - ease((k - 0.25) / 0.6)) * 190 + sai * 190;
      rect(c, px - 1, 33, 168, 112, "#e8b83a"); rect(c, px, 34, 166, 110, "#120e24"); rect(c, px, 34, 4, 110, p.cor);
      text(c, "INDICADO " + (n + 1), px + 12, 41, "#e8b83a");
      const g = textWidth(p.nome, 3) <= 146 ? 3 : 2;
      text(c, cabe(p.nome, 146, g), px + 12, 51, "#ffffff", g); text(c, cabe(p.clube, 146), px + 12, 71, "#a9b4d6");
      ([["GOLS", p.gols, 0], ["ASSISTENCIAS", p.assistencias, 1], ["NOTA MEDIA", p.nota.toFixed(1).replace(".", ","), 2], ["CRAQUE DO JOGO", p.craque, 3]] as const).forEach(([nome, v, i]) => {
        const on = ease((k - 0.8 - i * 0.18) / 0.35); if (on <= 0) return;
        const bx = px + 12 + (i % 2) * 77, by = 82 + Math.floor(i / 2) * 31;
        c.save(); c.globalAlpha = on; rect(c, bx, by, 71, 27, "#1f1838"); rect(c, bx, by, 71, 1, "#3c3166");
        text(c, String(v), bx + 6, by + 4, "#ffd766", 2); text(c, nome, bx + 6, by + 18, "#a9b4d6"); c.restore();
      });
    } else if (t >= fimInd) {   // ------ os três no palco, suspense, revelação e a letra de ouro
      const rev = t >= G.revela, passo = ease((t - G.revela - 0.5) / 1.1), ergue = ease((t - G.ergue) / 0.9);
      const alvo = rev ? iv : Math.floor((t - fimInd) * (t > G.revela - 1.6 ? 7 : 3)) % lista.length;
      const apagao = !rev && t > G.revela - 0.5;
      tintar(c, apagao ? 0.9 : rev && t < G.revela + 1 ? 0.55 : 0.32);
      const xv = vagas[iv] + (160 - vagas[iv]) * passo;
      if (!apagao) lightCone(c, rev ? xv : vagas[alvo], 0, 14, 64, 156, "#fff3c9", rev ? 0.2 : 0.15);
      lista.forEach((p, i) => {
        if (i === iv) return;
        const fora = lista.length > 1 ? (vagas[i] < 160 || (vagas[i] === 160 && iv === 2) ? -1 : 1) : 0;   // abre espaço pro vencedor
        const x = vagas[i] + (vagas[i] === 160 ? fora * 62 : fora * 8) * passo;
        const bate = rev && t > G.revela + 0.6 && Math.floor(t * 7 + i) % 2 === 0;
        c.save(); if (apagao) c.globalAlpha = 0.25; person(c, p.pessoa, x, chao, { scale: 2.4, flip: x > 160, bob: bate ? 1 : 0 }); c.restore();
      });
      const pulo = ergue >= 1 ? Math.max(0, Math.sin(t * 6)) * 2 : 0;
      if (ergue > 0) glow(c, 160, 52, 60 + Math.sin(t * 5) * 4, "#ffd166", 0.4 * ergue);
      c.save(); if (apagao) c.globalAlpha = 0.25;
      person(c, venc.pessoa, xv, chao + 4 * passo, { scale: 2.6, bob: pulo, arms: ergue > 0.25 ? "up" : null, pose: passo > 0 && passo < 0.97 && Math.abs(160 - vagas[iv]) > 1 ? "run" : undefined, frame: t * 9 });
      c.restore();
      if (t > G.revela + 1.2) {   // a letra sobe do palco num pedestal de luz e vai pra mão do vencedor
        const chega = ease((t - G.revela - 1.2) / 0.9), base = 158 - chega * 36 - ergue * 27 - pulo;
        c.save(); c.beginPath(); c.rect(0, 0, VW, 162); c.clip(); c.translate(160 - 24, base - TH + 2); trofeu(c, t, 0); c.restore();
        if (ergue > 0.25) {
          const sk = SKIN_TONES[venc.pessoa.app?.skin ?? 1] ?? SKIN_TONES[1], manga = mangaDe(venc.pessoa) ?? { cor: sk, punho: sk };
          const braco = Math.max(8, 113 - pulo - base + 5);
          for (const s of [-1, 1]) { const x = 160 + s * 12.5; rect(c, x - 3.5, base - 5, 7, braco, LINHA);
            for (let k = 0; k < braco - 1; k++) { const col = k < 5 ? sk : k === 5 ? manga.punho : manga.cor; rect(c, x - 2.5, base - 4 + k, 5, 1, col); rect(c, x - 2.5, base - 4 + k, 1, 1, shade(col, 0.15)); rect(c, x + 1.5, base - 4 + k, 1, 1, shade(col, -0.18)); }
          }
        }
      }
      if (!rev) {   // envelope
        const abre = ease((t - G.revela + 1.4) / 0.8), y = 132 + (1 - ease((t - fimInd) / 0.6)) * 60;
        faixa(c, 24, 25); text(c, "E O MELHOR DA SERIE " + o.letra + " E...", 160, 32, "#ffffff", 2, "center");
        if (!apagao) {
          rect(c, 131, y - 1 - abre * 12, 58, 30, LINHA); rect(c, 132, y - abre * 12, 56, 28, "#fffaf0"); text(c, "?", 161, y + 3 - abre * 12, "#c9942a", 2, "center");
          rect(c, 127, y + 5, 66, 38, LINHA); rect(c, 128, y + 6, 64, 36, "#e8cf93"); for (let k = 0; k < 16; k++) { rect(c, 128 + k * 2, y + 6 + k, 2, 1, "#b08a3e"); rect(c, 190 - k * 2, y + 6 + k, 2, 1, "#b08a3e"); }
          rect(c, 156, y + 18, 8, 8, "#a11d3f"); rect(c, 157, y + 19, 3, 2, "#dd4a70"); text(c, o.letra, 160.5, y + 20, "#ffe28a", 1, "center");
        }
      }
      if (t > G.revela + 1) for (const p of papel) { const y = (p.y + (t - G.revela) * p.v) % 200 - 12; if (t < G.revela + 6 && y > (t - G.revela - 1) * 60) continue; rect(c, p.x + Math.sin(t * 2 + p.f) * 4, y, Math.abs(Math.sin(t * 5 + p.f)) * 2 + 0.5, 1.5, p.c); }
      if (rev && t < G.revela + 0.35) { c.save(); c.globalAlpha = 1 - (t - G.revela) / 0.35; rect(c, 0, 0, VW, VH, "#fff7d6"); c.restore(); }
    }
    plateia(c, t, t > G.revela + 0.4 || (t > G.abre && t < G.indicados));
    cortina(c, (t - G.abre) / 1.4);
    if (t < G.indicados) {   // ------ abertura
      const some = 1 - ease((t - G.abre - 0.9) / 0.5);
      if (some > 0) {
        c.save(); c.globalAlpha = some * ease(t / 0.6);
        for (const s of [-1, 1]) lightCone(c, 160 + s * 90, 0, 8, 60, 150, "#fff3c9", 0.12);
        textOutline(c, "NOITE DE GALA", 160, 62, "#ffd766", LINHA, 4, "center");
        textOutline(c, "MELHOR JOGADOR DA SERIE " + o.letra, 160, 92, "#ffffff", LINHA, 2, "center"); textOutline(c, String(o.ano), 160, 108, "#ffd766", LINHA, 2, "center");
        c.restore();
      }
    }
    vignette(c, VW, VH, 0.3);
  };
}
function tintar(c: Ctx, a: number) { c.save(); c.globalAlpha = a; rect(c, 0, 0, VW, VH, "#05040d"); c.restore(); }

// ------------------------------------------------------------ PRATELEIRA (sala de troféus)
export type Coletivo = { id: string; titulo: string; ano: number; clube: string | null };
export type Individual = { id: string; letra: Letra; serie: string; ano: number; clube: string | null };
const NOME: Record<TrophyKind, string> = { serie_a: "SERIE A", serie_b: "SERIE B", serie_c: "SERIE C", serie_d: "SERIE D", copa_brasil: "COPA BRASIL", libertadores: "LIBERTADORES", sulamericana: "SULAMERICANA", supercopa: "SUPERCOPA" };
const VAGA = 52, ALT = 83, CABECA = 17;
export function prateleira(o: { coletivos: (Coletivo & { kind: TrophyKind })[]; individuais: Individual[]; cols: number }): { w: number; h: number; draw: DrawFn } {
  const grupos = [
    { nome: "TITULOS COLETIVOS", vazio: "NENHUM TITULO AINDA", itens: o.coletivos.map((t) => ({ d: drawTrophy(t.kind), a: NOME[t.kind], b: String(t.ano) })) },
    { nome: "PREMIOS INDIVIDUAIS", vazio: "NENHUM PREMIO AINDA", itens: o.individuais.map((t) => ({ d: drawLetra(t.letra), a: "MELHOR " + t.letra, b: String(t.ano) })) },
  ];
  const w = o.cols * VAGA + 16, linhas = grupos.map((g) => Math.max(1, Math.ceil(g.itens.length / o.cols)));
  const h = 8 + linhas.reduce((s, n) => s + CABECA + n * ALT, 0);
  const draw: DrawFn = (c, t) => {
    layer(c, `prat:${w}x${h}:${linhas}`, 0, 0, w, h, (cc) => {
      tex(cc, "wood", 0, 0, w, h, "#4a2e1d", { size: 8, seed: 5 });
      rect(cc, 0, 0, w, 2, "#8a5a34"); rect(cc, 0, 0, 3, h, "#6b4327"); rect(cc, w - 3, 0, 3, h, "#2c1a10"); rect(cc, 0, h - 3, w, 3, "#2c1a10");
      let y = 4;
      grupos.forEach((g, gi) => {
        const tw = textWidth(g.nome, 1) + 14;
        rect(cc, w / 2 - tw / 2 - 1, y + 2, tw + 2, 11, LINHA); rect(cc, w / 2 - tw / 2, y + 3, tw, 9, "#d9a02c"); rect(cc, w / 2 - tw / 2, y + 3, tw, 1, "#ffe28a");
        text(cc, g.nome, w / 2 + 0.5, y + 5, "#2c1a10", 1, "center"); y += CABECA;
        for (let l = 0; l < linhas[gi]; l++) {
          rect(cc, 6, y, w - 12, ALT - 19, LINHA); for (let k = 0; k < ALT - 21; k++) rect(cc, 7, y + 1 + k, w - 14, 1, mix("#1b2a4a", "#0f1830", k / (ALT - 21)));   // nicho azul
          rect(cc, 7, y + 1, w - 14, 2, "#0a1020");
          for (let i = 0; i < o.cols; i++) { const x = 8 + VAGA * (i + 0.5); lightCone(cc, x, y + 1, 8, 44, ALT - 23, "#fff3c9", 0.09); rect(cc, x - 4, y + 1, 8, 1.5, "#fff3c9"); }
          rect(cc, 3, y + ALT - 21, w - 6, 4, "#a06a3c"); rect(cc, 3, y + ALT - 21, w - 6, 1, "#d19a62"); rect(cc, 3, y + ALT - 17, w - 6, 14, "#5e3a22"); rect(cc, 3, y + ALT - 4, w - 6, 1, "#2c1a10");
          y += ALT;
        }
      });
    });
    let y = 4;
    grupos.forEach((g, gi) => {
      y += CABECA;
      if (!g.itens.length) text(c, g.vazio, w / 2, y + 28, "#7f8fb8", 1, "center");
      g.itens.forEach((it, i) => {
        const x = 8 + (i % o.cols) * VAGA, yy = y + Math.floor(i / o.cols) * ALT;
        c.save(); c.translate(x + (VAGA - TW) / 2, yy + ALT - 20 - TH); it.d(c, t + i * 0.7, 0); c.restore();
        text(c, it.a, x + VAGA / 2 + 0.5, yy + ALT - 15, "#ffe9b8", 1, "center"); text(c, it.b, x + VAGA / 2 + 0.5, yy + ALT - 9, "#d9b27c", 1, "center");
      });
      y += linhas[gi] * ALT;
    });
  };
  return { w, h, draw };
}
