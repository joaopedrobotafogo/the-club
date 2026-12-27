"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { futForm } from "@/lib/game/acao";
import { corPerda, linhaDoPonto, NOME_POS, posicaoDoPonto, slotPenalty, type Linha } from "@/lib/game/posicoes";

type View = { formation: string; starters: string[]; bench: string[]; source: "treinador" | "auto"; set_by: string | null; can_edit: boolean;
  slots?: string[] | null; spots?: [number, number][] | null };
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
          isPresident={myRoles.includes("presidente")} isDirector={myRoles.includes("diretor") && !myRoles.includes("treinador")}
          onSaved={(v, msg) => { setView(v); setToast({ t: "ok", m: msg }); }}
          onError={(m) => setToast({ t: "erro", m })}
          onBecameCoach={async () => { await Promise.all([refresh(), reload()]); await loadView(); setToast({ t: "ok", m: "Agora você é o treinador!" }); }}
          clubId={club.id} reloadView={loadView} />
      )}
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}

type Spot = [number, number];
const GK_SPOT: Spot = [0.5, 0.9];
const Y_POS: Record<string, number> = { ZAG: 0.78, LAT: 0.72, VOL: 0.56, MEI: 0.44, PON: 0.24, ATA: 0.2 };
const Y_LINE: Record<Exclude<Linha, "GOL">, number> = { DEF: 0.76, MID: 0.5, ATT: 0.2 };
const LINE_RANK: Record<string, number> = { DEF: 0, MID: 1, ATT: 2 };
const clamp01 = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** lugar de cada titular na prancheta para uma formação: lateral e ponta nas beiradas, o resto no meio */
function spotsDaFormacao(form: string, st: string[], byId: Record<string, Player>): Spot[] {
  const [nd, nm] = form.split("-").map(Number), out: Spot[] = [GK_SPOT];
  let i = 1;
  for (const [ln, n] of [["DEF", nd], ["MID", nm], ["ATT", 6 - nd - nm]] as [Exclude<Linha, "GOL">, number][]) {
    st.slice(i, i + n).forEach((id, k) => {
      const p = byId[id], natural = !!p && LINE[p.position] === ln;
      let x = n === 1 ? 0.5 : n === 2 ? (k ? 0.7 : 0.3) : 0.2 + (0.6 * k) / (n - 1);
      if (natural && (p.position === "LAT" || p.position === "PON") && n > 1 && k !== (n - 1) / 2) x = k < (n - 1) / 2 ? 0.1 : 0.9;
      out.push([x, natural ? Y_POS[p.position] : Y_LINE[ln]]);
    });
    i += n;
  }
  while (out.length < 7) out.push([0.5, 0.5]);
  return out;
}
const formacaoDe = (spots: Spot[]) => { const c = { DEF: 0, MID: 0, ATT: 0 }; spots.slice(1).forEach(([, y]) => c[linhaDoPonto(y)]++); return `${c.DEF}-${c.MID}-${c.ATT}`; };
const slotsDe = (spots: Spot[]) => spots.map(([x, y], i) => (i === 0 ? "GOL" : posicaoDoPonto(x, y)));
/** escalação automática: cada um joga na posição dele se está na linha dele (igual ao lineup_slot do banco) */
function slotsAuto(form: string, st: string[], byId: Record<string, Player>) {
  const [nd, nm] = form.split("-").map(Number);
  return st.map((id, i) => {
    if (i === 0) return "GOL";
    const ln = i <= nd ? "DEF" : i <= nd + nm ? "MID" : "ATT", p = byId[id];
    return p && LINE[p.position] === ln ? p.position : ln === "DEF" ? "ZAG" : ln === "MID" ? "MEI" : "ATA";
  });
}

