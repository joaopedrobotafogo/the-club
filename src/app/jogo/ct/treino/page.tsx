"use client";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { gameToday } from "@/lib/game/match";
import { Target, Footprints, Send, CircleDot, Goal, ShieldHalf, Hand, Check, Dumbbell, StretchHorizontal } from "lucide-react";
import { useGame, homeKit, useLive } from "@/components/layout/GameProvider";
import { Lance, type LanceResult } from "@/components/game/Lance";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Scene, CtHeader, embaixo } from "@/components/ct/Scene";
import { Bar, Toast } from "@/components/ui/bits";
import { useTreinoTime } from "@/lib/game/treinoTime";
import { TreinoPosicao } from "@/components/ct/TreinoPosicao";
import { CAMPO_DRILLS, GYM_DRILLS, ALL_DRILLS, rollLance, type Drill } from "@/lib/game/lances";
import { errMsg, supabase, clubCrestSrc } from "@/lib/supabase/client";
import { xpToNext, ptsBetween } from "@/lib/game/attributes";
import type { Player } from "@/lib/game/types";
import { drawAcademia, academiaStations, ACADEMIA_ME, type StationKind } from "@/lib/pixel/ct";
import { useFacilities, useTod, clubColors } from "@/lib/pixel/useClubScene";

const ICONS: Record<string, React.ElementType> = { forca: Dumbbell, alongamento: StretchHorizontal, finalizacao: Target, dribles: Footprints, passes: Send, penaltis: CircleDot, faltas: Goal, defesa: ShieldHalf, goleiro: Hand };
const ROUNDS = 5;
// no banco, falta e pênalti são o mesmo treino (bola parada)
const noBanco = (id: string) => (id === "faltas" ? "penaltis" : id);

