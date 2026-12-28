// Monta a partida do FUT7 com os dados do The Club: os 7 titulares (formação e posição),
// nomes, números, a aparência montada, os atributos (0–99 → 1–10 do jogo) e os uniformes.
import { slotPenalty } from "@/lib/game/posicoes";
import type { Player, StadiumStyle } from "./types";
import type { KitDesign } from "./pixel";
import { SKINS, HAIR_COLORS, BOOT_COLORS } from "./pixel";
import type { ClubLite } from "./match";

export type FutStats = { vel: number; chute: number; passe: number; defesa: number; forca?: number; controle?: number };
export type FutLook = { skin: string; hair: string; style: string; beard: string; boot: string };
export type FutPlayer = { pid: string; name: string; num: number; role: string; stats: FutStats; look: FutLook; energy: number };
export type FutBench = { pid: string; name: string; num: number; pos: string; stats: FutStats; look: FutLook };
export type FutKit = { primary: string; secondary: string; accent?: string; pattern?: string; shorts?: string; socks?: string; number?: string; sleeves?: string; sleeveColor?: string; trim?: string };
export type FutTeam = { club: string; name: string; abbr: string; form: string; kit: FutKit; gk: FutKit; players: FutPlayer[]; bench: FutBench[]; cap?: string | null;
  style?: "def" | "eq" | "of"; coach?: boolean; crest?: string | null; estadio?: StadiumStyle };
export type FutConfig = {
  role: "host" | "client"; myPid: string | null; minutes: number; halfSec: number; tod: string; tv: string; serie: string; occ: number;
  imp: string; atmo: string; trophy: boolean; festa?: number; fase?: string | null; tvBrand: { name: string; col: string } | null; diff?: string; solo?: boolean;
  teams: [FutTeam, FutTeam]; humans: string[]; resume: { half: number; clock: number; score: [number, number] } | null;
};
/** o que o banco diz do jogo (match_tick.fut): horário, peso, emissora, estilo e quem tem técnico de verdade */
export type MatchFut = {
  tod: "dia" | "tarde" | "noite"; imp: "amistoso" | "liga" | "final"; atmo: "amistoso" | "liga" | "final"; trophy: boolean;
  /** tamanho da festa (0 normal, 1 decisivo, 2 final) e o nome da fase para o placar da TV */
  festa?: number; fase?: string | null;
  tv: "cazetv" | "donos" | "ge" | "espn"; serie: string;
  style: { home: "def" | "eq" | "of"; away: "def" | "eq" | "of" }; coach: { home: boolean; away: boolean };
};
// emissoras do The Club → placar de TV do FUT7 (o apresentador da Cazé TV continua o mesmo)

export const HALF_SEC = 180; // 2 x 3 minutos de verdade

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** 30 → 1 … 90 → 10 (o jogador recém-criado tem ~45 nos atributos da posição ≈ 3,3) */
const scale = (x: number) => Math.round(clamp(1 + ((x - 30) * 9) / 60, 1, 10) * 10) / 10;

/** perda = overall que ele perde jogando fora da posição (posicoes.ts): os atributos caem na mesma proporção */
export function futStats(p: Player, perda = 0): FutStats {
  const a = p.attrs as unknown as Record<string, number>;
  const v = (k: string) => a[k] ?? 40;
  const gk = p.position === "GOL";
  if (perda > 0) {
    const f = clamp(((p.overall || 60) - perda) / (p.overall || 60), 0.45, 1), base = futStats(p);
    return { vel: Math.max(1, Math.round(base.vel * f * 10) / 10), chute: Math.max(1, Math.round(base.chute * f * 10) / 10),
      passe: Math.max(1, Math.round(base.passe * f * 10) / 10), defesa: Math.max(1, Math.round(base.defesa * f * 10) / 10),
      forca: base.forca, controle: Math.max(1, Math.round((base.controle ?? 4) * f * 10) / 10) };   // força é física: não muda com a posição
  }
  return {
    vel: scale(v("velocidade") * 0.6 + v("agilidade") * 0.25 + v("conducao") * 0.15),
    chute: scale(v("chute") * 0.45 + v("precisao") * 0.4 + v("cabeceio") * 0.15),
    passe: scale(v("passe_curto") * 0.45 + v("passe_longo") * 0.3 + v("visao") * 0.25),
    defesa: gk ? scale(v("reflexos") * 0.4 + v("elasticidade") * 0.3 + v("saida_gol") * 0.15 + v("posicionamento") * 0.15)
      : scale(v("desarme") * 0.4 + v("marcacao") * 0.35 + v("posicionamento") * 0.15 + v("forca") * 0.1),
    forca: scale(v("forca")), controle: scale(v("controle")),   // jogo de corpo
  };
}

