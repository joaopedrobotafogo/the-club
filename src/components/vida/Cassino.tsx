"use client";
// Jogos do cassino: caça-níquel, blackjack e pôquer (sorteio no servidor; só aposta o que tem)
import { useEffect, useState } from "react";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import type { Appearance } from "@/lib/game/pixel";
import { errMsg, supabase } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";

const RANK = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const SUIT = ["♠", "♥", "♦", "♣"];
export function Card({ c, hidden, held, onClick }: { c?: number; hidden?: boolean; held?: boolean; onClick?: () => void }) {
  const red = c != null && (Math.floor(c / 13) === 1 || Math.floor(c / 13) === 2);
  return (
    <button type="button" onClick={onClick} disabled={!onClick}
      className={`relative grid h-20 w-14 place-items-center rounded-md border-2 border-ink font-pixel text-xl shadow-[0_3px_0_#000] transition ${hidden ? "bg-[repeating-linear-gradient(45deg,#7a1a2e_0_4px,#5a0f1e_4px_8px)]" : "bg-white"} ${held ? "-translate-y-2 ring-2 ring-gold" : ""} ${red ? "text-red" : "text-ink"}`}>
      {!hidden && c != null && <span className="leading-none">{RANK[c % 13]}<br />{SUIT[Math.floor(c / 13)]}</span>}
      {held && <span className="absolute -bottom-5 text-[10px] font-bold text-gold">SEGURA</span>}
    </button>
  );
}
const SLOT: Record<string, string> = { bola: "⚽", apito: "📯", chuteira: "👟", luva: "🧤", sete: "7", trofeu: "🏆" };

type Msg = (t: "ok" | "erro", m: string) => void;
function Bet({ value, set, money }: { value: number; set: (n: number) => void; money: number }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {[10, 50, 100, 500, 1000, 5000].filter((v) => v <= Math.max(10, money)).map((v) => (
        <button key={v} onClick={() => set(v)} className={`rounded-full border-2 px-2 py-0.5 text-xs font-bold ${value === v ? "border-ink bg-gold text-ink" : "border-line bg-bg2"}`}>{brl(v)}</button>
      ))}
      <button onClick={() => set(Math.max(10, money))} className="rounded-full border-2 border-red px-2 py-0.5 text-xs font-bold text-red">Tudo</button>
    </div>
  );
}

