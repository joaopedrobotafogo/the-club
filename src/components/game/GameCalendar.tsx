"use client";
// Calendário do jogo (fora do tempo real): o tempo só anda pelos botões. Folhinha com o dia de hoje,
// o próximo jogo (campeonato, adversário, dia e hora) e os botões +1 dia / Ir pro jogo.
// Tocar na folhinha abre o calendário do mês. No dia do jogo aparece "Jogar".
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronRight, ClipboardList, FastForward, Play, Radio, Trophy, X } from "lucide-react";
import { useGameMaybe, useLive } from "@/components/layout/GameProvider";
import { Toast } from "@/components/ui/bits";
import { Crest } from "@/components/club/Crest";
import { MatchCalendar } from "@/components/game/MatchCalendar";
import { DIA_DE_JOGO, puxarPraSala, useVotacao, type Voto } from "@/components/game/useVotacao";
import { errMsg, supabase } from "@/lib/supabase/client";
import { abaEscondida, buscarCalendario } from "@/lib/game/leveBanco";
import { compStyle, gameDateLabel, loadClubs, MATCH_COLS, STAGE_NAME, type ClubLite, type Gala, type MatchRow } from "@/lib/game/match";

export type Calendar = {
  date: string; dow: number; season_status: string; season_year: number;
  round_today: number; live: number; my_live: string | null; passed?: number; simulated?: number;
  next: {
    id: string; round: number; date: string; days: number; status: string; at?: string; stage?: string | null; leg?: number | null;
    comp?: string | null; kind?: string | null; opp?: string; is_home?: boolean;
  } | null;
  next_round_date: string | null;
  /** melhor do campeonato: dia da cerimônia */
  gala?: Gala | null;
  /** só o técnico (se o save tiver um de verdade) passa os dias e começa a rodada */
  can_run?: boolean; coaches?: string[]; my_lobby?: boolean;
};

const MON = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const DOW = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const hhmm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : "");

