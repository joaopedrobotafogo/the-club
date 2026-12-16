// Motor 3D da página inicial. Um único conjunto de blocos (uma chamada de desenho) que se desmonta
// e remonta de cena em cena; toda a conta do movimento é feita na placa de vídeo.
import * as THREE from "three";
import { criarPartida } from "./partida";
import { BOLA0, GOL_Z, cidade, estadio, jogador, lance, logo, poeira, rng, taca, type Look, type Vox } from "./shapes";

const VERT = /* glsl */ `
attribute vec3 aP0, aS0, aP1, aS1; attribute vec4 aC0, aC1; attribute vec4 aR;
uniform float uMix, uTime, uH0, uH1, uSpin0, uSpin1, uCheer, uKeepRot, uPulse, uFly;
uniform vec3 uBall, uKeep, uPel, uCampo; uniform vec4 uJog[14]; uniform float uGiro; uniform vec2 uRede;
varying vec3 vC, vN, vW; varying vec2 vQ, vD; varying float vL, vS;
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
bool is(float k, float v){ return abs(k-v)<0.4; }
// posição animada do bloco dentro da própria cena
void act(inout vec3 p, inout vec3 v, inout vec3 n, float k, float spin, float w){
  if(is(k,1.)) p.y += abs(sin(uTime*(3.+aR.x*2.)+aR.y*6.28+p.x*.35))*(.05+uCheer*.55);
  else if(is(k,3.)){ vec3 c=vec3(${BOLA0.map((n) => n.toFixed(3)).join(",")}); vec3 l=p+v-c; l.yz*=rot(uBall.z*1.4); p=c+uBall; v=l; }
  else if(is(k,4.)){ vec3 c=vec3(0.,1.7,${GOL_Z.toFixed(1)}); vec3 l=p-c; l.xy*=rot(uKeepRot); v.xy*=rot(uKeepRot); n.xy*=rot(uKeepRot); p=c+l+uKeep; p.x+=sin(uTime*2.4)*.22*(1.-min(1.,abs(uKeepRot)*3.)); }
  else if(is(k,5.)){ float d=sign(k-5.); p.x=mod(p.x+d*uTime*(1.6)+18.,36.)-18.; }
  else if(is(k,6.)||is(k,7.)){ p.xz*=rot(spin); v.xz*=rot(spin); n.xz*=rot(spin); }
  else if(is(k,9.)){ p.y=mod(p.y-uTime*(.7+aR.x*.8),11.); p.x+=sin(uTime*1.3+aR.y*6.28)*.4; float a=uTime*(2.+aR.z*3.); v.yz*=rot(a); v.xy*=rot(a*.6); }
  else if(is(k,40.)||is(k,41.)){ v.yz*=rot(uGiro); p.yz*=rot(uGiro); vec3 q=uPel; if(k>40.5){ q.xz=q.xz*uCampo.xy+vec2(0.,uCampo.z); } p+=q; }
  else if(k>41.5&&k<45.5){   // gols do campo da logo; a rede estufa onde a bola bateu
    float ld=mod(k+.1,2.)<1.?-1.:1.;
    if(k>43.5&&uRede.x*ld>0.){ float d=distance(p.yz,vec2(uPel.y+.35,uPel.z*uCampo.y)); p.x+=ld*smoothstep(.15,.7,abs(p.x))*exp(-d*d*1.1)*uRede.y; }
    p.x+=ld*9.*uCampo.x; p.z+=uCampo.z; }
  else if(k>19.5){ bool lg=k>59.5; float q=k-(lg?60.:20.)+.02, id=floor(q), part=fract(q); vec4 j=uJog[int(id)];
    if(part>.1){ float a=part<.4?j.w:-j.w; p.y-=.5; p.yz*=rot(a); p.y+=.5; v.yz*=rot(a); n.yz*=rot(a); }
    else if(p.y>.1) p.y+=abs(j.w)*.07;
    float c=cos(j.z), s=sin(j.z); mat2 m=mat2(c,-s,s,c); p.xz=m*p.xz; v.xz=m*v.xz; n.xz=m*n.xz;
    p.xz+=lg?j.xy*uCampo.xy+vec2(0.,uCampo.z):j.xy; }
}
void main(){
  float delay = clamp(aP1.y/uH1,0.,1.)*.42 + aR.x*.16;
  float t = clamp((uMix-delay)/.42,0.,1.); t = t*t*(3.-2.*t);
  float fly = sin(t*3.14159);
  vec3 n0=normal, n1=normal, v0=position*aS0, v1=position*aS1, p0=aP0, p1=aP1;
  act(p0,v0,n0,aC0.w,uSpin0,0.); act(p1,v1,n1,aC1.w,uSpin1,1.);
  // onda quando a visita troca o visual do jogador
  float wave = exp(-pow((p1.y-uPulse)*2.2,2.)); v1*=1.+wave*.5; p1+=n1*0.+vec3(0.,0.,wave*.12);
  vec3 p=mix(p0,p1,t), v=mix(v0,v1,t), n=normalize(mix(n0,n1,t)+vec3(0.,0.,.0001));
  vec3 dir=normalize(aR.yzw-.5);
  p += (dir*vec3(3.2,2.2,2.6)+vec3(0.,1.6,1.2))*fly*uFly;
  float a=fly*(aR.y-.5)*9.; v.xz*=rot(a); n.xz*=rot(a); v.xy*=rot(a*.7); n.xy*=rot(a*.7);
  vec4 c=mix(aC0,aC1,step(.5,t)); c.rgb=mix(aC0.rgb,aC1.rgb,t);
  float k=c.w; vL = is(k,2.)?1.: is(k,8.)? step(.12,fract(aR.y*7.+floor(uTime*.25+aR.z*9.)*.37))*.9+.08 : (is(k,9.)?.6:0.);
  vC=c.rgb; vN=n; vS=mix(is(aC0.w,7.)?1.:0.,is(aC1.w,7.)?1.:0.,t)*(1.-fly);
  vec3 s=mix(aS0,aS1,t);
  vec2 d=abs(normal.x)>.5?s.zy:abs(normal.y)>.5?s.xz:s.xy; vD=d; vQ=uv*d;
  vec4 w=vec4(p+v,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`;
