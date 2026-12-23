"use client";
// Resumo do que aconteceu enquanto os dias passavam. Só aparece quando tem notícia nova.
import { useCallback, useEffect, useState } from "react";
import { Camera, Users, HeartPulse, Newspaper, X, Handshake, Banknote } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { supabase } from "@/lib/supabase/client";
import { gameDateLabel } from "@/lib/game/match";

type News = { id: number; day: string; kind: string; title: string; body: string | null; fx: { t: string; v: number }[] };
const KIND: Record<string, { icon: typeof Camera; color: string; label: string }> = {
  flagra: { icon: Camera, color: "var(--red)", label: "Flagra" },
  elenco: { icon: Users, color: "var(--blue)", label: "Vestiário" },
  lesao: { icon: HeartPulse, color: "var(--grass)", label: "Departamento médico" },
  mercado: { icon: Handshake, color: "var(--gold)", label: "Mercado" },
  salario: { icon: Banknote, color: "var(--grass)", label: "Salário" },
  patrocinio: { icon: Handshake, color: "var(--grass)", label: "Patrocínio" },
};

export function DayNews() {
  const { world } = useGame();
  const live = useLive("dia");
  const [news, setNews] = useState<News[]>([]);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("my_day_news");
    if (!error && Array.isArray(data)) setNews(data as News[]);
  }, [live]);
  useEffect(() => { void Promise.resolve().then(load); }, [load, world?.game_date]);

  async function close() {
    setNews([]);
    await supabase().rpc("ack_day_news");
  }
  if (!news.length) return null;

  const days = [...new Set(news.map((n) => n.day))];
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Resumo de notícias">
      <div className="clubgram-sheet w-full max-w-lg overflow-hidden rounded-2xl border border-line2 bg-panel shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line bg-gradient-to-r from-gold/15 to-transparent px-5 py-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gold text-ink"><Newspaper size={20} /></span>
          <div className="flex-1">
            <p className="label">Enquanto os dias passavam</p>
            <h2 className="title-caps text-xl">Resumo de notícias</h2>
          </div>
          <button onClick={close} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-white/10" aria-label="Fechar"><X size={18} /></button>
        </div>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto p-5">
          {days.map((d) => (
            <section key={d}>
              <p className="label mb-2">{gameDateLabel(d)}</p>
              <ul className="space-y-2">
                {news.filter((n) => n.day === d).map((n) => {
                  const k = KIND[n.kind] ?? { icon: Newspaper, color: "var(--gold)", label: "Notícia" };
                  const I = k.icon;
                  return (
                    <li key={n.id} className="flex gap-3 rounded-xl border border-line bg-bg2/60 p-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${k.color} 18%, transparent)`, color: k.color }}><I size={18} /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: k.color }}>{k.label}</p>
                        <p className="font-bold leading-snug">{n.title}</p>
                        {n.body && <p className="mt-0.5 text-sm text-muted">{n.body}</p>}
                        {n.fx.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {n.fx.map((f) => <span key={f.t} className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${f.v > 0 ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>{f.t} {f.v > 0 ? "+" : ""}{f.v}</span>)}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <div className="border-t border-line p-4"><button onClick={close} className="btn btn-gold w-full">Entendi</button></div>
      </div>
    </div>
  );
}
