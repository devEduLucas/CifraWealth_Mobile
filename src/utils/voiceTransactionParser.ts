import type { Category, CategoryType } from '../types';

export interface VoiceTransactionDraft {
  descricao: string;
  valor: number;
  tipo: CategoryType;
  /** Frase original, mantida apenas no aparelho para melhorar a sugestão de categoria. */
  transcricao: string;
}

export type VoiceTransactionParseResult =
  | { success: true; value: VoiceTransactionDraft }
  | { success: false; message: string };

const normalize = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const NUMBER_VALUES: Record<string, number> = {
  zero: 0,
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  quatorze: 14,
  catorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezessete: 17,
  dezoito: 18,
  dezenove: 19,
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
  noventa: 90,
  cem: 100,
  cento: 100,
  duzentos: 200,
  trezentos: 300,
  quatrocentos: 400,
  quinhentos: 500,
  seiscentos: 600,
  setecentos: 700,
  oitocentos: 800,
  novecentos: 900,
};

const SCALE_WORDS = new Set(['mil', 'milhao', 'milhoes']);
const NUMBER_WORDS = new Set([...Object.keys(NUMBER_VALUES), ...SCALE_WORDS]);

// Verbos e expressões que indicam dinheiro saindo da conta.
const EXPENSE_ACTIONS = [
  'transferencia enviada',
  'pix enviado',
  'passei no cartao',
  'passei no debito',
  'passei',
  'fiz um pix',
  'fiz pix',
  'foi debitado',
  'foi descontado',
  'me cobraram',
  'cobraram de mim',
  'paguei',
  'pagar',
  'pago',
  'pagando',
  'gastei',
  'gastar',
  'gasto',
  'comprei',
  'comprar',
  'compra',
  'adquiri',
  'adquirir',
  'pedi',
  'pedido',
  'desembolsei',
  'saquei',
  'retirei',
  'retirar',
  'enviei',
  'mandei',
  'transferi',
  'debitaram',
  'debitado',
  'descontaram',
  'descontado',
  'cobraram',
  'cobrado',
  'cobrou',
  'assinei',
  'assinar',
  'contratei',
  'contratar',
  'renovei',
  'abasteci',
  'abastecer',
  'despesa',
  'despesas',
  'saida',
  'compra',
  'compras',
];

// Verbos e expressões que indicam dinheiro entrando na conta.
const INCOME_ACTIONS = [
  'transferencia recebida',
  'pix recebido',
  'caiu na conta',
  'depositaram para mim',
  'deposito recebido',
  'me pagaram',
  'pagaram para mim',
  'fui pago',
  'recebi',
  'receber',
  'recebimento',
  'ganhei',
  'ganhar',
  'entrou',
  'depositaram',
  'depositado',
  'vendi',
  'vender',
  'venda recebida',
  'receita',
  'receitas',
  'entrada',
  'entradas',
];

const INCOME_CONTEXT_WORDS = [
  'salario', 'salarios', 'remuneracao', 'ordenado', 'holerite', 'contracheque',
  'decimo terceiro', 'adiantamento', 'bonus', 'comissao', 'rendimento', 'rendimentos',
  'juros recebidos', 'dividendo', 'dividendos', 'proventos', 'reembolso', 'estorno',
  'cashback', 'restituicao', 'aposentadoria', 'pensao', 'beneficio', 'renda extra',
  'freelance', 'aluguel recebido', 'venda recebida',
];

