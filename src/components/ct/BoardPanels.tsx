"use client";
import { useLive } from "@/components/layout/GameProvider";
// Painéis da diretoria: obras do CT (presidente/diretor), elenco do treinador (salários, craque, batedores, funções) e meta.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Hammer, Crown, Star, Target, Save } from "lucide-react";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { Bar } from "@/components/ui/bits";
import { errMsg, supabase, clubCrestSrc } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";
import { AREA_NAMES, drawAcademia, drawAlaMedica, drawDiretoria, drawImprensa, drawVestiario, type Levels } from "@/lib/pixel/ct";
import type { Club, Player } from "@/lib/game/types";

type Msg = (t: "ok" | "erro", m: string) => void;
const AREA_EFFECT: Record<keyof Levels, string> = {
  academia: "Mais aparelhos, +1 treino por dia no nível 3 e no 5, e mais XP por treino.",
  ala_medica: "Lesões mais curtas, tratamento melhor e mais condição física por dia.",
  vestiario: "Conversa do intervalo mais forte e mais moral depois das vitórias.",
  diretoria: "Teto da folha salarial maior (+8% por nível) e escritório mais bonito.",
  imprensa: "Libera campanhas maiores e patrocinadores melhores.",
};
const cost = (next: number) => 100000 * next * next;

