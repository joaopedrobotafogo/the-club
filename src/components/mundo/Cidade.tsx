"use client";
// Cidade = MUNDO ABERTO (telas Vida e CT): a cidade pixel (public/mundo, feita pelo amigo do João) ligada à carreira.
// A cidade pede as coisas por postMessage (theclub:req) e esta tela confere as regras no banco:
// manhã e noite do dia, compras, cassino com o dinheiro de verdade, treino de finalização e o que você está usando.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Maximize2, Play, Sun, Moon, RotateCcwSquare, X, Wallet, ArrowLeft } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { useCidadeOnline } from "@/components/mundo/useCidadeOnline";
import { useRelogio } from "@/components/mundo/useRelogio";
import { useRouter } from "next/navigation";
import { DIA_DE_JOGO, puxarPraSala, useVotacao, type Voto } from "@/components/game/useVotacao";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { Toast } from "@/components/ui/bits";
import { TimingBar } from "@/components/vida/TimingBar";
import { Quadra } from "@/components/mundo/Quadra";
import { SalaTrofeus } from "@/components/mundo/SalaTrofeus";
import { clubCrestSrc, errMsg, supabase } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";
import { gameDateLabel } from "@/lib/game/match";
import { drawPraia } from "@/lib/pixel/vida";
import { DEFAULT_OUTFIT } from "@/lib/game/pixel";
import { homeKit } from "@/components/layout/GameProvider";

type Slot = { action: string; data: { msgs?: string[]; place?: string; points?: number; seen?: boolean } } | null;
export type MundoStatus = {
  day: string;
  me: { id: string; nickname: string; money: number; condition: number; morale: number; popularity: number; career: string; wardrobe: Record<string, string> };
  manha: Slot; noite: Slot; match_soon: boolean; items: string[];
  relations: Record<string, number>;
  log: { id: number; kind: string; delta: number; reason: string; created_at: string }[];
  treino: { today: number; limit: number };
};
type Req = { id: number; op: string; args: Record<string, unknown> };
type Ask = { place: string; resolve: (v: { entrar: boolean }) => void };

const PLACES: Record<string, { name: string; slot: "manha" | "noite"; desc: string; fx: [boolean, string][]; risk?: number }> = {
  praia: { name: "Futevôlei na praia", slot: "manha", desc: "Com Romário e Renato Gaúcho. Acerte o tempo da bola 3 vezes.", fx: [[true, "Moral"], [true, "Popularidade"], [false, "Condição"]] },
  treino: { name: "Chegar cedo no treino", slot: "manha", desc: "Treino extra. Se o técnico vir, a relação melhora (não é garantido).", fx: [[true, "XP"], [true, "Técnico"], [false, "Condição"]] },
  pagode: { name: "Pagode do Tio Zé", slot: "noite", desc: "Roda de samba até tarde.", fx: [[true, "Moral"], [false, "Condição"]], risk: 2 },
  balada: { name: "The Club Nights", slot: "noite", desc: "Pista, DJ e luz pra todo lado.", fx: [[true, "Popularidade"], [false, "Condição"]], risk: 3 },
  vip: { name: "Club Palace", slot: "noite", desc: "Palácio, famosos e paparazzi.", fx: [[true, "Popularidade"], [false, "Diretoria"]], risk: 4 },
  cassino: { name: "Cassino", slot: "noite", desc: "Pôquer, blackjack e caça-níquel com o seu dinheiro. Só aposta o que tem.", fx: [[true, "Dinheiro"], [false, "Diretoria"]], risk: 3 },
};
const SLOT_NAME: Record<string, string> = { futevolei: "Futevôlei", treino_cedo: "Treino cedo", pagode: "Pagode", balada: "The Club Nights", vip: "Club Palace", cassino: "Cassino", nada: "Descanso" };
const slotLabel = (s: Slot) => (s ? SLOT_NAME[s.action === "festa" ? s.data.place ?? "" : s.action] ?? "Feito" : "Livre");
// prédios do CT: a cidade manda theclub:ct e a página do prédio abre por cima
const CT_PAGES: Record<string, string> = {
  "/jogo/ct/treino": "Academia · força e alongamento", "/jogo/ct/vestiario": "Vestiário", "/jogo/ct/gestao": "Diretoria",
  "/jogo/ct/medico": "Ala médica", "/jogo/ct/imprensa": "Imprensa", "/jogo/partidas": "Campo",
};

