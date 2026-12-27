"use client";
// Votação pra passar o dia (save com 2 ou mais jogadores): quem está no site conta como online.
// O calendário e a cidade usam a mesma consulta (uma só por aba), pra não pesar no banco.
import { useCallback, useEffect, useState } from "react";
import { useGameMaybe, useLive } from "@/components/layout/GameProvider";
import { errMsg, supabase } from "@/lib/supabase/client";

/** voto pra ir até o dia do próximo jogo: o servidor para sozinho quando chega nele (no máximo 14 dias por vez) */
export const DIA_DE_JOGO = 14;
export type Voto = 1 | typeof DIA_DE_JOGO;

export type Votacao = { humanos: number; online: number; votos: number; meu: number | null; nomes: string[]; passou: number; aviso: string | null; /** hoje tem jogo de alguém do save */ hoje?: boolean;
  /** meu jogo no ar agora; sala = antes do apito; entrar = acabou de abrir, dá pra levar todo mundo direto */ jogo?: string | null; sala?: boolean; entrar?: boolean };

/** cada jogo puxa a pessoa pra dentro uma vez só: quem sair não é puxado de volta */
export function puxarPraSala(id: string) {
  try { if (sessionStorage.getItem("sala_jogo") === id) return false; sessionStorage.setItem("sala_jogo", id); } catch { /* sem armazenamento */ }
  return true;
}

const SOZINHO = 60000;   // save de um jogador só: não tem votação
const CALMO = 20000;     // o banco considera online quem apareceu nos últimos 40 s
const VOTANDO = 5000;    // com voto em andamento, atualiza mais rápido
const ouvintes = new Set<(v: Votacao | null) => void>();
let ultima = 0;          // quando foi a última consulta
let ultimo: Votacao | null = null;
let emCurso: Promise<string | null> | null = null;

async function chamar(voto: 0 | Voto | null, refresh?: () => Promise<void>): Promise<string | null> {
  ultima = Date.now();
  const { data, error } = await supabase().rpc("dia_votacao", { p_voto: voto });
  if (error) return voto === null ? null : errMsg(error);
  ultimo = data as Votacao | null;
  ouvintes.forEach((f) => f(ultimo));
  if (ultimo?.passou) await refresh?.();
  return ultimo?.aviso ?? null;
}

export function useVotacao() {
  const g = useGameMaybe();
  const meId = g?.me?.id, dia = g?.world?.game_date, refresh = g?.refresh;
  const live = useLive("mundo");
  const [v, setV] = useState<Votacao | null>(null);
  const votar = useCallback((voto: 0 | Voto | null) => {
    if (voto !== null) return chamar(voto, refresh);
    emCurso ??= chamar(null, refresh).finally(() => { emCurso = null; });   // consulta simples: aproveita a que já está indo
    return emCurso;
  }, [refresh]);
  useEffect(() => {
    if (!meId) return;
    ouvintes.add(setV);
    void Promise.resolve().then(() => votar(null));
    const t = setInterval(() => {
      const espera = ultimo && ultimo.votos > 0 ? VOTANDO : ultimo && ultimo.humanos < 2 ? SOZINHO : CALMO;
      if (Date.now() - ultima >= espera - 500) void votar(null);
    }, VOTANDO);
    return () => { ouvintes.delete(setV); clearInterval(t); };
  }, [meId, dia, live, votar]);
  return { v, votar };
}
