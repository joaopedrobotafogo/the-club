"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { drawTrophy, TW, TH, type TrophyKind } from "@/lib/pixel/vida";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { Crest } from "@/components/club/Crest";
import { PageTitle } from "@/components/ui/bits";
import { supabase } from "@/lib/supabase/client";
import type { Club, Division } from "@/lib/game/types";
import { CupView, type CupComp } from "@/components/game/CupView";
import { compStyle } from "@/lib/game/match";

type Entry = { club_id: string; played: number; won: number; drawn: number; lost: number; goals_for: number; goals_against: number; points: number; clubs: Club };
type Comp = { id: string; name: string; division_id: string; status: string };

// onde cada posição leva na próxima temporada
type Zone = { id: string; label: string; color: string; trophy?: TrophyKind };
const Z: Record<string, Zone> = {
  campeao: { id: "campeao", label: "Campeão", color: "#facc15" },
  liberta: { id: "liberta", label: "Libertadores", color: "#2563eb", trophy: "libertadores" },
  sula: { id: "sula", label: "Sul-Americana", color: "#f97316", trophy: "sulamericana" },
  acesso: { id: "acesso", label: "Acesso (sobe de série)", color: "#2fb75c" },
  copa: { id: "copa", label: "Vaga na Copa do Brasil", color: "#14b8a6", trophy: "copa_brasil" },
  queda: { id: "queda", label: "Rebaixamento", color: "#ef4444" },
};
function zoneOf(code: string, pos: number, n: number): Zone[] {
  const z: Zone[] = [];
  if (pos === 1) z.push(Z.campeao);
  if (code === "A") {
    if (pos <= 6) z.push(Z.liberta); else if (pos <= 12) z.push(Z.sula);
  } else if (pos <= 3) z.push(Z.acesso);
  if (code === "B" && pos <= 9) z.push(Z.copa);
  if (code === "C" && pos <= 5) z.push(Z.copa);
  if (code === "D" && pos <= 3) z.push(Z.copa);
  if (code !== "D" && pos > n - 3) z.push(Z.queda);
  return z;
}
const LEAGUE_TROPHY: Record<string, TrophyKind> = { A: "serie_a", B: "serie_b", C: "serie_c", D: "serie_d" };
function Trophy({ kind, label, sub }: { kind: TrophyKind; label: string; sub: string }) {
  const d = useMemo(() => drawTrophy(kind), [kind]);
  return (
    <div className="flex w-28 shrink-0 flex-col items-center text-center">
      <div className="w-16" style={{ aspectRatio: `${TW}/${TH}` }}><PixelCanvas w={TW} h={TH} draw={d} fps={4} label={label} /></div>
      <p className="font-pixel text-sm leading-tight">{label}</p>
      <p className="text-[10px] leading-tight text-muted">{sub}</p>
    </div>
  );
}

