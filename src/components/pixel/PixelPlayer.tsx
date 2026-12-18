"use client";
import { useMemo } from "react";
import { buildSprite, DEFAULT_KIT, SPRITE_H, SPRITE_W, type Appearance, type KitDesign } from "@/lib/game/pixel";
import { buildSpriteHD, HD_H, HD_W } from "@/lib/game/pixelHD";
import { buildSpriteNovo, NOVO_H, NOVO_W } from "@/lib/game/pixelNovo";

type Props = {
  appearance?: Appearance | null;
  kit?: KitDesign | null;
  size?: number; // largura em px
  goalkeeper?: boolean;
  /** roupa fora de campo (ver OUTFITS) */
  outfit?: string | null;
  idle?: boolean;
  shadow?: boolean;
  className?: string;
  title?: string;
  /** boneco detalhado 32x49 (padrão) ou o antigo 16x24 */
  hd?: boolean;
  /** "novo": boneco no estilo novo (cabeça grande, 16x28) */
  estilo?: "novo";
  /** só cabeça e ombros (estilo novo), pra miniaturas de cabelo */
  cabeca?: boolean;
};

export function PixelPlayer({ appearance, kit, size = 64, goalkeeper, outfit, idle = false, shadow = true, className, title, hd = true, estilo, cabeca }: Props) {
  const rects = useMemo(() => {
    const px = (estilo === "novo" ? buildSpriteNovo : hd ? buildSpriteHD : buildSprite)(appearance ?? {}, kit ?? DEFAULT_KIT, { goalkeeper, outfit });
    // junta pixels vizinhos da mesma cor em tiras (menos elementos no SVG)
    const byRow = new Map<number, { x: number; c: string }[]>();
    px.forEach((p) => { const r = byRow.get(p.y) ?? []; r.push({ x: p.x, c: p.c }); byRow.set(p.y, r); });
    const out: { x: number; y: number; w: number; c: string }[] = [];
    byRow.forEach((row, y) => {
      row.sort((a, b) => a.x - b.x);
      let cur: { x: number; y: number; w: number; c: string } | null = null;
      for (const p of row) {
        if (cur && cur.c === p.c && cur.x + cur.w === p.x) cur.w++;
        else { if (cur) out.push(cur); cur = { x: p.x, y, w: 1, c: p.c }; }
      }
      if (cur) out.push(cur);
    });
    return out;
  }, [appearance, kit, goalkeeper, outfit, hd, estilo]);

  const novo = estilo === "novo";
  const SW = novo ? NOVO_W : hd ? HD_W : SPRITE_W, SH = novo ? (cabeca ? 20 : NOVO_H) : hd ? HD_H - 1 : SPRITE_H, sh = shadow && !cabeca ? (hd || novo ? 2 : 1.5) : 0;
  const h = (size / SW) * (SH + sh);
  return (
    <svg
      viewBox={`0 0 ${SW} ${SH + sh}`}
      width={size}
      height={h}
      shapeRendering="crispEdges"
      className={`${idle ? "pixel-idle" : ""} ${className ?? ""}`}
      role="img"
      aria-label={title ?? "Jogador"}
    >
      {shadow && !cabeca && <ellipse cx={SW / 2} cy={SH + (hd && !novo ? 0 : 0.3)} rx={novo ? 6 : hd ? 10 : 5.5} ry={novo ? 1.2 : hd ? 1.6 : 1} fill="rgba(0,0,0,.35)" />}
      <g className={idle ? "pixel-idle-body" : undefined}>
        {rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.c} />)}
      </g>
    </svg>
  );
}
