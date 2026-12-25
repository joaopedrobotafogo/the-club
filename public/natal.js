// NATAL: DESLIGADO. Com LIGADO = true aqui e em src/lib/natal.ts, volta a nevar de 10 a 25 de dezembro (horário de Brasília).
// Mesma regra de src/lib/natal.ts. Para testar fora da época: ?natal=1 (liga), ?natal=0 (desliga) ou ?natal=auto.
(() => {
  const LIGADO = false;
  const ehNatal = () => {
    try {
      const q = new URLSearchParams(location.search).get('natal');
      if (q === '1' || q === '0') sessionStorage.setItem('natal_teste', q); else if (q === 'auto') sessionStorage.removeItem('natal_teste');
      const t = sessionStorage.getItem('natal_teste'); if (t) return t === '1';
    } catch (_) { /* sem armazenamento: vale a data */ }
    const [m, d] = new Date().toLocaleDateString('en-US', { timeZone: 'America/Sao_Paulo', month: 'numeric', day: 'numeric' }).split('/').map(Number);
    return LIGADO && m === 12 && d >= 10 && d <= 25;
  };
  window.NATAL = ehNatal(); window.ehNatal = ehNatal;
})();
