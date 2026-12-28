"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Map } from "lucide-react";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import type { DrawFn } from "@/lib/pixel/gfx";

/** Quadro 16:9 com a cena em pixel art (desenhada em código); os filhos usam posições em % da cena */
export function Scene({ src, draw, res = [320, 180], fps, alt, children, className = "", onWidth }: {
  src?: string; draw?: DrawFn; res?: [number, number]; fps?: number; alt: string; children?: React.ReactNode; className?: string; onWidth?: (w: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || !onWidth) return;
    const ro = new ResizeObserver(([e]) => onWidth(e.contentRect.width));
    ro.observe(el); return () => ro.disconnect();
  }, [onWidth]);
  return (
    <div ref={ref} className={`@container relative aspect-[16/9] w-full select-none overflow-hidden rounded-xl border-2 border-line bg-ink shadow-[0_6px_0_#000] ${className}`}>
      {draw ? (
        <div className="absolute inset-0"><PixelCanvas w={res[0]} h={res[1]} draw={draw} fps={fps} label={alt} /></div>
      ) : src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      ) : null}
      {children}
    </div>
  );
}

export function useWidth(initial = 900) {
  const [w, setW] = useState(initial);
  return [w, setW] as const;
}

/** Área clicável com contorno brilhante e etiqueta */
export function Hotspot({ box, label, icon, onClick, href, active, badge, pin = "top", tone = "gold", iconOnly = false }: {
  box: [number, number, number, number]; // left, top, width, height em %
  label: string; icon?: React.ReactNode; onClick?: () => void; href?: string; active?: boolean; badge?: string | number | null;
  pin?: "top" | "center" | "bottom"; tone?: "gold" | "grass" | "blue"; iconOnly?: boolean;
}) {
  const [l, t, w, h] = box;
  const ring = tone === "grass" ? "hover:border-grass hover:bg-grass/15" : tone === "blue" ? "hover:border-blue hover:bg-blue/15" : "hover:border-gold hover:bg-gold/15";
  const cls = `group absolute rounded-lg border-2 border-transparent transition focus-visible:outline-none focus-visible:border-gold ${ring} ${active ? "!border-gold bg-gold/15" : ""}`;
  const style = { left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%` };
  const tag = (
    <span className={`absolute left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-md border-2 border-ink bg-chalk px-[0.9cqw] py-[0.35cqw] font-pixel text-ink shadow-[0_3px_0_#000] transition group-hover:bg-gold ${active ? "bg-gold" : ""} ${pin === "top" ? "bottom-full mb-[0.6cqw] group-hover:mb-[1cqw]" : pin === "bottom" ? "top-full mt-[0.6cqw] group-hover:mt-[1cqw]" : "top-1/2 -translate-y-1/2"}`}
      style={{ fontSize: "clamp(9px, 1.35cqw, 16px)" }}>
      {icon}{iconOnly && icon ? null : label}
      {badge ? <span className="ml-0.5 rounded-full bg-red px-1.5 font-sans text-[0.8em] font-bold text-white">{badge}</span> : null}
    </span>
  );
  if (href) return <Link href={href} className={cls} style={style} aria-label={label}>{tag}</Link>;
  return <button type="button" onClick={onClick} className={cls} style={style} aria-label={label} aria-pressed={active}>{tag}</button>;
}

export function CtHeader({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <nav className="mb-1 flex items-center gap-1 text-xs text-muted">
          <Link href="/jogo/ct" className="inline-flex items-center gap-1 hover:text-chalk"><Map size={12} /> CT</Link>
          <ChevronRight size={12} /> <span className="text-chalk">{title}</span>
        </nav>
        <h1 className="font-pixel text-3xl sm:text-4xl">{title}</h1>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

/** posição em % da imagem → estilo absoluto centrado pelo pé */
export const at = (x: number, y: number, z = 0) => ({ left: `${x}%`, top: `${y}%`, zIndex: Math.round(y * 10) + z });
/** etiqueta logo abaixo do pé de quem está desenhado na cena (posição em %) */
export const embaixo = (x: number, y: number, z = 0) => ({ left: `${x}%`, top: `${y + 0.6}%`, transform: "translateX(-50%)", zIndex: Math.round(y * 10) + z });
