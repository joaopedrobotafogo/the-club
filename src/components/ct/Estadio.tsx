"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import type { StadiumStyle } from "@/lib/game/types";

const ESTILOS: { id: StadiumStyle; nome: string; txt: string }[] = [
  { id: "padrao", nome: "Padrão", txt: "Torcida perto do campo e placas nos quatro lados." },
  { id: "olimpico", nome: "Olímpico", txt: "Pista de corrida em volta do campo, mureta e cantos redondos." },
  { id: "argentino", nome: "Argentino", txt: "Alambrado, faixas da torcida e papel picado no gramado." },
];

/** Diretoria: presidente e diretor escolhem o estádio que aparece na partida quando o clube joga em casa. */
export function Estadio({ atual, nome, canEdit, onEscolhe }: {
  atual: StadiumStyle; nome: string | null; canEdit: boolean; onEscolhe: (id: StadiumStyle, nome: string) => Promise<void>;
}) {
  const [indo, setIndo] = useState<StadiumStyle | null>(null);
  async function escolhe(e: (typeof ESTILOS)[number]) {
    setIndo(e.id);
    try { await onEscolhe(e.id, e.nome); } finally { setIndo(null); }
  }
  return (
    <div>
      <p className="mb-4 text-sm text-muted">{nome ? <><b className="text-chalk">{nome}</b>: </> : null}este é o estádio dos seus jogos em casa. Fora, vale o do adversário.
        {canEdit ? "" : " Só presidente e diretor podem trocar."}</p>
      <ul className="grid gap-4 sm:grid-cols-3">
        {ESTILOS.map((e) => {
          const on = e.id === atual;
          return (
            <li key={e.id} className={`flex flex-col overflow-hidden rounded-md border-2 bg-bg2 ${on ? "border-gold" : "border-line"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/estadios/${e.id}.png`} alt={`Estádio ${e.nome}`} width={480} height={240} className="aspect-[2/1] w-full object-cover" style={{ imageRendering: "pixelated" }} />
              <div className="flex flex-1 flex-col gap-2 p-3">
                <p className="font-pixel text-lg">{e.nome}</p>
                <p className="flex-1 text-sm text-muted">{e.txt}</p>
                {on ? <p className="flex min-h-10 items-center gap-1.5 text-sm font-bold text-gold"><Check size={16} /> Estádio atual</p>
                  : canEdit ? <button className="btn btn-green text-sm" disabled={!!indo} onClick={() => escolhe(e)}>{indo === e.id ? "Salvando…" : "Escolher"}</button> : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
