"use client";
// Prévia da partida nova (sem login): campo ao vivo, cenas dos lances e o gol importante.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PixelCanvas } from "@/components/pixel/PixelCanvas";
import { SceneView, GoalCutscene, HalftimeLocker } from "@/components/match/MatchScenes";
import { CoachPanel } from "@/components/match/CoachPanel";
import type { Player } from "@/lib/game/types";
import type { MatchRow } from "@/lib/game/match";
import { Lance } from "@/components/game/Lance";
import type { Option } from "@/lib/game/lances";
import type { Attrs } from "@/lib/game/attributes";
import { drawPartidaAoVivo, drawLanceScene, drawGolCutscene, type LiveState, type MPlayer, type MSide, type Scene } from "@/lib/pixel/match";
import type { Appearance, KitDesign } from "@/lib/game/pixel";

const K = (p: string, s: string, shorts?: string) => ({ primary: p, secondary: s, shorts, pattern: "liso" }) as unknown as KitDesign;
const HK = K("#c8102e", "#ffffff", "#ffffff"), HG = K("#16a34a", "#0b0d14"), AK = K("#1d4ed8", "#ffffff", "#1e3a8a"), AG = K("#f59e0b", "#0b0d14");
const HAIRS = ["afro", "curto", "moicano", "topete", "careca", "cacheado", "espetado"] as const;
const mk = (pre: string, names: string[], kit: KitDesign, gkKit: KitDesign, humans: number[] = []): MPlayer[] =>
  names.map((n, i) => ({ id: `${pre}${i}`, name: n, num: i === 0 ? 1 : i + 1, gk: i === 0, human: humans.includes(i), kit: i === 0 ? gkKit : kit,
    app: { skin: (i * 2 + pre.length) % 6, hair: HAIRS[(i + pre.length) % HAIRS.length], hairColor: i % 4 } as Appearance }));
const HOME: MSide = { id: "h", tag: "AMIGOS FC", colors: { p: "#c8102e", s: "#ffffff" }, formation: "2-3-1", players: mk("h", ["Paredão", "Biel", "Toninho", "João", "Careca", "Dudu", "Matador"], HK, HG, [3]) };
const AWAY: MSide = { id: "a", tag: "RIVAL", colors: { p: "#1d4ed8", s: "#ffffff" }, formation: "3-2-1", players: mk("a", ["Muralha", "Zeca", "Tião", "Bruno", "Léo", "Fumaça", "Pipoca"], AK, AG) };

