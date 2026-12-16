// Escudo feito no editor (vetor + símbolos em pixel art)

export type CrestDesign = {
  shape: string;
  bg: string;
  border: string;
  stripe: string;      // nenhuma | vertical | horizontal | diagonal | metade
  stripeColor: string;
  symbol: string;
  symbolColor: string;
  initials: string;
  initialsColor: string;
  stars: number;
};

export const CREST_SHAPES: { id: string; label: string; d?: string }[] = [
  { id: "escudo", label: "Escudo", d: "M10 10 H90 V56 C90 86 71 103 50 114 C29 103 10 86 10 56 Z" },
  { id: "classico", label: "Clássico", d: "M8 12 Q50 0 92 12 V60 Q92 96 50 114 Q8 96 8 60 Z" },
  { id: "flamula", label: "Flâmula", d: "M12 8 H88 V72 L50 114 L12 72 Z" },
  { id: "losango", label: "Losango", d: "M50 6 L94 60 L50 114 L6 60 Z" },
  { id: "hexagono", label: "Hexágono", d: "M50 6 L92 30 V88 L50 114 L8 88 V30 Z" },
  { id: "circulo", label: "Círculo" },
];

export const CREST_SYMBOLS: Record<string, { label: string; px: string[] }> = {
  nenhum: { label: "Só iniciais", px: [] },
  bola: { label: "Bola", px: ["..XXXXX..", ".XX.X.XX.", "XX.XXX.XX", "X.XXXXX.X", "XXX.X.XXX", "X.XXXXX.X", "XX.XXX.XX", ".XX.X.XX.", "..XXXXX.."] },
  estrela: { label: "Estrela", px: ["....X....", "....X....", "...XXX...", "XXXXXXXXX", ".XXXXXXX.", "..XXXXX..", "..XX.XX..", ".XX...XX.", ".X.....X."] },
  coroa: { label: "Coroa", px: [".........", "X...X...X", "XX.XXX.XX", "XXXXXXXXX", "XXXXXXXXX", "X.X.X.X.X", "XXXXXXXXX", "XXXXXXXXX", "........."] },
  leao: { label: "Leão", px: ["..XXXXX..", ".XXXXXXX.", "XX.XXX.XX", "XXXXXXXXX", "XXX.X.XXX", "XXXXXXXXX", ".XX...XX.", "..XXXXX..", "...XXX..."] },
  aguia: { label: "Águia", px: ["X.......X", "XX.....XX", "XXX.X.XXX", ".XXXXXXX.", "..XXXXX..", "...XXX...", "...X.X...", "..XX.XX..", "........."] },
  raio: { label: "Raio", px: ["....XXX..", "...XXX...", "..XXX....", ".XXXXXX..", "....XXX..", "...XXX...", "..XX.....", ".XX......", "X........"] },
  fogo: { label: "Fogo", px: ["....X....", "...XX....", "...XXX..X", ".X.XXXX.X", ".XXXXXXXX", "XXXX.XXXX", "XXX...XXX", ".XX...XX.", "..XXXXX.."] },
  ancora: { label: "Âncora", px: ["...XXX...", "...X.X...", "...XXX...", "XXXXXXXXX", "....X....", "....X....", "X...X...X", "XX..X..XX", ".XXXXXXX."] },
  castelo: { label: "Castelo", px: ["X.X.X.X.X", "XXXXXXXXX", ".XXXXXXX.", ".X.XXX.X.", ".XXXXXXX.", ".XXX.XXX.", ".XX...XX.", ".XX...XX.", "XXXXXXXXX"] },
  caveira: { label: "Caveira", px: ["..XXXXX..", ".XXXXXXX.", "XXXXXXXXX", "XX..X..XX", "XX..X..XX", "XXXX.XXXX", ".XXXXXXX.", "..X.X.X..", "..XXXXX.."] },
};

export function defaultCrest(colors?: { primary?: string; secondary?: string }, tag?: string): CrestDesign {
  return {
    shape: "escudo",
    bg: colors?.primary ?? "#1f8f4a",
    border: colors?.secondary ?? "#ffffff",
    stripe: "nenhuma",
    stripeColor: colors?.secondary ?? "#ffffff",
    symbol: "bola",
    symbolColor: colors?.secondary ?? "#ffffff",
    initials: (tag ?? "TC").slice(0, 4),
    initialsColor: colors?.secondary ?? "#ffffff",
    stars: 0,
  };
}
