"use client";
import Link from "next/link";
import { gameToday } from "@/lib/game/match";
import { useEffect, useState } from "react";
import { Briefcase, GraduationCap, Target, Dumbbell, MessagesSquare, Newspaper, Swords, ChevronRight, HeartPulse } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { Cidade } from "@/components/mundo/Cidade";
import { Empty } from "@/components/ui/bits";
import { supabase } from "@/lib/supabase/client";
import { useFacilities } from "@/lib/pixel/useClubScene";

const PLACES = [
  { id: "treino", area: "academia", href: "/jogo/ct/treino", label: "Academia", icon: Dumbbell, desc: "Força e alongamento. Academia melhor = mais treinos e mais XP." },
  { id: "campo_treino", area: null, href: "/jogo/ct/treino?tipo=campo", label: "Treinos no campo", icon: Target, desc: "Finalização, dribles, passes, faltas, pênaltis, defesa e goleiro. No mapa, cada área do campo é um treino." },
  { id: "personal", area: null, href: "/jogo/ct/treino?tipo=posicao", label: "Personal", icon: GraduationCap, desc: "Aprenda a jogar em outra posição. No mapa, ele fica no meio do campo de treino." },
  { id: "vestiario", area: "vestiario", href: "/jogo/ct/vestiario", label: "Vestiário", icon: MessagesSquare, desc: "Escalação, camisas e resenha. Vestiário melhor = conversa do intervalo mais forte." },
  { id: "gestao", area: "diretoria", href: "/jogo/ct/gestao", label: "Diretoria", icon: Briefcase, desc: "Pedidos, cargos, cofre, salários, metas e obras do CT." },
  { id: "medico", area: "ala_medica", href: "/jogo/ct/medico", label: "Ala médica", icon: HeartPulse, desc: "Tratamento e recuperação. Quanto melhor, mais rápido você volta." },
  { id: "imprensa", area: "imprensa", href: "/jogo/ct/imprensa", label: "Imprensa", icon: Newspaper, desc: "Campanhas e patrocínio (presidente). E a TV: CazéTV, Donos, ge e ESPN." },
  { id: "campo", area: null, href: "/jogo/partidas", label: "Campo", icon: Swords, desc: "Jogos, tabela da rodada e partidas ao vivo." },
];

export default function CT() {
  const { me, club, myRoles } = useGame();
  const live = useLive("jogadores", "clube", "treino");
  const [pending, setPending] = useState(0);
  const [trainedToday, setTrainedToday] = useState(0);
  const isBoard = myRoles.some((r) => ["presidente", "diretor", "treinador"].includes(r));

  useEffect(() => {
    if (!club || !me) return;
    const sb = supabase();
    if (isBoard) sb.from("club_join_requests").select("id", { count: "exact", head: true }).eq("club_id", club.id).eq("status", "pendente").then(({ count }) => setPending(count ?? 0));
    const today = gameToday() ?? new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    sb.from("training_sessions").select("id", { count: "exact", head: true }).eq("player_id", me.id).eq("day", today).then(({ count }) => setTrainedToday(count ?? 0));
  }, [club, me, isBoard, live]);

  const { levels } = useFacilities(club?.id);
  if (!me) return null;
  if (!club) return <Empty>Entre em um clube para conhecer o CT.</Empty>;
  const limit = 3 + (levels.academia >= 3 ? 1 : 0) + (levels.academia >= 5 ? 1 : 0);
  const badge = (id: string) => (id === "gestao" && pending ? pending : (id === "treino" || id === "campo_treino") && trainedToday < limit ? `${limit - trainedToday}` : null);

  return (
    <div className="space-y-4">
      <Cidade inicio="ct" />

      <h2 className="title-caps text-lg">Atalhos do CT</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PLACES.map((pl) => {
          const Icon = pl.icon; const b = badge(pl.id);
          return (
            <Link key={pl.id} href={pl.href} className="panel group flex items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:border-line2">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-md border-2 border-ink bg-gold text-ink"><Icon size={20} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-pixel flex items-center gap-2 text-lg">{pl.label}
                  {b ? <span className="rounded-full bg-red px-2 font-sans text-xs font-bold text-white">{pl.id === "treino" || pl.id === "campo_treino" ? `${b} treino(s) hoje` : b}</span> : null}</p>
                <p className="text-sm text-muted">{pl.desc}</p>
                {pl.area && <p className="mt-0.5 text-xs font-bold text-gold">{"★".repeat(levels[pl.area as keyof typeof levels])}{"☆".repeat(5 - levels[pl.area as keyof typeof levels])} nível {levels[pl.area as keyof typeof levels]}</p>}
              </div>
              <ChevronRight size={18} className="text-muted transition group-hover:translate-x-1" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
