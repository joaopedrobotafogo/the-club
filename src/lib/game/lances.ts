// Lances: situações + 4 decisões sorteadas + barrinha de precisão.
// O mesmo motor vai ser usado nas partidas (fase 4); aqui alimenta os treinos.
import type { AttrKey, Attrs } from "./attributes";

export type Option = { id: string; label: string; attr: AttrKey; diff: 1 | 2 | 3; win: string; lose: string; to?: string; to_name?: string; hint?: string; zone?: string; style?: string; chem?: number; instr?: string; ordered?: boolean };
export type Situation = { text: string; options: string[] };
export type Drill = { id: string; label: string; desc: string; situations: Situation[]; pool: Record<string, Option> };

const o = (id: string, label: string, attr: AttrKey, diff: 1 | 2 | 3, win: string, lose: string): Option => ({ id, label, attr, diff, win, lose });

export const DRILLS: Drill[] = [
  {
    id: "finalizacao", label: "Finalização", desc: "Chutes, cabeçadas e frieza na cara do gol.",
    pool: Object.fromEntries([
      o("colocado", "Chute colocado", "precisao", 1, "GOL! No cantinho!", "Pra fora, raspando a trave."),
      o("forte", "Chute forte", "chute", 2, "GOL! Bomba no ângulo!", "Isolou na arquibancada."),
      o("cavadinha", "Cavadinha", "controle", 3, "GOL de cavadinha! Que categoria!", "O goleiro ficou em pé e pegou."),
      o("driblar_gk", "Driblar o goleiro", "agilidade", 3, "Driblou e empurrou pro gol!", "O goleiro abafou."),
      o("primeira", "Chute de primeira", "chute", 2, "GOL de primeira!", "Pegou mal na bola."),
      o("cabeca", "Cabeçada", "cabeceio", 2, "GOL de cabeça!", "Cabeceou por cima."),
      o("rasteiro", "Rasteiro no canto", "precisao", 1, "GOL rasteiro, sem chance!", "O goleiro espalmou."),
      o("trivela", "De trivela", "controle", 3, "GOL de trivela! Golaço!", "A curva não veio."),
    ].map((x) => [x.id, x])),
    situations: [
      { text: "Cara a cara com o goleiro!", options: ["colocado", "forte", "cavadinha", "driblar_gk", "rasteiro", "trivela"] },
      { text: "A bola sobra na entrada da área.", options: ["colocado", "forte", "primeira", "trivela", "rasteiro"] },
      { text: "Cruzamento na medida, você chega na área.", options: ["cabeca", "primeira", "forte", "colocado"] },
    ],
  },
  {
    id: "dribles", label: "Dribles", desc: "Passar pelo marcador no 1x1.",
    pool: Object.fromEntries([
      o("caneta", "Caneta", "controle", 3, "CANETA! A torcida foi à loucura!", "Ele fechou as pernas a tempo."),
      o("elastico", "Elástico", "agilidade", 3, "Elástico perfeito, deixou pra trás!", "Perdeu a bola no meio do movimento."),
      o("arrancada", "Arrancada", "velocidade", 1, "Deixou o marcador comendo poeira!", "Ele acompanhou e tomou a bola."),
      o("corte", "Corte seco", "agilidade", 2, "Corte seco, marcador no chão!", "Escorregou no corte."),
      o("proteger", "Proteger e girar", "forca", 1, "Segurou o tranco e girou!", "Foi desarmado no corpo."),
      o("pedalada", "Pedalada", "conducao", 2, "Pedalou e passou!", "Pedalou demais e perdeu o tempo."),
      o("chapeu", "Chapéu", "controle", 3, "CHAPÉU! Que humilhação!", "A bola subiu demais e ele pegou."),
    ].map((x) => [x.id, x])),
    situations: [
      { text: "O lateral vem marcar de frente.", options: ["caneta", "elastico", "arrancada", "corte", "pedalada", "chapeu"] },
      { text: "Marcador colado nas suas costas.", options: ["proteger", "corte", "elastico", "caneta", "chapeu"] },
      { text: "Espaço pela ponta, zagueiro chegando.", options: ["arrancada", "pedalada", "corte", "chapeu", "elastico"] },
    ],
  },
  {
    id: "passes", label: "Passes", desc: "Visão de jogo e bola no pé do companheiro.",
    pool: Object.fromEntries([
      o("curto", "Passe rasteiro", "passe_curto", 1, "Passe redondinho!", "Passou forte demais."),
      o("lancamento", "Lançamento longo", "passe_longo", 2, "Lançamento de 40 metros no peito!", "Saiu pela linha de fundo."),
      o("enfiada", "Enfiada entre zagueiros", "visao", 3, "Enfiada perfeita, deixou na cara do gol!", "O zagueiro interceptou."),
      o("tabela", "Tabelinha", "passe_curto", 2, "Tabela de primeira, linda jogada!", "O passe de volta não veio."),
      o("cruzamento", "Cruzamento", "passe_longo", 2, "Cruzou na cabeça do atacante!", "Cruzou direto pro goleiro."),
      o("calcanhar", "De calcanhar", "controle", 3, "Passe de calcanhar! Que visão!", "Ninguém entendeu, perdeu a bola."),
      o("inversao", "Inverter o jogo", "visao", 2, "Inverteu e achou o ponta livre!", "A bola ficou curta."),
    ].map((x) => [x.id, x])),
    situations: [
      { text: "O atacante dá o pique nas costas da zaga.", options: ["enfiada", "lancamento", "curto", "calcanhar", "inversao"] },
      { text: "Você recebe no meio, time todo marcado.", options: ["tabela", "curto", "inversao", "calcanhar", "enfiada"] },
      { text: "Bola na ponta, área cheia.", options: ["cruzamento", "curto", "tabela", "calcanhar", "lancamento"] },
    ],
  },
  {
    id: "penaltis", label: "Pênaltis", desc: "Frieza na marca da cal.",
    pool: Object.fromEntries([
      o("alto_esq", "Alto no canto esquerdo", "precisao", 2, "GOL! Na gaveta!", "Por cima do travessão."),
      o("rasteiro_dir", "Rasteiro no canto direito", "precisao", 1, "GOL! Goleiro foi pro outro lado.", "O goleiro adivinhou."),
      o("meio", "Cavadinha no meio", "concentracao", 3, "GOL! Cavadinha com frieza total!", "O goleiro ficou parado e pegou."),
      o("paradinha", "Paradinha", "decisao", 3, "GOL! Esperou o goleiro cair.", "O juiz não deixou, pegou fraco."),
      o("forte_meio", "Bomba no meio", "chute", 2, "GOL! Estufou a rede!", "Bateu no goleiro."),
      o("rasteiro_esq", "Rasteiro no canto esquerdo", "precisao", 1, "GOL! Seguro.", "O goleiro espalmou."),
    ].map((x) => [x.id, x])),
    situations: [{ text: "Pênalti! O estádio em silêncio…", options: ["alto_esq", "rasteiro_dir", "meio", "paradinha", "forte_meio", "rasteiro_esq"] }],
  },
  {
    id: "defesa", label: "Defesa", desc: "Desarme, antecipação e posicionamento.",
    pool: Object.fromEntries([
      o("carrinho", "Carrinho", "desarme", 3, "Carrinho limpo, bola pra lateral!", "Chegou atrasado: falta e amarelo."),
      o("bote", "Dar o bote", "desarme", 2, "Roubou a bola!", "Ele cortou e passou."),
      o("acompanhar", "Acompanhar e fechar", "marcacao", 1, "Fechou o espaço, ele recuou.", "Ele ganhou na velocidade."),
      o("antecipar", "Antecipar", "posicionamento", 2, "Antecipou e saiu jogando!", "Errou o tempo da bola."),
      o("falta", "Falta tática", "decisao", 1, "Parou o contra-ataque com inteligência.", "Falta feia: cartão amarelo."),
      o("bloqueio", "Bloquear o chute", "posicionamento", 2, "Travou o chute!", "A bola desviou e entrou."),
      o("cabeceio_def", "Cabeceio de afastamento", "cabeceio", 1, "Tirou de cabeça!", "Furou a cabeçada."),
    ].map((x) => [x.id, x])),
    situations: [
      { text: "Atacante partindo em velocidade.", options: ["carrinho", "bote", "acompanhar", "antecipar", "falta"] },
      { text: "Ele ajeita para chutar de fora da área.", options: ["bloqueio", "bote", "carrinho", "acompanhar"] },
      { text: "Cruzamento venenoso na sua área.", options: ["cabeceio_def", "antecipar", "bloqueio", "acompanhar"] },
    ],
  },
  {
    id: "goleiro", label: "Goleiros", desc: "Reflexo, elasticidade e saída do gol.",
    pool: Object.fromEntries([
      o("ponte", "Voar na ponte", "elasticidade", 2, "Que voo! Tirou do ângulo!", "Não alcançou."),
      o("espalmar", "Espalmar", "reflexos", 1, "Espalmou para escanteio!", "A bola passou por baixo."),
      o("sair_pes", "Sair nos pés", "saida_gol", 2, "Saiu nos pés com coragem!", "Ele tocou por cima."),
      o("meio_gol", "Fechar o ângulo", "posicionamento", 1, "Bem posicionado, encaixou fácil.", "Ele achou o cantinho."),
      o("encaixar", "Encaixar", "reflexos", 2, "Encaixou firme!", "Soltou o rebote."),
      o("socar", "Socar a bola", "saida_gol", 1, "Saiu socando, afastou o perigo!", "Furou a saída."),
      o("milagre", "Defesa com o pé", "reflexos", 3, "MILAGRE! Defesa com o pé!", "Gol por baixo das pernas."),
    ].map((x) => [x.id, x])),
    situations: [
      { text: "Chute colocado buscando o ângulo!", options: ["ponte", "espalmar", "encaixar", "meio_gol", "milagre"] },
      { text: "Atacante sai sozinho na sua cara.", options: ["sair_pes", "meio_gol", "milagre", "espalmar"] },
      { text: "Escanteio fechado na pequena área.", options: ["socar", "encaixar", "espalmar", "meio_gol"] },
    ],
  },
];

