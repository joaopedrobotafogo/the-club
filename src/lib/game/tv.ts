// Roteiros dos programas de TV da aba Notícias (paródia entre amigos).
import type { Player } from "./types";
import type { ClubLite } from "./match";

export type Host = "caze" | "neto";
export type ChannelId = "cazetv" | "donos" | "ge" | "espn";

export type TvPlayer = Pick<Player, "id" | "nickname" | "position" | "overall" | "age" | "photo_url" | "appearance" | "user_id" | "morale" | "condition"> & {
  club?: ClubLite | null;
  gols?: number; assistencias?: number; jogos?: number; nota?: number; mvps?: number; defesas?: number;
};

export type Card =
  | { type: "player"; p: TvPlayer; tag: string }
  | { type: "score"; home: ClubLite; away: ClubLite; hg: number; ag: number; label: string }
  | { type: "table"; rows: { club: ClubLite; pts: number; pos: number; highlight?: boolean }[]; title: string }
  | { type: "club"; club: ClubLite; line: string };

export type Segment = { host: Host; text: string; card?: Card };

export type TvData = {
  club: ClubLite | null;
  serie: string | null;
  coach: string | null;
  me: TvPlayer | null;
  squad: TvPlayer[];         // elenco do meu clube (ou destaques do universo)
  stars: TvPlayer[];         // melhores do universo
  last: { home: ClubLite; away: ClubLite; hg: number; ag: number; mine: boolean } | null;
  next: { home: ClubLite; away: ClubLite; when: string } | null;
  table: { club: ClubLite; pts: number; pos: number }[];
  preseason: boolean;
};

// ---------------------------------------------------------------- sorteio com semente
export function rng(seed: string) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
type R = () => number;
const pick = <T,>(r: R, arr: T[]): T => arr[Math.floor(r() * arr.length)];
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

const POS: Record<string, string> = { GOL: "goleiro", ZAG: "zagueiro", LAT: "lateral", VOL: "volante", MEI: "meia", PON: "ponta", ATA: "atacante" };

/** escolhe quem vai aparecer no programa: humanos primeiro, depois personagens variados */
function lineup(d: TvData, r: R, n: number): { p: TvPlayer; why: string }[] {
  const out: { p: TvPlayer; why: string }[] = [];
  const used = new Set<string>();
  const add = (p: TvPlayer | undefined, why: string) => { if (p && !used.has(p.id)) { used.add(p.id); out.push({ p, why }); } };
  const sq = d.squad;
  if (d.me) add(sq.find((p) => p.id === d.me!.id) ?? d.me, "eu");
  sq.filter((p) => p.user_id).forEach((p) => add(p, "humano"));
  const by = (f: (p: TvPlayer) => number) => [...sq].sort((a, b) => f(b) - f(a));
  const pool: [TvPlayer | undefined, string][] = [
    [by((p) => p.gols ?? 0)[0]?.gols ? by((p) => p.gols ?? 0)[0] : undefined, "artilheiro"],
    [by((p) => p.overall)[0], "craque"],
    [by((p) => -p.overall)[0], "pior"],
    [sq.filter((p) => p.age <= 21).sort((a, b) => b.overall - a.overall)[0], "jovem"],
    [sq.filter((p) => p.age >= 33).sort((a, b) => b.age - a.age)[0], "veterano"],
    [sq.filter((p) => p.position === "GOL").sort((a, b) => b.overall - a.overall)[0], "goleiro"],
    [by((p) => p.nota ?? 0)[0]?.nota ? by((p) => p.nota ?? 0)[0] : undefined, "nota"],
    [sq.filter((p) => (p.morale ?? 60) < 45)[0], "moral"],
  ];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  for (const [p, why] of pool) { if (out.length >= n) break; add(p, why); }
  for (const p of by(() => r())) { if (out.length >= n) break; add(p, "aleatorio"); }
  return out.slice(0, Math.min(7, Math.max(n, out.filter((o) => o.why === "eu" || o.why === "humano").length)));
}

function statLine(p: TvPlayer) {
  const bits: string[] = [];
  if (p.jogos) bits.push(`${p.jogos} jogos`);
  if (p.gols) bits.push(`${p.gols} gols`);
  if (p.assistencias) bits.push(`${p.assistencias} assist.`);
  if (p.defesas) bits.push(`${p.defesas} defesas`);
  if (p.nota) bits.push(`nota ${Number(p.nota).toFixed(1)}`);
  return bits.join(" • ");
}

