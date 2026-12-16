"use client";
// "Um dia no jogo": a rolagem faz o relógio andar e o telão de blocos (src/lib/landing/telao.ts) trocar de cena.
// Sem 3D ou com "reduzir movimento", as mesmas cenas aparecem numa fileira simples.
import { useEffect, useMemo, useRef, useState } from "react";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import type { Appearance, KitDesign } from "@/lib/game/pixel";
import { drawAcademia, drawCtMap, drawVestiario } from "@/lib/pixel/ct";
import { drawCampeao, drawCassino, drawFesta } from "@/lib/pixel/vida";
import type { Telao } from "@/lib/landing/telao";

const relogio = (h: number) => { const m = Math.floor((h * 60) / 5) * 5; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

export function Galeria({ kit, app }: { kit: KitDesign; app: Appearance }) {
  const sec = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), hora = useRef<HTMLParagraphElement>(null), telao = useRef<Telao | null>(null);
  const [atual, setAtual] = useState(0), [simples, setSimples] = useState(false);
  const cenas = useMemo(() => {
    const colors = { p: kit.primary, s: kit.secondary }, lv = { academia: 4, vestiario: 4, diretoria: 4, imprensa: 4, ala_medica: 4 };
    return [
      { hora: 8, t: "Chegue cedo no CT", d: drawCtMap({ levels: lv, colors, tod: "manha", tag: "CLB", seed: 3 }) },
      { hora: 10, t: "Evolua na academia", d: drawAcademia({ lvl: 4, colors, tod: "dia", clubName: "The Club" }) },
      { hora: 13, t: "Faça amigos no churrasco", d: drawFesta({ place: "churrasco", me: { app, outfit: "regata" } }) },
      { hora: 17, t: "Ganhe o vestiário", d: drawVestiario({ lvl: 4, colors, tag: "CLB" }) },
      { hora: 19, t: "Saia campeão", d: drawCampeao({ kind: "serie_a", me: { app, kit }, mates: [1, 4, 0, 2].map((skin, i) => ({ app: { skin, hair: ["topete", "afro", "cacheado", "moicano"][i], hairColor: i }, kit })), colors, tag: "CLB" }) },
      { hora: 21, t: "Comemore no pagode", d: drawFesta({ place: "pagode", me: { app, outfit: "florida" } }) },
      { hora: 23, t: "Arrisque no cassino", d: drawCassino({ me: { app, outfit: "smoking" } }) },
    ];
  }, [kit, app]);
  const cenasRef = useRef(cenas);
  useEffect(() => { cenasRef.current = cenas; telao.current?.setCenas(cenas); }, [cenas]);

  useEffect(() => {
    const s = sec.current!; let vivo = true, pedido = false;
    const anda = () => {
      const r = s.getBoundingClientRect(), vh = window.innerHeight, cs = cenasRef.current, n = cs.length;
      const p = Math.min(1, Math.max(0, -r.top / (r.height - vh))) * (n - 0.6), q = Math.min(p, n - 1), i = Math.floor(q), k = Math.min(1, Math.max(0, (q - i - 0.36) / 0.6)), j = Math.min(i + 1, n - 1);
      telao.current?.setPos(q); telao.current?.setAtivo(r.bottom > 0 && r.top < vh);
      if (hora.current) hora.current.textContent = relogio(cs[i].hora + (cs[j].hora - cs[i].hora) * k);
      setAtual(k > 0.5 ? j : i);
    };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || pedido) return; pedido = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setSimples(true); return; }
      import("@/lib/landing/telao").then(({ criarTelao }) => { if (vivo && cv.current) { telao.current = criarTelao(cv.current, cenasRef.current); anda(); } }).catch((e) => { console.error(e); if (vivo) setSimples(true); });
    }, { rootMargin: "120% 0px" });
    io.observe(s);
    window.addEventListener("scroll", anda, { passive: true }); window.addEventListener("resize", anda);
    return () => { vivo = false; io.disconnect(); window.removeEventListener("scroll", anda); window.removeEventListener("resize", anda); telao.current?.dispose(); telao.current = null; };
  }, []);

  if (simples) return (
    <section ref={sec} className="lp-galeria is-parada">
      <h2 className="font-pixel lp-h">Um dia no jogo</h2>
      <div className="lp-fila">{cenas.map((c) => <figure key={c.t}><div className="lp-tela-img"><PixelCanvas w={320} h={180} draw={c.d} label={c.t} still /></div><figcaption>{c.t}</figcaption></figure>)}</div>
    </section>
  );
  return (
    <section ref={sec} className="lp-galeria">
      <div className="lp-galeria-fix">
        <canvas ref={cv} className="lp-telao" aria-hidden />
        <div className="lp-dia"><h2 className="font-pixel lp-h">Um dia no jogo</h2><p ref={hora} className="font-pixel lp-hora">08:00</p></div>
        <p key={atual} className="font-pixel lp-legenda">{cenas[atual].t.split(" ").map((w, i) => <span key={i} style={{ animationDelay: `${i * 70}ms` }}>{w}</span>)}</p>
      </div>
    </section>
  );
}
