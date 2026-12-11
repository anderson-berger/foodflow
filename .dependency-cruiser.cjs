// Regras de dependência da spec 000, seção 4.
//
// Cada alvo é descrito de duas formas: pelo caminho resolvido (apps/..., packages/...)
// e pelo nome do pacote (@foodflow/...), que é o que sobra quando a importação não resolve.
// Toda regra tem um teste em tools/depcruise.

// Os testes montam o banco e exercitam os três escopos: ficam fora das regras de acesso ao banco.
const apiTests = '/__tests__/|\\.test\\.ts$';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-cross-app',
      comment: 'Um app não importa outro app.',
      severity: 'error',
      from: { path: '^apps/([^/]+)/' },
      to: {
        path: '^apps/|^@foodflow/(api|admin|loja|platform)(/|$)',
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
      name: 'pizza-pricing-only-contracts',
      comment:
        'O pizza-pricing roda no navegador: só contracts e zod (os testes do pacote ficam de fora).',
      severity: 'error',
      from: {
        path: '^packages/pizza-pricing/',
        pathNot: '^packages/pizza-pricing/test/|\\.test\\.ts$',
      },
      // O prefixo ../ aparece nas fixtures do teste, que resolvem para o pacote real.
      to: {
        pathNot:
          '^packages/pizza-pricing/|^(\\.\\./)*packages/contracts/|(^|/)node_modules/zod/|^(zod|@foodflow/contracts)(/|$)',
      },
    },
    {
      name: 'product-pricing-only-contracts',
      comment:
        'O product-pricing roda no navegador: só contracts e zod (os testes do pacote ficam de fora).',
      severity: 'error',
      from: {
        path: '^packages/product-pricing/',
        pathNot: '^packages/product-pricing/test/|\\.test\\.ts$',
      },
      // O prefixo ../ aparece nas fixtures do teste, que resolvem para o pacote real.
      to: {
        pathNot:
          '^packages/product-pricing/|^(\\.\\./)*packages/contracts/|(^|/)node_modules/zod/|^(zod|@foodflow/contracts)(/|$)',
      },
    },
    {
      name: 'menu-pricing-only-contracts',
      comment:
        'O menu-pricing roda no navegador: só contracts e zod (os testes do pacote ficam de fora).',
      severity: 'error',
      from: {
        path: '^packages/menu-pricing/',
        pathNot: '^packages/menu-pricing/test/|\\.test\\.ts$',
      },
      // O prefixo ../ aparece nas fixtures do teste, que resolvem para o pacote real.
      to: {
        pathNot:
          '^packages/menu-pricing/|^(\\.\\./)*packages/contracts/|(^|/)node_modules/zod/|^(zod|@foodflow/contracts)(/|$)',
      },
    },
    {
      name: 'opening-hours-no-deps',
      comment:
        'O opening-hours é função pura: nada de fora do próprio pacote (os testes do pacote ficam de fora).',
      severity: 'error',
      from: {
        path: '^packages/opening-hours/',
        pathNot: '^packages/opening-hours/test/|\\.test\\.ts$',
      },
      to: { pathNot: '^packages/opening-hours/' },
    },
    {
      name: 'pix-no-deps',
      comment: 'O pix é função pura e roda no navegador: não importa nada de fora do pacote.',
      severity: 'error',
      from: { path: '^packages/pix/', pathNot: '^packages/pix/test/|\\.test\\.ts$' },
      to: { pathNot: '^packages/pix/' },
    },
    {
      name: 'api-client-only-contracts-zod',
      comment:
        'O api-client roda no navegador: só contracts e zod (os testes do pacote ficam de fora).',
      severity: 'error',
      from: { path: '^packages/api-client/', pathNot: '/__tests__/|\\.test\\.ts$' },
      // O prefixo ../ aparece nas fixtures do teste, que resolvem para o pacote real.
      to: {
        pathNot:
          '^packages/api-client/|^(\\.\\./)*packages/contracts/|(^|/)node_modules/zod/|^(zod|@foodflow/contracts)(/|$)',
      },
    },
    {
      name: 'store-core-only-allowed',
      comment:
        'O store-core roda no navegador e não tem visual: só contracts, api-client, menu-pricing, pizza-pricing, product-pricing, vue, pinia e zod (os testes e o apoio de testes ficam de fora).',
      severity: 'error',
      from: {
        path: '^packages/store-core/',
        pathNot: '^packages/store-core/(test|testing)/|\\.test\\.ts$',
      },
      // O prefixo ../ aparece nas fixtures do teste, que resolvem para o pacote real.
      to: {
        pathNot:
          '^packages/store-core/|^(\\.\\./)*packages/(contracts|api-client|menu-pricing|pizza-pricing|product-pricing)/|(^|/)node_modules/(zod|vue|pinia|@vue)/|^(zod|vue|pinia|@foodflow/(contracts|api-client|menu-pricing|pizza-pricing|product-pricing))(/|$)',
      },
    },
    {
      name: 'store-core-no-visual-files',
      comment: 'Nenhum .vue nem folha de estilo no store-core, nem dentro do próprio pacote.',
      severity: 'error',
      from: { path: '^packages/store-core/' },
      to: { path: '\\.(vue|css|scss|sass)$' },
    },
    {
      name: 'store-core-public-entry',
      comment:
        'Um app importa o store-core só pela entrada pública. O /testing é só para os testes.',
      severity: 'error',
      from: { path: '^apps/', pathNot: '/__tests__/|\\.test\\.ts$' },
      to: {
        path: '^(\\.\\./)*packages/store-core/|^@foodflow/store-core/',
        pathNot: '^(\\.\\./)*packages/store-core/src/index\\.ts$',
      },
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
      comment: 'Os fronts (admin, platform e todo apps/loja*) não importam o banco nem a API.',
      severity: 'error',
      from: { path: '^apps/(admin|platform|loja[^/]*)/' },
      // O prefixo ../ aparece nas fixtures do teste, que resolvem para o pacote real.
      to: { path: '^(\\.\\./)*(packages/db|apps/api)/|^@foodflow/(db|api)(/|$)' },
    },
    {
      name: 'api-db-instance-is-private',
      comment:
        'O db cru (kysely.ts) só é usado pela infraestrutura. lambda, local e worker entram porque chamam initDb (6.4).',
      severity: 'error',
      from: {
        path: '^apps/api/src/',
        pathNot: [
          '^apps/api/src/platform/(db|outbox|auth)/',
          '^apps/api/src/cli/',
          '^apps/api/src/(lambda|local|worker)\\.ts$',
          apiTests,
        ],
      },
      // Importar só o tipo (ex.: DbConfig no config.ts) não dá acesso ao banco.
      to: { path: '^apps/api/src/platform/db/kysely\\.ts$', dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'with-account-only-auth',
      comment: 'O escopo só de conta é exclusivo do auth.',
      severity: 'error',
      from: { path: '^apps/api/src/', pathNot: ['^apps/api/src/platform/auth/', apiTests] },
      to: { path: '^apps/api/src/platform/db/with-account\\.ts$' },
    },
    {
      name: 'tenant-tx-only-outbox',
      comment: 'O bindTenant é exclusivo do worker do outbox.',
      severity: 'error',
      from: { path: '^apps/api/src/', pathNot: ['^apps/api/src/platform/outbox/', apiTests] },
      to: { path: '^apps/api/src/platform/outbox/tenant-tx\\.ts$' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // O dist de dentro do node_modules (vue/dist, quasar/dist) não pode sumir do grafo: as regras
    // do store-core precisam enxergar essas importações para barrar o que não é permitido.
    exclude: { path: '^((?!node_modules/).)*(^|/)(dist|\\.quasar)/' },
    // Também enxerga `import type`, que desaparece na compilação.
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'types', 'node', 'default'],
      extensions: ['.ts', '.js', '.cjs', '.mjs', '.json'],
    },
  },
};