function vars(d: TvData, p?: TvPlayer) {
  return {
    club: d.club?.short_name ?? "o seu time", serie: d.serie ?? "", coach: d.coach ?? "o professor",
    nome: p?.nickname ?? "", pos: p ? POS[p.position] ?? p.position : "", ovr: p?.overall ?? 0, idade: p?.age ?? 0,
    gols: p?.gols ?? 0, assist: p?.assistencias ?? 0, jogos: p?.jogos ?? 0, nota: p?.nota ? Number(p.nota).toFixed(1) : "-",
    time: p?.club?.short_name ?? d.club?.short_name ?? "",
  };
}

// ================================================================ CAZÉ — resenha divertida, sem zoar
const CAZE = {
  abre: [
    "Fala, rapaziada! Tá começando mais uma resenha da CazéTV, simplesmente o maior canal do universo The Club!",
    "Boa noite, boa noite! Hoje a resenha é sobre o {club}. Meteu essa? Bora!",
    "Olha quem chegou! CazéTV no ar, o chat tá pegando fogo e o assunto de hoje é o {club}!",
    "Rapaziada, senta que lá vem resenha! Hoje o papo é {club}, apenas.",
  ],
  semclube: ["E hoje a resenha é sobre a galera que ainda tá procurando clube. Calma, mané, o mercado tá aí!"],
  pre: [
    "Pré-temporada rolando! Ninguém perdeu nada ainda, então todo mundo é candidato ao título. Simplesmente.",
    "A bola ainda nem rolou e eu já tô nervoso. Tabela vai sair, e aí é tem que dar!",
  ],
  vitoria: [
    "O {club} meteu {gf} a {ga} no {opp}! Isso aí é elite, tá?",
    "Vitória do {club}, {gf} a {ga} pra cima do {opp}! Meteu essa? Meteu!",
    "{gf} a {ga}! O {club} passou pelo {opp} e o chat foi à loucura!",
  ],
  empate: [
    "Empate em {gf} a {ga} contra o {opp}. Nem lá nem cá, mas tem que dar mais, rapaziada!",
    "Ficou no {gf} a {ga} com o {opp}. Um pontinho é um pontinho, apenas.",
  ],
  derrota: [
    "O {club} perdeu pro {opp}, {gf} a {ga}. Ih, mané... dói, mas bola pra frente!",
    "Derrota pro {opp} por {gf} a {ga}. Respira, rapaziada, que a temporada é longa.",
  ],
  eu: [
    "Agora o momento que vocês pediram: {nome}, {pos} do {time}! Overall {ovr}, mas a vontade é de 99. Que papinho, hein? Respeito!",
    "Olha ele aí: {nome}! {pos} de {idade} anos, o chat todo mandando salve. Tem que dar, {nome}!",
    "{nome} na tela! O cara treina, o cara se dedica, o cara... é {pos}. Simplesmente {nome}.",
  ],
  humano: [
    "E tem gente da turma aqui! {nome}, {pos}, overall {ovr}. Esse eu conheço, gente boa demais!",
    "{nome} apareceu! {pos} do {time}, overall {ovr}. Manda um salve aí, {nome}!",
  ],
  artilheiro: [
    "Artilheiro do time: {nome}, {gols} gols na temporada! Isso aí é elite, tá?",
    "{nome} já fez {gols} gols! O cara tá com o pé calibrado, meteu essa?",
  ],
  craque: [
    "O craque do elenco é {nome}, overall {ovr}. Quando a bola chega nele, o chat já levanta!",
    "{nome}, {pos}, overall {ovr}. Esse é o cara que resolve. Simplesmente.",
  ],
  pior: [
    "{nome} tá começando a caminhada, overall {ovr}. Todo mundo começa de algum lugar, rapaziada!",
    "{nome}, {pos}, overall {ovr}. Tá crescendo! Treino, treino e treino.",
  ],
  jovem: [
    "Joia da base: {nome}, só {idade} anos e overall {ovr}! Anota esse nome!",
    "{nome}, {idade} anos. Moleque bom, futuro brilhante. Ai, que delícia de jogador!",
  ],
  veterano: [
    "{nome}, {idade} anos de pura experiência! Rodou o mundo e tá aí, firme. Respeito máximo!",
    "Experiência é tudo: {nome}, {idade} anos, overall {ovr}. O cara é a calma do vestiário.",
  ],
  goleiro: [
    "Debaixo das traves: {nome}, overall {ovr}. Goleiro bom é aquele que a gente nem lembra que existe!",
    "{nome} no gol! {defesas} defesas até agora. Paredão, rapaziada!",
  ],
  nota: [
    "Melhor nota média do time: {nome}, {nota}! Regularidade, apenas.",
  ],
  moral: [
    "{nome} tá meio pra baixo, moral baixa. Força, {nome}! A gente tá contigo!",
  ],
  aleatorio: [
    "{nome}, {pos}, overall {ovr}. Peça importante do elenco, joga sério!",
    "E tem {nome} também, {idade} anos, {pos}. Cumpre o papel direitinho.",
  ],
  tabela: [
    "Na tabela da {serie}, o {club} tá em {posicao}º com {pts} pontos. Tem que dar!",
    "Olha a classificação: {club} em {posicao}º, {pts} pontos. Ainda tem muita coisa pela frente!",
  ],
  proximo: [
    "Próximo jogo: {casa} x {fora}, {quando}. Eu vou estar assistindo, hein!",
    "Anota aí: {casa} contra {fora}, {quando}. Não perde!",
  ],
  tecnico: ["E o comandante {coach} segue firme. Confia no professor, rapaziada!"],
  fecha: [
    "É isso, rapaziada! Deixa o like, se inscreve... aceita pix? Brincadeira! Até amanhã!",
    "Acabou a resenha! Valeu demais, chat. Amanhã tem mais CazéTV. Meteu essa? Fui!",
  ],
};

