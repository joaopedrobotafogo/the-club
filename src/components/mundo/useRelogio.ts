"use client";
// Relógio da cidade (tempo real, cada jogador no seu ritmo): a cidade anda o relógio sozinha; a cada 30 s confere com o banco.
import { useCallback, useEffect, type RefObject } from "react";
import { useLive } from "@/components/layout/GameProvider";
import { supabase } from "@/lib/supabase/client";

export function useRelogio(frame: RefObject<HTMLIFrameElement | null>, meId: string | undefined) {
  const live = useLive("mundo", "dia", "treino");
  const atualizar = useCallback(async () => {
    const { data, error } = await supabase().rpc("mundo_relogio");
    if (!error && data) frame.current?.contentWindow?.postMessage({ type: "theclub:relogio", r: data }, location.origin);
  }, [frame]);
  useEffect(() => {
    if (!meId) return;
    void Promise.resolve().then(atualizar);
    const t = setInterval(() => void atualizar(), 30000);
    return () => clearInterval(t);
  }, [meId, live, atualizar]);
  return atualizar;
}