const FRAG = /* glsl */ `
precision highp float;
uniform vec3 uFog, uEye; uniform float uNear, uFar, uWarm;
varying vec3 vC, vN, vW; varying vec2 vQ, vD; varying float vL, vS; uniform float uShine;
void main(){
  vec3 n=normalize(vN);
  float key=max(dot(n,normalize(vec3(-.45,.75,.62))),0.), rim=max(dot(n,normalize(vec3(.8,.25,-.35))),0.);
  vec3 l=vec3(.42,.46,.58)+vec3(.9,.84,.7)*key+vec3(.2,.38,.62)*rim+vec3(.1,.07,.0)*uWarm;
  vec3 c=vC*l;
  // quina clara em cima e escura embaixo, como os blocos da logo
  float bw=min(.016,min(vD.x,vD.y)*.14);
  float hi=step(vD.y-bw,vQ.y)+step(vQ.x,bw), lo=step(vQ.y,bw)+step(vD.x-bw,vQ.x);
  float far=1.-smoothstep(6.,20.,distance(vW,uEye));
  c*=1.+(min(hi,1.)*.28-min(lo,1.)*.3)*far;
  c=mix(c,vC*1.12,vL);
  // reflexo branco que atravessa a logo
  float b=vW.x+vW.y*.45-uShine; float sh=smoothstep(1.15,.25,abs(b))+.5*smoothstep(.28,.1,abs(b-1.75));
  c=mix(c,vec3(1.,.995,.96),min(sh,1.)*.94*vS);
  float f=smoothstep(uNear,uFar,distance(vW,uEye));
  c=mix(c,uFog,f*(1.-vL*.55));
  gl_FragColor=vec4(c,1.);
}`;