export default function Competicoes() {
  const { club: mine, season, world } = useGame();
  const live = useLive("tabela", "clubes", "mundo");
  const [divs, setDivs] = useState<Division[]>([]);
  const [code, setCode] = useState<string>("A");
  const [comps, setComps] = useState<Comp[]>([]);
  const [rows, setRows] = useState<Entry[]>([]);
  const [cups, setCups] = useState<CupComp[]>([]);

  useEffect(() => {
    const sb = supabase();
    sb.from("divisions").select("*").eq("world_id", world?.id ?? "").order("tier").then(({ data }: { data: Division[] | null }) => setDivs(data ?? []));
    if (season) {
      sb.from("competitions").select("id,name,division_id,status").eq("season_id", season.id).eq("kind", "liga").then(({ data }: { data: Comp[] | null }) => setComps(data ?? []));
      sb.from("competitions").select("id,name,short,kind,status,format").eq("season_id", season.id).neq("kind", "liga").order("created_at")
        .then(({ data }: { data: CupComp[] | null }) => setCups(data ?? []));
    }
  }, [season, world?.id, live]);
  useEffect(() => {
    if (mine?.division_id && divs.length) setCode(divs.find((d) => d.id === mine.division_id)?.code ?? "A");
  }, [mine, divs]);

  const cup = cups.find((c) => c.id === code);
  const div = divs.find((d) => d.code === code);
  const comp = comps.find((c) => c.division_id === div?.id);
  useEffect(() => {
    if (!comp) return;
    supabase().from("competition_entries").select("*, clubs(*)").eq("competition_id", comp.id)
      .then(({ data }: { data: Entry[] | null }) => setRows((data ?? []).sort((a, b) =>
        b.points - a.points || (b.goals_for - b.goals_against) - (a.goals_for - a.goals_against) || b.goals_for - a.goals_for || b.clubs.reputation - a.clubs.reputation)));
  }, [comp, live]);

  return (
    <div>
      <PageTitle title="Competições" sub={`Temporada ${season?.year ?? ""} • ${season?.status === "pre" ? "pré-temporada" : season?.status ?? ""} • veja o que cada posição vale`} />
      <div className="mb-2 grid grid-cols-4 gap-2">
        {divs.map((d) => (
          <button key={d.id} onClick={() => setCode(d.code)} className={`rounded-md border-2 py-2 font-pixel text-lg ${code === d.code ? "border-ink bg-gold text-ink shadow-[0_3px_0_#000]" : "border-line bg-panel text-muted"}`}>Série {d.code}</button>
        ))}
      </div>
      {cups.length > 0 && (
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
          {cups.map((c) => {
            const cs = compStyle(c);
            return (
              <button key={c.id} onClick={() => setCode(c.id)} aria-pressed={code === c.id}
                className={`flex shrink-0 items-center gap-1.5 border-2 px-3 py-1.5 text-sm font-bold ${code === c.id ? "border-ink text-ink shadow-[0_3px_0_#000]" : "border-line bg-panel text-muted"}`}
                style={code === c.id ? { background: cs.color } : undefined}>
                <span className="h-2.5 w-2.5 border border-ink" style={{ background: cs.color }} />{cs.label}
              </button>
            );
          })}
        </div>
      )}
      {cup ? <section className="panel p-3 sm:p-4"><CupView comp={cup} myClub={mine?.id} /></section> : <>
      <section className="panel mb-4 p-3">
        <p className="label mb-2">Em disputa na Série {code}</p>
        <div className="flex gap-3 overflow-x-auto pb-1">
          <Trophy kind={LEAGUE_TROPHY[code] ?? "serie_d"} label={`Brasileirão ${code}`} sub="1º lugar leva a taça" />
          {code === "A" && <><Trophy kind="libertadores" label="Libertadores" sub="1º ao 6º" /><Trophy kind="sulamericana" label="Sul-Americana" sub="7º ao 12º" /></>}
          {code !== "A" && <div className="grid w-28 shrink-0 place-items-center text-center"><p className="font-pixel text-3xl text-grass">↑3</p><p className="text-[10px] text-muted">1º ao 3º sobem para a Série {String.fromCharCode(code.charCodeAt(0) - 1)}</p></div>}
          {code !== "D" && <div className="grid w-28 shrink-0 place-items-center text-center"><p className="font-pixel text-3xl text-red">↓3</p><p className="text-[10px] text-muted">Os 3 últimos caem para a Série {String.fromCharCode(code.charCodeAt(0) + 1)}</p></div>}
          <Trophy kind="copa_brasil" label="Copa do Brasil" sub={code === "A" ? "Toda a Série A" : code === "B" ? "1º ao 9º" : code === "C" ? "1º ao 5º" : "1º ao 3º"} />
          <Trophy kind="supercopa" label="Supercopa" sub="Campeão da A x campeão da Copa" />
        </div>
      </section>
      <div className="panel overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b-2 border-line text-left text-xs uppercase tracking-wider text-muted">
              <th className="px-3 py-2">#</th><th className="py-2">Clube</th>
              {["P", "J", "V", "E", "D", "SG"].map((h) => <th key={h} className="px-2 py-2 text-center">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const zones = zoneOf(code, i + 1, rows.length);
              const main = zones.find((z) => z.id !== "campeao" && z.id !== "copa") ?? zones[0];
              return (
                <tr key={r.club_id} className={`border-b border-line/50 ${r.club_id === mine?.id ? "bg-gold/10" : ""}`}>
                  <td className="px-3 py-2"><span className={`inline-grid h-6 w-6 place-items-center rounded font-jersey text-lg ${main ? "text-ink" : "text-muted"}`} style={main ? { background: main.color } : undefined} title={zones.map((z) => z.label).join(" • ")}>{i + 1}</span></td>
                  <td className="py-2">
                    <Link href={`/jogo/clubes/${r.club_id}`} className="flex items-center gap-2 hover:underline">
                      <Crest club={r.clubs} size={22} />
                      <span className="font-medium">{r.clubs.name}</span>
                      {r.clubs.kind === "usuario" && <span className="chip bg-grass px-1 py-0 text-[9px] text-ink">AMIGOS</span>}
                      {zones.filter((z) => z.trophy && z !== main).map((z) => <span key={z.id} className="hidden h-2 w-2 rounded-full sm:inline-block" style={{ background: z.color }} title={z.label} />)}
                    </Link>
                  </td>
                  <td className="px-2 text-center font-bold">{r.points}</td><td className="px-2 text-center">{r.played}</td>
                  <td className="px-2 text-center">{r.won}</td><td className="px-2 text-center">{r.drawn}</td><td className="px-2 text-center">{r.lost}</td>
                  <td className="px-2 text-center">{r.goals_for - r.goals_against}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {Object.values(Z).filter((z) => z.id !== "campeao" && (code === "A" ? !["acesso"].includes(z.id) : !["liberta", "pre", "sula"].includes(z.id)) && !(code === "D" && z.id === "queda")).map((z) => (
          <span key={z.id} className="flex items-center gap-1"><span className="h-3 w-3 rounded-sm border border-ink" style={{ background: z.color }} /> {z.label}</span>
        ))}
      </div>
      </>}
    </div>
  );
}
