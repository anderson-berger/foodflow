// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file
import { defineConfig } from '#q-app';

export default defineConfig(() => ({
  boot: ['api'],
  css: ['app.css'],
  extras: ['roboto-font', 'material-icons'],
  build: {
    typescript: { strict: true, vueShim: true },
    // Rotas sem '#': o servidor devolve o index.html nelas (CloudFront e e2e/serve.ts).
    vueRouterMode: 'history',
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
    config: {},
    lang: 'pt-BR',
    plugins: [],
  },
}));
