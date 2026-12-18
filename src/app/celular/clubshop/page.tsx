"use client";
// ClubShop: a loja do jogo como um e-commerce dentro do celular da cidade (roupas e luxo; carro é no AutoClub, casa e apartamento no ClubHome).
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BadgeCheck, ChevronLeft, Search, ShoppingBag, Smile, TrendingUp, Wallet } from "lucide-react";
import { useGame, useLive, homeKit } from "@/components/layout/GameProvider";
import { AppFrame, avisarCidade } from "@/components/celular/AppFrame";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Toast } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import { drawItem, IW, IH } from "@/lib/pixel/vida";
import { DEFAULT_OUTFIT } from "@/lib/game/pixel";

type Item = { id: string; kind: "roupa" | "casa" | "luxo"; occasion?: string; name: string; price: number; morale: number; pop?: number };
const CATS = [
  { id: "tudo", label: "Tudo" }, { id: "roupa", label: "Moda" }, { id: "luxo", label: "Luxo" }, { id: "meus", label: "Meus itens" },
] as const;
const KIND = { roupa: "Moda", casa: "Imóveis", luxo: "Luxo" } as const;
const TEXTO = {
  roupa: "Peça oficial da coleção. Vista na ocasião certa e chegue chamando atenção.",
  casa: "Chave na mão. Casa melhor levanta a moral e faz você recuperar mais rápido.",
  luxo: "Edição para poucos. Compra cara vira notícia.",
} as const;
const OCC: Record<string, string> = { social: "eventos e imprensa", festa: "festa", praia: "praia", cassino: "cassino", treino: "treino" };
const preco = (v: number) => (v ? v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }) : "Grátis");

