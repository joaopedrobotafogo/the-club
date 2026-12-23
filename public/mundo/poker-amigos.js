/* =====================================================================
   THE CLUB — PÔQUER ENTRE AMIGOS (mesa de Texas Hold'em com os humanos do mesmo save, até 6)
   Aqui só tem tela e botões. Baralho, vez e fichas são do banco (mesa_poker_jogar):
   cada um recebe só as próprias cartas. Quando a mesa muda, o site avisa com {type:'theclub:poker', p:{v, aviso, de}}.
   ===================================================================== */
(() => {
  'use strict';
  const req = window.TheClubReq, lookDe = window.TheClubLook || (() => null);
  if (!req) return;
  const NIVEIS = [20, 100, 500], ENTRADAS = [20, 50, 100];
  // lugares na tela: 0 = você (embaixo); os outros dão a volta no sentido horário
  const L6 = [{ ax: 134, ay: 318, px: 158, py: 302, bx: 320, by: 246, sx: 200, sy: 284, dx: 384, dy: 300 },
    { ax: 58, ay: 210, px: 12, py: 232, cx: 88, cy: 188, bx: 150, by: 226, sx: 58, sy: 181, dx: 118, dy: 240 },
    { ax: 88, ay: 88, px: 42, py: 110, cx: 116, cy: 66, bx: 176, by: 146, sx: 88, sy: 58, dx: 146, dy: 128 },
    { ax: 320, ay: 62, px: 206, py: 48, cx: 346, cy: 42, bx: 320, by: 110, sx: 420, sy: 60, dx: 290, dy: 94 },
    { ax: 552, ay: 88, px: 506, py: 110, cx: 484, cy: 66, bx: 444, by: 146, sx: 552, sy: 58, dx: 494, dy: 128 },
    { ax: 582, ay: 196, px: 536, py: 214, cx: 512, cy: 176, bx: 470, by: 220, sx: 582, sy: 167, dx: 522, dy: 226 }];
  const VAGAS = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
  const carta = (c) => ({ r: c % 13 + 2, s: c / 13 | 0 });
  const curto = (n) => (n >= 10000 ? (n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : fmt(n));
  const reais = (n) => 'R$ ' + fmt(n);
  let mesa = null;   // tela aberta agora
  let pano = null;
  function fundo() {   // o mesmo pano da mesa da casa, sem o texto dos blinds dela
    if (pano) return pano;
    const c = pkBG(), t = mgText; let r; PKBG = null; mgText = function (g, s, ...a) { if (!String(s).includes('BLINDS')) t(g, s, ...a); };
    try { r = pkBG(); } finally { mgText = t; PKBG = c; }
    return pano = r;
  }
  // o dinheiro mudou: a cidade busca o saldo novo
  const saldoMudou = () => parent.postMessage({ type: 'theclub:atualizar' }, location.origin);

  function criar() {
    const P = { t: 0, edge: '#10050a', s: null, erro: '', ocupado: false, raise: 0, nivel: 20, entrada: 50, drag: false, cartas: {}, board: [], falas: {}, fly: [], fimT: 0, prazoT: 0, sairQ: false, vivo: true };
    let buscando = false, denovo = false, proxima = 0;
    const eu = () => P.s && P.s.eu && P.s.lugares.find((l) => l.l === P.s.eu);
    const minhaVez = () => P.s && P.s.fase === 'jogo' && P.s.vez === P.s.eu && !P.ocupado;
    const limites = () => { const s = P.s, l = eu(), mx = l.aposta + l.stack; return [Math.min(mx, s.cur + s.min_r), mx]; };
    const passo = () => P.s.bb / 2;
    const posicao = () => {   // cadeira do banco → lugar na tela
      const s = P.s, n = s.lugares.length, base = s.eu || (s.lugares[0] || {}).l, r = {};
      const ordem = s.lugares.map((l) => l.l).sort((a, b) => ((a - base + 6) % 6) - ((b - base + 6) % 6));
      ordem.forEach((l, i) => { r[l] = L6[VAGAS[n][i]]; }); return r;
    };

    async function pedir(acao, valor, nivel, turno) {
      const s = await req('poker', { acao, valor: Math.round(valor || 0), nivel: nivel || 20, turno: turno ?? null });
      if (P.vivo && (!P.s || s.v >= P.s.v)) receber(s);
      return s;
    }
    async function olhar() {
      if (buscando) { denovo = true; return; }
      buscando = true;
      try { do { denovo = false; await pedir(eu() ? 'ver' : 'olhar'); P.erro = ''; } while (denovo && P.vivo); }
      catch (e) { P.erro = e.message; }
      buscando = false; proxima = Date.now() + 15000;
    }
    async function fazer(acao, valor, nivel) {
      if (P.ocupado) return; P.ocupado = true;
      const antes = eu();
      try { await pedir(acao, valor, nivel, ['fold', 'call', 'raise'].includes(acao) ? P.s.turno : null); P.erro = ''; if (!antes !== !eu() || acao === 'recarregar') saldoMudou(); }
      catch (e) { P.erro = e.message; P.erroT = P.t; void olhar(); }
      P.ocupado = false;
    }

    function receber(s) {
      const a = P.s, pos0 = a && a.lugares.length ? posicao() : {}, novaMao = !a || a.mao !== s.mao;
      const era = a && a.eu && a.vez === a.eu && a.fase === 'jogo';
      P.s = s; P.prazoT = s.resta == null ? 0 : P.t + s.resta; P.prazoReal = s.resta == null ? 0 : Date.now() + s.resta * 1000;
      if (novaMao || s.fase === 'espera') { P.board = []; P.cartas = {}; P.falas = {}; if (a) P.fly = []; }
      let k = 0;
      if (s.fase !== 'espera') for (const l of s.lugares) if (l.na_mao) {
        const c = P.cartas[l.l] || (P.cartas[l.l] = [0, 1].map((i) => ({ t0: a && novaMao ? P.t + (k++) * .1 : P.t - 1 })));
        if (l.cartas) l.cartas.forEach((v, i) => { c[i].c = carta(v); });
      }
      if (k && s.fase === 'jogo') sfx('card');
      const rua = (i) => Math.max(0, i - 2), ja = P.board.length;
      if (s.fase !== 'espera') for (let i = ja; i < s.board.length; i++)   // todos all-in: flop, turn e river com calma
        P.board.push({ c: carta(s.board[i]), t0: P.pronto ? P.t + .25 + (rua(i) - rua(ja)) * 1.3 + (i < 3 ? i * .16 : 0) : P.t - 1, som: false });
      for (const l of s.lugares) {
        const v = a && !novaMao && a.lugares.find((o) => o.id === l.id), f = P.falas[l.l];
        if (l.fala && (!f || f.s !== l.fala || !v || v.total !== l.total)) { P.falas[l.l] = { s: l.fala, t: P.pronto ? P.t : -9 }; if (P.pronto && a && l.id !== (eu() || {}).id && !v?.correu) sfx(l.total > (v ? v.total : 0) ? 'chip' : l.correu ? 'card' : 'click'); }
        else if (!l.fala) delete P.falas[l.l];
      }
      if (a && !novaMao && (s.rua !== a.rua || (s.fase === 'fim' && a.fase !== 'fim'))) for (const l of a.lugares) if (l.aposta > 0 && pos0[l.l]) P.fly.push({ x: pos0[l.l].bx, y: pos0[l.l].by, tx: 320, ty: 224, amt: l.aposta, t0: P.t });
      if (s.fase === 'fim' && (!a || a.fase !== 'fim' || novaMao)) {
        const ult = P.board[P.board.length - 1], g = s.res.ganho; P.fimT = Math.max(P.t + .7, ult ? ult.t0 + .9 : 0); P.festa = false; P.melhor = null;
        P.pote = a && !novaMao ? Object.values(g).reduce((x, y) => x + y, 0) : 0;
        if (s.res.mostrou) { const dono = s.lugares.find((l) => g[l.l] && l.cartas); if (dono) { const m = dono.cartas.concat(s.board).map(carta); P.melhor = best5(m); P.nomeMao = handName(evalHand(m)); } } else P.nomeMao = 'Todos desistiram';
      }
      if (s.fase === 'jogo' && s.vez === s.eu && s.eu && !(era && a.turno === s.turno)) { P.raise = limites()[0]; if (P.pronto) sfx('ding'); }
      if (s.lugares.length && !s.eu) P.nivel = s.bb;
      P.pronto = true;
    }

    const alo = (e) => { if (e.origin === location.origin && e.data && e.data.type === 'theclub:poker' && (!P.s || e.data.p.v > P.s.v)) void olhar(); };
    addEventListener('message', alo);
    const rel = setInterval(() => {   // o relógio da mesa anda com quem está olhando; e um sinal de vida a cada 15 s
      const passou = P.prazoReal && Date.now() > P.prazoReal + (P.s.fase === 'jogo' ? 1300 : 150) + Math.random() * 500;
      if (passou) { P.prazoReal = Date.now() + 2500; void olhar(); } else if (Date.now() > proxima && !buscando) { proxima = Date.now() + 15000; void olhar(); }
    }, 400);
    void olhar();

    const joga = (t) => { if (!minhaVez()) return; const l = eu(), pagar = P.s.cur - l.aposta; sfx(t === 'fold' ? 'card' : t === 'raise' || pagar > 0 ? 'chip' : 'click');
      if (t === 'raise') { if (podeSubir()) void fazer('raise', P.raise); } else void fazer(t); };
    const podeSubir = () => { const l = eu(); return l && l.aposta + l.stack > P.s.cur && P.s.lugares.some((o) => o !== l && o.na_mao && !o.correu && o.stack > 0); };
    const ajusta = (v) => { const [mn, mx] = limites(); P.raise = Math.max(mn, Math.min(mx, v)); };
    const atalho = (f) => { const [, mx] = limites(), s = P.s, pote = s.lugares.reduce((x, l) => x + l.total, 0), pagar = s.cur - eu().aposta; ajusta(f < 0 ? mx : Math.round((s.cur + (pote + pagar) * f) / passo()) * passo()); };
    const SL = { x0: 426, x1: 620, y: 272 };
    const arrasta = (x) => { const [mn, mx] = limites(), u = clamp01((x - SL.x0) / (SL.x1 - SL.x0)); ajusta(u >= .995 ? mx : Math.round((mn + (mx - mn) * u) / passo()) * passo()); };
    // no all-in o prêmio já está nas fichas, mas só aparece depois que as cartas abrem
    const fichas = (l) => (P.s.fase === 'fim' && P.t < P.fimT ? l.stack - (P.s.res.ganho[l.l] || 0) : l.stack);
    const naMao = () => { const l = eu(); return l && P.s.fase === 'jogo' && l.na_mao && !l.correu; };
    const entrar = () => { const bb = P.s.lugares.length ? P.s.bb : P.nivel; void fazer(eu() ? 'recarregar' : 'sentar', bb * P.entrada, bb); };

    function escolhaEntrada(g, y, bb, saldo, teto = 100) {
      ENTRADAS.forEach((n, i) => mgButton(g, 197 + i * 84, y, 78, 24, reais(bb * n), () => { P.entrada = n; }, { col: 'dark', sel: P.entrada === n, size: 9.5, en: saldo >= bb * n && n <= teto }));
      if (saldo < bb * P.entrada && P.entrada > 20) P.entrada = 20;
    }
    function salao(g) {   // antes de sentar
      const s = P.s, gente = s.lugares.filter((l) => !l.saindo), vazia = !gente.length, bb = vazia ? P.nivel : s.bb;
      g.fillStyle = 'rgba(4,7,15,.45)'; g.fillRect(0, 0, 640, 360);
      mgPanel(g, 170, 56, 300, 290, 'Mesa entre amigos');
      if (vazia) {
        mgText(g, 'A mesa está vazia. Abra e chame a galera!', 320, 90, 9.5, '#dfe6f5', 'center', 700);
        mgText(g, 'VALOR DA MESA (BLINDS)', 320, 116, 8, TC.mut, 'center');
        NIVEIS.forEach((n, i) => mgButton(g, 197 + i * 84, 126, 78, 24, `${n / 2}/${n}`, () => { P.nivel = n; }, { col: 'dark', sel: P.nivel === n, size: 10, en: s.saldo >= n * 20 }));
      } else {
        mgText(g, `Blinds ${s.bb / 2}/${s.bb} · ${gente.length} de 6 lugares`, 320, 86, 9, TC.gold, 'center');
        gente.forEach((l, i) => { const x = 190 + (i % 2) * 134, y = 98 + (i / 2 | 0) * 20; mgText(g, '• ' + l.nome.slice(0, 11), x, y + 8, 9, '#fff', 'left'); mgText(g, curto(l.stack), x + 124, y + 8, 9, '#f3d27a', 'right'); });
      }
      mgText(g, 'SUAS FICHAS', 320, 172, 8, TC.mut, 'center'); escolhaEntrada(g, 182, bb, s.saldo);
      mgText(g, `Seu saldo: ${reais(s.saldo)}`, 320, 220, 9, TC.mut, 'center');
      const pobre = s.saldo < bb * 20, motivo = !s.noite ? 'O cassino é a sua noite: entre pela porta à noite' : gente.length > 5 ? 'A mesa está cheia' : pobre ? `Entrada mínima: ${reais(bb * 20)}` : '';
      mgButton(g, 220, 234, 200, 32, vazia ? 'Abrir a mesa' : 'Sentar', entrar, { col: 'green', key: 'Espaço', size: 12, en: !motivo && !P.ocupado });
      if (motivo) mgText(g, motivo, 320, 281, 8.5, '#ff9b8f', 'center');
      mgText(g, 'As fichas voltam pra sua conta quando você sair.', 320, 295, 8, TC.mut, 'center');
      mgButton(g, 220, 306, 200, 24, 'Jogar contra a casa', contraCasa, { col: 'dark', size: 9.5 });
    }
    const contraCasa = () => { endMinigame(); startMinigame('poker', true); };

    Object.assign(P, {
      wallet: () => { const l = eu(); return l ? '🪙 ' + fmt(fichas(l)) + ' fichas' : P.s ? reais(P.s.saldo) : ''; },
      exit() { P.vivo = false; clearInterval(rel); removeEventListener('message', alo); if (mesa === P) mesa = null;
        if (eu()) req('poker', { acao: 'sair', valor: 0, nivel: 20, turno: null }).then(() => { toast('Você saiu da mesa: as fichas voltaram pra sua conta'); saldoMudou(); }).catch((e) => toast(e.message)); },
      podeSair() { if (naMao() && !P.sairQ) { P.sairQ = true; return false; } return true; },
      onEsc() { if (P.sairQ) { P.sairQ = false; return true; } return false; },
      update() { for (const o of P.board) if (!o.som && P.t >= o.t0) { o.som = true; if (P.t - o.t0 < .5) sfx('card'); }
        const s = P.s; if (s && s.fase === 'fim' && !P.festa && P.t >= P.fimT) { P.festa = true; const pos = posicao(), g = s.res.ganho;
          for (const l in g) if (pos[l]) P.fly.push({ x: 320, y: 224, tx: pos[l].bx, ty: pos[l].by, amt: g[l], t0: P.t, win: 1 });
          const l = eu(); if (l && g[l.l]) { sfx(g[l.l] >= s.bb * 20 ? 'big' : 'win'); coinBurst(320, 224, 24); if (g[l.l] >= s.bb * 20) confetti(320, 200, 70); } else if (l && l.na_mao && !l.correu) sfx('lose'); }
        if (P.sairQ && !naMao()) P.sairQ = false; },
      key(e) { const c = e.code; if (!P.s) return;
        if (!eu()) { if (c === 'Space' || c === 'Enter') { const b = mgBtns.find((o) => o.cb === entrar && o.en); if (b) entrar(); } return; }
        if (c === 'KeyF') joga('fold'); else if (c === 'KeyC') joga('call'); else if (c === 'KeyR') joga('raise');
        else if (minhaVez() && (c === 'ArrowUp' || c === 'ArrowRight')) ajusta(P.raise + P.s.bb); else if (minhaVez() && (c === 'ArrowDown' || c === 'ArrowLeft')) ajusta(P.raise - P.s.bb); },
      wheel(d) { if (minhaVez()) ajusta(P.raise - d * P.s.bb); },
      down(x, y) { if (minhaVez() && podeSubir() && x >= SL.x0 - 6 && x <= SL.x1 + 6 && Math.abs(y - SL.y) < 9) { P.drag = true; arrasta(x); } },
      move(x) { if (P.drag && minhaVez()) arrasta(x); }, up() { P.drag = false; },
      draw(g) {
        g.drawImage(fundo(), 0, 0, 640, 360);
        const s = P.s;
        if (!s) { mgText(g, P.erro || 'Chegando na mesa…', 320, 180, 11, P.erro ? '#ff9b8f' : '#dfe6f5', 'center');
          if (P.erro) mgButton(g, 240, 200, 160, 26, 'Jogar contra a casa', contraCasa, { col: 'dark', size: 9.5 }); return; }
        mgText(g, `TEXAS HOLD'EM · BLINDS ${s.bb / 2}/${s.bb}`, 320, 276, 8, 'rgba(255,255,255,.2)', 'center');
        const fim = s.fase === 'fim', acabou = fim && P.t >= P.fimT, me = eu(), pos = posicao();
        const boa = (c) => acabou && P.melhor && P.melhor.some((x) => x.r === c.r && x.s === c.s);
        // cartas da mesa
        for (let i = 0; i < 5; i++) { const x = 213 + i * 44, y = 148, o = P.board[i];
          if (!o || P.t < o.t0) { rr(g, x, y, 38, 53, 4, 'rgba(0,0,0,.12)', 'rgba(255,255,255,.16)'); continue; }
          const p = clamp01((P.t - o.t0) / .3), sx = Math.abs(Math.cos(p * Math.PI)); g.save(); g.translate(x + 19, y + 26.5 - (1 - ease(p)) * 8); g.scale(Math.max(.04, sx), 1); drawCard(g, o.c, -19, -26.5, 38, 53, p > .5, boa(o.c)); g.restore(); }
        const pote = fim ? (acabou ? 0 : P.pote) : s.lugares.reduce((a, l) => a + l.total - l.aposta, 0);
        if (pote > 0) { chipStack(g, 300, 226, pote, 6); mgText(g, 'Pote  ' + fmt(pote), 322, 226, 12, '#fff', 'left', 900, true); }
        for (const f of P.fly) { const p = ease(clamp01((P.t - f.t0) / (f.win ? .6 : .35))); if (p < 1) chipStack(g, lerp(f.x, f.tx, p), lerp(f.y, f.ty, p), f.amt, 5.5); }
        // jogadores
        for (const l of s.lugares) {
          const A = pos[l.l], souEu = l.l === s.eu, vez = s.vez === l.l && s.fase === 'jogo', ganho = acabou ? s.res.ganho[l.l] : 0;
          const fora = l.saindo || (s.fase !== 'espera' && (!l.na_mao || l.correu)); g.globalAlpha = fora ? .45 : 1;
          if (vez) {   // o anel esvazia com o tempo
            const u = clamp01((P.prazoT - P.t) / 25); g.lineWidth = 3; g.strokeStyle = u < .25 ? '#ff6b5e' : '#f7cf5c'; g.beginPath(); g.arc(A.ax, A.ay, 23, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2); g.stroke(); }
          g.save(); g.beginPath(); g.arc(A.ax, A.ay, 19, 0, 7); g.fillStyle = lg(g, A.ay - 19, A.ay + 19, '#34497a', '#141c30'); g.fill(); g.clip();
          drawHead(g, (souEu ? playerLook() : lookDe(l.id)) || semCara(l.id), A.ax, A.ay + 5, 2.3); g.restore();
          g.strokeStyle = ganho ? '#7dff9a' : '#c9a24a'; g.lineWidth = 2; g.beginPath(); g.arc(A.ax, A.ay, 19, 0, 7); g.stroke();
          rr(g, A.px, A.py, 92, 30, 8, 'rgba(8,12,24,.88)', vez ? '#f7cf5c' : ganho ? '#7dff9a' : '#3a4a70', 1.5);
          const st = fichas(l);
          mgText(g, souEu ? 'Você' : l.nome.slice(0, 13), A.px + 46, A.py + 10, 10.5, '#fff', 'center'); mgText(g, l.saindo ? 'Saindo…' : st > 0 ? '🪙 ' + curto(st) : l.na_mao && !fim ? 'ALL-IN' : 'Sem fichas', A.px + 46, A.py + 22, 10.5, '#f3d27a', 'center');
          if (l.l === s.dealer && s.fase !== 'espera') { g.fillStyle = '#fff'; g.beginPath(); g.arc(A.dx, A.dy, 7, 0, 7); g.fill(); g.strokeStyle = '#888'; g.lineWidth = 1; g.stroke(); mgText(g, 'D', A.dx, A.dy + .5, 9, '#111', 'center', 900); }
          const cs = P.cartas[l.l];
          if (cs && l.na_mao && s.fase !== 'espera' && !(l.correu && !souEu)) cs.forEach((o, k) => { if (P.t < o.t0) return; const p = ease(clamp01((P.t - o.t0) / .3)), hl = o.c && boa(o.c), W = souEu ? 46 : 28, H = souEu ? 64 : 39;
            const tx = souEu ? 266 + k * 50 : A.cx + k * 15, ty = souEu ? 262 - (hl ? 5 : 0) : A.cy + k * 2; g.save(); g.translate(lerp(320, tx, p), lerp(175, ty, p)); g.rotate((k - .5) * .1); drawCard(g, o.c || { r: 2, s: 0 }, 0, 0, W, H, !!o.c, hl); g.restore(); });
          g.globalAlpha = 1;
          if (l.aposta > 0) { chipStack(g, A.bx - 10, A.by, l.aposta, 5.5); mgText(g, fmt(l.aposta), A.bx + 2, A.by, 10, '#fff', 'left', 900, true); }
          const f = P.falas[l.l], idade = f ? P.t - f.t : 9; let fala = idade < 2.4 ? f.s : ''; if (vez && !souEu && !fala) fala = '•'.repeat(1 + ((P.t * 3) | 0) % 3);
          if (fala) { g.globalAlpha = idade < 2.4 ? Math.min(1, (2.4 - idade) * 3) : 1; const w = mgTW(g, fala, 10) + 14, al = fala.includes('ALL'); rr(g, A.sx - w / 2, A.sy - 9, w, 18, 9, al ? '#e2574c' : '#f4f1e8'); mgText(g, fala, A.sx, A.sy + .5, 10, al ? '#fff' : '#1b2440', 'center'); g.globalAlpha = 1; }
          if (ganho) mgText(g, '+' + fmt(ganho), A.px + 46, A.py + 38, 12, '#7dff9a', 'center', 900, true);
        }
        if (!me) { salao(g); aviso(g); return; }
        const minhas = P.cartas[s.eu], cont = Math.max(0, Math.ceil(P.prazoT - P.t));
        if (me.na_mao && !me.correu && s.fase !== 'espera' && minhas && minhas[0].c) { const nm = handName(evalHand(minhas.map((o) => o.c).concat(P.board.filter((o) => P.t >= o.t0 + .15).map((o) => o.c)))), w = mgTW(g, nm, 10) + 18; rr(g, 320 - w / 2, 333, w, 18, 9, 'rgba(8,12,24,.85)', '#c9a24a'); mgText(g, nm, 320, 342.5, 10, '#f3d27a', 'center'); }
        if (s.fase === 'espera') {
          const n = s.lugares.filter((l) => l.stack > 0).length; rr(g, 190, 206, 260, 40, 6, 'rgba(8,12,24,.88)', '#c9a24a', 1.5);
          mgText(g, n > 1 ? `A mão começa em ${cont}…` : 'Esperando os amigos', 320, 219, 11, '#fff', 'center'); mgText(g, n > 1 ? 'Boa sorte!' : 'Quem está na cidade já recebeu o aviso', 320, 235, 8.5, '#f3d27a', 'center');
        } else if (!me.na_mao && !fim) mgText(g, 'Você entra na próxima mão', 320, 300, 10, '#f3d27a', 'center', 800, true);
        // sua vez
        if (s.fase === 'jogo' && s.vez === s.eu) { const pagar = s.cur - me.aposta, [mn, mx] = limites(), sobe = podeSubir(); P.raise = Math.max(mn, Math.min(mx, P.raise)); mgPanel(g, 412, 244, 222, 110);
          if (sobe) { mgText(g, (P.raise >= mx ? 'ALL-IN ' : s.cur > 0 ? 'Aumentar p/ ' : 'Apostar ') + fmt(P.raise), 523, 256, 11, '#f3d27a', 'center', 900);
            const u = mx > mn ? (P.raise - mn) / (mx - mn) : 1; rr(g, SL.x0, SL.y - 3, SL.x1 - SL.x0, 6, 3, '#0b1120', '#3a4a70'); rr(g, SL.x0, SL.y - 3, (SL.x1 - SL.x0) * u, 6, 3, '#c9962c'); g.fillStyle = '#fff'; g.beginPath(); g.arc(SL.x0 + (SL.x1 - SL.x0) * u, SL.y, 7, 0, 7); g.fill(); g.strokeStyle = '#c9962c'; g.lineWidth = 2; g.stroke();
            mgButton(g, 420, 284, 66, 18, '½ Pote', () => atalho(.5), { col: 'dark', size: 10 }); mgButton(g, 490, 284, 66, 18, 'Pote', () => atalho(1), { col: 'dark', size: 10 }); mgButton(g, 560, 284, 66, 18, 'All-in', () => atalho(-1), { col: 'dark', size: 10 });
          } else mgText(g, 'Só dá pra pagar ou desistir', 523, 270, 10.5, '#8b97b3', 'center');
          const en = !P.ocupado;
          mgButton(g, 418, 312, 66, 32, 'Desistir', () => joga('fold'), { col: 'red', key: 'F', size: 11, en });
          mgButton(g, 488, 312, 70, 32, pagar > 0 ? (pagar >= me.stack ? 'All-in' : 'Pagar ' + curto(pagar)) : 'Mesa', () => joga('call'), { col: 'blue', key: 'C', size: 11, en });
          mgButton(g, 562, 312, 66, 32, s.cur > 0 ? 'Aumentar' : 'Apostar', () => joga('raise'), { col: 'gold', key: 'R', size: 11, en: en && sobe });
        }
        if (acabou) { const donos = s.lugares.filter((l) => s.res.ganho[l.l]), a = ease(clamp01((P.t - P.fimT) / .35)), meu = donos.includes(me), pl = donos.map((l) => (l === me ? 'Você' : l.nome)).join(' e ');
          const t = !donos.length ? 'Mão encerrada' : donos.length > 1 ? `${pl} levam o pote` : `${pl} ${meu ? 'ganhou' : 'ganha'} ${fmt(s.res.ganho[donos[0].l])}`;
          g.save(); g.translate(320, 124); g.scale(.8 + .2 * a, .8 + .2 * a); g.globalAlpha = a; const w = Math.max(mgTW(g, t, 13), mgTW(g, P.nomeMao, 10)) + 34; rr(g, -w / 2, -19, w, 38, 12, meu ? lg(g, -20, 20, '#f7cf5c', '#c9962c') : 'rgba(8,12,24,.92)', meu ? '#fff3c4' : '#c9a24a', 1.5);
          mgText(g, t, 0, -6, 13, meu ? '#2a1c04' : '#fff', 'center', 900); mgText(g, P.nomeMao, 0, 10, 10, meu ? '#4a3008' : '#f3d27a', 'center'); g.restore(); }
        if (fim && acabou && me.stack > 0) mgText(g, `Próxima mão em ${cont}`, 523, 330, 10, '#f3d27a', 'center', 800, true);
        if (me.stack === 0 && (acabou || s.fase === 'espera' || !me.na_mao)) { mgPanel(g, 170, 206, 300, 124, 'Suas fichas acabaram'); escolhaEntrada(g, 236, s.bb, s.saldo);
          mgButton(g, 197, 276, 120, 28, 'Pegar mais', entrar, { col: 'green', size: 11, en: s.saldo >= s.bb * 20 && !P.ocupado }); mgButton(g, 323, 276, 120, 28, 'Sair da mesa', endMinigame, { col: 'red', size: 11 });
          mgText(g, 'Saldo: ' + reais(s.saldo), 320, 318, 8.5, TC.mut, 'center'); }
        if (P.sairQ) { g.fillStyle = 'rgba(4,7,15,.6)'; g.fillRect(0, 0, 640, 360); mgBtns = []; mgPanel(g, 180, 130, 280, 104, 'Sair no meio da mão?'); mgText(g, me.stack > 0 ? 'Você desiste desta mão e perde o que já apostou.' : 'Você está all-in: se ganhar, o prêmio cai na sua conta.', 320, 166, 8, '#dfe6f5', 'center');
          mgButton(g, 196, 184, 120, 30, 'Ficar', () => { P.sairQ = false; }, { col: 'green', size: 11 }); mgButton(g, 324, 184, 120, 30, 'Sair', endMinigame, { col: 'red', size: 11 }); }
        aviso(g);
      },
    });
    function aviso(g) { if (!P.erro || P.t - (P.erroT || 0) > 4) return; const w = mgTW(g, P.erro, 9.5) + 24; rr(g, 320 - w / 2, 42, w, 20, 4, '#5e1913', '#ff9b8f', 1); mgText(g, P.erro, 320, 52.5, 9.5, '#fff', 'center'); }
    mesa = P; return P;
  }
  const caras = {};
  const semCara = (id) => caras[id] || (caras[id] = randLook(mulberry([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7)), 'fancy'));

  MINIGAMES.mesa = { nome: 'Pôquer entre amigos', icon: '🃏', create: criar, help: ['Mesa com os humanos do seu save, até 6 lugares, valendo o dinheiro do jogo. Quem abre escolhe o valor dos blinds.',
    'Cada um recebe 2 cartas e saem 5 na mesa: flop (3), turn (1) e river (1). Vence a melhor mão de 5 cartas.', 'Na sua vez: Desistir (F), Mesa/Pagar (C) ou Aumentar (R). Você tem 25 segundos; se o tempo acabar, passa ou desiste.',
    'Quem fica fora por duas vezes levanta da mesa. Ao sair, suas fichas voltam pra conta.'] };
  // a mesa de pôquer do cassino abre a dos amigos; de lá dá pra jogar contra a casa
  const abrir = startMinigame;
  startMinigame = function (id, casa) { return abrir(id === 'poker' && !casa ? 'mesa' : id); };
  const fechar = endMinigame;
  endMinigame = function () { if (MG && MG.id === 'mesa' && MG.podeSair && !MG.podeSair()) return; fechar(); };

  // convite: alguém abriu ou sentou na mesa
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'theclub:poker') return;
    const p = e.data.p || {}; if (p.aviso && !mesa && p.de !== window.TheClubEu) toast('🃏 ' + String(p.aviso).slice(0, 80));
  });
  // caiu ou recarregou a página sentado: a mesa devolve as fichas sozinha; aqui só avisamos e conferimos
  async function conferir(outra) {
    if (mesa) return;
    try { const s = await req('poker', { acao: 'olhar', valor: 0, nivel: 20, turno: null });
      if (s.eu && !mesa) { if (!outra) toast('🃏 Você ainda está na mesa de pôquer: volte ao cassino ou as fichas voltam pra sua conta'); setTimeout(() => conferir(true), 95000); }
      else if (outra) saldoMudou();
    } catch (_) { /* sem a mesa no banco a cidade segue normal */ }
  }
  setTimeout(conferir, 6000);
})();
