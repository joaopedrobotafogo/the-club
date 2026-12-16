"use client";
// Página inicial: a história é contada por uma cena 3D fixa (src/lib/landing) que acompanha a rolagem.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Logo, LogoHero } from "@/components/ui/Logo";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { HAIR_COLORS, HAIR_STYLES, SKINS, type KitDesign } from "@/lib/game/pixel";
import { corVisitante } from "@/lib/landing/shapes";
import type { Engine } from "@/lib/landing/engine";
import { Galeria } from "./Galeria";
import { Cobranca } from "./Cobranca";
import "./landing.css";

const KITS: { nome: string; kit: KitDesign }[] = [
  { nome: "Vermelho e preto", kit: { primary: "#d3122f", secondary: "#15151c", pattern: "listras_h", shorts: "#ffffff", socks: "#15151c", trim: "#ffffff" } },
  { nome: "Preto e branco", kit: { primary: "#1b1b22", secondary: "#ffffff", pattern: "listras_v", shorts: "#1b1b22", socks: "#ffffff", trim: "#ffffff" } },
  { nome: "Verde e branco", kit: { primary: "#0b7a45", secondary: "#ffffff", pattern: "liso", shorts: "#ffffff", socks: "#0b7a45", trim: "#ffffff" } },
  { nome: "Azul e branco", kit: { primary: "#1f5fd6", secondary: "#ffffff", pattern: "faixa_peito", accent: "#1f5fd6", shorts: "#ffffff", socks: "#1f5fd6", trim: "#ffffff" } },
  { nome: "Amarelo e preto", kit: { primary: "#ffc61a", secondary: "#17171d", pattern: "faixa_diagonal", shorts: "#17171d", socks: "#ffc61a", trim: "#17171d" } },
  { nome: "Grená e verde", kit: { primary: "#8a1c3c", secondary: "#0b6e3d", accent: "#ffffff", pattern: "tricolor_v", shorts: "#ffffff", socks: "#ffffff", trim: "#ffffff" } },
];
const BOOTS = "#ffcc00";
const LUGARES = ["Clubgram, a rede social do elenco", "ClubBank, com Pix entre amigos", "ClubShop, para gastar o salário", "Clubfy, a rádio do carro"];

