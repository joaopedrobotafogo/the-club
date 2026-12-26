"use client";
// Prévia (sem login) da premiação do campeonato e da sala de troféus: /pixel/premio (?sala=1 abre só a prateleira)
import { useEffect, useMemo, useState } from "react";
import { PremioCutscene, type Premio } from "@/components/game/PremioCutscene";
import { SalaTela, type Sala } from "@/components/mundo/SalaTrofeus";
import type { Letra } from "@/lib/pixel/premio";

const SALA: Sala = {
  coletivos: ["Série D 2027", "Copa do Brasil 2028", "Série C 2028", "Série A 2030", "Libertadores 2031"].map((titulo, i) => ({ id: `c${i}`, titulo, ano: Number(titulo.slice(-4)), clube: "Amigos FC" })),
  individuais: (["D", "C", "B", "A"] as Letra[]).map((letra, i) => ({ id: `i${i}`, letra, serie: `Série ${letra}`, ano: 2027 + i, clube: "Amigos FC" })),
};
const VAZIA: Sala = { coletivos: [], individuais: [] };

export default function PreviaPremio() {
  const [letra, setLetra] = useState<Letra>("D");
  const [ver, setVer] = useState<"gala" | "sala" | "vazia" | null>("gala");
  useEffect(() => { const q = new URLSearchParams(location.search).get("sala"); if (q) void Promise.resolve().then(() => setVer(q === "0" ? "vazia" : "sala")); }, []);
  const premio = useMemo<Premio>(() => ({
    comp: letra, letra, ano: 2027, indicados: [
      { id: "eu", nome: "Guilherme", clube: "Amigos FC", cor: "#c8102e", pessoa: { app: { skin: 1, hair: "curto", hairColor: 1 } }, jogos: 18, gols: 22, assistencias: 17, nota: 9.4, craque: 6, vencedor: true },
      { id: "b", nome: "Jogador 2", clube: "Vila Nova", cor: "#1d4ed8", pessoa: { app: { skin: 4, hair: "afro", hairColor: 0 } }, jogos: 18, gols: 15, assistencias: 11, nota: 8.4, craque: 2, vencedor: false },
      { id: "c", nome: "Jogador 3", clube: "Porto Real", cor: "#16a34a", pessoa: { app: { skin: 2, hair: "topete", hairColor: 3, beard: "rala" } }, jogos: 14, gols: 12, assistencias: 6, nota: 8.7, craque: 2, vencedor: false },
    ],
  }), [letra]);
  const fechar = () => { if (parent !== window) parent.postMessage({ type: "previa:fechar" }, location.origin); setVer(null); };
  return (
    <div className="relative min-h-dvh bg-bg p-6">
      <h1 className="title-caps text-2xl">Prévia: melhor do campeonato</h1>
      <div className="mt-3 flex flex-wrap gap-2">
        {(["D", "C", "B", "A"] as Letra[]).map((l) => <button key={l} onClick={() => { setLetra(l); setVer("gala"); }} className={`btn ${l === letra ? "btn-gold" : "btn-ghost"} !min-h-9`}>Série {l}</button>)}
        <button onClick={() => setVer("sala")} className="btn btn-ghost !min-h-9">Sala de troféus</button>
        <button onClick={() => setVer("vazia")} className="btn btn-ghost !min-h-9">Sala vazia</button>
      </div>
      {ver === "gala" && <PremioCutscene key={letra} premio={premio} onClose={fechar} />}
      {(ver === "sala" || ver === "vazia") && <div className="fixed inset-0"><SalaTela sala={ver === "sala" ? SALA : VAZIA} onClose={fechar} /></div>}
    </div>
  );
}
