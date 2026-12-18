"use client";
import Link from "next/link";
import { gameToday } from "@/lib/game/match";
import { useEffect, useState } from "react";
import { MessagesSquare, Dumbbell, Trophy, Newspaper, Sparkles, Gamepad2 } from "lucide-react";
import { useGame, homeKit, useLive } from "@/components/layout/GameProvider";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Crest } from "@/components/club/Crest";
import { NextMatch } from "@/components/game/NextMatch";
import { Bar, Empty, Ovr } from "@/components/ui/bits";
import { supabase } from "@/lib/supabase/client";
import { positionLabel, xpToNext, COACH_PERSONALITIES, brl, marketLabel } from "@/lib/game/attributes";

type News = { id: string; title: string; body: string | null; created_at: string };
type Msg = { id: number; body: string; kind: string; created_at: string; author_player_id: string | null };

export default function Inicio() {
  const { me, club, division, kits, coach, season, myRoles, world } = useGame();
  const live = useLive("noticias", "clube", "treino", "dia");
  const [news, setNews] = useState<News[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [pending, setPending] = useState(0);
  const [trainedToday, setTrainedToday] = useState(0);
  const [isNew, setIsNew] = useState(false);
  useEffect(() => { setIsNew(new URLSearchParams(location.search).has("novo")); }, []);

  useEffect(() => {
    if (!me) return;
    const sb = supabase();
    sb.from("news").select("id,title,body,created_at").eq("world_id", world?.id ?? "").order("created_at", { ascending: false }).limit(4).then(({ data }) => setNews(data ?? []));
    const today = gameToday() ?? new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    sb.from("training_sessions").select("id", { count: "exact", head: true }).eq("player_id", me.id).eq("day", today)
      .then(({ count }) => setTrainedToday(count ?? 0));
    if (club) {
      sb.from("locker_messages").select("id,body,kind,created_at,author_player_id").eq("club_id", club.id).order("created_at", { ascending: false }).limit(4)
        .then(({ data }) => setMsgs(data ?? []));
      if (myRoles.some((r) => ["presidente", "diretor", "treinador"].includes(r)))
        sb.from("club_join_requests").select("id", { count: "exact", head: true }).eq("club_id", club.id).eq("status", "pendente")
          .then(({ count }) => setPending(count ?? 0));
    }
  }, [me, club, myRoles, world?.id, live]);

  if (!me) return null;
  const kit = homeKit(kits);
  const need = xpToNext(me.level);

  return (
    <div className="space-y-5">
      {isNew && (
        <div className="panel float-in flex items-center gap-3 border-gold p-4">
          <Sparkles className="text-gold" />
          <p className="text-sm"><b>{me.nickname}</b> está pronto! Agora {club ? "conheça seu clube" : "funde um clube ou peça para entrar no de um amigo"}.</p>
        </div>
      )}

      {/* Herói: jogador + clube */}
      <section className="panel relative overflow-hidden">
        <div className="pitch absolute inset-x-0 bottom-0 h-20 opacity-70" />
        <div className="relative grid gap-4 p-5 sm:grid-cols-[auto_1fr_auto] sm:items-end">
          <div className="flex justify-center">
            <PixelPlayer estilo="novo" appearance={me.appearance} kit={kit} size={88} idle goalkeeper={me.position === "GOL"} />
          </div>
          <div className="pb-2">
            <div className="flex items-center gap-3">
              <Ovr value={me.overall} />
              <div>
                <h1 className="font-pixel text-3xl leading-none">{me.nickname}</h1>
                <p className="text-sm text-muted">{positionLabel(me.position)} • {me.age} anos • camisa {me.shirt_number ?? "—"}</p>
              </div>
            </div>
            <div className="mt-4 grid max-w-md gap-2">
              <Bar label={`Nível ${me.level}`} right={`${me.xp}/${need} XP`} value={me.xp} max={need} color="var(--gold)" />
              <Bar label="Condição física" right={`${me.condition}%`} value={me.condition} color="var(--grass)" />
            </div>
            {me.attr_points > 0 && (
              <Link href="/jogo/jogador" className="chip mt-3 bg-gold text-ink">+{me.attr_points} pontos para distribuir</Link>
            )}
          </div>
          {club ? (
            <Link href="/jogo/clube" className="flex items-center gap-3 rounded-md border-2 border-line bg-bg2/90 p-3 sm:flex-col sm:text-center">
              <Crest club={club} size={56} />
              <div>
                <p className="font-pixel">{club.short_name}</p>
                <p className="text-xs text-muted">{division?.name ?? "Fora das séries"}</p>
              </div>
            </Link>
          ) : (
            <Link href="/jogo/clube" className="btn btn-gold">Encontrar clube</Link>
          )}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Próxima partida */}
        <section className="panel p-5 lg:col-span-2">
          <h2 className="font-pixel mb-3 flex items-center gap-2 text-xl"><Trophy size={18} className="text-gold" /> Próxima partida</h2>
          {season?.status === "andamento" && club ? <NextMatch clubId={club.id} seasonId={season.id} /> : (
            <div className="rounded-md border-2 border-dashed border-line p-4 text-sm text-muted">
              {season?.status === "pre"
                ? <>Pré-temporada {season.year}. A tabela das séries será sorteada quando a turma estiver pronta — enquanto isso, treine e monte seu clube.</>
                : club ? "Sem partidas marcadas." : "Entre em um clube para disputar as séries."}
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Mini label="Popularidade" value={me.popularity} />
            <Mini label="Respeito" value={me.respect} />
            <Mini label="Prestígio" value={me.prestige} />
            <Mini label="Valor" text={me.career === "treinador" ? brl(me.money ?? 0) : marketLabel(me.market_value)} />
          </div>
        </section>

        {/* Situação */}
        <section className="panel space-y-3 p-5">
          <h2 className="font-pixel text-xl">Pendências</h2>
          <Link href="/jogo/vida" className="flex items-center justify-between rounded-md border-2 border-line bg-bg2 p-3 hover:border-line2">
            <span className="flex items-center gap-2 text-sm"><Dumbbell size={16} className="text-grass" /> Treinos de hoje</span>
            <span className="font-jersey text-2xl">{trainedToday}/3</span>
          </Link>
          {me.career !== "treinador" && club && (
            <Link href="/jogo/ct/racha" className="flex items-center justify-between rounded-md border-2 border-line bg-bg2 p-3 hover:border-line2">
              <span className="flex items-center gap-2 text-sm"><Gamepad2 size={16} className="text-gold" /> Racha com o time (FUT7)</span>
              <span className="text-xs text-muted">XP e entrosamento</span>
            </Link>
          )}
          {pending > 0 && (
            <Link href="/jogo/ct/gestao" className="flex items-center justify-between rounded-md border-2 border-gold bg-gold/10 p-3">
              <span className="text-sm">Pedidos para entrar no clube</span><span className="font-jersey text-2xl text-gold">{pending}</span>
            </Link>
          )}
          {club && coach && (
            <div className="flex items-center gap-3 rounded-md border-2 border-line bg-bg2 p-3">
              <PixelPlayer estilo="novo" appearance={coach.appearance} kit={{ primary: "#2b2f3a", secondary: "#e5e5e5", pattern: "liso", shorts: "#2b2f3a", socks: "#2b2f3a", trim: "#e5e5e5" }} size={22} shadow={false} />
              <div className="text-sm">
                <p className="font-semibold">{coach.name}</p>
                <p className="text-xs text-muted">Treinador {coach.is_ai ? "IA" : "humano"} • {COACH_PERSONALITIES[coach.personality]}</p>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-pixel mb-3 flex items-center gap-2 text-xl"><MessagesSquare size={18} className="text-blue" /> Vestiário</h2>
          {!club ? <Empty>Entre num clube para ver o vestiário.</Empty> : msgs.length === 0 ? <Empty>Nenhuma mensagem ainda.</Empty> : (
            <ul className="space-y-2">
              {msgs.map((m) => (
                <li key={m.id} className="rounded-md bg-bg2 px-3 py-2 text-sm"><span className="text-muted">{m.kind === "sistema" ? "📣 " : ""}</span>{m.body}</li>
              ))}
            </ul>
          )}
          {club && <Link href="/jogo/ct/vestiario" className="mt-3 inline-block text-sm font-semibold text-blue underline">Abrir vestiário</Link>}
        </section>
        <section className="panel p-5">
          <h2 className="font-pixel mb-3 flex items-center gap-2 text-xl"><Newspaper size={18} className="text-orange" /> Notícias</h2>
          <ul className="space-y-3">
            {news.map((n) => (
              <li key={n.id} className="border-l-4 border-orange pl-3">
                <p className="font-semibold">{n.title}</p>
                {n.body && <p className="line-clamp-2 text-sm text-muted">{n.body}</p>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Mini({ label, value, text }: { label: string; value?: number; text?: string }) {
  return (
    <div className="rounded-md border-2 border-line bg-bg2 p-3">
      <p className="text-[11px] uppercase tracking-wider text-muted">{label}</p>
      <p className="font-jersey text-3xl leading-tight">{text ?? value}</p>
    </div>
  );
}
