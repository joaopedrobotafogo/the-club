"use client";
import { useEffect, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { CrestSvg } from "@/components/club/Crest";
import { defaultCrest } from "@/lib/game/crest";
import { checkCrestFile, uploadCrest } from "@/lib/club/crest-upload";
import { useCrestPreview } from "@/components/club/useCrestPreview";
import { useRouter } from "next/navigation";
import { ClubForm, emptyClub, type ClubFormData } from "@/components/club/ClubForm";
import { PageTitle, Toast } from "@/components/ui/bits";
import { useGame } from "@/components/layout/GameProvider";
import { errMsg, supabase } from "@/lib/supabase/client";

type Slot = { code: string; name: string; total: number; user_clubs: number; free: number };
const INFO: Record<string, { budget: string; npc: string; fans: string; tip: string; color: string }> = {
  A: { budget: "R$ 40 mi", npc: "NPCs 70–82", fans: "25 mil", tip: "Elenco forte: seu jogador começa brigando por vaga.", color: "#ffd166" },
  B: { budget: "R$ 12 mi", npc: "NPCs 58–72", fans: "9 mil", tip: "Equilíbrio entre desafio e minutos em campo.", color: "#c3c9d9" },
  C: { budget: "R$ 4 mi", npc: "NPCs 50–64", fans: "3,5 mil", tip: "Boa chance de ser titular logo de cara.", color: "#e09f5a" },
  D: { budget: "R$ 1,2 mi", npc: "NPCs 42–56", fans: "1,2 mil", tip: "Começo humilde, clube pobre — a escalada é sua.", color: "#8fd694" },
};

export default function Fundar() {
  const router = useRouter();
  const { refresh, season, me } = useGame();
  const [v, setV] = useState<ClubFormData>(emptyClub);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [div, setDiv] = useState("D");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const [crest, setCrest] = useState<File | null>(null);
  const [cutBg, setCutBg] = useState(false);
  const crestUrl = useCrestPreview(crest, cutBg);
  const [drag, setDrag] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  function pickCrest(f: File | undefined) {
    if (!f) return;
    const bad = checkCrestFile(f);
    if (bad) return setToast({ t: "erro", m: bad });
    setCrest(f); setCutBg(f.type !== "image/png");
  }

  useEffect(() => { supabase().rpc("division_slots").then(({ data }: { data: Slot[] | null }) => setSlots(data ?? [])); }, []);

  async function submit() {
    if (v.name.trim().length < 3) return setToast({ t: "erro", m: "Dê um nome ao clube (mín. 3 letras)." });
    if (v.tag.trim().length < 2) return setToast({ t: "erro", m: "A sigla precisa de 2 a 4 letras." });
    setBusy(true);
    const { data: clubId, error } = await supabase().rpc("create_club", {
      p_name: v.name, p_short: v.short_name || v.name.slice(0, 18), p_tag: v.tag, p_city: v.city || null, p_state: v.state || null,
      p_country: v.country || "Brasil", p_founded: v.founded_year, p_stadium: v.stadium || null, p_nickname: v.nickname || null,
      p_colors: { ...v.colors, pattern: "liso" }, p_history: v.history || null, p_philosophy: v.philosophy || null, p_division: div,
    });
    if (error) { setBusy(false); return setToast({ t: "erro", m: errMsg(error) }); }
    // fundador treinador: já assume o banco do próprio clube
    if (me?.career === "treinador") await supabase().rpc("coach_take_my_club");
    if (crest) {
      try { await uploadCrest(clubId as string, crest, cutBg); }
      catch (e) {
        // o clube já foi fundado; o escudo pode ser enviado de novo na tela de escudo
        await refresh(); setBusy(false);
        setToast({ t: "erro", m: `Clube fundado, mas o escudo não subiu: ${errMsg(e)}` });
        return router.replace("/jogo/clube/escudo?novo=1");
      }
    }
    await refresh();
    router.replace(crest ? "/jogo/clube?fundado=1" : "/jogo/clube/escudo?novo=1");
  }

  return (
    <div className="space-y-5">
      <PageTitle title="Fundar clube" sub="Você será o presidente. O elenco começa completo com NPCs e um treinador IA." />

      <section className="panel p-5">
        <h2 className="font-pixel text-xl">1. Em qual série o clube entra?</h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          Cada série tem 15 clubes; 3 sobem e 3 caem por temporada. Seu clube ocupa a vaga do clube profissional mais fraco da série escolhida
          {season?.status === "andamento" ? " (com a temporada em andamento, entra na próxima)." : "."}
        </p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {["A", "B", "C", "D"].map((code) => {
            const s = slots.find((x) => x.code === code); const i = INFO[code]; const full = s ? s.free <= 0 : false;
            return (
              <button key={code} type="button" disabled={full} onClick={() => setDiv(code)}
                className={`relative rounded-md border-2 p-4 text-left transition ${div === code ? "border-chalk bg-panel2 shadow-[0_4px_0_#000] -translate-y-0.5" : "border-line bg-bg2"} ${full ? "opacity-40" : ""}`}>
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-4xl" style={{ color: i.color }}>{code}</span>
                  <span className="text-right text-xs text-muted">{s ? `${s.user_clubs} de amigos` : ""}<br />{s ? `${s.free} vagas` : "…"}</span>
                </div>
                <p className="font-pixel mt-1">Série {code}</p>
                <ul className="mt-2 space-y-0.5 text-xs text-chalk/85">
                  <li>Caixa inicial {i.budget}</li><li>{i.npc}</li><li>Torcida {i.fans}</li>
                </ul>
                <p className="mt-2 text-[11px] text-muted">{i.tip}</p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel p-5">
        <h2 className="font-pixel mb-4 text-xl">2. Identidade do clube</h2>
        <ClubForm v={v} set={setV} />
      </section>

      <section className="panel p-5">
        <h2 className="font-pixel text-xl">3. Escudo</h2>
        <p className="mb-4 mt-1 text-sm text-muted">Suba uma foto do escudo (PNG, JPG ou WebP). Ele aparece em todo o jogo: listas, tabela, partidas, vestiário, CT e taças. Sem arquivo? Dá para criar um no editor depois de fundar.</p>
        <div className="grid items-center gap-5 sm:grid-cols-[1fr_auto]">
          <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pickCrest(e.dataTransfer.files?.[0]); }}
            onClick={() => fileInput.current?.click()} role="button" tabIndex={0}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") fileInput.current?.click(); }}
            className={`grid min-h-36 cursor-pointer place-items-center rounded-md border-2 border-dashed p-5 text-center transition ${drag ? "border-grass bg-grass/10" : "border-line bg-bg2 hover:border-muted"}`}>
            <div>
              <Upload className="mx-auto mb-2 text-grass" />
              <p className="font-pixel">{crest ? crest.name : "Toque para escolher a foto do escudo"}</p>
              <p className="text-xs text-muted">ou arraste o arquivo aqui • até 10 MB</p>
            </div>
            <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={(e) => pickCrest(e.target.files?.[0])} />
          </div>
          <div className="flex items-center justify-center gap-4">
            <div className="grid h-32 w-32 place-items-center rounded-md border-2 border-line bg-[repeating-conic-gradient(#1b2440_0_25%,#141b33_0_50%)] bg-[length:16px_16px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {crestUrl ? <img src={crestUrl} alt="Prévia do escudo" className="h-28 w-28 object-contain" /> : <CrestSvg design={defaultCrest(v.colors, v.tag || "TC")} size={104} />}
            </div>
            {crest && <button type="button" className="btn btn-ghost !px-2.5" onClick={() => setCrest(null)} aria-label="Tirar escudo"><X size={16} /></button>}
          </div>
        </div>
        {crest && (
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={cutBg} onChange={(e) => setCutBg(e.target.checked)} className="size-4 accent-[var(--grass)]" />
            Tirar o fundo da foto (deixa só o escudo)
          </label>
        )}
      </section>

      <div className="flex justify-end">
        <button className="btn btn-gold text-lg" disabled={busy} onClick={submit}>{busy ? "Fundando…" : `Fundar na Série ${div}`}</button>
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}
