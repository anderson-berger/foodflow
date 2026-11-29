import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/node_modules/**',
    '**/dist/**',
    '**/coverage/**',
    // Fixtures com importações proibidas de propósito (ver tools/depcruise).
    'tools/depcruise/fixtures/**',
  ]),
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true },
    },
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
    files: ['**/*.ts'],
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