type Buf = { p: THREE.InstancedBufferAttribute; s: THREE.InstancedBufferAttribute; c: THREE.InstancedBufferAttribute; h: number };
type V3 = [number, number, number];
/** câmera de cada cena: deitado (PC) e em pé (celular); shift = quanto a cena foge do texto */
type Shot = { eye: V3; at: V3; mEye: V3; mAt: V3; shift: [number, number]; mShift: [number, number]; fog: string; near: number; far: number; warm: number; spin: number };
const SHOTS: Shot[] = [
  { eye: [0, 3.3, 13.2], at: [0, 2.9, 0], mEye: [0, 4.6, 34], mAt: [0, 3.2, 0], shift: [0, 0.07], mShift: [0, 0.1], fog: "#101a30", near: 18, far: 42, warm: 1, spin: 0 },
  { eye: [0, 3.5, 9.2], at: [0, 2.35, 0], mEye: [0, 3.9, 14.5], mAt: [0, 2.4, 0], shift: [0.2, 0], mShift: [0, 0.17], fog: "#16213c", near: 14, far: 34, warm: 1, spin: 0.35 },
  { eye: [-9.5, 10.5, 17], at: [-0.4, 0.4, -0.4], mEye: [-17, 23, 24], mAt: [0, 0, 0], shift: [0.13, 0.03], mShift: [0, 0.16], fog: "#0f1b33", near: 26, far: 62, warm: 0.6, spin: 0 },
  { eye: [1.4, 4.3, 15.4], at: [0, 2.5, -3], mEye: [2.2, 6, 24], mAt: [0, 2, -3], shift: [0.2, 0.02], mShift: [0, 0.2], fog: "#101c33", near: 18, far: 40, warm: 0.6, spin: 0 },
  { eye: [9, 9.5, 19.5], at: [0, 1.6, 0], mEye: [0.2, 21.5, 26.5], mAt: [-2.1, 1, 0.2], shift: [0.12, 0.02], mShift: [0, 0.19], fog: "#151637", near: 18, far: 42, warm: 0.1, spin: 0 },
  { eye: [0, 2.6, 8.8], at: [0, 2.7, 0], mEye: [0, 3.2, 15.5], mAt: [0, 2.7, 0], shift: [0.19, 0], mShift: [0, 0.15], fog: "#1a1a36", near: 12, far: 34, warm: 1, spin: 0.5 },
  { eye: [-3.5, 2, 12.6], at: [0, 2.9, 0], mEye: [-4, 3.6, 34], mAt: [0, 3.2, 0], shift: [0, 0.1], mShift: [0, 0.12], fog: "#101a30", near: 18, far: 42, warm: 1, spin: 0 },
];
export const CENAS = SHOTS.length;

export type Engine = {
  /** posição na história: 0 = logo, 1 = jogador… (quebrado = no meio da troca) */
  setStage(s: number): void;
  setLook(l: Look): void;
  setPaused(p: boolean): void;
  chutar(lado: number, alto: number, gol: boolean): void;
  dispose(): void;
};

