import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '../..');
const fixtures = join(here, 'fixtures');
const config = join(repoRoot, '.dependency-cruiser.cjs');
const depcruiseBin = join(repoRoot, 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');

interface CruiseResult {
  summary: { violations: { from: string; to: string; rule: { name: string } }[] };
  modules: { source: string; dependencies: { module: string; resolved: string }[] }[];
}

function cruise(cwd: string, targets: string[]): CruiseResult {
  // Com --output-type json o processo sai com código 0 mesmo havendo violações.
  const stdout = execFileSync(
    process.execPath,
    [depcruiseBin, ...targets, '--config', config, '--output-type', 'json'],
    { cwd, encoding: 'utf8' },
  );
  return JSON.parse(stdout) as CruiseResult;
}

describe('regras do dependency-cruiser', () => {
  let result: CruiseResult;
  beforeAll(() => {
    result = cruise(fixtures, ['apps', 'packages']);
  });

  const rulesViolatedBy = (file: string) =>
    result.summary.violations.filter((v) => v.from === file).map((v) => v.rule.name);

  it.each([
    ['no-cross-app', 'apps/loja/src/cross-app-relative.ts'],
    ['no-cross-app', 'apps/api/src/cross-app-package.ts'],
    ['contracts-only-zod', 'packages/contracts/src/imports-package.ts'],
    ['contracts-only-zod', 'packages/contracts/src/imports-library.ts'],
    ['contracts-only-zod', 'packages/contracts/src/imports-pizza-pricing.ts'],
    ['pizza-pricing-only-contracts', 'packages/pizza-pricing/src/imports-db.ts'],
    ['product-pricing-only-contracts', 'packages/product-pricing/src/imports-db.ts'],
    ['pizza-pricing-only-contracts', 'packages/pizza-pricing/src/imports-db-package.ts'],
    ['product-pricing-only-contracts', 'packages/product-pricing/src/imports-db-package.ts'],
    ['pizza-pricing-only-contracts', 'packages/pizza-pricing/src/imports-library.ts'],
    ['product-pricing-only-contracts', 'packages/product-pricing/src/imports-library.ts'],
    ['opening-hours-no-deps', 'packages/opening-hours/src/imports-db.ts'],
    ['opening-hours-no-deps', 'packages/opening-hours/src/imports-db-package.ts'],
    ['opening-hours-no-deps', 'packages/opening-hours/src/imports-contracts.ts'],
    ['opening-hours-no-deps', 'packages/opening-hours/src/imports-library.ts'],
    ['pix-no-deps', 'packages/pix/src/imports-db.ts'],
    ['pix-no-deps', 'packages/pix/src/imports-contracts.ts'],
    ['pix-no-deps', 'packages/pix/src/imports-library.ts'],
    ['api-client-only-contracts-zod', 'packages/api-client/src/imports-db.ts'],
    ['api-client-only-contracts-zod', 'packages/api-client/src/imports-api.ts'],
    ['api-client-only-contracts-zod', 'packages/api-client/src/imports-library.ts'],
    ['store-core-only-allowed', 'packages/store-core/src/imports-quasar.ts'],
    ['store-core-only-allowed', 'packages/store-core/src/imports-library.ts'],
    ['store-core-only-allowed', 'packages/store-core/src/imports-db-package.ts'],
    ['store-core-only-allowed', 'packages/store-core/src/imports-pizza-pricing.ts'],
    ['store-core-no-visual-files', 'packages/store-core/src/imports-vue-file.ts'],
    ['store-core-no-visual-files', 'packages/store-core/src/imports-css.ts'],
    ['store-core-public-entry', 'apps/loja/src/imports-store-core-deep.ts'],
    ['store-core-public-entry', 'apps/loja/src/imports-store-core-testing.ts'],
    ['frontends-no-backend', 'apps/loja-exemplo/src/imports-db-package.ts'],
    ['module-internals-are-private', 'apps/api/src/modules/units/imports-internal.ts'],
    ['frontends-no-backend', 'apps/admin/src/imports-db-relative.ts'],
    ['frontends-no-backend', 'apps/platform/src/imports-db-relative.ts'],
    ['frontends-no-backend', 'apps/loja/src/imports-db-package.ts'],
    ['frontends-no-backend', 'apps/admin/src/imports-api-package.ts'],
    ['api-db-instance-is-private', 'apps/api/src/modules/units/imports-kysely.ts'],
    ['with-account-only-auth', 'apps/api/src/platform/outbox/imports-with-account.ts'],
    ['tenant-tx-only-outbox', 'apps/api/src/platform/auth/imports-tenant-tx.ts'],
  ])('%s barra %s', (rule, file) => {
    expect(rulesViolatedBy(file)).toContain(rule);
  });

  it.each([
    'apps/api/src/modules/units/imports-allowed.ts',
    'apps/admin/src/imports-allowed.ts',
    'packages/contracts/src/imports-allowed.ts',
    'packages/api-client/src/imports-allowed.ts',
    'packages/pizza-pricing/src/imports-allowed.ts',
    'packages/product-pricing/src/imports-allowed.ts',
    'packages/opening-hours/src/imports-allowed.ts',
    'packages/pix/src/imports-allowed.ts',
    'packages/store-core/src/imports-allowed.ts',
    'apps/loja/src/imports-store-core.ts',
    'apps/api/src/modules/units/imports-with-tenant.ts',
    'apps/api/src/platform/auth/imports-allowed.ts',
    'apps/api/src/platform/outbox/imports-allowed.ts',
    'apps/api/src/cli/imports-allowed.ts',
    'apps/api/src/local.ts',
    'apps/api/src/platform/imports-db-type.ts',
    'apps/api/src/modules/units/__tests__/imports-allowed.test.ts',
  ])('permite as importações de %s', (file) => {
    expect(result.modules.map((m) => m.source)).toContain(file);
    expect(rulesViolatedBy(file)).toEqual([]);
  });

  it('resolve um pacote do workspace pelo nome até o caminho real', () => {
    // As regras comparam caminhos; se o nome do pacote não resolvesse, elas dependeriam só do fallback.
    const real = cruise(repoRoot, ['tools/depcruise/resolve-probe.ts']);
    const probe = real.modules.find((m) => m.source === 'tools/depcruise/resolve-probe.ts');
    expect(probe?.dependencies.map((d) => d.resolved)).toEqual(['packages/contracts/src/index.ts']);
  });
});
