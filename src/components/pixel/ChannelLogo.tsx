"use client";
// Selos das emissoras desenhados em pixel (sem imagem)
import { useMemo } from "react";
import { PixelCanvas } from "./PixelCanvas";
import { rect, text, box, glow, type DrawFn } from "@/lib/pixel/gfx";

export const CHANNEL_STYLE: Record<string, { name: string; bg: string; fg: string; short: string; bio: string }> = {
  cazetv: { name: "CazéTV", bg: "#facc15", fg: "#111111", short: "CAZE", bio: "Resenha, bastidor e fofoca do futebol." },
  donos: { name: "Donos da Bola", bg: "#ff8a1f", fg: "#111111", short: "DONOS", bio: "Opinião sem filtro na TV aberta." },
  ge: { name: "ge", bg: "#06aa48", fg: "#ffffff", short: "GE", bio: "Notícias, resultados e mercado." },
  espn: { name: "ESPN", bg: "#d50a0a", fg: "#ffffff", short: "ESPN", bio: "Análise e transmissões." },
};
const LW = 40, LH = 22;
function drawLogo(ch: string): DrawFn {
  const c = CHANNEL_STYLE[ch] ?? CHANNEL_STYLE.ge;
  return (g, t) => {
    box(g, 0, 0, LW, LH, c.bg);
    rect(g, 2, LH - 5, LW - 4, 2, c.fg);
    text(g, c.short, LW / 2, 6, c.fg, 1, "center");
    if (ch === "cazetv") { rect(g, 3, 3, 3, 3, "#111"); }
    if (ch === "ge") { rect(g, LW - 7, 3, 4, 4, "#ffffff"); }
    if (Math.floor(t * 1.5) % 6 === 0) glow(g, LW / 2, LH / 2, 10, "#ffffff", 0.35);
  };
}
/** logo real da emissora (public/tv) */
export const CHANNEL_LOGO: Record<string, { src: string; bg: string }> = {
  cazetv: { src: "/tv/cazetv.png", bg: "#ffffff" },
  donos: { src: "/tv/donos-selo.png", bg: "#f08a2c" },
  ge: { src: "/tv/ge.png", bg: "#06aa48" },
  espn: { src: "/tv/espn.png", bg: "#ffffff" },
};
/** selo retangular (controle remoto, canto da TV) */
export function ChannelLogo({ ch, className = "h-6 w-11" }: { ch: string; className?: string }) {
  const l = CHANNEL_LOGO[ch] ?? CHANNEL_LOGO.ge;
  return (
    <div className={`grid shrink-0 grid-cols-1 grid-rows-1 place-items-center overflow-hidden rounded-sm ${className}`} style={{ background: l.bg }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={l.src} alt={CHANNEL_STYLE[ch]?.name ?? ch} className="h-full w-full object-contain" draggable={false} />
    </div>
  );
}
/** selo em pixel (sobra para cenas desenhadas) */
export function ChannelLogoPixel({ ch, className = "h-6 w-11" }: { ch: string; className?: string }) {
  const d = useMemo(() => drawLogo(ch), [ch]);
  return <div className={`shrink-0 overflow-hidden rounded-sm ${className}`}><PixelCanvas w={LW} h={LH} draw={d} fps={3} label={CHANNEL_STYLE[ch]?.name} /></div>;
}
