"use client";
// Aviso "Vire o celular": a cidade e a partida só funcionam com a tela deitada.
import { useEffect, useState } from "react";
import { ArrowLeft, RotateCcwSquare } from "lucide-react";

/** celular ou tablet em pé */
function useEmPe() {
  const [emPe, setEmPe] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(orientation: portrait) and (pointer: coarse)");
    const on = () => setEmPe(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return emPe;
}

export function VireCelular({ texto, onSair, z = "z-30" }: { texto: string; onSair: () => void; z?: string }) {
  if (!useEmPe()) return null;
  return (
    <div className={`fixed inset-0 ${z} grid h-dvh place-items-center bg-[#0b1120] p-6 text-center`} role="alert">
      <div className="space-y-4">
        <RotateCcwSquare size={72} className="mx-auto text-gold" />
        <p className="title-caps text-2xl">Vire o celular</p>
        <p className="text-sm text-muted">{texto}<br />Se não virar, desligue o bloqueio de rotação do aparelho.</p>
        <button data-sair-tela onClick={onSair} className="btn btn-ghost"><ArrowLeft size={16} /> Sair</button>
      </div>
    </div>
  );
}
