"use client";
// Post de notícia das emissoras no Clubgram: arte quadrada com o apresentador dando a notícia.
// Cazé e Craque Neto usam as imagens originais (public/tv); ge e ESPN têm apresentadores próprios do jogo, em pixel.
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { drawEstudio, EST_H } from "@/lib/pixel/estudio";
import type { Appearance } from "@/lib/game/pixel";

type Host = { name: string; show: string; img?: string; app?: Appearance; outfit?: string };
const CH: Record<string, { logo: string; logoBg: string; accent: string; ink: string; bg: string; host: Host }> = {
  cazetv: { logo: "/tv/cazetv.png", logoBg: "#ffffff", accent: "#ffd400", ink: "#111", bg: "radial-gradient(120% 90% at 20% 110%, #3b1d6e 0%, #160b2e 55%, #07040f 100%)",
    host: { name: "Cazé", show: "Resenha CazéTV", img: "/tv/caze.png" } },
  donos: { logo: "/tv/donos-selo.png", logoBg: "#f08a2c", accent: "#ff8a1f", ink: "#1c0a02", bg: "radial-gradient(120% 90% at 20% 110%, #b4520f 0%, #5a2406 55%, #1c0a02 100%)",
    host: { name: "Craque Neto", show: "Os Donos da Bola", img: "/tv/neto.png" } },
  ge: { logo: "/tv/ge.png", logoBg: "#06aa48", accent: "#06aa48", ink: "#ffffff", bg: "radial-gradient(120% 90% at 20% 110%, #0f6b37 0%, #08361d 55%, #03140b 100%)",
    host: { name: "Bia Rocha", show: "ge • Giro do The Club", app: { skin: 2, hair: "longo", hairColor: 0 }, outfit: "blazer" } },
  espn: { logo: "/tv/espn.png", logoBg: "#ffffff", accent: "#d50a0a", ink: "#ffffff", bg: "radial-gradient(120% 90% at 20% 110%, #5a0d0d 0%, #2a0d0d 55%, #0d0d0f 100%)",
    host: { name: "Léo Martins", show: "SportsCenter The Club", app: { skin: 0, hair: "topete", hairColor: 1, beard: "rala" }, outfit: "terno_preto" } },
};
const TAG: Record<string, string> = {
  balada: "Flagra", cassino: "Flagra", partida: "Resultado", compra: "Ostentação", futevolei: "Praia", clube: "Bastidores", mercado: "Mercado",
};
const fs = (cqw: number, min: number, max: number) => ({ fontSize: `clamp(${min}px, ${cqw}cqw, ${max}px)` });

export function NewsCard({ channel, tag, caption, about, when }: { channel: string; tag: string | null; caption: string | null; about?: React.ReactNode; when: string }) {
  const c = CH[channel] ?? CH.ge;
  const cenario = channel === "cazetv" || channel === "donos" ? drawEstudio(channel, 200) : null;
  const label = (tag && TAG[tag]) || "Notícia";
  const hot = label === "Flagra";
  const text = caption ?? "";
  const size = text.length > 120 ? 4.6 : text.length > 70 ? 5.6 : 6.8;
  return (
    <div className="relative aspect-square w-full overflow-hidden [container-type:inline-size]" style={{ background: c.bg }}>
      {cenario ? (
        <>
          {/* cenário do programa; o lado da manchete fica mais escuro pra ler */}
          <div className="absolute inset-0"><PixelCanvas w={200} h={EST_H} draw={cenario} fps={2} still /></div>
          <div className="absolute inset-0 bg-gradient-to-l from-black/80 via-black/45 to-transparent" />
        </>
      ) : (
        <>
          {/* estúdio: luzes e telão */}
          <div className="absolute inset-0 opacity-30" style={{ background: `repeating-linear-gradient(90deg, transparent 0 9cqw, ${c.accent}22 9cqw 9.4cqw)` }} />
          <div className="absolute -right-[10%] -top-[30%] h-[80%] w-[70%] rounded-full blur-3xl" style={{ background: `${c.accent}55` }} />
        </>
      )}
      <div className="absolute inset-x-0 bottom-0 h-[38%] bg-gradient-to-t from-black/80 to-transparent" />

      {/* topo: logo + selo */}
      <div className="absolute left-[5%] right-[5%] top-[5%] flex items-center justify-between">
        <span className={`grid h-[13cqw] grid-cols-1 grid-rows-1 place-items-center overflow-hidden rounded-[2cqw] shadow-lg ${channel === "ge" ? "w-[13cqw]" : "w-[22cqw]"}`} style={{ background: c.logoBg }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={c.logo} alt="" className="h-full min-h-0 w-full min-w-0 object-contain p-[1cqw]" draggable={false} />
        </span>
        <span className={`rounded-full px-[3cqw] py-[1cqw] font-extrabold uppercase tracking-wider shadow ${hot ? "blink" : ""}`} style={{ ...fs(3.2, 9, 15), background: hot ? "#ff2d55" : c.accent, color: hot ? "#fff" : c.ink }}>
          {hot ? "● " : ""}{label}
        </span>
      </div>

      {/* apresentador */}
      <div className="absolute bottom-[14%] left-[-2%] h-[66%] w-[46%] drop-shadow-[0_6px_10px_rgba(0,0,0,.55)]">
        {c.host.img
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={c.host.img} alt={c.host.name} className="pixelated absolute bottom-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2" draggable={false} />
          : <div className="absolute bottom-0 left-1/2 flex h-full -translate-x-1/2 items-end"><PixelPlayer estilo="novo" appearance={c.host.app} outfit={c.host.outfit} size={220} shadow={false} className="h-full w-auto" /></div>}
      </div>

      {/* manchete */}
      <div className="absolute right-[5%] top-[22%] flex w-[52%] flex-col gap-[2cqw]">
        <p className="font-extrabold uppercase leading-[1.05] text-white drop-shadow-[0_2px_6px_rgba(0,0,0,.7)]" style={fs(size, 13, 34)}>{text}</p>
        {about && <div className="flex items-center gap-[1.5cqw] text-white/85" style={fs(3, 10, 14)}>{about}</div>}
      </div>

      {/* tarja do apresentador */}
      <div className="absolute inset-x-[4%] bottom-[4%] flex overflow-hidden rounded-[1.5cqw] shadow-lg" style={fs(3.2, 10, 15)}>
        <span className="px-[2.5cqw] py-[1.4cqw] font-extrabold uppercase" style={{ background: c.accent, color: c.ink }}>{c.host.name}</span>
        <span className="flex-1 truncate bg-white px-[2.5cqw] py-[1.4cqw] font-semibold text-[#111]">{c.host.show}</span>
        <span className="bg-black/85 px-[2.5cqw] py-[1.4cqw] font-semibold text-white/80">{when}</span>
      </div>
    </div>
  );
}
