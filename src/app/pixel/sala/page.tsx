"use client";
// Prévia da sala "Antes do apito" com a Prancheta do técnico (sem login, dados de mentira).
import { MatchLobby } from "@/components/match/MatchLobby";
import type { ClubLite, MatchLobbyState } from "@/lib/game/match";
import type { Appearance, KitDesign } from "@/lib/game/pixel";
import type { Player } from "@/lib/game/types";
import type { Position } from "@/lib/game/attributes";

const K = (p: string, s: string, shorts?: string) => ({ primary: p, secondary: s, shorts, pattern: "liso" }) as unknown as KitDesign;
const club = (id: string, name: string, tag: string, p: string, s: string): ClubLite =>
  ({ id, name, short_name: name, tag, colors: { primary: p, secondary: s }, crest_path: null, crest_url: null, crest_version: 0, crest_design: null, kind: "amigos", division_id: null });
const HOME = club("h", "Amigos FC", "AMI", "#c8102e", "#ffffff");
const AWAY = club("a", "Rival United", "RIV", "#1d4ed8", "#ffffff");
const HAIRS = ["afro", "curto", "moicano", "topete", "careca", "cacheado", "espetado"] as const;
const NAMES: [string, Position][] = [["Paredão", "GOL"], ["Biel", "ZAG"], ["Toninho", "ZAG"], ["Joãozinho", "MEI"], ["Careca", "VOL"], ["Dudu", "PON"], ["Matador", "ATA"],
  ["Pipoca", "GOL"], ["Zeca", "ZAG"], ["Fumaça", "MEI"], ["Léo Bala", "ATA"]];
const players: Record<string, Player> = Object.fromEntries(NAMES.map(([n, pos], i) => [`p${i}`, {
  id: `p${i}`, nickname: n, position: pos, condition: 100 - i * 4, user_id: i === 3 ? "u1" : null, club_id: "h",
  appearance: { skin: i % 6, hair: HAIRS[i % HAIRS.length], hairColor: i % 4 } as Appearance,
} as unknown as Player]));
const lobby: MatchLobbyState = {
  since: new Date(Date.now() - 25000).toISOString(), wait: 90, starts_at: new Date(Date.now() + 30000).toISOString(), ready: ["u2"],
  humans: [{ user: "u1", player: "p3", name: "Joãozinho", club: "h", coach: true }, { user: "u2", player: "x", name: "Rafa", club: "a", coach: false }],
};

export default function PreviaSala() {
  return (
    <main className="mx-auto max-w-5xl p-3">
      <section className="panel overflow-hidden">
        <MatchLobby matchId="x" lobby={lobby} home={HOME} away={AWAY} userId="u1" coachClub="h"
          lineups={[{ club_id: "h", formation: "2-3-1", starters: ["p0", "p1", "p2", "p3", "p4", "p5", "p6"], bench: ["p7", "p8", "p9", "p10"] }]}
          players={players} kits={{ h: K("#c8102e", "#ffffff", "#ffffff"), "h:gk": K("#16a34a", "#0b0d14") }}
          styles={{ home: "eq", away: "of" }} offset={0} onChanged={() => {}} />
      </section>
    </main>
  );
}