export function GameCalendar({ compact = false, demo }: { compact?: boolean; /** prévia sem login */ demo?: { cal: Calendar; opp: ClubLite; matches: MatchRow[]; clubs: Record<string, ClubLite>; clubId: string } }) {
  const g = useGameMaybe();
  const { world, club, season } = g ?? { world: null, club: null, season: null };
  const refresh = async () => { await g?.refresh(); };
  const pulse = useLive("mundo", "jogos");
  const router = useRouter();
  const [cal, setCal] = useState<Calendar | null>(demo?.cal ?? null);
  const [opp, setOpp] = useState<ClubLite | null>(demo?.opp ?? null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const { v, votar } = useVotacao();

  const load = useCallback(async () => {
    const { data, error } = await buscarCalendario();
    if (!error) setCal(data as Calendar);
  }, []);
  useEffect(() => { if (!demo) void Promise.resolve().then(load); }, [load, world?.game_date, demo]);
  // avisos ao vivo chegam em rajada durante a rodada: junta e recarrega no máximo a cada 5 s
  const calT = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (demo || !pulse || calT.current) return;
    calT.current = setTimeout(() => { calT.current = null; void load(); }, 5000);
  }, [pulse, demo, load]);
  useEffect(() => () => { if (calT.current) { clearTimeout(calT.current); calT.current = null; } }, []);
  // durante a rodada ao vivo, confere quando acaba
  useEffect(() => {
    if (!cal?.live) return;
    const id = setInterval(() => { if (!abaEscondida()) void load(); }, 30000);
    return () => clearInterval(id);
  }, [cal?.live, load]);
  const oppId = cal?.next?.opp;
  useEffect(() => {
    if (!oppId || demo) return;
    let alive = true;
    loadClubs([oppId]).then((c) => { if (alive) setOpp(c[oppId] ?? null); });
    return () => { alive = false; };
  }, [oppId, demo]);

  async function run(fn: "advance_days" | "start_round", args?: Record<string, unknown>) {
    if (demo) return setToast({ t: "ok", m: `Prévia: ${fn} ${JSON.stringify(args ?? {})}` });
    setBusy(true);
    const { data, error } = await supabase().rpc(fn, args);
    setBusy(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    const c = data as Calendar & { started?: number; simulated?: number; parcial?: boolean };
    setCal(c);
    if (fn === "start_round") {
      setToast({ t: "ok", m: c.my_live ? "Rodada começou! Abrindo a sala do jogo: começa sozinho em 30 segundos." : `Rodada jogada: ${c.simulated ?? 0} jogo(s) simulados.` });
      await refresh();
      if (c.my_live) { puxarPraSala(c.my_live); router.push(`/jogo/partidas/${c.my_live}`); }
    } else if (args?.p_days === DIA_DE_JOGO && !c.parcial && c.next && c.next.days <= 0 && c.can_run !== false) {
      setCal(c);
      await run("start_round");   // "Jogar" já abre a sala, sem outro botão
    } else {
      const today = c.round_today > 0;
      const sims = c.simulated ? ` ${c.simulated} jogo(s) dos outros clubes aconteceram no caminho.` : "";
      setToast({ t: "ok", m: `${c.passed === 1 ? "Passou 1 dia" : `Passaram ${c.passed} dias`}. ${today ? "Hoje é dia de jogo!" : c.gala?.days === 0 ? "Hoje é a premiação do melhor do campeonato!" : `Hoje: ${gameDateLabel(c.date)}.`}${sims}${c.parcial ? " Parou no meio porque tinha muito jogo: passe de novo pra continuar." : ""}` });
      await refresh();
    }
  }

  async function voto(n: 0 | Voto) {
    setBusy(true);
    const aviso = await votar(n);
    setBusy(false);
    if (aviso) setToast({ t: "erro", m: aviso });
  }

  if (!cal?.date) return null;
  const [, mm, dd] = cal.date.split("-").map(Number);
  const matchDay = cal.round_today > 0;
  const live = cal.live > 0;
  const canRun = cal.can_run !== false;
  const coachTxt = cal.coaches?.length ? cal.coaches.join(" ou ") : "o técnico";
  const nx = cal.next;
  const cs = nx ? compStyle({ name: nx.comp, short: nx.comp, kind: nx.kind }) : null;
  // a temporada acabou (sem jogo pela frente): o próximo compromisso é a premiação
  const gala = !nx && cal.gala?.pronta ? cal.gala : null;
  const irGala = !!gala && gala.days > 0;
  const when = nx ? (nx.days <= 0 ? "hoje" : nx.days === 1 ? "amanhã" : `em ${nx.days} dias`) : "";

  const page = (
    <button onClick={() => setOpen(true)} title="Abrir o calendário do mês" aria-label={`Hoje, ${DOW[cal.dow]} ${dd}. Abrir calendário`}
      className="group flex w-[54px] shrink-0 flex-col items-center border-[3px] border-ink bg-chalk text-ink shadow-[0_3px_0_#0b1120] transition-transform hover:-translate-y-0.5">
      <span className="w-full bg-red py-px text-center text-[10px] font-bold leading-[13px] tracking-widest text-white">{MON[mm - 1]}</span>
      <span className="font-jersey text-[26px] leading-[24px]">{dd}</span>
      <span className="pb-0.5 text-[8px] font-bold uppercase leading-none tracking-wide text-ink/70">{DOW[cal.dow].slice(0, 3)}</span>
    </button>
  );

  const nextBox = (
    <div className={`flex min-w-0 items-center gap-2 border-2 border-line2 bg-ink/40 px-2.5 py-1 ${compact ? "flex-1" : "w-[210px] xl:w-[250px]"}`}>
      {live ? <><Radio size={16} className="blink shrink-0 text-red" /><p className="text-[13px] font-bold text-red">Rodada ao vivo</p></>
        : nx && cs ? (
          <>
            {opp ? <Crest club={opp} size={26} /> : <CalendarDays size={18} className="shrink-0 text-gold" />}
            <div className="min-w-0 flex-1 leading-tight">
              <p className="flex items-center gap-1 truncate text-[11px] font-bold">
                <span className="h-2 w-2 shrink-0" style={{ background: cs.color }} />
                <span className="truncate" style={{ color: cs.color }}>{cs.label}{nx.stage ? ` • ${STAGE_NAME[nx.stage] ?? ""}` : ""}</span>
              </p>
              <p className="truncate text-[13px] font-semibold">{nx.is_home ? "x " : "@ "}{opp?.short_name ?? "…"}</p>
              <p className={`truncate text-[11px] ${nx.days <= 0 ? "font-bold text-gold" : "text-muted"}`}>
                {nx.days <= 0 ? "Hoje é dia de jogo!" : compact ? `${when} • ${hhmm(nx.at)}` : `${gameDateLabel(nx.date)} ${hhmm(nx.at)} • ${when}`}
              </p>
            </div>
          </>
        ) : gala ? (
          <>
            <Trophy size={22} className="shrink-0 text-gold" />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[11px] font-bold text-gold">Premiação {gala.ano}</p>
              <p className="truncate text-[13px] font-semibold">{compact ? "Melhor do ano" : "Melhor do campeonato"}</p>
              <p className={`truncate text-[11px] ${gala.days <= 0 ? "font-bold text-gold" : "text-muted"}`}>
                {gala.days <= 0 ? "É hoje!" : `${compact ? "" : `${gameDateLabel(gala.date)} • `}${gala.days === 1 ? "amanhã" : `em ${gala.days} dias`}`}
              </p>
            </div>
          </>
        ) : (
          <div className="min-w-0 leading-tight">
            <p className="text-[13px] font-semibold capitalize">{DOW[cal.dow]}</p>
            <p className="text-[11px] text-muted">{cal.season_status === "pre" ? "Pré-temporada" : "Sem jogo marcado"}</p>
          </div>
        )}
    </div>
  );

  const actions = live ? (
    <Link href={cal.my_live ? `/jogo/partidas/${cal.my_live}` : "/jogo/partidas"} className={`btn !min-h-9 !px-3 text-sm ${cal.my_lobby ? "btn-gold" : "btn-red"}`}>
      <Radio size={15} className="blink" /> {cal.my_lobby ? "Sala do jogo" : "Ao vivo"}
    </Link>
  ) : !matchDay && v && v.humanos >= 2 ? (
    // 2 ou mais jogadores: o dia passa quando todos que estão online votam
    <div className="flex shrink-0 items-center gap-1.5" title={`Online: ${v.nomes.join(", ")}`}>
      <span className="text-[11px] leading-tight text-muted">{v.online < 2 ? <>Só você<br />online</> : <>Passar o dia<br />{v.votos}/{v.online} votos</>}</span>
      {([1, DIA_DE_JOGO] as const).map((n) => (
        <button key={n} disabled={busy || v.online < 2} aria-pressed={v.meu === n} onClick={() => voto(v.meu === n ? 0 : n)}
          className={`btn !min-h-9 !px-2 text-xs ${v.meu === n ? "btn-gold" : "btn-ghost"}`} aria-label={n === 1 ? "Votar pra passar 1 dia" : irGala ? "Votar pra ir direto pra premiação" : "Votar pra ir direto pro próximo jogo"}>
          {n === 1 ? <><ChevronRight size={15} />{compact ? "1" : "1 dia"}</> : <><FastForward size={15} />{irGala ? (compact ? "Gala" : "Premiação") : "Jogar"}</>}
        </button>
      ))}
    </div>
  ) : matchDay && v && v.humanos >= 2 && v.online >= 2 ? (
    // dia de jogo com 2 ou mais online: todos votam pra começar a rodada (o técnico também pode começar direto)
    <div className="flex shrink-0 items-center gap-1.5" title={`Online: ${v.nomes.join(", ")}`}>
      <span className="text-[11px] leading-tight text-muted">Dia de jogo<br />{v.votos}/{v.online} votos</span>
      <button disabled={busy} aria-pressed={!!v.meu} onClick={() => voto(v.meu ? 0 : DIA_DE_JOGO)} className={`btn !min-h-9 !px-3 text-sm ${v.meu ? "btn-gold" : "btn-ghost"}`}>
        <Play size={15} /> {v.meu ? "Votou" : "Jogar"}
      </button>
      {canRun && <button disabled={busy} onClick={() => run("start_round")} className="btn btn-gold !min-h-9 !px-2 text-xs" title="Como técnico, começar já"><Play size={15} />{compact ? "" : " Já"}</button>}
    </div>
  ) : !canRun ? (
    <span className="flex max-w-[180px] items-center gap-1.5 border-2 border-line2 px-2 py-1 text-[11px] leading-tight text-muted" title="Só o técnico passa os dias e começa a rodada">
      <ClipboardList size={14} className="shrink-0 text-gold" /> {matchDay ? `Esperando ${coachTxt} começar` : `Quem passa os dias é ${coachTxt}`}
    </span>
  ) : matchDay ? (
    <button disabled={busy} onClick={() => run("start_round")} className="btn btn-gold !min-h-9 !px-3 text-sm"><Play size={15} /> Jogar</button>
  ) : (
    <div className="flex shrink-0 gap-1.5">
      <button disabled={busy} onClick={() => run("advance_days", { p_days: 1 })} className="btn btn-ghost !min-h-9 !px-2 text-xs" title="Passar 1 dia" aria-label="Passar 1 dia"><ChevronRight size={15} />{compact ? "1" : " 1 dia"}</button>
      <button disabled={busy || (!nx && !irGala)} onClick={() => run("advance_days", { p_days: DIA_DE_JOGO })} className="btn btn-green !min-h-9 !px-2 text-xs"
        title={irGala ? "Vai até o dia da premiação do melhor do campeonato" : nx ? "Vai até o próximo jogo e já abre a sala (os jogos dos outros acontecem no caminho)" : "Você ainda não tem jogo marcado"}>
        <FastForward size={15} />{irGala ? (compact ? "Gala" : "Premiação") : "Jogar"}
      </button>
    </div>
  );

  return (
    <>
      <div className={`flex items-center gap-2 ${compact ? "w-full" : ""}`}>
        {page}{nextBox}{actions}
      </div>
      {/* janelas vão direto no body: dentro da barra do topo (que tem desfoque) elas ficavam presas e cortadas */}
      {open && createPortal(<CalendarModal onClose={() => setOpen(false)} clubId={demo?.clubId ?? club?.id ?? null} seasonId={season?.id ?? null} today={cal.date} gala={cal.gala} demo={demo} />, document.body)}
      {toast && createPortal(<Toast msg={toast} onClose={() => setToast(null)} />, document.body)}
    </>
  );
}