// treinos da ACADEMIA (o resto é no campo do CT)
export const GYM_DRILLS: Drill[] = [
  {
    id: "forca", label: "Força", desc: "Supino, agachamento e barra: mais força no corpo a corpo.",
    pool: Object.fromEntries([
      o("supino", "Supino", "forca", 2, "Subiu a barra limpo! Mais uma série.", "Travou no meio, o parceiro teve que ajudar."),
      o("agachamento", "Agachamento", "forca", 1, "Agachamento perfeito, perna de aço!", "Perdeu a postura e parou a série."),
      o("terra", "Levantamento terra", "forca", 3, "Recorde pessoal no terra!", "Pesado demais, largou a barra."),
      o("barra", "Barra fixa", "forca", 2, "Queixo acima da barra, de novo e de novo!", "Ficou pendurado sem subir."),
      o("prancha", "Prancha", "resistencia", 1, "Segurou a prancha até o fim!", "Desabou antes do apito."),
      o("caixa", "Salto na caixa", "velocidade", 2, "Explosão total no salto!", "Raspou o pé na caixa."),
      o("tiro", "Tiro na esteira", "resistencia", 2, "Manteve o ritmo lá em cima!", "Faltou fôlego no fim."),
    ].map((x) => [x.id, x])),
    situations: [
      { text: "Última série do supino. O braço está queimando.", options: ["supino", "prancha", "barra", "terra"] },
      { text: "Treino de perna com o preparador olhando.", options: ["agachamento", "caixa", "terra", "tiro"] },
      { text: "Circuito: 40 segundos por aparelho.", options: ["barra", "prancha", "caixa", "tiro", "agachamento"] },
    ],
  },
  {
    id: "alongamento", label: "Alongamento", desc: "Mobilidade e prevenção de lesão.",
    pool: Object.fromEntries([
      o("posterior", "Posterior de coxa", "agilidade", 1, "Alongou sem forçar, perna solta!", "Puxou demais e sentiu a coxa."),
      o("quadril", "Abertura de quadril", "agilidade", 2, "Quadril destravado!", "Ficou duro no meio do movimento."),
      o("yoga", "Postura de yoga", "concentracao", 2, "Equilíbrio e foco total!", "Perdeu o equilíbrio e caiu no colchonete."),
      o("rolo", "Rolo de liberação", "resistencia", 1, "Músculo soltinho pro jogo.", "Doeu e parou na metade."),
      o("espacate", "Espacate", "elasticidade", 3, "Espacate completo! O elenco aplaudiu.", "Não chegou nem perto do chão."),
      o("respiracao", "Respiração e foco", "concentracao", 1, "Cabeça leve, pronto pro treino.", "Se distraiu com o celular."),
      o("tornozelo", "Mobilidade de tornozelo", "agilidade", 2, "Tornozelo firme e solto!", "Torceu de leve, cuidado."),
    ].map((x) => [x.id, x])),
    situations: [
      { text: "Volta à calma depois do treino puxado.", options: ["posterior", "rolo", "respiracao", "quadril"] },
      { text: "Aula de mobilidade com a fisioterapeuta.", options: ["quadril", "tornozelo", "espacate", "yoga"] },
      { text: "Antes do jogo: preparar o corpo.", options: ["respiracao", "tornozelo", "posterior", "yoga", "espacate"] },
    ],
  },
];
// Faltas: mesma tela da partida. No banco conta como "penaltis" (bola parada), por isso fica fora de ALL_DRILLS, que é a lista do foco da semana
export const FALTAS: Drill = { ...DRILLS.find((d) => d.id === "penaltis")!, id: "faltas", label: "Faltas", desc: "Passe a barreira, por cima ou com curva." };
export const CAMPO_DRILLS: Drill[] = DRILLS.flatMap((d) => (d.id === "penaltis" ? [FALTAS, d] : [d]));
export const ALL_DRILLS: Drill[] = [...DRILLS, ...GYM_DRILLS];


