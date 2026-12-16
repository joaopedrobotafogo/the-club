"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { drawLanceScene, drawGolCutscene, drawIntervalo, sceneTiming, GOAL_CUT_SECONDS, type Scene, type GoalCut, type MSide, type HalftimeState } from "@/lib/pixel/match";
import { drawVestiario } from "@/lib/pixel/ct";
import type { Appearance } from "@/lib/game/pixel";

const TITLE: Record<Scene["type"], string> = { chute: "Finalização", penalti: "Pênalti", falta: "Falta", escanteio: "Escanteio", passe: "Passe", drible: "Drible" };
const RESULT: Record<Scene["result"], { t: string; cls: string }> = {
  gol: { t: "GOOOL!", cls: "text-gold" }, defesa: { t: "DEFENDEU!", cls: "text-blue" }, fora: { t: "PRA FORA!", cls: "text-red" },
  certo: { t: "DEU CERTO!", cls: "text-grass" }, errado: { t: "NÃO DEU!", cls: "text-red" },
};
function resultText(s: Scene) {
  if (s.type === "escanteio") return s.result === "certo" ? `Na cabeça de ${s.target?.name ?? "—"}!` : "A zaga afastou!";
  if (s.type === "passe") return s.result === "certo" ? `Achou ${s.target?.name ?? "o companheiro"}!` : `${s.def?.name ?? "A defesa"} interceptou!`;
  if (s.type === "drible") return s.result === "certo" ? `Passou por ${s.def?.name ?? "o marcador"}!` : `${s.def?.name ?? "O marcador"} tomou a bola!`;
  return RESULT[s.result].t;
}

/** cena de um lance: toca por cima do campo e todo mundo vê */
export function SceneView({ scene, onEnd }: { scene: Scene; onEnd?: () => void }) {
  const draw = useMemo(() => drawLanceScene(scene), [scene]);
  const { reveal, total } = sceneTiming(scene);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const a = setTimeout(() => setShown(true), reveal * 1000);
    const b = setTimeout(() => onEnd?.(), total * 1000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [reveal, total, onEnd]);
  const who = scene.type === "escanteio" ? `${scene.actor.name} cobra` : scene.type === "passe" ? `${scene.actor.name} → ${scene.target?.name ?? ""}` : scene.actor.name;
  const big = scene.result === "gol" ? "text-gold" : RESULT[scene.result].cls;
  return (
    <div className="absolute inset-0">
      <PixelCanvas w={320} h={180} draw={draw} fps={30} label={`${TITLE[scene.type]}: ${who}`} />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 sm:p-3">
        <div className="max-w-[75%] rounded-md border-2 border-ink bg-ink/80 px-2.5 py-1.5 text-chalk shadow-[0_3px_0_#000]">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gold">{scene.minute != null ? `${scene.minute}' • ` : ""}{TITLE[scene.type]}</p>
          <p className="font-pixel text-sm leading-tight sm:text-lg">{who}</p>
          {scene.label && (
            <p className="text-[11px] leading-tight text-chalk/80 sm:text-xs">
              {scene.decidedBy ? <><b className="text-gold">{scene.decidedBy}</b> escolheu: </> : "Escolha: "}<b>{scene.label}</b>
            </p>
          )}
        </div>
      </div>
      {shown && (
        <div className="champ-pop pointer-events-none absolute inset-x-0 bottom-[8%] text-center">
          <p className={`font-pixel text-[clamp(22px,5vw,46px)] leading-none drop-shadow-[0_3px_0_#000] ${big}`}>{resultText(scene)}</p>
        </div>
      )}
    </div>
  );
}

/** cena do gol importante (tela cheia) */
export function GoalCutscene({ goal, scorerName, kicker, minute, score, onClose }: { goal: GoalCut; scorerName: string; kicker: string; minute?: number; score?: string; onClose: () => void }) {
  const draw = useMemo(() => drawGolCutscene(goal), [goal]);
  const [run, setRun] = useState(0);
  useEffect(() => { const t = setTimeout(onClose, GOAL_CUT_SECONDS * 1000); return () => clearTimeout(t); }, [onClose, run]);
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/90 p-2 sm:p-4" role="dialog" aria-modal="true" aria-label={`Gol de ${scorerName}`} onClick={onClose}>
      <div className="w-full max-w-6xl">
        <div className="relative overflow-hidden rounded-xl border-2 border-gold/70 shadow-[0_0_90px_-10px_#e3b458aa]">
          <div className="aspect-[16/9]"><PixelCanvas key={run} w={320} h={180} draw={draw} fps={30} label={`Gol de ${scorerName}`} /></div>
          <div key={`b${run}`} className="goal-banner pointer-events-none absolute inset-x-0 bottom-[5%] flex flex-col items-center gap-1 text-center">
            <p className="rounded bg-gold px-3 py-0.5 text-[clamp(11px,1.6vw,16px)] font-black uppercase tracking-widest text-ink">{kicker}</p>
            <p className="font-pixel text-[clamp(22px,4.4vw,50px)] leading-none text-white drop-shadow-[0_3px_0_#000]">GOL DE {scorerName.toUpperCase()}</p>
            {(minute != null || score) && <p className="rounded-full bg-black/60 px-3 py-0.5 text-[clamp(11px,1.5vw,15px)] font-bold text-white">{minute != null ? `${minute}'` : ""}{score ? ` • ${score}` : ""}</p>}
          </div>
        </div>
        <p className="mt-2 text-center text-xs text-white/60">Toque para pular <button className="ml-2 underline" onClick={(e) => { e.stopPropagation(); setRun((r) => r + 1); }}>ver de novo</button></p>
      </div>
    </div>
  );
}