export default function PreviaPartida() {
  const st = useRef<LiveState>({ home: HOME, away: AWAY, running: true, attack: null, carrier: null, goal: null, heat: 0.7 });
  // eslint-disable-next-line react-hooks/refs -- o desenho só lê o ref a cada quadro, fora do render
  const draw = useMemo(() => drawPartidaAoVivo(() => st.current), []);
  const [scene, setScene] = useState<Scene | null>(null);
  const [n, setN] = useState(0);
  const [goal, setGoal] = useState(false);
  const [grid, setGrid] = useState(false);
  const [ht, setHt] = useState<null | { talk: string | null; eff: number | null }>(null);
  const [panel, setPanel] = useState(false);
  useEffect(() => { if (location.search.includes("quadros")) queueMicrotask(() => setGrid(true)); }, []);
  const h = HOME.players, a = AWAY.players;
  const base = { colors: HOME.colors, foeColors: AWAY.colors, minute: 78 };
  const SCENES: [string, Scene][] = [
    ["Chute: gol", { ...base, type: "chute", result: "gol", actor: h[6], gk: a[0], def: a[2], option: "colocado", label: "Chute colocado", decidedBy: null }],
    ["Chute: defesa", { ...base, type: "chute", result: "defesa", actor: h[3], gk: a[0], def: a[1], option: "forte", label: "Chute forte", decidedBy: "João" }],
    ["Cabeçada", { ...base, type: "chute", header: true, result: "gol", actor: h[4], gk: a[0], option: "cabeca", label: "Cabeçada", decidedBy: null }],
    ["Pênalti: gol", { ...base, type: "penalti", result: "gol", actor: h[3], gk: a[0], option: "alto_esq", label: "Alto no canto esquerdo", decidedBy: "João", gkChoice: "rasteiro_dir" }],
    ["Pênalti: defesa", { ...base, type: "penalti", result: "defesa", actor: h[6], gk: a[0], option: "rasteiro_dir", label: "Rasteiro na direita" }],
    ["Falta", { ...base, type: "falta", result: "gol", actor: h[5], gk: a[0], foes: a.slice(1, 5), option: "trivela", label: "De trivela" }],
    ["Escanteio: certo", { ...base, type: "escanteio", result: "certo", actor: h[5], target: h[4], gk: a[0], mates: [h[2], h[4], h[6], h[3]], foes: a.slice(1, 5), label: "Cruzar em Careca", decidedBy: "João" }],
    ["Escanteio: afastou", { ...base, type: "escanteio", result: "errado", actor: h[5], target: h[6], gk: a[0], mates: [h[2], h[4], h[6], h[3]], foes: a.slice(1, 5), label: "Cruzar em Matador" }],
    ["Passe", { ...base, type: "passe", result: "certo", actor: h[3], target: h[6], def: a[2], option: "enfiada", label: "Enfiada para Matador", decidedBy: "João" }],
    ["Passe errado", { ...base, type: "passe", result: "errado", actor: h[2], target: h[5], def: a[4], option: "lancamento", label: "Lançamento para Dudu" }],
    ["Drible: passou", { ...base, type: "drible", result: "certo", actor: h[3], def: a[2], label: "Elástico", decidedBy: "João" }],
    ["Drible: perdeu", { ...base, type: "drible", result: "errado", actor: h[5], def: a[1], label: "Caneta" }],
  ];
  const end = useCallback(() => setScene(null), []);
  const [dec, setDec] = useState<null | { sit: string; opts: Option[]; scene: Scene; w: number; until?: number }>(null);
  const ATTRS = { chute: 72, precisao: 66, passe_longo: 61, passe_curto: 78, visao: 70, controle: 58, cabeceio: 64, agilidade: 74, conducao: 69, velocidade: 80, forca: 55 } as unknown as Attrs;
  const o = (id: string, label: string, attr: string, diff: 1 | 2 | 3, extra: Partial<Option> = {}) => ({ id, label, attr, diff, win: "Deu certo!", lose: "Não deu!", ...extra }) as Option;
  const DECS: [string, { sit: string; opts: Option[]; scene: Scene; w: number }][] = [
    ["Decisão: escanteio", { w: 2, sit: "Escanteio a favor! Em quem você cruza?", scene: SCENES[6][1], opts: [
      o("esc_0", "Cruzar no 1º pau: Biel", "passe_longo", 1, { to_name: "Biel", zone: "no 1º pau", hint: "Cabeceio 81", style: "coletiva" }),
      o("esc_1", "Cruzar na marca do pênalti: Careca", "passe_longo", 2, { to_name: "Careca", zone: "na marca do pênalti", hint: "Cabeceio 77", style: "coletiva" }),
      o("esc_2", "Cruzar no 2º pau: Matador", "passe_longo", 3, { to_name: "Matador", zone: "no 2º pau", hint: "Cabeceio 69", style: "ousada" }),
      o("esc_3", "Cobrar curto com Toninho", "passe_curto", 1, { to_name: "Toninho", zone: "curto", hint: "Cabeceio 52", style: "coletiva" })] }],
    ["Decisão: passe", { w: 1, sit: "Você recebe no meio, time todo marcado.", scene: SCENES[8][1], opts: [
      o("curto", "Passe rasteiro → Dudu", "passe_curto", 1, { to_name: "Dudu", style: "coletiva", chem: 34, instr: "coletiva", ordered: true }), o("enfiada", "Enfiada entre zagueiros → Matador", "visao", 3, { to_name: "Matador", style: "ousada", instr: "coletiva", ordered: false }),
      o("tabela", "Tabelinha → Careca", "passe_curto", 2, { to_name: "Careca", style: "coletiva", chem: 12, instr: "coletiva", ordered: true }), o("inversao", "Inverter o jogo → Biel", "visao", 2, { to_name: "Biel", style: "coletiva", instr: "coletiva", ordered: true })] }],
    ["Decisão: chute (decisivo)", { w: 3, sit: "Cara a cara com o goleiro!", scene: SCENES[0][1], opts: [
      o("colocado", "Chute colocado", "precisao", 1, { style: "segura" }), o("cavadinha", "Cavadinha", "controle", 3, { style: "ousada" }),
      o("forte", "Chute forte", "chute", 2), o("driblar_gk", "Driblar o goleiro", "agilidade", 3, { style: "ousada" })] }],
    ["Decisão: pênalti", { w: 3, sit: "Pênalti! O estádio em silêncio…", scene: SCENES[3][1], opts: [
      o("alto_esq", "Alto no canto esquerdo", "precisao", 2), o("rasteiro_dir", "Rasteiro na direita", "precisao", 1, { style: "segura" }),
      o("paradinha", "Paradinha", "controle", 3, { style: "ousada" }), o("forte_meio", "Forte no meio", "chute", 2)] }],
  ];
  return (
    <div className="mx-auto max-w-5xl space-y-3 p-4">
      <h1 className="title-caps text-2xl">Prévia: partida nova</h1>
      <div className="panel relative overflow-hidden">
        <div className="relative aspect-[16/9]">
          <PixelCanvas w={320} h={180} draw={draw} fps={24} label="Partida ao vivo" />
          {scene && <SceneView key={n} scene={scene} onEnd={end} />}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-ghost !min-h-9" onClick={() => { st.current.attack = "home"; }}>Mandante ataca</button>
        <button className="btn btn-ghost !min-h-9" onClick={() => { st.current.attack = "away"; }}>Visitante ataca</button>
        <button className="btn btn-ghost !min-h-9" onClick={() => { st.current.goal = { side: "home", at: performance.now() / 1000 }; }}>Gol no campo</button>
        {SCENES.map(([l, s]) => <button key={l} className="btn btn-ghost !min-h-9" onClick={() => { setScene(s); setN((x) => x + 1); }}>{l}</button>)}
        {DECS.map(([l, d]) => <button key={l} className="btn btn-green !min-h-9" onClick={() => setDec({ ...d, until: Date.now() + 20000 })}>{l}</button>)}
        <button className="btn btn-gold !min-h-9" onClick={() => setHt({ talk: null, eff: null })}>Intervalo (vestiário)</button>
        <button className="btn btn-gold !min-h-9" onClick={() => setPanel((x) => !x)}>Prancheta do treinador</button>
        <button className="btn btn-gold !min-h-9" onClick={() => setGoal(true)}>Gol importante (virada 78&apos;)</button>
      </div>
      {grid && (
        <div className="space-y-3">
          {[...SCENES.map(([l, sc]) => [l, drawLanceScene(sc), [0.6, 1.2, 1.6, 2.4]] as const),
            ["Gol importante", drawGolCutscene({ scorer: h[3], mates: [h[6], h[4], h[5], h[2]], gk: a[0], colors: HOME.colors, foeColors: AWAY.colors }), [1.9, 3.4, 5.4, 7.2]] as const].map(([l, d, ts]) => (
            <div key={l}><p className="text-sm font-bold">{l}</p>
              <div className="grid grid-cols-4 gap-1">{ts.map((T) => <div key={T} className="aspect-[16/9]"><PixelCanvas w={320} h={180} still draw={(c) => d(c, T, 0)} label={`${l} ${T}s`} /></div>)}</div>
            </div>
          ))}
        </div>
      )}
      {dec && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm">
          <div className="w-full max-w-2xl">
            <Lance key={dec.sit} situation={dec.sit} options={dec.opts} attrs={ATTRS} appearance={h[3].app} kit={h[3].kit} scene={dec.scene} weight={dec.w}
              label="78' • sua decisão" deadline={dec.until} onDone={() => setDec(null)} condition={dec.w >= 3 ? 42 : 90} hot={dec.w === 1}
              resolver={async (op, acc) => { await new Promise((r) => setTimeout(r, 400)); const ok = acc > 0.6; return { success: ok, text: ok ? op.win : op.lose,
                relations: ok ? [{ who: "Técnico (instrução)", d: 2 }, { who: "Entrosamento c/ " + (op.to_name ?? "Dudu"), d: 2 }] : [{ who: "Técnico (desobedeceu)", d: -3 }] }; }} />
          </div>
        </div>
      )}
      {panel && <CoachPanel clubIds={["h", "a"]} clubs={FAKE_CLUBS} lineups={[{ club_id: "h", formation: "2-3-1", starters: HOME.players.map((p) => p.id), bench: AWAY.players.slice(4).map((p) => p.id), tactic: { subs: [], instr: { [HOME.players[3].id]: "ousada" } } }, { club_id: "a", formation: "3-2-1", starters: AWAY.players.map((p) => p.id), bench: [] }]}
        players={FAKE_PLAYERS} stats={FAKE_STATS} events={[]} kits={{ h: HK, a: AK, "h:gk": HG, "a:gk": AG }} m={{ id: "x", home_club_id: "h", away_club_id: "a", home_goals: 2, away_goals: 1 } as MatchRow} live />}
      {ht && <HalftimeLocker side={HOME} coachApp={null} coachName="Professor Jota" score="1 x 1" talk={ht.talk} eff={ht.eff}
        line={ht.talk ? TALKS[ht.talk].lines[0] : null} talks={ht.talk ? null : TALKS} secondsLeft={ht.talk ? null : 24}
        onPick={(k) => { setHt({ talk: k, eff: null }); setTimeout(() => setHt({ talk: k, eff: k === "elogio" ? -3 : 6.2 }), 2500); }}
        onClose={() => setHt(null)} />}
      {goal && <GoalCutscene goal={{ scorer: h[3], mates: [h[6], h[4], h[5], h[2]], gk: a[0], colors: HOME.colors, foeColors: AWAY.colors, option: "colocado" }}
        scorerName="João" kicker="Gol da virada!" minute={78} score="2 x 1" onClose={() => setGoal(false)} />}
    </div>
  );
}

