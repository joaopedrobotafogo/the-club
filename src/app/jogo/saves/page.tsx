"use client";
// Meus saves: cada save é um mundo com temporada própria. Um personagem por save, até 5 por conta.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Save, Plus, LogIn, Trash2, Copy, Check, Users, Play } from "lucide-react";
import { useGame, useLive } from "@/components/layout/GameProvider";
import { Logo } from "@/components/ui/Logo";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Crest, type CrestClub } from "@/components/club/Crest";
import { errMsg, supabase } from "@/lib/supabase/client";
import type { Appearance } from "@/lib/game/pixel";

type SaveRow = {
  id: string; name: string; code: string | null; mine: boolean; active: boolean; year: number | null; season: number | null; game_date: string | null;
  humans: number; player: { id: string; nickname: string; career: string; position: string; overall: number; level: number; appearance: Appearance } | null;
  club: (CrestClub & { name: string; division: string | null }) | null;
};
const MAX = 5;

export default function Saves() {
  const { refresh, me } = useGame();
  const router = useRouter();
  const [rows, setRows] = useState<SaveRow[] | null>(null);
  const [name, setName] = useState("");
  const [year, setYear] = useState(2027);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<SaveRow | null>(null);

  const live = useLive("jogadores", "mundo");
  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("my_saves");
    if (error) setMsg({ ok: false, t: errMsg(error) });
    setRows((data as SaveRow[]) ?? []);
  }, [live]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("codigo");
    void Promise.resolve().then(() => { if (q) setCode(q.toUpperCase()); return load(); });
  }, [load]);

  const used = (rows ?? []).filter((r) => r.player || (r.mine && r.humans === 0)).length;

  async function go(world: string, hasPlayer: boolean) {
    await refresh();
    router.push(hasPlayer ? "/jogo" : "/jogo/criar-jogador");
    void world;
  }
  async function open(r: SaveRow) {
    setBusy(r.id);
    if (r.mine) {      // save que ficou pela metade na criação: termina de montar antes de entrar (não faz nada se já está pronto)
      const f = await supabase().rpc("finish_save", { p_world: r.id });
      if (f.error) { setBusy(null); return setMsg({ ok: false, t: errMsg(f.error) }); }
    }
    const { error } = await supabase().rpc("set_active_save", { p_world: r.id });
    setBusy(null);
    if (error) return setMsg({ ok: false, t: errMsg(error) });
    await go(r.id, !!r.player);
  }
  async function create() {
    setBusy("novo"); setMsg(null);
    // em duas etapas pra nenhuma passar do limite de tempo do banco: monta o mundo e depois sorteia a temporada
    const { data, error } = await supabase().rpc("create_save", { p_name: name, p_year: year });
    if (error) { setBusy(null); return setMsg({ ok: false, t: errMsg(error) }); }
    const world = (data as { world: string }).world;
    const f = await supabase().rpc("finish_save", { p_world: world });
    setBusy(null);
    if (f.error) { await load(); return setMsg({ ok: false, t: "O save foi criado, mas faltou sortear a temporada. Clique nele para terminar. (" + errMsg(f.error) + ")" }); }
    await go(world, false);
  }
  async function join() {
    setBusy("entrar"); setMsg(null);
    const { data, error } = await supabase().rpc("join_save", { p_code: code });
    setBusy(null);
    if (error) return setMsg({ ok: false, t: errMsg(error) });
    const d = data as { world: string; has_player: boolean };
    await go(d.world, d.has_player);
  }
  async function remove(r: SaveRow) {
    setConfirm(null); setBusy(r.id);
    const { data, error } = await supabase().rpc("delete_save", { p_world: r.id });
    setBusy(null);
    if (error) return setMsg({ ok: false, t: errMsg(error) });
    setMsg({ ok: true, t: data === "apagado" ? `Save "${r.name}" apagado.` : `Você saiu do save "${r.name}". Seu personagem ficou com a IA.` });
    await load(); await refresh();
  }
  function copy(r: SaveRow) {
    if (!r.code) return;
    void navigator.clipboard.writeText(`${location.origin}/jogo/saves?codigo=${r.code}`);
    setCopied(r.id); setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
      {!me && <div className="mx-auto w-40"><Logo /></div>}
      <div>
        <h1 className="font-pixel flex items-center gap-2 text-3xl"><Save className="text-gold" /> Meus saves</h1>
        <p className="mt-1 text-sm text-muted">Cada save é um mundo próprio, com os 60 clubes e uma temporada só dele. Em cada save você tem um personagem (jogador ou técnico). Até {MAX} saves por conta. Chame os amigos pelo código do save ou pelo convite do clube.</p>
      </div>

      {msg && <p className={`rounded-md p-2.5 text-sm ${msg.ok ? "bg-grass/15 text-grass" : "bg-red/15 text-red"}`}>{msg.t}</p>}

      <section className="grid gap-3 sm:grid-cols-2">
        {rows !== null && rows.length === 0 && (
          <div className="panel border-gold p-4 sm:col-span-2">
            <p className="font-pixel text-xl text-gold">Bem-vindo ao The Club!</p>
            <p className="mt-1 text-sm text-muted">Você ainda não tem nenhum save. Crie um mundo novo (temporada do zero) e chame os amigos pelo código, ou entre no save de um amigo com o código dele.</p>
          </div>
        )}
        {rows === null ? <p className="text-muted">Carregando…</p> : rows.map((r) => (
          <div key={r.id} className={`panel flex flex-col p-4 ${r.active ? "border-gold shadow-[0_0_30px_-12px_#e3b458]" : ""}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-pixel truncate text-xl">{r.name}</p>
                <p className="text-xs text-muted">Temporada {r.year ?? "?"}{r.game_date ? ` • ${new Date(r.game_date + "T12:00").toLocaleDateString("pt-BR")}` : ""} • <Users size={11} className="inline" /> {r.humans} {r.humans === 1 ? "amigo" : "amigos"}</p>
              </div>
              {r.active && <span className="chip shrink-0 bg-gold text-ink">Jogando</span>}
            </div>
            <div className="mt-3 flex min-h-14 items-center gap-3 rounded-md bg-bg2 p-2">
              {r.player ? (
                <>
                  <PixelPlayer appearance={r.player.appearance} size={40} shadow={false} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{r.player.nickname}</p>
                    <p className="text-xs text-muted">{r.player.career === "treinador" ? "Técnico" : `${r.player.position} • OVR ${r.player.overall}`} • Nv {r.player.level}</p>
                  </div>
                  {r.club && <span className="flex items-center gap-1.5 text-xs"><Crest club={r.club} size={22} /> {r.club.name}{r.club.division ? ` (${r.club.division})` : ""}</span>}
                </>
              ) : <p className="text-sm text-muted">Sem personagem ainda.</p>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-green !min-h-9 flex-1" disabled={busy === r.id} onClick={() => open(r)}>
                <Play size={15} /> {r.player ? (r.active ? "Continuar" : "Jogar este save") : "Criar personagem"}
              </button>
              {r.code && <button className="btn btn-ghost !min-h-9" onClick={() => copy(r)} title="Copiar link do save para os amigos">{copied === r.id ? <Check size={15} /> : <Copy size={15} />} {r.code}</button>}
              {(r.player || r.mine) && <button className="btn btn-ghost !min-h-9 text-red" onClick={() => setConfirm(r)} aria-label={`Apagar ou sair do save ${r.name}`}><Trash2 size={15} /></button>}
            </div>
          </div>
        ))}
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="panel p-4">
          <h2 className="font-pixel flex items-center gap-2 text-lg"><Plus size={18} className="text-grass" /> Novo save</h2>
          <p className="text-xs text-muted">Um mundo novinho: clubes, elencos e calendário do zero.</p>
          <label className="label mt-3 block">Nome do save</label>
          <input className="input" maxLength={40} placeholder={`Save ${used + 1}`} value={name} onChange={(e) => setName(e.target.value)} />
          <label className="label mt-2 block">Ano da temporada</label>
          <input className="input" type="number" min={2000} max={2100} value={year} onChange={(e) => setYear(Number(e.target.value) || 2027)} />
          <button className="btn btn-gold mt-3 w-full" disabled={busy === "novo" || used >= MAX} onClick={create}>
            {busy === "novo" ? "Criando o mundo…" : used >= MAX ? `Limite de ${MAX} saves` : "Criar save"}
          </button>
        </div>
        <div className="panel p-4">
          <h2 className="font-pixel flex items-center gap-2 text-lg"><LogIn size={18} className="text-blue" /> Entrar no save de um amigo</h2>
          <p className="text-xs text-muted">Peça o código de 6 letras do save (ou o link de convite do clube).</p>
          <label className="label mt-3 block">Código do save</label>
          <input className="input font-mono uppercase tracking-widest" maxLength={6} placeholder="ABC123" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <button className="btn btn-green mt-3 w-full" disabled={busy === "entrar" || code.trim().length < 6} onClick={join}>Entrar</button>
        </div>
      </section>

      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={() => setConfirm(null)}>
          <div className="panel w-full max-w-sm p-5" role="dialog" aria-label="Confirmar" onClick={(e) => e.stopPropagation()}>
            <p className="font-pixel text-xl">{confirm.mine && confirm.humans <= 1 ? "Apagar este save?" : "Sair deste save?"}</p>
            <p className="mt-2 text-sm text-muted">
              {confirm.mine && confirm.humans <= 1
                ? `O mundo "${confirm.name}" inteiro será apagado: clubes, jogos e seu personagem. Não dá pra desfazer.`
                : `Seu personagem em "${confirm.name}" passa para a IA e o save continua para os amigos. Não dá pra desfazer.`}
            </p>
            <div className="mt-4 flex gap-2">
              <button className="btn btn-ghost flex-1" onClick={() => setConfirm(null)}>Cancelar</button>
              <button className="btn flex-1 border-red bg-red text-ink" onClick={() => remove(confirm)}>{confirm.mine && confirm.humans <= 1 ? "Apagar" : "Sair"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
