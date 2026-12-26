"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Footprints, Shield, Sparkles, Users, Target, Zap, Hand } from "lucide-react";
import { accuracy, barParams, resolveLance, type Option, lanceChance } from "@/lib/game/lances";
import { attrLabel, type Attrs } from "@/lib/game/attributes";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { drawLanceScene, type Scene } from "@/lib/pixel/match";
import type { Appearance, KitDesign } from "@/lib/game/pixel";

export type Rel = { who: string; d: number };
export type LanceResult = { option: Option; acc: number; success: boolean; score: number; text?: string; relations?: Rel[] };
export type LanceResolver = (option: Option, acc: number) => Promise<{ success: boolean; text: string; relations?: Rel[] }>;

const STYLE: Record<string, { label: string; cls: string }> = {
  ousada: { label: "Ousada", cls: "border-red/60 bg-red/15 text-red" },
  coletiva: { label: "Pro time", cls: "border-grass/60 bg-grass/15 text-grass" },
  segura: { label: "Segura", cls: "border-blue/60 bg-blue/15 text-blue" },
  fominha: { label: "Fominha", cls: "border-gold/60 bg-gold/15 text-gold" },
};
const FREEZE: Record<Scene["type"], number> = { chute: 0.75, penalti: 0.8, falta: 0.75, escanteio: 0.6, passe: 0.35, drible: 0.45 };
function iconFor(o: Option) {
  const a = o.attr as string;
  if (o.zone || a.startsWith("passe") || a === "visao") return o.zone ? Target : Users;
  if (a === "cabeceio") return Sparkles;
  if (["chute", "precisao"].includes(a)) return Crosshair;
  if (["reflexos", "elasticidade", "posicionamento"].includes(a)) return Hand;
  if (["marcacao", "desarme", "forca"].includes(a)) return Shield;
  if (["velocidade", "agilidade"].includes(a)) return Zap;
  return Footprints;
}
/** separa "Passe rasteiro → Fulano" / "Cruzar no 1º pau: Fulano" em ação + nome */
function split(o: Option) {
  if (o.to_name) {
    const l = o.label.replace(` → ${o.to_name}`, "").replace(`: ${o.to_name}`, "").replace(` com ${o.to_name}`, "");
    return { action: l, name: o.to_name };
  }
  return { action: o.label, name: null as string | null };
}

