"use client";
import { worldTick } from "@/lib/game/leveBanco";
import { useLive } from "@/components/layout/GameProvider";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Play, Radio } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { compStyle, kickoffLabel, loadClubs, matchTag, MATCH_COLS, type ClubLite, type MatchRow } from "@/lib/game/match";
import { MatchLine } from "./MatchLine";

/** Card com o jogo ao vivo ou o próximo jogo do clube */
export function NextMatch({ clubId, seasonId }: { clubId: string; seasonId: string }) {
  const pulse = useLive("jogos");
  const [m, setM] = useState<MatchRow | null | undefined>(undefined);
  const [clubs, setClubs] = useState<Record<string, ClubLite>>({});
  useEffect(() => {
    let alive = true;
    (async () => {
      const sb = supabase();
      await worldTick();
      const { data } = await sb.from("matches").select(MATCH_COLS).eq("season_id", seasonId).in("status", ["ao_vivo", "agendada"])
        .or(`home_club_id.eq.${clubId},away_club_id.eq.${clubId}`).order("status", { ascending: true }).order("scheduled_at").limit(1);
      const row = ((data as unknown as MatchRow[]) ?? [])[0] ?? null;
      if (!alive) return;
      setM(row);
      if (row) setClubs(await loadClubs([row.home_club_id, row.away_club_id]));
    })();
    return () => { alive = false; };
  }, [clubId, seasonId, pulse]);
  if (m === undefined) return <div className="h-20 animate-pulse rounded-md bg-bg2" />;
  if (!m) return <div className="rounded-md border-2 border-dashed border-line p-4 text-sm text-muted">Sem jogos marcados para o seu clube.</div>;
  const live = m.status === "ao_vivo";
  return (
    <Link href={`/jogo/partidas/${m.id}`} className={`block rounded-md border-2 p-4 transition hover:-translate-y-0.5 ${live ? "border-red bg-red/10" : "border-line bg-bg2"}`}>
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span className="flex min-w-0 items-center gap-1.5"><span className="h-2.5 w-2.5 shrink-0" style={{ background: compStyle(m.competitions).color }} /><span className="truncate">{matchTag(m)}</span></span>
        {live ? <span className="chip blink bg-red text-ink"><Radio size={11} /> AO VIVO {m.minute}&apos;</span> : <span>{kickoffLabel(m.scheduled_at)}</span>}
      </div>
      <MatchLine m={m} clubs={clubs} big clubId={clubId} />
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-semibold text-grass"><Play size={14} /> {live ? "Entrar no jogo" : "Ver partida"}</p>
    </Link>
  );
}
