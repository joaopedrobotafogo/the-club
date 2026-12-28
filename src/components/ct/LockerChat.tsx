"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Megaphone, Reply, X } from "lucide-react";
import { useGame, useLive, homeKit } from "@/components/layout/GameProvider";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Crest } from "@/components/club/Crest";
import { Empty, Toast } from "@/components/ui/bits";
import { errMsg, supabase } from "@/lib/supabase/client";
import type { Player } from "@/lib/game/types";

type Msg = { id: number; club_id: string; author_player_id: string | null; author_coach_id: string | null; kind: string; body: string; reply_to: number | null; created_at: string };

export function LockerChat() {
  const { me, club, kits, myRoles, coach } = useGame();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [people, setPeople] = useState<Record<string, Player>>({});
  const [text, setText] = useState("");
  const [reply, setReply] = useState<Msg | null>(null);
  const [official, setOfficial] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const pulse = useLive("chat"), clubId = club?.id;
  const bottom = useRef<HTMLDivElement>(null);
  const canAnnounce = myRoles.some((r) => ["presidente", "diretor", "treinador"].includes(r));

  useEffect(() => {
    if (!club) return;
    const sb = supabase();
    sb.from("players").select("*").eq("club_id", club.id).then(({ data }: { data: Player[] | null }) => setPeople(Object.fromEntries((data ?? []).map((p) => [p.id, p]))));
    sb.from("locker_messages").select("*").eq("club_id", club.id).order("created_at", { ascending: false }).limit(150)
      .then(({ data }: { data: Msg[] | null }) => setMsgs((data ?? []).reverse()));
  }, [club]);
  // mensagem nova no vestiário: busca só as últimas
  useEffect(() => {
    if (!clubId || !pulse) return;
    let vivo = true;
    supabase().from("locker_messages").select("*").eq("club_id", clubId).order("created_at", { ascending: false }).limit(20)
      .then(({ data }: { data: Msg[] | null }) => {
        if (vivo) setMsgs((m) => { const tem = new Set(m.map((x) => x.id)); const novas = (data ?? []).filter((x) => !tem.has(x.id)).reverse(); return novas.length ? [...m, ...novas] : m; });
      });
    return () => { vivo = false; };
  }, [clubId, pulse]);

  useEffect(() => { const el = bottom.current?.parentElement; if (el) el.scrollTop = el.scrollHeight; }, [msgs.length]);
  const byId = useMemo(() => Object.fromEntries(msgs.map((m) => [m.id, m])), [msgs]);

  if (!me) return null;
  if (!club) return <Empty>Entre em um clube para acessar o vestiário.</Empty>;
  const kit = homeKit(kits);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    setText("");
    const kind = official && canAnnounce ? (myRoles.includes("treinador") ? "treinador" : "diretoria") : "mensagem";
    const { data, error } = await supabase().from("locker_messages")
      .insert({ club_id: club!.id, author_player_id: me!.id, kind, body, reply_to: reply?.id ?? null }).select().single();
    if (error) { setText(body); return setToast({ t: "erro", m: errMsg(error) }); }
    setReply(null); setOfficial(false);
    setMsgs((m) => (m.some((x) => x.id === data.id) ? m : [...m, data]));
  }

  const nameOf = (m: Msg) => (m.author_player_id ? people[m.author_player_id]?.nickname ?? "Ex-jogador" : m.author_coach_id ? coach?.name ?? "Treinador" : "The Club");

  return (
    <div className="flex h-[70dvh] max-h-[640px] min-h-[420px] flex-col">
      <div className="flex items-center gap-3 rounded-t-md border-2 border-line bg-bg2 px-4 py-3">
        <Crest club={club} size={34} />
        <div>
          <p className="font-pixel">Vestiário {club.short_name}</p>
          <p className="text-xs text-muted">{Object.values(people).filter((p) => p.user_id).length} humanos • {Object.keys(people).length} no elenco</p>
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto border-x-2 border-line bg-[#0b1326] px-3 py-4">
        {msgs.length === 0 && <Empty>Nenhuma mensagem. Puxe a resenha!</Empty>}
        {msgs.map((m) => {
          const mine = m.author_player_id === me.id;
          const author = m.author_player_id ? people[m.author_player_id] : null;
          if (m.kind === "sistema" || m.kind === "partida") {
            return <div key={m.id} className="mx-auto w-fit max-w-[90%] rounded-md bg-panel2 px-3 py-1 text-center text-xs text-muted">{m.body}</div>;
          }
          const official = m.kind === "treinador" || m.kind === "diretoria";
          const quoted = m.reply_to ? byId[m.reply_to] : null;
          return (
            <div key={m.id} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
              {!mine && <div className="shrink-0"><PixelPlayer estilo="novo" cabeca appearance={author?.appearance} kit={kit} size={26} shadow={false} /></div>}
              <div className={`group max-w-[78%] rounded-lg border-2 px-3 py-2 text-sm ${official ? "border-gold bg-gold/10" : mine ? "border-grass/50 bg-grass/20" : "border-line bg-panel"}`}>
                {!mine && <p className="text-xs font-bold text-blue">{nameOf(m)}</p>}
                {official && <p className="flex items-center gap-1 text-[11px] font-bold uppercase text-gold"><Megaphone size={11} /> Comunicado {m.kind === "treinador" ? "do treinador" : "da diretoria"}</p>}
                {quoted && <p className="mb-1 truncate rounded border-l-4 border-blue bg-black/25 px-2 py-1 text-xs text-muted">{nameOf(quoted)}: {quoted.body}</p>}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <div className="mt-0.5 flex items-center justify-end gap-2">
                  <button onClick={() => setReply(m)} className="text-muted opacity-60 hover:opacity-100" aria-label="Responder"><Reply size={12} /></button>
                  <span className="text-[10px] text-muted">{new Date(m.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      <form onSubmit={send} className="rounded-b-md border-2 border-line bg-bg2 p-2">
        {reply && (
          <div className="mb-2 flex items-center justify-between rounded bg-panel px-3 py-1.5 text-xs">
            <span className="truncate">Respondendo {nameOf(reply)}: {reply.body}</span>
            <button type="button" onClick={() => setReply(null)} aria-label="Cancelar resposta"><X size={14} /></button>
          </div>
        )}
        <div className="flex items-center gap-2">
          {canAnnounce && (
            <button type="button" onClick={() => setOfficial(!official)} title="Enviar como comunicado oficial"
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-md border-2 ${official ? "border-ink bg-gold text-ink" : "border-line bg-panel text-muted"}`}><Megaphone size={18} /></button>
          )}
          <input className="input flex-1" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
            placeholder={official ? "Comunicado oficial…" : "Mensagem para o elenco…"} />
          <button className="btn btn-green h-11 w-11 shrink-0 !p-0" aria-label="Enviar"><Send size={18} /></button>
        </div>
      </form>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}
