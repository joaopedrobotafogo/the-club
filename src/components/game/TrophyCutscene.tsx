"use client";
// Cena de campeão: o capitão levanta a taça e o time comemora. Aparece uma vez para cada troféu novo do clube.
import { useEffect, useMemo, useState } from "react";
import { Trophy, RotateCcw } from "lucide-react";
import { useGame, homeKit } from "@/components/layout/GameProvider";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { supabase, clubCrestSrc } from "@/lib/supabase/client";
import { drawCampeao, type TrophyKind } from "@/lib/pixel/vida";
import { clubColors } from "@/lib/pixel/useClubScene";
import type { Person } from "@/lib/pixel/gfx";
import type { Appearance } from "@/lib/game/pixel";

export function trophyKind(title: string): TrophyKind {
  const t = title.toLowerCase();
  if (t.includes("supercopa")) return "supercopa";
  if (t.includes("liberta")) return "libertadores";
  if (t.includes("sul-americana") || t.includes("sulamericana")) return "sulamericana";
  if (t.includes("copa")) return "copa_brasil";
  if (t.includes("série a") || t.includes("serie a")) return "serie_a";
  if (t.includes("série b") || t.includes("serie b")) return "serie_b";
  if (t.includes("série c") || t.includes("serie c")) return "serie_c";
  return "serie_d";
}
const MATE_LOOKS: Appearance[] = [
  { skin: 3, hair: "afro", hairColor: 0 }, { skin: 1, hair: "curto", hairColor: 2, beard: "rala" },
  { skin: 4, hair: "moicano", hairColor: 0 }, { skin: 0, hair: "topete", hairColor: 3 },
];

export function TrophyCutscene({ title, kind, colors, tag, crest, me, mates, onClose }: {
  title: string; kind: TrophyKind; colors: { p: string; s: string }; tag: string; crest?: string | null; me: Person | null; mates: Person[]; onClose: () => void;
}) {
  const [run, setRun] = useState(0);
  const draw = useMemo(() => drawCampeao({ kind, me, mates, colors, tag, crest }), [kind, me, mates, colors, tag, crest]);
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/85 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Campeão: ${title}`}>
      <div className="w-full max-w-5xl">
        <div className="relative overflow-hidden rounded-2xl border-2 border-gold/60 shadow-[0_0_80px_-10px_#e3b458aa]">
          <div className="aspect-[16/9]"><PixelCanvas key={run} w={320} h={180} draw={draw} fps={24} label="Campeão levantando a taça" /></div>
          <div key={`t${run}`} className="champ-text pointer-events-none absolute inset-x-0 bottom-[2%] flex flex-col items-center text-center">
            <p className="title-caps text-[clamp(24px,4.6vw,52px)] leading-none text-gold drop-shadow-[0_4px_0_#000]">Campeão!</p>
            <p className="mt-1 rounded-full bg-black/60 px-4 py-1 text-[clamp(12px,1.6vw,18px)] font-bold text-white">{title}</p>
          </div>
        </div>
        <div className="mt-3 flex justify-center gap-2">
          <button onClick={() => setRun((r) => r + 1)} className="btn btn-ghost"><RotateCcw size={16} /> Ver de novo</button>
          <button onClick={onClose} className="btn btn-gold"><Trophy size={16} /> Continuar</button>
        </div>
      </div>
    </div>
  );
}

/** fica de olho nos troféus do seu clube e mostra a cena quando chega um novo */
export function TrophyWatcher({ onCena }: { onCena?: (aberta: boolean) => void }) {
  const { me, club, kits } = useGame();
  const [show, setShow] = useState<{ id: string; title: string } | null>(null);
  const key = me ? `trofeus_vistos_${me.id}` : null;

  useEffect(() => {
    if (!club || !key) return;
    let alive = true;
    void supabase().from("trophies").select("id,title").eq("club_id", club.id).order("created_at", { ascending: false }).limit(10).then(({ data }) => {
      if (!alive || !data) return;
      const raw = localStorage.getItem(key);
      if (raw == null) { localStorage.setItem(key, JSON.stringify(data.map((t) => t.id))); return; }   // 1ª vez: não mostra os antigos
      const seen: string[] = JSON.parse(raw);
      const fresh = data.find((t) => !seen.includes(t.id));
      if (fresh) setShow(fresh);
    });
    return () => { alive = false; };
  }, [club, key]);

  useEffect(() => { onCena?.(!!show); }, [show, onCena]);   // a premiação espera esta cena acabar

  const kit = homeKit(kits);
  const mePerson = useMemo<Person | null>(() => (me ? { app: me.appearance, kit } : null), [me, kit]);
  const mates = useMemo<Person[]>(() => MATE_LOOKS.map((app) => ({ app, kit })), [kit]);
  const colors = useMemo(() => clubColors(club), [club]);
  if (!show || !club) return null;
  return (
    <TrophyCutscene title={show.title} kind={trophyKind(show.title)} colors={colors} tag={club.tag} crest={clubCrestSrc(club)} me={mePerson} mates={mates}
      onClose={() => {
        if (key) { const seen: string[] = JSON.parse(localStorage.getItem(key) ?? "[]"); localStorage.setItem(key, JSON.stringify([...seen, show.id])); }
        setShow(null);
      }} />
  );
}
