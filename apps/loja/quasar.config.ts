// https://v2.quasar.dev/quasar-cli-vite/quasar-config-file
import { defineConfig } from '#q-app';

// Cada loja é um subdomínio (spec 000, seção 13). Sem isto, o Vite responde "Blocked request".
const STORE_HOSTS = ['.loja.localhost'];

export default defineConfig(() => ({
  // tokens.css primeiro: é onde as cores são definidas.
  css: ['tokens.css', 'fonts.css', 'app.css'],
  build: {
    typescript: { strict: true, vueShim: true },
    // Rotas sem '#': o servidor devolve o index.html nelas (CloudFront e e2e/serve.ts).
    vueRouterMode: 'history',
    extendViteConf(config) {
      config.preview = { ...config.preview, allowedHosts: STORE_HOSTS };
      // O manifesto diz quais arquivos a primeira carga de / baixa (tools/perf/size.ts).
      config.build = { ...config.build, manifest: true };
    },
  },
  devServer: {
    port: 9002,
    strictPort: true,
    open: false,
    allowedHosts: STORE_HOSTS,
    // Mesma origem, como em stage e prod: o front sempre chama /api (spec 000, seção 12).
    proxy: {
      '/api': 'http://localhost:3000',
      // As imagens saem em /img/<chave>, como no CloudFront; em dev, quem serve é a API.
      '/img': { target: 'http://localhost:3000', rewrite: (path) => `/api/dev${path}` },
    },
  },
  framework: {
    config: {},
    iconSet: 'svg-material-symbols-rounded',
    lang: 'pt-BR',
    plugins: [],
  },
}));
