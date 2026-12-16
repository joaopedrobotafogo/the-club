"use client";
// Racha: o FUT7 com o seu time contra outro clube do mundo, fora do calendário.
// Vale um pouco de XP e entrosamento com os amigos que jogaram junto (2 por dia do jogo).
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Gamepad2, Maximize2, Volume2, VolumeX, Trophy } from "lucide-react";
import { useGame } from "@/components/layout/GameProvider";
import { errMsg, supabase } from "@/lib/supabase/client";
import { loadClubs } from "@/lib/game/match";
import { buildFutTeam, futConfig, type FutConfig } from "@/lib/game/acao";
import type { Player } from "@/lib/game/types";
import type { KitDesign } from "@/lib/game/pixel";

type Side = { club: string; formation: string; starters: string[]; bench: string[] };
type Setup = { session: string; left: number; home: Side; away: Side };
type EndStat = { pid: string; goals?: number; assists?: number; rating?: number };
type Result = { xp_gained: number; chem: number; result: number; left_today: number; level_ups?: number; my: number; their: number; rival: string };

export default function Racha() {
  const { me, club, refresh } = useGame();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [cfg, setCfg] = useState<FutConfig | null>(null);
  const [rival, setRival] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [sound, setSound] = useState(true);
  const frame = useRef<HTMLIFrameElement>(null);
  const counted = useRef(false);

  const toGame = useCallback((m: Record<string, unknown>) => {
    frame.current?.contentWindow?.postMessage({ fut7p: 1, ...m }, window.location.origin);
  }, []);

  async function start() {
    if (!me || busy) return;
    setBusy(true); setErr(null); setRes(null); counted.current = false;
    try {
      const sb = supabase();
      const { data, error } = await sb.rpc("racha_comecar");
      if (error) throw error;
      const r = data as Setup;
      const ids = [r.home.club, r.away.club];
      const clubs = await loadClubs(ids);
      const { data: k } = await sb.from("club_kits").select("club_id,kind,design").in("club_id", ids);
      const kits: Record<string, KitDesign> = {};
      for (const row of (k as { club_id: string; kind: string; design: KitDesign }[]) ?? []) {
        if (row.club_id === r.home.club && row.kind === "titular") kits[row.club_id] = row.design;
        if (row.club_id === r.away.club && row.kind === "reserva") kits[row.club_id] = row.design;
        if (row.kind === "goleiro") kits[row.club_id + ":gk"] = row.design;
      }
      const pids = [...r.home.starters, ...r.home.bench, ...r.away.starters, ...r.away.bench];
      const { data: ps } = await sb.from("players").select("*").in("id", pids).eq("world_id", me.world_id);
      const players = Object.fromEntries(((ps as Player[]) ?? []).map((p) => [p.id, p]));
      const H = clubs[r.home.club], A = clubs[r.away.club];
      if (!H || !A) throw new Error("Não deu para montar os times");
      const home = buildFutTeam(H, r.home, players, kits[H.id], kits[H.id + ":gk"]);
      const away = buildFutTeam(A, r.away, players, kits[A.id], kits[A.id + ":gk"]);
      const hr = new Date().getHours();
      setRival(A.short_name);
      setSetup(r);
      setCfg(futConfig({
        matchId: r.session, role: "host", myPid: me.id, minutes: 40, serie: null, crowd: null, home, away, humans: [], resume: null,
        halfSec: 120, solo: true,
        fut: { tod: hr < 12 ? "dia" : hr < 18 ? "tarde" : "noite", imp: "amistoso", atmo: "amistoso", trophy: false, tv: "cazetv", serie: "A",
               style: { home: "eq", away: "eq" }, coach: { home: false, away: false } },
      }));
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(false); }
  }

  // mensagens do jogo: monta quando ficar pronto, conta o resultado no fim
  useEffect(() => {
    if (!cfg || !setup) return;
    const on = async (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !e.data?.fut7 || e.source !== frame.current?.contentWindow) return;
      const m = e.data as { t: string; home?: number; away?: number; stats?: EndStat[] };
      if (m.t === "ready") { toGame({ t: "setup", cfg }); toGame({ t: "sound", on: sound }); return; }
      if (m.t !== "end" || counted.current || !me) return;
      counted.current = true;
      const mine = m.stats?.find((s) => s.pid === me.id);
      const { data, error } = await supabase().rpc("racha_fim", { p_session: setup.session, p_my: m.home ?? 0, p_their: m.away ?? 0,
        p_me: { goals: mine?.goals ?? 0, assists: mine?.assists ?? 0, rating: mine?.rating ?? 6 } });
      if (error) { setErr(errMsg(error)); return; }
      setRes({ ...(data as Omit<Result, "my" | "their" | "rival">), my: m.home ?? 0, their: m.away ?? 0, rival });
      void refresh();
    };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [cfg, setup, me, rival, sound, toGame, refresh]);
  useEffect(() => { toGame({ t: "sound", on: sound }); }, [sound, toGame]);

  const full = () => { const el = frame.current; if (el?.requestFullscreen) void el.requestFullscreen().catch(() => {}); el?.focus(); };
  const coachOnly = me?.career === "treinador";

  return (
    <div className="space-y-4">
      <Link href="/jogo/ct" className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={14} /> CT</Link>
      <section className="panel p-4">
        <h1 className="font-pixel flex items-center gap-2 text-2xl"><Gamepad2 className="text-gold" /> Racha</h1>
        <p className="mt-1 text-sm text-muted">
          Jogue o FUT7 com o seu time contra outro clube do mundo. Vale um pouco de XP (até 35) e entrosamento com os amigos que estiverem no time.
          São 2 rachas por dia do jogo e cada um gasta 3 de fôlego.
        </p>
        {!club && <p className="mt-3 text-sm">Entre em um clube para chamar o racha.</p>}
        {coachOnly && <p className="mt-3 text-sm">O racha é para quem joga: o treinador assiste da beira do campo.</p>}
        {club && !coachOnly && !cfg && (
          <button className="btn btn-gold mt-3" onClick={start} disabled={busy}>{busy ? "Chamando a turma…" : "Chamar o racha"}</button>
        )}
        {err && <p className="mt-2 text-sm text-red">{err}</p>}
      </section>

      {cfg && setup && (
        <section className="panel overflow-hidden">
          <iframe key={setup.session} ref={frame} src="/pixel-fut/index.html?online=1" title="Racha" className="block aspect-[16/9] w-full border-0 bg-ink"
            allow="fullscreen; gamepad; autoplay" onLoad={() => frame.current?.focus()} />
          <div className="flex flex-wrap items-center gap-2 border-t-2 border-ink bg-panel2 px-3 py-2 text-xs">
            <span className="font-bold">{club?.short_name} x {rival}</span>
            <span className="text-muted">• racha {3 - setup.left} de 2 hoje</span>
            <span className="ml-auto flex gap-1.5">
              <button className="btn btn-ghost !min-h-8 !px-2 text-xs" onClick={() => setSound((v) => !v)} aria-label={sound ? "Desligar som" : "Ligar som"}>
                {sound ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </button>
              <button className="btn btn-ghost !min-h-8 !px-2 text-xs" onClick={full} aria-label="Tela cheia"><Maximize2 size={14} /> Tela cheia</button>
            </span>
            <p className="w-full text-[11px] text-muted">Clique no campo para jogar. WASD ou setas movem; Shift corre; botão esquerdo chuta (2x colocado) e rouba a bola; botão direito passa e marca; E enfia; Q lança; Espaço dribla. Sem a bola, o passe pede a bola. No celular, os botões aparecem na tela.</p>
          </div>
        </section>
      )}

      {res && (
        <section className="panel float-in flex flex-wrap items-center gap-4 border-gold p-4">
          <Trophy className="text-gold" />
          <div className="flex-1">
            <p className="font-pixel text-xl">{res.result > 0 ? "Vitória no racha!" : res.result < 0 ? "Derrota no racha" : "Empate no racha"} {res.my} x {res.their}</p>
            <p className="text-sm text-muted">
              +{res.xp_gained} XP{res.chem ? ` • entrosamento com ${res.chem} amigo(s)` : ""}{res.level_ups ? " • subiu de nível!" : ""} • {res.left_today > 0 ? `mais ${res.left_today} racha hoje` : "acabaram os rachas de hoje"}
            </p>
          </div>
          {res.left_today > 0 && <button className="btn btn-green" onClick={() => { setCfg(null); setSetup(null); void start(); }}>Jogar outro</button>}
        </section>
      )}
    </div>
  );
}
