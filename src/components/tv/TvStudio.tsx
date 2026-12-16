"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, SkipBack, SkipForward, Shuffle } from "lucide-react";
import { Crest } from "@/components/club/Crest";
import { PlayerFace } from "@/components/player/PlayerFace";
import { buildShow, statLine, type Card, type ChannelId, type Segment, type TvData, type TvPlayer } from "@/lib/game/tv";
import type { ClubLite } from "@/lib/game/match";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { ChannelLogo } from "@/components/pixel/ChannelLogo";
import { useGame } from "@/components/layout/GameProvider";
import { drawSala } from "@/lib/pixel/vida";
import { drawEstudio, EST_W, EST_H } from "@/lib/pixel/estudio";
import { useTod } from "@/lib/pixel/useClubScene";

export type Headline = { id: string; kind: string; title: string; body: string | null; created_at: string };
export type EspnData = {
  results: { home: ClubLite; away: ClubLite; hg: number; ag: number }[];
  round: number | null;
  table: { club: ClubLite; pts: number; pos: number; j: number; sg: number }[];
  scorers: TvPlayer[];
  serie: string;
};

const CHANNELS: Record<ChannelId, { id: ChannelId; name: string; logo: string; show: string; host?: "caze" | "neto"; hostName?: string; accent: string; bg: string; num: number }> = {
  cazetv: { id: "cazetv", num: 7, name: "CazéTV", logo: "/tv/cazetv.png", show: "Resenha CazéTV", host: "caze", hostName: "Cazé", accent: "#ffd400",
    bg: "radial-gradient(120% 90% at 30% 110%, #3b1d6e 0%, #160b2e 55%, #07040f 100%)" },
  donos: { id: "donos", num: 13, name: "Os Donos da Bola", logo: "/tv/donos.png", show: "Os Donos da Bola", host: "neto", hostName: "Craque Neto", accent: "#ff8a1f",
    bg: "radial-gradient(120% 90% at 30% 110%, #b4520f 0%, #5a2406 55%, #1c0a02 100%)" },
  ge: { id: "ge", num: 4, name: "ge", logo: "/tv/ge.png", show: "ge • Giro do The Club", accent: "#06aa48",
    bg: "linear-gradient(180deg, #f6f7f6 0%, #e7ece8 100%)" },
  espn: { id: "espn", num: 32, name: "ESPN", logo: "/tv/espn.png", show: "SportsCenter The Club", accent: "#d50a0a",
    bg: "linear-gradient(160deg, #1a1a1d 0%, #2a0d0d 60%, #0d0d0f 100%)" },
};
const ORDER: ChannelId[] = ["cazetv", "donos", "ge", "espn"];
const fs = (cqw: number, min: number, max: number) => ({ fontSize: `clamp(${min}px, ${cqw}cqw, ${max}px)` });

