"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Megaphone, Handshake, Tv, Lock } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { useClub } from "@/components/club/ClubView";
import { Scene, CtHeader } from "@/components/ct/Scene";
import { Empty, Toast } from "@/components/ui/bits";
import { errMsg, supabase, clubCrestSrc } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";
import { drawImprensa } from "@/lib/pixel/ct";
import { useFacilities, clubColors } from "@/lib/pixel/useClubScene";

type Camp = { id: string; name: string; desc: string; cost: number; level: number };
type Offer = { name: string; per_round: number; color: string };

export default function Imprensa() {
  const { me, club, myRoles, refresh } = useGame();
  const live = useLive("clube", "noticias");
  const { data } = useClub(club?.id);
  const { levels } = useFacilities(club?.id);
  const [camps, setCamps] = useState<Camp[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [cooldown, setCooldown] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const canEdit = myRoles.includes("presidente") || myRoles.includes("diretor");
  const lvl = levels.imprensa;
  const sponsor = club?.sponsor ?? null;

  const load = useCallback(async () => {
    if (!club) return;
    const sb = supabase();
    const [{ data: c }, { data: o }, { data: a }] = await Promise.all([
      sb.rpc("campaign_catalog"), sb.rpc("sponsor_offers", { p_club: club.id }),
      sb.from("club_actions").select("created_at").eq("club_id", club.id).eq("kind", "campanha").order("created_at", { ascending: false }).limit(1),
    ]);
    setCamps((c as Camp[]) ?? []); setOffers((o as Offer[]) ?? []);
    const last = (a as { created_at: string }[] | null)?.[0]?.created_at;
    setCooldown(!!last && Date.now() - new Date(last).getTime() < 20 * 3600 * 1000);
  }, [club, live]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const pres = useMemo(() => {
    const r = data?.roles.find((x) => x.role === "presidente");
    return r?.player_id ? data?.players.find((p) => p.id === r.player_id) ?? null : null;
  }, [data]);
  const draw = useMemo(() => drawImprensa({ lvl, colors: clubColors(club), sponsor: sponsor?.name ?? null, tag: club?.tag ?? "", crest: clubCrestSrc(club),
    speaker: pres ? { app: pres.appearance, outfit: pres.wardrobe?.social ?? "terno_cinza" } : null }), [lvl, club, sponsor?.name, pres]);

  if (!me) return null;
  if (!club) return <Empty>Entre em um clube para ver a sala de imprensa.</Empty>;

  async function run(id: string) {
    const { data: r, error } = await supabase().rpc("run_campaign", { p_kind: id });
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: (r as { text: string }).text }); await refresh(); load();
  }
  async function sign(name: string) {
    const { error } = await supabase().rpc("set_sponsor", { p_name: name });
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: `Contrato assinado com ${name}! A marca já está na camisa.` }); await refresh(); load();
  }

  return (
    <div className="space-y-4">
      <CtHeader title="Sala de imprensa" sub={`Nível ${lvl} de 5 • campanhas, patrocínio e a TV`}
        right={!canEdit ? <span className="chip bg-panel2 text-muted"><Lock size={12} /> só presidente/diretor</span> : null} />
      <Scene draw={draw} alt={`Sala de imprensa nível ${lvl}`} />
      <Link href="/jogo/noticias" className="panel flex items-center gap-3 p-4 hover:border-line2">
        <span className="grid h-11 w-11 place-items-center rounded-md border-2 border-ink bg-gold text-ink"><Tv size={20} /></span>
        <div><p className="font-pixel text-lg">Ligar a TV</p><p className="text-sm text-muted">CazéTV, Donos da Bola, ge e ESPN falando do mundo.</p></div>
      </Link>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-pixel mb-1 flex items-center gap-2 text-xl"><Megaphone size={18} /> Campanhas</h2>
          <p className="mb-3 text-xs text-muted">Uma por dia. Sala de imprensa melhor libera campanhas maiores.{cooldown ? " A de hoje já foi feita." : ""}</p>
          <ul className="space-y-2">
            {camps.map((c) => {
              const locked = lvl < c.level;
              return (
                <li key={c.id} className={`flex items-center gap-3 rounded-md border-2 border-line bg-bg2 p-3 ${locked ? "opacity-60" : ""}`}>
                  <div className="min-w-0 flex-1"><p className="font-semibold">{c.name}</p><p className="text-xs text-muted">{c.desc}</p></div>
                  <button disabled={!canEdit || locked || !!cooldown || club.budget < c.cost} onClick={() => run(c.id)} className="btn btn-gold !min-h-8 shrink-0 !px-2 !text-xs">
                    {locked ? `Nível ${c.level}` : c.cost ? brl(c.cost) : "Grátis"}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="panel p-5">
          <h2 className="font-pixel mb-1 flex items-center gap-2 text-xl"><Handshake size={18} /> Patrocínio master</h2>
          <p className="mb-3 text-sm">Atual: {sponsor?.name ? <b>{sponsor.name} • {brl(sponsor.per_round ?? 0)} por rodada</b> : <span className="text-muted">nenhum (camisa limpa)</span>}</p>
          <p className="mb-2 text-xs text-muted">Trocar custa a multa de 2 rodadas do contrato atual e só depois de 3 dias.</p>
          <ul className="space-y-2">
            {offers.map((o) => (
              <li key={o.name} className="flex items-center gap-3 rounded-md border-2 border-line bg-bg2 p-3">
                <span className="h-8 w-8 shrink-0 rounded border-2 border-ink" style={{ background: o.color }} />
                <div className="min-w-0 flex-1"><p className="font-semibold">{o.name}</p><p className="text-xs text-muted">{brl(o.per_round)} por rodada</p></div>
                <button disabled={!canEdit || sponsor?.name === o.name} onClick={() => sign(o.name)} className="btn btn-green !min-h-8 !px-2 !text-xs">{sponsor?.name === o.name ? "Atual" : "Assinar"}</button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}
