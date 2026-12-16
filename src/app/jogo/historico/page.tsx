"use client";
import { useEffect, useState } from "react";
import { PageTitle, Empty } from "@/components/ui/bits";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { supabase } from "@/lib/supabase/client";

type H = { id: number; kind: string; summary: string; created_at: string; club_id: string | null };
export default function Historico() {
  const { club, world } = useGame();
  const live = useLive("noticias");
  const [scope, setScope] = useState<"mundo" | "clube">("mundo");
  const [list, setList] = useState<H[]>([]);
  useEffect(() => {
    let q = supabase().from("history_log").select("*").eq("world_id", world?.id ?? "").order("created_at", { ascending: false }).limit(100);
    if (scope === "clube" && club) q = q.eq("club_id", club.id);
    q.then(({ data }: { data: H[] | null }) => setList(data ?? []));
  }, [scope, club, world?.id, live]);
  return (
    <div>
      <PageTitle title="Histórico" sub="O livro do universo — nada aqui é apagado" right={
        club && <div className="flex gap-1">{(["mundo", "clube"] as const).map((s) => (
          <button key={s} onClick={() => setScope(s)} className={`rounded-md border-2 px-3 py-1.5 text-sm ${scope === s ? "border-ink bg-grass text-ink" : "border-line bg-panel text-muted"}`}>{s === "mundo" ? "Universo" : "Meu clube"}</button>
        ))}</div>
      } />
      {list.length === 0 ? <Empty>Nada registrado ainda.</Empty> : (
        <ol className="relative space-y-3 border-l-4 border-line pl-5">
          {list.map((h) => (
            <li key={h.id} className="relative">
              <span className="absolute -left-[30px] top-1.5 h-4 w-4 rounded-sm border-2 border-ink bg-gold" />
              <p className="text-sm">{h.summary}</p>
              <p className="text-[11px] text-muted">{new Date(h.created_at).toLocaleString("pt-BR")}</p>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-6 text-xs text-muted">Hall da fama, recordistas e campeões de cada temporada aparecem aqui ao fim da primeira temporada.</p>
    </div>
  );
}
