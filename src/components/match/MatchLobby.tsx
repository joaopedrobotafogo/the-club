"use client";
// Sala do jogo: antes do apito corre um relógio de 30 s e a partida começa sozinha, sem ninguém clicar em nada.
// Quem quiser toca em "Jogar já" (com todos os que estão online tocando, começa na hora). O técnico pode mexer
// no time e pedir mais 30 s. Quem não está online joga com a IA até entrar.
import { useEffect, useState } from "react";
import { Check, Play, Timer, Whistle } from "lucide-react";
import { errMsg, supabase } from "@/lib/supabase/client";
import { Crest } from "@/components/club/Crest";
import { TeamTactics, type TeamStyle } from "@/components/match/TeamTactics";
import type { ClubLite, MatchLobbyState } from "@/lib/game/match";
import type { KitDesign } from "@/lib/game/pixel";
import type { Player } from "@/lib/game/types";

type Lineup = { club_id: string; formation: string; starters: string[]; bench: string[]; slots?: string[] | null; tactic?: { subs?: unknown[] } | null };

export function MatchLobby({ matchId, lobby, home, away, userId, coachClub, lineups, players, kits, styles, offset, onChanged }: {
  matchId: string; lobby: MatchLobbyState; home: ClubLite; away: ClubLite; userId: string | null;
  /** clube que eu treino nesse jogo (null = não sou técnico aqui) */
  coachClub: string | null;
  lineups: Lineup[]; players: Record<string, Player>; kits: Record<string, KitDesign>;
  styles: { home: TeamStyle; away: TeamStyle } | null; offset: number; onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const t0 = setTimeout(tick, 0), t = setInterval(tick, 250);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, []);
  const ready = new Set(lobby.ready);
  const meIn = !!userId && lobby.humans.some((h) => h.user === userId);
  const iReady = !!userId && ready.has(userId);
  const left = lobby.starts_at && now ? Math.max(0, Math.ceil((Date.parse(lobby.starts_at) - now - offset) / 1000)) : null;
  const myLineup = coachClub ? lineups.find((l) => l.club_id === coachClub) : null;
  const myStyle: TeamStyle = coachClub && styles ? (coachClub === home.id ? styles.home : styles.away) : "eq";

  async function pronto(on: boolean) {
    setBusy(true); setErr(null);
    const { error } = await supabase().rpc("acao_pronto", { p_match: matchId, p_on: on });
    setBusy(false);
    if (error) setErr(errMsg(error)); else onChanged();
  }
  async function maisTempo() {
    setBusy(true); setErr(null);
    const { error } = await supabase().rpc("acao_mais_tempo", { p_match: matchId });
    setBusy(false);
    if (error) setErr(errMsg(error)); else onChanged();
  }

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-gold bg-gold/10 p-3">
        <span role="timer" className="font-jersey w-14 text-center text-5xl leading-none text-gold">{left ?? "…"}</span>
        <div className="min-w-0 flex-1 basis-40">
          <p className="font-pixel flex items-center gap-1.5 text-lg leading-tight"><Whistle size={18} className="text-gold" /> {left === 0 ? "Rola a bola!" : "O jogo começa sozinho"}</p>
          <p className="text-xs text-muted">{meIn ? "Não precisa clicar em nada. Quem não estiver online joga com a IA até entrar." : "Você está assistindo."}</p>
        </div>
        <div className="flex gap-2">
          {coachClub && <button disabled={busy} onClick={maisTempo} className="btn btn-ghost !px-3 text-sm" title="Mais tempo pra mexer no time"><Timer size={16} /> +30 s</button>}
          {meIn && (iReady
            ? <button disabled={busy} onClick={() => pronto(false)} className="btn btn-ghost !px-3 text-sm"><Check size={16} className="text-grass" /> Esperando os outros</button>
            : <button disabled={busy} onClick={() => pronto(true)} className="btn btn-gold !px-4 text-sm"><Play size={16} /> Jogar já</button>)}
        </div>
      </div>
      {err && <p className="text-sm text-red">{err}</p>}

      <div className="grid gap-2 sm:grid-cols-2">
        {[home, away].map((c) => {
          const hs = lobby.humans.filter((h) => h.club === c.id);
          return (
            <div key={c.id} className="rounded-lg border-2 border-ink bg-bg2 p-2.5">
              <div className="mb-1.5 flex items-center gap-2"><Crest club={c} size={22} /><p className="font-pixel truncate">{c.short_name}</p></div>
              {hs.length === 0 ? <p className="text-xs text-muted">Só jogadores da IA.</p> : (
                <ul className="space-y-1">
                  {hs.map((h) => (
                    <li key={h.player} className="flex items-center gap-2 text-sm">
                      <Check size={15} className={ready.has(h.user) ? "text-grass" : "opacity-20"} />
                      <span className={`min-w-0 flex-1 truncate ${h.user === userId ? "font-bold text-gold" : ""}`}>{h.name}</span>
                      <span className="text-[11px] text-muted">{h.coach ? "técnico" : "jogador"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {myLineup && <TeamTactics matchId={matchId} lineup={myLineup} players={players} kits={kits} style={myStyle} phase="lobby" onChanged={onChanged} />}
    </div>
  );
}
