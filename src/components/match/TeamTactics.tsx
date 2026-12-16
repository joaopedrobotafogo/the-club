"use client";
// Prancheta do técnico: campinho com o time na formação, estilo de jogo e trocas.
// Antes do apito (sala do jogo) as trocas são livres; com o jogo rolando viram substituições
// e tudo vale na hora, sem pausar a partida.
import { useState } from "react";
import { ArrowLeftRight, ClipboardList, Shield, Scale, Swords, X } from "lucide-react";
import { errMsg, supabase } from "@/lib/supabase/client";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import type { KitDesign } from "@/lib/game/pixel";
import type { Player } from "@/lib/game/types";
import { futForm, futRoles } from "@/lib/game/acao";

type Lineup = { club_id: string; formation: string; starters: string[]; bench: string[]; slots?: string[] | null; tactic?: { subs?: unknown[] } | null };
export type TeamStyle = "def" | "eq" | "of";

const FORMS = ["2-3-1", "3-2-1", "2-2-2", "3-1-2"] as const;
const STYLES: { k: TeamStyle; t: string; d: string; icon: typeof Shield; du: number }[] = [
  { k: "def", t: "Defensivo", d: "Time recuado e compacto, sai no contra-ataque.", icon: Shield, du: -0.07 },
  { k: "eq", t: "Equilibrado", d: "Ataca e defende com o mesmo número de jogadores.", icon: Scale, du: 0 },
  { k: "of", t: "Ofensivo", d: "Time adiantado, pressiona a saída e deixa espaço atrás.", icon: Swords, du: 0.07 },
];
const ORDER = ["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"];

// onde cada posição do FUT7 joga (u = profundidade, 0 = próprio gol; v = largura) — igual ao FUT7
type Spot = { u0: number; u1: number; v: number };
const ROLES: Record<string, Spot> = {
  GOL: { u0: 0.025, u1: 0.04, v: 0.5 }, ZAGE: { u0: 0.17, u1: 0.36, v: 0.3 }, ZAGD: { u0: 0.17, u1: 0.36, v: 0.7 },
  ALAE: { u0: 0.33, u1: 0.7, v: 0.12 }, VOL: { u0: 0.28, u1: 0.52, v: 0.5 }, ALAD: { u0: 0.33, u1: 0.7, v: 0.88 }, ATA: { u0: 0.44, u1: 0.84, v: 0.5 },
};
const FORM_SPOTS: Record<string, Record<string, Partial<Spot>>> = {
  "2-3-1": {},
  "3-2-1": { ZAGE: { u0: 0.18, u1: 0.35, v: 0.2 }, ZAGD: { u0: 0.18, u1: 0.35, v: 0.8 }, VOL: { u0: 0.15, u1: 0.32, v: 0.5 }, ALAE: { u0: 0.32, u1: 0.62, v: 0.25 }, ALAD: { u0: 0.32, u1: 0.62, v: 0.75 } },
  "2-2-2": { ALAE: { u0: 0.3, u1: 0.6, v: 0.2 }, ALAD: { u0: 0.3, u1: 0.6, v: 0.8 }, VOL: { u0: 0.42, u1: 0.8, v: 0.36 }, ATA: { u0: 0.44, u1: 0.84, v: 0.64 } },
  "3-1-2": { ZAGE: { u0: 0.19, u1: 0.36, v: 0.2 }, ZAGD: { u0: 0.19, u1: 0.36, v: 0.8 }, ALAE: { u0: 0.16, u1: 0.33, v: 0.5 }, VOL: { u0: 0.3, u1: 0.55, v: 0.5 }, ALAD: { u0: 0.42, u1: 0.82, v: 0.34 }, ATA: { u0: 0.44, u1: 0.84, v: 0.66 } },
};
/** profundidade do campo → altura na prancheta (mostra do nosso gol até a entrada da área deles) */
const yOf = (u: number) => 91 - (u / 0.74) * 80;
function spot(role: string, form: string, du: number) {
  const r = { ...ROLES[role] ?? ROLES.VOL, ...FORM_SPOTS[form]?.[role] };
  const u = role === "GOL" ? r.u0 : (r.u0 + r.u1) / 2 + du;
  return { top: yOf(u), left: 9 + r.v * 82 };
}
const condColor = (c: number) => (c >= 75 ? "bg-grass" : c >= 55 ? "bg-gold" : "bg-red");

