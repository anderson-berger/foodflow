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
