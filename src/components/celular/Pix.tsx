"use client";
// PIX do ClubBank: manda dinheiro do jogo para os amigos do mesmo save e mostra o que foi e o que chegou.
import { useCallback, useEffect, useState } from "react";
import { Send } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { errMsg, supabase } from "@/lib/supabase/client";
import { brl } from "@/lib/game/attributes";

type Amigo = { id: string; nickname: string };
type Mov = { id: number; from_id: string; to_id: string; amount: number; msg: string | null; created_at: string };

export function Pix({ meId, saldo, esconder, onSent }: { meId?: string; saldo: number; esconder: boolean; onSent: () => void }) {
  const { world } = useGame();
  const worldId = world?.id;
  const live = useLive("jogadores");   // o saldo de alguém mudou: pode ter chegado PIX
  const [amigos, setAmigos] = useState<Amigo[]>([]);
  const [movs, setMovs] = useState<Mov[]>([]);
  const [para, setPara] = useState("");
  const [valor, setValor] = useState("");
  const [msg, setMsg] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; t: string } | null>(null);

  const carregar = useCallback(async () => {
    if (!worldId || !meId) return;
    const sb = supabase();
    const [a, m] = await Promise.all([
      sb.from("players").select("id,nickname").eq("world_id", worldId).not("user_id", "is", null).neq("id", meId).order("nickname"),
      sb.from("pix").select("id,from_id,to_id,amount,msg,created_at").order("created_at", { ascending: false }).limit(15),
    ]);
    setAmigos((a.data as Amigo[]) ?? []);
    setMovs((m.data as Mov[]) ?? []);
  }, [worldId, meId]);
  useEffect(() => { void Promise.resolve().then(carregar); }, [carregar, live]);

  const quanto = Math.floor(Number(valor.replace(/\D/g, "")) || 0);
  const nome = (id: string) => amigos.find((a) => a.id === id)?.nickname ?? "amigo";
  const money = (v: number) => (esconder ? "R$ •••••" : brl(v));
  const pode = !!para && quanto >= 1 && quanto <= saldo;

  async function enviar() {
    if (!pode || busy) return;
    setBusy(true); setAviso(null);
    const { error } = await supabase().rpc("pix_enviar", { p_para: para, p_valor: quanto, p_msg: msg });
    setBusy(false); setConfirmar(false);
    if (error) return setAviso({ ok: false, t: errMsg(error) });
    setAviso({ ok: true, t: `PIX de ${brl(quanto)} enviado para ${nome(para)}.` });
    setValor(""); setMsg("");
    await carregar(); onSent();
  }

  const campo = "min-h-11 w-full border-2 border-line bg-panel2 px-3 text-base";
  return (
    <section className="panel space-y-2 p-4">
      <h2 className="flex items-center gap-2 text-xs font-bold uppercase text-muted"><Send size={14} className="text-grass" /> Mandar PIX</h2>
      {amigos.length === 0 ? <p className="text-sm text-muted">Nenhum amigo no seu save ainda.</p> : (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (pode) setConfirmar(true); }} onKeyDown={(e) => e.stopPropagation()}>
          <label className="block text-xs text-muted">Para
            <select className={campo} value={para} onChange={(e) => { setPara(e.target.value); setConfirmar(false); }}>
              <option value="">Escolha um amigo</option>
              {amigos.map((a) => <option key={a.id} value={a.id}>{a.nickname}</option>)}
            </select>
          </label>
          <label className="block text-xs text-muted">Valor (R$)
            <input className={campo} inputMode="numeric" value={valor} placeholder="0" onChange={(e) => { setValor(e.target.value.replace(/\D/g, "").slice(0, 12)); setConfirmar(false); }} />
          </label>
          <label className="block text-xs text-muted">Recado (opcional)
            <input className={campo} maxLength={60} value={msg} onChange={(e) => setMsg(e.target.value)} />
          </label>
          {quanto > saldo && <p className="text-xs text-red">Você tem {money(saldo)}.</p>}
          {confirmar ? (
            <div className="space-y-2">
              <p className="text-sm">Mandar <b>{brl(quanto)}</b> para <b>{nome(para)}</b>? Não dá pra desfazer.</p>
              <div className="flex gap-2">
                <button type="button" className="btn btn-ghost flex-1" onClick={() => setConfirmar(false)}>Voltar</button>
                <button type="button" className="btn btn-green flex-1" disabled={busy} onClick={enviar}>{busy ? "Enviando…" : "Confirmar"}</button>
              </div>
            </div>
          ) : <button className="btn btn-green w-full" disabled={!pode}>Enviar PIX</button>}
        </form>
      )}
      {aviso && <p role="status" className={`text-sm ${aviso.ok ? "text-grass" : "text-red"}`}>{aviso.t}</p>}
      {movs.length > 0 && (
        <ul className="divide-y divide-line border-t-2 border-line pt-1">
          {movs.map((x) => {
            const saiu = x.from_id === meId;
            return (
              <li key={x.id} className="flex items-center gap-2 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{saiu ? `Para ${nome(x.to_id)}` : `De ${nome(x.from_id)}`}</p>
                  <p className="truncate text-[11px] text-muted">{new Date(x.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })}{x.msg ? ` • ${x.msg}` : ""}</p>
                </div>
                <span className={`text-sm font-bold ${saiu ? "text-red" : "text-grass"}`}>{esconder ? "•••" : `${saiu ? "-" : "+"}${brl(x.amount)}`}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
