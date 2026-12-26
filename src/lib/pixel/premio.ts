// Melhor jogador do campeonato: a letra de ouro da série, a noite de gala com os 3 indicados e a prateleira da sala de troféus.
import { rect, text, textOutline, textWidth, shade, mix, rng, hashStr, person, glow, lightCone, vignette, layer, tex, floorShadow, SKIN_TONES, mangaDe, RES, type Ctx, type DrawFn, type Person } from "./gfx";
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
/** troféu inteiro no quadro TW x TH (vezes k): letra sobre a base de mármore preto com placa. Pé em y = 54.5 * k, meio em x = 24 * k */
export function drawLetra(l: Letra, k = 1): DrawFn {
  return (c, t) => {
    const r = (x: number, y: number, w: number, h: number, col: string) => rect(c, x * k, y * k, w * k, h * k, col);
    floorShadow(c, 11 * k, 54 * k, 26 * k, 2 * k, 0.35);
    c.save(); c.translate(10.5 * k, 18 * k + (k - 1)); letraOuro(c, l, 28 * k); c.restore();
    r(12, 46.5, 24, 8, LINHA); tex(c, "marble", 12.5 * k, 47 * k, 23 * k, 7 * k, "#2b2735", { size: 5, seed: 4 });
    r(12.5, 47, 23, 1, "#5b5470"); r(16, 49, 16, 3.5, LINHA);
    for (let x = 16.5; x < 31.5; x += 0.5) r(x, 49.5, 0.5, 2.5, x < 20 ? shade(OURO, 0.4) : x > 28 ? shade(OURO, -0.3) : OURO);
    if ((t * 0.6) % 3 < 0.5) { const x = l === "A" ? 23 : 14, y = 22; r(x - 1.5, y, 3.5, 0.5, "#ffffff"); r(x, y - 1.5, 0.5, 3.5, "#ffffff"); }
  };
}

// ------------------------------------------------------------ NOITE DE GALA (cerimônia)
export type Indicado = { id: string; nome: string; clube: string; cor: string; pessoa: Person; jogos: number; gols: number; assistencias: number; nota: number; craque: number; vencedor: boolean };
export const GALA = { abre: 1.8, indicados: 3.4, cada: 3.6, suspense: 14.2, revela: 18.4, ergue: 21.6, fim: 23 };

function terno(p: Person, i: number): Person {
  const serve = p.outfit && /^(terno|smoking)/.test(p.outfit);
  return { ...p, gk: false, outfit: serve ? p.outfit : ["smoking", "smoking_veludo", "smoking_vinho"][i % 3] };
}
/** corta o texto para caber */
const cabe = (s: string, max: number, esc = 1) => { let r = s; while (r.length > 1 && textWidth(r, esc) > max) r = r.slice(0, -1); return r; };

