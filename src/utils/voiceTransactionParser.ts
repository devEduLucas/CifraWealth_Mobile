import type { CategoryType } from '../types';

export interface VoiceTransactionDraft {
  descricao: string;
  valor: number;
  tipo: CategoryType;
  /** Categoria sugerida a partir das palavras reconhecidas; o usuário ainda revisa antes de salvar. */
  categoriaSugerida?: string | null;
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

const NUMBER_WORDS = new Set([...Object.keys(NUMBER_VALUES), 'mil', 'milhao', 'milhoes']);

const EXPENSE_ACTIONS = [
  'gastei',
  'paguei',
  'comprei',
  'desembolsei',
  'saquei',
  'retirei',
  'enviei',
  'transferi',
  'pix enviado',
  'despesa',
  'compra',
];

const INCOME_ACTIONS = [
  'recebi',
  'ganhei',
  'entrou',
  'depositaram',
  'pix recebido',
  'transferencia recebida',
  'receita',
  'salario',
  'rendimento',
  'vendi',
];

const COMMAND_WORDS = new Set([
  'eu', 'gastei', 'paguei', 'comprei', 'desembolsei', 'saquei', 'retirei',
  'enviei', 'transferi', 'recebi', 'ganhei', 'entrou', 'depositaram',
  'vendi', 'fiz', 'foi', 'lance', 'lancar', 'registrar', 'registra',
  'despesa', 'receita', 'compra', 'pix', 'transferencia',
  'real', 'reais', 'r$', 'centavo', 'centavos',
  'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas',
  'em', 'com', 'para', 'pra', 'por', 'a', 'o', 'as', 'os',
  'um', 'uma', 'uns', 'umas', 'hoje', 'ontem', 'anteontem',
  'mil', 'milhao', 'milhoes', 'e',
  ...NUMBER_WORDS,
]);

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

function findAmount(transcript: string): number | null {
  const numericPattern = '(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[,.]\\d{1,2})?)';
  const scalePattern = '(?:\\s*(mil|milhao|milhoes))?';

  // A moeda explícita define qual número representa o valor: R$ 15,90 ou 15,90 reais.
  const currencyPrefix = transcript.match(
    new RegExp('\\br\\$\\s*(' + numericPattern + ')' + scalePattern + '\\b')
  );
  if (currencyPrefix?.[1]) {
    return parseBrazilianNumber(currencyPrefix[1], currencyPrefix[2]);
  }

  const currencySuffix = transcript.match(
    new RegExp('\\b(' + numericPattern + ')' + scalePattern + '\\s*(?:real|reais)\\b')
  );
  if (currencySuffix?.[1]) {
    return parseBrazilianNumber(currencySuffix[1], currencySuffix[2]);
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
    return parsePortugueseNumberWords(amountTokens);
  }

  // Sem marcador monetário, só usamos o número se a frase tiver exatamente um.
  // Havendo quantidade + valor (ou mais de um número), evitamos adivinhar.
  const numericMatches = Array.from(
    transcript.matchAll(new RegExp('\\b(' + numericPattern + ')' + scalePattern + '\\b', 'g'))
  );
  if (numericMatches.length !== 1 || !numericMatches[0]?.[1]) return null;

  return parseBrazilianNumber(numericMatches[0][1], numericMatches[0][2]);
}

function findActionIndex(transcript: string, actions: string[]): number {
  const positions = actions
    .map((action) => transcript.indexOf(action))
    .filter((position) => position >= 0);
  return positions.length > 0 ? Math.min(...positions) : -1;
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
    if (/^\d+(?:[.,]\d+)?$/.test(token)) return false;
    if (token === 'r$') return false;
    return true;
  });

  const description = kept.join(' ').replace(/\s+/g, ' ').trim().slice(0, 190);
  if (!description) return '';
  return description.charAt(0).toLocaleUpperCase('pt-BR') + description.slice(1);
}

/**
 * Interpreta uma frase curta em português brasileiro. O resultado é apenas um
 * rascunho: a tela de transações continua exigindo revisão e confirmação manual.
 */
function parseVoiceTransactionCommandBase(rawTranscript: string): VoiceTransactionParseResult {
  const raw = rawTranscript.trim();
  if (!raw) {
    return { success: false, message: 'Não recebemos uma frase para interpretar. Tente falar novamente.' };
  }

  const transcript = normalize(raw).replace(/[!?;:]/g, ' ').replace(/\s+/g, ' ').trim();
  const expenseIndex = findActionIndex(transcript, EXPENSE_ACTIONS);
  const incomeIndex = findActionIndex(transcript, INCOME_ACTIONS);

  if (expenseIndex >= 0 && incomeIndex >= 0) {
    return { success: false, message: 'Dite apenas uma movimentação por vez, indicando receita ou despesa.' };
  }
  if (expenseIndex < 0 && incomeIndex < 0) {
    return { success: false, message: 'Não identifiquei se a movimentação é uma receita ou uma despesa. Ex.: “gastei 32 reais no almoço”.' };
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
    },
  };
}

