// GRÁFICO LEVE: 30 quadros por segundo e menos efeitos, para PC e celular fracos (o jogo anda na mesma velocidade).
// Escolha salva em localStorage.theclub_leve ('1' liga, '0' desliga). Sem escolha, liga sozinho em aparelho de até 2 núcleos.
// Mesma regra de src/lib/leve.ts (telas do site).
(() => {
  const ler = () => {
    try { const v = localStorage.getItem('theclub_leve'); if (v === '1' || v === '0') return v === '1'; } catch (_) { /* sem armazenamento */ }
    return (navigator.hardwareConcurrency || 8) <= 2;
  };
  window.LEVE = ler();
  window.mudaLeve = (on) => { try { localStorage.setItem('theclub_leve', on ? '1' : '0'); } catch (_) { /* vale só agora */ } window.LEVE = on; };
  addEventListener('storage', (e) => { if (e.key === 'theclub_leve' || e.key === null) window.LEVE = ler(); });
})();