// ================================================================ NETO — zoeira pura
const NETO = {
  abre: [
    "Boa tarde, boa tarde! Tá começando Os Donos da Bola e hoje eu vou falar a verdade, que é o que ninguém tem coragem!",
    "Alô, alô! Hoje eu tô bravo, hein! Vamos falar desse {club}, pelo amor de Deus!",
    "Começou Os Donos da Bola! E já aviso: quem não aguenta crítica, muda de canal e vai ver o Cazé passando pano!",
    "Boa tarde! Eu fui campeão brasileiro, meu! Então eu sei o que eu tô falando desse {club}!",
  ],
  semclube: ["Tem gente aqui sem clube! Sem clube! Nem de graça ninguém quer, meu! Vergonha!"],
  pre: [
    "Pré-temporada! O time nem jogou e eu já sei que vai dar errado. Pode anotar!",
    "Tá todo mundo animado na pré-temporada. Espera a bola rolar que eu quero ver, meu!",
  ],
  vitoria: [
    "Ganhou do {opp} por {gf} a {ga}. Tá bom, ganhou... mas jogou mal! No meu tempo era de cinco!",
    "{gf} a {ga} no {opp}. Venceu porque o {opp} é pior ainda, meu! Não se iluda não!",
  ],
  empate: [
    "Empatou com o {opp}! {gf} a {ga}! Empate é derrota de maquiagem, meu!",
    "{gf} a {ga} com o {opp}. Que jogo horroroso! Eu dormi no sofá!",
  ],
  derrota: [
    "Perdeu pro {opp}! {gf} a {ga}! VERGONHA! Esse time não tem vergonha na cara!",
    "{gf} a {ga} pro {opp}, meu! Pelo amor de Deus! Devolve o dinheiro do torcedor!",
  ],
  eu: [
    "E esse {nome}? {pos}, overall {ovr}? Overall {ovr}, meu! Eu jogava melhor com 50 anos e de chinelo!",
    "Olha o {nome} aí. Esse é amigo de quem? Só pode ser apadrinhado, porque futebol não tem!",
    "{nome}, {pos}. Quando a bola chega nele o torcedor já reza o pai-nosso, meu!",
  ],
  humano: [
    "Tem o {nome} também! {pos}, overall {ovr}. Esse é da turminha, né? Panelinha, meu! Panelinha!",
    "{nome}! Overall {ovr}! Se esse cara é jogador de futebol, eu sou astronauta!",
  ],
  artilheiro: [
    "{nome} fez {gols} gols. Tá, fez gol. Mas eu fazia isso de falta, de olho fechado!",
    "Artilheiro, {nome}, {gols} gols. Metade foi sorte e a outra metade foi o goleiro que é ruim!",
  ],
  craque: [
    "O tal craque do time é o {nome}, overall {ovr}. Joga, tá? Joga. Mas ganha uma fortuna, tem que decidir sempre!",
    "{nome}, overall {ovr}. Esse se acha o Maradona, meu! Tem que correr mais!",
  ],
  pior: [
    "{nome}, overall {ovr}. Isso não é jogador, isso é cone de treino!",
    "Overall {ovr}, o {nome}! Meu Deus do céu! Quem contratou esse aí tem que ser demitido hoje!",
  ],
  jovem: [
    "{nome}, {idade} anos. Ainda tem leite na boca! Volta pra base, moleque!",
    "Moleque de {idade} anos, o {nome}. Já tá se achando, cabelinho na régua e não sabe cruzar!",
  ],
  veterano: [
    "{nome}, {idade} anos! Tem que pendurar a chuteira e ir pra casa vender pastel, meu!",
    "{idade} anos o {nome}! Esse aí jogou contra mim, meu! E perdeu!",
  ],
  goleiro: [
    "E o goleiro {nome}? Overall {ovr}. Frangueiro! Pega mal até resfriado!",
    "{nome} no gol. Esse goleiro tem mão de alface, meu!",
  ],
  nota: ["Nota {nota} pro {nome}? Quem deu essa nota tá de brincadeira! Pra mim é 4!"],
  moral: ["Diz que o {nome} tá triste, moral baixa. Triste tô eu de ver você jogar, meu!"],
  aleatorio: [
    "{nome}, {pos}. Nem fede nem cheira. Mediano, meu, mediano!",
    "E o {nome}? Overall {ovr}. Esse eu nem sabia que existia, e olha que eu sei de tudo!",
    "{nome}, {pos}. Esse corre igual barata tonta e não chega em lugar nenhum!",
  ],
  tabela: [
    "{posicao}º lugar na {serie}! {pts} pontos! Tá mais perto do rebaixamento que do título, meu!",
    "{club} em {posicao}º. Eu já vi time pior... não, mentira, não vi não!",
  ],
  tabelaTopo: ["{posicao}º lugar! Tá lá em cima, tá bom... mas não se ilude não que vai cair!"],
  proximo: [
    "Próximo jogo: {casa} x {fora}, {quando}. Eu aposto que perde! Pode cobrar!",
    "{casa} contra {fora}, {quando}. Se perder esse, tem que sair todo mundo!",
  ],
  tecnico: [
    "E esse técnico, o {coach}? Pede pra sair! Não entende nada de futebol, meu!",
    "{coach}, o professor. Professor de quê? Escala errado toda semana!",
  ],
  fecha: [
    "Acabou! Vai todo mundo pra casa! Amanhã tem mais e eu vou continuar falando a verdade!",
    "É isso! Se alguém ficou chateado, problema seu! Os Donos da Bola, até amanhã!",
  ],
};

