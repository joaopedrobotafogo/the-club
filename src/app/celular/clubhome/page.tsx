"use client";
// ClubHome: imobiliária no celular da cidade. Casas e apartamentos (o ClubShop ficou com roupa e luxo, o AutoClub com os carros).
// Cada imóvel tem uma garagem: quanto melhor a casa, mais vagas para carro.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Car, Check, Home, Lock } from "lucide-react";
import { useGame, useLive, homeKit } from "@/components/layout/GameProvider";
import { AppFrame, avisarCidade } from "@/components/celular/AppFrame";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { errMsg, supabase } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";
import { drawItem, IW, IH } from "@/lib/pixel/vida";

type Item = { id: string; kind: string; name: string; price: number; morale: number; pop?: number; tier?: number };
type Garagem = { house: string | null; slots: number; used: number; table: Record<string, number> };
const APTOS = new Set(["kitnet", "loft", "apartamento", "cobertura"]);
const ABAS = [{ id: "tudo", label: "Tudo" }, { id: "apto", label: "Apartamentos" }, { id: "casa", label: "Casas" }, { id: "meus", label: "Meus imóveis" }] as const;

export default function ClubHome() {
  const { me, kits, refresh } = useGame();
  const live = useLive("jogadores");
  const [cat, setCat] = useState<Item[] | null>(null);
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [gar, setGar] = useState<Garagem | null>(null);
  const [aba, setAba] = useState<(typeof ABAS)[number]["id"]>("tudo");
  const [armed, setArmed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ t: "ok" | "erro"; m: string } | null>(null);

  const load = useCallback(async () => {
    if (!me) return;
    const sb = supabase();
    const [c, o, g] = await Promise.all([sb.rpc("shop_catalog"), sb.from("player_items").select("item_id").eq("player_id", me.id), sb.rpc("garage_status")]);
    if (c.error) return setMsg({ t: "erro", m: errMsg(c.error) });
    setCat(((c.data as Item[]) ?? []).filter((i) => i.kind === "casa").sort((a, b) => a.price - b.price));
    setOwned(new Set(((o.data as { item_id: string }[]) ?? []).map((x) => x.item_id)));
    if (g.data) setGar(g.data as Garagem);
  }, [me, live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const person = useMemo(() => (me ? { app: me.appearance, kit: homeKit(kits) } : null), [me, kits]);
  const draws = useMemo(() => Object.fromEntries((cat ?? []).map((i) => [i.id, drawItem(i.id, person)])), [cat, person]);
  if (!me) return null;
  const money = me.money ?? 0;
  const lista = (cat ?? []).filter((i) => aba === "tudo" || (aba === "meus" ? owned.has(i.id) : aba === "apto" ? APTOS.has(i.id) : !APTOS.has(i.id)));
  const moro = gar?.house ?? null;

  async function buy(i: Item) {
    if (armed !== i.id) { setArmed(i.id); setTimeout(() => setArmed((a) => (a === i.id ? null : a)), 3000); return; }
    setBusy(i.id); setArmed(null);
    const { error } = await supabase().rpc("buy_item", { p_item: i.id });
    setBusy(null);
    if (error) return setMsg({ t: "erro", m: errMsg(error) });
    setMsg({ t: "ok", m: `${i.name} é seu! Garagem com ${gar?.table?.[i.id] ?? 1} vaga(s).` });
    await refresh(); await load(); avisarCidade();
  }
  async function morar(i: Item) {
    setBusy(i.id);
    const { error } = await supabase().rpc("mundo_usar", { p_kind: "casa", p_value: i.id });
    setBusy(null);
    if (error) return setMsg({ t: "erro", m: errMsg(error) });
    setMsg({ t: "ok", m: `Agora você mora em: ${i.name}.` });
    await refresh(); await load(); avisarCidade();
  }

  return (
    <AppFrame color="#0f5132" title={<><Home size={20} className="text-gold" /><span className="font-pixel text-sm text-white">ClubHome</span>
      <span className="ml-auto text-xs font-bold text-grass">{brl(money)}</span></>}>
      {gar && (
        <div className="m-3 flex items-center gap-3 border-2 border-line bg-panel p-3 text-sm">
          <Car size={22} className="shrink-0 text-gold" />
          <div className="min-w-0">
            <p className="font-bold">{moro ? `Você mora: ${cat?.find((c) => c.id === moro)?.name ?? moro}` : "Você ainda não tem casa"}</p>
            <p className="text-[11px] text-muted">Garagem: <b className={gar.used >= gar.slots ? "text-red" : "text-chalk"}>{gar.used} de {gar.slots} vaga{gar.slots > 1 ? "s" : ""}</b>. Bicicleta e patinete não ocupam vaga.</p>
          </div>
        </div>
      )}
      {msg && <p onClick={() => setMsg(null)} className={`mx-3 mb-3 px-3 py-2 text-sm font-bold ${msg.t === "ok" ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>{msg.m}</p>}
      <div className="flex gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none]">
        {ABAS.map((a) => <button key={a.id} onClick={() => setAba(a.id)} className={`shrink-0 border-2 px-2.5 py-1 text-xs font-bold ${aba === a.id ? "border-ink bg-gold text-ink" : "border-line bg-bg2"}`}>{a.label}</button>)}
      </div>
      {!cat ? <p className="p-4 text-sm text-muted">Carregando…</p> : lista.length === 0 ? <p className="p-4 text-sm text-muted">Nenhum imóvel aqui.</p> : (
        <ul className="space-y-3 p-3 pt-1">
          {lista.map((i) => {
            const mine = owned.has(i.id), here = moro === i.id, can = money >= i.price, vagas = gar?.table?.[i.id] ?? 1;
            return (
              <li key={i.id} className={`panel-flat overflow-hidden bg-panel ${here ? "ring-2 ring-gold" : ""}`}>
                <div className="relative aspect-[64/44] w-full"><PixelCanvas w={IW} h={IH} draw={draws[i.id]} label={i.name} />
                  <span className="absolute left-2 top-2 flex items-center gap-1 bg-ink/80 px-1.5 py-0.5 text-[10px] font-bold text-chalk">{APTOS.has(i.id) ? <Building2 size={11} /> : <Home size={11} />} {APTOS.has(i.id) ? "Apartamento" : "Casa"}</span></div>
                <div className="flex items-center gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{i.name}</p>
                    <p className="text-[11px] text-muted">Moral +{i.morale}{i.pop ? ` • popularidade +${i.pop}` : ""} • <b className="text-chalk">garagem {vagas} vaga{vagas > 1 ? "s" : ""}</b></p>
                  </div>
                  {here ? <span className="chip flex items-center gap-1 bg-grass/15 text-xs font-bold text-grass"><Check size={12} /> Mora aqui</span>
                    : mine ? <button disabled={!!busy} onClick={() => morar(i)} className="btn btn-blue px-3 py-1.5 text-xs">Morar aqui</button>
                    : <button disabled={!!busy || !can} onClick={() => buy(i)} className="btn btn-gold px-3 py-1.5 text-xs" title={can ? "" : `Faltam ${brl(i.price - money)}`}>
                        {!can && <Lock size={12} />} {busy === i.id ? "Comprando…" : armed === i.id ? "Confirmar?" : brl(i.price)}
                      </button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppFrame>
  );
}
