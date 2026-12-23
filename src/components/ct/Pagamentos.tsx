"use client";
// Diretoria > Pagamentos: 40% do salário no dia 20 e 60% no dia 5. Só o presidente paga; quem está sem receber pode cobrar.
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Banknote, CheckCircle2, ChevronDown, Megaphone } from "lucide-react";
import { useLive } from "@/components/layout/GameProvider";
import { Empty } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";
import { diaMes, diasDeAtraso, NOME_PARTE, type Folha, type FolhaView } from "@/lib/game/salario";

export function Pagamentos({ msg, onDone }: { msg: (t: "ok" | "erro", m: string) => void; onDone: () => Promise<unknown> }) {
  const live = useLive("clube", "clubes", "mundo");
  const [v, setV] = useState<FolhaView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("salary_view");
    if (error) return setErr(errMsg(error));
    setErr(null); setV(data as FolhaView);
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function run(fn: string, args: Record<string, unknown>, ok: string) {
    setBusy(true);
    const { error } = await supabase().rpc(fn, args);
    setBusy(false);
    if (error) msg("erro", errMsg(error)); else msg("ok", ok);
    await Promise.all([load(), onDone()]);
  }

  if (err) return <p className="text-sm text-red">{err}</p>;
  if (!v) return <p className="text-muted">Carregando…</p>;
  const abertas = v.bills.filter((b) => !b.paid_on).reverse(), pagas = v.bills.filter((b) => b.paid_on);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><p className="label">Caixa do clube</p><p className="font-jersey text-4xl text-grass">{brl(v.budget)}</p></div>
        <div><p className="label">Folha do mês</p><p className="font-jersey text-4xl">{brl(v.payroll)}</p><p className="text-xs text-muted">40% no dia 20 e 60% no dia 5</p></div>
      </div>

      {v.my_late > 0 && !v.is_president && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border-2 border-red bg-red/10 p-3">
          <AlertTriangle size={20} className="shrink-0 text-red" />
          <p className="min-w-0 flex-1 text-sm">Seu salário está atrasado: <b>{brl(v.my_late)}</b>.</p>
          <button className="btn btn-red text-sm" disabled={busy || v.claimed} onClick={() => run("claim_salary", {}, "Cobrança enviada no vestiário.")}>
            <Megaphone size={15} /> {v.claimed ? "Você já cobrou hoje" : "Cobrar o presidente"}
          </button>
        </div>
      )}

      <div>
        <p className="label mb-2">A pagar</p>
        {abertas.length === 0 ? <Empty>Nenhuma folha aberta. Ela aparece aqui 3 dias antes de vencer.</Empty> : (
          <ul className="space-y-3">{abertas.map((b) => <Conta key={b.id} b={b} v={v} busy={busy} onPay={() => run("pay_salary", { p_bill: b.id }, `Salários pagos: ${brl(b.total)}.`)} />)}</ul>
        )}
        {!v.is_president && abertas.length > 0 && <p className="mt-2 text-xs text-muted">{v.president ? `Quem paga é o presidente, ${v.president}.` : "Sem presidente, a diretoria paga sozinha no dia, se houver caixa."}</p>}
      </div>

      {pagas.length > 0 && (
        <div>
          <p className="label mb-2">Já pagos</p>
          <ul className="divide-y divide-line rounded-md border-2 border-line bg-bg2">
            {pagas.map((b) => {
              const atraso = diasDeAtraso(b.due_on, b.paid_on!);
              return (
                <li key={b.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <CheckCircle2 size={16} className="shrink-0 text-grass" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{NOME_PARTE[b.part]} de {b.ref_month.slice(5, 7)}/{b.ref_month.slice(0, 4)}</p>
                    <p className="text-xs text-muted">Pago em {diaMes(b.paid_on!)}{atraso > 0 ? <span className="text-red">, {atraso} dia(s) atrasado</span> : ", em dia"}</p>
                  </div>
                  <b className="num">{brl(b.total)}</b>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function Conta({ b, v, busy, onPay }: { b: Folha; v: FolhaView; busy: boolean; onPay: () => void }) {
  const [ver, setVer] = useState(false);
  const atraso = diasDeAtraso(b.due_on, v.today), falta = b.total - v.budget;
  return (
    <li className={`rounded-md border-2 p-3 ${atraso > 0 ? "border-red bg-red/10" : "border-gold/60 bg-gold/10"}`}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-pixel">{NOME_PARTE[b.part]} de {b.ref_month.slice(5, 7)}/{b.ref_month.slice(0, 4)}</p>
          <p className={`text-sm ${atraso > 0 ? "font-bold text-red" : "text-muted"}`}>{atraso > 0 ? `Atrasado há ${atraso} dia(s): venceu em ${diaMes(b.due_on)}` : atraso === 0 ? "Vence hoje" : `Vence em ${diaMes(b.due_on)}`}</p>
        </div>
        <p className="font-jersey text-3xl">{brl(b.total)}</p>
        {v.is_president && <button className="btn btn-green" disabled={busy || falta > 0} onClick={onPay}><Banknote size={17} /> Pagar</button>}
      </div>
      {v.is_president && falta > 0 && <p className="mt-2 text-sm text-red">O caixa não cobre: faltam {brl(falta)}.</p>}
      <button className="mt-2 flex items-center gap-1 text-xs text-muted hover:text-chalk" aria-expanded={ver} onClick={() => setVer(!ver)}>
        <ChevronDown size={14} className={ver ? "rotate-180" : ""} /> {ver ? "Esconder" : "Ver"} quem recebe ({b.people})
      </button>
      {ver && (
        <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          {(b.items ?? []).map((i, n) => <li key={n} className="flex justify-between gap-2"><span className={`truncate ${i.human ? "font-bold text-grass" : ""}`}>{i.name}</span><span className="num">{brl(i.amount)}</span></li>)}
        </ul>
      )}
    </li>
  );
}
