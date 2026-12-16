// NATAL: de 10 a 25 de dezembro (data real, horário de Brasília) neva no The Club. Dia 26 tudo volta ao normal sozinho.
// Mesma regra de src/lib/natal.ts. Para testar fora da época: ?natal=1 (liga), ?natal=0 (desliga) ou ?natal=auto.
(() => {
  const ehNatal = () => {
    try {
      const q = new URLSearchParams(location.search).get('natal');
      if (q === '1' || q === '0') sessionStorage.setItem('natal_teste', q); else if (q === 'auto') sessionStorage.removeItem('natal_teste');
      const t = sessionStorage.getItem('natal_teste'); if (t) return t === '1';
    } catch (_) { /* sem armazenamento: vale a data */ }
    const [m, d] = new Date().toLocaleDateString('en-US', { timeZone: 'America/Sao_Paulo', month: 'numeric', day: 'numeric' }).split('/').map(Number);
    return m === 12 && d >= 10 && d <= 25;
  };
  window.NATAL = ehNatal(); window.ehNatal = ehNatal;
})();
