import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const parserPath = new URL('../src/navigation/quickEntryLinks.ts', import.meta.url);
const source = await readFile(parserPath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ES2022,
  },
}).outputText;
const parserUrl = 'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64');
const { parseQuickEntryUrl } = await import(parserUrl);

test('Android AppFunction deep link opens the voice transaction flow', () => {
  assert.deepEqual(parseQuickEntryUrl('cifrawealth://assistente-voz'), {
    kind: 'voice-transaction',
  });
});

test('path-style voice deep link is also supported', () => {
  assert.deepEqual(parseQuickEntryUrl('cifrawealth:///assistente-voz'), {
    kind: 'voice-transaction',
  });
});

test('reverse package scheme used by native integrations is supported', () => {
  assert.deepEqual(parseQuickEntryUrl('com.cifrawealth.app://assistente-voz'), {
    kind: 'voice-transaction',
  });
});

test('quick-entry link opens a revenue draft when requested', () => {
  assert.deepEqual(parseQuickEntryUrl('cifrawealth://nova-transacao?tipo=receita'), {
    kind: 'transaction',
    tipo: 'receita',
  });
});

test('quick-entry link opens an expense draft when requested', () => {
  assert.deepEqual(parseQuickEntryUrl('cifrawealth://nova-transacao?tipo=despesa'), {
    kind: 'transaction',
    tipo: 'despesa',
  });
});

test('unknown transaction type safely falls back to expense', () => {
  assert.deepEqual(parseQuickEntryUrl('cifrawealth://nova-transacao?tipo=transferencia'), {
    kind: 'transaction',
    tipo: 'despesa',
  });
});

test('widget favorites deep link remains supported', () => {
  assert.deepEqual(parseQuickEntryUrl('cifrawealth://favoritos-widget'), {
    kind: 'widget-favorites',
  });
});

test('unrelated routes and HTTPS links are not treated as quick actions', () => {
  assert.equal(parseQuickEntryUrl('cifrawealth://perfil'), null);
  assert.equal(parseQuickEntryUrl('https://assistente-voz'), null);
  assert.equal(parseQuickEntryUrl('https://cifrawealth.vercel.app/verify-email'), null);
});

test('empty and malformed URLs are ignored', () => {
  assert.equal(parseQuickEntryUrl(null), null);
  assert.equal(parseQuickEntryUrl(''), null);
  assert.equal(parseQuickEntryUrl('not a valid URL'), null);
});
