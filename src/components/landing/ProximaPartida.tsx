"use client";
// Escudos da próxima partida do jogador nas laterais da página inicial: mandante à esquerda, visitante à direita.
// Sem conta aberta, sem clube ou sem jogo marcado não aparece nada.
import { useEffect, useState } from "react";
import { Crest } from "@/components/club/Crest";
import { loadClubs, type ClubLite } from "@/lib/game/match";
import { supabase } from "@/lib/supabase/client";

async function buscar(): Promise<[ClubLite, ClubLite] | null> {
  const sb = supabase();
  const { data: { session } } = await sb.auth.getSession();   // lê do navegador: visitante sem conta não gasta nenhuma consulta
  if (!session) return null;
  const { data: wid } = await sb.rpc("current_world_id");
  if (!wid) return null;
  const [{ data: world }, { data: me }] = await Promise.all([
    sb.from("worlds").select("current_season_id").eq("id", wid as string).maybeSingle(),
    sb.from("players").select("club_id").eq("user_id", session.user.id).eq("world_id", wid as string).maybeSingle(),
  ]);
  if (!world?.current_season_id || !me?.club_id) return null;
  // mesma regra do cartão "próximo jogo" da carreira (NextMatch): o jogo ao vivo vem antes do agendado
  const { data: m } = await sb.from("matches").select("home_club_id, away_club_id").eq("season_id", world.current_season_id).in("status", ["ao_vivo", "agendada"])
    .or(`home_club_id.eq.${me.club_id},away_club_id.eq.${me.club_id}`).order("status", { ascending: true }).order("scheduled_at").limit(1).maybeSingle();
  if (!m) return null;
  const clubs = await loadClubs([m.home_club_id, m.away_club_id]), casa = clubs[m.home_club_id], fora = clubs[m.away_club_id];
  return casa && fora ? [casa, fora] : null;
}

export function ProximaPartida() {
  const [times, setTimes] = useState<[ClubLite, ClubLite] | null>(null);
  useEffect(() => {
    let vivo = true;
    buscar().then((t) => { if (vivo) setTimes(t); }).catch(() => { /* sem internet ou sessão vencida: laterais vazias */ });
    return () => { vivo = false; };
  }, []);
  if (!times) return null;
  return (
    <section className="lp-duelo" aria-label={`Próxima partida: ${times[0].name} em casa contra ${times[1].name}`}>
      {times.map((c, i) => (
        <div key={c.id} className={i ? "lp-time lp-fora" : "lp-time lp-casa"}>
          <Crest club={c} size={240} />
          <p>{c.short_name || c.name}</p>
          <span>{i ? "Fora" : "Casa"}</span>
        </div>
      ))}
    </section>
  );
}