export function drawGala(o: { letra: Letra; ano: number; indicados: Indicado[] }): DrawFn {
  // a ordem no palco não entrega o vencedor
  const lista = [...o.indicados].sort((a, b) => hashStr(a.id + o.ano) - hashStr(b.id + o.ano)).slice(0, 3).map((x, i) => ({ ...x, pessoa: terno(x.pessoa, i) }));
  const iv = Math.max(0, lista.findIndex((x) => x.vencedor)), venc = lista[iv];
  const vagas = lista.length === 3 ? [82, 160, 238] : lista.length === 2 ? [110, 210] : [160];
  const trofeu = drawLetra(o.letra), trofeuG = drawLetra(o.letra, 1.5);
  const R = rng(77), papel = Array.from({ length: 120 }, () => ({ x: R() * VW, y: R() * 200, v: 16 + R() * 20, f: R() * 6, c: ["#fff7d6", "#ffffff", "#ffe28a", "#8a5a12"][Math.floor(R() * 4)] }));
  const chao = 150;

  /** telão de LED dourado, com a letra da série apagadinha no meio; acende do centro pras pontas (k de 0 a 1) */
  const telao = (c: Ctx, k: number, perto: boolean) => {
    const alt = perto ? VH : 112;
    layer(c, `gala:telao:${o.letra}:${perto}`, 0, 0, VW, alt, (cc) => {
      const lh = perto ? 150 : 92, lw = lh * 0.86, ly = perto ? 6 : 10;
      for (let y = 0; y < alt; y += 2) for (let x = 0; x < VW; x += 2) {
        const d = Math.min(1, Math.hypot((x - 160) / 210, (y - alt * 0.42) / (alt * 0.95))), onda = Math.sin(x * 0.035 + y * 0.02) * 0.06;
        const letra = naLetra(o.letra, (x - 160 + lw / 2) / lw, (y - ly) / lh);
        const col = mix(letra ? "#d99f22" : "#f2c14a", "#6b430c", clamp01(d + onda));
        rect(cc, x, y, 2, 2, col); rect(cc, x + 1.5, y, 0.5, 2, shade(col, -0.16)); rect(cc, x, y + 1.5, 2, 0.5, shade(col, -0.16));   // pontinhos do LED
      }
    });
    if (k < 1) { const a = 160 * ease(k); rect(c, 0, 0, 160 - a, alt, "#07060d"); rect(c, 160 + a, 0, 160 - a, alt, "#07060d"); }
  };
  /** fachos de luz branca-azulada cruzando o palco */
  const fachos = (c: Ctx, t: number, ate: number, forca: number) => {
    for (const [x0, x1, f] of [[18, 92, 0], [74, 22, 2], [250, 300, 1], [306, 226, 3]] as const) {
      const bal = Math.sin(t * 0.5 + f * 1.7) * 12;
      c.save(); c.fillStyle = "#dfe9ff";
      for (let k = 0; k < 3; k++) { const m = 13 - k * 4; c.globalAlpha = forca * (0.07 + k * 0.04); c.beginPath(); c.moveTo(x0 - 1.5, 0); c.lineTo(x0 + 1.5, 0); c.lineTo(x1 + bal + m, ate); c.lineTo(x1 + bal - m, ate); c.fill(); }
      c.restore();
    }
  };
  const cenario = (c: Ctx, t: number, acende: number) => {
    telao(c, acende, false);
    layer(c, "gala:palco", 0, 112, VW, VH - 112, (cc) => {
      rect(cc, 0, 112, VW, 9, "#4a3413"); rect(cc, 0, 112, VW, 1, "#a87b26"); rect(cc, 0, 120, VW, 1, "#120c06");
      for (let y = 121; y < VH; y++) { rect(cc, 0, y, VW, 1, mix("#1c1820", "#08070c", (y - 121) / 50)); const m = 70 - (y - 121) * 0.6; if (y % 3 === 0) rect(cc, 160 - m, y, m * 2, 1, mix("#4a3413", "#0d0b12", (y - 121) / 45)); }   // reflexo dourado no piso
    });
    if (acende > 0.6) fachos(c, t, 150, 1);
  };
  /** púlpito preto com dois microfones, a marca e, do lado, o suporte do troféu */
  const pulpito = (c: Ctx, noSuporte: boolean, t: number) => {
    for (const x of [144, 168]) {   // microfones
      rect(c, x - 1.5, 124, 3, 24, "#07070b"); rect(c, x - 0.5, 124, 1, 24, "#9aa1b3");
      rect(c, x - 3, 114, 6, 11, "#07070b"); rect(c, x - 2, 115, 4, 8, "#3f4350"); rect(c, x - 2, 115, 1, 7, "#8b92a5"); rect(c, x - 2, 122, 4, 1, "#c9a03a");
    }
    rect(c, 232, 149, 62, 31, LINHA); rect(c, 233, 150, 60, 30, "#121118"); rect(c, 233, 150, 60, 1, "#a87b26"); rect(c, 233, 151, 60, 1, "#2c2a36");
    if (noSuporte) { glow(c, 263, 118, 34, "#ffe9a8", 0.45); c.save(); c.translate(263 - 36, 151 - 81.75); trofeuG(c, t, 0); c.restore(); }
    for (let x = 70; x < 238; x++) {   // frente curva, em dois painéis
      const d = Math.abs(x - 154) / 84, y0 = 145 + d * d * 4, junta = x === 111 || x === 112;
      rect(c, x, y0 - 1, 1, 1, "#a87b26"); rect(c, x, y0, 1, VH - y0, junta ? "#050509" : x < 111 ? mix("#1c1b25", "#0c0b11", d) : mix("#201f2a", "#0b0a10", d)); rect(c, x, y0, 1, 1, "#3b3947");
    }
    rect(c, 76, 153, 2, 27, "#dfe4f2"); rect(c, 113, 150, 0.5, 30, "#3b3947");
    text(c, "THE CLUB", 174, 154, "#ffffff", 2, "center"); text(c, "MELHOR DA SERIE " + o.letra, 174, 169, "#e8b83a", 1, "center");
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
    if (t < G.revela) cenario(c, t, (t - G.abre + 0.9) / 1.2);

    if (t >= G.indicados && t < fimInd) {   // ------ um indicado por vez, com os números do ano
      const p = lista[n], k = t - G.indicados - n * G.cada, entra = ease(k / 0.7), sai = ease((k - (G.cada - 0.35)) / 0.35);
      const x = 78 - (1 - entra) * 120 - sai * 130;
      tintar(c, 0.12); lightCone(c, 78, 0, 18, 92, 166, "#fff3c9", 0.16);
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
    } else if (t >= fimInd && t < G.revela) {   // ------ os três no palco, suspense
      const alvo = Math.floor((t - fimInd) * (t > G.revela - 1.6 ? 7 : 3)) % lista.length, apagao = t > G.revela - 0.5;
      tintar(c, 0.12);
      rect(c, 286, 128, 28, 24, LINHA); rect(c, 287, 129, 26, 23, "#15141c"); rect(c, 287, 129, 26, 1, "#a87b26");   // o troféu esperando
      glow(c, 300, 104, 22, "#ffe9a8", 0.4); c.save(); c.translate(276, 129.5 - 54.5); trofeu(c, t, 0); c.restore();
      if (!apagao) lightCone(c, vagas[alvo], 0, 14, 64, 156, "#fff3c9", 0.2);
      lista.forEach((p, i) => person(c, p.pessoa, vagas[i], chao, { scale: 2.4, flip: vagas[i] > 160 }));
      {   // envelope
        const abre = ease((t - G.revela + 1.4) / 0.8), y = 132 + (1 - ease((t - fimInd) / 0.6)) * 60;
        faixa(c, 24, 25); text(c, "E O MELHOR DA SERIE " + o.letra + " E...", 160, 32, "#ffffff", 2, "center");
        if (apagao) tintar(c, 0.92);
        else {
          rect(c, 131, y - 1 - abre * 12, 58, 30, LINHA); rect(c, 132, y - abre * 12, 56, 28, "#fffaf0"); text(c, "?", 161, y + 3 - abre * 12, "#c9942a", 2, "center");
          rect(c, 127, y + 5, 66, 38, LINHA); rect(c, 128, y + 6, 64, 36, "#e8cf93"); for (let k = 0; k < 16; k++) { rect(c, 128 + k * 2, y + 6 + k, 2, 1, "#b08a3e"); rect(c, 190 - k * 2, y + 6 + k, 2, 1, "#b08a3e"); }
          rect(c, 156, y + 18, 8, 8, "#a11d3f"); rect(c, 157, y + 19, 3, 2, "#dd4a70"); text(c, o.letra, 160.5, y + 20, "#ffe28a", 1, "center");
        }
      }
    } else if (t >= G.revela) {   // ------ close: o vencedor vibra no púlpito e depois ergue a letra de ouro
      const v = t - G.revela, ergue = ease((t - G.ergue) / 0.8), vibra = ergue <= 0, pulo = vibra ? Math.abs(Math.sin(v * 9)) * 2.5 : ergue >= 1 ? Math.max(0, Math.sin(t * 6)) * 2 : 0;
      telao(c, 1, true); fachos(c, t, 180, 1.5);
      let lado = 0;
      lista.forEach((p, i) => { if (i === iv) return; const x = lado++ ? 305 : 15; person(c, p.pessoa, x, 176, { scale: 3.5, flip: x > 160, bob: Math.floor(t * 7 + i) % 2 }); });
      c.save(); c.globalAlpha = 0.045; for (let k = 1; k <= 14; k++) { rect(c, 0, 0, k * 5, VH, "#120b04"); rect(c, VW - k * 5, 0, k * 5, VH, "#120b04"); } c.restore();
      const X = 156, pe = 192, P = 3, topo = pe - 47 * P - pulo;   // P = tamanho de cada ponto do boneco
      person(c, venc.pessoa, X, pe, { scale: 6, bob: pulo, shadow: false, arms: vibra ? null : "up" });
      const sk = SKIN_TONES[venc.pessoa.app?.skin ?? 1] ?? SKIN_TONES[1], manga = mangaDe(venc.pessoa) ?? { cor: sk, punho: sk };
      const by = topo + 6 + (1 - ergue) * 60;   // pé do troféu na mão
      if (vibra) for (const s of [-1, 1]) {   // punhos cerrados na frente do peito
        const fx = X + s * 21, fy = topo + 27 * P;
        for (let k = 0; k < 9; k++) { const x = fx + s * k * 1.5, y = fy + 7 + k * 1.5; rect(c, x - 7, y, 14, 7, k === 0 ? manga.punho : shade(manga.cor, s < 0 ? 0.1 : -0.05)); rect(c, x + (s < 0 ? -8 : 7), y, 1, 7, LINHA); }
        rect(c, fx - 8, fy - 7, 16, 15, LINHA); rect(c, fx - 7, fy - 6, 14, 13, sk); rect(c, fx - 7, fy - 6, 14, 2, shade(sk, 0.15));
        for (let k = 0; k < 3; k++) rect(c, fx - 4 + k * 4, fy - 3, 1, 7, shade(sk, -0.28)); rect(c, fx - 7, fy + 5, 14, 2, shade(sk, -0.2));
      } else {
        glow(c, X, by - 30, 60 + Math.sin(t * 5) * 4, "#fff3c0", 0.5 * ergue);
        c.save(); c.translate(X - 36, by - 81.75); trofeuG(c, t, 0); c.restore();
        const y1 = topo + 15 * P, y0 = Math.min(by - 9, y1 - 12);
        for (const s of [-1, 1]) for (let y = y0; y < y1; y++) {
          const k = (y - y0) / (y1 - y0), x = X + s * (20 + 8.5 * k), col = y < y0 + 12 ? sk : y < y0 + 15 ? manga.punho : manga.cor;
          if (y === y0) { rect(c, x - 7.5, y, 15, 1, LINHA); continue; }
          rect(c, x - 7.5, y, 15, 1, LINHA); rect(c, x - 6.5, y, 13, 1, col); rect(c, x - 6.5, y, 3, 1, shade(col, 0.15)); rect(c, x + 3.5, y, 3, 1, shade(col, -0.18));
        }
      }
      if (vibra || Math.floor(t) % 3 === 0) { const bx = X - 6, my = topo + 18 * P - 1; rect(c, bx, my - 1, 12, 9, LINHA); rect(c, bx + 1, my, 10, 7, "#6e1420"); rect(c, bx + 2, my, 8, 2, "#ffffff"); rect(c, bx + 3, my + 5, 6, 2, "#d8576a"); }   // grito
      pulpito(c, vibra, t);
      for (const p of papel) { const y = (p.y + v * p.v) % 200 - 12; if (v < 5 && y > (v - 0.3) * 60) continue; rect(c, p.x + Math.sin(t * 2 + p.f) * 4, y, Math.abs(Math.sin(t * 5 + p.f)) * 2 + 0.5, 1.5, p.c); }
      if (v < 0.35) { c.save(); c.globalAlpha = 1 - v / 0.35; rect(c, 0, 0, VW, VH, "#fff7d6"); c.restore(); }
    }
    if (t < G.revela) plateia(c, t, t > G.abre && t < G.indicados);
    if (t < G.indicados) {   // ------ abertura
      const some = 1 - ease((t - G.abre - 0.9) / 0.5);
      if (some > 0) {
        c.save(); c.globalAlpha = some * ease(t / 0.6);
        for (const s of [-1, 1]) lightCone(c, 160 + s * 90, 0, 8, 60, 150, "#fff3c9", 0.12);
        textOutline(c, "NOITE DE GALA", 160, 42, "#ffffff", LINHA, 4, "center");
        textOutline(c, "MELHOR JOGADOR DA SERIE " + o.letra, 160, 72, "#ffe9a8", LINHA, 2, "center"); textOutline(c, String(o.ano), 160, 88, "#ffe9a8", LINHA, 2, "center");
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
