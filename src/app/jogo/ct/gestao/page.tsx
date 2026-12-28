"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, X, Inbox, Users, Landmark, BarChart3, Trophy, Flag, ClipboardList, DoorOpen, Lock, Hammer, Shirt, Banknote, Goal } from "lucide-react";
import { Obras, ElencoTreinador, Meta } from "@/components/ct/BoardPanels";
import { Pagamentos } from "@/components/ct/Pagamentos";
import { Estadio } from "@/components/ct/Estadio";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { useClub } from "@/components/club/ClubView";
import { Crest } from "@/components/club/Crest";
import { KitShirt } from "@/components/club/KitShirt";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { PlayerFace } from "@/components/player/PlayerFace";
import { Scene, Hotspot, CtHeader, useWidth, at } from "@/components/ct/Scene";
import { drawDiretoria } from "@/lib/pixel/ct";
import { useFacilities, useTod, clubColors } from "@/lib/pixel/useClubScene";
import { Empty, Ovr, Toast } from "@/components/ui/bits";
import { errMsg, supabase, clubCrestSrc } from "@/lib/supabase/client";
import { brl, ROLE_LABEL } from "@/lib/game/attributes";
import type { Player } from "@/lib/game/types";

type Req = { id: string; player_id: string; message: string | null; created_at: string; players: Player };
type Sec = "pedidos" | "cargos" | "cofre" | "desempenho" | "trofeus" | "identidade" | "tatica" | "obras" | "elenco" | "pagamentos" | "estadio";
const SPOTS: { id: Sec | "sair"; label: string; icon: React.ElementType; box: [number, number, number, number]; pin?: "top" | "bottom" | "center" }[] = [
  { id: "tatica", label: "Tática", icon: ClipboardList, box: [1.9, 26, 11.8, 27.5] },
  { id: "trofeus", label: "Troféus", icon: Trophy, box: [18.2, 26.5, 11.2, 32.4] },
  { id: "identidade", label: "Identidade", icon: Flag, box: [30.6, 25, 6.8, 18.5] },
  { id: "desempenho", label: "Desempenho", icon: BarChart3, box: [64.7, 26.8, 13.2, 14.6] },
  { id: "cargos", label: "Cargos", icon: Users, box: [89.6, 31, 9, 21.8] },
  { id: "pedidos", label: "Mesa", icon: Inbox, box: [38, 53.5, 24.2, 10], pin: "bottom" },
  { id: "cofre", label: "Cofre", icon: Landmark, box: [3.4, 61.5, 8.4, 14.6], pin: "bottom" },
  { id: "obras", label: "Obras do CT", icon: Hammer, box: [40, 4.4, 20, 18.9] },
  { id: "elenco", label: "Elenco", icon: Shirt, box: [47.5, 40, 5, 12.2], pin: "top" },
  { id: "sair", label: "Sair", icon: DoorOpen, box: [84.3, 31.3, 4.6, 25], pin: "bottom" },
];
const TITLE: Record<Sec, string> = {
  pedidos: "Mesa do presidente • pedidos para entrar", cargos: "Mural • cargos do clube", cofre: "Cofre • finanças",
  desempenho: "Telão • desempenho na temporada", trofeus: "Sala de troféus", identidade: "Identidade do clube", tatica: "Quadro tático",
  obras: "Janela • obras do CT", elenco: "Cadeira do treinador • salários, craque, capitão e batedores",
  pagamentos: "Pagamentos • salários do elenco", estadio: "Estádio do clube",
};

