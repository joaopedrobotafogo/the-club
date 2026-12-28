import { supabase } from "@/lib/supabase/client";
import type { Option } from "./lances";
import type { CrestDesign } from "./crest";

export type MatchRow = {
  id: string; competition_id: string | null; season_id: string | null; round: number | null;
  home_club_id: string; away_club_id: string; scheduled_at: string | null;
  status: "agendada" | "ao_vivo" | "encerrada" | "adiada"; minute: number; home_goals: number; away_goals: number;
  mvp_player_id: string | null; started_at: string | null; finished_at: string | null;
  /** copas: fase (null = liga), ida/volta, confronto, grupo e pênaltis */
  stage?: string | null; leg?: number | null; tie?: number | null; grp?: string | null;
  pens_home?: number | null; pens_away?: number | null;
  competitions?: { name: string; short: string | null; kind: string } | null;
};

/** colunas das partidas com a competição junto (para o rótulo e a cor) */
export const MATCH_COLS: string = "id,competition_id,season_id,round,home_club_id,away_club_id,scheduled_at,status,minute,home_goals,away_goals,mvp_player_id,started_at,finished_at,stage,leg,tie,grp,pens_home,pens_away,competitions(name,short,kind)";

export const STAGE_NAME: Record<string, string> = {
  grupos: "Fase de grupos", r32: "1ª fase", r16: "Oitavas", qf: "Quartas", sf: "Semifinal", f: "Final",
};

/** cor e nome curto de cada campeonato */
export function compStyle(c: { name?: string | null; short?: string | null; kind?: string | null } | null | undefined) {
  const name = c?.short ?? c?.name ?? "";
  if (c?.kind === "copa") return { label: "Copa do Brasil", color: "#14b8a6", key: "copa" };
  if (c?.kind === "supercopa") return { label: "Supercopa", color: "#a855f7", key: "super" };
  if (c?.kind === "internacional") return /sul/i.test(name)
    ? { label: "Sul-Americana", color: "#f97316", key: "sula" }
    : { label: "Libertadores", color: "#2563eb", key: "liberta" };
  const serie = (c?.name ?? "").match(/s[ée]rie\s+([a-d])/i)?.[1]?.toUpperCase();
  return { label: serie ? `Série ${serie}` : "Liga", color: "#2fb75c", key: "liga" };
}

/** "Série A • Rodada 7" ou "Copa do Brasil • Oitavas (ida)" */
export function matchTag(m: Pick<MatchRow, "round" | "stage" | "leg" | "grp" | "competitions">) {
  const cs = compStyle(m.competitions);
  if (!m.stage) return `${cs.label} • Rodada ${m.round ?? "?"}`;
  const st = STAGE_NAME[m.stage] ?? m.stage;
  if (m.stage === "grupos") return `${cs.label} • Grupo ${m.grp ?? ""} (${m.round}ª rodada)`;
  return `${cs.label} • ${st}${m.leg === 1 ? " (ida)" : m.leg === 2 ? " (volta)" : ""}`;
}

export type ClubLite = {
  id: string; name: string; short_name: string; tag: string; colors: { primary?: string; secondary?: string } | null;
  crest_path: string | null; crest_url: string | null; crest_version: number; crest_design: CrestDesign | null; kind: string; division_id: string | null;
  city?: string | null; state?: string | null; country?: string | null;
  stadium_style?: import("./types").StadiumStyle;
};

export type MatchEvent = {
  id: number; minute: number; kind: string; club_id: string | null; player_id: string | null; assist_player_id: string | null;
  data: { text?: string; scene?: SceneData };
};

export type SceneData = { type: string; result: string; actor: string; target?: string; gk?: string; def?: string; option?: string; label?: string; decided_by?: string; header?: boolean; gk_choice?: string; score?: [number, number] };

export type Decision = {
  id: string; player_id: string; situation: string; options: Option[]; expires_at: string; category: string;
  nickname: string; user_id: string | null; weight?: number; kind?: string | null; club_id?: string | null;
};

