"use client";
// Fora do lance: comemoração do gol, entrevista depois do jogo e o quadro do que mudou nas relações.
import { useCallback, useEffect, useState } from "react";
import { Mic, Heart, PartyPopper, Users, Flame, Music } from "lucide-react";
import { errMsg, supabase } from "@/lib/supabase/client";
import type { Rel } from "@/components/game/Lance";

const KIND_LABEL: Record<string, string> = { tecnico: "Técnico", elenco: "Elenco", torcida: "Torcida", imprensa: "Imprensa", diretoria: "Diretoria" };

function Chips({ rels }: { rels: Rel[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {rels.map((r, i) => (
        <span key={i} className={`champ-pop rounded-full border-2 border-ink px-2.5 py-0.5 text-xs font-bold ${r.d > 0 ? "bg-grass text-ink" : "bg-red text-ink"}`} style={{ animationDelay: `${i * 120}ms` }}>
          {r.who} {r.d > 0 ? `+${r.d}` : r.d}
        </span>
      ))}
    </div>
  );
}

/** depois do seu gol: escolha como comemorar (todo mundo vê na narração) */
export function CelebrationPicker({ eventId, minute, onClose }: { eventId: number; minute: number; onClose: () => void }) {
  const [res, setRes] = useState<{ text: string; relations: Rel[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const OPTS = [
    { k: "torcida", t: "Correr pra torcida", d: "A arquibancada vai à loucura", icon: Heart },
    { k: "banco", t: "Abraçar o técnico e o banco", d: "Técnico e elenco gostam", icon: Users },
    { k: "provocar", t: "Provocar o rival", d: "Torcida ama, imprensa não. Pode dar cartão", icon: Flame },
    { k: "danca", t: "Dancinha", d: "Viraliza nas redes", icon: Music },
  ];
  async function pick(k: string) {
    const { data, error } = await supabase().rpc("goal_celebration", { p_event: eventId, p_kind: k });
    if (error) return setErr(errMsg(error));
    setRes(data as { text: string; relations: Rel[] });
    setTimeout(onClose, 3500);
  }
  return (
    <div className="fixed inset-x-3 bottom-3 z-[55] mx-auto max-w-xl sm:bottom-6" role="dialog" aria-label="Como comemorar o gol">
      <div className="panel float-in border-gold p-4 shadow-[0_0_60px_-10px_#e3b458aa]">
        <p className="font-pixel flex items-center gap-2 text-xl text-gold"><PartyPopper size={20} /> Seu gol aos {minute}&apos;! Como você comemora?</p>
        {res ? (<><p className="mt-2 text-sm">{res.text}</p><Chips rels={res.relations} /></>) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {OPTS.map((o) => (
              <button key={o.k} onClick={() => pick(o.k)} className="flex items-start gap-2 rounded-md border-2 border-line bg-bg2 p-2.5 text-left hover:border-gold">
                <o.icon size={18} className="mt-0.5 shrink-0 text-gold" />
                <span><b className="block text-sm">{o.t}</b><span className="text-[11px] text-muted">{o.d}</span></span>
              </button>
            ))}
          </div>
        )}
        {err && <p className="mt-2 text-sm text-red">{err}</p>}
        {!res && <button className="mt-2 text-xs text-muted hover:text-chalk" onClick={onClose}>Só comemorar normal</button>}
      </div>
    </div>
  );
}

/** depois do apito: entrevista + quadro de relações do jogo */
export function AfterMatch({ matchId, played }: { matchId: string; played: boolean }) {
  const [data, setData] = useState<{ log: { kind: string; delta: number; reason: string }[]; moments: { kind: string; choice: string | null }[] } | null>(null);
  const [quote, setQuote] = useState<{ quote: string; relations: Rel[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase().rpc("my_match_relations", { p_match: matchId });
    if (data) setData(data as typeof data & object);
  }, [matchId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  if (!data) return null;
  const interviewed = data.moments.some((x) => x.kind === "entrevista");
  const totals = data.log.reduce<Record<string, number>>((t, l) => ({ ...t, [l.kind]: (t[l.kind] ?? 0) + l.delta }), {});
  const ANS = [
    { k: "humilde", t: "Humilde", d: "“Vitória do grupo.” Elenco gosta" },
    { k: "polemico", t: "Polêmico", d: "Manchete garantida. Técnico não gosta" },
    { k: "tecnico", t: "Elogiar o técnico", d: "Ganha a confiança do professor" },
    { k: "cobrar", t: "Cobrar o time", d: "Torcida aprova, elenco fica bravo" },
  ];
  async function answer(k: string) {
    const { data: r, error } = await supabase().rpc("post_match_interview", { p_match: matchId, p_answer: k });
    if (error) return setErr(errMsg(error));
    setQuote(r as { quote: string; relations: Rel[] }); void load();
  }
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {played && (
        <section className="panel p-4">
          <h3 className="font-pixel flex items-center gap-2 text-lg"><Mic size={18} className="text-gold" /> Entrevista na saída do campo</h3>
          {quote ? (<><p className="mt-2 text-sm italic">&ldquo;{quote.quote}&rdquo;</p><p className="text-xs text-muted">Saiu nas notícias do jogo.</p><Chips rels={quote.relations} /></>)
            : interviewed ? <p className="mt-2 text-sm text-muted">Você já deu entrevista sobre esse jogo.</p> : (
              <>
                <p className="mt-1 text-xs text-muted">O repórter pergunta sobre o jogo. O que você fala?</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {ANS.map((a) => (
                    <button key={a.k} onClick={() => answer(a.k)} className="rounded-md border-2 border-line bg-bg2 p-2.5 text-left hover:border-gold">
                      <b className="block text-sm">{a.t}</b><span className="text-[11px] text-muted">{a.d}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          {err && <p className="mt-2 text-sm text-red">{err}</p>}
        </section>
      )}
      <section className="panel p-4">
        <h3 className="font-pixel text-lg">Suas relações neste jogo</h3>
        {data.log.length === 0 ? <p className="mt-2 text-sm text-muted">Nada mudou nesse jogo.</p> : (
          <>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(totals).map(([k, v]) => (
                <div key={k} className="rounded-md bg-bg2 p-2 text-center">
                  <p className="label">{KIND_LABEL[k] ?? k}</p>
                  <p className={`font-jersey text-2xl ${v > 0 ? "text-grass" : v < 0 ? "text-red" : ""}`}>{v > 0 ? `+${v}` : v}</p>
                </div>
              ))}
            </div>
            <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto text-xs">
              {data.log.map((l, i) => <li key={i} className="flex justify-between gap-2"><span className="text-muted">{l.reason}</span><b className={l.delta > 0 ? "text-grass" : "text-red"}>{KIND_LABEL[l.kind] ?? l.kind} {l.delta > 0 ? `+${l.delta}` : l.delta}</b></li>)}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
