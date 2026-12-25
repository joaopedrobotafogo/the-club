// Página inicial: uma partida do jogo rolando sozinha no fundo (times e momento sorteados a cada visita), a logo e a entrada da carreira.
import Link from "next/link";
import { LogoHero } from "@/components/ui/Logo";
import "./landing.css";

export function Landing() {
  return (
    <main className="lp">
      <iframe className="lp-jogo" src="/pixel-fut/index.html?fundo=1" title="Partida de fundo" tabIndex={-1} aria-hidden />
      <div className="lp-escuro" aria-hidden />
      <div className="lp-centro">
        <h1 className="lp-logo"><LogoHero className="!max-w-none" /></h1>
        {/* com a conta aberta cai na carreira; sem conta, o proxy leva para /entrar, que também oferece criar conta */}
        <Link href="/jogo" prefetch={false} className="btn btn-gold lp-cta">Entrar na carreira</Link>
      </div>
    </main>
  );
}
