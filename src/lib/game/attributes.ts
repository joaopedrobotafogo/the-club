// Regras de atributos — os pesos são os mesmos da função position_weights() no banco.

export type Position = "GOL" | "ZAG" | "LAT" | "VOL" | "MEI" | "PON" | "ATA";
export type AttrKey =
  | "velocidade" | "forca" | "resistencia"
  | "chute" | "precisao" | "cabeceio"
  | "passe_curto" | "passe_longo" | "visao"
  | "controle" | "agilidade" | "conducao"
  | "marcacao" | "desarme" | "posicionamento"
  | "decisao" | "concentracao" | "lideranca"
  | "reflexos" | "elasticidade" | "saida_gol";
export type Attrs = Record<AttrKey, number>;

export const POSITIONS: { id: Position; label: string; short: string }[] = [
  { id: "GOL", label: "Goleiro", short: "GOL" },
  { id: "ZAG", label: "Zagueiro", short: "ZAG" },
  { id: "LAT", label: "Lateral", short: "LAT" },
  { id: "VOL", label: "Volante", short: "VOL" },
  { id: "MEI", label: "Meio-campista", short: "MEI" },
  { id: "PON", label: "Ponta", short: "PON" },
  { id: "ATA", label: "Atacante", short: "ATA" },
];
export const positionLabel = (p: string) => POSITIONS.find((x) => x.id === p)?.label ?? p;

export const ATTR_GROUPS: { id: string; label: string; color: string; keys: { key: AttrKey; label: string }[] }[] = [
  { id: "fisico", label: "Físico", color: "#ff7a45", keys: [
    { key: "velocidade", label: "Velocidade" }, { key: "forca", label: "Força" }, { key: "resistencia", label: "Resistência" }] },
  { id: "finalizacao", label: "Finalização", color: "#ff4d6d", keys: [
    { key: "chute", label: "Chute" }, { key: "precisao", label: "Precisão" }, { key: "cabeceio", label: "Cabeceio" }] },
  { id: "passe", label: "Passe", color: "#4cc9f0", keys: [
    { key: "passe_curto", label: "Passe curto" }, { key: "passe_longo", label: "Passe longo" }, { key: "visao", label: "Visão de jogo" }] },
  { id: "drible", label: "Drible", color: "#b5179e", keys: [
    { key: "controle", label: "Controle" }, { key: "agilidade", label: "Agilidade" }, { key: "conducao", label: "Condução" }] },
  { id: "defesa", label: "Defesa", color: "#3a86ff", keys: [
    { key: "marcacao", label: "Marcação" }, { key: "desarme", label: "Desarme" }, { key: "posicionamento", label: "Posicionamento" }] },
  { id: "mental", label: "Mental", color: "#ffbe0b", keys: [
    { key: "decisao", label: "Decisão" }, { key: "concentracao", label: "Concentração" }, { key: "lideranca", label: "Liderança" }] },
  { id: "goleiro", label: "Goleiro", color: "#43d17a", keys: [
    { key: "reflexos", label: "Reflexos" }, { key: "elasticidade", label: "Elasticidade" }, { key: "saida_gol", label: "Saída do gol" }] },
];
export const ALL_ATTRS: AttrKey[] = ATTR_GROUPS.flatMap((g) => g.keys.map((k) => k.key));
export const attrLabel = (k: string) => ATTR_GROUPS.flatMap((g) => g.keys).find((x) => x.key === k)?.label ?? k;

export const WEIGHTS: Record<Position, Partial<Record<AttrKey, number>>> = {
  GOL: { reflexos: 0.25, elasticidade: 0.2, saida_gol: 0.1, posicionamento: 0.15, concentracao: 0.1, decisao: 0.05, passe_curto: 0.05, passe_longo: 0.05, forca: 0.05 },
  ZAG: { marcacao: 0.2, desarme: 0.2, posicionamento: 0.15, forca: 0.12, cabeceio: 0.1, velocidade: 0.06, concentracao: 0.07, passe_curto: 0.05, decisao: 0.05 },
  LAT: { velocidade: 0.15, resistencia: 0.1, marcacao: 0.12, desarme: 0.1, passe_curto: 0.1, conducao: 0.1, posicionamento: 0.1, passe_longo: 0.08, agilidade: 0.05, decisao: 0.05, concentracao: 0.05 },
  VOL: { desarme: 0.15, marcacao: 0.13, posicionamento: 0.12, passe_curto: 0.13, passe_longo: 0.08, visao: 0.07, resistencia: 0.1, forca: 0.07, decisao: 0.1, concentracao: 0.05 },
  MEI: { passe_curto: 0.15, visao: 0.17, passe_longo: 0.1, controle: 0.12, decisao: 0.1, conducao: 0.08, agilidade: 0.06, chute: 0.08, precisao: 0.06, resistencia: 0.04, concentracao: 0.04 },
  PON: { velocidade: 0.18, agilidade: 0.13, conducao: 0.15, controle: 0.12, chute: 0.08, precisao: 0.1, passe_curto: 0.08, decisao: 0.06, visao: 0.05, resistencia: 0.05 },
  ATA: { chute: 0.18, precisao: 0.2, cabeceio: 0.1, controle: 0.1, posicionamento: 0.1, velocidade: 0.08, forca: 0.07, decisao: 0.07, agilidade: 0.05, concentracao: 0.05 },
};

export function calcOverall(pos: Position, attrs: Partial<Attrs>): number {
  let s = 0;
  for (const [k, w] of Object.entries(WEIGHTS[pos])) s += (attrs[k as AttrKey] ?? 0) * (w ?? 0);
  return Math.max(1, Math.min(99, Math.round(s)));
}

