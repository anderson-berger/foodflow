// Regras de dependência da spec 000, seção 4.
// As regras de kysely.ts, with-account.ts e tenant-tx.ts entram na T04.
//
// Cada alvo é descrito de duas formas: pelo caminho resolvido (apps/..., packages/...)
// e pelo nome do pacote (@foodflow/...), que é o que sobra quando a importação não resolve.
// Toda regra tem um teste em tools/depcruise.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-cross-app',
      comment: 'Um app não importa outro app.',
      severity: 'error',
      from: { path: '^apps/([^/]+)/' },
      to: {
        path: '^apps/|^@foodflow/(api|admin|loja)(/|$)',
        pathNot: '^apps/$1/|^@foodflow/$1(/|$)',
      },
    },
    {
      name: 'contracts-only-zod',
      comment: 'packages/contracts só importa zod (os testes do pacote ficam de fora).',
      severity: 'error',
      from: { path: '^packages/contracts/', pathNot: '^packages/contracts/test/|\\.test\\.ts$' },
      to: { pathNot: '^packages/contracts/|(^|/)node_modules/zod/|^zod(/|$)' },
    },
    {
      name: 'module-internals-are-private',
      comment: 'Um módulo da API só importa outro pelo index.ts dele.',
      severity: 'error',
      from: { path: '^apps/api/src/modules/([^/]+)/' },
      to: {
        path: '^apps/api/src/modules/',
        pathNot: '^apps/api/src/modules/$1/|^apps/api/src/modules/[^/]+/index\\.ts$',
      },
    },
    {
      name: 'frontends-no-backend',
      comment: 'Os fronts não importam o banco nem a API.',
      severity: 'error',
      from: { path: '^apps/(admin|loja)/' },
      // O prefixo ../ aparece nas fixtures do teste, que resolvem para o pacote real.
      to: { path: '^(\\.\\./)*(packages/db|apps/api)/|^@foodflow/(db|api)(/|$)' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)dist/' },
    // Também enxerga `import type`, que desaparece na compilação.
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'types', 'node', 'default'],
      extensions: ['.ts', '.js', '.cjs', '.mjs', '.json'],
    },
  },
};