export function Landing() {
  const canvas = useRef<HTMLCanvasElement>(null), engine = useRef<Engine | null>(null), root = useRef<HTMLElement>(null);
  const [estado, setEstado] = useState<"carregando" | "pronto" | "sem3d">("carregando");
  const [placar, setPlacar] = useState<[number, number]>([0, 0]);
  const [rolou, setRolou] = useState(false);
  const [skin, setSkin] = useState(3), [hair, setHair] = useState("afro"), [hairColor, setHairColor] = useState(0), [kitI, setKitI] = useState(0);
  const look = useMemo(() => ({ app: { skin, hair, hairColor, boots: BOOTS }, kit: KITS[kitI].kit }), [skin, hair, hairColor, kitI]);
  const lookRef = useRef(look);

  useEffect(() => {
    let vivo = true;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = root.current!, cenas = [...el.querySelectorAll<HTMLElement>("[data-cena]")], tampa = el.querySelector<HTMLElement>("[data-tampa]"), heroTxt = el.querySelector<HTMLElement>(".lp-hero-txt");
    const medir = () => {
      const vh = window.innerHeight; let s = 0;
      // cada cena troca enquanto a próxima seção sobe pela tela
      cenas.forEach((c, i) => { const k = (vh * 0.98 - c.getBoundingClientRect().top) / (vh * 0.95); if (i && k > 0) s = i - 1 + Math.min(1, k); });
      engine.current?.setStage(s);
      heroTxt?.style.setProperty("opacity", String(Math.max(0, 1 - window.scrollY / (vh * 0.3))));
      setRolou(window.scrollY > vh * 0.55);
      if (tampa) { const r = tampa.getBoundingClientRect(); engine.current?.setPaused(r.top <= 0 && r.bottom >= vh); }
    };
    import("@/lib/landing/engine").then(({ createEngine }) => {
      if (!vivo || !canvas.current) return;
      engine.current = createEngine(canvas.current, lookRef.current, { reduce, onReady: () => setEstado("pronto"), onPlacar: setPlacar });
      medir();
    }).catch((e) => { console.error(e); if (vivo) setEstado("sem3d"); });
    window.addEventListener("scroll", medir, { passive: true }); window.addEventListener("resize", medir);
    // textos entram um a um quando a seção aparece
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("lp-on"); io.unobserve(e.target); } }), { threshold: 0.25 });
    el.classList.add("lp-js");
    el.querySelectorAll(".lp-in").forEach((n) => io.observe(n));
    return () => { vivo = false; window.removeEventListener("scroll", medir); window.removeEventListener("resize", medir); io.disconnect(); engine.current?.dispose(); engine.current = null; };
  }, []);

  useEffect(() => { if (lookRef.current !== look) { lookRef.current = look; engine.current?.setLook(look); } }, [look]);
  const chutar = useCallback((x: number, y: number, gol: boolean) => engine.current?.chutar(x, y, gol), []);

  return (
    <main ref={root} className={`lp ${estado === "carregando" ? "is-espera" : ""}`}>
      <canvas ref={canvas} className={`lp-canvas ${estado === "pronto" ? "is-on" : ""}`} aria-hidden />

      <header className={`lp-nav ${rolou ? "is-on" : ""}`}>
        <div className="lp-nav-logo"><Logo small /></div>
        <nav className="flex items-center gap-3">
          <Link href="/entrar" className="lp-link">Entrar</Link>
          <Link href="/cadastro" className="btn btn-gold text-sm">Criar conta</Link>
        </nav>
      </header>

      <section data-cena className="lp-hero">
        <h1 className="sr-only">The Club</h1>
        {estado === "sem3d" && <div className="lp-hero-img" aria-hidden><span className="logo-shine w-full max-w-[560px]"><LogoHero /></span></div>}
        {estado === "carregando" && <div className="lp-espera" role="status" aria-label="Carregando"><i /><i /><i /><i /></div>}
        <div className="lp-hero-txt">
          <p className="lp-statement">Seu jogador, seu clube e seus amigos no mesmo campeonato.</p>
          <Link href="/cadastro" className="btn btn-gold lp-cta">Começar carreira</Link>
        </div>
      </section>

      <section data-cena className="lp-cena">
        <div className="lp-fix"><div className="lp-txt lp-in">
          <h2 className="font-pixel lp-h">Crie seu craque</h2>
          <p className="lp-p">Escolha o rosto, a posição e o estilo de jogo. Cada treino e cada partida fazem ele evoluir. Comece por aqui:</p>
          {estado === "sem3d" && <PixelPlayer appearance={look.app} kit={look.kit} size={110} idle />}
          <div className="lp-criar">
            <Grupo nome="Pele">{SKINS.map((c, i) => <Cor key={c} c={c} on={i === skin} nome={`Pele ${i + 1}`} set={() => setSkin(i)} />)}</Grupo>
            <Grupo nome="Uniforme">{KITS.map((k, i) => <Cor key={k.nome} c={k.kit.primary} d={k.kit.secondary} on={i === kitI} nome={k.nome} set={() => setKitI(i)} />)}</Grupo>
            <Grupo nome="Cor do cabelo">{HAIR_COLORS.map((c, i) => <Cor key={c} c={c} on={i === hairColor} nome={`Cabelo ${i + 1}`} set={() => setHairColor(i)} />)}</Grupo>
            <Grupo nome="Cabelo">
              <button type="button" className="lp-seta" aria-label="Cabelo anterior" onClick={() => setHair(passo(hair, -1))}>‹</button>
              <span className="lp-valor" aria-live="polite">{HAIR_STYLES.find((h) => h.id === hair)?.label}</span>
              <button type="button" className="lp-seta" aria-label="Próximo cabelo" onClick={() => setHair(passo(hair, 1))}>›</button>
            </Grupo>
          </div>
        </div></div>
      </section>

      <section data-cena className="lp-cena">
        <div className="lp-fix"><div className="lp-txt lp-in">
          <h2 className="font-pixel lp-h">Funde seu clube</h2>
          <p className="lp-p">Desenhe o escudo e os uniformes, escolha a série e chame os amigos para o elenco. A arquibancada já está com as suas cores.</p>
          {estado !== "sem3d" && <p className="lp-jogo"><i style={{ background: look.kit.primary }} />Seu clube <b key={placar.join()}>{placar[0]} x {placar[1]}</b> Visitante<i style={{ background: corVisitante(look.kit) }} /></p>}
          <p className="lp-p">Presidente cuida do dinheiro. Técnico monta o time. Todo mundo briga pela vaga.</p>
        </div></div>
      </section>

      <section data-cena className="lp-cena lp-longa">
        <div className="lp-fix"><div className="lp-txt lp-in">
          <h2 className="font-pixel lp-h">Decida o lance</h2>
          <Cobranca chutar={chutar} />
        </div></div>
      </section>

      <section data-cena className="lp-cena">
        <div className="lp-fix"><div className="lp-txt lp-in">
          <h2 className="font-pixel lp-h">Viva fora do campo</h2>
          <p className="lp-p">A cidade é aberta: pagode, balada, cassino, praia e futsal na praça, com seus amigos andando pela mesma rua. No bolso, o celular do jogador:</p>
          <ul className="lp-lista">{LUGARES.map((l) => <li key={l}>{l}</li>)}</ul>
        </div></div>
      </section>

      <section data-cena className="lp-cena">
        <div className="lp-fix"><div className="lp-txt lp-in">
          <h2 className="font-pixel lp-h">Levante a taça</h2>
          <p className="lp-p">Quatro séries com 15 clubes cada. Três sobem, três caem.</p>
          <p className="lp-p">No meio da semana tem Copa do Brasil, Libertadores e Sul-Americana. Títulos e artilharia ficam na história do seu clube.</p>
        </div></div>
      </section>

      <div data-tampa><Galeria kit={look.kit} app={look.app} /></div>

      <section data-cena className="lp-hero lp-fim">
        <div className="lp-hero-txt lp-in">
          <h2 className="font-pixel lp-h">O elenco tem uma vaga</h2>
          <Link href="/cadastro" className="btn btn-gold lp-cta">Começar carreira</Link>
          <p className="lp-p">Já joga? <Link href="/entrar" className="lp-link">Entrar na conta</Link></p>
        </div>
      </section>
    </main>
  );
}

function passo(h: string, d: number) { const n = HAIR_STYLES.length, i = HAIR_STYLES.findIndex((x) => x.id === h); return HAIR_STYLES[(i + d + n) % n].id; }
function Grupo({ nome, children }: { nome: string; children: React.ReactNode }) {
  return <div role="group" aria-label={nome}><p className="lp-rotulo">{nome}</p><div className="lp-opcoes">{children}</div></div>;
}
function Cor({ c, d, on, nome, set }: { c: string; d?: string; on: boolean; nome: string; set: () => void }) {
  return <button type="button" aria-label={nome} title={nome} aria-pressed={on} onClick={set} className="lp-cor" style={{ background: d ? `linear-gradient(90deg, ${c} 50%, ${d} 50%)` : c }} />;
}
