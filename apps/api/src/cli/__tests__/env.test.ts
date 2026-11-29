import { describe, expect, it } from 'vitest';
import { loadCliEnv } from '../env.js';

const local = 'postgres://u:p@postgres:5432/foodflow';
const remote = 'postgres://u:segredo@ep-x.sa-east-1.aws.neon.tech/foodflow';

describe('loadCliEnv', () => {
  it('com banco local, assume o ambiente local', () => {
    expect(loadCliEnv({ DATABASE_URL: local })).toMatchObject({
      appEnv: 'local',
      storeBaseDomain: 'loja.localhost',
      db: { max: 1 },
    });
  });

  it('com banco remoto, exige APP_ENV e STORE_BASE_DOMAIN, sem expor a conexão', () => {
    expect(() => loadCliEnv({ DATABASE_URL: remote })).toThrow(
      /^Configuração inválida\. Defina: APP_ENV, STORE_BASE_DOMAIN$/,
    );
  });

  it('o ambiente informado não ganha valores locais', () => {
    expect(() => loadCliEnv({ APP_ENV: 'prod', DATABASE_URL: local })).toThrow('STORE_BASE_DOMAIN');
  });
});
