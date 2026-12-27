"use client";
// Tela cheia de verdade durante a partida. O navegador só deixa depois de um toque ou tecla: por isso o jogo já
// cobre a página sozinho (useTelaCheia) e o primeiro toque, na sala ou no jogo, tira as barras do navegador.
type Doc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type El = HTMLElement & { webkitRequestFullscreen?: () => void };

const elCheio = (d: Doc) => d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
const toque = () => matchMedia("(pointer: coarse)").matches;
let ativo = false;     // tem partida minha na tela
let parou = false;     // a pessoa saiu da tela cheia: não puxa de volta
let pedindo = false;

/** já está cheia? (dentro da cidade, quem fica cheia é a página de fora) */
function jaCheia() {
  try { if (window.top && elCheio(window.top.document)) return true; } catch { /* página de fora de outro site */ }
  return !!elCheio(document);
}

export async function encherTela() {
  if (!ativo || parou || pedindo || jaCheia()) return;
  const el = document.documentElement as El;
  pedindo = true;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else el.webkitRequestFullscreen?.();
    // Android: deita a tela sozinho; iPhone não deixa e aparece o aviso de virar
    if (toque()) await (screen.orientation as ScreenOrientation & { lock?: (t: string) => Promise<void> })?.lock?.("landscape");
  } catch { /* sem toque ainda ou aparelho que não deixa */ } finally { pedindo = false; }
}
/** botão "Tela cheia": vale mesmo pra quem tinha saído */
export function voltarTela() { parou = false; void encherTela(); }

function desligarTela() {
  const d = document as Doc;
  if (elCheio(d) !== d.documentElement) return;
  if (d.exitFullscreen) void d.exitFullscreen().catch(() => {}); else d.webkitExitFullscreen?.();
}
/** botão "Sair" */
export function sairTela() { parou = true; desligarTela(); }

/** qualquer toque ou tecla (menos Esc e o próprio Sair) dentro da janela enche a tela */
export function ouvirToques(w: Window) {
  const p = (e: Event) => { if (!(e.target as HTMLElement | null)?.closest?.("[data-sair-tela]")) void encherTela(); };
  const k = (e: KeyboardEvent) => { if (e.key !== "Escape") void encherTela(); };
  w.addEventListener("pointerup", p, true); w.addEventListener("keydown", k, true);
  return () => { w.removeEventListener("pointerup", p, true); w.removeEventListener("keydown", k, true); };
}

/** liga durante a minha partida (sala + jogo); quando ela acaba, a página volta ao normal */
export function ligarTelaJogo() {
  ativo = true; parou = false;
  let esteve = false;
  const mudou = () => {
    if (elCheio(document)) esteve = true;
    else if (esteve && !toque()) parou = true;   // PC: saiu com Esc, fica como a pessoa quis
  };
  document.addEventListener("fullscreenchange", mudou);
  const solta = ouvirToques(window);
  void encherTela();   // funciona se a pessoa acabou de clicar em "Jogar"
  return () => { ativo = false; solta(); document.removeEventListener("fullscreenchange", mudou); desligarTela(); };
}
