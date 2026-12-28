"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Play, Radio, Shuffle } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { Empty, PageTitle, Toast } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import { abaEscondida, buscarCalendario, worldTick } from "@/lib/game/leveBanco";
import { compStyle, gameDateLabel, kickoffLabel, loadClubs, matchTag, MATCH_COLS, STAGE_NAME, type ClubLite, type Gala, type MatchRow } from "@/lib/game/match";
import { GameCalendar } from "@/components/game/GameCalendar";
import { MatchCalendar } from "@/components/game/MatchCalendar";
import { MatchLine } from "@/components/game/MatchLine";


export default function Partidas() {
  const { club, season, refresh, world } = useGame();
  const pulse = useLive("jogos", "tabela");
  const [admin, setAdmin] = useState(false);
  const [mine, setMine] = useState<MatchRow[]>([]);
  const [roundRows, setRoundRows] = useState<MatchRow[]>([]);
  const [round, setRound] = useState<number | null>(null);
  const [live, setLive] = useState<MatchRow[]>([]);
  const [clubs, setClubs] = useState<Record<string, ClubLite>>({});
  const [gala, setGala] = useState<Gala | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    await worldTick();
    if (!season) return;
    const [{ data: my }, { data: lv }] = await Promise.all([
      club ? sb.from("matches").select(MATCH_COLS).eq("season_id", season.id).or(`home_club_id.eq.${club.id},away_club_id.eq.${club.id}`).order("scheduled_at") : Promise.resolve({ data: [] }),
      sb.from("matches").select(MATCH_COLS).eq("season_id", season.id).eq("status", "ao_vivo").limit(40),
    ]);
    const myRows = (my as unknown as MatchRow[]) ?? [];
    setMine(myRows); setLive((lv as unknown as MatchRow[]) ?? []);
    // rodada da minha série: a primeira ainda não encerrada (ou a última)
    let rr: MatchRow[] = [];
    const compId = myRows.find((x) => !x.stage)?.competition_id;   // rodada da liga (não das copas)
    let r: number | null = null;
    if (compId) {
      const { data: nx } = await sb.from("matches").select("round").eq("competition_id", compId).is("stage", null).neq("status", "encerrada").order("round").limit(1);
      r = nx?.[0]?.round ?? myRows.filter((x) => !x.stage).at(-1)?.round ?? null;
      if (r) rr = ((await sb.from("matches").select(MATCH_COLS).eq("competition_id", compId).eq("round", r)).data as unknown as MatchRow[]) ?? [];
    }
    setRound(r); setRoundRows(rr);
    setClubs(await loadClubs([...myRows, ...rr, ...((lv as unknown as MatchRow[]) ?? [])].flatMap((m) => [m.home_club_id, m.away_club_id])));
  }, [club, season, pulse]);

  useEffect(() => { void supabase().rpc("is_admin").then(({ data }) => setAdmin(!!data)); }, [world?.id]);
  useEffect(() => { void buscarCalendario().then(({ data }) => setGala((data as { gala?: Gala | null } | null)?.gala ?? null)); }, [world?.game_date, season?.status]);
  // os avisos ao vivo já recarregam a tela; isto é só uma garantia
  useEffect(() => { void Promise.resolve().then(load); const id = setInterval(() => { if (!abaEscondida()) void load(); }, 60000); return () => clearInterval(id); }, [load]);

  async function rpc(fn: string, ok: string) {
    setBusy(true);
    const { error } = await supabase().rpc(fn);
    setBusy(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: ok }); await refresh(); await load();
  }

  const myLive = mine.find((m) => m.status === "ao_vivo");
  const next = mine.filter((m) => m.status === "agendada").slice(0, 6);
  const done = mine.filter((m) => m.status === "encerrada").slice(-8).reverse();

  return (
    <div className="space-y-5">
      <PageTitle title="Partidas" sub={`Temporada ${season?.year ?? ""} • Fut7, 2 tempos de 20 min • decisões nos lances dos humanos`} right={<a href="/pixel-fut/index.html" className="inline-flex items-center gap-1.5 rounded-lg bg-pitch px-3 py-2 text-sm font-bold text-ink hover:brightness-110"><Play size={14} /> Jogar FUT7</a>} />

      {season?.status === "pre" && (
        <section className="panel p-5">
          <h2 className="font-pixel text-xl">Pré-temporada</h2>
          <p className="mt-1 text-sm text-muted">Quando a turma estiver pronta, o administrador sorteia a tabela: turno e returno, 15 clubes por série, a Série no fim de semana e as copas (Copa do Brasil, Libertadores, Sul-Americana) no meio de semana, sempre com 3 dias de descanso. O tempo do jogo não segue o relógio: ele só anda com os botões.</p>
          {gala?.pronta && <p className="mt-3 text-sm font-bold text-gold">Premiação do melhor do campeonato: {gala.days <= 0 ? "hoje!" : `${gameDateLabel(gala.date)} (${gala.days === 1 ? "amanhã" : `em ${gala.days} dias`})`}</p>}
          {admin ? (
            <button className="btn btn-gold mt-4" disabled={busy} onClick={() => rpc("start_season", "Tabela sorteada! A temporada começou.")}>
              <Shuffle size={18} /> Sortear tabela e iniciar temporada
            </button>
          ) : <p className="mt-3 text-sm text-gold">Aguardando o administrador do mundo iniciar a temporada.</p>}
        </section>
      )}

      {myLive && (
        <Link href={`/jogo/partidas/${myLive.id}`} className="panel flex items-center gap-4 border-red p-4 transition hover:-translate-y-0.5">
          <span className="chip blink bg-red text-ink"><Radio size={12} /> AO VIVO</span>
          <MatchLine m={myLive} clubs={clubs} big clubId={club?.id} />
          <span className="btn btn-green ml-auto hidden sm:inline-flex"><Play size={16} /> Entrar</span>
        </Link>
      )}

      {season?.status === "andamento" && world?.game_date && (
        <section className="panel p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="title-caps flex items-center gap-2 text-lg"><CalendarClock size={18} className="text-gold" /> Calendário</h2>
              <p className="text-sm text-muted">O tempo do jogo só anda pelos botões. Passe os dias, treine, descanse e curta a vida. Os jogos dos outros clubes acontecem sozinhos no caminho. No dia do jogo, aperte <b className="text-gold">Jogar</b>.</p>
            </div>
            <GameCalendar />
          </div>
          <MatchCalendar matches={mine} clubs={clubs} clubId={club?.id} today={world.game_date} gala={gala} />
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-pixel mb-3 flex items-center gap-2 text-xl"><CalendarClock size={18} /> Próximos jogos</h2>
          {!club ? <Empty>Entre em um clube para ter jogos.</Empty> : next.length === 0 ? <Empty>Sem jogos marcados.</Empty> : (
            <ul className="space-y-2">
              {next.map((m) => (
                <li key={m.id}>
                  <Link href={`/jogo/partidas/${m.id}`} className="flex items-center gap-3 rounded-md border-2 border-line bg-bg2 p-3 hover:border-muted">
                    <span className="w-16 shrink-0 text-[10px] font-bold leading-tight" style={{ color: compStyle(m.competitions).color }}>{compStyle(m.competitions).label}<span className="block font-normal text-muted">{m.stage ? (STAGE_NAME[m.stage] ?? "") + (m.leg ? ` ${m.leg === 1 ? "ida" : "volta"}` : "") : `Rod. ${m.round}`}</span></span>
                    <MatchLine m={m} clubs={clubs} clubId={club?.id} />
                    <span className="ml-auto shrink-0 text-right text-xs text-muted">{kickoffLabel(m.scheduled_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel p-5">
          <h2 className="font-pixel mb-3 text-xl">Resultados</h2>
          {done.length === 0 ? <Empty>Nenhum jogo disputado ainda.</Empty> : (
            <ul className="space-y-2">
              {done.map((m) => {
                const home = m.home_club_id === club?.id;
                const gf = home ? m.home_goals : m.away_goals, ga = home ? m.away_goals : m.home_goals;
                let r = gf > ga ? "V" : gf === ga ? "E" : "D";
                if (r === "E" && m.pens_home != null) r = (home ? m.pens_home > m.pens_away! : m.pens_away! > m.pens_home) ? "V" : "D";
                return (
                  <li key={m.id}>
                    <Link href={`/jogo/partidas/${m.id}`} className="flex items-center gap-3 rounded-md border-2 border-line bg-bg2 p-3 hover:border-muted">
                      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded font-jersey text-lg text-ink ${r === "V" ? "bg-grass" : r === "E" ? "bg-muted" : "bg-red"}`}>{r}</span>
                      <MatchLine m={m} clubs={clubs} clubId={club?.id} />
                      <span className="hidden h-6 w-1.5 shrink-0 sm:block" style={{ background: compStyle(m.competitions).color }} title={matchTag(m)} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {round && (
        <section className="panel p-5">
          <h2 className="font-pixel mb-3 text-xl">Rodada {round} da série</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {roundRows.map((m) => (
              <li key={m.id}>
                <Link href={`/jogo/partidas/${m.id}`} className={`flex items-center gap-3 rounded-md border-2 bg-bg2 p-3 hover:border-muted ${m.home_club_id === club?.id || m.away_club_id === club?.id ? "border-gold/70" : "border-line"}`}>
                  <MatchLine m={m} clubs={clubs} clubId={club?.id} />
                  {m.status === "ao_vivo" && <span className="chip blink ml-auto bg-red text-ink">{m.minute}&apos;</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {live.length > 0 && (
        <section className="panel p-5">
          <h2 className="font-pixel mb-3 flex items-center gap-2 text-xl"><Radio size={18} className="text-red" /> Ao vivo agora</h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {live.map((m) => (
              <li key={m.id}><Link href={`/jogo/partidas/${m.id}`} className="flex items-center gap-3 rounded-md border-2 border-line bg-bg2 p-3 hover:border-muted">
                <MatchLine m={m} clubs={clubs} clubId={club?.id} /><span className="chip blink ml-auto bg-red text-ink">{m.minute}&apos;</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}
