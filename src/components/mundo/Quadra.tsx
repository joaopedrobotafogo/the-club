"use client";
// Quadras do The Park: futsal (cimento) ou futebol de areia, 1x1, 2x2 ou 3x3 com os amigos do save e/ou bots, no motor do FUT7.
// Cada quadra tem a sua sala. Na areia a bola rola menos e todo mundo corre um pouco mais devagar.
// Nada é gravado no banco: a sala vive no tempo real (quem chegou primeiro é o dono) e a partida usa a
// mesma ligação direta do racha online (o dono roda o jogo, os amigos mandam os controles).
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Bot, Crown, X } from "lucide-react";
import { useGame } from "@/components/layout/GameProvider";
import { supabase } from "@/lib/supabase/client";
import { AcaoNet } from "@/lib/game/acaoNet";
import { futConfig, futLook, type FutLook } from "@/lib/game/acao";

type Membro = { id: string; nome: string; look: FutLook; at: number };
type Lado = 0 | 1;
type Jogo = { id: string; hostSid: string; hostPid: string; n: number; bots: boolean; gente: (Membro & { time: Lado })[] };
type Sala = { n: number; bots: boolean; times: Record<string, Lado>; jogo: Jogo | null; placar: [number, number] | null };

const CORES = [
  { nome: "Verde", kit: "#2f9d4a", gk: "#f0c330", txt: "text-grass" },
  { nome: "Laranja", kit: "#e0592b", gk: "#3d56b8", txt: "text-gold" },
];
const LINHA: Record<number, string[]> = { 1: ["ATA"], 2: ["ATA", "ZAGE"], 3: ["ATA", "ZAGE", "ALAD"] };
const NUM: Record<string, number> = { GOL: 1, ATA: 9, ZAGE: 4, ALAD: 7 };
const APELIDOS = ["PIPOCA", "BIGODE", "TATU", "MOSCA", "PIPA", "JACA", "RONI", "DUDU"];
const BOT_LOOK: FutLook = { skin: "#c68642", hair: "#1b1b1b", style: "curto", beard: "nenhuma", boot: "#15151c" };

function times(j: Jogo) {
  let bot = 0;
  return ([0, 1] as Lado[]).map((t) => {
    const humanos = j.gente.filter((g) => g.time === t).slice(0, j.n);
    const linha = LINHA[j.n].map((role, i) => {
      const g = humanos[i];
      if (g) return { pid: g.id, name: g.nome.toUpperCase().slice(0, 10), num: NUM[role], role, stats: { vel: 6, chute: 6, passe: 6, defesa: 6 }, look: g.look, energy: 1 };
      return j.bots ? { pid: "", name: APELIDOS[bot++ % APELIDOS.length], num: NUM[role], role, stats: { vel: 5, chute: 5, passe: 5, defesa: 5 }, look: BOT_LOOK, energy: 1 } : null;
    }).filter((p) => p !== null);
    const goleiro = { pid: "", name: APELIDOS[bot++ % APELIDOS.length], num: 1, role: "GOL", stats: { vel: 3, chute: 3, passe: 5, defesa: 2 }, look: BOT_LOOK, energy: 1 };
    const c = CORES[t];
    return { club: `quadra${t}`, name: c.nome.toUpperCase(), abbr: c.nome.slice(0, 3).toUpperCase(), form: "2-3-1", crest: null,
      kit: { primary: c.kit, secondary: "#ffffff", pattern: "liso" }, gk: { primary: c.gk, secondary: "#111111" },
      players: [goleiro, ...linha], bench: [] };
  });
}

