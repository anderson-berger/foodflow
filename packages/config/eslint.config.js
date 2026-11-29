import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import pluginVue from 'eslint-plugin-vue';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import vueParser from 'vue-eslint-parser';

export default defineConfig(
  globalIgnores([
    '**/node_modules/**',
    '**/dist/**',
    // Gerado pelo Quasar CLI.
    '**/.quasar/**',
    '**/coverage/**',
    // Fixtures com importações proibidas de propósito (ver tools/depcruise).
    'tools/depcruise/fixtures/**',
  ]),
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      // O mesmo extraFileExtensions nos dois blocos: se diferir, o projeto é recarregado.
      parserOptions: { projectService: true, extraFileExtensions: ['.vue'] },
    },
  },
  {
    files: ['**/*.vue'],
    extends: [tseslint.configs.recommendedTypeChecked, pluginVue.configs['flat/essential']],
    languageOptions: {
      parser: vueParser,
      parserOptions: {
        parser: tseslint.parser,
        projectService: true,
        extraFileExtensions: ['.vue'],
      },
    },
    // O TypeScript já acusa nomes não definidos, e conhece os tipos do navegador.
    rules: { 'no-undef': 'off' },
  },
  {
    files: ['**/*.{js,cjs,mjs}'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
  },
  {
    // TenantTx e AccountTx só nascem nas três fábricas (spec 000, 6.1 e 6.2).
    files: ['**/*.ts', '**/*.vue'],
    ignores: [
      'apps/api/src/platform/db/with-tenant.ts',
      'apps/api/src/platform/db/with-account.ts',
      'apps/api/src/platform/outbox/tenant-tx.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            ':matches(TSAsExpression, TSTypeAssertion) > TSTypeReference[typeName.name=/^(TenantTx|AccountTx)$/]',
          message:
            'TenantTx e AccountTx só nascem em withTenant, withAccount e bindTenant. Não converta o tipo.',
        },
      ],
    },
  },
  prettier,
);
