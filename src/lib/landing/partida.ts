// Partidinha de Fut7 que rola sozinha na página inicial (14 bonecos e a bola): no campo da logo e no estádio.
// Só enfeite: passes, dribles, chutes, defesas e gols sorteados. Time 0 ataca para a direita.
import { rng } from "./shapes";

type P = { x: number; z: number; ang: number; ph: number; v: number };
type Voo = { x0: number; z0: number; x1: number; z1: number; t: number; dur: number; alto: number; para: number; gol: boolean };
const CASA: [number, number][] = [[-8.4, 0], [-5.4, -2.3], [-5.4, 2.3], [-2, 0], [-0.6, -3.6], [-0.6, 3.6], [2.6, 0]];

export function criarPartida(onGol: (placar: [number, number]) => void) {
  const r = rng(Date.now() & 0xffff), n = 14;
  const time = (i: number) => (i < 7 ? 0 : 1), lado = (i: number) => (i < 7 ? 1 : -1);
  const ps: P[] = Array.from({ length: n }, (_, i) => ({ x: CASA[i % 7][0] * lado(i), z: CASA[i % 7][1] * lado(i), ang: (lado(i) * Math.PI) / 2, ph: r() * 6, v: 0 }));
  /** x, z, direção, passada: lido direto pelo shader */
  const jog = new Float32Array(n * 4), bola = { x: 0, y: 0.2, z: 0, giro: 0 };
  let dono = 6, segura = 1, t = 0, festa = 0, placar: [number, number] = [0, 0], ultimo = 0;
  let voo: Voo | null = null;

  const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  /** jogador de linha do time tm mais perto de q */
  const perto = (q: { x: number; z: number }, tm: number) => {
    let m = tm * 7 + 1, d = 99;
    for (let i = tm * 7 + 1; i < tm * 7 + 7; i++) { const k = dist(ps[i], q); if (k < d) { d = k; m = i; } }
    return m;
  };
  const lanca = (x1: number, z1: number, para: number, vel: number, alto: number, gol = false) => {
    voo = { x0: bola.x, z0: bola.z, x1, z1, t: 0, dur: Math.max(0.25, Math.hypot(x1 - bola.x, z1 - bola.z) / vel), alto, para, gol }; dono = -1;
  };
  const decide = () => {
    const eu = ps[dono], s = lado(dono), tm = time(dono);
    if (9 - eu.x * s < 6.2 && r() < 0.8) {   // chute
      const gol = r() < 0.42;
      lanca(s * (gol ? 9.95 : 8.5), (r() - 0.5) * 2.2, gol ? -1 : (1 - tm) * 7, 15, 0.5 + r() * 0.5, gol); return;
    }
    let melhor = -1, nota = -99;
    for (let i = tm * 7 + 1; i < tm * 7 + 7; i++) {
      if (i === dono) continue;
      const marca = dist(ps[perto(ps[i], 1 - tm)], ps[i]);
      const k = (ps[i].x - eu.x) * s * 0.35 + Math.min(marca, 3) * 0.8 - Math.abs(dist(ps[i], eu) - 4.5) * 0.3 + r() * 2.2;
      if (k > nota) { nota = k; melhor = i; }
    }
    const roubou = r() < 0.13, alvo = roubou ? perto(ps[melhor], 1 - tm) : melhor;
    lanca(ps[alvo].x + (roubou ? 0 : s * 0.5), ps[alvo].z, alvo, 8.5, dist(ps[melhor], eu) > 6 ? 1.5 : 0.08);
  };
  const andaBola = (dt: number) => {
    if (festa > 0) {
      festa -= dt;
      if (festa <= 0) { bola.x = bola.z = 0; bola.y = 0.2; dono = ultimo === 0 ? 13 : 6; segura = 1.2; }
    } else if (voo) {
      voo.t += dt; const k = Math.min(1, voo.t / voo.dur);
      bola.x = voo.x0 + (voo.x1 - voo.x0) * k; bola.z = voo.z0 + (voo.z1 - voo.z0) * k; bola.y = 0.2 + Math.sin(k * Math.PI) * voo.alto;
      if (k < 1) return;
      if (voo.gol) {
        ultimo = voo.x1 > 0 ? 0 : 1;
        placar = ultimo === 0 ? [placar[0] + 1, placar[1]] : [placar[0], placar[1] + 1];
        if (placar[0] + placar[1] > 9) placar = [0, 0];
        festa = 2.8; onGol(placar);
      } else { dono = voo.para; segura = 0.5 + r() * 1.1; }
      voo = null;
    } else if (dono >= 0) {
      segura -= dt;
      const rival = perto(ps[dono], 1 - time(dono));
      if (dono % 7 && dist(ps[rival], ps[dono]) < 0.75 && r() < dt * 0.5) { dono = rival; segura = 0.7; }
      if (segura <= 0) decide();
    }
  };

  return {
    jog, bola,
    get festa() { return festa > 0; },
    /** segundos desde o último gol (99 = bola em jogo) */
    get golHa() { return festa > 0 ? 2.8 - festa : 99; },
    passo(dt: number) {
      t += dt; andaBola(dt);
      const v = voo as Voo | null;
      const posse = dono >= 0 ? time(dono) : v && v.para >= 0 ? time(v.para) : ultimo, marcador = dono >= 0 ? perto(ps[dono], 1 - time(dono)) : -1;
      for (let i = 0; i < n; i++) {
        const p = ps[i], s = lado(i), c = CASA[i % 7];
        let ax = c[0] * s + bola.x * 0.36 + (time(i) === posse ? s * 1.3 : -s * 0.6) + Math.sin(t * 0.6 + i * 1.9) * 0.7, az = c[1] * s * 0.95 + bola.z * 0.3 + Math.cos(t * 0.5 + i * 2.3) * 0.6, vmax = 2.5;
        if (i % 7 === 0) { ax = -8.5 * s; az = Math.max(-1.3, Math.min(1.3, bola.z * 0.4)); if (v && v.para === i) { az = v.z1; vmax = 4.5; } }
        else if (festa > 0 && time(i) === ultimo) { ax = s * 6.6 + Math.cos(i * 2.1) * 0.9; az = 3.6 + Math.sin(i * 2.1) * 0.9; vmax = 3.4; }
        else if (i === dono) { ax = p.x + s * 3; az = p.z * 0.75 + Math.sin(t * 1.7) * 1.4; vmax = 2.2; }
        else if (v && v.para === i) { ax = v.x1; az = v.z1; vmax = 3.6; }
        else if (i === marcador) { ax = ps[dono].x + s * 0.3; az = ps[dono].z; vmax = 2.7; }
        ax = Math.max(-8.7, Math.min(8.7, ax)); az = Math.max(-5, Math.min(5, az));
        for (let j = 0; j < n; j++) {   // ninguém ocupa o mesmo lugar
          if (j === i) continue;
          const dx = p.x - ps[j].x, dz = p.z - ps[j].z, d = Math.hypot(dx, dz);
          const folga = time(i) === time(j) ? 1.9 : 0.8;
          if (d < folga && d > 0.001 && festa <= 0) { ax += (dx / d) * 1.6; az += (dz / d) * 1.6; }
        }
        const dx = ax - p.x, dz = az - p.z, d = Math.hypot(dx, dz), alvo = d < 0.12 ? 0 : Math.min(vmax, d * 2.4);
        p.v += (alvo - p.v) * Math.min(1, dt * 6);
        if (d > 0.01) { const q = Math.min(p.v * dt, d); p.x += (dx / d) * q; p.z += (dz / d) * q; }
        const olha = p.v > 0.5 ? Math.atan2(dx, dz) : Math.atan2(bola.x - p.x, bola.z - p.z);
        p.ang += Math.atan2(Math.sin(olha - p.ang), Math.cos(olha - p.ang)) * Math.min(1, dt * 9);
        p.ph += dt * (3 + p.v * 4.2);
        jog.set([p.x, p.z, p.ang, Math.sin(p.ph) * Math.min(1, p.v / 2) * 0.95], i * 4);
      }
      if (dono >= 0) { const p = ps[dono], f = 0.42 + Math.abs(Math.sin(p.ph)) * 0.12; bola.x = p.x + Math.sin(p.ang) * f; bola.z = p.z + Math.cos(p.ang) * f; bola.y = 0.2; }
      bola.giro += dt * 7;
    },
  };
}