type VoiceTransactionKind = 'receita' | 'despesa';

function normalizeVoiceText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\\s+/g, ' ');
}

function escapeVoiceRegExp(value: string): string {
  return value.replace(/[.*+?^\\{\\}()|[\\]\\\\]/g, '\\\\$&');
}

function cueIsPresent(text: string, cue: string): boolean {
  const normalizedCue = normalizeVoiceText(cue);
  if (!normalizedCue) return false;
  if (normalizedCue.includes(' ')) return text.includes(normalizedCue);
  return new RegExp('(?:^|\\\\s)' + escapeVoiceRegExp(normalizedCue) + '(?:$|\\\\s)').test(text);
}

function cueIsNegated(text: string, cue: string): boolean {
  const normalizedCue = normalizeVoiceText(cue);
  const index = text.indexOf(normalizedCue);
  if (index < 0) return false;
  const prefix = text.slice(Math.max(0, index - 28), index);
  return /(?:^|\\s)(?:nao|nunca|jamais|sem)(?:\\s+\\w+){0,2}\\s*$/.test(prefix);
}

function countVoiceCues(text: string, cues: string[]): number {
  return cues.reduce((score, cue) => {
    if (!cueIsPresent(text, cue) || cueIsNegated(text, cue)) return score;
    return score + (normalizeVoiceText(cue).includes(' ') ? 2 : 1);
  }, 0);
}

const EXPENSE_VOICE_CUES = [
  'gastei', 'gasto', 'gastar', 'paguei', 'pagar', 'pagando', 'comprei',
  'comprar', 'compra', 'despesa', 'debitei', 'debito', 'saiu da conta',
  'saiu', 'pix enviado', 'enviei pix', 'fiz um pix para', 'transferi',
  'passei no cartao', 'cartao de credito', 'abasteci', 'abastecer',
  'paguei o boleto', 'paguei a conta', 'fiz uma compra', 'contratei',
  'assinei', 'renovei a assinatura', 'retirei dinheiro'
];

const INCOME_VOICE_CUES = [
  'recebi', 'receber', 'entrou na conta', 'caiu na conta', 'entrou',
  'ganhei', 'salario', 'folha de pagamento', 'holerite', 'ordenado',
  'decimo terceiro', 'adiantamento salarial', 'pagamento recebido',
  'pix recebido', 'recebi um pix', 'recebi pix', 'depositaram',
  'deposito recebido', 'vendi', 'venda de produto', 'faturei',
  'renda extra', 'fiz um freela', 'freela', 'freelancer',
  'comissao recebida', 'dividendo', 'dividendos', 'rendimentos',
  'juros recebidos', 'reembolso', 'estorno', 'cashback',
  'aluguel recebido', 'recebi aluguel', 'prestacao de servico'
];

type VoiceCategoryRule = {
  name: string;
  kind: VoiceTransactionKind;
  cues: string[];
};

