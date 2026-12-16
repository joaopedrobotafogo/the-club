"use client";
// Treino de posição: aprender a jogar em outra posição sem perder overall. Leva no mínimo 45 dias do jogo (1 mês e meio);
// quanto mais diferente da sua posição, mais tempo. Corre sozinho com os dias do jogo (position_training_tick no banco).
import { useCallback, useEffect, useState } from "react";
import { GraduationCap, X } from "lucide-react";
import { useLive } from "@/components/layout/GameProvider";
import { Bar } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import { corPerda, NOME_POS } from "@/lib/game/posicoes";

type Status = {
  position: string; learned: string[]; today: string | null;
  training: { position: string; started_on: string; ready_on: string; total: number; left: number } | null;
  options: { pos: string; penalty: number; days: number }[] | null;
};

export function TreinoPosicao({ onMsg }: { onMsg: (m: { t: "ok" | "erro"; m: string }) => void }) {
  const live = useLive("jogadores");
  const [st, setSt] = useState<Status | null>(null);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase().rpc("position_training_status");
    if (data) setSt(data as Status);
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  if (!st) return null;

  async function call(fn: string, args: Record<string, unknown>, ok: string) {
    setBusy(true);
    const { data, error } = await supabase().rpc(fn, args);
    setBusy(false);
    if (error) return onMsg({ t: "erro", m: errMsg(error) });
    setSt(data as Status); setPick(""); onMsg({ t: "ok", m: ok });
  }
  const t = st.training, op = (st.options ?? []).find((o) => o.pos === pick);

  return (
    <div className="mt-3 w-full rounded-md border-2 border-line bg-bg2 p-3 text-left">
      <p className="flex items-center gap-1.5 font-bold"><GraduationCap size={16} className="text-gold" /> Aprender outra posição</p>
      <p className="mt-1 text-[11px] text-muted">Fora da posição você perde overall. Treinando, você passa a jogar nela sem perder nada. Leva pelo menos 1 mês e meio do jogo.</p>
      {st.learned.length > 0 && <p className="mt-1 text-xs">Já sabe: <b className="text-blue">{st.learned.map((p) => NOME_POS[p] ?? p).join(", ")}</b></p>}
      {t ? (
        <div className="mt-2 space-y-1.5">
          <Bar label={`Treinando: ${NOME_POS[t.position] ?? t.position}`} value={t.total - t.left} max={Math.max(1, t.total)} color="var(--gold)" right={t.left ? `faltam ${t.left} dias` : "termina hoje"} />
          <button disabled={busy} onClick={() => call("cancel_position_training", {}, "Treino de posição cancelado.")} className="btn btn-ghost !min-h-8 w-full text-xs"><X size={14} /> Cancelar treino</button>
        </div>
      ) : (st.options ?? []).length === 0 ? <p className="mt-2 text-xs text-grass">Você já joga em todas as posições!</p> : (
        <div className="mt-2 space-y-1.5">
          <select className="input !h-9 w-full text-sm" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Posição para aprender">
            <option value="">Escolha a posição</option>
            {(st.options ?? []).map((o) => <option key={o.pos} value={o.pos}>{NOME_POS[o.pos] ?? o.pos}: hoje perde {o.penalty} • {o.days} dias</option>)}
          </select>
          {op && <p className={`text-[11px] ${corPerda(op.penalty) === "vermelho" ? "text-red" : "text-gold"}`}>Hoje você perde {op.penalty} de overall de {NOME_POS[op.pos] ?? op.pos}. O treino leva {op.days} dias do jogo.</p>}
          <button disabled={busy || !op} onClick={() => op && call("start_position_training", { p_pos: op.pos }, `Começou a treinar de ${NOME_POS[op.pos] ?? op.pos}: ${op.days} dias.`)} className="btn btn-gold !min-h-9 w-full text-xs">Começar treino</button>
        </div>
      )}
    </div>
  );
}
