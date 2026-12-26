"use client";
// Sala de troféus da casa: a prateleira com o que o jogador ganhou com os clubes e sozinho.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { trophyKind } from "@/components/game/TrophyCutscene";
import { errMsg, supabase } from "@/lib/supabase/client";
import { prateleira, type Coletivo, type Individual } from "@/lib/pixel/premio";

export type Sala = { coletivos: Coletivo[]; individuais: Individual[] };

export function Prateleira({ sala }: { sala: Sala }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(6);
  useEffect(() => {
    const el = caixa.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setCols(e.contentRect.width < 520 ? 3 : e.contentRect.width < 760 ? 4 : 6));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const p = useMemo(() => prateleira({ coletivos: sala.coletivos.map((t) => ({ ...t, kind: trophyKind(t.titulo) })), individuais: sala.individuais, cols }), [sala, cols]);
  return (
    <div ref={caixa} className="mx-auto w-full max-w-6xl">
      <div style={{ aspectRatio: `${p.w} / ${p.h}` }} aria-hidden><PixelCanvas key={`${p.w}x${p.h}`} w={p.w} h={p.h} draw={p.draw} fps={8} /></div>
      <ul className="sr-only">
        {sala.coletivos.map((t) => <li key={t.id}>{t.titulo}{t.clube ? `, com ${t.clube}` : ""}</li>)}
        {sala.individuais.map((t) => <li key={t.id}>Melhor jogador da {t.serie} {t.ano}</li>)}
      </ul>
    </div>
  );
}

export function SalaTrofeus({ onClose }: { onClose: () => void }) {
  const [sala, setSala] = useState<Sala | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void supabase().rpc("sala_de_trofeus").then(({ data, error }) => { if (!vivo) return; if (error) setErro(errMsg(error)); else setSala(data as Sala); });
    return () => { vivo = false; };
  }, []);
  return <SalaTela sala={sala} erro={erro} onClose={onClose} />;
}

export function SalaTela({ sala, erro, onClose }: { sala: Sala | null; erro?: string | null; onClose: () => void }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [onClose]);
  const n = sala ? sala.coletivos.length + sala.individuais.length : 0;
  return (
    <div className="absolute inset-0 z-20 flex flex-col bg-[#1d120b]" role="dialog" aria-modal="true" aria-label="Sala de troféus">
      <div className="flex items-center gap-3 border-b-2 border-[#a06a3c] bg-[#2c1a10] px-2 py-1.5">
        <button autoFocus onClick={onClose} className="btn btn-gold px-3 py-1.5 text-xs"><ArrowLeft size={14} /> Voltar pra casa</button>
        <p className="font-pixel truncate text-sm text-gold">Sala de troféus{sala ? ` • ${n}` : ""}</p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
        {erro ? <p className="p-6 text-center text-sm text-muted">Não deu para abrir a sala de troféus agora. {erro}</p>
          : sala ? <Prateleira sala={sala} /> : <p className="p-6 text-center text-sm text-muted">Acendendo as luzes…</p>}
      </div>
    </div>
  );
}
