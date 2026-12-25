// ícones em pixel: cada letra é um quadradinho
const COR: Record<string, string> = { k: "#160a04", y: "#ffc726", l: "#ffeb94", o: "#c25f06", w: "#ffffff", b: "#8a3a04" };

export function Pixel({ g, cor }: { g: string[]; cor?: string }) {
  return (
    <svg viewBox={`0 0 ${g[0].length} ${g.length}`} shapeRendering="crispEdges" aria-hidden>
      {g.flatMap((l, y) => [...l].map((c, x) => c !== "." && <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={cor ?? COR[c]} />))}
    </svg>
  );
}