export function TeamTactics({ matchId, lineup, players, kits, style, phase, onChanged }: {
  matchId: string; lineup: Lineup; players: Record<string, Player>; kits: Record<string, KitDesign>;
  style: TeamStyle; phase: "lobby" | "live"; onChanged?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [out, setOut] = useState<string | null>(null);
  // o que o técnico acabou de escolher aparece na hora (o banco confirma em seguida)
  const [mine, setMine] = useState<{ form?: string; style?: TeamStyle }>({});
  const form = mine.form ?? futForm(lineup.formation);
  const st = mine.style ?? style;
  const stInfo = STYLES.find((s) => s.k === st) ?? STYLES[1];
  const subs = lineup.tactic?.subs?.length ?? 0;
  const live = phase === "live";
  const subsOver = live && subs >= 5;
  const kitOf = (p: Player) => (p.position === "GOL" ? kits[lineup.club_id + ":gk"] ?? kits[lineup.club_id] : kits[lineup.club_id]);
  const sortPos = (a: Player, b: Player) => ORDER.indexOf(a.position) - ORDER.indexOf(b.position);
  const starters = lineup.starters.map((id) => players[id]).filter(Boolean).slice(0, 7);
  const roles = futRoles(starters, form, lineup.slots);
  const bench = lineup.bench.map((id) => players[id]).filter(Boolean).sort(sortPos);
  const outP = out ? players[out] : null;

  async function call(fn: string, args: Record<string, unknown>, ok: string) {
    setBusy(true);
    const { error } = await supabase().rpc(fn, args);
    setBusy(false);
    if (error) { setMsg({ ok: false, t: errMsg(error) }); return false; }
    setMsg({ ok: true, t: ok });
    onChanged?.();
    return true;
  }
  async function pickForm(f: string) {
    if (f === form || busy) return;
    setMine((x) => ({ ...x, form: f }));
    if (!(await call("set_match_formation", { p_match: matchId, p_form: f }, `Formação: ${f}`))) setMine((x) => ({ ...x, form: undefined }));
  }
  async function pickStyle(k: TeamStyle) {
    if (k === st || busy) return;
    setMine((x) => ({ ...x, style: k }));
    if (!(await call("set_team_style", { p_match: matchId, p_style: k }, `Estilo: ${STYLES.find((s) => s.k === k)?.t}`))) setMine((x) => ({ ...x, style: undefined }));
  }
  async function swap(inId: string) {
    if (!out || busy) return;
    const a = players[out]?.nickname, b = players[inId]?.nickname;
    const ok = live
      ? await call("match_sub", { p_match: matchId, p_out: out, p_in: inId }, `Substituição: sai ${a}, entra ${b}.`)
      : await call("lobby_swap", { p_match: matchId, p_out: out, p_in: inId }, `${b} vai começar jogando no lugar de ${a}.`);
    if (ok) setOut(null);
  }

  return (
    <section className="min-w-0 border-2 border-ink bg-panel2 p-3 sm:p-4" aria-label="Prancheta do técnico">
      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <ClipboardList size={20} className="text-gold" />
        <p className="font-pixel text-lg leading-none">Prancheta</p>
        <span className="text-xs text-muted">{live ? "muda na hora, o jogo não para" : "monte o time antes do apito"}</span>
        <span className="chip ml-auto bg-ink/60 text-xs text-gold">{form} · {stInfo.t}</span>
      </header>

      <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        {/* campinho: toque num titular para trocar */}
        <div className="mx-auto w-full max-w-[320px] md:max-w-none">
          <div className="relative aspect-[4/5] w-full overflow-hidden border-[3px] border-ink shadow-[0_0_0_2px_#2a3853]"
            style={{ background: "repeating-linear-gradient(180deg,#2f8a3c 0 12.5%,#287a34 12.5% 25%)" }}>
            {/* linhas */}
            <div className="pointer-events-none absolute inset-[4%] border-2 border-white/60" />
            <div className="pointer-events-none absolute inset-x-[4%] border-t-2 border-white/60" style={{ top: `${yOf(0.5)}%` }} />
            <div className="pointer-events-none absolute aspect-square w-[30%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/60" style={{ left: "50%", top: `${yOf(0.5)}%` }} />
            <div className="pointer-events-none absolute bottom-[4%] left-1/2 h-[14%] w-[46%] -translate-x-1/2 border-2 border-b-0 border-white/60" />
            <div className="pointer-events-none absolute bottom-[4%] left-1/2 h-[6%] w-[22%] -translate-x-1/2 border-2 border-b-0 border-white/60" />
            <div className="pointer-events-none absolute left-1/2 top-[4%] h-[8%] w-[46%] -translate-x-1/2 border-2 border-t-0 border-white/40" />
            <span className="pointer-events-none absolute left-1/2 top-[5%] -translate-x-1/2 text-[10px] font-bold uppercase tracking-widest text-white/70">ataque ↑</span>

            {starters.map((p, i) => {
              const pos = spot(roles[i], form, stInfo.du);
              const sel = out === p.id;
              return (
                <button key={p.id} disabled={busy || subsOver} onClick={() => setOut(sel ? null : p.id)} aria-pressed={sel}
                  title={`${p.nickname} • ${p.position} • ${p.condition}%`}
                  className="group absolute flex w-[23%] -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-[top,left] duration-300 ease-out disabled:cursor-default"
                  style={{ top: `${pos.top}%`, left: `${pos.left}%` }}>
                  <span className={`relative grid place-items-center ${sel ? "animate-bounce" : ""}`}>
                    {sel && <span className="absolute inset-x-[-4px] bottom-0 h-2 bg-gold/80 blur-[3px]" />}
                    <PixelPlayer appearance={p.appearance} kit={kitOf(p)} goalkeeper={p.position === "GOL"} size={34} idle />
                  </span>
                  <span className={`mt-0.5 max-w-full truncate border-2 px-1 text-[10px] font-bold leading-tight ${sel ? "border-ink bg-gold text-ink" : "border-ink bg-ink/85 text-chalk group-hover:bg-ink"} ${p.user_id && !sel ? "text-grass" : ""}`}>
                    {p.nickname}
                  </span>
                  <span className="mt-0.5 h-1 w-8 bg-ink/80"><span className={`block h-full ${condColor(p.condition)}`} style={{ width: `${p.condition}%` }} /></span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
            <ArrowLeftRight size={12} /> {live ? `Substituições ${subs}/5 · ` : ""}{subsOver ? "acabaram as substituições" : "toque num jogador para trocar"}
          </p>
        </div>

        <div className="min-w-0 space-y-4">
          <div>
            <p className="label mb-1.5">Formação</p>
            <div className="grid grid-cols-4 gap-2">
              {FORMS.map((f) => (
                <button key={f} disabled={busy} onClick={() => pickForm(f)} aria-pressed={form === f}
                  className={`btn !min-h-10 !px-1 font-jersey !text-lg ${form === f ? "btn-gold" : "btn-ghost"}`}>{f}</button>
              ))}
            </div>
          </div>

          <div>
            <p className="label mb-1.5">Estilo de jogo</p>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Estilo de jogo">
              {STYLES.map(({ k, t, icon: Icon }) => (
                <button key={k} disabled={busy} onClick={() => pickStyle(k)} role="radio" aria-checked={st === k}
                  className={`flex min-w-0 flex-col items-center gap-1 border-2 px-1 py-2 text-center transition-colors ${st === k ? "border-gold bg-gold/15 text-gold" : "border-line bg-bg2 text-chalk hover:border-gold/60"}`}>
                  <Icon size={18} className={st === k ? "text-gold" : "text-muted"} />
                  <span className="w-full truncate text-xs font-bold sm:text-sm">{t}</span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">{stInfo.d}</p>
          </div>

          <div>
            <div className="mb-1.5 flex min-h-7 items-center gap-2">
              <p className="label">Banco</p>
              {outP && (
                <span className="flex min-w-0 items-center gap-1 text-xs">
                  <span className="truncate">quem entra no lugar de <b className="text-gold">{outP.nickname}</b>?</span>
                  <button onClick={() => setOut(null)} className="grid h-6 w-6 shrink-0 place-items-center text-muted hover:text-chalk" aria-label="Cancelar troca"><X size={14} /></button>
                </span>
              )}
            </div>
            {bench.length === 0 ? <p className="text-xs text-muted">Ninguém no banco.</p> : (
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3">
                {bench.map((p) => (
                  <button key={p.id} disabled={!out || busy} onClick={() => swap(p.id)}
                    className={`flex min-w-0 items-center gap-1.5 border-2 px-1.5 py-1 text-left transition-colors disabled:cursor-default ${out ? "border-gold bg-gold/10 hover:bg-gold/25" : "border-line bg-bg2"}`}>
                    <PixelPlayer appearance={p.appearance} kit={kitOf(p)} goalkeeper={p.position === "GOL"} size={26} />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-xs font-bold ${p.user_id ? "text-grass" : ""}`}>{p.nickname}</span>
                      <span className="flex items-center gap-1 text-[10px] text-muted">
                        {p.position}
                        <span className="h-1 w-8 bg-ink/80"><span className={`block h-full ${condColor(p.condition)}`} style={{ width: `${p.condition}%` }} /></span>
                        {p.condition}%
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      {msg && <p role="status" className={`mt-3 p-2 text-xs ${msg.ok ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>{msg.t}</p>}
    </section>
  );
}
