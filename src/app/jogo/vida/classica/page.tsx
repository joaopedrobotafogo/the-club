"use client";
// Vida fora de campo: manhã (futevôlei ou chegar cedo) e noite (festa ou cassino). Tudo mexe com moral, condição e relações.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Sun, Moon, AlertTriangle, Dices, PartyPopper, Music, Disc3, Crown, Volleyball, Clock, Wallet, HeartPulse, Smile, Star, Check, Lock, Users, Briefcase, Megaphone, Newspaper, Whistle, Cherry, Spade } from "lucide-react";
import { useGame, homeKit, useLive } from "@/components/layout/GameProvider";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { Toast } from "@/components/ui/bits";
import { TimingBar } from "@/components/vida/TimingBar";
import { Slots, Blackjack, Poker } from "@/components/vida/Cassino";
import { OptionTile, Stat, type Opt } from "@/components/vida/VidaUI";
import { errMsg, supabase } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";
import { gameDateLabel } from "@/lib/game/match";
import { drawPraia, drawAmanhecer, drawFesta, drawCassino, type FestaPlace } from "@/lib/pixel/vida";
import { DEFAULT_OUTFIT } from "@/lib/game/pixel";
import { clubColors } from "@/lib/pixel/useClubScene";

type Slot = { action: string; data: { msgs?: string[]; caught?: boolean; place?: string; points?: number; seen?: boolean } } | null;
type Status = {
  manha: Slot; noite: Slot; medico: boolean; poker: number; blackjack: number; slots: number; open_hand: { id: string; game: string } | null;
  money: number; condition: number; morale: number; popularity: number; match_soon: boolean;
  relations: Record<string, number>; log: { id: number; kind: string; delta: number; reason: string; created_at: string }[];
};
const MORNING: Opt[] = [
  { id: "futevolei", name: "Futevôlei na praia", desc: "Com Romário e Renato Gaúcho. Minijogo: acerte o tempo da bola 3 vezes.", icon: Volleyball, risk: 0, fx: [{ t: "Moral", good: true }, { t: "Popularidade", good: true }, { t: "Condição", good: false }] },
  { id: "treino_cedo", name: "Chegar cedo no treino", desc: "Treino extra. Se o técnico vir, a relação melhora (não é garantido).", icon: Clock, risk: 0, fx: [{ t: "XP", good: true }, { t: "Técnico", good: true }, { t: "Condição", good: false }] },
];
const NIGHT: Opt[] = [
  { id: "churrasco", name: "Churrasco", desc: "Resenha com a galera, piscina e carne.", icon: PartyPopper, risk: 1, fx: [{ t: "Elenco", good: true }, { t: "Moral", good: true }] },
  { id: "pagode", name: "Pagode", desc: "Roda de samba até tarde.", icon: Music, risk: 2, fx: [{ t: "Moral", good: true }, { t: "Condição", good: false }] },
  { id: "balada", name: "The Club Nights", desc: "Pista, DJ e luz pra todo lado.", icon: Disc3, risk: 3, fx: [{ t: "Popularidade", good: true }, { t: "Condição", good: false }] },
  { id: "vip", name: "Club Palace", desc: "Palácio, famosos e paparazzi.", icon: Crown, risk: 4, fx: [{ t: "Popularidade", good: true }, { t: "Diretoria", good: false }] },
  { id: "cassino", name: "Cassino", desc: "Pôquer, blackjack e caça-níquel. Só aposta o que tem.", icon: Dices, risk: 3, fx: [{ t: "Dinheiro", good: true }, { t: "Diretoria", good: false }] },
];
const REL: { k: string; label: string; icon: typeof Users }[] = [
  { k: "tecnico", label: "Técnico", icon: Whistle }, { k: "diretoria", label: "Diretoria", icon: Briefcase }, { k: "elenco", label: "Elenco", icon: Users },
  { k: "torcida", label: "Torcida", icon: Megaphone }, { k: "imprensa", label: "Imprensa", icon: Newspaper },
];
const REL_NAME: Record<string, string> = Object.fromEntries(REL.map((r) => [r.k, r.label]));

function Done({ title, msgs, foot }: { title: string; msgs?: string[]; foot?: string }) {
  return (
    <div className="space-y-2">
      <p className="font-bold">{title}</p>
      {!!msgs?.length && <ul className="space-y-1">{msgs.map((m) => <li key={m} className="flex gap-2 text-sm text-muted"><Check size={14} className="mt-0.5 shrink-0 text-grass" />{m}</li>)}</ul>}
      {foot && <p className="flex items-center gap-1 pt-1 text-xs text-muted"><Lock size={12} /> {foot}</p>}
    </div>
  );
}

