// Posições: quanto o jogador perde de overall fora da posição dele (mesma tabela do banco: pos_penalty).
// Ex.: atacante 90 → meia 80, ala (lateral) 75, zagueiro 65. Goleiro na linha (ou o contrário) perde 40.

export const POSICOES = ["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"] as const;
export type Posicao = (typeof POSICOES)[number];
export const NOME_POS: Record<string, string> = { GOL: "Goleiro", ZAG: "Zagueiro", LAT: "Lateral (ala)", VOL: "Volante", MEI: "Meia", PON: "Ponta", ATA: "Atacante" };

const PERDA: Record<string, number> = {
  "ZAG|LAT": 6, "ZAG|VOL": 8, "ZAG|MEI": 18, "ZAG|PON": 22, "ZAG|ATA": 25,
  "LAT|VOL": 8, "LAT|MEI": 12, "LAT|PON": 8, "LAT|ATA": 15,
  "VOL|MEI": 6, "VOL|PON": 14, "VOL|ATA": 18,
  "MEI|PON": 6, "MEI|ATA": 10, "PON|ATA": 5,
};

export function posPenalty(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b || a === b) return 0;
  if (a === "GOL" || b === "GOL") return 40;
  return PERDA[`${a}|${b}`] ?? PERDA[`${b}|${a}`] ?? 15;
}

/** perda de um jogador numa vaga (0 se é a posição dele ou se ele já aprendeu) */
export function slotPenalty(p: { position: string; learned_positions?: string[] | null }, slot: string | null | undefined): number {
  if (!slot || slot === p.position || (p.learned_positions ?? []).includes(slot)) return 0;
  return posPenalty(p.position, slot);
}

/** amarelo = pouco longe da posição (até 10), vermelho = muito longe */
export const corPerda = (perda: number) => (perda <= 0 ? null : perda <= 10 ? "amarelo" : "vermelho");

/** dias do jogo para aprender uma posição: no mínimo 45 (1 mês e meio), mais quanto mais diferente */
export const diasParaAprender = (de: string, para: string) => 45 + 3 * posPenalty(de, para);

// ---------- prancheta: o campo é 0..1 (x da esquerda pra direita, y do nosso gol (1) pro gol deles (0)) ----------
export type Linha = "GOL" | "DEF" | "MID" | "ATT";
export const linhaDoPonto = (y: number): Exclude<Linha, "GOL"> => (y > 0.64 ? "DEF" : y > 0.36 ? "MID" : "ATT");
/** posição exata pelo lugar no campo: nas pontas vira lateral/ponta; no meio, volante mais atrás e meia mais à frente */
export function posicaoDoPonto(x: number, y: number): Posicao {
  const aberto = Math.abs(x - 0.5) > 0.31, linha = linhaDoPonto(y);   // 0.31: quem fica em x 0.2 ou 0.8 ainda é do meio
  if (linha === "DEF") return aberto ? "LAT" : "ZAG";
  if (linha === "MID") return aberto ? (y > 0.5 ? "LAT" : "PON") : y > 0.5 ? "VOL" : "MEI";
  return aberto ? "PON" : "ATA";
}