export function createEngine(canvas: HTMLCanvasElement, look0: Look, o: { reduce: boolean; onReady: () => void; onPlacar: (p: [number, number]) => void }): Engine {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, 0.5, 120);
  const fog = new THREE.Color(SHOTS[0].fog);
  let look = look0;

  let shapes: Vox[][] = [logo(look.kit), jogador(look), estadio(look.kit), lance(look), cidade(canvas.clientWidth < canvas.clientHeight), taca(look.kit)];
  const N = Math.max(...shapes.map((s) => s.length)) + 200;   // folga: cabelo maior usa mais blocos
  // ordem embaralhada fixa: cada bloco cruza a tela inteira na troca de cena
  const order = Array.from({ length: N }, (_, i) => i); { const r = rng(42); for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } }

  const fill = (v: Vox[], b?: Buf): Buf => {
    const p = b ? (b.p.array as Float32Array) : new Float32Array(N * 3), s = b ? (b.s.array as Float32Array) : new Float32Array(N * 3), c = b ? (b.c.array as Float32Array) : new Float32Array(N * 4);
    let h = 1;
    for (let i = 0; i < N; i++) {
      const real = i < v.length, q = v[real ? i : (i * 31) % v.length], k = order[i];
      p.set(q.p, k * 3); s.set(real ? q.s : [0, 0, 0], k * 3); c.set(q.c, k * 4); c[k * 4 + 3] = q.k;
      if (real && q.p[1] > h) h = q.p[1];
    }
    if (b) { b.p.needsUpdate = b.s.needsUpdate = b.c.needsUpdate = true; b.h = h; return b; }
    const at = (a: Float32Array, n: number) => new THREE.InstancedBufferAttribute(a, n);
    return { p: at(p, 3), s: at(s, 3), c: at(c, 4), h };
  };
  const bufs = shapes.map((s) => fill(s)); bufs.push(bufs[0]);   // a última cena volta para a logo
  const dust = fill(poeira(N));
  shapes = [];

  const box = new THREE.BoxGeometry(1, 1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = box.index; for (const k of ["position", "normal", "uv"]) geo.setAttribute(k, box.getAttribute(k));
  geo.instanceCount = N;
  { const r = rng(7), a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = r(); geo.setAttribute("aR", new THREE.InstancedBufferAttribute(a, 4)); }
  const u = {
    uMix: { value: 0 }, uTime: { value: 0 }, uH0: { value: 1 }, uH1: { value: 1 }, uSpin0: { value: 0 }, uSpin1: { value: 0 }, uCheer: { value: 0 },
    uKeepRot: { value: 0 }, uPulse: { value: 99 }, uFly: { value: o.reduce ? 0 : 1 }, uBall: { value: new THREE.Vector3() }, uPel: { value: new THREE.Vector3() }, uCampo: { value: new THREE.Vector3() }, uGiro: { value: 0 }, uRede: { value: new THREE.Vector2() }, uShine: { value: -99 }, uJog: { value: Array.from({ length: 14 }, () => new THREE.Vector4()) }, uKeep: { value: new THREE.Vector3() },
    uFog: { value: fog }, uEye: { value: cam.position }, uNear: { value: 20 }, uFar: { value: 50 }, uWarm: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
  let pair = "";
  const ligar = (a: Buf, b: Buf, id: string) => {
    if (id === pair) return; pair = id;
    geo.setAttribute("aP0", a.p); geo.setAttribute("aS0", a.s); geo.setAttribute("aC0", a.c);
    geo.setAttribute("aP1", b.p); geo.setAttribute("aS1", b.s); geo.setAttribute("aC1", b.c);
    u.uH0.value = a.h; u.uH1.value = b.h;
  };

  // céu: degradê + estrelas quadradas
  const skyMat = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: false, uniforms: { uFog: { value: fog }, uTime: u.uTime, uAsp: { value: 1 }, uPan: { value: 0 } },
    vertexShader: `varying vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,1.,1.); }`,
    fragmentShader: `precision highp float; varying vec2 q; uniform vec3 uFog; uniform float uTime,uAsp,uPan;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){ float y=q.y*.5+.5; vec3 c=mix(uFog*1.25,vec3(.035,.06,.125),smoothstep(.45,1.,y));
        vec2 g=vec2((q.x*uAsp+uPan)*34.,q.y*34.), i=floor(g), f=fract(g)-.5; float r=h(i);
        float s=step(.965,r)*step(max(abs(f.x),abs(f.y)),.07+.05*h(i+3.))*(.55+.45*sin(uTime*1.5+r*400.));
        gl_FragColor=vec4(c+s*smoothstep(.45,.8,y)*vec3(.8,.88,1.),1.); }`,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);

  // fachos dos refletores (cena da logo)
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } },
    vertexShader: `varying vec2 q; void main(){ q=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 q; uniform float uA; void main(){ float e=smoothstep(0.,.5,q.x)*smoothstep(1.,.5,q.x); gl_FragColor=vec4(vec3(1.,.93,.74)*e*q.y*q.y*uA,1.); }`,
  });
  const beams = new THREE.Group();
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const g = new THREE.BufferGeometry(), top = new THREE.Vector3(s * 12.5, 8.6, -9.3), bx = s * (i ? 1.5 : 7), bz = i ? 1 : 3, w = 2.6;
    g.setAttribute("position", new THREE.Float32BufferAttribute([top.x - 0.9, top.y, top.z, top.x + 0.9, top.y, top.z, bx - w, 0, bz, bx + w, 0, bz], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 1, 1, 1, 0, 0, 1, 0], 2)); g.setIndex([0, 2, 1, 1, 2, 3]);
    beams.add(new THREE.Mesh(g, beamMat));
  }
  scene.add(beams);

  let W = 0, H = 0, ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  let emPe = canvas.clientWidth < canvas.clientHeight;
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    if (w < h !== emPe) { emPe = w < h; fill(cidade(emPe), bufs[4]); }   // virou o aparelho
    // jogadores no campo da logo (largura, fundo, quanto vem para a frente); o tamanho deles nunca muda
    if (emPe) u.uCampo.value.set(0.45, 1.45, 5); else u.uCampo.value.set(0.8, 0.76, -0.7);
    W = w; H = h; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); cam.aspect = w / h; skyMat.uniforms.uAsp.value = w / h;
  };
  resize();
  const ro = new ResizeObserver(resize); ro.observe(canvas);

  let target = 0, stage = 0, paused = false, intro = o.reduce ? 1 : 0, pulseAt = -9, shot: { t: number; x: number; y: number; gol: boolean } | null = null;
  const jogo = criarPartida(o.onPlacar); jogo.passo(0.016);
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e: PointerEvent) => { if (e.pointerType === "mouse") { mouse.tx = (e.clientX / W) * 2 - 1; mouse.ty = (e.clientY / H) * 2 - 1; } };
  if (!o.reduce) window.addEventListener("pointermove", onMove, { passive: true });

  const A = new THREE.Vector3(), B = new THREE.Vector3(), fa = new THREE.Color(), fb = new THREE.Color();
  const mixV = (out: THREE.Vector3, a: V3, b: V3, t: number) => out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  let raf = 0, last = performance.now(), time = 0, ready = false, slow = 0, frames = 0;

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (paused || document.hidden) { last = now; return; }
    const raw = Math.max(0, now - last) / 1000, dt = Math.min(raw, 0.05); last = now;
    if (!o.reduce) time += dt;
    // PC/celular fraco: baixa a resolução sozinho até ficar liso
    frames++; if (frames > 20) slow = slow * 0.95 + raw * 0.05;
    if (frames > 60 && slow > 0.034 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.85); resize(); frames = 0; slow = 0; }

    stage = o.reduce ? Math.round(target) : stage + (target - stage) * (1 - Math.exp(-dt * 7));
    if (Math.abs(target - stage) < 0.0005) stage = target;
    if (intro < 1) intro = Math.min(1, intro + Math.min(raw, 0.15) / 2.3);
    const i = Math.min(Math.floor(stage), CENAS - 2), m = stage - i;
    if (intro < 1 && stage < 0.02) { ligar(dust, bufs[0], "intro"); u.uMix.value = intro; } else { ligar(bufs[i], bufs[i + 1], String(i)); u.uMix.value = m; }

    const e = m * m * (3 - 2 * m), a = SHOTS[i], b = SHOTS[i + 1], wide = cam.aspect > 1;
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 4); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 4);
    mixV(cam.position, wide ? a.eye : a.mEye, wide ? b.eye : b.mEye, e);
    mixV(B, wide ? a.at : a.mAt, wide ? b.at : b.mAt, e);
    // a câmera dá a volta durante a troca e respira com o mouse
    A.copy(cam.position).sub(B);
    if (!wide && cam.aspect < 0.5) A.multiplyScalar(0.5 / cam.aspect);
    if (wide && cam.aspect < 1.5) A.multiplyScalar(1.5 / cam.aspect);
    A.applyAxisAngle(THREE.Object3D.DEFAULT_UP, (o.reduce ? 0 : Math.sin(e * Math.PI) * 0.5) + mouse.x * 0.12 + Math.sin(time * 0.25) * 0.035);
    A.y = Math.max(A.y - mouse.y * 0.5 + (1 - Math.pow(intro, 0.5)) * 3, 0.6 - B.y);
    cam.position.copy(B).add(A); cam.lookAt(B);
    const sa = wide ? a.shift : a.mShift, sb = wide ? b.shift : b.mShift;
    cam.setViewOffset(W, H, -lerp(sa[0], sb[0], e) * W, lerp(sa[1], sb[1], e) * H, W, H);

    fog.copy(fa.setStyle(a.fog, THREE.LinearSRGBColorSpace)).lerp(fb.setStyle(b.fog, THREE.LinearSRGBColorSpace), e);
    // de longe (celular em pé) a névoa recua junto com a câmera
    const longe = wide ? 0 : Math.max(0, A.length() - lerp(Math.hypot(a.eye[0] - a.at[0], a.eye[1] - a.at[1], a.eye[2] - a.at[2]), Math.hypot(b.eye[0] - b.at[0], b.eye[1] - b.at[1], b.eye[2] - b.at[2]), e));
    u.uNear.value = lerp(a.near, b.near, e) + longe; u.uFar.value = lerp(a.far, b.far, e) + longe; u.uWarm.value = lerp(a.warm, b.warm, e);
    u.uTime.value = time; skyMat.uniforms.uPan.value = mouse.x * 0.04 + stage * 0.25;
    const spin = (s: Shot, idx: number) => idx === 1 ? Math.sin(time * 0.7) * 0.62 + 0.12 : s.spin ? time * s.spin : (idx === 0 || idx === CENAS - 1) ? mouse.x * 0.22 + Math.sin(time * 0.5) * 0.07 : 0;
    u.uSpin0.value = spin(a, i); u.uSpin1.value = pair === "intro" ? spin(a, 0) : spin(b, i + 1);
    const glow = Math.max(0, 1 - stage * 2.2) + Math.max(0, stage - CENAS + 1.6) * 1.5;
    beams.visible = glow > 0.01; beamMat.uniforms.uA.value = Math.min(1, glow) * 0.2 * Math.pow(intro, 3);
    u.uPulse.value = now - pulseAt < 900 ? ((now - pulseAt) / 900) * 6.5 - 0.6 : 99;

    // reflexo na logo, de tempos em tempos
    u.uShine.value = o.reduce || pair === "intro" && intro < 1 ? -99 : -8 + ((time % 2.6) / 1.25) * 18;
    // a partida corre no campo da logo (começo e fim) e no estádio
    if (stage < 0.95 || (stage > 1.05 && stage < 2.95) || stage > 5.05) {
      if (!o.reduce) jogo.passo(dt);
      u.uJog.value.forEach((v, j) => v.fromArray(jogo.jog, j * 4)); u.uPel.value.set(jogo.bola.x, jogo.bola.y, jogo.bola.z); u.uGiro.value = jogo.bola.giro;
      const g = jogo.golHa; u.uRede.value.set(Math.sign(jogo.bola.x), g < 2.8 ? Math.exp(-g * 2.2) * Math.cos(g * 13) * 0.35 + Math.exp(-g * 1.4) * 0.3 : 0);
    }

    // a cobrança
    let cheer = stage > 4.5 && stage < 5.5 ? 0.7 : stage < 0.5 || stage > 5.5 || (stage > 1.5 && stage < 2.5) ? (jogo.festa ? 1 : 0.15) : 0;
    if (shot) {
      const t = (now - shot.t) / 1000, f = Math.min(1, t / 0.62), g = 1 - (1 - f) * (1 - f);
      const zEnd = (shot.gol ? GOL_Z - 1.5 : GOL_Z + 1.1) - BOLA0[2];
      const drop = shot.gol ? Math.max(0, t - 0.62) : 0, back = shot.gol ? 0 : Math.max(0, t - 0.62);
      const y = shot.y * g + Math.sin(f * Math.PI) * 0.7;
      u.uBall.value.set((shot.x - BOLA0[0]) * g + back * shot.x * 0.5, Math.max(0, y - drop * drop * 7 - back * back * 5), zEnd * g + Math.min(back, 1) * 4);
      const dive = Math.min(1, Math.max(0, (t - 0.18) / 0.42)), side = shot.gol ? -Math.sign(shot.x || 1) : Math.sign(shot.x || 1), reach = shot.gol ? 3 : Math.abs(shot.x) * 0.55;
      u.uKeep.value.set(side * reach * dive, Math.sin(dive * Math.PI) * 0.8 - dive * 0.5, 0); u.uKeepRot.value = side * dive * 1.25;
      if (shot.gol && t > 0.6) cheer = 1;
      if (t > 2.8) { shot = null; u.uBall.value.set(0, 0, 0); u.uKeep.value.set(0, 0, 0); u.uKeepRot.value = 0; }
    }
    u.uCheer.value += (cheer - u.uCheer.value) * Math.min(1, dt * 6);
    renderer.render(scene, cam);
    if (process.env.NODE_ENV === "development") (window as unknown as { __lp: unknown }).__lp = { fps: 1 / slow, ratio, stage };
    if (!ready) { ready = true; o.onReady(); }
  };
  raf = requestAnimationFrame(frame);

  return {
    setStage(s) { target = Math.max(0, Math.min(CENAS - 1, s)); },
    setLook(l) { look = l; fill(logo(l.kit), bufs[0]); fill(jogador(l), bufs[1]); fill(estadio(l.kit), bufs[2]); fill(lance(l), bufs[3]); fill(taca(l.kit), bufs[5]); pulseAt = performance.now(); },
    setPaused(p) { paused = p; },
    chutar(x, y, gol) { shot = { t: performance.now(), x, y, gol }; },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("pointermove", onMove);
      geo.dispose(); box.dispose(); mat.dispose(); skyMat.dispose(); beamMat.dispose(); sky.geometry.dispose(); beams.children.forEach((c) => (c as THREE.Mesh).geometry.dispose()); renderer.dispose();
    },
  };
}