const TALKS: Record<string, { label: string; lines: string[] }> = {
  raca: { label: "Cobrar raça", lines: ["Quero ver sangue no olho! Cada dividida é a última!"] },
  calma: { label: "Pedir calma", lines: ["Calma, toca a bola. O jogo é nosso se a gente tiver cabeça."] },
  elogio: { label: "Elogiar o time", lines: ["Que primeiro tempo! Continuem assim que tá lindo."] },
  bronca: { label: "Dar uma bronca", lines: ["Que vergonha! Vocês tão dormindo em campo!"] },
  ataque: { label: "Ir pra cima", lines: ["Adianta a marcação e vai pra cima deles!"] },
  fechar: { label: "Fechar a casinha", lines: ["Linha baixa, ninguém passa! Segura esse resultado."] },
};
const POSS = ["GOL", "ZAG", "LAT", "VOL", "MEI", "PON", "ATA"];
const FAKE_CLUBS = { h: { id: "h", name: "Amigos FC", short_name: "Amigos", tag: "AMG", colors: { primary: "#c8102e", secondary: "#ffffff" } }, a: { id: "a", name: "Rival EC", short_name: "Rival", tag: "RIV", colors: { primary: "#1d4ed8", secondary: "#ffffff" } } } as never;
const FAKE_PLAYERS = Object.fromEntries([...HOME.players, ...AWAY.players].map((p, i) => [p.id, { id: p.id, nickname: p.name, position: POSS[i % 7], overall: 62 + ((i * 7) % 20), condition: 40 + ((i * 13) % 60), appearance: p.app, user_id: i === 3 ? "u" : null } as unknown as Player]));
const FAKE_STATS = [...HOME.players, ...AWAY.players].map((p, i) => ({ player_id: p.id, club_id: p.id[0], goals: i === 3 || i === 6 ? 1 : i === 12 ? 1 : 0, assists: i === 5 ? 1 : 0, shots: (i * 3) % 4, tackles: (i * 5) % 3, saves: i % 7 === 0 ? 3 : 0, key_passes: (i * 2) % 3, yellow: i === 2 ? 1 : 0 }));
