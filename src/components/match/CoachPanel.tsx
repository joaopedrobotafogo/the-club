"use client";
// Painel do treinador durante o jogo: estatísticas de cada jogador e a nota ao vivo (mesma conta do fim de jogo).
import { useState } from "react";
import { ArrowLeftRight, Megaphone } from "lucide-react";
import { errMsg, supabase } from "@/lib/supabase/client";
import { ClipboardList, ArrowUp, ArrowDown } from "lucide-react";
import { Crest } from "@/components/club/Crest";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import type { ClubLite, MatchEvent, MatchRow } from "@/lib/game/match";
import type { KitDesign } from "@/lib/game/pixel";
import type { Player } from "@/lib/game/types";

type Stat = { player_id: string; club_id: string; goals: number; assists: number; shots: number; tackles: number; saves: number; key_passes: number; yellow?: number; red?: number };
type Lineup = { club_id: string; formation: string; starters: string[]; bench: string[]; slots?: string[] | null; tactic?: { subs?: { out: string; in: string; minute: number }[]; instr?: Record<string, string> } | null };
const INSTR: Record<string, { t: string; cls: string }> = {
  livre: { t: "Livre", cls: "text-muted" }, segura: { t: "Jogue simples", cls: "text-blue" }, coletiva: { t: "Toque pro time", cls: "text-grass" }, ousada: { t: "Arrisque", cls: "text-gold" },
};

/** nota ao vivo: a mesma fórmula do fim de jogo, sem o sorteio */
export function liveRating(s: Stat | undefined, pos: string, scored: number, conceded: number) {
  const st = s ?? { goals: 0, assists: 0, shots: 0, tackles: 0, saves: 0, key_passes: 0, yellow: 0, red: 0 } as Stat;
  const res = Math.sign(scored - conceded);
  const r = 6 + st.goals * 1.1 + st.assists * 0.7 + st.key_passes * 0.25 + st.tackles * 0.35 + st.saves * 0.45 + st.shots * 0.05
    + res * 0.4 - (st.yellow ?? 0) * 0.3 - (st.red ?? 0) * 1.5 - (pos === "GOL" ? 0.35 * conceded : 0);
  return Math.max(3, Math.min(10, r));
}
const noteCls = (n: number) => n >= 8 ? "bg-grass text-ink" : n >= 7 ? "bg-grass/40 text-chalk" : n >= 6 ? "bg-panel2 text-chalk" : n >= 5 ? "bg-gold/40 text-chalk" : "bg-red text-ink";

