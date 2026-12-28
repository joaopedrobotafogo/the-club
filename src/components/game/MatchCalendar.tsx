"use client";
// Calendário do mês (tempo do jogo): hoje e os jogos do seu clube, com a cor de cada campeonato,
// adversário, horário, casa/fora e o resultado. Embaixo, a agenda dos próximos jogos.
import Link from "next/link";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { Crest } from "@/components/club/Crest";
import { compStyle, gameDateLabel, matchTag, type ClubLite, type Gala, type MatchRow } from "@/lib/game/match";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const DOW = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const key = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

function result(m: MatchRow, clubId: string) {
  const home = m.home_club_id === clubId, gf = home ? m.home_goals : m.away_goals, ga = home ? m.away_goals : m.home_goals;
  let r = gf > ga ? "V" : gf < ga ? "D" : "E";
  if (r === "E" && m.pens_home != null) { const pf = home ? m.pens_home : m.pens_away!, pa = home ? m.pens_away! : m.pens_home; r = pf > pa ? "V" : "D"; }
  return { r, txt: `${gf}x${ga}`, cls: r === "V" ? "bg-grass text-[#062612]" : r === "D" ? "bg-red text-ink" : "bg-chalk/80 text-ink" };
}

export function MatchCalendar({ matches, clubs, clubId, today, gala }: { /** cerimônia de melhor do campeonato */ gala?: Gala | null; matches: MatchRow[]; clubs: Record<string, ClubLite>; clubId?: string | null; today: string }) {
  const [ty, tm] = today.split("-").map(Number);
  const [view, setView] = useState({ y: ty, m: tm - 1 });
  const byDay = new Map<string, MatchRow>();
  for (const m of matches) if (m.scheduled_at) byDay.set(dayOf(m.scheduled_at), m);
  const first = new Date(Date.UTC(view.y, view.m, 1)).getUTCDay();
  const days = new Date(Date.UTC(view.y, view.m + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const shift = (n: number) => setView((v) => { const d = new Date(Date.UTC(v.y, v.m + n, 1)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() }; });
  const monthKey = `${view.y}-${String(view.m + 1).padStart(2, "0")}`;
  const inMonth = matches.filter((m) => m.scheduled_at && dayOf(m.scheduled_at).startsWith(monthKey));
  const legend = [...new Map(matches.map((m) => { const c = compStyle(m.competitions); return [c.key, c] as const; })).values()];
  const upcoming = matches.filter((m) => m.status !== "encerrada" && m.scheduled_at).slice(0, 5);

  return (
    <div className="min-w-0">
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => shift(-1)} className="btn btn-ghost !min-h-9 !px-2" aria-label="Mês anterior"><ChevronLeft size={18} /></button>
        <div className="flex-1 text-center">
          <p className="font-pixel text-lg leading-none">{MONTHS[view.m]} <span className="text-muted">{view.y}</span></p>
          <p className="mt-1 text-[11px] text-muted">{inMonth.length === 0 ? "sem jogos do seu clube" : `${inMonth.length} jogo${inMonth.length > 1 ? "s" : ""} do seu clube`}</p>
        </div>
        <button onClick={() => shift(1)} className="btn btn-ghost !min-h-9 !px-2" aria-label="Próximo mês"><ChevronRight size={18} /></button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase tracking-wide text-muted sm:text-[11px]">
        {DOW.map((d, i) => <span key={d} className={`py-1 ${i === 0 || i === 6 ? "text-gold/80" : ""}`}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          if (d == null) return <span key={i} />;
          const k = key(view.y, view.m, d);
          const m = byDay.get(k);
          const festa = !m && gala?.date === k;
          const isToday = k === today, past = k < today;
          const cs = m ? compStyle(m.competitions) : null;
          const opp = m && clubId ? clubs[m.home_club_id === clubId ? m.away_club_id : m.home_club_id] : null;
          const res = m && clubId && m.status === "encerrada" ? result(m, clubId) : null;
          const inner = (
            <>
              {cs && <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: cs.color }} />}
              <span className={`flex items-center justify-between text-[11px] font-bold leading-none sm:text-xs ${isToday ? "text-gold" : past ? "text-muted/60" : "text-chalk/90"}`}>
                {d}
                {isToday && <span className="bg-gold px-1 text-[8px] leading-[13px] text-ink">HOJE</span>}
              </span>
              {m && (
                <span className="mt-auto flex w-full flex-col items-center gap-0.5">
                  {opp && <Crest club={opp} size={64} className={`!h-9 !w-full sm:!h-[54px] ${past ? "opacity-80" : ""}`} />}
                  <span className="hidden max-w-full truncate text-[10px] font-semibold leading-none sm:block">{m.home_club_id === clubId ? "x " : "@ "}{opp?.short_name ?? ""}</span>
                  {res ? <span className={`px-1 text-[9px] font-bold leading-[12px] ${res.cls}`}>{res.r}<span className="hidden sm:inline"> {res.txt}</span></span>
                    : m.status === "ao_vivo" ? <span className="blink bg-red px-1 text-[9px] font-bold leading-[13px] text-ink">AO VIVO</span>
                    : <span className="text-[9px] font-bold leading-[12px] text-muted">{m.scheduled_at ? hhmm(m.scheduled_at) : ""}</span>}
                </span>
              )}
              {festa && (
                <span className="mt-auto flex w-full flex-col items-center gap-0.5 text-gold">
                  <Trophy className="h-8 w-full sm:h-[46px]" strokeWidth={1.75} />
                  <span className="hidden max-w-full truncate text-[10px] font-semibold leading-none sm:block">Melhor do ano</span>
                  <span className="max-w-full truncate text-[9px] font-bold leading-[12px]">GALA</span>
                </span>
              )}
            </>
          );
          const cls = `relative flex h-[78px] min-w-0 flex-col overflow-hidden border-2 p-1 transition sm:h-[112px] sm:p-1.5 ${
            isToday || festa ? "border-gold bg-gold/10"
            : m ? "border-line2 bg-bg2 hover:border-gold/70"
            : past ? "border-transparent bg-ink/20" : "border-line/50 bg-white/[.02]"}`;
          return m ? <Link key={i} href={`/jogo/partidas/${m.id}`} className={cls} title={matchTag(m)}>{inner}</Link> : <div key={i} className={cls} title={festa ? `Premiação: melhor do campeonato ${gala.ano}` : undefined}>{inner}</div>;
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
        {legend.map((c) => <span key={c.key} className="flex items-center gap-1"><span className="h-2.5 w-2.5 border border-ink" style={{ background: c.color }} />{c.label}</span>)}
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 border border-gold bg-gold/20" />Hoje</span>
        {gala && <span className="flex items-center gap-1"><Trophy size={12} className="text-gold" />Melhor do campeonato: {gameDateLabel(gala.date)}</span>}
      </div>

      {upcoming.length > 0 && (
        <div className="mt-4">
          <p className="label mb-1.5">Próximos jogos</p>
          <ul className="space-y-1.5">
            {upcoming.map((m) => {
              const cs = compStyle(m.competitions);
              const opp = clubId ? clubs[m.home_club_id === clubId ? m.away_club_id : m.home_club_id] : null;
              return (
                <li key={m.id}>
                  <Link href={`/jogo/partidas/${m.id}`} className="flex min-w-0 items-center gap-2 border-2 border-line bg-bg2 px-2 py-1.5 hover:border-gold/60">
                    <span className="w-1 self-stretch" style={{ background: cs.color }} />
                    <span className="w-[92px] shrink-0 text-[11px] leading-tight text-muted">
                      <b className="block capitalize text-chalk">{gameDateLabel(dayOf(m.scheduled_at!))}</b>{hhmm(m.scheduled_at!)}
                    </span>
                    {opp && <Crest club={opp} size={22} />}
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-sm font-semibold">{m.home_club_id === clubId ? "x " : "@ "}{opp?.short_name ?? "…"}</span>
                      <span className="block truncate text-[11px]" style={{ color: cs.color }}>{matchTag(m)}</span>
                    </span>
                    <span className={`shrink-0 border border-ink px-1 text-[10px] font-bold ${m.home_club_id === clubId ? "bg-grass text-ink" : "bg-blue text-white"}`}>{m.home_club_id === clubId ? "CASA" : "FORA"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
