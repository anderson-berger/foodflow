import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findPaths, missingPaths } from './doc-paths.js';

const root = fileURLToPath(new URL('../..', import.meta.url));
const paths = (markdown: string) => findPaths(markdown).map((found) => found.path);

describe('findPaths', () => {
  it('pega pastas da raiz e nomes de arquivo entre crases', () => {
    expect(paths('Veja `apps/api`, `packages/db/schema.sql` e `app.ts`.')).toEqual([
      'apps/api',
      'packages/db/schema.sql',
      'app.ts',
    ]);
  });

  it('ignora rotas, comandos, chamadas, globs, modelos e nomes de código', () => {
    const markdown = [
      '`/api/staff/*` `/staff/` `npm run lint` `route()` `c.json({})` `apps/*`',
      '`apps/<app>/src` `units.read` `outbox.append` `tenant_id` `unit.status_changed`',
    ].join('\n');

    expect(paths(markdown)).toEqual([]);
  });

  it('ignora blocos de código', () => {
    const markdown = ['```ts', "import '`apps/nada.ts`';", '```', '`apps/api`'].join('\n');

    expect(findPaths(markdown)).toEqual([{ line: 4, path: 'apps/api' }]);
  });
});

describe('missingPaths', () => {
  it('acusa o que não existe, com a linha', () => {
    expect(missingPaths('`apps/api`\n`apps/nao-existe.ts`', root)).toEqual([
      { line: 2, path: 'apps/nao-existe.ts' },
    ]);
  });

  it.each(['docs/guides/novo-modulo.md', 'docs/domains/platform.md'])(
    '%s só cita caminhos que existem',
    (file) => {
      const markdown = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

      expect(findPaths(markdown).length).toBeGreaterThan(10);
      expect(missingPaths(markdown, root)).toEqual([]);
    },
  );
});
