// Smoke E2E contra a stack local, com os builds dos fronts (spec 000, seção 14, passo 9).
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { e2eDatabaseUrls } from './env.ts';

const repoRoot = '..';
// Pasta própria das imagens do e2e: não mistura com a do npm run dev.
export const e2eImageDir = fileURLToPath(new URL('./.uploads', import.meta.url));

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  // Um banco e um roteiro só: sem paralelismo, e sem repetir para esconder falha.
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: 'http://localhost:9000', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      name: 'api',
      command: 'node --import tsx apps/api/src/local.ts',
      cwd: repoRoot,
      url: 'http://localhost:3000/api/health',
      // Um servidor já aberto poderia estar usando o banco de desenvolvimento.
      reuseExistingServer: false,
      env: {
        APP_ENV: 'local',
        ALLOWED_ORIGINS: JSON.stringify({
          'http://localhost:9000': 'admin',
          'http://127.0.0.1:9100': 'platform',
        }),
        SESSION_COOKIE_NAME: 'ff_session',
        SESSION_COOKIE_SECURE: 'false',
        STORE_BASE_DOMAIN: 'loja.localhost',
        ADMIN_URL: 'http://localhost:9000',
        DATABASE_URL: e2eDatabaseUrls().app,
        IMAGE_DISK_DIR: e2eImageDir,
      },
    },
    {
      name: 'fronts',
      command: 'node e2e/serve.ts',
      cwd: repoRoot,
      url: 'http://localhost:9002',
      reuseExistingServer: false,
    },
  ],
});
