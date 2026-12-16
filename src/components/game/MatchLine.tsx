"use client";
import { Crest } from "@/components/club/Crest";
import type { ClubLite, MatchRow } from "@/lib/game/match";

/** etiqueta CASA / FORA do ponto de vista de um clube */
export function HomeAway({ m, clubId, className = "" }: { m: Pick<MatchRow, "home_club_id" | "away_club_id">; clubId?: string | null; className?: string }) {
  if (!clubId || (m.home_club_id !== clubId && m.away_club_id !== clubId)) return null;
  const home = m.home_club_id === clubId;
  return <span className={`shrink-0 rounded border border-ink px-1.5 py-px text-[10px] font-bold ${home ? "bg-grass text-ink" : "bg-blue text-white"} ${className}`}>{home ? "CASA" : "FORA"}</span>;
}

export function MatchLine({ m, clubs, big, clubId }: { m: MatchRow; clubs: Record<string, ClubLite>; big?: boolean; clubId?: string | null }) {
  const h = clubs[m.home_club_id], a = clubs[m.away_club_id];
  const played = m.status !== "agendada";
  const sz = big ? 34 : 24;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <HomeAway m={m} clubId={clubId} />
      <span className={`min-w-0 flex-1 truncate text-right ${big ? "font-pixel text-lg" : "text-sm font-medium"}`}>{h?.short_name ?? "…"}</span>
      {h && <Crest club={h} size={sz} />}
      <span className={`flex shrink-0 flex-col items-center rounded bg-ink/60 px-2 text-center font-jersey leading-tight ${big ? "text-3xl" : "text-xl"}`}>
        {played ? `${m.home_goals} x ${m.away_goals}` : "x"}
        {m.pens_home != null && <span className="font-sans text-[10px] font-bold text-gold">pên. {m.pens_home}x{m.pens_away}</span>}
      </span>
      {a && <Crest club={a} size={sz} />}
      <span className={`min-w-0 flex-1 truncate ${big ? "font-pixel text-lg" : "text-sm font-medium"}`}>{a?.short_name ?? "…"}</span>
    </div>
  );
}
