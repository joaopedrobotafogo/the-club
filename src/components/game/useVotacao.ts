"use client";
// Votação pra passar o dia (save com 2 ou mais jogadores): quem está no site conta como online.
import { useCallback, useEffect, useState } from "react";
import { useGameMaybe, useLive } from "@/components/layout/GameProvider";
import { errMsg, supabase } from "@/lib/supabase/client";

export type Votacao = { humanos: number; online: number; votos: number; meu: 1 | 3 | null; nomes: string[]; passou: number; aviso: string | null; rodada_votos?: number; rodada_meu?: boolean };

export function useVotacao() {
  const g = useGameMaybe();
  const meId = g?.me?.id, dia = g?.world?.game_date, refresh = g?.refresh;
  const live = useLive("mundo");
  const [v, setV] = useState<Votacao | null>(null);
  const votar = useCallback(async (voto: 0 | 1 | 3 | null) => {
    const { data, error } = await supabase().rpc("dia_votacao", { p_voto: voto });
    if (error) return voto === null ? null : errMsg(error);
    const r = data as Votacao | null;
    setV(r);
    if (r?.passou) await refresh?.();
    return r?.aviso ?? null;
  }, [refresh]);
  useEffect(() => {
    if (!meId) return;
    void Promise.resolve().then(() => votar(null));
    const t = setInterval(() => void votar(null), 5000);
    return () => clearInterval(t);
  }, [meId, dia, live, votar]);
  return { v, votar };
}
