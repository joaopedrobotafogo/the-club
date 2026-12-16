"use client";
import { useLive } from "@/components/layout/GameProvider";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Crown, Star, Bot, UserRound, Shield, BarChart3 } from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { PlayerFace } from "@/components/player/PlayerFace";
import { Crest } from "./Crest";
import { KitShirt } from "./KitShirt";
import { Ovr } from "@/components/ui/bits";
import { brl, COACH_PERSONALITIES, POSITIONS, ROLE_LABEL } from "@/lib/game/attributes";
import type { Club, ClubRole, Coach, Division, Kit, Player } from "@/lib/game/types";

export type ClubData = { club: Club; division: Division | null; players: Player[]; kits: Kit[]; roles: ClubRole[]; coach: Coach | null };

export async function loadClub(id: string): Promise<ClubData | null> {
  const sb = supabase();
  const { data: club } = await sb.from("clubs").select("*").eq("id", id).maybeSingle();
  if (!club) return null;
  const [pl, k, r, co, dv] = await Promise.all([
    sb.from("players").select("*").eq("club_id", id),
    sb.from("club_kits").select("*").eq("club_id", id),
    sb.from("club_roles").select("*").eq("club_id", id).is("ended_at", null),
    sb.from("coaches").select("*").eq("club_id", id).eq("status", "ativo").maybeSingle(),
    club.division_id ? sb.from("divisions").select("*").eq("id", club.division_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const order = POSITIONS.map((p) => p.id);
  // treinador (personagem técnico) não é do elenco: aparece só na comissão técnica
  const players = (pl.data ?? []).filter((p: Player) => p.career !== "treinador").sort((a: Player, b: Player) => order.indexOf(a.position) - order.indexOf(b.position) || b.overall - a.overall);
  return { club, division: dv.data, players, kits: k.data ?? [], roles: r.data ?? [], coach: co.data };
}

export function useClub(id: string | null | undefined) {
  const [data, setData] = useState<ClubData | null>(null);
  const live = useLive("clube", "clubes", "jogadores", "escalacao");
  const reload = useCallback(async () => { if (id) setData(await loadClub(id)); }, [id, live]);
  useEffect(() => { reload(); }, [reload]);
  return { data, reload };
}

export function ClubHeader({ d, actions }: { d: ClubData; actions?: React.ReactNode }) {
  const { club, division } = d;
  const avg = d.players.length ? Math.round(d.players.slice().sort((a, b) => b.overall - a.overall).slice(0, 7).reduce((s, p) => s + p.overall, 0) / Math.min(7, d.players.length)) : 0;
  return (
    <section className="panel relative overflow-hidden">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-20 blur-3xl" style={{ background: club.colors.primary }} />
      <div className="relative flex flex-col sm:flex-row">
        <div className="flex flex-1 flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="grid h-28 w-28 shrink-0 place-items-center rounded-2xl p-[2px] shadow-[0_10px_24px_-10px_#000]" style={{ background: "linear-gradient(160deg,#f3d48a,#b8862d 45%,#e3b458 75%,#8a6420)" }}>
            <div className="grid h-full w-full place-items-center rounded-[14px]" style={{ background: `radial-gradient(70% 70% at 50% 35%, ${club.colors.primary}55, #10182a)` }}>
              <Crest club={club} size={84} className="drop-shadow-[0_4px_6px_#0009]" />
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="title-caps text-3xl leading-tight sm:text-[2.6rem]">{club.name}</h1>
              <span className="chip border-line2 bg-white/5 text-chalk">{club.tag}</span>
              {club.kind === "usuario" ? <span className="chip border-transparent bg-grass text-[#062612]">Clube dos jogadores</span> : <span className="chip border-transparent bg-blue text-ink">Profissional</span>}
            </div>
            <p className="mt-1.5 text-[15px] italic text-chalk/75">
              {[club.nickname && `"${club.nickname}"`, [club.city, club.state].filter(Boolean).join(" - "), club.founded_year && `desde ${club.founded_year}`].filter(Boolean).join(" • ")}
            </p>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <span className="chip border-transparent bg-gradient-to-b from-[#f0c96f] to-gold text-[#2b1d00]">{division?.name ?? (club.status === "aguardando" ? "Entra na próxima temporada" : "Fora das séries")}</span>
              <span className="chip chip-gold">Força {avg}</span>
              <span className="chip chip-gold">Caixa {brl(club.budget)}</span>
              <span className="chip chip-gold">Torcida {club.fans.toLocaleString("pt-BR")}</span>
              {club.stadium && <span className="chip chip-gold">🏟 {club.stadium}</span>}
            </div>
          </div>
        </div>
        {actions && <div className="flex items-center border-t border-line p-4 sm:border-l sm:border-t-0 sm:px-7">{actions}</div>}
      </div>
    </section>
  );
}

const POS_ORDER = ["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"];

const avgOf = (p: Player, keys: string[]) => {
  const a = p.attrs as unknown as Record<string, number>;
  const v = keys.map((k) => a?.[k]).filter((x): x is number => typeof x === "number");
  return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : 0;
};

export function Squad({ d, meId }: { d: ClubData; meId?: string }) {
  const kit = d.kits.find((k) => k.kind === "titular")?.design;
  const gk = d.kits.find((k) => k.kind === "goleiro")?.design;
  const roleOf = (pid: string) => d.roles.filter((r) => r.player_id === pid).map((r) => r.role);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {[...d.players].sort((a, b) => POS_ORDER.indexOf(a.position) - POS_ORDER.indexOf(b.position) || b.overall - a.overall).map((p) => {
        const roles = roleOf(p.id);
        const def = p.position === "GOL" ? avgOf(p, ["reflexos", "elasticidade", "saida_gol"]) : avgOf(p, ["marcacao", "desarme", "posicionamento"]);
        const atk = avgOf(p, ["chute", "precisao", "passe_curto", "controle", "conducao"]);
        return (
          <div key={p.id} className={`card-gold transition duration-200 hover:-translate-y-1 ${p.id === meId ? "ring-2 ring-grass ring-offset-2 ring-offset-bg" : ""}`}>
            <div className="card-in flex flex-col p-3 sm:p-3.5">
              <div className="flex items-start justify-between">
                <Ovr value={p.overall} size="md" />
                <span className="text-2xl font-bold leading-none text-chalk/90 sm:text-[1.7rem]">{p.shirt_number ?? "—"}</span>
              </div>
              <div className="relative -mt-3 flex h-[92px] items-end justify-center">
                {p.photo_url ? (
                  <>
                    <PlayerFace photo={p.photo_url} size={76} />
                    <span className="absolute -bottom-1 right-1"><PixelPlayer appearance={p.appearance} kit={p.position === "GOL" ? gk ?? kit : kit} goalkeeper={p.position === "GOL"} size={30} shadow={false} /></span>
                  </>
                ) : (
                  <PixelPlayer appearance={p.appearance} kit={p.position === "GOL" ? gk ?? kit : kit} goalkeeper={p.position === "GOL"} size={84} />
                )}
              </div>
              <p className="mt-2 truncate text-center text-[17px] font-bold">{p.nickname}</p>
              <p className="text-center text-xs text-muted">{p.position} • {p.age} anos</p>
              <div className="mt-2 flex flex-wrap justify-center gap-1">
                {p.user_id ? <span className="chip border-grass/60 bg-grass/15 px-2 py-0.5 text-[10px] text-grass"><UserRound size={11} /> Humano</span> : p.is_real ? <span className="chip border-blue/60 bg-blue/15 px-2 py-0.5 text-[10px] text-blue">Real</span> : <span className="chip border-line2 bg-white/5 px-2 py-0.5 text-[10px] text-chalk/85"><Bot size={11} /> NPC</span>}
                {roles.includes("presidente") && <span className="chip border-transparent bg-gold px-1.5 py-0.5 text-[10px] text-ink"><Crown size={10} /> Pres</span>}
                {roles.includes("capitao") && <span className="chip border-transparent bg-orange px-1.5 py-0.5 text-[10px] text-ink">C</span>}
                {roles.includes("treinador") && <span className="chip border-transparent bg-blue px-1.5 py-0.5 text-[10px] text-ink"><Star size={10} /> Téc</span>}
                {roles.includes("diretor") && <span className="chip border-transparent bg-red px-1.5 py-0.5 text-[10px] text-ink">Dir</span>}
              </div>
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
                <Shield size={12} className="shrink-0 text-gold" />
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/50" title={`Defesa ${def}`}><span className="block h-full rounded-full bg-gradient-to-r from-gold2 to-gold" style={{ width: `${def}%` }} /></span>
                <span className="h-3 w-3 shrink-0 rotate-45 rounded-[2px] border border-gold/70 bg-gold/20" />
                <BarChart3 size={12} className="shrink-0 text-gold" />
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/50" title={`Ataque ${atk}`}><span className="block h-full rounded-full bg-gradient-to-r from-gold2 to-gold" style={{ width: `${atk}%` }} /></span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Staff({ d }: { d: ClubData }) {
  const nameOf = (r: ClubRole) => d.players.find((p) => p.id === r.player_id)?.nickname ?? (r.coach_id === d.coach?.id ? d.coach?.name : "—");
  const order = ["presidente", "diretor", "treinador", "capitao", "vice_capitao", "comissao"];
  return (
    <div className="space-y-3">
      {d.coach && (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-bg2 p-3">
          <PixelPlayer appearance={d.coach.appearance} kit={{ primary: "#2b2f3a", secondary: "#e5e5e5", pattern: "liso", shorts: "#2b2f3a", socks: "#2b2f3a", trim: "#e5e5e5" }} size={44} shadow={false} />
          <div className="min-w-0 text-sm">
            <p className="font-semibold">{d.coach.name} <span className="chip ml-1 bg-blue px-1.5 py-0 text-[10px] text-ink">{d.coach.is_ai ? "IA" : "HUMANO"}</span></p>
            <p className="text-xs text-muted">{COACH_PERSONALITIES[d.coach.personality]} • {d.coach.preferred_formation} • reputação {d.coach.reputation}</p>
            {d.coach.philosophy && <p className="mt-1 text-xs italic text-chalk/80">&ldquo;{d.coach.philosophy}&rdquo;</p>}
          </div>
        </div>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {order.map((role) => {
          const r = d.roles.find((x) => x.role === role);
          if (!r && role === "comissao") return null;
          return (
            <li key={role} className="flex justify-between rounded-xl bg-bg2 px-3 py-2 text-sm">
              <span className="text-muted">{ROLE_LABEL[role]}</span>
              <span className="font-semibold">{r ? nameOf(r) : <span className="text-muted">vago</span>}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function KitsRow({ d }: { d: ClubData }) {
  const labels: Record<string, string> = { titular: "Titular", reserva: "Reserva", terceiro: "Terceiro", goleiro: "Goleiro" };
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {(["titular", "reserva", "terceiro", "goleiro"] as const).map((k) => {
        const kit = d.kits.find((x) => x.kind === k)?.design;
        if (!kit) return null;
        return (
          <div key={k} className="rounded-md border-2 border-line bg-bg2 p-2 text-center">
            <div className="flex justify-center"><KitShirt kit={kit} club={d.club} size={110} /></div>
            <p className="text-xs text-muted">{labels[k]}</p>
          </div>
        );
      })}
    </div>
  );
}

export function ClubLink({ club, children }: { club: { id: string }; children: React.ReactNode }) {
  return <Link href={`/jogo/clubes/${club.id}`} className="hover:underline">{children}</Link>;
}
