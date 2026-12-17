"use client";
// Mercado de transferências: buscar jogadores, propor, negociar e responder propostas.
import { MoneyInput, full } from "@/components/MoneyInput";
import { useCallback, useEffect, useState } from "react";
import { Search, ArrowRightLeft, Inbox, Send, Newspaper, Wallet, Users, X, BadgeDollarSign, Handshake, Megaphone } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { PageTitle, Ovr, Toast, Empty } from "@/components/ui/bits";
import { PlayerFace } from "@/components/player/PlayerFace";
import { Crest, type CrestClub } from "@/components/club/Crest";
import { errMsg, supabase } from "@/lib/supabase/client";
import { brl, eur } from "@/lib/game/attributes";

/** o caixa do clube é em real e a transferência em euro: câmbio fixo do jogo */
const EUR_BRL = 6;
import type { Appearance, KitDesign } from "@/lib/game/pixel";

type Found = { id: string; nickname: string; age: number; position: string; overall: number; market_value: number; appearance: Appearance; photo_url: string | null;
  human: boolean; listed: boolean; club_id: string | null; club: string | null; club_tag: string | null; division: string | null; crest?: CrestClub | null; salary: number | null; release: number | null; ends: number | null; ask: number; open: boolean };
type Offer = { id: string; status: string; kind: string; fee: number; salary: number; seasons: number; counter_fee: number | null; counter_salary: number | null; counter_by: string | null;
  reply: string | null; message: string | null; release: boolean; valid_until?: string | null; current_salary: number;
  player: { id: string; nickname: string; position: string; overall: number; age: number; appearance: Appearance; photo_url: string | null; human: boolean; market_value: number };
  buyer: ({ id: string; name: string; tag: string } & CrestClub) | null; seller: ({ id: string; name: string; tag: string } & CrestClub) | null };
type Listavel = { id: string; nickname: string; position: string; overall: number; age: number; market_value: number; listed: boolean; human: boolean; appearance: Appearance; photo_url: string | null };
type Market = { can_negotiate: boolean; listed: boolean; career: string; can_list?: boolean; squad_list?: Listavel[];
  club: { id: string; name: string; budget: number; payroll: number; cap: number; squad: number } | null;
  made: Offer[]; received: Offer[]; for_me: Offer[]; recent: Offer[] };

const POS = ["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"];
const STATUS: Record<string, { t: string; cls: string }> = {
  pendente: { t: "Esperando o clube", cls: "bg-gold/20 text-gold" }, aceita_clube: { t: "Esperando o jogador", cls: "bg-blue/20 text-blue" },
  contraproposta: { t: "Contraproposta", cls: "bg-gold text-ink" }, aceita: { t: "Fechado", cls: "bg-grass text-ink" },
  recusada: { t: "Recusada", cls: "bg-red/20 text-red" }, cancelada: { t: "Cancelada", cls: "bg-line text-muted" }, expirada: { t: "Expirou", cls: "bg-line text-muted" },
};
const OPEN = ["pendente", "aceita_clube", "contraproposta"];

