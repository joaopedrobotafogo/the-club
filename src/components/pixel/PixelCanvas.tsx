"use client";
import { useEffect, useRef } from "react";
import { RES, type DrawFn } from "@/lib/pixel/gfx";

/** Canvas de pixel art animado. A cena desenha em w x h (com meio pixel para detalhes) e amplia sem suavizar.
 *  Pausa quando sai da tela; com "reduzir movimento" desenha um quadro só. */
export function PixelCanvas({ w, h, draw, fps = 10, className = "", label, still = false }: {
  w: number; h: number; draw: DrawFn; fps?: number; className?: string; label?: string; still?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  useEffect(() => { drawRef.current = draw; }, [draw]);

  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const c = cv.getContext("2d"); if (!c) return;
    c.imageSmoothingEnabled = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, visible = true, last = 0, frame = 0;
    const start = performance.now();
    const paint = (now: number) => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w * RES, h * RES);
      c.setTransform(RES, 0, 0, RES, 0, 0);   // a cena desenha em w x h; cada pixel vira RES x RES (meio pixel = detalhe fino)
      c.imageSmoothingEnabled = false;
      try { drawRef.current(c, (now - start) / 1000, frame); } catch (e) { console.error(e); }
    };
    paint(start);
    if (reduce || still) {
      const id = setInterval(() => paint(performance.now()), 1000);   // ainda atualiza dados (placar, nomes)
      return () => clearInterval(id);
    }
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible || document.hidden) return;
      if (now - last < 1000 / fps) return;
      last = now; frame++;
      paint(now);
    };
    raf = requestAnimationFrame(loop);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    io.observe(cv);
    return () => { cancelAnimationFrame(raf); io.disconnect(); };
  }, [w, h, fps, still]);

  return (
    <canvas ref={ref} width={w * RES} height={h * RES} role={label ? "img" : undefined} aria-label={label}
      className={`block h-full w-full ${className}`} style={{ imageRendering: "pixelated" }} />
  );
}
