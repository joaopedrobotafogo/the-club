"use client";
import { useEffect, useState } from "react";
import { Check, RotateCcw } from "lucide-react";
import { useGame } from "@/components/layout/GameProvider";
import { KitShirt, KIT_PATTERNS } from "@/components/club/KitShirt";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { PageTitle, Toast } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import type { KitDesign } from "@/lib/game/pixel";
import type { Kit } from "@/lib/game/types";

const KINDS: { id: Kit["kind"]; label: string }[] = [
  { id: "titular", label: "Titular" }, { id: "reserva", label: "Reserva" }, { id: "terceiro", label: "Terceiro" }, { id: "goleiro", label: "Goleiro" },
];
const PALETTE = ["#c8102e", "#ff6a00", "#ffd100", "#ffcc33", "#2fb75c", "#006437", "#4fc3f7", "#0d80bf", "#0033a0", "#0b2a5c", "#5b2c83", "#7a1c34", "#111111", "#1b1f2a", "#9aa3b5", "#ffffff", "#f4efe1", "#ff6ad5"];

export default function Uniformes() {
  const { club, kits, me, myRoles, refresh } = useGame();
  const [kind, setKind] = useState<Kit["kind"]>("titular");
  const [draft, setDraft] = useState<Record<string, KitDesign>>({});
  const [side, setSide] = useState<"front" | "back">("front");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);

  useEffect(() => { setDraft(Object.fromEntries(kits.map((k) => [k.kind, k.design]))); }, [kits]);
  if (!club || !me) return null;
  if (!myRoles.some((r) => ["presidente", "diretor"].includes(r))) return <p className="text-muted">Só presidente ou diretor mudam os uniformes.</p>;
  const kit = draft[kind];
  if (!kit) return <p className="text-muted">Carregando…</p>;
  const up = (p: Partial<KitDesign>) => setDraft({ ...draft, [kind]: { ...kit, ...p } });
  const original = kits.find((k) => k.kind === kind)?.design;
  const changed = JSON.stringify(original) !== JSON.stringify(kit);

  async function save() {
    setBusy(true);
    const { error } = await supabase().rpc("save_kit", { p_club: club!.id, p_kind: kind, p_design: kit });
    setBusy(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    await refresh(); setToast({ t: "ok", m: "Uniforme salvo!" });
  }

  return (
    <div className="space-y-5">
      <PageTitle title="Uniformes" sub={`${club.name} • o escudo é aplicado automaticamente`} />
      <div className="flex gap-1 overflow-x-auto">
        {KINDS.map((k) => (
          <button key={k.id} onClick={() => setKind(k.id)} className={`rounded-md border-2 px-4 py-2 text-sm font-semibold ${kind === k.id ? "border-ink bg-grass text-ink shadow-[0_3px_0_#000]" : "border-line bg-panel text-muted"}`}>{k.label}</button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
        <aside className="panel relative overflow-hidden p-5 lg:sticky lg:top-20 lg:self-start">
          <div className="flex justify-center gap-1">
            {(["front", "back"] as const).map((s) => (
              <button key={s} onClick={() => setSide(s)} className={`rounded px-3 py-1 text-xs font-semibold ${side === s ? "bg-chalk text-ink" : "bg-bg2 text-muted"}`}>{s === "front" ? "Frente" : "Costas"}</button>
            ))}
          </div>
          <div className="flex justify-center py-2">
            <KitShirt kit={kit} side={side} club={club} name={me.nickname} number={me.shirt_number ?? 10} size={250} />
          </div>
          <div className="pitch -mx-5 -mb-5 flex justify-center gap-4 pt-3">
            <PixelPlayer estilo="novo" appearance={me.appearance} kit={kit} goalkeeper={kind === "goleiro"} size={62} idle />
            <PixelPlayer estilo="novo" appearance={{ skin: 4, hair: "afro" }} kit={kit} goalkeeper={kind === "goleiro"} size={62} idle />
          </div>
        </aside>

        <section className="panel space-y-5 p-5">
          <G l="Estampa">
            {KIT_PATTERNS.map((p) => (
              <button key={p.id} onClick={() => up({ pattern: p.id })} className={`flex flex-col items-center rounded-md border-2 p-1 text-[11px] ${kit.pattern === p.id ? "border-grass bg-grass/15" : "border-line bg-bg2 text-muted"}`}>
                <KitShirt kit={{ ...kit, pattern: p.id, sponsor: "" }} size={52} />{p.label}
              </button>
            ))}
          </G>
          <div className="grid gap-4 sm:grid-cols-2">
            <C l="Cor principal" v={kit.primary} f={(c) => up({ primary: c })} />
            <C l="Cor secundária" v={kit.secondary} f={(c) => up({ secondary: c })} />
            <C l="Terceira cor" v={kit.accent ?? kit.secondary} f={(c) => up({ accent: c })} />
            <C l="Mangas" v={kit.sleeveColor ?? kit.primary} f={(c) => up({ sleeveColor: c })} />
            <C l="Gola e punhos" v={kit.trim ?? kit.secondary} f={(c) => up({ trim: c })} />
            <C l="Número e nome" v={kit.number ?? kit.secondary} f={(c) => up({ number: c })} />
            <C l="Calção" v={kit.shorts ?? kit.secondary} f={(c) => up({ shorts: c })} />
            <C l="Meião" v={kit.socks ?? kit.primary} f={(c) => up({ socks: c })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <G l="Gola">
              {[["redonda", "Redonda"], ["v", "Em V"], ["polo", "Polo"]].map(([id, l]) => <P key={id} on={(kit.collar ?? "redonda") === id} f={() => up({ collar: id })}>{l}</P>)}
            </G>
            <G l="Mangas">
              {[["curta", "Curta"], ["longa", "Longa"]].map(([id, l]) => <P key={id} on={(kit.sleeves ?? "curta") === id} f={() => up({ sleeves: id })}>{l}</P>)}
            </G>
            <G l="Detalhe lateral">
              {[[true, "Com faixa"], [false, "Sem"]].map(([id, l]) => <P key={String(id)} on={!!kit.side === id} f={() => up({ side: id as boolean })}>{l as string}</P>)}
            </G>
          </div>
          <label className="block max-w-sm space-y-1">
            <span className="label">Patrocinador (texto na frente)</span>
            <input className="input" maxLength={16} value={kit.sponsor ?? ""} onChange={(e) => up({ sponsor: e.target.value })} placeholder="Ex.: Padaria do Zé" />
          </label>
          <div className="flex flex-wrap gap-2 border-t-2 border-line pt-4">
            <button className="btn btn-green" disabled={!changed || busy} onClick={save}><Check size={16} /> {busy ? "Salvando…" : "Salvar uniforme"}</button>
            {changed && original && <button className="btn btn-ghost" onClick={() => setDraft({ ...draft, [kind]: original })}><RotateCcw size={16} /> Desfazer</button>}
          </div>
        </section>
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function G({ l, children }: { l: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><p className="label">{l}</p><div className="flex flex-wrap gap-1.5">{children}</div></div>;
}
function P({ on, f, children }: { on: boolean; f: () => void; children: React.ReactNode }) {
  return <button onClick={f} className={`rounded-md border-2 px-3 py-1.5 text-xs ${on ? "border-grass bg-grass/15" : "border-line bg-bg2 text-muted"}`}>{children}</button>;
}
function C({ l, v, f }: { l: string; v: string; f: (c: string) => void }) {
  return (
    <div className="space-y-1"><p className="label">{l}</p>
      <div className="flex flex-wrap gap-1">
        {PALETTE.map((c) => <button key={c} onClick={() => f(c)} className={`h-6 w-6 rounded border-2 ${v?.toLowerCase() === c ? "border-chalk ring-2 ring-grass" : "border-ink"}`} style={{ background: c }} aria-label={c} />)}
        <input type="color" value={v} onChange={(e) => f(e.target.value)} className="h-6 w-6 cursor-pointer rounded border-2 border-ink bg-transparent" aria-label="Outra cor" />
      </div>
    </div>
  );
}
