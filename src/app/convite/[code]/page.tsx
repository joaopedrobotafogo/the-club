"use client";
// Link de convite do clube: mostra o clube e leva a pessoa para criar a conta/personagem e entrar direto.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { Crest } from "@/components/club/Crest";
import { Logo } from "@/components/ui/Logo";
import { errMsg, supabase } from "@/lib/supabase/client";
import type { ClubLite } from "@/lib/game/match";

type Info = ClubLite & { city: string | null; division: string | null; humans: number; president: string | null };

export default function Convite({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const [info, setInfo] = useState<Info | null | undefined>(undefined);
  const [state, setState] = useState<"anon" | "semjogador" | "pronto" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    localStorage.setItem("convite", code);
    const sb = supabase();
    void sb.rpc("invite_info", { p_code: code }).then(({ data }) => setInfo((data as Info) ?? null));
    void sb.auth.getUser().then(async ({ data }) => {
      if (!data.user) return setState("anon");
      // leva a conta para o save do clube convidado
      const { data: act } = await sb.rpc("invite_activate", { p_code: code });
      setState((act as { has_player?: boolean } | null)?.has_player ? "pronto" : "semjogador");
    });
  }, [code]);
  async function join() {
    const { error } = await supabase().rpc("join_by_invite", { p_code: code });
    if (error) return setErr(errMsg(error));
    localStorage.removeItem("convite");
    router.replace("/jogo/clube");
  }
  return (
    <div className="sky grid min-h-dvh place-items-center p-4">
      <div className="panel w-full max-w-md p-6 text-center">
        <div className="mx-auto w-40"><Logo /></div>
        {info === undefined ? <p className="mt-6 text-muted">Abrindo convite…</p> : info === null ? (
          <><p className="font-pixel mt-6 text-2xl text-red">Convite inválido</p><p className="mt-1 text-sm text-muted">O clube pode ter trocado o link. Peça um novo para o seu amigo.</p></>
        ) : (
          <>
            <p className="mt-5 text-sm text-muted">Você foi convidado para jogar no</p>
            <div className="mt-3 flex justify-center"><Crest club={info} size={84} /></div>
            <p className="font-pixel mt-2 text-3xl">{info.name}</p>
            <p className="text-xs text-muted">{[info.city, info.division, `${info.humans} amigo(s)`, info.president ? `presidente ${info.president}` : null].filter(Boolean).join(" • ")}</p>
            {err && <p className="mt-3 rounded bg-red/15 p-2 text-sm text-red">{err}</p>}
            <div className="mt-5 grid gap-2">
              {state === "anon" && <><Link href="/cadastro" className="btn btn-gold">Criar conta e entrar no clube</Link><Link href="/entrar" className="btn btn-ghost">Já tenho conta</Link></>}
              {state === "semjogador" && <Link href="/jogo/criar-jogador" className="btn btn-gold">Criar meu jogador e entrar</Link>}
              {state === "pronto" && <button className="btn btn-gold" onClick={join}>Entrar no {info.short_name}</button>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