export function futLook(p: Player): FutLook {
  const ap = p.appearance ?? {};
  return {
    skin: SKINS[clamp(ap.skin ?? 2, 0, SKINS.length - 1)],
    hair: HAIR_COLORS[clamp(ap.hairColor ?? 0, 0, HAIR_COLORS.length - 1)],
    style: ap.hair ?? "curto",
    beard: ap.beard ?? "nenhuma",
    boot: ap.boots && ap.boots.startsWith("#") ? ap.boots : BOOT_COLORS[0],
  };
}

/** nome para a fonte do jogo (sem acento, maiúsculo, até 10 letras) */
export const futName = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9 .-]/g, "").trim().slice(0, 10) || "JOGADOR";

// posições do FUT7 em cada formação (defesa, meio, ataque), na ordem da escalação do The Club
const FORM_ROLES: Record<string, string[][]> = {
  "2-3-1": [["ZAGE", "ZAGD"], ["ALAE", "VOL", "ALAD"], ["ATA"]],
  "3-2-1": [["ZAGE", "VOL", "ZAGD"], ["ALAE", "ALAD"], ["ATA"]],
  "2-2-2": [["ZAGE", "ZAGD"], ["ALAE", "ALAD"], ["VOL", "ATA"]],
  "3-1-2": [["ZAGE", "ALAE", "ZAGD"], ["VOL"], ["ALAD", "ATA"]],
};
export function futForm(f: string | null | undefined) {
  if (f && FORM_ROLES[f]) return f;
  const [d, m] = (f ?? "").split("-").map(Number);
  if (d >= 3) return m >= 2 ? "3-2-1" : "3-1-2";
  return m <= 2 ? "2-2-2" : "2-3-1";
}
const LINE: Record<string, number> = { GOL: 0, ZAG: 1, LAT: 1, VOL: 2, MEI: 2, PON: 3, ATA: 3 };

/** a prancheta do técnico mandou as posições: os titulares já vêm em ordem (goleiro, defesa, meio, ataque, da esquerda pra direita) */
const prancheta = (starters: unknown[], slots?: string[] | null): slots is string[] => !!slots && slots.length === 7 && starters.length === 7;

/** distribui os 7 titulares nas posições do FUT7 (goleiro, linha de trás, meio e frente) */
export function futRoles(starters: Player[], form: string, fixos?: string[] | null): string[] {
  const lines = FORM_ROLES[form];
  if (prancheta(starters, fixos)) return ["GOL", ...lines.flat()];
  const roles: string[] = new Array(starters.length).fill("");
  const gkI = starters.findIndex((p) => p.position === "GOL");
  const gi = gkI >= 0 ? gkI : 0;
  roles[gi] = "GOL";
  const rest = starters.map((p, i) => ({ p, i })).filter((x) => x.i !== gi)
    .sort((a, b) => (LINE[a.p.position] ?? 2) - (LINE[b.p.position] ?? 2) || a.i - b.i);
  const slots = lines.flat();
  // no meio de 3: o volante/meia vai no centro, ponta/lateral nas alas
  rest.forEach((x, k) => { roles[x.i] = slots[k] ?? "VOL"; });
  if (form === "2-3-1") {
    const mids = rest.slice(2, 5);
    const center = mids.find((x) => ["VOL", "MEI"].includes(x.p.position));
    if (center && roles[center.i] !== "VOL") { const other = rest.find((x) => roles[x.i] === "VOL"); if (other) roles[other.i] = roles[center.i]; roles[center.i] = "VOL"; }
  }
  return roles;
}
export const benchPos = (pos: string) => (pos === "GOL" ? "GOL" : pos === "ZAG" ? "ZAG" : pos === "LAT" || pos === "PON" ? "ALA" : pos === "ATA" ? "ATA" : "VOL");
const ROLE_NUM: Record<string, number> = { GOL: 1, ZAGE: 3, ZAGD: 4, ALAE: 7, VOL: 5, ALAD: 11, ATA: 9 };

export function futKit(k: KitDesign | null | undefined, club: ClubLite): FutKit {
  if (k?.primary) return { primary: k.primary, secondary: k.secondary ?? "#ffffff", accent: k.accent, pattern: k.pattern ?? "liso", shorts: k.shorts, socks: k.socks, number: k.number, sleeves: k.sleeves, sleeveColor: k.sleeveColor, trim: k.trim };
  return { primary: club.colors?.primary ?? "#2f9d4a", secondary: club.colors?.secondary ?? "#ffffff", pattern: "liso" };
}