export type HtTalk = { label: string; lines: string[] };
/** intervalo no vestiário: todo mundo vê; o treinador escolhe a fala aqui mesmo */
export function HalftimeLocker({ side, coachApp, coachName, score, lvl = 3, talk, line, eff, talks, secondsLeft, onPick, onClose, inline = false }: {
  side: MSide | null; coachApp: Appearance | null; coachName: string; score: string; lvl?: number;
  talk: string | null; line: string | null; eff: number | null;
  talks?: Record<string, HtTalk> | null; secondsLeft?: number | null; onPick?: (k: string) => void; onClose?: () => void;
  /** na partida jogada: aparece dentro da página (sem cobrir o jogo) */
  inline?: boolean;
}) {
  const st = useRef<HalftimeState>({ side, coach: { app: coachApp }, talking: false, mood: null, score, tone: null });
  useEffect(() => {
    st.current = { side, coach: { app: coachApp }, talking: !!talk, score, tone: talk,
      mood: eff == null ? null : eff > 0.5 ? "up" : eff < -0.5 ? "down" : "flat" };
  }, [side, coachApp, talk, score, eff]);
  const draw = useMemo(() => {
    const bg = drawVestiario({ lvl, colors: side?.colors ?? { p: "#c8102e", s: "#ffffff" }, tag: side?.tag ?? "", crest: side?.crest });
    // eslint-disable-next-line react-hooks/refs -- o desenho só lê o ref a cada quadro, fora do render
    return drawIntervalo(bg, () => st.current);
  }, [lvl, side?.colors, side?.tag, side?.crest]);
  const picking = !!onPick && !!talks && !talk;
  return (
    <div className={inline ? "" : "fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/80 p-3 backdrop-blur-sm"}
      role={inline ? "region" : "dialog"} aria-modal={inline ? undefined : true} aria-label="Intervalo no vestiário">
      <div className={inline ? "w-full" : "w-full max-w-3xl"}>
        <div className="panel relative overflow-hidden !p-0">
          <div className="aspect-[16/9]"><PixelCanvas w={320} h={180} draw={draw} fps={20} label="Vestiário no intervalo" /></div>
          <div className="pointer-events-none absolute inset-x-0 top-[12%] flex justify-center px-6">
            {talk && line ? (
              <div className="champ-pop max-w-md rounded-xl border-2 border-ink bg-chalk px-4 py-2 text-center text-ink shadow-lg">
                <p className="text-[11px] font-bold uppercase tracking-wide text-ink/60">{coachName}</p>
                <p className="text-sm font-semibold sm:text-base">“{line}”</p>
              </div>
            ) : (
              <div className="rounded-full bg-black/60 px-3 py-1 text-xs text-chalk">{coachName} está pensando no que falar…{secondsLeft != null ? ` ${secondsLeft}s` : ""}</div>
            )}
          </div>
          {eff != null && (
            <div className={`champ-pop absolute bottom-3 right-3 rounded-md border-2 border-ink px-2 py-1 text-xs font-bold ${eff > 0.5 ? "bg-grass text-ink" : eff < -0.5 ? "bg-red text-ink" : "bg-panel2 text-chalk"}`}>
              {eff > 0.5 ? `Time motivado +${eff}%` : eff < -0.5 ? `Time abalado ${eff}%` : "O time ouviu"}
            </div>
          )}
        </div>
        {picking && talks && (
          <div className="panel mt-3 p-4">
            <p className="font-pixel text-xl">O que você fala pro time?</p>
            <p className="mb-3 text-xs text-muted">Todo mundo no jogo vai ver. Vestiário melhor e mais motivação deixam a fala mais forte.{secondsLeft != null ? ` ${secondsLeft}s, depois o auxiliar fala por você.` : ""}</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {Object.entries(talks).map(([k, t], i) => (
                <button key={k} onClick={() => onPick?.(k)} className="rounded-md border-2 border-line bg-bg2 p-3 text-left transition hover:-translate-y-0.5 hover:border-gold">
                  <p className="flex items-center gap-2 font-semibold"><span className="grid size-5 place-items-center rounded bg-gold text-[11px] text-ink">{i + 1}</span>{t.label}</p>
                  <p className="mt-1 text-xs italic text-muted">“{t.lines[0]}”</p>
                </button>
              ))}
            </div>
          </div>
        )}
        {onClose && <div className="mt-3 text-center"><button className="btn btn-ghost" onClick={onClose}>Voltar pro jogo</button></div>}
      </div>
    </div>
  );
}
