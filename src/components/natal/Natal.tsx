"use client";
// Clima de Natal em todas as telas: neve caindo no fundo, pisca-pisca no topo e as cores da época (globals.css, html.natal).
import { useEffect, useRef } from "react";
import { useNatal } from "@/lib/natal";
import { useLeve } from "@/lib/leve";

const CORES = ["#ff4d5e", "#ffd23f", "#47e584", "#4cc9ff", "#ff8ad1"];

export function Natal() {
  const on = useNatal(), leve = useLeve();   // gráfico leve: ficam as cores, saem a neve e as luzes piscando
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("natal", on);
    document.documentElement.classList.toggle("leve", leve);
    const cv = ref.current, c = cv?.getContext("2d");
    if (!on || leve || !cv || !c) return;
    const P = 3;   // tamanho do pixel
    const tam = () => { cv.width = Math.ceil(innerWidth / P); cv.height = Math.ceil(innerHeight / P); };
    tam(); addEventListener("resize", tam);
    const fl = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random(), v: 8 + Math.random() * 16, f: Math.random() * 6, s: Math.random() < 0.25 ? 2 : 1 }));
    const pinta = (t: number) => {
      c.clearRect(0, 0, cv.width, cv.height);
      for (const p of fl) { c.fillStyle = p.s === 2 ? "#ffffff" : "#c4dcf2"; c.fillRect(((p.x * cv.width + Math.sin(t + p.f) * 5) % cv.width) | 0, ((p.y * cv.height + t * p.v) % cv.height) | 0, p.s, p.s); }
    };
    let raf = 0, ult = 0;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) pinta(0);
    else { const loop = (n: number) => { raf = requestAnimationFrame(loop); if (document.hidden || n - ult < 50) return; ult = n; pinta(n / 1000); }; raf = requestAnimationFrame(loop); }
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", tam); };
  }, [on, leve]);
  if (!on || leve) return null;
  return (
    <div aria-hidden="true">
      <canvas ref={ref} className="natal-neve" />
      <div className="natal-luzes">{Array.from({ length: 70 }, (_, i) => <i key={i} style={{ background: CORES[i % 5], color: CORES[i % 5], animationDelay: `${(i % 4) * 0.35}s`, marginTop: [2, 5, 7, 5][i % 4] }} />)}</div>
    </div>
  );
}