function SceneHead({ icon, title, badge, done }: { icon: React.ReactNode; title: string; badge: string; done: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/65 to-transparent p-3 pl-28">
      <span className="flex items-center gap-2 text-lg font-extrabold text-white drop-shadow">{icon} {title}</span>
      {done ? <span className="flex items-center gap-1 rounded-full bg-grass px-2 py-0.5 text-xs font-bold text-ink"><Check size={12} /> {badge}</span> : <span className="rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-ink">{badge}</span>}
    </div>
  );
}

export default function VidaClassica() {
  const { me, club, kits, world, refresh } = useGame();
  const live = useLive("jogadores", "dia");
  const [st, setSt] = useState<Status | null>(null);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const [mPick, setMPick] = useState("futevolei");
  const [mHover, setMHover] = useState<string | null>(null);
  const [nPick, setNPick] = useState("pagode");
  const [nHover, setNHover] = useState<string | null>(null);
  const [rallyOn, setRallyOn] = useState(false);
  const [rally, setRally] = useState<boolean[]>([]);
  const [game, setGame] = useState<"slots" | "blackjack" | "poker">("poker");
  const [busy, setBusy] = useState(false);
  const [noDb, setNoDb] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("life_status");
    if (error) return setNoDb(errMsg(error));
    setNoDb(null);
    setSt(data as Status);
  }, [live]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const outfit = (occ: string) => me?.wardrobe?.[occ] ?? DEFAULT_OUTFIT[occ];
  const person = useCallback((occ: string) => (me ? { app: me.appearance, outfit: outfit(occ), kit: homeKit(kits) } : null), [me, kits]); // eslint-disable-line react-hooks/exhaustive-deps
  const mShown = st?.manha?.action ?? (rallyOn ? "futevolei" : mHover ?? mPick);
  const drawMorning = useMemo(() => mShown === "treino_cedo"
    ? drawAmanhecer({ me: person("treino"), colors: clubColors(club), coach: { skin: 1, hair: "careca" } })
    : drawPraia({ me: person("praia") }), [mShown, person, club]);
  const nShown = st?.noite ? (st.noite.action === "cassino" ? "cassino" : st.noite.data.place ?? "pagode") : nHover ?? nPick;
  const drawNight = useMemo(() => nShown === "cassino" ? drawCassino({ me: person("cassino") })
    : drawFesta({ place: nShown as FestaPlace, me: person("festa"), paparazzi: true }), [nShown, person]);

  if (!me) return null;
  if (!st) return (
    <div className="space-y-4">
      <h1 className="title-caps text-3xl sm:text-4xl">Vida fora de campo</h1>
      {noDb ? <p className="flex items-start gap-2 rounded-xl border border-gold/50 bg-gold/10 px-3 py-2 text-sm"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-gold" /> Não deu para carregar a Vida. <span className="text-xs text-muted">{noDb}</span></p>
        : <p className="text-muted">Carregando…</p>}
    </div>
  );

  async function doMorning(action: "futevolei" | "treino_cedo", points = 0) {
    setBusy(true);
    const { data, error } = await supabase().rpc("life_morning", { p_action: action, p_points: points });
    setBusy(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: ((data as { msgs: string[] }).msgs ?? []).join(" • ") });
    setRallyOn(false); setRally([]); await refresh(); load();
  }
  async function doNight(id: string) {
    setBusy(true);
    const { data, error } = await supabase().rpc("life_night", id === "cassino" ? { p_action: "cassino", p_place: null } : { p_action: "festa", p_place: id });
    setBusy(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    const d = data as { msgs: string[] };
    setToast({ t: "ok", m: `${d.msgs.join(" • ")} • Se a imprensa viu, você só fica sabendo amanhã.` });
    await refresh(); load();
  }
  function rallyHit(ok: boolean) {
    const next = [...rally, ok];
    setRally(next);
    if (next.length >= 3) setTimeout(() => doMorning("futevolei", next.filter(Boolean).length), 700);
  }

  const isCoach = me.career === "treinador";
  const morningDone = !!st.manha;
  const nightDone = !!st.noite;
  const inCasino = st.noite?.action === "cassino";
  const nOpt = NIGHT.find((o) => o.id === nShown) ?? NIGHT[1];
  const msg = (t: "ok" | "erro", m: string) => setToast({ t, m });
  const left = { slots: 10 - st.slots, blackjack: 1 - st.blackjack + (st.open_hand?.game === "blackjack" ? 1 : 0), poker: 5 - st.poker };

  return (
    <div className="space-y-5">
      {/* cabeçalho */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label">{world?.game_date ? gameDateLabel(world.game_date, true) : ""}{st.match_soon ? " • jogo chegando" : ""}</p>
          <h1 className="title-caps text-3xl sm:text-4xl">Vida de {isCoach ? "treinador" : "jogador"}</h1>
        </div>
        <span className="flex items-center gap-2 rounded-xl border border-grass/40 bg-grass/10 px-3 py-2 font-extrabold text-grass"><Wallet size={18} /> {brl(st.money)}</span>
      </header>

      {st.match_soon && <p className="flex items-center gap-2 rounded-xl border border-red/40 bg-red/10 px-3 py-2 text-sm text-red"><AlertTriangle size={16} className="shrink-0" /> Tem jogo chegando. Sair à noite cansa mais e, se a imprensa pegar, pega muito mal.</p>}

      {/* como você está */}
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat icon={HeartPulse} label="Condição" v={st.condition} color={st.condition < 50 ? "var(--red)" : "var(--grass)"} suffix="%" />
        <Stat icon={Smile} label="Moral" v={st.morale} color="var(--gold)" />
        <Stat icon={Star} label="Popularidade" v={st.popularity} color="#b07cf7" />
      </section>

      {/* seu dia */}
      <section>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="title-caps text-xl">Seu dia</h2>
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 ${morningDone ? "bg-grass/15 text-grass" : "bg-gold text-ink"}`}>{morningDone ? <Check size={12} /> : "1"} Manhã</span>
            <span className="h-px w-6 bg-line2" />
            <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 ${nightDone ? "bg-grass/15 text-grass" : morningDone ? "bg-gold text-ink" : "bg-white/10 text-muted"}`}>{nightDone ? <Check size={12} /> : "2"} Noite</span>
          </div>
          <span className="ml-auto hidden text-xs text-muted sm:block">Uma escolha de manhã e uma à noite. Passou o dia, libera de novo.</span>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* MANHÃ */}
          <article className="panel flex flex-col overflow-hidden">
            <div className="relative aspect-[16/9]">
              <PixelCanvas w={320} h={180} draw={drawMorning} label="Cena da manhã" />
              <SceneHead icon={<Sun size={18} className="text-gold" />} title="Manhã" badge={morningDone ? "Feito" : "Livre"} done={morningDone} />
            </div>
            <div className="flex flex-1 flex-col p-4">
              {st.manha ? (
                <Done title={st.manha.action === "futevolei" ? `Futevôlei: ${st.manha.data.points ?? 0} de 3 pontos contra Romário e Renato.` : st.manha.data.seen ? "Chegou cedo e o técnico viu!" : "Chegou cedo, mas ninguém viu."}
                  msgs={st.manha.data.msgs} foot="Próxima manhã depois de passar o dia." />
              ) : rallyOn ? (
                <div className="space-y-3">
                  <p className="text-sm">Contra <b>Romário</b> e <b>Renato Gaúcho</b>! Acerte o tempo da bola 3 vezes.</p>
                  <div className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className={`h-3 flex-1 rounded-full ${rally[i] == null ? "bg-white/10" : rally[i] ? "bg-grass" : "bg-red"}`} />)}</div>
                  {rally.length < 3 && <TimingBar key={rally.length} speed={0.7 + rally.length * 0.15} green={30 - rally.length * 3} onHit={rallyHit} label={`Bola ${rally.length + 1} de 3: toque no verde`} />}
                </div>
              ) : (
                <>
                  <div className="grid gap-2" onMouseLeave={() => setMHover(null)}>
                    {MORNING.map((o) => <OptionTile key={o.id} wide o={o} active={mPick === o.id} onHover={() => setMHover(o.id)} onPick={() => setMPick(o.id)} />)}
                  </div>
                  <p className="my-3 rounded-lg bg-white/[.04] px-3 py-2 text-xs text-muted">De manhã você escolhe uma coisa só.</p>
                  <button disabled={busy} onClick={() => mPick === "futevolei" ? setRallyOn(true) : doMorning("treino_cedo")} className="btn btn-gold mt-auto w-full">
                    {mPick === "futevolei" ? "Jogar futevôlei" : "Chegar mais cedo"}
                  </button>
                </>
              )}
            </div>
          </article>

          {/* NOITE */}
          <article className="panel flex flex-col overflow-hidden">
            <div className="relative aspect-[16/9]">
              <PixelCanvas w={320} h={180} draw={drawNight} label="Cena da noite" />
              <SceneHead icon={<Moon size={18} className="text-[#a5b4fc]" />} title="Noite" badge={inCasino ? "No cassino" : nightDone ? "Feito" : "Livre"} done={nightDone} />
              {!nightDone && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 text-white">
                  <p className="font-extrabold">{nOpt.name}</p><p className="text-xs opacity-80">{nOpt.desc}</p>
                </div>
              )}
            </div>
            <div className="flex flex-1 flex-col p-4">
              {inCasino ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted">Escolha a mesa. As apostas saem da sua carteira.</p>
                  <div className="grid grid-cols-3 gap-2">
                    {([["slots", "Caça-níquel", { one: "giro", many: "giros" }, Cherry], ["blackjack", "Blackjack", { one: "mão", many: "mãos" }, Spade], ["poker", "Pôquer", { one: "mão", many: "mãos" }, Dices]] as const).map(([g, name, unit, I]) => (
                      <button key={g} onClick={() => setGame(g)} className={`rounded-xl border p-3 text-center transition ${game === g ? "border-gold bg-gold/10 shadow-[0_0_0_1px_var(--gold)]" : "border-line bg-bg2/60 hover:border-line2"}`}>
                        <I className="mx-auto mb-1 text-gold" size={22} />
                        <p className="text-sm font-bold">{name}</p><p className="text-[11px] text-muted">{Math.max(0, left[g])} {Math.max(0, left[g]) === 1 ? unit.one : unit.many}</p>
                      </button>
                    ))}
                  </div>
                </div>
              ) : st.noite ? (
                <>
                  {st.noite.data.caught ? <p className="mb-2 rounded-lg bg-red/15 px-3 py-2 text-sm font-bold text-red">Um paparazzo te pegou! Saiu na mídia e a diretoria e o técnico ficaram sabendo.</p>
                    : <p className="mb-2 rounded-lg bg-white/[.04] px-3 py-2 text-xs text-muted">Será que alguém viu? Se a imprensa pegar, você descobre quando o dia passar.</p>}
                  <Done title={`Noite de ${NIGHT.find((p) => p.id === st.noite?.data.place)?.name ?? "festa"}.`} msgs={st.noite.data.msgs} foot="Próxima noite depois de passar o dia." />
                </>
              ) : (
                <>
                  <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3" onMouseLeave={() => setNHover(null)}>
                    {NIGHT.map((o) => <OptionTile key={o.id} span={o.id === "cassino"} o={o} active={nPick === o.id} onHover={() => setNHover(o.id)} onPick={() => setNPick(o.id)} />)}
                  </div>
                  <button disabled={busy} onClick={() => doNight(nPick)} onMouseEnter={() => setNHover(null)} className="btn btn-gold mt-auto w-full">
                    Ir para: {NIGHT.find((o) => o.id === nPick)?.name}
                  </button>
                </>
              )}
            </div>
          </article>
        </div>

        {/* mesa do cassino em tela grande */}
        {inCasino && (
          <div className="panel mt-4 p-4 sm:p-5">
            <h3 className="title-caps mb-3 flex items-center gap-2 text-lg"><Dices size={18} className="text-gold" /> {{ slots: "Caça-níquel", blackjack: "Blackjack", poker: "Pôquer" }[game]}</h3>
            <div className="mx-auto max-w-xl">
              {game === "slots" && <Slots money={st.money} left={left.slots} onMoney={load} msg={msg} />}
              {game === "blackjack" && <Blackjack money={st.money} left={left.blackjack} onMoney={load} msg={msg} />}
              {game === "poker" && <Poker money={st.money} left={left.poker} onMoney={load} msg={msg} />}
            </div>
          </div>
        )}
      </section>

      {/* relações + diário */}
      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="panel p-4">
          <h2 className="title-caps mb-3 text-lg">Relações</h2>
          <ul className="space-y-2.5">
            {REL.map(({ k, label, icon: I }) => {
              const v = st.relations[k] ?? 0;
              return (
                <li key={k} className="grid grid-cols-[28px_84px_1fr_44px] items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/5 text-muted"><I size={15} /></span>
                  <span className="text-sm font-semibold">{label}</span>
                  <div className="relative h-2 rounded-full bg-white/10">
                    <span className="absolute inset-y-[-3px] left-1/2 w-px bg-white/30" />
                    <span className="absolute inset-y-0 rounded-full" style={{ left: v >= 0 ? "50%" : `${50 + v / 2}%`, width: `${Math.abs(v) / 2}%`, background: v >= 0 ? "var(--grass)" : "var(--red)" }} />
                  </div>
                  <span className={`text-right text-sm font-extrabold ${v > 0 ? "text-grass" : v < 0 ? "text-red" : "text-muted"}`}>{v > 0 ? "+" : ""}{v}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="panel p-4">
          <h2 className="title-caps mb-3 text-lg">Diário</h2>
          {st.log.length === 0 ? <p className="text-sm text-muted">Nada por aqui ainda. O que você fizer fora de campo aparece aqui.</p> : (
            <ol className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {st.log.map((l) => (
                <li key={l.id} className="flex items-start gap-3 rounded-lg bg-white/[.03] px-3 py-2">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${l.delta > 0 ? "bg-grass" : "bg-red"}`} />
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{l.reason}</p><p className="text-[11px] text-muted">{REL_NAME[l.kind] ?? l.kind}</p></div>
                  <span className={`shrink-0 text-xs font-bold ${l.delta > 0 ? "text-grass" : "text-red"}`}>{l.delta > 0 ? "+" : ""}{l.delta}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}
