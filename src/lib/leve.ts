// GRÁFICO LEVE: 30 quadros por segundo e menos efeitos, para PC e celular fracos. Mesma regra de public/leve.js (cidade e FUT7).
import { useSyncExternalStore } from "react";

const CHAVE = "theclub_leve", AVISO = "theclub:leve";
let semDisco: boolean | null = null;   // navegador sem armazenamento: vale até recarregar
export function ehLeve() {
  if (typeof window === "undefined") return false;
  try {
    const v = localStorage.getItem(CHAVE);
    if (v === "1" || v === "0") return v === "1";
  } catch { /* sem armazenamento */ }
  return semDisco ?? (navigator.hardwareConcurrency || 8) <= 2;
}
export function mudaLeve(on: boolean) {
  try { localStorage.setItem(CHAVE, on ? "1" : "0"); } catch { semDisco = on; }
  window.dispatchEvent(new Event(AVISO));
}
const ouvir = (f: () => void) => {
  window.addEventListener("storage", f); window.addEventListener(AVISO, f);
  return () => { window.removeEventListener("storage", f); window.removeEventListener(AVISO, f); };
};
export const useLeve = () => useSyncExternalStore(ouvir, ehLeve, () => false);
