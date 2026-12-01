import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const generatedAndroidRoot = new URL('../android/app/src/main/', import.meta.url);
const manifestPath = new URL('AndroidManifest.xml', generatedAndroidRoot);
const kotlinPath = new URL('java/com/cifrawealth/app/assistant/CifraWealthAppFunctionService.kt', generatedAndroidRoot);
const metadataPath = new URL('res/xml/app_metadata.xml', generatedAndroidRoot);
const gradlePath = new URL('../android/app/build.gradle', import.meta.url);

const [manifest, kotlin, metadata, appGradle] = await Promise.all([
  readFile(manifestPath, 'utf8'),
  readFile(kotlinPath, 'utf8'),
  readFile(metadataPath, 'utf8'),
  readFile(gradlePath, 'utf8'),
]);

test('Expo prebuild registers the exported AppFunction service with Android', () => {
  assert.match(manifest, /android:name="com\.cifrawealth\.app\.assistant\.CifraWealthAppFunctionService"/);
  assert.match(manifest, /android:permission="android\.permission\.BIND_APP_FUNCTION_SERVICE"/);
  assert.match(manifest, /android:exported="true"/);
  assert.match(manifest, /android\.app\.appfunctions\.v2/);
  assert.match(manifest, /cifra_wealth_app_functions\.xml/);
});

test('Expo prebuild copies the package-specific Kotlin service and app metadata', () => {
  assert.match(kotlin, /package com\.cifrawealth\.app\.assistant/);
  assert.match(kotlin, /suspend fun openVoiceTransactionEntry\(\): PendingIntent/);
  assert.match(kotlin, /cifrawealth:\/\/assistente-voz/);
  assert.match(metadata, /appfn:instructions=/);
});

test('generated Android Gradle config includes AppFunctions and its KSP compiler', () => {
  assert.match(appGradle, /androidx\.appfunctions:appfunctions:1\.0\.0/);
  assert.match(appGradle, /ksp\("androidx\.appfunctions:appfunctions-compiler:1\.0\.0"\)/);
});
