// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file
import { defineConfig } from '#q-app';

export default defineConfig(() => ({
  boot: ['api'],
  css: ['fonts.css', 'app.css'],
  extras: ['material-icons', 'material-symbols-rounded'],
  build: {
    typescript: { strict: true, vueShim: true },
    // Rotas sem '#': o servidor devolve o index.html nelas (CloudFront e e2e/serve.ts).
    vueRouterMode: 'history',
    // O mapa do admin (decisão 197): o endereço dos tiles e a atribuição saem da configuração
    // e chegam ao código em import.meta.env.
    defineEnv: {
      MAP_TILE_URL: process.env.MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      MAP_ATTRIBUTION: process.env.MAP_ATTRIBUTION ?? '© OpenStreetMap',
    },
  },
  devServer: {
    port: 9000,
    // A origem faz parte do ALLOWED_ORIGINS da API: em outra porta, nada de escrita funciona.
    strictPort: true,
    open: false,
    // Mesma origem, como em stage e prod: o front sempre chama /api (spec 000, seção 12).
    proxy: {
      '/api': 'http://localhost:3000',
      // As imagens saem em /img/<chave>, como no CloudFront; em dev, quem serve é a API.
      '/img': { target: 'http://localhost:3000', rewrite: (path) => `/api/dev${path}` },
    },
  },
  framework: {
    config: {
      // A cor principal é a do DEFAULT_THEME; o store do tema troca em tempo de execução (spec 009b).
      brand: {
        primary: '#1E6B47',
        secondary: '#5E5E58',
        accent: '#1E6B47',
        dark: '#1A1A18',
        positive: '#1E7A46',
        negative: '#B42318',
        info: '#1E6B47',
        warning: '#C2410C',
      },
    },
    lang: 'pt-BR',
    plugins: [],
  },
}));
