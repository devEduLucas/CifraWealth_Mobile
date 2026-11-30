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
const { parseVoiceTransactionCommand } = await import(parserUrl);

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

test('identifica receita e sugere Salário por expressões de recebimento', () => {
  const draft = parseVoiceTransactionCommand('Recebi R$ 3.500,00 de salário');
  assert.ok(draft);
  assert.equal(draft.tipo, 'receita');
  assert.equal(draft.categoriaSugerida, 'Salário');
});

test('identifica despesa de transporte por aplicativo', () => {
  const draft = parseVoiceTransactionCommand('Paguei R$ 24,50 no Uber');
  assert.ok(draft);
  assert.equal(draft.tipo, 'despesa');
  assert.equal(draft.categoriaSugerida, 'Transporte');
});

test('reconhece contas residenciais como Moradia', () => {
  const draft = parseVoiceTransactionCommand('Paguei R$ 89,90 de conta de luz');
  assert.ok(draft);
  assert.equal(draft.tipo, 'despesa');
  assert.equal(draft.categoriaSugerida, 'Moradia');
});

test('identifica renda extra por trabalho freelancer', () => {
  const draft = parseVoiceTransactionCommand('Recebi R$ 250,00 por um freela');
  assert.ok(draft);
  assert.equal(draft.tipo, 'receita');
  assert.equal(draft.categoriaSugerida, 'Renda extra');
});

test('sugere Saúde para farmácia e medicamentos', () => {
  const draft = parseVoiceTransactionCommand('Gastei R$ 42,80 na farmácia com remédio');
  assert.ok(draft);
  assert.equal(draft.tipo, 'despesa');
  assert.equal(draft.categoriaSugerida, 'Saúde');
});

test('sugere Pets para ração e veterinário', () => {
  const draft = parseVoiceTransactionCommand('Comprei R$ 95,00 de ração para o cachorro');
  assert.ok(draft);
  assert.equal(draft.tipo, 'despesa');
  assert.equal(draft.categoriaSugerida, 'Pets');
});

test('reconhece estorno como entrada e sugere Reembolsos', () => {
  const draft = parseVoiceTransactionCommand('Recebi R$ 35,00 de estorno');
  assert.ok(draft);
  assert.equal(draft.tipo, 'receita');
  assert.equal(draft.categoriaSugerida, 'Reembolsos');
});
