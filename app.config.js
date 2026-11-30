// Sobrepõe o app.json (o Expo/EAS passa o conteúdo dele em `config`): ícone, splash e favicon da marca.
const MID = '#0050FF'; // azul principal da identidade visual

module.exports = ({ config }) => ({
  ...config,
  icon: './assets/icon.png',
  splash: undefined, // remove o splash padrão antigo
  plugins: [
    ...(config.plugins || []).filter((p) => (Array.isArray(p) ? p[0] : p) !== 'expo-splash-screen'),
    'expo-secure-store',
    'expo-status-bar',
    'expo-web-browser',
    [
      'expo-image-picker',
      {
        photosPermission: 'Permita que a CifraWealth acesse as fotos que você escolher para usar como imagem de perfil.',
        cameraPermission: false,
      },
    ],
    ['expo-splash-screen', { backgroundColor: MID, image: './assets/splash-icon.png', imageWidth: 200 }],
  ],
  android: {
    ...config.android,
    adaptiveIcon: {
      foregroundImage: './assets/splash-icon.png',
      backgroundImage: './assets/adaptive-background.png',
      monochromeImage: './assets/splash-icon.png',
    },
  },
  web: { ...config.web, favicon: './assets/icon.png' },
});
