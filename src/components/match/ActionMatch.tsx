"use client";
// Partida jogada: o FUT7 dentro do The Club. Cada amigo controla o próprio jogador;
// o navegador do "anfitrião" roda o jogo, grava gols/cartões e o resultado no banco.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Volume2, VolumeX, Wifi, WifiOff, Gamepad2, ClipboardList } from "lucide-react";
import { supabase, errMsg } from "@/lib/supabase/client";
import { AcaoNet, type FutInput } from "@/lib/game/acaoNet";
import { buildFutTeam, futBench, futConfig, futForm, futLook, type FutTeam, type MatchFut } from "@/lib/game/acao";
import { Crest } from "@/components/club/Crest";
import { TeamTactics } from "@/components/match/TeamTactics";
import { useTelaCheia } from "@/components/match/useTelaCheia";
import { VireCelular } from "@/components/ui/VireCelular";
import { ouvirToques, sairTela, voltarTela } from "@/lib/telaJogo";
import type { ClubLite } from "@/lib/game/match";
import type { Player } from "@/lib/game/types";
import type { KitDesign } from "@/lib/game/pixel";

type Lineup = { club_id: string; formation: string; starters: string[]; bench: string[]; slots?: string[] | null; captain_id?: string | null; tactic?: { subs?: unknown[] } | null };
export type GameClock = { min: number; sec: number; half: number; ht: boolean; end: boolean; home: number; away: number };
type Entrada = { status: string; mode: string; host: boolean; host_sid: string | null; minute: number; minutes: number; home_goals: number; away_goals: number };
type FromGame =
  | { t: "ready" } | { t: "started" }
  | { t: "snap"; s: unknown }
  | { t: "in"; I: FutInput }
  | { t: "ck"; min: number; home: number; away: number }
  | { t: "ev"; k: string; club: string; pid: string | null; ast?: string | null; min: number; text: string; score?: [number, number] }
  | { t: "ht" }
  | { t: "pick"; k: string }
  | ({ t: "clock" } & GameClock)
  | { t: "sub"; club: string; out: string; in: string }
  | { t: "end"; home: number; away: number; stats: { pid: string; club: string; shots: number; tackles: number; saves: number; key_passes: number }[] };
type Intervalo = { done?: boolean; home?: string; away?: string; home_eff?: number | null; away_eff?: number | null } | null;

const newSid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2));