export function buildFutTeam(club: ClubLite, lineup: { formation: string; starters: string[]; bench: string[]; slots?: string[] | null; captain_id?: string | null }, players: Record<string, Player>,
                             kit: KitDesign | null | undefined, gkKit: KitDesign | null | undefined): FutTeam {
  const form = futForm(lineup.formation);
  const st = lineup.starters.map((id) => players[id]).filter(Boolean).slice(0, 7);
  const slots = prancheta(st, lineup.slots) && lineup.starters.length === 7 ? lineup.slots : null;
  const roles = futRoles(st, form, slots);
  const used = new Set<number>();
  const fp: FutPlayer[] = st.map((p, i) => {
    let num = p.shirt_number ?? ROLE_NUM[roles[i]] ?? i + 2;
    while (used.has(num)) num++;
    used.add(num);
    return { pid: p.id, name: futName(p.nickname), num, role: roles[i], stats: futStats(p, slots ? slotPenalty(p, slots[i]) : 0), look: futLook(p), energy: clamp((p.condition ?? 100) / 100, 0.55, 1) };
  });
  const bench: FutBench[] = lineup.bench.map((id) => players[id]).filter(Boolean).slice(0, 5).map((p, i) => {
    let num = p.shirt_number ?? 12 + i;
    while (used.has(num)) num++;
    used.add(num);
    return { pid: p.id, name: futName(p.nickname), num, pos: benchPos(p.position), stats: futStats(p), look: futLook(p) };
  });
  const k = futKit(kit, club);
  const g = gkKit?.primary ? futKit(gkKit, club) : { primary: "#f0c330", secondary: "#111111" };
  const cap = lineup.captain_id && fp.some((p) => p.pid === lineup.captain_id) ? lineup.captain_id : null;   // capitão (fala pelo time no vestiário)
  return { club: club.id, name: futName(club.short_name), abbr: futName(club.tag || club.short_name).slice(0, 3), form, kit: k, gk: g, players: fp, bench, cap, estadio: club.stadium_style ?? "padrao" };
}

/** reserva no formato do FUT7 (para a troca feita pelo painel do técnico) */
export function futBench(p: Player, num: number): FutBench {
  return { pid: p.id, name: futName(p.nickname), num: p.shirt_number ?? num, pos: benchPos(p.position), stats: futStats(p), look: futLook(p) };
}

/** sorteio que dá igual em todos os aparelhos da mesma partida (mistura bem os bits do id) */
const sorteio = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};

export function futConfig(o: {
  matchId: string; role: "host" | "client"; myPid: string | null; minutes: number; serie: string | null;
  crowd: { publico: number; fans: number } | null; home: FutTeam; away: FutTeam; humans: string[];
  resume: { minute: number; home: number; away: number } | null; fut?: MatchFut | null; halfSec?: number; solo?: boolean;
}): FutConfig {
  const tvs = ["aberta", "fechada", "roxa", "stream"];
  const f = o.fut ?? null;
  const halfSec = o.halfSec ?? HALF_SEC;
  const occ = o.crowd ? clamp(0.3 + (0.7 * o.crowd.publico) / Math.max(1, o.crowd.fans), 0.3, 1) : 0.72;
  let resume: FutConfig["resume"] = null;
  if (o.resume && (o.resume.minute > 0 || o.resume.home || o.resume.away)) {
    const half = o.minutes / 2, h = o.resume.minute >= half ? 2 : 1;
    resume = { half: h, clock: ((o.resume.minute - (h - 1) * half) / half) * halfSec, score: [o.resume.home, o.resume.away] };
  }
  const home = f ? { ...o.home, style: f.style.home, coach: f.coach.home } : o.home;
  const away = f ? { ...o.away, style: f.style.away, coach: f.coach.away } : o.away;
  return {
    role: o.role, myPid: o.myPid, minutes: o.minutes, halfSec, tod: f?.tod ?? (["dia", "tarde", "noite"] as const)[sorteio(`hora:${o.matchId}`) % 3], tv: tvs[sorteio(`tv:${o.matchId}`) % tvs.length],
    tvBrand: null, imp: f?.imp ?? "liga", atmo: f?.atmo ?? f?.imp ?? "liga", trophy: !!f?.trophy, festa: f?.festa ?? 0, fase: f?.fase ?? null,
    serie: o.serie ?? f?.serie ?? "A", occ, teams: [home, away], humans: o.humans, resume, solo: o.solo,
  };
}
