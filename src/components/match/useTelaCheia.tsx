"use client";
// Tela cheia da partida. O iPhone não deixa um site usar a tela cheia do navegador: lá o jogo cobre a
// página inteira por cima do site (aberto pelo ícone da tela de início, fica sem barra nenhuma).
import { useCallback, useEffect, useState, type RefObject } from "react";

type ComWebkit = HTMLIFrameElement & { webkitRequestFullscreen?: () => void };

export function useTelaCheia(frame: RefObject<HTMLIFrameElement | null>) {
  const [cheia, setCheia] = useState(false);
  const abrir = useCallback(() => {
    const el = frame.current as ComWebkit | null;
    if (!el) return;
    if (el.requestFullscreen) void el.requestFullscreen().catch(() => setCheia(true));
    else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    else setCheia(true);
    el.focus();
  }, [frame]);
  const cobrir = useCallback(() => setCheia(true), []);   // cobre a página sem pedir a tela cheia do navegador
  useEffect(() => {   // a página não rola por baixo
    if (!cheia) return;
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = o; };
  }, [cheia]);
  // à esquerda, entre o placar e o direcional: não cobre nenhum botão do jogo
  const sair = cheia ? (
    <button type="button" onClick={() => { setCheia(false); frame.current?.focus(); }} aria-label="Sair da tela cheia"
      className="btn btn-ghost fixed z-[81] !min-h-10 !px-3 text-xs opacity-80" style={{ top: "30%", left: "calc(8px + env(safe-area-inset-left))" }}>✕ Sair</button>
  ) : null;
  const descobrir = useCallback(() => setCheia(false), []);
  return { abrir, cobrir, descobrir, cheia, sair, classe: cheia ? "fixed inset-0 z-[80] block h-dvh w-full border-0 bg-ink" : "block aspect-[16/9] w-full border-0 bg-ink" };
}
