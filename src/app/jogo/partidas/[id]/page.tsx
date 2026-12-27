"use client";
import { pickMatchKits, type KitRow } from "@/lib/game/uniformes";
import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Hourglass, Trophy, Volume2, VolumeX, Users, Flag, FastForward } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { Crest } from "@/components/club/Crest";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { PlayerFace } from "@/components/player/PlayerFace";
import { Lance } from "@/components/game/Lance";
import { errMsg, supabase, clubCrestSrc } from "@/lib/supabase/client";
import { compStyle, EVENT_STYLE, kickoffLabel, STAGE_NAME, loadClubs, type ClubLite, type Decision, type MatchEvent, type MatchRow, type SceneData, type TickState } from "@/lib/game/match";
import type { Player } from "@/lib/game/types";
import type { KitDesign } from "@/lib/game/pixel";
import type { Option } from "@/lib/game/lances";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { drawPartidaAoVivo, type LiveState, type MPlayer, type MSide, type Scene } from "@/lib/pixel/match";
import { SceneView, GoalCutscene, HalftimeLocker } from "@/components/match/MatchScenes";
import { CoachPanel } from "@/components/match/CoachPanel";
import { ActionMatch, type GameClock } from "@/components/match/ActionMatch";
import { ligarTelaJogo } from "@/lib/telaJogo";
import { MatchLobby } from "@/components/match/MatchLobby";
import { ViagemDoJogo } from "@/components/match/ViagemCutscene";
import { HeatMap } from "@/components/match/HeatMap";
import { AfterMatch, CelebrationPicker } from "@/components/match/AfterMatch";
import { crowdStart, crowdStop, crowdGoal, crowdLevel, crowdLoop, crowdChant } from "@/lib/pixel/crowdAudio";

type Talk = { label: string; lines: string[]; eff: { perdendo: number; empatando: number; ganhando: number } };

type Lineup = { club_id: string; formation: string; starters: string[]; bench: string[]; slots?: string[] | null; tactic?: { ordered?: boolean; subs?: { out: string; in: string; minute: number }[]; instr?: Record<string, string>; out?: string[] } | null };
type Stat = { player_id: string; club_id: string; goals: number; assists: number; shots: number; tackles: number; saves: number; key_passes: number; rating: number; xp_gained: number;
  passes?: number | null; passes_ok?: number | null; heat?: string | null; fatigue?: number | null; fut_rating?: number | null };

const semAviso = () => () => {};
const dentroDaCidade = () => { try { return window.self !== window.top; } catch { return true; } };

