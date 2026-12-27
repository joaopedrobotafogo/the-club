"use client";
// Relações (técnico, diretoria, elenco, torcida, imprensa) e o diário do que mexeu com elas.
import { useEffect, useState } from "react";
import { Briefcase, Megaphone, Newspaper, Users, Whistle } from "lucide-react";
import { useLive } from "@/components/layout/GameProvider";
import type { MundoStatus } from "@/components/mundo/Cidade";
import { supabase } from "@/lib/supabase/client";

const REL: { k: string; label: string; icon: typeof Users }[] = [
  { k: "tecnico", label: "Técnico", icon: Whistle }, { k: "diretoria", label: "Diretoria", icon: Briefcase }, { k: "elenco", label: "Elenco", icon: Users },
  { k: "torcida", label: "Torcida", icon: Megaphone }, { k: "imprensa", label: "Imprensa", icon: Newspaper },
];
const REL_NAME: Record<string, string> = Object.fromEntries(REL.map((r) => [r.k, r.label]));

export function Relacoes() {
  const live = useLive("jogadores", "dia");
  const [st, setSt] = useState<Pick<MundoStatus, "relations" | "log"> | null>(null);
  useEffect(() => {
    let vivo = true;
    void supabase().rpc("mundo_status").then(({ data }) => { if (vivo && data) setSt(data as MundoStatus); });
    return () => { vivo = false; };
  }, [live]);
  if (!st) return null;
  return (
    <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
      <div className="panel p-5">
        <h2 className="title-caps mb-3 text-lg">Relações</h2>
        <ul className="space-y-2.5">
          {REL.map(({ k, label, icon: I }) => {
            const v = st.relations[k] ?? 0;
            return (
              <li key={k} className="grid grid-cols-[28px_84px_1fr_44px] items-center gap-2">
                <span className="grid h-7 w-7 place-items-center bg-white/5 text-muted"><I size={15} /></span>
                <span className="text-sm font-semibold">{label}</span>
                <div className="relative h-2 bg-white/10">
                  <span className="absolute inset-y-[-3px] left-1/2 w-px bg-white/30" />
                  <span className="absolute inset-y-0" style={{ left: v >= 0 ? "50%" : `${50 + v / 2}%`, width: `${Math.abs(v) / 2}%`, background: v >= 0 ? "var(--grass)" : "var(--red)" }} />
                </div>
                <span className={`text-right text-sm font-extrabold ${v > 0 ? "text-grass" : v < 0 ? "text-red" : "text-muted"}`}>{v > 0 ? "+" : ""}{v}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="panel p-5">
        <h2 className="title-caps mb-3 text-lg">Diário</h2>
        {st.log.length === 0 ? <p className="text-sm text-muted">Nada por aqui ainda. O que você fizer na cidade aparece aqui.</p> : (
          <ol className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {st.log.map((l) => (
              <li key={l.id} className="flex items-start gap-3 bg-white/[.03] px-3 py-2">
                <span className={`mt-1.5 h-2 w-2 shrink-0 ${l.delta > 0 ? "bg-grass" : "bg-red"}`} />
                <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{l.reason}</p><p className="text-[11px] text-muted">{REL_NAME[l.kind] ?? l.kind}</p></div>
                <span className={`shrink-0 text-xs font-bold ${l.delta > 0 ? "text-grass" : "text-red"}`}>{l.delta > 0 ? "+" : ""}{l.delta}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