export type TickState = {
  status: MatchRow["status"]; minute: number; minutes: number; home_goals: number; away_goals: number;
  mvp: string | null; decision: Decision | null; server_now: string; speed?: number;
  halftime?: { until?: string; done?: boolean; home?: string; away?: string; home_coach?: string | null; away_coach?: string | null } | null;
  referee?: { name: string; temper: string; label: string } | null;
  crowd?: { publico: number; fans: number; factor: number; ticket: number; cheap: boolean } | null;
  strength?: { home: number; away: number } | null;
  competition?: { kind: string | null; name: string | null } | null;
  // partida jogada (FUT7): 'acao' = os amigos jogam; 'sim' = simulada com a barrinha
  mode?: "sim" | "acao"; host_sid?: string | null; host_alive?: boolean;
  fut?: import("./acao").MatchFut | null;
  /** sala do jogo (antes do apito): quem é gente de verdade e quem já clicou "Pronto" */
  lobby?: MatchLobbyState | null;
};
export type LobbyHuman = { user: string; player: string; name: string; club: string; coach: boolean };
export type MatchLobbyState = { since: string; wait: number; /** quando a partida começa sozinha */ starts_at?: string | null; ready: string[]; humans: LobbyHuman[] };

export const CLUB_LITE = "id,name,short_name,tag,colors,crest_path,crest_url,crest_version,crest_design,kind,division_id,city,state,country,stadium_style";

/** cerimônia de melhor do campeonato: 2 dias depois do último jogo da temporada (pronta = os indicados já saíram) */
export type Gala = { date: string; days: number; ano: number; pronta: boolean };

export async function loadClubs(ids: string[]) {
  const uniq = [...new Set(ids)].filter(Boolean);
  if (!uniq.length) return {} as Record<string, ClubLite>;
  const { data } = await supabase().from("clubs").select(CLUB_LITE).in("id", uniq);
  return Object.fromEntries(((data as ClubLite[]) ?? []).map((c) => [c.id, c]));
}

// O jogo tem calendário próprio (worlds.game_date): "hoje" é a data do jogo, não a do relógio.
let GAME_TODAY: string | null = null;
export function setGameToday(d: string | null) { GAME_TODAY = d; }
export const gameToday = () => GAME_TODAY;
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const dayDiff = (a: string, b: string) => Math.round((Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 86400000);
export function gameDateLabel(day: string, withYear = false) {
  const d = new Date(day + "T12:00:00Z");
  return d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }).replace(".", "");
}
export function kickoffLabel(iso: string | null) {
  if (!iso) return "a definir";
  const day = dayKey(iso);
  const hora = new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const nice = `${gameDateLabel(day)} às ${hora}`;
  if (!GAME_TODAY) return nice;
  const n = dayDiff(day, GAME_TODAY);
  if (n === 0) return `hoje às ${hora}`;
  if (n === 1) return `amanhã • ${nice}`;
  if (n > 1 && n < 7) return `em ${n} dias • ${nice}`;
  return nice;
}

export const EVENT_STYLE: Record<string, { icon: string; cls: string }> = {
  gol: { icon: "⚽", cls: "border-gold bg-gold/15" },
  defesa: { icon: "🧤", cls: "border-blue/60 bg-blue/10" },
  desarme: { icon: "🛡️", cls: "border-line bg-panel" },
  chance: { icon: "💨", cls: "border-line bg-panel" },
  perdeu: { icon: "↩", cls: "border-line bg-panel" },
  jogada: { icon: "✨", cls: "border-grass/50 bg-grass/10" },
  apito: { icon: "📣", cls: "border-chalk/40 bg-panel2" },
  intervalo: { icon: "⏸", cls: "border-chalk/40 bg-panel2" },
  falta: { icon: "✋", cls: "border-line bg-panel" },
  cartao_amarelo: { icon: "🟨", cls: "border-gold/60 bg-gold/10" },
  cartao_vermelho: { icon: "🟥", cls: "border-red bg-red/15" },
  lesao: { icon: "✚", cls: "border-red/60 bg-red/10" },
  bola_parada: { icon: "🎯", cls: "border-blue/50 bg-blue/10" },
  vestiario: { icon: "🗣", cls: "border-gold/50 bg-gold/10" },
  substituicao: { icon: "🔁", cls: "border-blue/50 bg-blue/10" },
  torcida: { icon: "📣", cls: "border-grass/50 bg-grass/10" },
  penalti: { icon: "⚪", cls: "border-gold/60 bg-gold/10" },
};