export function CoachPanel({ clubIds, clubs, lineups, players, stats, events, kits, m, live, onChanged }: {
  clubIds: string[]; clubs: Record<string, ClubLite>; lineups: Lineup[]; players: Record<string, Player>; stats: Stat[];
  events: MatchEvent[]; kits: Record<string, KitDesign>; m: MatchRow;
  /** jogo rolando: libera substituições e instruções */
  live?: boolean; onChanged?: () => void;
}) {
  const [view, setView] = useState(clubIds[0]);
  const [subOut, setSubOut] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const mine = view === clubIds[0];
  const canAct = !!live && mine;
  const [sort, setSort] = useState<"nota" | "pos">("pos");
  const l = lineups.find((x) => x.club_id === view);
  const home = view === m.home_club_id;
  const scored = home ? m.home_goals : m.away_goals, conceded = home ? m.away_goals : m.home_goals;
  const cards = (pid: string, k: string) => events.filter((e) => e.player_id === pid && e.kind === k).length;
  const ORDER = ["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"];
  const rows = (ids: string[]) => ids.map((pid) => players[pid]).filter(Boolean).map((p) => {
    const s = stats.find((x) => x.player_id === p.id);
    const full = { ...(s ?? { player_id: p.id, club_id: view, goals: 0, assists: 0, shots: 0, tackles: 0, saves: 0, key_passes: 0 }), yellow: s?.yellow ?? cards(p.id, "cartao_amarelo"), red: s?.red ?? cards(p.id, "cartao_vermelho") };
    return { p, s: full, nota: liveRating(full, p.position, scored, conceded) };
  });
  const starters = rows(l?.starters ?? []).sort((a, b) => sort === "nota" ? b.nota - a.nota : ORDER.indexOf(a.p.position) - ORDER.indexOf(b.p.position));
  const bench = rows(l?.bench ?? []);
  const tot = starters.reduce((t, r) => ({ g: t.g + r.s.goals, sh: t.sh + r.s.shots, kp: t.kp + r.s.key_passes, tk: t.tk + r.s.tackles, sv: t.sv + r.s.saves }), { g: 0, sh: 0, kp: 0, tk: 0, sv: 0 });
  const best = [...starters].sort((a, b) => b.nota - a.nota)[0], worst = [...starters].sort((a, b) => a.nota - b.nota)[0];
  const avg = starters.length ? starters.reduce((t, r) => t + r.nota, 0) / starters.length : 6;
  const subs = l?.tactic?.subs ?? [];
  const instr = l?.tactic?.instr ?? {};
  async function sub(inId: string) {
    if (!subOut) return;
    const { data, error } = await supabase().rpc("match_sub", { p_match: m.id, p_out: subOut, p_in: inId });
    setSubOut(null);
    if (error) return setMsg({ ok: false, t: errMsg(error) });
    setMsg({ ok: true, t: `Substituição feita: entra ${players[inId]?.nickname}. Restam ${(data as { left: number }).left}.` });
    onChanged?.();
  }
  async function order(pid: string, v: string) {
    const { error } = await supabase().rpc("set_instruction", { p_match: m.id, p_player: pid, p_instr: v });
    if (error) return setMsg({ ok: false, t: errMsg(error) });
    setMsg({ ok: true, t: `${players[pid]?.nickname}: ${INSTR[v].t}` });
    onChanged?.();
  }

  return (
    <section className="panel overflow-hidden !p-0">
      <div className="flex flex-wrap items-center gap-2 border-b-2 border-ink bg-panel2 px-4 py-2.5">
        <ClipboardList className="text-gold" size={20} />
        <h2 className="font-pixel text-lg">Prancheta do treinador</h2>
        <span className="text-[11px] text-muted">só você vê • atualiza durante o jogo</span>
        <div className="ml-auto flex gap-1.5">
          {clubIds.map((cid, i) => (
            <button key={cid} onClick={() => setView(cid)} className={`btn !min-h-8 !px-2.5 text-xs ${view === cid ? "btn-gold" : "btn-ghost"}`}>
              {clubs[cid] && <Crest club={clubs[cid]} size={16} />} {i === 0 ? "Meu time" : clubs[cid]?.short_name ?? "Rival"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-2 p-3 sm:grid-cols-4">
        <div className="rounded-md bg-bg2 p-2"><p className="label">Nota média</p><p className={`mt-0.5 inline-block rounded px-1.5 font-jersey text-2xl ${noteCls(avg)}`}>{avg.toFixed(1)}</p></div>
        <div className="rounded-md bg-bg2 p-2"><p className="label">Chutes • passes-chave</p><p className="font-jersey text-2xl">{tot.sh} • {tot.kp}</p></div>
        <div className="rounded-md bg-bg2 p-2"><p className="label flex items-center gap-1"><ArrowUp size={12} className="text-grass" /> Melhor</p><p className="truncate text-sm font-semibold">{best ? `${best.p.nickname} (${best.nota.toFixed(1)})` : "—"}</p></div>
        <div className="rounded-md bg-bg2 p-2"><p className="label flex items-center gap-1"><ArrowDown size={12} className="text-red" /> Precisa melhorar</p><p className="truncate text-sm font-semibold">{worst ? `${worst.p.nickname} (${worst.nota.toFixed(1)})` : "—"}</p></div>
      </div>

      <div className="overflow-x-auto px-3 pb-3">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase text-muted">
              <th className="py-1.5 font-semibold">Jogador</th>
              <th className="font-semibold">Pos</th>
              <th className="font-semibold">OVR</th>
              <th className="w-24 font-semibold">Fôlego</th>
              <th className="text-center font-semibold" title="Gols">G</th>
              <th className="text-center font-semibold" title="Assistências">A</th>
              <th className="text-center font-semibold" title="Finalizações">Fin</th>
              <th className="text-center font-semibold" title="Passes decisivos">PD</th>
              <th className="text-center font-semibold" title="Desarmes">Des</th>
              <th className="text-center font-semibold" title="Defesas">Def</th>
              <th className="text-center font-semibold" title="Cartões">Cart</th>
              <th className="cursor-pointer text-right font-semibold hover:text-chalk" onClick={() => setSort(sort === "nota" ? "pos" : "nota")}>Nota {sort === "nota" ? "▼" : "↕"}</th>
              {mine && <th className="pl-3 font-semibold">Instrução</th>}
              {canAct && <th className="font-semibold" />}
            </tr>
          </thead>
          <tbody>
            {starters.map(({ p, s, nota }) => (
              <tr key={p.id} className="border-t border-line/60">
                <td className="py-1.5"><div className="flex items-center gap-2">
                  <PixelPlayer appearance={p.appearance} kit={p.position === "GOL" ? kits[view + ":gk"] ?? kits[view] : kits[view]} goalkeeper={p.position === "GOL"} size={24} />
                  <span className={`truncate ${p.user_id ? "font-bold text-grass" : ""}`}>{p.nickname}</span></div></td>
                <td className="text-xs text-muted">{p.position}</td>
                <td className="font-jersey text-lg">{p.overall}</td>
                <td><div className="h-1.5 w-20 overflow-hidden rounded-full bg-bg2"><div className={`h-full ${p.condition < 45 ? "bg-red" : p.condition < 70 ? "bg-gold" : "bg-grass"}`} style={{ width: `${p.condition}%` }} /></div><span className="text-[10px] text-muted">{p.condition}%</span></td>
                <td className="text-center">{s.goals || <span className="text-muted">·</span>}</td>
                <td className="text-center">{s.assists || <span className="text-muted">·</span>}</td>
                <td className="text-center">{s.shots || <span className="text-muted">·</span>}</td>
                <td className="text-center">{s.key_passes || <span className="text-muted">·</span>}</td>
                <td className="text-center">{s.tackles || <span className="text-muted">·</span>}</td>
                <td className="text-center">{s.saves || <span className="text-muted">·</span>}</td>
                <td className="text-center">{s.red ? <span className="inline-block h-3 w-2 rounded-sm bg-red" /> : s.yellow ? <span className="inline-block h-3 w-2 rounded-sm bg-gold" /> : <span className="text-muted">·</span>}</td>
                <td className="text-right"><span className={`inline-block min-w-10 rounded px-1.5 text-center font-jersey text-lg ${noteCls(nota)}`}>{nota.toFixed(1)}</span></td>
                {mine && (
                  <td className="pl-3">
                    {canAct ? (
                      <select className={`input !h-8 !w-36 !py-0 text-xs ${INSTR[instr[p.id] ?? "livre"].cls}`} value={instr[p.id] ?? "livre"} onChange={(e) => order(p.id, e.target.value)} aria-label={`Instrução para ${p.nickname}`}>
                        {Object.entries(INSTR).map(([k, v]) => <option key={k} value={k}>{v.t}</option>)}
                      </select>
                    ) : <span className={`text-xs ${INSTR[instr[p.id] ?? "livre"].cls}`}>{INSTR[instr[p.id] ?? "livre"].t}</span>}
                  </td>
                )}
                {canAct && (
                  <td className="pl-2">
                    <button className={`btn !min-h-8 !px-2 text-xs ${subOut === p.id ? "btn-gold" : "btn-ghost"}`} disabled={subs.length >= 5} onClick={() => setSubOut(subOut === p.id ? null : p.id)} title="Substituir">
                      <ArrowLeftRight size={13} /> {subOut === p.id ? "Quem entra?" : "Trocar"}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {msg && <p className={`mt-2 rounded p-2 text-sm ${msg.ok ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>{msg.t}</p>}
        {subOut && canAct && <p className="mt-2 flex items-center gap-1.5 text-sm text-gold"><Megaphone size={14} /> Escolha no banco quem entra no lugar de <b>{players[subOut]?.nickname}</b>:</p>}
        {bench.length > 0 && (
          <div className="mt-2">
            <p className="mb-1 text-xs text-muted"><b className="text-chalk">Banco</b>{mine ? ` • substituições: ${subs.length}/5` : ""}</p>
            <div className="flex flex-wrap gap-1.5">
              {bench.map((r) => (
                <button key={r.p.id} disabled={!subOut || !canAct} onClick={() => sub(r.p.id)}
                  className={`flex items-center gap-1.5 rounded-md border-2 px-2 py-1 text-xs transition ${subOut && canAct ? "border-gold bg-gold/10 hover:bg-gold/25" : "border-line bg-bg2"} disabled:cursor-default`}>
                  <PixelPlayer appearance={r.p.appearance} kit={r.p.position === "GOL" ? kits[view + ":gk"] ?? kits[view] : kits[view]} goalkeeper={r.p.position === "GOL"} size={20} />
                  <span className={r.p.user_id ? "font-bold text-grass" : ""}>{r.p.nickname}</span>
                  <span className="text-muted">{r.p.position} {r.p.overall} • {r.p.condition}%</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {subs.length > 0 && (
          <p className="mt-2 text-xs text-muted">Trocas: {subs.map((x) => `${x.minute}' ${players[x.in]?.nickname ?? "?"} no lugar de ${players[x.out]?.nickname ?? "?"}`).join(" • ")}</p>
        )}
      </div>
    </section>
  );
}
