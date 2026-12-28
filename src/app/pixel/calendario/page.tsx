"use client";
// Prévia do calendário novo (sem login, dados de mentira): barra de cima e o calendário do mês.
import { GameCalendar, type Calendar } from "@/components/game/GameCalendar";
import { MatchCalendar } from "@/components/game/MatchCalendar";
import type { ClubLite, MatchRow } from "@/lib/game/match";

// os mesmos escudos oficiais que estão no banco (clubs.crest_url); os estrangeiros ainda não têm imagem lá
const COMMONS = "https://thumb.wikimedia.org/wikipedia/commons/thumb/";
const ESCUDOS: Record<string, string> = {
  pal: "6/68/Sociedade_Esportiva_Palmeiras_logo_%281_red_star%29.svg/330px-Sociedade_Esportiva_Palmeiras_logo_%281_red_star%29.svg.png",
  fla: "9/96/Clube_de_Regatas_do_Flamengo_logo.svg/330px-Clube_de_Regatas_do_Flamengo_logo.svg.png",
  cru: "9/90/Cruzeiro_Esporte_Clube_%28logo%29.svg/330px-Cruzeiro_Esporte_Clube_%28logo%29.svg.png",
  bot: "5/52/Botafogo_de_Futebol_e_Regatas_logo.svg/330px-Botafogo_de_Futebol_e_Regatas_logo.svg.png",
  spa: "f/f4/S%C3%A3o_Paulo_Futebol_Clube_logo_%282022%29.svg/330px-S%C3%A3o_Paulo_Futebol_Clube_logo_%282022%29.svg.png",
  for: "3/3d/Fortaleza_Esporte_Clube_logo.svg/330px-Fortaleza_Esporte_Clube_logo.svg.png",
};
const club = (id: string, name: string, tag: string, p: string, s: string): ClubLite =>
  ({ id, name, short_name: name, tag, colors: { primary: p, secondary: s }, crest_path: null, crest_url: ESCUDOS[id] ? COMMONS + ESCUDOS[id] : null, crest_version: 0, crest_design: null, kind: "real", division_id: null });
const CLUBS: Record<string, ClubLite> = Object.fromEntries([
  club("me", "Amigos FC", "AMI", "#c8102e", "#ffffff"), club("pal", "Palmeiras", "PAL", "#006437", "#ffffff"), club("fla", "Flamengo", "FLA", "#c8102e", "#000000"),
  club("boc", "Boca Juniors", "BOC", "#0033a0", "#ffd100"), club("cru", "Cruzeiro", "CRU", "#0033a0", "#ffffff"), club("pen", "Peñarol", "PEN", "#ffd100", "#000000"),
  club("bot", "Botafogo", "BOT", "#111111", "#ffffff"), club("ldu", "LDU Quito", "LDU", "#ffffff", "#0033a0"), club("spa", "São Paulo", "SAO", "#ffffff", "#c8102e"),
  club("for", "Fortaleza", "FOR", "#0033a0", "#c8102e"),
].map((c) => [c.id, c]));
const LIGA: { name: string; short: string | null; kind: string } = { name: "Série A 2027", short: null, kind: "liga" }, CDB = { name: "Copa do Brasil 2027", short: "Copa do Brasil", kind: "copa" },
  LIB = { name: "Libertadores 2027", short: "Libertadores", kind: "internacional" };
let n = 0;
const mk = (day: string, time: string, opp: string, home: boolean, comp: typeof LIGA, extra: Partial<MatchRow> = {}): MatchRow => ({
  id: `m${n++}`, competition_id: comp.kind, season_id: "s", round: 7 + n, home_club_id: home ? "me" : opp, away_club_id: home ? opp : "me",
  scheduled_at: new Date(`${day}T${time}:00-03:00`).toISOString(), status: "agendada", minute: 0, home_goals: 0, away_goals: 0,
  mvp_player_id: null, started_at: null, finished_at: null, competitions: comp, ...extra,
});
const done = (g: [number, number], p?: [number, number]) => ({ status: "encerrada" as const, home_goals: g[0], away_goals: g[1], ...(p ? { pens_home: p[0], pens_away: p[1] } : {}) });
const MATCHES: MatchRow[] = [
  mk("2027-01-03", "16:00", "pal", true, LIGA, done([2, 1])),
  mk("2027-01-07", "21:30", "cru", false, CDB, { stage: "r32", leg: 1, ...done([1, 1]) }),
  mk("2027-01-10", "18:30", "fla", false, LIGA, done([3, 0])),
  mk("2027-01-14", "19:00", "cru", true, CDB, { stage: "r32", leg: 2, ...done([0, 0], [4, 3]) }),
  mk("2027-01-16", "11:00", "bot", true, LIGA, { status: "agendada" }),
  mk("2027-01-20", "21:30", "boc", false, LIB, { stage: "grupos", grp: "B", round: 1 }),
  mk("2027-01-24", "16:00", "spa", false, LIGA),
  mk("2027-01-27", "21:30", "ldu", true, LIB, { stage: "grupos", grp: "B", round: 2 }),
  mk("2027-01-30", "20:30", "for", true, LIGA),
];
const CAL: Calendar = {
  date: "2027-01-13", dow: 3, season_status: "andamento", season_year: 2027, round_today: 0, live: 0, my_live: null,
  next: { id: "m3", round: 0, date: "2027-01-14", days: 1, status: "agendada", at: MATCHES[3].scheduled_at!, stage: "r32", leg: 2,
          comp: "Copa do Brasil", kind: "copa", opp: "cru", is_home: true },
  next_round_date: "2027-01-14", can_run: true, gala: { date: "2027-02-01", days: 19, ano: 2027, pronta: false },
};
// a temporada acabou: faltam 2 dias pra premiação, e o próprio dia
const FIM: Calendar = { ...CAL, date: "2027-01-30", dow: 6, season_status: "pre", next: null, next_round_date: null, gala: { date: "2027-02-01", days: 2, ano: 2027, pronta: true } };
const DIA: Calendar = { ...FIM, date: "2027-02-01", dow: 1, gala: { ...FIM.gala!, days: 0 } };

export default function PreviaCalendario() {
  const demo = { cal: CAL, opp: CLUBS.cru, matches: MATCHES, clubs: CLUBS, clubId: "me" };
  return (
    <main className="mx-auto max-w-5xl space-y-4 p-3">
      <div className="panel flex justify-end p-3"><GameCalendar demo={demo} /></div>
      <div className="panel p-3"><GameCalendar compact demo={demo} /></div>
      <section className="panel p-4"><MatchCalendar matches={MATCHES} clubs={CLUBS} clubId="me" today="2027-01-13" gala={CAL.gala} /></section>
      <h2 className="title-caps text-lg">Fim da temporada: premiação em 2 dias, e no dia</h2>
      <div className="panel flex justify-end p-3"><GameCalendar demo={{ ...demo, cal: FIM }} /></div>
      <div className="panel p-3"><GameCalendar compact demo={{ ...demo, cal: FIM }} /></div>
      <div className="panel flex justify-end p-3"><GameCalendar demo={{ ...demo, cal: DIA }} /></div>
      <section className="panel p-4"><MatchCalendar matches={[]} clubs={CLUBS} clubId="me" today="2027-02-01" gala={DIA.gala} /></section>
    </main>
  );
}
