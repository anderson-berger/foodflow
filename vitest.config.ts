import { quasar, transformAssetUrls } from '@quasar/vite-plugin';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

// O isolamento entre arquivos de teste fica no padrão (ligado). Não desligar:
// os arquivos *.concurrency.test.ts trocam o pool do banco (spec 000, seção 6.4).

// Os projetos com banco rodam no foodflow_test, nunca no de desenvolvimento. Os caminhos
// valem a partir da raiz de cada projeto.
const testDatabase = (toDb: string) => ({
  globalSetup: [`${toDb}/testing/global-setup.ts`],
  setupFiles: [`${toDb}/testing/use-test-database.ts`],
});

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
          name: 'product-pricing',
          root: 'packages/product-pricing',
          include: ['test/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'menu-pricing',
          root: 'packages/menu-pricing',
          include: ['test/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'opening-hours',
          root: 'packages/opening-hours',
          include: ['test/**/*.test.ts'],
        },
      },
      {
        test: {
          name: 'pix',
          root: 'packages/pix',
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
        // Os stores usam location e localStorage: precisam de um DOM, mas não montam tela.
        test: {
          name: 'store-core',
          root: 'packages/store-core',
          include: ['test/**/*.test.ts'],
          setupFiles: ['test/setup.ts'],
          environment: 'happy-dom',
          environmentOptions: { happyDOM: { url: 'http://forno-alto.loja.localhost:9002/' } },
        },
      },
      {
        // Os testes do kit montam componentes: compilam .vue e pedem o DOM por arquivo
        // (`// @vitest-environment happy-dom`). Os demais ficam em node.
        plugins: [vue({ template: { transformAssetUrls } }), quasar()],
        resolve: { alias: [{ find: /^quasar$/, replacement: 'quasar/dist/quasar.client.js' }] },
        test: {
          name: 'admin',
          root: 'apps/admin',
          include: ['src/__tests__/*.test.ts'],
        },
      },
      {
        plugins: [vue({ template: { transformAssetUrls } }), quasar()],
        resolve: { alias: [{ find: /^quasar$/, replacement: 'quasar/dist/quasar.client.js' }] },
        test: {
          name: 'platform',
          root: 'apps/platform',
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
          include: ['src/__tests__/**/*.test.ts'],
          setupFiles: ['src/__tests__/setup.ts'],
          environment: 'happy-dom',
          environmentOptions: { happyDOM: { url: 'http://forno-alto.loja.localhost:9002/' } },
        },
      },
      {
        test: {
          name: 'db',
          root: 'packages/db',
          include: ['__tests__/**/*.test.ts'],
          ...testDatabase('.'),
        },
      },
      {
        test: {
          name: 'api',
          root: 'apps/api',
          include: ['{src,test}/**/*.test.ts'],
          globalSetup: testDatabase('../../packages/db').globalSetup,
          // Em ordem: o primeiro troca o banco, e o segundo já conecta nele.
          setupFiles: [...testDatabase('../../packages/db').setupFiles, 'test/setup.ts'],
          sequence: { setupFiles: 'list' },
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
