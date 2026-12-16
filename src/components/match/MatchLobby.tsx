"use client";
// Sala do jogo: antes do apito cada amigo do jogo clica "Pronto". O técnico escolhe antes
// formação, estilo e titulares. Com todos prontos a bola rola na hora; com 2 ou mais prontos
// corre um relógio de 15 s e quem não está online joga com a IA. Com 1 só pronto, depois de 90 s
// o técnico pode começar sem esperar.
import { useEffect, useState } from "react";
import { Check, Clock, Hourglass, Play, Whistle } from "lucide-react";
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
  const users = [...new Set(lobby.humans.map((h) => h.user))];
  const missing = users.filter((u) => !ready.has(u)).length;
  const waited = now ? Math.max(0, Math.floor((now + offset - Date.parse(lobby.since)) / 1000)) : 0;
  const left = lobby.starts_at && now ? Math.min(15, Math.max(0, Math.ceil((Date.parse(lobby.starts_at) - now - offset) / 1000))) : null;
  const canForce = waited >= lobby.wait;
  const noCoach = !lobby.humans.some((h) => h.coach);
  const mayForce = !!coachClub || (noCoach && meIn);
  const myLineup = coachClub ? lineups.find((l) => l.club_id === coachClub) : null;
  const myStyle: TeamStyle = coachClub && styles ? (coachClub === home.id ? styles.home : styles.away) : "eq";

  async function pronto(on: boolean) {
    setBusy(true); setErr(null);
    const { error } = await supabase().rpc("acao_pronto", { p_match: matchId, p_on: on });
    setBusy(false);
    if (error) setErr(errMsg(error)); else onChanged();
  }
  async function forcar() {
    setBusy(true); setErr(null);
    const { error } = await supabase().rpc("acao_comecar_ja", { p_match: matchId });
    setBusy(false);
    if (error) setErr(errMsg(error)); else onChanged();
  }

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Whistle size={20} className="text-gold" />
        <p className="font-pixel text-xl leading-none">Antes do apito</p>
        <span className="text-xs text-muted">com 2 pessoas prontas, o jogo começa em 15 segundos</span>
        <span className="ml-auto flex items-center gap-1 text-xs text-muted"><Clock size={13} /> {Math.floor(waited / 60)}:{String(waited % 60).padStart(2, "0")}</span>
      </div>

      {left !== null && (
        <div role="timer" className="flex items-center gap-3 rounded-lg border-2 border-gold bg-gold/10 p-3">
          <span className="font-jersey w-14 text-center text-5xl leading-none text-gold">{left}</span>
          <div className="min-w-0">
            <p className="font-pixel text-lg leading-tight">{left > 0 ? "A partida vai começar" : "Rola a bola!"}</p>
            <p className="text-xs text-muted">Quem não estiver online vira bot e pode assumir o jogador quando entrar.</p>
          </div>
        </div>
      )}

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
                      {ready.has(h.user) ? <Check size={15} className="text-grass" /> : <Hourglass size={15} className="blink text-gold" />}
                      <span className={`min-w-0 flex-1 truncate ${h.user === userId ? "font-bold text-gold" : ""}`}>{h.name}</span>
                      <span className="text-[11px] text-muted">{h.coach ? "técnico" : "jogador"}</span>
                      <span className={`text-[11px] font-bold ${ready.has(h.user) ? "text-grass" : "text-muted"}`}>{ready.has(h.user) ? "Pronto" : "esperando"}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      {myLineup && <TeamTactics matchId={matchId} lineup={myLineup} players={players} kits={kits} style={myStyle} phase="lobby" onChanged={onChanged} />}

      <div className="flex flex-wrap items-center gap-2">
        {meIn ? (
          iReady
            ? <button disabled={busy} onClick={() => pronto(false)} className="btn btn-ghost"><Check size={16} className="text-grass" /> Você está pronto (desfazer)</button>
            : <button disabled={busy} onClick={() => pronto(true)} className="btn btn-gold"><Play size={16} /> {coachClub ? "Time escolhido: estou pronto" : "Estou pronto"}</button>
        ) : <p className="text-sm text-muted">Você está assistindo. O jogo começa quando os jogadores ficarem prontos.</p>}
        <span className="text-xs text-muted">{missing === 0 ? "Todos prontos!" : missing === 1 ? "Falta 1 pessoa ficar pronta." : `Faltam ${missing} pessoas ficarem prontas.`}</span>
        {mayForce && missing > 0 && left === null && (
          <button disabled={busy || !canForce} onClick={forcar} className="btn btn-ghost ml-auto !min-h-9 text-xs"
            title="Quem não ficou pronto entra com a IA e pode assumir o jogador depois">
            {canForce ? "Começar sem esperar" : `Começar sem esperar (em ${lobby.wait - waited}s)`}
          </button>
        )}
      </div>
      {err && <p className="text-sm text-red">{err}</p>}
    </div>
  );
}