export function ActionMatch(props: {
  matchId: string; home: ClubLite; away: ClubLite; lineups: Lineup[]; players: Record<string, Player>; kits: Record<string, KitDesign>;
  minutes: number; serie: string | null; crowd: { publico: number; fans: number } | null; me: Player | null;
  hostSid: string | null; hostAlive: boolean; onScore: (h: number, a: number) => void; fut: MatchFut | null;
  /** relógio do jogo (o site mostra o mesmo tempo do FUT7) */
  onClock?: (c: GameClock) => void;
  /** clube que eu treino nesse jogo: libera a prancheta (estilo, formação, trocas) sem pausar */
  coachClub?: string | null; onLineupChanged?: () => void;
}) {
  const { matchId, home, away, lineups, players, kits, minutes, serie, crowd, me, hostSid, hostAlive, onScore, fut, onClock, coachClub, onLineupChanged } = props;
  const [board, setBoard] = useState(false);
  // escudos em imagem pequena para o placar do jogo
  const [crests, setCrests] = useState<[string | null, string | null]>([null, null]);
  const crestBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let alive = true;
    const els = crestBox.current?.children;
    if (!els) return;
    void Promise.all([0, 1].map((i) => crestPng(els[i] as HTMLElement | undefined))).then((r) => { if (alive) setCrests([r[0], r[1]]); });
    return () => { alive = false; };
  }, [home, away]);
  const futRef = useRef(fut);
  useEffect(() => { futRef.current = fut; }, [fut]);
  const sid = useMemo(() => newSid(), []);
  const frame = useRef<HTMLIFrameElement>(null);
  const net = useRef<AcaoNet | null>(null);
  const [role, setRole] = useState<"host" | "client" | null>(null);
  const [entry, setEntry] = useState<Entrada | null>(null);
  const [gen, setGen] = useState(0);            // recarrega o jogo quando muda o papel
  const [link, setLink] = useState<string>("conectando");
  const [sound, setSound] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [friends, setFriends] = useState<string[]>([]);
  const roleRef = useRef(role);
  useEffect(() => { roleRef.current = role; }, [role]);
  const [readyGen, setReadyGen] = useState(-1);
  const setupGen = useRef(-1);
  const peersRef = useRef<string[]>([]);
  const ended = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const htBusy = useRef(false);
  const sentStyle = useRef("");
  const sentForms = useRef("");
  const lastStarters = useRef<Record<string, string[]> | null>(null);

  const teams = useMemo(() => {
    const lh = lineups.find((l) => l.club_id === home.id), la = lineups.find((l) => l.club_id === away.id);
    if (!lh || !la || lh.starters.some((x) => !players[x]) || la.starters.some((x) => !players[x])) return null;
    return [buildFutTeam(home, lh, players, kits[home.id], kits[home.id + ":gk"]), buildFutTeam(away, la, players, kits[away.id], kits[away.id + ":gk"])] as [FutTeam, FutTeam];
  }, [lineups, players, kits, home, away]);
  const myPid = me && teams && teams.some((t) => t.players.some((p) => p.pid === me.id) || t.bench.some((p) => p.pid === me.id)) ? me.id : null;

  const toGame = useCallback((m: Record<string, unknown>) => {
    frame.current?.contentWindow?.postMessage({ fut7p: 1, ...m }, window.location.origin);
  }, []);

  // entra na partida: o banco diz se eu sou o anfitrião
  const entrar = useCallback(async () => {
    if (document.hidden) return;
    const { data, error } = await supabase().rpc("acao_entrar", { p_match: matchId, p_sid: sid });
    if (error) { setErr(errMsg(error)); return; }
    const e = data as Entrada;
    setEntry(e);
    const r = e.host ? "host" : "client";
    if (r !== roleRef.current) { setRole(r); setGen((g) => g + 1); }
    net.current?.setRole(e.host, e.host_sid);
  }, [matchId, sid]);
  useEffect(() => { void Promise.resolve().then(entrar); }, [entrar]);

  // anfitrião sumiu ou mudou: tenta assumir / vira convidado
  useEffect(() => {
    if (!role) return;
    if (role === "client" && !hostAlive) { const t = setTimeout(() => void entrar(), 1500 + Math.random() * 2000); return () => clearTimeout(t); }
    if (role === "host" && hostSid && hostSid !== sid) void Promise.resolve().then(entrar);
    if (role === "client" && hostSid && entry && hostSid !== entry.host_sid) void Promise.resolve().then(entrar);
  }, [role, hostAlive, hostSid, sid, entry, entrar]);

  // rede
  useEffect(() => {
    const n = new AcaoNet({
      matchId, sid, pid: myPid,
      onSnap: (s) => toGame({ t: "snap", s }),
      onInput: (pid, I) => toGame({ t: "in", pid, I }),
      onPeers: (pids) => { peersRef.current = pids; setFriends(pids); toGame({ t: "humans", pids }); },
      onLink: (s) => setLink(s),
    });
    net.current = n; n.start();
    return () => { n.stop(); net.current = null; };
  }, [matchId, sid, myPid, toGame]);
  useEffect(() => { if (entry) net.current?.setRole(entry.host, entry.host_sid); }, [entry]);

  // aba escondida: o anfitrião libera o lugar (o jogo para quando a aba some)
  useEffect(() => {
    const vis = () => {
      if (document.hidden && roleRef.current === "host") {
        void supabase().rpc("acao_sair", { p_match: matchId, p_sid: sid });
        roleRef.current = "client"; setRole("client"); setGen((g) => g + 1);
        setEntry((e) => (e ? { ...e, host: false, host_sid: null } : e));
      } else if (!document.hidden) void entrar();
    };
    const bye = () => { if (roleRef.current === "host") void supabase().rpc("acao_sair", { p_match: matchId, p_sid: sid }); };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", bye);
    return () => { document.removeEventListener("visibilitychange", vis); window.removeEventListener("pagehide", bye); bye(); };
  }, [matchId, sid, entrar]);

  // monta o jogo quando o iframe avisou que está pronto e os dados chegaram
  useEffect(() => {
    if (readyGen !== gen || setupGen.current === gen || !teams || !entry || !role) return;
    setupGen.current = gen;
    const cfg = futConfig({ matchId, role, myPid, minutes, serie, crowd, home: teams[0], away: teams[1], humans: peersRef.current,
      resume: role === "host" ? { minute: entry.minute, home: entry.home_goals, away: entry.away_goals } : null, fut: futRef.current });
    toGame({ t: "setup", cfg });
    sentStyle.current = futRef.current ? `${futRef.current.style.home}/${futRef.current.style.away}` : "";
    lastStarters.current = Object.fromEntries(lineups.map((l) => [l.club_id, l.starters]));
    toGame({ t: "sound", on: sound });
    sentForms.current = `${teams[0].form}/${teams[1].form}`;
  }, [readyGen, gen, teams, entry, role, myPid, minutes, serie, crowd, matchId, toGame, sound, lineups]);

  // escudos (chegam depois que as imagens carregam)
  useEffect(() => {
    if (readyGen !== gen || setupGen.current !== gen || (!crests[0] && !crests[1])) return;
    toGame({ t: "crest", crests });
  }, [crests, readyGen, gen, toGame]);

  // formação mudada pelo técnico: vale na hora no FUT7 (sem pausar)
  const formKey = useMemo(() => [home.id, away.id].map((c) => futForm(lineups.find((l) => l.club_id === c)?.formation)).join("/"), [lineups, home.id, away.id]);
  useEffect(() => {
    if (role !== "host" || setupGen.current !== gen || !sentForms.current || formKey === sentForms.current) return;
    sentForms.current = formKey;
    toGame({ t: "form", forms: formKey.split("/") });
  }, [formKey, role, gen, toGame]);

  // instrução do técnico mudou o jeito do time (Arrisque / Jogue simples): vale na hora
  const styleKey = fut ? `${fut.style.home}/${fut.style.away}` : "";
  useEffect(() => {
    if (role !== "host" || setupGen.current !== gen || !styleKey || styleKey === sentStyle.current) return;
    sentStyle.current = styleKey;
    toGame({ t: "style", styles: styleKey.split("/") });
  }, [styleKey, role, gen, toGame]);

  // troca feita no painel do técnico: o anfitrião coloca quem entrou no FUT7
  useEffect(() => {
    const prev = lastStarters.current;
    if (!prev) return;
    lastStarters.current = Object.fromEntries(lineups.map((l) => [l.club_id, l.starters]));
    if (role !== "host" || setupGen.current !== gen) return;
    for (const l of lineups) {
      const old = prev[l.club_id];
      if (!old) continue;
      const outs = old.filter((x) => !l.starters.includes(x)), ins = l.starters.filter((x) => !old.includes(x));
      outs.forEach((o, k) => {
        const p = players[ins[k]];
        if (p) toGame({ t: "sub", club: l.club_id, out: o, inP: futBench(p, 12 + k) });
      });
    }
  }, [lineups, players, role, gen, toGame]);

  // intervalo: o anfitrião abre o vestiário no banco e espera a conversa (o treinador fala na tela de sempre)
  const intervalo = useCallback(async () => {
    if (htBusy.current) return;
    htBusy.current = true;
    try {
      for (let i = 0; i < 30 && alive.current && roleRef.current === "host"; i++) {
        const { data } = await supabase().rpc("acao_intervalo", { p_match: matchId, p_sid: sid });
        const h = data as Intervalo;
        if (h?.done) {
          // a fala sai do próprio lance gravado: todo mundo lê a mesma frase (e vê a fala do auxiliar quando o técnico não escolheu)
          const { data: ev } = await supabase().from("match_events").select("club_id,data").eq("match_id", matchId).eq("kind", "vestiario").order("id", { ascending: false }).limit(2);
          const rows = (ev as { club_id: string; data: { text?: string; talk?: string; eff?: number } }[] | null) ?? [];
          const side = (club: string, k: string | undefined, eff: number | null | undefined) => {
            const d = rows.find((x) => x.club_id === club)?.data, talk = d?.talk ?? k;
            return talk ? { talk, eff: d?.eff ?? eff ?? 0, line: d?.text?.match(/"(.+)"/)?.[1] ?? null } : null;
          };
          toGame({ t: "talk", home: side(home.id, h.home, h.home_eff), away: side(away.id, h.away, h.away_eff) });
          return;
        }
        if (!h) return;   // não sou mais o anfitrião: o FUT7 segue sozinho depois de 45 s
        await new Promise((r) => setTimeout(r, 2000));
      }
    } finally { htBusy.current = false; }
  }, [matchId, sid, toGame, home.id, away.id]);

  // vestiário do intervalo: aparece dentro do jogo para todo mundo; o técnico (ou presidente) escolhe a fala lá
  const [coaches, setCoaches] = useState<{ name: string; look: ReturnType<typeof futLook> }[] | null>(null);
  useEffect(() => {
    let on = true;
    void supabase().from("coaches").select("club_id,name,appearance").in("club_id", [home.id, away.id]).eq("status", "ativo").then(({ data }) => {
      const rows = (data as { club_id: string; name: string; appearance: Player["appearance"] }[] | null) ?? [];
      if (on) setCoaches([home.id, away.id].map((c) => {
        const r = rows.find((x) => x.club_id === c);
        return { name: r?.name ?? "Técnico", look: futLook({ appearance: r?.appearance ?? {} } as Player) };
      }));
    });
    return () => { on = false; };
  }, [home.id, away.id]);
  const roomMsg = useCallback(() => toGame({ t: "room", side: coachClub === home.id ? 0 : coachClub === away.id ? 1 : null, fan: me?.club_id === away.id ? 1 : 0, coaches: coaches ?? [] }),
    [toGame, coachClub, home.id, away.id, me?.club_id, coaches]);
  useEffect(() => { if (readyGen === gen) roomMsg(); }, [readyGen, gen, roomMsg]);
  const pickTalk = useCallback(async (k: string) => {
    let msg = "";
    // o intervalo pode levar um instante para abrir no banco: tenta de novo
    for (let i = 0; i < 4; i++) {
      const { error } = await supabase().rpc("halftime_talk", { p_match: matchId, p_talk: k });
      if (!error) { toGame({ t: "picked", ok: true }); return; }
      msg = errMsg(error);
      if (!/intervalo/i.test(msg)) break;
      await new Promise((r) => setTimeout(r, 900));
    }
    toGame({ t: "picked", ok: false, err: msg });
  }, [matchId, toGame]);

  // mensagens do jogo
  useEffect(() => {
    const on = async (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !e.data?.fut7 || e.source !== frame.current?.contentWindow) return;
      const m = e.data as FromGame;
      if (m.t === "ready") { setReadyGen(gen); return; }
      if (m.t === "clock") { onClock?.(m); return; }
      if (m.t === "snap") { net.current?.sendSnap(m.s); return; }
      if (m.t === "in") { net.current?.sendInput(m.I); return; }
      if (m.t === "pick") { void pickTalk(m.k); return; }
      if (roleRef.current !== "host") return;
      const sb = supabase();
      if (m.t === "ck") {
        onScore(m.home, m.away);
        const { data } = await sb.rpc("acao_pulso", { p_match: matchId, p_sid: sid, p_minute: m.min, p_home: m.home, p_away: m.away });
        if (data === false) void entrar();
      } else if (m.t === "ev") {
        if (m.score) onScore(m.score[0], m.score[1]);
        await sb.rpc("acao_evento", { p_match: matchId, p_sid: sid, p_kind: m.k, p_minute: m.min, p_club: m.club, p_player: m.pid, p_assist: m.ast ?? null, p_text: m.text });
      } else if (m.t === "ht") {
        void intervalo();
      } else if (m.t === "sub") {
        await sb.rpc("acao_sub", { p_match: matchId, p_sid: sid, p_club: m.club, p_out: m.out, p_in: m.in });
      } else if (m.t === "end" && !ended.current) {
        ended.current = true;
        onScore(m.home, m.away);
        const { error } = await sb.rpc("acao_fim", { p_match: matchId, p_sid: sid, p_home: m.home, p_away: m.away, p_stats: m.stats });
        if (error) setErr(errMsg(error));
      }
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [gen, matchId, sid, onScore, entrar, intervalo, onClock, pickTalk]);

  useEffect(() => { toGame({ t: "sound", on: sound }); }, [sound, toGame]);

  const { cobrir, descobrir, cheia, classe } = useTelaCheia(frame);
  // quem está no jogo (ou treina um dos times) já entra com ele ocupando a tela toda, no PC e no celular
  const participo = !!myPid || !!coachClub;
  useEffect(() => { if (participo) cobrir(); }, [participo, cobrir]);
  const encher = () => { cobrir(); voltarTela(); frame.current?.focus(); };
  const largar = () => { descobrir(); setBoard(false); sairTela(); };
  const friendNames = friends.map((p) => players[p]?.nickname).filter(Boolean);

  if (!teams) return <div className="grid aspect-[16/9] place-items-center bg-ink text-sm text-muted">Montando os times…</div>;
  return (
    <div className="relative bg-ink">
      {role ? (
        <iframe key={gen} ref={frame} src="/pixel-fut/index.html?online=1" title="Partida jogada" className={classe}
          allow="fullscreen; gamepad; autoplay" onLoad={() => { const w = frame.current?.contentWindow; if (w) ouvirToques(w); frame.current?.focus(); }} />
      ) : <div className="grid aspect-[16/9] place-items-center text-sm text-muted">Entrando em campo…</div>}
      {cheia && (
        // à esquerda, entre o placar e o direcional: não cobre nenhum botão do jogo
        <div className="fixed z-[81] flex flex-col items-start gap-2 opacity-80" style={{ top: "30%", left: "calc(8px + env(safe-area-inset-left))" }}>
          <button type="button" data-sair-tela onClick={largar} aria-label="Sair da tela cheia" className="btn btn-ghost !min-h-10 !px-3 text-xs">✕ Sair</button>
          {coachClub && <button type="button" onClick={() => setBoard((v) => !v)} aria-expanded={board} aria-label="Prancheta" className={`btn !min-h-10 !px-3 text-xs ${board ? "btn-gold" : "btn-ghost"}`}><ClipboardList size={14} /></button>}
        </div>
      )}
      {cheia && <VireCelular texto="A partida só funciona com a tela deitada." onSair={largar} z="z-[83]" />}
      <div className="flex flex-wrap items-center gap-2 border-t-2 border-ink bg-panel2 px-3 py-2 text-xs">
        <span className="flex items-center gap-1 font-bold">
          <Gamepad2 size={14} className="text-gold" />
          {myPid ? (role === "host" ? "Você joga e roda a partida" : "Você controla o seu jogador") : "Você está assistindo"}
        </span>
        <span className="flex items-center gap-1 text-muted" title="Conexão com quem roda a partida">
          {role === "host" ? <><Wifi size={13} className="text-grass" /> {friendNames.length ? `Em campo com: ${friendNames.join(", ")}` : "Os outros jogadores estão com a IA"}</>
            : link === "direto" ? <><Wifi size={13} className="text-grass" /> Conexão direta</>
            : link === "reserva" ? <><Wifi size={13} className="text-gold" /> Conexão de reserva (mais lenta)</>
            : <><WifiOff size={13} /> Conectando…</>}
        </span>
        <span className="ml-auto flex gap-1.5">
          {coachClub && (
            <button className={`btn !min-h-8 !px-2 text-xs ${board ? "btn-gold" : "btn-ghost"}`} onClick={() => setBoard((v) => !v)} aria-expanded={board}
              title="Estilo, formação e substituições sem pausar o jogo">
              <ClipboardList size={14} /> Prancheta
            </button>
          )}
          <button className="btn btn-ghost !min-h-8 !px-2 text-xs" onClick={() => setSound((v) => !v)} aria-label={sound ? "Desligar som" : "Ligar som"}>
            {sound ? <Volume2 size={14} /> : <VolumeX size={14} />}
          </button>
          <button className="btn btn-ghost !min-h-8 !px-2 text-xs" onClick={encher} aria-label="Tela cheia"><Maximize2 size={14} /> Tela cheia</button>
        </span>
        {myPid && <p className="w-full text-[11px] text-muted">Clique no campo para jogar. WASD ou setas movem; Shift corre; botão esquerdo chuta (2x colocado) e rouba a bola; botão direito passa e marca; E enfia; Q lança; Espaço dribla. Sem a bola, o passe pede a bola. No celular, os botões aparecem na tela.</p>}
        {err && <p className="w-full text-red">{err}</p>}
      </div>
      {coachClub && board && (() => {
        const l = lineups.find((x) => x.club_id === coachClub);
        if (!l) return null;
        const style = fut ? (coachClub === home.id ? fut.style.home : fut.style.away) : "eq";
        return <div className={cheia ? "fixed inset-y-2 right-2 z-[82] w-[min(640px,calc(100vw-110px))] overflow-y-auto border-2 border-gold bg-panel p-2" : "border-t-2 border-ink bg-panel p-2"}>
          {cheia && <button type="button" onClick={() => { setBoard(false); frame.current?.focus(); }} className="btn btn-gold mb-2 !min-h-9 !px-3 text-xs">✕ Fechar prancheta</button>}
          <TeamTactics matchId={matchId} lineup={l} players={players} kits={kits} style={style} phase="live" onChanged={onLineupChanged} /></div>;
      })()}
      <div ref={crestBox} className="hidden" aria-hidden><Crest club={home} size={64} /><Crest club={away} size={64} /></div>
    </div>
  );
}

/** escudo (foto, escudo oficial ou o do editor) → PNG pequeno em data URL para o FUT7 desenhar */
async function crestPng(el: HTMLElement | undefined): Promise<string | null> {
  if (!el) return null;
  let src: string | null = null;
  if (el instanceof HTMLImageElement) src = el.currentSrc || el.src;
  else {
    const svg = el instanceof SVGSVGElement ? el : el.querySelector("svg");
    if (svg) src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  }
  if (!src) return null;
  const img = new Image();
  if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
  img.referrerPolicy = "no-referrer";
  const ok = await new Promise<boolean>((r) => { img.onload = () => r(true); img.onerror = () => r(false); img.src = src!; });
  if (!ok || !img.naturalWidth) return null;
  try {
    const c = document.createElement("canvas"); c.width = 96; c.height = 96;   // o mosaico da torcida mostra o escudo grande
    const g = c.getContext("2d")!;
    const k = Math.min(96 / img.naturalWidth, 96 / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, (96 - w) / 2, (96 - h) / 2, w, h);
    return c.toDataURL("image/png");
  } catch { return null; }   // imagem de outro site sem permissão: fica a camisa no placar
}
