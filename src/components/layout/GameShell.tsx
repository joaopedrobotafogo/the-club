"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  Home, User, Shield, Swords, ArrowLeftRight, Trophy, BarChart3, Newspaper, ScrollText, Menu, X, LogOut, Moon, Bell, ShieldCheck, Save, Leaf } from "lucide-react";
import { useGame, homeKit } from "./GameProvider";
import { Crest } from "@/components/club/Crest";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Logo } from "@/components/ui/Logo";
import { supabase } from "@/lib/supabase/client";
import { mudaLeve, useLeve } from "@/lib/leve";
import { xpToNext } from "@/lib/game/attributes";
import { GameCalendar } from "@/components/game/GameCalendar";
import { SalaWatcher } from "@/components/game/SalaWatcher";
import { DayNews } from "@/components/game/DayNews";
import { TrophyWatcher } from "@/components/game/TrophyCutscene";
import { PremioWatcher } from "@/components/game/PremioCutscene";

export const NAV = [
  { href: "/jogo", label: "Início", icon: Home },
  { href: "/jogo/vida", label: "Vida", icon: Moon },
  { href: "/jogo/jogador", label: "Meu jogador", icon: User },
  { href: "/jogo/clube", label: "Meu clube", icon: Shield },
  { href: "/jogo/partidas", label: "Partidas", icon: Swords },
  { href: "/jogo/mercado", label: "Mercado", icon: ArrowLeftRight },
  { href: "/jogo/competicoes", label: "Competições", icon: Trophy },
  { href: "/jogo/estatisticas", label: "Estatísticas", icon: BarChart3 },
  { href: "/jogo/noticias", label: "Notícias", icon: Newspaper },
  { href: "/jogo/historico", label: "Histórico", icon: ScrollText },
];
/** liga e desliga o gráfico leve (cidade, partida e telas) */
function BotaoLeve({ className, size }: { className: string; size: number }) {
  const leve = useLeve();
  return (
    <button onClick={() => mudaLeve(!leve)} aria-pressed={leve} className={className} title="Menos efeitos e 30 quadros por segundo, para PC ou celular fraco">
      <Leaf size={size} className={leve ? "text-grass" : ""} /> <span>Gráfico leve: <b className={leve ? "text-grass" : "text-muted"}>{leve ? "ligado" : "desligado"}</b></span>
    </button>
  );
}
const noSub = () => () => {};
const inFrame = () => { try { return window.self !== window.top; } catch { return true; } };
const MOBILE = ["/jogo", "/jogo/vida", "/jogo/jogador", "/jogo/clube", "/jogo/partidas"];

