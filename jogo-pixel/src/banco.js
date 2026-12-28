// ===== BEIRA DO CAMPO: bancos de reservas, área técnica, técnicos e microfones =====
// FX = faixa de grama (em pixels) entre a linha lateral de cima e as placas, onde ficam os bancos. Quadra e treinos não têm
let FX = 0, BANCO = null, GOLDE = -1;       // GOLDE = time do último gol (vem do evento, que também chega aos convidados)
const semBanco = () => MG || ONL && ONL.quadra, BX = 87, BW2 = 58;       // BX = distância do meio-campo ao centro do banco; BW2 = meia largura da área técnica
// área técnica: retângulo tracejado pintado na grama, na frente de cada banco (vai no desenho fixo do campo)
function pintaArea(r) {
  const y1 = OY - HZ * PZ - 5, y0 = y1 - 23;
  for (const s of [-1, 1]) {
    const x0 = OX + s * BX - BW2, x1 = OX + s * BX + BW2;
    for (let x = x0; x < x1; x += 8) { r(x, y0, Math.min(5, x1 - x), 1, LINHA); r(x, y1, Math.min(5, x1 - x), 1, LINHA); }
    for (let y = y0; y < y1; y += 6) { r(x0, y, 1, 4, LINHA); r(x1, y, 1, 4, LINHA); }
  }
}
// quem não tem técnico cadastrado ganha um genérico; com técnico, vale a aparência do boneco dele
const tecPadrao = t => ({ nome: '', look: { skin: t ? '#e0ac69' : '#c68642', hair: '#3a3a42', style: 4, boot: '#15151c', num: '', kit: { a: '#232b3d', b: KITS[CFG.kit[t]].a, c: KITS[CFG.kit[t]].b, sh: '#1a2030', so: '#1a2030', pat: 'gola', num: '#232b3d', long: 1 } } });
function bancoReset() {
  BANCO = semBanco() ? null : [0, 1].map(t => {
    const s = t ? 1 : -1, K = KITS[CFG.kit[t]], colete = t ? '#ff8a2a' : '#d8f03a', x = s * BX / PX;
    // reservas sentados: uniforme do time com colete de aquecimento
    const gente = [0, 1, 2, 3, 4].map(i => ({ skin: (i * 5 + t * 2 + 1) % 6, hair: (i * 3 + t) % 5, style: (i * 2 + t) % 6, boot: (i + t) % 6, num: '', kit: { a: i === 4 ? '#3a4358' : colete, b: K.a, c: K.b, sh: i === 4 ? '#1a2030' : K.sh || K.b, so: i === 4 ? '#1a2030' : K.so || K.a, pat: 'liso', num: i === 4 ? '#3a4358' : colete, long: i === 4 ? 1 : 0 } }));
    return { t, x, K, gente, casa: [], tec: { id: 94 + t, x, z: -HZ - 2.2, vx: 0, vz: 0, y: 0, yaw: TAU / 4, ph: 0, at: 0, anim: null, fr: 0, team: t, alvo: x, esp: rnd(1, 3), ft: 0, lk: '', look: null, src: null } };
  });
}
function vesteTec(B) {
  const d = ONL && ONL.tec ? ONL.tec(B.t) : null, src = d ? d.src : 1; if (B.tec.look && B.tec.src === src) return;
  const v = d || tecPadrao(B.t); B.tec.src = src; B.tec.look = v.look; B.tec.nome = v.nome; B.tec.lk = 'tecbeira' + B.t + (B.n = (B.n || 0) + 1);
}
function stepBanco(dt) {
  if (semBanco() || !M || M.kv) return; if (!BANCO) bancoReset();
  for (const B of BANCO) {
    vesteTec(B); const c = B.tec, lim = BW2 / PX - .8, gol = M.state === 'goal' && GOLDE >= 0;
    if (gol) { c.vx = 0; c.yaw = TAU / 4; c.anim = GOLDE !== B.t ? 'sad' : 'cele'; c.fr = c.anim === 'cele' ? Math.floor(time * 8) % 6 : 0; c.ft = .01; continue; }
    if (c.ft > 0) { if ((c.ft -= dt) <= 0) c.anim = null; c.fr = c.anim === 'talk' ? Math.floor(time * 5) % 4 : 0; }
    // anda dentro da área técnica acompanhando a jogada; de vez em quando para, orienta e aponta
    if ((c.esp -= dt) <= 0) {
      c.esp = rnd(2.2, 5); if (Math.random() < .5) { c.anim = Math.random() < .45 ? 'talk' : ball.x > c.x ? 'flagL' : 'flagR'; c.ft = rnd(.9, 1.7); }
      else c.alvo = B.x + clamp((ball.x - B.x) * .15 + rnd(-2, 2), -lim, lim);
    }
    const e = c.alvo - c.x, w = c.anim ? 0 : clamp(e * 3, -1.7, 1.7); c.vx += clamp(w - c.vx, -6 * dt, 6 * dt); if (Math.abs(e) < .08) c.vx = 0; c.x += c.vx * dt;
    c.yaw += angD(c.yaw, Math.abs(c.vx) > .7 ? (c.vx > 0 ? 0 : Math.PI) : TAU / 4) * Math.min(1, dt * 9); c.ph = (c.ph + Math.abs(c.vx) * dt * .45) % 1;
  }
}
// banco coberto com os reservas sentados: desenhado uma vez por estado (normal, triste, gol) e guardado
function casinha(B, k) {
  if (B.casa[k]) return B.casa[k]; const W = 100, H = 52, c = mk(W, H), g = c.getContext('2d'), r = (x, y, w, h, q) => R(x, y, w, h, q, g), a = B.K.a, esc = shade(a, .6);
  r(3, 45, 95, 4, '#08240f66');                                                           // sombra no chão
  r(2, 8, 96, 38, OUT); r(4, 10, 92, 34, '#22304d'); r(4, 10, 92, 10, '#182339');          // fundo
  for (let x = 6; x < 92; x += 18) { r(x, 12, 14, 9, '#5d7fae66'); r(x + 2, 13, 3, 1, '#ffffff66'); }      // acrílico
  for (let i = 0; i < 5; i++) { const x = 9 + i * 17; r(x, 25, 14, 16, OUT); r(x + 1, 26, 12, 14, a); r(x + 1, 26, 12, 2, shade(a, 1.2)); r(x + 1, 37, 12, 3, esc); }       // poltronas
  B.gente.forEach((L, i) => g.drawImage(makeSprite(L, 2, k === 2 ? 'cele' : k ? 'sitsad' : 'sit', k === 2 ? (i % 3) / 6 : i & 1 ? .6 : 0), 16 + i * 17 - AX, 45 - AY));
  r(0, 4, 100, 7, OUT); r(1, 5, 98, 3, '#eef3fb'); r(1, 8, 98, 2, a); r(0, 10, 3, 37, OUT); r(97, 10, 3, 37, OUT); r(1, 10, 1, 36, '#9fb0cc'); r(98, 10, 1, 36, '#9fb0cc');     // teto e laterais
  return B.casa[k] = c;
}
function drawBancos() {
  if (semBanco() || !BANCO) return; const y = wy(-HZ) - Math.min(FX, 30) - 1;
  for (const B of BANCO) { const x = wx(B.x) - 50; if (x > VW || x < -100) continue; const k = M.state === 'goal' && GOLDE >= 0 ? GOLDE !== B.t ? 1 : 2 : 0; C.drawImage(casinha(B, k), x, y - 45 + (k === 2 ? -(Math.floor(time * 6) & 1) : 0)); }
}
function drawTecnico(c) {
  if (!c.look) return; const x = wx(c.x), y = wy(c.z); if (x < -40 || x > VW + 40) return; ell(x + 1, y, 6, 3, '#08240f66', true); drawPlayer(c); if (c.nome && !rep) str(c.nome, x, y - 43, '#ffd23f', 1, 'c');
}
// microfones de captação: capa peluda em cima de um tripé baixo, apontados para o campo
let MIC = null;
function micArt(lado) {      // lado: 0 = laterais (inclinado para o campo), 1 = atrás do gol (deitado)
  const c = mk(24, 20), g = c.getContext('2d'), r = (x, y, w, h, q) => R(x, y, w, h, q, g), n = lado ? 13 : 11, P = i => [5 + i, Math.round(lado ? 6 : 4 + i * .55)];
  r(5, 17, 14, 2, '#08240f66'); for (const [x, y, w, h] of [[11, 9, 1, 6], [8, 15, 2, 2], [10, 13, 1, 2], [13, 15, 2, 2], [12, 13, 1, 2]]) { r(x - 1, y - 1, w + 2, h + 2, OUT); } for (const [x, y, w, h] of [[11, 9, 1, 6], [8, 15, 2, 2], [10, 13, 1, 2], [13, 15, 2, 2], [12, 13, 1, 2]]) r(x, y, w, h, '#8f9bb3');      // tripé fino
  for (let i = 0; i < n; i++) { const [x, y] = P(i), k = i === 0 || i === n - 1 ? 1 : 2; r(x - 1, y - k - 1, 3, k * 2 + 3, OUT); }
  for (let i = 0; i < n; i++) { const [x, y] = P(i), k = i === 0 || i === n - 1 ? 1 : 2; r(x, y - k, 1, k * 2 + 1, i % 3 ? '#7d8798' : '#6a7384'); r(x, y - k, 1, 1, i & 1 ? '#c3cbd9' : '#a4aec0'); if (i % 2) r(x, y + k, 1, 1, '#4d5566'); }      // capa peluda
  return c;
}
function micLista() {
  if (semBanco()) return []; MIC ??= [micArt(0), micArt(1)]; const L = [];
  for (const f of [.2, .5, .8]) for (const s of [-1, 1]) { L.push([s * HX * f, HZ + 2.7, 0]); if (f > .2) L.push([s * HX * f, -HZ - 2.2, 0]); }      // as duas laterais (em cima, fora da área técnica)
  for (const s of [-1, 1]) for (const q of [-1, 1]) L.push([s * (HX + 2.3), q * (GW / 2 + 3), 1]);                                              // atrás de cada gol
  return L.map(([x, z, a]) => [z, () => {
    const X = wx(x), Y = wy(z); if (X < -20 || X > VW + 20 || Y < -20 || Y > VH + 20) return;
    C.save(); C.translate(X, Y - 17); if (x > 0) C.scale(-1, 1); C.drawImage(MIC[a], -12, 0); C.restore();
  }]);
}
