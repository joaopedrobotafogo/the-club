"use client";
import { Relacoes } from "@/components/jogador/Relacoes";
import { Patrocinios } from "@/components/jogador/Patrocinios";
import { useEffect, useMemo, useState } from "react";
import { Plus, Minus } from "lucide-react";
import { useGame, homeKit, useLive } from "@/components/layout/GameProvider";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Bar, Ovr, PageTitle, Toast } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import {
  ATTR_GROUPS, calcOverall, positionLabel, personalityLabel, SPECIALIZATIONS, xpToNext, ptsForLevel, brl, marketLabel, type AttrKey,
} from "@/lib/game/attributes";
import { ACCESSORIES, BEARDS, BOOT_COLORS, HAIR_COLORS, HAIR_STYLES, SKINS, type Appearance } from "@/lib/game/pixel";

type Career = { id: string; club_name: string; role: string; started_at: string; ended_at: string | null; note: string | null };
type XpRow = { id: number; amount: number; reason: string; created_at: string };
type StatRow = { season_id: string; jogos: number; gols: number; assistencias: number };

export default function MeuJogador() {
  const { me, kits, refresh, season } = useGame();
  const live = useLive("jogadores", "treino", "jogos");
  const [stats, setStats] = useState<StatRow[]>([]);
  const [add, setAdd] = useState<Partial<Record<AttrKey, number>>>({});
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const [career, setCareer] = useState<Career[]>([]);
  const [xp, setXp] = useState<XpRow[]>([]);
  const [editLook, setEditLook] = useState(false);
  const [look, setLook] = useState<Appearance>({});
  const [number, setNumber] = useState<number>(10);

  useEffect(() => {
    if (!me) return;
    setLook(me.appearance); setNumber(me.shirt_number ?? 10);
    const sb = supabase();
    sb.from("career_entries").select("*").eq("player_id", me.id).order("started_at", { ascending: false }).then(({ data }) => setCareer(data ?? []));
    sb.from("xp_log").select("*").eq("player_id", me.id).order("created_at", { ascending: false }).limit(8).then(({ data }) => setXp(data ?? []));
    sb.from("player_season_stats").select("season_id,jogos,gols,assistencias").eq("player_id", me.id).then(({ data }) => setStats((data as StatRow[]) ?? []));
  }, [me, live]);

  const used = Object.values(add).reduce((a, b) => a + (b ?? 0), 0);
  const preview = useMemo(() => {
    if (!me) return null;
    const a = { ...me.attrs };
    for (const [k, v] of Object.entries(add)) a[k as AttrKey] = Math.min(99, a[k as AttrKey] + (v ?? 0));
    return a;
  }, [me, add]);
  if (!me || !preview) return null;
  const left = me.attr_points - used;
  const newOvr = calcOverall(me.position, preview);
  const kit = homeKit(kits);

  async function savePoints() {
    setBusy(true);
    const { error } = await supabase().rpc("spend_attr_points", { p_points: add });
    setBusy(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setAdd({}); await refresh(); setToast({ t: "ok", m: "Atributos melhorados!" });
  }
  async function saveLook() {
    setBusy(true);
    const { error } = await supabase().rpc("update_player_look", { p_appearance: look, p_number: number, p_nickname: null });
    setBusy(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setEditLook(false); await refresh(); setToast({ t: "ok", m: "Visual salvo." });
  }

  const spec = SPECIALIZATIONS.find((s) => s.id === me.specialization);
  const sum = (rows: StatRow[]) => rows.reduce((t, r) => ({ jogos: t.jogos + r.jogos, gols: t.gols + r.gols, assist: t.assist + r.assistencias }), { jogos: 0, gols: 0, assist: 0 });
  const numbers = [
    { label: `Temporada ${season?.year ?? "atual"}`, ...sum(stats.filter((r) => r.season_id === season?.id)) },
    { label: "Carreira", ...sum(stats) },
  ];

  return (
    <div>
      <PageTitle title="Meu jogador" sub="Sua ficha de carreira" />
      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <aside className="space-y-5">
          <div className="panel relative overflow-hidden p-5">
            <div className="pitch absolute inset-x-0 bottom-0 h-16 opacity-70" />
            <div className="relative flex justify-between">
              <Ovr value={newOvr} size="lg" />
              <div className="text-right">
                <p className="font-jersey text-5xl leading-none text-gold">{me.shirt_number ?? "—"}</p>
                <p className="text-xs text-muted">{me.position}</p>
              </div>
            </div>
            <div className="relative -mt-3 flex justify-center">
              <PixelPlayer estilo="novo" appearance={editLook ? look : me.appearance} kit={kit} size={110} idle goalkeeper={me.position === "GOL"} />
            </div>
            <div className="relative text-center">
              <p className="font-pixel text-2xl">{me.nickname}</p>
              <p className="text-sm text-chalk/80">{me.first_name} {me.last_name}</p>
            </div>
          </div>

          <div className="panel space-y-2 p-5 text-sm">
            <Row k="Posição" v={positionLabel(me.position)} />
            <Row k="Estilo" v={spec?.label ?? "—"} />
            <Row k="Personalidade" v={personalityLabel(me.personality)} />
            <Row k="Idade" v={`${me.age} anos`} />
            <Row k="Nacionalidade" v={me.nationality} />
            <Row k="Pé" v={me.foot === "D" ? "Direito" : me.foot === "E" ? "Esquerdo" : "Os dois"} />
            <Row k="Altura / peso" v={`${(me.height_cm / 100).toFixed(2).replace(".", ",")} m • ${me.weight_kg} kg`} />
            <Row k="Valor de mercado" v={marketLabel(me.market_value)} />
            <Row k="Carteira" v={brl(me.money ?? 0)} />
            <button onClick={() => setEditLook(!editLook)} className="btn btn-ghost mt-2 w-full text-sm">{editLook ? "Cancelar" : "Mudar visual / camisa"}</button>
          </div>

          <div className="panel space-y-3 p-5">
            <h2 className="font-pixel text-lg">Reputação</h2>
            <Bar label="Popularidade (torcida)" value={me.popularity} color="var(--orange)" />
            <Bar label="Respeito (companheiros)" value={me.respect} color="var(--blue)" />
            <Bar label="Prestígio (mercado)" value={me.prestige} color="var(--gold)" />
            <Bar label="Moral" value={me.morale} color="var(--grass)" />
          </div>
        </aside>

        <section className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            {numbers.map((n) => (
              <div key={n.label} className="panel p-5">
                <h2 className="font-pixel mb-3 text-lg">{n.label}</h2>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {([["Gols", n.gols], ["Assistências", n.assist], ["Jogos", n.jogos]] as const).map(([k, v]) => (
                    <div key={k} className="bg-bg2 px-1 py-2">
                      <p className="font-jersey text-4xl leading-none text-gold">{v}</p>
                      <p className="mt-1 text-[11px] text-muted">{k}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <Relacoes />

          {me.career !== "treinador" && <Patrocinios onChange={() => void refresh()} />}

          {editLook && (
            <div className="panel space-y-4 p-5 float-in">
              <h2 className="font-pixel text-xl">Visual</h2>
              <div className="flex flex-wrap gap-2">{SKINS.map((c, i) => <Sw key={c} c={c} on={look.skin === i} f={() => setLook({ ...look, skin: i })} />)}</div>
              <div className="flex flex-wrap gap-2">{HAIR_STYLES.map((h) => <Pill key={h.id} on={look.hair === h.id} f={() => setLook({ ...look, hair: h.id })}>{h.label}</Pill>)}</div>
              <div className="flex flex-wrap gap-2">{HAIR_COLORS.map((c, i) => <Sw key={c} c={c} on={look.hairColor === i} f={() => setLook({ ...look, hairColor: i })} />)}</div>
              <div className="flex flex-wrap gap-2">{BEARDS.map((h) => <Pill key={h.id} on={look.beard === h.id} f={() => setLook({ ...look, beard: h.id })}>{h.label}</Pill>)}</div>
              <div className="flex flex-wrap gap-2">{ACCESSORIES.map((h) => <Pill key={h.id} on={look.accessory === h.id} f={() => setLook({ ...look, accessory: h.id })}>{h.label}</Pill>)}</div>
              <div className="flex flex-wrap gap-2">{BOOT_COLORS.map((c) => <Sw key={c} c={c} on={look.boots === c} f={() => setLook({ ...look, boots: c })} />)}</div>
              <label className="block max-w-40 space-y-1"><span className="label">Camisa</span>
                <input className="input" type="number" min={1} max={99} value={number} onChange={(e) => setNumber(+e.target.value)} /></label>
              <button className="btn btn-green" disabled={busy} onClick={saveLook}>Salvar visual</button>
            </div>
          )}

          <div className="panel p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-pixel text-xl">Atributos</h2>
                <p className="text-xs text-muted">Ganhe {ptsForLevel(me.level + 1)} pontos no próximo nível. Nível {me.level} • {me.xp}/{xpToNext(me.level)} XP</p>
                {(me.craque_points ?? 0) > 0 && <p className="mt-1 text-xs text-gold">⭐ {me.craque_points} dos seus pontos vieram do posto de craque (+5 de overall). Gaste nos atributos principais da posição. Se deixar de ser o craque, perde esses pontos e o que subiu com eles.</p>}
                {(me.craque_points ?? 0) === 0 && Object.keys(me.craque_attrs ?? {}).length > 0 && <p className="mt-1 text-xs text-gold">⭐ Parte dos seus atributos subiu com os pontos de craque. Se deixar de ser o craque, você perde essa parte.</p>}
              </div>
              {me.attr_points > 0 && (
                <div className="flex items-center gap-3">
                  <span className="chip bg-gold text-ink">{left} pontos livres</span>
                  {used > 0 && <button className="btn btn-green text-sm" disabled={busy} onClick={savePoints}>Confirmar (+{newOvr - me.overall} OVR)</button>}
                </div>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {ATTR_GROUPS.filter((g) => g.id !== "goleiro" || me.position === "GOL").map((g) => (
                <div key={g.id} className="rounded-md border-2 border-line bg-bg2 p-3">
                  <p className="font-pixel mb-1" style={{ color: g.color }}>{g.label}</p>
                  {g.keys.map(({ key, label }) => {
                    const v = preview[key]; const a = add[key] ?? 0;
                    return (
                      <div key={key} className="flex items-center gap-2 py-1">
                        <span className="w-28 text-sm">{label}</span>
                        <div className="attr-bar flex-1"><span style={{ width: `${v}%`, backgroundColor: g.color }} /></div>
                        {me.attr_points > 0 && (
                          <button onClick={() => setAdd({ ...add, [key]: Math.max(0, a - 1) })} disabled={!a} className="grid h-6 w-6 place-items-center rounded border-2 border-ink bg-panel2 disabled:opacity-30"><Minus size={12} /></button>
                        )}
                        <span className={`w-7 text-center font-jersey text-xl ${a ? "text-gold" : ""}`}>{v}</span>
                        {me.attr_points > 0 && (
                          <button onClick={() => left > 0 && v < 99 && setAdd({ ...add, [key]: a + 1 })} disabled={left <= 0} className="grid h-6 w-6 place-items-center rounded border-2 border-ink bg-grass text-ink disabled:opacity-30"><Plus size={12} /></button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="panel p-5">
              <h2 className="font-pixel mb-3 text-xl">Carreira</h2>
              <ol className="space-y-2">
                {career.map((c) => (
                  <li key={c.id} className="rounded-md bg-bg2 px-3 py-2 text-sm">
                    <p className="font-semibold">{c.club_name} <span className="text-xs text-muted">({c.role})</span></p>
                    <p className="text-xs text-muted">{new Date(c.started_at).toLocaleDateString("pt-BR")} — {c.ended_at ? new Date(c.ended_at).toLocaleDateString("pt-BR") : "atual"}{c.note ? ` • ${c.note}` : ""}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="panel p-5">
              <h2 className="font-pixel mb-3 text-xl">Últimos ganhos de XP</h2>
              {xp.length === 0 ? <p className="text-sm text-muted">Treine para ganhar seus primeiros pontos.</p> : (
                <ul className="space-y-1.5 text-sm">
                  {xp.map((x) => (
                    <li key={x.id} className="flex justify-between rounded bg-bg2 px-3 py-1.5">
                      <span>{x.reason.replace("treino_", "Treino de ").replace("_", " ")}</span><span className="font-semibold text-gold">+{x.amount}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-3 border-b border-line/60 pb-1.5 last:border-0"><span className="text-muted">{k}</span><span className="text-right font-medium">{v}</span></div>;
}
function Sw({ c, on, f }: { c: string; on: boolean; f: () => void }) {
  return <button onClick={f} className={`h-8 w-8 rounded-md border-2 ${on ? "border-chalk ring-2 ring-grass" : "border-ink"}`} style={{ background: c }} aria-label={c} />;
}
function Pill({ on, f, children }: { on: boolean; f: () => void; children: React.ReactNode }) {
  return <button onClick={f} className={`rounded-md border-2 px-2.5 py-1 text-xs ${on ? "border-grass bg-grass/15" : "border-line bg-bg2 text-muted"}`}>{children}</button>;
}
