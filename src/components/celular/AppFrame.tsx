"use client";
// Moldura dos apps do celular da cidade: barra de status + topo do app + conteúdo que rola.
import { useEffect, useState } from "react";
import { Signal } from "lucide-react";

export function avisarCidade() {
  window.top?.postMessage({ type: "theclub:atualizar" }, location.origin);
}

export function AppFrame({ title, color, children }: { title: React.ReactNode; color: string; children: React.ReactNode }) {
  const [clock, setClock] = useState("");
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
    tick(); const i = setInterval(tick, 15000); return () => clearInterval(i);
  }, []);
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-8 shrink-0 items-center justify-between px-4 text-[12px] font-bold" style={{ background: color }}>
        <span className="tabular-nums">{clock || "--:--"}</span>
        <span className="flex items-center gap-1"><Signal size={12} strokeWidth={2.6} /> 5G</span>
      </div>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b-4 border-ink px-4" style={{ background: color }}>{title}</div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-bg [scrollbar-width:none]">{children}</div>
    </div>
  );
}
