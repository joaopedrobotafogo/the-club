// Gera o JSON dos lances (mesmas decisões do treino) para o motor de partidas no banco
import { DRILLS } from "../src/lib/game/lances.ts";
const out: Record<string, unknown> = {};
for (const d of DRILLS) out[d.id] = { situations: d.situations, pool: d.pool };
console.log(JSON.stringify(out));