const TREINO_NOME: Record<string, string> = { campo: "Treino no campo", dribles: "Dribles", defesa: "Defesa", passes: "Passes", goleiro: "Goleiro", finalizacao: "Finalização", penaltis: "Pênaltis" };
function ctTitulo(href: string) {
  const [path, q] = href.split("?");
  const tipo = new URLSearchParams(q ?? "").get("tipo");
  if (path === "/jogo/ct/treino" && tipo) return TREINO_NOME[tipo] ? `Campo · ${TREINO_NOME[tipo]}` : null;
  return q ? null : CT_PAGES[path] ?? null;
}

export function Cidade({ inicio }: { inicio?: "ct" }) {
  const { me, kits, world, refresh, club } = useGame();
  const [ctPage, setCtPage] = useState<string | null>(null);
  const [quadra, setQuadra] = useState<{ id: string; nome: string; areia: boolean } | null>(null);
  const [trofeus, setTrofeus] = useState(false);   // sala de troféus de casa
  const fecharTrofeus = useCallback(() => { setTrofeus(false); frame.current?.focus(); }, []);
  const router = useRouter();
  const live = useLive("jogadores", "dia");
  const [jogo, setJogo] = useState<string | null>(null);   // partida aberta por cima da cidade, na mesma tela cheia
  const frame = useRef<HTMLIFrameElement>(null);
  const [st, setSt] = useState<MundoStatus | null>(null);
  const stRef = useRef<MundoStatus | null>(null);
  const [noDb, setNoDb] = useState<string | null>(null);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [rally, setRally] = useState<boolean[] | null>(null);
  const ready = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  // celular/tablet: a cidade abre por cima do site, na tela toda (dentro da página não dá pra jogar)
  const [mobile, setMobile] = useState(false);
  // Vida é sempre na tela toda (PC e celular); o CT continua dentro da página, com o botão de entrar
  const vida = !inicio;
  const [play, setPlay] = useState(vida);
  // celular em pé: não dá pra jogar, pede pra virar
  const [emPe, setEmPe] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(orientation: portrait) and (pointer: coarse)");
    const on = () => setEmPe(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  useEffect(() => {
    const mq = matchMedia("(max-width: 1023px), (pointer: coarse)");
    const on = () => setMobile(mq.matches);
    on(); mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const fullscreen = useCallback(() => {
    const el = box.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    if (!el) return;
    if (el.requestFullscreen) el.requestFullscreen().then(() => {
      // Android: já vira pra deitado sozinho. Onde não dá (iPhone, PC), aparece o aviso ou não muda nada
      const o = screen.orientation as ScreenOrientation & { lock?: (t: string) => Promise<void> };
      if (matchMedia("(pointer: coarse)").matches) void o?.lock?.("landscape").catch(() => {});
    }).catch(() => {}).finally(() => frame.current?.focus());
    else el.webkitRequestFullscreen?.();
  }, []);
  const enter = useCallback(() => { setPlay(true); fullscreen(); setTimeout(() => frame.current?.focus(), 50); }, [fullscreen]);
  const leave = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (vida) router.push("/jogo"); else setPlay(false);
  }, [vida, router]);
  // Vida: o toque no menu já vale como pedido de tela cheia; se o navegador não deixar (link direto), vai no primeiro toque.
  // No PC, quem sair com Esc não é jogado de volta; no celular o próximo toque volta pra tela cheia.
  const jaEncheu = useRef(false);
  const encher = useCallback(() => {
    if (!vida || document.fullscreenElement || (jaEncheu.current && !matchMedia("(pointer: coarse)").matches)) return;
    fullscreen();
  }, [vida, fullscreen]);
  useEffect(() => { encher(); }, [encher]);
  useEffect(() => {   // saiu da tela cheia pelo botão do aparelho: volta pro site
    const on = () => { if (document.fullscreenElement) jaEncheu.current = true; else if (mobile && !vida) setPlay(false); };
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, [mobile, vida]);
  useEffect(() => {   // sem rolar a página por baixo enquanto joga
    if (!play) return;
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = o; };
  }, [play]);

  const send = useCallback((msg: unknown) => frame.current?.contentWindow?.postMessage(msg, location.origin), []);
  // os botões de Manhã/Noite da cidade só aparecem em tela cheia
  useEffect(() => {
    const avisar = () => send({ type: "theclub:tela", cheia: play || !!document.fullscreenElement });
    const pronto = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === "theclub:pronto") avisar(); };
    avisar();
    document.addEventListener("fullscreenchange", avisar);
    addEventListener("message", pronto);
    return () => { document.removeEventListener("fullscreenchange", avisar); removeEventListener("message", pronto); };
  }, [play, send]);
  useCidadeOnline(frame, world?.id, me?.id);   // os outros humanos do save na mesma cidade
  const relogio = useRelogio(frame, me?.id);
  const { v: votacao, votar } = useVotacao();   // passar o dia por votação
  useEffect(() => { if (votacao) frame.current?.contentWindow?.postMessage({ type: "theclub:votacao", v: votacao }, location.origin); }, [votacao]);
  // a sala abriu: o jogo entra no lugar da cidade, sem sair da tela cheia nem virar o celular
  const abrirJogo = useCallback((id: string) => {
    if (mobile && !play) { router.push(`/jogo/partidas/${id}`); return; }
    ready.current = false;   // a cidade sai da memória durante o jogo e volta depois
    setCtPage(null); setQuadra(null); setTrofeus(false); setRally(null); setAsk(null);
    setJogo(id);
  }, [mobile, play, router]);
  const salaId = votacao?.entrar ? votacao.jogo : null;
  useEffect(() => { if (salaId && puxarPraSala(salaId)) void Promise.resolve().then(() => abrirJogo(salaId)); }, [salaId, abrirJogo]);
  useEffect(() => { if (jogo && mobile && !play) router.push(`/jogo/partidas/${jogo}`); }, [jogo, mobile, play, router]);   // saiu da tela cheia no meio do jogo
  // o portão do CT na cidade mostra o escudo do seu clube
  const escudo = clubCrestSrc(club, 128);
  const escudoRef = useRef(escudo);
  const comEscudo = useCallback((d: MundoStatus) => ({ ...d, escudo: escudoRef.current }), []);
  useEffect(() => { escudoRef.current = escudo; if (ready.current && stRef.current) send({ type: "theclub:dados", d: comEscudo(stRef.current) }); }, [escudo, send, comEscudo]);
  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("mundo_status");
    if (error) { setNoDb(errMsg(error)); return null; }
    setNoDb(null);
    const d = data as MundoStatus;
    stRef.current = d; setSt(d);
    if (ready.current) send({ type: "theclub:dados", d: comEscudo(d) });
    return d;
  }, [send]);
  useEffect(() => { void Promise.resolve().then(load); }, [load, live, world?.game_date]);

  // ---- pedidos da cidade ----
  const handle = useCallback(async ({ op, args }: Req): Promise<unknown> => {
    const sb = supabase();
    const rpc = async <T,>(fn: string, a?: Record<string, unknown>) => { const { data, error } = await sb.rpc(fn, a); if (error) throw new Error(errMsg(error)); return data as T; };
    if (op === "lugar") {
      const place = String(args.place);
      const p = PLACES[place]; const s = stRef.current;
      if (!p || !s) throw new Error("Lugar fechado");
      const used = s[p.slot];
      if (place === "treino" && used) return { entrar: true };   // CT aberto: dá pra treinar finalização
      if (used) {
        const same = p.slot === "noite" && (used.action === place || used.data.place === place);
        if (same) return { entrar: true };
        throw new Error(`Sua ${p.slot === "manha" ? "manhã" : "noite"} de hoje já foi: ${slotLabel(used)}`);
      }
      send({ type: "theclub:soltar" });   // janela por cima: a cidade solta o joystick
      return new Promise((resolve) => setAsk({ place, resolve: resolve as Ask["resolve"] }));
    }
    if (op === "votar" && votacao && votacao.humanos < 2) {   // sozinho no save: não tem votação, passa na hora
      const dias = Number(args.dias);
      if (!dias) return null;
      let abrir = !!votacao.hoje;
      if (!abrir) {
        const c = await rpc<{ parcial?: boolean; next?: { days: number } | null }>("advance_days", { p_days: dias });
        abrir = dias === DIA_DE_JOGO && !c.parcial && !!c.next && c.next.days <= 0;
      }
      if (abrir) await rpc("start_round");
      await votar(null); await refresh(); void relogio();
      return null;
    }
    if (op === "votar") { const aviso = await votar(args.dias as 0 | Voto); if (aviso) throw new Error(aviso); void relogio(); return null; }
    if (op === "nada") { await rpc("mundo_nada", { p_slot: args.slot }); await load(); void relogio(); return null; }
    if (op === "cassino") {
      const r = await rpc<{ money: number }>("mundo_cassino", { p_game: args.game, p_delta: args.delta });
      setSt((x) => (x ? { ...x, me: { ...x.me, money: r.money } } : x));
      return r;
    }
    if (op === "poker") return rpc("mesa_poker_jogar", { p_acao: args.acao, p_valor: args.valor, p_nivel: args.nivel, p_turno: args.turno });
    if (op === "treino") { const r = await rpc("mundo_treino", { p_gols: args.gols, p_pontos: args.pontos }); refresh(); load(); return r; }
    if (op === "comprar") { const r = await rpc("buy_item", { p_item: args.item }); await refresh(); await load(); return r; }
    if (op === "usar") {
      if (args.kind === "roupa") await rpc("set_outfit", { p_occasion: args.occasion, p_item: args.item });
      else await rpc("mundo_usar", { p_kind: args.kind, p_value: args.value ?? "" });
      return true;
    }
    throw new Error("Pedido desconhecido");
  }, [load, refresh, send, votacao, votar, relogio]);

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      const m = e.data as { type?: string } & Partial<Req>;
      if (!m || typeof m !== "object") return;
      if (m.type === "theclub:pronto" && e.source === frame.current?.contentWindow) {
        ready.current = true;
        if (stRef.current) send({ type: "theclub:dados", d: comEscudo(stRef.current) });
        void relogio();
      } else if (m.type === "theclub:req" && e.source === frame.current?.contentWindow) {
        const r = m as Req;
        handle(r).then((data) => send({ type: "theclub:res", id: r.id, ok: true, data }))
          .catch((err: Error) => send({ type: "theclub:res", id: r.id, ok: false, msg: err.message }));
      } else if (m.type === "theclub:sair" && e.source === frame.current?.contentWindow) {
        leave();
      } else if (m.type === "theclub:cheia" && e.source === frame.current?.contentWindow) {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else fullscreen();
      } else if (m.type === "theclub:trofeus" && e.source === frame.current?.contentWindow) {
        send({ type: "theclub:soltar" }); setTrofeus(true);
      } else if (m.type === "theclub:quadra" && e.source === frame.current?.contentWindow) {
        const q = m as { id?: string; nome?: string; areia?: boolean };
        send({ type: "theclub:soltar" }); setQuadra({ id: String(q.id || "praca").replace(/[^a-z0-9-]/gi, "").slice(0, 30) || "praca", nome: String(q.nome || "Quadra").slice(0, 30), areia: !!q.areia });
      } else if (m.type === "theclub:ct" && e.source === frame.current?.contentWindow) {
        const href = String((m as { href?: string }).href ?? "");
        if (ctTitulo(href)) { send({ type: "theclub:soltar" }); setCtPage(href); }
      } else if (m.type === "theclub:fechar-ct") {
        setCtPage(null); setJogo(null); refresh(); load(); frame.current?.focus();
      } else if (m.type === "theclub:atualizar") {   // apps do celular (Clubgram, ClubBank, AutoClub) mudaram algo
        refresh(); load();
      }
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, [handle, load, refresh, send, leave, relogio, comEscudo, fullscreen]);

  // ---- responder a pergunta do lugar ----
  function answer(entrar: boolean) { ask?.resolve({ entrar }); setAsk(null); setRally(null); frame.current?.focus(); }
  async function go(kind: "manha" | "noite", place: string) {
    setBusy(true);
    const { data, error } = kind === "manha"
      ? await supabase().rpc("life_morning", { p_action: "treino_cedo", p_points: 0 })
      : await supabase().rpc("life_night", place === "cassino" ? { p_action: "cassino", p_place: null } : { p_action: "festa", p_place: place });
    setBusy(false);
    if (error) { setToast({ t: "erro", m: errMsg(error) }); return answer(false); }
    const msgs = (data as { msgs?: string[] }).msgs ?? [];
    setToast({ t: "ok", m: msgs.join(" • ") + (kind === "noite" ? " • Se a imprensa viu, você só fica sabendo amanhã." : "") });
    await refresh(); await load();
    answer(true);
  }
  function rallyHit(ok: boolean) {
    const next = [...(rally ?? []), ok];
    setRally(next);
    if (next.length >= 3) setTimeout(async () => {
      setBusy(true);
      const { data, error } = await supabase().rpc("life_morning", { p_action: "futevolei", p_points: next.filter(Boolean).length });
      setBusy(false);
      if (error) setToast({ t: "erro", m: errMsg(error) });
      else setToast({ t: "ok", m: ((data as { msgs: string[] }).msgs ?? []).join(" • ") });
      await refresh(); await load();
      answer(false);
    }, 700);
  }

  const praia = useMemo(() => drawPraia({ me: me ? { app: me.appearance, outfit: me.wardrobe?.praia ?? DEFAULT_OUTFIT.praia, kit: homeKit(kits) } : null }), [me, kits]);

  if (!me) return null;
  const p = ask ? PLACES[ask.place] : null;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="label">{world?.game_date ? gameDateLabel(world.game_date, true) : ""}{st?.match_soon ? " • jogo chegando" : ""}</p>
          <h1 className="title-caps text-2xl sm:text-3xl">{inicio === "ct" ? `CT do ${club?.short_name ?? "clube"}` : "Vida na cidade"}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          {st && <>
            <span className="chip flex items-center gap-1 bg-grass/10 text-grass"><Wallet size={12} /> {brl(st.me.money)}</span>
          </>}
          <button onClick={mobile ? enter : fullscreen} className="btn btn-ghost px-3 py-1.5 text-xs"><Maximize2 size={14} /> Tela cheia</button>
        </div>
      </header>

      {noDb && <p className="flex items-start gap-2 rounded-xl border border-gold/50 bg-gold/10 px-3 py-2 text-sm"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-gold" /> Não deu para carregar a Vida. <span className="text-xs text-muted">{noDb}</span></p>}

      {/* a cidade */}
      <div ref={box} className={`cidade-box ${play ? "fixed inset-0 z-[55] bg-[#111a2c]" : "panel relative overflow-hidden p-0"}`}>
        {jogo ? (
          <iframe key={jogo} src={`/jogo/partidas/${jogo}`} title="Partida" allow="fullscreen; gamepad; autoplay"
            className={play ? "block h-[100dvh] w-full border-0 bg-[#0b1120]" : "block h-[calc(100dvh-190px)] min-h-[420px] w-full border-0 bg-[#0b1120]"} />
        ) : <iframe ref={frame} src={inicio === "ct" ? "/mundo/index.html?inicio=ct" : "/mundo/index.html"} title="Mundo aberto do The Club" allow="fullscreen; gamepad; autoplay"
          className={play ? "block h-[100dvh] w-full border-0 bg-[#111a2c]"
            : mobile ? "pointer-events-none block h-[46dvh] min-h-[260px] w-full border-0 bg-[#111a2c]"
            : "block h-[calc(100dvh-190px)] min-h-[420px] w-full border-0 bg-[#111a2c]"}
          onLoad={() => {
            const w = frame.current?.contentWindow;
            w?.addEventListener("pointerup", encher); w?.addEventListener("keydown", (e) => { if (e.key !== "Escape") encher(); });
            if (stRef.current) { ready.current = true; send({ type: "theclub:dados", d: comEscudo(stRef.current) }); } if (!mobile) frame.current?.focus(); }} />}
        {!jogo && votacao?.jogo && (play || !mobile) && (
          <button onClick={() => abrirJogo(votacao.jogo!)} className="btn btn-gold absolute bottom-3 left-1/2 z-[6] -translate-x-1/2 px-4 py-2 text-sm"><Play size={16} /> {votacao.sala ? "Entrar no jogo" : "Voltar pro jogo"}</button>
        )}

        {/* avisos ficam dentro da caixa: na tela cheia só ela aparece */}
        <Toast msg={toast} onClose={() => setToast(null)} />

        {vida && noDb && <p className="absolute inset-x-3 top-3 z-[7] rounded-xl border border-gold/50 bg-[#111a2c] px-3 py-2 text-sm">Não deu para carregar a Vida. <span className="text-xs text-muted">{noDb}</span></p>}

        {/* celular em pé: só joga deitado */}
        {play && emPe && (
          <div className="fixed inset-0 z-30 grid h-dvh place-items-center bg-[#0b1120] p-6 text-center" role="alert">
            <div className="space-y-4">
              <RotateCcwSquare size={72} className="mx-auto text-gold" />
              <p className="title-caps text-2xl">Vire o celular</p>
              <p className="text-sm text-muted">A cidade só funciona com a tela deitada.<br />Se não virar, desligue o bloqueio de rotação do aparelho.</p>
              <button onClick={leave} className="btn btn-ghost"><ArrowLeft size={16} /> Sair</button>
            </div>
          </div>
        )}

        {/* celular: capa com o botão de entrar (a cidade só dá pra jogar na tela toda) */}
        {mobile && !play && (
          <button onClick={enter} className="absolute inset-0 z-[5] grid place-items-center bg-black/45">
            <span className="btn btn-gold flex items-center gap-2 px-6 py-3 text-base"><Play size={18} /> {inicio === "ct" ? "Entrar no CT" : "Entrar na cidade"}</span>
            <span className="absolute bottom-3 text-xs text-white/80">Abre na tela toda • jogue com o celular deitado</span>
          </button>
        )}

        {quadra && <Quadra key={quadra.id} id={quadra.id} nome={quadra.nome} areia={quadra.areia} onClose={() => { setQuadra(null); frame.current?.focus(); }} />}

        {trofeus && <SalaTrofeus onClose={fecharTrofeus} />}

        {/* prédio do CT aberto por cima (a página do site, sem o menu) */}
        {ctPage && (
          <div className="absolute inset-0 z-20 flex flex-col bg-[#0b1120]">
            <div className="flex items-center gap-2 border-b-2 border-[#4a78c4] bg-[#111a2c] px-2 py-1.5">
              <button onClick={() => { setCtPage(null); refresh(); load(); frame.current?.focus(); }} className="btn btn-gold px-3 py-1.5 text-xs"><ArrowLeft size={14} /> Voltar ao CT</button>
              <p className="font-pixel truncate text-sm text-gold">{ctTitulo(ctPage)}</p>
            </div>
            <iframe key={ctPage} src={ctPage} title={ctTitulo(ctPage) ?? "CT"} className="min-h-0 w-full flex-1 border-0 bg-[#0b1120]" />
          </div>
        )}

        {/* pergunta antes de gastar a manhã ou a noite */}
        {ask && p && rally == null && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-black/60 p-4">
            <div className="panel w-full max-w-md p-5">
              <div className="mb-2 flex items-start justify-between gap-3">
                <div>
                  <p className="label flex items-center gap-1">{p.slot === "manha" ? <><Sun size={12} /> Sua manhã</> : <><Moon size={12} /> Sua noite</>}</p>
                  <h2 className="title-caps text-lg">{p.name}</h2>
                </div>
                <button onClick={() => answer(false)} aria-label="Fechar" className="text-muted hover:text-chalk"><X size={20} /></button>
              </div>
              <p className="text-sm text-muted">{p.desc}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {p.fx.map(([good, t]) => <span key={t} className={`chip text-xs font-bold ${good ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>{good ? "▲" : "▼"} {t}</span>)}
                {!!p.risk && <span className="chip bg-gold/15 text-xs font-bold text-gold">Paparazzi {"●".repeat(p.risk)}{"○".repeat(4 - p.risk)}</span>}
              </div>
              {p.slot === "noite" && st?.match_soon && <p className="mt-3 flex items-center gap-2 text-sm text-red"><AlertTriangle size={14} /> Tem jogo chegando: cansa mais e pega mal se a imprensa vir.</p>}
              <p className="mt-3 text-xs text-muted">Uma escolha de manhã e uma à noite por dia. Passou o dia, libera de novo.</p>
              <div className="mt-4 grid gap-2">
                {ask.place === "praia" && <button disabled={busy} onClick={() => setRally([])} className="btn btn-gold w-full">Jogar futevôlei</button>}
                {ask.place === "treino" && <>
                  <button disabled={busy} onClick={() => go("manha", "treino")} className="btn btn-gold w-full">Chegar cedo (usa a manhã)</button>
                  <button disabled={busy} onClick={() => answer(true)} className="btn btn-ghost w-full">Só treinar finalização</button>
                </>}
                {p.slot === "noite" && <button disabled={busy} onClick={() => go("noite", ask.place)} className="btn btn-gold w-full">Entrar ({p.name})</button>}
                <button autoFocus disabled={busy} onClick={() => answer(false)} className="btn btn-ghost w-full">Agora não</button>
              </div>
            </div>
          </div>
        )}

        {/* futevôlei com Romário e Renato */}
        {ask && rally != null && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-black/70 p-4">
            <div className="panel w-full max-w-lg overflow-hidden p-0">
              <div className="relative aspect-[16/9]"><PixelCanvas w={320} h={180} draw={praia} label="Futevôlei na praia" /></div>
              <div className="space-y-3 p-4">
                <p className="text-sm">Contra <b>Romário</b> e <b>Renato Gaúcho</b>! Acerte o tempo da bola 3 vezes.</p>
                <div className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className={`h-3 flex-1 ${rally[i] == null ? "bg-white/10" : rally[i] ? "bg-grass" : "bg-red"}`} />)}</div>
                {rally.length < 3 ? <TimingBar key={rally.length} speed={0.7 + rally.length * 0.15} green={30 - rally.length * 3} onHit={rallyHit} label={`Bola ${rally.length + 1} de 3: toque no verde`} />
                  : <p className="text-center font-bold text-gold">{busy ? "Contando os pontos…" : "Fim de jogo!"}</p>}
              </div>
            </div>
          </div>
        )}
      </div>
      <p className="text-xs text-muted">{mobile ? "No celular: arraste no lado esquerdo pra andar, E entra nos lugares e prédios, ✕ Sair volta pro site." : <>WASD ou setas andam • E entra nos lugares • P abre o celular • Tab abre roupas, garagem e casa • M mapa.</>}</p>

    </div>
  );
}
