"use client";
import { useMemo } from "react";
import { buildSprite, DEFAULT_KIT, SPRITE_H, SPRITE_W, type Appearance, type KitDesign } from "@/lib/game/pixel";
import { buildSpriteHD, HD_H, HD_W } from "@/lib/game/pixelHD";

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
};

export function PixelPlayer({ appearance, kit, size = 64, goalkeeper, outfit, idle = false, shadow = true, className, title, hd = true }: Props) {
  const rects = useMemo(() => {
    const px = (hd ? buildSpriteHD : buildSprite)(appearance ?? {}, kit ?? DEFAULT_KIT, { goalkeeper, outfit });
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
  }, [appearance, kit, goalkeeper, outfit, hd]);

  const SW = hd ? HD_W : SPRITE_W, SH = hd ? HD_H - 1 : SPRITE_H, sh = shadow ? (hd ? 2 : 1.5) : 0;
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
      {shadow && <ellipse cx={SW / 2} cy={SH + (hd ? 0 : 0.3)} rx={hd ? 10 : 5.5} ry={hd ? 1.6 : 1} fill="rgba(0,0,0,.35)" />}
      <g className={idle ? "pixel-idle-body" : undefined}>
        {rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.c} />)}
      </g>
    </svg>
  );
}
