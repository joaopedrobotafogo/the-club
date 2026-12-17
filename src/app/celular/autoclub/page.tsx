"use client";
// AutoClub: concessionária e garagem no celular da cidade. Compra com o dinheiro do jogador e escolhe o que usar na rua.
import { useCallback, useEffect, useMemo, useState } from "react";
import { CarFront, Check, Lock } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { AppFrame, avisarCidade } from "@/components/celular/AppFrame";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { errMsg, supabase } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";
import { drawItem, IW, IH } from "@/lib/pixel/vida";

type Item = { id: string; kind: string; name: string; price: number; morale: number; pop?: number; tier?: number };
type Status = { me: { money: number; wardrobe: Record<string, string> }; items: string[]; catalogo: Item[] };
// velocidade máxima de cada um na cidade (VEH do public/mundo/index.html)
const TOP: Record<string, number> = { bike: 105, moto: 185, popular: 165, seda: 190, suv: 180, esportivo: 250, importado: 280,
  patinete: 120, moto_esportiva: 240, fusca: 150, hatch: 185, picape: 185, jipe: 175, conversivel: 230, eletrico: 240, blindado: 210, hipercarro: 320,
  alfa_spider: 210, corvette63: 245, f40: 325 };

export default function AutoClub() {
  const { refresh } = useGame();
  const live = useLive("jogadores");
  const [st, setSt] = useState<Status | null>(null);
  const [msg, setMsg] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [gar, setGar] = useState<{ slots: number; used: number } | null>(null);
  const load = useCallback(async () => {
    const [{ data, error }, g] = await Promise.all([supabase().rpc("mundo_status"), supabase().rpc("garage_status")]);
    if (error) return setMsg({ t: "erro", m: errMsg(error) });
    setSt(data as Status);
    if (g.data) setGar(g.data as { slots: number; used: number });
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const cars = useMemo(() => (st?.catalogo ?? []).filter((i) => i.kind === "carro").sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0)), [st]);
  const draws = useMemo(() => Object.fromEntries(cars.map((c) => [c.id, drawItem(c.id)])), [cars]);
  const owned = new Set(st?.items ?? []);
  const using = st?.me.wardrobe?.veiculo;

  async function buy(c: Item) {
    if (armed !== c.id) { setArmed(c.id); setTimeout(() => setArmed((a) => (a === c.id ? null : a)), 3000); return; }
    setBusy(c.id); setArmed(null);
    const { error } = await supabase().rpc("buy_item", { p_item: c.id });
    if (!error) await supabase().rpc("mundo_usar", { p_kind: "veiculo", p_value: c.id });
    setBusy(null);
    if (error) return setMsg({ t: "erro", m: errMsg(error) });
    setMsg({ t: "ok", m: `${c.name} é seu! Ele já está estacionado perto de você.` });
    await refresh(); await load(); avisarCidade();
  }
  async function use(c: Item | null) {
    setBusy(c?.id ?? "nenhum");
    const { error } = await supabase().rpc("mundo_usar", { p_kind: "veiculo", p_value: c?.id ?? "" });
    setBusy(null);
    if (error) return setMsg({ t: "erro", m: errMsg(error) });
    setMsg({ t: "ok", m: c ? `Seu ${c.name} está te esperando na rua.` : "Hoje você vai a pé." });
    await load(); avisarCidade();
  }

  return (
    <AppFrame color="#1b2e72" title={<><CarFront size={20} className="text-gold" /><span className="font-pixel text-sm text-white">AutoClub</span>
      {st && <span className="ml-auto text-xs font-bold text-grass">{brl(st.me.money)}</span>}</>}>
      {msg && <p onClick={() => setMsg(null)} className={`m-3 px-3 py-2 text-sm font-bold ${msg.t === "ok" ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>{msg.m}</p>}
      {gar && <p className="mx-3 mt-3 border-2 border-line bg-panel px-3 py-2 text-xs text-muted">Garagem da sua casa: <b className={gar.used >= gar.slots ? "text-red" : "text-chalk"}>{gar.used} de {gar.slots} vaga{gar.slots > 1 ? "s" : ""}</b>{gar.used >= gar.slots ? ". Cheia: compre uma casa maior no ClubHome." : "."} Bicicleta e patinete não ocupam vaga.</p>}
      {!st ? <p className="p-4 text-sm text-muted">Carregando…</p> : (
        <ul className="space-y-3 p-3">
          {cars.map((c) => {
            const cheia = !!gar && gar.used >= gar.slots && c.id !== "bike" && c.id !== "patinete";
            const mine = owned.has(c.id), on = using === c.id, can = st.me.money >= c.price && !cheia;
            return (
              <li key={c.id} className={`panel-flat overflow-hidden bg-panel ${on ? "ring-2 ring-gold" : ""}`}>
                <div className="relative aspect-[64/44] w-full"><PixelCanvas w={IW} h={IH} draw={draws[c.id]} label={c.name} /></div>
                <div className="flex items-center gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{c.name}</p>
                    <p className="text-[11px] text-muted">Moral +{c.morale}{c.pop ? ` • popularidade +${c.pop}` : ""} • {TOP[c.id] ?? "?"} km/h</p>
                  </div>
                  {on ? <span className="chip flex items-center gap-1 bg-grass/15 text-xs font-bold text-grass"><Check size={12} /> Usando</span>
                    : mine ? <button disabled={!!busy} onClick={() => use(c)} className="btn btn-blue px-3 py-1.5 text-xs">Usar</button>
                    : <button disabled={!!busy || !can} onClick={() => buy(c)} className="btn btn-gold px-3 py-1.5 text-xs" title={cheia ? "Garagem cheia" : can ? "" : `Faltam ${brl(c.price - st.me.money)}`}>
                        {!can && <Lock size={12} />} {busy === c.id ? "Comprando…" : armed === c.id ? "Confirmar?" : brl(c.price)}
                      </button>}
                </div>
              </li>
            );
          })}
          {using && <li><button disabled={!!busy} onClick={() => use(null)} className="btn btn-ghost w-full text-xs">Deixar o veículo em casa</button></li>}
        </ul>
      )}
    </AppFrame>
  );
}
