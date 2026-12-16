"use client";
// Clubgram: a rede social do jogo, dentro de um celular.
// Todo humano tem perfil, posta foto/vídeo e vê todo mundo. As TVs também postam as fofocas.
import { useCallback, useEffect, useRef, useState } from "react";
import { Grand_Hotel } from "next/font/google";
import {
  Heart, MessageCircle, ImagePlus, Send, Trash2, X, ArrowLeft, Plus, ChevronDown, Home, Search, Clapperboard,
  Bookmark, SquarePlus, Grid3x3, Signal, MoreHorizontal } from "lucide-react";
import { useGame } from "@/components/layout/GameProvider";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Toast } from "@/components/ui/bits";
import { errMsg, supabase, SUPABASE_URL } from "@/lib/supabase/client";
import { ChannelLogo, CHANNEL_STYLE } from "@/components/pixel/ChannelLogo";
import { NewsCard } from "@/components/clubgram/NewsCard";
import type { Player } from "@/lib/game/types";

type Post = { id: number; player_id: string | null; channel: string | null; tag: string | null; caption: string | null; media_path: string | null; media_type: "image" | "video" | null; created_at: string };
type Lite = Pick<Player, "id" | "nickname" | "appearance" | "club_id" | "user_id" | "position" | "career" | "popularity">;
type Comment = { id: number; post_id: number; player_id: string; body: string; created_at: string };

const CHANNELS = CHANNEL_STYLE;
const script = Grand_Hotel({ subsets: ["latin"], weight: "400" });
const RING = "linear-gradient(45deg,#f9ce34,#ee2a7b 55%,#6228d7)";

function ChannelAvatar({ ch, size = 40 }: { ch: string; size?: number }) {
  return <div style={{ width: size, height: size }} className="grid shrink-0 place-items-center overflow-hidden rounded-full"><ChannelLogo ch={ch} className="h-full w-full !rounded-full p-[8%]" /></div>;
}
function PlayerAvatar({ p, size = 40 }: { p: Pick<Player, "appearance">; size?: number }) {
  return (
    <div style={{ width: size, height: size }} className="grid shrink-0 place-items-end justify-center overflow-hidden rounded-full bg-gradient-to-b from-[#2b3a5c] to-[#16203a]">
      <PixelPlayer appearance={p.appearance} size={size * 1.25} shadow={false} className="-mb-[18%]" />
    </div>
  );
}
/** anel colorido de story */
function Ring({ children, size, on = true }: { children: React.ReactNode; size: number; on?: boolean }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full p-[2.5px]" style={{ width: size, height: size, background: on ? RING : "#3a3f4b" }}>
      <span className="grid h-full w-full place-items-center rounded-full bg-black p-[2.5px]">{children}</span>
    </span>
  );
}
function useClock() {
  const [t, setT] = useState("");
  useEffect(() => {
    const f = () => setT(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }));
    f(); const id = setInterval(f, 20000); return () => clearInterval(id);
  }, []);
  return t;
}
const kfmt = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(".", ",")} mi` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(".", ",").replace(",0", "")} mil` : String(n);
const mediaUrl = (p: string) => `${SUPABASE_URL}/storage/v1/object/public/social/${p}`;
const ago = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  return s < 60 ? "agora" : s < 3600 ? `${Math.floor(s / 60)} min` : s < 86400 ? `${Math.floor(s / 3600)} h` : new Date(iso).toLocaleDateString("pt-BR");
};
type Profile = { kind: "player"; id: string } | { kind: "channel"; id: string } | null;
type View = "feed" | "busca" | "postar" | "reels";

