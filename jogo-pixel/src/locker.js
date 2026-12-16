// ===== VESTIÁRIO DO INTERVALO: aparece para todo mundo dentro do jogo; o técnico escolhe a fala aqui mesmo =====
const LKT = { raca: ['Cobrar raça', 'Cada dividida é a última!'], calma: ['Pedir calma', 'Toca a bola, sem afobação.'], elogio: ['Elogiar o time', 'Continuem assim, tá lindo.'], bronca: ['Dar uma bronca', 'Vocês tão dormindo em campo!'], ataque: ['Ir pra cima', 'Todo mundo no ataque!'], fechar: ['Fechar a casinha', 'Linha baixa, ninguém passa.'] };
let LKB = null; FONT[','] ??= [0, 0, 0, 2, 4];
const lkWrap = (s, w, k) => { const n = Math.max(8, Math.floor(w / (4 * k))), out = []; let l = ''; for (const q of String(s).split(/\s+/)) { if (l && (l + ' ' + q).length > n) { out.push(l); l = q; } else l = l ? l + ' ' + q : q; } if (l) out.push(l); return out; };
// parede, armários com a camisa de cada um, banco e prancheta: desenhado uma vez só
function lkBack(L, h, G, kit) {
  const key = [VW, VH, h, kit.a, kit.b, L.map(p => p.lk).join()].join('|'); if (LKB && LKB.key === key) return LKB.c; const c = mk(VW, VH), g = c.getContext('2d'), r = (x, y, w, h, q) => R(x, y, w, h, q, g), { fy, x0, cw, Z } = G;
  r(0, 0, VW, VH, '#1a2338'); r(0, 0, VW, fy, '#2c3854'); for (let y = 0, i = 0; y < fy; y += 12, i++) { r(0, y, VW, 1, '#27324b'); for (let x = i & 1 ? 12 : 0; x < VW; x += 24) r(x, y, 1, 12, '#27324b'); }
  r(0, fy - Math.round(Z * 3), VW, Math.round(Z * 3), kit.a); r(0, fy - Math.round(Z * 3) - 2, VW, 2, kit.b); r(0, fy - 2, VW, 2, '#141b2b');
  for (let y = fy, i = 0; y < VH; y += 14, i++) for (let x = -14 + (i & 1) * 14; x < VW; x += 28) { r(x, y, 14, 14, '#222d47'); r(x + 14, y, 14, 14, '#1e2840'); } r(0, fy, VW, 3, '#141b2b');
  // armários
  const ty = 26, lh = fy - ty - Math.round(Z * 3) - 2; L.forEach((p, i) => { const x = Math.round(x0 + i * cw), w = Math.floor(cw) - 2, K = p.look.kit, sw = Math.min(w - 8, Math.round(Z * 9)), sx = x + (w - sw >> 1), sy = ty + 14, sh = Math.round(sw * .85);
    r(x, ty, w, lh, OUT); r(x + 1, ty + 1, w - 2, lh - 2, '#4b5b7d'); r(x + 3, ty + 11, w - 6, lh - 14, '#151d2f'); r(x + 3, ty + 3, w - 6, 7, '#0f1626'); str(clean5(p.name).slice(0, Math.max(3, (w - 6) >> 2)), x + (w >> 1), ty + 4, p.hu ? '#ffd23f' : '#c6d0e4', 1, 'c', g, false);
    r(sx + (sw >> 1) - 1, sy - 3, 2, 4, '#9fb0cc'); r(sx - 1, sy - 1, sw + 2, Math.round(sh * .42) + 2, OUT); r(sx + 2, sy, sw - 4, sh + 1, OUT); r(sx, sy, sw, Math.round(sh * .42), K.a); r(sx + 3, sy, sw - 6, sh, K.a); if (K.pat === 'v') for (let q = 5; q < sw - 5; q += 6) r(sx + q, sy, 3, sh, K.b); r(sx + (sw >> 1) - 2, sy, 4, 2, K.b);
    str(p.num, sx + (sw >> 1), sy + Math.round(sh * .35), K.num || '#fff', Math.max(1, Math.round(Z * .7)), 'c', g); });
  // prancheta na parede
  const bw = Math.round(x0 * .62), bx = Math.round(x0 * .06) + 4, bh = Math.round(Math.min(lh * .62, bw * .7)), by = ty + 4; r(bx - 3, by - 3, bw + 6, bh + 6, OUT); r(bx - 2, by - 2, bw + 4, bh + 4, '#c9b184'); r(bx, by, bw, bh, '#2f8a42'); r(bx + 3, by + 3, bw - 6, 1, '#dff2e0'); r(bx + 3, by + bh - 4, bw - 6, 1, '#dff2e0'); r(bx + 3, by + 3, 1, bh - 6, '#dff2e0'); r(bx + bw - 4, by + 3, 1, bh - 6, '#dff2e0'); r(bx + (bw >> 1), by + 3, 1, bh - 6, '#dff2e0');
  for (const [u, v, q] of [[.16, .5, 0], [.3, .27, 0], [.3, .72, 0], [.45, .5, 0], [.62, .3, 1], [.66, .7, 1], [.84, .5, 1]]) { const x = bx + Math.round(bw * u), y = by + Math.round(bh * v); if (q) str('X', x, y - 2, '#ffd23f', 1, 'c', g, false); else r(x - 2, y - 2, 4, 4, '#fff'); } for (let i = 0; i < 6; i++) r(bx + bw * (.48 + i * .05), by + bh * (.46 - i * .05), 2, 2, '#ff5ad0');
  // banco
  const sy = G.feet - Math.round(Z * 5.4); r(x0 - 2, sy - 1, L.length * cw + 2, Math.round(Z * 2) + 2, OUT); r(x0 - 1, sy, L.length * cw, Math.round(Z * 2), '#b98549'); r(x0 - 1, sy, L.length * cw, 1, '#e0b078'); for (let i = 0; i <= L.length; i += 2) { const x = Math.round(x0 + Math.min(i * cw, L.length * cw - 6)); r(x, sy + Math.round(Z * 2), 4, G.feet - sy - Math.round(Z * 2) + 1, '#5b3f22'); }
  LKB = { key, c }; return c;
}
const clean5 = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
// o = { team, coach, talk: [chave, efeito, frase] | null, left, h (altura livre), info, t }
function lkDraw(o) {
  const L = T[o.team].slice(0, 11), kit = KITS[CFG.kit[o.team]], h = Math.max(70, o.h), x0 = Math.round(VW * (L.length > 8 ? .2 : .25)), cw = (VW - x0 - 6) / L.length, Z = Math.max(1, Math.min(Math.floor(h / 62 * 2) / 2, Math.floor(cw / 14 * 2) / 2)), feet = Math.round(h - 8 - Z * 2), fy = Math.round(feet - Z * 5), G = { fy, x0, cw, Z, feet };
  C.drawImage(lkBack(L, h, G, kit), 0, 0); const tk = o.talk, e = tk ? +tk[1] || 0 : 0, up = tk && e > .5 && o.t > 1.4, sad = tk && e < -.5;
  const sp = (p, d, a, f, x, y, z) => C.drawImage(kvSpr(p, d, a, f, z), Math.round(x - AX * z), Math.round(y - AY * z)), sh = (x, y, w) => ell(Math.round(x), Math.round(y), Math.round(w), Math.max(1, Math.round(w * .3)), '#0a1020aa', true);
  L.forEach((p, i) => { const x = x0 + (i + .5) * cw, f = time * 1.2 + i * .37; sh(x, feet, Z * 5.5); if (up) sp(p, 2, 'cele', Math.floor((time * 1.6 + i * .17) % 1 * 6), x, feet, Z); else sp(p, i < L.length * .35 ? 3 : 2, sad ? 'sitsad' : 'sit', Math.floor(f) & 1, x, feet, Z); if (p === M.ctrl) { const q = Math.round(feet - Z * 33 - Math.abs(Math.sin(time * 4)) * 3); R(x - 4, q, 8, 3, OUT); R(x - 3, q, 6, 2, '#47e584'); R(x - 1, q + 2, 2, 2, '#47e584'); } });
  const cz = Z * 1.25 > 2 ? Math.round(Z * 1.25 * 2) / 2 : Z, cx = Math.round(x0 * .55), cy = Math.round(h - 4), angry = tk && (tk[0] === 'bronca' || tk[0] === 'raca' || tk[0] === 'ataque'); sh(cx, cy, cz * 6); sp(o.coach, 1, tk ? 'talk' : 'idle', tk ? Math.floor(time * (angry ? 9 : 5)) & 3 : Math.floor(time * 3) & 3, cx, cy, cz);
  // faixa de cima
  R(0, 0, VW, 21, '#0b1120'); R(0, 21, VW, 2, kit.a); str('INTERVALO', 8, 6, '#ffd23f', 2); const s0 = KITS[CFG.kit[0]].s, s1 = KITS[CFG.kit[1]].s; str(`${s0} ${M.score[0]} X ${M.score[1]} ${s1}`, VW / 2, 6, '#fff', 2, 'c'); if (!tk && o.left != null) str(o.left + 'S', VW - 8, 6, o.left < 6 ? '#ff4f7b' : '#47e584', 2, 'r');
  // balão do técnico
  const k = VW > 420 ? 2 : 1, bw = Math.min(VW - x0 - 12, 420), txt = tk ? lkWrap(clean5(tk[2] || LKT[tk[0]] && LKT[tk[0]][1] || ''), bw - 16, k) : lkWrap(clean5(o.info), bw - 16, k), tkz = k, w = Math.max(...txt.map(s => s.length)) * 4 * tkz + 16, bh = txt.length * 7 * tkz + (tk ? 18 : 10), bx = x0 + 2, by = Math.max(28, Math.round(cy - cz * 36)), pop = Math.min(1, o.t / .18), H = Math.round(bh * pop);
  R(bx - 2, by - 2, w + 4, H + 4, OUT); R(bx, by, w, H, '#eef2f8'); for (let i = 0; i < 7; i++) { R(bx - 2 - i, by + 8, 1, 9 - i, OUT); if (i < 6) R(bx - i, by + 9, 1, 7 - i, '#eef2f8'); }
  if (pop >= 1) { if (tk) str(o.coach.name, bx + 8, by + 5, '#5a6784', 1, 'l', C, false); txt.forEach((s, i) => str(s, bx + 8, by + (tk ? 13 : 6) + i * 7 * tkz, '#15151c', tkz, 'l', C, false)); }
  if (tk && o.t > 1) { const s = e > .5 ? `TIME MOTIVADO +${Math.round(e)}%` : e < -.5 ? `TIME ABALADO ${Math.round(e)}%` : 'O TIME OUVIU', q = s.length * 4 * k + 12, x = VW - q - 8, y = Math.min(h, VH) - 8 * k - 8; R(x - 2, y - 2, q + 4, 8 * k + 8, OUT); R(x, y, q, 8 * k + 4, e > .5 ? '#47e584' : e < -.5 ? '#ff4f7b' : '#c6d0e4'); str(s, x + q / 2, y + 3 + (k > 1 ? 1 : 0), OUT, k, 'c', C, false); }
}
