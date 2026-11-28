import { Platform } from 'react-native';

declare const process: any;

const DEFAULT_BACKEND_PORT = 3000;

// O backend local usa a porta 3000 e o prefixo /api.
function getLocalHostUrl(): string {
  if (Platform.OS === 'android') {
    // 10.0.2.2 encaminha o emulador Android para o localhost do computador.
    return `http://10.0.2.2:${DEFAULT_BACKEND_PORT}/api`;
  }

  // iOS Simulator e Web executados no mesmo computador.
  return `http://localhost:${DEFAULT_BACKEND_PORT}/api`;
}

// Expo injeta EXPO_PUBLIC_API_URL no bundle. Em aparelho físico, configure
// essa variável com o IP local do computador (ex.: http://192.168.1.10:3000/api).
const configuredApiUrl =
  typeof process !== 'undefined' ? process.env.EXPO_PUBLIC_API_URL : undefined;

const rawUrl = configuredApiUrl?.trim() || getLocalHostUrl();

export const API_BASE_URL = (() => {
  let url = String(rawUrl).trim().replace(/\\/+$/, '');

  // Corrige URLs digitadas sem a barra antes de "api" (ex.: :3000api).
  url = url.replace(/(:[0-9]+)(api)/i, '$1/$2');

  if (!url.endsWith('/api')) {
    url = `${url}/api`;
  }

  return url;
})();