export const SPECIALIZATIONS: { id: string; label: string; pos: Position; bonus: Partial<Record<AttrKey, number>>; desc: string }[] = [
  { id: "ponta_velocista", label: "Ponta velocista", pos: "PON", bonus: { velocidade: 5, agilidade: 4, conducao: 3 }, desc: "Arrancadas pelo lado e 1x1." },
  { id: "centroavante", label: "Centroavante finalizador", pos: "ATA", bonus: { chute: 4, precisao: 5, cabeceio: 3 }, desc: "Vive dentro da área." },
  { id: "armador", label: "Meia armador", pos: "MEI", bonus: { visao: 5, passe_curto: 4, passe_longo: 3 }, desc: "O cérebro do time." },
  { id: "volante_marcador", label: "Volante marcador", pos: "VOL", bonus: { desarme: 5, marcacao: 4, resistencia: 3 }, desc: "Rouba bola e protege a zaga." },
  { id: "zagueiro_construtor", label: "Zagueiro construtor", pos: "ZAG", bonus: { passe_curto: 4, passe_longo: 3, marcacao: 5 }, desc: "Defende e começa a jogada." },
  { id: "lateral_apoiador", label: "Lateral apoiador", pos: "LAT", bonus: { velocidade: 4, resistencia: 4, passe_longo: 4 }, desc: "Vai e volta o jogo inteiro." },
  { id: "goleiro_especialista", label: "Goleiro especialista", pos: "GOL", bonus: { reflexos: 5, elasticidade: 4, saida_gol: 3 }, desc: "Paredão debaixo das traves." },
];

export const PERSONALITIES: { id: string; label: string; desc: string }[] = [
  { id: "lider", label: "Líder", desc: "Puxa o grupo e cobra todo mundo." },
  { id: "marrento", label: "Marrento", desc: "Confiante até demais." },
  { id: "resenha", label: "Resenha", desc: "Alegria do vestiário." },
  { id: "profissional", label: "Profissional", desc: "Treina, joga, descansa." },
  { id: "ambicioso", label: "Ambicioso", desc: "Quer sempre o próximo nível." },
  { id: "polemico", label: "Polêmico", desc: "Fala o que pensa, sempre." },
  { id: "fiel", label: "Fiel", desc: "Veste a camisa de verdade." },
  { id: "disciplinado", label: "Disciplinado", desc: "Regra é regra." },
  { id: "individualista", label: "Individualista", desc: "Prefere resolver sozinho." },
  { id: "humilde", label: "Humilde", desc: "Trabalha calado." },
];
export const personalityLabel = (p: string) => PERSONALITIES.find((x) => x.id === p)?.label ?? p;

export const COACH_PERSONALITIES: Record<string, string> = {
  ofensivo: "Ofensivo", defensivo: "Defensivo", equilibrado: "Equilibrado", disciplinador: "Disciplinador",
  motivador: "Motivador", autoritario: "Autoritário", estrategista: "Estrategista",
};

export const ROLE_LABEL: Record<string, string> = {
  presidente: "Presidente", diretor: "Diretor de futebol", treinador: "Treinador", capitao: "Capitão",
  vice_capitao: "Vice-capitão", comissao: "Comissão técnica",
};

// Atributos de criação (espelha create_player no banco)
export const CREATION_POINTS = 30;
export const CREATION_MAX_PER_ATTR = 10;
export const CREATION_CAP = 65;
export function creationBase(pos: Position, spec?: string): Attrs {
  const a = {} as Attrs;
  for (const k of ALL_ATTRS) {
    a[k] = WEIGHTS[pos][k] !== undefined ? 45 : ["reflexos", "elasticidade", "saida_gol"].includes(k) && pos !== "GOL" ? 15 : 32;
  }
  const s = SPECIALIZATIONS.find((x) => x.id === spec);
  if (s) for (const [k, v] of Object.entries(s.bonus)) a[k as AttrKey] += v ?? 0;
  return a;
}

export const xpToNext = (level: number) => 100 + (level - 1) * 50;
/** pontos de atributo ganhos ao chegar no nível (igual a pts_for_level no banco): 6 até o 25, 5 até o 50, 4 até o 80, 3 depois */
export const ptsForLevel = (l: number) => (l <= 25 ? 6 : l <= 50 ? 5 : l <= 80 ? 4 : 3);
export const ptsBetween = (fromLevel: number, toLevel: number) => { let t = 0; for (let l = fromLevel + 1; l <= toLevel; l++) t += ptsForLevel(l); return t; };

export function ovrColor(o: number) {
  if (o >= 85) return "#ffd166";
  if (o >= 75) return "#43d17a";
  if (o >= 65) return "#4cc9f0";
  if (o >= 55) return "#c3c9d9";
  return "#b08968";
}

export const brl = (v: number) =>
  v >= 1_000_000 ? `R$ ${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`
  : v >= 1000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`
  : `R$ ${v.toLocaleString("pt-BR")}`;
/** valor de mercado: no começo da carreira o jogador "vale 1 salgado e 1 Guaravita" */
/** valor de mercado, transferência e multa rescisória são em euro (salário e caixa seguem em real) */
export const eur = (v: number) =>
  v >= 1_000_000 ? `€ ${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`
  : v >= 1000 ? `€ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`
  : `€ ${v.toLocaleString("pt-BR")}`;
export const marketLabel = (v: number) => (v <= 0 ? "1 salgado e 1 Guaravita" : eur(v));
