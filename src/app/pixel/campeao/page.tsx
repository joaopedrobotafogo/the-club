"use client";
// Prévia da cena de campeão (sem login): /pixel/campeao?t=serie_a
import { useMemo, useState } from "react";
import { TrophyCutscene } from "@/components/game/TrophyCutscene";
import type { TrophyKind } from "@/lib/pixel/vida";
import type { KitDesign } from "@/lib/game/pixel";

const KINDS: [TrophyKind, string][] = [["serie_d", "Série D"], ["serie_c", "Série C"], ["serie_b", "Série B"], ["serie_a", "Série A"], ["copa_brasil", "Copa do Brasil"], ["libertadores", "Libertadores"], ["sulamericana", "Sul-Americana"], ["supercopa", "Supercopa"]];
const KIT = { primary: "#c8102e", secondary: "#ffffff", pattern: "liso" } as unknown as KitDesign;

export default function PreviaCampeao() {
  const [k, setK] = useState(0);
  const [open, setOpen] = useState(true);
  const mates = useMemo(() => [
    { app: { skin: 3, hair: "afro" as const, hairColor: 0 }, kit: KIT }, { app: { skin: 1, hair: "curto" as const, hairColor: 2 }, kit: KIT },
    { app: { skin: 4, hair: "moicano" as const, hairColor: 0 }, kit: KIT }, { app: { skin: 0, hair: "topete" as const, hairColor: 3 }, kit: KIT },
  ], []);
  return (
    <div className="min-h-dvh bg-bg p-6">
      <h1 className="title-caps text-2xl">Prévia: cena de campeão</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        {KINDS.map(([id, n], i) => <button key={id} onClick={() => { setK(i); setOpen(true); }} className={`btn ${i === k ? "btn-gold" : "btn-ghost"} !min-h-9`}>{n}</button>)}
      </div>
      {open && <TrophyCutscene key={k} title={`${KINDS[k][1]} 2027`} kind={KINDS[k][0]} colors={{ p: "#c8102e", s: "#ffffff" }} tag="AMIGOS FC"
        me={{ app: { skin: 2, hair: "afro", hairColor: 0 }, kit: KIT }} mates={mates} onClose={() => setOpen(false)} />}
    </div>
  );
}
