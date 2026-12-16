"use client";
import { useEffect, useRef, useState } from "react";

/** barrinha: o cursor vai e volta; toque quando estiver no verde. Retorna acertou ou não. */
export function TimingBar({ speed = 0.75, green = 26, onHit, label }: { speed?: number; green?: number; onHit: (ok: boolean) => void; label?: string }) {
  const cur = useRef<HTMLDivElement>(null);
  const pos = useRef(0);
  const dir = useRef(1);
  const [stopped, setStopped] = useState(false);
  const [center] = useState(() => 25 + Math.random() * 50);
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      pos.current += dir.current * dt * 90 * speed;
      if (pos.current > 100) { pos.current = 100; dir.current = -1; }
      if (pos.current < 0) { pos.current = 0; dir.current = 1; }
      if (cur.current) cur.current.style.left = `${pos.current}%`;
      if (!stopped) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [speed, stopped]);
  function hit() {
    if (stopped) return;
    setStopped(true);
    onHit(Math.abs(pos.current - center) <= green / 2);
  }
  return (
    <button type="button" onClick={hit} className="block w-full" aria-label={label ?? "Parar a barrinha"}>
      <div className="relative h-8 w-full overflow-hidden rounded-md border-2 border-ink bg-red/70">
        <div className="absolute inset-y-0 bg-gold/80" style={{ left: `${center - green}%`, width: `${green * 2}%` }} />
        <div className="absolute inset-y-0 bg-grass" style={{ left: `${center - green / 2}%`, width: `${green}%` }} />
        <div ref={cur} className="absolute inset-y-[-2px] w-1.5 -translate-x-1/2 bg-white shadow-[0_0_0_2px_#000]" />
      </div>
      <p className="mt-1 text-center text-xs text-muted">{label ?? "Toque quando o risco estiver no verde"}</p>
    </button>
  );
}
