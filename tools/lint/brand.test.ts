import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkBrand, findBrand } from './brand.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

describe('nome do produto escrito à mão', () => {
  it.each([
    '<h1 class="title">FoodFlow</h1>',
    'const title = `Bem-vindo ao FoodFlow`;',
    '<title>FoodFlow Admin</title>',
  ])('é encontrado em %s', (line) => {
    expect(findBrand(line, 'x.vue')).toHaveLength(1);
  });

  it.each([
    "import { x } from '@foodflow/contracts';",
    "const role = 'foodflow_app';",
    'FOODFLOW_APP_PASSWORD=segredo',
  ])('não aparece em %s', (line) => {
    expect(findBrand(line, 'x.ts')).toEqual([]);
  });
});

describe('numa pasta', () => {
  let dir: string;
  const write = (file: string, content: string) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), content);
  };
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'marca-'));
    write('src/Page.vue', '<template>\n  <h1>FoodFlow</h1>\n</template>');
    write('src/__tests__/x.test.ts', "const name = 'FoodFlow';");
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('ignora __tests__ e acha o de src com a linha certa', () => {
    expect(checkBrand(dir)).toEqual([{ file: 'src/Page.vue', line: 2 }]);
  });

  it('o comando falha com o nome escrito à mão e passa nos apps', () => {
    const run = (...dirs: string[]) =>
      execFileSync(process.execPath, [join(repoRoot, 'tools/lint/brand.ts'), ...dirs], {
        cwd: repoRoot,
        stdio: 'pipe',
      });

    expect(() => run(dir)).toThrow(/use BRAND\.name/);
    expect(() => run('apps/admin', 'apps/loja', 'apps/api/src')).not.toThrow();
  });
});
