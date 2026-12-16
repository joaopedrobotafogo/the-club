"use client";
import { useEffect, useState } from "react";
import { prepareCrest } from "@/lib/club/crest-upload";

/** prévia do escudo já tratado (quadrado, centralizado e, se pedir, sem o fundo liso) */
export function useCrestPreview(file: File | null, cutBg: boolean) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { queueMicrotask(() => setUrl(null)); return; }
    let alive = true; let made: string | null = null;
    void prepareCrest(file, cutBg).then((b) => { if (!alive) return; made = URL.createObjectURL(b); setUrl(made); }).catch(() => { if (alive) setUrl(null); });
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [file, cutBg]);
  return url;
}
