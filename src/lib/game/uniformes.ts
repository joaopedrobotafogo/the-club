import type { KitDesign } from "./pixel";

/** Escolha dos uniformes de uma partida (não cria uniforme nenhum, só escolhe entre os do clube).
 *  - mandante joga de titular;
 *  - visitante usa mais o segundo uniforme (reserva), às vezes o terceiro ou o titular;
 *  - os dois times nunca entram com cores parecidas: se a escolha bater, troca pela próxima que diferencie;
 *  - goleiro também não pode confundir com a linha de nenhum dos dois times.
 *  A escolha é sorteada pelo id da partida, então todo mundo que assiste vê os mesmos uniformes. */

export type KitRow = { club_id: string; kind: string; design: KitDesign };
export type MatchKits = Record<string, KitDesign>;   // [clube] = linha, [clube + ":gk"] = goleiro

const LINHA = ["titular", "reserva", "terceiro"] as const;

function rgb(h?: string): [number, number, number] {
  const s = (h ?? "#000000").replace("#", "");
  const full = s.length === 3 ? s.split("").map((c) => c + c).join("") : s.padEnd(6, "0").slice(0, 6);
  const n = parseInt(full, 16) || 0;
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
/** distância de cor "redmean" (mais parecida com o olho do que a distância RGB pura); vai de 0 a ~765 */
function dist(a?: string, b?: string) {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b);
  const rm = (r1 + r2) / 2, dr = r1 - r2, dg = g1 - g2, db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}
/** camisas listradas/tricolores mostram muito da 2ª cor */
const listrada = (k: KitDesign) => /^(listras|tricolor)/.test(k.pattern ?? "");
/** quão diferentes dois uniformes ficam em campo (maior = melhor) */
export function kitGap(a: KitDesign, b: KitDesign) {
  let g = dist(a.primary, b.primary);
  if (listrada(a)) g = Math.min(g, dist(a.secondary, b.primary) + 60);
  if (listrada(b)) g = Math.min(g, dist(a.primary, b.secondary) + 60);
  if (listrada(a) && listrada(b)) g = Math.min(g, dist(a.secondary, b.secondary) + 90);
  return g;
}
const MIN_GAP = 170;
export const kitsClash = (a: KitDesign, b: KitDesign) => kitGap(a, b) < MIN_GAP;

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** ordem de preferência do visitante: reserva na maioria dos jogos */
function awayOrder(seed: string): string[] {
  const r = hash(seed) % 100;
  if (r < 60) return ["reserva", "terceiro", "titular"];
  if (r < 80) return ["terceiro", "reserva", "titular"];
  return ["titular", "reserva", "terceiro"];
}

export function pickMatchKits(homeId: string, awayId: string, rows: KitRow[], seed: string, colors?: { home?: KitDesign; away?: KitDesign }): MatchKits {
  const kit = (club: string, kind: string) => rows.find((r) => r.club_id === club && r.kind === kind)?.design;
  const opts = (club: string, order: readonly string[], fb?: KitDesign) => {
    const l = order.map((k) => ({ kind: k, d: kit(club, k) })).filter((x): x is { kind: string; d: KitDesign } => !!x.d);
    return l.length ? l : fb ? [{ kind: "titular", d: fb }] : [];
  };
  const H = opts(homeId, LINHA, colors?.home), A = opts(awayId, awayOrder(seed), colors?.away);
  const out: MatchKits = {};
  if (!H.length || !A.length) {
    if (H[0]) out[homeId] = H[0].d;
    if (A[0]) out[awayId] = A[0].d;
  } else {
    // 1º: mandante de titular e o primeiro uniforme do visitante que não confunde
    let pick: [typeof H[0], typeof A[0]] | null = null;
    for (const a of A) if (!kitsClash(H[0].d, a.d)) { pick = [H[0], a]; break; }
    // 2º: nenhum serve contra o titular do mandante → o mandante também troca (na ordem titular, reserva, terceiro)
    if (!pick) for (const h of H.slice(1)) { for (const a of A) if (!kitsClash(h.d, a.d)) { pick = [h, a]; break; } if (pick) break; }
    // 3º: nada fica bom → a dupla mais diferente que existir
    if (!pick) {
      let best = -1;
      for (const h of H) for (const a of A) { const g = kitGap(h.d, a.d); if (g > best) { best = g; pick = [h, a]; } }
    }
    out[homeId] = pick![0].d; out[awayId] = pick![1].d;
    goleiros(out, homeId, awayId, pick![0].kind, pick![1].kind, kit);
  }
  return out;
}

/** goleiro: usa o dele; se confundir com a linha de algum dos dois times, pega o uniforme livre do clube que mais se destaca.
 *  (os dois goleiros podem ficar parecidos entre si, como no futebol de verdade: ficam um em cada gol) */
function goleiros(out: MatchKits, homeId: string, awayId: string, hKind: string, aKind: string, kit: (c: string, k: string) => KitDesign | undefined) {
  const choose = (club: string, used: string, own: KitDesign, opp: KitDesign) => {
    const c = [kit(club, "goleiro"), ...LINHA.filter((k) => k !== used).map((k) => kit(club, k))].filter((x): x is KitDesign => !!x);
    if (!c.length) return undefined;
    const score = (g: KitDesign) => Math.min(kitGap(g, opp), kitGap(g, own));
    if (score(c[0]) >= MIN_GAP) return c[0];       // o de goleiro já serve
    return c.reduce((b, g) => (score(g) > score(b) ? g : b), c[0]);
  };
  const hg = choose(homeId, hKind, out[homeId], out[awayId]);
  const ag = choose(awayId, aKind, out[awayId], out[homeId]);
  if (hg) out[homeId + ":gk"] = hg;
  if (ag) out[awayId + ":gk"] = ag;
}