function LineupBoard({ view, byId, players, kits, meId, next, coachName, coachIsAi, isPresident, isDirector, onSaved, onError, onBecameCoach, clubId, reloadView }: {
  view: View; byId: Record<string, Player>; players: Player[]; kits: Kit[]; meId: string;
  next: { m: MatchRow; clubs: Record<string, ClubLite> } | null; coachName: string; coachIsAi: boolean; isPresident: boolean; isDirector: boolean;
  onSaved: (v: View, msg: string) => void; onError: (m: string) => void; onBecameCoach: () => void; clubId: string; reloadView: () => void;
}) {
  const [edit, setEdit] = useState(false);
  const [st, setSt] = useState<string[]>(view.starters);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [bench, setBench] = useState<string[]>(view.bench);
  const [sel, setSel] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const pitch = useRef<HTMLDivElement>(null);
  const drag = useRef<{ i: number; id: number; from: Spot; moved: boolean } | null>(null);
  const justDragged = useRef(false);

  const viewSpots = useMemo(() => (view.spots && view.spots.length === 7 ? view.spots : spotsDaFormacao(view.formation, view.starters, byId)), [view, byId]);
  const cur = edit
    ? { form: formacaoDe(spots), st, spots, slots: slotsDe(spots), bench }
    : { form: view.formation, st: view.starters, spots: viewSpots, slots: view.slots && view.slots.length === 7 ? view.slots : slotsAuto(view.formation, view.starters, byId), bench: view.bench };
  const linhas = cur.form.split("-").map(Number);

  function startEdit() { setSt(view.starters); setSpots(viewSpots); setBench(view.bench); setSel(null); setEdit(true); }
  function preset(f: string) { setSpots(spotsDaFormacao(f, st, byId)); setSel(null); }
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
  // ponto do campo (0..1) a partir do mouse/dedo
  const ponto = (e: { clientX: number; clientY: number }): Spot => {
    const r = pitch.current!.getBoundingClientRect();
    return [clamp01((e.clientX - r.left) / r.width, 0.06, 0.94), clamp01((e.clientY - r.top) / r.height, 0.08, 0.84)];
  };
  // toque num jogador: seleciona; com outro já selecionado, os dois trocam de lugar
  function tocar(i: number) {
    if (!edit) return;
    if (justDragged.current) { justDragged.current = false; return; }
    if (sel === null || sel === i) { setSel(sel === i ? null : i); return; }
    const s = [...st]; [s[sel], s[i]] = [s[i], s[sel]]; setSt(s); setSel(null);
  }
  // arrastar com o mouse (ou o dedo): solta em cima de outro e eles trocam de lugar
  function down(e: React.PointerEvent, i: number) {
    if (!edit || i === 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { i, id: e.pointerId, from: spots[i], moved: false };
  }
  function move(e: React.PointerEvent) {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    const p = ponto(e), r = pitch.current!.getBoundingClientRect();
    if (!d.moved && Math.hypot((p[0] - d.from[0]) * r.width, (p[1] - d.from[1]) * r.height) < 6) return;
    d.moved = true; setSpots((s) => s.map((q, k) => (k === d.i ? p : q)));
  }
  function up(e: React.PointerEvent) {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    drag.current = null; if (!d.moved) return;
    justDragged.current = true; setTimeout(() => { justDragged.current = false; }, 0);
    const p = ponto(e), alvo = spots.findIndex((q, k) => k > 0 && k !== d.i && Math.hypot(q[0] - p[0], (q[1] - p[1]) * 1.25) < 0.07);
    setSpots((s) => s.map((q, k) => (k === d.i ? (alvo > 0 ? s[alvo] : p) : k === alvo ? d.from : q)));
    setSel(null);
  }
  // toque no gramado com alguém selecionado: ele vai pra lá
  function tocarCampo(e: React.MouseEvent) {
    if (!edit || sel === null || sel === 0 || e.target !== e.currentTarget) return;
    const p = ponto(e); setSpots((s) => s.map((q, k) => (k === sel ? p : q))); setSel(null);
  }
  async function save() {
    // ordem que o jogo entende: goleiro, defesa, meio e ataque, cada linha da esquerda pra direita
    const ord = [0, ...[1, 2, 3, 4, 5, 6].sort((a, b) => LINE_RANK[linhaDoPonto(spots[a][1])] - LINE_RANK[linhaDoPonto(spots[b][1])] || spots[a][0] - spots[b][0])];
    const sp = ord.map((i) => spots[i]);
    setBusy(true);
    const { data, error } = await supabase().rpc("set_club_lineup", { p_formation: formacaoDe(sp), p_starters: ord.map((i) => st[i]), p_bench: bench,
      p_slots: slotsDe(sp), p_spots: sp.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]) });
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
  const fut = futForm(cur.form);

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
            <p className="font-pixel text-3xl text-gold" aria-live="polite">{cur.form}</p>
            <p className="text-muted">{edit ? (fut !== cur.form ? `editando… no jogo vira ${fut}` : "editando…") : view.source === "treinador" ? `definida por ${setter ?? "o treinador"}` : `automática (técnico ${coachIsAi ? "IA " : ""}${coachName})`}</p>
          </div>
        </div>

        {/* prancheta: o time ataca para cima. Arraste os jogadores ou toque em dois para trocar */}
        <div ref={pitch} onClick={tocarCampo} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }}
          className={`pitch relative mx-auto aspect-[4/5] w-full max-w-md touch-none select-none overflow-hidden rounded-md border-2 border-white/40 ${edit && sel !== null && sel > 0 ? "cursor-crosshair" : ""}`}>
          <div className="pointer-events-none absolute inset-3 rounded-sm border-2 border-white/40" />
          <div className="pointer-events-none absolute inset-x-3 top-1/2 h-0.5 bg-white/40" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/40" />
          <div className="pointer-events-none absolute bottom-3 left-1/2 h-[14%] w-[44%] -translate-x-1/2 border-2 border-b-0 border-white/40" />
          <div className="pointer-events-none absolute left-1/2 top-3 h-[14%] w-[44%] -translate-x-1/2 border-2 border-t-0 border-white/40" />
          {edit && <>{/* faixas das linhas: onde o jogador fica decide a formação */}
            <div className="pointer-events-none absolute inset-x-0 top-[64%] border-t border-dashed border-white/25" />
            <div className="pointer-events-none absolute inset-x-0 top-[36%] border-t border-dashed border-white/25" />
            <span className="pointer-events-none absolute right-2 top-[66%] text-[9px] font-bold text-white/50">DEFESA {linhas[0]}</span>
            <span className="pointer-events-none absolute right-2 top-[38%] text-[9px] font-bold text-white/50">MEIO {linhas[1]}</span>
            <span className="pointer-events-none absolute right-2 top-[2%] text-[9px] font-bold text-white/50">ATAQUE {linhas[2]}</span>
          </>}
          {cur.st.map((pid, slot) => {
            const p = pid ? byId[pid] : null, [x, y] = cur.spots[slot] ?? GK_SPOT, pos = cur.slots[slot];
            const perda = p ? slotPenalty(p, pos) : 0, cor = corPerda(perda);
            return (
              <button key={slot} type="button" disabled={!edit} onClick={() => tocar(slot)} onPointerDown={(e) => down(e, slot)}
                title={p ? (perda ? `${p.nickname} é ${NOME_POS[p.position] ?? p.position}: de ${NOME_POS[pos] ?? pos} perde ${perda} de overall` : `${p.nickname} na posição dele`) : undefined}
                className={`absolute flex w-[22%] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-md p-0.5 ${edit ? (slot ? "cursor-grab active:cursor-grabbing hover:bg-white/15" : "cursor-pointer hover:bg-white/15") : "cursor-default"} ${sel === slot ? "bg-gold/30 ring-2 ring-gold" : ""}`}
                style={{ left: `${x * 100}%`, top: `${y * 100}%`, zIndex: sel === slot ? 5 : 1 }}>
                {p ? <PixelPlayer appearance={p.appearance} kit={kitFor(kits, p)} goalkeeper={slot === 0} size={44} shadow /> : <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-dashed border-white/60 text-white/70">+</span>}
                <span className={`-mt-1 max-w-full truncate rounded px-1 text-[10px] font-bold leading-tight ${p?.id === meId ? "bg-white text-ink ring-1 ring-ink" : p?.user_id ? "bg-grass text-ink" : "bg-ink/80 text-chalk"}`}>{p?.nickname ?? "vazio"}</span>
                {p && <span className={`rounded px-1 text-[10px] font-bold ${cor === "vermelho" ? "bg-red text-white" : cor === "amarelo" ? "bg-gold text-ink" : "text-white/90"}`}>{pos} {p.overall - perda}</span>}
              </button>
            );
          })}
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
          <span><b className="rounded bg-white px-1 text-ink">branco</b> você</span>
          <span><b className="rounded bg-gold px-1 text-ink">amarelo</b> pouco fora da posição</span>
          <span><b className="rounded bg-red px-1 text-white">vermelho</b> muito fora: perde bastante overall</span>
        </p>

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
            <p className="flex items-center gap-2 font-pixel text-lg"><Lock size={16} /> Só o treinador, o diretor ou o presidente mexem aqui</p>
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
            <p className="font-pixel text-lg">{isPresident ? "Você é o presidente: pode mexer em tudo" : isDirector ? "Você é o diretor de futebol: pode escalar o time" : "Você é o treinador"}</p>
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
              <p className="label mb-1">Formação pronta (ou arraste os jogadores no campo)</p>
              <div className="flex flex-wrap gap-1.5">
                {FORMATIONS.map((f) => <button key={f} onClick={() => preset(f)} className={`rounded-md border-2 px-2.5 py-1 font-pixel text-sm ${cur.form === f ? "border-ink bg-gold text-ink" : "border-line bg-bg2"}`}>{f}</button>)}
              </div>
            </div>
            <p className="rounded-md bg-bg2 p-2 text-xs text-muted">{sel === null ? "Arraste os jogadores no campo com o mouse (ou o dedo): a formação muda sozinha. Ou toque num jogador do campo e depois em outro para trocar os dois." : sel === 0 ? "Escolha na lista quem vai para o gol." : "Toque no gramado para levar ele até lá, em outro jogador para trocar, ou escolha alguém da lista para entrar."} Use <b>R</b> para pôr ou tirar dos reservas (até 5).</p>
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
              <p className="text-[11px] text-muted">{p.position}{p.learned_positions?.length ? <span className="text-blue"> (+{p.learned_positions.join(", ")})</span> : null} • condição {p.condition}% {injured ? "• lesionado" : ""}{suspenso ? <b className="text-red"> • suspenso</b> : p.yellow_acc ? <span className="text-gold"> • {p.yellow_acc} amarelo{p.yellow_acc > 1 ? "s" : ""}</span> : null}</p>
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