export default function PartidaAoVivo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const naCidade = useSyncExternalStore(semAviso, dentroDaCidade, () => false);
  const { user, me, kits: myKits, refresh, myRoles, coach } = useGame();
  // tempo real: substituição/instrução do técnico aparece pra todo mundo
  const lineupPulse = useLive("escalacao");
  const firstPulse = useRef(lineupPulse);
  const [m, setM] = useState<MatchRow | null>(null);
  const [st, setSt] = useState<TickState | null>(null);
  const [clubs, setClubs] = useState<Record<string, ClubLite>>({});
  const [kits, setKits] = useState<Record<string, KitDesign>>({});
  const [lineups, setLineups] = useState<Lineup[]>([]);
  const [players, setPlayers] = useState<Record<string, Player>>({});
  const [events, setEvents] = useState<MatchEvent[]>([]);
  const [stats, setStats] = useState<Stat[]>([]);
  const [offset, setOffset] = useState(0);
  const [flash, setFlash] = useState<MatchEvent | null>(null);
  const [answered, setAnswered] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [sound, setSound] = useState(false);
  const [goalAt, setGoalAt] = useState<number | null>(null);
  const [talks, setTalks] = useState<Record<string, Talk> | null>(null);
  const [talked, setTalked] = useState(false);
  const [htEv, setHtEv] = useState<MatchEvent[]>([]);
  const tickN = useRef(0);
  const [celebrate, setCelebrate] = useState<MatchEvent | null>(null);
  const [streak, setStreak] = useState(0);
  const [refMsg, setRefMsg] = useState<string | null>(null);
  const meIdRef = useRef<string | null>(null);
  useEffect(() => { meIdRef.current = me?.id ?? null; }, [me?.id]);
  const [queue, setQueue] = useState<{ k: number; scene: Scene }[]>([]);
  const [goalCut, setGoalCut] = useState<{ ev: MatchEvent; kicker: string } | null>(null);
  const live = useRef<LiveState>({ home: null, away: null, running: false, attack: null, carrier: null, goal: null, heat: 0.5 });
  // relógio só quando há contagem regressiva na tela (intervalo ou decisão): fora disso a página não se redesenha 2x por segundo
  const needClock = !!(st?.halftime?.until || st?.decision);
  useEffect(() => {
    if (!needClock) return;
    const tick = () => setNow(Date.now());
    const t0 = setTimeout(tick, 0), t = setInterval(tick, 500);
    return () => { clearTimeout(t0); clearInterval(t); };
  }, [needClock]);
  const lastId = useRef(0);
  const finishedLoaded = useRef(false);
  // partida jogada: o tempo que aparece no site é o do FUT7 (mesmo minuto do placar do jogo)
  const [gclock, setGclock] = useState<GameClock | null>(null);
  const onClock = useCallback((c: GameClock) => setGclock((x) => (x && x.min === c.min && x.ht === c.ht && x.end === c.end && x.home === c.home && x.away === c.away ? x : c)), []);

  const loadStatic = useCallback(async () => {
    const sb = supabase();
    const { data } = await sb.from("matches").select("*").eq("id", id).single();
    if (!data) return;
    setM(data as MatchRow);
    const ids = [data.home_club_id, data.away_club_id];
    setClubs(await loadClubs(ids));
    const { data: k } = await sb.from("club_kits").select("club_id,kind,design").in("club_id", ids);
    // uniformes: mandante de titular, visitante mais de reserva, nunca com cores parecidas (ver lib/game/uniformes)
    const map = pickMatchKits(data.home_club_id, data.away_club_id, (k as KitRow[]) ?? [], String(id));
    setKits(map);
  }, [id]);

  const loadLineups = useCallback(async () => {
    const sb = supabase();
    const { data: lu } = await sb.from("lineups").select("club_id,formation,starters,bench,tactic,slots,captain_id").eq("match_id", id);
    const lus = (lu as Lineup[]) ?? [];
    setLineups(lus);
    const pids = lus.flatMap((l) => [...l.starters, ...l.bench]);
    if (pids.length) {
      const { data: ps } = await sb.from("players").select("*").in("id", pids);
      setPlayers(Object.fromEntries(((ps as Player[]) ?? []).map((p) => [p.id, p])));
    }
  }, [id]);
  useEffect(() => { if (lineupPulse !== firstPulse.current) void Promise.resolve().then(loadLineups); }, [lineupPulse, loadLineups]);

  const loadStats = useCallback(async () => {
    const { data } = await supabase().from("match_player_stats").select("*").eq("match_id", id);
    setStats((data as Stat[]) ?? []);
  }, [id]);

  useEffect(() => { void Promise.resolve().then(loadStatic); }, [loadStatic]);

  // relógio: avança a partida e busca os lances novos
  const speedRef = useRef(1);
  useEffect(() => {
    let alive = true, busy = false, last = 0;
    const run = async () => {
      if (busy) return;
      busy = true; last = Date.now();
      try { await step(); } finally { busy = false; }
    };
    const step = async () => {
      const sb = supabase();
      const { data, error } = await sb.rpc("match_tick", { p_match: id });
      if (!alive || error || !data) return;
      const s = data as TickState;
      setSt(s);
      speedRef.current = s.speed ?? 1;
      setOffset(Date.parse(s.server_now) - Date.now());
      const { data: ev } = await sb.from("match_events").select("*").eq("match_id", id).gt("id", lastId.current).order("id");
      const fresh = (ev as MatchEvent[]) ?? [];
      if (fresh.length) {
        lastId.current = fresh[fresh.length - 1].id;
        setEvents((e) => [...e, ...fresh]);
        const big = [...fresh].reverse().find((e) => e.kind === "cartao_vermelho");
        if (big && fresh.length < 12) setFlash(big);
        const vest = fresh.filter((e) => e.kind === "vestiario");
        const myGoal = fresh.length < 12 ? fresh.find((e) => e.kind === "gol" && e.player_id && e.player_id === meIdRef.current) : null;
        if (myGoal) setTimeout(() => setCelebrate(myGoal), 9000);   // depois da cena do gol
        if (vest.length && fresh.length < 12) setHtEv(vest);
        if (fresh.length < 12) window.dispatchEvent(new CustomEvent("match-fresh", { detail: fresh }));
        const goal = fresh.length < 12 ? [...fresh].reverse().find((e) => e.kind === "gol") : null;
        if (goal) window.dispatchEvent(new CustomEvent("club-goal", { detail: goal.club_id }));
        if (lineups.length === 0) loadLineups();
      }
      if (s.status !== "agendada" && lineups.length === 0) loadLineups();
      if (s.status === "encerrada") setSound(false);
      // estatísticas ao vivo (painel do treinador)
      if (s.status === "ao_vivo" && tickN.current++ % 3 === 0) void loadStats();
      if (s.status === "encerrada" && !finishedLoaded.current) {
        finishedLoaded.current = true;
        await Promise.all([loadStats(), loadLineups(), loadStatic()]);
        refresh();
      }
    };
    run();
    // ritmo: 1x a cada 1,5s; 1,5x e 2x (treinador) chamam o relógio mais vezes
    const t = setInterval(() => { if (!finishedLoaded.current && Date.now() - last >= 1500 / speedRef.current) void run(); }, 250);
    return () => { alive = false; clearInterval(t); };
  }, [id, lineups.length, loadLineups, loadStats, loadStatic, refresh]);

  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 2600); return () => clearTimeout(t); }, [flash]);
  useEffect(() => { if (!htEv.length) return; const t = setTimeout(() => setHtEv([]), 8000); return () => clearTimeout(t); }, [htEv]);

  const home = m ? clubs[m.home_club_id] : null, away = m ? clubs[m.away_club_id] : null;

  // times para os desenhos (bonequinhos com nome, número e uniforme)
  const sides = useMemo(() => {
    if (!m || !home || !away) return null;
    const mk = (cid: string, club: ClubLite): MSide | null => {
      const l = lineups.find((x) => x.club_id === cid);
      if (!l) return null;
      const ps = l.starters.map((sid) => players[sid]).filter(Boolean);
      if (!ps.length) return null;
      const kit = kits[cid] ?? ({ primary: club.colors?.primary ?? "#c8102e", secondary: club.colors?.secondary ?? "#ffffff" } as KitDesign);
      return {
        id: cid, tag: club.tag ?? "", formation: l.formation, crest: clubCrestSrc(club), colors: { p: club.colors?.primary ?? "#c8102e", s: club.colors?.secondary ?? "#ffffff" },
        players: ps.map((p, i) => ({ id: p.id, name: p.nickname, app: p.appearance, gk: p.position === "GOL", human: !!p.user_id, num: (p as Player & { shirt_number?: number | null }).shirt_number ?? (p.position === "GOL" ? 1 : i + 2),
          kit: p.position === "GOL" ? kits[cid + ":gk"] ?? kit : kit })),
      };
    };
    return { home: mk(m.home_club_id, home), away: mk(m.away_club_id, away) };
  }, [m, home, away, lineups, players, kits]);
  const mp = useCallback((id?: string | null): MPlayer | null => {
    if (!id || !sides) return null;
    return sides.home?.players.find((p) => p.id === id) ?? sides.away?.players.find((p) => p.id === id) ?? null;
  }, [sides]);
  const sideOf = useCallback((pid?: string | null) => (sides?.home?.players.some((p) => p.id === pid) ? "home" : sides?.away?.players.some((p) => p.id === pid) ? "away" : null), [sides]);

  /** monta a cena (com os bonequinhos certos) a partir do que o servidor gravou */
  const buildScene = useCallback((sd: SceneData, minute?: number): Scene | null => {
    const actor = mp(sd.actor);
    const side = sideOf(sd.actor);
    if (!actor || !side || !sides) return null;
    const mine = side === "home" ? sides.home : sides.away, theirs = side === "home" ? sides.away : sides.home;
    const target = mp(sd.target);
    const others = (mine?.players ?? []).filter((p) => !p.gk && p.id !== actor.id);
    const mates = target ? [target, ...others.filter((p) => p.id !== target.id)].slice(0, 4) : others.slice(0, 4);
    if (target && sd.type === "escanteio") mates.sort(() => 0.5 - ((target.num * 7) % 10) / 10);
    return {
      type: sd.type as Scene["type"], result: sd.result as Scene["result"], minute, actor, target, gk: mp(sd.gk) ?? theirs?.players.find((p) => p.gk) ?? null,
      def: mp(sd.def) ?? theirs?.players.find((p) => !p.gk) ?? null, mates, foes: (theirs?.players ?? []).filter((p) => !p.gk).slice(0, 4),
      option: sd.option, label: sd.label, decidedBy: sd.decided_by ?? null, gkChoice: sd.gk_choice ?? null, header: !!sd.header,
      colors: mine?.colors ?? { p: "#c8102e", s: "#fff" }, foeColors: theirs?.colors ?? { p: "#1d4ed8", s: "#fff" }, crest: mine?.crest, foeCrest: theirs?.crest,
    };
  }, [mp, sideOf, sides]);

  /** cena para quem vai decidir (e para quem assiste) */
  const decisionScene = useCallback((d: Decision): Scene | null => {
    const me2 = mp(d.player_id), side = sideOf(d.player_id);
    if (!me2 || !side || !sides) return null;
    const mine = side === "home" ? sides.home : sides.away, theirs = side === "home" ? sides.away : sides.home;
    const opp = (theirs?.players ?? []).filter((p) => !p.gk), gkOpp = theirs?.players.find((p) => p.gk) ?? null;
    const base = { colors: mine?.colors ?? { p: "#c8102e", s: "#fff" }, foeColors: theirs?.colors ?? { p: "#1d4ed8", s: "#fff" }, crest: mine?.crest, foeCrest: theirs?.crest, result: "certo" as const };
    const tos = d.options.map((o) => mp(o.to)).filter(Boolean) as MPlayer[];
    if (d.category === "goleiro") return { ...base, type: d.kind === "penalti" ? "penalti" : "chute", actor: opp[opp.length - 1] ?? me2, gk: me2 };
    if (d.category === "defesa") return { ...base, type: "drible", actor: opp[opp.length - 1] ?? me2, def: me2 };
    if (d.kind === "escanteio") return { ...base, type: "escanteio", actor: me2, mates: tos.length ? tos : (mine?.players ?? []).filter((p) => !p.gk && p.id !== me2.id).slice(0, 4), foes: opp.slice(0, 4), gk: gkOpp };
    if (d.category === "passes") return { ...base, type: "passe", actor: me2, target: tos[0] ?? null, def: opp[0] ?? null };
    if (d.category === "dribles") return { ...base, type: "drible", actor: me2, def: opp[0] ?? null };
    return { ...base, type: d.kind === "penalti" ? "penalti" : d.kind === "falta" ? "falta" : "chute", actor: me2, gk: gkOpp, foes: opp.slice(0, 4), def: opp[0] ?? null, header: d.options.some((o) => o.id === "cabeca") };
  }, [mp, sideOf, sides]);

  // lances novos → cenas na fila (todo mundo vê) e gol importante → cena grande
  useEffect(() => {
    const on = (e: Event) => {
      const fresh = (e as CustomEvent<MatchEvent[]>).detail;
      const add: { k: number; scene: Scene }[] = [];
      for (const ev of fresh) {
        const sd = ev.data.scene;
        if (!sd) continue;
        if (ev.kind === "gol") {
          const kicker = bigGoal(ev, sd);
          if (kicker && mp(ev.player_id)) { setGoalCut({ ev, kicker }); continue; }
        }
        const sc = buildScene(sd, ev.minute);
        if (sc) add.push({ k: ev.id, scene: sc });
      }
      if (add.length) setQueue((q) => [...q, ...add].slice(-4));
    };
    // gol que merece a cena grande: nosso gol de empate/virada depois dos 70' (proporcional) ou qualquer gol em competição grande
    const bigGoal = (ev: MatchEvent, sd: SceneData): string | null => {
      const ck = st?.competition?.kind ?? null;
      if (ck && ["copa", "supercopa", "internacional"].includes(ck)) return `Gol na ${st?.competition?.name ?? "competição"}!`;
      const myClub = me?.club_id;
      if (!m || !myClub || ev.club_id !== myClub || !sd.score) return null;
      const late = ev.minute >= Math.round(((st?.minutes ?? 40) * 70) / 90);
      if (!late) return null;
      const iAmHome = myClub === m.home_club_id;
      const [hg2, ag2] = sd.score, mineG = iAmHome ? hg2 : ag2, theirG = iAmHome ? ag2 : hg2;
      if (mineG === theirG) return "Gol de empate!";
      if (mineG === theirG + 1) {
        const wasBehind = events.some((e) => e.kind === "gol" && e.data.scene?.score && (iAmHome ? e.data.scene.score[0] < e.data.scene.score[1] : e.data.scene.score[1] < e.data.scene.score[0]));
        return wasBehind ? "Gol da virada!" : "Gol da vitória!";
      }
      return null;
    };
    window.addEventListener("match-fresh", on);
    return () => window.removeEventListener("match-fresh", on);
  }, [buildScene, mp, me?.club_id, m, st?.competition, st?.minutes, events]);

  // gol: torcida do mandante explode (som e arquibancada); gol do visitante: silêncio
  useEffect(() => {
    const on = (e: Event) => {
      const club = (e as CustomEvent<string>).detail;
      const isHome = club === m?.home_club_id;
      setGoalAt(performance.now());
      if (sound) crowdGoal(isHome);
    };
    window.addEventListener("club-goal", on);
    return () => window.removeEventListener("club-goal", on);
  }, [m?.home_club_id, sound]);
  const heat = Math.min(1, ((st?.crowd?.factor ?? 3) / 8));
  useEffect(() => {
    if (!sound) { crowdStop(); return; }
    crowdStart(heat); crowdLoop(heat); crowdChant("vamos");
    return () => crowdStop();
  }, [sound]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sound) crowdLevel(heat * (st?.status === "ao_vivo" ? 1 : 0.4)); }, [sound, heat, st?.status]);

  // intervalo: o treinador humano escolhe a conversa do vestiário
  const ht = st?.halftime ?? null;
  // treinador (humano) de um dos times: vê o painel com estatísticas e notas ao vivo
  const myClubId = m && me?.club_id && [m.home_club_id, m.away_club_id].includes(me.club_id) ? me.club_id : null;
  const iCoach = !!myClubId && (myRoles.includes("treinador") || (!!coach && !coach.is_ai && coach.player_id === me?.id));
  // minha partida (sala e jogo): tela cheia sozinha; acabou, volta ao normal pra ver o resultado
  const minhaPartida = (st?.status ?? m?.status) === "ao_vivo" && st?.mode === "acao"
    && (iCoach || (!!me && lineups.some((l) => l.starters.includes(me.id) || l.bench.includes(me.id) || (l.tactic?.out ?? []).includes(me.id))));
  useEffect(() => (minhaPartida ? ligarTelaJogo() : undefined), [minhaPartida]);
  const mySide = ht && user ? (ht.home_coach === user.id ? "home" : ht.away_coach === user.id ? "away" : null) : null;
  const needTalk = !!ht && !ht.done && !!mySide && !ht[mySide] && !talked;
  useEffect(() => { if ((ht || htEv.length) && !talks) supabase().rpc("talk_pool").then(({ data }) => setTalks(data as Record<string, Talk>)); }, [ht, htEv.length, talks]);
  // estado do campo ao vivo (o desenho lê a cada quadro)
  useEffect(() => {
    const lastEv = [...events].reverse().find((e) => e.club_id && e.player_id);
    const lastGoal = [...events].reverse().find((e) => e.kind === "gol");
    const L = live.current;
    L.home = sides?.home ?? null; L.away = sides?.away ?? null;
    L.running = (st?.status ?? m?.status) === "ao_vivo" && !(st?.halftime && !st.halftime.done);
    L.attack = lastEv ? (lastEv.club_id === m?.home_club_id ? "home" : "away") : null;
    if (lastEv && ["desarme", "defesa"].includes(lastEv.kind)) L.attack = L.attack === "home" ? "home" : "away";
    L.carrier = lastEv?.player_id ?? null;
    L.heat = heat;
    if (lastGoal && goalAt && (!L.goal || L.goal.at < goalAt / 1000)) L.goal = { side: lastGoal.club_id === m?.home_club_id ? "home" : "away", at: goalAt / 1000 };
  }, [events, sides, st, m, heat, goalAt]);
  // eslint-disable-next-line react-hooks/refs -- o desenho só lê o ref a cada quadro, fora do render
  const draw = useMemo(() => drawPartidaAoVivo(() => live.current), []);
  const nextScene = useCallback(() => setQueue((q) => q.slice(1)), []);
  const closeGoal = useCallback(() => setGoalCut(null), []);
  // partida jogada: o placar do FUT7 aparece na hora, sem esperar o relógio do banco
  const onActionScore = useCallback((h: number, a: number) => setSt((x) => (x ? { ...x, home_goals: h, away_goals: a } : x)), []);
  const dec = st?.decision ?? null;
  const myDecision = dec && user && dec.user_id === user.id && answered !== dec.id ? dec : null;
  const myDecId = myDecision?.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a cena só muda quando muda a decisão
  const myScene = useMemo(() => (myDecision ? decisionScene(myDecision) : null), [myDecId, decisionScene]);
  const lastPlayer = useMemo(() => [...events].reverse().find((e) => e.player_id)?.player_id ?? null, [events]);

  if (!m || !home || !away) return <p className="text-muted">Carregando partida…</p>;
  const status = st?.status ?? m.status;
  const hg = st?.home_goals ?? m.home_goals, ag = st?.away_goals ?? m.away_goals;
  // jogo com humano: primeiro a sala (todos prontos), depois joga-se no FUT7 no lugar da transmissão simulada
  const lobby = status === "ao_vivo" ? st?.lobby ?? null : null;
  const acao = status === "ao_vivo" && st?.mode === "acao" && !lobby && lineups.length > 0;
  const clk = acao ? gclock : null;
  const minuteNow = clk ? clk.min : st?.minute ?? m.minute;
  const coachClub = iCoach ? myClubId : null;
  const serie = st?.competition?.name?.match(/s[ée]rie\s+([a-d])\b/i)?.[1]?.toUpperCase() ?? null;

  async function resolve(option: Option, acc: number) {
    const { data, error } = await supabase().rpc("answer_decision", { p_decision: myDecision!.id, p_option: option.id, p_timing: Number(acc.toFixed(3)) });
    if (error) throw new Error(errMsg(error));
    const r = data as { success: boolean; text: string; relations?: { who: string; d: number }[] };
    setStreak((x) => (r.success ? x + 1 : 0));
    return r;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      {/* aberta por cima da cidade: o link fecha o jogo e volta pra ela (GameShell cuida disso) */}
      <Link href={naCidade ? "/jogo/vida" : "/jogo/partidas"} className={naCidade ? "btn btn-ghost !min-h-9 !px-3 text-xs" : "inline-flex items-center gap-1 text-sm text-muted hover:text-chalk"}><ArrowLeft size={14} /> {naCidade ? "Voltar pra cidade" : "Partidas"}</Link>

      {/* jogo fora: o avião pousa no estado do rival antes do apito (uma vez por jogo) */}
      {lobby && me && myClubId === away.id && lineups.some((l) => l.club_id === away.id && l.starters.length > 0 && l.starters.every((pid) => players[pid])) && (
        <ViagemDoJogo matchId={id} me={me} home={home} away={away} when={m.scheduled_at} kit={kits[away.id] ?? null}
          squad={(lineups.find((l) => l.club_id === away.id)?.starters ?? []).map((pid) => players[pid]).filter(Boolean)} />
      )}

      {/* placar (na sala, com o celular deitado, some pra sobrar espaço) */}
      <section className={`panel overflow-hidden ${lobby ? "baixa-some" : ""}`}>
        <div className="flex items-center gap-3 p-4 sm:gap-6 sm:p-5">
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
            <Crest club={home} size={64} />
            <p className="font-pixel w-full truncate text-base sm:text-xl">{home.short_name}</p>
          </div>
          <div className="text-center">
            <p className="font-jersey text-6xl leading-none sm:text-7xl">{status === "agendada" ? "x" : `${hg} x ${ag}`}</p>
            <p className="mt-1 text-xs uppercase tracking-wider">
              {status === "ao_vivo" ? (lobby ? <span className="chip bg-gold text-ink">ANTES DO APITO</span>
                : clk?.ht ? <span className="chip bg-gold text-ink">INTERVALO</span>
                : <span className="chip blink bg-red text-ink">AO VIVO {minuteNow}&apos;</span>)
                : status === "encerrada" ? <span className="text-muted">Encerrada</span>
                : <span className="text-muted">{kickoffLabel(m.scheduled_at)}</span>}
            </p>
            {(() => {
              const cs = compStyle(st?.competition ?? null);
              const stage = m.stage ? `${STAGE_NAME[m.stage] ?? m.stage}${m.stage === "grupos" && m.grp ? ` ${m.grp}` : ""}${m.leg === 1 ? " • ida" : m.leg === 2 ? " • volta" : ""}` : m.round ? `Rodada ${m.round}` : "";
              return (
                <p className="mt-1 text-[11px] font-bold" style={{ color: cs.color }}>
                  {st?.competition?.name ? cs.label : ""}{stage ? ` • ${stage}` : ""}
                  {m.pens_home != null && <span className="block text-gold">Pênaltis: {m.pens_home} x {m.pens_away}</span>}
                </p>
              );
            })()}
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
            <Crest club={away} size={64} />
            <p className="font-pixel w-full truncate text-base sm:text-xl">{away.short_name}</p>
          </div>
        </div>
        {status === "ao_vivo" && st && (
          <div className="h-1.5 bg-bg2"><div className="h-full bg-grass transition-[width] duration-1000" style={{ width: `${Math.min(100, ((minuteNow + (clk ? clk.sec / 60 : 0)) / st.minutes) * 100)}%` }} /></div>
        )}
      </section>

      {/* transmissão: estádio + campo com os jogadores; cenas dos lances por cima (todo mundo vê) */}
      <section className="panel overflow-hidden">
        {lobby && st ? (
          <MatchLobby matchId={id} lobby={lobby} home={home} away={away} userId={user?.id ?? null} coachClub={coachClub} lineups={lineups} players={players} kits={kits}
            styles={st.fut?.style ?? null} offset={offset} onChanged={() => { void loadLineups(); }} />
        ) : acao && st ? (
          <ActionMatch matchId={id} home={home} away={away} lineups={lineups} players={players} kits={kits} minutes={st.minutes} serie={serie}
            crowd={st.crowd ? { publico: st.crowd.publico, fans: st.crowd.fans } : null} me={me} hostSid={st.host_sid ?? null} hostAlive={!!st.host_alive}
            onScore={onActionScore} fut={st.fut ?? null} onClock={onClock} coachClub={coachClub} onLineupChanged={() => { void loadLineups(); void loadStats(); }} />
        ) : (
        <div className="relative aspect-[16/9] bg-ink">
          <PixelCanvas w={320} h={180} draw={draw} fps={24} label={`${home.short_name} x ${away.short_name} ao vivo`} />
          {queue[0] && <SceneView key={queue[0].k} scene={queue[0].scene} onEnd={nextScene} />}
          {!queue[0] && status === "ao_vivo" && (
            <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-1.5 rounded-md border-2 border-ink bg-ink/85 px-2 py-1 text-chalk shadow-[0_3px_0_#000] sm:left-3 sm:top-3">
              <Crest club={home} size={18} /><span className="font-pixel text-sm">{home.tag}</span>
              <span className="font-jersey px-1 text-2xl leading-none text-gold">{hg}-{ag}</span>
              <span className="font-pixel text-sm">{away.tag}</span><Crest club={away} size={18} />
              <span className="ml-1 rounded bg-red px-1 text-[10px] font-bold text-ink">{st?.minute ?? m.minute}&apos;</span>
            </div>
          )}
          {status === "ao_vivo" && (
            <div className="absolute bottom-2 left-2 z-10 flex items-center gap-1 rounded-md border-2 border-ink bg-ink/80 p-1 text-xs font-bold" role="group" aria-label="Velocidade da partida">
              <FastForward size={14} className="mx-1 text-gold" />
              {iCoach ? [1, 1.5, 2].map((v) => (
                <button key={v} onClick={async () => { const { error } = await supabase().rpc("set_match_speed", { p_match: id, p_speed: v }); if (error) setRefMsg(errMsg(error)); else setSt((x) => (x ? { ...x, speed: v } : x)); }}
                  className={`rounded px-1.5 py-0.5 ${(st?.speed ?? 1) === v ? "bg-gold text-ink" : "text-chalk hover:bg-white/10"}`} aria-pressed={(st?.speed ?? 1) === v}>
                  {String(v).replace(".", ",")}x
                </button>
              )) : <span className="px-1 text-chalk" title="Só o treinador muda a velocidade">{String(st?.speed ?? 1).replace(".", ",")}x</span>}
            </div>
          )}
          <button onClick={() => setSound((v) => !v)} className="absolute bottom-2 right-2 z-10 flex items-center gap-1 rounded-md border-2 border-ink bg-ink/80 px-2 py-1 text-xs font-bold text-chalk" aria-label={sound ? "Desligar som da torcida" : "Ligar som da torcida"}>
            {sound ? <Volume2 size={14} /> : <VolumeX size={14} />} {sound ? "Som ligado" : "Ligar som"}
          </button>
        </div>
        )}
        <div className="grid gap-2 p-3 text-xs sm:grid-cols-3">
          <p className="flex items-center gap-1.5"><Flag size={14} className="shrink-0 text-gold" /><span><b>{st?.referee?.name ?? "Juiz a definir"}</b>{st?.referee && <span className="text-muted"> • {st.referee.label}</span>}</span></p>
          <p className="flex items-center gap-1.5"><Users size={14} className="shrink-0 text-grass" />{st?.crowd ? <span><b>{st.crowd.publico.toLocaleString("pt-BR")}</b> torcedores do {home.short_name}{st.crowd.cheap ? " (ingresso popular)" : ""} • empurrão <b className="text-grass">+{st.crowd.factor}%</b></span> : <span className="text-muted">Portões abrem no apito inicial</span>}</p>
          {st?.strength && <p className="text-muted">Força em campo: <b className="text-chalk">{st.strength.home}</b> x <b className="text-chalk">{st.strength.away}</b>{st.competition?.name ? <> • {st.competition.name}</> : null}</p>}
          {status === "ao_vivo" && !lobby && me && lineups.some((l) => l.starters.includes(me.id)) && (
            <button className="btn btn-ghost !min-h-8 !px-2.5 text-xs" title="Pode ganhar a torcida… ou levar amarelo"
              onClick={async () => { const { data, error } = await supabase().rpc("complain_referee", { p_match: id }); setRefMsg(error ? errMsg(error) : (data as { text: string }).text); setTimeout(() => setRefMsg(null), 4000); }}>
              Reclamar com o juiz
            </button>
          )}
          {refMsg && <p className="w-full text-xs text-gold">{refMsg}</p>}
        </div>
      </section>

      {/* intervalo: vestiário que todo mundo vê (na partida jogada ele aparece dentro do próprio jogo) */}
      {!acao && m && sides && ((ht && !ht.done && status === "ao_vivo") || htEv.length > 0) && (() => {
        const view: "home" | "away" = mySide ?? (me?.club_id === m.away_club_id ? "away" : "home");
        const cid = view === "home" ? m.home_club_id : m.away_club_id;
        const ev = htEv.find((e) => e.club_id === cid);
        const key = (ev?.data as { talk?: string } | undefined)?.talk ?? (ht?.[view] as string | undefined) ?? (mySide === view && talked ? "…" : null);
        const quoted = ev?.data.text?.match(/"(.+)"/)?.[1] ?? null;
        const line = quoted ?? (key && talks?.[key] ? talks[key].lines[0] : null);
        const eff = (ev?.data as { eff?: number } | undefined)?.eff ?? null;
        const coachP = ev?.player_id ? players[ev.player_id] : null;
        const left = ht?.until && now ? Math.max(0, Math.ceil((Date.parse(ht.until) - offset - now) / 1000)) : null;
        return (
          <HalftimeLocker side={view === "home" ? sides.home : sides.away} coachApp={(coachP?.appearance ?? (mySide ? me?.appearance : null)) ?? null}
            coachName={coachP?.nickname ?? (mySide ? me?.nickname ?? "Treinador" : "Treinador")} score={`${hg} x ${ag}`}
            talk={key && key !== "…" ? key : null} line={line} eff={eff} secondsLeft={ev ? null : left}
            talks={needTalk ? talks : null}
            onPick={needTalk ? async (k) => { const { error } = await supabase().rpc("halftime_talk", { p_match: id, p_talk: k }); if (!error) setTalked(true); } : undefined}
            onClose={ev ? () => setHtEv([]) : undefined} />
        );
      })()}

      {/* decisão minha */}
      {myDecision && me && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm">
          <div className="w-full max-w-2xl">
            <Lance key={myDecision.id} situation={myDecision.situation} options={myDecision.options} attrs={me.attrs} appearance={me.appearance}
              kit={myKits.find((k) => k.kind === (me.position === "GOL" ? "goleiro" : "titular"))?.design ?? null} goalkeeper={myDecision.category === "goleiro"}
              label={`${st?.minute ?? ""}' • sua decisão`} weight={myDecision.weight ?? 1} scene={myScene} deadline={Date.parse(myDecision.expires_at) - offset}
              resolver={resolve} autoContinueMs={3200} condition={me?.condition} hot={streak >= 2} onDone={() => setAnswered(myDecision.id)} />
          </div>
        </div>
      )}

      {/* outro humano decidindo: todo mundo vê as opções na hora */}
      {dec && !myDecision && status === "ao_vivo" && (
        <div className="panel float-in overflow-hidden border-gold">
          <div className="flex items-center gap-3 border-b-2 border-ink bg-gold/10 p-3">
            {players[dec.player_id] && <PlayerFace photo={players[dec.player_id].photo_url} appearance={players[dec.player_id].appearance} size={40} />}
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gold">{(dec.weight ?? 1) >= 3 ? "Lance decisivo" : (dec.weight ?? 1) === 2 ? "Lance importante" : "Decisão ao vivo"}{dec.club_id && clubs[dec.club_id] ? ` • ${clubs[dec.club_id].short_name}` : ""}</p>
              <p className="font-pixel truncate text-lg leading-tight"><b>{dec.nickname}</b> está decidindo…</p>
              <p className="truncate text-xs text-muted">{dec.situation}</p>
            </div>
            <div className="text-center"><Hourglass size={16} className="blink mx-auto text-gold" /><p className="font-jersey text-2xl leading-none">{now ? Math.max(0, Math.ceil((Date.parse(dec.expires_at) - offset - now) / 1000)) : "…"}s</p></div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 p-2 sm:grid-cols-4">
            {dec.options.map((o) => (
              <div key={o.id} className="rounded-md border border-line bg-panel2 px-2 py-1.5 text-xs">
                <p className="font-semibold leading-tight">{o.to_name ? o.label.replace(` → ${o.to_name}`, "").replace(`: ${o.to_name}`, "").replace(` com ${o.to_name}`, "") : o.label}</p>
                {o.to_name && <p className="truncate font-bold text-gold">{o.to_name}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* lance em destaque */}
      {flash && (
        <div className={`panel float-in p-4 text-center ${flash.kind === "gol" ? "border-gold" : "border-blue"}`}>
          <p className={`font-pixel text-3xl ${flash.kind === "gol" ? "text-gold" : flash.kind === "cartao_vermelho" ? "text-red" : "text-blue"}`}>{flash.kind === "cartao_vermelho" ? "EXPULSO!" : ""}</p>
          <p className="mt-1 text-sm">{flash.data.text}</p>
        </div>
      )}

      {iCoach && myClubId && lineups.length > 0 && status !== "agendada" && (
        <CoachPanel clubIds={[myClubId, myClubId === m.home_club_id ? m.away_club_id : m.home_club_id]} clubs={clubs} lineups={lineups} players={players} stats={stats}
          events={events} kits={kits} m={m} live={status === "ao_vivo" && !lobby} onChanged={() => { void loadLineups(); void loadStats(); }} />
      )}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/* escalações */}
        <section className="panel p-4">
          <h2 className="font-pixel mb-2 text-lg">Em campo</h2>
          {lineups.length === 0 ? <p className="text-sm text-muted">Escalações saem no apito inicial.</p> : (
            <div className="grid grid-cols-2 gap-3">
              {[m.home_club_id, m.away_club_id].map((cid) => {
                const l = lineups.find((x) => x.club_id === cid); const c = clubs[cid];
                return (
                  <div key={cid}>
                    <div className="mb-1.5 flex items-center gap-1.5">{c && <Crest club={c} size={18} />}<p className="font-pixel truncate text-sm">{c?.short_name}</p><span className="text-[10px] text-muted">{l?.formation}</span></div>
                    <ul className="space-y-1">
                      {(l?.starters ?? []).map((sid) => players[sid]).filter(Boolean).map((p) => {
                        const s2 = stats.find((x) => x.player_id === p.id);
                        return (
                          <li key={p.id} className={`flex items-center gap-1.5 rounded px-1 py-0.5 text-xs ${p.id === lastPlayer ? "bg-gold/15" : ""}`}>
                            <PixelPlayer appearance={p.appearance} kit={p.position === "GOL" ? kits[cid + ":gk"] ?? kits[cid] : kits[cid]} goalkeeper={p.position === "GOL"} size={22} />
                            <span className={`min-w-0 flex-1 truncate ${p.id === me?.id ? "font-bold text-gold" : p.user_id ? "font-bold text-grass" : ""}`}>{p.nickname}</span>
                            <span className="text-[10px] text-muted">{p.position}</span>
                            {s2?.goals ? <span>{"⚽".repeat(Math.min(3, s2.goals))}</span> : null}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* narração */}
        <section className="panel flex max-h-[460px] flex-col p-4">
          <h2 className="font-pixel mb-2 text-lg">Lance a lance</h2>
          {status === "agendada" && <p className="text-sm text-muted">Jogo marcado para {kickoffLabel(m.scheduled_at)}. No dia do jogo, aperte <b className="text-gold">Jogar</b> no topo da tela e a partida começa ao vivo aqui.</p>}
          <ol className="flex-1 space-y-1.5 overflow-y-auto pr-1">
            {[...events].reverse().map((e) => {
              const sty = EVENT_STYLE[e.kind] ?? EVENT_STYLE.jogada;
              const side = e.club_id === m.home_club_id ? home : e.club_id === m.away_club_id ? away : null;
              return (
                <li key={e.id} className={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-sm ${sty.cls}`}>
                  <span className="w-8 shrink-0 font-jersey text-lg leading-tight text-muted">{e.minute}&apos;</span>
                  <span className="shrink-0">{sty.icon}</span>
                  <span className="min-w-0 flex-1">{e.data.text}</span>
                  {side && <Crest club={side} size={18} />}
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      {goalCut && (() => {
        const sc = goalCut.ev.data.scene!;
        const scorer = mp(goalCut.ev.player_id)!; const side = sideOf(scorer.id);
        const mine = side === "home" ? sides?.home : sides?.away, theirs = side === "home" ? sides?.away : sides?.home;
        return <GoalCutscene goal={{ scorer, mates: (mine?.players ?? []).filter((p) => !p.gk && p.id !== scorer.id).slice(0, 4), gk: theirs?.players.find((p) => p.gk) ?? null,
          colors: mine?.colors ?? { p: "#c8102e", s: "#fff" }, foeColors: theirs?.colors ?? { p: "#1d4ed8", s: "#fff" }, option: sc.option, crest: mine?.crest }}
          scorerName={scorer.name} kicker={goalCut.kicker} minute={goalCut.ev.minute} score={sc.score ? `${sc.score[0]} x ${sc.score[1]}` : undefined} onClose={closeGoal} />;
      })()}

      {status === "encerrada" && me && <AfterMatch matchId={id} played={lineups.some((l) => l.starters.includes(me.id) || l.bench.includes(me.id) || (l.tactic?.out ?? []).includes(me.id))} />}
      {celebrate && status === "ao_vivo" && <CelebrationPicker eventId={celebrate.id} minute={celebrate.minute} onClose={() => setCelebrate(null)} />}
      {status === "encerrada" && stats.length > 0 && <Summary stats={stats} players={players} m={m} home={home} away={away} meId={me?.id} />}
    </div>
  );
}

function Summary({ stats, players, m, home, away, meId }: { stats: Stat[]; players: Record<string, Player>; m: MatchRow; home: ClubLite; away: ClubLite; meId?: string }) {
  const mine = stats.find((s) => s.player_id === meId);
  const mvp = m.mvp_player_id ? players[m.mvp_player_id] : null;
  const col = (cid: string) => [...stats].filter((s) => s.club_id === cid).sort((a, b) => b.rating - a.rating);
  // partida jogada no FUT7: passes certos, mapa de calor e fôlego gasto
  const played = stats.some((s) => s.passes != null || s.heat);
  const withHeat = stats.filter((s) => s.heat);
  const [heatOf, setHeatOf] = useState<string | null>(null);
  const hp = withHeat.find((s) => s.player_id === heatOf) ?? withHeat.find((s) => s.player_id === meId) ?? withHeat.find((s) => s.player_id === m.mvp_player_id) ?? withHeat[0];
  const pct = (s: Stat) => (s.passes ? `${s.passes_ok ?? 0}/${s.passes}` : "");
  return (
    <section className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {mvp && (
          <div className="panel flex items-center gap-4 border-gold p-4">
            <Trophy className="text-gold" />
            <PlayerFace photo={mvp.photo_url} appearance={mvp.appearance} size={52} />
            <div><p className="label">Craque do jogo</p><p className="font-pixel text-xl">{mvp.nickname}</p></div>
          </div>
        )}
        {mine && (
          <div className="panel flex items-center justify-between p-4">
            <div><p className="label">Sua partida</p><p className="text-sm">{mine.goals} gol(s) • {mine.assists} assist. • {mine.tackles} desarmes • {mine.saves} defesas</p>
              {played && <p className="text-xs text-muted">{mine.passes ? `${mine.passes_ok ?? 0} de ${mine.passes} passes certos • ` : ""}{mine.fatigue != null ? `gastou ${mine.fatigue} de fôlego` : ""}</p>}</div>
            <div className="text-right"><p className="font-jersey text-4xl text-gold">{Number(mine.rating).toFixed(1)}</p><p className="text-xs text-grass">+{mine.xp_gained} XP</p></div>
          </div>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {[home, away].map((c) => (
          <div key={c.id} className="panel p-4">
            <div className="mb-2 flex items-center gap-2"><Crest club={c} size={22} /><p className="font-pixel">{c.short_name}</p></div>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[10px] uppercase text-muted"><th className="py-1">Jogador</th><th>G</th><th>A</th><th>Fin</th><th>Des</th><th>Def</th>{played && <th title="Passes certos / tentados">Pas</th>}<th className="text-right">Nota</th></tr></thead>
              <tbody>
                {col(c.id).map((s) => (
                  <tr key={s.player_id} className={`border-t border-line/60 ${s.player_id === meId ? "text-gold" : ""}`}>
                    <td className="max-w-[130px] truncate py-1">{players[s.player_id]?.nickname ?? "—"}</td>
                    <td>{s.goals || ""}</td><td>{s.assists || ""}</td><td>{s.shots || ""}</td><td>{s.tackles || ""}</td><td>{s.saves || ""}</td>
                    {played && <td className="text-xs">{pct(s)}</td>}
                    <td className="text-right font-bold">{Number(s.rating).toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      {hp?.heat && (
        <div className="panel grid gap-4 p-4 md:grid-cols-[1fr_220px]">
          <HeatMap heat={hp.heat} flip={hp.club_id === away.id}
            label={`Onde ${players[hp.player_id]?.nickname ?? "ele"} mais ficou em campo (atacando para a direita).`} />
          <div className="space-y-2">
            <p className="font-pixel">Mapa de calor</p>
            <select className="input w-full text-sm" value={hp.player_id} onChange={(e) => setHeatOf(e.target.value)} aria-label="Jogador do mapa de calor">
              {[home, away].map((c) => (
                <optgroup key={c.id} label={c.short_name}>
                  {withHeat.filter((s) => s.club_id === c.id).map((s) => <option key={s.player_id} value={s.player_id}>{players[s.player_id]?.nickname ?? "—"}</option>)}
                </optgroup>
              ))}
            </select>
            <p className="text-xs text-muted">{hp.passes ? `${hp.passes_ok ?? 0} de ${hp.passes} passes certos (${Math.round(((hp.passes_ok ?? 0) / hp.passes) * 100)}%)` : "Sem passes."}</p>
            {hp.fatigue != null && <p className="text-xs text-muted">Fôlego gasto: {hp.fatigue}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