export function Obras({ club, levels, canEdit, onDone, msg }: { club: Club; levels: Levels; canEdit: boolean; onDone: () => void; msg: Msg }) {
  const [busy, setBusy] = useState<string | null>(null);
  const colors = { p: club.colors.primary, s: club.colors.secondary };
  const previews = useMemo(() => Object.fromEntries((Object.keys(levels) as (keyof Levels)[]).map((a) => {
    const lvl = Math.min(5, levels[a] + 1);
    const d = a === "academia" ? drawAcademia({ lvl, colors, tod: "dia", clubName: club.short_name, crest: clubCrestSrc(club) })
      : a === "vestiario" ? drawVestiario({ lvl, colors, tag: club.tag, crest: clubCrestSrc(club) })
      : a === "diretoria" ? drawDiretoria({ lvl, colors, trophies: 3, tod: "dia", tag: club.tag, crest: clubCrestSrc(club) })
      : a === "ala_medica" ? drawAlaMedica({ lvl, colors, doctor: { skin: 1, hair: "careca" } })
      : drawImprensa({ lvl, colors, sponsor: club.sponsor?.name ?? null, tag: club.tag, crest: clubCrestSrc(club) });
    return [a, d];
  })), [levels, club]); // eslint-disable-line react-hooks/exhaustive-deps

  async function up(area: keyof Levels) {
    setBusy(area);
    const { error } = await supabase().rpc("upgrade_facility", { p_area: area });
    setBusy(null);
    if (error) return msg("erro", errMsg(error));
    msg("ok", `Obra entregue! ${AREA_NAMES[area]} subiu de nível.`); onDone();
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">Caixa do clube: <b className="text-grass">{brl(club.budget)}</b>. {canEdit ? "Escolha a próxima obra." : "Só o presidente ou o diretor mandam fazer obras."}</p>
      <div className="grid gap-3 md:grid-cols-2">
        {(Object.keys(levels) as (keyof Levels)[]).map((a) => {
          const lv = levels[a]; const max = lv >= 5; const price = cost(lv + 1);
          return (
            <div key={a} className="flex gap-3 rounded-md border-2 border-line bg-bg2 p-3">
              <div className="aspect-[16/9] w-36 shrink-0 overflow-hidden rounded border-2 border-ink"><PixelCanvas w={320} h={180} draw={previews[a]} fps={6} label={`${AREA_NAMES[a]} no próximo nível`} /></div>
              <div className="min-w-0 flex-1">
                <p className="font-pixel text-lg">{AREA_NAMES[a]}</p>
                <p className="text-xs font-bold text-gold">{"★".repeat(lv)}{"☆".repeat(5 - lv)} nível {lv}</p>
                <p className="mt-1 text-xs text-muted">{AREA_EFFECT[a]}</p>
                {max ? <p className="mt-2 text-xs font-bold text-grass">Nível máximo</p> : (
                  <button disabled={!canEdit || busy === a || club.budget < price} onClick={() => up(a)} className="btn btn-gold mt-2 !min-h-8 !px-2 !text-xs">
                    <Hammer size={13} /> Obra p/ nível {lv + 1} • {brl(price)}
                  </button>
                )}
                {!max && <p className="mt-1 text-[11px] text-muted">A imagem mostra como fica no nível {lv + 1}.</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const FUNCS = [
  { id: "livre", label: "Livre" }, { id: "finalizador", label: "Finalizador" }, { id: "armador", label: "Armador" },
  { id: "ponta", label: "Ponta" }, { id: "marcador", label: "Marcador" }, { id: "muralha", label: "Muralha" },
];
type Roles = { craque?: string; falta?: string; penalti?: string; escanteio?: string; funcoes?: Record<string, string> };

export function ElencoTreinador({ club, players, captainId, isCoach, msg, onCaptain }: {
  club: Club; players: Player[]; captainId: string | null; isCoach: boolean; msg: Msg; onCaptain: (pid: string) => void;
}) {
  const squad = useMemo(() => players.filter((p) => p.career !== "treinador").sort((a, b) => b.overall - a.overall), [players]);
  const [sal, setSal] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [cap, setCap] = useState<number>(0);
  const [roles, setRoles] = useState<Roles>({});
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    const sb = supabase();
    const [{ data: k }, { data: c }, { data: r }] = await Promise.all([
      sb.from("contracts").select("player_id, salary").eq("club_id", club.id).eq("status", "ativo"),
      sb.rpc("payroll_cap", { p_club: club.id }),
      sb.rpc("club_match_roles", { p_club: club.id }),
    ]);
    setSal(Object.fromEntries(((k as { player_id: string; salary: number }[]) ?? []).map((x) => [x.player_id, x.salary])));
    setCap(Number(c ?? 0)); setRoles((r as Roles) ?? {}); setDirty(false);
  }, [club.id]);
  const live = useLive("clube", "jogadores", "escalacao");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- recarrega quando o clube muda, mas não por cima do que o treinador está editando
  useEffect(() => { if (!dirty) void Promise.resolve().then(load); }, [load, live]);

  const payroll = squad.reduce((s, p) => s + (sal[p.id] ?? 0), 0);
  async function saveSalary(p: Player) {
    const v = Math.round(Number((edit[p.id] ?? "").replace(/\D/g, "")));
    if (!v) return;
    const { error } = await supabase().rpc("set_salary", { p_player: p.id, p_salary: v });
    if (error) return msg("erro", errMsg(error));
    msg("ok", `Salário de ${p.nickname}: ${brl(v)} por mês.`); setEdit((e) => ({ ...e, [p.id]: "" })); load();
  }
  async function saveRoles() {
    const { data, error } = await supabase().rpc("set_match_roles", { p_roles: roles });
    if (error) return msg("erro", errMsg(error));
    setRoles(data as Roles); setDirty(false); msg("ok", "Funções do time salvas. Valem a partir do próximo jogo.");
  }
  const setRole = (k: keyof Roles, v: string) => { setRoles((r) => ({ ...r, [k]: v })); setDirty(true); };
  const setFunc = (pid: string, v: string) => { setRoles((r) => ({ ...r, funcoes: { ...(r.funcoes ?? {}), [pid]: v } })); setDirty(true); };
  const pick = (k: "craque" | "falta" | "penalti" | "escanteio", label: string, hint: string) => (
    <label className="block">
      <span className="label">{label}</span>
      <select disabled={!isCoach} value={roles[k] ?? ""} onChange={(e) => setRole(k, e.target.value)} className="input !py-1.5">
        {squad.map((p) => <option key={p.id} value={p.id}>{p.nickname} ({p.position} {p.overall})</option>)}
      </select>
      <span className="text-[11px] text-muted">{hint}</span>
    </label>
  );

  return (
    <div className="space-y-5">
      {!isCoach && <p className="rounded-md bg-panel2 px-3 py-2 text-sm text-muted">Só o treinador mexe aqui. Você pode ver como o time está organizado.</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {pick("craque", "Craque (+5 overall)", "Ganha pontos de atributo pra subir 5 de overall. Se deixar de ser o craque, perde o que subiu com eles.")}
        <label className="block">
          <span className="label">Capitão (+2 overall)</span>
          <select disabled={!isCoach} value={captainId ?? ""} onChange={(e) => onCaptain(e.target.value)} className="input !py-1.5">
            <option value="">—</option>
            {squad.map((p) => <option key={p.id} value={p.id}>{p.nickname}</option>)}
          </select>
          <span className="text-[11px] text-muted">Usa a braçadeira.</span>
        </label>
        {pick("falta", "Cobrador de falta", "Bate as faltas perto da área.")}
        {pick("penalti", "Cobrador de pênalti", "Vai pra marca da cal.")}
        {pick("escanteio", "Cobrador de escanteio", "Cruza na área.")}
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-[220px] flex-1">
            <Bar label="Folha salarial do mês" value={payroll} max={Math.max(cap, payroll, 1)} color={payroll > cap ? "var(--red)" : "var(--grass)"} right={`${brl(payroll)} de ${brl(cap)}`} />
            <p className="mt-1 text-[11px] text-muted">O teto depende do caixa e do nível da diretoria. O presidente paga 40% no dia 20 e 60% no dia 5.</p>
          </div>
          {isCoach && <button disabled={!dirty} onClick={saveRoles} className="btn btn-gold"><Save size={15} /> Salvar funções</button>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-xs text-muted"><th className="py-1">Jogador</th><th>Cargo</th><th>Função em campo</th><th className="text-right">Salário</th>{isCoach && <th className="text-right">Novo salário</th>}</tr></thead>
            <tbody>
              {squad.map((p) => (
                <tr key={p.id} className="border-t border-line">
                  <td className="py-1.5"><span className="inline-flex items-center gap-2"><PixelPlayer estilo="novo" cabeca appearance={p.appearance} size={26} shadow={false} /><b>{p.nickname}</b><span className="text-xs text-muted">{p.position} {p.overall}</span>{p.user_id && <span className="chip bg-grass/20 !py-0 text-[10px] text-grass">humano</span>}</span></td>
                  <td className="text-xs">
                    {roles.craque === p.id && <span className="mr-1 inline-flex items-center gap-0.5 text-gold"><Star size={12} /> craque</span>}
                    {captainId === p.id && <span className="mr-1 inline-flex items-center gap-0.5 text-gold"><Crown size={12} /> capitão</span>}
                    {roles.falta === p.id && <span className="mr-1 text-muted">falta</span>}
                    {roles.penalti === p.id && <span className="mr-1 text-muted">pênalti</span>}
                    {roles.escanteio === p.id && <span className="text-muted">escanteio</span>}
                  </td>
                  <td>
                    <select disabled={!isCoach || p.position === "GOL"} value={roles.funcoes?.[p.id] ?? "livre"} onChange={(e) => setFunc(p.id, e.target.value)} className="input !min-h-8 !py-0.5 !text-xs">
                      {FUNCS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                    </select>
                  </td>
                  <td className="text-right font-bold">{sal[p.id] != null ? brl(sal[p.id]) : <span className="text-muted">sem contrato</span>}</td>
                  {isCoach && (
                    <td className="text-right">
                      <span className="inline-flex gap-1">
                        <input inputMode="numeric" placeholder="R$" value={edit[p.id] ?? ""} onChange={(e) => setEdit((x) => ({ ...x, [p.id]: e.target.value }))} className="input !min-h-8 w-24 !py-0.5 !text-xs" />
                        <button onClick={() => saveSalary(p)} className="btn btn-ghost !min-h-8 !px-2 !text-xs">OK</button>
                      </span>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-muted">Funções: <b>Finalizador</b> chuta mais, <b>Armador</b> passa e cria, <b>Ponta</b> dribla e cruza, <b>Marcador</b> desarma, <b>Muralha</b> fica na defesa. Aumento deixa o jogador feliz com você; corte, chateado.</p>
      </div>
    </div>
  );
}

export function Meta({ club }: { club: Club }) {
  const g = club.season_goal;
  if (!g) return null;
  return (
    <div className="mb-4 flex items-center gap-3 rounded-md border-2 border-gold/60 bg-gold/10 p-3">
      <Target className="shrink-0 text-gold" />
      <div>
        <p className="font-pixel text-lg">Meta da diretoria: {g.label}</p>
        <p className="text-xs text-muted">Terminar até o {g.pos}º lugar. Cumprir melhora a relação com a diretoria; falhar pode custar o cargo do treinador.</p>
      </div>
    </div>
  );
}
