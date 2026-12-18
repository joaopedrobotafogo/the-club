"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Minus, Plus, ChevronLeft, ChevronRight, Shuffle, Footprints, ClipboardList } from "lucide-react";
import { PixelPlayer } from "@/components/pixel/PixelPlayer";
import { Ovr, Toast } from "@/components/ui/bits";
import { Logo } from "@/components/ui/Logo";
import { useGame } from "@/components/layout/GameProvider";
import { errMsg, supabase } from "@/lib/supabase/client";
import {
  ATTR_GROUPS, CREATION_CAP, CREATION_MAX_PER_ATTR, CREATION_POINTS, PERSONALITIES, POSITIONS, SPECIALIZATIONS,
  calcOverall, creationBase, type AttrKey, type Position,
} from "@/lib/game/attributes";
import { ACCESSORIES, BEARDS, BOOT_COLORS, HAIR_COLORS, HAIR_STYLES, SKINS, DEFAULT_OUTFIT, type Appearance } from "@/lib/game/pixel";

type Career = "jogador" | "treinador";
type StepId = "carreira" | "dados" | "visual" | "roupas" | "posicao" | "atributos";
const STEP_IDS: StepId[] = ["carreira", "dados", "visual", "roupas", "posicao", "atributos"];
const COACH_SKILLS = [
  { key: "tatica", label: "Tática", desc: "Monta o time e escolhe as jogadas certas." },
  { key: "motivacao", label: "Motivação", desc: "Conversa do intervalo mais forte." },
  { key: "gestao", label: "Gestão", desc: "Lida com egos, salários e vestiário." },
  { key: "disciplina", label: "Disciplina", desc: "Time com menos cartões e mais foco." },
  { key: "leitura", label: "Leitura de jogo", desc: "Percebe o jogo e muda na hora certa." },
] as const;
// roupas de começo (grátis na criação): uma por ocasião
const STARTER: { occ: string; label: string; items: { id: string; name: string }[] }[] = [
  { occ: "social", label: "Social (eventos e entrevistas)", items: [{ id: "terno_cinza", name: "Terno cinza" }, { id: "terno_preto", name: "Terno preto" }] },
  { occ: "festa", label: "Festa", items: [{ id: "camiseta", name: "Camiseta" }, { id: "florida", name: "Camisa florida" }] },
  { occ: "praia", label: "Praia", items: [{ id: "regata", name: "Regata" }, { id: "sunga", name: "Sunga e boné" }] },
  { occ: "cassino", label: "Cassino", items: [{ id: "blazer", name: "Blazer" }] },
  { occ: "treino", label: "Treino", items: [{ id: "agasalho", name: "Agasalho" }, { id: "agasalho_premium", name: "Agasalho premium" }] },
];

const PREVIEW_KIT = { primary: "#2fb75c", secondary: "#f4efe1", pattern: "liso", shorts: "#f4efe1", socks: "#2fb75c", trim: "#f4efe1" };
const NATIONS = ["Brasil", "Argentina", "Uruguai", "Portugal", "Colômbia", "Paraguai", "Chile", "Espanha", "Itália", "França", "Angola", "Outro"];

