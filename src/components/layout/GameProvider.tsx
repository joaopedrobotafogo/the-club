"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase/client";
import { setGameToday } from "@/lib/game/match";
import type { Club, ClubRole, Coach, Division, Kit, Player, Season, World } from "@/lib/game/types";

type GameState = {
  loading: boolean;
  user: User | null;
  world: World | null;
  season: Season | null;
  me: Player | null;
  club: Club | null;
  division: Division | null;
  kits: Kit[];
  roles: ClubRole[];       // cargos ativos do clube
  myRoles: string[];       // meus cargos
  coach: Coach | null;
  refresh: () => Promise<void>;
};

const Ctx = createContext<GameState | null>(null);

/** Tempo real: assuntos que o banco avisa quando algo muda no save */
export type LiveTopic = "mundo" | "jogadores" | "clubes" | "clube" | "escalacao" | "jogos" | "tabela" | "noticias" | "mercado" | "treino" | "dia" | "social" | "chat";
const LiveCtx = createContext<Record<string, number>>({});
/** Número que muda quando um dos assuntos muda no save: ponha nas dependências do efeito que carrega a tela. */
export function useLive(...topics: LiveTopic[]) {
  const v = useContext(LiveCtx);
  return topics.length ? topics.reduce((t, k) => t + (v[k] ?? 0), 0) : Object.values(v).reduce((t, n) => t + n, 0);
}
/** igual ao useGame, mas sem erro fora do provedor (prévias sem login) */
export const useGameMaybe = () => useContext(Ctx);
export const useGame = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useGame fora do GameProvider");
  return v;
};

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<Omit<GameState, "refresh">>({
    loading: true, user: null, world: null, season: null, me: null, club: null, division: null, kits: [], roles: [], myRoles: [], coach: null,
  });

  const refresh = useCallback(async () => {
    const sb = supabase();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setS((p) => ({ ...p, loading: false, user: null })); return; }
    // mundo atual = save ativo da conta
    const { data: wid } = await sb.rpc("current_world_id");
    // conta sem save escolhido fica sem mundo (vai pra "Meus saves"), nunca cai no Mundo 1
    const { data: world } = wid ? await sb.from("worlds").select("*").eq("id", wid as string).maybeSingle() : { data: null };
    setGameToday(world?.game_date ?? null);
    const [{ data: season }, { data: me }] = await Promise.all([
      world?.current_season_id ? sb.from("seasons").select("*").eq("id", world.current_season_id).maybeSingle() : Promise.resolve({ data: null }),
      world ? sb.from("players").select("*").eq("user_id", user.id).eq("world_id", world.id).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    let club: Club | null = null, division: Division | null = null, kits: Kit[] = [], roles: ClubRole[] = [], coach: Coach | null = null;
    if (me?.club_id) {
      const [c, k, r, co] = await Promise.all([
        sb.from("clubs").select("*").eq("id", me.club_id).maybeSingle(),
        sb.from("club_kits").select("*").eq("club_id", me.club_id),
        sb.from("club_roles").select("*").eq("club_id", me.club_id).is("ended_at", null),
        sb.from("coaches").select("*").eq("club_id", me.club_id).eq("status", "ativo").maybeSingle(),
      ]);
      club = c.data; kits = k.data ?? []; roles = r.data ?? []; coach = co.data;
      if (club?.division_id) division = (await sb.from("divisions").select("*").eq("id", club.division_id).maybeSingle()).data;
    }
    const held = me ? roles.filter((r) => r.player_id === me.id).map((r) => r.role) : [];
    // o presidente pode tudo no clube: vale também como diretor e treinador
    const myRoles = held.includes("presidente") ? [...new Set([...held, "diretor", "treinador"])] : held;
    const next = { loading: false, user, world, season, me, club, division, kits, roles, myRoles, coach };
    // nada mudou? mantém o mesmo objeto e as telas não se redesenham à toa
    setS((p) => (JSON.stringify(p) === JSON.stringify(next) ? p : next));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(refresh);
    const { data: sub } = supabase().auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT" || ev === "SIGNED_IN") refresh(); });
    return () => sub.subscription.unsubscribe();
  }, [refresh]);

  // escuta os pulsos do save: cada tela recarrega o que mudou; o topo (eu, clube, data) também
  const [live, setLive] = useState<Record<string, number>>({});
  const pend = useRef<Set<string>>(new Set());
  const flushT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refEm = useRef(0);   // quando a recarga do topo está marcada
  const worldId = s.world?.id ?? null, myClub = s.club?.id ?? null;
  useEffect(() => {
    if (!worldId || !s.user) return;
    const sb = supabase();
    const ch = sb.channel(`save-${worldId}`)
      .on("broadcast", { event: "pulso" }, (msg) => {   // enviado pelo banco (live_emit); não usa postgres_changes, que pesava no banco
        const row = msg.payload as { topic: string; club_id: string | null };
        if (row.club_id && row.club_id !== myClub) return;   // assunto de outro clube
        pend.current.add(row.topic);
        if (!flushT.current) flushT.current = setTimeout(() => {
          const t = [...pend.current]; pend.current.clear(); flushT.current = null;
          setLive((v) => { const n = { ...v }; for (const k of t) n[k] = (n[k] ?? 0) + 1; return n; });
        }, 700);
        if (["mundo", "clubes", "clube", "jogadores"].includes(row.topic)) {
          // data e cargos: logo; jogadores e clubes mudam o tempo todo (rodada, mercado): no máximo a cada 6 s
          const espera = row.topic === "mundo" || row.topic === "clube" ? 1500 : 6000, em = Date.now() + espera;
          if (refT.current && refEm.current <= em) return;
          if (refT.current) clearTimeout(refT.current);
          refEm.current = em;
          refT.current = setTimeout(() => { refT.current = null; void refresh(); }, espera);
        }
      })
      .subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [worldId, myClub, s.user, refresh]);
  useEffect(() => () => { if (flushT.current) clearTimeout(flushT.current); if (refT.current) clearTimeout(refT.current); }, []);

  // valor estável: os pulsos ao vivo (live) não redesenham quem só usa useGame
  const value = useMemo(() => ({ ...s, refresh }), [s, refresh]);
  return <Ctx.Provider value={value}><LiveCtx.Provider value={live}>{children}</LiveCtx.Provider></Ctx.Provider>;
}

export function homeKit(kits: Kit[], kind: Kit["kind"] = "titular") {
  return kits.find((k) => k.kind === kind)?.design ?? null;
}
