"use client";
// ClubBank: o banco do jogador no celular da cidade. Saldo, salário do contrato, patrimônio e extrato (compras e cassino).
import { useCallback, useEffect, useState } from "react";
import { Landmark, ArrowDownLeft, ArrowUpRight, Eye, EyeOff, ShoppingBag, Dices, Home, Car, Gem, Shirt } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { AppFrame, avisarCidade } from "@/components/celular/AppFrame";
import { Pix } from "@/components/celular/Pix";
import { errMsg, supabase } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";

type Item = { id: string; kind: "roupa" | "casa" | "carro" | "luxo"; name: string; price: number };
type Status = {
  me: { money: number; nickname: string };
  club: { name: string } | null;
  contract: { salary: number; per_match: number; ends_season: number } | null;
  items: string[]; catalogo: Item[];
  cassino: { net: number };
  extrato: { kind: "compra" | "cassino"; label: string; value: number; at: string }[];
};
const KIND_ICON = { casa: Home, carro: Car, luxo: Gem, roupa: Shirt } as const;
const GAME: Record<string, string> = { Slots: "Caça-níquel", Poker: "Pôquer", Blackjack: "Blackjack", Holdem: "Pôquer", "Poker Com Amigos": "Pôquer com amigos" };

export default function ClubBank() {
  const { me } = useGame();
  const live = useLive("jogadores", "dia");
  const [st, setSt] = useState<Status | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hide, setHide] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("mundo_status");
    if (error) return setErr(errMsg(error));
    setSt(data as Status);
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const money = (v: number) => (hide ? "R$ •••••" : brl(v));
  const cat = Object.fromEntries((st?.catalogo ?? []).map((i) => [i.id, i]));
  const owned = (st?.items ?? []).map((id) => cat[id]).filter((i): i is Item => !!i && i.price > 0);
  const patrimonio = owned.reduce((t, i) => t + i.price, 0);
  const byKind = (["casa", "carro", "luxo", "roupa"] as const).map((k) => ({ k, items: owned.filter((i) => i.kind === k) })).filter((g) => g.items.length);

  return (
    <AppFrame color="#0f5132" title={<><Landmark size={20} className="text-gold" /><span className="font-pixel text-sm text-white">ClubBank</span>
      <button onClick={() => setHide((h) => !h)} className="ml-auto text-white/80" aria-label={hide ? "Mostrar valores" : "Esconder valores"}>{hide ? <EyeOff size={18} /> : <Eye size={18} />}</button></>}>
      {err && <p className="m-3 text-sm text-red">{err}</p>}
      {!st ? <p className="p-4 text-sm text-muted">Carregando…</p> : (
        <div className="space-y-4 p-3">
          <section className="panel p-4">
            <p className="text-xs uppercase text-muted">Olá, {me?.nickname ?? st.me.nickname}</p>
            <p className="text-xs text-muted">Saldo disponível</p>
            <p className="font-pixel text-2xl text-grass">{money(st.me.money)}</p>
            <p className="mt-1 text-[11px] text-muted">Cassino hoje: <b className={st.cassino.net >= 0 ? "text-grass" : "text-red"}>{hide ? "•••" : `${st.cassino.net >= 0 ? "+" : ""}${brl(st.cassino.net)}`}</b></p>
          </section>

          <Pix meId={me?.id} saldo={st.me.money} esconder={hide} onSent={() => { void load(); avisarCidade(); }} />

          <section className="grid grid-cols-2 gap-3">
            <div className="panel-flat bg-panel p-3">
              <p className="text-[11px] uppercase text-muted">Salário / mês</p>
              <p className="font-bold">{st.contract ? money(st.contract.salary) : "—"}</p>
              <p className="text-[11px] text-muted">{st.contract ? `${money(st.contract.per_match)} por jogo` : "Sem contrato"}</p>
            </div>
            <div className="panel-flat bg-panel p-3">
              <p className="text-[11px] uppercase text-muted">Patrimônio</p>
              <p className="font-bold">{money(patrimonio)}</p>
              <p className="text-[11px] text-muted">{owned.length} {owned.length === 1 ? "bem" : "bens"}</p>
            </div>
          </section>
          {st.contract && <p className="px-1 text-[11px] text-muted">Contrato com {st.club?.name ?? "o clube"} até a temporada {st.contract.ends_season}. O salário cai na conta a cada jogo.</p>}

          {byKind.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-xs font-bold uppercase text-muted">Seus bens</h2>
              <ul className="panel-flat divide-y divide-line bg-panel">
                {byKind.flatMap(({ k, items }) => items.map((i) => {
                  const I = KIND_ICON[k];
                  return <li key={i.id} className="flex items-center gap-3 px-3 py-2 text-sm"><I size={15} className="text-gold" /><span className="flex-1">{i.name}</span><span className="text-xs text-muted">{money(i.price)}</span></li>;
                }))}
              </ul>
            </section>
          )}

          <section>
            <h2 className="mb-2 px-1 text-xs font-bold uppercase text-muted">Extrato</h2>
            {st.extrato.length === 0 ? <p className="px-1 text-sm text-muted">Nenhuma movimentação ainda.</p> : (
              <ul className="panel-flat divide-y divide-line bg-panel">
                {st.extrato.map((x, n) => (
                  <li key={n} className="flex items-center gap-3 px-3 py-2">
                    <span className={`grid h-8 w-8 shrink-0 place-items-center ${x.value >= 0 ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>
                      {x.kind === "cassino" ? <Dices size={15} /> : x.value >= 0 ? <ArrowDownLeft size={15} /> : <ShoppingBag size={15} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{x.kind === "cassino" ? `Cassino • ${GAME[x.label] ?? x.label}` : x.label}</p>
                      <p className="text-[11px] text-muted">{new Date(x.at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} {new Date(x.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</p>
                    </div>
                    <span className={`flex items-center gap-0.5 text-sm font-bold ${x.value >= 0 ? "text-grass" : "text-red"}`}>
                      {x.value >= 0 ? <ArrowUpRight size={12} /> : null}{hide ? "•••" : `${x.value >= 0 ? "+" : ""}${brl(x.value)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </AppFrame>
  );
}