// Treino de bola: a câmera da cobrança de falta do FUT7 (public/fut7/treino.js); ele devolve o resultado das 5 jogadas.
const NOTAS: Record<string, [string, string]> = { finalizacao: ["chute", "precisao"], penaltis: ["chute", "precisao"], faltas: ["chute", "precisao"], passes: ["passe_curto", "passe_longo"], dribles: ["agilidade", "conducao"], defesa: ["desarme", "marcacao"], goleiro: ["reflexos", "elasticidade"] };
function TreinoFut7({ src, onDone, onClose }: { src: string; onDone: (r: LanceResult[]) => void; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const done = useRef(false);
  const [url] = useState(src);
  useEffect(() => {
    const k = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || e.data?.type !== "treino:fim" || done.current) return;
      done.current = true;
      setTimeout(() => onDone(e.data.results), 1800);
    };
    window.addEventListener("message", k);
    return () => window.removeEventListener("message", k);
  }, [onDone]);
  // sai da tela cheia do navegador quando o treino fecha
  useEffect(() => {
    document.documentElement.style.overflow = "hidden";   // sem a barra de rolagem da página por baixo
    return () => { document.documentElement.style.overflow = ""; if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);
  // direto no body: dentro da janela do treino ele ficava pequeno
  return createPortal(
    <div className="fixed inset-0 z-[80] h-dvh w-screen bg-ink">
      <iframe ref={frame} src={url} title="Treino de bola" allow="fullscreen; autoplay" onLoad={() => frame.current?.focus()} className="block h-full w-full border-0" />
      <button type="button" onClick={onClose} className="btn btn-ghost absolute right-2 top-2 !min-h-10 !px-3 text-sm" aria-label="Sair do treino">✕ Sair</button>
    </div>,
    document.body,
  );
}

// aparelhos da academia: vêm da cena (mais aparelhos a cada nível)
type Kind = StationKind;
const KIND_LABEL: Record<Kind, string> = { esteira: "Esteira", bike: "Bicicleta", colchonete: "Alongamento", supino: "Supino", halter: "Halteres" };

// Academia (sem ?tipo): força e alongamento. Campo do CT: ?tipo=campo (todos de bola) ou ?tipo=<treino> (uma área do campo).
export default function Page() {
  return <Suspense fallback={null}><Treino /></Suspense>;
}

function Treino() {
  const tipo = useSearchParams().get("tipo");
  const campo = !!tipo && (tipo === "campo" || CAMPO_DRILLS.some((d) => d.id === tipo));
  const lista = !campo ? GYM_DRILLS : tipo === "campo" ? CAMPO_DRILLS : CAMPO_DRILLS.filter((d) => d.id === tipo);
  const titulo = !campo ? "Academia" : tipo === "campo" ? "Treino no campo" : `Campo: ${lista[0].label}`;
  const { me, club, kits, world, refresh, myRoles } = useGame();
  const live = useLive("treino", "jogadores");
  useTreinoTime(me, club, kits);   // seu boneco, o elenco e os uniformes nos treinos de bola
  const [squad, setSquad] = useState<Player[]>([]);
  const [trained, setTrained] = useState<Record<string, number>>({});
  const [drill, setDrill] = useState<Drill | null>(null);
  const [round, setRound] = useState(0);
  const [lance, setLance] = useState<ReturnType<typeof rollLance> | null>(null);
  const [results, setResults] = useState<LanceResult[]>([]);
  const [summary, setSummary] = useState<{ xp: number; level: number; ups: number; left: number } | null>(null);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const [intensity, setIntensity] = useState<"leve" | "normal" | "pesado">("normal");
  const [partner, setPartner] = useState<string>("");
  const [extra, setExtra] = useState<{ hurt: boolean; focus: boolean; relations: { who: string; d: number }[] } | null>(null);
  const drillsRef = useRef<HTMLDivElement>(null);
  const { levels } = useFacilities(club?.id);
  const tod = useTod();
  const STATIONS = useMemo(() => academiaStations(levels.academia), [levels.academia]);
  const limit = (world?.settings?.trainings_per_day ?? 3) + (levels.academia >= 3 ? 1 : 0) + (levels.academia >= 5 ? 1 : 0);

  const load = useCallback(async () => {
    if (!me) return;
    const sb = supabase();
    // "hoje" é o dia do JOGO (passa com 1 dia / Dia de Jogo), não o do relógio
    const today = world?.game_date ?? gameToday() ?? new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const mine = sb.from("training_sessions").select("id", { count: "exact", head: true }).eq("player_id", me.id).eq("day", today);
    if (club) {
      const [{ data: pl }, { data: tt }, { count }] = await Promise.all([
        sb.from("players").select("*").eq("club_id", club.id).order("overall", { ascending: false }),
        sb.rpc("trained_today", { p_club: club.id }),
        mine,
      ]);
      setSquad((pl as Player[]) ?? []);
      setTrained({ ...Object.fromEntries(((tt as { player_id: string; vezes: number }[]) ?? []).map((r) => [r.player_id, r.vezes])), [me.id]: count ?? 0 });
    } else {
      const { count } = await mine;
      setTrained({ [me.id]: count ?? 0 });
    }
  }, [me, club, live, world?.game_date]);
  useEffect(() => { void Promise.resolve().then(load); }, [load, summary]);

  // quem está em cada aparelho: humanos primeiro, depois o resto do elenco
  const placed = useMemo(() => {
    const others = squad.filter((p) => p.id !== me?.id && p.career !== "treinador").sort((a, b) => Number(!!b.user_id) - Number(!!a.user_id));
    return others.slice(0, STATIONS.length).map((p, i) => ({ p, s: STATIONS[i] }));
  }, [squad, me, STATIONS]);
  const drawScene = useMemo(() => drawAcademia({ lvl: levels.academia, colors: clubColors(club), tod, clubName: club?.short_name ?? "", tag: club?.tag, crest: clubCrestSrc(club),
    people: placed.map(({ p }) => ({ app: p.appearance, kit: homeKit(kits, p.position === "GOL" ? "goleiro" : "titular") ?? homeKit(kits), gk: p.position === "GOL" })),
    me: me ? { app: me.appearance, kit: homeKit(kits, me.position === "GOL" ? "goleiro" : "titular") ?? homeKit(kits), gk: me.position === "GOL" } : null, treinando: !!drill }), [levels.academia, club, tod, placed, kits, me, drill]);

  if (!me) return null;
  // personal do meio do campo: só o treino de posição
  if (tipo === "posicao") return (
    <div className="space-y-4">
      <CtHeader title="Personal" sub="Aprenda a jogar em outra posição. O treino anda sozinho com os dias do jogo." />
      <section className="panel mx-auto flex max-w-md flex-col items-center p-4 text-center">
        <PixelPlayer estilo="novo" appearance={me.appearance} kit={homeKit(kits, me.position === "GOL" ? "goleiro" : "titular") ?? homeKit(kits)} goalkeeper={me.position === "GOL"} size={76} idle shadow />
        <p className="font-pixel mt-1 text-xl">{me.nickname}</p>
        <p className="text-xs text-muted">{me.position} • nível {me.level} • overall {me.overall}</p>
        {me.career === "jogador" ? <TreinoPosicao onMsg={setToast} /> : <p className="mt-3 text-sm text-muted">O personal só treina jogadores.</p>}
      </section>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
  const today = trained[me.id] ?? 0;
  const kit = homeKit(kits, me.position === "GOL" ? "goleiro" : "titular") ?? homeKit(kits);
  const xpNeed = xpToNext(me.level);

  const colors = clubColors(club);

  function begin(d: Drill) { if (NOTAS[d.id] && window === window.top) void document.documentElement.requestFullscreen?.().catch(() => {}); setDrill(d); setRound(0); setResults([]); setSummary(null); setLance(rollLance(d)); }
  async function next(r: LanceResult) {
    const all = [...results, r];
    setResults(all);
    if (all.length < ROUNDS) { setRound(all.length); setLance(rollLance(drill!)); return; }
    await finish(all);
  }
  async function finish(all: { success: boolean; score: number }[]) {
    setLance(null);
    const score = all.reduce((s, x) => s + x.score, 0);
    const { data, error } = await supabase().rpc("submit_training", {
      p_kind: noBanco(drill!.id), p_attempts: ROUNDS, p_successes: all.filter((x) => x.success).length, p_score: Math.min(500, score),
      p_intensity: intensity, p_partner: partner || null,
    });
    if (error) { setToast({ t: "erro", m: errMsg(error) }); setDrill(null); return; }
    setSummary({ xp: data.xp_gained, level: data.level, ups: data.level_ups, left: data.left_today });
    setExtra({ hurt: !!data.hurt, focus: !!data.focus, relations: data.relations ?? [] });
    await refresh();
  }

  return (
    <div className="space-y-4">
      <CtHeader title={titulo} sub={campo ? "Treino de bola no gramado do CT. Cada área do campo é um treino." : `Nível ${levels.academia} de 5. Aqui é força e alongamento; treino de bola é no campo.`} right={<span className="flex flex-wrap items-center gap-2"><span className="chip bg-panel2 text-chalk">Seus treinos hoje: {today}/{limit}</span>{me?.career !== "treinador" && <Link href="/jogo/ct/racha" className="chip bg-gold text-ink">Racha (FUT7)</Link>}</span>} />
      {!campo && (<>

      <Scene draw={drawScene} alt={`Academia do CT, nível ${levels.academia}`}>
        {placed.map(({ p, s }) => {
          const done = trained[p.id] ?? 0;
          return (
            <div key={p.id} className="absolute text-center leading-none" style={embaixo(s.x, s.y)} title={`${p.nickname} • ${KIND_LABEL[s.kind]}`}>
              <span className={`inline-flex max-w-[90px] items-center gap-0.5 truncate rounded px-1 font-bold leading-tight ${p.user_id ? "bg-grass text-ink" : "bg-ink/75 text-chalk"}`} style={{ fontSize: "clamp(8px,0.95cqw,11px)" }}>
                {p.user_id && done > 0 && <span className="inline-flex shrink-0 items-center" title={`Treinou ${done}x hoje`}><Check size={10} />{done}x</span>}{p.nickname}
              </span>
            </div>
          );
        })}

        {/* você: no meio da academia, esperando o treino */}
        <button type="button" onClick={() => drillsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
          className="absolute flex w-[10%] flex-col items-center" style={{ left: `${ACADEMIA_ME.x}%`, top: `${ACADEMIA_ME.y - 19}%`, height: "24%", transform: "translateX(-50%)", zIndex: 2000 }} aria-label="Ir para os seus treinos">
          <span className={`ct-pulse absolute -top-[1.6cqw] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border-2 border-ink px-[0.8cqw] py-[0.2cqw] font-pixel ${today >= limit ? "bg-panel2 text-chalk" : "bg-gold text-ink"}`} style={{ fontSize: "clamp(9px,1.2cqw,15px)" }}>
            {today >= limit ? "Descansando" : "Treinar!"}
          </span>
          <span className="absolute bottom-0 inline-block rounded bg-gold px-1 font-bold leading-tight text-ink" style={{ fontSize: "clamp(8px,1cqw,12px)" }}>Você</span>
        </button>
      </Scene>
      </>)}
      {!club && <p className="text-xs text-muted">Sem clube você treina sozinho. Entre num clube para ver os companheiros na academia.</p>}

      <div ref={drillsRef} className="grid scroll-mt-20 gap-4 lg:grid-cols-[280px_1fr]">
        <section className="panel flex flex-col items-center p-4 text-center">
          <PixelPlayer estilo="novo" appearance={me.appearance} kit={kit} goalkeeper={me.position === "GOL"} size={76} idle shadow />
          <p className="font-pixel mt-1 text-xl">{me.nickname}</p>
          <p className="text-xs text-muted">{me.position} • nível {me.level} • overall {me.overall}</p>
          <div className="mt-3 w-full space-y-2 text-left">
            <Bar label="XP para o próximo nível" value={me.xp} max={xpNeed} color="var(--gold)" right={`${me.xp}/${xpNeed}`} />
            <Bar label={`Condição física (este treino gasta ${intensity === "leve" ? 2 : intensity === "pesado" ? 9 : 4})`} value={me.condition} color={me.condition < 50 ? "var(--red)" : "var(--grass)"} right={`${me.condition}%`} />
          </div>
          {me.attr_points > 0 && <p className="mt-3 rounded-md bg-gold/15 px-2 py-1 text-xs text-gold">Você tem {me.attr_points} ponto(s) para distribuir em Meu jogador.</p>}
        </section>

        <section>
          <h2 className="font-pixel mb-1 flex items-center gap-2 text-xl"><Dumbbell size={18} /> Seus treinos</h2>
          <p className="mb-3 text-sm text-muted">{campo ? "5 jogadas por treino, direto no gramado." : "5 lances por treino: escolha a decisão e pare a barrinha no verde."} Até {limit} treinos por dia. Treinar em 3 dias diferentes seguidos dá confiança do técnico.</p>
          <div className="panel mb-3 grid gap-3 p-3 sm:grid-cols-2">
            <div>
              <p className="label mb-1">Intensidade</p>
              <div className="flex gap-1.5">
                {([["leve", "Leve", "−30% XP • gasta 2"], ["normal", "Normal", "XP normal • gasta 4"], ["pesado", "Pesado", "+40% XP • gasta 9 • risco de lesão"]] as const).map(([k, t, d]) => (
                  <button key={k} onClick={() => setIntensity(k)} title={d}
                    className={`flex-1 rounded-md border-2 px-2 py-1.5 text-left text-xs ${intensity === k ? (k === "pesado" ? "border-red bg-red/15" : "border-gold bg-gold/15") : "border-line bg-bg2"}`}>
                    <b className="block text-sm">{t}</b><span className="text-muted">{d}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="label mb-1">Treinar em dupla (+10% XP e entrosamento)</p>
              <select className="input" value={partner} onChange={(e) => setPartner(e.target.value)} aria-label="Treinar com um amigo">
                <option value="">Sozinho</option>
                {squad.filter((p) => p.user_id && p.id !== me.id && p.career === "jogador").map((p) => <option key={p.id} value={p.id}>{p.nickname} ({p.position})</option>)}
              </select>
              {club?.training_focus && <p className="mt-1.5 text-xs text-gold">Foco da semana do técnico: <b>{ALL_DRILLS.find((d) => d.id === club.training_focus)?.label}</b> (+25% XP)</p>}
              {myRoles.some((r) => r === "treinador" || r === "presidente") && (
                <label className="mt-1.5 flex items-center gap-2 text-xs text-muted">Definir foco da semana:
                  <select className="input !h-8 !py-0 text-xs" value={club?.training_focus ?? ""} aria-label="Foco da semana"
                    onChange={async (e) => { const { error } = await supabase().rpc("set_training_focus", { p_kind: e.target.value || null }); if (error) setToast({ t: "erro", m: errMsg(error) }); else { setToast({ t: "ok", m: "Foco da semana avisado no vestiário." }); refresh(); } }}>
                    <option value="">Nenhum</option>
                    {ALL_DRILLS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                </label>
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {lista.map((d) => {
              const Icon = ICONS[d.id];
              return (
                <button key={d.id} disabled={today >= limit} onClick={() => begin(d)}
                  className={`panel group p-4 text-left transition hover:-translate-y-0.5 disabled:opacity-50 ${me.position === "GOL" && d.id === "goleiro" ? "border-gold" : ""}`}>
                  <Icon className="mb-2 text-grass" />
                  <p className="font-pixel flex items-center gap-2 text-lg">{d.label}{club?.training_focus === noBanco(d.id) && <span className="chip bg-gold text-ink">foco</span>}</p>
                  <p className="text-sm text-muted">{d.desc}</p>
                </button>
              );
            })}
          </div>
          {today >= limit && <p className="mt-3 text-center text-sm text-muted">Você já treinou {limit} vezes hoje. Descanse e volte amanhã!</p>}
        </section>
      </div>

      {/* treino em andamento */}
      {drill && (lance || summary) && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm">
          {/* academia: a cena cresce até onde a altura da tela deixa */}
          <div className="w-full max-w-2xl" style={lance ? { maxWidth: "max(42rem, calc((100dvh - 17rem) * 1.78))" } : undefined}>
            {lance ? (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-pixel text-lg">Treino de {drill.label}</p>
                  <div className={NOTAS[drill.id] ? "hidden" : "flex gap-1"}>
                    {Array.from({ length: ROUNDS }).map((_, i) => (
                      <span key={i} className={`h-3 w-6 rounded-sm border border-ink ${i < results.length ? (results[i].success ? "bg-grass" : "bg-red") : i === round ? "bg-gold" : "bg-panel2"}`} />
                    ))}
                  </div>
                </div>
                {NOTAS[drill.id] ? (
                  <TreinoFut7 key={drill.id} src={`/pixel-fut/index.html?${new URLSearchParams({ treino: drill.id === "faltas" ? "falta" : drill.id, nome: me.nickname, cor: colors.p.replace("#", ""), n1: String((me.attrs as Record<string, number>)[NOTAS[drill.id][0]] ?? 50), n2: String((me.attrs as Record<string, number>)[NOTAS[drill.id][1]] ?? 50) })}`}
                    onDone={(r) => { setResults(r); void finish(r); }} onClose={() => { setLance(null); setDrill(null); }} />
                ) : (
                  <Lance key={`${round}-${results.length}`} situation={lance.situation} options={lance.options} attrs={me.attrs}
                    appearance={me.appearance} kit={kit} label={`Lance ${round + 1}/${ROUNDS}`} onDone={next} />
                )}
              </>
            ) : summary && (
              <div className="panel float-in mx-auto max-w-md p-6 text-center">
                <p className="font-pixel text-3xl text-gold">Treino concluído!</p>
                <p className="mt-2 text-muted">{drill.label}: {results.filter((r) => r.success).length} de {ROUNDS} acertos</p>
                <p className="font-jersey mt-4 text-6xl text-grass">+{summary.xp} XP</p>
                {summary.ups > 0 && <p className="font-pixel mt-2 text-xl text-gold">SUBIU PARA O NÍVEL {summary.level}! +{ptsBetween(summary.level - summary.ups, summary.level)} pontos</p>}
                {extra?.relations && extra.relations.length > 0 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-1.5">{extra.relations.map((r, i) => <span key={i} className="champ-pop rounded-full border-2 border-ink bg-grass px-2.5 py-0.5 text-xs font-bold text-ink">{r.who} +{r.d}</span>)}</div>
                )}
                {extra?.hurt && <p className="mt-3 rounded-md bg-red/15 p-2 text-sm text-red">Você forçou demais e se machucou no treino pesado. Alguns dias de recuperação (a ala médica ajuda).</p>}
                <p className="mt-3 text-sm text-muted">Restam {summary.left} treino(s) hoje.</p>
                <button className="btn btn-green mt-5" onClick={() => { setDrill(null); setSummary(null); }}>{campo ? "Voltar pro campo" : "Voltar para a academia"}</button>
              </div>
            )}
          </div>
        </div>
      )}
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}
