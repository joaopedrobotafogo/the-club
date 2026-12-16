"use client";
// Amostra jogável do lance: 4 decisões e a barrinha, com a mesma conta de velocidade/verde do jogo.
import { useEffect, useRef, useState } from "react";
import { accuracy, barParams } from "@/lib/game/lances";

const OPCOES = [
  { nome: "Colocada no canto", x: 5.2, y: 1.1, diff: 2 },
  { nome: "Cruzada rasteira", x: -5, y: 0, diff: 1 },
  { nome: "Bomba no ângulo", x: 5.4, y: 4, diff: 3 },
  { nome: "Cavadinha", x: -2.4, y: 2.9, diff: 3 },
];
type Fase = "escolha" | "barra" | "voo" | "gol" | "defesa";

export function Cobranca({ chutar }: { chutar: (x: number, y: number, gol: boolean) => void }) {
  const [fase, setFase] = useState<Fase>("escolha"), [op, setOp] = useState(0);
  const marca = useRef<HTMLSpanElement>(null), pos = useRef(0), timer = useRef<ReturnType<typeof setTimeout>[]>([]);
  const { period, green } = barParams(72, OPCOES[op].diff);

  useEffect(() => {
    if (fase !== "barra") return;
    const t0 = performance.now(); let raf = 0;
    const anda = (now: number) => {
      const k = ((now - t0) / period) % 2; pos.current = k < 1 ? k : 2 - k;
      if (marca.current) marca.current.style.left = `${pos.current * 100}%`;
      raf = requestAnimationFrame(anda);
    };
    raf = requestAnimationFrame(anda);
    return () => cancelAnimationFrame(raf);
  }, [fase, period]);
  useEffect(() => () => timer.current.forEach(clearTimeout), []);

  const bater = () => {
    const gol = accuracy(pos.current, green) >= 1;
    setFase("voo"); chutar(OPCOES[op].x, OPCOES[op].y, gol);
    timer.current = [setTimeout(() => setFase(gol ? "gol" : "defesa"), 650), setTimeout(() => setFase("escolha"), 3000)];
  };

  return (
    <>
      <p className="lp-p">Na hora da jogada aparecem 4 decisões. Escolha uma e pare a barrinha no verde. Pode bater:</p>
      <div className="lp-lance">
        {fase === "escolha" && <div className="lp-decisoes">{OPCOES.map((o, i) => <button type="button" key={o.nome} className="lp-decisao" onClick={() => { setOp(i); setFase("barra"); }}>{o.nome}</button>)}</div>}
        {(fase === "barra" || fase === "voo") && (
          <div className="lp-bater">
            <div className="lp-barra" aria-hidden><span className="lp-verde" style={{ left: `${(0.5 - green) * 100}%`, width: `${green * 200}%` }} /><span ref={marca} className="lp-marca" /></div>
            <button type="button" autoFocus disabled={fase === "voo"} className="btn btn-green lp-cta" onPointerDown={(e) => { if (fase === "barra" && e.button === 0) bater(); }} onKeyDown={(e) => { if (fase === "barra" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); bater(); } }}>Chutar agora</button>
          </div>
        )}
        {(fase === "gol" || fase === "defesa") && <p role="status" className={`font-pixel lp-placar ${fase === "gol" ? "is-gol" : ""}`}>{fase === "gol" ? "GOOOL!" : "Defendeu!"}</p>}
      </div>
    </>
  );
}