export default function Mercado() {
  const { me, refresh } = useGame();
  const live = useLive("mercado", "jogadores", "clubes");
  const [tab, setTab] = useState<"buscar" | "negocios" | "eu" | "ultimas">("buscar");
  const [mk, setMk] = useState<Market | null>(null);
  const [found, setFound] = useState<Found[]>([]);
  const [f, setF] = useState({ pos: "", scope: "todos", max: "", q: "", ovr: "" });
  const [target, setTarget] = useState<Found | null>(null);
  const [msg, setMsg] = useState<{ t: "ok" | "erro"; m: string } | null>(null);

  // camisa de cada clube, pra cada boneco aparecer com a do seu time
  const [camisas, setCamisas] = useState<Record<string, KitDesign>>({});
  useEffect(() => {
    const ids = [...new Set([...found.map((p) => p.club_id), ...[...(mk?.made ?? []), ...(mk?.received ?? []), ...(mk?.for_me ?? []), ...(mk?.recent ?? [])].map((o) => o.seller?.id)])]
      .filter((id): id is string => !!id);
    if (!ids.length) return;
    void supabase().from("club_kits").select("club_id,kind,design").in("club_id", ids).in("kind", ["titular", "goleiro"]).then(({ data }) => {
      if (data) setCamisas((c) => ({ ...c, ...Object.fromEntries((data as { club_id: string; kind: string; design: KitDesign }[]).map((k) => [`${k.club_id}:${k.kind}`, k.design])) }));
    });
  }, [found, mk]);
  const camisa = (clube: string | null | undefined, pos: string) => (clube ? camisas[`${clube}:${pos === "GOL" ? "goleiro" : "titular"}`] ?? camisas[`${clube}:titular`] : undefined);

  const load = useCallback(async () => {
    const { data } = await supabase().rpc("my_market");
    if (data) setMk(data as Market);
  }, [live]);
  const search = useCallback(async () => {
    const { data, error } = await supabase().rpc("market_search", {
      p_pos: f.pos || null, p_scope: f.scope, p_max_value: f.max ? Number(f.max) : null, p_min_ovr: f.ovr ? Number(f.ovr) : 0, p_q: f.q.trim() || null, p_limit: 60,
    });
    if (error) setMsg({ t: "erro", m: errMsg(error) }); else setFound((data as Found[]) ?? []);
  }, [f]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  useEffect(() => { const t = setTimeout(() => void search(), 250); return () => clearTimeout(t); }, [search]);

  async function act(id: string, action: string, value?: number) {
    const { data, error } = await supabase().rpc("respond_offer", { p_offer: id, p_action: action, p_value: value ?? null });
    if (error) { setMsg({ t: "erro", m: errMsg(error) }); return; }
    const r = data as { status: string; reply: string | null };
    setMsg({ t: r.status === "recusada" || r.status === "cancelada" ? "erro" : "ok", m: r.status === "aceita" ? "Negócio fechado!" : r.reply ?? STATUS[r.status]?.t ?? "Pronto" });
    await load(); void search(); refresh();
  }

  const pendingMe = mk?.for_me.filter((o) => o.status === "aceita_clube").length ?? 0;
  const pendingClub = (mk?.received.filter((o) => o.status === "pendente").length ?? 0) + (mk?.made.filter((o) => o.status === "contraproposta").length ?? 0);
  const TABS = [
    { id: "buscar", label: "Buscar jogadores", icon: Search, n: 0 },
    { id: "negocios", label: "Negociações do clube", icon: ArrowRightLeft, n: pendingClub, hide: !mk?.can_negotiate },
    { id: "eu", label: "Propostas pra mim", icon: Inbox, n: pendingMe, hide: me?.career !== "jogador" },
    { id: "ultimas", label: "Últimas transferências", icon: Newspaper, n: 0 },
  ] as const;

  return (
    <div className="space-y-4">
      <PageTitle title="Mercado" sub="Contrate, venda e negocie. Os clubes da IA respondem na hora; clubes dos amigos decidem aqui." />

      {mk?.club && (
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="panel flex items-center gap-3 p-3"><Wallet className="text-gold" /><div><p className="label">Caixa do {mk.club.name}</p><p className="font-jersey text-3xl leading-none">{brl(mk.club.budget)}</p></div></div>
          <div className="panel p-3">
            <p className="label">Folha mensal</p>
            <p className="font-jersey text-2xl leading-none">{brl(mk.club.payroll)} <span className="text-base text-muted">/ teto {brl(mk.club.cap)}</span></p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg2"><div className={`h-full ${mk.club.payroll / mk.club.cap > 0.9 ? "bg-red" : "bg-grass"}`} style={{ width: `${Math.min(100, (mk.club.payroll / Math.max(1, mk.club.cap)) * 100)}%` }} /></div>
          </div>
          <div className="panel flex items-center gap-3 p-3"><Users className="text-grass" /><div><p className="label">Elenco</p><p className="font-jersey text-3xl leading-none">{mk.club.squad} <span className="text-base text-muted">jogadores</span></p></div></div>
        </div>
      )}
      {mk && !mk.can_negotiate && <p className="panel p-3 text-sm text-muted">Só o presidente, o diretor ou o treinador fazem propostas pelo clube. Você pode ver o mercado e responder propostas para você.</p>}

      <div className="flex flex-wrap gap-2">
        {TABS.filter((t) => !("hide" in t && t.hide)).map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`btn !min-h-10 ${tab === t.id ? "btn-gold" : "btn-ghost"}`}>
            <t.icon size={16} /> {t.label}{t.n > 0 && <span className="ml-1 rounded-full bg-red px-1.5 text-[11px] text-ink">{t.n}</span>}
          </button>
        ))}
      </div>

      {tab === "buscar" && (
        <section className="space-y-3">
          <div className="panel grid gap-2 p-3 sm:grid-cols-[1.5fr_1fr_1fr_1fr_1fr]">
            <input className="input" placeholder="Nome do jogador" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} aria-label="Buscar pelo nome" />
            <select className="input" value={f.pos} onChange={(e) => setF({ ...f, pos: e.target.value })} aria-label="Posição"><option value="">Todas as posições</option>{POS.map((p) => <option key={p}>{p}</option>)}</select>
            <select className="input" value={f.scope} onChange={(e) => setF({ ...f, scope: e.target.value })} aria-label="Quem">
              <option value="todos">Todos</option><option value="listados">À venda</option><option value="livres">Sem clube</option><option value="humanos">Amigos (humanos)</option>
            </select>
            <select className="input" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value })} aria-label="Valor máximo">
              <option value="">Qualquer valor</option>{[50000, 200000, 500000, 1000000, 3000000, 10000000, 50000000].map((v) => <option key={v} value={v}>até {eur(v)}</option>)}
            </select>
            <input className="input" type="number" min={0} max={99} placeholder="Overall mínimo" value={f.ovr} onChange={(e) => setF({ ...f, ovr: e.target.value })} aria-label="Overall mínimo" />
          </div>
          {found.length === 0 ? <Empty>Ninguém com esses filtros.</Empty> : (
            <div className="grid gap-2 md:grid-cols-2">
              {found.map((p) => (
                <div key={p.id} className="panel flex items-center gap-3 p-3">
                  <PlayerFace photo={p.photo_url} appearance={p.appearance} kit={camisa(p.club_id, p.position)} goalkeeper={p.position === "GOL"} size={46} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-semibold">{p.nickname}
                      {p.human && <span className="chip bg-grass text-ink">amigo</span>}{p.listed && <span className="chip bg-gold text-ink">à venda</span>}</p>
                    <p className="flex items-center gap-1 truncate text-xs text-muted">{p.crest && <Crest club={p.crest} size={14} />}{p.position} • {p.age} anos • {p.club ? `${p.club}${p.division ? ` (Série ${p.division})` : ""}` : "Sem clube"}</p>
                    <p className="text-xs">Valor <b className="num">{eur(p.market_value)}</b>{p.salary ? <> • ganha {brl(p.salary)}/mês</> : null}</p>
                  </div>
                  <Ovr value={p.overall} />
                  {mk?.can_negotiate && (p.open
                    ? <span className="chip bg-blue/20 text-blue">negociando</span>
                    : <button className="btn btn-gold !min-h-9 !px-3" onClick={() => setTarget(p)}><Handshake size={15} /> Propor</button>)}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "negocios" && mk && (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <h2 className="font-pixel flex items-center gap-2 text-lg"><Send size={18} /> Propostas que o clube fez</h2>
            {mk.made.length === 0 ? <Empty>Nenhuma ainda. Busque jogadores e faça uma proposta.</Empty> : mk.made.map((o) => <OfferCard key={o.id} o={o} side="buyer" act={act} kit={camisa(o.seller?.id, o.player.position)} />)}
          </div>
          <div className="space-y-2">
            <h2 className="font-pixel flex items-center gap-2 text-lg"><Inbox size={18} /> Propostas pelos nossos jogadores</h2>
            {mk.received.filter((o) => OPEN.includes(o.status)).length === 0 ? <Empty>Nenhuma proposta pendente pelos seus jogadores.</Empty> : mk.received.filter((o) => OPEN.includes(o.status)).map((o) => <OfferCard key={o.id} o={o} side="seller" act={act} kit={camisa(o.seller?.id, o.player.position)} />)}
          </div>
          {mk.can_list && mk.club && (
            <div className="space-y-2 lg:col-span-2">
              <h2 className="font-pixel flex items-center gap-2 text-lg"><Megaphone size={18} /> Lista de transferência</h2>
              <p className="text-xs text-muted">Quem está na lista recebe mais propostas, e muitas vêm abaixo do valor de mercado.</p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {(mk.squad_list ?? []).map((p) => (
                  <li key={p.id} className={`panel flex items-center gap-3 p-2 ${p.listed ? "border-gold" : ""}`}>
                    <PlayerFace photo={p.photo_url} appearance={p.appearance} kit={camisa(mk.club!.id, p.position)} goalkeeper={p.position === "GOL"} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{p.nickname} {p.human && <span className="text-grass">•</span>}</p>
                      <p className="text-[11px] text-muted">{p.position} • {p.age} anos • vale {brl(p.market_value)}</p>
                    </div>
                    <Ovr value={p.overall} size="sm" />
                    <button className={`btn !min-h-9 text-xs ${p.listed ? "btn-gold" : "btn-ghost"}`} onClick={async () => {
                      const { error } = await supabase().rpc("set_player_listed", { p_player: p.id, p_on: !p.listed });
                      if (error) setMsg({ t: "erro", m: errMsg(error) }); else setMsg({ t: "ok", m: p.listed ? `${p.nickname} saiu da lista` : `${p.nickname} está à venda` });
                      await load();
                    }}>{p.listed ? "À venda" : "Pôr à venda"}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {tab === "eu" && mk && (
        <section className="space-y-3">
          <div className="panel flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="flex items-center gap-3"><Megaphone className="text-gold" /><div><p className="font-semibold">Quero ser negociado</p><p className="text-xs text-muted">Os clubes ficam sabendo e aparecem mais propostas. Seu clube pode te vender mais barato.</p></div></div>
            <button className={`btn ${mk.listed ? "btn-gold" : "btn-ghost"}`} onClick={async () => { await supabase().rpc("set_transfer_listed", { p_on: !mk.listed }); await load(); }}>{mk.listed ? "Estou à venda" : "Não estou à venda"}</button>
          </div>
          {mk.for_me.length === 0 ? <Empty>Nenhuma proposta por você ainda.</Empty> : mk.for_me.map((o) => <OfferCard key={o.id} o={o} side="player" act={act} kit={camisa(o.seller?.id, o.player.position)} />)}
        </section>
      )}

      {tab === "ultimas" && mk && (
        <section className="space-y-2">
          {mk.recent.length === 0 ? <Empty>Nenhuma transferência fechada nesta temporada.</Empty> : mk.recent.map((o) => (
            <div key={o.id} className="panel flex items-center gap-3 p-3">
              <PlayerFace photo={o.player.photo_url} appearance={o.player.appearance} kit={camisa(o.seller?.id, o.player.position)} goalkeeper={o.player.position === "GOL"} size={40} />
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{o.player.nickname} <span className="text-xs text-muted">{o.player.position} • {o.player.overall}</span></p>
                <p className="flex items-center gap-1 truncate text-xs text-muted">{o.seller && <Crest club={o.seller} size={14} />}{o.seller?.name ?? "Sem clube"} → {o.buyer && <Crest club={o.buyer} size={14} />}<b className="text-chalk">{o.buyer?.name}</b></p></div>
              <p className="num text-xl font-bold text-gold">{o.fee ? eur(o.fee) : "livre"}</p>
            </div>
          ))}
        </section>
      )}

      {target && mk?.club && <OfferModal kit={camisa(target.club_id, target.position)} p={target} budget={mk.club.budget} room={mk.club.cap - mk.club.payroll} onClose={() => setTarget(null)}
        onDone={async (m) => { setTarget(null); setMsg(m); await load(); void search(); refresh(); }} />}
      <Toast msg={msg} onClose={() => setMsg(null)} />
    </div>
  );
}

function OfferCard({ o, side, act, kit }: { kit?: KitDesign; o: Offer; side: "buyer" | "seller" | "player"; act: (id: string, a: string, v?: number) => void }) {
  const [counter, setCounter] = useState("");
  const st = STATUS[o.status] ?? STATUS.pendente;
  const open = OPEN.includes(o.status);
  const sellerTurn = side === "seller" && o.status === "pendente";
  const playerTurn = side === "player" && o.status === "aceita_clube";
  const buyerTurn = side === "buyer" && o.status === "contraproposta";
  return (
    <div className={`panel p-3 ${sellerTurn || playerTurn || buyerTurn ? "border-gold" : ""}`}>
      <div className="flex items-center gap-3">
        <PlayerFace photo={o.player.photo_url} appearance={o.player.appearance} kit={kit} goalkeeper={o.player.position === "GOL"} size={42} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{o.player.nickname} <span className="text-xs text-muted">{o.player.position} • {o.player.overall} • {o.player.age} anos</span></p>
          <p className="flex items-center gap-1 truncate text-xs text-muted">{o.seller && <Crest club={o.seller} size={14} />}{o.seller?.name ?? "Sem clube"} → {o.buyer && <Crest club={o.buyer} size={14} />}<b className="text-chalk">{o.buyer?.name}</b>{o.release ? " • multa rescisória" : ""}</p>
        </div>
        <span className={`chip ${st.cls}`}>{st.t}</span>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded bg-bg2 p-1.5"><p className="text-muted">Transferência</p><p className="num font-bold">{o.fee ? eur(o.fee) : "livre"}</p></div>
        <div className="rounded bg-bg2 p-1.5"><p className="text-muted">Salário</p><p className="num font-bold">{brl(o.salary)}</p><p className="text-[10px] text-muted">hoje {brl(o.current_salary)}</p></div>
        <div className="rounded bg-bg2 p-1.5"><p className="text-muted">Contrato</p><p className="font-bold">{o.seasons} temp.</p></div>
      </div>
      {o.status === "contraproposta" && <p className="mt-2 rounded bg-gold/15 p-2 text-sm"><b>{o.counter_by === "clube" ? "O clube pede" : "O jogador pede"}:</b> {o.counter_by === "clube" ? eur(o.counter_fee ?? 0) : `${brl(o.counter_salary ?? 0)} por mês`}</p>}
      {open && o.valid_until && <p className="mt-2 text-[11px] text-gold">Vale até {o.valid_until.slice(8, 10)}/{o.valid_until.slice(5, 7)}</p>}
      {o.message && <p className="mt-2 text-xs italic text-muted">“{o.message}”</p>}
      {o.reply && o.status !== "contraproposta" && <p className="mt-1 text-xs text-muted">{o.reply}</p>}

      {(sellerTurn || playerTurn) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button className="btn btn-green !min-h-9" onClick={() => act(o.id, "aceitar")}>{playerTurn ? "Assinar" : "Vender"}</button>
          <MoneyInput className="!h-9 w-44 !text-base" placeholder={playerTurn ? "Salário que quer" : "Valor que quer"} value={counter} onChange={setCounter} aria-label="Contraproposta" />
          <button className="btn btn-ghost !min-h-9" disabled={!counter} onClick={() => act(o.id, "contra", Number(counter))}><BadgeDollarSign size={15} /> Contraproposta</button>
          <button className="btn btn-ghost !min-h-9 text-red" onClick={() => act(o.id, "recusar")}>Recusar</button>
        </div>
      )}
      {buyerTurn && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button className="btn btn-green !min-h-9" onClick={() => act(o.id, "aceitar")}>Aceitar {o.counter_by === "clube" ? eur(o.counter_fee ?? 0) : `${brl(o.counter_salary ?? 0)}/mês`}</button>
          <button className="btn btn-ghost !min-h-9 text-red" onClick={() => act(o.id, "cancelar")}>Desistir</button>
        </div>
      )}
      {side === "buyer" && open && !buyerTurn && <button className="btn btn-ghost mt-2 !min-h-8 text-xs" onClick={() => act(o.id, "cancelar")}><X size={13} /> Cancelar proposta</button>}
    </div>
  );
}

function OfferModal({ p, budget, room, onClose, onDone, kit }: { kit?: KitDesign; p: Found; budget: number; room: number; onClose: () => void; onDone: (m: { t: "ok" | "erro"; m: string }) => void }) {
  const [fee, setFee] = useState(String(p.club_id ? p.ask : 0));
  const [salary, setSalary] = useState(String(Math.round(Math.max(p.salary ?? 2000, 1500) * 1.15 / 100) * 100));
  const [seasons, setSeasons] = useState(2);
  const [validDays, setValidDays] = useState(5);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send(release = false) {
    setBusy(true); setErr(null);
    const { data, error } = await supabase().rpc("make_offer", { p_player: p.id, p_fee: Number(fee) || 0, p_salary: Number(salary) || 0, p_seasons: seasons, p_message: note || null, p_release: release, p_valid_days: validDays });
    setBusy(false);
    if (error) { setErr(errMsg(error)); return; }
    const r = data as { status: string; reply: string | null };
    onDone({ t: r.status === "recusada" ? "erro" : "ok", m: r.status === "aceita" ? `${p.nickname} é seu! Negócio fechado.` : r.reply ?? (p.human ? `Proposta enviada para ${p.nickname}.` : "Proposta enviada.") });
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Proposta por ${p.nickname}`}>
      <div className="panel w-full max-w-lg overflow-hidden">
        <div className="flex items-center gap-3 border-b-2 border-ink bg-panel2 p-4">
          <PlayerFace photo={p.photo_url} appearance={p.appearance} kit={kit} goalkeeper={p.position === "GOL"} size={56} />
          <div className="min-w-0 flex-1"><p className="font-pixel truncate text-2xl">{p.nickname}</p><p className="truncate text-xs text-muted">{p.position} • {p.age} anos • {p.club ?? "Sem clube"} • valor {eur(p.market_value)}</p></div>
          <Ovr value={p.overall} size="lg" />
          <button onClick={onClose} className="text-muted hover:text-chalk" aria-label="Fechar"><X /></button>
        </div>
        <div className="space-y-3 p-4">
          {p.club_id && (
            <label className="block"><span className="label">Valor da transferência (em euros)</span>
              <MoneyInput className="mt-1" value={fee} onChange={setFee} aria-label="Valor da transferência" />
              <span className="num mt-1 block text-sm font-bold text-gold">{full(Number(fee) || 0)}</span>
              <span className="mt-1 block text-[11px] text-muted">{p.human ? "O clube dele decide." : <>O {p.club} pede cerca de <b className="num text-gold">{eur(p.ask)}</b>.</>} Seu caixa: {brl(budget)} (≈ {eur(Math.round(budget / EUR_BRL))})</span>
            </label>
          )}
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <label className="block"><span className="label">Salário por mês</span>
              <MoneyInput className="mt-1" value={salary} onChange={setSalary} aria-label="Salário por mês" />
              <span className="num mt-1 block text-sm font-bold text-gold">{full(Number(salary) || 0, "R$")}</span>
              <span className="mt-1 block text-[11px] text-muted">Hoje ganha {brl(p.salary ?? 0)} • cabe na folha até {brl(Math.max(0, room))}</span>
            </label>
            <label className="block"><span className="label">Contrato</span>
              <select className="input mt-1" value={seasons} onChange={(e) => setSeasons(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} temp.</option>)}</select>
            </label>
          </div>
          <label className="block"><span className="label">Validade da proposta</span>
            <select className="input mt-1" value={validDays} onChange={(e) => setValidDays(Number(e.target.value))}>{[1, 3, 5, 7, 10, 15].map((n) => <option key={n} value={n}>{n} {n === 1 ? "dia" : "dias"} do jogo</option>)}</select>
            <span className="mt-1 block text-[11px] text-muted">Passou o prazo sem resposta, a proposta vence sozinha.</span>
          </label>
          <label className="block"><span className="label">Recado (opcional)</span>
            <input className="input mt-1" maxLength={140} placeholder={p.human ? "Vem jogar com a gente!" : "Projeto do clube…"} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {err && <p className="rounded bg-red/15 p-2 text-sm text-red">{err}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-gold flex-1" disabled={busy} onClick={() => send(false)}><Handshake size={16} /> {p.club_id ? "Enviar proposta" : "Oferecer contrato"}</button>
            {p.club_id && p.release ? <button className="btn btn-ghost" disabled={busy} onClick={() => send(true)} title="Paga a multa e só o jogador precisa aceitar">Pagar multa {eur(p.release)}</button> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
