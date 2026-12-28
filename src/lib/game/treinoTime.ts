"use client";
// Quem aparece nos treinos de bola: você, os colegas do elenco e os uniformes do clube.
// O jogo (public/pixel-fut) abre num quadro dentro desta página, ou dentro da cidade, e lê window.theclubTreino da página de fora.
import { useEffect } from "react";
import { supabase } from "@/lib/supabase/client";
import { futKit, futLook, futName, type FutKit, type FutLook } from "./acao";
import { kitsClash } from "./uniformes";
import type { KitDesign } from "./pixel";
import type { Club, Kit, Player } from "./types";

type Gente = { name: string; num: number | null; pos: string; look: FutLook };
export type TreinoTime = { eu: Gente; time: Gente[]; kit: FutKit | null; rival: FutKit | null; gk: FutKit | null };

const gente = (p: Player): Gente => ({ name: futName(p.nickname), num: p.shirt_number ?? null, pos: p.position, look: futLook(p) });
const COLETES = ["#ff8a2a", "#d8f03a", "#2f7fe0"];

export function montaTreino(me: Player, squad: Player[], kits: Kit[], club: Pick<Club, "colors"> | null): TreinoTime {
  const de = (kind: Kit["kind"]) => kits.find((k) => k.kind === kind)?.design ?? null;
  const cores = { colors: club?.colors } as Parameters<typeof futKit>[1];
  const linha = de("titular"), kit = club ? futKit(linha, cores) : null;
  let rival: FutKit | null = null;
  if (kit) {
    // do outro lado também é gente do elenco: joga com outro uniforme do clube ou, se as cores confundem, de colete
    const outro = [de("reserva"), de("terceiro")].find((k): k is KitDesign => !!k?.primary && !kitsClash(k, kit as KitDesign));
    const colete = COLETES.find((c) => !kitsClash({ primary: c, secondary: c } as KitDesign, kit as KitDesign)) ?? COLETES[0];
    rival = outro ? futKit(outro, cores) : { ...kit, primary: colete, secondary: colete, accent: colete, pattern: "liso", number: "#15151c", sleeveColor: colete, trim: colete };
  }
  const gol = de("goleiro");
  return { eu: gente(me), kit, rival, gk: gol?.primary ? futKit(gol, cores) : null,
    time: squad.filter((p) => p.id !== me.id && p.career !== "treinador").sort((a, b) => Number(!!b.user_id) - Number(!!a.user_id) || b.overall - a.overall).map(gente) };
}

/** deixa o elenco pronto para o treino enquanto a página estiver aberta */
export function useTreinoTime(me: Player | null | undefined, club: Club | null | undefined, kits: Kit[]) {
  useEffect(() => {
    if (!me) return;
    const w = window as Window & { theclubTreino?: TreinoTime };
    let vivo = true;
    const guarda = (squad: Player[]) => { if (vivo) w.theclubTreino = montaTreino(me, squad, kits, club ?? null); };
    guarda([]);
    if (club) void supabase().from("players").select("*").eq("club_id", club.id).then(({ data }) => guarda((data as Player[]) ?? []));
    return () => { vivo = false; delete w.theclubTreino; };
  }, [me, club, kits]);
}