export default function ClubShop() {
  const { me, kits, refresh } = useGame();
  const live = useLive("jogadores");
  const [cat, setCat] = useState<Item[] | null>(null);
  const [owned, setOwned] = useState<Set<string>>(new Set());
  const [aba, setAba] = useState<(typeof CATS)[number]["id"]>("tudo");
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState<"destaque" | "menor" | "maior">("destaque");
  const [aberto, setAberto] = useState<Item | null>(null);
  const [confirma, setConfirma] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);

  const load = useCallback(async () => {
    if (!me) return;
    const sb = supabase();
    const [c, o] = await Promise.all([sb.rpc("shop_catalog"), sb.from("player_items").select("item_id").eq("player_id", me.id)]);
    if (c.error) return setToast({ t: "erro", m: errMsg(c.error) });
    setCat(((c.data as (Omit<Item, "kind"> & { kind: string })[]) ?? []).filter((i) => i.kind !== "carro" && i.kind !== "casa") as Item[]);
    setOwned(new Set(((o.data as { item_id: string }[]) ?? []).map((x) => x.item_id)));
  }, [me, live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const person = useMemo(() => (me ? { app: me.appearance, kit: homeKit(kits) } : null), [me, kits]);
  const draws = useMemo(() => Object.fromEntries((cat ?? []).map((i) => [i.id, drawItem(i.id, person)])), [cat, person]);
  // produto abre no topo; ao voltar, a vitrine fica onde você parou
  const tela = useRef<HTMLDivElement>(null), parou = useRef(0);
  useLayoutEffect(() => { const rola = tela.current?.parentElement; if (rola) rola.scrollTop = aberto ? 0 : parou.current; }, [aberto]);
  if (!me) return null;

  const money = me.money ?? 0;
  const meu = (i: Item) => i.price === 0 || owned.has(i.id);
  const usando = (i: Item) => i.kind === "roupa" && (me.wardrobe?.[i.occasion!] ?? DEFAULT_OUTFIT[i.occasion!]) === i.id;
  const termo = busca.trim().toLowerCase();
  const lista = (cat ?? [])
    .filter((i) => (aba === "tudo" ? true : aba === "meus" ? meu(i) : i.kind === aba) && (!termo || i.name.toLowerCase().includes(termo)))
    .sort((a, b) => (ordem === "menor" ? a.price - b.price : ordem === "maior" ? b.price - a.price : Number(meu(a)) - Number(meu(b)) || b.morale - a.morale));
  // a vitrine mostra o item mais caro que você ainda não tem e já consegue pagar
  const destaque = [...(cat ?? [])].filter((i) => !meu(i)).sort((a, b) => Number(b.price <= money) - Number(a.price <= money) || (a.price <= money ? b.price - a.price : a.price - b.price))[0];

  const abrir = (i: Item | null) => { if (i) parou.current = tela.current?.parentElement?.scrollTop ?? 0; setAberto(i); setConfirma(false); };
  async function comprar(i: Item) {
    if (!confirma) return setConfirma(true);
    setBusy(true);
    const { error } = await supabase().rpc("buy_item", { p_item: i.id });
    setBusy(false); setConfirma(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: `Pedido aprovado! ${i.name} é seu.` });
    await refresh(); await load(); avisarCidade();
  }
  async function usar(i: Item) {
    setBusy(true);
    const { error } = await supabase().rpc("set_outfit", { p_occasion: i.occasion, p_item: i.id });
    setBusy(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: `Você vai usar ${i.name} em: ${OCC[i.occasion!]}.` });
    await refresh(); avisarCidade();
  }

  const foto = (i: Item, grande?: boolean) => (
    <div className="relative flex w-full items-end justify-center overflow-hidden" style={{ aspectRatio: grande ? "1" : `${IW}/${IH + 8}`, background: "linear-gradient(180deg,#eef1f7,#d9dfeb)" }}>
      {i.kind === "roupa" ? (
        <><div className="absolute bottom-[6%] h-[7%] w-[46%] rounded-[50%] bg-black/15" />
          <PixelPlayer estilo="novo" appearance={me.appearance} kit={homeKit(kits)} outfit={i.id} size={64} idle className="relative mb-[7%] h-[84%] w-auto" title={i.name} /></>
      ) : <div className="m-auto w-full" style={{ aspectRatio: `${IW}/${IH}` }}><PixelCanvas w={IW} h={IH} draw={draws[i.id]} fps={6} label={i.name} /></div>}
    </div>
  );

  return (
    <AppFrame color="#0b1222" title={<>
      <span className="font-pixel text-base text-white">Club<b className="text-gold">Shop</b></span>
      <span className="ml-auto flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold text-white"><Wallet size={13} /> {preco(money).replace("Grátis", "R$ 0")}</span>
    </>}>
      <div ref={tela} className="min-h-full bg-[#f5f6f8] pb-6 text-[#161a22]">
        {aberto ? (
          <article>
            <button onClick={() => abrir(null)} className="flex min-h-11 items-center gap-1 px-3 text-sm font-semibold"><ChevronLeft size={16} /> Voltar pra loja</button>
            {foto(aberto, true)}
            <div className="space-y-3 bg-white p-4">
              <p className="text-[11px] font-bold uppercase text-[#6b7280]">{KIND[aberto.kind]}{aberto.occasion ? ` · ${OCC[aberto.occasion]}` : ""}</p>
              <h1 className="text-xl font-extrabold leading-tight">{aberto.name}</h1>
              <p className="text-2xl font-extrabold">{preco(aberto.price)}</p>
              <ul className="flex flex-wrap gap-2 text-xs font-bold">
                <li className="flex items-center gap-1 rounded-full bg-[#e6f6ec] px-2.5 py-1 text-[#146c34]"><Smile size={13} /> Moral +{aberto.morale}</li>
                {!!aberto.pop && <li className="flex items-center gap-1 rounded-full bg-[#eaf0ff] px-2.5 py-1 text-[#2447a8]"><TrendingUp size={13} /> Popularidade +{aberto.pop}</li>}
              </ul>
              <p className="text-sm text-[#4b5260]">{TEXTO[aberto.kind]}</p>
              {usando(aberto) ? <p className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#e6f6ec] font-bold text-[#146c34]"><BadgeCheck size={18} /> Você está usando</p>
                : meu(aberto) ? (aberto.kind === "roupa"
                  ? <button disabled={busy} onClick={() => usar(aberto)} className="min-h-12 w-full rounded-xl bg-[#161a22] font-bold text-white disabled:opacity-60">Usar agora</button>
                  : <p className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#e6f6ec] font-bold text-[#146c34]"><BadgeCheck size={18} /> Já é seu</p>)
                : <>
                  <button disabled={busy || money < aberto.price} onClick={() => comprar(aberto)} className="min-h-12 w-full rounded-xl bg-[#161a22] font-bold text-white disabled:bg-[#c3c8d2] disabled:text-[#4b5260]">
                    {busy ? "Processando…" : money < aberto.price ? `Faltam ${preco(aberto.price - money)}` : confirma ? "Confirmar pedido" : "Comprar agora"}
                  </button>
                  {money >= aberto.price && <p className="text-center text-xs text-[#6b7280]">Sai do seu ClubBank · sobra {preco(money - aberto.price).replace("Grátis", "R$ 0")}</p>}
                </>}
            </div>
          </article>
        ) : (
          <>
            <div className="sticky top-0 z-10 space-y-2 border-b border-[#e3e6ec] bg-white p-3">
              <label className="flex min-h-10 items-center gap-2 rounded-full bg-[#f0f2f5] px-3">
                <Search size={15} className="text-[#6b7280]" />
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar na ClubShop" aria-label="Buscar na ClubShop" className="w-full bg-transparent text-sm outline-none placeholder:text-[#8b93a1]" />
              </label>
              <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
                {CATS.map((c) => <button key={c.id} onClick={() => setAba(c.id)} aria-pressed={aba === c.id}
                  className={`min-h-9 shrink-0 rounded-full border px-3 text-xs font-bold ${aba === c.id ? "border-[#161a22] bg-[#161a22] text-white" : "border-[#d8dce4] bg-white"}`}>{c.label}</button>)}
              </div>
            </div>

            {aba === "tudo" && !termo && destaque && (
              <button onClick={() => abrir(destaque)} className="mx-3 mt-3 grid w-[calc(100%-1.5rem)] grid-cols-[1fr_45%] items-center overflow-hidden rounded-2xl bg-[#161a22] text-left text-white">
                <span className="space-y-1 p-3">
                  <span className="block text-[10px] font-bold uppercase text-gold">Destaque do dia</span>
                  <span className="block text-base font-extrabold leading-tight">{destaque.name}</span>
                  <span className="block text-sm font-bold">{preco(destaque.price)}</span>
                  <span className="mt-1 inline-block rounded-full bg-gold px-3 py-1 text-[11px] font-extrabold text-[#161a22]">Ver oferta</span>
                </span>
                {foto(destaque)}
              </button>
            )}

            <div className="flex items-center justify-between px-3 pb-2 pt-3">
              <p className="text-xs font-bold text-[#6b7280]">{cat ? `${lista.length} ${lista.length === 1 ? "produto" : "produtos"}` : "Carregando…"}</p>
              <select value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)} aria-label="Ordenar" className="min-h-8 rounded-lg border border-[#d8dce4] bg-white px-2 text-xs font-semibold">
                <option value="destaque">Destaques</option><option value="menor">Menor preço</option><option value="maior">Maior preço</option>
              </select>
            </div>

            {cat && !lista.length && <p className="px-3 py-8 text-center text-sm text-[#6b7280]">{termo ? `Nada encontrado para “${busca}”.` : "Você ainda não comprou nada."}</p>}
            <ul className="grid grid-cols-2 gap-2.5 px-3">
              {lista.map((i) => (
                <li key={i.id}>
                  <button onClick={() => abrir(i)} className="flex h-full w-full flex-col overflow-hidden rounded-xl bg-white text-left shadow-[0_1px_4px_rgba(16,24,40,.12)]">
                    {foto(i)}
                    <span className="flex flex-1 flex-col gap-1 p-2.5">
                      <span className="text-[13px] font-semibold leading-tight">{i.name}</span>
                      <span className="text-[11px] text-[#6b7280]">Moral +{i.morale}{i.pop ? ` · pop +${i.pop}` : ""}</span>
                      <span className="mt-auto pt-1">
                        {usando(i) ? <b className="text-xs text-[#146c34]">Usando</b> : meu(i) ? <b className="text-xs text-[#146c34]">Já é seu</b>
                          : <b className={`text-[15px] ${money < i.price ? "text-[#8b93a1]" : ""}`}>{preco(i.price)}</b>}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-5 flex items-center justify-center gap-1 text-[11px] text-[#8b93a1]"><ShoppingBag size={12} /> ClubShop · entrega na hora</p>
          </>
        )}
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </AppFrame>
  );
}
