// NATAL: DESLIGADO. Com LIGADO = true aqui e em public/natal.js, volta a nevar de 10 a 25 de dezembro (horário de Brasília).
// Mesma regra de public/natal.js (cidade e FUT7). Teste fora da época: ?natal=1, ?natal=0 ou ?natal=auto.
import { useSyncExternalStore } from "react";

const LIGADO: boolean = false;
export function natalNaData(d: Date) {
  const [m, dia] = d.toLocaleDateString("en-US", { timeZone: "America/Sao_Paulo", month: "numeric", day: "numeric" }).split("/").map(Number);
  return LIGADO && m === 12 && dia >= 10 && dia <= 25;
}
let valor = false, visto = -1e9;
/** está nevando agora? (confere a data no máximo uma vez por minuto) */
export function ehNatal() {
  if (typeof window === "undefined") return false;
  if (performance.now() - visto < 60_000) return valor;
  visto = performance.now();
  try {
    const q = new URLSearchParams(location.search).get("natal");
    if (q === "1" || q === "0") sessionStorage.setItem("natal_teste", q); else if (q === "auto") sessionStorage.removeItem("natal_teste");
    const t = sessionStorage.getItem("natal_teste");
    if (t) return (valor = t === "1");
  } catch { /* sem armazenamento: vale a data */ }
  return (valor = natalNaData(new Date()));
}
const ouvir = (f: () => void) => { const i = setInterval(f, 60_000); return () => clearInterval(i); };
export const useNatal = () => useSyncExternalStore(ouvir, ehNatal, () => false);