/** calendário do mês numa janela por cima da tela */
function CalendarModal({ onClose, clubId, seasonId, today, gala, demo }: { gala?: Gala | null; onClose: () => void; clubId: string | null; seasonId: string | null; today: string; demo?: { matches: MatchRow[]; clubs: Record<string, ClubLite> } }) {
  const [rows, setRows] = useState<MatchRow[] | null>(demo?.matches ?? null);
  const [clubs, setClubs] = useState<Record<string, ClubLite>>(demo?.clubs ?? {});
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  useEffect(() => {
    if (!clubId || !seasonId || demo) return;
    let alive = true;
    (async () => {
      const { data } = await supabase().from("matches").select(MATCH_COLS).eq("season_id", seasonId)
        .or(`home_club_id.eq.${clubId},away_club_id.eq.${clubId}`).order("scheduled_at");
      const r = (data as unknown as MatchRow[]) ?? [];
      const c = await loadClubs(r.flatMap((m) => [m.home_club_id, m.away_club_id]));
      if (alive) { setRows(r); setClubs(c); }
    })();
    return () => { alive = false; };
  }, [clubId, seasonId, demo]);
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-ink/75 p-2 backdrop-blur-sm sm:p-4" onClick={onClose} role="dialog" aria-modal aria-label="Calendário">
      <div className="panel max-h-[94dvh] w-full max-w-3xl overflow-y-auto p-3 sm:p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center gap-2">
          <CalendarDays size={20} className="text-gold" />
          <p className="font-pixel text-lg leading-none">Calendário</p>
          <button onClick={onClose} className="btn btn-ghost ml-auto !min-h-9 !px-2" aria-label="Fechar"><X size={16} /></button>
        </div>
        {!clubId ? <p className="text-sm text-muted">Entre em um clube para ver seus jogos.</p>
          : rows === null ? <div className="h-72 animate-pulse bg-bg2" />
          : <MatchCalendar matches={rows} clubs={clubs} clubId={clubId} today={today} gala={gala} />}
      </div>
    </div>
  );
}
