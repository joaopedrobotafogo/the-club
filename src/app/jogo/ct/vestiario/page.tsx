"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, MessagesSquare, RotateCcw, Save, Lock, Crown } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { useClub } from "@/components/club/ClubView";
import { KitShirt } from "@/components/club/KitShirt";
import { Crest } from "@/components/club/Crest";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Scene, CtHeader, useWidth, at } from "@/components/ct/Scene";
import { LockerChat } from "@/components/ct/LockerChat";
import { HomeAway } from "@/components/game/MatchLine";
import { Empty, Ovr, Toast } from "@/components/ui/bits";
import { errMsg, supabase, clubCrestSrc } from "@/lib/supabase/client";
import { kickoffLabel, loadClubs, type ClubLite, type MatchRow } from "@/lib/game/match";
import type { Kit, Player } from "@/lib/game/types";
import type { KitDesign } from "@/lib/game/pixel";
import { drawVestiario, lockerLayout, VEST_SPOTS, W as SW, H as SH } from "@/lib/pixel/ct";
import { useFacilities, clubColors } from "@/lib/pixel/useClubScene";

type View = { formation: string; starters: string[]; bench: string[]; source: "treinador" | "auto"; set_by: string | null; can_edit: boolean };
const FORMATIONS = ["2-3-1", "3-2-1", "2-2-2", "3-1-2", "1-3-2", "2-1-3"];
const LINE: Record<string, "GOL" | "DEF" | "MID" | "ATT"> = { GOL: "GOL", ZAG: "DEF", LAT: "DEF", VOL: "MID", MEI: "MID", PON: "ATT", ATA: "ATT" };

// cena: armários e lugares no chão vêm do desenho (mais armários a cada nível)
type Act = (typeof VEST_SPOTS)[number]["act"];
const SPOTS = VEST_SPOTS;
const CHAT = ["Bora!", "Hoje tem!", "3 pontos!", "Resenha!", "Foco!", "Vamo pra cima!", "Quem bate o pênalti?", "Tô voando!"];

function kitFor(kits: Kit[], p: Player): KitDesign | null {
  const k = (kind: Kit["kind"]) => kits.find((x) => x.kind === kind)?.design ?? null;
  return p.position === "GOL" ? k("goleiro") ?? k("titular") : k("titular");
}

