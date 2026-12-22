"use client";
// Consultas que várias telas pedem ao mesmo tempo: faz uma só e reparte, pra não pesar no banco.
import { supabase } from "@/lib/supabase/client";

/** aba escondida não precisa ficar consultando o banco */
export const abaEscondida = () => typeof document !== "undefined" && document.hidden;

let tickEm = 0;
/** encerra partidas esquecidas no ar; no máximo 1x por minuto em cada aba */
export async function worldTick() {
  if (Date.now() - tickEm < 60_000) return;
  tickEm = Date.now();
  await supabase().rpc("world_tick");
}

let calEmCurso: Promise<{ data: unknown; error: unknown }> | null = null;
/** calendário: quem pedir enquanto a consulta está indo aproveita a mesma resposta */
export function buscarCalendario() {
  calEmCurso ??= Promise.resolve(supabase().rpc("game_calendar"))
    .then(({ data, error }) => ({ data: data as unknown, error: error as unknown }))
    .finally(() => { calEmCurso = null; });
  return calEmCurso;
}
