"use client";
// Jogo fora de casa: o avião pousa no estado do rival e o time desce com as malas do clube. Aparece uma vez por jogo, dá para pular.
import { useEffect, useMemo, useState } from "react";
import { FastForward, Plane, RotateCcw } from "lucide-react";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { aeroportoDe, drawViagem, precisaVoar, viagemDura, type Aeroporto } from "@/lib/pixel/viagem";
import type { Person, TimeOfDay } from "@/lib/pixel/gfx";
import { clubCrestSrc } from "@/lib/supabase/client";
import { kickoffLabel, type ClubLite } from "@/lib/game/match";
import type { KitDesign } from "@/lib/game/pixel";
import type { Player } from "@/lib/game/types";

export function ViagemCutscene({ aero, tod, colors, tag, crest, time, eu, rival, quando, onClose }: {
  aero: Aeroporto; tod: TimeOfDay; colors: { p: string; s: string }; tag: string; crest?: string | null; time: Person[]; eu?: number; rival: string; quando?: string; onClose: () => void;
}) {
  const [run, setRun] = useState(0);
  const [fim, setFim] = useState(-1);
  const draw = useMemo(() => drawViagem({ aero, tod, colors, tag, crest, time, eu }), [aero, tod, colors, tag, crest, time, eu]);
  useEffect(() => { const t = setTimeout(() => setFim(run), viagemDura(time.length) * 1000); return () => clearTimeout(t); }, [run, time.length]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [onClose]);
  const acabou = fim === run;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/85 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Viagem para ${aero.cidade}`}>
      <div className="w-full max-w-5xl" style={{ maxWidth: "min(64rem, calc((100dvh - 8rem) * 16 / 9))" }}>
        <div className="overflow-hidden rounded-2xl border-2 border-gold/60">
          <div className="aspect-[16/9]"><PixelCanvas key={`${run}-${aero.lugar}-${tod}`} w={320} h={180} draw={draw} fps={30} label={`Avião do clube pousando em ${aero.cidade} e jogadores descendo com as malas`} /></div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-bold text-white"><Plane size={16} className="text-gold" /> Jogo fora de casa contra {rival}{quando ? ` • ${quando}` : ""}</p>
          <div className="flex gap-2">
            <button onClick={() => setRun((r) => r + 1)} className="btn btn-ghost"><RotateCcw size={16} /> Ver de novo</button>
            <button onClick={onClose} autoFocus className="btn btn-gold"><FastForward size={16} /> {acabou ? "Ir para o jogo" : "Pular"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** decide se tem viagem nesse jogo e lembra, neste aparelho, que você já viu */
export function ViagemDoJogo({ matchId, me, home, away, when, kit, squad }: {
  matchId: string; me: Player; home: ClubLite; away: ClubLite; when: string | null; kit: KitDesign | null; squad: Player[];
}) {
  const chave = `viagem_${matchId}`;
  const [visto, setVisto] = useState(() => { try { return !!localStorage.getItem(chave); } catch { return false; } });
  // a cena é montada uma vez: a sala atualiza sozinha e não pode reiniciar o voo
  const [cena] = useState(() => {
    const outros = squad.filter((p) => p.id !== me.id).slice(0, 7);
    const lista = [...outros.slice(0, 2), me, ...outros.slice(2)];
    const h = when ? Number(new Date(when).toLocaleString("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/Sao_Paulo" })) : 16;
    const tod: TimeOfDay = h >= 18 ? "noite" : h >= 15 ? "tarde" : "dia";
    return { aero: aeroportoDe(home), tod, colors: { p: away.colors?.primary ?? "#c8102e", s: away.colors?.secondary ?? "#ffffff" }, crest: clubCrestSrc(away), eu: lista.indexOf(me),
      time: lista.map((p): Person => ({ app: p.appearance, kit, outfit: "agasalho" })) };
  });
  if (visto || !precisaVoar(away, home)) return null;
  return <ViagemCutscene {...cena} tag={away.short_name} rival={home.short_name} quando={kickoffLabel(when)}
    onClose={() => { try { localStorage.setItem(chave, "1"); } catch { /* sem armazenamento: só fecha */ } setVisto(true); }} />;
}