const VOICE_CATEGORY_RULES: VoiceCategoryRule[] = [
  {
    name: 'Aluguel recebido', kind: 'receita',
    cues: ['aluguel recebido', 'recebi aluguel', 'inquilino pagou', 'renda de aluguel']
  },
  {
    name: 'Salário', kind: 'receita',
    cues: ['salario', 'holerite', 'folha de pagamento', 'ordenado', 'decimo terceiro', 'adiantamento salarial', 'vale salarial']
  },
  {
    name: 'Investimentos', kind: 'receita',
    cues: ['dividendo', 'dividendos', 'rendimento', 'rendimentos', 'juros recebidos', 'rendimento da aplicacao', 'resgate de investimento', 'lucro de investimento']
  },
  {
    name: 'Renda extra', kind: 'receita',
    cues: ['freela', 'freelancer', 'bico', 'trabalho extra', 'servico prestado', 'prestacao de servico', 'comissao recebida', 'venda de produto', 'vendi', 'faturei', 'cliente pagou', 'honorario', 'cache']
  },
  {
    name: 'Reembolsos', kind: 'receita',
    cues: ['reembolso', 'estorno', 'cashback', 'restituicao', 'devolucao de compra', 'valor devolvido']
  },
  {
    name: 'Alimentação', kind: 'despesa',
    cues: ['almoco', 'jantar', 'cafe da manha', 'cafe', 'lanche', 'restaurante', 'lanchonete', 'padaria', 'mercado', 'supermercado', 'acougue', 'feira', 'hortifruti', 'marmita', 'delivery', 'ifood', 'rappi', 'pizza', 'pizzaria', 'hamburguer', 'pastel', 'sorvete', 'refeicao', 'comida', 'mercearia', 'pao', 'açougue']
  },
  {
    name: 'Transporte', kind: 'despesa',
    cues: ['uber', '99', 'taxi', 'onibus', 'metro', 'trem', 'combustivel', 'gasolina', 'etanol', 'diesel', 'abasteci', 'abastecimento', 'estacionamento', 'pedagio', 'passagem', 'transporte', 'corrida de aplicativo', 'bilhete unico', 'bilhete']
  },
  {
    name: 'Moradia', kind: 'despesa',
    cues: ['aluguel', 'condominio', 'conta de luz', 'conta de agua', 'conta de gas', 'energia eletrica', 'energia', 'luz', 'agua', 'gas de cozinha', 'iptu', 'reforma', 'manutencao da casa', 'internet residencial', 'encanador', 'eletricista']
  },
  {
    name: 'Saúde', kind: 'despesa',
    cues: ['farmacia', 'remedio', 'medicamento', 'consulta', 'medico', 'dentista', 'exame', 'hospital', 'plano de saude', 'terapia', 'psicologo', 'psicologa', 'vacina', 'laboratorio', 'clinica', 'oculos', 'fisioterapia']
  },
  {
    name: 'Educação', kind: 'despesa',
    cues: ['escola', 'faculdade', 'curso', 'aula', 'mensalidade escolar', 'mensalidade da faculdade', 'material escolar', 'apostila', 'livro', 'matricula', 'uniforme escolar', 'idioma', 'ingles', 'senai']
  },
  {
    name: 'Lazer', kind: 'despesa',
    cues: ['cinema', 'filme', 'show', 'teatro', 'ingresso', 'streaming', 'netflix', 'spotify', 'disney', 'youtube premium', 'passeio', 'viagem', 'hotel', 'hospedagem', 'bar', 'festa', 'parque', 'videogame', 'game', 'jogo', 'evento', 'ingresso']
  },
  {
    name: 'Compras', kind: 'despesa',
    cues: ['roupa', 'camiseta', 'calca', 'tenis', 'sapato', 'vestuario', 'acessorio', 'shopping', 'loja', 'eletronico', 'notebook', 'celular', 'computador', 'fone de ouvido', 'eletrodomestico']
  },
  {
    name: 'Cuidados pessoais', kind: 'despesa',
    cues: ['cabeleireiro', 'barbeiro', 'corte de cabelo', 'manicure', 'pedicure', 'salao', 'maquiagem', 'cosmetico', 'skincare', 'higiene pessoal', 'perfume']
  },
  {
    name: 'Pets', kind: 'despesa',
    cues: ['petshop', 'pet shop', 'racao', 'veterinario', 'banho e tosa', 'consulta veterinaria', 'areia de gato', 'brinquedo para cachorro']
  },
  {
    name: 'Impostos e taxas', kind: 'despesa',
    cues: ['ipva', 'iptu', 'imposto', 'taxa', 'tarifa', 'multa', 'anuidade', 'cartorio', 'juros do cartao']
  },
  {
    name: 'Assinaturas', kind: 'despesa',
    cues: ['assinatura', 'mensalidade do aplicativo', 'plano mensal', 'renovacao', 'netflix', 'spotify', 'disney plus', 'youtube premium']
  }
];

function inferVoiceTransactionKind(text: string, fallback: VoiceTransactionKind): VoiceTransactionKind {
  const incomeScore = countVoiceCues(text, INCOME_VOICE_CUES);
  const expenseScore = countVoiceCues(text, EXPENSE_VOICE_CUES);
  if (incomeScore > expenseScore) return 'receita';
  if (expenseScore > incomeScore) return 'despesa';

  // Quando a frase não contém um verbo inequívoco, categorias típicas ajudam
  // a sugerir o tipo, sem alterar o comportamento de frases ambíguas.
  const category = VOICE_CATEGORY_RULES.find(rule => rule.cues.some(cue => cueIsPresent(text, cue) && !cueIsNegated(text, cue)));
  return category?.kind ?? fallback;
}

function inferVoiceCategory(text: string, kind: VoiceTransactionKind): string | null {
  const normalized = normalizeVoiceText(text);
  const match = VOICE_CATEGORY_RULES.find(rule =>
    rule.kind === kind && rule.cues.some(cue => cueIsPresent(normalized, cue) && !cueIsNegated(normalized, cue))
  );
  return match?.name ?? null;
}

/**
 * Completa o rascunho com tipo e categoria sugeridos a partir de expressões em
 * português brasileiro. A sugestão nunca salva a movimentação por conta própria.
 */
export function parseVoiceTransactionCommand(rawTranscript: string): VoiceTransactionParseResult {
  const draft = parseVoiceTransactionCommandBase(rawTranscript);
  if (!draft) return draft;
  const normalized = normalizeVoiceText(rawTranscript);
  const suggestedKind = inferVoiceTransactionKind(normalized, draft.tipo as VoiceTransactionKind);
  const suggestedCategory = inferVoiceCategory(normalized, suggestedKind);
  return {
    ...draft,
    tipo: suggestedKind,
    categoriaSugerida: suggestedCategory,
  };
}
