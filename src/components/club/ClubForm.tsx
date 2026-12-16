"use client";
import { useState } from "react";
import { CrestSvg } from "./Crest";
import { defaultCrest } from "@/lib/game/crest";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";

export type ClubFormData = {
  name: string; short_name: string; tag: string; city: string; state: string; country: string; founded_year: number;
  stadium: string; nickname: string; colors: { primary: string; secondary: string; accent: string }; history: string; philosophy: string;
};

export const emptyClub: ClubFormData = {
  name: "", short_name: "", tag: "", city: "", state: "", country: "Brasil", founded_year: new Date().getFullYear(),
  stadium: "", nickname: "", colors: { primary: "#2fb75c", secondary: "#f4efe1", accent: "#111111" }, history: "", philosophy: "",
};

const PALETTE = ["#c8102e", "#ff6a00", "#ffd100", "#2fb75c", "#006437", "#0d80bf", "#0033a0", "#0b2a5c", "#5b2c83", "#7a1c34", "#111111", "#f4efe1", "#9aa3b5", "#ff6ad5"];

export function ClubForm({ v, set }: { v: ClubFormData; set: (v: ClubFormData) => void }) {
  const [auto, setAuto] = useState(true);
  const up = (patch: Partial<ClubFormData>) => set({ ...v, ...patch });
  function setName(name: string) {
    if (!auto) return up({ name });
    const words = name.trim().split(/\s+/).filter(Boolean);
    const tag = (words.length > 1 ? words.map((w) => w[0]).join("") : name.replace(/\s/g, "")).slice(0, 3).toUpperCase();
    up({ name, short_name: name.slice(0, 18), tag });
  }
  const crest = defaultCrest(v.colors, v.tag || "TC");
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <div className="grid gap-4 sm:grid-cols-2">
        <F l="Nome do clube"><input className="input" value={v.name} maxLength={40} onChange={(e) => setName(e.target.value)} required /></F>
        <F l="Nome curto"><input className="input" value={v.short_name} maxLength={18} onChange={(e) => { setAuto(false); up({ short_name: e.target.value }); }} /></F>
        <F l="Sigla (2–4 letras)"><input className="input uppercase" value={v.tag} maxLength={4} onChange={(e) => { setAuto(false); up({ tag: e.target.value.toUpperCase() }); }} /></F>
        <F l="Apelido"><input className="input" value={v.nickname} maxLength={30} placeholder="Ex.: Furacão" onChange={(e) => up({ nickname: e.target.value })} /></F>
        <F l="Cidade"><input className="input" value={v.city} maxLength={40} onChange={(e) => up({ city: e.target.value })} /></F>
        <F l="Estado"><input className="input" value={v.state} maxLength={20} onChange={(e) => up({ state: e.target.value })} /></F>
        <F l="País"><input className="input" value={v.country} maxLength={30} onChange={(e) => up({ country: e.target.value })} /></F>
        <F l="Ano de fundação"><input className="input" type="number" value={v.founded_year} onChange={(e) => up({ founded_year: +e.target.value })} /></F>
        <F l="Estádio"><input className="input" value={v.stadium} maxLength={40} placeholder="Ex.: Arena da Resenha" onChange={(e) => up({ stadium: e.target.value })} /></F>
        <div className="sm:col-span-2 grid gap-3 sm:grid-cols-3">
          {(["primary", "secondary", "accent"] as const).map((k, i) => (
            <F key={k} l={["Cor principal", "Cor secundária", "Cor de detalhe"][i]}>
              <div className="flex flex-wrap gap-1.5">
                {PALETTE.map((c) => (
                  <button type="button" key={c} onClick={() => up({ colors: { ...v.colors, [k]: c } })}
                    className={`h-7 w-7 rounded border-2 ${v.colors[k] === c ? "border-chalk ring-2 ring-grass" : "border-ink"}`} style={{ background: c }} aria-label={c} />
                ))}
                <input type="color" value={v.colors[k]} onChange={(e) => up({ colors: { ...v.colors, [k]: e.target.value } })} className="h-7 w-7 cursor-pointer rounded border-2 border-ink bg-transparent" aria-label="Outra cor" />
              </div>
            </F>
          ))}
        </div>
        <F l="História do clube" wide><textarea className="input min-h-24" maxLength={1500} value={v.history} onChange={(e) => up({ history: e.target.value })} placeholder="Como o clube nasceu, quem são os fundadores…" /></F>
        <F l="Filosofia de jogo" wide><textarea className="input min-h-20" maxLength={600} value={v.philosophy} onChange={(e) => up({ philosophy: e.target.value })} placeholder="Ex.: toque de bola, pressão alta e muita raça." /></F>
      </div>
      <aside className="flex flex-col items-center gap-3 rounded-md border-2 border-line bg-bg2 p-4 lg:sticky lg:top-20 lg:self-start">
        <p className="label">Prévia</p>
        <CrestSvg design={crest} size={110} />
        <p className="font-pixel text-center text-lg">{v.name || "Seu clube"}</p>
        <PixelPlayer size={80} kit={{ primary: v.colors.primary, secondary: v.colors.secondary, accent: v.colors.accent, pattern: "liso", shorts: v.colors.secondary, socks: v.colors.primary, trim: v.colors.secondary }} appearance={{ hair: "espetado", skin: 2 }} idle />
        <p className="text-center text-xs text-muted">Escudo e uniformes completos você personaliza depois.</p>
      </aside>
    </div>
  );
}

function F({ l, children, wide }: { l: string; children: React.ReactNode; wide?: boolean }) {
  return <label className={`block space-y-1 ${wide ? "sm:col-span-2" : ""}`}><span className="label">{l}</span>{children}</label>;
}
