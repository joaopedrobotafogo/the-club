// Página inicial: uma partida do jogo rolando sozinha no fundo (times e momento sorteados a cada visita), a logo e a entrada da carreira.
import Link from "next/link";
import { LogoHero } from "@/components/ui/Logo";
import { ProximaPartida } from "./ProximaPartida";
import "./landing.css";

// ícones em pixel: cada letra é um quadradinho
const COR: Record<string, string> = { k: "#160a04", y: "#ffc726", l: "#ffeb94", o: "#c25f06", w: "#ffffff", b: "#8a3a04" };
const CAMISA = ["..kkk..kkk..", ".kyykkkkyyk.", "kylyykkyyyyk", "klyyyyyyyyok", "kyykyyyyykok", ".kkkywwyokk.", "..klywwyok..", "..klywwyok..", "..klywwyok..", "..klyyyyok..", "..kooooook..", "..kkkkkkkk.."];
const ESCUDO = [".kkkkkkkkkk.", "kllllllllllk", "klyyywwyyyok", "klyyywwyyyok", "klwwwwwwwwok", "klwwwwwwwwok", "klyyywwyyyok", "klyyywwyyyok", ".klyywwyyok.", "..klywwyok..", "...kloook...", "....kkkk...."];
const TACA = ["..kkkkkkkk..", ".kkllyyyokk.", "kykklyyyokyk", "kykklyyyokyk", "kykklyyyokyk", ".kkklyyyokk.", "...klyyok...", "....klok....", "....kyok....", "...klyyok...", "..kbbbbbbk..", "..kkkkkkkk.."];
const CIDADE = ["kkkkkkk.....", "klyyyyk.....", "klbybyk.....", "klyyyykkkkkk", "klbybykwwwwk", "klyyyykwbwbk", "klbybykwwwwk", "klyyyykwbwbk", "klbybykwwwwk", "klyyyykwwbwk", "kooookkwwbwk", "kkkkkkkkkkkk"];
const INFOS: [string, string, string[]][] = [
  ["Crie seu jogador", "Treine e evolua a cada partida", CAMISA],
  ["Monte seu clube", "Chame os amigos para o elenco", ESCUDO],
  ["Jogue o campeonato", "Quatro séries e as copas", TACA],
  ["Viva a cidade", "Casa, praia, cassino e futsal", CIDADE],
];

export function Landing() {
  return (
    <main className="lp">
      <iframe className="lp-jogo" src="/pixel-fut/index.html?fundo=1" title="Partida de fundo" tabIndex={-1} aria-hidden />
      <div className="lp-centro">
        <h1 className="lp-logo"><LogoHero className="!max-w-none" /></h1>
        <p className="lp-frase">Seu jogador, seu clube e seus amigos no mesmo campeonato.</p>
        {/* com a conta aberta cai na carreira; sem conta, o proxy leva para /entrar, que também oferece criar conta */}
        <Link href="/jogo" prefetch={false} className="lp-botao"><span>Entrar na carreira<Pixel g={["k.....", "kkk...", "kkkkk.", "kkkkkk", "kkkkk.", "kkk...", "k....."]} cor="#052614" /></span></Link>
        <ProximaPartida />
      </div>
      <ul className="lp-infos">
        {INFOS.map(([titulo, texto, g]) => <li key={titulo}><Pixel g={g} /><div><h2>{titulo}</h2><p>{texto}</p></div></li>)}
      </ul>
    </main>
  );
}

function Pixel({ g, cor }: { g: string[]; cor?: string }) {
  return (
    <svg viewBox={`0 0 ${g[0].length} ${g.length}`} shapeRendering="crispEdges" aria-hidden>
      {g.flatMap((l, y) => [...l].map((c, x) => c !== "." && <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={cor ?? COR[c]} />))}
    </svg>
  );
}
