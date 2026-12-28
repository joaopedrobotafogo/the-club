// ===== THE CLUB: a partida do site dentro do iframe (mesmas mensagens do FUT7 antigo) =====
// ?online=1 partida jogada e racha · &quadra=1 quadra da praça · ?treino=... treinos do CT. Sem nada disso, o jogo solto não muda.
// Anfitrião roda a partida e manda o retrato; convidado só desenha e manda os próprios comandos.
(() => {
  const Q = new URLSearchParams(location.search), TREINO = Q.get('treino'), QUADRA = Q.get('quadra') === '1', AREIA = QUADRA && Q.get('areia') === '1';   // futebol de areia no The Park
  if (!TREINO && Q.get('online') !== '1') return;
  document.body.classList.add('club'); $('#menu').classList.add('hidden');
  const unlock = () => audio(); for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, unlock, { capture: true });
  const r2 = v => Math.round(v * 100) / 100, hex = (c, d) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c || '') ? (c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c) : d;
  const lum = c => { const n = parseInt(c.slice(1), 16); return (n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11; };
  const clean = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 .-]/g, '').trim().slice(0, 12) || 'JOGADOR';
  const PAT = { liso: 'liso', listras_v: 'v', listras_h: 'h', tricolor_v: 'tv', tricolor_h: 'th', faixa_diagonal: 'diag', faixa_peito: 'peito', metade: 'metade', xadrez: 'xad', gola_faixa: 'gola' };
  const HAIRS = { careca: 1, raspado: 1, curto: 4, degrade: 2, moicano: 2, reto: 0, topete: 0, espetado: 0, risca: 4, lado: 5, franja: 5, ondulado: 5, longo: 3, mullet: 3, rabo: 3, coque: 0, dreads: 3, trancas: 3, afro: 6, black_alto: 6, cacheado: 6 };

  // ---------- treino do CT: 5 jogadas e o resultado volta para o site ----------
  if (TREINO) {
    const n = k => clamp((+Q.get(k) || 50) / 100, .1, 1), a1 = n('n1'), a2 = n('n2'), res = [], cor = hex('#' + Q.get('cor'), '#2450e0'), nome = clean(Q.get('nome'));
    const id = TREINO === 'penaltis' ? 'tpen' : TREINO, NJ = id === 'cobrancas' ? 10 : 5; if (!['penaltis', 'cobrancas'].includes(TREINO) && !MINI[TREINO]) return;
    MINI.tpen = { ...MINI.falta, n: 'PENALTIS', rounds: 5, round(i) { cast(1, 1); M.taker = T[0][1]; mgSet(HX - 11, 0); kvOpen({ pen: 1 }); return 'COBRANCA ' + (i + 1) + ' DE 5'; }, on(e, o) { kickRes(e, o, () => 80); } };
    // treino de finalização da cidade: pênalti e falta alternando, cada falta de um lugar sorteado
    MINI.cobrancas = { ...MINI.falta, n: 'COBRANCAS', rounds: 10, round(i) { const pen = MG.pn = i % 2 === 0, D = rnd(18, 18.5 + i), z = rnd(-.55, .55) * D, w = D < 22 ? 3 : 4; cast(1, pen ? 1 : w); M.taker = T[0][1]; mgSet(pen ? HX - 11 : HX - Math.sqrt(D * D - z * z), pen ? 0 : z); kvOpen(pen ? { pen: 1 } : { wall: w }); return pen ? 'PENALTI' : 'FALTA DE ' + D.toFixed(0) + ' METROS'; }, on(e, o) { kickRes(e, o, () => MG.pn ? 100 : 150); } };
    const D = MINI[id]; if (D.rounds) D.rounds = NJ; if (id === 'goleiro') { const f = D.round; D.round = i => f.call(D, i).replace('DE 7', 'DE 5'); }
    const add = (ok, pts) => { if (res.length < NJ) res.push({ success: !!ok, score: Math.round(ok ? clamp(55 + pts * .4, 65, 100) : 15) }); };
    const end0 = mgEnd; mgEnd = (ok, txt, pts = 0, sub) => { if (mgPlay()) add(ok, pts); end0(ok, txt, pts, sub); };
    if (id === 'passes') {       // 5 passes na roda: no marcado vale mais
      D.lives = 0; D.time = 60; const over = () => { if (res.length < 5) return false; mgOver('FIM DO TREINO', res.filter(r => r.success).length + ' de 5 passes certos'); return true; };
      D.lose = t => { MG.combo = 0; add(0, 0); if (over()) return; say(t, res.length + ' de 5', 1); ev('wipe', {}); D.round(); };
      D.on = (e, o) => { if (e === 'control' && o.p.team === 0 && !o.p.gk && o.p !== MG.from) { const hit = o.p === MG.tgt; MG.n++; MG.combo = hit ? MG.combo + 1 : 0; add(1, hit ? 110 : 40); mgPts(hit ? 100 : 40, hit ? 'PERFEITO!' : 'BOM PASSE'); if (!over()) D.next(); return; } if ((e === 'steal' || e === 'control') && o.p.team === 1 || e === 'block') D.lose('PEGARAM A BOLA'); else if (e === 'out') D.lose('BOLA FORA'); };
    }
    // o elenco de verdade vem da página do site (src/lib/game/treinoTime.ts), direto ou por dentro da cidade; sem ele, bonecos sorteados
    let TT = null; try { for (let w = window, k = 0; k < 4 && !TT && w !== w.parent; k++) { w = w.parent; TT = w.theclubTreino || null; } } catch { }
    const PREF = id === 'defesa' || id === 'goleiro' ? ['ATA', 'PON', 'MEI'] : ['ZAG', 'LAT', 'VOL'];
    function veste(p, o) { p.name = clean(o.name); if (o.num) p.num = clamp(o.num | 0, 1, 99); const l = o.look || {}; p.lk0 = l; p.look = { skin: hex(l.skin, '#c68642'), hair: hex(l.hair, '#17131a'), style: HAIRS[l.style] ?? 4, beard: l.beard, boot: hex(l.boot, '#f4f4f4') }; }
    function elenco(me) {       // do outro lado ficam primeiro os da posição certa; os goleiros do elenco vão para o gol
      veste(me, TT.eu); const gks = TT.time.filter(o => o.pos === 'GOL'), li = TT.time.filter(o => o.pos !== 'GOL'), nr = { passes: 3, dribles: 6, defesa: 2 }[id] || 5;
      const riv = li.slice().sort((a, b) => PREF.includes(b.pos) - PREF.includes(a.pos)).slice(0, id === 'passes' ? Math.min(nr, Math.max(0, li.length - 5)) : nr), meus = li.filter(o => !riv.includes(o));
      const rk = id === 'defesa' ? 'fin' : 'def', A = T[1].filter(p => !p.gk).sort((a, b) => b[rk] - a[rk]), B = T[0].filter(p => !p.gk && p !== me).sort((a, b) => b.fin - a.fin);
      [...riv, ...meus].slice(0, A.length).forEach((o, i) => veste(A[i], o)); [...meus, ...riv].slice(0, B.length).forEach((o, i) => veste(B[i], o));
      const G = [T[1][0], T[0][0]].filter(p => p !== me); G.forEach((p, i) => { const o = gks[i] || gks[0]; if (o) veste(p, o); });
    }
    const set0 = setup; setup = () => {
      set0(); if (!MG && !starting) return; const L = T[0].filter(p => !p.gk).sort((a, b) => b.fin - a.fin), me = id === 'goleiro' ? T[0][0] : L[0]; me.name = nome; for (const p of L.slice(1)) p.fin = Math.min(p.fin, .34);
      me.fin = .4 + a1 * .3 + a2 * .25; me.ctl = .45 + (a1 + a2) * .25; me.def = .45 + (a1 + a2) * .25; me.spd = .95 + a1 * .08; if (TT && TT.eu) elenco(me);
    };
    let starting = true, sent = 0; KITS.push({ n: 'Meu time', s: 'EU', a: cor, b: lum(cor) > 150 ? '#1c1c24' : '#f2f2f2', num: lum(cor) > 150 ? '#1c1c24' : '#ffffff', sh: shade0(cor, .5), so: cor, pat: 'ombro' }); CFG.kit = [KITS.length - 1, lum(cor) > 150 ? 1 : 2]; if (TT && TT.kit) { KITS.push(kit(TT.kit, 'Meu time', 'EU'), kit(TT.rival || TT.kit, 'Reservas', 'RES')); CFG.kit = [KITS.length - 2, KITS.length - 1]; } if (TT && TT.gk) for (const t of [0, 1]) { const g = kit(TT.gk, '', ''); GK[t] = { ...g, sh: hex(TT.gk.shorts, shade0(g.a, .45)) }; } CFG.level = 0; CFG.assist = 1;
    miniResult = () => {
      if (sent) return; sent = 1; paused = true; while (res.length < NJ) res.push(id === 'dribles' ? { success: res.length < Math.floor(MG.at * 5 / 6 + .01), score: res.length < Math.floor(MG.at * 5 / 6 + .01) ? clamp(55 + MG.pts / 20, 65, 100) | 0 : 15 } : { success: false, score: 0 });
      const ok = res.filter(r => r.success).length, y = VH >> 1; C.globalAlpha = .9; R(0, y - 26, VW, 52, '#0b1120'); C.globalAlpha = 1; R(0, y - 26, VW, 2, '#ffd23f'); R(0, y + 24, VW, 2, '#ffd23f'); str(ok + ' DE ' + NJ, VW / 2, y - 15, '#fff', 4, 'c'); str('TREINO CONCLUIDO', VW / 2, y + 12, '#ffd23f', 1, 'c');
      try { parent.postMessage({ type: 'treino:fim', results: res, gols: ok, pontos: MG.pts }, location.origin); } catch { }
    };
    miniStart(id); return;
  }

  // ---------- partida ----------
  const ON = { cfg: null, role: null, rv: 0, me: null, hum: {}, toast: null, pst: {}, hc: null, subs: [0, 0], subT: [8, 8], evs: [], en: 0, snaps: [], seen: 0, cmds: [], cn: Date.now(), acc: {}, sound: true };
  ONL = ON; ON.quadra = QUADRA; const post = m => { try { parent.postMessage({ fut7: 1, ...m }, location.origin); } catch { } };
  const host = () => ON.role === 'host', byPid = id => id && P.find(p => p.pid === id), clubOf = t => ON.cfg.teams[t].club;
  const gm = () => { const h = ON.cfg.minutes / 2, s = ON.cfg.halfSec; return (M.half - 1) * h + clamp(M.clock - (M.half - 1) * s, 0, s) / s * h; }, minuto = () => Math.min(Math.floor(gm()), ON.cfg.minutes - 1);
  const toast = s => { ON.toast = { s: clean2(s), t: M.clockT || 0, n: ++ON.en }; }, clean2 = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  ON.min = () => Math.floor(gm()); ON.many = () => !!HU && (!host() || Object.keys(ON.hum).length > 0);

  const POS = {
    '2-3-1': { ZAGE: [-.62, -.34], ZAGD: [-.62, .34], ALAE: [-.08, -.68], VOL: [-.2, 0], ALAD: [-.08, .68], ATA: [.42, 0] },
    '3-2-1': { ZAGE: [-.6, -.5], VOL: [-.68, 0], ZAGD: [-.6, .5], ALAE: [-.1, -.4], ALAD: [-.1, .4], ATA: [.42, 0] },
    '2-2-2': { ZAGE: [-.62, -.34], ZAGD: [-.62, .34], ALAE: [-.15, -.5], ALAD: [-.15, .5], VOL: [.36, -.3], ATA: [.42, .3] },
    '3-1-2': { ZAGE: [-.6, -.5], ALAE: [-.68, 0], ZAGD: [-.6, .5], VOL: [-.15, 0], ALAD: [.38, -.34], ATA: [.42, .34] },
    quadra: { ATA: [.25, 0], ZAGE: [-.5, -.25], ALAD: [-.1, .5] },
  };
  const posOf = (t, role) => role === 'GOL' ? [-.94, 0] : (POS[QUADRA ? 'quadra' : ON.form[t]] || POS['2-3-1'])[role] || [-.2, 0];
  function kit(k, nm, ab) { const a = hex(k.primary, '#2f9d4a'), b = hex(k.secondary, '#ffffff'); let num = hex(k.number, b); if (Math.abs(lum(num) - lum(a)) < 45) num = lum(a) > 130 ? '#15151c' : '#ffffff'; return { n: nm, s: ab, a, b, c: hex(k.accent, b), num, sh: hex(k.shorts, b), so: hex(k.socks, a), ml: k.sleeves === 'longa', mc: hex(k.sleeveColor, a), pu: hex(k.trim, b), pat: PAT[k.pattern] || 'liso' }; }
  function wear(p, o) {       // dados de quem veste a camisa (titular ou reserva que entrou)
    const s = o.stats, L = o.look || {}, q = k => clamp(+s[k] || 4, 1, 10); p.pid = o.pid || null; p.name = clean(o.name); p.num = clamp(o.num | 0, 1, 99);
    p.st = s; p.lk0 = o.look; p.spd = (.88 + q('vel') * .018) * (AREIA ? .86 : 1); p.ctl = .36 + q('passe') * .055; p.def = .36 + q('defesa') * .055; p.fin = .38 + q('chute') * .055; p.fis = .36 + q('forca') * .055; p.dom = .36 + q('controle') * .055;
    p.look = { skin: hex(L.skin, '#c68642'), hair: hex(L.hair, '#17131a'), style: HAIRS[L.style] ?? 4, beard: L.beard, boot: hex(L.boot, '#f4f4f4') }; ON.rv++;
  }
  const newPst = () => ({ ps: 0, ok: 0, sh: 0, g: 0, as: 0, tk: 0, sv: 0, heat: new Float32Array(160) });
  function mkP(t, o, id) {
    const p = { id, team: t, crole: o.role, role: o.role, gk: o.role === 'GOL', x: 0, z: 0, vx: 0, vz: 0, wx: 0, wz: 0, yaw: 0, stam: 1, y: 0, vy: 0, ph: Math.random(), anim: null, at: 0, stun: 0, cd: 0, tcd: 0, kcd: 0, boost: 0, immune: 0, skid: 0, think: 0, run: null, runCd: rnd(0, 4), skill: null, slide: null, dive: null, down: 0, lunge: 0, hold: 0, card: 0, sinceT: 0, touchT: 0, pst: newPst(), en: o.energy ?? 1 };
    p.e0 = p.en; p.stam = .35 + .65 * p.en; [p.bx, p.bz] = posOf(t, o.role); wear(p, o); return p;
  }
  setup = () => {       // troca a montagem do jogo solto
    const c = ON.cfg; CFG.size = 7; HX = 39.5; HZ = 29; GW = 6.8; GH = 2.45; BOX = 10; BOXW = 13; if (QUADRA) { HX = 21; HZ = 12.5; GW = 3.6; GH = 2.1; BOX = 6; BOXW = 6; }
    ON.form = c.teams.map(t => t.form); P = []; T = [[], []]; HU = []; HU.soft = QUADRA; ON.res = c.teams.map(t => t.bench.map(b => ({ ...b })));
    M = { state: 'kickoff', t: 0, clock: 0, half: 1, score: [0, 0], ctrl: null, recv: null, kickTeam: 0, set: null, off: [], stats: [0, 1].map(() => ({ sh: 0, on: 0, ps: 0, ok: 0, pos: 0, dr: 0, st: 0 })), buf: null, charge: -1, slow: 0, scorer: null, sty: c.teams.map(t => t.style || 'eq') };
    for (const t of [0, 1]) for (const o of [...c.teams[t].players].sort((a, b) => (b.role === 'GOL') - (a.role === 'GOL'))) { const p = mkP(t, o, P.length); P.push(p); T[t].push(p); }
    ON.all = P.slice(); ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, top: 0, owner: null, last: null, kind: '', spin: 0, path: [], land: null, hot: 0 };
    ON.hc = [0, 1].map(() => ({ spd: 1, acc: 1, def: 0 })); levels(); kickoff(0);
  };
  const SOFT = { spd: .93, react: .3, err: 1.35, steal: .85, skill: .35, gk: .94, gap: 2.8, wait: 1.6, rest: 1.1 };
  function levels() {       // gente só de um lado: o rival joga um pouco mais leve. Dos dois lados: iguais
    const g = t => P.some(p => p.hu && p.team === t), one = g(0) !== g(1);
    for (const t of [0, 1]) { const b = one && !g(t) ? SOFT : LEVELS[1], h = ON.hc[t]; TLV[t] = { ...b, spd: b.spd * h.spd, err: b.err * h.acc, steal: b.steal * (1 + h.def), gk: b.gk }; }
    for (const p of P) p.lv = p.gk ? { ...TLV[p.team], gk: TLV[p.team].gk * (.88 + clamp(+p.st.defesa || 4, 1, 10) * .022) } : null;
  }
  dress = () => {
    for (const p of ON.all) { const k = p.gk ? GK[p.team] : KITS[CFG.kit[p.team]]; Object.assign(p.look, { kit: k, num: p.num, gk: p.gk }); p.lk = [p.gk ? 'g' : 'k', p.team, p.num, p.look.skin, p.look.hair, p.look.style, p.look.beard, p.look.boot].join('.'); } SPR.clear(); KSPR.clear(); ON.dv = ON.rv;
  };
  const bs0 = buildStadium; buildStadium = () => {
    bs0(); const tod = ON.cfg.tod, c = tod === 'noite' ? ['#0a1440', .26] : tod === 'tarde' ? ['#ff7a2c', .13] : null; if (!c || !window.LEVE && !LUZ.off && !LUZ.estado().ruim) return;      // com a luz nova ligada, é ela que faz o horário
    for (const q of [bg, ...crowd, ...crowdP || [], ...(lados || []).flat(), ...(ladoP || [])]) { const g = q.getContext('2d'); g.globalAlpha = c[1]; g.fillStyle = c[0]; g.fillRect(0, 0, q.width, q.height); g.globalAlpha = 1; }
  };

  // ---------- quem é gente ----------
  function setHumans(pids) {
    if (!host()) return; ON.pids = pids; const keep = {}; for (const id of pids) if (id !== ON.cfg.myPid) keep[id] = ON.hum[id] || { last: 0 }; ON.hum = keep; const old = HU, L = []; L.soft = QUADRA;
    for (const p of P) { const own = p.pid && p.pid === ON.cfg.myPid, is = p.pid && (own || keep[p.pid]); if (!is) { p.hu = null; continue; } const h = old.find(x => x.p === p && x.pid === p.pid) || Object.assign(newHuman(p), { pid: p.pid }); p.hu = h; L.push(h); }
    HU = L; ON.me = HU.find(h => h.pid === ON.cfg.myPid) || null; M.ctrl = ON.me ? ON.me.p : null; CFG.watch = 0; levels();
  }
  ON.cmd = (t, k, o = {}) => {       // comando do meu teclado/celular/controle
    if (!M || M.over) return; if (host()) { if (ON.me && P.includes(ON.me.p)) asHuman(ON.me, () => t === 'p' ? press(k, o) : release(k, o)); return; }
    ON.cmds.push([++ON.cn, t, k, o.x || o.z || o.curl || o.pad || o.now || o.np ? o : 0, performance.now()]); ON.sendT = 0;
  };
  ON.input = () => { const h = ON.me; if (IN.held.J !== ON.rawJ) { ON.rawJ = IN.held.J; if (h) h.held.J = IN.held.J; } ON.heldJ = IN.held.J; if (h) { h.x = IN.x; h.z = IN.z; h.sprint = IN.sprint; } };
  ON.blur = () => { IN.held = {}; tch.run = 0; if (ON.me) ON.me.held = {}; if (!host()) for (const k of ['J', 'K', 'L', 'I']) ON.cmd('r', k); };
  function remote(pid, I) {
    const r = ON.hum[pid], h = HU.find(x => x.pid === pid); if (!r || !h || !I || !P.includes(h.p)) return; const m = Math.max(1, hyp(+I.x || 0, +I.z || 0)); h.x = (+I.x || 0) / m; h.z = (+I.z || 0) / m; h.sprint = !!I.s; if (I.j != null) h.held.J = I.j;
    for (const c of Array.isArray(I.c) ? I.c : []) { if (!(c[0] > r.last)) continue; r.last = c[0]; if (['J', 'K', 'L', 'I', 'SP', 'LAM', 'PED', 'PEN', 'SL'].includes(c[2])) asHuman(h, () => c[1] === 'p' ? press(c[2], c[3] || {}) : release(c[2], c[3] || {})); }
  }

  // ---------- estatística e eventos para o site ----------
  const NET = new Set(['skid', 'kick', 'semEnf', 'fen', 'skill', 'beat', 'steal', 'slide', 'bump', 'bounce', 'control', 'save', 'dive', 'block', 'head', 'jump', 'volley', 'post', 'net', 'whistle', 'foul', 'wipe', 'goal', 'call', 'extra']);
  function onEv(e, o) {
    if (!host()) return; const p = o.p, now = M.clockT || 0;
    if (e === 'kick' && p && p.pst) { if (o.kind === 'shot') p.pst.sh++; else if (['pass', 'thru', 'lob', 'throw'].includes(o.kind)) { p.pst.ps++; ON.lp = { p, t: now, done: 0 }; } }
    else if (e === 'control' && p) { const l = ON.lp; if (l && l.p.team === p.team) { if (p !== l.p && !l.done) { l.done = 1; l.p.pst.ok++; } } else ON.lp = null; }
    else if (e === 'steal' && p) { p.pst.tk++; ON.lp = null; } else if (e === 'save' && p) p.pst.sv++;
    else if (e === 'goal') {
      const t = o.team, own = !!o.own, sc = own ? ball.last : p, l = ON.lp, as = !own && l && l.p.team === t && l.p !== sc && now - l.t < 8 ? l.p : null; if (!own) sc.pst.g++; if (as) as.pst.as++; ON.lp = null;
      post({ t: 'ev', k: 'gol', club: clubOf(t), pid: own ? null : sc.pid, ast: as ? as.pid : null, own, min: minuto(), text: own ? 'Gol contra de ' + sc.name : 'GOL de ' + sc.name + (as ? ' (assistência de ' + as.name + ')' : ''), score: M.score.slice() });
    } else if (e === 'foul' && o.card) post({ t: 'ev', k: o.red ? 'cartao_vermelho' : 'cartao_amarelo', club: clubOf(p.team), pid: p.pid, min: minuto(), text: (o.red ? 'Vermelho para ' : 'Amarelo para ') + p.name + (o.red && p.card > 1 ? ' (segundo amarelo)' : '') });
    if (ON.many() && NET.has(e) && !(e === 'bounce' && o.v < 2)) { const q = { type: e }; for (const k in o) { const v = o[k]; if (v == null) continue; if (typeof v === 'number') q[k] = r2(v); else if (typeof v !== 'object') q[k] = v; else if (v.look) q[k] = { '@': v.id }; } ON.evs.push([++ON.en, q, performance.now()]); }
  }
  OB = onEv;
  const nota = p => { const s = p.pst, a = M.score[p.team], c = M.score[1 - p.team]; let r = 6 + s.g * 1.1 + s.as * .6 + s.ok * .06 - (s.ps - s.ok) * .12 + s.sh * .08 + s.tk * .22 + s.sv * .45 + (a - c) * .15; if (p.gk) r -= c * .35; else if (p.crole.startsWith('ZAG')) r -= c * .12; return clamp(r, 3, 10); };
  function keep(p, B) { if (!p.pid) return; const s = p.pst, a = B[p.pid] || (B[p.pid] = { ...newPst(), club: clubOf(p.team), rt: [], e0: p.e0 }); for (const k of ['ps', 'ok', 'sh', 'g', 'as', 'tk', 'sv']) a[k] += s[k]; for (let i = 0; i < 160; i++) a.heat[i] += s.heat[i]; a.rt.push(nota(p)); a.e1 = p.en; }
  function finalStats() {
    const B = {}; for (const k in ON.pst) B[k] = { ...ON.pst[k], heat: ON.pst[k].heat.slice(), rt: ON.pst[k].rt.slice() }; for (const p of ON.all) keep(p, B);
    return Object.entries(B).map(([pid, s]) => { const mx = Math.max(...s.heat) || 1; return { pid, club: s.club, shots: s.sh, tackles: s.tk, saves: s.sv, key_passes: Math.round(s.ok / 6), goals: s.g, assists: s.as, passes: s.ps, passes_ok: Math.min(s.ok, s.ps), rating: Math.round(s.rt.reduce((a, b) => a + b, 0) / s.rt.length * 10) / 10, heat: [...s.heat].map(v => Math.min(9, Math.round(v / mx * 9))).join(''), e0: r2(s.e0), e1: r2(s.e1) }; });
  }

  // ---------- trocas, conversa e prancheta ----------
  function sub(p, r, quiet) {
    const out = p.pid, nm = p.name; acrT().subs++; keep(p, ON.pst); p.pst = newPst(); wear(p, r); r.used = 1; p.en = p.e0 = 1; p.stam = 1; p.card = 0; setHumans(ON.pids || []); dress(); toast('Sai ' + nm + ', entra ' + p.name);
    if (!quiet && !ON.cfg.solo && out && p.pid) post({ t: 'sub', club: clubOf(p.team), out, in: p.pid, min: minuto(), text: 'Sai ' + nm + ', entra ' + p.name });
  }
  function aiSubs(dt) {
    if (M.half !== 2 || QUADRA) return; const k = (M.clock - ON.cfg.halfSec) / ON.cfg.halfSec;
    for (const t of [0, 1]) { if (ON.cfg.teams[t].coach || ON.subs[t] >= 3 || (ON.subT[t] -= dt) > 0) continue; ON.subT[t] = 8; if (k < .35 + ON.subs[t] * .2) continue; const p = T[t].filter(p => !p.gk && !p.hu && ball.owner !== p).sort((a, b) => a.en - b.en)[0]; if (!p || p.en > .8) continue; const w = p.crole.slice(0, 3), r = ON.res[t].find(x => !x.used && x.pos === w) || ON.res[t].find(x => !x.used && x.pos !== 'GOL'); if (r) { ON.subs[t]++; sub(p, r); } }
  }
  function pageSub(m) { const t = clubOf(0) === m.club ? 0 : 1, p = T[t].find(x => x.pid === m.out); if (!p || !m.inP || P.some(x => x.pid === m.inP.pid)) return; const r = ON.res[t].find(x => x.pid === m.inP.pid) || { ...m.inP }; sub(p, r, true); }
  function talk(t, key, eff) {
    const e = +eff || 0, k = e >= 0 ? clamp(.6 + e / 8, .6, 1.6) : -clamp(-e / 8, .2, 1), f = { elogio: { acc: .93, en: .08 }, raca: { spd: 1.05, def: .08 }, bronca: e >= 0 ? { spd: 1.05, acc: .9 } : { spd: .98, acc: 1.1 }, ataque: { acc: .9, def: -.08, sty: 'of' }, calma: { def: .1, acc: 1.03, en: .1, sty: 'def' }, fechar: { def: .14, acc: 1.05, en: .08, sty: 'def' } }[key]; if (!f) return;
    const h = ON.hc[t], q = key === 'bronca' ? 1 : k; if (f.spd) h.spd *= 1 + (f.spd - 1) * q; if (f.acc) h.acc *= 1 + (f.acc - 1) * q; if (f.def) h.def += f.def * q; if (k > 0) { if (f.en) for (const p of T[t]) p.en = Math.min(1, p.en + f.en * k); if (f.sty) M.sty[t] = f.sty; }
  }
  // ---------- relógio da partida ----------
  ON.half = () => {
    if (!host() || M.state === 'ht' || M.state === 'end' || M.state === 'goal') return; if (M.half === 1) { M.state = 'ht'; M.t = 0; M.recv = M.shot = null; ball.owner = null; ev('whistle', { label: 'INTERVALO', sub: M.score.join(' x ') }); ON.ht = performance.now(); ON.wait = !(ON.cfg.solo || QUADRA); ON.lk = ON.wait ? { t: [null, null], left: 25 } : null; ON.lk0 = ON.ht; if (ON.wait) post({ t: 'ht' }); return; }
    M.over = 1; M.state = 'end'; M.t = 0; ball.owner = null; ev('whistle', { label: 'FIM DE JOGO', sub: M.score.join(' x ') }); post({ t: 'end', home: M.score[0], away: M.score[1], stats: finalStats() });
    if (ON.cfg.trophy && M.score[0] !== M.score[1]) ON.champ = M.score[0] > M.score[1] ? 0 : 1;
  };
  function second() { ON.lk = null; M.half = 2; M.clock = ON.cfg.halfSec; for (const p of P) { p.en = Math.min(1, p.en + .12); p.stam = Math.min(1, p.stam + .35); } levels(); ev('wipe', {}); kickoff(1); rec = []; camera(0, true); }
  function endTalk(h, a) { if (M.state !== 'ht' || !ON.wait) return; ON.wait = false; ON.ht = performance.now() + (h || a ? 5400 : 0); if (h) talk(0, h.talk, h.eff); if (a) talk(1, a.talk, a.eff); if (ON.lk) ON.lk.t = [h, a].map(x => x && LKT[x.talk] ? [x.talk, +x.eff || 0, String(x.line || LKT[x.talk][1]).slice(0, 140)] : null); }
  // ---------- vestiário (todos veem; quem é técnico escolhe) ----------
  // técnico da beira do campo: o mesmo boneco criado por quem treina o clube
  const tecs = [null, null]; ON.tec = t => { const c = (ON.coaches || [])[t]; if (!c || !c.look) return null; if (tecs[t] && tecs[t].src === c) return tecs[t]; const lk = c.look, K = KITS[CFG.kit[t]], nm = clean(c.name || '');
    return tecs[t] = { src: c, nome: /^TECNICO$/.test(nm) ? '' : nm.slice(0, 14), look: { skin: hex(lk.skin, '#c68642'), hair: hex(lk.hair, '#3a3a42'), style: HAIRS[lk.style] ?? 4, beard: lk.beard, boot: '#15151c', num: '', kit: { a: '#232b3d', b: K.a, c: K.b, sh: '#1a2030', so: '#1a2030', pat: 'gola', num: '#232b3d', long: 1 } } }; };
  const lkEl = $('#lk'); let lkAt = 0, lkTalkAt = 0, lkSel = -1, lkPad = {}, lkCoach = null; ON.side = null; ON.pick = null;
  Object.entries(LKT).forEach(([k, v], i) => { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('small'); n.textContent = i + 1; s.textContent = '“' + v[1] + '”'; b.append(n, v[0], s); b.onclick = () => lkPick(k); $('#lkg').append(b); });
  for (const e of ['keydown', 'pointerdown', 'mousedown']) lkEl.addEventListener(e, x => { if (e !== 'keydown' || !/^(Digit|Numpad)/.test(x.code)) x.stopPropagation(); });
  const lkCan = () => M && M.state === 'ht' && ON.lk && !ON.lk.t.some(Boolean) && ON.side != null && !ON.pick;
  function lkPick(k) { if (!lkCan() || !LKT[k]) return; ON.pick = k; ON.pickErr = ''; post({ t: 'pick', k }); }
  addEventListener('keydown', e => { const n = /^(?:Digit|Numpad)([1-6])$/.exec(e.code); if (n && !e.repeat && lkCan() && !lkEl.classList.contains('hidden')) lkPick(Object.keys(LKT)[n[1] - 1]); });
  ON.room = () => {
    const now = performance.now(), on = M.state === 'ht' && !!ON.lk; if (!on) { if (lkAt) { lkAt = lkTalkAt = 0; ON.pick = null; lkSel = -1; lkEl.classList.add('hidden'); document.body.classList.remove('lk'); } return false; }
    if (!lkAt) lkAt = now; if (now - lkAt < 1500) return false; if (!document.body.classList.contains('lk')) { document.body.classList.add('lk'); msg = null; wipe = .55; tch.run = 0; }
    const me = ON.side ?? (M.ctrl ? M.ctrl.team : ON.fan ?? 0), can = lkCan(), tk = ON.lk.t[me]; if (tk && !lkTalkAt) lkTalkAt = now; lkEl.classList.toggle('hidden', !can);
    if (can) { $('#lkt').textContent = ON.pickErr || 'O que você fala pro time? ' + ON.lk.left + 's'; const g = padRead(), B = [...$('#lkg').children]; if (g) { const hit = (k, v) => v && !lkPad[k], mv = (hit('r', g.d[3] || g.x > .6) ? 1 : 0) - (hit('l', g.d[2] || g.x < -.6) ? 1 : 0) + (hit('d', g.d[1] || g.z > .6) ? 3 : 0) - (hit('u', g.d[0] || g.z < -.6) ? 3 : 0); if (mv) lkSel = lkSel < 0 ? 0 : (lkSel + mv + 6) % 6; else if (hit('J', g.J)) { if (lkSel < 0) lkSel = 0; else B[lkSel].click(); } lkPad = { r: g.d[3] || g.x > .6, l: g.d[2] || g.x < -.6, d: g.d[1] || g.z > .6, u: g.d[0] || g.z < -.6, J: g.J }; B.forEach((b, i) => b.classList.toggle('pf', i === lkSel)); } }
    const c = (ON.coaches || [])[me] || {}, nm = clean(c.name || 'TECNICO'), lk = c.look || {}; if (!lkCoach || lkCoach.src !== c || lkCoach.team !== me) { const K = KITS[CFG.kit[me]]; lkCoach = { src: c, team: me, name: nm, lk: 'tec' + me + (ON.lkN = (ON.lkN || 0) + 1), look: { skin: hex(lk.skin, '#c68642'), hair: hex(lk.hair, '#3a3a42'), style: HAIRS[lk.style] ?? 4, beard: lk.beard, boot: '#15151c', num: '', kit: { a: '#232b3d', b: K.a, c: K.b, sh: '#1a2030', so: '#1a2030', pat: 'gola', num: '#232b3d', long: 1 } } }; }
    lkDraw({ team: me, coach: lkCoach, talk: tk, left: ON.lk.left, h: can ? VH - Math.ceil(lkEl.offsetHeight * VH / innerHeight) - 2 : VH, t: (now - (tk ? lkTalkAt : lkAt + 1500)) / 1000, t0: (now - lkAt - 1500) / 1000, id: lkAt, info: ON.pick ? `Você escolheu: ${LKT[ON.pick][0]}. Esperando o outro técnico...` : can ? null : `${nm} está pensando no que falar...`, cap: can && !tk ? 'Fala, professor. O time está esperando.' : null, capPid: (ON.cfg.teams[me] || {}).cap }); return true;
  };
  const every = (k, s, dt) => { ON.acc[k] = (ON.acc[k] || 0) + dt; if (ON.acc[k] < s) return false; ON.acc[k] = 0; return true; };
  const clockOut = dt => { if (every('clk', .25, dt)) post({ t: 'clock', min: minuto(), sec: Math.floor(gm() * 60 % 60), half: M.half, ht: M.state === 'ht', end: M.state === 'end', home: M.score[0], away: M.score[1] }); };
  ON.post = dt => {       // depois de cada passo do anfitrião
    if (ON.dv !== ON.rv) dress(); clockOut(dt); if (ON.lk) ON.lk.left = Math.max(0, Math.ceil(25 - (performance.now() - ON.lk0) / 1000)); if (M.state === 'ht' && performance.now() - ON.ht > (ON.wait ? 45000 : 2600)) { ON.wait = false; second(); }
    if (M.state === 'play') { const dr = dt / (ON.cfg.halfSec * 2) * .42, tk = every('heat', .25, dt), hs = M.half === 1 ? 1 : -1; for (const p of P) { p.en = Math.max(.35, p.en - dr * (p.gk ? .3 : p.sprint ? 1.8 : 1)); if (tk) p.pst.heat[clamp((p.z * hs / HZ + 1) * 5 | 0, 0, 9) * 16 + clamp((p.x * hs / HX + 1) * 8 | 0, 0, 15)]++; } aiSubs(dt); }
    if (ON.me && !P.includes(ON.me.p)) { M.ctrl = null; ON.me = null; toast('Você foi expulso'); }
    festejo(dt);
    if (ON.many()) { if (every('snap', 1 / 20, dt)) { const full = (ON.sn = (ON.sn || 0) + 1) % 40 === 1 || ON.sv !== ON.rv; ON.sv = ON.rv; post({ t: 'snap', s: snapshot(full) }); } } else ON.evs.length = 0;
    if (!ON.cfg.solo && !M.over && every('ck', 4, dt)) post({ t: 'ck', min: minuto(), home: M.score[0], away: M.score[1], half: M.half, clock: M.clock });
  };
  // festa do fim de jogo: campeão sempre; nos jogos grandes (FESTA) o vencedor também. Final = chuva de confete e fogos sem parar
  const festaTime = () => ON.champ != null ? ON.champ : M.state === 'end' && FESTA > 0 && M.score[0] !== M.score[1] ? (M.score[0] > M.score[1] ? 0 : 1) : null;
  function festejo(dt) {
    const t = festaTime(); if (t == null) return; const lv = ON.champ != null ? Math.max(2, FESTA) : FESTA;
    if (every('conf', lv > 1 ? .05 : .12, dt)) confete(t, lv > 1 ? 12 : 6);
    if (every('fogo', lv > 1 ? .3 : 1.1, dt)) fogos(lv > 1 ? 2 : 1, t);
  }
  const confete = (t, n = 6) => { const [a, b] = corCasa(); for (let i = 0; i < n; i++) fx.push({ conf: 1, x: rnd(0, 1), y: rnd(-.3, 0), t: 0, l: 4, v: rnd(.25, .5), w: rnd(0, 6), c: i & 1 ? b : a }); excite = 1.5; };   // confete é sempre da torcida da casa

  // ---------- retrato ----------
  const idOf = p => p ? p.id : -1;
  function snapshot(full) {
    const b = ball, now = performance.now(); ON.evs = ON.evs.filter(e => now - e[2] < 600);
    const s = { T: r2(now), v: ON.rv, p: P.map(p => [p.id, r2(p.x), r2(p.z), r2(p.y), r2(p.vx), r2(p.vz), r2(p.yaw), r2(p.ph), p.anim || 0, r2(p.at), r2(p.down), r2(p.skid), r2(p.hold), r2(p.boost), r2(p.stam), p.skill ? [p.skill.kind, r2(p.skill.t), r2(p.skill.T), p.skill.side || 0] : 0, p.slide ? r2(p.slide.t) : -1, p.dive ? [r2(p.dive.t), p.dive.dir, p.dive.m || 0] : 0, p.hu ? 1 : 0, r2(p.stun), p.arm ? [p.arm.k, r2(p.arm.t / p.arm.T)] : 0]),
      b: [r2(b.x), r2(b.y), r2(b.z), r2(b.vx), r2(b.vy), r2(b.vz), idOf(b.owner), idOf(b.last), b.kind || '', b.curl ? 1 : 0, b.hot || 0, b.inNet || 0, r2(b.s || 0), r2(b.top || 0)],
      m: [M.state, r2(M.t), r2(M.clock), M.half, M.score, idOf(M.taker), M.set ? [M.set.type, M.set.team] : 0, idOf(M.scorer), idOf(M.recv), M.sty, ON.champ ?? -1, r2(M.clockT || 0)], e: ON.evs.map(e => [e[0], e[1]]), o: ON.toast ? [ON.toast.n, ON.toast.s] : 0, k: kvPack(), h: ON.lk, q: M.cn ? [r2(M.cn.x), r2(M.cn.z), r2(M.cn.ck), M.cn.k || 0] : 0 };
    if (full) s.r = ON.all.map(p => ({ i: p.id, t: p.team, role: p.crole, pid: p.pid, name: p.name, num: p.num, stats: p.st, look: p.lk0, card: p.card })); return s;
  }
  // cobrança (falta e pênalti) para os amigos: a mesma tela do anfitrião, cada um do seu lado
  function kvPack() { const k = M.kv; if (!k) return 0; const g = k.tg; return [k.id, k.team, k.pen ? 1 : 0, k.open ? 1 : 0, r3(k.D), r3(k.a), r2(k.bx), r2(k.bz), k.gk.id, k.wall.map(p => p.id), r3(k.ax), r3(k.ay), r3(k.sx), r3(k.sy), r2(k.t), k.run ? 1 : 0, r2(k.shot), k.curl ? 1 : 0, r2(k.ck), k.tc ? k.tc.pid : 0, k.kc ? k.kc.pid : 0, g ? [r2(g.tz), r2(g.ty), r2(g.t)] : 0, r2(k.back.x), r2(k.back.z), k.react || .25]; }
  const r3 = v => Math.round(v * 1000) / 1000;
  function kvTake(k, m) {
    let v = M.kv; if (!k) { if (v) { const t = v.me; kvClose(); if (t) { wipe = .55; camera(0, true); } } return; } if (!M.taker || !m[k[8]]) return; const my = M.ctrl && M.ctrl.pid;
    if (!v || v.id !== k[0]) { const d = dirOf(k[1]), a = k[5]; for (const p of P) p.wl = 0; v = M.kv = { id: k[0], team: k[1], d, gx: HX * d, D: k[4], a, rt: [-Math.sin(a), Math.cos(a)], pen: k[2], open: k[3], bx: k[6], bz: k[7], back: { x: k[22], z: k[23] }, ph: 0, side: 1, react: k[24], keep: !!my && my === k[20] }; ball.x = k[6]; ball.z = k[7]; ball.y = 0; if (my && (my === k[19] || my === k[20])) wipe = Math.max(wipe, .3); say(my && my === k[20] ? 'DEFENDA!' : k[2] ? 'PENALTI' : 'FALTA', k[2] ? '' : k[4].toFixed(0) + ' METROS', 1); }
    v.gk = m[k[8]]; v.wall = k[9].map(i => m[i]).filter(Boolean); for (const p of v.wall) p.wl = 1; [v.ax, v.ay, v.sx, v.sy, v.t] = k.slice(10, 15); v.run = k[15] ? {} : null; v.shot = k[16]; v.curl = k[17]; v.ck = k[18]; v.me = my ? my === k[19] ? 'tk' : my === k[20] ? 'gk' : null : null; v.tc = !!k[19]; v.kc = !!k[20];
    const g = k[21]; v.tg = g ? { tz: g[0], ty: g[1], t: g[2] } : null; v.tip = g && v.me === 'gk' && v.shot > v.react && !ball.owner ? { z: g[0], y: g[1], t: g[2] } : null;
  }
  function roster(r) { for (const q of r) { let p = ON.all.find(x => x.id === q.i); if (!p) { p = mkP(q.t, { ...q, energy: 1 }, q.i); ON.all.push(p); } if (p.pid !== q.pid || p.name !== q.name || p.num !== q.num) wear(p, q); p.team = q.t; p.crole = p.role = q.role; p.gk = q.role === 'GOL'; p.card = q.card; } if (ON.dv !== ON.rv) dress(); }
  function onSnap(s) {
    if (host() || !ON.cfg || !s || s.T <= (ON.lastT || 0) && s.T > (ON.lastT || 0) - 5000) return; ON.lastT = s.T; if (s.r) roster(s.r); s.at = performance.now(); ON.snaps.push(s); if (ON.snaps.length > 8) ON.snaps.shift();
    const m = {}; for (const p of ON.all) m[p.id] = p; const L = s.p.map(a => m[a[0]]).filter(Boolean); if (L.length !== P.length || L.some((p, i) => p !== P[i])) { P = L; T = [0, 1].map(t => P.filter(p => p.team === t)); }
    for (const a of s.p) { const p = m[a[0]]; if (!p) continue; p.vx = a[4]; p.vz = a[5]; p.anim = a[8] || null; p.down = a[10]; p.skid = a[11]; p.hold = a[12]; p.boost = a[13]; p.stam = a[14]; p.skill = a[15] ? { kind: a[15][0], t: a[15][1], T: a[15][2], side: a[15][3] } : null; p.slide = a[16] >= 0 ? { t: a[16] } : null; p.dive = a[17] ? { t: a[17][0], dir: a[17][1], m: a[17][2] || 0 } : null; p.at = a[9]; p.hu = a[18] ? 1 : null; p.stun = a[19]; p.arm = a[20] ? { k: a[20][0], t: a[20][1], T: 1 } : null; }
    const b = s.b; Object.assign(ball, { vx: b[3], vy: b[4], vz: b[5], owner: m[b[6]] || null, last: m[b[7]] || null, kind: b[8], curl: b[9], hot: b[10], inNet: b[11], s: b[12], top: b[13] });
    const q = s.m, was = M.state; Object.assign(M, { state: q[0], t: q[1], clock: q[2], half: q[3], score: q[4], taker: m[q[5]] || null, set: q[6] ? { type: q[6][0], team: q[6][1] } : null, scorer: m[q[7]] || null, recv: m[q[8]] || null, sty: q[9], clockT: q[11] }); ON.champ = q[10] >= 0 ? q[10] : null; M.cn = s.q ? { x: s.q[0], z: s.q[1], ck: s.q[2], k: s.q[3] || null } : null; M.over = M.state === 'end' ? 1 : 0; M.ctrl = P.find(p => p.pid && p.pid === ON.cfg.myPid) || null;
    ON.lk = s.h && Array.isArray(s.h.t) ? s.h : null; kvTake(s.k, m); if (!ON.first) { ON.first = 1; for (const e of s.e) ON.seen = Math.max(ON.seen, e[0]); for (const a of s.p) { const p = m[a[0]]; if (p) { p.x = a[1]; p.z = a[2]; } } ball.x = b[0]; ball.z = b[2]; camera(0, true); }
    for (const [n, e] of s.e) { if (n <= ON.seen) continue; ON.seen = n; const o = {}; for (const k in e) { const v = e[k]; o[k] = v && v['@'] != null ? m[v['@']] || P[0] : v; } if ((o.type === 'goal') && !o.p) continue; EV.push(o); }
    if (was !== M.state && M.state === 'kickoff') trail = []; if (s.o && (!ON.toast || ON.toast.n !== s.o[0])) ON.toast = { n: s.o[0], s: s.o[1], t: M.clockT };
  }
  ON.client = dt => {       // convidado: desenha ~100 ms atrás, entre dois retratos
    readIn(); ON.input(); layout(); clockOut(dt); const S = ON.snaps, now = performance.now() - 100; if (S.length) {
      let a = S[S.length - 1], c = null; for (let i = S.length - 1; i > 0; i--) if (S[i - 1].at <= now) { a = S[i - 1]; c = S[i]; break; } if (!c && S[0].at > now) a = S[0];
      const k = c ? clamp((now - a.at) / Math.max(1, c.at - a.at), 0, 1) : 1, d = c || a, A = {}; for (const q of a.p) A[q[0]] = q;
      for (const q of d.p) { const p = P.find(x => x.id === q[0]); if (!p) continue; const r = A[q[0]] || q, far = Math.abs(r[1] - q[1]) + Math.abs(r[2] - q[2]) > 4, u = far ? 1 : k; p.x = lerp(r[1], q[1], u); p.z = lerp(r[2], q[2], u); p.y = lerp(r[3], q[3], u); p.yaw = r[6] + angD(r[6], q[6]) * u; let e = q[7] - r[7]; if (e < -.5) e += 1; else if (e > .5) e -= 1; p.ph = (r[7] + e * u + 1) % 1; }
      const x = a.b, y = d.b, j = hyp(x[0] - y[0], x[2] - y[2]) > 6 ? 1 : k; ball.x = lerp(x[0], y[0], j); ball.y = lerp(x[1], y[1], j); ball.z = lerp(x[2], y[2], j);
    }
    for (const p of P) { if (p.anim) p.at += dt; if (p.skill) p.skill.t += dt; if (p.slide) p.slide.t += dt; if (p.dive) p.dive.t += dt; }
    if (M.state === 'play' && !ball.owner && tick % 5 === 0) predict(); events(); tick++; ball.spin += hyp(ball.vx, ball.vz) * .035; if (ball.owner || M.state === 'set') trail = []; else if (M.state === 'play' || M.state === 'goal') { trail.push([ball.x, ball.y, ball.z]); if (trail.length > 16) trail.shift(); }
    festejo(dt); camera(dt); stepFx(dt); if (crowdG) crowdG.gain.value = lerp(crowdG.gain.value, .05 + Math.min(1, excite) * .3, .05);
    const t = performance.now(), I = { x: r2(IN.x), z: r2(IN.z), s: IN.sprint ? 1 : 0 }; if (ON.heldJ != null && dev === 'pad') I.j = ON.heldJ; ON.cmds = ON.cmds.filter(c => t - c[4] < 900); const key = JSON.stringify(I);
    if (ON.cfg.myPid && t >= (ON.sendT || 0) && (key !== ON.lastKey || ON.cmds.length || t - (ON.lastSend || 0) > 110)) { ON.lastKey = key; ON.lastSend = t; ON.sendT = t + 33; I.c = ON.cmds.map(c => c.slice(0, 4)); post({ t: 'in', I }); }
  };

  // ---------- tela ----------
  const crestC = [null, null]; function setCrest(t, src) { if (!src) return; const im = new Image(); im.onload = () => { if (t === 0) { ESCUDO = im; if (temMosaico() && bg) buildStadium(); } const c = mk(13, 13), g = c.getContext('2d'), k = Math.min(13 / im.naturalWidth, 13 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; g.imageSmoothingQuality = 'high'; g.drawImage(im, (13 - w) / 2, (13 - h) / 2, w, h); crestC[t] = c; }; im.src = src; }
  ON.board = () => {
    const a = KITS[CFG.kit[0]], b = KITS[CFG.kit[1]], x = 10, y = 9, mm = relogio(), L = (s, u, c, k = 'l') => str(s, u, y + 4, c, 2, k, C, false);
    R(x - 2, y - 2, 182, 21, OUT); R(x, y, 178, 17, '#18223a'); const badge = (t, u, k) => { if (crestC[t]) C.drawImage(crestC[t], u, y + 2); else { R(u + 1, y + 2, 11, 13, OUT); R(u + 2, y + 3, 5, 11, k.a); R(u + 7, y + 3, 4, 11, k.b); } };
    badge(0, x + 3, a); L(a.s, x + 20, '#fff'); R(x + 47, y, 40, 17, '#ffd23f'); L(M.score[0], x + 58, OUT, 'c'); R(x + 65, y + 7, 4, 2, OUT); L(M.score[1], x + 77, OUT, 'c'); L(b.s, x + 91, '#fff'); badge(1, x + 117, b); L(mm, x + 135, '#47e584');
  };
  ON.crest = t => crestC[t]; ON.clk = () => relogio(); ON.isHost = host;
  ON.marks = () => { for (const p of P) if (p.hu && p !== M.ctrl && luzTunel(p) === 1) { const x = wx(p.x), y = wy(p.z); ell(x, y, 9, 5, OUT); ell(x, y - 1, 9, 5, '#ff5ad0'); } };
  ON.tags = () => {
    for (const p of P) if (p.hu && p !== M.ctrl && luzTunel(p) === 1) { const x = wx(p.x), y = wy(p.z) - 42 - Math.round(p.y * PY); yellowTag(p, x + (str(p.name, x, y, '#ff9be4', 1, 'c') >> 1) + 3, y - 1); }
    const c = M.ctrl; if (!c || M.state === 'goal' || M.state === 'end') return; const x = wx(c.x), y = wy(c.z); if (x > 4 && x < VW - 4 && y > 30 && y < VH + 6) return;       // meu jogador fora da tela: seta na borda
    const u = clamp(x, 14, VW - 14), v = clamp(y - 14, 40, VH - 40); R(u - 9, v - 9, 18, 18, OUT); R(u - 8, v - 8, 16, 16, '#47e584'); str(c.num, u, v - 4, OUT, 2, 'c', C, false);
  };
  ON.hud = () => {
    const t = ON.toast; if (t && (M.clockT || 0) - t.t < 3.2) { const w = t.s.length * 4 + 14; R((VW - w) / 2, 30, w, 13, '#0b1120d9'); str(t.s, VW / 2, 34, '#fff', 1, 'c'); }
    if (!ON.first && !host()) { R(0, VH / 2 - 14, VW, 28, '#0b1120d9'); str('ENTRANDO NA PARTIDA', VW / 2, VH / 2 - 5, '#fff', 2, 'c'); }
    if (msg) return; if (M.state === 'ht') { R(0, VH / 2 - 20, VW, 40, '#0b1120d9'); str('INTERVALO', VW / 2, VH / 2 - 13, '#fff', 3, 'c'); str('CONVERSA NO VESTIARIO', VW / 2, VH / 2 + 8, '#ffd23f', 1, 'c'); }
    if (M.state === 'end') { const [a, b] = M.score, y = VH >> 1, ks = [0, 1].map(i => ON.cfg.teams[i].name); R(0, y - 36, VW, 72, '#0b1120e6'); R(0, y - 36, VW, 2, '#ffd23f'); R(0, y + 34, VW, 2, '#ffd23f'); str(ON.champ != null ? 'CAMPEAO: ' + clean(ks[ON.champ]) : festaTime() != null ? 'VITORIA DO ' + clean(ks[festaTime()]) : 'FIM DE JOGO', VW / 2, y - 27, '#ffd23f', 2, 'c'); str(a + ' X ' + b, VW / 2, y - 9, '#fff', 5, 'c'); str(clean(ks[0]) + ' X ' + clean(ks[1]), VW / 2, y + 22, '#94a1ba', 1, 'c'); }
  };
  ON.view = [0, 0];

  // ---------- mensagens do site ----------
  function begin(c) {
    LUZ.hora = c.tod === 'dia' || c.tod === 'noite' ? c.tod : 'tarde'; { const e = c.teams[0].estadio; ESTADIO = ESTADIOS.includes(e) ? e : 'padrao'; }      // na partida do site: horário sorteado por jogo e o estádio do time da casa
    ON.cfg = c; ON.role = c.role; ON.rv = 1; ON.pids = c.humans || []; CFG.assist = 1; CFG.cam = QUADRA ? 1 : 0; CFG.mins = c.halfSec / 30; CFG.level = 1; CROWD = QUADRA ? 0 : clamp(c.atmo === 'final' ? Math.max(.85, c.occ ?? 0) : c.occ ?? .72, .2, .965); if (QUADRA) TURF = ['#394b63', '#2f6f9e', '#34789f']; if (AREIA) { TURF = ['#cfb27a', '#e0c68e', '#dbc088']; LINHA = '#2a6fd6'; ROLL_A = 1.9; ROLL_B = .5; }
    KITS.length = 6; for (const t of [0, 1]) { const m = c.teams[t]; KITS.push(kit(m.kit, m.name, clean(m.abbr).slice(0, 3))); const g = kit(m.gk, '', ''); GK[t] = { ...g, sh: shade0(g.a, .45), pat: 'ombro' }; setCrest(t, m.crest); } CFG.kit = [6, 7];
    ESCUDO = null; FESTA = c.solo || QUADRA ? 0 : Math.max(c.festa | 0, c.trophy ? 2 : 0); INTRO = temMosaico() ? 4.2 : 0;
    start(0); tvStart(c.tv, c.solo ? QUADRA ? AREIA ? 'THE PARK - AREIA' : 'THE PARK' : 'RACHA DOS AMIGOS' : c.fase ? String(c.fase).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 .-]/g, '').slice(0, 22) : c.imp === 'final' ? 'GRANDE FINAL' : c.imp === 'amistoso' ? 'AMISTOSO' : 'CAMPEONATO - SERIE ' + clean(c.serie || 'A')); $('#pz').classList.add('hidden'); if (host()) setHumans(ON.pids); else { HU = []; HU.soft = QUADRA; M.ctrl = byPid(c.myPid) || null; }
    const R0 = c.resume; if (host() && R0 && (R0.half > 1 || R0.clock > 0 || R0.score[0] || R0.score[1])) { M.score = R0.score.slice(); M.half = R0.half; M.clock = (R0.half - 1) * c.halfSec + Math.min(R0.clock, c.halfSec - 5); kickoff(R0.half === 2 ? 1 : 0); }
    else if (host() && !QUADRA && !c.solo) walkout();       // partida de verdade: entrada dos times pelo túnel
    last = performance.now(); camera(0, true); post({ t: 'started' });
  }
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== parent || !e.data || !e.data.fut7p) return; const m = e.data; if (m.t === 'setup') return begin(m.cfg); if (m.t === 'sound') { ON.sound = !!m.on; if (AC) ON.vol(); return; } if (!ON.cfg) return;
    if (m.t === 'room') { ON.side = m.side === 0 || m.side === 1 ? m.side : null; ON.fan = m.fan === 1 ? 1 : 0; ON.coaches = Array.isArray(m.coaches) ? m.coaches.map(x => x || {}) : []; return; } if (m.t === 'picked') { if (!m.ok) { ON.pick = null; ON.pickErr = String(m.err || 'Não deu. Tente de novo.').slice(0, 80); } return; }
    if (m.t === 'snap') return onSnap(m.s); if (m.t === 'crest') { for (const t of [0, 1]) setCrest(t, m.crests && m.crests[t]); return; } if (!host()) return;
    if (m.t === 'in') remote(m.pid, m.I); else if (m.t === 'humans') setHumans(m.pids || []); else if (m.t === 'talk') endTalk(m.home, m.away); else if (m.t === 'sub') pageSub(m);
    else if (m.t === 'style') { for (const t of [0, 1]) if (['def', 'eq', 'of'].includes(m.styles && m.styles[t])) M.sty[t] = m.styles[t]; }
    else if (m.t === 'form') for (const t of [0, 1]) { const v = m.forms && m.forms[t]; if (!POS[v] || v === 'quadra' || ON.form[t] === v) continue; ON.form[t] = v; for (const p of T[t]) [p.bx, p.bz] = posOf(t, p.crole); toast(KITS[CFG.kit[t]].s + ' agora no ' + v); }
  });
  ON.vol = () => { if (AC) ON.sound ? AC.resume() : AC.suspend(); };
  post({ t: 'ready' });
})();
