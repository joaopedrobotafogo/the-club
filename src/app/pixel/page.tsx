"use client";
// Vitrine das cenas em pixel art (sem login): para ver como cada área fica em cada nível.
import { useMemo, useState } from "react";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { drawCtMap, drawAcademia, drawVestiario, drawDiretoria, drawAlaMedica, drawImprensa, W, H } from "@/lib/pixel/ct";
import { SCENES2 } from "@/lib/pixel/vitrine";
import type { TimeOfDay } from "@/lib/pixel/gfx";

const COLORS = { p: "#c8102e", s: "#ffffff" };
const TODS: TimeOfDay[] = ["manha", "dia", "tarde", "noite"];

export default function Vitrine() {
  const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const [lvl, setLvl] = useState(Number(q?.get("n") ?? 1));
  const [tod, setTod] = useState<TimeOfDay>((q?.get("h") as TimeOfDay) ?? "dia");
  const scenes = useMemo(() => {
    const lv = { academia: lvl, vestiario: lvl, diretoria: lvl, imprensa: lvl, ala_medica: lvl };
    return [
      { t: "CT", d: drawCtMap({ levels: lv, colors: COLORS, tod, tag: "AMG", seed: 3 }) },
      { t: "Academia", d: drawAcademia({ lvl, colors: COLORS, tod, clubName: "Amigos" }) },
      { t: "Vestiário", d: drawVestiario({ lvl, colors: COLORS, tag: "AMG" }) },
      { t: "Diretoria", d: drawDiretoria({ lvl, colors: COLORS, trophies: lvl * 2 - 1, tod, tag: "AMG" }) },
      { t: "Ala médica", d: drawAlaMedica({ lvl, colors: COLORS, me: { app: { skin: 2, hair: "afro" }, kit: null, lying: true }, doctor: { skin: 1, hair: "careca", beard: "cheia" } }) },
      { t: "Imprensa", d: drawImprensa({ lvl, colors: COLORS, sponsor: lvl > 1 ? "Banco Bola" : null, tag: "AMG", speaker: { app: { skin: 3, hair: "curto" }, outfit: "terno_azul" } }) },
      ...SCENES2(tod),
    ];
  }, [lvl, tod]);
  return (
    <div className="sky min-h-dvh p-4">
      <h1 className="font-pixel text-3xl">Vitrine de pixel art</h1>
      <div className="my-3 flex flex-wrap gap-2">
        {[1, 2, 3, 4, 5].map((l) => <button key={l} onClick={() => setLvl(l)} className={`btn ${l === lvl ? "btn-gold" : "btn-ghost"}`}>Nível {l}</button>)}
        {TODS.map((t) => <button key={t} onClick={() => setTod(t)} className={`btn ${t === tod ? "btn-green" : "btn-ghost"}`}>{t}</button>)}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {scenes.map((s) => (
          <div key={s.t} className="panel overflow-hidden">
            <p className="font-pixel px-3 py-1">{s.t}</p>
            {(() => { const cw = (s as { w?: number }).w ?? W, ch = (s as { h?: number }).h ?? H; return <div style={{ aspectRatio: `${cw}/${ch}` }}><PixelCanvas w={cw} h={ch} draw={s.d} /></div>; })()}
          </div>
        ))}
      </div>
    </div>
  );
}