// Palavras de comando e conectivos retirados da descrição final.
// A frase original continua disponível para procurar termos de categoria.
const COMMAND_WORDS = new Set([
  'eu', 'meu', 'minha', 'me', 'caiu', 'conta', 'contas',
  ...EXPENSE_ACTIONS,
  ...INCOME_ACTIONS,
  'fiz', 'foi', 'passei', 'lance', 'lancar', 'lancamento', 'registrar', 'registra', 'registre',
  'categoria', 'categorias', 'tipo',
  'pix', 'transferencia', 'transferido', 'transferida', 'debito', 'credito',
  'real', 'reais', 'r$', 'centavo', 'centavos',
  'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas',
  'em', 'com', 'para', 'pra', 'por', 'a', 'o', 'as', 'os',
  'um', 'uma', 'uns', 'umas', 'hoje', 'ontem', 'anteontem',
  'amanha', 'amanha', 'essa', 'este', 'esta', 'nesse', 'nessa',
  'mil', 'milhao', 'milhoes', 'e',
  'cartao', 'credito', 'debito', 'cobrado', 'debitado', 'descontado',
  'valor', 'quantia', 'total',
  'favor', 'quero', 'preciso', 'pode', 'poderia',
]);

const CATEGORY_FAMILIES: Array<{ aliases: string[]; keywords: string[] }> = [
  {
    aliases: ['alimentacao', 'alimentar', 'comida', 'mercado', 'supermercado', 'refeicao', 'restaurante', 'padaria', 'feira'],
    keywords: [
      'alimentacao', 'comida', 'supermercado', 'mercado', 'feira', 'hortifruti', 'sacolao',
      'acougue', 'padaria', 'pao', 'restaurante', 'lanchonete', 'lanche', 'almoco', 'jantar',
      'cafe', 'marmita', 'ifood', 'delivery', 'rappi', 'pizzaria', 'pizza', 'hamburguer',
      'sushi', 'pastel', 'doces', 'doce', 'bebida', 'agua', 'sorvete', 'acai', 'refeicao',
      'quitanda', 'mercearia', 'confeitaria', 'bolo', 'padoca', 'self service',
    ],
  },
  {
    aliases: ['transporte', 'mobilidade', 'combustivel', 'veiculo', 'carro', 'moto'],
    keywords: [
      'transporte', 'uber', '99', 'taxi', 'taxi', 'onibus', 'metro', 'trem', 'passagem',
      'combustivel', 'gasolina', 'etanol', 'diesel', 'posto', 'abastecimento', 'estacionamento',
      'pedagio', 'oficina', 'mecanico', 'lavagem', 'corrida', 'bilhete unico', 'transporte publico',
      'aplicativo de transporte', 'moto', 'carro', 'pneu', 'oleo do carro', 'manutencao veicular',
    ],
  },
  {
    aliases: ['moradia', 'casa', 'habitacao', 'residencia', 'contas da casa'],
    keywords: [
      'moradia', 'aluguel', 'locacao', 'condominio', 'iptu', 'energia', 'conta de luz',
      'luz', 'eletricidade', 'agua', 'conta de agua', 'gas', 'gas de cozinha', 'internet',
      'moveis', 'reforma', 'encanador', 'eletricista', 'material de construcao', 'imovel',
      'manutencao da casa', 'faxina', 'diarista',
    ],
  },
  {
    aliases: ['saude', 'medicina', 'cuidados medicos'],
    keywords: [
      'saude', 'farmacia', 'remedio', 'remedios', 'medicamento', 'medicamentos', 'medico',
      'consulta', 'exame', 'dentista', 'hospital', 'terapia', 'psicologo', 'psicologa',
      'clinica', 'plano de saude', 'convenio', 'fisioterapia', 'cirurgia', 'vacina', 'laboratorio',
      'oculos', 'lente de contato',
    ],
  },
  {
    aliases: ['educacao', 'estudos', 'escola', 'faculdade', 'cursos'],
    keywords: [
      'educacao', 'escola', 'faculdade', 'senai', 'sesi', 'curso', 'cursos', 'mensalidade',
      'matricula', 'livro', 'livros', 'material escolar', 'apostila', 'idioma', 'ingles',
      'wizard', 'universidade', 'aula', 'aulas', 'certificado', 'treinamento',
    ],
  },
  {
    aliases: ['lazer', 'entretenimento', 'diversao'],
    keywords: [
      'lazer', 'cinema', 'filme', 'streaming', 'netflix', 'spotify', 'youtube premium',
      'show', 'ingresso', 'parque', 'festa', 'entretenimento', 'teatro', 'game', 'jogo',
      'videogame', 'bar', 'balada', 'passeio', 'evento', 'assinatura de streaming',
    ],
  },
  {
    aliases: ['compras', 'vestuario', 'roupas', 'eletronicos'],
    keywords: [
      'compras', 'roupa', 'roupas', 'camiseta', 'calca', 'vestido', 'calcado', 'tenis',
      'sapato', 'eletronico', 'eletronicos', 'notebook', 'computador', 'celular', 'telefone',
      'loja', 'shopping', 'acessorio', 'acessorios', 'presente', 'perfume', 'maquiagem',
      'mochila', 'relogio', 'eletrodomestico',
    ],
  },
  {
    aliases: ['salario', 'remuneracao', 'trabalho', 'renda'],
    keywords: [
      'salario', 'holerite', 'contracheque', 'ordenado', 'remuneracao', 'pagamento mensal',
      'folha de pagamento', 'pro labore', 'decimo terceiro', 'plr', 'adiantamento salarial',
    ],
  },
  {
    aliases: ['investimentos', 'investimento', 'aplicacoes', 'poupanca'],
    keywords: [
      'investimento', 'investimentos', 'aplicacao', 'aplicacoes', 'cdb', 'cdi', 'tesouro direto',
      'tesouro', 'acao', 'acoes', 'fundos', 'fundo imobiliario', 'fiis', 'dividendo', 'dividendos',
      'juros', 'rendimento', 'rendimentos', 'poupanca', 'renda fixa', 'renda variavel',
      'cripto', 'criptomoeda', 'bitcoin', 'resgate',
    ],
  },
  {
    aliases: ['pets', 'pet', 'animais'],
    keywords: [
      'pet', 'pets', 'petshop', 'pet shop', 'cachorro', 'cachorros', 'gato', 'gatos',
      'racao', 'veterinario', 'veterinaria', 'banho e tosa', 'tosa', 'areia de gato',
      'vacina do pet', 'consulta veterinaria',
    ],
  },
  {
    aliases: ['servicos', 'servico', 'prestadores'],
    keywords: [
      'servico', 'servicos', 'faxina', 'diarista', 'conserto', 'manutencao', 'chaveiro',
      'encanador', 'eletricista', 'costureira', 'pintor', 'marceneiro', 'instalacao',
      'assistencia tecnica', 'mao de obra',
    ],
  },
  {
    aliases: ['impostos', 'tributos', 'taxas'],
    keywords: [
      'imposto', 'impostos', 'iptu', 'ipva', 'imposto de renda', 'irpf', 'tributo',
      'tributos', 'das', 'mei', 'taxa', 'taxas', 'licenciamento', 'multa',
    ],
  },
  {
    aliases: ['assinaturas', 'assinatura', 'servicos digitais'],
    keywords: [
      'assinatura', 'assinaturas', 'mensalidade de aplicativo', 'plano anual', 'prime video',
      'amazon prime', 'disney plus', 'hbo max', 'globoplay', 'icloud', 'google one',
      'microsoft 365', 'adobe', 'canva pro', 'mensalidade digital',
    ],
  },
  {
    aliases: ['beleza', 'cuidados pessoais', 'estetica'],
    keywords: [
      'beleza', 'cabeleireiro', 'cabeleireira', 'salao', 'barbearia', 'corte de cabelo',
      'manicure', 'pedicure', 'unha', 'estetica', 'cosmetico', 'cosmeticos', 'skincare',
      'depilacao',
    ],
  },
  {
    aliases: ['viagem', 'turismo', 'hospedagem'],
    keywords: [
      'viagem', 'viajem', 'hotel', 'pousada', 'airbnb', 'hospedagem', 'passagem aerea',
      'voo', 'aeroporto', 'bagagem', 'turismo', 'reserva de hotel', 'aluguel de carro',
    ],
  },
  {
    aliases: ['doacoes', 'caridade', 'contribuicoes'],
    keywords: [
      'doacao', 'doacoes', 'caridade', 'contribuicao', 'contribuicoes', 'instituicao',
      'igreja', 'ong', 'campanha solidaria',
    ],
  },
  {
    aliases: ['bancos', 'tarifas bancarias', 'taxas bancarias'],
    keywords: [
      'tarifa bancaria', 'taxa bancaria', 'anuidade', 'manutencao de conta',
      'taxa de cartao', 'juros do cartao', 'multa por atraso', 'iof',
    ],
  },
  {
    aliases: ['renda extra', 'freelance', 'servicos prestados'],
    keywords: [
      'freelance', 'freela', 'bico', 'trabalho extra', 'servico prestado',
      'aula particular', 'consultoria', 'comissao', 'bonus', 'premiacao',
    ],
  },
  {
    aliases: ['reembolsos', 'reembolso', 'estornos'],
    keywords: [
      'reembolso', 'estorno', 'cashback', 'restituicao', 'devolucao', 'dinheiro devolvido',
    ],
  },
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsPhrase(text: string, phrase: string): boolean {
  const normalizedPhrase = normalize(phrase).trim().replace(/\s+/g, ' ');
  if (!normalizedPhrase) return false;
  const pattern = normalizedPhrase
    .split(' ')
    .map(escapeRegExp)
    .join('\\s+');
  return new RegExp(`(?:^|\\b)${pattern}(?:$|\\b)`).test(text);
}

function findActionIndex(transcript: string, actions: string[]): number {
  const positions: number[] = [];

  for (const action of actions) {
    const pattern = action
      .split(' ')
      .map(escapeRegExp)
      .join('\\s+');
    const matcher = new RegExp(`\\b${pattern}\\b`, 'g');
    let match: RegExpExecArray | null;

    while ((match = matcher.exec(transcript)) !== null) {
      const before = transcript.slice(Math.max(0, match.index - 64), match.index);
      // A negação vale até uma conjunção/contraste que inicie outra ação.
      // Ex.: "não recebi salário" não é receita, mas "não paguei e recebi" é.
      const currentClause = before
        .split(/\b(?:mas|porem|contudo|entretanto|e)\b/)
        .slice(-1)[0] ?? before;
      if (/\b(?:nao|nunca|jamais|sem)\b/.test(currentClause)) continue;
      positions.push(match.index);
      break;
    }
  }

  return positions.length > 0 ? Math.min(...positions) : -1;
}

function parseBrazilianNumber(raw: string, scaleWord?: string): number | null {
  let normalized = raw.trim().replace(/[R$\s]/gi, '');
  if (!normalized) return null;

  if (normalized.includes(',')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  }

  const amount = Number(normalized);
  if (!Number.isFinite(amount)) return null;

  const scale = scaleWord === 'mil' ? 1000 : scaleWord === 'milhao' || scaleWord === 'milhoes' ? 1_000_000 : 1;
  const rounded = Math.round(amount * scale * 100) / 100;
  return rounded > 0 ? rounded : null;
}

function parsePortugueseNumberWords(tokens: string[]): number | null {
  if (tokens.length === 0) return null;

  let total = 0;
  let current = 0;

  for (const token of tokens) {
    if (token === 'e') continue;
    if (token === 'mil') {
      total += Math.max(current, 1) * 1000;
      current = 0;
      continue;
    }
    if (token === 'milhao' || token === 'milhoes') {
      total += Math.max(current, 1) * 1_000_000;
      current = 0;
      continue;
    }

    const value = NUMBER_VALUES[token];
    if (value === undefined) return null;
    current += value;
  }

  const amount = Math.round((total + current) * 100) / 100;
  return amount > 0 ? amount : null;
}

function parseCentavosAfterCurrency(transcript: string): number {
  const tokens = transcript.split(/\s+/).map((token) => token.replace(/[.!?;:]+$/, ''));
  const centsIndex = tokens.findIndex((token) => token === 'centavo' || token === 'centavos');
  if (centsIndex <= 0) return 0;

  let start = centsIndex - 1;
  while (
    start > 0 &&
    (NUMBER_WORDS.has(tokens[start - 1] ?? '') || tokens[start - 1] === 'e')
  ) {
    start -= 1;
  }

  const amountTokens = tokens.slice(start, centsIndex).filter((token) => token !== 'e');
  const numeric = amountTokens.length === 1 ? Number(amountTokens[0]) : NaN;
  const cents = Number.isFinite(numeric) ? numeric : parsePortugueseNumberWords(amountTokens);
  return cents !== null && cents > 0 && cents < 100 ? cents / 100 : 0;
}

function findAmount(transcript: string): number | null {
  const numericPattern = '(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[,.]\\d{1,2})?)';
  const scalePattern = '(?:\\s*(mil|milhao|milhoes))?';
  const cents = parseCentavosAfterCurrency(transcript);

  // A moeda explícita define qual número representa o valor: R$ 15,90 ou 15,90 reais.
  const currencyPrefix = transcript.match(
    new RegExp('\\br\\$\\s*(' + numericPattern + ')' + scalePattern + '\\b')
  );
  if (currencyPrefix?.[1]) {
    const amount = parseBrazilianNumber(currencyPrefix[1], currencyPrefix[2]);
    return amount === null ? null : amount + cents;
  }

  const currencySuffix = transcript.match(
    new RegExp('\\b(' + numericPattern + ')' + scalePattern + '\\s*(?:real|reais)\\b')
  );
  if (currencySuffix?.[1]) {
    const amount = parseBrazilianNumber(currencySuffix[1], currencySuffix[2]);
    return amount === null ? null : amount + cents;
  }

  const tokens = transcript
    .split(/\s+/)
    .map((token) => token.replace(/[.!?;:]+$/, ''));
  const currencyIndex = tokens.findIndex((token) => token === 'real' || token === 'reais');

  if (currencyIndex >= 0) {
    const beforeCurrency = tokens.slice(0, currencyIndex);
    let start = beforeCurrency.length;
    while (
      start > 0 &&
      (NUMBER_WORDS.has(beforeCurrency[start - 1] ?? '') || beforeCurrency[start - 1] === 'e')
    ) {
      start -= 1;
    }

    const amountTokens = beforeCurrency.slice(start);
    const amount = parsePortugueseNumberWords(amountTokens);
    return amount === null ? null : amount + cents;
  }

  // Sem marcador monetário, só usamos o número se a frase tiver exatamente um.
  // Havendo quantidade + valor (ou mais de um número), evitamos adivinhar.
  const numericMatches = Array.from(
    transcript.matchAll(new RegExp('\\b(' + numericPattern + ')' + scalePattern + '\\b', 'g'))
  );
  if (numericMatches.length !== 1 || !numericMatches[0]?.[1]) return null;

  return parseBrazilianNumber(numericMatches[0][1], numericMatches[0][2]);
}

function extractDescription(rawTranscript: string): string {
  const rawWords = rawTranscript
    .replace(/[.,!?;:]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const kept = rawWords.filter((word) => {
    const token = normalize(word).replace(/[.,!?;:]/g, '');
    if (!token || COMMAND_WORDS.has(token)) return false;
    if (NUMBER_WORDS.has(token)) return false;
    if (/^\d+(?:[.,]\d+)?$/.test(token)) return false;
    if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(token)) return false;
    if (token === 'r$') return false;
    return true;
  });

  const description = kept.join(' ').replace(/\s+/g, ' ').trim().slice(0, 190);
  if (!description) return '';
  return description.charAt(0).toLocaleUpperCase('pt-BR') + description.slice(1);
}

function categoryMatchesFamily(categoryName: string, aliases: string[]): boolean {
  return aliases.some((alias) =>
    categoryName === alias ||
    categoryName.startsWith(alias + ' ') ||
    categoryName.endsWith(' ' + alias) ||
    categoryName.includes(' ' + alias + ' ') ||
    (alias.length > 5 && alias.includes(categoryName))
  );
}

/**
 * Sugere somente categorias que já existem na conta e pertencem ao tipo detectado.
 * Quando duas categorias combinam de forma parecida, não escolhe nenhuma automaticamente.
 */
export function suggestVoiceCategory(
  transcript: string,
  categories: Category[],
  type: CategoryType
): Category | null {
  const signal = normalize(transcript).replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!signal) return null;

  const candidates = categories
    .filter((category) => category.tipo === type)
    .map((category) => {
      const categoryName = normalize(category.nome).replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
      const categoryTokens = categoryName.split(' ').filter((token) => token.length > 2);
      const signalTokens = new Set(signal.split(' ').filter((token) => token.length > 2));
      let score = 0;

      if (categoryName && containsPhrase(signal, categoryName)) score += 100;

      const sharedTokens = categoryTokens.filter((token) => signalTokens.has(token));
      score += sharedTokens.length * 12;

      for (const family of CATEGORY_FAMILIES) {
        if (!categoryMatchesFamily(categoryName, family.aliases)) continue;
        const matched = family.keywords.filter((keyword) => containsPhrase(signal, keyword));
        if (matched.length > 0) {
          const longestMatch = Math.max(...matched.map((keyword) => keyword.length));
          score += 26 + Math.min(matched.length - 1, 5) * 4 + Math.min(longestMatch / 18, 3);
        }
      }

      return { category, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = candidates[0];
  if (!best || best.score < 25) return null;

  const runnerUp = candidates[1];
  if (runnerUp && best.score - runnerUp.score < 7) return null;

  return best.category;
}

/**
 * Interpreta uma frase curta em português brasileiro. O resultado é apenas um
 * rascunho: a tela de transações continua exigindo revisão e confirmação manual.
 */
export function parseVoiceTransactionCommand(rawTranscript: string): VoiceTransactionParseResult {
  const raw = rawTranscript.trim();
  if (!raw) {
    return { success: false, message: 'Não recebemos uma frase para interpretar. Tente falar novamente.' };
  }

  const transcript = normalize(raw).replace(/[!?;:]/g, ' ').replace(/\s+/g, ' ').trim();
  const expenseIndex = findActionIndex(transcript, EXPENSE_ACTIONS);
  const incomeIndex = findActionIndex(transcript, INCOME_ACTIONS);
  const incomeContextIndex = findActionIndex(transcript, INCOME_CONTEXT_WORDS);

  if (expenseIndex >= 0 && incomeIndex >= 0) {
    return { success: false, message: 'Dite apenas uma movimentação por vez, indicando receita ou despesa.' };
  }
  if (expenseIndex < 0 && incomeIndex < 0 && incomeContextIndex < 0) {
    return {
      success: false,
      message: 'Não identifiquei se é uma receita ou uma despesa. Exemplos: “paguei 32 reais no almoço” ou “caiu 1.500 reais de salário”.',
    };
  }

  const amount = findAmount(transcript);
  if (amount === null) {
    return { success: false, message: 'Não consegui identificar o valor. Diga o valor em números ou por extenso, seguido de “reais”.' };
  }

  const description = extractDescription(raw);
  if (!description) {
    return { success: false, message: 'Não consegui identificar a descrição. Inclua onde ou com o que foi a movimentação.' };
  }

  return {
    success: true,
    value: {
      descricao: description,
      valor: amount,
      tipo: expenseIndex >= 0 ? 'despesa' : 'receita',
      transcricao: raw,
    },
  };
}
