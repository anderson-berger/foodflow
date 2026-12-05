// Banco limpo para o E2E: bootstrap, migrations e dev:seed (spec 000, seção 14).
// O Playwright sobe os servidores antes deste arquivo; a API só conecta na primeira consulta.
import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { recreateDatabase } from '../packages/db/testing/databases.ts';
import { e2eDatabaseUrls } from './env.ts';
import { e2eImageDir } from './playwright.config.ts';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

export default async function globalSetup() {
  await recreateDatabase('foodflow_e2e');
  // Imagens de execuções anteriores não podem sobrar.
  rmSync(e2eImageDir, { recursive: true, force: true });

  execFileSync('npm', ['run', 'dev:seed'], {
    cwd: repoRoot,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: {
      ...process.env,
      APP_ENV: 'test',
      STORE_BASE_DOMAIN: 'loja.localhost',
      DATABASE_URL: e2eDatabaseUrls().app,
      IMAGE_DISK_DIR: e2eImageDir,
    },
  });
}
