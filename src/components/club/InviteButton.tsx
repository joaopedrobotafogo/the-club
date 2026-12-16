"use client";
import { useState } from "react";
import { UserPlus, Copy, Check, RefreshCw, X } from "lucide-react";
import { errMsg, supabase } from "@/lib/supabase/client";

/** gera e copia o link de convite do clube */
export function InviteButton() {
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function get(newOne = false) {
    const { data, error } = await supabase().rpc("club_invite", { p_new: newOne });
    if (error) return setErr(errMsg(error));
    setLink(`${location.origin}/convite/${data as string}`); setCopied(false);
  }
  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); }
  }
  return (
    <>
      <button className="btn btn-green text-sm" onClick={() => get()}><UserPlus size={16} /> Convidar amigos</button>
      {(link || err) && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label="Link de convite">
          <div className="panel w-full max-w-md p-5">
            <div className="flex items-center justify-between"><p className="font-pixel text-xl">Convidar amigos</p><button onClick={() => { setLink(null); setErr(null); }} aria-label="Fechar"><X /></button></div>
            {err ? <p className="mt-3 text-sm text-red">{err}</p> : (
              <>
                <p className="mt-1 text-sm text-muted">Quem abrir esse link cria a conta e já entra no clube, sem precisar de aprovação.</p>
                <div className="mt-3 flex gap-2"><input className="input flex-1" readOnly value={link ?? ""} onFocus={(e) => e.target.select()} aria-label="Link" />
                  <button className="btn btn-gold" onClick={copy}>{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copiado" : "Copiar"}</button></div>
                <button className="mt-3 flex items-center gap-1 text-xs text-muted hover:text-chalk" onClick={() => get(true)}><RefreshCw size={12} /> Gerar link novo (o antigo para de funcionar)</button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
