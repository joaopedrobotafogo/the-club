"use client";
// A sala do jogo abriu: leva cada um direto pra ela, sem precisar procurar o botão.
// Na cidade (Vida e CT) quem cuida é a própria Cidade, que abre o jogo por cima sem sair da tela cheia.
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { puxarPraSala, useVotacao } from "@/components/game/useVotacao";

export function SalaWatcher() {
  const { v } = useVotacao();
  const path = usePathname();
  const router = useRouter();
  const id = v?.entrar ? v.jogo : null;
  useEffect(() => {
    if (!id || path === "/jogo/vida" || path === "/jogo/ct") return;
    if (puxarPraSala(id) && path !== `/jogo/partidas/${id}`) router.push(`/jogo/partidas/${id}`);
  }, [id, path, router]);
  return null;
}
