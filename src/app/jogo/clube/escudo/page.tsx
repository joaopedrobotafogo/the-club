"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Upload, Wand2, Check } from "lucide-react";
import { useGame, homeKit } from "@/components/layout/GameProvider";
import { Crest, CrestSvg } from "@/components/club/Crest";
import { KitShirt } from "@/components/club/KitShirt";
import { PageTitle, Toast } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import { checkCrestFile, uploadCrest } from "@/lib/club/crest-upload";
import { useCrestPreview } from "@/components/club/useCrestPreview";
import { CREST_SHAPES, CREST_SYMBOLS, defaultCrest, type CrestDesign } from "@/lib/game/crest";

const PALETTE = ["#c8102e", "#ff6a00", "#ffd100", "#2fb75c", "#006437", "#0d80bf", "#0033a0", "#0b2a5c", "#5b2c83", "#7a1c34", "#111111", "#f4efe1", "#9aa3b5"];

export default function Escudo() {
  const { club, kits, myRoles, refresh } = useGame();
  const [tab, setTab] = useState<"png" | "editor">("png");
  const [file, setFile] = useState<File | null>(null);
  const [cutBg, setCutBg] = useState(false);
  const preview = useCrestPreview(file, cutBg);
  const [design, setDesign] = useState<CrestDesign | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const [isNew, setIsNew] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { setIsNew(new URLSearchParams(location.search).has("novo")); }, []);
  useEffect(() => { if (club) setDesign(club.crest_design ?? defaultCrest(club.colors, club.tag)); }, [club]);

  if (!club || !design) return null;
  if (!myRoles.some((r) => ["presidente", "diretor"].includes(r))) return <p className="text-muted">Só presidente ou diretor mudam o escudo.</p>;
  const kit = homeKit(kits);

  function pick(f: File | undefined) {
    if (!f) return;
    const bad = checkCrestFile(f);
    if (bad) return setToast({ t: "erro", m: bad });
    setFile(f); setCutBg(f.type !== "image/png");
  }

  async function uploadPng() {
    if (!file || !club) return;
    setBusy(true);
    try {
      await uploadCrest(club.id, file, cutBg);
      await refresh(); setFile(null);
      setToast({ t: "ok", m: "Escudo atualizado em todo o jogo!" });
    } catch (e) { setToast({ t: "erro", m: errMsg(e) }); } finally { setBusy(false); }
  }

  async function saveDesign() {
    if (!club || !design) return;
    setBusy(true);
    const sb = supabase();
    const a = await sb.rpc("update_club", { p_club: club.id, p_data: { crest_design: design } });
    const b = a.error ? a : await sb.rpc("set_club_crest", { p_club: club.id, p_path: null });
    setBusy(false);
    if (b.error) return setToast({ t: "erro", m: errMsg(b.error) });
    await refresh(); setToast({ t: "ok", m: "Escudo do editor em uso!" });
  }

  const up = (p: Partial<CrestDesign>) => setDesign({ ...design, ...p });
  const shownClub = tab === "editor" ? { ...club, crest_path: null, crest_design: design } : club;

  return (
    <div className="space-y-5">
      <PageTitle title="Escudo do clube" sub={isNew ? `${club.name} fundado! Agora dê uma cara ao clube.` : club.name}
        right={<Link href="/jogo/clube/uniformes" className="btn btn-ghost text-sm">Ir para uniformes</Link>} />

      <div className="flex gap-1">
        <button onClick={() => setTab("png")} className={`rounded-md border-2 px-4 py-2 text-sm font-semibold ${tab === "png" ? "border-ink bg-grass text-ink" : "border-line bg-panel text-muted"}`}><Upload size={14} className="mr-1 inline" />Enviar foto</button>
        <button onClick={() => setTab("editor")} className={`rounded-md border-2 px-4 py-2 text-sm font-semibold ${tab === "editor" ? "border-ink bg-grass text-ink" : "border-line bg-panel text-muted"}`}><Wand2 size={14} className="mr-1 inline" />Criar no editor</button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <section className="panel p-5">
          {tab === "png" ? (
            <div>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
                onClick={() => input.current?.click()}
                className="grid cursor-pointer place-items-center rounded-md border-2 border-dashed border-line2 bg-bg2 p-8 text-center hover:border-grass"
              >
                {preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt="Prévia" className="h-40 w-40 object-contain" style={{ backgroundImage: "conic-gradient(#ffffff14 25%, transparent 0 50%, #ffffff14 0 75%, transparent 0)", backgroundSize: "16px 16px" }} />
                ) : (
                  <>
                    <Upload className="mb-2 text-muted" size={36} />
                    <p className="font-pixel">Toque para escolher a foto do escudo</p>
                    <p className="text-xs text-muted">ou arraste aqui • PNG, JPG ou WebP • até 10 MB</p>
                  </>
                )}
              </div>
              <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
              {preview && (
                <div className="mt-4 flex flex-wrap items-end gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {[96, 48, 24].map((s) => <img key={s} src={preview} alt="" width={s} height={s} className="object-contain" style={{ width: s, height: s }} />)}
                  <span className="text-xs text-muted">Vai ser salvo em 512, 128 e 64 px.</span>
                </div>
              )}
              {file && (
                <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={cutBg} onChange={(e) => setCutBg(e.target.checked)} className="size-4 accent-[var(--grass)]" />
                  Tirar o fundo da foto (deixa só o escudo)
                </label>
              )}
              <div className="mt-5 flex flex-wrap gap-2">
                <button className="btn btn-green" disabled={!file || busy} onClick={uploadPng}><Check size={16} /> {busy ? "Enviando…" : club.crest_path ? "Substituir escudo" : "Usar este escudo"}</button>
                {preview && <button className="btn btn-ghost" onClick={() => setFile(null)}>Cancelar</button>}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <Group l="Formato">
                {CREST_SHAPES.map((s) => (
                  <button key={s.id} onClick={() => up({ shape: s.id })} className={`rounded-md border-2 p-1 ${design.shape === s.id ? "border-grass bg-grass/15" : "border-line bg-bg2"}`}>
                    <CrestSvg design={{ ...design, shape: s.id, symbol: "nenhum", initials: "", stars: 0 }} size={34} />
                  </button>
                ))}
              </Group>
              <Group l="Símbolo">
                {Object.entries(CREST_SYMBOLS).map(([id, s]) => (
                  <button key={id} onClick={() => up({ symbol: id })} className={`rounded-md border-2 px-2 py-1 text-xs ${design.symbol === id ? "border-grass bg-grass/15" : "border-line bg-bg2 text-muted"}`}>{s.label}</button>
                ))}
              </Group>
              <Group l="Detalhe do fundo">
                {[["nenhuma", "Liso"], ["vertical", "Listras"], ["horizontal", "Faixas"], ["diagonal", "Diagonal"], ["metade", "Meio a meio"], ["faixa", "Faixa"]].map(([id, l]) => (
                  <button key={id} onClick={() => up({ stripe: id })} className={`rounded-md border-2 px-2 py-1 text-xs ${design.stripe === id ? "border-grass bg-grass/15" : "border-line bg-bg2 text-muted"}`}>{l}</button>
                ))}
              </Group>
              <div className="grid gap-3 sm:grid-cols-2">
                <Colors l="Fundo" v={design.bg} f={(c) => up({ bg: c })} />
                <Colors l="Borda" v={design.border} f={(c) => up({ border: c })} />
                <Colors l="Detalhe" v={design.stripeColor} f={(c) => up({ stripeColor: c })} />
                <Colors l="Símbolo" v={design.symbolColor} f={(c) => up({ symbolColor: c })} />
                <Colors l="Letras" v={design.initialsColor} f={(c) => up({ initialsColor: c })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1"><span className="label">Letras (até 4)</span>
                  <input className="input uppercase" maxLength={4} value={design.initials} onChange={(e) => up({ initials: e.target.value.toUpperCase() })} /></label>
                <label className="space-y-1"><span className="label">Estrelas: {design.stars}</span>
                  <input type="range" min={0} max={5} value={design.stars} onChange={(e) => up({ stars: +e.target.value })} className="w-full accent-[#ffd166]" /></label>
              </div>
              <button className="btn btn-green" disabled={busy} onClick={saveDesign}><Check size={16} /> Usar este escudo</button>
            </div>
          )}
        </section>

        <aside className="panel space-y-4 p-5">
          <p className="label">Como fica no jogo</p>
          <div className="flex items-center justify-around rounded-md bg-bg2 p-4">
            <Crest club={shownClub} size={110} />
            <div className="grid gap-3">
              <Crest club={shownClub} size={40} />
              <Crest club={shownClub} size={22} />
            </div>
          </div>
          <div className="rounded-md bg-chalk p-3"><div className="flex items-center gap-2 text-ink"><Crest club={shownClub} size={28} /><span className="font-pixel">{club.short_name}</span><span className="ml-auto font-jersey text-2xl">2 x 1</span></div></div>
          {kit && <div className="flex justify-center"><KitShirt kit={kit} club={shownClub} size={180} /></div>}
          <p className="text-xs text-muted">O escudo aparece no perfil, tabelas, partidas, competições e é aplicado nos uniformes automaticamente.</p>
        </aside>
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function Group({ l, children }: { l: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><p className="label">{l}</p><div className="flex flex-wrap gap-1.5">{children}</div></div>;
}
function Colors({ l, v, f }: { l: string; v: string; f: (c: string) => void }) {
  return (
    <div className="space-y-1"><p className="label">{l}</p>
      <div className="flex flex-wrap gap-1">
        {PALETTE.map((c) => <button key={c} onClick={() => f(c)} className={`h-6 w-6 rounded border-2 ${v === c ? "border-chalk ring-2 ring-grass" : "border-ink"}`} style={{ background: c }} aria-label={c} />)}
        <input type="color" value={v} onChange={(e) => f(e.target.value)} className="h-6 w-6 cursor-pointer rounded border-2 border-ink bg-transparent" aria-label="Outra cor" />
      </div>
    </div>
  );
}