export default function Gestao() {
  const { me, club, myRoles, coach, season, refresh } = useGame();
  const live = useLive("clube", "jogadores", "escalacao", "mercado");
  const { data, reload } = useClub(club?.id);
  const [w, setW] = useWidth();
  const [sec, setSec] = useState<Sec>("desempenho");
  const [reqs, setReqs] = useState<Req[]>([]);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const { levels, reload: reloadLevels } = useFacilities(club?.id);
  const tod = useTod();
  const [trophyCount, setTrophyCount] = useState(0);
  useEffect(() => { if (club) supabase().from("trophies").select("id", { count: "exact", head: true }).eq("club_id", club.id).then(({ count }) => setTrophyCount(count ?? 0)); }, [club]);
  const isPres = myRoles.includes("presidente");
  const isBoard = isPres || myRoles.includes("diretor");
  const isCoach = myRoles.includes("treinador") || (!!coach && !coach.is_ai && coach.player_id === me?.id);

  const jumped = useRef(false);
  const loadReqs = useCallback(async () => {
    if (!club) return;
    const { data } = await supabase().from("club_join_requests").select("*, players!club_join_requests_player_id_fkey(*)").eq("club_id", club.id).eq("status", "pendente");
    const list = (data as Req[]) ?? [];
    setReqs(list);
    if (list.length && (isBoard || isCoach) && !jumped.current) { jumped.current = true; setSec("pedidos"); }
  }, [club, isBoard, isCoach, live]);
  useEffect(() => { void Promise.resolve().then(loadReqs); }, [loadReqs]);

  const holderOf = useCallback((role: string) => {
    const r = data?.roles.find((x) => x.role === role);
    return r?.player_id ? data?.players.find((p) => p.id === r.player_id) ?? null : null;
  }, [data]);

  if (!me) return null;
  if (!club || !data) return club ? <p className="text-muted">Carregando…</p> : <Empty>Você precisa estar em um clube.</Empty>;

  async function rpc(fn: string, args: Record<string, unknown>, ok: string) {
    const { error } = await supabase().rpc(fn, args);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: ok }); await Promise.all([refresh(), reload(), loadReqs()]);
  }

  const pres = holderOf("presidente"), dir = holderOf("diretor"), captain = holderOf("capitao");
  const sprite = Math.max(22, Math.round(w * 0.05));
  const kit = data.kits.find((k) => k.kind === "titular")?.design ?? null;
  const drawScene = drawDiretoria({ lvl: levels.diretoria, colors: clubColors(club), trophies: trophyCount, tod, tag: club.tag, crest: clubCrestSrc(club) });

  return (
    <div className="space-y-4">
      <CtHeader title="Diretoria" sub={`${club.name} • ${myRoles.length ? myRoles.map((r) => ROLE_LABEL[r]).join(", ") : "jogador"}`}
        right={!isBoard && !isCoach ? <span className="chip bg-panel2 text-muted"><Lock size={12} /> só visualização</span> : null} />

      <Scene draw={drawScene} alt={`Sala da diretoria, nível ${levels.diretoria}`} onWidth={setW}>
        {/* presidente na cadeira, diretor perto do telão, técnico no quadro */}
        {pres && (
          <div className="ct-char pointer-events-none text-center" style={at(50, 50.5, -5)}>
            <div className="ct-idle"><PixelPlayer appearance={pres.appearance} kit={kit} size={Math.round(sprite * 0.9)} shadow={false} /></div>
          </div>
        )}
        {dir && (
          <div className="ct-char pointer-events-none text-center" style={at(71, 66)}>
            <div className="ct-idle"><PixelPlayer appearance={dir.appearance} kit={kit} size={sprite} shadow /></div>
            <span className="rounded bg-ink/75 px-1 text-[10px] font-bold text-chalk">{dir.nickname}</span>
          </div>
        )}
        {coach && (
          <div className="ct-char pointer-events-none text-center" style={at(14.5, 66)}>
            <div className="ct-idle" style={{ animationDelay: ".5s" }}><PixelPlayer appearance={coach.appearance} size={sprite} shadow /></div>
            <span className="rounded bg-ink/75 px-1 text-[10px] font-bold text-chalk">Téc. {coach.name.split(" ")[0]}</span>
          </div>
        )}
        {SPOTS.map((s) => {
          const Icon = s.icon;
          return <Hotspot key={s.id} box={s.box} label={s.label} pin={s.pin ?? "top"} icon={<Icon size={13} className="shrink-0" />}
            href={s.id === "sair" ? "/jogo/ct" : undefined} onClick={s.id === "sair" ? undefined : () => setSec(s.id as Sec)}
            iconOnly={w < 560} active={s.id === sec} badge={s.id === "pedidos" && reqs.length ? reqs.length : null} />;
        })}
      </Scene>

      {/* atalhos (no celular os objetos ficam pequenos) */}
      <div className="flex flex-wrap gap-2">
        {[...SPOTS.filter((s) => s.id !== "sair"), { id: "pagamentos" as const, label: "Pagamentos", icon: Banknote }, { id: "estadio" as const, label: "Estádio", icon: Goal }].map((s) => {
          const Icon = s.icon;
          return (
            <button key={s.id} onClick={() => setSec(s.id as Sec)} className={`flex items-center gap-1.5 rounded-md border-2 px-2.5 py-1.5 text-sm ${sec === s.id ? "border-ink bg-gold text-ink" : "border-line bg-bg2 hover:border-muted"}`}>
              <Icon size={14} /> {s.label}{s.id === "pedidos" && reqs.length ? <b className="rounded-full bg-red px-1.5 text-xs text-white">{reqs.length}</b> : null}
            </button>
          );
        })}
      </div>

      <section key={sec} className="panel float-in p-5">
        <h2 className="font-pixel mb-3 text-xl">{TITLE[sec]}</h2>

        {sec === "pedidos" && (
          !isBoard && !isCoach ? <Empty>Só presidente, diretor ou treinador analisam os pedidos. Há {reqs.length} pedido(s) na mesa.</Empty>
          : reqs.length === 0 ? <Empty>Nenhum pedido pendente. A mesa está limpa.</Empty> : (
            <ul className="space-y-2">
              {reqs.map((r) => (
                <li key={r.id} className="flex items-center gap-3 rounded-md border-2 border-line bg-bg2 p-3">
                  <PixelPlayer appearance={r.players.appearance} size={34} shadow={false} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{r.players.nickname} <span className="text-xs text-muted">{r.players.position}</span></p>
                    <p className="text-xs text-muted">Nível {r.players.level} • {new Date(r.created_at).toLocaleDateString("pt-BR")}{r.message ? ` • “${r.message}”` : ""}</p>
                  </div>
                  <Ovr value={r.players.overall} size="sm" />
                  <button className="btn btn-green !min-h-9 !px-2.5" onClick={() => rpc("decide_join", { p_request: r.id, p_accept: true }, `${r.players.nickname} entrou no clube!`)} aria-label="Aceitar"><Check size={16} /></button>
                  <button className="btn btn-red !min-h-9 !px-2.5" onClick={() => rpc("decide_join", { p_request: r.id, p_accept: false }, "Pedido recusado.")} aria-label="Recusar"><X size={16} /></button>
                </li>
              ))}
            </ul>
          )
        )}

        {sec === "cargos" && <Cargos data={data} isPres={isPres} isCoach={isCoach} onAssign={(role, pid) => rpc("assign_role", { p_club: club.id, p_role: role, p_player: pid }, "Cargo atualizado.")} coachName={coach ? `${coach.name}${coach.is_ai ? " (IA)" : ""}` : "—"} />}

        {sec === "cofre" && (
          <div className="grid gap-4 sm:grid-cols-4">
            <div><p className="label">Caixa</p><p className="font-jersey text-4xl text-grass">{brl(club.budget)}</p></div>
            <div><p className="label">Torcida</p><p className="font-jersey text-4xl">{club.fans.toLocaleString("pt-BR")}</p></div>
            <div><p className="label">Reputação</p><p className="font-jersey text-4xl">{club.reputation}</p></div>
            <div><p className="label">Folha salarial (mês)</p><button className="btn btn-gold mt-1 text-sm" onClick={() => setSec("pagamentos")}><Banknote size={15} /> Ver pagamentos</button></div>
          </div>
        )}

        {sec === "pagamentos" && <Pagamentos msg={(t, m) => setToast({ t, m })} onDone={() => Promise.all([refresh(), reload()])} />}
        {sec === "estadio" && <Estadio atual={club.stadium_style ?? "padrao"} nome={club.stadium} canEdit={isBoard}
          onEscolhe={(id, nome) => rpc("set_stadium_style", { p_club: club.id, p_style: id }, `Estádio ${nome} escolhido. Vale nos jogos em casa.`)} />}
        {sec === "obras" && <Obras club={club} levels={levels} canEdit={isBoard} onDone={async () => { reloadLevels(); await refresh(); }} msg={(t, m) => setToast({ t, m })} />}
        {sec === "elenco" && <ElencoTreinador club={club} players={data.players} captainId={captain?.id ?? null} isCoach={isCoach} msg={(t, m) => setToast({ t, m })}
          onCaptain={(pid) => pid && rpc("assign_role", { p_club: club.id, p_role: "capitao", p_player: pid }, "Novo capitão escolhido (+2 de overall).")} />}
        {sec === "desempenho" && <Meta club={club} />}
        {sec === "desempenho" && <Desempenho clubId={club.id} seasonId={season?.id ?? null} players={data.players} />}
        {sec === "trofeus" && <Trofeus clubId={club.id} />}

        {sec === "identidade" && (
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Crest club={club} size={120} />
            <div className="flex flex-wrap gap-3">
              {data.kits.map((k) => (
                <div key={k.kind} className="text-center"><KitShirt kit={k.design} club={club} size={90} /><p className="text-xs capitalize text-muted">{k.kind}</p></div>
              ))}
            </div>
            {isBoard ? (
              <div className="flex flex-col gap-2 sm:ml-auto">
                <Link href="/jogo/clube/editar" className="btn btn-ghost text-sm">Editar dados do clube</Link>
                <Link href="/jogo/clube/escudo" className="btn btn-ghost text-sm">Trocar escudo</Link>
                <Link href="/jogo/clube/uniformes" className="btn btn-ghost text-sm">Uniformes</Link>
              </div>
            ) : <p className="text-sm text-muted sm:ml-auto">Presidente e diretor mudam escudo e uniformes.</p>}
          </div>
        )}

        {sec === "tatica" && (
          <div className="space-y-2 text-sm">
            <p>Formação preferida: <b className="font-pixel">{coach?.preferred_formation ?? club.formation}</b> • Estilo: <b>{club.play_style}</b></p>
            <p className="text-muted">A escalação do próximo jogo fica no vestiário. Só o treinador pode mudar; o resto do elenco vê.</p>
            <Link href="/jogo/ct/vestiario" className="btn btn-gold mt-1 text-sm"><ClipboardList size={16} /> Ver escalação no vestiário</Link>
          </div>
        )}
      </section>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function Cargos({ data, isPres, isCoach, onAssign, coachName }: {
  data: NonNullable<ReturnType<typeof useClub>["data"]>; isPres: boolean; isCoach: boolean; onAssign: (role: string, pid: string) => void; coachName: string;
}) {
  const humans = data.players.filter((p) => p.user_id);
  const holder = (role: string) => data.roles.find((r) => r.role === role)?.player_id ?? "";
  const name = (role: string) => data.players.find((p) => p.id === holder(role))?.nickname ?? "vago";
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="grid grid-cols-2 gap-2">
        {[["presidente", name("presidente")], ["treinador", coachName], ["diretor", name("diretor")], ["capitao", name("capitao")], ["vice_capitao", name("vice_capitao")]].map(([r, n]) => (
          <div key={r} className="rounded-md border-2 border-line bg-bg2 p-3">
            <p className="label">{ROLE_LABEL[r]}</p><p className="font-pixel truncate">{n}</p>
          </div>
        ))}
      </div>
      <div className="space-y-4">
        {[
          { role: "diretor", who: humans, can: isPres, hint: "Negocia contratações e cuida do elenco. Só o presidente nomeia." },
          { role: "capitao", who: data.players, can: isPres || isCoach, hint: "Líder do elenco. Escolhido pelo treinador ou presidente." },
          { role: "vice_capitao", who: data.players, can: isPres || isCoach, hint: "Substitui o capitão." },
        ].map(({ role, who, can, hint }) => (
          <div key={role}>
            <p className="label">{ROLE_LABEL[role]}</p>
            <select className="input mt-1" disabled={!can} value={holder(role)} onChange={(e) => e.target.value && onAssign(role, e.target.value)}>
              <option value="">— vago —</option>
              {who.map((p) => <option key={p.id} value={p.id}>{p.nickname} ({p.position}{p.user_id ? ", humano" : ""})</option>)}
            </select>
            <p className="mt-1 text-[11px] text-muted">{can ? hint : "Sem permissão para mudar este cargo."}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

type Entry = { competition_id: string; played: number; won: number; drawn: number; lost: number; goals_for: number; goals_against: number; points: number };
type M = { id: string; home_club_id: string; away_club_id: string; home_goals: number; away_goals: number; round: number };
type S = { player_id: string; gols: number; assistencias: number; jogos: number; nota: number };

function Desempenho({ clubId, seasonId, players }: { clubId: string; seasonId: string | null; players: Player[] }) {
  const live = useLive("jogos", "tabela");
  const [entry, setEntry] = useState<Entry | null>(null);
  const [pos, setPos] = useState<{ pos: number; total: number } | null>(null);
  const [last, setLast] = useState<M[]>([]);
  const [stats, setStats] = useState<S[]>([]);
  useEffect(() => {
    if (!seasonId) return;
    const sb = supabase();
    (async () => {
      const { data: e } = await sb.from("competition_entries").select("*, competitions!inner(season_id, kind)").eq("club_id", clubId).eq("competitions.season_id", seasonId).eq("competitions.kind", "liga").maybeSingle();
      const en = e as Entry | null; setEntry(en);
      if (en) {
        const { data: all } = await sb.from("competition_entries").select("club_id,points,goals_for,goals_against").eq("competition_id", en.competition_id);
        const sorted = ((all as { club_id: string; points: number; goals_for: number; goals_against: number }[]) ?? [])
          .sort((a, b) => b.points - a.points || (b.goals_for - b.goals_against) - (a.goals_for - a.goals_against) || b.goals_for - a.goals_for);
        setPos({ pos: sorted.findIndex((x) => x.club_id === clubId) + 1, total: sorted.length });
      }
      const { data: m } = await sb.from("matches").select("id,home_club_id,away_club_id,home_goals,away_goals,round").eq("season_id", seasonId).eq("status", "encerrada")
        .or(`home_club_id.eq.${clubId},away_club_id.eq.${clubId}`).order("round", { ascending: false }).limit(5);
      setLast(((m as M[]) ?? []).reverse());
      const { data: s } = await sb.from("player_season_stats").select("player_id,gols,assistencias,jogos,nota").eq("season_id", seasonId).eq("club_id", clubId).order("gols", { ascending: false }).limit(5);
      setStats((s as S[]) ?? []);
    })();
  }, [clubId, seasonId, live]);
  const byId = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);
  if (!entry) return <Empty>Sem jogos nesta temporada ainda.</Empty>;
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md bg-bg2 p-2"><p className="label">Posição</p><p className="font-jersey text-4xl text-gold">{pos ? `${pos.pos}º` : "—"}</p><p className="text-[10px] text-muted">de {pos?.total ?? "—"}</p></div>
        <div className="rounded-md bg-bg2 p-2"><p className="label">Pontos</p><p className="font-jersey text-4xl">{entry.points}</p><p className="text-[10px] text-muted">{entry.played} jogos</p></div>
        <div className="rounded-md bg-bg2 p-2"><p className="label">Saldo</p><p className="font-jersey text-4xl">{entry.goals_for - entry.goals_against}</p><p className="text-[10px] text-muted">{entry.goals_for} pró • {entry.goals_against} contra</p></div>
        <div className="col-span-3 flex items-center justify-center gap-3 text-sm"><span className="text-grass">{entry.won}V</span><span className="text-muted">{entry.drawn}E</span><span className="text-red">{entry.lost}D</span></div>
      </div>
      <div>
        <p className="label mb-2">Últimos jogos</p>
        <div className="flex gap-1.5">
          {last.length === 0 && <span className="text-sm text-muted">—</span>}
          {last.map((m) => {
            const home = m.home_club_id === clubId; const gf = home ? m.home_goals : m.away_goals, ga = home ? m.away_goals : m.home_goals;
            const r = gf > ga ? "V" : gf === ga ? "E" : "D";
            return <Link key={m.id} href={`/jogo/partidas/${m.id}`} title={`Rodada ${m.round}: ${gf} x ${ga}`} className={`grid h-10 w-10 place-items-center rounded font-jersey text-xl text-ink ${r === "V" ? "bg-grass" : r === "E" ? "bg-muted" : "bg-red"}`}>{r}</Link>;
          })}
        </div>
      </div>
      <div>
        <p className="label mb-2">Artilheiros do clube</p>
        {stats.filter((s) => s.gols > 0).length === 0 ? <p className="text-sm text-muted">Ninguém marcou ainda.</p> : (
          <ol className="space-y-1">
            {stats.filter((s) => s.gols > 0).map((s) => (
              <li key={s.player_id} className="flex items-center gap-2 text-sm">
                <PlayerFace photo={byId[s.player_id]?.photo_url} appearance={byId[s.player_id]?.appearance} size={24} />
                <span className="flex-1 truncate">{byId[s.player_id]?.nickname ?? "—"}</span>
                <b className="font-jersey text-xl text-gold">{s.gols}</b>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function Trofeus({ clubId }: { clubId: string }) {
  const [list, setList] = useState<{ id: string; title: string; seasons: { year: number } | null }[] | null>(null);
  useEffect(() => {
    supabase().from("trophies").select("id,title,seasons(year)").eq("club_id", clubId).order("created_at", { ascending: false })
      .then(({ data }) => setList((data as unknown as { id: string; title: string; seasons: { year: number } | null }[]) ?? []));
  }, [clubId]);
  if (!list) return <p className="text-muted">Carregando…</p>;
  if (list.length === 0) return <Empty>A estante ainda está vazia. O primeiro título vai brilhar aqui!</Empty>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((t) => (
        <li key={t.id} className="flex items-center gap-3 rounded-md border-2 border-gold/50 bg-gold/10 p-3">
          <Trophy className="text-gold" /><div><p className="font-pixel">{t.title}</p><p className="text-xs text-muted">Temporada {t.seasons?.year ?? "—"}</p></div>
        </li>
      ))}
    </ul>
  );
}
