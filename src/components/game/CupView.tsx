"use client";
// Copa: grupos (tabela de cada grupo) e o mata-mata fase por fase, com ida, volta, placar somado e pênaltis.
import Link from "next/link";
import { useEffect, useState } from "react";
import { Crest } from "@/components/club/Crest";
import { supabase } from "@/lib/supabase/client";
import { compStyle, gameDateLabel, loadClubs, MATCH_COLS, type ClubLite, type MatchRow } from "@/lib/game/match";

export type CupComp = { id: string; name: string; short: string | null; kind: string; status: string;
  format: { type?: string; stages?: { k: string; n: string; legs: number; d: string[] }[] } };
type Entry = { club_id: string; grp: string | null; out_at: string | null; played: number; won: number; drawn: number; lost: number; goals_for: number; goals_against: number; points: number };

export function CupView({ comp, myClub }: { comp: CupComp; myClub?: string | null }) {
  const [ms, setMs] = useState<MatchRow[]>([]);
  const [en, setEn] = useState<Entry[]>([]);
  const [clubs, setClubs] = useState<Record<string, ClubLite>>({});
  useEffect(() => {
    let alive = true;
    (async () => {
      const sb = supabase();
      const [{ data: m }, { data: e }] = await Promise.all([
        sb.from("matches").select(MATCH_COLS).eq("competition_id", comp.id).order("scheduled_at"),
        sb.from("competition_entries").select("club_id,grp,out_at,played,won,drawn,lost,goals_for,goals_against,points").eq("competition_id", comp.id),
      ]);
      const mm = (m as unknown as MatchRow[]) ?? [], ee = (e as Entry[]) ?? [];
      const c = await loadClubs([...ee.map((x) => x.club_id), ...mm.flatMap((x) => [x.home_club_id, x.away_club_id])]);
      if (alive) { setMs(mm); setEn(ee); setClubs(c); }
    })();
    return () => { alive = false; };
  }, [comp.id]);

  const cs = compStyle(comp);
  const stages = comp.format?.stages ?? [];
  const champ = comp.status === "encerrada" ? (() => {
    const f = ms.filter((m) => m.stage === "f");
    const last = f[f.length - 1];
    if (!last) return null;
    const agg: Record<string, number> = {};
    for (const m of f) { agg[m.home_club_id] = (agg[m.home_club_id] ?? 0) + m.home_goals; agg[m.away_club_id] = (agg[m.away_club_id] ?? 0) + m.away_goals; }
    const [a, b] = [last.home_club_id, last.away_club_id];
    if (agg[a] !== agg[b]) return agg[a] > agg[b] ? a : b;
    return (last.pens_home ?? 0) > (last.pens_away ?? 0) ? a : b;
  })() : null;
  const alive = en.filter((e) => !e.out_at).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 border-l-4 bg-bg2 px-3 py-2" style={{ borderColor: cs.color }}>
        <p className="font-pixel text-lg leading-none" style={{ color: cs.color }}>{comp.name}</p>
        <span className="text-xs text-muted">{en.length} clubes • {comp.status === "encerrada" ? "encerrada" : `${alive} ainda vivos`}</span>
        {champ && clubs[champ] && <span className="ml-auto flex items-center gap-1.5 text-sm font-bold text-gold"><Crest club={clubs[champ]} size={22} /> Campeão: {clubs[champ].short_name}</span>}
      </div>

      {stages.map((st) => {
        const sm = ms.filter((m) => m.stage === st.k);
        const dates = st.d.filter(Boolean).map((d) => gameDateLabel(d)).join(" e ");
        if (st.k === "grupos") {
          const groups = [...new Set(en.map((e) => e.grp).filter(Boolean))].sort() as string[];
          return (
            <section key={st.k}>
              <StageHead name={st.n} sub={`${sm.filter((m) => m.status === "encerrada").length}/${sm.length} jogos • 2 primeiros de cada grupo passam`} />
              <div className="grid gap-2 sm:grid-cols-2">
                {groups.map((g) => {
                  const rows = en.filter((e) => e.grp === g).sort((a, b) => b.points - a.points || (b.goals_for - b.goals_against) - (a.goals_for - a.goals_against) || b.goals_for - a.goals_for);
                  return (
                    <div key={g} className="border-2 border-line bg-bg2">
                      <p className="border-b-2 border-line px-2 py-1 font-pixel text-sm">Grupo {g}</p>
                      <table className="w-full text-xs">
                        <tbody>
                          {rows.map((r, i) => (
                            <tr key={r.club_id} className={`border-b border-line/40 last:border-0 ${r.club_id === myClub ? "bg-gold/10" : ""}`}>
                              <td className="w-6 px-2 py-1"><span className={`inline-grid h-5 w-5 place-items-center font-jersey text-base ${i < 2 ? "bg-grass text-ink" : "text-muted"}`}>{i + 1}</span></td>
                              <td className="py-1"><ClubName c={clubs[r.club_id]} /></td>
                              <td className="w-8 text-center font-bold">{r.points}</td>
                              <td className="w-8 text-center text-muted">{r.played}j</td>
                              <td className="w-10 pr-2 text-right text-muted">{r.goals_for - r.goals_against > 0 ? "+" : ""}{r.goals_for - r.goals_against}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        }
        const ties = [...new Set(sm.map((m) => m.tie ?? 0))].sort((a, b) => a - b);
        return (
          <section key={st.k}>
            <StageHead name={st.n} sub={sm.length ? (st.legs === 2 ? "ida e volta" : "jogo único") : `a definir • ${dates}`} />
            {sm.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-2">
                {ties.map((t) => <Tie key={t} legs={sm.filter((m) => m.tie === t).sort((a, b) => (a.leg ?? 1) - (b.leg ?? 1))} clubs={clubs} myClub={myClub} />)}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function StageHead({ name, sub }: { name: string; sub: string }) {
  return <p className="mb-1.5 flex items-baseline gap-2"><span className="label">{name}</span><span className="text-[11px] text-muted">{sub}</span></p>;
}

function ClubName({ c, bold }: { c?: ClubLite; bold?: boolean }) {
  if (!c) return <span className="text-muted">…</span>;
  return (
    <Link href={`/jogo/clubes/${c.id}`} className={`flex min-w-0 items-center gap-1.5 hover:underline ${bold ? "font-bold" : ""}`}>
      <Crest club={c} size={18} /><span className="truncate">{c.short_name}</span>
    </Link>
  );
}

/** um confronto: os dois clubes, o placar de cada jogo, o somado e quem passou */
function Tie({ legs, clubs, myClub }: { legs: MatchRow[]; clubs: Record<string, ClubLite>; myClub?: string | null }) {
  const a = legs[0].home_club_id, b = legs[0].away_club_id;
  const goals = (m: MatchRow, c: string) => (m.home_club_id === c ? m.home_goals : m.away_goals);
  const done = legs.every((m) => m.status === "encerrada");
  const ag = legs.reduce((s, m) => s + (m.status === "encerrada" ? goals(m, a) : 0), 0);
  const bg = legs.reduce((s, m) => s + (m.status === "encerrada" ? goals(m, b) : 0), 0);
  const last = legs[legs.length - 1];
  const pens = last.pens_home != null ? { [last.home_club_id]: last.pens_home, [last.away_club_id]: last.pens_away ?? 0 } : null;
  const win = done ? (ag !== bg ? (ag > bg ? a : b) : pens ? (pens[a] > pens[b] ? a : b) : null) : null;
  const mine = myClub === a || myClub === b;
  const row = (c: string, total: number) => (
    <div className={`flex items-center gap-2 px-2 py-1 ${win && win !== c ? "opacity-50" : ""}`}>
      <span className="min-w-0 flex-1"><ClubName c={clubs[c]} bold={win === c} /></span>
      {legs.map((m) => (
        <Link key={m.id} href={`/jogo/partidas/${m.id}`} className="w-7 text-center font-jersey text-lg leading-none hover:text-gold"
          title={`${m.leg === 1 ? "Ida" : m.leg === 2 ? "Volta" : "Jogo"} • ${m.scheduled_at ? gameDateLabel(new Date(m.scheduled_at).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })) : ""}`}>
          {m.status === "encerrada" ? goals(m, c) : m.status === "ao_vivo" ? <span className="blink text-red">{goals(m, c)}</span> : "-"}
        </Link>
      ))}
      {legs.length > 1 && <span className="w-7 border-l border-line text-center font-jersey text-lg font-bold leading-none">{done ? total : ""}</span>}
      {pens && <span className="w-8 text-center text-[11px] font-bold text-gold">({pens[c]})</span>}
    </div>
  );
  return (
    <div className={`border-2 bg-bg2 text-sm ${mine ? "border-gold/70" : "border-line"}`}>
      {row(a, ag)}
      <div className="border-t border-line/50" />
      {row(b, bg)}
    </div>
  );
}
