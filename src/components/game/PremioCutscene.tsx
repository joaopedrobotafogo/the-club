"use client";
// Noite de gala: os 3 indicados a melhor jogador do campeonato e a letra de ouro da série. Aparece uma vez por campeonato,
// no dia da cerimônia (awards.gala): 2 dias depois do último jogo da temporada.
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FastForward, RotateCcw, Trophy } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { supabase } from "@/lib/supabase/client";
import { drawGala, GALA, type Indicado, type Letra } from "@/lib/pixel/premio";
import type { Appearance } from "@/lib/game/pixel";

export type Premio = { comp: string; letra: Letra; ano: number; indicados: Indicado[] };

export function PremioCutscene({ premio, onClose }: { premio: Premio; onClose: () => void }) {
  const [run, setRun] = useState({ n: 0, pulo: 0 });
  const [fim, setFim] = useState(false);
  const draw = useMemo(() => { const d = drawGala(premio); return (c: Parameters<typeof d>[0], t: number, f: number) => d(c, t + run.pulo, f); }, [premio, run.pulo]);
  const venc = premio.indicados.find((i) => i.vencedor);
  useEffect(() => {
    const id = setTimeout(() => setFim(true), Math.max(0, GALA.fim - run.pulo) * 1000);
    return () => clearTimeout(id);
  }, [run]);
  const ir = (pulo: number) => { setFim(false); setRun((r) => ({ n: r.n + 1, pulo })); };
  return (
    <div className="fixed inset-0 z-[59] grid place-items-center overflow-y-auto bg-black/85 p-3 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Melhor jogador da Série ${premio.letra} ${premio.ano}`}>
      <div className="premio-cena relative w-full">
        <div className="aspect-[16/9] overflow-hidden rounded-2xl border-2 border-gold/60 shadow-[0_0_80px_-10px_#e3b458aa]">
          <PixelCanvas key={run.n} w={320} h={180} draw={draw} fps={24} label="Noite de gala com os indicados a melhor jogador" />
        </div>
        <div className="premio-texto mt-3 min-h-[64px] text-center" aria-live="polite">
          {fim && venc && <>
            <p className="title-caps text-[clamp(20px,4vw,40px)] leading-none text-gold">{venc.nome}</p>
            <p className="mt-1.5 text-sm font-bold text-white">Melhor jogador da Série {premio.letra} {premio.ano} • {venc.clube}</p>
          </>}
        </div>
        <div className="premio-botoes mt-2 flex justify-center gap-2 whitespace-nowrap">
          {fim ? <>
            <button onClick={() => ir(0)} className="btn btn-ghost"><RotateCcw size={16} /> Ver de novo</button>
            <button onClick={onClose} className="btn btn-gold"><Trophy size={16} /> Continuar</button>
          </> : <button onClick={() => ir(GALA.revela - 1.6)} className="btn btn-ghost"><FastForward size={16} /> Ir pro resultado</button>}
        </div>
      </div>
    </div>
  );
}

type Linha = {
  competition_id: string; player_id: string | null; club_id: string | null; place: number;
  dados: { letra: string; ano: number; nome: string; jogos: number; gols: number; assistencias: number; nota: number; craque: number };
  players: { appearance: Appearance | null; wardrobe: Record<string, string> | null } | null;
  clubs: { short_name: string; colors: { primary: string } | null } | null;
};
const RECENTE = 45;   // dias do jogo: quem ficou fora no dia da cerimônia ainda vê, mas não as de temporadas passadas

async function buscarPremio(worldId: string, meId: string, clubId: string | null, hoje: string, vistos: string[]): Promise<Premio | null> {
  const sb = supabase();
  const desde = new Date(Date.parse(hoje + "T12:00:00Z") - RECENTE * 864e5).toISOString().slice(0, 10);
  const { data } = await sb.from("awards").select("competition_id,player_id,club_id,place,dados,players(appearance,wardrobe),clubs(short_name,colors)")
    .eq("world_id", worldId).eq("kind", "melhor_liga").lte("gala", hoje).gte("gala", desde).order("gala", { ascending: false }).order("place").limit(24);
  const linhas = ((data ?? []) as unknown as Linha[]).filter((l) => !vistos.includes(l.competition_id));
  if (!linhas.length) return null;
  // a do campeonato em que fui indicado ou que o meu clube disputou
  let comp = linhas.find((l) => l.player_id === meId)?.competition_id;
  if (!comp && clubId) {
    const { data: e } = await sb.from("competition_entries").select("competition_id").eq("club_id", clubId).in("competition_id", [...new Set(linhas.map((l) => l.competition_id))]).limit(1);
    comp = e?.[0]?.competition_id;
  }
  const meus = linhas.filter((l) => l.competition_id === comp);
  if (!comp || !meus.some((l) => l.place === 1)) return null;
  return {
    comp, letra: meus[0].dados.letra as Letra, ano: meus[0].dados.ano,
    indicados: meus.map((l) => ({
      id: l.player_id ?? `${l.place}`, nome: l.dados.nome, clube: l.clubs?.short_name ?? "Sem clube", cor: l.clubs?.colors?.primary ?? "#e8b83a",
      pessoa: { app: l.players?.appearance ?? null, outfit: l.players?.wardrobe?.social ?? null },
      jogos: l.dados.jogos, gols: l.dados.gols, assistencias: l.dados.assistencias, nota: Number(l.dados.nota), craque: l.dados.craque, vencedor: l.place === 1,
    })),
  };
}

/** no dia da cerimônia, espera a cena de campeão (se tiver) e mostra a premiação do meu campeonato */
export function PremioWatcher({ espera }: { espera: boolean }) {
  const { me, club, world, season } = useGame();
  const live = useLive("mundo");
  const [premio, setPremio] = useState<Premio | null>(null);
  const meId = me?.id, clubId = club?.id ?? null, worldId = world?.id, seasonId = season?.id, hoje = world?.game_date;
  const key = meId ? `premios_vistos_${meId}` : null;
  const lidos = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) ?? "[]"); } catch { return []; } };
  useEffect(() => {
    if (!key || !meId || !worldId || !hoje) return;
    let vivo = true;
    void buscarPremio(worldId, meId, clubId, hoje, lidos(key)).then((p) => { if (vivo && p) setPremio((a) => (a?.comp === p.comp ? a : p)); });
    return () => { vivo = false; };
  }, [key, meId, clubId, worldId, seasonId, hoje, live]);
  if (!premio || espera || !key) return null;
  // com a cidade em tela cheia, só aparece o que está dentro dela
  const cheio = document.fullscreenElement;
  return createPortal(<PremioCutscene key={premio.comp} premio={premio} onClose={() => { localStorage.setItem(key, JSON.stringify([...lidos(key), premio.comp].slice(-20))); setPremio(null); }} />, cheio && cheio !== document.documentElement ? cheio : document.body);
}
