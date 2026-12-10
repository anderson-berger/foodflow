// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file
import { defineConfig } from '#q-app';

export default defineConfig(() => ({
  boot: ['api'],
  css: ['app.css'],
  extras: ['material-icons'],
  build: {
    typescript: { strict: true, vueShim: true },
    // Rotas sem '#': o servidor devolve o index.html nelas (CloudFront e e2e/serve.ts).
    vueRouterMode: 'history',
  },
  devServer: {
    // 127.0.0.1, e não localhost: a origem faz parte do ALLOWED_ORIGINS da API (decisão 147).
    host: '127.0.0.1',
    port: 9100,
    strictPort: true,
    open: false,
    // Mesma origem, como em stage e prod: o front sempre chama /api. Sem /img: a plataforma não mostra imagens.
    proxy: { '/api': 'http://localhost:3000' },
  },
  // Cores do Quasar padrão: sem tema, sem fontes, sem o kit do admin (decisão 156).
  framework: { lang: 'pt-BR', plugins: [] },
}));
