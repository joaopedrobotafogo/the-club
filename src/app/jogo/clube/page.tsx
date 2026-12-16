"use client";
import Link from "next/link";
import { useState } from "react";
import { Shirt, ShieldPlus, Pencil, LogOut, Megaphone, UserCog, LayoutGrid } from "lucide-react";
import { useGame } from "@/components/layout/GameProvider";
import { ClubHeader, KitsRow, Squad, Staff, useClub } from "@/components/club/ClubView";
import { Toast } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import { JoinOrFound } from "@/components/club/JoinOrFound";
import { InviteButton } from "@/components/club/InviteButton";

export default function MeuClube() {
  const { me, club } = useGame();
  if (!me) return null;
  return club ? <ComClube /> : <SemClube />;
}

function ComClube() {
  const { me, club, myRoles, coach, refresh } = useGame();
  const { data, reload } = useClub(club?.id);
  const [tab, setTab] = useState<"elenco" | "comando" | "uniformes" | "historia">("elenco");
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  if (!data || !me) return <p className="text-muted">Carregando clube…</p>;
  const isBoard = myRoles.includes("presidente") || myRoles.includes("diretor");
  const isUserClub = data.club.kind === "usuario";
  const iAmCoach = coach && !coach.is_ai && coach.player_id === me.id;

  async function call(fn: string, args: Record<string, unknown>, ok: string) {
    const { error } = await supabase().rpc(fn, args);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: ok }); await refresh(); await reload();
  }

  return (
    <div className="space-y-5">
      <ClubHeader d={data} actions={isBoard && isUserClub ? (
        <div className="grid w-full grid-cols-3 gap-2.5 sm:w-44 sm:grid-cols-1">
          {(isBoard || iAmCoach) && isUserClub && <InviteButton />}
          <Link href="/jogo/clube/editar" className="btn btn-ghost text-sm"><Pencil size={16} /> Editar</Link>
          <Link href="/jogo/clube/escudo" className="btn btn-ghost text-sm"><ShieldPlus size={16} /> Escudo</Link>
          <Link href="/jogo/clube/uniformes" className="btn btn-ghost text-sm"><Shirt size={16} /> Uniformes</Link>
        </div>
      ) : undefined} />

      <section className="panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div>
          <h2 className="title-caps text-lg">{{ elenco: "Elenco do clube", comando: "Comando", uniformes: "Uniformes", historia: "História" }[tab]}</h2>
          <p className="text-sm text-muted">{data.players.length} jogadores • {data.players.filter((p) => p.user_id).length} humanos</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted"><LayoutGrid size={14} /> Formação {data.club.formation}</p>
        </div>
        <div className="flex gap-2 overflow-x-auto">
          {([["elenco", "Elenco"], ["comando", "Comando"], ["uniformes", "Uniformes"], ["historia", "História"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`tab shrink-0 ${tab === k ? "tab-on" : ""}`}>{l}</button>
          ))}
        </div>
      </section>

      {tab === "elenco" && (
        <section className="panel p-4 sm:p-5">
          <h2 className="title-caps mb-4 text-lg">Cards do elenco</h2>
          <Squad d={data} meId={me.id} />
        </section>
      )}

      {tab === "comando" && (
        <section className="panel space-y-4 p-5">
          <Staff d={data} />
          {isUserClub && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              {!iAmCoach && coach?.is_ai && (
                <button className="btn btn-blue text-sm" onClick={() => call("become_coach", { p_club: data.club.id }, "Você é o novo treinador-jogador!")}>
                  <Megaphone size={16} /> Assumir como treinador
                </button>
              )}
              {iAmCoach && (
                <button className="btn btn-ghost text-sm" onClick={() => call("leave_coach", { p_replace_with_ai: true }, "Você deixou o cargo. Um treinador IA assumiu.")}>
                  Deixar o cargo de treinador
                </button>
              )}
              {(isBoard || iAmCoach) && <Link href="/jogo/ct/gestao" className="btn btn-ghost text-sm"><UserCog size={16} /> Cargos e pedidos</Link>}
              <button className="btn btn-red ml-auto text-sm" onClick={() => {
                if (confirm(`Sair do ${data.club.name}? Seus cargos ficam vagos.`)) call("leave_club", {}, "Você saiu do clube.");
              }}><LogOut size={16} /> Sair do clube</button>
            </div>
          )}
          <p className="text-xs text-muted">Regras: o presidente pode fazer tudo no clube, inclusive ser o treinador. Se o treinador humano sair, um treinador IA assume na hora.</p>
        </section>
      )}

      {tab === "uniformes" && (
        <section className="panel p-5">
          <KitsRow d={data} />
          {isBoard && isUserClub && <Link href="/jogo/clube/uniformes" className="btn btn-green mt-4 text-sm"><Shirt size={16} /> Abrir editor de uniformes</Link>}
        </section>
      )}

      {tab === "historia" && (
        <section className="panel grid gap-4 p-5 md:grid-cols-2">
          <div><p className="label mb-1">História</p><p className="whitespace-pre-line text-sm">{data.club.history || "Ainda sem história escrita."}</p></div>
          <div><p className="label mb-1">Filosofia de jogo</p><p className="whitespace-pre-line text-sm">{data.club.philosophy || "—"}</p></div>
        </section>
      )}
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function SemClube() {
  return <JoinOrFound />;
}