/** embedded = dentro do celular da cidade (Vida): só a tela, sem a moldura do aparelho */
export function ClubgramApp({ embedded = false }: { embedded?: boolean }) {
  const { me, refresh } = useGame();
  const [posts, setPosts] = useState<Post[]>([]);
  const [people, setPeople] = useState<Record<string, Lite>>({});
  const [humans, setHumans] = useState<Lite[]>([]);
  const [likes, setLikes] = useState<Record<number, { n: number; mine: boolean }>>({});
  const [ncom, setNcom] = useState<Record<number, number>>({});
  const [open, setOpen] = useState<number | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [profile, setProfile] = useState<Profile>(null);
  const [view, setView] = useState<View>("feed");
  const [focus, setFocus] = useState<number | null>(null);
  const [burst, setBurst] = useState<number | null>(null);
  const [saved, setSaved] = useState<number[]>([]);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);
  const clock = useClock();
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => { void Promise.resolve().then(() => { try { setSaved(JSON.parse(localStorage.getItem("clubgram_salvos") ?? "[]")); } catch {} }); }, []);
  function toggleSave(id: number) {
    setSaved((s) => { const n = s.includes(id) ? s.filter((x) => x !== id) : [...s, id]; localStorage.setItem("clubgram_salvos", JSON.stringify(n)); return n; });
  }

  const load = useCallback(async () => {
    if (!me) return;
    const sb = supabase();
    let q = sb.from("social_posts").select("*").eq("world_id", me.world_id).order("id", { ascending: false }).limit(60);
    if (profile?.kind === "player") q = q.eq("player_id", profile.id).is("channel", null);
    if (profile?.kind === "channel") q = q.eq("channel", profile.id);
    const { data } = await q;
    const ps = (data as Post[]) ?? [];
    setPosts(ps);
    const ids = ps.map((p) => p.id);
    const pids = [...new Set(ps.map((p) => p.player_id).filter(Boolean))] as string[];
    const [{ data: lk }, { data: cm }, { data: pl }, { data: hu }] = await Promise.all([
      ids.length ? sb.from("social_likes").select("post_id, player_id").in("post_id", ids) : Promise.resolve({ data: [] }),
      ids.length ? sb.from("social_comments").select("post_id").in("post_id", ids) : Promise.resolve({ data: [] }),
      pids.length ? sb.from("players").select("id,nickname,appearance,club_id,user_id,position,career,popularity").in("id", pids) : Promise.resolve({ data: [] }),
      sb.from("players").select("id,nickname,appearance,club_id,user_id,position,career,popularity").eq("world_id", me.world_id).not("user_id", "is", null).order("popularity", { ascending: false }),
    ]);
    const L: Record<number, { n: number; mine: boolean }> = {};
    for (const l of (lk as { post_id: number; player_id: string }[]) ?? []) { L[l.post_id] ??= { n: 0, mine: false }; L[l.post_id].n++; if (l.player_id === me.id) L[l.post_id].mine = true; }
    setLikes(L);
    const C: Record<number, number> = {};
    for (const c of (cm as { post_id: number }[]) ?? []) C[c.post_id] = (C[c.post_id] ?? 0) + 1;
    setNcom(C);
    const all = [...((pl as Lite[]) ?? []), ...((hu as Lite[]) ?? [])];
    setPeople(Object.fromEntries(all.map((p) => [p.id, p])));
    setHumans((hu as Lite[]) ?? []);
  }, [me, profile]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  useEffect(() => {
    const sb = supabase();
    const ch = sb.channel("resenha").on("postgres_changes", { event: "INSERT", schema: "public", table: "social_posts" }, () => load()).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [load]);
  useEffect(() => { scroller.current?.scrollTo({ top: 0 }); }, [profile, view]);

  async function like(id: number, only = false) {
    if (only && likes[id]?.mine) return;
    setLikes((l) => ({ ...l, [id]: { n: (l[id]?.n ?? 0) + (l[id]?.mine ? -1 : 1), mine: !l[id]?.mine } }));
    const { error } = await supabase().rpc("social_like", { p_post: id });
    if (error) { setToast({ t: "erro", m: errMsg(error) }); load(); }
  }
  function doubleTap(id: number) { setBurst(id); setTimeout(() => setBurst((b) => (b === id ? null : b)), 800); like(id, true); }
  async function openComments(id: number) {
    setOpen(id); setComments([]);
    const { data } = await supabase().from("social_comments").select("*").eq("post_id", id).order("id");
    const cs = (data as Comment[]) ?? [];
    setComments(cs);
    const miss = [...new Set(cs.map((c) => c.player_id))].filter((p) => !people[p]);
    if (miss.length) {
      const { data: pl } = await supabase().from("players").select("id,nickname,appearance,club_id,user_id,position,career,popularity").in("id", miss);
      setPeople((x) => ({ ...x, ...Object.fromEntries(((pl as Lite[]) ?? []).map((p) => [p.id, p])) }));
    }
  }
  async function comment(id: number, body: string) {
    const { error } = await supabase().rpc("social_comment", { p_post: id, p_body: body });
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setNcom((c) => ({ ...c, [id]: (c[id] ?? 0) + 1 }));
    openComments(id);
  }
  async function del(id: number) {
    if (!confirm("Apagar esta publicação?")) return;
    const { error } = await supabase().rpc("social_delete", { p_post: id });
    if (error) return setToast({ t: "erro", m: errMsg(error) });
    setFocus(null); load();
  }
  async function share() {
    const url = `${location.origin}/jogo/resenha`;
    try { if (navigator.share) await navigator.share({ title: "Clubgram", url }); else { await navigator.clipboard.writeText(url); setToast({ t: "ok", m: "Link copiado!" }); } } catch {}
  }
  function goProfile(p: Profile) { setProfile(p); setFocus(null); setView("feed"); }
  function goHome() { setProfile(null); setFocus(null); setView("feed"); }
  if (!me) return null;

  const prof = profile?.kind === "player" ? people[profile.id] ?? humans.find((h) => h.id === profile.id) : null;
  const shown = view === "reels" ? posts.filter((p) => p.media_type === "video") : focus != null ? posts.filter((p) => p.id === focus) : posts;
  const handle = (n?: string) => (n ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9._]/g, "");

  const postCard = (p: Post) => {
    const author = p.player_id ? people[p.player_id] : null;
    const l = likes[p.id];
    const st = p.channel ? CHANNELS[p.channel] : null;
    return (
      <article key={p.id} className="border-b border-white/10 pb-3">
        <header className="flex items-center gap-2.5 px-3 py-2.5">
          <button onClick={() => goProfile(p.channel ? { kind: "channel", id: p.channel } : { kind: "player", id: p.player_id! })}>
            <Ring size={38}>{p.channel ? <ChannelAvatar ch={p.channel} size={31} /> : author && <PlayerAvatar p={author} size={31} />}</Ring>
          </button>
          <div className="min-w-0 flex-1 leading-tight">
            <button onClick={() => goProfile(p.channel ? { kind: "channel", id: p.channel } : { kind: "player", id: p.player_id! })} className="text-[14px] font-semibold">
              {p.channel ? handle(st?.name) : handle(author?.nickname) || "…"}
            </button>
            <p className="truncate text-[12px] text-white/60">
              {p.channel && author ? <>sobre <button className="font-medium text-white/80" onClick={() => goProfile({ kind: "player", id: author.id })}>{handle(author.nickname)}</button></> : p.tag ? `#${p.tag}` : ago(p.created_at)}
            </p>
          </div>
          {p.player_id === me.id && !p.channel
            ? <button onClick={() => del(p.id)} className="p-1 text-white/70 hover:text-red" aria-label="Apagar publicação"><Trash2 size={18} /></button>
            : <MoreHorizontal size={20} className="text-white/70" />}
        </header>
        <div className="relative select-none" onDoubleClick={() => doubleTap(p.id)}>
          {p.media_path ? (p.media_type === "video"
            ? <video src={mediaUrl(p.media_path)} controls playsInline loop className="max-h-[560px] w-full bg-black" />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={mediaUrl(p.media_path)} alt={p.caption ?? "foto"} className="max-h-[560px] w-full bg-black object-cover" loading="lazy" />)
            : p.channel ? (
              <NewsCard channel={p.channel} tag={p.tag} caption={p.caption} when={ago(p.created_at)}
                about={author ? <><PlayerAvatar p={author} size={22} /> <span>sobre <b>{handle(author.nickname)}</b></span></> : undefined} />
            ) : (
              <div className="relative flex aspect-square flex-col justify-between overflow-hidden p-6" style={{ background: "radial-gradient(90% 70% at 30% 20%, #ee2a7b55, #6228d733 45%, #000 80%)" }}>
                <p className="text-[13px] font-bold tracking-[0.3em] text-white/90">CLUBGRAM</p>
                <p className="text-[22px] font-bold leading-snug text-white">{p.caption}</p>
                <p className="text-[11px] uppercase tracking-widest text-white/50">{p.tag ? `#${p.tag}` : ago(p.created_at)}</p>
              </div>
            )}
          {burst === p.id && <Heart className="clubgram-burst pointer-events-none absolute left-1/2 top-1/2 text-white drop-shadow-[0_4px_20px_#0008]" size={96} fill="currentColor" />}
        </div>
        {st && (
          <button onClick={() => goProfile({ kind: "channel", id: p.channel! })} className="flex w-full items-center justify-between px-3 py-2.5 text-[14px] font-semibold" style={{ background: st.bg, color: st.fg }}>
            Ver perfil da {st.name} <span aria-hidden>›</span>
          </button>
        )}
        <div className="flex items-center gap-4 px-3 pt-2.5">
          <button onClick={() => like(p.id)} className="flex items-center gap-1.5 text-[14px] font-semibold active:scale-90" aria-label="Curtir">
            <Heart size={24} className={l?.mine ? "text-[#ff3040]" : ""} fill={l?.mine ? "currentColor" : "none"} /> {kfmt(l?.n ?? 0)}
          </button>
          <button onClick={() => openComments(p.id)} className="flex items-center gap-1.5 text-[14px] font-semibold" aria-label="Comentários"><MessageCircle size={24} className="-scale-x-100" /> {kfmt(ncom[p.id] ?? 0)}</button>
          <button onClick={share} aria-label="Compartilhar"><Send size={22} /></button>
          <button onClick={() => toggleSave(p.id)} className="ml-auto" aria-label="Salvar"><Bookmark size={24} fill={saved.includes(p.id) ? "currentColor" : "none"} /></button>
        </div>
        {p.caption && (p.media_path || p.channel) && <p className="px-3 pt-1.5 text-[14px]"><b className="font-semibold">{p.channel ? handle(st?.name) : handle(author?.nickname)}</b> {p.caption}</p>}
        {(ncom[p.id] ?? 0) > 0 && <button onClick={() => openComments(p.id)} className="px-3 pt-1 text-[14px] text-white/55">Ver {ncom[p.id] === 1 ? "o comentário" : `todos os ${ncom[p.id]} comentários`}</button>}
        <p className="px-3 pt-1 text-[11px] text-white/45">{ago(p.created_at)}</p>
      </article>
    );
  };

  return (
    <div className={embedded ? "h-dvh" : "mx-auto max-w-6xl"}>
      <div className={embedded ? "h-full" : "flex flex-col items-center gap-8 lg:flex-row lg:items-start lg:justify-center"}>
        {/* ===== o aparelho: celular no tablet pequeno, iPad deitado na tela toda no PC ===== */}
        <div className={embedded ? "relative h-full w-full" : "relative w-full max-w-[410px] sm:max-w-[320px] sm:rounded-[56px] sm:bg-gradient-to-b sm:from-[#3a3f4a] sm:to-[#1c1f26] sm:p-[11px] sm:shadow-[0_40px_80px_-30px_#000,inset_0_0_0_2px_#5a606c] lg:max-w-none lg:rounded-[40px] lg:from-[#2b2f37] lg:to-[#15181d] lg:p-[18px]"}>
          <span className="absolute -left-[3px] top-[120px] hidden h-8 w-[3px] rounded-l bg-[#4a4f5a] sm:block lg:hidden" />
          <span className="absolute -left-[3px] top-[170px] hidden h-14 w-[3px] rounded-l bg-[#4a4f5a] sm:block lg:hidden" />
          <span className="absolute -right-[3px] top-[180px] hidden h-20 w-[3px] rounded-r bg-[#4a4f5a] sm:block lg:hidden" />
          {/* iPad: câmera na borda e botões em cima */}
          <span className="absolute left-1/2 top-[6px] hidden h-[7px] w-[7px] -translate-x-1/2 rounded-full bg-[#0b0d10] ring-1 ring-[#3a3f4a] lg:block" />
          <span className="absolute -top-[3px] right-[70px] hidden h-[3px] w-12 rounded-t bg-[#4a4f5a] lg:block" />
          <span className="absolute -top-[3px] right-[130px] hidden h-[3px] w-12 rounded-t bg-[#4a4f5a] lg:block" />
          <div className={embedded ? "relative flex h-full flex-col overflow-hidden bg-black text-white" : "relative flex h-[calc(100dvh-150px)] flex-col overflow-hidden rounded-2xl bg-black text-white sm:h-auto sm:aspect-[9/19.5] sm:rounded-[46px] lg:aspect-auto lg:h-[calc(100dvh-170px)] lg:rounded-[24px]"}>
            {/* status bar */}
            <div className="relative flex h-12 shrink-0 items-center justify-between px-7 pt-1 text-[15px] font-semibold">
              <span className="rounded-full bg-[#34c759] px-2.5 py-0.5 text-[14px] tabular-nums text-black">{clock || "--:--"}</span>
              <span className="absolute left-1/2 top-2.5 hidden h-[30px] w-[110px] -translate-x-1/2 rounded-full bg-black ring-1 ring-white/5 sm:block lg:hidden" />
              <span className="flex items-center gap-1.5 text-[13px]"><Signal size={15} strokeWidth={2.6} /> 5G
                <span className="relative ml-0.5 grid h-[15px] w-[27px] place-items-center rounded-[5px] bg-white/90 text-[10px] font-bold text-black">80</span>
              </span>
            </div>
            <div className="flex min-h-0 flex-1">
            {/* iPad: menu lateral */}
            <aside className="hidden w-56 shrink-0 flex-col border-r border-white/10 px-3 py-2 lg:flex xl:w-60">
              <button onClick={goHome} className={`${script.className} mb-4 px-3 text-left text-[34px] leading-none`}>Clubgram</button>
              {([
                ["Início", Home, view === "feed" && !profile, goHome],
                ["Pesquisar", Search, view === "busca", () => { setProfile(null); setFocus(null); setView("busca"); }],
                ["Criar", SquarePlus, view === "postar", () => { setProfile(null); setFocus(null); setView("postar"); }],
                ["Reels", Clapperboard, view === "reels", () => { setProfile(null); setFocus(null); setView("reels"); }],
              ] as const).map(([label, I, on, go]) => (
                <button key={label} onClick={go} className={`flex items-center gap-4 rounded-xl px-3 py-3 text-[15px] transition hover:bg-white/10 ${on ? "font-bold" : ""}`}>
                  <I size={24} strokeWidth={on ? 2.6 : 1.8} /> {label}
                </button>
              ))}
              <button onClick={() => goProfile({ kind: "player", id: me.id })} className={`flex items-center gap-4 rounded-xl px-3 py-3 text-[15px] transition hover:bg-white/10 ${profile?.kind === "player" && profile.id === me.id ? "font-bold" : ""}`}>
                <PlayerAvatar p={me} size={26} /> Perfil
              </button>
              <p className="mt-auto px-3 pb-1 text-[11px] text-white/35">Toque duas vezes na foto para curtir.</p>
            </aside>
            <div className="flex min-w-0 flex-1 flex-col">
            {/* topo do app */}
            <div className="flex h-12 shrink-0 items-center justify-between px-4 lg:mx-auto lg:w-full lg:max-w-[580px]">
              {profile || focus != null || view !== "feed"
                ? <button onClick={() => (focus != null ? setFocus(null) : goHome())} aria-label="Voltar"><ArrowLeft size={26} /></button>
                : <button onClick={() => setView("postar")} aria-label="Nova publicação"><Plus size={28} /></button>}
              <button onClick={goHome} className={`${script.className} flex items-center gap-1 text-[32px] leading-none ${!profile && focus == null && view === "feed" ? "lg:invisible" : ""}`}>
                {profile ? <span className="font-sans text-[18px] font-bold">{profile.kind === "channel" ? handle(CHANNELS[profile.id].name) : handle(prof?.nickname)}</span> : view === "busca" ? <span className="font-sans text-[18px] font-bold">Explorar</span> : view === "postar" ? <span className="font-sans text-[18px] font-bold">Nova publicação</span> : view === "reels" ? <span className="font-sans text-[18px] font-bold">Reels</span> : <>Clubgram <ChevronDown size={18} className="mt-1.5" /></>}
              </button>
              <button onClick={() => setView("reels")} aria-label="Vídeos"><Heart size={26} /></button>
            </div>

            <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] lg:[&>*]:mx-auto lg:[&>*]:max-w-[540px]">
              {view === "postar" && <div className="p-3"><Composer meId={me.id} onPosted={async () => { await refresh(); goHome(); load(); if (embedded) window.top?.postMessage({ type: "theclub:atualizar" }, location.origin); }} msg={(t, m) => setToast({ t, m })} /></div>}

              {view === "busca" && (
                <div className="space-y-1 p-3">
                  <p className="px-1 pb-1 text-[13px] font-semibold text-white/60">Emissoras</p>
                  {Object.keys(CHANNELS).map((c) => (
                    <button key={c} onClick={() => goProfile({ kind: "channel", id: c })} className="flex w-full items-center gap-3 rounded-xl p-2 text-left active:bg-white/10">
                      <ChannelAvatar ch={c} size={46} />
                      <span><span className="block text-[14px] font-semibold">{handle(CHANNELS[c].name)}</span><span className="block text-[13px] text-white/55">{CHANNELS[c].bio}</span></span>
                    </button>
                  ))}
                  <p className="px-1 pb-1 pt-3 text-[13px] font-semibold text-white/60">Jogadores e treinadores</p>
                  {humans.map((h) => (
                    <button key={h.id} onClick={() => goProfile({ kind: "player", id: h.id })} className="flex w-full items-center gap-3 rounded-xl p-2 text-left active:bg-white/10">
                      <PlayerAvatar p={h} size={46} />
                      <span className="min-w-0"><span className="block truncate text-[14px] font-semibold">{handle(h.nickname)}{h.id === me.id ? " (você)" : ""}</span><span className="block text-[13px] text-white/55">{h.nickname} • {h.career === "treinador" ? "Treinador" : h.position} • {kfmt(h.popularity ?? 0)} seguidores</span></span>
                    </button>
                  ))}
                </div>
              )}

              {(view === "feed" || view === "reels") && (
                <>
                  {/* perfil */}
                  {profile && focus == null && (
                    <div className="px-4 pb-3">
                      <div className="flex items-center gap-6">
                        <Ring size={88}>{profile.kind === "channel" ? <ChannelAvatar ch={profile.id} size={77} /> : prof && <PlayerAvatar p={prof} size={77} />}</Ring>
                        <div className="grid flex-1 grid-cols-3 text-center">
                          <span><b className="block text-[17px]">{posts.length}</b><span className="text-[13px]">posts</span></span>
                          <span><b className="block text-[17px]">{kfmt(profile.kind === "channel" ? 1_200_000 : (prof?.popularity ?? 0) * 37)}</b><span className="text-[13px]">seguidores</span></span>
                          <span><b className="block text-[17px]">{humans.length}</b><span className="text-[13px]">seguindo</span></span>
                        </div>
                      </div>
                      <p className="mt-3 text-[14px] font-semibold">{profile.kind === "channel" ? CHANNELS[profile.id].name : prof?.nickname}</p>
                      <p className="text-[14px] text-white/75">{profile.kind === "channel" ? CHANNELS[profile.id].bio : `${prof?.career === "treinador" ? "Treinador" : `Jogador • ${prof?.position}`} ⚽ The Club`}</p>
                      {profile.kind === "player" && profile.id === me.id && <button onClick={() => setView("postar")} className="mt-3 w-full rounded-lg bg-white/15 py-1.5 text-[14px] font-semibold">Nova publicação</button>}
                      <div className="mt-4 flex justify-center border-t border-white/15 pt-2.5"><Grid3x3 size={22} /></div>
                      <div className="mt-2 grid grid-cols-3 gap-[2px] -mx-4">
                        {posts.map((p) => (
                          <button key={p.id} onClick={() => setFocus(p.id)} className="relative aspect-square overflow-hidden bg-[#111]">
                            {p.media_path ? (p.media_type === "video"
                              ? <><video src={mediaUrl(p.media_path)} muted className="h-full w-full object-cover" /><Clapperboard size={16} className="absolute right-1.5 top-1.5" /></>
                              // eslint-disable-next-line @next/next/no-img-element
                              : <img src={mediaUrl(p.media_path)} alt="" className="h-full w-full object-cover" loading="lazy" />)
                              : <span className="grid h-full w-full place-items-center p-2 text-[11px] font-semibold leading-tight" style={{ background: p.channel ? `linear-gradient(160deg, ${CHANNELS[p.channel]?.bg}66, #000)` : "linear-gradient(160deg,#ee2a7b55,#6228d744,#000)" }}><span className="line-clamp-5">{p.caption}</span></span>}
                          </button>
                        ))}
                      </div>
                      {posts.length === 0 && <p className="py-10 text-center text-[14px] text-white/55">Nenhuma publicação ainda.</p>}
                    </div>
                  )}

                  {/* stories */}
                  {!profile && view === "feed" && focus == null && (
                    <div className="flex gap-3.5 overflow-x-auto px-3 pb-3 pt-1 [scrollbar-width:none]">
                      <button onClick={() => setView("postar")} className="flex w-[78px] shrink-0 flex-col items-center gap-1">
                        <span className="relative"><Ring size={76} on={false}><PlayerAvatar p={me} size={65} /></Ring>
                          <span className="absolute bottom-0 right-0 grid h-6 w-6 place-items-center rounded-full border-2 border-black bg-white text-black"><Plus size={16} strokeWidth={3} /></span></span>
                        <span className="w-full truncate text-center text-[12px]">Seu story</span>
                      </button>
                      {Object.keys(CHANNELS).map((c) => (
                        <button key={c} onClick={() => goProfile({ kind: "channel", id: c })} className="flex w-[78px] shrink-0 flex-col items-center gap-1">
                          <span className="relative"><Ring size={76}><ChannelAvatar ch={c} size={65} /></Ring>
                            <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-gradient-to-r from-[#ee2a7b] to-[#6228d7] px-1 text-[8px] font-bold leading-[13px] ring-2 ring-black">AO VIVO</span></span>
                          <span className="w-full truncate text-center text-[12px]">{handle(CHANNELS[c].name)}</span>
                        </button>
                      ))}
                      {humans.filter((h) => h.id !== me.id).map((h) => (
                        <button key={h.id} onClick={() => goProfile({ kind: "player", id: h.id })} className="flex w-[78px] shrink-0 flex-col items-center gap-1">
                          <Ring size={76}><PlayerAvatar p={h} size={65} /></Ring>
                          <span className="w-full truncate text-center text-[12px]">{handle(h.nickname)}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {(!profile || focus != null) && (
                    <>
                      {shown.map(postCard)}
                      {shown.length === 0 && <p className="py-16 text-center text-[14px] text-white/55">{view === "reels" ? "Nenhum vídeo ainda." : "Nada por aqui ainda. Poste a primeira!"}</p>}
                    </>
                  )}
                </>
              )}
            </div>
            </div>
            {/* iPad: coluna da direita */}
            <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-white/10 px-5 py-4 [scrollbar-width:none] lg:block xl:w-80">
              <button onClick={() => goProfile({ kind: "player", id: me.id })} className="mb-5 flex w-full items-center gap-3 text-left">
                <PlayerAvatar p={me} size={46} />
                <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{handle(me.nickname)}</span><span className="block text-[13px] text-white/55">Seu perfil</span></span>
                <span className="text-[12px] font-semibold text-[#0095f6]">Ver</span>
              </button>
              <p className="mb-2 text-[13px] font-semibold text-white/60">Emissoras</p>
              <div className="mb-5 space-y-1">
                {Object.keys(CHANNELS).map((c) => (
                  <button key={c} onClick={() => goProfile({ kind: "channel", id: c })} className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left hover:bg-white/5">
                    <ChannelAvatar ch={c} size={36} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{handle(CHANNELS[c].name)}</span><span className="block truncate text-[12px] text-white/50">{CHANNELS[c].bio}</span></span>
                  </button>
                ))}
              </div>
              <p className="mb-2 text-[13px] font-semibold text-white/60">Jogadores e treinadores</p>
              <div className="space-y-1">
                {humans.filter((h) => h.id !== me.id).slice(0, 8).map((h) => (
                  <button key={h.id} onClick={() => goProfile({ kind: "player", id: h.id })} className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left hover:bg-white/5">
                    <PlayerAvatar p={h} size={36} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{handle(h.nickname)}</span><span className="block text-[12px] text-white/50">{h.career === "treinador" ? "Treinador" : "Jogador"} • {h.popularity ?? 0} de fama</span></span>
                    <span className="text-[12px] font-semibold text-[#0095f6]">Ver</span>
                  </button>
                ))}
                {humans.filter((h) => h.id !== me.id).length === 0 && <p className="text-[12px] text-white/40">Ainda não tem outros jogadores no mundo.</p>}
              </div>
              <p className="mt-6 text-[11px] text-white/30">© 2026 Clubgram • The Club</p>
            </aside>
            </div>

            {/* barra de baixo */}
            <nav className="grid h-[58px] shrink-0 grid-cols-5 place-items-center border-t border-white/10 bg-black pb-1 lg:hidden">
              <button onClick={goHome} aria-label="Início"><Home size={26} strokeWidth={view === "feed" && !profile ? 2.6 : 1.8} /></button>
              <button onClick={() => { setProfile(null); setFocus(null); setView("busca"); }} aria-label="Explorar"><Search size={26} strokeWidth={view === "busca" ? 2.8 : 1.8} /></button>
              <button onClick={() => { setProfile(null); setFocus(null); setView("postar"); }} aria-label="Postar"><SquarePlus size={26} strokeWidth={view === "postar" ? 2.6 : 1.8} /></button>
              <button onClick={() => { setProfile(null); setFocus(null); setView("reels"); }} aria-label="Reels"><Clapperboard size={26} strokeWidth={view === "reels" ? 2.6 : 1.8} /></button>
              <button onClick={() => goProfile({ kind: "player", id: me.id })} aria-label="Meu perfil" className={`rounded-full ${profile?.kind === "player" && profile.id === me.id ? "ring-2 ring-white" : ""}`}><PlayerAvatar p={me} size={28} /></button>
            </nav>
            <div className="hidden h-6 shrink-0 place-items-center bg-black sm:grid"><span className="h-[5px] w-[134px] rounded-full bg-white/90" /></div>

            {/* comentários (folha de baixo) */}
            {open != null && (
              <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/50" onClick={() => setOpen(null)}>
                <div className="clubgram-sheet flex max-h-[70%] flex-col rounded-t-3xl bg-[#262626] lg:mx-auto lg:w-full lg:max-w-[580px]" onClick={(e) => e.stopPropagation()}>
                  <div className="flex flex-col items-center border-b border-white/10 py-2.5">
                    <span className="h-1 w-10 rounded-full bg-white/40" />
                    <p className="mt-2 text-[15px] font-semibold">Comentários</p>
                  </div>
                  <ul className="flex-1 space-y-3.5 overflow-y-auto p-4 text-[14px]">
                    {comments.map((c) => {
                      const a = people[c.player_id];
                      return (
                        <li key={c.id} className="flex gap-3">
                          {a ? <PlayerAvatar p={a} size={34} /> : <span className="h-[34px] w-[34px] rounded-full bg-white/10" />}
                          <div><p><b className="font-semibold">{handle(a?.nickname) || "…"}</b> <span className="text-[12px] text-white/50">{ago(c.created_at)}</span></p><p>{c.body}</p></div>
                        </li>
                      );
                    })}
                    {comments.length === 0 && <li className="py-6 text-center text-white/55">Ainda não há comentários.<br />Comece a conversa.</li>}
                  </ul>
                  <div className="flex items-center gap-2 border-t border-white/10 p-3">
                    <PlayerAvatar p={me} size={34} />
                    <CommentBox onSend={(b) => comment(open, b)} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* lado de fora (PC) */}
        <div className="hidden">
          <p className={`${script.className} text-6xl`}>Clubgram</p>
          <p className="text-muted">A rede social do The Club. Poste foto e vídeo, curta com dois toques, comente e fique de olho no que as emissoras falam de você.</p>
          <ul className="space-y-2 text-sm text-chalk/80">
            <li>• <b>+</b> ou o quadrado do meio: nova publicação</li>
            <li>• Toque num story para ver o perfil</li>
            <li>• Lupa: emissoras e jogadores</li>
            <li>• Claquete: só os vídeos</li>
          </ul>
        </div>
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function CommentBox({ onSend }: { onSend: (b: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onSend(v.trim()); setV(""); } }} className="flex flex-1 items-center gap-2 rounded-full border border-white/20 px-4 py-1.5">
      <input value={v} onChange={(e) => setV(e.target.value)} maxLength={500} placeholder="Adicione um comentário…" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-white/45" />
      <button disabled={!v.trim()} className="text-[14px] font-semibold text-[#0095f6] disabled:opacity-40">Publicar</button>
    </form>
  );
}

function Composer({ meId, onPosted, msg }: { meId: string; onPosted: () => void; msg: (t: "ok" | "erro", m: string) => void }) {
  const [cap, setCap] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inp = useRef<HTMLInputElement>(null);
  function pick(f: File | null) {
    if (f && f.size > 30 * 1024 * 1024) return msg("erro", "Arquivo grande demais (máx. 30 MB).");
    setFile(f); setPreview(f ? URL.createObjectURL(f) : null);
  }
  async function post() {
    setBusy(true);
    let path: string | null = null, type: string | null = null;
    if (file) {
      const ext = (file.name.split(".").pop() || (file.type.startsWith("video") ? "mp4" : "jpg")).toLowerCase();
      path = `${meId}/${crypto.randomUUID()}.${ext}`;
      type = file.type.startsWith("video") ? "video" : "image";
      const { error } = await supabase().storage.from("social").upload(path, file, { contentType: file.type, upsert: false });
      if (error) { setBusy(false); return msg("erro", errMsg(error)); }
    }
    const { error } = await supabase().rpc("social_post", { p_caption: cap, p_media_path: path, p_media_type: type });
    setBusy(false);
    if (error) return msg("erro", errMsg(error));
    setCap(""); pick(null); msg("ok", "Postado!"); onPosted();
  }
  return (
    <div className="space-y-3">
      <button onClick={() => inp.current?.click()} className="grid aspect-square w-full place-items-center overflow-hidden rounded-xl border border-dashed border-white/25 bg-white/5 text-white/60" hidden={!!preview}>
        <span className="flex flex-col items-center gap-2"><ImagePlus size={40} /> Escolher foto ou vídeo</span>
      </button>
      <textarea value={cap} onChange={(e) => setCap(e.target.value)} maxLength={1000} rows={3} placeholder="Escreva uma legenda…" className="w-full resize-none rounded-xl border border-white/15 bg-transparent p-3 text-[14px] outline-none placeholder:text-white/45 focus:border-white/40" />
      {preview && (
        <div className="relative">
          {file?.type.startsWith("video") ? <video src={preview} className="max-h-80 w-full rounded-xl bg-black" controls /> :
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="prévia" className="max-h-80 w-full rounded-xl bg-black object-contain" />}
          <button onClick={() => pick(null)} className="absolute right-2 top-2 rounded-full bg-ink/80 p-1" aria-label="Tirar arquivo"><X size={14} /></button>
        </div>
      )}
      <input ref={inp} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
      <button disabled={busy || (!cap.trim() && !file)} onClick={post} className="w-full rounded-lg bg-[#0095f6] py-2.5 text-[15px] font-semibold text-white disabled:opacity-40">{busy ? "Compartilhando…" : "Compartilhar"}</button>
    </div>
  );
}
