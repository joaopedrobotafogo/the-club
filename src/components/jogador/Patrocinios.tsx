"use client";
// Patrocínios: cada marca pede coisas específicas, prós e contras de cada marca e contrato assinado à mão.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Handshake, Lock, ThumbsDown, ThumbsUp } from "lucide-react";
import { useLive } from "@/components/layout/GameProvider";
import { errMsg, supabase } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";

type Requisito = { k: string; alvo: number; atual: number; ok: boolean };
type Oferta = { marca: string; valor: number; requisitos: Requisito[]; attrs: Record<string, number>; xp: number; mes: Record<string, number> };
type Status = {
  serie: string | null; posicao: string;
  contrato: { marca: string; valor: number; prox: string; total: number; assinatura: string | null } | null;
  ofertas: Oferta[];
};
const ATTR: Record<string, string> = { velocidade: "Velocidade", chute: "Chute", passe_curto: "Passe curto", passe_longo: "Passe longo", visao: "Visão", agilidade: "Agilidade", forca: "Força", resistencia: "Resistência", desarme: "Desarme", marcacao: "Marcação", precisao: "Precisão", conducao: "Condução", cabeceio: "Cabeceio" };
const MES: Record<string, string> = { popularidade: "Popularidade", moral: "Moral", tecnico: "Técnico", diretoria: "Diretoria", elenco: "Elenco", torcida: "Torcida", imprensa: "Imprensa" };
const REQ: Record<string, string> = { gols: "Gols", assistencias: "Assistências", participacoes: "Gols + assistências", passes_chave: "Passes decisivos", desarmes: "Desarmes", defesas: "Defesas", jogos_sem_sofrer: "Jogos sem sofrer gol", reflexos: "Reflexos", nota: "Nota média", jogos: "Jogos disputados", cartoes_max: "Cartões (no máximo)", popularidade: "Popularidade", moral: "Moral", forma: "Forma física", velocidade: "Velocidade", tecnico: "Relação com o técnico", elenco: "Relação com o elenco", torcida: "Relação com a torcida" };
// logo e cor de fundo da imagem; marca sem arquivo (Puma) mostra o nome
const LOGO: Record<string, [string, string]> = { Adidas: ["adidas", "#ffffff"], Dalponte: ["dalponte", "#45bd7b"], Joma: ["joma", "#ffffff"], Kappa: ["kappa", "#000000"], Kelme: ["kelme", "#ffffff"], Lotto: ["lotto", "#fefefe"], Mizuno: ["mizuno", "#ffffff"], "New Balance": ["newbalance", "#d31f3a"], Nike: ["nike", "#000000"], On: ["on", "#000000"], Topper: ["topper", "#ffffff"], Umbro: ["umbro", "#000000"] };
function Logo({ marca, className = "h-14 w-16" }: { marca: string; className?: string }) {
  const l = LOGO[marca];
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-md border-2 border-ink p-1 ${className}`} style={{ backgroundColor: l?.[1] ?? "#f4f1e8" }}>
      {l ? (
        // eslint-disable-next-line @next/next/no-img-element -- logo pequeno e fixo, já reduzido em /public
        <img src={`/patrocinio/${l[0]}.webp`} alt="" className="max-h-full max-w-full object-contain" />
      ) : <b className="font-pixel text-xs text-[#14213d]">{marca}</b>}
    </span>
  );
}
const dia = (d: string) => d.split("-").reverse().join("/");
const sinal = (v: number) => (v > 0 ? `+${v}` : `${v}`);

function efeitos(o: Oferta) {
  const lista = [
    ...Object.entries(o.attrs).map(([k, v]) => ({ v, t: `${ATTR[k] ?? k} ${sinal(v)}` })),
    ...(o.xp ? [{ v: o.xp, t: `XP ${sinal(o.xp)}%` }] : []),
    ...Object.entries(o.mes).map(([k, v]) => ({ v, t: `${MES[k] ?? k} ${sinal(v)} por mês` })),
  ];
  return { pros: lista.filter((e) => e.v > 0).map((e) => e.t), contras: lista.filter((e) => e.v < 0).map((e) => e.t) };
}

function Efeitos({ o }: { o: Oferta }) {
  const { pros, contras } = efeitos(o);
  return (
    <div className="mt-2 space-y-1 text-xs">
      <p className="flex gap-1.5 text-grass"><ThumbsUp size={13} className="mt-0.5 shrink-0" aria-label="A favor" /> {pros.join(" · ") || "Só o dinheiro"}</p>
      <p className="flex gap-1.5 text-red"><ThumbsDown size={13} className="mt-0.5 shrink-0" aria-label="Contra" /> {contras.join(" · ") || "Nada"}</p>
    </div>
  );
}

/** quadro de assinatura: dedo, caneta ou mouse */
function Assinar({ onChange }: { onChange: (png: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const traco = useRef(0);
  const ponto = (e: React.PointerEvent) => {
    const c = ref.current!, r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * c.width, y: ((e.clientY - r.top) / r.height) * c.height };
  };
  function mover(e: React.PointerEvent) {
    const a = ultimo.current, g = ref.current?.getContext("2d");
    if (!a || !g) return;
    const b = ponto(e);
    g.strokeStyle = "#14213d"; g.lineWidth = 3; g.lineCap = "round"; g.lineJoin = "round";
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    traco.current += Math.hypot(b.x - a.x, b.y - a.y);
    ultimo.current = b;
  }
  function soltar() {
    ultimo.current = null;
    if (traco.current > 120) onChange(ref.current!.toDataURL("image/png"));   // um pingo não vale como assinatura
  }
  function limpar() {
    const c = ref.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    traco.current = 0; onChange(null);
  }
  return (
    <div>
      <canvas ref={ref} width={600} height={180} aria-label="Assine aqui com o dedo ou o mouse" className="block w-full touch-none cursor-crosshair rounded-md border-2 border-ink bg-[#f4f1e8]"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); ultimo.current = ponto(e); }} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} />
      <div className="mt-1 flex items-center justify-between text-xs text-muted">
        <span>Assine no quadro com o dedo ou o mouse.</span>
        <button type="button" className="btn btn-ghost !min-h-9 !px-3 text-xs" onClick={limpar}>Limpar</button>
      </div>
    </div>
  );
}

export function Patrocinios({ onChange }: { onChange: () => void }) {
  const live = useLive("jogadores", "dia");
  const [st, setSt] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [contrato, setContrato] = useState<Oferta | null>(null);   // contrato aberto pra assinar
  const [png, setPng] = useState<string | null>(null);
  const [encerrar, setEncerrar] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase().rpc("patrocinio_status");
    if (error) return setAviso({ ok: false, t: errMsg(error) });
    setSt(data as Status);
  }, []);
  useEffect(() => { void Promise.resolve().then(carregar); }, [carregar, live]);

  async function assinar() {
    if (!contrato || !png || busy) return;
    setBusy(true); setAviso(null);
    const { data, error } = await supabase().rpc("patrocinio_assinar", { p_marca: contrato.marca, p_assinatura: png });
    setBusy(false);
    if (error) return setAviso({ ok: false, t: errMsg(error) });
    const r = data as { pago: number; prox: string };
    setContrato(null);
    setAviso({ ok: true, t: r.pago ? `Contrato assinado. ${brl(r.pago)} na sua conta.` : `Contrato assinado. O primeiro pagamento cai em ${dia(r.prox)}.` });
    await carregar(); onChange();
  }
  async function sair() {
    setBusy(true); setAviso(null);
    const { error } = await supabase().rpc("patrocinio_encerrar");
    setBusy(false); setEncerrar(false);
    if (error) return setAviso({ ok: false, t: errMsg(error) });
    setAviso({ ok: true, t: "Contrato encerrado. Os bônus e as perdas de atributo saíram." });
    await carregar(); onChange();
  }

  if (!st) return aviso ? <p className="panel p-5 text-sm text-red">{aviso.t}</p> : null;
  const c = st.contrato;
  return (
    <div className="panel p-5">
      <h2 className="font-pixel mb-2 flex items-center gap-2 text-xl"><Handshake size={18} className="text-gold" /> Patrocínios</h2>

      {c && (
        <div className="mb-3 rounded-md border-2 border-gold bg-gold/10 p-3 text-sm">
          <Logo marca={c.marca} className="mb-2 h-16 w-24" />
          <p>Você é da <b>{c.marca}</b>: {brl(c.valor)} por mês. Próximo pagamento em {dia(c.prox)}. Já recebeu {brl(c.total)}.</p>
          {c.assinatura && (
            // eslint-disable-next-line @next/next/no-img-element -- desenho guardado como data:, não passa pelo otimizador
            <img src={c.assinatura} alt="Sua assinatura no contrato" className="mt-2 h-14 rounded bg-[#f4f1e8] px-2" />
          )}
          {encerrar ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="w-full">Encerrar o contrato com a {c.marca}?</span>
              <button className="btn btn-ghost !min-h-10 text-xs" onClick={() => setEncerrar(false)}>Voltar</button>
              <button className="btn btn-green !min-h-10 text-xs" disabled={busy} onClick={sair}>Confirmar</button>
            </div>
          ) : <button className="btn btn-ghost mt-2 !min-h-10 text-xs" onClick={() => setEncerrar(true)}>Encerrar contrato</button>}
        </div>
      )}

      {!st.serie ? <p className="text-sm text-muted">As marcas só procuram quem joga em um clube de uma das séries.</p> : (
        <>
          <p className="mb-2 text-xs text-muted">Marcas da Série {st.serie}. As exigências são para a sua posição ({st.posicao}); os números em campo são os desta temporada. Um contrato por vez.</p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {st.ofertas.map((o) => (
              <li key={o.marca} className={`rounded-md border-2 p-3 ${c?.marca === o.marca ? "border-gold bg-gold/10" : "border-ink bg-bg2"}`}>
                <div className="flex items-center gap-2">
                  <Logo marca={o.marca} />
                  <div className="min-w-0 flex-1">
                    <p className="font-pixel truncate">{o.marca}</p>
                    <p className="text-sm text-grass">{brl(o.valor)} <span className="text-muted">por mês</span></p>
                  </div>
                  {c?.marca === o.marca ? <span className="chip bg-gold text-ink">Seu</span>
                    : o.requisitos.every((r) => r.ok) ? <button className="btn btn-green !min-h-10 !px-3 text-xs" onClick={() => { setContrato(o); setPng(null); setAviso(null); }}>Ver contrato</button>
                    : <span className="flex items-center gap-1 text-xs text-muted"><Lock size={13} /> Sem proposta</span>}
                </div>
                {o.requisitos.length > 0 && (
                  <ul className="mt-2 space-y-0.5 border-t border-ink pt-2 text-xs" aria-label={`O que a ${o.marca} pede`}>
                    {o.requisitos.map((r) => (
                      <li key={r.k} className={`flex items-center gap-1.5 ${r.ok ? "text-grass" : "text-muted"}`}>
                        {r.ok ? <Check size={13} aria-label="Cumprido" /> : <Lock size={12} aria-label="Falta" />}
                        <span className="flex-1">{REQ[r.k] ?? r.k}</span>
                        <span>{r.atual.toLocaleString("pt-BR")} / {r.alvo.toLocaleString("pt-BR")}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <Efeitos o={o} />
              </li>
            ))}
          </ul>
        </>
      )}
      {aviso && !contrato && <p role="status" className={`mt-2 text-sm ${aviso.ok ? "text-grass" : "text-red"}`}>{aviso.t}</p>}

      {contrato && createPortal(
        <div role="dialog" aria-modal="true" aria-label={`Contrato com a ${contrato.marca}`} className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-black/80 p-3"
          onKeyDown={(e) => e.key === "Escape" && setContrato(null)}>
          <div className="panel w-full max-w-lg p-5">
            <div className="flex items-center gap-3">
              <Logo marca={contrato.marca} className="h-16 w-24" />
              <p className="font-pixel text-xl text-gold">Contrato {contrato.marca}</p>
            </div>
            <p className="mt-1 text-sm">{brl(contrato.valor)} por mês do calendário do jogo. O contrato continua nas próximas temporadas até você trocar ou encerrar.{c ? ` O contrato com a ${c.marca} termina ao assinar.` : ""}</p>
            <div className="mb-3 rounded-md bg-bg2 p-3"><Efeitos o={contrato} /></div>
            <Assinar onChange={setPng} />
            {aviso && !aviso.ok && <p className="mt-2 text-sm text-red">{aviso.t}</p>}
            <div className="mt-3 flex gap-2">
              <button className="btn btn-ghost flex-1" autoFocus onClick={() => setContrato(null)}>Voltar</button>
              <button className="btn btn-green flex-1" disabled={!png || busy} onClick={assinar}>{busy ? "Assinando…" : "Assinar contrato"}</button>
            </div>
          </div>
        </div>, document.body)}
    </div>
  );
}