export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Sorteia a situação e 4 decisões */
export function rollLance(drill: Drill) {
  const s = drill.situations[Math.floor(Math.random() * drill.situations.length)];
  const opts = shuffle(s.options).slice(0, 4).map((id) => drill.pool[id]);
  return { situation: s.text, options: opts };
}

/** Velocidade da barrinha e tamanho do verde dependem do atributo e da dificuldade */
export function barParams(attrValue: number, diff: number) {
  const period = Math.max(820, 1950 - attrValue * 6 - (diff - 1) * 150); // ms para ir de um lado ao outro
  const green = Math.max(0.07, 0.075 + attrValue / 1300 - (diff - 1) * 0.012); // meia-largura do verde (0..0.5)
  return { period, green };
}

/** chance do lance (mesma conta do servidor) — o atributo Visão mostra isso nas opções */
export function lanceChance(attr: number, diff: number, acc: number) {
  return Math.max(0.05, Math.min(0.97, 0.12 + acc * 0.6 + (attr - 50) / 180 - (diff - 1) * 0.09));
}

/** pos 0..1 onde a barra parou → precisão 0..1 */
export function accuracy(pos: number, green: number) {
  const d = Math.abs(pos - 0.5);
  if (d <= green) return 1;
  return Math.max(0, 1 - (d - green) / (0.5 - green));
}

export function resolveLance(attrs: Attrs, opt: Option, acc: number) {
  const a = attrs[opt.attr] ?? 40;
  const chance = Math.min(0.97, Math.max(0.05, 0.12 + acc * 0.6 + (a - 50) / 180 - (opt.diff - 1) * 0.09));
  const success = Math.random() < chance;
  const score = Math.round(acc * 55 + (success ? 30 + opt.diff * 5 : 0));
  return { success, chance, score: Math.min(100, score) };
}