export function Slots({ money, left, onMoney, msg }: { money: number; left: number; onMoney: () => void; msg: Msg }) {
  const [bet, setBet] = useState(50);
  const [reels, setReels] = useState<string[]>(["sete", "sete", "sete"]);
  const [spin, setSpin] = useState(false);
  const [win, setWin] = useState<number | null>(null);
  async function go() {
    setSpin(true); setWin(null);
    const keys = Object.keys(SLOT);
    const anim = setInterval(() => setReels([0, 1, 2].map(() => keys[Math.floor(Math.random() * keys.length)])), 80);
    const { data, error } = await supabase().rpc("casino_slots", { p_bet: bet });
    await new Promise((r) => setTimeout(r, 900));
    clearInterval(anim); setSpin(false);
    if (error) return msg("erro", errMsg(error));
    const d = data as { reels: string[]; win: number };
    setReels(d.reels); setWin(d.win); onMoney();
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-center gap-2 rounded-lg border-4 border-ink bg-[#b91c1c] p-3">
        {reels.map((r, i) => <div key={i} className={`grid h-16 w-16 place-items-center rounded border-2 border-ink bg-white font-pixel text-3xl ${spin ? "animate-pulse" : ""}`}>{SLOT[r]}</div>)}
      </div>
      {win != null && <p className={`text-center font-pixel text-xl ${win > bet ? "text-grass" : win > 0 ? "text-gold" : "text-red"}`}>{win > 0 ? `Ganhou ${brl(win)}!` : "Não foi dessa vez."}</p>}
      <Bet value={bet} set={setBet} money={money} />
      <button disabled={spin || left <= 0 || money < 10} onClick={go} className="btn btn-gold w-full">Puxar a alavanca • {brl(bet)} ({left} restantes)</button>
      <p className="text-[11px] text-muted">3 iguais: 🏆 30x, 7 15x, 🧤 8x, 👟 6x, 📯 5x, ⚽ 3x. Dois iguais seguidos: 1,2x.</p>
    </div>
  );
}

type BJ = { player: number[]; dealer: number[]; pv: number; dv: number; done: boolean; result?: string; payout?: number; bet: number };
export function Blackjack({ money, left, onMoney, msg }: { money: number; left: number; onMoney: () => void; msg: Msg }) {
  const [bet, setBet] = useState(100);
  const [h, setH] = useState<BJ | null>(null);
  const [busy, setBusy] = useState(false);
  async function act(a: "deal" | "hit" | "stand") {
    setBusy(true);
    const { data, error } = await supabase().rpc("casino_blackjack", { p_action: a, p_bet: a === "deal" ? bet : 0 });
    setBusy(false);
    if (error) return msg("erro", errMsg(error));
    setH(data as BJ); onMoney();
  }
  const RES: Record<string, string> = { blackjack: "BLACKJACK! Pagou 2,5x", ganhou: "Você ganhou!", empate: "Empate: aposta devolvida", perdeu: "A banca ganhou", estourou: "Estourou! Passou de 21" };
  return (
    <div className="space-y-3">
      <div className="rounded-lg border-4 border-ink bg-[#0f5b6b] p-3">
        <p className="text-xs text-white/70">Banca {h ? `(${h.dv})` : ""}</p>
        <div className="flex min-h-20 gap-1">{h ? <>{h.dealer.map((c, i) => <Card key={i} c={c} />)}{!h.done && <Card hidden />}</> : <><Card hidden /><Card hidden /></>}</div>
        <p className="mt-2 text-xs text-white/70">Você {h ? `(${h.pv})` : ""}</p>
        <div className="flex min-h-20 gap-1">{h?.player.map((c, i) => <Card key={i} c={c} />)}</div>
      </div>
      {h?.done && <p className={`text-center font-pixel text-xl ${h.payout! > h.bet ? "text-grass" : h.payout === h.bet ? "text-gold" : "text-red"}`}>{RES[h.result!]}{h.payout ? ` • ${brl(h.payout)}` : ""}</p>}
      {!h || h.done ? (
        <>
          <Bet value={bet} set={setBet} money={money} />
          <button disabled={busy || left <= 0 || money < 10} onClick={() => act("deal")} className="btn btn-gold w-full">{left <= 0 ? "Rodada de hoje já jogada" : `Dar as cartas • ${brl(bet)}`}</button>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button disabled={busy} onClick={() => act("hit")} className="btn btn-green">Pedir carta</button>
          <button disabled={busy} onClick={() => act("stand")} className="btn btn-ghost">Parar</button>
        </div>
      )}
      <p className="text-[11px] text-muted">Chegue o mais perto de 21 sem passar. A banca pede até 17. 1 rodada por noite.</p>
    </div>
  );
}

type Seat = { name: string; folded: boolean; last: string; in: number; cards: number[] | null; hand: string | null };
type HE = {
  done: boolean; result: string | null; payout: number; bet: number; pot: number; hole: number[]; board: number[]; street: number;
  to_call: number; can_raise: boolean; raise_by: number; hint: string; money: number; seats: Seat[];
};
const OPP_LOOK: Appearance[] = [
  { skin: 1, hair: "careca", hairColor: 4, beard: "bigode" },
  { skin: 0, hair: "longo", hairColor: 2, beard: "rala" },
  { skin: 3, hair: "cacheado", hairColor: 0, beard: "nenhuma" },
];
const STREET = ["Pré-flop", "Flop", "Turn", "River"];
function PCard({ c, big, back, dim }: { c?: number; big?: boolean; back?: boolean; dim?: boolean }) {
  const red = c != null && (Math.floor(c / 13) === 1 || Math.floor(c / 13) === 2);
  const size = big ? "h-[84px] w-[60px] text-[22px]" : "h-[58px] w-[42px] text-[16px]";
  if (back || c == null) return <span className={`${size} card-deal inline-block rounded-md border border-white/30 bg-[repeating-linear-gradient(45deg,#8a1c32_0_4px,#5e1022_4px_8px)] shadow-md ${dim ? "opacity-40" : ""}`} />;
  return (
    <span className={`${size} card-deal relative inline-flex flex-col justify-between rounded-md border border-black/20 bg-white p-1 font-bold leading-none shadow-md ${red ? "text-[#d61f3c]" : "text-[#111]"} ${dim ? "opacity-40" : ""}`}>
      <span>{RANK[c % 13]}<span className="block text-[0.8em]">{SUIT[Math.floor(c / 13)]}</span></span>
      <span className="self-end text-[1.4em] leading-none">{SUIT[Math.floor(c / 13)]}</span>
    </span>
  );
}
export function Poker({ money, left, onMoney, msg }: { money: number; left: number; onMoney: () => void; msg: Msg }) {
  const [bet, setBet] = useState(50);
  const [h, setH] = useState<HE | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {   // reabre a mão que ficou aberta
    void supabase().rpc("casino_holdem", { p_action: "state" }).then(({ data, error }) => { if (!error && data) setH(data as HE); });
  }, []);
  async function act(a: "deal" | "fold" | "check" | "call" | "raise") {
    setBusy(true);
    const { data, error } = await supabase().rpc("casino_holdem", { p_action: a, p_bet: a === "deal" ? bet : 0 });
    setBusy(false);
    if (error) return msg("erro", errMsg(error));
    setH(data as HE); onMoney();
  }
  const playing = h && !h.done;
  const maxBet = Math.floor(money / 13);
  const RES: Record<string, string> = { ganhou: "Você ganhou o pote!", dividiu: "Pote dividido!", perdeu: "Não foi dessa vez", desistiu: "Você desistiu da mão", todos_correram: "Todo mundo correu: o pote é seu!" };
  return (
    <div className="space-y-3">
      {/* mesa */}
      <div className="relative overflow-hidden rounded-[999px] border-[10px] border-[#5a3a1e] bg-[radial-gradient(ellipse_at_center,#1f8a4c_0%,#136b37_60%,#0d4f28_100%)] px-3 pb-5 pt-3 shadow-[inset_0_0_40px_#0008,0_10px_24px_-10px_#000]">
        <div className="grid grid-cols-3 gap-1">
          {(h?.seats.slice(1) ?? [0, 1, 2].map((i) => ({ name: ["Tio Bigode", "Gringo", "Dona Cida"][i], folded: false, last: "", in: 0, cards: null, hand: null }))).map((s, i) => (
            <div key={i} className={`flex flex-col items-center ${s.folded ? "opacity-45" : ""}`}>
              <div className="relative">
                <span className="grid h-11 w-11 place-items-end justify-center overflow-hidden rounded-full border-2 border-[#e3b458] bg-[#10213a]"><PixelPlayer estilo="novo" cabeca appearance={OPP_LOOK[i]} size={32} shadow={false} /></span>
                {s.last && <span className="absolute -right-8 -top-1 whitespace-nowrap rounded-full bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">{s.last}</span>}
              </div>
              <p className="mt-0.5 text-[11px] font-semibold text-white">{s.name}</p>
              <div className="mt-0.5 flex gap-0.5">
                {s.cards ? s.cards.map((c) => <PCard key={c} c={c} />) : <><PCard back dim={s.folded} /><PCard back dim={s.folded} /></>}
              </div>
              {s.hand && <p className="mt-0.5 text-[10px] font-bold text-gold">{s.hand}</p>}
              {h && <p className="text-[10px] text-white/70">{brl(s.in)}</p>}
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-col items-center gap-1.5">
          <p className="rounded-full bg-black/40 px-3 py-0.5 text-xs font-bold text-gold">{h ? `Pote ${brl(h.pot)} • ${h.done ? "Fim" : STREET[h.street]}` : "Texas Hold'em"}</p>
          <div className="flex gap-1">
            {[0, 1, 2, 3, 4].map((i) => h?.board[i] != null ? <PCard key={i} c={h.board[i]} /> : <span key={i} className="h-[58px] w-[42px] rounded-md border border-dashed border-white/25" />)}
          </div>
        </div>
        <div className="mt-3 flex flex-col items-center">
          <div className="flex gap-1.5">{h ? h.hole.map((c) => <PCard key={c} c={c} big />) : <><PCard back big /><PCard back big /></>}</div>
          {h && <p className="mt-1 rounded-full bg-black/45 px-3 py-0.5 text-xs text-white">Você: <b className="text-gold">{h.hint}</b>{h.seats[0].last ? ` • ${h.seats[0].last}` : ""}</p>}
        </div>
      </div>

      {h?.done && h.result && (
        <p className={`text-center font-pixel text-xl ${h.payout > 0 ? "text-grass" : "text-red"}`}>{RES[h.result]}{h.payout > 0 ? ` • +${brl(h.payout)}` : ""}</p>
      )}

      {playing ? (
        <div className="grid grid-cols-3 gap-2">
          <button disabled={busy} onClick={() => act("fold")} className="btn btn-red !px-2 text-sm">Desistir</button>
          {h.to_call > 0
            ? <button disabled={busy} onClick={() => act("call")} className="btn btn-green !px-2 text-sm">Pagar {brl(h.to_call)}</button>
            : <button disabled={busy} onClick={() => act("check")} className="btn btn-green !px-2 text-sm">Mesa</button>}
          <button disabled={busy || !h.can_raise} onClick={() => act("raise")} className="btn btn-gold !px-2 text-sm">{h.to_call > 0 ? "Aumentar" : "Apostar"} {brl(h.raise_by)}</button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1">
            {[10, 50, 100, 500, 1000, 5000].map((v) => (
              <button key={v} disabled={v > maxBet} onClick={() => setBet(v)} className={`rounded-full border-2 px-2 py-0.5 text-xs font-bold disabled:opacity-30 ${bet === v ? "border-ink bg-gold text-ink" : "border-line bg-bg2"}`}>{brl(v)}</button>
            ))}
          </div>
          <button disabled={busy || left <= 0 || bet > maxBet} onClick={() => act("deal")} className="btn btn-gold w-full">
            {left <= 0 ? "Mãos de hoje já jogadas" : bet > maxBet ? "Dinheiro curto para essa mesa" : `Dar as cartas • aposta ${brl(bet)} (${left} mãos restantes)`}
          </button>
        </>
      )}
      <p className="text-[11px] text-muted">Texas Hold&apos;em contra 3 da casa. Cada um recebe 2 cartas; na mesa saem 3 (flop), mais 1 (turn) e mais 1 (river). Todos entram com a aposta. Apostas fixas: 1x no pré-flop e no flop, 2x no turn e no river, até 2 por rodada. Para sentar, precisa ter 13x a aposta (o máximo que dá para perder numa mão). Ganha a melhor mão de 5 cartas.</p>
    </div>
  );
}
