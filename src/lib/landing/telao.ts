// "Um dia no jogo": telão feito de blocos. Cada bloco é um pedaço da cena; na troca eles saltam, giram
// e mostram a próxima. Atrás, o céu acompanha a hora do dia.
import * as THREE from "three";
import { RES, type DrawFn } from "@/lib/pixel/gfx";
import { rng } from "./shapes";

const PW = 320, PH = 180, ROWS = 18, U = 0.25;
/** hora, cor do alto, cor do horizonte, noite (0..1) */
const CEU: [number, string, string, number][] = [
  [8, "#3f93dc", "#ffd7a1", 0], [10, "#2f84da", "#a6dbf5", 0], [14, "#3a86d6", "#bfe3f2", 0], [17, "#4a4fa8", "#ff9a5e", 0.1], [18.5, "#27265f", "#e0607a", 0.55], [20, "#0d1535", "#39306b", 1], [24, "#070c1d", "#1a2148", 1],
];

const MUNDO_V = /* glsl */ `
attribute vec3 aP, aS; attribute vec4 aC; uniform float uTime; varying vec3 vC, vN; varying vec2 vQ; varying float vK;
void main(){ vec3 p=aP; float k=aC.w;
  if(k>2.5) p.x=mod(p.x+uTime*(.25+fract(k)*.5)+22.,44.)-22.;
  vC=aC.rgb; vN=normal; vK=k; vQ=aP.xy;
  gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p+position*aS,1.); }`;
const MUNDO_F = /* glsl */ `
precision highp float; uniform float uTime, uNoite; uniform vec3 uAr; varying vec3 vC, vN; varying vec2 vQ; varying float vK;
void main(){ float l=.62+.38*max(dot(normalize(vN),normalize(vec3(-.3,.7,.6))),0.); vec3 c=vC*l;
  if(vK>2.5) c=mix(vC,uAr,.25+uNoite*.6);                                        // nuvem
  else if(vK>1.5) c=mix(vC*.35,vC*1.25,step(.5,fract((vQ.x+vQ.y)*.5-uTime*.9)));   // lâmpadas correndo
  else if(vK>.5) c=mix(uAr*.5,vC,uNoite);                                          // janela acende à noite
  else if(vK<-.5) c=mix(c,uAr,.42);                                                // prédio ao longe
  gl_FragColor=vec4(c,1.); }`;

const BLOCO_V = /* glsl */ `
attribute vec2 aCel; attribute vec3 aR;
uniform vec2 uGrade, uMouse; uniform float uT, uTime, uForca, uEspelho, uBatida; varying vec2 vUv; varying vec3 vN; varying float vLado, vSalto, vY;
void main(){
  vec2 q=(aCel+.5)/uGrade;                       // 0..1 dentro do telão
  float atraso=q.x*.34+(1.-q.y)*.12+aR.x*.2;
  float t=clamp((uT-atraso)/.34,0.,1.); t=t*t*(3.-2.*t);
  float a=t*3.14159265, sal=sin(a);
  vec2 cen=(aCel+.5-uGrade*.5)*${U.toFixed(2)};
  vec3 v=position*vec3(${U.toFixed(2)},${U.toFixed(2)},.3), n=normal;
  float d=distance(cen,uMouse), onda=exp(-d*d*.9)*uForca;
  v.xy*=1.-sal*.2;
  float c=cos(a), s=sin(a); v.yz=mat2(c,s,-s,c)*v.yz; n.yz=mat2(c,s,-s,c)*n.yz;
  vec3 p=vec3(cen,0.)+v;
  p.z+=sal*(1.2+aR.y*2.6)+onda*.55+uBatida*(.5+.5*sin(cen.x*1.4-uTime*7.))*.12;
  p.xy+=cen*sal*(.1+aR.z*.22);
  // o lado de trás do bloco, depois do giro, fica de cabeça para cima
  vec2 loc=position.xy; if(normal.z<-.5) loc.y=-loc.y;
  vUv=(aCel+.5+loc)/uGrade; vLado=abs(normal.z)<.5?0.:(normal.z>0.?1.:2.); vN=n; vSalto=max(sal,onda*.8);
  vY=cen.y; if(uEspelho>.5) p.y=-p.y-uGrade.y*${U.toFixed(2)}-.5;
  gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p,1.); }`;
