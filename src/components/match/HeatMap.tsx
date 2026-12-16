"use client";
// Mapa de calor da partida jogada (FUT7): 16 x 10 quadradinhos sobre o campo, em pixel.
// heat = 160 dígitos (0–9), linha a linha, do gol do mandante (esquerda) ao do visitante.
const COLS = 16, ROWS = 10;
const RAMP = ["transparent", "#2f7d3a", "#4f9a2f", "#8cbf2a", "#c9d62a", "#f2d43b", "#f2a33b", "#f2793b", "#e8502f", "#d92b2b"];

export function HeatMap({ heat, flip = false, label }: { heat: string; flip?: boolean; label?: string }) {
  const cells = heat.padEnd(COLS * ROWS, "0").slice(0, COLS * ROWS).split("").map(Number);
  // o visitante ataca para a esquerda: espelha para o desenho ficar "atacando para a direita"
  const at = (x: number, y: number) => cells[y * COLS + (flip ? COLS - 1 - x : x)] || 0;
  return (
    <figure className="space-y-1">
      <div className="relative aspect-[16/10] w-full overflow-hidden border-2 border-ink bg-[#2a6a32]" style={{ imageRendering: "pixelated" }}>
        {/* faixas do gramado e linhas do campo */}
        <div className="absolute inset-0 grid grid-cols-8">{Array.from({ length: 8 }, (_, i) => <div key={i} className={i % 2 ? "bg-[#2f7537]" : ""} />)}</div>
        <div className="absolute inset-[4%] border-2 border-white/50" />
        <div className="absolute inset-y-[4%] left-1/2 w-0.5 -translate-x-1/2 bg-white/50" />
        <div className="absolute left-1/2 top-1/2 aspect-square h-[28%] -translate-x-1/2 -translate-y-1/2 border-2 border-white/50" />
        <div className="absolute inset-y-[30%] left-[4%] w-[10%] border-2 border-l-0 border-white/50" />
        <div className="absolute inset-y-[30%] right-[4%] w-[10%] border-2 border-r-0 border-white/50" />
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)`, gridTemplateRows: `repeat(${ROWS}, 1fr)` }}>
          {Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => {
            const v = at(x, y);
            return <div key={`${x}-${y}`} style={{ background: RAMP[v], opacity: v ? 0.35 + v * 0.07 : 0 }} />;
          }))}
        </div>
      </div>
      {label && <figcaption className="text-[11px] text-muted">{label}</figcaption>}
    </figure>
  );
}
