/* =====================================================================
   THE CLUB — ponte entre o MUNDO ABERTO (index.html, feito pelo amigo do João) e o jogo.
   O index.html fica quase igual ao do amigo: tudo do The Club mora aqui e no theclub.css,
   assim dá pra trocar o index.html por uma versão nova dele e só colar as 2 linhas do fim.

   Conversa com a tela Vida (window.parent):
     mundo → site  {type:'theclub:req', id, op, args}   op: lugar | cassino | poker | treino | comprar | usar
     site  → mundo {type:'theclub:res', id, ok, data, msg}
     site  → mundo {type:'theclub:dados', d}            d = mundo_status() do banco
     site  → mundo {type:'theclub:toast', msg}
   ===================================================================== */
(() => {
  'use strict';
  const TOP = window.parent !== window ? window.parent : null;
  document.documentElement.classList.add('tc');

  // ---------------- ids do The Club ↔ ids da cidade ----------------
  const OUR2W = { apartamento: 'apto', casa: 'quintal', casa_praia: 'praia', seda: 'sedan', esportivo: 'sport', importado: 'lux',
    jaqueta: 'couro', praia_grife: 'kit_praia', smoking_ouro: 'smoking_dourado', agasalho: 'treino' };
  const W2OUR = Object.fromEntries(Object.entries(OUR2W).map(([a, b]) => [b, a]));
  const toW = (id) => OUR2W[id] || id;
  const toO = (id) => W2OUR[id] || id;
  const OCC = { Clube: 'treino', Terno: 'social', Festa: 'festa', Praia: 'praia', Cassino: 'cassino' };
  const HOUSE_TIER = ['kitnet', 'loft', 'apto', 'sobrado', 'quintal', 'sitio', 'praia', 'cobertura', 'fazenda', 'mansao', 'ilha'];
  // aparência do personagem do The Club (src/lib/game/pixel.ts)
  const SKINS = ['#ffdcb8', '#f3c48c', '#e0a96a', '#c68642', '#8d5524', '#5a3519'];
  const HAIR = ['#17151c', '#3b2314', '#6b4423', '#b5874d', '#ecc879', '#c1442e', '#d8d8de', '#f4ecc8', '#f06aa8', '#3f7fe0', '#3fae6a'];
  const STYLE = { curto: 'short', espetado: 'short', topete: 'short', raspado: 'buzz', moicano: 'buzz', afro: 'afro', cacheado: 'afro', longo: 'long', careca: 'bald',
    degrade: 'buzz', risca: 'buzz', lado: 'short', franja: 'short', reto: 'flat', black_alto: 'flat', dreads: 'dread', trancas: 'dread', coque: 'bun', rabo: 'tail', mullet: 'long', ondulado: 'long' };
  const PLACE_NAME = { futevolei: 'Futevôlei', treino_cedo: 'Treino cedo', pagode: 'Pagode', balada: 'The Club Nights', vip: 'Club Palace', cassino: 'Cassino', nada: 'Descanso' };
  const CASINO = new Set(['poker', 'blackjack', 'slots']);

  const brl = (v) => { const a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1e6) return `${s}R$ ${(a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
    if (a >= 1e4) return `${s}R$ ${Math.round(a / 1e3).toLocaleString('pt-BR')} mil`;
    return `${s}R$ ${Math.round(a).toLocaleString('pt-BR')}`; };

  let D = null;          // último mundo_status()
  let money = 0;         // dinheiro confirmado pelo banco
  let inflight = false;  // uma jogada do cassino está a caminho do banco
  let fichasOk = false;  // fichas já acompanham o dinheiro
  let catalog = {};      // id do The Club → item da loja
  let first = true;
  let synced = null;     // o que o banco já sabe que você está usando

  // antes dos dados chegarem: nada de "modo teste" nem bicicleta de mentira
  PROFILE = Object.assign({}, PROFILE, { modoTeste: false, veiculos: [], acessorios: [], casa: null,
    usando: Object.assign({}, PROFILE.usando, { veiculo: null, acessorios: [] }) });

  // ---------------- pedidos pro site ----------------
  let seq = 0; const waits = {};
  function req(op, args) {
    return new Promise((res, rej) => {
      if (!TOP) { rej(new Error('Abra a cidade pelo The Club (Vida)')); return; }
      const id = ++seq; waits[id] = { res, rej };
      TOP.postMessage({ type: 'theclub:req', id, op, args }, location.origin);
      setTimeout(() => { if (waits[id] && op !== 'lugar') { delete waits[id]; rej(new Error('O The Club não respondeu')); } }, 20000);
    });
  }
  window.TheClubReq = req;   // usado pela mesa de pôquer entre amigos (poker-amigos.js)
  addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    const m = e.data; if (!m || typeof m !== 'object') return;
    if (m.type === 'theclub:res') { const w = waits[m.id]; if (!w) return; delete waits[m.id]; m.ok ? w.res(m.data) : w.rej(new Error(m.msg || 'Não deu certo')); }
    else if (m.type === 'theclub:dados') aplicar(m.d);
    else if (m.type === 'theclub:toast') toast(m.msg);
    else if (m.type === 'theclub:soltar') soltarControles();
  });
  // o perfil só vem do The Club
  window.TheClubMundo.setProfile = () => {};

  // ---------------- dados do banco → cidade ----------------
  function aplicar(d) {
    if (document.getElementById('loading')) { setTimeout(() => aplicar(d), 60); return; }   // cidade ainda montando
    D = d; window.TheClubEu = d.me.id;
    // cassino: o que você apostou/ganhou e o banco ainda não sabe NÃO pode ser apagado por dados novos do banco
    // (antes cada atualização devolvia a aposta e a perda/ganho sumia)
    let fichasNovas = PROFILE.fichas;
    if (!inflight) {
      const pend = fichasOk ? (PROFILE.fichas || 0) - money : 0;
      money = d.me.money; fichasNovas = money + pend; fichasOk = true;
    }
    if (ctArte) pintarCt();
    if (INICIO_CT && !ctFeito) setTimeout(entrarNoCt, 0);
    catalog = Object.fromEntries((d.catalogo || []).map((i) => [i.id, i]));
    // seu boneco
    const ap = d.me.appearance || {};
    const sk = SKINS[ap.skin ?? 1] || SKINS[1], hc = HAIR[ap.hairColor ?? 0] || HAIR[0];
    Object.assign(PLAYER_LOOK, { skin: sk, skinD: shade(sk, -0.16), hair: hc, hairD: shade(hc, -0.3), hairL: shade(hc, 0.25), style: STYLE[ap.hair] || 'short' });
    // uniforme nas cores do seu clube
    const col = d.club && d.club.colors;
    if (col) Object.assign(OUTFITS.treino, { nome: 'Uniforme do ' + (d.club.short || 'clube'), c: col.primary, cD: shade(col.primary, -0.2), collar: col.secondary || '#ffffff' });
    // o que você tem
    const items = new Set(d.items || []);
    const has = (ourId) => items.has(ourId) || (catalog[ourId] && catalog[ourId].price === 0);
    const roupas = Object.keys(OUTFITS).filter((w) => has(toO(w)));
    const veiculos = Object.keys(VEH).filter((w) => items.has(toO(w)));
    const acessorios = Object.keys(ACCS).filter((w) => items.has(w));
    const casas = Object.keys(HOUSES).filter((w) => items.has(toO(w)));
    const wr = d.me.wardrobe || {};
    const casa = wr.casa && casas.includes(toW(wr.casa)) ? toW(wr.casa) : casas.sort((a, b) => HOUSE_TIER.indexOf(b) - HOUSE_TIER.indexOf(a))[0] || null;
    const prev = PROFILE.usando || {};
    const roupa = roupas.includes(prev.roupa) ? prev.roupa : 'treino';
    const veiculo = wr.veiculo !== undefined ? (veiculos.includes(toW(wr.veiculo)) ? toW(wr.veiculo) : null) : (veiculos[veiculos.length - 1] || null);
    const acc = String(wr.acessorios || '').split(',').filter((a) => acessorios.includes(a));
    const oldVeh = PROFILE.usando && PROFILE.usando.veiculo;
    PROFILE = Object.assign({}, PROFILE, { nome: d.me.nickname, casa, veiculos, roupas, acessorios, modoTeste: false, fichas: fichasNovas,
      recordes: PROFILE.recordes || {}, amigos: d.amigos || [], usando: { roupa, acessorios: acc, veiculo } });
    synced = snap();
    origSave();
    refreshPlayer();
    // carro: tira o que você não tem; entrega o seu na primeira vez ou quando trocou
    if (myVeh && !teste && !veiculos.includes(myVeh.type)) { if (player.inVeh) { player.inVeh = null; } myVeh = null; }
    if (veiculo && !player.inVeh && (first ? !myVeh : veiculo !== oldVeh)) deliverVehicle(veiculo, false);
    if (!veiculo && oldVeh && myVeh && !player.inVeh && !first) myVeh = null;   // deixou o carro em casa
    first = false;
    hudDraw();
    if (menuOpen()) renderMenu();
  }

  const snap = () => ({ roupa: PROFILE.usando.roupa, veiculo: PROFILE.usando.veiculo || '', acc: (PROFILE.usando.acessorios || []).slice().sort().join(','), casa: PROFILE.casa || '' });
  // cada vez que a cidade salva o perfil, conta pro banco o que mudou
  const origSave = saveProfile;
  saveProfile = function () {
    origSave();
    if (!D || !synced) return;
    const now = snap(), was = synced; synced = now;
    const fail = (e) => toast(e.message);
    if (now.roupa !== was.roupa && OUTFITS[now.roupa]) {
      const o = OUTFITS[now.roupa];
      D.me.wardrobe = Object.assign({}, D.me.wardrobe, { [OCC[o.cat]]: toO(now.roupa) });
      req('usar', { kind: 'roupa', occasion: OCC[o.cat], item: toO(now.roupa) }).catch(fail);
      refreshPlayer();
    }
    if (now.veiculo !== was.veiculo) req('usar', { kind: 'veiculo', value: now.veiculo ? toO(now.veiculo) : '' }).catch(fail);
    if (now.acc !== was.acc) req('usar', { kind: 'acessorios', value: now.acc }).catch(fail);
    if (now.casa !== was.casa && now.casa) req('usar', { kind: 'casa', value: toO(now.casa) }).catch(fail);
  };

  // ---------------- HUD do The Club ----------------
  const hud = document.createElement('div'); hud.id = 'tcHud'; $('topL').appendChild(hud);
  const bar = (l, v, c) => `<div class="tcBar"><b>${l}</b><i><s style="width:${Math.max(0, Math.min(100, v))}%;background:${c}"></s></i><em>${v}</em></div>`;
  const dayTxt = (slot) => slot ? (PLACE_NAME[slot.action === 'festa' ? slot.data && slot.data.place : slot.action] || PLACE_NAME[slot.data && slot.data.place] || 'Feito') : 'Livre';
  function dateLabel(iso) {
    if (!iso) return '';
    const [y, m, dd] = iso.split('-').map(Number); const dt = new Date(y, m - 1, dd);
    return dt.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
  }
  function hudDraw() {
    if (!D) { hud.innerHTML = '<div class="tcMoney">…</div>'; return; }
    const m = D.me;
    hud.innerHTML = `<div class="tcMoney"><span>${brl(money)}</span><small>${dateLabel(D.day)}</small></div>`
      + `<div class="tcBars">${bar('CON', m.condition, m.condition < 50 ? '#ff4f7b' : '#47e584')}${bar('MOR', m.morale, '#ffd23f')}${bar('POP', m.popularity, '#b07cf7')}</div>`
      + `<div class="tcDay"><span class="${D.manha ? 'on' : ''}">MANHÃ <b>${dayTxt(D.manha)}</b></span><span class="${D.noite ? 'on' : ''}">NOITE <b>${dayTxt(D.noite)}</b></span></div>`
      + (D.match_soon ? '<div class="tcWarn">JOGO CHEGANDO</div>' : '');
    placeMini();
  }
  // no celular o minimapa fica embaixo do HUD
  function placeMini() {
    if (!document.body.classList.contains('touch')) return;
    const r = $('topL').getBoundingClientRect();
    $('miniWrap').style.top = Math.round(r.bottom + 14) + 'px';
  }
  addEventListener('resize', placeMini);
  hudDraw();

  // ---------------- toque: joystick nunca fica preso ----------------
  // Se o dedo sai da cidade (janela do site por cima, troca de app, tela cheia), a cidade não recebe o "soltou"
  // e o boneco andava sozinho. Solta tudo nesses casos.
  function soltarControles() {
    try { joy.on = false; joy.x = 0; joy.y = 0; } catch (_) {}
    try { touchRun = false; } catch (_) {}
    keys.clear();
    const st = $('stick'); if (st) st.style.display = 'none';
  }
  addEventListener('blur', soltarControles);
  addEventListener('pagehide', soltarControles);
  document.addEventListener('visibilitychange', () => { if (document.hidden) soltarControles(); });
  // no toque, levantar qualquer dedo conta como "sair": só o dedo do direcional solta o direcional (USAR e CORRER cuidam do próprio dedo)
  const soltarPonteiro = (e) => {
    if (e.pointerType !== 'touch') { soltarControles(); return; }
    if (e.pointerId !== joy.id) return;
    joy.on = false; joy.x = 0; joy.y = 0; const st = $('stick'); if (st) st.style.display = 'none';
  };
  document.addEventListener('pointerleave', soltarPonteiro);
  addEventListener('pointercancel', soltarPonteiro);
  document.addEventListener('fullscreenchange', soltarControles);

  // ---------------- lugares: manhã e noite contam no The Club ----------------
  let asking = false;
  let teste = null;   // test drive da AutoClub em andamento
  const origDo = doInteract;
  doInteract = function (it) {
    if (it && it.ct) { soltarControles(); try { parent.postMessage({ type: 'theclub:ct', href: it.ct }, location.origin); } catch (_) {} return; }
    if (it && it.kind === 'place' && it.id === 'treino') { entrarPeloPortao(); return; }
    if (it && it.cedo) { chegarCedo(); return; }
    if (it && it.craque) { abrirPapo(it.craque); return; }
    if (it && it.kind === 'place' && it.id === 'vip') { enterInterior('palace', { x: it.x, y: it.y + 10 }); return; }   // o lobby do Club Palace é aberto; a festa é no elevador
    if (it && it.kind === 'place' && it.id === 'autoclub') { enterInterior('autoclub', { x: it.x, y: it.y + 10 }); return; }   // loja: não gasta a manhã nem a noite
    if (it && it.loja) { abrirLoja(it.modelo); return; }
    if (it && it.kind === 'exit' && teste && Math.abs(teste.carro.speed) <= 30) { encerrarTeste(); return; }   // desceu do carro: acabou o test drive
    if (it && it.kind === 'elevador' && it.to === 'vip') { subirPraFesta(); return; }
    if (it && it.kind === 'place') { lugar(it); return; }
    if (it && it.kind === 'house' && casaBase() !== it.id) { toast(`${HOUSES[it.id].nome}: compre no app ClubHome do celular`); return; }
    if (it && it.garagem) { delete intCache.garagem; enterInterior('garagem', INT && INT.ret ? INT.ret : { x: player.x, y: player.y }); return; }   // garagem é montada de novo: os carros mudam
    if (it && it.carro) { const id = it.carro; PROFILE.usando.veiculo = id; saveProfile(); exitInterior(); setTimeout(() => deliverVehicle(id, true), 450); return; }
    return origDo(it);
  };
  async function lugar(it) {
    if (window.NATAL && it.id === 'praia') { toast('❄️ A praia está coberta de neve. O futevôlei volta dia 26!'); return; }
    const cedo = foraDeHora(it.id); if (cedo) { toast(cedo); return; }
    if (asking) return; asking = true; soltarControles();
    try {
      const r = await req('lugar', { place: it.id });
      if (r && r.entrar && it.id !== 'praia') enterInterior(it.id === 'treino' ? 'ct' : it.id, { x: it.x, y: it.y + 10 });   // porta do CT leva pro CT inteiro
    } catch (e) { toast(e.message); }
    finally { asking = false; soltarControles(); }
  }

  async function subirPraFesta() {   // o elevador do lobby leva pra Festa VIP na cobertura
    const cedo = foraDeHora('vip'); if (cedo) { toast(cedo); return; }
    if (asking) return; asking = true; soltarControles();
    try { const r = await req('lugar', { place: 'vip' }); if (r && r.entrar) rideElevator('vip'); }
    catch (e) { toast(e.message); }
    finally { asking = false; soltarControles(); }
  }

  async function chegarCedo() {
    if (D && D.manha) { toast('Sua manhã de hoje já foi'); return; }
    const tarde = foraDeHora('praia'); if (tarde) { toast('Agora é tarde pra chegar cedo: já passou da hora'); return; }
    soltarControles();
    try { await req('lugar', { place: 'treino' }); } catch (e) { toast(e.message); }
    soltarControles();
  }

  // ---------------- minijogos ----------------
  const origStart = startMinigame;
  startMinigame = function (id) {
    soltarControles();
    if (CASINO.has(id)) {
      if (!D || !D.noite || D.noite.action !== 'cassino') { toast('O cassino é a sua noite: entre pela porta do cassino'); return; }
      if (money < 10) { toast('Você está sem dinheiro pra apostar'); return; }
      PROFILE.fichas = money;
    }
    if (id === 'treino' && D) {
      if (D.me.career === 'treinador') { toast('Treinador não bate falta: ele comanda o treino'); return; }
      if (D.treino.today >= D.treino.limit) toast(`Você já treinou ${D.treino.limit}x hoje: esse não vale XP`);
    }
    origStart(id);
    if (MG && CASINO.has(id) && MG.wallet) MG.wallet = () => brl(PROFILE.fichas);
  };
  const origReport = mgReport;
  mgReport = function (id, data) {
    origReport(id, data);
    if (CASINO.has(id)) cassinoSync(id);
    else if (id === 'treino' && D && D.treino.today < D.treino.limit && D.me.career !== 'treinador') {
      req('treino', { gols: data.gols, pontos: data.pontos })
        .then((r) => toast(`Treino de faltas: +${r.xp_gained} XP${r.level_ups ? ' • SUBIU DE NÍVEL!' : ''}`))
        .catch((e) => toast(e.message));
    }
  };
  const origEnd = endMinigame;
  endMinigame = function () { const id = MG && MG.id; origEnd(); if (CASINO.has(id)) cassinoSync(id); };
  // as fichas são o seu dinheiro: manda a diferença pro banco, uma de cada vez
  let line = Promise.resolve();
  function cassinoSync(game) {
    line = line.then(async () => {
      const base = money, delta = Math.round((PROFILE.fichas || 0) - base);
      if (!delta) return;
      inflight = true;
      try {
        const r = await req('cassino', { game, delta });
        const extra = (PROFILE.fichas || 0) - (base + delta);   // o que você mexeu enquanto a jogada viajava (nova aposta)
        money = r.money; PROFILE.fichas = money + extra;
        if (r.clamped) toast(delta > 0 ? 'Limite de ganho da noite: o cassino não paga mais hoje' : 'Você só perde o que tem');
        for (const m of r.msgs || []) toast(m);
      } catch (e) {
        toast(e.message);
        PROFILE.fichas = money + ((PROFILE.fichas || 0) - (base + delta));   // desfaz só esta jogada
      } finally { inflight = false; }
      hudDraw();
    });
  }

  // ---------------- menu (Tab): compra de verdade, preços do The Club ----------------
  const NAME = {};
  for (const [id, o] of Object.entries(OUTFITS)) NAME[o.nome] = id;
  for (const [id, a] of Object.entries(ACCS)) NAME[a.nome] = id;
  for (const [id, v] of Object.entries(VEH)) NAME[v.nome] = id;
  for (const [id, h] of Object.entries(HOUSES)) NAME[h.nome] = id;
  const origCard = card;
  card = function (canvas, n, s, state, onUse, price) {
    const wid = NAME[String(n).replace(/ · sua$/, '')] || (n.startsWith('Uniforme do') ? 'treino' : null);
    const our = wid && toO(wid), it = our && catalog[our];
    const isHouse = wid && HOUSES[wid] && !OUTFITS[wid];
    const owned = it && (it.price === 0 || (D && D.items.includes(our)));
    if (state === 'locked' && owned) state = 'own';
    if (it) price = it.price ? brl(it.price) : 'Grátis';
    if (state !== 'locked' || !it) {
      const el = origCard(canvas, n, s, state, onUse, price);
      if (isHouse && state === 'own') { const b = el.querySelector('.btn'); if (b) b.textContent = 'Morar aqui'; }
      return el;
    }
    // casa que não é sua: a compra agora é no app ClubHome do celular
    if (isHouse) {
      const el = origCard(canvas, n, s, 'own', onUse, price), b = el.querySelector('.btn');
      if (b) { b.className = 'btn gold'; b.textContent = 'Comprar no ClubHome'; b.onclick = () => { closeAll(); openPhone(); setTimeout(() => abrirApp('clubhome'), 150); }; }
      return el;
    }
    // não tem: botão de comprar (2 toques pra confirmar)
    const el = origCard(canvas, n, s, 'own', onUse, price);
    const b = el.querySelector('.btn');
    const pode = money >= it.price;
    b.className = 'btn gold'; b.textContent = `Comprar · ${brl(it.price)}`; b.disabled = !pode;
    if (!pode) b.title = `Faltam ${brl(it.price - money)}`;
    let armed = 0;
    b.onclick = async () => {
      if (!armed) { armed = setTimeout(() => { armed = 0; b.textContent = `Comprar · ${brl(it.price)}`; }, 3000); b.textContent = 'Confirmar compra?'; return; }
      clearTimeout(armed); b.disabled = true; b.textContent = 'Comprando…';
      try { await req('comprar', { item: our }); toast(`Comprou: ${it.name}!`); }
      catch (e) { toast(e.message); b.disabled = false; b.textContent = `Comprar · ${brl(it.price)}`; armed = 0; }
    };
    return el;
  };
  const origMenu = renderMenu;
  renderMenu = function () {
    origMenu();
    const head = document.querySelector('#menuHead h2'); if (head && D) head.innerHTML = `THE CLUB <small>${brl(money)}</small>`;
    if (curTab !== 'mundo') return;
    const body = $('menuBody');
    const mt = $('mt'); if (mt) { const row = mt.closest('.row'); const sec = row && row.previousElementSibling; row && row.remove(); if (sec && sec.classList.contains('sec')) sec.remove(); }
    const rst = $('rst'); if (rst) rst.remove();
    body.querySelectorAll('.sec').forEach((s) => { if (/Integra/.test(s.textContent)) { s.nextElementSibling && s.nextElementSibling.remove(); s.remove(); } });
  };

  // ---------------- CT do clube: mapa próprio, no mesmo pixel art da cidade ----------------
  // Mesmo CT do site (campo, academia, vestiário, diretoria, ala médica, imprensa), agora andando.
  // Cada porta abre a página daquele prédio por cima (theclub:ct). Portão de baixo = rua.
  function ctCores() {
    const c = D && D.club && D.club.colors;
    return [(c && (c.primary || c[0])) || '#2fa35a', (c && (c.secondary || c[1])) || '#ffffff'];
  }
  const CT_F = { x: 224, y: 44, w: 320, h: 152 };
  const CT_PLACAR = { x: 324, y: 238 };
  function ctPredios(c1) {
    return [
      { nome: 'ACADEMIA', title: '🏋️ Academia', label: 'Entrar: força e alongamento', href: '/jogo/ct/treino', x: 24, by: 262, W: 192, H: 96, roof: '#b4473a', wall: '#ece6da', tex: 'brick', door: '#7a4a2a' },
      { nome: 'VESTIARIO', title: '👕 Vestiário', label: 'Entrar: escalação, camisas e resenha', href: '/jogo/ct/vestiario', x: 556, by: 262, W: 188, H: 96, roof: '#2f6fd6', wall: '#f4f4f4', tex: 'siding', door: '#245ab0' },
      { nome: 'DIRETORIA', title: '💼 Diretoria', label: 'Entrar: pedidos, cofre, salários e obras', href: '/jogo/ct/gestao', x: 296, by: 424, W: 176, H: 104, roof: c1, wall: '#f4efe6', tex: 'stone', door: '#5a3a22', crest: 1 },
      { nome: 'ALA MEDICA', title: '🩺 Ala médica', label: 'Entrar: tratamento e recuperação', href: '/jogo/ct/medico', x: 30, by: 432, W: 184, H: 92, roof: '#d8dee4', wall: '#ffffff', tex: 'plain', door: '#4a78c4', cross: 1 },
      { nome: 'IMPRENSA', title: '🎙️ Imprensa', label: 'Entrar: campanhas, patrocínio e TV', href: '/jogo/ct/imprensa', x: 556, by: 432, W: 184, H: 92, roof: '#4a5568', wall: '#dfe6ee', tex: 'plain', door: '#2a2e36', antena: 1 },
    ];
  }
  function ctLinhas(g, x, y, w, h) { rect(g, '#f4f4f4', x, y, w, 2); rect(g, '#f4f4f4', x, y + h - 2, w, 2); rect(g, '#f4f4f4', x, y, 2, h); rect(g, '#f4f4f4', x + w - 2, y, 2, h); }
  SCENES.ct = function () {
    const r = mulberry(4242); const [c1, c2] = ctCores();
    const nome = (D && D.club && (D.club.short || D.club.name)) || 'clube';
    const S = mkRoom({ id: 'ct', name: 'CT do ' + nome, sub: 'Ande e entre nos prédios pela porta', w: 48, h: 31, wallH: 1, floor: 'grass', f1: '#4f9a43', side: '#2e5a26', outdoor: 1, mat: '#8a8f98' });
    const g = S.g, W = S.W, H = S.H;
    // cerca viva no fundo
    rect(g, '#2e6a2a', 0, 0, W, 16); for (let x = -4; x < W + 8; x += 12) { disc(g, x, 12, 8, '#2f7a34'); disc(g, x + 5, 9, 5, '#3c8f3d'); }
    // caminhos
    const via = (x, y, w, h) => paintFloor(g, x, y, w, h, 'concrete', '#cfcac0');
    via(6, 270, W - 12, 22); via(6, 440, W - 12, 22); via(374, 196, 20, 76); via(374, 460, 20, H - 460);
    via(240, 290, 20, 152); via(508, 290, 20, 152);
    // arquibancada + campo
    for (let i = 0; i < 3; i++) { rect(g, '#8a8f98', CT_F.x, 20 + i * 7, CT_F.w, 6); for (let x = CT_F.x + 2; x < CT_F.x + CT_F.w - 2; x += 5) rect(g, (x / 5 + i) % 3 ? c1 : c2, x, 21 + i * 7, 3, 3); }
    rect(g, '#5a5e66', CT_F.x, 40, CT_F.w, 4);
    S.block(CT_F.x, 16, CT_F.w, 24);   // arquibancada
    for (let x = 0; x < CT_F.w; x += 20) rect(g, (x / 20) % 2 ? '#3a9a48' : '#45a853', CT_F.x + x, CT_F.y, Math.min(20, CT_F.w - x), CT_F.h);
    const mx = CT_F.x + CT_F.w / 2, my = CT_F.y + CT_F.h / 2;
    ctLinhas(g, CT_F.x + 6, CT_F.y + 6, CT_F.w - 12, CT_F.h - 12); rect(g, '#f4f4f4', mx - 1, CT_F.y + 6, 2, CT_F.h - 12);
    for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2; rect(g, '#f4f4f4', Math.round(mx + Math.cos(t) * 24) - 1, Math.round(my + Math.sin(t) * 24) - 1, 2, 2); }
    disc(g, mx, my, 2, '#f4f4f4');
    ctLinhas(g, CT_F.x + 6, my - 40, 52, 80); ctLinhas(g, CT_F.x + CT_F.w - 58, my - 40, 52, 80);
    disc(g, CT_F.x + 44, my, 2, '#f4f4f4'); disc(g, CT_F.x + CT_F.w - 44, my, 2, '#f4f4f4');
    // gols de lado: a boca na linha de fundo, virada pro campo, e a rede pra fora
    S.put(golVazado(-1), CT_F.x - 6, my + 22, 0); S.put(golVazado(1), CT_F.x + CT_F.w - 10, my + 22, 0);
    S.block(CT_F.x - 4, my - 22, 10, 44); S.block(CT_F.x + CT_F.w - 6, my - 22, 10, 44);
    // placar
    S.block(CT_PLACAR.x - 26, 200, 52, 24);
    rect(g, '#3a3f48', CT_PLACAR.x - 2, 222, 4, 14); rect(g, '#111', CT_PLACAR.x - 26, 200, 52, 24); rect(g, '#1d1e22', CT_PLACAR.x - 24, 202, 48, 20);
    ptext(g, 'JOGOS', CT_PLACAR.x - textW('JOGOS') / 2, 205, '#47e584'); ptext(g, '0 X 0', CT_PLACAR.x - textW('0 X 0') / 2, 214, '#ffd23f');
    // bandeira do clube
    rect(g, '#cfd4dc', 204, 28, 2, 60); S.block(204, 76, 4, 12); rect(g, c1, 206, 30, 20, 7); rect(g, c2, 206, 37, 20, 6);
    // prédios
    for (const p of ctPredios(c1)) {
      const rh = Math.round(p.H * 0.27), sw = textW(p.nome) + 14, wins = [];
      for (let x = 12; x + 18 < p.W - 8; x += 30) if (Math.abs(x + 9 - p.W / 2) > 22) wins.push([x, rh + 16, 18, 14]);
      const spr = makeHouse({ W: p.W, H: p.H, roofH: rh, roofType: 'flat', roof: p.roof, wall: p.wall, tex: p.tex, wins, doorW: 20, doorH: 24, door: p.door,
        sign: { t: p.nome, x: (p.W - sw) >> 1, y: rh + 2, w: sw, bg: '#111a2c', fg: '#ffd23f', glow: '#ffd23f' },
        extra: (gg) => {
          if (p.cross) { rect(gg, '#e23b3b', p.W - 26, 4, 6, 16); rect(gg, '#e23b3b', p.W - 31, 9, 16, 6); }
          if (p.crest) wCrest(gg, 10, 4);
          if (p.antena) { rect(gg, '#9aa3b2', p.W - 20, 0, 2, 14); rect(gg, '#e23b3b', p.W - 21, 0, 4, 3); }
        } });
      S.put(spr.day, p.x, p.by, p.H);   // prédio inteiro é parede (não dá pra passar por trás do telhado)
      const dx = p.x + p.W / 2;
      S.act(dx, p.by + 10, 'flavor', { title: p.title, label: p.label, ct: p.href });
      S.light(dx, p.by, 50, '#ffe3a0');
    }
    S.act(CT_PLACAR.x, CT_PLACAR.y, 'flavor', { title: '🏟️ Campo', label: 'Ver jogos e partidas', ct: '/jogo/partidas' });
    S.act(120, 224, 'flavor', { title: '⏰ Chegar cedo', label: 'Treino extra antes de todo mundo (usa a manhã)', cedo: 1 });
    rect(g, '#3a3f48', 119, 208, 3, 16); rect(g, '#111', 104, 198, 33, 12); ptext(g, '07:00', 121 - textW('07:00') / 2, 202, '#ffd23f'); S.block(104, 198, 33, 26);
    // árvores e postes
    for (const [x, by, k] of [[20, 80, 'round'], [92, 66, 'pine'], [150, 108, 'round'], [44, 150, 'bush'], [600, 70, 'round'], [676, 96, 'pine'], [730, 60, 'round'], [640, 150, 'bush'],
      [230, 250, 'bush'], [520, 250, 'bush'], [14, 488, 'round'], [740, 488, 'round'], [280, 490, 'bush'], [480, 490, 'bush']]) S.put(makeTree(x + by, k), x, by, 6);
    for (const x of [120, 300, 460, 660]) S.put(makeLamp(), x, 270, 4);
    // gente no CT (uniforme do clube)
    const jog = () => { const l = randLook(r, 'player'); l.outfit = Object.assign({}, l.outfit, { c: c1, cD: shade(c1, -.2), collar: c2 }); return l; };
    for (const [x, y, d] of [[396, 60, 1], [318, 136, 2], [424, 186, 1], [340, 186, 2], [520, 150, 1]]) S.npc(x, y, d, 'stand', jog());
    const gk2 = randLook(r, 'player'); gk2.outfit = Object.assign({}, gk2.outfit, { c: '#2fd0e0', cD: '#1a9aa8', collar: '#111' });
    S.npc(CT_F.x + 20, my - 4, 2, 'stand', gk2, { turnT: 1e9 });
    const gk = randLook(r, 'player'); gk.outfit = Object.assign({}, gk.outfit, { c: '#f2a33a', cD: '#c07a20', collar: '#111' });
    S.npc(CT_F.x + CT_F.w - 22, my + 4, 1, 'stand', gk, { turnT: 1e9 });
    const tec = randLook(r, 'city'); tec.outfit = { top: 'jacket', c: '#1d1e22', cD: '#111', inner: c1, pants: '#1d1e22', pantsD: '#111', len: 'long', shoes: '#f4f4f4' };
    S.npc(214, 160, 1, 'stand', tec, { turnT: 1e9 });
    S.npc(640, 452, 0, 'stand', randLook(r, 'city'));
    S.npc(130, 452, 0, 'stand', randLook(r, 'city'));
    // ---- áreas de treino no gramado: cada uma é um treino ----
    const placa = (t, x, y) => { const w = textW(t) + 6; rect(g, '#111a2c', x - (w >> 1), y, w, 9); rect(g, '#ffd23f', x - (w >> 1), y + 8, w, 1); ptext(g, t, x - (w >> 1) + 3, y + 2, '#ffd23f'); };
    const cone = (x, y) => { rect(g, '#ff7a1a', x - 1, y - 5, 2, 2); rect(g, '#ff7a1a', x - 2, y - 3, 4, 2); rect(g, '#f4f4f4', x - 2, y - 2, 4, 1); rect(g, '#d85a10', x - 3, y - 1, 6, 2); };
    // dribles: zigue-zague de cones
    for (let i = 0; i < 6; i++) cone(332 + i * 12, 60 + (i % 2) * 10);
    placa('DRIBLE', 350, 48);
    // defesa: manequins (sólidos)
    const manequim = (() => { const [c, gg] = cv(10, 24); rect(gg, '#ffd23f', 2, 2, 6, 6); rect(gg, '#2f6fd6', 1, 8, 8, 10); rect(gg, '#ffd23f', 1, 11, 8, 2); rect(gg, '#555', 4, 18, 2, 4); rect(gg, '#333', 2, 22, 6, 2); outline(c, '#15171c'); return c; })();
    for (const x of [430, 448, 466]) S.put(manequim, x, 66, 4);
    placa('DEFESA', 452, 48);
    // passes: arcos no chão
    for (const [x, y, c] of [[350, 176, '#ff4f7b'], [384, 184, '#ffd23f'], [418, 176, '#47e584']]) { for (let a = 0; a < 24; a++) { const t = a / 24 * Math.PI * 2; rect(g, c, Math.round(x + Math.cos(t) * 7), Math.round(y + Math.sin(t) * 3), 1, 1); } }
    placa('PASSE', 384, 156);
    // goleiro: bolas do lado da trave esquerda
    S.deco(BALL, CT_F.x + 10, my + 28, my + 32); S.deco(BALL, CT_F.x + 16, my + 32, my + 36); S.deco(BALL, CT_F.x + 6, my + 34, my + 38);
    placa('GOLEIRO', CT_F.x + 30, my + 40);
    placa('FINALIZACAO', CT_F.x + 66, my - 34);
    placa('PENALTI', CT_F.x + CT_F.w - 44, my - 34);
    placa('FALTA', CT_F.x + CT_F.w - 70, my + 40);
    // personal no meio do campo: é com ele que se aprende outra posição
    const pers = randLook(r, 'player'); pers.style = 'short'; pers.outfit = { top: 'tank', c: '#ff7a1a', cD: '#d85a10', pants: '#1d1e22', pantsD: '#111', len: 'short', socks: '#f4f4f4', shoes: '#f4f4f4', hat: { t: 'cap', c: '#1d1e22', d: '#111' } };
    S.npc(mx, my + 6, 0, 'stand', pers, { turnT: 1e9 });
    placa('PERSONAL', mx, my - 36);
    S.act(mx, my + 14, 'flavor', { title: '🎓 Personal', label: 'Treinar outra posição', ct: '/jogo/ct/treino?tipo=posicao' });
    for (const a of CT_AREAS) S.act(a.x, a.y, 'flavor', { title: a.title, label: a.label, ct: '/jogo/ct/treino?tipo=' + a.tipo });
    S.light(mx, my, 160, '#fff6d8');
    return S;
  };
  // cada área do campo = um treino (abre a tela daquele treino)
  const CT_AREAS = [
    { tipo: 'dribles', x: 362, y: 80, title: '🔶 Dribles', label: 'Treinar dribles nos cones' },
    { tipo: 'defesa', x: 448, y: 80, title: '🛡️ Defesa', label: 'Treinar defesa nos manequins' },
    { tipo: 'passes', x: 384, y: 172, title: '🎯 Passes', label: 'Treinar passes nos arcos' },
    { tipo: 'goleiro', x: CT_F.x + 26, y: CT_F.y + CT_F.h / 2 + 30, title: '🧤 Goleiro', label: 'Treinar no gol' },
    { tipo: 'penaltis', x: CT_F.x + CT_F.w - 44, y: CT_F.y + CT_F.h / 2 - 14, title: '⚪ Pênaltis', label: 'Bater pênaltis (igual na partida)' },
    { tipo: 'finalizacao', x: CT_F.x + 66, y: CT_F.y + CT_F.h / 2 - 14, title: '⚽ Finalização', label: 'Treinar finalização' },
  ];
  GAMESPOTS.ct = () => [[CT_F.x + CT_F.w - 70, CT_F.y + CT_F.h / 2 + 30, 'treino', '🥅 Cobrança de falta', 'Treinar só faltas']];
  // /jogo/ct abre a cidade já dentro do CT
  const INICIO_CT = new URLSearchParams(location.search).get('inicio') === 'ct';
  let ctFeito = false;
  function entrarNoCt() {
    if (!INICIO_CT || ctFeito || INT || player.inVeh) return;
    const it = interacts.find((i) => i.kind === 'place' && i.id === 'treino');
    if (!it) return;
    ctFeito = true; player.x = it.x; player.y = it.y + 10; camX = player.x; camY = player.y;
    enterInterior('ct', { x: it.x, y: it.y + 10 });
  }

  // ---------------- móveis: mesa, caça-níquel e cama não dá pra atravessar ----------------
  // O jogo só travava o "pé" do móvel (em quadrados de 16px). Aqui vale o contorno do desenho, ponto a ponto.
  const origMkRoom = mkRoom;
  mkRoom = function (o) {
    const S = origMkRoom(o); S.rects = [];
    const put = S.put;
    S.put = (img, x, by, foot = 10) => {
      put(img, x, by, foot);
      if (!foot || o.id === 'ct' || (foot <= 8 && img.height > 24)) return;   // árvore, planta e abajur: só o pé
      const alt = Math.max(foot, Math.round(img.height * 0.7));
      S.rects.push([x + 2, by - alt, img.width - 4, alt - 1]);
    };
    return S;
  };
  const naMobilia = (S, px, py) => (S.rects || []).some(([x, y, w, h]) => px >= x && px < x + w && py >= y && py < y + h);

  // ---------------- sem lustres: fica só a luz ----------------
  CHAND.width = CHAND.width;   // apaga o desenho do lustre
  const comLuz = (id, pontos, ajuste) => {
    const cena = SCENES[id];
    SCENES[id] = function () { const S = cena(); for (const [x, y] of pontos(S)) S.light(x, y, 56, '#ffe3a0'); if (ajuste) ajuste(S); return S; };
  };
  comLuz('cassino', (S) => [[S.W / 2, 212], [127, 140]], (S) => S.rects.push([8, 48, 114, 46]));   // sem passar por trás dos caça-níqueis
  comLuz('casa_mansao', (S) => [[S.W / 2, 130], [S.W / 2 - 160, 146], [S.W / 2 + 160, 146]]);
  // a porta de todo lugar fica livre
  for (const id of Object.keys(SCENES)) {
    const cena = SCENES[id];
    SCENES[id] = function () {
      const S = cena();
      for (let ty = S.Ht - 3; ty < S.Ht; ty++) for (const tx of [S.Wt / 2 - 1, S.Wt / 2]) S.solid[ty * S.Wt + tx] = 0;
      return S;
    };
  }

  // ---------------- praia: sem quadrados azuis e nadando de verdade ----------------
  const praiaY = (HR[NH] + 7) * TS;
  const costa = (px) => shoreArr[Math.max(0, Math.min(WW - 1, px | 0))];
  // o chão marcava o mar em quadrados de 16px; o que sobrava pra cima da linha da água aparecia quando a onda voltava
  (function areia() {
    if (document.getElementById('loading')) { setTimeout(areia, 80); return; }
    const g = groundCanvas.getContext('2d'), y0 = seaTop, h = WH - y0;
    const img = g.getImageData(0, y0, WW, h), d = new Uint32Array(img.data.buffer);
    const SD = (window.NATAL ? ['#dbe6f1', '#e6eef7', '#f1f7fc', '#e6eef7'] : ['#ecd39a', '#e6cc92', '#f0d9a4', '#e3c88c']).map((c) => u32(c));
    for (let yy = 0; yy < h; yy++) {
      const py = y0 + yy;
      for (let px = 0; px < WW; px++) {
        if (ground[(py >> 4) * MW + (px >> 4)] !== T_.SEA || py > shoreArr[px] + 2) continue;
        const v = hash2(px >> 2, py >> 2) * 0.6 + hash2(px, py) * 0.4;
        d[yy * WW + px] = SD[v < 0.3 ? 0 : v < 0.55 ? 1 : v < 0.8 ? 2 : 3];
      }
    }
    g.putImageData(img, 0, y0);
  })();

  let aPe = false;   // só o boneco andando entra no mar (carro não)
  const noMar = (px, py) => px >= TS && px < WW - TS && py > costa(px) && py < Math.min(WH - 4, costa(px) + 100);
  const fundo = () => (INT || player.inVeh ? 0 : player.y - costa(player.x));
  const afundado = () => {
    const d = fundo(); if (d <= 1) return 0;
    if (d < 16) return Math.max(1, Math.round(d * 0.75));                  // entrando: a água vai subindo
    return 12 + Math.round(Math.sin(performance.now() / 320));             // no fundo: só a cabeça, boiando
  };
  const molhados = new WeakMap();
  const origGetSheet = getSheet;
  getSheet = function (L) {
    const s = origGetSheet(L), n = L === player.look ? afundado() : 0;
    if (!n) return s;
    let m = molhados.get(s); if (!m) molhados.set(s, (m = []));
    if (!m[n]) {
      const [c, g] = cv(s.width, s.height);
      for (let r = 0; r < 4; r++) g.drawImage(s, 0, r * CH, s.width, 27 - n, 0, r * CH + n, s.width, 27 - n);
      m[n] = c;
    }
    return m[n];
  };
  const origDrawChar = drawChar;
  drawChar = function (n, cx, cy) {
    if (n !== player || !afundado()) return origDrawChar(n, cx, cy);
    const t = performance.now(), x = Math.round(n.x - cx), y = Math.round(n.y - cy);
    ctx.drawImage(getSheet(n.look), (n.moving ? (n.anim / 5 | 0) % 4 : 0) * CW, n.dir * CH, CW, CH, x - 10, y - 25, CW, CH);
    ctx.strokeStyle = 'rgba(232,250,255,.55)'; ctx.lineWidth = 1;
    for (const k of [0, 0.5]) {   // ondinhas abrindo em volta
      const f = (t / 1300 + k) % 1;
      ctx.globalAlpha = 1 - f; ctx.beginPath(); ctx.ellipse(x, y + 1, 7 + f * 9, 2 + f * 3, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(SWIM, x - 8, y - 2);
    if (n.moving) { ctx.fillStyle = '#f4fbff'; const k = (t / 90 | 0) % 3; ctx.fillRect(x - 10 + k, y - 3 - k, 2, 2); ctx.fillRect(x + 9 - k, y - 1 - k, 2, 2); }
  };

  // ---------------- roupa certa pra cada lugar ----------------
  const LUGAR_ROUPA = { cassino: 'cassino', balada: 'festa', vip: 'festa', palace: 'festa', pagode: 'festa', ct: 'clube', treino: 'clube' };
  const PADRAO = { praia: 'regata', festa: 'camiseta', cassino: 'blazer' };
  const lugarAtual = () => (INT ? LUGAR_ROUPA[INT.id] || '' : player.y > praiaY && !window.NATAL ? 'praia' : '');
  function roupaDoLugar() {
    const l = lugarAtual(); if (!l) return null;
    if (l === 'clube') {   // agasalho do seu clube
      const col = D && D.club && D.club.colors; if (!col) return null;
      const c = col.primary || '#2fa35a', c2 = col.secondary || '#ffffff';
      return { id: 'agasalho_' + c + c2, outfit: { nome: 'Agasalho do clube', top: 'jacket', c, cD: shade(c, -0.22), inner: c2, pants: shade(c, -0.45), pantsD: shade(c, -0.6), len: 'long', shoes: '#f4f4f4' } };
    }
    const meu = D && D.me.wardrobe && D.me.wardrobe[l];
    const id = meu && OUTFITS[toW(meu)] ? toW(meu) : PADRAO[l];
    return { id, outfit: OUTFITS[id] };
  }
  const origLook = playerLook;
  playerLook = function () {
    const L = origLook(), r = roupaDoLugar();
    if (r) { L.outfit = r.outfit; L.outfitId = r.id; }
    return L;
  };
  let vestido = '';
  function vestir() { const l = lugarAtual(); if (l !== vestido) { vestido = l; refreshPlayer(); } }

  // ---------------- física: nada de atravessar ----------------
  // O jogo testava as batidas sempre no mapa da rua, mesmo dentro dos lugares (CT, cassino, casas, festas):
  // dentro, o boneco atravessava tudo. Dentro de um lugar, vale o mapa do lugar.
  const origSolidPx = isSolidPx;
  isSolidPx = function (px, py) {
    if (INT) return iSolid(INT, px, py) || naMobilia(INT, px, py);
    if (aPe && noMar(px, py)) return false;
    return origSolidPx(px, py);
  };
  // gente também é sólida: não deixa chegar mais perto de quem está parado ou andando
  const origUpdatePlayer = updatePlayer;
  const R_GENTE = 9;
  updatePlayer = function (dt) {
    const ox = player.x, oy = player.y;
    aPe = !player.inVeh;
    origUpdatePlayer(dt);
    aPe = false;
    vestir();
    if (player.inVeh || (ox === player.x && oy === player.y)) return;
    if (fundo() > 8) { player.x = ox + (player.x - ox) * 0.6; player.y = oy + (player.y - oy) * 0.6; }   // na água anda mais devagar
    const lista = INT ? INT.npcs : (typeof npcs !== 'undefined' ? npcs : []);
    const dist = (x, y, n) => Math.hypot(x - n.x, (y - n.y) * 1.5);
    for (const n of lista) {
      if (!n || n.kind === 'pet' || n.kind === 'human' || n.swim) continue;   // jogador online não trava o caminho
      const d = dist(player.x, player.y, n);
      if (d >= R_GENTE || d >= dist(ox, oy, n)) continue;   // longe, ou se afastando: tudo bem
      if (dist(player.x, oy, n) >= R_GENTE) player.y = oy;    // escorrega de lado
      else if (dist(ox, player.y, n) >= R_GENTE) player.x = ox;
      else { player.x = ox; player.y = oy; }
    }
  };

  // ---------------- entrada do CT na parede do mapa: nome e cores do seu clube ----------------
  let ctArte = null;   // peças já colocadas no mapa (pra repintar quando o clube chega)
  function letreiro(g, t, cx, y, max, cor, sombra) {   // letra grande: a fonte do jogo ampliada 2x
    const w = textW(t) + 2, k = w * 2 <= max ? 2 : 1;
    const [c, cg] = cv(w, 9); ptext(cg, t, 1, 1, cor);
    const [c0, sg] = cv(w, 9); ptext(sg, t, 1, 1, sombra);
    const x = Math.round(cx - (w * k) / 2);
    g.imageSmoothingEnabled = false;
    g.drawImage(c0, x + k, y + k + (k === 1 ? 3 : 0), w * k, 9 * k); g.drawImage(c, x, y + (k === 1 ? 3 : 0), w * k, 9 * k);
  }
  function escudinho(g, x, y, c1, c2) {
    rect(g, '#f4f4f4', x, y, 22, 18); rect(g, '#f4f4f4', x + 2, y + 18, 18, 3); rect(g, '#f4f4f4', x + 6, y + 21, 10, 2);
    rect(g, c1, x + 2, y + 2, 18, 15); rect(g, c1, x + 4, y + 17, 14, 2); rect(g, c1, x + 8, y + 19, 6, 2);
    rect(g, c2, x + 9, y + 2, 4, 17); disc(g, x + 11, y + 9, 4, '#f4f4f4'); disc(g, x + 11, y + 9, 2, '#1c1512');
  }
  function duasLinhas(nome) {   // quebra o nome do clube em até duas linhas
    const p = nome.split(/(?<=-)| /).filter(Boolean);
    if (p.length < 2) return [nome];
    let k = 1; while (k < p.length - 1 && textW(p.slice(0, k + 1).join(' ')) <= textW(nome) / 2 + 6) k++;
    return [p.slice(0, k).join(' '), p.slice(k).join(' ')];
  }
  // escudo de verdade do clube (vem do site); enquanto não carrega, um escudo nas cores
  const escudoImg = { url: '', img: null };
  function escudoDoClube() {
    const url = (D && D.escudo) || '';
    if (url !== escudoImg.url) {
      escudoImg.url = url; escudoImg.img = null;
      if (url) { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { if (escudoImg.url === url) { escudoImg.img = im; if (ctArte) pintarCt(); } }; im.src = url; }
    }
    return escudoImg.img;
  }
  function pedra(g, x, y, w, h, cor, r) {
    wallTex(g, x, y, w, h, cor, 'stone', r); rect(g, shade(cor, .28), x, y, 2, h); rect(g, shade(cor, -.3), x + w - 3, y, 3, h);
  }
  function refletores(g, x, w, lit) {
    rect(g, '#2a2f3a', x, 0, w, 8); for (let i = x + 3; i + 5 <= x + w - 2; i += 8) rect(g, lit ? '#fff6c8' : '#cfd8e6', i, 2, 5, 4);
  }
  // torre do portão: escudo grande e o nome do clube na própria parede
  function fazTorre(nome, c1, c2) {
    const linhas = duasLinhas(nome), H = 106, img = escudoDoClube();
    const res = dayNight(64, H, (g, lit, r) => {
      refletores(g, 8, 48, lit); rect(g, '#2a2f3a', 30, 8, 4, 4);
      pedra(g, 2, 12, 60, H - 12, c1, r);
      rect(g, '#f4f4f4', 0, 12, 64, 4); rect(g, c2, 0, 16, 64, 2);
      disc(g, 32, 42, 23, shade(c1, -.4)); disc(g, 32, 42, 22, '#f4f4f4');
      if (!img) escudinho(g, 21, 30, c1, c2);
      rect(g, shade(c1, -.5), 3, 68, 58, 32); rect(g, c2, 3, 68, 58, 1); rect(g, c2, 3, 99, 58, 1);
      linhas.forEach((t, i) => letreiro(g, t, 32, (linhas.length > 1 ? 70 : 77) + i * 14, 56, '#ffffff', '#10141f'));
      rect(g, '#8a8f98', 0, H - 5, 64, 5);
      if (lit) rect(g, 'rgba(255,220,130,.16)', 8, 20, 48, 46);
    });
    if (img) for (const k of ['day', 'night']) {   // depois do contorno, pra não mexer no desenho do escudo
      const g = res[k].getContext('2d'), e = Math.min(36 / img.width, 36 / img.height), w = Math.round(img.width * e), h = Math.round(img.height * e);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(img, 32 - (w >> 1), 42 - (h >> 1), w, h);
    }
    return res;
  }
  function fazTorreBaixa(c1, c2) {
    return dayNight(48, 46, (g, lit, r) => {
      refletores(g, 8, 32, lit); pedra(g, 2, 8, 44, 38, c1, r);
      rect(g, '#f4f4f4', 0, 8, 48, 4); rect(g, c2, 0, 12, 48, 2);
      rect(g, shade(c1, -.5), 8, 18, 32, 20); letreiro(g, 'CT', 24, 19, 30, '#ffd23f', '#10141f');
      rect(g, '#8a8f98', 0, 41, 48, 5);
    });
  }
  function fazFolha(c2) {   // folha do portão aberta, encostada na beira da rua
    return dayNight(30, 16, (g) => {
      rect(g, '#2a2f3a', 0, 3, 30, 2); rect(g, '#2a2f3a', 0, 12, 30, 2);
      for (let x = 1; x < 30; x += 5) { rect(g, '#3a404c', x, 1, 2, 14); rect(g, c2, x, 0, 2, 2); }
    }, 'rgba(0,0,0,0)');
  }
  function fazMuro(h, c1, c2) {
    return dayNight(16, h, (g) => {
      rect(g, '#e6e2d8', 0, 0, 16, h); rect(g, c1, 0, 0, 5, h); rect(g, c2, 5, 0, 2, h);
      for (let y = 15; y < h; y += 16) rect(g, '#c9c5ba', 7, y, 9, 1);
    });
  }
  function fazVao() {   // a rua some pra dentro do CT
    return dayNight(34, 64, (g) => {
      for (let i = 0; i < 34; i++) rect(g, `rgba(8,10,18,${(i / 34).toFixed(2)})`, i, 0, 1, 64);
    }, 'rgba(0,0,0,0)');
  }
  function pecasCt() {
    const [c1, c2] = ctCores();
    const nome = String((D && D.club && (D.club.short || D.club.name)) || 'THE CLUB').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().slice(0, 18);
    const x = CT_GATE.x, topo = CT_GATE.y - 32, base = CT_GATE.y + 32;   // bordas da avenida
    const lista = [];
    const poe = (spr, px, by) => lista.push({ spr, x: px, by });
    poe(fazVao(), x - 34, base); lista[0].chao = 1;
    const muro = fazMuro(80, c1, c2);
    poe(muro, x - 16, topo - 90); poe(muro, x - 16, base + 112);
    const folha = fazFolha(c2);
    poe(folha, x - 44, topo + 14); poe(folha, x - 44, base);
    poe(fazTorre(nome, c1, c2), x - 64, topo + 2);
    poe(fazTorreBaixa(c1, c2), x - 48, base + 40);
    return { lista, nome };
  }
  function pintarCt() {
    const { lista, nome } = pecasCt();
    const neve = (c, p) => { try { return window.natalNeve && !p.chao ? window.natalNeve(c, c.width >= 60 && c.height >= 44 ? 4 : 2) : c; } catch (_) { return c; } };   // no Natal o portão também fica com neve
    if (!ctArte) ctArte = lista.map((p) => { const o = placeSprite(p.spr, p.x, p.by, p.opt); o.ct = 1; if (p.chao) o.key = CT_GATE.y - 40; return o; });   // o vão fica por baixo de quem passa
    lista.forEach((p, i) => { ctArte[i].img = neve(p.spr.day, p); ctArte[i].imgN = p.spr.night && neve(p.spr.night, p); });
    const z = zones.find((q) => q.name.startsWith('CT ')); if (z) z.name = 'CT ' + nome;
    try { mapArt = null; } catch (_) {}
  }
  const origBuildWorld = buildWorld;
  buildWorld = function () { origBuildWorld(); pintarCt(); };

  // chegou no portão (a pé ou de carro), já entra; o carro fica estacionado na avenida
  let portaoLivre = false;
  function entrarPeloPortao() { if (teste) { encerrarTeste(); return; }   // carro emprestado não sai da cidade
   
    if (player.inVeh) {
      const v = player.inVeh; v.x = CT_GATE.x - 100; v.y = CT_GATE.y + 16; v.ang = 0; v.speed = 0;
      player.inVeh = null;
    }
    soltarControles(); portaoLivre = false;
    enterInterior('ct', { x: CT_GATE.x - 76, y: CT_GATE.y - 8 });
  }
  const antesDoPortao = updatePlayer;
  updatePlayer = function (dt) {
    antesDoPortao(dt);
    if (INT || fading) return;
    const falta = CT_GATE.x - player.x, naRua = Math.abs(player.y - CT_GATE.y) < 34;
    if (!naRua || falta > 62) portaoLivre = true;
    else if (portaoLivre && falta < (player.inVeh ? 44 : 30)) entrarPeloPortao();
  };

  // ---------------- THE PARK: portão na parede oeste e o parque com 2 quadras de futsal e 2 de areia ----------------
  const PK1 = '#2f7a34', PK2 = '#f2c230';
  function fazTorreParque() {
    const H = 106;
    return dayNight(64, H, (g, lit, r) => {
      refletores(g, 8, 48, lit); rect(g, '#2a2f3a', 30, 8, 4, 4);
      pedra(g, 2, 12, 60, H - 12, '#8a7a62', r);
      rect(g, '#f4f4f4', 0, 12, 64, 4); rect(g, PK1, 0, 16, 64, 2);
      disc(g, 32, 42, 23, shade(PK1, -.4)); disc(g, 32, 42, 22, '#eaf6e4');
      rect(g, '#7a4a2a', 30, 44, 5, 14); disc(g, 32, 38, 12, '#2f8a3a'); disc(g, 28, 34, 7, '#3fa34a'); disc(g, 37, 35, 6, '#3fa34a'); disc(g, 33, 30, 5, '#5cbf5c');   // árvore
      disc(g, 44, 54, 5, '#f4f4f4'); disc(g, 44, 54, 2, '#1c1512');   // bola
      rect(g, shade(PK1, -.5), 3, 68, 58, 32); rect(g, PK2, 3, 68, 58, 1); rect(g, PK2, 3, 99, 58, 1);
      letreiro(g, 'THE', 32, 70, 56, PK2, '#10141f'); letreiro(g, 'PARK', 32, 84, 56, '#ffffff', '#10141f');
      rect(g, '#8a8f98', 0, H - 5, 64, 5);
      if (lit) rect(g, 'rgba(255,220,130,.16)', 8, 20, 48, 46);
    });
  }
  function fazTorreParqueBaixa() {
    return dayNight(48, 46, (g, lit, r) => {
      refletores(g, 8, 32, lit); pedra(g, 2, 8, 44, 38, '#8a7a62', r);
      rect(g, '#f4f4f4', 0, 8, 48, 4); rect(g, PK1, 0, 12, 48, 2);
      rect(g, shade(PK1, -.5), 8, 18, 32, 20); disc(g, 24, 28, 7, '#f4f4f4'); disc(g, 24, 28, 3, '#1c1512'); rect(g, '#f4f4f4', 22, 20, 4, 2);
      rect(g, '#8a8f98', 0, 41, 48, 5);
    });
  }
  function fazVaoOeste() {   // a rua some pra dentro do parque (escurece pra esquerda)
    return dayNight(34, 64, (g) => { for (let i = 0; i < 34; i++) rect(g, `rgba(8,18,10,${(1 - i / 34).toFixed(2)})`, i, 0, 1, 64); }, 'rgba(0,0,0,0)');
  }
  let parkArte = null;
  function pintarParque() {
    const x = PARK_GATE.x, topo = PARK_GATE.y - 32, base = PARK_GATE.y + 32, lista = [];
    const poe = (spr, px, by, chao) => lista.push({ spr, x: px, by, chao });
    poe(fazVaoOeste(), x, base, 1);
    const muro = fazMuro(80, PK1, PK2); poe(muro, x, topo - 90); poe(muro, x, base + 112);
    const folha = fazFolha(PK2); poe(folha, x + 14, topo + 14); poe(folha, x + 14, base);
    poe(fazTorreParque(), x, topo + 2); poe(fazTorreParqueBaixa(), x, base + 40);
    const neve = (c, p) => { try { return window.natalNeve && !p.chao ? window.natalNeve(c, c.width >= 60 && c.height >= 44 ? 4 : 2) : c; } catch (_) { return c; } };
    if (!parkArte) parkArte = lista.map((p) => { const o = placeSprite(p.spr, p.x, p.by); o.ct = 1; if (p.chao) o.key = PARK_GATE.y - 40; return o; });
    lista.forEach((p, i) => { parkArte[i].img = neve(p.spr.day, p); parkArte[i].imgN = p.spr.night && neve(p.spr.night, p); });
    try { mapArt = null; } catch (_) {}
  }
  const antesDoParque = buildWorld;
  buildWorld = function () { antesDoParque(); pintarParque(); };
  // chegou no portão do parque (a pé ou de carro): entra; o carro fica na avenida
  let parqueLivre = false;
  function entrarNoParque() { if (teste) { encerrarTeste(); return; }   // carro emprestado não sai da cidade
   
    if (player.inVeh) { const v = player.inVeh; v.x = PARK_GATE.x + 100; v.y = PARK_GATE.y + 16; v.ang = Math.PI; v.speed = 0; player.inVeh = null; }
    soltarControles(); parqueLivre = false;
    enterInterior('park', { x: PARK_GATE.x + 76, y: PARK_GATE.y - 8 });
  }
  const antesDoPortaoParque = updatePlayer;
  updatePlayer = function (dt) {
    antesDoPortaoParque(dt);
    if (INT || fading) return;
    const falta = player.x - PARK_GATE.x, naRua = Math.abs(player.y - PARK_GATE.y) < 34;
    if (!naRua || falta > 62) parqueLivre = true;
    else if (parqueLivre && falta < (player.inVeh ? 44 : 30)) entrarNoParque();
  };

  // sprites do parque
  function postePk() { const [c, g] = cv(14, 62); rect(g, '#2a2f3a', 6, 8, 3, 54); rect(g, '#3a404c', 6, 8, 1, 54); rect(g, '#2a2f3a', 1, 2, 12, 7); rect(g, '#fff6c8', 2, 7, 10, 2); rect(g, '#2a2f3a', 4, 58, 7, 4); outline(c, '#1c1512'); return c; }
  function bandeirinha(cor) { const [c, g] = cv(12, 22); rect(g, '#f4f4f4', 2, 2, 1, 20); for (let i = 0; i < 6; i++) rect(g, cor, 3, 2 + i, 8 - i, 1); outline(c, '#1c1512'); return c; }
  function guardaSol(cor) { const [c, g] = cv(40, 40); rect(g, '#f4f4f4', 19, 10, 2, 30); for (let y = 0; y < 10; y++) { const w = 6 + y * 3.4 | 0; for (let x = 0; x < w; x++) rect(g, (x / 6 | 0) % 2 ? '#f4f4f4' : cor, 20 - (w >> 1) + x, 2 + y, 1, 1); } outline(c, '#1c1512'); addShadow(c, 20, 38, 12, 3); return c; }
  function quiosque() { const [c, g] = cv(72, 64);
    rect(g, '#8a5a32', 4, 28, 64, 30); for (let x = 4; x < 68; x += 6) rect(g, '#7a4a2a', x, 28, 1, 30); rect(g, '#d9b45a', 2, 26, 68, 6); rect(g, '#b8933f', 2, 31, 68, 1);
    for (let y = 0; y < 18; y++) { const w = 20 + y * 3; rect(g, y % 4 < 2 ? '#c9a24a' : '#b8933f', 36 - (w >> 1), 6 + y, w, 1); } rect(g, '#6b4a2a', 8, 24, 3, 6); rect(g, '#6b4a2a', 61, 24, 3, 6);
    rect(g, '#10141f', 14, 34, 44, 9); ptext(g, 'COCO', 36 - textW('COCO') / 2 | 0, 36, '#7dff7a');
    for (const x of [12, 22, 50, 58]) { disc(g, x, 50, 4, '#3f8a2a'); rect(g, '#7dff7a', x - 1, 45, 2, 2); }
    outline(c, '#1c1512'); addShadow(c, 36, 60, 30, 4); return c; }
  function arquibancadaPk(w) { const [c, g] = cv(w, 30); for (let i = 0; i < 3; i++) { rect(g, '#5a5e66', 0, 8 + i * 7, w, 7); rect(g, ['#2f6fd6', '#f2c230', '#e0592b'][i], 0, 8 + i * 7, w, 3); rect(g, '#3a3f48', 0, 14 + i * 7, w, 1); } rect(g, '#3a3f48', 2, 2, 2, 6); rect(g, '#3a3f48', w - 4, 2, 2, 6); rect(g, '#9aa3ae', 0, 2, w, 2); outline(c, '#1c1512'); return c; }
  // o mesmo gol com os buracos da rede vazados: aparece a grama de trás. O da direita é o da esquerda espelhado
  function golVazado(dir) {
    const gol = golPk(-1), g = gol.getContext('2d');
    for (let y = 2; y < 40; y++) for (let x = 2; x < 12; x++) if ((y - 2) % 3 && (x - 2) % 3) g.clearRect(x, y, 1, 1);
    if (dir < 0) return gol;
    const [c, e] = cv(gol.width, gol.height); e.translate(gol.width, 0); e.scale(-1, 1); e.drawImage(gol, 0, 0); return c;
  }
  function golPk(dir) { const [c, g] = cv(16, 44); const x0 = dir < 0 ? 0 : 2; for (let y = 2; y < 40; y += 3) rect(g, '#dfe7f2', x0 + 2, y, 12, 1); for (let x = x0 + 2; x < x0 + 14; x += 3) rect(g, '#dfe7f2', x, 2, 1, 38); const px = dir < 0 ? 12 : 2; rect(g, '#f4f4f4', px, 0, 2, 42); rect(g, '#f4f4f4', x0, 0, 14, 2); rect(g, '#f4f4f4', x0, 40, 14, 2); outline(c, '#1c1512'); return c; }

  // quadra de cimento (alambrado, piso azul, linhas, traves com rede e refletores)
  function quadraRua(S, X, Y, w, h, nome, id, lits) {
    const g = S.g, br = '#f4f4f4', my = Y + h / 2, mx = X + w / 2;
    rect(g, '#4a525e', X - 14, Y - 14, w + 28, h + 28); rect(g, '#7d8794', X - 12, Y - 12, w + 24, h + 24); for (let i = 0; i < 260; i++) rect(g, i % 2 ? '#737d8a' : '#8a94a1', X - 12 + (Math.random() * (w + 24) | 0), Y - 12 + (Math.random() * (h + 24) | 0), 1, 1);
    rect(g, '#245a8e', X - 4, Y - 4, w + 8, h + 8); rect(g, '#2f6fae', X, Y, w, h); for (let x = X; x < X + w; x += 24) rect(g, '#3276b4', x, Y, 12, h);
    rect(g, '#2a8a4a', X + 2, my - 34, 30, 68); rect(g, '#2a8a4a', X + w - 32, my - 34, 30, 68);   // áreas em verde
    rect(g, br, X, Y, w, 2); rect(g, br, X, Y + h - 2, w, 2); rect(g, br, X, Y, 2, h); rect(g, br, X + w - 2, Y, 2, h); rect(g, br, mx - 1, Y, 2, h);
    for (let a = 0; a < 6.3; a += .04) { rect(g, br, mx + Math.cos(a) * 22 | 0, my + Math.sin(a) * 22 | 0, 2, 1); }
    disc(g, mx, my, 2, br); for (const s of [-1, 1]) { const ex = s < 0 ? X + 32 : X + w - 34; rect(g, br, ex, my - 34, 2, 68); rect(g, br, s < 0 ? X : ex, my - 34, 32, 2); rect(g, br, s < 0 ? X : ex, my + 32, 32, 2); disc(g, s < 0 ? X + 46 : X + w - 46, my, 1, br); }
    rect(g, '#10141f', mx - 30, Y + h + 2, 60, 9); ptext(g, nome.toUpperCase(), mx - textW(nome.toUpperCase()) / 2 | 0, Y + h + 4, '#ffd23f');
    S.put(golPk(-1), X - 14, my + 22, 0); S.put(golPk(1), X + w - 2, my + 22, 0); S.block(X - 12, my - 22, 10, 44); S.block(X + w + 2, my - 22, 10, 44);
    // alambrado: em cima é alto (vê a tela), dos lados e embaixo só os postes; portãozinho no meio de baixo
    const tela = (x, y, ww, hh) => { for (let yy = y; yy < y + hh; yy += 3) for (let xx = x + ((yy / 3) & 1); xx < x + ww; xx += 3) rect(g, 'rgba(220,230,240,.55)', xx, yy, 1, 1); };
    rect(g, '#1f5a46', X - 14, Y - 30, w + 28, 2); tela(X - 14, Y - 28, w + 28, 14); for (let x = X - 14; x <= X + w + 14; x += 24) rect(g, '#1f5a46', x, Y - 30, 2, 18);
    for (const sx of [X - 14, X + w + 12]) { rect(g, '#1f5a46', sx, Y - 14, 2, h + 28); for (let y = Y - 14; y < Y + h + 14; y += 24) rect(g, '#2f7d62', sx - 1, y, 4, 3); }
    rect(g, '#1f5a46', X - 14, Y + h + 12, w / 2 - 6, 2); rect(g, '#1f5a46', mx + 20, Y + h + 12, w / 2 - 6, 2);
    S.block(X - 14, Y - 30, w + 28, 16); S.block(X - 16, Y - 14, 4, h + 28); S.block(X + w + 12, Y - 14, 4, h + 28); S.block(X - 14, Y + h + 12, w / 2 - 6, 4); S.block(mx + 20, Y + h + 12, w / 2 - 6, 4);
    for (const [px, by] of [[X - 20, Y - 12], [X + w + 8, Y - 12], [X - 20, Y + h + 22], [X + w + 8, Y + h + 22]]) { S.put(postePk(), px, by, 6); S.light(px + 7, by - 52, 70, '#fff6d8'); }
    S.light(mx, my, 120, '#fff6d8');
    S.act(mx, Y + h + 18, 'quadra', { r: 34, quadra: id, nome, areia: false }); S.act(mx, my, 'quadra', { r: 70, quadra: id, nome, areia: false });
  }
  // quadra de areia (cordas azuis, bandeirinhas, traves, coqueiros e guarda-sol)
  function quadraAreia(S, X, Y, w, h, nome, id, r) {
    const g = S.g, rope = '#2a6fd6', my = Y + h / 2, mx = X + w / 2;
    rect(g, '#d9bd80', X - 26, Y - 26, w + 52, h + 52); for (let i = 0; i < 1400; i++) rect(g, ['#c9a86a', '#e8d29c', '#d4b676', '#f0dcae'][i % 4], X - 26 + (r() * (w + 52) | 0), Y - 26 + (r() * (h + 52) | 0), 1, 1);
    for (let i = 0; i < 40; i++) { const x = X + r() * w | 0, y = Y + r() * h | 0; rect(g, '#c4a466', x, y, 3, 1); }   // pegadas na areia
    rect(g, rope, X, Y, w, 2); rect(g, rope, X, Y + h - 2, w, 2); rect(g, rope, X, Y, 2, h); rect(g, rope, X + w - 2, Y, 2, h); rect(g, rope, mx - 1, Y, 2, h);
    for (let a = 0; a < 6.3; a += .05) rect(g, rope, mx + Math.cos(a) * 18 | 0, my + Math.sin(a) * 18 | 0, 2, 1);
    for (const s of [-1, 1]) { const ex = s < 0 ? X + 30 : X + w - 32; rect(g, rope, ex, my - 30, 2, 60); rect(g, rope, s < 0 ? X : ex, my - 30, 30, 2); rect(g, rope, s < 0 ? X : ex, my + 28, 30, 2); }
    rect(g, '#10141f', mx - 30, Y + h + 6, 60, 9); ptext(g, nome.toUpperCase(), mx - textW(nome.toUpperCase()) / 2 | 0, Y + h + 8, '#ffd23f');
    S.put(golPk(-1), X - 14, my + 22, 0); S.put(golPk(1), X + w - 2, my + 22, 0); S.block(X - 12, my - 22, 10, 44); S.block(X + w + 2, my - 22, 10, 44);
    for (const [fx, fy] of [[X - 6, Y + 2], [X + w - 6, Y + 2], [X - 6, Y + h + 2], [X + w - 6, Y + h + 2]]) S.put(bandeirinha(fx < mx ? '#e0592b' : '#f2c230'), fx, fy, 0);
    S.put(makeTree(77 + X, 'palm'), X - 64, Y + 40, 8); S.put(makeTree(91 + Y, 'palm'), X + w + 20, Y + h - 6, 8);
    S.put(guardaSol('#e23b3b'), X + w + 10, Y + 34, 4);
    S.light(mx, my, 110, '#ffe9b0');
    S.act(mx, Y + h + 20, 'quadra', { r: 34, quadra: id, nome, areia: true }); S.act(mx, my, 'quadra', { r: 70, quadra: id, nome, areia: true });
  }
  SCENES.park = function () {
    const r = mulberry(5150);
    const S = mkRoom({ id: 'park', name: 'The Park', sub: 'Futsal no cimento e futebol de areia', w: 56, h: 37, wallH: 1, floor: 'grass', f1: '#56a548', side: '#2e5a26', outdoor: 1, mat: '#8a8f98' });
    const g = S.g, W = S.W, H = S.H;
    rect(g, '#2e6a2a', 0, 0, W, 16); for (let x = -4; x < W + 8; x += 12) { disc(g, x, 12, 8, '#2f7a34'); disc(g, x + 5, 9, 5, '#3c8f3d'); }   // cerca viva
    const via = (x, y, w, h) => paintFloor(g, x, y, w, h, 'concrete', '#d9d2c3');
    via(W / 2 - 16, 250, 32, H - 250); via(16, 262, W - 32, 26); via(W / 2 - 60, 220, 120, 70);
    // placa de entrada no meio
    rect(g, '#5a3a22', W / 2 - 62, 26, 124, 34); rect(g, '#7a4a2a', W / 2 - 60, 28, 120, 30); rect(g, PK1, W / 2 - 56, 31, 112, 24); letreiro(g, 'THE PARK', W / 2, 35, 104, PK2, '#10141f');
    S.block(W / 2 - 62, 26, 124, 34);
    // praça do meio: árvore grande, bancos e bebedouro
    disc(g, W / 2, 255, 26, '#cfc6b4'); disc(g, W / 2, 255, 22, '#bfb6a2');
    S.put(makeTree(31, 'round'), W / 2 - 20, 262, 10); S.put(makeBancoPraca(), W / 2 - 64, 300, 6); S.put(makeBancoPraca(), W / 2 + 32, 300, 6);
    S.put(quiosque(), W / 2 + 70, 212, 12); S.put(makeLampiao(), W / 2 - 36, 236, 6); S.put(makeLampiao(), W / 2 + 26, 236, 6);
    S.light(W / 2 - 23, 200, 50, '#ffe3a0'); S.light(W / 2 + 39, 200, 50, '#ffe3a0'); S.light(W / 2 + 106, 190, 60, '#ffcf7a');
    // as quatro quadras: futsal na esquerda, areia na direita
    const qw = 232, qh = 136;
    quadraRua(S, 44, 92, qw, qh, 'Quadra 1', 'park-rua1', 1); quadraRua(S, 44, 352, qw, qh, 'Quadra 2', 'park-rua2', 0);
    quadraAreia(S, W - qw - 44, 92, qw, qh, 'Areia 1', 'park-areia1', r); quadraAreia(S, W - qw - 44, 352, qw, qh, 'Areia 2', 'park-areia2', r);
    // árvores e canteiros pelo parque
    for (const [x, y, k] of [[W / 2 - 110, 120, 'round'], [W / 2 + 96, 128, 'round'], [W / 2 - 100, 420, 'ipe'], [W / 2 + 104, 440, 'round'], [W / 2 - 40, 520, 'bush'], [W / 2 + 40, 520, 'bush'], [20, 330, 'bush'], [W - 30, 330, 'bush']]) S.put(makeTree(x + y, k === 'ipe' ? 'round' : k), x, y, k === 'bush' ? 0 : 8);
    // gente no parque
    for (let i = 0; i < 6; i++) S.npc(W / 2 - 80 + r() * 160, 300 + r() * 200, i % 4, 'wander', randLook(r, 'city'));
    for (const [x, y] of [[120, 280], [214, 282], [W - 120, 280], [W - 214, 282], [W / 2 + 60, 230]]) S.npc(x, y, 3, 'stand', randLook(r, 'city'));
    S.light(W / 2, H - 40, 70, '#ffe3a0');
    return S;
  };

  // ---------------- THE NEIGHBORHOOD: portão no alto do mapa e a rua com o terreno de cada jogador real do elenco ----------------
  // O site manda a lista (theclub:bairro); a ordem é a mesma pra todo mundo, então quem está online se vê no lugar certo.
  const BR = '#9c4f3a', BV = '#1f4a3a', BO = '#ffd23f';
  function logoCasa(g, cx, cy, r) {
    disc(g, cx, cy, r, BO); disc(g, cx, cy, r - 1, BV); disc(g, cx, cy, r - 2, '#f6f1e4');
    const w = Math.max(3, Math.round(r * .55)), t = cy - Math.round(r * .55);
    for (let i = 0; i <= w; i++) rect(g, i % 3 === 2 ? '#a8382c' : '#c4483a', cx - i - 1, t + i, i * 2 + 3, 1);   // telhado
    rect(g, '#e0b985', cx - w + 1, t + w + 1, w * 2 - 1, w); rect(g, '#6b4428', cx - 1, t + w + 2, 3, w - 1);
    if (w > 5) { rect(g, '#5ec8ff', cx - w + 2, t + w + 2, 2, 2); rect(g, '#5ec8ff', cx + w - 3, t + w + 2, 2, 2); rect(g, '#8c5a44', cx + w - 3, t + 1, 2, 4); }
  }
  function fazPortaoBairro() {
    return dayNight(184, 62, (g, lit, r) => {
      for (const x of [30, 126]) {   // pilares de tijolo
        wallTex(g, x, 24, 28, 38, BR, 'brick', r); rect(g, shade(BR, .25), x, 24, 2, 38); rect(g, shade(BR, -.35), x + 25, 24, 3, 38);
        rect(g, '#e6e2d8', x - 2, 56, 32, 6); rect(g, '#b9b4a8', x - 2, 60, 32, 2); logoCasa(g, x + 14, 46, 8);
      }
      rect(g, '#e6e2d8', 18, 17, 148, 3); rect(g, BV, 20, 20, 144, 15); rect(g, shade(BV, .15), 20, 20, 144, 2); rect(g, BO, 20, 34, 144, 1); rect(g, '#e6e2d8', 18, 35, 148, 2);
      letreiro(g, 'THE NEIGHBORHOOD', 92, 21, 134, lit ? '#fff2b0' : BO, '#0c1f18');
      logoCasa(g, 92, 9, 9);
      for (const x of [22, 160]) { rect(g, '#2a2f3a', x, 9, 2, 8); rect(g, lit ? '#fff6c8' : '#dfe7f2', x - 1, 5, 4, 5); }
    });
  }
  const muroBairro = () => dayNight(48, 28, (g, lit, r) => {
    wallTex(g, 0, 8, 48, 20, BR, 'brick', r); rect(g, '#e6e2d8', 0, 6, 48, 3);
    for (let x = 3; x < 48; x += 9) { disc(g, x, 4, 4, '#2f7a34'); disc(g, x + 3, 3, 3, '#46a85a'); }
  });
  // lado do muro visto de cima: sobe até sair do mapa e termina embaixo num pilar de quina
  const muroLateral = (esq) => dayNight(20, 52, (g, lit, r) => {
    const f = esq ? 4 : 14;   // face de fora, na sombra ou na luz
    wallTex(g, 4, 0, 12, 30, BR, 'brick', r); rect(g, shade(BR, esq ? .18 : -.3), f, 0, 2, 30);
    rect(g, '#e6e2d8', 6, 0, 8, 30); rect(g, '#b9b4a8', esq ? 13 : 6, 0, 1, 30);
    for (let y = -2; y < 26; y += 7) { disc(g, 10, y, 4, '#2f7a34'); disc(g, 11, y - 1, 3, '#46a85a'); }
    wallTex(g, 2, 24, 16, 24, BR, 'brick', r); rect(g, shade(BR, .25), 2, 24, 2, 24); rect(g, shade(BR, -.35), 16, 24, 2, 24);
    rect(g, '#f4f1e8', 1, 19, 18, 3); rect(g, '#e6e2d8', 1, 22, 18, 3); rect(g, '#b9b4a8', 1, 25, 18, 1);
    rect(g, '#e6e2d8', 1, 46, 18, 5); rect(g, '#b9b4a8', 1, 49, 18, 2);
  });
  const BG = HOOD_GATE;
  const antesDoBairro = buildWorld;
  buildWorld = function () {
    antesDoBairro();
    const vao = dayNight(64, 34, (g) => { for (let i = 0; i < 34; i++) rect(g, `rgba(8,14,18,${(1 - i / 34).toFixed(2)})`, 0, i, 64, 1); }, 'rgba(0,0,0,0)');
    placeSprite(vao, BG.x - 32, 34, {}).key = -1;   // a rua some pra dentro do bairro
    // muro do condomínio: sai do portão, faz a quina e sobe pelos lados, fechando o terreno
    const E = BG.x - 112, Dr = BG.x + 112;
    for (const lista of [statics, ...chunks]) for (let i = lista.length - 1; i >= 0; i--) {   // árvores em cima do muro saem
      const o = lista[i], c = o.x + o.w / 2; if (o.key > 0 && o.key <= 48 && c > E - 26 && c < Dr + 26 && (o.key === 48 || Math.min(Math.abs(c - E), Math.abs(c - Dr)) < 26)) lista.splice(i, 1);
    }
    const muro = muroBairro(); placeSprite(muro, E, 48); placeSprite(muro, Dr - 48, 48);
    placeSprite(muroLateral(true), E - 6, 52); placeSprite(muroLateral(false), Dr - 14, 52);
    setSolid(E / TS - 1, 0, 2, 3); setSolid(Dr / TS - 1, 0, 2, 3);
    placeSprite(fazPortaoBairro(), BG.x - 92, 62);
  };
  let bairroLivre = false;
  function entrarNoBairro() { if (teste) { encerrarTeste(); return; }   // carro emprestado não sai da cidade
   
    if (player.inVeh) { const v = player.inVeh; v.x = BG.x + 104; v.y = 56; v.ang = 0; v.speed = 0; player.inVeh = null; }   // o carro fica na calçada, fora do trânsito
    soltarControles(); bairroLivre = false;
    enterInterior('bairro', { x: BG.x, y: 60 });
  }
  const antesDoPortaoBairro = updatePlayer;
  updatePlayer = function (dt) {
    antesDoPortaoBairro(dt);
    if (INT || fading) return;
    const naRua = Math.abs(player.x - BG.x) < 34;
    if (!naRua || player.y > 56) bairroLivre = true;
    else if (bairroLivre && player.y < (player.inVeh ? 44 : 34)) entrarNoBairro();
  };

  let bairro = { clube: '', lotes: [] }, bairroFeito = '';
  const casaDoLote = (l) => {
    if (D && l.id === D.me.id) return PROFILE.casa;
    const tem = Object.keys(HOUSES).filter((w) => (l.itens || []).includes(toO(w)));
    const quer = l.casa && toW(l.casa);
    return tem.includes(quer) ? quer : tem.sort((a, b) => HOUSE_TIER.indexOf(b) - HOUSE_TIER.indexOf(a))[0] || null;
  };
  const lotesDoBairro = () => (bairro.lotes.length ? bairro.lotes : D ? [{ id: D.me.id, nome: D.me.nickname }] : [])
    .map((l) => ({ id: l.id, nome: String(l.nome || 'Jogador').slice(0, 16), casa: casaDoLote(l), eu: !!D && l.id === D.me.id }));
  // mudou alguém ou alguma casa: a rua é montada de novo (mesmo com você dentro dela)
  function conferirBairro() {
    const chave = JSON.stringify([bairro.clube, lotesDoBairro()]);
    if (chave === bairroFeito) return;
    bairroFeito = chave; const velha = intCache.bairro; delete intCache.bairro;
    if (!velha || INT !== velha) return;
    INT = getScene('bairro'); INT.ret = velha.ret;
    if (isSolidPx(player.x, player.y)) player.x = INT.W / 2;
  }
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'theclub:bairro') return;
    bairro = { clube: String(e.data.clube || ''), lotes: Array.isArray(e.data.lotes) ? e.data.lotes : [] };
  });
  setInterval(() => { try { if (!fading && !document.getElementById('loading')) conferirBairro(); } catch (_) {} }, 1000);

  function placaDoLote(nome, temCasa) {   // plaquinha baixa, com a letra pequena do jogo
    const t = norm(nome), w = Math.max(24, textW(t) + 9);
    const [c, g] = cv(w, 18), m = temCasa ? '#7a4a2a' : '#8a6a48';
    for (const x of [4, w - 6]) rect(g, '#5a3a22', x, 11, 2, 6);
    rect(g, shade(m, -.3), 1, 1, w - 2, 11); rect(g, m, 1, 1, w - 2, 10); rect(g, shade(m, .2), 1, 1, w - 2, 1);
    ptext(g, t, 5, 4, '#2a1a0e'); ptext(g, t, 5, 3, temCasa ? BO : '#fff4d8');
    outline(c, '#1c1512'); return c;
  }
  const cercaViva = (w) => { const [c, g] = cv(w, 20); rect(g, '#245c22', 2, 7, w - 4, 11); for (let x = 5; x < w - 3; x += 7) { disc(g, x, 8, 5, '#2f7a34'); disc(g, x - 1, 6, 3, '#46a85a'); } outline(c, '#1c3512'); return c; };

  SCENES.bairro = function () {
    const lotes = lotesDoBairro(), linhas = Math.max(1, Math.ceil(lotes.length / 2)), P = 224, r = mulberry(777);
    const S = mkRoom({ id: 'bairro' + (bairro.clube ? '-' + bairro.clube.slice(0, 8) : ''), name: 'The Neighborhood', sub: 'A rua dos jogadores do elenco', w: 40, h: 13 + linhas * 14, wallH: 1, floor: 'grass', f1: '#56a548', side: '#2e5a26', outdoor: 1, mat: '#41464f' });
    const g = S.g, W = S.W, H = S.H, M = W / 2, casas = [];
    rect(g, '#2e6a2a', 0, 0, W, 16); for (let x = -4; x < W + 8; x += 12) { disc(g, x, 12, 8, '#2f7a34'); disc(g, x + 5, 9, 5, '#3c8f3d'); }
    // rua: asfalto, calçadas com meio-fio e o retorno no alto
    const RY = 78, calc = '#c3c7cf';
    const anel = (raio, cor) => { for (let y = -raio; y <= raio; y++) { const w = Math.sqrt(raio * raio - y * y) | 0; rect(g, cor, M - w, RY + y, w * 2, 1); } };
    anel(62, '#9a9ea8'); anel(61, calc); rect(g, calc, M - 56, RY, 112, H - RY); rect(g, '#9a9ea8', M - 57, RY + 24, 1, H); rect(g, '#9a9ea8', M + 56, RY + 24, 1, H);
    for (let y = RY + 30; y < H; y += 12) { rect(g, '#a7abb4', M - 56, y, 24, 1); rect(g, '#a7abb4', M + 32, y, 24, 1); }
    anel(43, '#868a93'); anel(42, '#e3e6ea'); anel(40, '#41464f'); rect(g, '#e3e6ea', M - 34, RY + 30, 68, H); rect(g, '#868a93', M - 32, RY + 30, 64, H); rect(g, '#41464f', M - 31, RY + 24, 62, H);
    for (let i = 0; i < H * 3; i++) { const x = M - 30 + (r() * 60 | 0), y = RY + 20 + (r() * (H - RY - 20) | 0); rect(g, r() < .5 ? '#3a3f49' : '#4a505a', x, y, 1, 1); }
    for (let y = RY + 56; y < H - 10; y += 16) rect(g, '#e8c23c', M - 1, y, 2, 9);
    anel(15, '#868a93'); anel(14, '#56a548'); S.put(makeTree(31, 'round'), M - 20, RY + 8, 8); S.block(M - 10, RY - 6, 20, 14);
    // terrenos, do portão pra cima: esquerda, direita, esquerda...
    for (let i = 0; i < linhas * 2; i++) {
      const l = lotes[i], esq = i % 2 === 0, y1 = H - 96 - (i >> 1) * P, x0 = esq ? 14 : M + 58, x1 = esq ? M - 58 : W - 14, cx = (x0 + x1) >> 1, base = y1 - 56, beira = esq ? M - 57 : M + 57;
      S.deco(cercaViva(x1 - x0 - 6), x0 + 3, y1 - P - 10, y1 - P + 8); S.block(x0 + (esq ? 4 : 12), y1 - P - 4, x1 - x0 - (esq ? 24 : 12), 8);
      S.put(makeLampiao(), esq ? M - 58 : M + 32, y1 - 74, 6); S.light(esq ? M - 45 : M + 45, y1 - 112, 64, '#ffe3a0');
      if (!l) {   // número ímpar de jogadores: vira uma pracinha
        for (const [dx, dy, k] of [[-80, 60, 'round'], [30, 50, 'pine'], [-20, 100, 'round'], [70, 130, 'round']]) S.put(makeTree(dx * 7 + 900, k), cx + dx, y1 - P + dy + 20, 8);
        S.put(makeBancoPraca(), cx - 16, y1 - 40, 6); continue;
      }
      const caminho = (x, y, w, h) => paintFloor(g, x, y, w, h, 'concrete', '#d9d2c3');
      if (l.casa) {
        const img = houseSprite(l.casa === 'ilha' ? 'praia' : l.casa), dia = img.day, noite = img.night || dia, alt = dia.height, larg = dia.width;
        if (l.casa === 'ilha') {   // a ilha particular vem com a água em volta e uma ponte
          for (let y = -84; y <= 84; y++) { const w = 118 * Math.sqrt(1 - (y / 84) ** 2) | 0; rect(g, Math.abs(y) > 80 ? '#a8e8fb' : (y + 200) % 9 < 1 ? '#4aa3d6' : '#2f8fcb', cx - w, base - 40 + y, w * 2, 1); }
          for (let y = -56; y <= 56; y++) { const w = 88 * Math.sqrt(1 - (y / 56) ** 2) | 0; rect(g, '#e6cc92', cx - w, base - 34 + y, w * 2, 1); }
          for (const dx of [-84, 48]) S.put(makeTree(40 + dx, 'palm'), cx + dx, base + 2, 8);
        }
        const o = { x: cx - (larg >> 1), y: base - alt, w: larg, h: alt, img: dia, key: base }; S.statics.push(o); casas.push({ o, dia, noite });
        S.block(cx - (larg >> 1) + 4, base - alt + 26, larg - 8, alt - 30);
        S.rects.push([cx - larg / 2 + 2, base - alt + 22, larg - 4, alt - 23]);
        caminho(cx - 8, base, 16, 22); caminho(Math.min(cx - 8, beira), base + 8, Math.abs(beira - cx) + 8, 14);
        if (larg < 200) for (const dx of [-larg / 2 - 16, larg / 2 - 8]) S.put(makeTree(7 + (i % 3) * 7, 'bush'), cx + dx, base + 4, 0);
        if (larg < 140 && l.casa !== 'ilha') { const fora = esq ? x0 + 4 : x1 - 44; S.put(makeTree(31 * (1 + i % 6), 'round'), fora, base - 12, 8); S.put(makeTree(17 * (1 + i % 2), i % 3 ? 'pine' : 'round'), fora + (esq ? 6 : -4), base - 74, 8); }
        for (let k = 0; k < 26; k++) { const x = x0 + 14 + (r() * (x1 - x0 - 28) | 0); if (Math.abs(x - cx) < 14) continue; rect(g, '#3f8f3a', x, base + 3, 1, 3); rect(g, ['#ff6b6b', '#ffd166', '#f4f4f4', '#c77dff'][r() * 4 | 0], x - 1, base + 1, 2, 2); }
        S.light(cx, base - 8, 60, '#ffcf7a');
        S.act(cx, base + 8, 'flavor', l.eu ? { title: '🏠 Sua casa', label: 'Entrar', morar: 1, r: 22 } : { title: '🏠 Casa de ' + semTag(l.nome), label: 'Ver', msg: `${l.nome} mora aqui: ${HOUSES[l.casa].nome}`, r: 22 });
        if (l.eu) S.minhaCasa = { x: cx, y: base - alt };
      } else {   // só o terreno: terra batida, estacas e mato
        const tx = x0 + 26, ty = y1 - P + 44, tw = x1 - x0 - 52, th = P - 104;
        rect(g, '#8f6a3e', tx, ty, tw, th); rect(g, '#a67f4e', tx + 2, ty + 2, tw - 4, th - 4);
        for (let k = 0; k < 420; k++) rect(g, ['#b98f5b', '#96703f', '#c49c63'][k % 3], tx + 3 + (r() * (tw - 8) | 0), ty + 3 + (r() * (th - 6) | 0), 2, 1);
        for (let k = 0; k < 34; k++) { const x = tx + (r() * tw | 0), y = ty + (r() * th | 0); rect(g, '#3f8a33', x, y, 1, 4); rect(g, '#6fbb55', x + 2, y + 1, 1, 3); }
        for (const [x, y] of [[tx, ty], [tx + tw - 4, ty], [tx, ty + th - 2], [tx + tw - 4, ty + th - 2]]) { rect(g, '#5a3a22', x, y - 8, 4, 12); rect(g, '#f4f4f4', x, y - 8, 4, 3); }
        for (const y of [ty - 3, ty + th - 5]) for (let x = tx + 4; x < tx + tw - 4; x += 4) rect(g, '#f2e6c8', x, y + (x % 8 ? 0 : 1), 3, 1);
        caminho(Math.min(cx - 8, beira), base + 8, Math.abs(beira - cx) + 8, 14);
      }
      const pl = placaDoLote(l.nome, !!l.casa), px = esq ? M - 62 - pl.width : M + 62;
      S.deco(pl, px, y1 - 32, y1 - 14); S.rects.push([px + 2, y1 - 20, pl.width - 4, 5]);
      S.act(esq ? M - 54 : M + 54, y1 - 14, 'flavor', { title: '🪧 Terreno de ' + semTag(l.nome), label: 'Ler a placa', r: 26,
        msg: l.casa ? `${l.nome}: ${HOUSES[l.casa].nome}` : l.eu ? 'Seu terreno ainda está vazio. Compre uma casa no app ClubHome do celular!' : `${l.nome} ainda não comprou uma casa` });
    }
    // muro da entrada, com a saída da largura da rua
    const muro = muroBairro().day; for (let x = M - 104; x > -48; x -= 48) S.deco(muro, x, H - 28, H); for (let x = M + 56; x < W; x += 48) S.deco(muro, x, H - 28, H);
    S.block(0, H - 28, M - 58, 28); S.block(M + 60, H - 28, M - 60, 28);
    for (let x = 16; x < 24; x++) S.solid[(S.Ht - 1) * S.Wt + x] = 0;
    for (const x of [M - 82, M + 56]) S.put(makeLampiao(), x, H - 34, 6); S.light(M - 69, H - 74, 64, '#ffe3a0'); S.light(M + 69, H - 74, 64, '#ffe3a0');
    S.fx = () => { const noite = darknessAt(gameHour) > .22; for (const c of casas) c.o.img = noite ? c.noite : c.dia; };
    S.fxTop = (ctx, cx, cy, t) => { const m = S.minhaCasa; if (m) ctx.drawImage(homeTag, Math.round(m.x - homeTag.width / 2 - cx), Math.round(m.y - 14 - cy + Math.sin(t / 300) * 1.5)); };
    return S;
  };
  const semTag = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);   // o aviso da tela usa HTML
  // entrou em casa pela rua do bairro: ao sair, volta pra porta (e não pra cidade)
  const antesDaCasa = doInteract;
  doInteract = function (it) {
    if (it && it.morar) { enterInterior('casa_' + casaBase(), { x: BG.x, y: 60, bairro: { x: player.x, y: player.y, ret: INT.ret } }); return; }
    if (it && it.carro && INT && INT.ret && INT.ret.bairro) INT.ret = { x: BG.x, y: 60 };   // saiu de carro: já sai na cidade, no portão
    return antesDaCasa(it);
  };
  const antesDeSair = exitInterior;
  exitInterior = function () {
    const b = INT && INT.ret && INT.ret.bairro;
    if (!b) return antesDeSair();
    if (fading) return;
    fade(() => { INT = getScene('bairro'); INT.ret = b.ret; player.x = b.x; player.y = b.y; player.dir = 0; player.moving = false; camX = player.x; camY = player.y; parts.length = 0; $('loc').textContent = INT.name; uiInterior(); });
  };

  // ---------------- estacionamento VIP e a fila dos craques ----------------
  // As falas são inventadas pro jogo, só resenha.
  const CRAQUES = [
    { nome: 'NEYMAR', titulo: '🤙 Neymar', pele: ['#c98b5c', '#a66c42'], cab: ['#d1a24e', '#a87d33', '#ecc778'], st: 'short', roupa: { top: 'tee', c: '#1d1e22', pants: '#2f5ea8', len: 'long', chain: 1 }, oi: 'Fala, parça! Tá na fila também?', f: {
      futebol: 'Drible é alegria. Se o marcador ficou bravo, é porque deu certo.', noite: 'Festa boa é com os parças. Mas em véspera de jogo, cama cedo, hein!', time: 'O {clube}? Joga bonito que a torcida compra o seu barulho.', conselho: 'Cabeça erguida. Vão te criticar de qualquer jeito, então se diverte.', selecao: 'Aquele pênalti do ouro olímpico em 2016... até hoje eu arrepio.', resenha: 'Meu cabelo já mudou mais que o seu time de formação.' } },
    { nome: 'RONALDINHO', titulo: '😁 Ronaldinho Gaúcho', pele: ['#9a6239', '#7b4a29'], cab: ['#2a1d16', '#170f0a', '#40302a'], st: 'long', roupa: { top: 'tee', c: '#f2c81e', pants: '#f4f4f4', len: 'long', chain: 1 }, oi: 'E aí, craque! Bora de resenha?', f: {
      futebol: 'Olha pra um lado e toca pro outro. O resto é sorriso.', noite: 'Onde tiver um pandeiro, eu já tô dentro.', time: 'O {clube} precisa de alegria. Entra sorrindo que o gol sai.', conselho: 'Brinca com a bola como na rua. Quando virar obrigação, pesou.', selecao: 'Em 2002, contra a Inglaterra, eu quis chutar, sim. Pode anotar.', resenha: 'Quer aprender o elástico? Primeiro aprende o samba.' } },
    { nome: 'ROMARIO', titulo: '🎯 Romário', pele: ['#9a6239', '#7b4a29'], cab: ['#2a1d16', '#170f0a', '#40302a'], st: 'buzz', roupa: { top: 'tee', c: '#2f6fd6', pattern: 'floral', pc: '#f4f4f4', pants: '#d9c49a', len: 'long' }, oi: 'Fala, peixe! Chegou tarde, hein?', f: {
      futebol: 'Na área é um toque só. Quem pensa muito é o zagueiro.', noite: 'A noite nunca me atrapalhou. Mas eu era o Baixinho, né, peixe.', time: 'No {clube}, fica perto do gol que a bola te acha.', conselho: 'Treina o que você faz bem até ninguém conseguir parar.', selecao: '1994 foi nosso. Falei que ia buscar e fui.', resenha: 'Mil gols, peixe. Quer que eu conte um por um? A fila anda.' } },
    { nome: 'RENATO', titulo: '🕶️ Renato Gaúcho', pele: ['#e8b48a', '#c88f66'], cab: ['#8d8d8d', '#6a6a6a', '#b4b4b4'], st: 'long', oculos: 1, roupa: { top: 'jacket', c: '#f4f4f4', inner: '#2f6fd6', pants: '#22242a', len: 'long' }, oi: 'Opa! Veio pedir aula pro professor?', f: {
      futebol: 'Quem sabe joga. Quem não sabe fica estudando na Europa.', noite: 'Praia de manhã, resenha à noite. Disciplina é isso.', time: 'O {clube} comigo no banco era campeão. Tá dado o recado.', conselho: 'Confiança, garoto. Metade do jogo se ganha no vestiário.', selecao: 'Jogador como eu hoje valeria uma fortuna. Várias.', resenha: 'Tenho estátua em Porto Alegre. Você tem o quê? Brincadeira!' } },
    { nome: 'ADRIANO', titulo: '👑 Adriano Imperador', pele: ['#6e4226', '#53301a'], cab: ['#2a1d16', '#170f0a', '#40302a'], st: 'buzz', roupa: { top: 'tee', c: '#c8323a', pants: '#22242a', len: 'short' }, oi: 'Salve! Aqui é o Imperador.', f: {
      futebol: 'De canhota, de longe: fecha o olho e solta a bomba.', noite: 'Gosto mesmo é de estar com os meus, lá da Vila Cruzeiro.', time: 'Dá tudo pelo {clube}, mas não esquece de cuidar da cabeça.', conselho: 'Família em primeiro lugar. Fama passa.', selecao: 'Copa América 2004, gol no último lance da final. Inesquecível.', resenha: 'Família reunida e chinelo no pé: luxo é isso.' } },
    { nome: 'RONALDO', titulo: '⚡ Ronaldo Fenômeno', pele: ['#c98b5c', '#a66c42'], cab: ['#2a1d16', '#170f0a', '#40302a'], st: 'bald', roupa: { top: 'jacket', c: '#24479a', inner: '#f2f2f2', pants: '#1d1f24', len: 'long' }, oi: 'E aí, fenômeno em formação?', f: {
      futebol: 'Arranca pra cima. Zagueiro correndo de costas sofre.', noite: 'Festa é ótima pra comemorar. Então ganha antes.', time: 'O {clube} tem futuro? Já pensei até em comprar clube, sabia?', conselho: 'Lesão, crítica, tudo passa. Volta mais forte.', selecao: 'Dois gols na final de 2002. Depois de tudo, foi demais.', resenha: 'Aquele cabelo de 2002 foi estratégia. Só falaram dele.' } },
    { nome: 'VAMPETA', titulo: '🤸 Vampeta', pele: ['#9a6239', '#7b4a29'], cab: ['#2a1d16', '#170f0a', '#40302a'], st: 'bald', roupa: { top: 'tee', c: '#2fa35a', pattern: 'floral', pc: '#f2c81e', pants: '#f4f4f4', len: 'short' }, oi: 'Meu rei! Senta que lá vem história.', f: {
      futebol: 'Volante bom rouba a bola e ainda ri do atacante.', noite: 'Eu não vou à festa. A festa é que me chama.', time: 'Me contrata no {clube} que a resenha do vestiário eu garanto.', conselho: 'Leva a sério o jogo e leve o resto.', selecao: 'Penta, meu filho! E cambalhota na rampa do Planalto.', resenha: 'Tenho mais história que jogo na carreira.' } },
    { nome: 'GABIGOL', titulo: '💪 Gabigol', pele: ['#c98b5c', '#a66c42'], cab: ['#d1a24e', '#a87d33', '#ecc778'], st: 'short', oculos: 1, roupa: { top: 'tee', c: '#111111', pants: '#c8323a', len: 'short', chain: 1 }, oi: 'Hoje tem gol? Então tem festa.', f: {
      futebol: 'Atacante vive de gol. Fez, levanta o braço e mostra o muque.', noite: 'Só entro se tiver música alta e motivo pra comemorar.', time: 'No {clube}, decide nos minutos finais que viram a sua história.', conselho: 'Faz a sua marca. A torcida tem que copiar sua comemoração.', selecao: 'Lima, 2019: dois gols no fim. Quem viu, viu.', resenha: 'A plaquinha tá no carro. Sempre anda comigo.' } },
  ];
  const TEMAS = [['futebol', '⚽ Futebol'], ['noite', '🎉 Noite'], ['time', '🏟️ Meu clube'], ['conselho', '💡 Conselho'], ['selecao', '🏆 Glórias'], ['resenha', '😂 Resenha']];
  const filaX = (i) => Math.round((53 + i * 2.55) * TS), FILA_Y = 27 * TS + 10;

  function fazGuarita() {
    return dayNight(34, 40, (g, lit) => {
      rect(g, '#f2c94c', 0, 0, 34, 9); rect(g, '#5a2a8a', 2, 9, 30, 31); rect(g, lit ? '#ffe9a0' : '#8fd0f0', 6, 13, 22, 12);
      rect(g, '#3a1a5a', 2, 28, 30, 3);
      ptext(g, 'VALET', 17 - textW('VALET') / 2, 2, '#2a1040'); ptext(g, 'R$', 17 - textW('R$') / 2, 33, '#f2c94c');
    });
  }
  function fazPlaquinha(t, cor, bolinha) {
    const x = bolinha ? 7 : 3, w = textW(t) + x + 3;
    return dayNight(w, 9, (g) => { rect(g, 'rgba(12,10,26,.86)', 0, 0, w, 9); if (bolinha) rect(g, bolinha, 2, 3, 3, 3); ptext(g, t, x, 2, cor || '#ffd23f'); }, 'rgba(0,0,0,0)');
  }
  const antesDoVip = buildWorld;
  buildWorld = function () {
    antesDoVip();
    placeSprite(fazGuarita(), 52 * TS + 4, 25 * TS + 6, {}); setSolid(52, 24, 3, 1);
    const corda = makeRope(); for (let x = 55; x < 71; x += 2) placeSprite(corda, x * TS, 25 * TS + 6, {});
    CRAQUES.forEach((c, i) => {
      c.ponto = addInteract({ x: filaX(i), y: FILA_Y + 8, r: 22, kind: 'flavor', title: c.titulo, label: 'Trocar uma ideia', craque: c });
    });
  };
  const antesDoChao = renderGround;
  renderGround = function () {
    antesDoChao();
    const g = groundCanvas.getContext('2d');
    for (const [x, y] of [49, 52, 55, 58, 61, 64, 67, 70, 75, 78].map((x) => [x, 30]).concat([50, 53, 56, 59, 62, 65, 68, 76].map((x) => [x, 32]))) {   // calçada da fama, de ponta a ponta
      const cx = x * TS + 8, cy = y * TS + 8;
      g.fillStyle = '#e0b54a'; g.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, raio = k % 2 ? 3 : 8; g.lineTo(cx + Math.cos(a) * raio, cy + Math.sin(a) * raio); }
      g.fill();
    }
    mato(g);
  };
  // mata fechada na borda do mapa (só desenho: não muda o tamanho nem onde dá pra andar)
  function mato(g) {
    const r = mulberry(909), mini = miniBase.getContext('2d');
    const naBorda = (x, y) => x <= 3 || x >= MW - 5 || y <= 3;
    const livre = (x, y) => naBorda(x, y) && ground[y * MW + x] === T_.GRASS;
    const folhas = ['#245c22', '#2e7029', '#3a8531', '#4c9c3a'];
    const bola = (cx, cy, raio, cor) => { for (let j = -raio; j <= raio; j++) { const m = Math.sqrt(raio * raio - j * j) | 0; rect(g, cor, cx - m, cy + j, m * 2 + 1, 1); } };
    for (let ty = 0; ty < MH; ty++) for (let tx = 0; tx < MW; tx++) {
      if (!livre(tx, ty)) continue;
      const X = tx * TS, Y = ty * TS;
      rect(g, '#387a2e', X, Y, TS, TS);
      for (let i = 0; i < 14; i++) {   // capim alto
        const x = X + (r() * 15 | 0), y = Y + (r() * 11 | 0);
        rect(g, folhas[(r() * 4) | 0], x, y, 1, 3 + (r() * 3 | 0));
      }
      if (r() < .8) {   // moita
        const cx = X + 5 + (r() * 6 | 0), cy = Y + 6 + (r() * 5 | 0), raio = 4 + (r() * 3 | 0);
        bola(cx + 1, cy + 2, raio, 'rgba(10,30,8,.35)'); bola(cx, cy, raio, folhas[0]); bola(cx - 1, cy - 1, raio - 2, folhas[1 + (r() * 2 | 0)]); bola(cx - 2, cy - 2, 1, folhas[3]);
        if (r() < .12) rect(g, ['#ffd166', '#f4f4f4', '#ff6b6b'][(r() * 3) | 0], cx, cy - 1, 2, 2);
      }
      rect(mini, '#2f6b2a', tx, ty, 1, 1);
    }
  }
  const antesDaTurma = spawnNPCs;
  spawnNPCs = function () {
    antesDaTurma();
    CRAQUES.forEach((c, i) => {
      const o = Object.assign({ cD: shade(c.roupa.c, -.22), pantsD: shade(c.roupa.pants, -.2), inner: '#f2f2f2', shoes: '#f4f4f4' }, c.roupa);
      const look = { skin: c.pele[0], skinD: c.pele[1], hair: c.cab[0], hairD: c.cab[1], hairL: c.cab[2], style: c.st, outfit: o, acc: { oculos: !!c.oculos } };
      c.npc = passeante(look, RONDAS[i % RONDAS.length], 13 + (i % 4) * 3, filaX(i), FILA_Y);
      c.placa = fazPlaquinha(c.nome).day;
      c.rua = c.npc;
      npcs.push(c.npc);
    });
    maisGente();
  };
  // por onde os craques circulam (em quadradinhos): tapete, corredor do estacionamento e calçada da fama
  const RONDAS = [[53, 26, 18, 2.5], [52, 29.5, 13, 2.5], [52, 29, 13, 3], [53, 26, 18, 5], [48.5, 29, 4, 3]];
  function passeante(look, area, spd, x, y) {
    return { kind: 'wander', x, y, tx: x, ty: y, wait: Math.random() * 3, spd, area, look, dir: 0, anim: Math.random() * 9, moving: false, hop: 0, emote: 0, face: 1 };
  }
  // mais gente na rua: passeando nos quarteirões e andando pelas calçadas
  function maisGente() {
    const r = mulberry(1906);
    const ponto = (a) => { for (let k = 0; k < 30; k++) { const x = (a[0] + r() * a[2]) * TS, y = (a[1] + r() * a[3]) * TS; if (!bodySolid(x, y)) return [x, y]; } return null; };
    const grupo = (n, area, tipo) => { for (let i = 0; i < n; i++) { const p = ponto(area); if (p) npcs.push(passeante(randLook(r, tipo), area, 14 + r() * 14, p[0], p[1])); } };
    grupo(7, [48.5, 21.5, 19, 11], 'fancy');   // chegando no Club Palace
    grupo(4, [48.5, 21.5, 19, 11], 'city');
    grupo(8, [9, 10, 33, 22], 'city');     // praça
    grupo(6, [48.5, 46.3, 30, 12], 'fancy');   // cassino e balada
    grupo(4, [9, 50.5, 17, 7], 'fancy');   // pátio da AutoClub
    grupo(6, [28, 46, 13, 12], 'city');    // pagode
    grupo(10, [3, HR[NH] + 7.5, MW - 7, 4], 'beach');   // areia
    for (const [y, x0, x1] of [[8, 7, 42], [8, 47, 80], [33, 7, 42], [33, 47, 80], [38, 7, 42], [38, 47, 80], [59, 7, 80]]) {
      for (let i = 0; i < 2; i++) {
        npcs.push({ kind: 'line', a: [x0 * TS, y * TS + 10], b: [x1 * TS, y * TS + 10], t: r(), dirS: r() < 0.5 ? 1 : -1, spd: 20 + r() * 14, pause: 0,
          look: randLook(r, 'city'), x: x0 * TS, y: y * TS + 10, dir: 0, anim: 0, moving: true, hop: 0, emote: 0 });
      }
    }
  }

  // a conversa
  const papo = document.createElement('div'); papo.id = 'tcPapo'; papo.className = 'card hidden'; papo.setAttribute('role', 'dialog'); papo.setAttribute('aria-label', 'Conversa');
  document.body.appendChild(papo);
  let falandoCom = null;
  function fimDoPapo() { if (!falandoCom) return; if (falandoCom.npc) falandoCom.npc.dir = 0; falandoCom = null; papo.classList.add('hidden'); }
  function dizer(c, fala) {
    const clube = (D && D.club && (D.club.short || D.club.name)) || 'seu time';
    papo.querySelector('p').textContent = fala.replace('{clube}', clube);
  }
  function abrirPapo(c) {
    falandoCom = c; soltarControles();
    if (c.npc) { const dx = player.x - c.npc.x, dy = player.y - c.npc.y; c.npc.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0); }
    papo.innerHTML = '<h3></h3><p aria-live="polite"></p><div class="temas"></div>';
    papo.querySelector('h3').textContent = c.titulo;
    const caixa = papo.querySelector('.temas');
    const botao = (rotulo, acao) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = rotulo; b.onclick = () => { b.blur(); acao(); }; caixa.appendChild(b); };
    for (const [id, rotulo] of TEMAS) botao(rotulo, () => dizer(c, c.f[id]));
    botao('👋 Falou!', fimDoPapo);
    dizer(c, c.oi); papo.classList.remove('hidden');
  }
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && falandoCom) { e.preventDefault(); e.stopImmediatePropagation(); fimDoPapo(); } }, true);
  const antesDoNPC = updateNPC;
  updateNPC = function (n, dt) {
    if (n.craqueParado) { n.moving = false; return; }
    if (n.rota) {   // a caminho da festa: vai direto, sem desviar de nada
      if (!n.rota.length) { n.moving = false; return; }   // já chegou: espera ser tirado da rua
      const alvo = n.rota[0], dx = alvo[0] - n.x, dy = alvo[1] - n.y, d = Math.hypot(dx, dy), passo = 46 * dt;
      if (d <= passo) { n.x = alvo[0]; n.y = alvo[1]; n.rota.shift(); if (!n.rota.length) n.foi = true; return; }
      n.x += (dx / d) * passo; n.y += (dy / d) * passo; n.moving = true; n.anim += passo;
      n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
      return;
    }
    antesDoNPC(n, dt);
  };
  const antesDoQuadro = render;
  render = function () {
    antesDoQuadro();
    if (INT) return;
    nomes(Math.round(clamp(camX - VW / 2, 0, WW - VW)), Math.round(clamp(camY - VH / 2, 0, WH - VH)), (c) => c.npc && c.npc === c.rua);
  };
  function nomes(cx, cy, quem) {
    for (const c of CRAQUES) if (quem(c)) ctx.drawImage(c.placa, Math.round(c.npc.x - c.placa.width / 2) - cx, Math.round(c.npc.y) - 34 - cy);
  }
  const antesDeDentro = renderInterior;
  renderInterior = function () {
    antesDeDentro();
    const S = INT; if (!S) return;
    const cx = S.W <= VW ? -Math.floor((VW - S.W) / 2) : Math.round(clamp(camX - VW / 2, 0, S.W - VW));
    const cy = S.H <= VH ? -Math.floor((VH - S.H) / 2) : Math.round(clamp(camY - VH / 2, 0, S.H - VH));
    nomes(cx, cy, (c) => c.npc && S.npcs.includes(c.npc));
  };

  // ---------------- de noite os craques vão pras festas: o lugar de cada um muda a cada dia ----------------
  const FESTAS = { vip: 'Club Palace', balada: 'The Club Nights', pagode: 'Pagode' };
  let eraNoite = null, noites = 0, chaveNoite = '';
  const escuro = () => gameHour >= 18 || gameHour < 5;
  function sortear(chave) {
    let h = 7; for (const ch of chave) h = (h * 31 + ch.charCodeAt(0)) | 0;
    const r = mulberry(h >>> 0), ordem = CRAQUES.map((_, i) => i);
    for (let i = ordem.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
    const lugares = Object.keys(FESTAS), comeca = (r() * 3) | 0;
    ordem.forEach((i, k) => { CRAQUES[i].festa = lugares[(k + comeca) % 3]; });
  }
  function anoitecer(vendoSair) {
    chaveNoite = 'noite-' + ((D && D.day) || 'previa-' + ++noites); sortear(chaveNoite);
    for (const c of CRAQUES) {
      const n = c.rua; c.ponto.r = 0;
      if (!vendoSair) { const k = npcs.indexOf(n); if (k >= 0) npcs.splice(k, 1); c.npc = null; continue; }
      // VIP entra pela porta; os outros saem pela calçada
      n.foi = false; n.craqueParado = false;
      n.rota = c.festa === 'vip' ? [[n.x, 27 * TS + 8], [73 * TS, 27 * TS + 8], [73 * TS, 22 * TS]] : [[n.x, 33 * TS + 8]];
    }
    const lista = Object.entries(FESTAS).map(([id, nome]) => nome + ': ' + CRAQUES.filter((c) => c.festa === id).map((c) => c.nome).join(', '));
    toast('🌙 Os craques foram pra noite! ' + lista.join(' · '));
  }
  function amanhecer() {
    chaveNoite = '';
    for (const c of CRAQUES) {
      const n = c.rua, i = CRAQUES.indexOf(c);
      delete n.rota; n.foi = false; Object.assign(n, { x: filaX(i), y: FILA_Y, tx: filaX(i), ty: FILA_Y, wait: 1 });
      if (!npcs.includes(n)) npcs.push(n);
      c.npc = n; c.ponto.r = 22; c.festa = null;
    }
  }
  // dentro da festa: entra quem foi sorteado pra lá
  function povoar(S) {
    const chave = escuro() && FESTAS[S.id] ? chaveNoite + S.id : '';
    if (S.craquesDe === chave) return;
    S.craquesDe = chave;
    S.npcs = S.npcs.filter((n) => !n.craque);
    S.interacts = S.interacts.filter((i) => !i.craque);
    if (!chave) return;
    const r = Math.random, a = S.area;
    for (const c of CRAQUES.filter((q) => q.festa === S.id)) {
      let x = S.W / 2, y = S.H / 2;
      for (let k = 0; k < 60; k++) { const px = (a[0] + r() * a[2]) * TS, py = (a[1] + r() * a[3]) * TS; if (!bodySolid(px, py) && Math.hypot(px - player.x, py - player.y) > 30) { x = px; y = py; break; } }
      c.npc = passeante(c.rua.look, a, 12, x, y); c.npc.craque = c;
      S.npcs.push(c.npc);
      S.interacts.push({ x, y: y + 6, r: 22, kind: 'flavor', title: c.titulo, label: 'Trocar uma ideia', craque: c });
    }
  }
  function noiteDosCraques() {
    const noite = escuro();
    if (noite !== eraNoite) { const primeira = eraNoite === null; eraNoite = noite; fimDoPapo(); if (noite) anoitecer(!primeira && !INT); else if (!primeira) amanhecer(); }
    else if (noite && D && D.day && chaveNoite !== 'noite-' + D.day) anoitecer(false);   // o dia do jogo virou
    for (const c of CRAQUES) if (c.rua && c.rua.foi) { const k = npcs.indexOf(c.rua); if (k >= 0) npcs.splice(k, 1); c.rua.foi = false; delete c.rua.rota; c.npc = null; }
    if (INT) {
      povoar(INT);
      for (const it of INT.interacts) if (it.craque && it.craque.npc) { it.x = it.craque.npc.x; it.y = it.craque.npc.y + 6; }
    }
  }
  const antesDoPapo = updatePlayer;
  updatePlayer = function (dt) {
    noiteDosCraques();
    for (const c of CRAQUES) if (c.npc) {
      if (c.npc === c.rua) { c.ponto.x = c.npc.x; c.ponto.y = c.npc.y + 6; }
      c.npc.craqueParado = !c.npc.rota && (falandoCom === c || (!player.inVeh && Math.hypot(player.x - c.npc.x, player.y - c.npc.y) < 24));
    }
    antesDoPapo(dt);
    if (falandoCom && (!falandoCom.npc || Math.hypot(player.x - falandoCom.npc.x, player.y - falandoCom.npc.y) > 48)) fimDoPapo();   // saiu andando: acabou o papo
  };

  // ---------------- celular: os apps abrem de verdade ----------------
  const APPS = { clubgram: '/celular/clubgram', clubbank: '/celular/banco', autoclub: '/celular/autoclub', clubfy: '/celular/clubfy', clubshop: '/celular/clubshop', clubhome: '/celular/clubhome' };
  const phone = $('phone'), pbody = phone.querySelector('.pbody');
  // 5º app na tela do celular: aperta as fileiras pra caber
  PH_APPS.push({ id: 'clubshop', nome: 'ClubShop' }, { id: 'clubhome', nome: 'ClubHome' });   // 6º app: ClubHome (casas e apartamentos)
  PH_CELL.splice(0, PH_CELL.length, [31, 84], [89, 84], [31, 128], [89, 128], [31, 172], [89, 172]);
  PH.icons = null; PH.wall = null;
  const antesDoIcone = phIcon;
  phIcon = function (id) {
    if (id === 'clubhome') {   // ClubHome: casinha de pixel branca com telhado dourado
      const [c, g] = cv(30, 30);
      for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) if (phInRR(x, y, 30, 8)) { g.fillStyle = phMix(['#35c27a', '#0f5132'], y / 29); g.fillRect(x, y, 1, 1); }
      phPattern(g, ['.......##.......', '......####......', '.....##rr##.....', '....##rrrr##....', '...##rrrrrr##...', '..##rrrrrrrr##..', '.##rrrrrrrrrr##.', '..############..', '..#ww#####dd##..', '..#ww#####dd##..', '..########dd##..', '..########dd##..', '..############..'], 7, 8,
        { '#': '#ffffff', r: '#f2c230', w: '#7fd4ff', d: '#0f5132' });
      return c;
    }
    if (id !== 'clubshop') return antesDoIcone(id);
    const [c, g] = cv(30, 30);
    for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) if (phInRR(x, y, 30, 8)) { g.fillStyle = phMix(['#ff8a3d', '#e0356b'], (x + y) / 58); g.fillRect(x, y, 1, 1); }
    phPattern(g, ['....######....', '...##....##...', '...#......#...', '##############', '##############', '###wwww#######', '##ww##########', '##ww##########', '##ww##########', '###wwww#######', '##############', '.############.'], 8, 9, { '#': '#ffffff', w: '#e0356b' });
    return c;
  };
  const frame = document.createElement('iframe'); frame.className = 'tcApp'; frame.title = 'App do celular'; frame.setAttribute('allow', 'autoplay; clipboard-write');
  // barra do celular: voltar (dentro de um app) e fechar
  const nav = document.createElement('div'); nav.className = 'tcNav';
  const botaoNav = (classe, texto, acao) => { const b = document.createElement('button'); b.type = 'button'; b.className = classe; b.textContent = texto; b.onclick = (e) => { e.stopPropagation(); b.blur(); acao(); }; nav.appendChild(b); };
  botaoNav('tcVoltar', '‹ Voltar', () => fecharApp());
  botaoNav('tcFechar', '✕ Fechar', () => closePhone());
  pbody.appendChild(frame);
  function abrirApp(id) {
    if (!APPS[id] || !PH.open) return;
    phone.classList.add('app');
    if (id === 'clubfy') { phone.classList.add('clubfy'); pintarRadio(); return; }   // a música toca na própria cidade, pra não parar ao fechar o celular
    frame.src = APPS[id];
  }
  function fecharApp() { if (!phone.classList.contains('app')) return; phone.classList.remove('app', 'clubfy'); frame.src = 'about:blank'; phDraw(); }
  $('phc').addEventListener('pointerup', (e) => { const i = phHit(e); if (i >= 0) setTimeout(() => abrirApp(PH_APPS[i].id), 90); });
  const origClose = closePhone;
  closePhone = function () { fecharApp(); origClose(); };
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && phone.classList.contains('app')) { e.preventDefault(); e.stopImmediatePropagation(); fecharApp(); } }, true);

  // ---------------- Clubfy: 4 estações do YouTube ----------------
  // id = uma live (watch?v=...); lista = uma playlist (list=...), que toca uma música atrás da outra. O canal precisa deixar incorporar.
  const RADIOS = [
    { id: 'iXSbnL56SWs', nome: 'Pagode', canal: 'Estação oficial do Menos É Mais', ic: '🪘', cor: '#f2c94c' },
    { id: '9_n7iXWNVd0', dura: 3441, nome: 'Trap', canal: 'Set RJ 2026: Orochi, Chefin, Poze', ic: '🎤', cor: '#9b59ff' },
    { id: 'PPKDCxvJJng', dura: 3624, nome: 'Funk', canal: 'Set 2026: Ryan SP, IG, Negão Original', ic: '🔊', cor: '#ff4f7b' },
    { id: '_yqZmMFN5l8', dura: 4777, nome: 'Sertanejo', canal: 'Sertanejo 2026, as mais tocadas', ic: '🤠', cor: '#47e584' },
  ];
  let radio = null, tocando = false, radioErro = false;
  const app = document.createElement('div'); app.className = 'tcClubfy'; pbody.appendChild(app);
  // o vídeo mora dentro do app; na cidade fica só a barrinha de tocar/pausar (o iframe nunca muda de lugar, pra não recarregar)
  app.innerHTML = '<h3><span>●</span> Clubfy</h3><p>Toque numa rádio ou busque a sua música. Pode fechar o celular que a música continua.</p><div class="video hidden"></div>'
    + '<form class="busca" role="search"><input type="text" maxlength="200" placeholder="Música, artista ou link do YouTube" aria-label="Buscar música" autocomplete="off"><button type="submit" class="btn">Buscar</button></form><div class="achados" aria-live="polite"></div><div class="faixas"></div>';
  const video = app.querySelector('.video'), faixas = app.querySelector('.faixas'), busca = app.querySelector('.busca'), achados = app.querySelector('.achados');

  // ---- buscar qualquer música (trap, funk ou o que quiser) ----
  addEventListener('keydown', (e) => { if (e.target === busca.firstChild && e.code !== 'Escape') e.stopImmediatePropagation(); }, true);   // digitar não anda nem fecha o celular
  let lista = [];   // resultados: toca um atrás do outro
  const tocarAchado = (i) => { const v = lista[i]; if (v) escolher({ id: v.id, nome: v.titulo, canal: v.canal, ic: '🎵', achado: i }); };
  const recado = (t) => { achados.textContent = ''; const p = document.createElement('p'); p.textContent = t; achados.appendChild(p); };
  busca.onsubmit = async (e) => {
    e.preventDefault();
    const q = busca.firstChild.value.trim(); if (q.length < 2) return;
    const link = q.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|live)\/)([\w-]{11})/);
    if (link) { lista = []; achados.textContent = ''; return escolher({ id: link[1], nome: 'Música do link', ic: '🎵' }); }
    recado('Procurando…');
    try {
      const r = await fetch('/api/musica?q=' + encodeURIComponent(q)), d = await r.json();
      if (!r.ok) return recado('Não deu pra buscar agora. Cole o link do YouTube da música.');
      lista = d.itens;
      if (!lista.length) return recado('Nada encontrado. Tente outro nome ou cole o link do YouTube.');
      achados.textContent = '';
      lista.forEach((v, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'faixa';
        b.innerHTML = '<span><b></b><small></small></span><em>▶</em>';
        const texto = (s) => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent;   // o YouTube manda &amp; etc.
        v.titulo = texto(v.titulo);
        b.querySelector('b').textContent = v.titulo; b.querySelector('small').textContent = v.canal;
        b.onclick = (ev) => { ev.stopPropagation(); b.blur(); tocarAchado(i); };
        achados.appendChild(b);
      });
    } catch (_) { recado('Não deu pra buscar agora.'); }
  };
  const mini = document.createElement('div'); mini.id = 'tcRadio'; mini.className = 'card hidden';
  mini.innerHTML = '<div class="barra"><span class="nome"></span><button type="button" class="btn toca"></button><button type="button" class="btn fecha" aria-label="Desligar a rádio">✕</button></div>';
  document.body.appendChild(mini);
  let tela = null;   // o vídeo
  const mandar = (func) => { if (tela && tela.contentWindow) tela.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: [] }), 'https://www.youtube.com'); };
  // vídeo gravado (tem "dura", em segundos): cada vez que liga pela lista começa num ponto sorteado
  function escolher(r, daBarra) {
    if (radio === r && !radioErro && (!r.dura || tocando || daBarra)) { tocando = !tocando; mandar(tocando ? 'playVideo' : 'pauseVideo'); return pintarRadio(); }
    radio = r; tocando = true; radioErro = false;
    if (tela) tela.remove();
    tela = document.createElement('iframe'); tela.title = 'Rádio ' + r.nome; tela.allow = 'autoplay; encrypted-media'; tela.referrerPolicy = 'strict-origin-when-cross-origin';
    tela.src = 'https://www.youtube.com/embed/' + (r.lista ? 'videoseries?list=' + r.lista + '&loop=1&' : r.id + '?') + (r.dura ? 'start=' + Math.floor(Math.random() * (r.dura - 300)) + '&' : '') + 'autoplay=1&playsinline=1&rel=0&enablejsapi=1&origin=' + encodeURIComponent(location.origin);
    const esta = tela;
    tela.onload = () => { if (esta.contentWindow) esta.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'clubfy' }), 'https://www.youtube.com'); };
    video.appendChild(tela); video.classList.remove('hidden'); mini.classList.remove('hidden'); app.scrollTop = 0; pintarRadio();
  }
  function desligar() { radio = null; tocando = false; if (tela) tela.remove(); tela = null; video.classList.add('hidden'); mini.classList.add('hidden'); pintarRadio(); }
  addEventListener('message', (e) => {   // o que o vídeo avisa: tocando, pausado ou fora do ar
    if (e.origin !== 'https://www.youtube.com' || !tela || e.source !== tela.contentWindow) return;
    let m; try { m = JSON.parse(e.data); } catch (_) { return; }
    if (m.event === 'onError' && radio.lista) return mandar('nextVideo');   // música bloqueada: pula
    if (radio.achado !== undefined && (m.event === 'onError' || (m.info && m.info.playerState === 0))) return tocarAchado(radio.achado + 1);
    if (m.event === 'onError') { radioErro = true; tocando = false; return pintarRadio(); }
    const s = m.info && m.info.playerState;
    if ((s === 1 || s === 2) && tocando !== (s === 1)) { tocando = s === 1; pintarRadio(); }
  });
  function pintarRadio() {
    mini.querySelector('.nome').textContent = radio ? radio.ic + ' ' + radio.nome : '';
    const t = mini.querySelector('.toca'); t.textContent = tocando ? '⏸' : '▶'; t.setAttribute('aria-label', tocando ? 'Pausar' : 'Tocar');
    faixas.innerHTML = '';
    for (const r of RADIOS) {
      const on = radio === r, b = document.createElement('button'); b.type = 'button'; b.className = 'faixa' + (on ? ' on' : '');
      b.setAttribute('aria-label', (on && tocando ? 'Pausar ' : 'Tocar ') + r.nome);
      b.innerHTML = `<i style="background:${r.cor}">${r.ic}</i><span><b></b><small></small></span><em>${on && tocando ? '⏸' : '▶'}</em>`;
      b.querySelector('b').textContent = r.nome;
      b.querySelector('small').textContent = on && radioErro ? 'fora do ar agora' : r.canal;
      b.onclick = (e) => { e.stopPropagation(); b.blur(); escolher(r); };
      faixas.appendChild(b);
    }
  }
  mini.querySelector('.toca').onclick = (e) => { e.currentTarget.blur(); if (radio) escolher(radio, true); };
  mini.querySelector('.fecha').onclick = (e) => { e.currentTarget.blur(); desligar(); };
  pintarRadio();
  pbody.appendChild(nav);

  // ---------------- os outros humanos do save: online andam de verdade, offline passeiam como NPC ----------------
  const humanos = new Map();   // id → { nome, npc, placa, online, pos }
  const PASSEIOS = [[9, 10, 33, 22], [49, 13, 17, 12], [8, 32.6, 34, 2], [48.5, 46.3, 30, 3], [28, 46, 13, 12]];
  const PASSEIOS_NOITE = [[49, 13, 17, 12], [48.5, 46.3, 30, 3], [28, 46, 13, 12]];
  function visual(h) {
    const ap = h.ap || {}, sk = SKINS[ap.skin ?? 1] || SKINS[1], hc = HAIR[ap.hairColor ?? 0] || HAIR[0];
    const c = (h.cores && h.cores.primary) || '#4a78c4', c2 = (h.cores && h.cores.secondary) || '#ffffff';
    return { skin: sk, skinD: shade(sk, -0.16), hair: hc, hairD: shade(hc, -0.3), hairL: shade(hc, 0.25), style: STYLE[ap.hair] || 'short', acc: {},
      outfit: { top: 'jersey', c, cD: shade(c, -0.2), collar: c2, pants: '#f4f4f4', pantsD: '#d0d3d8', len: 'short', socks: '#f4f4f4', shoes: '#1b1b1b' } };
  }
  window.TheClubLook = (id) => { const h = humanos.get(id); return h ? (h.npc && h.npc.look) || visual(h) : null; };
  function passeio(h) {
    let n = 0; for (const ch of h.id) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
    const roteiro = escuro() ? PASSEIOS_NOITE : PASSEIOS;
    const a = roteiro[n % roteiro.length];
    for (let k = 0; k < 40; k++) { const x = (a[0] + Math.random() * a[2]) * TS, y = (a[1] + Math.random() * a[3]) * TS; if (INT || !isSolidPx(x, y)) return passeante(visual(h), a, 15, x, y); }
    return passeante(visual(h), a, 15, (a[0] + 1) * TS, (a[1] + 1) * TS);
  }
  const placaDe = (h) => fazPlaquinha(h.nome.toUpperCase().slice(0, 14), h.online ? '#ffffff' : '#9aa3b8', h.online ? '#47e584' : '#6b7288').day;
  function ficarOnline(h, sim) {
    if (h.online === sim && h.npc) return;
    tirar(h); h.online = sim; h.pos = null;
    h.npc = sim ? { kind: 'human', x: -99, y: -99, dir: 0, anim: 0, moving: false, hop: 0, emote: 0, look: visual(h) } : passeio(h);
    h.npc.humano = h; h.placa = placaDe(h);
  }
  function tirar(h) {
    if (!h.npc) return;
    for (const lista of [npcs, INT && INT.npcs]) if (lista) { const k = lista.indexOf(h.npc); if (k >= 0) lista.splice(k, 1); }
  }
  addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    const m = e.data; if (!m || typeof m !== 'object') return;
    if (m.type === 'theclub:gente') {
      const vivos = new Set();
      for (const p of m.gente) {
        vivos.add(p.id); let h = humanos.get(p.id);
        if (!h) { h = { id: p.id, online: false }; humanos.set(p.id, h); }
        Object.assign(h, { nome: p.nome || 'Jogador', ap: p.ap, cores: p.cores });
        if (!h.online) { tirar(h); h.npc = null; }
        ficarOnline(h, h.online);
      }
      for (const [id, h] of humanos) if (!vivos.has(id)) { tirar(h); humanos.delete(id); }
    } else if (m.type === 'theclub:online') {
      const on = new Set(m.ids);
      for (const h of humanos.values()) if (h.online !== on.has(h.id)) ficarOnline(h, on.has(h.id));
      mandarEu(true);   // quem acabou de chegar precisa saber onde você está
    } else if (m.type === 'theclub:pos') {
      const p = m.p, h = p && humanos.get(p.id);
      if (!h || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
      if (!h.online) ficarOnline(h, true);
      if (p.look && p.look.outfit) h.npc.look = p.look;
      const pulou = !h.pos || h.pos.l !== p.l || Math.hypot(p.x - h.npc.x, p.y - h.npc.y) > 96;
      h.pos = p; if (pulou) { h.npc.x = p.x; h.npc.y = p.y; }
    }
  });
  // suave: cada quadro anda um pedaço até a última posição que chegou
  const antesDoHumano = updateNPC;
  updateNPC = function (n, dt) {
    if (n.kind !== 'human') return antesDoHumano(n, dt);
    const p = n.humano && n.humano.pos; if (!p) return;
    const k = Math.min(1, dt * 10);
    n.x += (p.x - n.x) * k; n.y += (p.y - n.y) * k;
    n.dir = p.d; n.moving = !!p.m; if (p.m) n.anim += 58 * dt;
  };
  // cada um aparece onde está: na rua ou dentro do mesmo lugar que você
  function posicionarHumanos() {
    for (const h of humanos.values()) {
      if (!h.npc) continue;
      const lugar = h.online ? (h.pos ? h.pos.l : null) : '';
      const lista = lugar === '' ? npcs : (INT && INT.id === lugar ? INT.npcs : null);
      for (const l of [npcs, INT && INT.npcs]) if (l && l !== lista) { const k = l.indexOf(h.npc); if (k >= 0) l.splice(k, 1); }
      if (lista && !lista.includes(h.npc)) lista.push(h.npc);
    }
  }
  const antesDoCorpo = drawChar;
  drawChar = function (n, cx, cy) {
    const v = n.humano && n.humano.online && n.humano.pos && n.humano.pos.v;
    if (v && VEH[v.t]) return drawVeh({ x: n.x, y: n.y - 4, ang: v.a }, cx, cy, v.t, true);
    return antesDoCorpo(n, cx, cy);
  };
  function nomesDosHumanos(cx, cy, lista) {
    for (const h of humanos.values()) if (h.npc && lista.includes(h.npc)) ctx.drawImage(h.placa, Math.round(h.npc.x - h.placa.width / 2) - cx, Math.round(h.npc.y) - 34 - cy);
  }
  const antesDaRua = render;
  render = function () {
    antesDaRua();
    if (!INT) nomesDosHumanos(Math.round(clamp(camX - VW / 2, 0, WW - VW)), Math.round(clamp(camY - VH / 2, 0, WH - VH)), npcs);
  };
  const antesDaSala = renderInterior;
  renderInterior = function () {
    antesDaSala();
    const S = INT; if (!S) return;
    nomesDosHumanos(S.W <= VW ? -Math.floor((VW - S.W) / 2) : Math.round(clamp(camX - VW / 2, 0, S.W - VW)), S.H <= VH ? -Math.floor((VH - S.H) / 2) : Math.round(clamp(camY - VH / 2, 0, S.H - VH)), S.npcs);
  };
  // onde eu estou (só manda quando muda; a cada 3 s manda tudo de novo)
  let ultimoEu = '', ultimoLook = '', ultimoCheio = 0;
  function mandarEu(forcar) {
    if (!TOP) return;
    const v = player.inVeh, p = { x: Math.round(player.x), y: Math.round(player.y), d: player.dir, m: player.moving ? 1 : 0, l: INT ? INT.id : '', v: v ? { t: v.type, a: +v.ang.toFixed(2) } : null };
    const agora = Date.now(), cheio = forcar || agora - ultimoCheio > 3000, look = playerLook(), chave = JSON.stringify(look), igual = JSON.stringify(p);
    if (!cheio && igual === ultimoEu && chave === ultimoLook) return;
    if (cheio || chave !== ultimoLook) p.look = look;
    if (cheio) ultimoCheio = agora;
    ultimoEu = igual; ultimoLook = chave;
    TOP.postMessage({ type: 'theclub:eu', p }, location.origin);
  }
  setInterval(() => { try { mandarEu(false); } catch (_) {} }, 200);
  const antesDeMover = updatePlayer;
  updatePlayer = function (dt) { posicionarHumanos(); antesDeMover(dt); };

  // ---------------- escureceu: quem é do dia vai pra casa ou pra festa; de manhã todo mundo volta ----------------
  const FESTA_RUA = [[46, 8, 34, 28], [46, 44, 34, 12], [27, 45, 15, 12]];   // VIP, cassino/balada e pagode
  let cidadeNoite = null, recolhidos = [], seguidos = 0;
  function doDia(n) {
    if (n.humano || n.craque || n.kind === 'pet' || CRAQUES.some((c) => c.rua === n)) return false;
    if (n.kind === 'ring' || n.kind === 'line') return ++seguidos % 3 !== 0;   // sobra um terço nas calçadas
    const x = (n.area ? n.area[0] + n.area[2] / 2 : n.x / TS), y = (n.area ? n.area[1] + n.area[3] / 2 : n.y / TS);
    return !FESTA_RUA.some(([fx, fy, w, h]) => x >= fx && x <= fx + w && y >= fy && y <= fy + h);
  }
  const naTela = (n) => !INT && Math.abs(n.x - camX) < VW / 2 + 24 && Math.abs(n.y - camY) < VH / 2 + 32;
  const sumir = (n) => { const k = npcs.indexOf(n); if (k >= 0) npcs.splice(k, 1); };
  let banhistas = [];
  function virarTurno(noite, naHora) {
    if (noite) {
      seguidos = 0;
      recolhidos = recolhidos.length ? recolhidos : npcs.filter(doDia).map((n) => ({ n, x: n.x, y: n.y }));
      for (const r of recolhidos) { r.espera = naHora ? 0 : Math.random() * 15; r.anda = naHora ? 0 : 6; }
      banhistas = swimmers.splice(0).concat(banhistas);
    } else {
      for (const r of recolhidos) r.espera = naHora ? 0 : Math.random() * 12;
      swimmers.push(...banhistas.splice(0));
    }
    for (const h of humanos.values()) if (h.npc && !h.online) { tirar(h); h.npc = null; ficarOnline(h, false); }
  }
  function turnoDaCidade(dt) {
    const noite = escuro();
    if (noite !== cidadeNoite) { const primeira = cidadeNoite === null; cidadeNoite = noite; if (noite || !primeira) virarTurno(noite, primeira || !!INT); }
    if (cidadeNoite) {
      for (const r of recolhidos) {
        const n = r.n;
        if ((r.espera -= dt) > 0 || !npcs.includes(n)) continue;
        if (!naTela(n) || n.foi || (r.anda -= dt) <= 0) { sumir(n); n.foi = false; delete n.rota; continue; }
        if (!n.rota) {   // ainda na tela: sai andando pra porta mais perto
          const portas = interacts.filter((i) => i.kind === 'place');
          const p = portas.reduce((a, b) => (Math.hypot(b.x - n.x, b.y - n.y) < Math.hypot(a.x - n.x, a.y - n.y) ? b : a), portas[0] || { x: n.x, y: n.y - 80 });
          n.rota = [[p.x, p.y]];
        }
      }
    } else if (recolhidos.length) {
      recolhidos = recolhidos.filter((r) => {
        if ((r.espera -= dt) > 0) return true;
        const n = r.n; delete n.rota; n.foi = false; n.x = r.x; n.y = r.y; if (n.kind === 'wander') { n.tx = r.x; n.ty = r.y; n.wait = 1; }
        if (!npcs.includes(n)) npcs.push(n);
        return false;
      });
    }
  }
  const antesDaBola = updateBeach;
  updateBeach = function (dt) { if (cidadeNoite) { beach.ball.y = -999; return; } antesDaBola(dt); };   // sem vôlei de noite
  const antesDoTurno = updatePlayer;
  updatePlayer = function (dt) { turnoDaCidade(dt); antesDoTurno(dt); };

  // ---------------- sala de troféus: botão que aparece dentro da sua casa ----------------
  const bTrof = document.createElement('button');
  bTrof.id = 'bTrof'; bTrof.type = 'button'; bTrof.className = 'btn gold hidden';
  bTrof.innerHTML = '<i>🏆</i><span>Sala de troféus</span><kbd>T</kbd>';
  $('topR').insertBefore(bTrof, $('bInv'));
  const naMinhaCasa = () => !!(INT && INT.isHouse);
  function abrirTrofeus() {
    if (!naMinhaCasa() || fading) return;
    closeAll(); keys.clear();
    if (TOP) TOP.postMessage({ type: 'theclub:trofeus' }, location.origin); else toast('A sala de troféus abre dentro do The Club');
  }
  bTrof.onclick = () => { bTrof.blur(); abrirTrofeus(); };
  const antesDosTrofeus = uiInterior;
  uiInterior = function () { antesDosTrofeus(); bTrof.classList.toggle('hidden', !naMinhaCasa()); };
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyT' || e.repeat || MG || menuOpen() || PH.open || /^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) return;
    abrirTrofeus();
  });

  // ---------------- relógio em tempo real: começa às 08h quando o dia passa e para às 23h59 ----------------
  // Quem já fez a coisa do dia vai pras 18h numa transição de 5 s, só pra si. Sem o banco vale o relógio antigo.
  let relogio = null, mostrado = 8, pressa = 0;
  function horaCerta() {
    const passou = (performance.now() - relogio.em) / 1000;
    let h = 8 + (relogio.seg + passou) / 3600;
    if (relogio.feito !== null) h = Math.max(h, 18 + (relogio.feito + passou) / 3600);
    return Math.min(h, 23 + 59 / 60);
  }
  const antesDoEscuro = darknessAt;
  darknessAt = function (h) { if (!relogio || h < 7) return antesDoEscuro(h); return h < 17 ? 0 : h < 18 ? (h - 17) * 0.6 : 0.6; };   // às 18h já é noite
  function foraDeHora(lugarId) {
    if (!relogio || lugarId === 'treino') return '';
    const noite = horaCerta() >= 18, deDia = lugarId === 'praia';
    if (deDia && noite) return 'Já anoiteceu: a praia é de manhã e de tarde';
    if (!deDia && !noite) return 'Ainda é dia pra você: faça sua manhã ou marque "não fazer nada"';
    return '';
  }

  // turnos e votação, do lado do minimapa
  const turnos = document.createElement('div'); turnos.id = 'tcTurnos'; turnos.className = 'hidden'; document.body.appendChild(turnos);
  const aviso = document.createElement('div'); aviso.id = 'tcPassando'; aviso.className = 'card hidden'; aviso.setAttribute('role', 'status'); aviso.textContent = '⏩ Passando pra noite…'; document.body.appendChild(aviso);
  let perguntando = '', turnosAntes = '', votacao = null, telaCheia = !TOP;   // dentro do site só em tela cheia
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.type === 'theclub:tela') { telaCheia = !!e.data.cheia; if (!telaCheia) perguntando = ''; }
    if (e.data.type === 'theclub:votacao') votacao = e.data.v;
  });
  function desenharTurnos() {
    const mostrar = D && relogio && telaCheia;
    turnos.classList.toggle('hidden', !mostrar);
    if (!mostrar) return;
    const noite = horaCerta() >= 18, v = votacao || null, so = v && v.humanos < 2, trava = v && !so && v.online < 2;   // sozinho no save: passa sem votar
    const chave = [perguntando, D.manha && D.manha.action, D.noite && D.noite.action, noite, v && [v.humanos, v.online, v.votos, v.meu, v.hoje].join()].join('|');
    if (chave !== turnosAntes) {
      turnosAntes = chave; turnos.innerHTML = '';
      const botao = (classe, html, acao) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + classe; b.innerHTML = html; b.disabled = !acao; if (acao) b.onclick = () => { b.blur(); acao(); }; turnos.appendChild(b); };
      const pedir = async (op, args) => { try { await req(op, args); } catch (e) { toast(e.message); } };
      for (const [slot, ic, nome] of [['manha', '☀️', 'Manhã'], ['noite', '🌙', 'Noite']]) {
        const feito = D[slot] ? dayTxt(D[slot]) : slot === 'manha' && noite ? 'Passou' : '';
        if (perguntando === slot && !feito) {
          botao('gold', `Não fazer nada ${slot === 'manha' ? 'de manhã' : 'à noite'}`, () => { perguntando = ''; pedir('nada', { slot }); });
          botao('', 'Cancelar', () => { perguntando = ''; });
        } else botao('', `${ic} ${nome}<small>${feito || 'Livre'}</small>`, feito ? null : () => { perguntando = slot; });
      }
      if (v) {
        if (v.hoje) {   // dia de jogo: um toque só
          botao('gold', `⚽ ${v.meu ? 'Votou' : 'Jogar'}<small>${so ? 'Dia de jogo' : trava ? 'Precisa de 2 online' : `${v.votos}/${v.online} votos`}</small>`, trava ? null : () => { perguntando = ''; pedir('votar', { dias: v.meu ? 0 : 14 }); });
        } else if (perguntando === 'dia') {
          for (const [n, nome] of [[1, so ? 'Passar 1 dia' : 'Votar 1 dia'], [14, '⚽ Jogar']]) botao(v.meu === n ? 'gold' : '', nome, () => { perguntando = ''; pedir('votar', { dias: v.meu === n ? 0 : n }); });
          botao('', 'Cancelar', () => { perguntando = ''; });
        } else botao(v.meu ? 'gold' : '', `⏭️ Passar o dia<small>${so ? 'Livre' : trava ? 'Precisa de 2 online' : `${v.votos}/${v.online} votos`}</small>`, trava ? null : () => { perguntando = 'dia'; });
      }
    }
    const mapa = $('miniWrap').getBoundingClientRect();
    if (document.body.classList.contains('touch') && innerWidth > innerHeight) {   // celular deitado: embaixo do placar, longe do controle de andar
      turnos.style.left = '12px'; turnos.style.top = Math.round($('topL').getBoundingClientRect().bottom) + 14 + 'px'; return;
    }
    turnos.style.left = (mapa.width ? Math.round(mapa.right) + 10 : 10) + 'px';
    turnos.style.top = Math.round((mapa.width ? mapa.bottom : innerHeight - 10) - turnos.offsetHeight) + 'px';
  }
  setInterval(() => { try { desenharTurnos(); } catch (_) {} }, 300);

  function andarRelogio(dt) {
    if (!relogio) return;
    const alvo = horaCerta();
    if (alvo - mostrado > 0.2) { pressa = pressa || (alvo - mostrado) / 5; mostrado = Math.min(alvo, mostrado + pressa * dt); }
    else { mostrado = alvo; pressa = 0; }
    gameHour = mostrado;
    aviso.classList.toggle('hidden', !pressa);
  }
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'theclub:relogio') return;
    const r = e.data.r; if (!r || !Number.isFinite(+r.seg)) return;
    const primeiro = !relogio, outroDia = relogio && relogio.day !== r.day;
    relogio = { seg: +r.seg, feito: r.feito_seg === null || r.feito_seg === undefined ? null : +r.feito_seg, day: r.day, em: performance.now() };
    if (primeiro || outroDia || horaCerta() < mostrado) { mostrado = horaCerta(); pressa = 0; }
    if (outroDia) { toast('☀️ Novo dia!'); if (D) { D.manha = null; D.noite = null; hudDraw(); } }
  });
  const antesDoRelogio = updatePlayer;
  updatePlayer = function (dt) { andarRelogio(dt); antesDoRelogio(dt); };

  // ---------------- cores dos minijogos no azul do The Club ----------------
  Object.assign(TC, { bg: '#111a2c', bg2: '#151f33', panel: '#18223a', line: '#2a3853', blue: '#4a78c4', inner: '#1f2b45', mut: '#94a1ba', txt: '#eef2f8', gold: '#ffd23f', goldH: '#ffe36e', ink: '#0b1120', green: '#47e584', red: '#ff4f7b' });

  // ---------------- celular/tablet: botão de sair da cidade (a tela Vida abre a cidade por cima do site) ----------------
  if (TOP) {
    const out = document.createElement('button'); out.id = 'bSair'; out.className = 'btn'; out.type = 'button';
    out.innerHTML = '<i>✕</i><span>Sair</span>'; out.setAttribute('aria-label', 'Sair da cidade');
    out.onclick = (e) => { e.currentTarget.blur(); closeAll(); TOP.postMessage({ type: 'theclub:sair' }, location.origin); };
    $('topR').prepend(out);
    const verSair = () => out.classList.toggle('hidden', !telaCheia);   // no PC dentro da página não precisa
    verSair(); addEventListener('message', (e) => { if (e.origin === location.origin && e.data && e.data.type === 'theclub:tela') verSair(); });
    const cheiaB = $('bFull'); if (cheiaB) cheiaB.classList.remove('touchonly'); if (cheiaB) cheiaB.onclick = () => { cheiaB.blur(); TOP.postMessage({ type: 'theclub:cheia' }, location.origin); };   // quem fica em tela cheia é a página: o jogo abre nela sem sair
  }
  addEventListener('orientationchange', () => setTimeout(placeMini, 300));

  // ---------------- garagem: cada casa tem a sua (casa melhor = garagem maior e mais bonita) ----------------
  // Mesmas vagas do banco (house_garage). Carro e moto ocupam vaga; bicicleta e patinete não.
  const VAGAS = { kitnet: 1, loft: 1, apto: 2, sobrado: 2, quintal: 3, sitio: 3, praia: 4, cobertura: 4, fazenda: 5, mansao: 6, ilha: 8 };
  const SEM_VAGA = new Set(['bike', 'patinete']);
  const vagasDaCasa = () => VAGAS[PROFILE.casa] || 1;
  const ESTILO = [   // 1 vaga · 2 vagas · 3-4 · 5-6 · 8 (a ilha vira showroom)
    { floor: 'concrete', f1: '#8d9096', wall: '#a2a7ae', wallTex: 'plain', side: '#3a3f47', linha: '#e8e8e8', luz: '#e6f0ff', nome: '#c3c8cf' },
    { floor: 'concrete', f1: '#a7abb2', wall: '#e9ecef', wallTex: 'panel', side: '#2f3640', linha: '#f2c230', luz: '#f2f6ff', nome: '#3a6fd8' },
    { floor: 'tile', f1: '#3a4150', f2: '#343a48', wall: '#1f2633', wallTex: 'panel', side: '#141922', linha: '#47e584', luz: '#bfe3ff', nome: '#47e584' },
    { floor: 'marble', f1: '#f1ede4', f2: '#ddd6c8', wall: '#2b2118', wallTex: 'panel', side: '#1a130c', linha: '#d4a62a', luz: '#fff1c4', nome: '#ffd166' },
  ];
  SCENES.garagem = function () {
    const n = vagasDaCasa(), cols = Math.min(n, 4), rows = Math.ceil(n / cols), lvl = n >= 8 ? 3 : n >= 5 ? 2 : n >= 3 ? 1 : 0, e = ESTILO[lvl];
    const casa = HOUSES[PROFILE.casa];
    const S = mkRoom({ id: 'garagem', name: 'Sua Garagem', sub: `${n} vaga${n > 1 ? 's' : ''}${casa ? ' • ' + casa.nome : ''}`, w: Math.max(10, 4 + cols * 3), h: 3 + rows * 4 + 3,
      floor: e.floor, f1: e.f1, f2: e.f2, wall: e.wall, wallTex: e.wallTex, side: e.side, isHouse: 1, mat: '#3a3f47' });
    const g = S.g, W = S.W, wh = 3 * TS, bw = 48, bh = 60, x0 = Math.round((W - cols * bw) / 2);
    // parede do fundo: placa e, nas maiores, neon e prateleiras
    const t = 'GARAGEM'; if (lvl >= 2) wNeon(g, t, (W - textW(t)) >> 1, 14, e.nome); else ptext(g, t, (W - textW(t)) >> 1, 14, e.nome);
    if (lvl >= 1) { for (const sx of [10, W - 40]) { rect(g, '#5b4636', sx, 26, 30, 2); rect(g, '#c0392b', sx + 3, 21, 5, 5); rect(g, '#2f80ed', sx + 11, 22, 6, 4); rect(g, '#f2c230', sx + 20, 20, 6, 6); } }
    if (lvl >= 3) for (let x = 20; x < W - 20; x += 36) { rect(g, '#d4a62a', x, 4, 10, 2); rect(g, '#fff1c4', x + 3, 6, 4, 2); }
    if (lvl === 0) { rect(g, '#6b6f76', 12, 18, 22, 22); rect(g, '#8d9096', 14, 20, 18, 4); rect(g, '#8d9096', 14, 28, 18, 4); }   // armário de ferramentas
    const carros = (PROFILE.veiculos || []).filter((v) => VEH[v] && !SEM_VAGA.has(v)).slice(0, n);
    for (let i = 0; i < n; i++) {
      const bx = x0 + (i % cols) * bw, by = wh + 10 + Math.floor(i / cols) * (bh + 4), cx = bx + bw / 2, cy = by + bh / 2;
      rect(g, e.linha, bx, by, 2, bh); rect(g, e.linha, bx + bw - 2, by, 2, bh); rect(g, '#2a2a2a', cx - 10, by + 4, 20, 3);
      if (lvl >= 2) rect(g, shade(e.f1, .06), bx + 2, by, bw - 4, bh);   // vaga com piso destacado
      ptext(g, String(i + 1), cx - 2, by + bh - 8, e.linha);
      if (lvl >= 2 || i % 2 === 0) S.light(cx, by + 14, lvl >= 3 ? 46 : 54, e.luz);
      const id = carros[i];
      if (!id) { ptext(g, 'LIVRE', cx - textW('LIVRE') / 2, cy - 2, shade(e.f1, -.3)); continue; }
      const T = VEH[id], spr = vehSprites(id, false), img = spr[rotIdx(-Math.PI / 2)], D = spr.D;
      S.deco(img, cx - D / 2, cy - D / 2, cy + T.L / 2);
      S.block(cx - T.W / 2, cy - T.L / 2, T.W, T.L);
      S.act(cx, cy + T.L / 2 + 8, 'flavor', { title: '🚗 ' + T.nome, label: PROFILE.usando.veiculo === id ? 'Sair com ele' : 'Sair com este', carro: id });
    }
    return S;
  };
  // portão da garagem em cada casa: na parede de baixo, à direita da porta
  for (const k of ['casa_kitnet', 'casa_apto', 'casa_quintal', 'casa_praia', 'casa_mansao']) {
    const orig = SCENES[k]; if (!orig) continue;
    SCENES[k] = function () {
      const S = orig(), g = S.g, x = Math.round(S.W / 2 + 26), H = S.H;
      rect(g, '#1a1a20', x, H - 10, 34, 10); for (let i = 0; i < 4; i++) rect(g, i % 2 ? '#8d939b' : '#c3c8cf', x + 1, H - 9 + i * 2, 32, 2); rect(g, '#f2c230', x + 1, H - 10, 32, 1);
      for (let i = 0; i < 32; i += 4) rect(g, '#1a1a20', x + 1 + i, H - 2, 2, 1);
      S.act(x + 17, H - 26, 'flavor', { title: '🚗 Garagem', label: 'Ir pra garagem', garagem: 1 });
      return S;
    };
  }

  // ---------------- AutoClub: test drive de qualquer carro à venda ----------------
  // O carro emprestado entra no lugar do seu (que fica parado onde estava). Desceu, voltou pro showroom.
  const loja = document.createElement('div'); loja.id = 'tcLoja'; loja.className = 'card hidden'; loja.setAttribute('role', 'dialog'); loja.setAttribute('aria-label', 'AutoClub');
  document.body.appendChild(loja);
  const lojaAberta = () => !loja.classList.contains('hidden'), fecharLoja = () => loja.classList.add('hidden');
  const menuDeAntes = menuOpen; menuOpen = () => lojaAberta() || menuDeAntes();   // a cidade espera e o controle ganha o cursor
  const fecharDeAntes = closeAll; closeAll = function () { fecharLoja(); fecharDeAntes(); };
  addEventListener('keydown', (e) => { if (lojaAberta() && (e.code === 'Escape' || e.code === 'KeyE')) { e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'Escape') fecharLoja(); } }, true);
  const precoDe = (id) => { const c = catalog[toO(id)]; return c ? brl(c.price) : VEH[id].preco; };
  const aVenda = () => Object.keys(VEH).filter((id) => (Object.keys(catalog).length ? catalog[toO(id)] : id !== 'sedan')).sort((a, b) => VEH[a].max - VEH[b].max);
  function abrirLoja(id) {
    soltarControles(); closeAll();
    loja.innerHTML = '<h3></h3><p></p><div class="temas"></div>';
    const caixa = loja.querySelector('.temas');
    const botao = (rotulo, acao, classe) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + (classe || ''); b.textContent = rotulo; b.onclick = () => { b.blur(); acao(); }; caixa.appendChild(b); };
    if (!id) {
      loja.querySelector('h3').textContent = '🔑 Test drive';
      loja.querySelector('p').textContent = 'Escolha um carro pra dar uma volta. É de graça.';
      for (const v of aVenda()) botao(VEH[v].nome, () => abrirLoja(v));
    } else {
      loja.querySelector('h3').textContent = VEH[id].nome;
      loja.querySelector('p').textContent = `${precoDe(id)} • até ${VEH[id].max} km/h. No test drive, é só descer do carro que você volta pra AutoClub.`;
      botao('🔑 Fazer test drive', () => comecarTeste(id), 'gold');
      botao('💰 Comprar', () => { fecharLoja(); openPhone(); setTimeout(() => abrirApp('autoclub'), 150); });
    }
    botao('Agora não', fecharLoja);
    loja.classList.remove('hidden');
  }
  function comecarTeste(id) {
    if (teste || fading || player.inVeh) return;
    fecharLoja(); soltarControles();
    fade(() => {
      INT = null; uiInterior(); parts.length = 0; zoneName = '';
      const carro = { type: id, x: 22 * TS, y: 55 * TS, ang: Math.PI / 2, speed: 0 };   // na passarela, de frente pra avenida
      teste = { carro, antes: myVeh, parado: myVeh && { type: myVeh.type, x: myVeh.x, y: myVeh.y, ang: myVeh.ang } };
      if (teste.parado) parkedCars.push(teste.parado);
      myVeh = carro; player.inVeh = carro; player.x = carro.x; player.y = carro.y + 4; camX = player.x; camY = player.y;
      toast(`🔑 Test drive: ${VEH[id].nome}. Desça do carro pra devolver.`);
    });
  }
  function encerrarTeste() {
    if (!teste || fading) return;
    teste.carro.speed = 0; soltarControles();
    fade(() => {
      const { carro, antes, parado } = teste, S = getScene('autoclub'), porta = interacts.find((i) => i.id === 'autoclub');
      if (parado) parkedCars.splice(parkedCars.indexOf(parado), 1);
      teste = null; player.inVeh = null; myVeh = antes;
      INT = S; S.ret = { x: porta.x, y: porta.y + 10 };
      player.x = S.spawn.x; player.y = S.spawn.y; player.dir = 3; player.moving = false; camX = player.x; camY = player.y; parts.length = 0;
      $('loc').textContent = S.name; uiInterior();
      const meu = PROFILE.usando.veiculo || null;   // comprou ou trocou de carro durante o test drive
      if (!meu) myVeh = null; else if (!myVeh || myVeh.type !== meu) deliverVehicle(meu, false);
      toast(`Test drive encerrado. Gostou? ${VEH[carro.type].nome}: ${precoDe(carro.type)}`);
    });
  }
  const promptDeAntes = updatePrompt;
  updatePrompt = function () {
    const k = lastPromptKey; promptDeAntes();
    if (teste && k !== lastPromptKey && curInteract && curInteract.kind === 'exit') promptEl.querySelector('.k').innerHTML = promptEl.querySelector('.k').innerHTML.replace('Sair do veículo', 'Encerrar o test drive');
  };

  // avisa o site que a cidade está pronta pra receber os dados
  if (TOP) TOP.postMessage({ type: 'theclub:pronto' }, location.origin);
})();