const BLOCO_F = /* glsl */ `
precision highp float; uniform sampler2D uA, uB; uniform vec2 uCorte, uGrade; uniform float uEspelho, uT; varying vec2 vUv; varying vec3 vN; varying float vLado, vSalto, vY;
vec3 px(sampler2D t, vec2 u){ return texture2D(t,vec2(uCorte.x+u.x*(uCorte.y-uCorte.x),u.y)).rgb; }
void main(){ vec3 c;
  if(vLado<.5){ vec2 m=(floor(vUv*uGrade)+.5)/uGrade; c=mix(px(uA,m),px(uB,m),step(.5,uT))*.55; }
  else { c=vLado<1.5?px(uA,vUv):px(uB,vUv); vec2 f=fract(vUv*uGrade); float b=min(min(f.x,f.y),min(1.-f.x,1.-f.y));
    c*=1.-step(b,.06)*.35*min(1.,vSalto*3.); c+=vSalto*.22*max(normalize(vN).y,0.)+vec3(1.,.82,.25)*step(b,.06)*vSalto*.25; }
  float a=1.; if(uEspelho>.5){ a=smoothstep(-.1,-2.25,vY)*.34; }
  gl_FragColor=vec4(c,a); }`;

export type Telao = { setPos(p: number): void; setCenas(c: { d: DrawFn; hora: number }[]): void; setAtivo(a: boolean): void; dispose(): void };

