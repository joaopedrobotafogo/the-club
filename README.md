# The Club

Jogo de futebol social em pixel art. No ar em https://theclubgame.vercel.app

## Rodar no seu computador

Precisa de [Node.js](https://nodejs.org) e [Git](https://git-scm.com). Python 3 só para mexer na partida.

```bash
git clone https://github.com/joaopedrobotafogo/the-club.git
cd the-club
npm install
cp .env.example .env.local
npm run dev
```

Abra http://localhost:3000.

**Atenção:** o jogo no seu computador usa o mesmo banco do site. O que você fizer com a sua conta (passar o dia, comprar, assinar) vale de verdade.

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `src/app` | Páginas do site (`/jogo`, `/celular`, `/entrar`...) |
| `src/components` | Pedaços das telas |
| `src/lib` | Regras do jogo, desenhos em pixel (`pixel`) e página inicial 3D (`landing`) |
| `public/mundo` | A cidade: `index.html` é o mapa, `theclub.js` e `theclub.css` ligam a cidade ao jogo |
| `jogo-pixel/src` | A partida de futebol |
| `public/pixel-fut` | Partida já montada. **Não edite aqui**, é gerada |
| `public/fut7` | Partida antiga, guardada |
| `supabase/migrations` | Mudanças do banco de dados |

Mexeu na partida (`jogo-pixel/src`)? Rode `python3 jogo-pixel/build.py` para o site pegar a mudança.

## Como trabalhar em dupla

Antes de começar, pegue a versão mais nova e crie sua branch:

```bash
git checkout main
git pull
git checkout -b nome-da-mudanca
```

Quando terminar:

```bash
npm run build
git add .
git commit -m "o que mudou"
git push -u origin nome-da-mudanca
```

Depois abra um Pull Request no GitHub para o outro ver e juntar na `main`.

## Combinados

- Mandar para o GitHub **não** publica o site. Quem publica é o João.
- Mudança no banco: crie um arquivo novo em `supabase/migrations` e avise o João, que aplica. Não altere os arquivos antigos.
- Nunca mande `.env.local` nem senhas para o GitHub.
