"use client";
// Prévia da viagem para o jogo fora de casa (sem login): /pixel/viagem
import { useMemo, useState } from "react";
import { ViagemCutscene } from "@/components/match/ViagemCutscene";
import { aeroportoDe, ESTADOS } from "@/lib/pixel/viagem";
import type { KitDesign } from "@/lib/game/pixel";
import type { Person, TimeOfDay } from "@/lib/pixel/gfx";

const CORES = [["#c8102e", "#ffffff"], ["#111111", "#ffffff"], ["#006b3f", "#ffffff"], ["#1d4ed8", "#facc15"], ["#ffffff", "#111111"]] as const;
const HORAS: [TimeOfDay, string][] = [["dia", "Dia"], ["tarde", "Tarde"], ["noite", "Noite"]];
const CABELOS = ["degrade", "dreads", "afro", "trancas", "coque", "lado", "mullet", "reto"];
const PAISES = ["Argentina", "Uruguai", "Chile"];

export default function PreviaViagem() {
  const [uf, setUf] = useState("RJ");
  const [hora, setHora] = useState<TimeOfDay>("dia");
  const [cor, setCor] = useState(0);
  const [n, setN] = useState(1);
  const colors = useMemo(() => ({ p: CORES[cor][0], s: CORES[cor][1] }), [cor]);
  const time = useMemo<Person[]>(() => CABELOS.map((hair, i) => ({
    app: { skin: (i * 2 + 1) % 6, hair, hairColor: i % 5, beard: i % 3 === 2 ? "rala" : "nenhuma" }, kit: { primary: colors.p, secondary: colors.s, pattern: "liso" } as KitDesign, outfit: "agasalho",
  })), [colors]);
  const aero = useMemo(() => aeroportoDe(PAISES.includes(uf) ? { country: uf } : { state: uf, country: "Brasil" }), [uf]);
  const abre = () => setN((x) => Math.abs(x) + 1);
  return (
    <div className="min-h-dvh bg-bg p-6">
      <h1 className="title-caps text-2xl">Prévia: viagem para o jogo fora</h1>
      <p className="mt-1 text-sm text-muted">Escolha o estado do rival, a hora e as cores do clube.</p>
      <div className="mt-3 flex flex-wrap gap-1.5">{[...ESTADOS, ...PAISES].map((e) => <button key={e} onClick={() => { setUf(e); abre(); }} className={`btn ${e === uf ? "btn-gold" : "btn-ghost"} !min-h-9`}>{e}</button>)}</div>
      <div className="mt-3 flex flex-wrap gap-1.5">{HORAS.map(([id, l]) => <button key={id} onClick={() => { setHora(id); abre(); }} className={`btn ${id === hora ? "btn-gold" : "btn-ghost"} !min-h-9`}>{l}</button>)}
        {CORES.map(([a, b], i) => <button key={i} aria-label={`Cores ${i + 1}`} onClick={() => { setCor(i); abre(); }} className={`h-9 w-12 rounded border-2 ${i === cor ? "border-gold" : "border-line"}`} style={{ background: `linear-gradient(90deg, ${a} 50%, ${b} 50%)` }} />)}</div>
      <button onClick={abre} className="btn btn-green mt-4">Ver a viagem</button>
      {n > 0 && <ViagemCutscene key={n} aero={aero} tod={hora} colors={colors} tag="AMIGOS FC" time={time} eu={2} rival={aero.cidade} quando="hoje às 16:00" onClose={() => setN((x) => -Math.abs(x))} />}
    </div>
  );
}
