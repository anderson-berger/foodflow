import { quasar, transformAssetUrls } from '@quasar/vite-plugin';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

// O isolamento entre arquivos de teste fica no padrão (ligado). Não desligar:
// os arquivos *.concurrency.test.ts trocam o pool do banco (spec 000, seção 6.4).
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'contracts',
          root: 'packages/contracts',
          include: ['{src,test}/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'pizza-pricing',
          root: 'packages/pizza-pricing',
          include: ['test/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'api-client',
          root: 'packages/api-client',
          include: ['__tests__/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'admin',
          root: 'apps/admin',
          include: ['src/__tests__/*.test.ts'],
        },
      },
      {
        // Os testes da loja montam componentes: precisam compilar .vue e de um DOM.
        // O plugin do Quasar importa os componentes usados no template, como no build.
        plugins: [vue({ template: { transformAssetUrls } }), quasar()],
        // Fora do navegador, o pacote resolve para a versão de SSR, que não monta aqui.
        resolve: { alias: [{ find: /^quasar$/, replacement: 'quasar/dist/quasar.client.js' }] },
        test: {
          name: 'loja',
          root: 'apps/loja',
          include: ['src/__tests__/*.test.ts'],
          environment: 'happy-dom',
          environmentOptions: { happyDOM: { url: 'http://forno-alto.loja.localhost:9002/' } },
        },
      },
      {
        test: {
          name: 'db',
          root: 'packages/db',
          include: ['__tests__/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'api',
          root: 'apps/api',
          include: ['{src,test}/**/*.test.ts'],
          setupFiles: ['test/setup.ts'],
        },
      },
      {
        test: {
          name: 'tools',
          root: 'tools',
          include: ['**/*.test.ts'],
          exclude: ['depcruise/fixtures/**'],
          testTimeout: 30_000,
        },
      },
    ],
  },
});