export function GameShell({ children }: { children: React.ReactNode }) {
  const { loading, user, me, club, division, kits, world } = useGame();
  const path = usePathname();
  const router = useRouter();
  const [campeao, setCampeao] = useState(false);   // cena de campeão aberta: a premiação espera
  const [more, setMore] = useState(false);
  // prédio do CT aberto por cima do mapa: só a página, sem menu
  const embed = useSyncExternalStore(noSub, inFrame, () => false);
  useEffect(() => {
    if (!embed) return;
    // link de volta pro CT dentro do prédio: fecha o prédio em vez de abrir o mapa dentro dele
    const on = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      if (!a || !a.href) return;
      const u = new URL(a.href, location.href);
      if (u.origin === location.origin && (u.pathname === "/jogo/ct" || u.pathname === "/jogo/vida" || u.pathname === "/jogo")) {
        e.preventDefault(); e.stopPropagation();
        window.parent.postMessage({ type: "theclub:fechar-ct" }, location.origin);
      }
    };
    document.addEventListener("click", on, true);
    return () => document.removeEventListener("click", on, true);
  }, [embed]);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/entrar");
    else if (!me && !world && path !== "/jogo/saves") router.replace("/jogo/saves");   // sem save: escolhe/cria um
    else if (!me && path !== "/jogo/criar-jogador" && path !== "/jogo/saves") router.replace("/jogo/criar-jogador");
  }, [loading, user, me, world, path, router]);

  if (loading || !user) return <Loading />;
  if (!me && (path === "/jogo/criar-jogador" || path === "/jogo/saves")) return <div className="sky min-h-dvh">{children}</div>;
  if (!me) return <Loading />;
  if (embed) return <div className="sky min-h-dvh"><main className="mx-auto max-w-6xl px-3 pb-10 pt-4">{children}</main></div>;

  const active = (h: string) => (h === "/jogo" ? path === "/jogo" : path === h || path.startsWith(h + "/") || (h === "/jogo/competicoes" && path.startsWith("/jogo/clubes/")));
  const kit = homeKit(kits);
  const semRemontar = path === "/jogo/vida" || path === "/jogo/ct" || path.startsWith("/jogo/partidas/");

  async function logout() {
    await supabase().auth.signOut();
    router.replace("/");
  }

  return (
    <div className="sky min-h-dvh lg:flex">
      {/* Barra lateral (PC) */}
      <aside className="shell-side sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-[#151f33]/90 backdrop-blur lg:flex">
        <div className="flex justify-center px-5 pb-5 pt-6"><Logo /></div>
        <Link href="/jogo/jogador" className="panel mx-4 mb-5 block p-3 transition hover:border-line2">
          <div className="flex items-center gap-3">
            <PixelPlayer estilo="novo" appearance={me.appearance} kit={kit} size={34} shadow={false} goalkeeper={me.position === "GOL"} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold">{me.nickname}</p>
              <p className="whitespace-nowrap text-xs text-muted">{me.position} • OVR {me.overall} • Nv {me.level}</p>
            </div>
            <ShieldCheck size={18} className="self-start text-gold" />
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-black/40">
            <span className="block h-full rounded-full bg-grass" style={{ width: `${Math.min(100, (me.xp / Math.max(1, xpToNext(me.level))) * 100)}%` }} />
          </div>
        </Link>
        <nav className="flex-1 space-y-1 overflow-y-auto px-4 pb-3">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href}
              className={`nav-item flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] transition ${active(n.href) ? "nav-on bg-grass font-semibold text-[#062612] shadow-[0_8px_20px_-10px_#3cc463]" : "text-chalk/80 hover:bg-white/5 hover:text-chalk"}`}>
              <n.icon size={19} strokeWidth={active(n.href) ? 2.4 : 1.8} /> {n.label}
            </Link>
          ))}
        </nav>
        <Link href="/jogo/saves" className={`flex items-center gap-3 border-t border-line px-7 py-3 text-[14px] hover:bg-white/5 ${active("/jogo/saves") ? "text-gold" : "text-chalk/80"}`} title="Trocar de save">
          <Save size={18} /> <span className="min-w-0 flex-1"><span className="block text-[11px] text-muted">Save</span><span className="block truncate">{world?.name ?? "Mundo 1"}</span></span>
        </Link>
        <BotaoLeve className="flex items-center gap-3 border-t border-line px-7 py-3 text-[14px] text-chalk/80 hover:bg-white/5 hover:text-chalk" size={18} />
        <button onClick={logout} className="flex items-center gap-3 border-t border-line px-7 py-4 text-[15px] text-chalk/80 hover:bg-white/5 hover:text-chalk">
          <LogOut size={18} /> Sair
        </button>
        <p className="border-t border-line px-5 py-3 text-center text-[11px] text-muted">Feito por Botafogo e Guilherme</p>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Topo */}
        <header className="shell-top baixa-some sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-[#131c2f]/85 px-4 py-2.5 backdrop-blur lg:px-8">
          <div className="lg:hidden"><Logo small /></div>
          {club ? (
            <Link href="/jogo/clube" className="ml-auto flex items-center gap-2 lg:ml-0">
              <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-lg border border-line2 bg-white/5"><Crest club={club} size={32} /></span>
              <div className="leading-tight">
                <p className="text-[15px] font-semibold">{club.short_name}</p>
                <p className="text-[11px] text-muted">{division?.name ?? (club.status === "aguardando" ? "Entra na próxima temporada" : "Fora das séries")}</p>
              </div>
            </Link>
          ) : (
            <Link href="/jogo/clube" className="chip ml-auto bg-gold text-ink lg:ml-0">Sem clube — encontrar um</Link>
          )}
          <div className="ml-auto hidden md:block"><GameCalendar /></div>
          <div className="hidden items-center gap-4 lg:flex">
            <Link href="/jogo/noticias" className="text-muted transition hover:text-chalk" aria-label="Notícias"><Bell size={20} /></Link>
            <Link href="/jogo/jogador" className="grid h-9 w-9 place-items-center rounded-full border border-line2 bg-[#0b1120] text-sm font-semibold" aria-label="Meu jogador">{me.nickname.slice(0, 1).toUpperCase()}</Link>
          </div>
        </header>

        <div className="shell-top baixa-some sticky top-[57px] z-20 border-b border-line bg-[#131c2f]/90 px-4 py-2 backdrop-blur md:hidden"><GameCalendar compact /></div>
        {/* o dia virou: as telas recarregam, menos a cidade e a partida (remontar derrubava a tela cheia do celular) */}
        <main key={semRemontar ? "fixo" : world?.game_date ?? "x"} className="mx-auto max-w-6xl px-4 pb-28 pt-6 lg:px-8 lg:pb-10">{children}</main>
        <SalaWatcher />
        {!path.startsWith("/jogo/partidas/") && <DayNews />}
        <TrophyWatcher onCena={setCampeao} />
        <PremioWatcher espera={campeao} />
      </div>

      {/* Barra inferior (celular) */}
      <nav className="shell-tabbar fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[#151f33]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-6">
          {NAV.filter((n) => MOBILE.includes(n.href)).map((n) => (
            <Link key={n.href} href={n.href} className={`tab-item flex flex-col items-center gap-0.5 py-2 text-[11px] ${active(n.href) ? "tab-item-on text-grass" : "text-muted"}`}>
              <n.icon size={21} /> {n.label.replace("Meu ", "")}
            </Link>
          ))}
          <button onClick={() => setMore(true)} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${more ? "text-grass" : "text-muted"}`}>
            <Menu size={21} /> Mais
          </button>
        </div>
      </nav>

      {more && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setMore(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <div className="panel absolute inset-x-2 bottom-2 p-4 float-in" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-pixel text-lg">Menu</p>
              <button onClick={() => setMore(false)} className="text-muted" aria-label="Fechar"><X /></button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {NAV.filter((n) => !MOBILE.includes(n.href)).map((n) => (
                <Link key={n.href} href={n.href} onClick={() => setMore(false)} className={`flex flex-col items-center gap-1 rounded-xl border p-3 text-xs ${active(n.href) ? "border-grass bg-grass/15 text-grass" : "border-line bg-bg2 text-chalk"}`}>
                  <n.icon size={22} /> {n.label}
                </Link>
              ))}
              <Link href="/jogo/saves" onClick={() => setMore(false)} className="flex flex-col items-center gap-1 rounded-xl border border-line bg-bg2 p-3 text-xs text-chalk">
                <Save size={22} /> Saves
              </Link>
              <BotaoLeve className="flex flex-col items-center gap-1 rounded-xl border border-line bg-bg2 p-3 text-xs text-chalk" size={22} />
              <button onClick={logout} className="flex flex-col items-center gap-1 rounded-xl border border-line bg-bg2 p-3 text-xs text-muted">
                <LogOut size={22} /> Sair
              </button>
            </div>
            <p className="mt-3 text-center text-[11px] text-muted">Feito por Botafogo e Guilherme</p>
          </div>
        </div>
      )}
    </div>
  );
}

function Loading() {
  return (
    <div className="sky grid min-h-dvh place-items-center">
      <div className="text-center">
        <span className="logo-shine">
          <img src="/brand/the-club-logo-600.png" alt="The Club" width={800} height={312} className="h-auto w-[260px]" />
        </span>
        <p className="font-pixel mt-3 text-muted">Carregando<span className="blink">…</span></p>
      </div>
    </div>
  );
}