export function Quadra({ id, nome, areia, onClose }: { id: string; nome: string; areia: boolean; onClose: () => void }) {
  const { me, world } = useGame();
  const meId = me?.id, worldId = world?.id;
  const [sid] = useState(() => Math.random().toString(36).slice(2, 10));
  const [membros, setMembros] = useState<Membro[]>([]);
  const [sala, setSala] = useState<Sala>({ n: 2, bots: true, times: {}, jogo: null, placar: null });
  const salaRef = useRef(sala);
  const canal = useRef<RealtimeChannel | null>(null);
  const dono = membros[0]?.id;
  const souDono = !!meId && dono === meId;

  // o dono muda a sala e avisa todo mundo
  const mudar = useCallback((f: (s: Sala) => Sala) => {
    const s = f(salaRef.current);
    salaRef.current = s; setSala(s);
    void canal.current?.send({ type: "broadcast", event: "sala", payload: s });
  }, []);

  const eu = useRef<Membro | null>(null);
  useEffect(() => { if (me && !eu.current) eu.current = { id: me.id, nome: me.nickname, look: futLook(me), at: Date.now() }; }, [me]);
  useEffect(() => {
    if (!worldId || !meId) return;
    const sb = supabase();
    const ch = sb.channel(`quadra-${worldId}-${id}`, { config: { presence: { key: meId }, broadcast: { self: false } } });
    ch.on("presence", { event: "sync" }, () => {
      const lista = Object.values(ch.presenceState<Membro>()).map((v) => v[0]).filter((m) => m?.id).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
      setMembros(lista);
      if (lista[0]?.id !== meId) return;
      const s = salaRef.current, n = { ...s.times };
      for (const m of lista) if (n[m.id] === undefined) n[m.id] = lista.filter((x) => n[x.id] === 0).length <= lista.filter((x) => n[x.id] === 1).length ? 0 : 1;
      // quem rodava o jogo saiu: a partida acabou
      const jogo = s.jogo && lista.some((m) => m.id === s.jogo!.hostPid) ? s.jogo : null;
      mudar(() => ({ ...s, times: n, jogo }));
    })
      .on("broadcast", { event: "sala" }, ({ payload }) => { salaRef.current = payload as Sala; setSala(payload as Sala); })
      .subscribe((st) => { if (st === "SUBSCRIBED" && eu.current) void ch.track(eu.current); });
    canal.current = ch;
    return () => { canal.current = null; void sb.removeChannel(ch); };
  }, [worldId, meId, mudar, id]);

  const jogo = sala.jogo;
  const jogando = !!jogo && jogo.gente.some((g) => g.id === meId);
  const contar = (t: Lado) => membros.filter((m) => sala.times[m.id] === t).length;
  const pode = sala.bots || (contar(0) > 0 && contar(1) > 0);

  function comecar() {
    if (!meId) return;
    const gente = membros.map((m) => ({ ...m, time: sala.times[m.id] ?? 0 }));
    mudar((s) => ({ ...s, placar: null, jogo: { id: `q-${sid}-${Date.now().toString(36)}`, hostSid: sid, hostPid: meId, n: s.n, bots: s.bots, gente } }));
  }
  const acabou = useCallback((h: number, a: number) => mudar((s) => ({ ...s, jogo: null, placar: [h, a] })), [mudar]);

  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-[#0b1120]">
      <div className="flex items-center gap-2 border-b-2 border-[#4a78c4] bg-[#111a2c] px-2 py-1.5">
        <p className="font-pixel truncate text-sm text-gold">The Park · {nome}{areia ? " (areia)" : ""}</p>
        {jogo && souDono && <button className="btn btn-ghost ml-auto !min-h-9 !px-3 text-xs" onClick={() => mudar((s) => ({ ...s, jogo: null }))}>Encerrar partida</button>}
        <button className={`btn btn-gold !min-h-9 !px-3 text-xs ${jogo && souDono ? "" : "ml-auto"}`} onClick={onClose}><X size={14} /> Sair</button>
      </div>

      {jogo && jogando && meId ? (
        <Partida key={jogo.id} jogo={jogo} meId={meId} sid={sid} areia={areia} onEnd={acabou} />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <div className="panel mx-auto max-w-xl space-y-3 p-4">
            {sala.placar && <p className="font-pixel text-center text-2xl text-gold">Fim: Verde {sala.placar[0]} x {sala.placar[1]} Laranja</p>}
            {jogo ? <p className="text-center text-sm">Partida em andamento. Espere a próxima.</p> : (
              <>
                <div className="flex gap-2" role="group" aria-label="Tamanho do jogo">
                  {[1, 2, 3].map((n) => (
                    <button key={n} disabled={!souDono} aria-pressed={sala.n === n} onClick={() => mudar((s) => ({ ...s, n }))}
                      className={`btn flex-1 ${sala.n === n ? "btn-green" : "btn-ghost"}`}>{n}x{n}</button>
                  ))}
                </div>
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" className="h-5 w-5" checked={sala.bots} disabled={!souDono} onChange={(e) => mudar((s) => ({ ...s, bots: e.target.checked }))} />
                  <Bot size={16} /> Completar os times com bots
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  {([0, 1] as Lado[]).map((t) => {
                    const no = membros.filter((m) => sala.times[m.id] === t);
                    return (
                      <div key={t} className="rounded-md border-2 border-ink bg-panel2 p-2">
                        <p className={`font-pixel ${CORES[t].txt}`}>Time {CORES[t].nome}</p>
                        <ul className="mt-1 space-y-1 text-sm">
                          {no.map((m, i) => (
                            <li key={m.id} className="flex min-h-10 items-center gap-1.5">
                              {m.id === dono && <Crown size={14} className="text-gold" aria-label="dono" />}
                              <span className="truncate">{m.nome}{i >= sala.n ? " (de fora)" : ""}</span>
                              {souDono && <button className="btn btn-ghost ml-auto !min-h-9 !px-2 text-xs" onClick={() => mudar((s) => ({ ...s, times: { ...s.times, [m.id]: t ? 0 : 1 } }))}>Trocar</button>}
                            </li>
                          ))}
                          {sala.bots && Array.from({ length: Math.max(0, sala.n - no.length) }).map((_, i) => <li key={i} className="flex min-h-10 items-center text-muted">Bot</li>)}
                        </ul>
                      </div>
                    );
                  })}
                </div>
                {souDono ? (
                  <button className="btn btn-gold w-full" disabled={!pode} onClick={comecar}>Começar</button>
                ) : <p className="text-center text-sm text-muted">Esperando o dono começar.</p>}
                {!pode && <p className="text-center text-sm text-red">Sem bots, precisa de gente nos dois times.</p>}
              </>
            )}
            <p className="text-xs text-muted">Os amigos do save entram chegando na quadra e apertando E. Cada time tem um goleiro bot. WASD move, Shift corre, botão esquerdo chuta, botão direito passa.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function Partida({ jogo, meId, sid, areia, onEnd }: { jogo: Jogo; meId: string; sid: string; areia: boolean; onEnd: (h: number, a: number) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const host = jogo.hostPid === meId && jogo.hostSid === sid;
  const toGame = useCallback((m: Record<string, unknown>) => { frame.current?.contentWindow?.postMessage({ fut7p: 1, ...m }, window.location.origin); }, []);

  useEffect(() => {
    const [home, away] = times(jogo);
    const h = new Date().getHours();
    const cfg = {
      ...futConfig({
        matchId: jogo.id, role: host ? "host" : "client", myPid: meId, minutes: 40, serie: null, crowd: null, home, away, humans: [], resume: null,
        halfSec: 90, solo: jogo.gente.length < 2,
        fut: { tod: h < 12 ? "dia" : h < 18 ? "tarde" : "noite", imp: "amistoso", atmo: "amistoso", trophy: false, tv: "ge", serie: "A",
               style: { home: "eq", away: "eq" }, coach: { home: false, away: false } },
      }), quadra: true,
    };
    let peers: string[] = [];
    let fim: ReturnType<typeof setTimeout> | undefined;
    const net = new AcaoNet({
      matchId: jogo.id, sid, pid: meId,
      onSnap: (s) => toGame({ t: "snap", s }),
      onInput: (pid, I) => toGame({ t: "in", pid, I }),
      onPeers: (p) => { peers = p; toGame({ t: "humans", pids: p }); },
    });
    net.start();
    net.setRole(host, jogo.hostSid);
    const on = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !e.data?.fut7 || e.source !== frame.current?.contentWindow) return;
      const m = e.data;
      if (m.t === "ready") toGame({ t: "setup", cfg });
      else if (m.t === "started") toGame({ t: "humans", pids: peers });
      else if (m.t === "snap") net.sendSnap(m.s);
      else if (m.t === "in") net.sendInput(m.I);
      else if (m.t === "end" && host && !fim) fim = setTimeout(() => onEnd(m.home ?? 0, m.away ?? 0), 4000);
    };
    window.addEventListener("message", on);
    return () => { window.removeEventListener("message", on); clearTimeout(fim); net.stop(); };
  }, [jogo.id]); // eslint-disable-line react-hooks/exhaustive-deps -- a partida é montada uma vez só; a sala continua mudando

  return <iframe ref={frame} src={`/pixel-fut/index.html?online=1&quadra=1${areia ? "&areia=1" : ""}`} title="Quadra" allow="fullscreen; gamepad; autoplay"
    onLoad={() => frame.current?.focus()} className="min-h-0 w-full flex-1 border-0 bg-ink" />;
}
