"use client";
// Som da torcida gerado no navegador (sem arquivos): murmúrio, explosão no gol e cantos do time da casa.
// Só toca depois de um clique (regra dos navegadores).

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let murmur: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let chantTimer: ReturnType<typeof setInterval> | null = null;

function noise(c: AudioContext) {
  if (noiseBuf) return noiseBuf;
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }   // ruído marrom
  noiseBuf = b; return b;
}

export function crowdStart(intensity = 0.5) {
  if (typeof window === "undefined") return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0.6; master.connect(ctx.destination);
    const src = ctx.createBufferSource(); src.buffer = noise(ctx); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    murmur = ctx.createGain(); murmur.gain.value = 0;
    // "ondas" no murmúrio
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13; const lg = ctx.createGain(); lg.gain.value = 0.05;
    lfo.connect(lg).connect(murmur.gain); lfo.start();
    src.connect(bp).connect(murmur).connect(master); src.start();
  }
  void ctx.resume();
  crowdLevel(intensity);
}
export function crowdLevel(intensity: number) {
  if (!ctx || !murmur) return;
  murmur.gain.setTargetAtTime(0.08 + intensity * 0.22, ctx.currentTime, 0.8);
}
export function crowdStop() {
  if (chantTimer) { clearInterval(chantTimer); chantTimer = null; }
  if (ctx) { void ctx.suspend(); }
}

/** explosão de gol (casa) ou silêncio/vaia (visitante) */
export function crowdGoal(home: boolean) {
  if (!ctx || !master) return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = home ? 900 : 300; f.Q.value = 0.5;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(home ? 0.9 : 0.25, t + 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + (home ? 4.5 : 1.8));
  src.connect(f).connect(g).connect(master); src.start(t); src.stop(t + 5);
  if (home) setTimeout(() => crowdChant("gol"), 1800);
}

// melodias simples (graus da escala) cantadas por um "coro" de ondas com formantes
const CHANTS: Record<string, number[][]> = {
  vamos: [[0, 0.3], [0, 0.3], [2, 0.3], [4, 0.6], [2, 0.3], [0, 0.6], [-1, 0.3], [0, 0.9]],
  gol: [[4, 0.25], [4, 0.25], [4, 0.25], [7, 0.75], [5, 0.25], [4, 0.25], [2, 0.75]],
  festa: [[0, 0.2], [2, 0.2], [4, 0.2], [5, 0.4], [4, 0.2], [2, 0.4], [0, 0.2], [2, 0.6]],
  oo: [[4, 0.5], [2, 0.5], [4, 0.5], [2, 0.5], [0, 1]],
};
const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14];
export function crowdChant(name: keyof typeof CHANTS = "vamos", root = 220) {
  if (!ctx || !master) return;
  let t = ctx.currentTime + 0.05;
  const out = ctx.createGain(); out.gain.value = 0.11;
  const form = ctx.createBiquadFilter(); form.type = "bandpass"; form.frequency.value = 800; form.Q.value = 1.2;
  out.connect(form).connect(master);
  for (const [deg, dur] of CHANTS[name]) {
    const semis = deg < 0 ? -1 : SCALE[deg] ?? 0;
    for (let v = 0; v < 6; v++) {                // 6 vozes levemente desafinadas
      const o = ctx.createOscillator(); o.type = "sawtooth";
      o.frequency.value = root * Math.pow(2, semis / 12) * (1 + (Math.random() - 0.5) * 0.02) * (v % 2 ? 0.5 : 1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.95);
      o.connect(g).connect(out); o.start(t); o.stop(t + dur);
    }
    // bumbo marcando
    const k = ctx.createOscillator(); k.frequency.setValueAtTime(110, t); k.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    const kg = ctx.createGain(); kg.gain.setValueAtTime(0.5, t); kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    k.connect(kg).connect(master); k.start(t); k.stop(t + 0.25);
    t += dur;
  }
}
/** canta de tempos em tempos (mais vezes quanto mais quente a torcida) */
export function crowdLoop(heat: number) {
  if (chantTimer) clearInterval(chantTimer);
  const names = Object.keys(CHANTS).filter((n) => n !== "gol") as (keyof typeof CHANTS)[];
  chantTimer = setInterval(() => { if (Math.random() < 0.35 + heat * 0.5) crowdChant(names[Math.floor(Math.random() * names.length)]); }, 9000);
}
