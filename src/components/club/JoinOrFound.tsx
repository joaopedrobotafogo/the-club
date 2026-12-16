"use client";
// Depois de criar o personagem: fundar um clube, entrar pelo link do amigo ou procurar e pedir para entrar.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Crown, Link2, Search, Send, Check } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { Crest } from "@/components/club/Crest";
import { Toast } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import type { ClubLite } from "@/lib/game/match";

type Found = ClubLite & { city: string | null; division: string | null; humans: number; pending?: boolean; president?: string | null };
/** aceita o link inteiro ou só o código */
export const inviteCode = (s: string) => s.trim().replace(/\/+$/, "").split("/").pop()?.split("?")[0]?.toLowerCase() ?? "";

export function JoinOrFound() {
  const live = useLive("clubes", "clube");
  const router = useRouter();
  const { refresh } = useGame();
  const [link, setLink] = useState("");
  const [inv, setInv] = useState<Found | null>(null);
  const [q, setQ] = useState("");
  const [list, setList] = useState<Found[]>([]);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const search = useCallback(async () => {
    const { data } = await supabase().rpc("find_clubs", { p_q: q.trim() || null });
    setList((data as Found[]) ?? []);
  }, [q, live]);
  useEffect(() => { const t = setTimeout(() => void search(), 250); return () => clearTimeout(t); }, [search]);
  useEffect(() => {
    const code = inviteCode(link);
    if (code.length < 6) { queueMicrotask(() => setInv(null)); return; }
    let alive = true;
    void supabase().rpc("invite_info", { p_code: code }).then(({ data }) => { if (alive) setInv((data as Found) ?? null); });
    return () => { alive = false; };
  }, [link]);

  async function joinInvite() {
    setBusy(true);
    const { error } = await supabase().rpc("join_by_invite", { p_code: inviteCode(link) });
    setBusy(false);
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    localStorage.removeItem("convite");
    await refresh(); router.replace("/jogo/clube");
  }
  async function ask(id: string) {
    const { error } = await supabase().rpc("request_join", { p_club: id, p_message: null });
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setToast({ t: "ok", m: "Pedido enviado! O presidente ou o treinador vai responder." }); void search();
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        <h1 className="title-caps text-3xl sm:text-4xl">Comece sua história</h1>
        <p className="mt-1 text-sm text-muted">Funde o seu clube ou jogue no clube de um amigo.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="panel flex flex-col p-5">
          <span className="grid size-12 place-items-center rounded-xl border-2 border-ink bg-gold text-ink"><Crown /></span>
          <h2 className="font-pixel mt-3 text-2xl">Fundar um clube</h2>
          <p className="mt-1 flex-1 text-sm text-muted">Você vira presidente: nome, cores, escudo, uniformes e a série em que o clube entra. Depois é só mandar o link para os amigos.</p>
          <Link href="/jogo/clube/fundar" className="btn btn-gold mt-4">Fundar meu clube</Link>
        </section>

        <section className="panel flex flex-col p-5">
          <span className="grid size-12 place-items-center rounded-xl border-2 border-ink bg-grass text-ink"><Link2 /></span>
          <h2 className="font-pixel mt-3 text-2xl">Tenho um convite</h2>
          <p className="mt-1 text-sm text-muted">Cole o link que seu amigo mandou. Com o link você entra direto, sem esperar aprovação.</p>
          <input className="input mt-3" placeholder="the-club.app/convite/…" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Link de convite" />
          {inv ? (
            <div className="mt-3 flex items-center gap-3 rounded-md border-2 border-grass/60 bg-grass/10 p-2.5">
              <Crest club={inv} size={40} />
              <div className="min-w-0 flex-1"><p className="font-pixel truncate">{inv.name}</p><p className="truncate text-xs text-muted">{inv.division ?? ""} • {inv.humans} amigo(s){inv.president ? ` • presidente ${inv.president}` : ""}</p></div>
            </div>
          ) : link && inviteCode(link).length >= 6 ? <p className="mt-2 text-xs text-red">Convite não encontrado. Confira o link.</p> : null}
          <button className="btn btn-green mt-auto pt-0" style={{ marginTop: "1rem" }} disabled={!inv || busy} onClick={joinInvite}><Check size={16} /> Entrar no clube</button>
        </section>

        <section className="panel flex flex-col p-5">
          <span className="grid size-12 place-items-center rounded-xl border-2 border-ink bg-blue text-ink"><Search /></span>
          <h2 className="font-pixel mt-3 text-2xl">Procurar um clube</h2>
          <p className="mt-1 text-sm text-muted">Busque pelo nome e peça para entrar. O presidente ou o treinador aceita.</p>
          <input className="input mt-3" placeholder="Nome do clube" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Nome do clube" />
          <ul className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {list.length === 0 && <li className="text-sm text-muted">Nenhum clube com esse nome.</li>}
            {list.map((c) => (
              <li key={c.id} className="flex items-center gap-2 rounded-md border border-line bg-bg2 p-2">
                <Crest club={c} size={30} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{c.name}</p><p className="truncate text-[11px] text-muted">{c.division ?? ""} • {c.humans} amigo(s)</p></div>
                {c.pending ? <span className="chip bg-panel2 text-muted">pedido enviado</span>
                  : <button className="btn btn-ghost !min-h-8 !px-2 text-xs" onClick={() => ask(c.id)}><Send size={13} /> Pedir</button>}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}
