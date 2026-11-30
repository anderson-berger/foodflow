// O E2E usa um banco só dele, recriado a cada execução: o de desenvolvimento e o que o
// npm test usou ficam como estão.
const LOCAL_DB_HOSTS = ['localhost', '127.0.0.1', 'postgres'];

export const E2E_DATABASE = 'foodflow_e2e';

function required(name: string): URL {
  const value = process.env[name];
  if (!value) throw new Error(`Defina ${name} (o devcontainer e o CI já definem)`);
  return new URL(value);
}

/** A mesma conexão, apontando para outro banco. */
function onDatabase(url: URL, database: string): string {
  const copy = new URL(url);
  copy.pathname = `/${database}`;
  return copy.toString();
}

export function e2eDatabaseUrls() {
  const app = required('DATABASE_URL');
  const owner = required('DATABASE_URL_DIRECT');

  // Administrador do banco local e do CI (a senha "postgres" só existe neles).
  const admin = new URL(
    process.env.E2E_ADMIN_DATABASE_URL ?? `postgres://postgres:postgres@${app.host}/postgres`,
  );
  if (!admin.searchParams.has('sslmode')) admin.searchParams.set('sslmode', 'disable');

  // O global-setup apaga um banco: nunca fora de um Postgres local.
  for (const url of [app, owner, admin]) {
    if (!LOCAL_DB_HOSTS.includes(url.hostname)) {
      throw new Error(`O E2E só roda com Postgres local (host recebido: ${url.hostname})`);
    }
  }

  return {
    app: onDatabase(app, E2E_DATABASE),
    owner: onDatabase(owner, E2E_DATABASE),
    admin: admin.toString(),
    adminOnE2e: onDatabase(admin, E2E_DATABASE),
  };
}
