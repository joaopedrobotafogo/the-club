// ===== TELAS DOS MINIGAMES: lista, instruções, resultado, pausa, HUD e marcas no gramado =====
// Depende de sim.js, mini.js e view.js (mesmo <script>). view.js chama: miniOpen, miniStart, miniResult, miniQuit, miniPause, miniHud, miniGround, miniEvent, menuPad.
const mnEl = id => document.getElementById(id);
const MN_SCR = ['mpause', 'mres', 'minfo', 'mlist'];
let mnId = 'falta', mnDev = 'kb', mnPrev = [0, 0, 0, 0], mnIns = { l: 0, r: 0 }, mnPad = false;

// ---------- RECORDES (localStorage.tcmini = { id: { p: pontos, s: estrelas } }) ----------
function mnRec() { try { const r = JSON.parse(localStorage.tcmini || '{}'); return r && typeof r === 'object' ? r : {}; } catch { return {}; } }
function mnSave(id, p, s) { try { const r = mnRec(), o = r[id] || {}; r[id] = { p: Math.max(o.p || 0, p), s: Math.max(o.s || 0, s) }; localStorage.tcmini = JSON.stringify(r); } catch { } }

// ---------- PEÇAS ----------
const mnStars = (n, big) => `<span class="stars" role="img" aria-label="${n} de 3 estrelas">${[0, 1, 2].map(i => `<i class="st${i < n ? ' on' : ''}"></i>`).join('')}</span>`;
function mnShow(id) { for (const s of ['menu', 'pause', ...MN_SCR]) mnEl(s).classList.toggle('hidden', s !== id); }
function mnVisible() { for (const s of MN_SCR) if (!mnEl(s).classList.contains('hidden')) return mnEl(s); return null; }
function mnPose(cv, id) {                // boneco da pose do minigame, 52x52, sem suavização
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#111a2c'; g.fillRect(0, 0, 52, 52); g.fillStyle = '#1d6b30'; g.fillRect(0, 44, 52, 8); g.fillStyle = '#2f8a42'; g.fillRect(0, 44, 52, 2);
  try { const [a, d, f] = MINI[id].pose, p = (T[0] && T[0][1]) || P[1], s = sprite(p, d, a, f); g.drawImage(s, (52 - s.width) >> 1, 52 - s.height); } catch { }
}
function mnFocus(el) { for (const b of document.querySelectorAll('button.pf')) b.classList.remove('pf'); if (!el) return; el.focus({ preventScroll: true }); el.classList.add('pf'); el.scrollIntoView({ block: 'nearest' }); }
function mnInset() {                     // área segura do celular (entalhe) para o HUD do canvas
  let p = mnEl('mnprobe'); if (!p) { p = document.createElement('div'); p.id = 'mnprobe'; p.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding:0 env(safe-area-inset-right) 0 env(safe-area-inset-left)'; document.body.append(p); }
  const s = getComputedStyle(p); mnIns = { l: parseFloat(s.paddingLeft) || 0, r: parseFloat(s.paddingRight) || 0 };
}

// ---------- LISTA ----------
function miniOpen() {
  const rec = mnRec(), box = mnEl('mgrid'); box.innerHTML = '';
  for (const id of MINIS) {
    const D = MINI[id], r = rec[id] || {}, b = document.createElement('button');
    b.className = 'card' + (r.s >= 3 ? ' gold' : ''); b.dataset.id = id; b.setAttribute('aria-label', D.n + '. ' + D.sub);
    b.innerHTML = `<canvas class="pz" width="52" height="52"></canvas><span class="ct"><span class="nm">${D.n}</span><span class="sb">${D.sub}</span><span class="rc">${r.p ? `<b>${r.p}</b>` : '<small>sem recorde</small>'}${mnStars(r.s || 0)}</span></span>`;
    mnPose(b.firstChild, id); b.onclick = () => miniInfo(id); box.append(b);
  }
  mnShow('mlist'); mnFocus(box.firstChild); box.firstChild.classList.remove('pf');
}

// ---------- INSTRUÇÕES ----------
function miniInfo(id) {
  mnId = id; const D = MINI[id], r = mnRec()[id] || {}; mnDev = (D.how[dev] ? dev : 'kb');
  mnEl('inm').textContent = D.n; mnEl('ids').textContent = D.desc; mnPose(mnEl('ipz'), id);
  mnEl('irec').innerHTML = r.p ? `<span style="font-size:9px;color:#4cc9ff">RECORDE</span><br><span style="color:#ffd23f">${r.p}</span>` : '<span style="font-size:9px;color:#6b7893">SEM RECORDE</span>';
  mnEl('ist').innerHTML = mnStars(r.s || 0);
  const goals = id === 'penaltis' ? [[2, 'Vença a disputa', ''], [3, 'Vença por 2 gols ou mais', '']] : D.stars.map((v, i) => [i + 1, 'Faça', v]);
  mnEl('igl').innerHTML = goals.map(([n, t, v]) => `<li>${mnStars(n)}<span>${t}${v !== '' ? ` <b style="margin:0 2px">${v}</b> pontos` : ''}</span></li>`).join('');
  mnHow(); mnShow('minfo'); mnFocus(mnEl('igo'));
}
function mnHow() {
  const D = MINI[mnId]; mnEl('ihw').innerHTML = (D.how[mnDev] || D.how.kb).map(t => `<li>${t}</li>`).join('');
  for (const b of mnEl('idv').children) b.classList.toggle('on', b.dataset.d === mnDev);
}

// ---------- COMEÇAR ----------
function miniStart(id) {
  mnId = id; for (const s of ['menu', 'pause', ...MN_SCR]) mnEl(s).classList.add('hidden');
  audio(); mgStart(id); dress(); buildStadium(); resize(); mnInset();
  fx = []; trail = []; rec = []; rep = null; ghosts = []; pops = []; marks = []; lines2 = []; msg = null; wipe = 0; EV = EV.filter(e => e.type.startsWith('mg')); IN.held = {};
  for (const k in dn) dn[k] = 0; tch.run = 0; running = true; paused = false; mnEl('pz').classList.remove('hidden'); camera(0, true); last = performance.now(); if (document.activeElement) document.activeElement.blur();
}

// ---------- RESULTADO ----------
function miniResult() {
  if (!MG || !mnEl('mres').classList.contains('hidden')) return;
  const id = MG.id, D = MG.def, st = mgStars(), pts = MG.pts, prev = mnRec()[id] || {}, nw = pts > 0 && pts > (prev.p || 0), pen = id === 'penaltis';
  mnSave(id, pts, st);
  const sc = MG.pen.map(a => a.reduce((x, y) => x + y, 0)), hit = MG.res.reduce((x, y) => x + y, 0);
  mnEl('rt').textContent = pen ? (st ? 'VITORIA!' : 'DERROTA') : ['TENTE DE NOVO', 'BOA!', 'MUITO BEM!', 'CRAQUE!'][st];
  mnEl('rst').innerHTML = mnStars(st); mnEl('rpt').textContent = pts + ' PTS'; mnEl('rnw').classList.toggle('hidden', !nw);
  mnEl('rpn').classList.toggle('hidden', !pen); if (pen) mnEl('rpn').innerHTML = `<span style="color:#47e584">VOCE ${sc[0]}</span> X <span style="color:#ff4f7b">${sc[1]} ELES</span>`;
  mnEl('rdt').innerHTML = D.rounds && !pen ? MG.res.map(v => `<i class="${v ? '' : 'no'}" title="${v ? 'acertou' : 'errou'}"></i>`).join('') : '';
  const extra = id === 'dribles' ? `passou por ${MG.at} de 6` : id === 'passes' ? `${MG.n} passes certos` : !pen ? `${hit} de ${MG.res.length} certos` : '';
  mnEl('rsb').textContent = [MG.why && D.lives ? MG.why.toLowerCase() : '', extra].filter(Boolean).join(' · ');
  const nx = MINIS[(MINIS.indexOf(id) + 1) % MINIS.length]; mnEl('rnext').dataset.id = nx; mnEl('rnext').setAttribute('aria-label', 'Próximo: ' + MINI[nx].n);
  paused = true; tch.run = 0; for (const k in dn) dn[k] = 0; IN.held = {}; if (crowdG) crowdG.gain.value = 0; mnEl('pz').classList.add('hidden');
  mnShow('mres'); mnFocus(mnEl('ragain'));
}

// ---------- SAIR ----------
function miniQuit() {
  MG = null; if (M) M.kv = null; running = false; paused = false; for (const s of MN_SCR) mnEl(s).classList.add('hidden'); mnEl('pz').classList.add('hidden'); if (crowdG) crowdG.gain.value = 0;
  paint(); demo(); last = performance.now(); miniOpen();
}

// ---------- PAUSA ----------
function miniPause(v) {
  if (!MG || !mnEl('mres').classList.contains('hidden')) return;
  if (!!v === paused) return;
  paused = !!v; tch.run = 0; mnEl('mpause').classList.toggle('hidden', !v); mnEl('pz').classList.toggle('hidden', !!v);
  if (!v) { last = performance.now(); return; }
  for (const k in dn) dn[k] = 0; IN.held = {}; if (crowdG) crowdG.gain.value = 0; mnEl('mpn').textContent = MG.def.n; mnFocus(mnEl('mcont'));
}

// ---------- HUD (no canvas) ----------
const mnHeart = (x, y, c) => { const H = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000']; H.forEach((r, j) => { for (let i = 0; i < 7; i++) if (r[i] === '1') R(x + i, y + j, 1, 1, c); }); };
const mnBox = (x, y, w, h) => { R(x - 2, y - 2, w + 4, h + 4, OUT); R(x, y, w, h, '#18223a'); };
const mnClock = s => { s = Math.max(0, Math.ceil(s)); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); };
function miniHud() {
  if (!MG) return; const D = MG.def, id = MG.id, x0 = 10 + mnIns.l, y0 = 9, rx = VW - Math.ceil(112 / SC) - 6 - mnIns.r, play = MG.phase === 'play';
  // painel da esquerda: nome, pontos e bolinhas
  const dots = id === 'dribles' ? 6 : D.rounds && id !== 'penaltis' ? D.rounds : 0, ptxt = String(MG.pts);
  const w = Math.max(D.n.length * 8 - 2, ptxt.length * 12 - 3, dots * 9 - 2, id === 'passes' ? 70 : 0) + 12, h = 33 + (dots || id === 'passes' ? 12 : 0);
  mnBox(x0, y0, w, h); R(x0, y0, 3, h, '#4cc9ff'); str(D.n, x0 + 8, y0 + 4, '#4cc9ff', 2, 'l', C, false); str(ptxt, x0 + 8, y0 + 17, '#ffd23f', 3, 'l', C, false);
  for (let i = 0; i < dots; i++) { const done = id === 'dribles' ? i < MG.at : i < MG.res.length, cur = id !== 'dribles' && i === MG.i && play; R(x0 + 8 + i * 9, y0 + 35, 7, 7, done ? (id === 'dribles' || MG.res[i] ? '#47e584' : '#ff4f7b') : cur ? (Math.floor(time * 4) & 1 ? '#fff' : '#4a78c4') : '#2a3853'); }
  if (id === 'passes') { const m = 1 + Math.min(4, MG.combo / 3 | 0); str('SEQ ' + MG.combo, x0 + 8, y0 + 35, MG.combo ? '#47e584' : '#94a1ba', 2, 'l', C, false); if (m > 1) str('X' + m, x0 + w - 6, y0 + 35, '#ffd23f', 2, 'r', C, false); }
  // direita: tempo e vidas
  if (D.time) { const tx = clockW(D.time), low = MG.left < 10 && Math.floor(time * 4) & 1; mnBox(rx - tx - 12, y0, tx + 12, D.lives ? 31 : 20); str(mnClock(MG.left), rx - 6, y0 + 4, MG.left < 10 ? (low ? '#fff' : '#ff4f7b') : '#fff', 2, 'r', C, false); if (D.lives) for (let i = 0; i < D.lives; i++) mnHeart(rx - 6 - (D.lives - i) * 10 + 3, y0 + 18, i < MG.lives ? '#ff4f7b' : '#2a3853'); }
  else if (D.lives) { mnBox(rx - D.lives * 10 - 2, y0, D.lives * 10 + 2, 14); for (let i = 0; i < D.lives; i++) mnHeart(rx - 4 - (D.lives - i) * 10 + 3, y0 + 4, i < MG.lives ? '#ff4f7b' : '#2a3853'); }
  // pênaltis: as cobranças dos dois lados
  if (id === 'penaltis') {
    const n = Math.max(5, MG.pen[0].length, MG.pen[1].length), pw = 58 + n * 11 + 22, px = Math.round(Math.max(x0 + w + 12, (VW - pw) / 2)); mnBox(px, y0, pw, 30);
    [['VOCE', '#47e584'], ['ELES', '#ff4f7b']].forEach(([nm, c], t) => {
      const yy = y0 + 3 + t * 13, a = MG.pen[t], gl = a.reduce((s, v) => s + v, 0); str(nm, px + 6, yy + 1, c, 2, 'l', C, false);
      for (let i = 0; i < n; i++) { const cur = i === a.length && play && (t === 0) === !!MG.me; R(px + 46 + i * 11, yy, 9, 9, OUT); R(px + 47 + i * 11, yy + 1, 7, 7, i < a.length ? (a[i] ? '#47e584' : '#ff4f7b') : cur ? (Math.floor(time * 4) & 1 ? '#fff' : '#4a78c4') : '#2a3853'); }
      str(gl, px + pw - 7, yy + 1, '#ffd23f', 2, 'r', C, false);
    });
  }
  // nome da rodada, grande, no começo (menos em falta e pênalti: tapava o gol, e as bolinhas do painel já contam as cobranças)
  if (play && MG.label && !D.semFaixa && MG.t < 1.7) {
    const a = MG.t > 1.3 ? (1.7 - MG.t) / .4 : Math.min(1, MG.t / .12), by = Math.max(Math.round(VH * .17), y0 + h + 7), k = MG.label.length * 16 <= VW - 40 ? 4 : 3, ro = D.rounds && id !== 'penaltis' ? 'RODADA ' + (MG.i + 1) + ' DE ' + D.rounds : '';
    C.globalAlpha = .88 * a; R(0, by, VW, 44, '#0b1120'); C.globalAlpha = a; R(0, by, VW, 2, '#ffd23f'); R(0, by + 42, VW, 2, '#ffd23f');
    if (ro) str(ro, VW / 2, by + 6, '#4cc9ff', 2, 'c', C, false); str(MG.label, VW / 2, by + (ro ? 19 : 12), '#fff', k, 'c'); C.globalAlpha = 1;
  }
}
const clockW = s => mnClock(s).length * 8 - 2;

// ---------- MARCAS NO GRAMADO (visão lateral) ----------
function miniGround() {
  if (!MG) return; const id = MG.id, a0 = C.globalAlpha;
  if (id === 'dribles') {
    const W = MINI.dribles.W, xa = -41, xb = 41, x1 = wx(xa), x2 = wx(xb), y1 = wy(-W), y2 = wy(W);
    C.globalAlpha = .13; R(x1, y1, x2 - x1, y2 - y1, '#ffffff'); C.globalAlpha = .75;
    for (let x = xa; x < xb; x += 2) { R(wx(x), y1 - 1, 12, 2, '#fff'); R(wx(x), y2 - 1, 12, 2, '#fff'); }
    C.globalAlpha = 1;
    for (let x = xa; x <= xb; x += 12) for (const y of [y1, y2]) { const cx = wx(x); R(cx - 3, y - 1, 7, 2, '#ff7a1a'); R(cx - 2, y - 3, 5, 2, '#ff7a1a'); R(cx - 1, y - 6, 3, 3, '#ff7a1a'); R(cx - 2, y - 4, 5, 1, '#fff'); R(cx - 4, y, 9, 1, OUT); }
    const fx0 = wx(41) - 4, rows = Math.ceil((y2 - y1) / 4); for (let j = 0; j < rows; j++) for (let i = 0; i < 2; i++) R(fx0 + i * 4, y1 + j * 4, 4, Math.min(4, y2 - y1 - j * 4), (i + j) & 1 ? '#15151c' : '#fff');
    str('CHEGADA', wx(41), y1 - 18, MG.lap && Math.floor(time * 5) & 1 ? '#47e584' : '#fff', 2, 'c');
  } else if (id === 'passes') {
    const rx = Math.round(MINI.passes.R * PX), ry = Math.round(MINI.passes.R * PZ), cx = wx(0), cy = wy(0);
    C.globalAlpha = .07; ell(cx, cy, rx, ry, '#ffffff', true); C.globalAlpha = .55; ell(cx, cy, rx, ry, '#ffffff', false); C.globalAlpha = 1;
    const t = MG.tgt, o = ball.owner || M.ctrl;
    if (t) {
      const tx = wx(t.x), ty = wy(t.z), bob = Math.floor(time * 6) & 1, pu = 11 + (Math.floor(time * 4) % 3);
      if (o && o !== t && MG.phase === 'play') { const ox = wx(o.x), oy = wy(o.z), n = Math.max(1, Math.round(hyp(tx - ox, ty - oy) / 9)); C.globalAlpha = .6; for (let i = 1; i < n; i++) R(ox + (tx - ox) * i / n, oy + (ty - oy) * i / n, 3, 3, '#ffd23f'); C.globalAlpha = 1; }
      ell(tx, ty, pu, Math.round(pu * .55), '#ffd23f', false); ell(tx, ty, pu - 1, Math.round(pu * .55) - 1, '#ffd23f', false);
      for (let j = 0; j < 5; j++) R(tx - 4 + j, ty - 52 + bob * 2 + j, 9 - j * 2, 1, j ? '#ffd23f' : '#ffd23f'); R(tx - 5, ty - 54 + bob * 2, 11, 2, '#ffd23f');
    }
  } else if (id === 'lancamento' && MG.ln != null) {
    const x = wx(MG.ln), y1 = wy(-HZ), y2 = wy(HZ);
    C.globalAlpha = .85; for (let y = y1; y < y2; y += 8) { R(x - 1, y, 3, 4, '#ff4f7b'); } C.globalAlpha = 1;
    str('ZAGA', x - 5, Math.max(y1 + 4, 60), '#ff4f7b', 2, 'r');
  }
  C.globalAlpha = a0;
}

// ---------- EVENTOS ----------
function miniEvent(e) {
  if (!MG) return;
  if (e.type === 'mground') { if (MG.i === 0) sfx('whistle'); }
  else if (e.type === 'mgpts') { pop(e.s, e.x, e.z, '#ffd23f', 2); sfx('skill'); }
  else if (e.type === 'mgend') {
    say(e.txt, [e.sub, e.pts ? '+' + e.pts : ''].filter(Boolean).join('  '), 1.45);
    if (!/GOOO|ANGULO/.test(e.txt)) sfx(e.ok ? 'goal' : 'tackle'); if (e.ok) excite = Math.max(excite, 1.2);
  }
}

// ---------- CONTROLE (menus) ----------
function mnMove(scr, dx, dy) {
  const it = [...scr.querySelectorAll('button')].filter(b => b.offsetParent && !b.disabled); if (!it.length) return;
  const cur = it.includes(document.activeElement) ? document.activeElement : null; if (!cur) return mnFocus(it[0]);
  const a = cur.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2; let best = null, bs = 1e9;
  for (const b of it) if (b !== cur) { const r = b.getBoundingClientRect(), x = r.x + r.width / 2 - ax, y = r.y + r.height / 2 - ay, f = x * dx + y * dy; if (f < 3) continue; const s = f + (Math.abs(x * dy) + Math.abs(y * dx)) * 2.2; if (s < bs) { bs = s; best = b; } }
  if (best) mnFocus(best);
}
// devolve true quando as telas dos minigames (ou o menu com foco) usaram o controle; view.js então não faz mais nada com ele
function menuPad(g, hit) {
  const mini = mnVisible(), menu = mnEl('menu'), scr = mini || (!running && !menu.classList.contains('hidden') ? menu : null);
  const d = [g.d[0] || g.z < -.6, g.d[1] || g.z > .6, g.d[2] || g.x < -.6, g.d[3] || g.x > .6].map(Boolean), ed = d.map((v, i) => v && !mnPrev[i]); mnPrev = d;
  if (!scr) return false;
  const on = !!scr.contains(document.activeElement) && document.activeElement.tagName === 'BUTTON';
  if (!mini && !on && !ed.some(Boolean)) return false;               // menu principal: só assume depois do primeiro movimento
  if (ed[0]) mnMove(scr, 0, -1); else if (ed[1]) mnMove(scr, 0, 1); else if (ed[2]) mnMove(scr, -1, 0); else if (ed[3]) mnMove(scr, 1, 0);
  if (ed.some(Boolean)) return true;
  if (hit('J')) { const b = on ? document.activeElement : scr.querySelector('button:not([hidden])'); if (b) b.click(); return true; }
  if (hit('I')) { const b = scr.querySelector('[data-back]'); if (b) b.click(); return !!b || !!mini; }
  if (hit('ST')) { const b = scr.id === 'mpause' ? mnEl('mcont') : scr.id === 'mres' ? mnEl('ragain') : scr.id === 'minfo' ? mnEl('igo') : null; if (b) { b.click(); return true; } }
  return !!mini;
}

// ---------- LIGAÇÕES ----------
mnEl('minis').onclick = () => miniOpen();
mnEl('mback').onclick = () => mnShow('menu');
mnEl('ibk').onclick = () => miniOpen();
mnEl('igo').onclick = () => miniStart(mnId);
mnEl('idv').onclick = e => { const b = e.target.closest('button[data-d]'); if (!b) return; mnDev = b.dataset.d; mnHow(); };
mnEl('ragain').onclick = () => miniStart(MG ? MG.id : mnId);
mnEl('rnext').onclick = e => miniQuitTo(e.currentTarget.dataset.id);
mnEl('rlist').onclick = () => miniQuit();
mnEl('mcont').onclick = () => miniPause(false);
mnEl('mrest').onclick = () => miniStart(MG ? MG.id : mnId);
mnEl('mquit').onclick = () => miniQuit();
function miniQuitTo(id) { miniQuit(); miniInfo(id); }          // do resultado direto para as instruções do próximo
document.addEventListener('pointerdown', () => { for (const b of document.querySelectorAll('button.pf')) b.classList.remove('pf'); }, true);
document.addEventListener('focusout', e => e.target.classList && e.target.classList.remove('pf'), true);
addEventListener('keydown', e => {
  const s = mnVisible(); if (!s) return; const a = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
  if (a) { e.preventDefault(); mnMove(s, a[0], a[1]); mnFocus(document.activeElement.tagName === 'BUTTON' ? document.activeElement : null); }
  else if (e.code === 'Escape' && !e.repeat && !running) { const b = s.querySelector('[data-back]'); if (b) b.click(); }
});
