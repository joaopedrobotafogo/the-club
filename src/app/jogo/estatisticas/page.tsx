"use client";
import { Crest, type CrestClub } from "@/components/club/Crest";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageTitle, Ovr, Empty } from "@/components/ui/bits";
import { PlayerFace } from "@/components/player/PlayerFace";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { supabase } from "@/lib/supabase/client";
import type { Player } from "@/lib/game/types";

type Row = Player & { clubs: (CrestClub & { id: string; short_name: string }) | null };
type SRow = { player_id: string; club_id: string; jogos: number; gols: number; assistencias: number; defesas: number; desarmes: number; nota: number; mvps: number;
  players: { nickname: string; photo_url: string | null; appearance: Player["appearance"]; position: string; user_id: string | null } | null;
  clubs: (CrestClub & { id: string; short_name: string }) | null };
const STAT_SEL = "player_id,club_id,jogos,gols,assistencias,defesas,desarmes,nota,mvps,players(nickname,photo_url,appearance,position,user_id),clubs(id,short_name,tag,colors,crest_path,crest_url,crest_version,crest_design)";

const PLAYER_SEL = "*, clubs(id,short_name,tag,colors,crest_path,crest_url,crest_version,crest_design)";
const daDivisao = (sel: string) => sel.replace("clubs(", "clubs!inner(division_id,");   // só quem está em clube da divisão

const List = ({ rows }: { rows: Row[] }) => (
  <ol className="space-y-1.5">
    {rows.map((p, i) => (
      <li key={p.id} className="flex items-center gap-3 rounded-md bg-bg2 px-3 py-1.5">
        <span className="w-5 font-jersey text-xl text-muted">{i + 1}</span>
        <PlayerFace photo={p.photo_url} appearance={p.appearance} size={30} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{p.nickname} <span className="text-xs text-muted">{p.position}</span></p>
          {p.clubs && <Link href={`/jogo/clubes/${p.clubs.id}`} className="inline-flex items-center gap-1 text-xs text-muted hover:underline"><Crest club={p.clubs} size={14} />{p.clubs.short_name}</Link>}
        </div>
        <Ovr value={p.overall} size="sm" />
      </li>
    ))}
  </ol>
);
const Rank = ({ title, rows, col, fmt }: { title: string; rows?: SRow[]; col: keyof SRow; fmt?: (v: number) => string }) => (
  <section className="panel p-5">
    <h2 className="font-pixel mb-3 text-xl">{title}</h2>
    {!rows?.length ? <Empty>Ninguém ainda.</Empty> : (
      <ol className="space-y-1.5">
        {rows.map((r, i) => (
          <li key={r.player_id + r.club_id} className={`flex items-center gap-3 rounded-md bg-bg2 px-3 py-1.5 ${r.players?.user_id ? "ring-1 ring-grass/60" : ""}`}>
            <span className="w-5 font-jersey text-xl text-muted">{i + 1}</span>
            <PlayerFace photo={r.players?.photo_url} appearance={r.players?.appearance} size={28} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{r.players?.nickname}</p>
              {r.clubs && <Link href={`/jogo/clubes/${r.clubs.id}`} className="inline-flex items-center gap-1 text-xs text-muted hover:underline"><Crest club={r.clubs} size={14} />{r.clubs.short_name} • {r.jogos} jogos</Link>}
            </div>
            <span className="font-jersey text-3xl text-gold">{fmt ? fmt(Number(r[col])) : String(r[col])}</span>
          </li>
        ))}
      </ol>
    )}
  </section>
);

export default function Estatisticas() {
  const { season, world, division } = useGame();
  const live = useLive("jogadores", "jogos");
  const [best, setBest] = useState<Row[]>([]);
  const [humans, setHumans] = useState<Row[]>([]);
  const [top, setTop] = useState<Record<string, SRow[]>>({});
  const div = division?.id ?? null, seasonId = season?.id, worldId = world?.id;
  useEffect(() => {
    if (!worldId) return;
    const sb = supabase();
    let vivo = true;
    // rankings só da divisão que você disputa (sem clube numa divisão: mostra todas)
    let b = sb.from("players").select(div ? daDivisao(PLAYER_SEL) : PLAYER_SEL).eq("world_id", worldId).eq("career", "jogador");
    if (div) b = b.eq("clubs.division_id", div);
    b.order("overall", { ascending: false }).limit(15).then(({ data }) => { if (vivo) setBest((data as unknown as Row[]) ?? []); });
    sb.from("players").select(PLAYER_SEL).eq("world_id", worldId).eq("career", "jogador").not("user_id", "is", null).order("overall", { ascending: false }).limit(30).then(({ data }) => { if (vivo) setHumans((data as unknown as Row[]) ?? []); });
    if (seasonId) {
      const q = (col: string, min = 0) => {
        let s = sb.from("player_season_stats").select(div ? daDivisao(STAT_SEL) : STAT_SEL).eq("season_id", seasonId).gte("jogos", min).gt(col, 0);
        if (div) s = s.eq("clubs.division_id", div);
        return s.order(col, { ascending: false }).limit(10);
      };
      Promise.all([q("gols"), q("assistencias"), q("defesas"), q("nota", 3), q("mvps")]).then(([g, a, d, n, v]) => {
        if (vivo) setTop({ gols: (g.data as unknown as SRow[]) ?? [], assistencias: (a.data as unknown as SRow[]) ?? [], defesas: (d.data as unknown as SRow[]) ?? [], nota: (n.data as unknown as SRow[]) ?? [], mvps: (v.data as unknown as SRow[]) ?? [] });
      });
    }
    return () => { vivo = false; };
  }, [seasonId, worldId, div, live]);

  return (
    <div className="space-y-5">
      <PageTitle title="Estatísticas" sub={`${division ? `${division.name} • ` : ""}Temporada ${season?.year ?? ""}`} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Rank title="Artilharia" rows={top.gols} col="gols" />
        <Rank title="Assistências" rows={top.assistencias} col="assistencias" />
        <Rank title="Craque do jogo" rows={top.mvps} col="mvps" />
        <Rank title="Melhor nota (3+ jogos)" rows={top.nota} col="nota" fmt={(v) => v.toFixed(1)} />
        <Rank title="Defesas" rows={top.defesas} col="defesas" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-5"><h2 className="font-pixel mb-3 text-xl">Jogadores da turma</h2><List rows={humans} /></section>
        <section className="panel p-5"><h2 className="font-pixel mb-3 text-xl">{division ? `Melhores da ${division.name}` : "Melhores do universo"}</h2><List rows={best} /></section>
      </div>
    </div>
  );
}
