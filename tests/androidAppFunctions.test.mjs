import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const servicePath = new URL('../integrations/android/appfunctions/CifraWealthAppFunctionService.kt', import.meta.url);
const metadataPath = new URL('../integrations/android/appfunctions/app_metadata.xml', import.meta.url);
const [service, metadata] = await Promise.all([
  readFile(servicePath, 'utf8'),
  readFile(metadataPath, 'utf8'),
]);

test('Android service exposes the expected AppFunction entry point', () => {
  assert.match(service, /@AppFunctionServiceEntryPoint\s*\(/);
  assert.match(service, /@AppFunctionDeclaration\(isDescribedByKDoc = true\)/);
  assert.match(service, /suspend fun openVoiceTransactionEntry\(\): PendingIntent/);
});

test('AppFunction receives no financial data or user-controlled parameters', () => {
  const signature = service.match(/suspend fun openVoiceTransactionEntry\(([^)]*)\):\s*PendingIntent/);
  assert.ok(signature, 'openVoiceTransactionEntry must be declared');
  assert.equal(signature[1].trim(), '', 'the AppFunction must not accept financial arguments');
});

test('AppFunction returns an immutable PendingIntent to the voice deep link', () => {
  assert.match(service, /Uri\.parse\("cifrawealth:\/\/assistente-voz"\)/);
  assert.match(service, /PendingIntent\.FLAG_UPDATE_CURRENT\s+or\s+PendingIntent\.FLAG_IMMUTABLE/);
  assert.match(service, /Intent\.FLAG_ACTIVITY_CLEAR_TOP\s+or\s+Intent\.FLAG_ACTIVITY_SINGLE_TOP\s+or\s+Intent\.FLAG_ACTIVITY_NEW_TASK/);
});

test('AppFunction metadata explains that financial data stays inside the app', () => {
  assert.match(metadata, /appfn:instructions=/);
  assert.match(metadata, /Nenhum valor, descrição, categoria, saldo ou histórico financeiro é recebido ou retornado/);
});
