"use client";
// Cidade compartilhada: todo humano do mesmo save aparece no mapa. Quem está na cidade manda a posição
// ao vivo (Supabase Realtime, sem gravar nada no banco); quem está fora passeia como NPC.
import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useLive } from "@/components/layout/GameProvider";
import { supabase } from "@/lib/supabase/client";

type Humano = { id: string; nickname: string; appearance: Record<string, unknown> | null; clubs: { colors: { primary?: string; secondary?: string } | null } | null };

export function useCidadeOnline(frame: RefObject<HTMLIFrameElement | null>, worldId: string | undefined, meId: string | undefined) {
  const live = useLive("jogadores");
  const gente = useRef<unknown[]>([]);
  const online = useRef<string[]>([]);
  const canal = useRef<RealtimeChannel | null>(null);
  const send = useCallback((msg: unknown) => frame.current?.contentWindow?.postMessage(msg, location.origin), [frame]);
  const mandarGente = useCallback(() => { send({ type: "theclub:gente", gente: gente.current }); send({ type: "theclub:online", ids: online.current }); }, [send]);

  useEffect(() => {   // quem são os humanos do save
    if (!worldId || !meId) return;
    let vivo = true;
    void supabase().from("players").select("id,nickname,appearance,clubs(colors)").eq("world_id", worldId).not("user_id", "is", null).neq("id", meId).then(({ data }) => {
      if (!vivo) return;
      gente.current = ((data ?? []) as unknown as Humano[]).map((p) => ({ id: p.id, nome: p.nickname, ap: p.appearance ?? {}, cores: p.clubs?.colors ?? null }));
      mandarGente();
    });
    return () => { vivo = false; };
  }, [worldId, meId, live, mandarGente]);

  useEffect(() => {
    if (!worldId || !meId) return;
    const sb = supabase();
    const ch = sb.channel(`cidade-${worldId}`, { config: { presence: { key: meId }, broadcast: { self: false } } });
    ch.on("presence", { event: "sync" }, () => { online.current = Object.keys(ch.presenceState()).filter((id) => id !== meId); send({ type: "theclub:online", ids: online.current }); })
      .on("broadcast", { event: "pos" }, ({ payload }) => send({ type: "theclub:pos", p: payload }))
      .on("broadcast", { event: "poker" }, ({ payload }) => send({ type: "theclub:poker", p: payload }))   // mesa de pôquer mudou (quem avisa é o banco)
      .subscribe((status) => { if (status === "SUBSCRIBED") void ch.track({}); });
    canal.current = ch;
    return () => { canal.current = null; online.current = []; void sb.removeChannel(ch); };
  }, [worldId, meId, send]);

  useEffect(() => {   // a cidade avisa onde você está; só vai pra rede se tem mais alguém lá
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === "theclub:pronto") mandarGente();
      if (e.data?.type === "theclub:eu" && online.current.length) void canal.current?.send({ type: "broadcast", event: "pos", payload: { ...e.data.p, id: meId } });
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, [frame, meId, mandarGente]);
}
