// Versão local: todos os bonecos (NPCs, gente da rua, dos lugares, minijogos) no estilo do personagem do Guilherme.
// Cada boneco é montado em camadas (pernas -> tronco -> cabeça -> chapéu/acessórios) a partir de moldes com letras-papel,
// e as cores saem do "look" de sempre (pele, cabelo, roupa), então o resto do jogo não muda.
(function () {
  const { HEAD, TORSO, LEGS, HAT } = window.MOLDES;

  // ---------------- cores ----------------
  function cores(L) {
    const O = L.outfit || {}, sk = L.skin || '#f2c6a0', hr = L.hair || '#5a3a22';
    const nu = O.top === 'shirtless', c = nu ? sk : (O.c || '#e74c3c');
    const pants = O.pants || '#2f5ea8', shoes = O.shoes || '#f4f4f4';
    const hat = L.acc && L.acc.bone_grife ? { c: '#1a1a1f', d: '#e8b83a' } : O.hat || {};
    return {
      o: '#1d1410', e: '#141210',
      H: shade(hr, -0.34), h: hr, i: shade(hr, 0.2), I: shade(hr, 0.38),
      s: sk, S: shade(sk, 0.18), t: L.skinD || shade(sk, -0.12), u: shade(sk, -0.26), v: shade(sk, -0.55),
      w: c, x: nu ? (L.skinD || shade(sk, -0.12)) : shade(c, -0.12), y: shade(c, -0.3), z: shade(c, nu ? -0.4 : -0.52),
      n: O.inner || O.collar || '#f2f2f2', T: O.tie || O.bow || O.inner || '#f2f2f2',
      j: shade(pants, 0.16), k: pants, l: O.pantsD || shade(pants, -0.25), B: O.len === 'long' ? shade(O.pantsD || pants, -0.45) : O.pantsD || shade(pants, -0.25),
      W: shoes, X: shade(shoes, -0.2), Q: O.socks || '#f4f4f4', q: shade(O.socks || '#f4f4f4', -0.18),
      C: hat.c || '#c0392b', c: shade(hat.c || '#c0392b', 0.25), D: hat.d || shade(hat.c || '#c0392b', -0.3),
    };
  }

  // ---------------- monta a folha (4 frames x 4 direções, 20x28, igual ao jogo) ----------------
  function paint(g, ox, oy, rows, P, y0) {
    for (let y = 0; y < rows.length; y++) { const r = rows[y]; for (let x = 0; x < r.length; x++) { const ch = r[x]; if (ch === '.' || ch === ' ') continue; const col = P[ch]; if (!col) continue; g.fillStyle = col; g.fillRect(ox + x, oy + y0 + y, 1, 1); } }
  }
  function px(g, P, ox, oy, k, x, y) { g.fillStyle = P[k] || k; g.fillRect(ox + x, oy + y, 1, 1); }
  function sheetNovo(L) {
    const O = L.outfit || {}, A = L.acc || {}, P = cores(L);
    const st = HEAD[L.style] ? L.style : 'short', hd = HEAD[st];
    const tp = TORSO[O.top] || TORSO.tee;
    const lg = O.len === 'long' ? LEGS.long : O.len === 'trunks' ? LEGS.trunks : O.socks ? LEGS.socks : LEGS.short;
    const chapeu = A.bone_grife ? HAT.cap : O.hat ? HAT[O.hat.t] || HAT.cap : null;
    const [c, g] = cv(CW * 4, CH * 4);
    for (let fr = 0; fr < 4; fr++) {
      const lf = fr === 1 || fr === 3 ? fr : 0;
      for (const [dir, k] of [[0, 'f'], [3, 'b'], [1, 's']]) {
        const w = k === 's' ? 15 : 14, ox = fr * CW + ((CW - w) >> 1), oy = dir * CH + 1;
        if (k === 's') { paint(g, ox, oy, lg.s[lf], P, 19); paint(g, ox, oy, tp.s0, P, 11); paint(g, ox, oy, tp.s1[lf], P, 17); }
        else {
          paint(g, ox, oy, k === 'f' ? lg.f[lf] : lg.f[lf].map((r) => r.replace(/j/g, 'k')), P, 19);
          paint(g, ox, oy, tp[k], P, 11);
          if (k === 'f' && O.pattern && O.top !== 'jacket') padrao(g, P, ox, oy, O);
        }
        paint(g, ox, oy, hd[k], P, 0);
        if (chapeu) paint(g, ox, oy, chapeu[k], P, 0);
        acessorios(g, P, ox, oy, k, A, O, hd[k]);
      }
    }
    // direção 2 = espelho da 1
    for (let f = 0; f < 4; f++) { g.save(); g.translate(f * CW + CW, 2 * CH); g.scale(-1, 1); g.drawImage(c, f * CW, CH, CW, CH, 0, 0, CW, CH); g.restore(); }
    outline(c, '#1d1410');
    return c;
  }
  function padrao(g, P, ox, oy, O) {
    const pc = O.pc || '#ffffff', at = (x, y) => px(g, P, ox, oy, pc, x, 11 + y);
    if (O.pattern === 'stripes') for (let y = 2; y <= 6; y++) for (const x of [4, 6, 7, 9]) at(x, y);
    if (O.pattern === 'dots') for (const [x, y] of [[4, 2], [7, 3], [10, 2], [5, 5], [9, 5], [6, 6], [11, 4]]) at(x, y);
    if (O.pattern === 'floral') { for (const [x, y] of [[4, 2], [8, 3], [10, 5], [5, 5], [9, 6], [6, 3], [11, 2]]) at(x, y); px(g, P, ox, oy, '#ffffff', 8, 14); px(g, P, ox, oy, '#ffffff', 5, 15); }
  }
  // óculos escuros: duas lentes 3x2 com reflexo, ponte e hastes até a orelha; o olho some por trás da lente
  function oculosDe(p, P, k, head, ouro) {
    const F = ouro ? '#e8b83a' : '#0b0b0e', Fd = ouro ? '#a87b14' : '#0b0b0e', L = ouro ? '#6b3c12' : '#1e2434',
      Lb = ouro ? '#4a280a' : '#121620', R = ouro ? '#f0b866' : '#8ea6cc', R2 = ouro ? '#c98a3a' : '#4c5f82';
    const pele = (x, y) => { if (head[y] && head[y][x] === 'e') p(P.s, x, y); };
    if (k === 'f') {
      pele(5, 9); pele(8, 9); pele(4, 9); pele(9, 9);
      for (const x0 of [3, 8]) { p(L, x0, 7, 3, 1); p(Lb, x0, 8, 3, 1); p(R, x0, 7); p(R2, x0 + 1, 7); }
      p(F, 6, 7, 2, 1);                       // ponte
      p(Fd, 2, 7); p(Fd, 11, 7);              // hastes
      if (ouro) { p(F, 3, 6, 3, 1); p(F, 8, 6, 3, 1); }
    } else if (k === 's') {
      pele(5, 9); pele(4, 9);
      p(L, 3, 7, 3, 1); p(Lb, 3, 8, 3, 1); p(R, 3, 7); p(R2, 4, 7);
      p(Fd, 6, 7, 3, 1);                      // haste até a orelha
      if (ouro) p(F, 3, 6, 3, 1);
    } else {
      p(Fd, 2, 7); p(Fd, 11, 7);              // de costas só aparecem as hastes nas orelhas
    }
  }
  function acessorios(g, P, ox, oy, k, A, O, head) {
    const p = (col, x, y, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(ox + x, oy + y, w, h); };
    if (A.oculos || A.oculos_ouro) oculosDe(p, P, k, head, !A.oculos && A.oculos_ouro);
    if (k === 'f') {
      if (O.chain || A.cordao) { p('#f2c94c', 4, 12, 1, 1); p('#f2c94c', 5, 13, 1, 1); p('#f2c94c', 6, 14, 2, 1); p('#f2c94c', 8, 13, 1, 1); p('#f2c94c', 9, 12, 1, 1); p('#e0a92e', 6, 15, 2, 1); }
      if (A.corrente_prata) { p('#dfe7f2', 4, 12, 1, 1); p('#dfe7f2', 5, 13, 1, 1); p('#ffffff', 6, 14, 2, 2); p('#dfe7f2', 8, 13, 1, 1); p('#dfe7f2', 9, 12, 1, 1); }
      if (A.brinco) { p('#e6fbff', 1, 9, 1, 1); p('#e6fbff', 12, 9, 1, 1); }
      if (A.relogio || A.pulseira) p('#f2c94c', 0, 17, 2, 1);
      if (A.relogio_diamante) p('#bff4ff', 0, 17, 2, 1);
      if (A.mochila) { p('#3b2314', 3, 12, 1, 6); p('#3b2314', 10, 12, 1, 6); }
    } else if (k === 'b') {
      if (A.mochila) { p('#6b4423', 3, 12, 8, 6); p('#8a5a32', 4, 12, 6, 2); p('#e8b83a', 6, 15, 2, 1); }
    } else {
      if (O.chain || A.cordao) p('#f2c94c', 5, 12, 1, 2);
      if (A.mochila) { p('#6b4423', 10, 12, 3, 6); p('#8a5a32', 10, 12, 3, 1); }
    }
    if (A.fone) {
      if (k === 's') { p('#c62828', 5, 0, 6, 1); p('#e53935', 8, 6, 3, 3); p('#8e1b1b', 8, 8, 3, 1); }
      else { p('#c62828', 3, -1 + 1, 8, 1); p('#c62828', 1, 1, 1, 4); p('#c62828', 12, 1, 1, 4); p('#e53935', 0, 5, 2, 4); p('#e53935', 12, 5, 2, 4); }
    }
    if (A.airpods && !A.fone && k !== 'b') { if (k === 's') p('#f8fafc', 9, 7, 1, 2); else { p('#f8fafc', 1, 7, 1, 2); p('#f8fafc', 12, 7, 1, 2); } }
  }
  window.NOVO_SHEET = sheetNovo;
  window.__NOVO = { HEAD, TORSO, LEGS, HAT };
})();
