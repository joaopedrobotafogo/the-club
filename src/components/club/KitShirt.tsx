"use client";
import { useId } from "react";
import type { KitDesign } from "@/lib/game/pixel";
import { Crest, type CrestClub } from "./Crest";

// Camisa grande (frente/costas) para o editor de uniformes
const BODY = "M62 22 L86 12 Q100 26 114 12 L138 22 L148 70 L148 206 L52 206 L52 70 Z";
const SLEEVE_L_SHORT = "M62 22 L14 58 L32 96 L54 82 Z";
const SLEEVE_R_SHORT = "M138 22 L186 58 L168 96 L146 82 Z";
const SLEEVE_L_LONG = "M62 22 L20 70 L6 150 L30 156 L44 98 L54 82 Z";
const SLEEVE_R_LONG = "M138 22 L180 70 L194 150 L170 156 L156 98 L146 82 Z";

export function KitShirt({ kit, side = "front", club, name, number, size = 220 }: {
  kit: KitDesign; side?: "front" | "back"; club?: CrestClub | null; name?: string; number?: number | string; size?: number;
}) {
  const id = useId().replace(/:/g, "");
  const p = kit.primary, s = kit.secondary, a = kit.accent ?? kit.secondary;
  const long = kit.sleeves === "longa";
  const sl = kit.sleeveColor ?? p;
  const trim = kit.trim ?? s;
  const numColor = kit.number ?? s;

  const pattern = () => {
    switch (kit.pattern) {
      case "listras_v": return Array.from({ length: 7 }).map((_, i) => i % 2 ? <rect key={i} x={52 + i * 14} y={0} width={14} height={220} fill={s} /> : null);
      case "listras_h": return Array.from({ length: 14 }).map((_, i) => i % 2 ? <rect key={i} x={0} y={i * 16} width={200} height={16} fill={s} /> : null);
      case "tricolor_v": return Array.from({ length: 9 }).map((_, i) => <rect key={i} x={52 + i * 11} y={0} width={11} height={220} fill={[p, s, a][i % 3]} />);
      case "tricolor_h": return Array.from({ length: 15 }).map((_, i) => <rect key={i} x={0} y={i * 15} width={200} height={15} fill={[p, s, a][i % 3]} />);
      case "faixa_diagonal": return <path d="M40 40 L70 14 L170 190 L140 215 Z" fill={s} />;
      case "faixa_peito": return <><rect x={0} y={74} width={200} height={20} fill={s} /><rect x={0} y={94} width={200} height={14} fill={a} /></>;
      case "metade": return <rect x={100} y={0} width={100} height={220} fill={s} />;
      case "xadrez": return Array.from({ length: 70 }).map((_, i) => { const cx = i % 7, cy = Math.floor(i / 7); return (cx + cy) % 2 ? <rect key={i} x={52 + cx * 14} y={cy * 22} width={14} height={22} fill={s} /> : null; });
      case "gola_faixa": return <rect x={0} y={20} width={200} height={26} fill={s} />;
      default: return null;
    }
  };

  return (
    <svg viewBox="0 0 200 220" width={size} height={size * 1.1} role="img" aria-label={`Camisa ${side === "front" ? "frente" : "costas"}`}>
      <defs>
        <clipPath id={`b${id}`}><path d={BODY} /></clipPath>
        <linearGradient id={`g${id}`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity=".18" />
          <stop offset=".25" stopColor="#000" stopOpacity="0" />
          <stop offset=".75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".2" />
        </linearGradient>
      </defs>
      {/* mangas */}
      <path d={long ? SLEEVE_L_LONG : SLEEVE_L_SHORT} fill={sl} stroke="#0b0b12" strokeWidth={3} strokeLinejoin="round" />
      <path d={long ? SLEEVE_R_LONG : SLEEVE_R_SHORT} fill={sl} stroke="#0b0b12" strokeWidth={3} strokeLinejoin="round" />
      {!long && <><path d="M14 58 L32 96" stroke={trim} strokeWidth={6} /><path d="M186 58 L168 96" stroke={trim} strokeWidth={6} /></>}
      {long && <><path d="M6 150 L30 156" stroke={trim} strokeWidth={7} /><path d="M194 150 L170 156" stroke={trim} strokeWidth={7} /></>}
      {/* corpo */}
      <path d={BODY} fill={p} />
      <g clipPath={`url(#b${id})`}>
        {pattern()}
        {kit.side && <><rect x={52} y={60} width={8} height={150} fill={trim} /><rect x={140} y={60} width={8} height={150} fill={trim} /></>}
        <rect x={0} y={0} width={200} height={220} fill={`url(#g${id})`} />
      </g>
      <path d={BODY} fill="none" stroke="#0b0b12" strokeWidth={3} strokeLinejoin="round" />
      {/* gola */}
      {kit.collar === "v" && <path d="M86 12 L100 38 L114 12" fill="none" stroke={trim} strokeWidth={6} strokeLinejoin="round" />}
      {kit.collar === "polo" && <><path d="M84 11 L100 30 L116 11 L112 6 L88 6 Z" fill={trim} stroke="#0b0b12" strokeWidth={2} /><line x1={100} y1={30} x2={100} y2={48} stroke="#0b0b12" strokeWidth={2} /></>}
      {(!kit.collar || kit.collar === "redonda") && <path d={side === "front" ? "M86 12 Q100 30 114 12" : "M86 12 Q100 18 114 12"} fill="none" stroke={trim} strokeWidth={6} strokeLinecap="round" />}

      {side === "front" ? (
        <>
          {club && <foreignObject x={114} y={44} width={24} height={30}><div><Crest club={club} size={24} /></div></foreignObject>}
          {kit.sponsor ? (
            <text x={100} y={128} textAnchor="middle" fontFamily="var(--font-pixel), monospace" fontWeight={700}
              fontSize={kit.sponsor.length > 10 ? 13 : 18} fill={numColor} stroke="#000" strokeOpacity={0.3} strokeWidth={0.8} paintOrder="stroke">
              {kit.sponsor.toUpperCase()}
            </text>
          ) : null}
          {number !== undefined && <text x={78} y={74} textAnchor="middle" fontFamily="var(--font-jersey), monospace" fontSize={18} fill={numColor}>{number}</text>}
        </>
      ) : (
        <>
          {name && <text x={100} y={66} textAnchor="middle" fontFamily="var(--font-pixel), monospace" fontWeight={700} fontSize={name.length > 10 ? 12 : 15} fill={numColor} letterSpacing={1}>{name.toUpperCase()}</text>}
          {number !== undefined && (
            <text x={100} y={156} textAnchor="middle" fontFamily="var(--font-jersey), monospace" fontSize={82} fill={numColor} stroke="#000" strokeOpacity={0.35} strokeWidth={2} paintOrder="stroke">{number}</text>
          )}
        </>
      )}
    </svg>
  );
}

export const KIT_PATTERNS = [
  { id: "liso", label: "Lisa" }, { id: "listras_v", label: "Listras verticais" }, { id: "listras_h", label: "Listras horizontais" },
  { id: "tricolor_v", label: "Tricolor vertical" }, { id: "tricolor_h", label: "Tricolor horizontal" }, { id: "faixa_diagonal", label: "Faixa diagonal" },
  { id: "faixa_peito", label: "Faixa no peito" }, { id: "metade", label: "Meio a meio" }, { id: "xadrez", label: "Xadrez" }, { id: "gola_faixa", label: "Ombros" },
];
