"use client";
// Botõezinhos do canto direito da página inicial: perfil, saves e a janela com as informações do jogo.
import Link from "next/link";
import { useRef, useState } from "react";
import { Pixel } from "./Pixel";

const PERFIL = ["....kkkk....", "...kkkkkk...", "...kkkkkk...", "...kkkkkk...", "...kkkkkk...", "....kkkk....", "............", "..kkkkkkkk..", ".kkkkkkkkkk.", "kkkkkkkkkkkk", "kkkkkkkkkkkk", "kkkkkkkkkkkk"];
const DISQUETE = ["kkkkkkkkkk..", "kkk....k.kk.", "kkk....k.kkk", "kkk....k.kkk", "kkk......kkk", "kkkkkkkkkkkk", "kkkkkkkkkkkk", "kk........kk", "kk.kkkkkk.kk", "kk........kk", "kk.kkkkkk.kk", "kk........kk"];
const INFO = ["....kkkk....", "..kkkkkkkk..", ".kkkk..kkkk.", ".kkkk..kkkk.", "kkkkkkkkkkkk", "kkkk...kkkkk", "kkkkk..kkkkk", "kkkkk..kkkkk", ".kkkk..kkkk.", ".kkk....kkk.", "..kkkkkkkk..", "....kkkk...."];

const JOGO = [
  "Você cria um jogador ou um técnico e vive a carreira dele: treina, joga, muda de clube e sobe de série.",
  "Em campo, cada pessoa controla só o próprio jogador. Os amigos podem jogar a mesma partida.",
  "Cada save é um mundo com temporada própria. Você pode ter até 5 e chamar os amigos pelo código.",
];
// os mesmos comandos da tela de controles da partida (jogo-pixel/src/page.html)
const CONTROLES: Record<string, [string, string][]> = {
  Teclado: [["WASD ou setas", "mover"], ["Shift", "correr"], ["Botão esquerdo", "chute; 2x, colocado"], ["Botão direito", "passe; sem a bola, marcar"], ["E", "enfiada"], ["Q", "lançamento"], ["Espaço", "penteada; 2x, lambreta"], ["Shift + esquerdo", "carrinho"]],
  Celular: [["Analógico", "mover"], ["Correr", "segure; 2x, lambreta"], ["Chute", "arraste para cima ou para baixo: colocado"], ["Passe", "toque"], ["Enfiada", "para cima: lançamento"], ["Marcar", "segure"], ["Carrinho", "sem a bola"]],
  Controle: [["Analógico", "mover"], ["R2", "correr"], ["Quadrado", "chute; com R1, colocado"], ["X", "passe"], ["Triângulo", "enfiada"], ["Bola", "lançamento"], ["L1", "lambreta"], ["L2", "marcar"], ["R2 + Quadrado", "carrinho"]],
};

export function Atalhos() {
  const janela = useRef<HTMLDialogElement>(null), [modo, setModo] = useState("Teclado");
  const abrir = () => { if (matchMedia("(pointer: coarse)").matches) setModo("Celular"); janela.current?.showModal(); };   // no celular já abre nos botões de toque
  return (
    <>
      <nav className="lp-atalhos" aria-label="Atalhos">
        {/* sem conta, o proxy leva para /entrar; sem personagem, a carreira leva para a criação */}
        <Link href="/jogo/jogador" prefetch={false}><Pixel g={PERFIL} cor="currentColor" />Perfil</Link>
        <Link href="/jogo/saves" prefetch={false}><Pixel g={DISQUETE} cor="currentColor" />Saves</Link>
        <button type="button" aria-haspopup="dialog" onClick={abrir}><Pixel g={INFO} cor="currentColor" />Info</button>
      </nav>
      <dialog ref={janela} className="lp-janela" aria-labelledby="lp-info" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div>
          <header><h2 id="lp-info">Sobre o jogo</h2><button type="button" aria-label="Fechar" onClick={() => janela.current?.close()}><Pixel g={["kk..kk", "kkkkkk", ".kkkk.", ".kkkk.", "kkkkkk", "kk..kk"]} cor="#fff" /></button></header>
          {JOGO.map((t) => <p key={t}>{t}</p>)}
          <h3>Controles da partida</h3>
          <div className="lp-modos">{Object.keys(CONTROLES).map((m) => <button key={m} type="button" aria-pressed={m === modo} onClick={() => setModo(m)}>{m}</button>)}</div>
          <dl>{CONTROLES[modo].map(([b, f]) => <div key={b}><dt>{b}</dt><dd>{f}</dd></div>)}</dl>
        </div>
      </dialog>
    </>
  );
}
