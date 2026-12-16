"use client";
import { useId } from "react";
import { CREST_SHAPES, CREST_SYMBOLS, defaultCrest, type CrestDesign } from "@/lib/game/crest";
import { crestUrl } from "@/lib/supabase/client";

export type CrestClub = {
  id?: string;
  tag?: string;
  colors?: { primary?: string; secondary?: string } | null;
  crest_path?: string | null;
  crest_url?: string | null;   // escudo oficial (Wikimedia Commons) dos clubes reais
  crest_version?: number | null;
  crest_design?: CrestDesign | null;
};

export function Crest({ club, size = 48, className }: { club: CrestClub; size?: number; className?: string }) {
  if (club.crest_path) {
    const variant = size <= 48 ? 64 : size <= 128 ? 128 : 512;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={crestUrl(club.crest_path, variant, club.crest_version ?? 0)}
        alt={`Escudo ${club.tag ?? ""}`}
        width={size}
        height={size}
        className={`object-contain ${className ?? ""}`}
        style={{ width: size, height: size }}
        draggable={false}
      />
    );
  }
  if (club.crest_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={club.crest_url} alt={`Escudo ${club.tag ?? ""}`} width={size} height={size} loading="lazy" referrerPolicy="no-referrer"
        className={`object-contain ${className ?? ""}`} style={{ width: size, height: size }} draggable={false} />
    );
  }
  return <CrestSvg design={club.crest_design ?? defaultCrest(club.colors ?? undefined, club.tag)} size={size} className={className} />;
}

export function CrestSvg({ design, size = 48, className }: { design: CrestDesign; size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const shape = CREST_SHAPES.find((s) => s.id === design.shape) ?? CREST_SHAPES[0];
  const sym = CREST_SYMBOLS[design.symbol] ?? CREST_SYMBOLS.nenhum;
  const hasSym = sym.px.length > 0;
  const initials = (design.initials ?? "").slice(0, 4).toUpperCase();
  const shapeEl = (props: React.SVGProps<SVGPathElement> & React.SVGProps<SVGCircleElement>) =>
    shape.id === "circulo" ? <circle cx={50} cy={60} r={47} {...props} /> : <path d={shape.d} {...props} />;
  const cell = 4.2;
  const symW = 9 * cell;
  const symX = 50 - symW / 2;
  const symY = initials ? 30 : 42;

  return (
    <svg viewBox="0 0 100 120" width={size} height={size * 1.2} className={className} role="img" aria-label="Escudo">
      <defs>
        <clipPath id={`c${id}`}>{shapeEl({})}</clipPath>
      </defs>
      {shapeEl({ fill: design.bg })}
      <g clipPath={`url(#c${id})`}>
        {design.stripe === "vertical" && [0, 1, 2, 3, 4, 5].map((i) => i % 2 === 1 && <rect key={i} x={i * 17} y={0} width={17} height={120} fill={design.stripeColor} />)}
        {design.stripe === "horizontal" && [0, 1, 2, 3, 4, 5, 6].map((i) => i % 2 === 1 && <rect key={i} x={0} y={i * 17} width={100} height={17} fill={design.stripeColor} />)}
        {design.stripe === "diagonal" && <path d="M-10 30 L30 -10 L110 70 L70 110 Z" fill={design.stripeColor} />}
        {design.stripe === "metade" && <rect x={50} y={0} width={50} height={120} fill={design.stripeColor} />}
        {design.stripe === "faixa" && <rect x={0} y={20} width={100} height={18} fill={design.stripeColor} />}
      </g>
      {shapeEl({ fill: "none", stroke: design.border, strokeWidth: 6 })}
      {shapeEl({ fill: "none", stroke: "#000", strokeOpacity: 0.35, strokeWidth: 1.5 })}
      {hasSym && (
        <g shapeRendering="crispEdges">
          {sym.px.map((row, y) =>
            row.split("").map((ch, x) =>
              ch === "X" ? <rect key={`${x}-${y}`} x={symX + x * cell} y={symY + y * cell} width={cell + 0.2} height={cell + 0.2} fill={design.symbolColor} /> : null,
            ),
          )}
        </g>
      )}
      {initials && (
        <text
          x={50}
          y={hasSym ? 88 : 70}
          textAnchor="middle"
          fontFamily="var(--font-pixel), monospace"
          fontSize={initials.length > 3 ? 17 : 21}
          fontWeight={700}
          fill={design.initialsColor}
          stroke="#000"
          strokeOpacity={0.25}
          strokeWidth={0.8}
          paintOrder="stroke"
        >
          {initials}
        </text>
      )}
      {design.stars > 0 && (
        <g>
          {Array.from({ length: Math.min(5, design.stars) }).map((_, i, arr) => {
            const cx = 50 + (i - (arr.length - 1) / 2) * 9;
            return <path key={i} d={starPath(cx, design.shape === "circulo" ? 22 : 4, 3.6)} fill="#ffd166" stroke="#000" strokeWidth={0.6} />;
          })}
        </g>
      )}
    </svg>
  );
}

function starPath(cx: number, cy: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${cx + Math.cos(a) * rr},${cy + r + Math.sin(a) * rr}`);
  }
  return `M${pts.join("L")}Z`;
}