export function buildShow(host: Host, d: TvData, seed: string): Segment[] {
  const r = rng(seed + host);
  const T = host === "caze" ? CAZE : NETO;
  const out: Segment[] = [];
  const say = (text: string, card?: Card) => out.push({ host, text, card });
  say(fill(pick(r, T.abre), vars(d)), d.club ? { type: "club", club: d.club, line: d.serie ?? "" } : undefined);

  if (!d.club) say(pick(r, T.semclube));
  if (d.preseason) say(pick(r, T.pre));

  if (d.last) {
    const L = d.last; const myHome = d.club ? L.home.id === d.club.id : true;
    const gf = myHome ? L.hg : L.ag, ga = myHome ? L.ag : L.hg; const opp = (myHome ? L.away : L.home).short_name;
    const pool = gf > ga ? T.vitoria : gf === ga ? T.empate : T.derrota;
    say(fill(pick(r, pool), { ...vars(d), gf, ga, opp }), { type: "score", home: L.home, away: L.away, hg: L.hg, ag: L.ag, label: "Último jogo" });
  }

  const people = lineup(d, r, 5);
  const coachAt = 2 + Math.floor(r() * 2);
  people.forEach((o, i) => {
    const key = o.why as keyof typeof CAZE;
    const pool = (T as Record<string, string[]>)[key] ?? T.aleatorio;
    const tag = { eu: "Você", humano: "Da turma", artilheiro: "Artilheiro", craque: "Craque", pior: "Em evolução", jovem: "Joia", veterano: "Experiente", goleiro: "Goleiro", nota: "Melhor nota", moral: "Moral baixa", aleatorio: "Elenco" }[o.why] ?? "Elenco";
    say(fill(pick(r, pool), { ...vars(d, o.p), defesas: o.p.defesas ?? 0 }), { type: "player", p: o.p, tag: host === "neto" && o.why === "craque" ? "Se acha craque" : tag });
    if (i === coachAt && d.coach) say(fill(pick(r, T.tecnico), vars(d)));
  });

  const mine = d.table.find((t) => t.club.id === d.club?.id);
  if (mine && !d.preseason) {
    const pool = host === "neto" && mine.pos <= 3 ? NETO.tabelaTopo : T.tabela;
    const around = d.table.filter((t) => Math.abs(t.pos - mine.pos) <= 2);
    say(fill(pick(r, pool), { ...vars(d), posicao: mine.pos, pts: mine.pts }), { type: "table", title: `Série ${d.serie ?? ""}`, rows: around.map((t) => ({ ...t, highlight: t.club.id === d.club?.id })) });
  }
  if (d.next) say(fill(pick(r, T.proximo), { casa: d.next.home.short_name, fora: d.next.away.short_name, quando: d.next.when }), { type: "score", home: d.next.home, away: d.next.away, hg: -1, ag: -1, label: d.next.when });

  say(pick(r, T.fecha));
  return out;
}

export { statLine };
