"use client";
import { useEffect, useState } from "react";
import { PageTitle, Empty } from "@/components/ui/bits";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { TvStudio, type EspnData, type Headline } from "@/components/tv/TvStudio";
import { supabase } from "@/lib/supabase/client";
import { kickoffLabel, loadClubs, CLUB_LITE, type ClubLite, type MatchRow } from "@/lib/game/match";
import type { TvData, TvPlayer } from "@/lib/game/tv";

const P_COLS = "id,nickname,position,overall,age,photo_url,appearance,user_id,morale,condition,club_id";
type PRow = TvPlayer & { club_id: string | null };
type Stat = { player_id: string; club_id: string; jogos: number; gols: number; assistencias: number; defesas: number; nota: number; mvps: number };
type Entry = { club_id: string; points: number; played: number; goals_for: number; goals_against: number };

export default function Noticias() {
  const { me, club, season, division, coach, world } = useGame();
  const live = useLive("noticias", "jogos", "tabela");
  const [news, setNews] = useState<Headline[]>([]);
  const [data, setData] = useState<TvData | null>(null);
  const [espn, setEspn] = useState<EspnData | null>(null);

  useEffect(() => {
    const sb = supabase();
    sb.from("news").select("id,kind,title,body,created_at").eq("world_id", world?.id ?? "").order("created_at", { ascending: false }).limit(40)
      .then(({ data }) => setNews((data as Headline[]) ?? []));
  }, [world?.id, live]);

  useEffect(() => {
    if (!me) return;
    let alive = true;
    (async () => {
      const sb = supabase();
      // série do meu clube (ou Série A para quem está sem clube)
      let divId = club?.division_id ?? null, serie = division?.code ?? null;
      if (!divId) {
        const { data: a } = await sb.from("divisions").select("id,code").eq("world_id", world?.id ?? "").eq("code", "A").maybeSingle();
        divId = a?.id ?? null; serie = a?.code ?? "A";
      }
      const comp = season && divId ? (await sb.from("competitions").select("id").eq("season_id", season.id).eq("division_id", divId).eq("kind", "liga").maybeSingle()).data : null;

      const [squadQ, starsQ, statsQ, entriesQ, myMatchesQ, scorersQ] = await Promise.all([
        club ? sb.from("players").select(P_COLS).eq("club_id", club.id).eq("career", "jogador") : sb.from("players").select(P_COLS).eq("world_id", world?.id ?? "").not("user_id", "is", null).limit(12),
        sb.from("players").select(P_COLS).eq("world_id", world?.id ?? "").eq("career", "jogador").order("overall", { ascending: false }).limit(8),
        season && club ? sb.from("player_season_stats").select("*").eq("season_id", season.id).eq("club_id", club.id) : Promise.resolve({ data: [] }),
        comp ? sb.from("competition_entries").select("club_id,points,played,goals_for,goals_against").eq("competition_id", comp.id) : Promise.resolve({ data: [] }),
        season && club ? sb.from("matches").select("*").eq("season_id", season.id).or(`home_club_id.eq.${club.id},away_club_id.eq.${club.id}`).order("round") : Promise.resolve({ data: [] }),
        season ? sb.from("player_season_stats").select("*").eq("season_id", season.id).gt("gols", 0).order("gols", { ascending: false }).limit(5) : Promise.resolve({ data: [] }),
      ]);
      const squad = (squadQ.data as PRow[]) ?? [], stars = (starsQ.data as PRow[]) ?? [];
      const stats = (statsQ.data as Stat[]) ?? [], entries = (entriesQ.data as Entry[]) ?? [];
      const mm = (myMatchesQ.data as MatchRow[]) ?? [], sc = (scorersQ.data as Stat[]) ?? [];

      // resultados da última rodada disputada da série
      let results: MatchRow[] = [], lastRound: number | null = null;
      if (comp) {
        const { data: lr } = await sb.from("matches").select("round").eq("competition_id", comp.id).eq("status", "encerrada").order("round", { ascending: false }).limit(1);
        lastRound = lr?.[0]?.round ?? null;
        if (lastRound) results = ((await sb.from("matches").select("*").eq("competition_id", comp.id).eq("round", lastRound)).data as MatchRow[]) ?? [];
      }
      let scorerPlayers: PRow[] = [];
      if (sc.length) scorerPlayers = ((await sb.from("players").select(P_COLS).in("id", sc.map((s) => s.player_id))).data as PRow[]) ?? [];

      const clubIds = [...squad, ...stars, ...scorerPlayers].map((p) => p.club_id ?? "")
        .concat(entries.map((e) => e.club_id), mm.flatMap((m) => [m.home_club_id, m.away_club_id]), results.flatMap((m) => [m.home_club_id, m.away_club_id]));
      const clubs: Record<string, ClubLite> = await loadClubs(clubIds);
      if (club && !clubs[club.id]) {
        const { data: c } = await sb.from("clubs").select(CLUB_LITE).eq("id", club.id).maybeSingle();
        if (c) clubs[club.id] = c as ClubLite;
      }
      const withClub = (p: PRow): TvPlayer => ({ ...p, club: p.club_id ? clubs[p.club_id] ?? null : null });
      const statOf = Object.fromEntries(stats.map((s) => [s.player_id, s]));
      const table = [...entries]
        .sort((a, b) => b.points - a.points || (b.goals_for - b.goals_against) - (a.goals_for - a.goals_against) || b.goals_for - a.goals_for)
        .map((e, i) => ({ club: clubs[e.club_id], pts: e.points, pos: i + 1, j: e.played, sg: e.goals_for - e.goals_against }))
        .filter((t) => t.club);

      const done = mm.filter((m) => m.status === "encerrada");
      const last = done[done.length - 1];
      const nx = mm.find((m) => m.status !== "encerrada");
      const meRow = squad.find((p) => p.id === me.id);

      if (!alive) return;
      setData({
        club: club ? clubs[club.id] ?? null : null,
        serie, coach: coach?.name ?? null,
        me: withClub({ ...(meRow ?? (me as unknown as PRow)), ...(statOf[me.id] ?? {}) } as PRow),
        squad: squad.map((p) => withClub({ ...p, ...(statOf[p.id] ?? {}) } as PRow)),
        stars: stars.map(withClub),
        last: last ? { home: clubs[last.home_club_id], away: clubs[last.away_club_id], hg: last.home_goals, ag: last.away_goals, mine: true } : null,
        next: nx ? { home: clubs[nx.home_club_id], away: clubs[nx.away_club_id], when: kickoffLabel(nx.scheduled_at) } : null,
        table, preseason: season?.status !== "andamento",
      });
      const sOf = Object.fromEntries(sc.map((s) => [s.player_id, s]));
      setEspn({
        serie: serie ?? "A", round: lastRound, table,
        results: results.map((m) => ({ home: clubs[m.home_club_id], away: clubs[m.away_club_id], hg: m.home_goals, ag: m.away_goals })).filter((r) => r.home && r.away),
        scorers: scorerPlayers.map((p) => withClub({ ...p, ...(sOf[p.id] ?? {}) } as PRow)).sort((a, b) => (b.gols ?? 0) - (a.gols ?? 0)),
      });
    })();
    return () => { alive = false; };
  }, [me, club, season, division, coach, world?.id, live]);

  return (
    <div className="space-y-5">
      <PageTitle title="Notícias" sub="Liga a TV: resenha, zoeira, manchetes e resultados do universo The Club" />
      <TvStudio data={data} news={news} espn={espn} />
      <p className="text-[11px] text-muted">Programas de mentira, paródia feita só para a turma. As falas são inventadas pelo jogo.</p>

      <section>
        <h2 className="font-pixel mb-3 text-xl">Giro de notícias</h2>
        {news.length === 0 ? <Empty>Sem notícias ainda.</Empty> : (
          <div className="grid gap-3 md:grid-cols-2">
            {news.map((n) => (
              <article key={n.id} className="panel p-5">
                <p className="text-[11px] uppercase tracking-wider text-orange">{n.kind} • {new Date(n.created_at).toLocaleDateString("pt-BR")}</p>
                <h3 className="font-pixel mt-1 text-xl">{n.title}</h3>
                {n.body && <p className="mt-2 text-sm text-chalk/85">{n.body}</p>}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