export function criarTelao(canvas: HTMLCanvasElement, cenas0: { d: DrawFn; hora: number }[]): Telao {
  let cenas = cenas0;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1, 0.5, 90);
  renderer.setClearColor("#0b1120");
  const time = { value: 0 }, noite = { value: 0 }, ar = { value: new THREE.Color() }, alto = { value: new THREE.Color() };

  // ---------- duas telas: a de agora e a próxima
  const tela = () => {
    const cv = document.createElement("canvas"); cv.width = PW * RES; cv.height = PH * RES;
    const c = cv.getContext("2d")!, tex = new THREE.CanvasTexture(cv);
    tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    return { c, tex, cena: -1, t0: 0, quadro: 0 };
  };
  let A = tela(), B = tela();
  const pinta = (s: typeof A, i: number, agora: number) => {
    if (s.cena !== i) { s.cena = i; s.t0 = agora; s.quadro = 0; }
    const c = s.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, PW * RES, PH * RES); c.setTransform(RES, 0, 0, RES, 0, 0); c.imageSmoothingEnabled = false;
    try { cenas[i].d(c, agora - s.t0, s.quadro++); } catch (e) { console.error(e); }
    s.tex.needsUpdate = true;
  };

  // ---------- telão
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ub = { uA: { value: A.tex }, uB: { value: B.tex }, uT: { value: 0 }, uTime: time, uMouse: { value: new THREE.Vector2(99, 99) }, uForca: { value: 0 }, uBatida: { value: 0 }, uGrade: { value: new THREE.Vector2(32, ROWS) }, uCorte: { value: new THREE.Vector2(0, 1) } };
  const mat = (esp: number) => new THREE.ShaderMaterial({ vertexShader: BLOCO_V, fragmentShader: BLOCO_F, uniforms: { ...ub, uEspelho: { value: esp } }, transparent: !!esp, side: esp ? THREE.BackSide : THREE.FrontSide });
  const frente = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(new THREE.BufferGeometry(), mat(0)), reflexo = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(new THREE.BufferGeometry(), mat(1));
  frente.frustumCulled = reflexo.frustumCulled = false;
  const grupo = new THREE.Group(); grupo.add(frente, reflexo); scene.add(grupo);
  const inst = (n: number) => { const g = new THREE.InstancedBufferGeometry(); g.index = box.index; for (const k of ["position", "normal"]) g.setAttribute(k, box.getAttribute(k)); g.instanceCount = n; return g; };

  // ---------- mundo: moldura com lâmpadas, prédios, nuvens, chão
  const mundoMat = new THREE.ShaderMaterial({ vertexShader: MUNDO_V, fragmentShader: MUNDO_F, uniforms: { uTime: time, uNoite: noite, uAr: ar } });
  const blocos = (l: number[][]) => {
    const g = inst(l.length), p = new Float32Array(l.length * 3), s = new Float32Array(l.length * 3), c = new Float32Array(l.length * 4), cor = new THREE.Color();
    l.forEach((b, i) => { p.set(b.slice(0, 3), i * 3); s.set(b.slice(3, 6), i * 3); cor.setHex(b[6], THREE.LinearSRGBColorSpace); c.set([cor.r, cor.g, cor.b, b[7]], i * 4); });
    g.setAttribute("aP", new THREE.InstancedBufferAttribute(p, 3)); g.setAttribute("aS", new THREE.InstancedBufferAttribute(s, 3)); g.setAttribute("aC", new THREE.InstancedBufferAttribute(c, 4));
    const m = new THREE.Mesh(g, mundoMat); m.frustumCulled = false; return m;
  };
  const r = rng(12), cen: number[][] = [];
  cen.push([0, -2.95, 12, 70, 0.2, 52, 0x111a30, 0]);
  for (let i = -15; i <= 15; i++) {   // prédios ao longe
    const h = 1.6 + r() * 4.2, w = 1.5 + r() * 0.9, x = i * 1.9 + r() * 0.5, z = -13 - r() * 3;
    cen.push([x, -2.9 + h / 2, z, w, h, 1.4, [0x2b3c63, 0x35315f, 0x27496b][Math.floor(r() * 3)], -1]);
    for (let y = 0; y < h - 0.5; y += 0.5) for (let q = -1; q <= 1; q++) if (r() < 0.62) cen.push([x + q * 0.45, -2.5 + y, z + 0.72, 0.22, 0.24, 0.04, r() < 0.7 ? 0xffd98a : 0x9fdcff, 1]);
  }
  for (let i = 0; i < 9; i++) { const x = r() * 44 - 22, y = 2.6 + r() * 5, z = -15 - r() * 4, k = 3 + r() * 0.9; for (const [dx, dy, w] of [[0, 0, 3], [0.5, 0.45, 1.7], [-0.7, 0.35, 1]]) cen.push([x + dx, y + dy, z, w, 0.5, 0.5, 0xffffff, k]); }
  const mundo = blocos(cen); scene.add(mundo);
  const disco = (cor: number, sombra: number) => { const l: number[][] = []; for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) if (Math.hypot(x, y) < 4.4) l.push([x * 0.32, y * 0.32, 0, 0.32, 0.32, 0.32, (x * 7 + y * 5) % 11 === 3 ? sombra : cor, 0]); return blocos(l); };
  const sol = disco(0xffe27a, 0xffc93c), lua = disco(0xf1f4ff, 0xc4cce6); scene.add(sol, lua);
  let moldura: THREE.Mesh<THREE.InstancedBufferGeometry> | null = null;

  const montar = (cols: number) => {
    frente.geometry.dispose();
    const g = inst(cols * ROWS), cel = new Float32Array(cols * ROWS * 2), al = new Float32Array(cols * ROWS * 3), q = rng(4);
    for (let i = 0; i < cols * ROWS; i++) { cel.set([i % cols, Math.floor(i / cols)], i * 2); al.set([q(), q(), q()], i * 3); }
    g.setAttribute("aCel", new THREE.InstancedBufferAttribute(cel, 2)); g.setAttribute("aR", new THREE.InstancedBufferAttribute(al, 3));
    frente.geometry = reflexo.geometry = g;
    ub.uGrade.value.set(cols, ROWS); const f = (cols / 32) / 2; ub.uCorte.value.set(0.5 - f, 0.5 + f);
    if (moldura) { grupo.remove(moldura); moldura.geometry.dispose(); }
    const l: number[][] = [], W = cols * U, H = ROWS * U, e = 0.3;
    for (const s of [-1, 1]) { l.push([0, s * (H / 2 + e / 2), -0.05, W + e * 2, e, 0.5, 0x1d2a47, 0], [s * (W / 2 + e / 2), 0, -0.05, e, H, 0.5, 0x1d2a47, 0]); }
    l.push([0, 0, -0.3, W + e * 2, H + e * 2, 0.12, 0x0b1120, 0]);
    const lamp = (x: number, y: number) => l.push([x, y, 0.24, 0.13, 0.13, 0.12, 0xffd23f, 2]);
    for (let x = 0; x <= Math.round(W * 2); x++) { lamp(x / 2 - W / 2, H / 2 + e / 2); lamp(x / 2 - W / 2, -H / 2 - e / 2); }
    for (let y = 1; y < Math.round(H * 2); y++) { lamp(-W / 2 - e / 2, y / 2 - H / 2); lamp(W / 2 + e / 2, y / 2 - H / 2); }
    moldura = blocos(l); grupo.add(moldura);
  };

  // ---------- céu
  const ceu = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uAlto: alto, uAr: ar, uNoite: noite, uTime: time, uAsp: { value: 1 } },
    vertexShader: `varying vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader: `precision highp float; varying vec2 q; uniform vec3 uAlto,uAr; uniform float uNoite,uTime,uAsp; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ float y=q.y*.5+.5; y=floor(y*26.)/26.; vec3 c=mix(uAr,uAlto,smoothstep(.34,1.,y)); vec2 g=vec2(q.x*uAsp,q.y)*30., i=floor(g), f=fract(g)-.5; float r=h(i);
      c+=step(.96,r)*step(max(abs(f.x),abs(f.y)),.08)*(.5+.5*sin(uTime*1.6+r*400.))*uNoite; gl_FragColor=vec4(c,1.); }`,
  }));
  ceu.frustumCulled = false; ceu.renderOrder = -1; scene.add(ceu);

  let larg = 0, alt = 0, cols = 0, ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; larg = w; alt = h;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); (ceu.material as THREE.ShaderMaterial).uniforms.uAsp.value = w / h;
    const c = w / h < 0.8 ? 24 : 32; if (c !== cols) { cols = c; montar(c); }
  };
  resize(); const ro = new ResizeObserver(resize); ro.observe(canvas);

  // mouse ou dedo empurra os blocos
  const raio = new THREE.Raycaster(), plano = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), alvo = new THREE.Vector3(), ponto = new THREE.Vector2(), giro = { x: 0, y: 0, tx: 0, ty: 0 };
  let forca = 0;
  const move = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect(); if (e.clientY < b.top || e.clientY > b.bottom) return;
    ponto.set(((e.clientX - b.left) / larg) * 2 - 1, 1 - ((e.clientY - b.top) / alt) * 2); raio.setFromCamera(ponto, cam);
    if (raio.ray.intersectPlane(plano, alvo)) { grupo.worldToLocal(alvo); ub.uMouse.value.set(alvo.x, alvo.y); forca = 1; }
    if (e.pointerType === "mouse") { giro.tx = ponto.x; giro.ty = ponto.y; }
  };
  window.addEventListener("pointermove", move, { passive: true }); window.addEventListener("pointerdown", move, { passive: true });

  let custo = 0, quer = 0, pos = 0, ativo = false, raf = 0, last = performance.now(), ultPinta = 0, lento = 0, nq = 0;
  const c1 = new THREE.Color(), c2 = new THREE.Color(), cor = (o: THREE.Color, h: string) => o.setStyle(h, THREE.LinearSRGBColorSpace);
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (!ativo || document.hidden || !larg) { last = now; return; }
    const bruto = Math.max(0, now - last) / 1000, dt = Math.min(bruto, 0.05); last = now; time.value += dt;
    nq++; if (nq > 20) lento = lento * 0.95 + bruto * 0.05;
    if (nq > 60 && lento > 0.034 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.85); resize(); nq = 0; lento = 0; }
    pos += (quer - pos) * (1 - Math.exp(-dt * 7)); if (Math.abs(quer - pos) < 0.0005) pos = quer;

    const n = cenas.length, i = Math.min(Math.floor(pos), n - 1), f = pos - i, j = Math.min(i + 1, n - 1), troca = Math.min(1, Math.max(0, (f - 0.36) / 0.6));
    // a que era "próxima" vira a de agora sem recomeçar a animação
    if (A.cena !== i && B.cena === i) { [A, B] = [B, A]; ub.uA.value = A.tex; ub.uB.value = B.tex; }
    // redesenha ~12x por segundo; cena pesada em aparelho fraco redesenha menos, e a rolagem segue lisa
    if (now - ultPinta > Math.min(220, Math.max(80, custo * 5)) || A.cena !== i || (troca > 0 && B.cena !== j && j !== i)) {
      ultPinta = now; const t0 = performance.now();
      pinta(A, i, time.value); if (troca > 0 && j !== i) pinta(B, j, time.value);
      custo = custo * 0.7 + Math.min(60, performance.now() - t0) * 0.3;
    }
    ub.uT.value = troca; ub.uBatida.value = 0;

    const hora = cenas[i].hora + (cenas[j].hora - cenas[i].hora) * troca;
    let k = 0; while (k < CEU.length - 2 && hora > CEU[k + 1][0]) k++;
    const h0 = CEU[k], h1 = CEU[k + 1], m = Math.min(1, Math.max(0, (hora - h0[0]) / (h1[0] - h0[0])));
    alto.value.copy(cor(c1, h0[1])).lerp(cor(c2, h1[1]), m); ar.value.copy(cor(c1, h0[2])).lerp(cor(c2, h1[2]), m); noite.value = h0[3] + (h1[3] - h0[3]) * m;
    const pe = cam.aspect < 0.8, arco = pe ? 4.2 : 10.5, ergue = pe ? 8.6 : 6.4;
    const as = ((hora - 6) / 12.5) * Math.PI, al = ((hora - 18) / 11) * Math.PI;
    sol.position.set(-Math.cos(as) * arco, Math.sin(as) * ergue - 1.2, -12); lua.position.set(-Math.cos(al) * arco, Math.sin(al) * ergue - 1.2, -12);

    giro.x += (giro.tx - giro.x) * Math.min(1, dt * 4); giro.y += (giro.ty - giro.y) * Math.min(1, dt * 4);
    forca *= Math.exp(-dt * 1.6); ub.uForca.value += (forca - ub.uForca.value) * Math.min(1, dt * 10);
    const vai = Math.sin(troca * Math.PI), lado = i % 2 ? 1 : -1;
    grupo.rotation.set(giro.y * -0.06 + Math.sin(time.value * 0.6) * 0.012, giro.x * 0.16 + Math.sin(time.value * 0.45) * 0.05 + vai * lado * 0.34, 0);
    const d = Math.max((ROWS * U) / (2 * Math.tan((18 * Math.PI) / 180) * (pe ? 0.5 : 0.55)), (cols * U + 0.9) / (2 * Math.tan((18 * Math.PI) / 180) * cam.aspect));
    cam.position.set(0, 0.35 + vai * 0.5, d + vai * 1.6); cam.lookAt(0, pe ? -0.2 : 0.3, 0);
    renderer.render(scene, cam);
    if (process.env.NODE_ENV === "development") (window as unknown as { __telao: unknown }).__telao = { custo: Math.round(custo), ratio };
  };
  raf = requestAnimationFrame(frame);

  return {
    setPos(p) { quer = p; },
    setCenas(c) { cenas = c; ultPinta = 0; },
    setAtivo(a) { ativo = a; },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("pointermove", move); window.removeEventListener("pointerdown", move);
      for (const m of [frente, mundo, sol, lua, ceu, moldura]) m?.geometry.dispose();
      for (const m of [frente.material, reflexo.material, mundoMat, ceu.material as THREE.Material]) m.dispose();
      A.tex.dispose(); B.tex.dispose(); box.dispose(); renderer.dispose();
    },
  };
}
