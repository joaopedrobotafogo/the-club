// ---------- LUZ HD-2D (shader) ----------
// boneco em pixel nítido, luz dourada de sol, sombra com a silhueta de cada um e um brilho macio no que está claro. Tudo nítido, sem desfoque.
// O campo (canvas 2D pequeno) e o placar viram duas texturas e saem juntos num canvas só: nada pode sair de sincronia. Nada cintila: parado, o quadro é sempre igual.
// Sem WebGL, no gráfico leve ou se o aparelho não der conta, aparece o canvas 2D de sempre.
// HORÁRIOS. claro/escuro = cor da luz e da sombra; lado = o quanto um lado do campo recebe mais sol; centro = luz de refletor no meio; arq = luz na arquibancada;
// brilho = [a partir de que claridade, força]; canto = cantos escuros; sombra = [quanto anda para o lado, para cima, força, cor]
const HORAS = {
  dia: { claro: [1.09, 1.07, 1.0], escuro: [.93, .98, 1.08], lado: .03, centro: 0, arq: .97, brilho: [.62, .30], canto: .30, sombra: [.34, .30, .40, '#12304a'] },
  tarde: { claro: [1.24, .98, .72], escuro: [.90, .86, 1.10], lado: .12, centro: 0, arq: .78, brilho: [.50, .46], canto: .60, sombra: [1.12, .46, .48, '#1c1f45'] },
  noite: { claro: [.90, 1.0, 1.14], escuro: [.50, .62, 1.02], lado: 0, centro: .34, arq: .50, brilho: [.40, .62], canto: .74, sombra: [-.42, .30, .55, '#050b22'] },
};
const LUZ = (() => {
  const V = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}', H = 'precision highp float;uniform sampler2D t;uniform vec2 r;';
  // 1) sol: cor quente na luz, fria na sombra (na resolução do desenho)
  const SOL = H + `uniform vec2 meio,campoT,lat,curva;uniform float base;uniform float arq,mundo,lado,centro,somArq;uniform vec4 bola,onda;uniform vec3 corBola,corGol,claro,escuro;
void main(){vec2 p=gl_FragCoord.xy;vec3 c=texture2D(t,p/r).rgb;
  float y=dot(c,vec3(.299,.587,.114));float gr=smoothstep(.08,.16,c.g-c.r)*smoothstep(.06,.12,c.g-c.b);c=mix(vec3(y),c,mix(1.10,.88,gr));      // o verde do gramado segura a cor, para não virar neon
 
  c*=mix(escuro,claro,smoothstep(.06,.62,y));
  if(mundo>0.){vec2 m=(p-meio)/campoT;c*=1.+lado*mix(.7,-1.1,smoothstep(-1.3,1.4,m.x*.8-m.y*.5));c*=1.+centro*(exp(-dot(m,m)*1.1)-.62)*step(arq,p.y);vec2 k=max(vec2(max(lat.x-p.x,p.x-lat.y),max(arq-p.y,p.y-base))+curva,0.)/curva;c*=mix(somArq,1.,step(length(k),1.));}
  if(bola.w>0.){float d=length(p-bola.xy)/bola.z;c+=corBola*exp(-d*d*2.4)*.30*bola.w;}
  if(onda.w>0.){float l=length((p-onda.xy)*vec2(1.,1.5));c=mix(c,corGol,(1.-smoothstep(0.,8.,abs(l-onda.z)))*.40*onda.w);}
  gl_FragColor=vec4(c,1.);}`;
  const BORRA = H + `uniform vec2 d;void main(){vec2 u=gl_FragCoord.xy/r;vec3 c=texture2D(t,u).rgb*.227;
  c+=(texture2D(t,u+d*1.385).rgb+texture2D(t,u-d*1.385).rgb)*.316;c+=(texture2D(t,u+d*3.231).rgb+texture2D(t,u-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}`;
  // 2) junta: brilho macio, cantos escuros e o placar por cima
  const FINAL = H + `uniform sampler2D b2,hud;uniform vec2 art;uniform float tem,canto;uniform vec2 brilho;
void main(){vec2 u=vec2(gl_FragCoord.x,r.y-gl_FragCoord.y)/r;vec2 p=(floor(u*art)+.5)/art;vec3 c=vec3(0.);
  if(tem>0.){c=texture2D(t,p).rgb;vec3 g=texture2D(b2,u).rgb;
    c+=max(g-brilho.x,0.)*brilho.y*vec3(1.,.93,.78);                               // brilho macio do que está no sol
    c=mix(c,c*c*(3.-2.*min(c,1.)),.38);
    vec2 s=(u-.5)*vec2(1.,.92);c*=1.-smoothstep(.10,.56,dot(s,s))*canto;}
  vec4 h=texture2D(hud,p);gl_FragColor=vec4(c*(1.-h.a)+h.rgb,1.);}`;
  let tela, G, P3, tx, th, F = [], w = 0, h = 0, K = 1, sc = 0, ruim = false, on = false, campo = false, tg = 0, est = '', ond = null, cg = [1, 1, 1], tcA = null, soma = 0, qt = 0, lento = 0;
  const tex = m => { const t = G.createTexture(); G.bindTexture(G.TEXTURE_2D, t); for (const [k, v] of [[G.TEXTURE_MIN_FILTER, m], [G.TEXTURE_MAG_FILTER, m], [G.TEXTURE_WRAP_S, G.CLAMP_TO_EDGE], [G.TEXTURE_WRAP_T, G.CLAMP_TO_EDGE]]) G.texParameteri(G.TEXTURE_2D, k, v); return t; };
  const prog = f => { const p = G.createProgram(); for (const [t, c] of [[G.VERTEX_SHADER, V], [G.FRAGMENT_SHADER, f]]) { const o = G.createShader(t); G.shaderSource(o, c); G.compileShader(o); if (!G.getShaderParameter(o, G.COMPILE_STATUS)) throw Error(G.getShaderInfoLog(o)); G.attachShader(p, o); } G.bindAttribLocation(p, 0, 'a'); G.linkProgram(p); if (!G.getProgramParameter(p, G.LINK_STATUS)) throw Error(G.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = G.getProgramParameter(p, G.ACTIVE_UNIFORMS); i < n; i++) { const a = G.getActiveUniform(p, i).name; u[a] = G.getUniformLocation(p, a); } return { p, u }; };
  function abre() {
    try {
      tela = $('#gl'); G = tela && tela.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, failIfMajorPerformanceCaveat: true }); if (!G) return void (ruim = true);
      P3 = [prog(SOL), prog(BORRA), prog(FINAL)]; G.bindBuffer(G.ARRAY_BUFFER, G.createBuffer()); G.bufferData(G.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), G.STATIC_DRAW); G.enableVertexAttribArray(0); G.vertexAttribPointer(0, 2, G.FLOAT, false, 0, 0);
      G.pixelStorei(G.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); tx = tex(G.NEAREST); th = tex(G.NEAREST); F = [0, 1, 2, 3, 4].map(() => ({ t: tex(G.LINEAR), f: G.createFramebuffer() }));
      tela.addEventListener('webglcontextlost', () => { ruim = true; mostra(false); });
    } catch (e) { console.warn('luz desligada:', e.message); ruim = true; }
  }
  // o canvas 2D fica transparente (continua recebendo os cliques) enquanto o da placa de vídeo aparece
  const mostra = v => { if (on === v) return; on = v; if (tela) tela.classList.toggle('hidden', !v); cv.style.opacity = v ? 0 : 1; };
  const pode = () => !ruim && !window.LEVE && !FUNDO && !LUZ.off;
  function tamanho() {
    w = VW; h = VH; sc = SC; K = SC <= 3 ? SC : SC % 2 ? 3 : SC / 2; if (K > 3) K = 3; tela.width = w * K; tela.height = h * K; tela.style.width = cv.style.width; tela.style.height = cv.style.height; tela.style.imageRendering = SC % K ? 'auto' : 'pixelated';
    F.forEach((f, i) => { const k = i === 0 ? 1 : i < 3 ? 2 : 4; f.w = Math.ceil(w / k); f.h = Math.ceil(h / k); G.bindTexture(G.TEXTURE_2D, f.t); G.texImage2D(G.TEXTURE_2D, 0, G.RGBA, f.w, f.h, 0, G.RGBA, G.UNSIGNED_BYTE, null); G.bindFramebuffer(G.FRAMEBUFFER, f.f); G.framebufferTexture2D(G.FRAMEBUFFER, G.COLOR_ATTACHMENT0, G.TEXTURE_2D, f.t, 0); });
  }
  const liga = (n, t) => { G.activeTexture(G.TEXTURE0 + n); G.bindTexture(G.TEXTURE_2D, t); };
  const passo = (P, de, para, fn) => { const W = para ? para.w : w * K, A = para ? para.h : h * K; G.useProgram(P.p); G.bindFramebuffer(G.FRAMEBUFFER, para ? para.f : null); G.viewport(0, 0, W, A); liga(0, de); G.uniform1i(P.u.t, 0); G.uniform2f(P.u.r, W, A); fn(P.u); G.drawArrays(G.TRIANGLES, 0, 3); };
  const sobe = t => { liga(0, t); G.texImage2D(G.TEXTURE_2D, 0, G.RGBA, G.RGBA, G.UNSIGNED_BYTE, cv); };
  const rgb = s => { const x = s.length === 4 ? s[1] + s[1] + s[2] + s[2] + s[3] + s[3] : s.slice(1, 7), k = parseInt(x, 16); return [(k >> 16) / 255, (k >> 8 & 255) / 255, (k & 255) / 255]; };
  return {
    hora: (/[?&]hora=(dia|tarde|noite)/.exec(location.search) || [])[1] || 'tarde', off: /[?&]luz=0/.test(location.search), get on() { return on; }, estado: () => ({ on, ruim, lento, w, h, K }),
    // fluidez: uns 5 segundos seguidos abaixo de 45 quadros desligam a luz de vez nesta partida (sem ficar ligando e desligando)
    mede(ms) { if (!on || ms > 120 || ms <= 0) return; soma += ms; if (++qt < 60) return; lento = soma / qt > 22 ? lento + 1 : 0; soma = qt = 0; if (lento >= 4) ruim = true; },
    // depois do campo e antes do placar: guarda o campo e limpa o canvas para o placar
    pinta() {
      campo = false; if (!pode()) return; if (!G) { abre(); if (ruim) return; } if (G.isContextLost()) { ruim = true; return; }
      if (w !== VW || h !== VH || sc !== SC) tamanho(); sobe(tx); C.clearRect(0, 0, VW, VH); campo = true;
    },
    // no fim do quadro: aplica a luz e mostra tudo de uma vez
    fim() {
      if (!pode() || !G) return mostra(false); if (w !== VW || h !== VH || sc !== SC) tamanho(); sobe(th);
      const mundo = kvTela() && !COSTA ? 0 : 1, arq = mundo ? TOP - 30 - cam.ry : -99;
      if (campo) {
        const dt = clamp(time - tg, 0, .1), fen = ball.tc === TC.fen, forte = !ball.owner && trail.length > 1 && (fen || ball.tc === TC.hot || ball.tc === TC.shot || ball.tc === TC.curl); tg = time;
        if (M.state !== est) { if (M.state === 'goal' && !rep) { ond = { x: ball.x, z: ball.z, y: 1, t: 0, k: 1 }; cg = rgb('#fff0c0'); } est = M.state; }
        if (fen && tcA !== ball.tc && !rep) { ond = { x: ball.x, z: ball.z, y: ball.y, t: 0, k: .5 }; cg = rgb('#ffc2ea'); } tcA = ball.owner ? null : ball.tc; if (ond && (ond.t += dt) > .7) ond = null;
        passo(P3[0], tx, F[0], u => {
          G.uniform2f(u.meio, OX - cam.rx, OY - cam.ry); G.uniform2f(u.campoT, HX * PX, HZ * PZ); G.uniform1f(u.arq, arq); if (lados && estilo() === 'olimpico') { G.uniform2f(u.curva, CURVA.x, CURVA.y); G.uniform1f(u.base, bg.height - 14 - cam.ry); } else { G.uniform2f(u.curva, 1, 1); G.uniform1f(u.base, 9999); } G.uniform2f(u.lat, lados ? PROF - cam.rx : -9999, lados ? bg.width - PROF - cam.rx : 9999); G.uniform1f(u.mundo, mundo); const q = HORAS[LUZ.hora]; G.uniform3f(u.claro, ...q.claro); G.uniform3f(u.escuro, ...q.escuro); G.uniform1f(u.lado, q.lado); G.uniform1f(u.centro, q.centro); G.uniform1f(u.somArq, q.arq);
          G.uniform4f(u.bola, wx(ball.x), wy(ball.z) - ball.y * PY - 2, fen ? 26 : 19, mundo && forte ? 1 : 0); G.uniform3f(u.corBola, ...rgb((forte && ball.tc || TC.shot)[1]));
          if (ond && mundo) G.uniform4f(u.onda, wx(ond.x), wy(ond.z) - ond.y * PY, 8 + ond.t * 340 * ond.k, (1 - ond.t / .7) * ond.k); else G.uniform4f(u.onda, 0, 0, 0, 0); G.uniform3f(u.corGol, ...cg);
        });
        const b = (de, para, x, y) => passo(P3[1], de.t, para, u => G.uniform2f(u.d, x / de.w, y / de.h));
        b(F[0], F[1], 1.5, 0); b(F[1], F[2], 0, 1); b(F[2], F[3], 1.6, 0); b(F[3], F[4], 0, 1.4);
      }
      passo(P3[2], F[0].t, null, u => {
        liga(1, F[4].t); liga(2, th); G.uniform1i(u.b2, 1); G.uniform1i(u.hud, 2);
        G.uniform2f(u.art, w, h); G.uniform1f(u.tem, campo ? 1 : 0); G.uniform1f(u.canto, HORAS[LUZ.hora].canto); G.uniform2f(u.brilho, ...HORAS[LUZ.hora].brilho);
      });
      if (G.isContextLost()) { ruim = true; return mostra(false); } mostra(true);
    },
  };
})();
// ---------- SOMBRA DO SOL ----------
// a silhueta de cada boneco deitada no gramado, para longe da luz. Todas vão para um canvas à parte: onde duas se cruzam não escurece em dobro, e a borda fica macia
let SIL = new WeakMap(), silC = '', sombC = null;
function silhueta(s) { let c = SIL.get(s); if (c) return c; c = mk(s.width, s.height); const g = c.getContext('2d'); g.drawImage(s, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = silC; g.fillRect(0, 0, s.width, s.height); SIL.set(s, c); return c; }
function sombraSol() {
  const Q = 2, W = Math.ceil(VW / Q), A = Math.ceil(VH / Q); if (!sombC || sombC.width !== W || sombC.height !== A) sombC = mk(W, A); const g = sombC.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, A);
  const [DX, DY, forca, cs] = HORAS[LUZ.hora].sombra; if (cs !== silC) { silC = cs; SIL = new WeakMap(); }       // quanto cada pixel de altura anda para o lado e para cima
  for (const p of P) {
    if (luzTunel(p) < 1) continue; const x = wx(p.x), y = wy(p.z), v = p.y * PY; if (x < -70 || x > VW + 30 || y < -20 || y > VH + 50) continue;
    let [a, f] = look(p), d = dirBoneco(p), m = 1; if (a === 'volley' && d % 4 !== 2) a = 'volleyS';
    if (p.dive && a.startsWith('dive')) { a = mira2(p, a, f); d = dirPulo(p); } else if ((a === 'penteada' || a === 'corte' || a === 'elastico' || a === 'vaca') && p.skill.side < 0) { d = (12 - d) % 8; m = -1; }
    g.setTransform(m / Q, 0, -DX / Q, DY / Q, (x - m * AX + DX * (AY + v)) / Q, (y - DY * (AY + v)) / Q); g.drawImage(silhueta(sprite(p, d, a, f)), 0, 0);
  }
  C.globalAlpha = forca; C.imageSmoothingEnabled = true; C.drawImage(sombC, 0, 0, W * Q, A * Q); C.imageSmoothingEnabled = false; C.globalAlpha = 1;
}
// ---------- GRAMADO ----------
// faixas bem marcadas e textura de folhinhas em pixel. Pintado uma vez só, no fundo do estádio
function gramado(g, W, H, x0, larg, n) {
  let sd = 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647, y0 = TOP - 30, cor = i => TURF[i & 1 ? 1 : 2], yc = OY - HZ * PZ, em = (x, y) => cor(Math.floor(COSTA ? (y - yc) / larg : (x - x0) / larg));      // campo em pé: faixas deitadas
  for (let i = -1; i < n + 2; i++) { const X = Math.round(x0 + i * larg); if (COSTA) break; for (let k = 0; k < 3; k++) R(X - 1 + k, y0, 1, H, mix(cor(i - 1), cor(i), (k + 1) / 4), g); }
  const T = [.86, .91, .95, 1.06, 1.12];
  for (let k = 0; k < W * (H - y0) / 90; k++) { const x = rn() * W | 0, y = y0 + rn() * (H - y0) | 0; R(x, y, 2 + (rn() * 4 | 0), 1, shade(em(x, y), T[1 + rn() * 3 | 0]), g); }      // riscos curtos, como a madeira da referência
  for (let k = 0; k < W * (H - y0) / 700; k++) { const x = rn() * W | 0, y = y0 + 4 + rn() * (H - y0 - 8) | 0, c = shade(em(x, y), T[rn() < .6 ? 0 : 4]); R(x, y, 1, 2, c, g); R(x + 2, y - 1, 1, 3, c, g); if (rn() > .5) R(x + 4, y, 1, 2, c, g); }
}
