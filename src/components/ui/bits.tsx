"use client";
import { useEffect, useRef } from "react";
import { ovrColor } from "@/lib/game/attributes";

export function PageTitle({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="title-caps text-3xl leading-tight sm:text-4xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function Ovr({ value, size = "md" }: { value: number; size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "h-16 w-[4.4rem] text-4xl" : size === "sm" ? "h-8 w-9 text-lg" : "h-11 w-12 text-2xl";
  return (
    <span className={`hex grid shrink-0 place-items-center bg-[#0b1120]/70 p-[2px] ${cls}`}>
      <span className="hex font-jersey grid h-full w-full place-items-center leading-none text-[#2b1d00]"
        style={{ background: `linear-gradient(180deg, color-mix(in srgb, ${ovrColor(value)} 85%, white), color-mix(in srgb, ${ovrColor(value)} 80%, black))` }}>{value}</span>
    </span>
  );
}

export function Bar({ value, max = 100, color = "var(--grass)", label, right }: { value: number; max?: number; color?: string; label?: string; right?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div>
      {(label || right) && (
        <div className="mb-1 flex justify-between text-xs"><span className="text-muted">{label}</span><span className="font-semibold">{right ?? value}</span></div>
      )}
      <div className="attr-bar"><span style={{ width: `${pct}%`, backgroundColor: color }} /></div>
    </div>
  );
}

export function Soon({ title, phase, children }: { title: string; phase: string; children?: React.ReactNode }) {
  return (
    <div className="panel p-6 text-center">
      <span className="chip bg-gold text-ink">EM CONSTRUÇÃO • {phase}</span>
      <h2 className="font-pixel mt-3 text-2xl">{title}</h2>
      <div className="mx-auto mt-2 max-w-lg text-sm text-muted">{children}</div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-md border-2 border-dashed border-line p-6 text-center text-sm text-muted">{children}</div>;
}

export function Toast({ msg, onClose }: { msg: { t: "ok" | "erro"; m: string } | null; onClose: () => void }) {
  // some sozinho: erro fica um pouco mais, pra dar tempo de ler
  const fechar = useRef(onClose);
  useEffect(() => { fechar.current = onClose; });
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => fechar.current(), msg.t === "ok" ? 3000 : 4500);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg) return null;
  return (
    <div className="fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4 lg:bottom-8" onClick={onClose}>
      <div className={`float-in max-w-md rounded-md border-2 border-ink px-4 py-3 text-sm font-semibold shadow-[0_4px_0_#000] ${msg.t === "ok" ? "bg-grass text-ink" : "bg-red text-ink"}`}>{msg.m}</div>
    </div>
  );
}