export default function CriarJogador() {
  const router = useRouter();
  const { refresh, world } = useGame();
  const [step, setStep] = useState(0);
  const [career, setCareer] = useState<Career>("jogador");
  const [ward, setWard] = useState<Record<string, string>>({ ...DEFAULT_OUTFIT });
  const [previewOcc, setPreviewOcc] = useState<string | null>(null);
  const [skills, setSkills] = useState<Record<string, number>>({});
  const skillUsed = Object.values(skills).reduce((a, b) => a + b, 0);
  const coach = career === "treinador";
  const sid = STEP_IDS[step];
  const TITLES: Record<StepId, string> = {
    carreira: "Jogador ou treinador?", dados: "Quem é você?", visual: "Seu visual", roupas: "Suas roupas",
    posicao: coach ? "Seu estilo" : "Onde você joga?", atributos: coach ? "Distribua 30 pontos" : "Distribua 30 pontos",
  };
  const STEP_LABEL: Record<StepId, string> = { carreira: "Carreira", dados: "Dados", visual: "Visual", roupas: "Roupas", posicao: coach ? "Estilo" : "Posição", atributos: coach ? "Habilidades" : "Atributos" };
  function bumpSkill(k: string, delta: number) {
    setSkills((b) => {
      const next = (b[k] ?? 0) + delta;
      if (next < 0 || next > 10 || (delta > 0 && skillUsed >= 30)) return b;
      return { ...b, [k]: next };
    });
  }
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: "ok" | "erro"; m: string } | null>(null);

  const [d, setD] = useState({ first: "", last: "", nick: "", age: 20, nation: "Brasil", number: 10, foot: "D", height: 178, weight: 74 });
  const [look, setLook] = useState<Appearance>({ skin: 1, hair: "curto", hairColor: 0, beard: "nenhuma", accessory: "nenhum", boots: "#111111" });
  const [pos, setPos] = useState<Position>("MEI");
  const [spec, setSpec] = useState<string>("armador");
  const [pers, setPers] = useState("profissional");
  const [bonus, setBonus] = useState<Partial<Record<AttrKey, number>>>({});

  const base = useMemo(() => creationBase(pos, spec), [pos, spec]);
  const used = Object.values(bonus).reduce((a, b) => a + (b ?? 0), 0);
  const attrs = useMemo(() => {
    const a = { ...base };
    for (const [k, v] of Object.entries(bonus)) a[k as AttrKey] = Math.min(CREATION_CAP, a[k as AttrKey] + (v ?? 0));
    return a;
  }, [base, bonus]);
  const ovr = calcOverall(pos, attrs);

  function choosePos(p: Position) {
    setPos(p);
    setSpec(SPECIALIZATIONS.find((s) => s.pos === p)?.id ?? "");
    setBonus({});
  }
  function bump(k: AttrKey, delta: number) {
    setBonus((b) => {
      const cur = b[k] ?? 0;
      const next = cur + delta;
      if (next < 0 || next > CREATION_MAX_PER_ATTR) return b;
      if (delta > 0 && used >= CREATION_POINTS) return b;
      if (delta > 0 && base[k] + next > CREATION_CAP) return b;
      return { ...b, [k]: next };
    });
  }
  function randomLook() {
    const r = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    setLook({
      skin: Math.floor(Math.random() * SKINS.length), hair: r(HAIR_STYLES).id, hairColor: Math.floor(Math.random() * HAIR_COLORS.length),
      beard: r(BEARDS).id, accessory: r(ACCESSORIES).id, boots: r(BOOT_COLORS),
    });
  }

  const canNext = sid === "dados" ? d.first.trim() && d.last.trim() && d.nick.trim() : true;
  function pickCareer(c: Career) {
    setCareer(c);
    setD((x) => ({ ...x, age: c === "treinador" ? Math.max(35, x.age) : Math.min(28, x.age) }));
    if (c === "treinador") setPers("lider"); else setPers("profissional");
  }

  async function finish() {
    setBusy(true);
    // convite de clube: cria o personagem no save do clube
    const inv = localStorage.getItem("convite");
    if (inv) await supabase().rpc("invite_activate", { p_code: inv });
    const { error } = await supabase().rpc("create_player", {
      p_first: d.first, p_last: d.last, p_nick: d.nick, p_age: d.age, p_nationality: d.nation, p_number: d.number,
      p_foot: d.foot, p_height: d.height, p_weight: d.weight, p_position: pos, p_specialization: spec, p_personality: pers,
      p_appearance: look, p_bonus: coach ? skills : bonus, p_career: career, p_wardrobe: ward,
    });
    setBusy(false);
    if (error) { setToast({ t: "erro", m: errMsg(error) }); return; }
    // veio pelo link de um amigo: entra direto no clube; senão escolhe fundar/entrar
    const code = localStorage.getItem("convite");
    if (code) {
      const { error: e2 } = await supabase().rpc("join_by_invite", { p_code: code });
      localStorage.removeItem("convite");
      await refresh();
      router.replace(e2 ? "/jogo/comecar" : "/jogo/clube");
      return;
    }
    await refresh();
    router.replace("/jogo/comecar");
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-5">
      <div className="mb-6 flex items-center justify-between">
        <Logo small />
        <div className="flex gap-1">
          {STEP_IDS.map((s, i) => (
            <button key={s} onClick={() => (i <= step || canNext) && setStep(i)}
              className={`h-2.5 w-6 rounded-sm border border-ink sm:w-10 ${i <= step ? "bg-grass" : "bg-panel2"}`} aria-label={STEP_LABEL[s]} />
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
        {/* Prévia */}
        <aside className="panel relative overflow-hidden p-5 lg:sticky lg:top-5 lg:self-start">
          <div className="pitch absolute inset-x-0 bottom-0 h-16 opacity-80" />
          <div className="relative flex items-start justify-between">
            <div>
              <Ovr value={coach ? Math.round(40 + skillUsed / 5) : ovr} size="lg" />
              <p className="font-pixel mt-1 text-center text-sm text-muted">{coach ? "TÉC" : pos}</p>
            </div>
            <div className="text-right">
              {coach ? <p className="font-pixel text-lg text-gold">{d.age} anos</p> : <>
                <p className="font-jersey text-5xl leading-none text-gold">{d.number}</p>
                <p className="text-xs text-muted">{d.foot === "D" ? "Destro" : d.foot === "E" ? "Canhoto" : "Ambidestro"}</p></>}
            </div>
          </div>
          <div className="relative -mt-4 flex justify-center">
            <PixelPlayer estilo="novo" appearance={look} kit={PREVIEW_KIT} size={110} idle goalkeeper={!coach && pos === "GOL"}
              outfit={sid === "roupas" ? ward[previewOcc ?? "social"] : coach ? ward.social : null} />
          </div>
          <div className="relative mt-1 text-center">
            <p className="font-pixel text-2xl">{d.nick || "Seu apelido"}</p>
            <p className="text-sm text-chalk/80">{[d.first, d.last].filter(Boolean).join(" ") || "Nome Sobrenome"}</p>
          </div>
        </aside>

        {/* Etapas */}
        <section className="panel p-5 sm:p-6">
          <h1 className="font-pixel text-3xl">{TITLES[sid]}</h1>
          <p className="mb-5 mt-1 flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
            <span>Etapa {step + 1} de {STEP_IDS.length} — {STEP_LABEL[sid]}</span>
            <Link href="/jogo/saves" className="rounded-md border border-line px-2 py-0.5 text-xs hover:border-gold hover:text-chalk">Save: <b className="text-chalk">{world?.name ?? "Mundo 1"}</b> • trocar</Link>
          </p>

          {sid === "carreira" && (
            <div className="grid gap-3 sm:grid-cols-2">
              {([["jogador", Footprints, "Jogador", "Entra em campo, treina, decide os lances, sai na balada e vira craque (ou não)."],
                 ["treinador", ClipboardList, "Treinador", "Não joga: escala o time, define craque, capitão, batedores e salários, e faz a conversa do intervalo."]] as const).map(([id, Icon, label, desc]) => (
                <button key={id} onClick={() => pickCareer(id)} className={`rounded-md border-2 p-4 text-left ${career === id ? "border-grass bg-grass/15" : "border-line bg-bg2"}`}>
                  <Icon className="mb-2 text-gold" />
                  <p className="font-pixel text-2xl">{label}</p>
                  <p className="text-sm text-muted">{desc}</p>
                </button>
              ))}
              <p className="text-xs text-muted sm:col-span-2">Os dois têm vida fora de campo: futevôlei, festas, cassino, compras e o Clubgram.</p>
            </div>
          )}

          {sid === "dados" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nome"><input className="input" value={d.first} maxLength={20} onChange={(e) => setD({ ...d, first: e.target.value })} /></Field>
              <Field label="Sobrenome"><input className="input" value={d.last} maxLength={24} onChange={(e) => setD({ ...d, last: e.target.value })} /></Field>
              <Field label="Apelido (nome na camisa)"><input className="input" value={d.nick} maxLength={20} onChange={(e) => setD({ ...d, nick: e.target.value })} /></Field>
              <Field label="Nacionalidade">
                <select className="input" value={d.nation} onChange={(e) => setD({ ...d, nation: e.target.value })}>{NATIONS.map((n) => <option key={n}>{n}</option>)}</select>
              </Field>
              <Field label={`Idade: ${d.age} anos`}><input type="range" min={coach ? 25 : 16} max={coach ? 75 : 40} value={d.age} onChange={(e) => setD({ ...d, age: +e.target.value })} className="w-full accent-[#2fb75c]" /></Field>
              {!coach && <Field label="Número da camisa"><input className="input" type="number" min={1} max={99} value={d.number} onChange={(e) => setD({ ...d, number: Math.max(1, Math.min(99, +e.target.value || 1)) })} /></Field>}
              <Field label={`Altura: ${(d.height / 100).toFixed(2).replace(".", ",")} m`}><input type="range" min={155} max={205} value={d.height} onChange={(e) => setD({ ...d, height: +e.target.value })} className="w-full accent-[#2fb75c]" /></Field>
              <Field label={`Peso: ${d.weight} kg`}><input type="range" min={55} max={110} value={d.weight} onChange={(e) => setD({ ...d, weight: +e.target.value })} className="w-full accent-[#2fb75c]" /></Field>
              {!coach && <Field label="Pé dominante">
                <div className="grid grid-cols-3 gap-2">
                  {[["D", "Direito"], ["E", "Esquerdo"], ["A", "Os dois"]].map(([v, l]) => (
                    <Choice key={v} on={d.foot === v} onClick={() => setD({ ...d, foot: v })}>{l}</Choice>
                  ))}
                </div>
              </Field>}
            </div>
          )}

          {sid === "visual" && (
            <div className="space-y-5">
              <button onClick={randomLook} className="btn btn-ghost text-sm"><Shuffle size={16} /> Sortear visual</button>
              <Field label="Tom de pele">
                <div className="flex flex-wrap gap-2">
                  {SKINS.map((c, i) => <Swatch key={c} color={c} on={look.skin === i} onClick={() => setLook({ ...look, skin: i })} />)}
                </div>
              </Field>
              <Field label="Cabelo">
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {HAIR_STYLES.map((h) => (
                    <button key={h.id} onClick={() => setLook({ ...look, hair: h.id })}
                      className={`flex flex-col items-center rounded-md border-2 p-1.5 text-xs ${look.hair === h.id ? "border-grass bg-grass/15" : "border-line bg-bg2"}`}>
                      <PixelPlayer estilo="novo" cabeca appearance={{ ...look, hair: h.id }} kit={PREVIEW_KIT} size={46} shadow={false} />
                      {h.label}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Cor do cabelo">
                <div className="flex flex-wrap gap-2">{HAIR_COLORS.map((c, i) => <Swatch key={c} color={c} on={look.hairColor === i} onClick={() => setLook({ ...look, hairColor: i })} />)}</div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Barba">
                  <div className="flex flex-wrap gap-2">{BEARDS.map((b) => <Choice key={b.id} on={look.beard === b.id} onClick={() => setLook({ ...look, beard: b.id })}>{b.label}</Choice>)}</div>
                </Field>
                <Field label="Acessório">
                  <div className="flex flex-wrap gap-2">{ACCESSORIES.map((b) => <Choice key={b.id} on={look.accessory === b.id} onClick={() => setLook({ ...look, accessory: b.id })}>{b.label}</Choice>)}</div>
                </Field>
              </div>
              <Field label="Chuteira">
                <div className="flex flex-wrap gap-2">{BOOT_COLORS.map((c) => <Swatch key={c} color={c} on={look.boots === c} onClick={() => setLook({ ...look, boots: c })} />)}</div>
              </Field>
            </div>
          )}

          {sid === "roupas" && (
            <div className="space-y-4">
              <p className="text-sm text-muted">Escolha uma roupa para cada ocasião. Elas aparecem nas cenas (festa, praia, cassino, entrevistas e treino). Depois dá para comprar mais na Loja.</p>
              {STARTER.map((g) => (
                <Field key={g.occ} label={g.label}>
                  <div className="flex flex-wrap gap-2">
                    {g.items.map((it) => (
                      <button key={it.id} type="button" onMouseEnter={() => setPreviewOcc(g.occ)} onClick={() => { setWard((w) => ({ ...w, [g.occ]: it.id })); setPreviewOcc(g.occ); }}
                        className={`flex flex-col items-center rounded-md border-2 p-1.5 text-xs ${ward[g.occ] === it.id ? "border-grass bg-grass/15" : "border-line bg-bg2"}`}>
                        <PixelPlayer estilo="novo" appearance={look} kit={PREVIEW_KIT} outfit={it.id} size={40} shadow={false} />
                        {it.name}
                      </button>
                    ))}
                  </div>
                </Field>
              ))}
            </div>
          )}

          {sid === "posicao" && (
            <div className="space-y-5">
              {!coach && <>
              <Field label="Posição">
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                  {POSITIONS.map((p) => (
                    <button key={p.id} onClick={() => choosePos(p.id)}
                      className={`rounded-md border-2 p-2 text-center ${pos === p.id ? "border-grass bg-grass/15" : "border-line bg-bg2"}`}>
                      <p className="font-pixel text-lg">{p.short}</p>
                      <p className="text-[10px] text-muted">{p.label}</p>
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Especialização (bônus inicial)">
                <div className="grid gap-2 sm:grid-cols-2">
                  {SPECIALIZATIONS.map((s) => (
                    <button key={s.id} onClick={() => { setSpec(s.id); setBonus({}); }}
                      className={`rounded-md border-2 p-3 text-left ${spec === s.id ? "border-gold bg-gold/10" : "border-line bg-bg2"} ${s.pos !== pos ? "opacity-60" : ""}`}>
                      <p className="font-semibold">{s.label} <span className="text-xs text-muted">({s.pos})</span></p>
                      <p className="text-xs text-muted">{s.desc}</p>
                    </button>
                  ))}
                </div>
              </Field>
              </>}
              <Field label="Personalidade (muda como o vestiário reage a você)">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {PERSONALITIES.map((p) => (
                    <button key={p.id} title={p.desc} onClick={() => setPers(p.id)}
                      className={`rounded-md border-2 p-2 text-sm ${pers === p.id ? "border-blue bg-blue/15" : "border-line bg-bg2"}`}>{p.label}</button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">{PERSONALITIES.find((p) => p.id === pers)?.desc}</p>
              </Field>
            </div>
          )}

          {sid === "atributos" && coach && (
            <div>
              <div className="mb-4 flex items-center justify-between rounded-md border-2 border-line bg-bg2 p-3">
                <span className="text-sm text-muted">Pontos livres</span>
                <span className="font-jersey text-3xl text-gold">{30 - skillUsed}</span>
              </div>
              <p className="mb-4 text-xs text-muted">Todas começam em 40. Até 10 pontos em cada. Você evolui com as vitórias.</p>
              <div className="space-y-2">
                {COACH_SKILLS.map(({ key, label, desc }) => {
                  const b = skills[key] ?? 0; const v = 40 + b;
                  return (
                    <div key={key} className="flex items-center gap-2 rounded-md border-2 border-line bg-bg2 p-2">
                      <div className="w-40"><p className="text-sm font-semibold">{label}</p><p className="text-[11px] text-muted">{desc}</p></div>
                      <div className="attr-bar flex-1"><span style={{ width: `${v}%`, backgroundColor: "var(--gold)" }} /></div>
                      <button onClick={() => bumpSkill(key, -1)} disabled={!b} className="grid h-7 w-7 place-items-center rounded border-2 border-ink bg-panel2 disabled:opacity-30" aria-label={`Tirar ${label}`}><Minus size={14} /></button>
                      <span className={`w-7 text-center font-jersey text-xl ${b ? "text-gold" : ""}`}>{v}</span>
                      <button onClick={() => bumpSkill(key, 1)} className="grid h-7 w-7 place-items-center rounded border-2 border-ink bg-grass text-ink" aria-label={`Somar ${label}`}><Plus size={14} /></button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {sid === "atributos" && !coach && (
            <div>
              <div className="mb-4 flex items-center justify-between rounded-md border-2 border-line bg-bg2 p-3">
                <span className="text-sm text-muted">Pontos livres</span>
                <span className="font-jersey text-3xl text-gold">{CREATION_POINTS - used}</span>
              </div>
              <p className="mb-4 text-xs text-muted">Até {CREATION_MAX_PER_ATTR} pontos por atributo (máx. {CREATION_CAP}). Você começa limitado e evolui com treinos e partidas.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {ATTR_GROUPS.filter((g) => g.id !== "goleiro" || pos === "GOL").map((g) => (
                  <div key={g.id} className="rounded-md border-2 border-line bg-bg2 p-3">
                    <p className="font-pixel mb-2" style={{ color: g.color }}>{g.label}</p>
                    {g.keys.map(({ key, label }) => {
                      const v = attrs[key]; const b = bonus[key] ?? 0;
                      return (
                        <div key={key} className="flex items-center gap-2 py-1">
                          <span className="w-28 text-sm">{label}</span>
                          <div className="attr-bar flex-1"><span style={{ width: `${v}%`, backgroundColor: g.color }} /></div>
                          <button onClick={() => bump(key, -1)} disabled={!b} className="grid h-7 w-7 place-items-center rounded border-2 border-ink bg-panel2 disabled:opacity-30" aria-label={`Tirar ${label}`}><Minus size={14} /></button>
                          <span className={`w-7 text-center font-jersey text-xl ${b ? "text-gold" : ""}`}>{v}</span>
                          <button onClick={() => bump(key, 1)} className="grid h-7 w-7 place-items-center rounded border-2 border-ink bg-grass text-ink" aria-label={`Somar ${label}`}><Plus size={14} /></button>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-between">
            <button className="btn btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}><ChevronLeft size={18} /> Voltar</button>
            {step < STEP_IDS.length - 1 ? (
              <button className="btn btn-green" disabled={!canNext} onClick={() => setStep(step + 1)}>Próximo <ChevronRight size={18} /></button>
            ) : (
              <button className="btn btn-gold" disabled={busy} onClick={finish}>{busy ? "Criando…" : "Começar carreira"}</button>
            )}
          </div>
        </section>
      </div>
      <Toast msg={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block space-y-1.5"><span className="label">{label}</span><div>{children}</div></label>;
}
function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className={`rounded-md border-2 px-3 py-2 text-sm ${on ? "border-grass bg-grass/15 text-chalk" : "border-line bg-bg2 text-muted"}`}>{children}</button>;
}
function Swatch({ color, on, onClick }: { color: string; on: boolean; onClick: () => void }) {
  return <button type="button" onClick={onClick} className={`h-9 w-9 rounded-md border-2 ${on ? "border-chalk ring-2 ring-grass" : "border-ink"}`} style={{ background: color }} aria-label={color} />;
}
