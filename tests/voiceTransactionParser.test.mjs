import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const parserPath = new URL('../src/utils/voiceTransactionParser.ts', import.meta.url);
const source = await readFile(parserPath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ES2022,
  },
}).outputText;
const parserUrl = 'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64');
const { parseVoiceTransactionCommand, suggestVoiceCategory } = await import(parserUrl);

const category = (id_categoria, nome, tipo = 'despesa') => ({
  id_categoria,
  nome,
  tipo,
  icone: null,
  cor: null,
});

test('preserva centavos em valores com vírgula brasileira', () => {
  const result = parseVoiceTransactionCommand('Gastei 32,50 reais no almoço');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.valor, 32.5);
});

test('prioriza o valor monetário e ignora a quantidade mencionada antes', () => {
  const result = parseVoiceTransactionCommand('Comprei 2 cafés por 15,90 reais');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.valor, 15.9);
});

test('interpreta valores com símbolo de real e separador de milhar', () => {
  const result = parseVoiceTransactionCommand('Paguei R$ 1.500,75 no mercado');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.valor, 1500.75);
});

test('mantém o suporte a valores por extenso', () => {
  const result = parseVoiceTransactionCommand('Recebi mil e quinhentos reais de salário');
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.value.valor, 1500);
    assert.equal(result.value.tipo, 'receita');
  }
});

test('aceita um único número quando a fala omite a palavra reais', () => {
  const result = parseVoiceTransactionCommand('Gastei 25 no almoço');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.valor, 25);
});

test('não adivinha o valor quando existem vários números sem marcador monetário', () => {
  const result = parseVoiceTransactionCommand('Gastei 2 cafés e 3 pães');
  assert.equal(result.success, false);
});

test('reconhece pagamento de conta como despesa e sugere moradia', () => {
  const result = parseVoiceTransactionCommand('Paguei a conta de luz de R$ 145,90');
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.value.tipo, 'despesa');
  assert.equal(result.value.valor, 145.9);
  const suggestion = suggestVoiceCategory(result.value.transcricao, [
    category(1, 'Moradia'),
    category(2, 'Alimentação'),
  ], result.value.tipo);
  assert.equal(suggestion?.nome, 'Moradia');
});

test('reconhece salário recebido como receita e preserva a descrição', () => {
  const result = parseVoiceTransactionCommand('Caiu na minha conta R$ 2.350,00 do salário');
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.value.tipo, 'receita');
  assert.equal(result.value.valor, 2350);
  assert.match(result.value.descricao.toLowerCase(), /sal[aá]rio/);
});

test('uma ação explícita de despesa prevalece sobre palavras de contexto de receita', () => {
  const result = parseVoiceTransactionCommand('Paguei 1.200 reais de salário ao funcionário');
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.value.tipo, 'despesa');
  assert.match(result.value.descricao.toLowerCase(), /sal[aá]rio/);
});

test('preserva centavos falados com símbolo de moeda', () => {
  const result = parseVoiceTransactionCommand('Paguei R$ 32 e cinquenta centavos no almoço');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.valor, 32.5);
});

test('preserva a descrição ao identificar uma despesa por cartão', () => {
  const result = parseVoiceTransactionCommand('Passei 89,90 no Uber');
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.value.tipo, 'despesa');
    assert.match(result.value.descricao.toLowerCase(), /uber/);
  }
});

test('reconhece corrida de aplicativo como despesa e sugere transporte', () => {
  const result = parseVoiceTransactionCommand('Passei 89,90 no Uber');
  assert.equal(result.success, true);
  if (!result.success) return;
  assert.equal(result.value.tipo, 'despesa');
  const suggestion = suggestVoiceCategory(result.value.transcricao, [
    category(1, 'Alimentação'),
    category(2, 'Transporte'),
  ], result.value.tipo);
  assert.equal(suggestion?.nome, 'Transporte');
});

test('reconhece reembolso recebido como receita', () => {
  const result = parseVoiceTransactionCommand('Recebi 350 reais de cashback');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.tipo, 'receita');
});

test('reconhece farmácia e remédios como saúde', () => {
  const result = parseVoiceTransactionCommand('Comprei 2 caixas de remédio por 45 reais na farmácia');
  assert.equal(result.success, true);
  if (!result.success) return;
  const suggestion = suggestVoiceCategory(result.value.transcricao, [
    category(1, 'Saúde'),
    category(2, 'Compras'),
  ], result.value.tipo);
  assert.equal(suggestion?.nome, 'Saúde');
});

test('combina reais e centavos ditados por extenso', () => {
  const result = parseVoiceTransactionCommand('Gastei 32 reais e cinquenta centavos no almoço');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.valor, 32.5);
});

test('identifica pix enviado como despesa', () => {
  const result = parseVoiceTransactionCommand('Fiz um pix de 75 reais para meu amigo');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.tipo, 'despesa');
});

test('identifica transferência recebida como receita', () => {
  const result = parseVoiceTransactionCommand('Recebi uma transferência de 600 reais');
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.value.tipo, 'receita');
    assert.match(result.value.descricao.toLowerCase(), /transfer[eê]ncia/);
  }
});

test('ignora um verbo negado quando outra ação válida identifica o tipo', () => {
  const result = parseVoiceTransactionCommand('Não paguei a conta, mas recebi 100 reais de salário');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.tipo, 'receita');
});

test('não classifica uma ação negada como movimentação', () => {
  const result = parseVoiceTransactionCommand('Não comprei nada ontem');
  assert.equal(result.success, false);
});

test('pede esclarecimento quando a frase contém receita e despesa', () => {
  const result = parseVoiceTransactionCommand('Paguei 20 reais e recebi 30 reais');
  assert.equal(result.success, false);
  if (!result.success) assert.match(result.message, /uma movimentação por vez/i);
});

test('não sugere categorias de um tipo diferente', () => {
  const result = parseVoiceTransactionCommand('Recebi 200 reais de comissão');
  assert.equal(result.success, true);
  if (!result.success) return;
  const suggestion = suggestVoiceCategory(result.value.transcricao, [
    category(1, 'Renda extra', 'receita'),
    category(2, 'Transporte', 'despesa'),
  ], result.value.tipo);
  assert.equal(suggestion?.nome, 'Renda extra');
});

test('não escolhe automaticamente quando duas categorias da conta são igualmente prováveis', () => {
  const result = parseVoiceTransactionCommand('Gastei 40 reais no restaurante');
  assert.equal(result.success, true);
  if (!result.success) return;
  const suggestion = suggestVoiceCategory(result.value.transcricao, [
    category(1, 'Alimentação'),
    category(2, 'Mercado'),
  ], result.value.tipo);
  assert.equal(suggestion, null);
});

test('permite reconhecer uma categoria personalizada mencionada explicitamente', () => {
  const result = parseVoiceTransactionCommand('Paguei 75 reais na categoria Cursos');
  assert.equal(result.success, true);
  if (!result.success) return;
  const suggestion = suggestVoiceCategory(result.value.transcricao, [
    category(1, 'Cursos'),
    category(2, 'Alimentação'),
  ], result.value.tipo);
  assert.equal(suggestion?.nome, 'Cursos');
});

test('não interpreta salário como receita quando a pessoa diz que não recebeu', () => {
  const result = parseVoiceTransactionCommand('Não recebi 100 reais de salário');
  assert.equal(result.success, false);
});

test('reconhece uma receita válida depois de uma despesa negada', () => {
  const result = parseVoiceTransactionCommand('Não paguei a conta e recebi 100 reais de salário');
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.value.tipo, 'receita');
});
