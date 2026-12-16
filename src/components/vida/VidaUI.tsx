"use client";
// Peças visuais da seção Vida (estatística, opção do dia, risco).
import type { LucideIcon } from "lucide-react";

export type Opt = { id: string; name: string; desc: string; icon: LucideIcon; risk: number; fx: { t: string; good: boolean }[] };

export function Risk({ n }: { n: number }) {
  if (!n) return <span className="text-[11px] font-semibold text-grass">sem risco</span>;
  return (
    <span className="flex items-center gap-0.5" title="Risco de a imprensa pegar">
      {[1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 w-3 rounded-full ${i <= n ? "bg-red" : "bg-white/15"}`} />)}
    </span>
  );
}

export function Stat({ icon: I, label, v, color, suffix = "" }: { icon: LucideIcon; label: string; v: number; color: string; suffix?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-bg2/60 px-3 py-2.5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg" style={{ background: `${color}22`, color }}><I size={20} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between"><p className="label">{label}</p><p className="text-lg font-extrabold" style={{ color }}>{v}{suffix}</p></div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${v}%`, background: color }} /></div>
      </div>
    </div>
  );
}

export function OptionTile({ o, active, onPick, onHover, wide, span }: { o: Opt; active: boolean; onPick: () => void; onHover: () => void; wide?: boolean; span?: boolean }) {
  const I = o.icon;
  if (wide) return (
    <button onMouseEnter={onHover} onFocus={onHover} onClick={onPick}
      className={`flex items-center gap-4 rounded-xl border p-4 text-left transition ${active ? "border-gold bg-gold/10 shadow-[0_0_0_1px_var(--gold)]" : "border-line bg-bg2/60 hover:border-line2 hover:bg-white/[.04]"}`}>
      <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-xl ${active ? "bg-gold text-ink" : "bg-white/5 text-gold"}`}><I size={26} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2"><p className="font-bold">{o.name}</p><Risk n={o.risk} /></div>
        <p className="text-xs text-muted">{o.desc}</p>
        <div className="mt-1.5 flex flex-wrap gap-1">{o.fx.map((f) => <span key={f.t} className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${f.good ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>{f.good ? "▲" : "▼"} {f.t}</span>)}</div>
      </div>
    </button>
  );
  return (
    <button onMouseEnter={onHover} onFocus={onHover} onClick={onPick}
      className={`group flex flex-col gap-2 rounded-xl border p-3 text-left transition ${span ? "col-span-2 sm:col-span-2" : ""} ${active ? "border-gold bg-gold/10 shadow-[0_0_0_1px_var(--gold)]" : "border-line bg-bg2/60 hover:border-line2 hover:bg-white/[.04]"}`}>
      <div className="flex items-center gap-2">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${active ? "bg-gold text-ink" : "bg-white/5 text-gold"}`}><I size={17} /></span>
        <p className="font-bold leading-tight">{o.name}</p>
      </div>
      <p className="text-xs leading-snug text-muted">{o.desc}</p>
      <div className="mt-auto flex flex-wrap items-center gap-1">
        {o.fx.map((f) => <span key={f.t} className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${f.good ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>{f.good ? "▲" : "▼"} {f.t}</span>)}
      </div>
      <Risk n={o.risk} />
    </button>
  );
}