export default function Vestiario() {
  const { me, club, myRoles, refresh } = useGame();
  const live = useLive("escalacao", "jogadores", "jogos", "clube");
  const { data, reload } = useClub(club?.id);
  const [w, setW] = useWidth();
  const [tab, setTab] = useState<"escalacao" | "resenha">("escalacao");
  const [view, setView] = useState<View | null>(null);
  const [next, setNext] = useState<{ m: MatchRow; clubs: Record<string, ClubLite> } | null>(null);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);

  const loadView = useCallback(async () => {
    if (!club) return;
    const { data: v, error } = await supabase().rpc("lineup_view", { p_club: club.id });
    if (!error) setView(v as View);
  }, [club, live]);

  useEffect(() => {
    void Promise.resolve().then(loadView);
    if (!club) return;
    (async () => {
      const { data: m } = await supabase().from("matches").select("*").in("status", ["agendada", "ao_vivo"])
        .or(`home_club_id.eq.${club.id},away_club_id.eq.${club.id}`).order("scheduled_at").limit(1);
      const row = (m as MatchRow[] | null)?.[0];
      if (row) setNext({ m: row, clubs: await loadClubs([row.home_club_id, row.away_club_id]) });
    })();
  }, [club, loadView, live]);

  const players = useMemo(() => (data?.players ?? []).filter((p) => p.career !== "treinador"), [data]);
  const { levels } = useFacilities(club?.id);
  const lockerBoxes = useMemo(() => lockerLayout(levels.vestiario), [levels.vestiario]);
  const drawScene = useMemo(() => drawVestiario({ lvl: levels.vestiario, colors: clubColors(club), tag: club?.tag ?? "", crest: clubCrestSrc(club) }), [levels.vestiario, club]);
  const byId = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);
  // ordem dos armários: número da camisa
  const lockers = useMemo(() => [...players].sort((a, b) => (a.shirt_number ?? 99) - (b.shirt_number ?? 99)).slice(0, lockerBoxes.length), [players, lockerBoxes]);
  const scene = useMemo(() => {
    const mine = players.find((p) => p.id === me?.id);
    const others = players.filter((p) => p.id !== me?.id);
    return (mine ? [mine, ...others] : others).slice(0, SPOTS.length);
  }, [players, me]);

  if (!me) return null;
  if (!club) return <Empty>Entre em um clube para acessar o vestiário.</Empty>;
  const kits = data?.kits ?? [];
  void (null as unknown as Act);
  const sprite = Math.max(22, Math.round(w * 0.05));
  const shirt = Math.max(14, Math.round(w * 0.029));
  const coach = data?.coach;

  return (
    <div className="space-y-4">
      <CtHeader title="Vestiário" sub={`${club.short_name} • nível ${levels.vestiario} de 5 • ${players.length} no elenco • camisas de jogo nos armários`} />

      <Scene draw={drawScene} alt={`Vestiário do clube, nível ${levels.vestiario}`} onWidth={setW}>
        {/* camisas nos armários */}
        {lockers.map((p, i) => {
          const k = kitFor(kits, p);
          return (
            <div key={p.id} title={`${p.nickname} • ${p.shirt_number ?? "-"}`}
              className={`group absolute grid -translate-x-1/2 place-items-center rounded-sm bg-gradient-to-b from-[#24395c] to-[#162640] ${p.id === me.id ? "ring-2 ring-gold" : ""}`}
              style={{ left: `${((lockerBoxes[i].x + lockerBoxes[i].w / 2) / SW) * 100}%`, top: `${((lockerBoxes[i].y + 6) / SH) * 100}%`, width: `${(lockerBoxes[i].w / SW) * 100 * 0.85}%`, height: `${(18 / SH) * 100}%` }}>
              {k && <KitShirt kit={k} number={p.shirt_number ?? ""} size={shirt} />}
              <span className="pointer-events-none absolute -bottom-1 left-1/2 z-50 hidden -translate-x-1/2 translate-y-full whitespace-nowrap rounded bg-ink px-1.5 py-0.5 text-[10px] font-bold text-chalk group-hover:block">{p.nickname}</span>
            </div>
          );
        })}

        {/* elenco no vestiário */}
        {scene.map((p, i) => {
          const s = SPOTS[i]; const k = kitFor(kits, p); const isMe = p.id === me.id;
          const anim = s.act === "alonga" ? "ct-stretch" : s.act === "bola" ? "ct-idle" : s.act === "sentado" || s.act === "fone" || s.act === "celular" ? "ct-idle" : "ct-idle";
          return (
            <div key={p.id} className="ct-char text-center" style={at(s.x, s.y)}>
              {s.act === "conversa" && <span className="ct-bubble absolute -top-[1.2cqw] left-1/2 whitespace-nowrap rounded-md border border-ink bg-white px-1.5 py-0.5 font-bold text-ink" style={{ fontSize: "clamp(8px,1cqw,12px)", animationDelay: `${i * 0.7}s` }}>{CHAT[(i * 3) % CHAT.length]}</span>}
              {(s.act === "fone" || s.act === "celular" || s.act === "agua" || s.act === "quadro") && (
                <span className="absolute -top-[0.4cqw] left-1/2 -translate-x-1/2" style={{ fontSize: "clamp(9px,1.3cqw,16px)" }}>{{ fone: "♪", celular: "▯", agua: "≈", quadro: "✎" }[s.act as "fone"]}</span>
              )}
              <div className={anim} style={{ animationDelay: `${(i % 5) * 0.3}s` }}>
                <PixelPlayer appearance={p.appearance} kit={k} goalkeeper={p.position === "GOL"} size={sprite} shadow />
              </div>
              {s.act === "bola" && <span className="ct-juggle absolute bottom-[8%] left-1/2 block rounded-full border border-ink bg-white" style={{ width: sprite * 0.18, height: sprite * 0.18 }} />}
              {(w >= 560 || isMe || p.user_id) && <span className={`mt-0.5 inline-block max-w-[90px] truncate rounded px-1 font-bold leading-tight ${isMe ? "bg-gold text-ink" : p.user_id ? "bg-grass text-ink" : "bg-ink/75 text-chalk"}`} style={{ fontSize: "clamp(8px,1cqw,12px)" }}>
                {isMe ? "Você" : p.nickname}
              </span>}
            </div>
          );
        })}
      </Scene>

      <div className="flex gap-2">
        <button onClick={() => setTab("escalacao")} className={`btn ${tab === "escalacao" ? "btn-gold" : "btn-ghost"}`}><ClipboardList size={16} /> Escalação</button>
        <button onClick={() => setTab("resenha")} className={`btn ${tab === "resenha" ? "btn-gold" : "btn-ghost"}`}><MessagesSquare size={16} /> Resenha</button>
      </div>

      {tab === "resenha" ? <LockerChat /> : !view || !data ? <p className="text-muted">Carregando escalação…</p> : (
        <LineupBoard view={view} byId={byId} players={players} kits={kits} meId={me.id} next={next}
          coachName={coach?.name ?? "—"} coachIsAi={!!coach?.is_ai}
          isPresident={myRoles.includes("presidente")}
          onSaved={(v, msg) => { setView(v); setToast({ t: "ok", m: msg }); }}
          onError={(m) => setToast({ t: "erro", m })}
          onBecameCoach={async () => { await Promise.all([refresh(), reload()]); await loadView(); setToast({ t: "ok", m: "Agora você é o treinador!" }); }}
          clubId={club.id} reloadView={loadView} />
      )}
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function LineupBoard({ view, byId, players, kits, meId, next, coachName, coachIsAi, isPresident, onSaved, onError, onBecameCoach, clubId, reloadView }: {
  view: View; byId: Record<string, Player>; players: Player[]; kits: Kit[]; meId: string;
  next: { m: MatchRow; clubs: Record<string, ClubLite> } | null; coachName: string; coachIsAi: boolean; isPresident: boolean;
  onSaved: (v: View, msg: string) => void; onError: (m: string) => void; onBecameCoach: () => void; clubId: string; reloadView: () => void;
}) {
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState(view.formation);
  const [st, setSt] = useState<string[]>(view.starters);
  const [bench, setBench] = useState<string[]>(view.bench);
  const [sel, setSel] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);

  const cur = edit ? { form, st, bench } : { form: view.formation, st: view.starters, bench: view.bench };
  const [nd, nm] = cur.form.split("-").map(Number);
  const lineOfSlot = (i: number) => (i === 0 ? "GOL" : i <= nd ? "DEF" : i <= nd + nm ? "MID" : "ATT");
  const rows: number[][] = [[0], Array.from({ length: nd }, (_, i) => 1 + i), Array.from({ length: nm }, (_, i) => 1 + nd + i), Array.from({ length: 6 - nd - nm }, (_, i) => 1 + nd + nm + i)];

  function startEdit() { setForm(view.formation); setSt(view.starters); setBench(view.bench); setSel(null); setEdit(true); }
  function pick(pid: string) {
    if (sel === null) return;
    const s = [...st]; const from = s.indexOf(pid);
    if (from >= 0) { [s[from], s[sel]] = [s[sel], s[from]]; }
    else {
      const out = s[sel]; s[sel] = pid;
      setBench((b) => { const nb = b.filter((x) => x !== pid); return out && nb.length < 5 ? [...nb, out] : nb; });
    }
    setSt(s); setSel(null);
  }
  function toggleBench(pid: string) {
    setBench((b) => (b.includes(pid) ? b.filter((x) => x !== pid) : b.length >= 5 ? b : [...b, pid]));
  }
  async function save() {
    setBusy(true);
    const { data, error } = await supabase().rpc("set_club_lineup", { p_formation: form, p_starters: st, p_bench: bench });
    setBusy(false);
    if (error) return onError(errMsg(error));
    setEdit(false); onSaved(data as View, "Escalação salva! Vale para o próximo jogo.");
  }
  async function reset() {
    setBusy(true);
    const { error } = await supabase().rpc("reset_club_lineup");
    setBusy(false);
    if (error) return onError(errMsg(error));
    setEdit(false); reloadView(); onSaved(view, "Escalação voltou a ser automática.");
  }
  async function takeCoach() {
    setBusy(true);
    const { error } = await supabase().rpc("become_coach", { p_club: clubId });
    setBusy(false); setSure(false);
    if (error) return onError(errMsg(error));
    onBecameCoach();
  }

  const m = next?.m; const h = m ? next!.clubs[m.home_club_id] : null; const a = m ? next!.clubs[m.away_club_id] : null;
  const setter = view.set_by ? byId[view.set_by]?.nickname : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
      <section className="panel p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="label">Próximo jogo</p>
            {m && h && a ? (
              <p className="flex items-center gap-2 font-pixel text-lg"><Crest club={h} size={22} /> {h.short_name} x {a.short_name} <Crest club={a} size={22} /></p>
            ) : <p className="font-pixel text-lg">Sem jogo marcado</p>}
            {m && <p className="flex items-center gap-1.5 text-xs text-muted"><HomeAway m={m} clubId={clubId} /> Rodada {m.round} • {kickoffLabel(m.scheduled_at)}</p>}
          </div>
          <div className="text-right text-xs">
            <p className="font-pixel text-2xl">{cur.form}</p>
            <p className="text-muted">{edit ? "editando…" : view.source === "treinador" ? `definida por ${setter ?? "o treinador"}` : `automática (técnico ${coachIsAi ? "IA " : ""}${coachName})`}</p>
          </div>
        </div>

        {/* campo vertical: o time ataca para cima */}
        <div className="pitch relative mx-auto aspect-[4/5] w-full max-w-md overflow-hidden rounded-md border-2 border-white/40">
          <div className="absolute inset-3 rounded-sm border-2 border-white/40" />
          <div className="absolute inset-x-3 top-1/2 h-0.5 bg-white/40" />
          <div className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/40" />
          <div className="absolute bottom-3 left-1/2 h-[14%] w-[44%] -translate-x-1/2 border-2 border-b-0 border-white/40" />
          <div className="absolute left-1/2 top-3 h-[14%] w-[44%] -translate-x-1/2 border-2 border-t-0 border-white/40" />
          {rows.map((row, ri) => row.map((slot, k) => {
            const pid = cur.st[slot]; const p = pid ? byId[pid] : null;
            const y = [88, 66, 43, 19][ri]; const x = ((k + 1) / (row.length + 1)) * 100;
            const off = p && LINE[p.position] !== lineOfSlot(slot);
            return (
              <button key={slot} type="button" disabled={!edit} onClick={() => setSel(sel === slot ? null : slot)}
                className={`absolute flex w-[22%] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-md p-0.5 transition ${edit ? "cursor-pointer hover:bg-white/15" : "cursor-default"} ${sel === slot ? "bg-gold/30 ring-2 ring-gold" : ""}`}
                style={{ left: `${x}%`, top: `${y}%` }}>
                {p ? <PixelPlayer appearance={p.appearance} kit={kitFor(kits, p)} goalkeeper={slot === 0} size={44} shadow /> : <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-dashed border-white/60 text-white/70">+</span>}
                <span className={`-mt-1 max-w-full truncate rounded px-1 text-[10px] font-bold leading-tight ${p?.id === meId ? "bg-gold text-ink" : p?.user_id ? "bg-grass text-ink" : "bg-ink/80 text-chalk"}`}>{p?.nickname ?? "vazio"}</span>
                {p && <span className={`text-[9px] font-bold ${off ? "text-orange" : "text-white/80"}`}>{p.position} {p.overall}{off ? " • fora de posição" : ""}</span>}
              </button>
            );
          }))}
        </div>

        <div className="mt-3">
          <p className="label mb-1">Reservas</p>
          <div className="flex flex-wrap gap-2">
            {cur.bench.length === 0 && <span className="text-sm text-muted">Nenhum</span>}
            {cur.bench.map((id) => byId[id] && (
              <span key={id} className="flex items-center gap-1 rounded-md border-2 border-line bg-bg2 px-2 py-1 text-xs">
                <PixelPlayer appearance={byId[id].appearance} kit={kitFor(kits, byId[id])} size={22} shadow={false} /> {byId[id].nickname} <b className="text-muted">{byId[id].position}</b>
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="panel p-4">
        {!view.can_edit ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 font-pixel text-lg"><Lock size={16} /> Só o treinador mexe aqui</p>
            <p className="text-sm text-muted">
              {coachIsAi ? `O técnico ${coachName} (IA) escala o time sozinho antes de cada jogo, sempre colocando os jogadores da turma entre os titulares.`
                : `${coachName} é o treinador e decide quem joga. Você pode ver a escalação e cobrar no chat!`}
            </p>
            {coachIsAi && isPresident && (
              <div className="rounded-md border-2 border-gold/60 bg-gold/10 p-3 text-sm">
                <p className="flex items-center gap-1 font-bold text-gold"><Crown size={14} /> Você é o presidente</p>
                <p className="mt-1 text-muted">Quer assumir o comando técnico? Você passa a escalar o time (o técnico IA sai).</p>
                {!sure ? <button className="btn btn-gold mt-2 text-sm" onClick={() => setSure(true)}>Assumir como técnico</button> : (
                  <div className="mt-2 flex gap-2">
                    <button className="btn btn-gold text-sm" disabled={busy} onClick={takeCoach}>Confirmar</button>
                    <button className="btn btn-ghost text-sm" onClick={() => setSure(false)}>Cancelar</button>
                  </div>
                )}
              </div>
            )}
            <SquadList players={players} kits={kits} st={view.starters} bench={view.bench} meId={meId} />
          </div>
        ) : !edit ? (
          <div className="space-y-3">
            <p className="font-pixel text-lg">{isPresident ? "Você é o presidente: pode mexer em tudo" : "Você é o treinador"}</p>
            <p className="text-sm text-muted">A escalação salva vale para os próximos jogos até você mudar. Se um titular se machucar ou sair, o jogo completa sozinho.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-gold" onClick={startEdit}><ClipboardList size={16} /> Mudar escalação</button>
              {view.source === "treinador" && <button className="btn btn-ghost" disabled={busy} onClick={reset}><RotateCcw size={16} /> Voltar ao automático</button>}
            </div>
            <SquadList players={players} kits={kits} st={view.starters} bench={view.bench} meId={meId} />
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="label mb-1">Formação</p>
              <div className="flex flex-wrap gap-1.5">
                {FORMATIONS.map((f) => <button key={f} onClick={() => setForm(f)} className={`rounded-md border-2 px-2.5 py-1 font-pixel text-sm ${form === f ? "border-ink bg-gold text-ink" : "border-line bg-bg2"}`}>{f}</button>)}
              </div>
            </div>
            <p className="rounded-md bg-bg2 p-2 text-xs text-muted">{sel === null ? "1) Toque numa posição no campo. 2) Depois toque no jogador que vai jogar ali." : "Agora escolha o jogador para essa posição."} Use <b>R</b> para pôr ou tirar dos reservas (até 5).</p>
            <SquadList players={players} kits={kits} st={st} bench={bench} meId={meId} onPick={sel !== null ? pick : undefined} onBench={toggleBench} />
            <div className="flex gap-2">
              <button className="btn btn-green" disabled={busy} onClick={save}><Save size={16} /> Salvar escalação</button>
              <button className="btn btn-ghost" onClick={() => { setEdit(false); setSel(null); }}>Cancelar</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function SquadList({ players, kits, st, bench, meId, onPick, onBench }: {
  players: Player[]; kits: Kit[]; st: string[]; bench: string[]; meId: string; onPick?: (id: string) => void; onBench?: (id: string) => void;
}) {
  return (
    <ul className="max-h-[420px] space-y-1 overflow-y-auto pr-1">
      {players.map((p) => {
        const role = st.includes(p.id) ? "Titular" : bench.includes(p.id) ? "Reserva" : "Fora";
        const injured = p.injured_until && new Date(p.injured_until) > new Date();
        const suspenso = (p.suspended_games ?? 0) > 0;
        return (
          <li key={p.id} className={`flex items-center gap-2 rounded-md border-2 px-2 py-1 ${onPick ? "cursor-pointer hover:border-gold" : ""} ${role === "Titular" ? "border-grass/40 bg-grass/10" : role === "Reserva" ? "border-blue/40 bg-blue/10" : "border-line bg-bg2"}`}
            onClick={() => onPick && !injured && !suspenso && onPick(p.id)}>
            <PixelPlayer appearance={p.appearance} kit={kitFor(kits, p)} goalkeeper={p.position === "GOL"} size={28} shadow={false} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{p.nickname} {p.id === meId && <span className="text-gold">(você)</span>} {p.user_id && p.id !== meId && <span className="text-grass">•</span>}</p>
              <p className="text-[11px] text-muted">{p.position} • condição {p.condition}% {injured ? "• lesionado" : ""}{suspenso ? <b className="text-red"> • suspenso</b> : p.yellow_acc ? <span className="text-gold"> • {p.yellow_acc} amarelo{p.yellow_acc > 1 ? "s" : ""}</span> : null}</p>
            </div>
            <span className={`text-[10px] font-bold uppercase ${role === "Titular" ? "text-grass" : role === "Reserva" ? "text-blue" : "text-muted"}`}>{role}</span>
            <Ovr value={p.overall} size="sm" />
            {onBench && role !== "Titular" && !suspenso && (
              <button type="button" onClick={(e) => { e.stopPropagation(); onBench(p.id); }} className={`h-7 w-7 rounded border-2 text-xs font-bold ${role === "Reserva" ? "border-ink bg-blue text-ink" : "border-line"}`} aria-label="Reserva">R</button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