/** Um lance: escolhe 1 de 4 decisões → para a barrinha no verde → resultado */
export function Lance({ situation, options, attrs, appearance, kit, goalkeeper, onDone, label, resolver, deadline, autoContinueMs, scene, weight, total = 20000, condition, hot }: {
  situation: string; options: Option[]; attrs: Attrs; appearance: Appearance; kit?: KitDesign | null; goalkeeper?: boolean;
  onDone: (r: LanceResult) => void; label?: string;
  /** partidas: o resultado é sorteado no servidor */
  resolver?: LanceResolver;
  /** partidas: hora-limite (ms) para decidir */
  deadline?: number;
  /** fecha sozinho depois do resultado */
  autoContinueMs?: number;
  /** cena em pixel do lance (partida) */
  scene?: Scene | null;
  /** peso do lance: 1 normal, 2 importante, 3 decisivo */
  weight?: number;
  /** tempo total da decisão (ms), para o anel do relógio */
  total?: number;
  /** fôlego (0-100): cansado deixa a barra rápida e tremida */
  condition?: number;
  /** "em chamas": acertou as últimas decisões, faixa verde maior */
  hot?: boolean;
}) {
  const [phase, setPhase] = useState<"choose" | "bar" | "result">("choose");
  const [opt, setOpt] = useState<Option | null>(null);
  const [res, setRes] = useState<LanceResult | null>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const pos = useRef(0);
  const raf = useRef(0);
  const done = useRef(false);
  const [left, setLeft] = useState<number | null>(() => (deadline ? Math.max(0, deadline - Date.now()) : null));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const preview = useMemo(() => (scene ? drawLanceScene({ ...scene, freeze: FREEZE[scene.type] }) : null), [scene]);

  useEffect(() => {
    if (!deadline || phase === "result") return;
    const id = setInterval(() => setLeft(Math.max(0, deadline - Date.now())), 200);
    return () => clearInterval(id);
  }, [deadline, phase]);
  const tired = condition != null && condition < 50;
  const pressure = (weight ?? 1) >= 3;
  const vision = (attrs.visao ?? 0) >= 65;
  const params = useMemo(() => {
    if (!opt) return null;
    const b = barParams(attrs[opt.attr] ?? 40, opt.diff);
    let green = b.green + Math.max(0, Math.min(100, opt.chem ?? 0)) / 2500;   // entrosamento com o companheiro
    if (hot) green *= 1.25;
    const period = b.period * (tired ? 0.8 : 1) * (pressure ? 0.92 : 1);
    return { period, green: Math.min(0.26, green), shake: (tired ? 0.018 : 0) + (pressure ? 0.008 : 0) };
  }, [opt, attrs, hot, tired, pressure]);

  useEffect(() => {
    if (phase !== "bar" || !params) return;
    const start = performance.now();
    const offset = Math.random();
    const tick = (t: number) => {
      const x = ((t - start) / params.period + offset) % 2;
      pos.current = x <= 1 ? x : 2 - x; // vai e volta
      if (params.shake) pos.current = Math.max(0, Math.min(1, pos.current + Math.sin(t / 37) * params.shake + Math.sin(t / 11) * params.shake * 0.5));   // cansaço/pressão: treme
      if (cursor.current) cursor.current.style.left = `${pos.current * 100}%`;
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [phase, params]);

  const stop = useCallback(() => {
    if (phase !== "bar" || !opt || !params || done.current) return;
    done.current = true;
    cancelAnimationFrame(raf.current);
    const acc = accuracy(pos.current, params.green);
    if (resolver) {
      setBusy(true);
      resolver(opt, acc)
        .then((r) => { setRes({ option: opt, acc, success: r.success, score: Math.round(acc * 100), text: r.text, relations: r.relations }); setPhase("result"); })
        .catch((e) => { setErr(e instanceof Error ? e.message : String(e)); setPhase("result"); })
        .finally(() => setBusy(false));
      return;
    }
    const r = resolveLance(attrs, opt, acc);
    setRes({ option: opt, acc, success: r.success, score: r.score }); setPhase("result");
  }, [phase, opt, params, attrs, resolver]);

  useEffect(() => {
    if (phase !== "result" || !res || !autoContinueMs) return;
    const id = setTimeout(() => onDone(res), autoContinueMs);
    return () => clearTimeout(id);
  }, [phase, res, autoContinueMs, onDone]);

  const pick = useCallback((o: Option) => { setOpt(o); setPhase("bar"); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (phase === "choose") { const i = Number(e.key) - 1; if (i >= 0 && i < options.length) pick(options[i]); return; }
      if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); stop(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [stop, phase, options, pick]);

  const w = weight ?? 1;
  const secs = left !== null ? Math.ceil(left / 1000) : null;
  const ring = left !== null ? Math.max(0, Math.min(1, left / total)) : 0;
  const urgent = left !== null && left < 5000;

  return (
    <div className={`overflow-hidden rounded-2xl border-2 bg-panel shadow-[0_10px_0_#000,0_0_60px_-10px_#000] ${w >= 3 ? "border-red decisive-glow" : w === 2 ? "border-gold" : "border-ink"}`}>
      {/* cena */}
      <div className="relative aspect-[16/8] max-h-[34vh] w-full overflow-hidden border-b-4 border-ink bg-ink sm:max-h-[40vh]">
        {preview ? (
          <div className="absolute inset-x-0 top-1/2 aspect-[16/9] -translate-y-1/2"><PixelCanvas w={320} h={180} draw={preview} fps={20} label={situation} /></div>
        ) : (
          <div className="pitch absolute inset-0 flex items-end justify-center">
            <div className="absolute inset-x-6 top-4 h-px bg-white/40" />
            <div className="absolute left-1/2 top-4 h-10 w-24 -translate-x-1/2 border-2 border-t-0 border-white/50" />
            <div className={phase === "result" && res?.success ? "animate-bounce" : ""}><PixelPlayer estilo="novo" appearance={appearance} kit={kit} goalkeeper={goalkeeper} size={72} idle={phase !== "result"} /></div>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/85 to-transparent" />
        {/* topo: rótulo + peso + relógio */}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2.5 sm:p-3">
          <div className="flex flex-wrap gap-1.5">
            {label && <span className="chip bg-ink/80 text-chalk">{label}</span>}
            {w >= 3 && <span className="chip blink bg-red text-ink">LANCE DECISIVO • vale 3x</span>}
            {w === 2 && <span className="chip bg-gold text-ink">Lance importante • vale 2x</span>}
          </div>
          {secs !== null && phase !== "result" && (
            <div className="relative grid size-12 shrink-0 place-items-center sm:size-14" aria-label={`${secs} segundos para decidir`}>
              <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="#0b0d14cc" stroke="#ffffff22" strokeWidth="3" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke={urgent ? "#ef4444" : "#e3b458"} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${ring * 97.4} 97.4`} className="transition-[stroke-dasharray] duration-200" />
              </svg>
              <span className={`font-jersey relative text-2xl leading-none sm:text-3xl ${urgent ? "blink text-red" : "text-chalk"}`}>{secs}</span>
            </div>
          )}
        </div>
        <p className="font-pixel absolute inset-x-3 bottom-2.5 text-center text-xl leading-tight text-white drop-shadow-[0_2px_0_#000] sm:bottom-3 sm:text-3xl">{situation}</p>
      </div>

      <div className="p-3 sm:p-4">
        {phase === "choose" && (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
              {options.map((op, i) => {
                const Ico = iconFor(op);
                const v = attrs[op.attr] ?? 40;
                const { action, name } = split(op);
                const sty = op.style ? STYLE[op.style] : null;
                return (
                  <button key={op.id} onClick={() => pick(op)}
                    className="float-in group relative flex items-stretch gap-3 overflow-hidden rounded-xl border-2 border-ink bg-panel2 p-2.5 text-left shadow-[0_4px_0_#000] transition hover:-translate-y-0.5 hover:border-gold hover:bg-line active:translate-y-1 active:shadow-none sm:p-3"
                    style={{ animationDelay: `${i * 70}ms` }}>
                    <span className="grid w-11 shrink-0 place-items-center rounded-lg border-2 border-ink bg-ink text-gold group-hover:bg-gold group-hover:text-ink sm:w-12">
                      <Ico size={22} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-2">
                        <span className="font-pixel block text-base leading-tight sm:text-lg">{action}</span>
                        <kbd className="hidden rounded border border-line px-1.5 text-[10px] text-muted sm:inline">{i + 1}</kbd>
                      </span>
                      {name && <span className="mt-0.5 block truncate text-sm font-bold text-gold">{op.zone === "curto" ? "com " : op.zone ? "em " : "para "}{name}</span>}
                      <span className="mt-1.5 flex items-center gap-2 text-[11px] text-muted">
                        <span className="shrink-0">{attrLabel(op.attr)}</span>
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-bg2"><span className={`block h-full rounded-full ${v >= 70 ? "bg-grass" : v >= 50 ? "bg-gold" : "bg-red"}`} style={{ width: `${Math.min(100, v)}%` }} /></span>
                        <b className="w-6 text-right text-chalk">{v}</b>
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1">
                        <span className="rounded border border-line px-1.5 py-px text-[10px] font-bold text-muted" title="dificuldade">{["Fácil", "Média", "Difícil"][op.diff - 1]} {"●".repeat(op.diff)}{"○".repeat(3 - op.diff)}</span>
                        {sty && <span className={`rounded border px-1.5 py-px text-[10px] font-bold ${sty.cls}`}>{sty.label}</span>}
                        {op.hint && <span className="rounded border border-gold/60 bg-gold/15 px-1.5 py-px text-[10px] font-bold text-gold">{op.hint}</span>}
                        {(op.chem ?? 0) > 0 && <span className="rounded border border-grass/60 bg-grass/15 px-1.5 py-px text-[10px] font-bold text-grass" title="Entrosamento: faixa verde maior">Entrosamento {op.chem}</span>}
                        {op.instr && (op.ordered
                          ? <span className="rounded border border-blue/60 bg-blue/15 px-1.5 py-px text-[10px] font-bold text-blue" title="O técnico pediu esse tipo de jogada">Pedido do técnico</span>
                          : <span className="rounded border border-line px-1.5 py-px text-[10px] font-bold text-muted" title="Fugir da instrução: errar irrita o técnico, acertar dá fama de rebelde">Contra a instrução</span>)}
                        {vision && <span className="rounded border border-line bg-bg2 px-1.5 py-px text-[10px] font-bold text-chalk" title="Visão de jogo: chance estimada com uma boa barrinha">~{Math.round(lanceChance(v, op.diff, 0.75) * 100)}%</span>}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-center text-[11px] text-muted">Escolha a jogada. Cada escolha mexe no placar e nas suas relações com torcida, técnico e elenco.</p>
          </>
        )}

        {phase === "bar" && opt && params && !busy && (
          <div className="select-none" onPointerDown={stop}>
            <p className="mb-2 text-center"><span className="text-xs uppercase tracking-wider text-muted">Sua jogada</span><br /><b className="font-pixel text-xl">{opt.label}</b></p>
            <div className="timing-track !h-10">
              <div className="absolute inset-y-0 border-x-2 border-white/80 bg-grass/40" style={{ left: `${(0.5 - params.green) * 100}%`, width: `${params.green * 200}%` }} />
              <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white" />
              <div ref={cursor} className="timing-cursor" style={{ left: "0%" }} />
            </div>
            <button className="btn btn-gold mt-3 w-full text-2xl">AGORA!</button>
            <p className="mt-1.5 text-center text-[11px] text-muted">Pare no <b className="text-grass">verde</b> • toque, clique ou espaço</p>
          </div>
        )}

        {busy && <p className="py-6 text-center text-sm text-muted blink">Lance em andamento…</p>}
        {phase === "result" && err && (
          <div className="float-in py-2 text-center">
            <p className="font-pixel text-2xl text-red">{err}</p>
            <button className="btn btn-ghost mt-4" onClick={() => onDone({ option: opt!, acc: 0, success: false, score: 0 })}>Voltar ao jogo</button>
          </div>
        )}
        {phase === "result" && res && (
          <div className="champ-pop py-1 text-center">
            <p className={`font-pixel text-3xl sm:text-4xl ${res.success ? "text-grass" : "text-red"}`}>{res.text ?? (res.success ? res.option.win : res.option.lose)}</p>
            <div className="mx-auto mt-3 max-w-xs">
              <div className="flex justify-between text-[11px] text-muted"><span>Precisão</span><b className="text-chalk">{Math.round(res.acc * 100)}%</b></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-bg2"><div className={`h-full ${res.acc >= 0.7 ? "bg-grass" : res.acc >= 0.4 ? "bg-gold" : "bg-red"}`} style={{ width: `${Math.round(res.acc * 100)}%` }} /></div>
            </div>
            {!resolver && <p className="mt-2 text-sm text-muted">+{res.score} pontos</p>}
            {res.relations && res.relations.length > 0 && (
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {res.relations.map((r, i) => (
                  <span key={i} className={`champ-pop rounded-full border-2 border-ink px-2.5 py-0.5 text-xs font-bold ${r.d > 0 ? "bg-grass text-ink" : "bg-red text-ink"}`} style={{ animationDelay: `${300 + i * 150}ms` }}>
                    {r.who} {r.d > 0 ? `+${r.d}` : r.d}
                  </span>
                ))}
              </div>
            )}
            <button className="btn btn-green mt-3" onClick={() => onDone(res)}>Continuar</button>
          </div>
        )}
      </div>
    </div>
  );
}