export function TvStudio({ data, news, espn }: { data: TvData | null; news: Headline[]; espn: EspnData | null }) {
  const [ch, setCh] = useState<ChannelId>(() => ORDER[Math.floor(Math.random() * ORDER.length)]);
  const [round, setRound] = useState(0);
  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [intro, setIntro] = useState(true);
  const [noise, setNoise] = useState(true);
  const [w, setW] = useState(800);
  const { me } = useGame();
  const tod = useTod();
  const salaDraw = useMemo(() => drawSala({ me: me ? { app: me.appearance, outfit: me.wardrobe?.festa ?? "camiseta" } : null, tod }), [me, tod]);
  const screen = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = screen.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const day = useMemo(() => new Date().toDateString(), []);
  const cfg = CHANNELS[ch];
  const segs: Segment[] = useMemo(() => (cfg.host && data ? buildShow(cfg.host, data, `${day}#${round}`) : []), [cfg.host, data, day, round]);
  const slides = useMemo(() => {
    if (ch === "ge") return Math.max(1, Math.min(8, news.length));
    if (ch === "espn") return 3;
    return segs.length;
  }, [ch, news.length, segs.length]);
  const seg = segs[idx];
  const text = seg?.text ?? "";

  const tune = useCallback((c: ChannelId, newRound = false) => {
    setCh(c); setIdx(0); setTyped(0); setIntro(true); setNoise(true); setPlaying(true);
    if (newRound) setRound((r) => r + 1);
  }, []);

  // chiado e vinheta ao trocar de canal
  useEffect(() => { if (!noise) return; const t = setTimeout(() => setNoise(false), 450); return () => clearTimeout(t); }, [noise]);
  useEffect(() => { if (!intro || noise) return; const t = setTimeout(() => setIntro(false), 1700); return () => clearTimeout(t); }, [intro, noise]);

  // máquina de escrever
  useEffect(() => {
    if (intro || !cfg.host || typed >= text.length) return;
    const t = setTimeout(() => setTyped((n) => Math.min(text.length, n + 2)), 32);
    return () => clearTimeout(t);
  }, [intro, cfg.host, typed, text.length]);

  // avança sozinho
  useEffect(() => {
    if (intro || !playing) return;
    const done = cfg.host ? typed >= text.length : true;
    if (!done) return;
    if (idx >= slides - 1 && cfg.host) return; // fim do programa
    const wait = cfg.host ? Math.max(2200, text.length * 22) : 7000;
    const t = setTimeout(() => { setIdx((i) => (i + 1) % slides); setTyped(0); }, wait);
    return () => clearTimeout(t);
  }, [intro, playing, typed, text.length, idx, slides, cfg.host]);

  const go = (d: number) => { setIdx((i) => Math.max(0, Math.min(slides - 1, i + d))); setTyped(0); setIntro(false); };
  const talking = !!cfg.host && !intro && typed < text.length;
  const finished = !!cfg.host && !intro && idx === slides - 1 && typed >= text.length;
  const ticker = news.length ? news.slice(0, 12).map((n) => n.title) : ["Bem-vindo ao universo The Club", "Treine todo dia para evoluir", "Mercado abre em breve"];

  return (
    <div className="space-y-3">
      <div className="relative md:aspect-[16/9] md:overflow-hidden md:rounded-xl md:border-2 md:border-line">
        <div className="absolute inset-0 hidden md:block"><PixelCanvas w={320} h={180} draw={salaDraw} fps={6} label="Sala de casa" /></div>
        <div className="relative rounded-lg border-[6px] border-[#1d2333] bg-black shadow-[0_0_40px_rgba(76,201,240,.25)] md:absolute md:left-[17.4%] md:top-[7.1%] md:h-[60.9%] md:w-[65.4%] md:rounded-none md:border-0">
          <div ref={screen} className="@container relative aspect-[16/10] w-full overflow-hidden md:aspect-auto md:h-full">
            <div key={ch + round} className="tv-on absolute inset-0" style={{ background: cfg.bg }}>
              {cfg.host ? (
                <HostShow cfg={cfg} seg={seg} text={text.slice(0, typed)} talking={talking} intro={intro} w={w} finished={finished}
                  onReplay={() => tune(ch)} onNew={() => tune(ch, true)} />
              ) : ch === "ge" ? <GeShow news={news} idx={idx} intro={intro} /> : <EspnShow espn={espn} idx={idx} intro={intro} w={w} />}

              {/* marca do canal + ao vivo */}
              <div className="absolute left-[2.5%] top-[4%] flex items-center gap-1 rounded-sm bg-[#e10600] px-[0.8cqw] py-[0.3cqw] font-bold text-white" style={fs(1.3, 8, 13)}>
                <span className="blink">●</span> AO VIVO
              </div>
              <div className="absolute right-[2.5%] top-[3.5%] h-[9%] w-[12%] opacity-90"><ChannelLogo ch={ch} className="h-full w-full" /></div>

              {/* letreiro */}
              <div className="absolute inset-x-0 bottom-0 flex h-[7%] items-center overflow-hidden bg-black/85 text-white" style={fs(1.45, 9, 14)}>
                <span className="z-10 flex h-full shrink-0 items-center px-[1.2cqw] font-bold text-ink" style={{ background: cfg.accent }}>ÚLTIMAS</span>
                <div className="tv-marquee flex whitespace-nowrap">
                  {[...ticker, ...ticker].map((t, i) => <span key={i} className="px-[2cqw]">• {t}</span>)}
                </div>
              </div>
            </div>
            <div className="tv-scan pointer-events-none absolute inset-0" />
            {noise && <div className="tv-static pointer-events-none absolute inset-0" />}
          </div>
        </div>
      </div>

      {/* legenda no celular */}
      {cfg.host && seg && !intro && (
        <div className="panel min-h-[64px] p-3 text-sm md:hidden">
          <b style={{ color: cfg.accent }}>{cfg.hostName}:</b> {text.slice(0, typed)}<span className="blink">▌</span>
        </div>
      )}

      {/* controle remoto */}
      <div className="panel flex flex-wrap items-center gap-2 p-2">
        {ORDER.map((c) => (
          <button key={c} onClick={() => tune(c)} aria-pressed={ch === c}
            className={`flex items-center gap-2 rounded-md border-2 px-2 py-1.5 text-sm transition ${ch === c ? "border-gold bg-panel2" : "border-line bg-bg2 hover:border-muted"}`}>
            <ChannelLogo ch={c} />
            <span className="hidden sm:inline">{CHANNELS[c].name}</span>
            <span className="font-jersey text-muted">{CHANNELS[c].num}</span>
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <button className="btn btn-ghost px-2 py-1.5" onClick={() => go(-1)} aria-label="Voltar"><SkipBack size={16} /></button>
          <button className="btn btn-ghost px-2 py-1.5" onClick={() => setPlaying((p) => !p)} aria-label={playing ? "Pausar" : "Continuar"}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
          <button className="btn btn-ghost px-2 py-1.5" onClick={() => go(1)} aria-label="Avançar"><SkipForward size={16} /></button>
          {cfg.host && <button className="btn btn-ghost px-2 py-1.5" onClick={() => tune(ch, true)} aria-label="Novo programa"><Shuffle size={16} /></button>}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- programa com apresentador
function HostShow({ cfg, seg, text, talking, intro, w, finished, onReplay, onNew }: {
  cfg: (typeof CHANNELS)[ChannelId]; seg?: Segment; text: string; talking: boolean; intro: boolean; w: number; finished: boolean;
  onReplay: () => void; onNew: () => void;
}) {
  const cenario = useMemo(() => drawEstudio(cfg.host === "neto" ? "donos" : "cazetv"), [cfg.host]);
  if (intro) return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="tv-pop flex flex-col items-center gap-[2cqw]">
        <div className="h-[22cqw] w-[40cqw] shadow-2xl"><ChannelLogo ch={cfg.id} className="h-full w-full rounded-lg" /></div>
        <p className="font-pixel text-white drop-shadow" style={fs(2.6, 13, 28)}>com {cfg.hostName}</p>
      </div>
    </div>
  );
  return (
    <>
      {/* cenário do programa, atrás do apresentador */}
      <div className="absolute inset-0"><PixelCanvas w={EST_W} h={EST_H} draw={cenario} fps={4} className="object-cover object-bottom" label={`Cenário ${cfg.name}`} /></div>
      {/* apresentador */}
      <div className={`absolute bottom-[14%] left-[3%] h-[66%] drop-shadow-[0_6px_6px_rgba(0,0,0,.5)] ${talking ? "tv-talk" : "tv-breathe"}`} role="img" aria-label={cfg.hostName}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cfg.host === "neto" ? "/tv/neto.png" : "/tv/caze.png"} alt={cfg.hostName} className="pixelated h-full w-auto" draggable={false} />
      </div>

      {/* balão (no celular vai pra legenda) */}
      {seg && (
        <div key={seg.text} className="tv-pop absolute left-[26%] top-[14%] hidden w-[39%] rounded-lg border-[3px] border-ink bg-white p-[1.4cqw] font-semibold leading-snug text-ink shadow-[4px_4px_0_rgba(0,0,0,.45)] md:block" style={fs(1.75, 11, 19)}>
          {text}{talking && <span className="blink">▌</span>}
          <span className="absolute -left-[14px] bottom-[18%] h-0 w-0 border-y-[8px] border-r-[14px] border-y-transparent border-r-ink" />
        </div>
      )}

      {/* telão */}
      {seg?.card && <CardView key={idxKey(seg)} card={seg.card} accent={cfg.accent} w={w} />}

      {/* tarja */}
      <div className="absolute bottom-[8.5%] left-[2.5%] flex h-[7.5%] items-stretch overflow-hidden whitespace-nowrap rounded-sm shadow-lg" style={fs(1.5, 9, 15)}>
        <span className="flex items-center px-[1.2cqw] font-pixel text-ink [text-shadow:none]" style={{ background: cfg.accent }}>{cfg.show}</span>
        <span className="flex items-center bg-white px-[1.2cqw] font-bold text-ink">{cfg.hostName}</span>
      </div>

      {finished && (
        <div className="tv-pop absolute inset-x-0 top-[30%] mx-auto flex w-fit gap-2 rounded-lg bg-black/80 p-[1.5cqw]" style={fs(1.5, 11, 15)}>
          <button className="btn btn-ghost px-3 py-1.5 text-sm" onClick={onReplay}>Ver de novo</button>
          <button className="btn btn-gold px-3 py-1.5 text-sm" onClick={onNew}>Novo programa</button>
        </div>
      )}
    </>
  );
}
const idxKey = (s: Segment) => s.text.slice(0, 24);

function CardView({ card, accent, w }: { card: Card; accent: string; w: number }) {
  const face = Math.round(Math.max(52, Math.min(150, w * 0.14)));
  const crest = Math.round(Math.max(28, Math.min(90, w * 0.075)));
  return (
    <div className="tv-slide absolute right-[2.5%] top-[14%] flex h-[62%] w-[31%] flex-col overflow-hidden rounded-md border-[3px] bg-[#0b1020]/90 text-white shadow-2xl" style={{ borderColor: accent }}>
      {card.type === "player" && (
        <>
          <div className="px-[1cqw] py-[0.5cqw] font-bold uppercase text-ink" style={{ background: accent, ...fs(1.3, 8, 13) }}>{card.tag}</div>
          <div className="flex flex-1 flex-col items-center justify-center gap-[0.6cqw] p-[1cqw] text-center">
            <PlayerFace photo={card.p.photo_url} appearance={card.p.appearance} size={face} />
            <p className="font-pixel w-full truncate leading-tight" style={fs(2, 11, 22)}>{card.p.nickname}</p>
            <p className="flex items-center gap-[0.6cqw] text-white/80" style={fs(1.35, 9, 14)}>
              {card.p.club && <Crest club={card.p.club} size={Math.round(crest * 0.45)} />}
              {card.p.position} • {card.p.age} anos
            </p>
            <p className="font-jersey leading-none" style={{ color: accent, ...fs(3.6, 18, 40) }}>{card.p.overall}</p>
            {statLine(card.p) && <p className="text-white/70" style={fs(1.2, 8, 12)}>{statLine(card.p)}</p>}
          </div>
        </>
      )}
      {card.type === "score" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-[1cqw] p-[1cqw]">
          <p className="uppercase text-white/70" style={fs(1.3, 8, 13)}>{card.label}</p>
          <div className="flex items-center gap-[1cqw]">
            <Crest club={card.home} size={crest} />
            <span className="font-jersey" style={fs(4.5, 20, 48)}>{card.hg < 0 ? "x" : `${card.hg}-${card.ag}`}</span>
            <Crest club={card.away} size={crest} />
          </div>
          <p className="text-center font-semibold" style={fs(1.4, 9, 14)}>{card.home.short_name} x {card.away.short_name}</p>
        </div>
      )}
      {card.type === "club" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-[1cqw] p-[1cqw] text-center">
          <Crest club={card.club} size={Math.round(crest * 1.5)} />
          <p className="font-pixel" style={fs(2.2, 12, 24)}>{card.club.short_name}</p>
          {card.line && <p className="text-white/70" style={fs(1.3, 8, 13)}>Série {card.line}</p>}
        </div>
      )}
      {card.type === "table" && (
        <>
          <div className="px-[1cqw] py-[0.5cqw] font-bold uppercase text-ink" style={{ background: accent, ...fs(1.3, 8, 13) }}>{card.title}</div>
          <ol className="flex flex-1 flex-col justify-center gap-[0.4cqw] p-[1cqw]" style={fs(1.45, 9, 15)}>
            {card.rows.map((r) => (
              <li key={r.club.id} className={`flex items-center gap-[0.8cqw] rounded px-[0.6cqw] py-[0.3cqw] ${r.highlight ? "bg-white/20 font-bold" : ""}`}>
                <span className="w-[2.4cqw] text-right text-white/70">{r.pos}</span>
                <Crest club={r.club} size={Math.round(crest * 0.4)} />
                <span className="min-w-0 flex-1 truncate">{r.club.short_name}</span>
                <span className="font-jersey">{r.pts}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- ge: manchetes
function GeShow({ news, idx, intro }: { news: Headline[]; idx: number; intro: boolean }) {
  const n = news[idx];
  return (
    <div className="absolute inset-0 flex flex-col text-[#111]">
      <div className="flex h-[13%] items-center gap-[1.5cqw] bg-[#06aa48] px-[3%] pl-[16%] text-white">
        <span className="font-black" style={fs(2.6, 13, 26)}>ge</span>
        <span className="font-semibold opacity-90" style={fs(1.5, 9, 15)}>The Club • futebol entre amigos</span>
      </div>
      {intro ? <div className="grid flex-1 place-items-center"><span className="tv-pop font-black text-[#06aa48]" style={fs(9, 40, 100)}>ge</span></div> : !n ? (
        <div className="grid flex-1 place-items-center text-[#555]" style={fs(2, 12, 20)}>Sem notícias por enquanto.</div>
      ) : (
        <div className="flex flex-1 gap-[2.5%] p-[3%] pb-[9%]">
          <article key={n.id} className="tv-slide flex flex-[1.6] flex-col justify-center">
            <p className="font-bold uppercase text-[#06aa48]" style={fs(1.4, 9, 14)}>{n.kind} • {new Date(n.created_at).toLocaleDateString("pt-BR")}</p>
            <h3 className="mt-[1cqw] font-black leading-tight" style={fs(3.4, 15, 36)}>{n.title}</h3>
            {n.body && <p className="mt-[1.2cqw] line-clamp-3 text-[#333]" style={fs(1.7, 10, 18)}>{n.body}</p>}
          </article>
          <ul className="hidden flex-1 flex-col justify-center gap-[1cqw] border-l-2 border-[#06aa48]/30 pl-[2%] sm:flex" style={fs(1.35, 9, 14)}>
            {news.slice(0, 6).map((x, i) => (
              <li key={x.id} className={`line-clamp-2 ${i === idx ? "font-bold text-[#06aa48]" : "text-[#444]"}`}>{x.title}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- ESPN: resultados, tabela, artilharia
function EspnShow({ espn, idx, intro, w }: { espn: EspnData | null; idx: number; intro: boolean; w: number }) {
  const crest = Math.round(Math.max(14, Math.min(34, w * 0.026)));
  const title = ["Resultados", "Classificação", "Artilharia"][idx] ?? "";
  if (intro) return <div className="absolute inset-0 grid place-items-center"><span className="tv-pop font-black italic tracking-tight text-[#d50a0a]" style={fs(10, 44, 120)}>ESPN</span></div>;
  return (
    <div className="absolute inset-0 flex flex-col p-[3%] pb-[9%] pt-[10%] text-white">
      <p className="mb-[1cqw] flex items-baseline gap-[1.2cqw]">
        <span className="bg-[#d50a0a] px-[1cqw] font-black italic" style={fs(2.2, 12, 22)}>SPORTSCENTER</span>
        <span className="font-bold uppercase" style={fs(2, 11, 20)}>{title}{espn ? (idx === 2 ? " • todas as séries" : ` • Série ${espn.serie}`) : ""}{idx === 0 && espn?.round ? ` • rodada ${espn.round}` : ""}</span>
      </p>
      <div key={idx} className="tv-slide min-h-0 flex-1 overflow-hidden">
        {!espn ? <p className="text-white/70">Carregando…</p> : idx === 0 ? (
          espn.results.length === 0 ? <p className="text-white/70" style={fs(1.8, 11, 18)}>Nenhum jogo disputado ainda nesta temporada.</p> : (
            <ul className="grid grid-cols-2 gap-x-[2cqw] gap-y-[0.6cqw]" style={fs(1.5, 9, 15)}>
              {espn.results.slice(0, 8).map((r, i) => (
                <li key={i} className="flex items-center gap-[0.6cqw] border-b border-white/10 py-[0.3cqw]">
                  <span className="min-w-0 flex-1 truncate text-right">{r.home.short_name}</span><Crest club={r.home} size={crest} />
                  <span className="bg-white px-[0.8cqw] font-jersey text-ink">{r.hg}-{r.ag}</span>
                  <Crest club={r.away} size={crest} /><span className="min-w-0 flex-1 truncate">{r.away.short_name}</span>
                </li>
              ))}
            </ul>
          )
        ) : idx === 1 ? (
          <ol className="grid grid-flow-col grid-cols-2 grid-rows-8 gap-x-[2cqw]" style={fs(1.4, 8, 14)}>
            {espn.table.slice(0, 16).map((t) => (
              <li key={t.club.id} className={`flex items-center gap-[0.6cqw] border-b border-white/10 py-[0.25cqw] ${t.pos <= 3 ? "text-[#7CFC9A]" : t.pos > espn.table.length - 3 ? "text-[#ff8b8b]" : ""}`}>
                <span className="w-[2.5cqw] text-right">{t.pos}</span><Crest club={t.club} size={crest} />
                <span className="min-w-0 flex-1 truncate">{t.club.short_name}</span>
                <span className="text-white/60">{t.j}j</span><span className="w-[3cqw] text-right font-jersey">{t.pts}</span>
              </li>
            ))}
          </ol>
        ) : (
          espn.scorers.length === 0 ? <p className="text-white/70" style={fs(1.8, 11, 18)}>A artilharia aparece depois da primeira rodada.</p> : (
            <ol className="flex h-full items-end justify-center gap-[2cqw]">
              {espn.scorers.slice(0, 5).map((p, i) => (
                <li key={p.id} className="flex w-[17%] flex-col items-center text-center" style={fs(1.4, 8, 14)}>
                  <PlayerFace photo={p.photo_url} appearance={p.appearance} size={Math.round(Math.max(36, w * (i === 0 ? 0.1 : 0.075)))} />
                  <p className="mt-[0.4cqw] w-full truncate font-bold">{p.nickname}</p>
                  <p className="truncate text-white/60">{p.club?.short_name}</p>
                  <div className="mt-[0.5cqw] flex w-full items-center justify-center bg-[#d50a0a] font-jersey" style={{ height: `${(5 - i) * 2.2 + 3}cqw`, ...fs(3, 14, 32) }}>{p.gols}</div>
                </li>
              ))}
            </ol>
          )
        )}
      </div>
    </div>
  );
}
