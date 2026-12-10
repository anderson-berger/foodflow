// Sobe o ambiente local com um comando só: npm run dev
// 1. migrations do banco; 2. dev:seed (não faz nada se os dados já existirem);
// 3. API, loja, admin e plataforma no mesmo terminal, cada linha com o nome de quem a escreveu.
// Ctrl+C encerra todos; se um deles cair, os outros também são encerrados.
// Antes de tudo, confere se as portas estão livres: a API roda com tsx watch, que fica
// vivo mesmo quando ela cai por porta ocupada, e o terminal pareceria normal.
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';

const SERVERS = [
  { name: 'api', color: 36, workspace: '@foodflow/api', port: 3000 },
  { name: 'loja', color: 35, workspace: '@foodflow/loja', port: 9002 },
  { name: 'admin', color: 33, workspace: '@foodflow/admin', port: 9000 },
  { name: 'platform', color: 32, workspace: '@foodflow/platform', port: 9100 },
];

const WIDTH = Math.max(...SERVERS.map(({ name }) => name.length));

/** Tenta escutar na porta, como o servidor faria, e solta logo em seguida. */
function isFree(port: number): Promise<boolean> {
  return new Promise((resolvePromise) => {
    const probe = createServer();
    probe.once('error', () => resolvePromise(false));
    probe.listen(port, () => probe.close(() => resolvePromise(true)));
  });
}

async function assertPortsFree(): Promise<void> {
  const busy = [];
  for (const server of SERVERS) {
    if (!(await isFree(server.port))) busy.push(`${server.port} (${server.name})`);
  }
  if (busy.length > 0) {
    throw new Error(
      `Porta em uso: ${busy.join(', ')}. Já há um "npm run dev" aberto em outro terminal? Encerre-o com Ctrl+C e rode de novo.`,
    );
  }
}

function step(args: string[]): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn('npm', args, { stdio: 'inherit' });
    child.on('exit', (code) =>
      code === 0 ? resolvePromise() : reject(new Error(`"npm ${args.join(' ')}" falhou`)),
    );
  });
}

/** O npm inicia o quasar e o tsx como filhos; o sinal vai para o grupo inteiro. */
function killTree(child: ChildProcess, signal: NodeJS.Signals = 'SIGTERM'): void {
  // Mesmo com o npm já encerrado, os netos podem continuar vivos no grupo.
  if (child.pid === undefined) return;
  try {
    process.kill(-child.pid, signal);
  } catch {
    // O grupo já terminou.
  }
}

function prefixed(name: string, color: number, chunk: Buffer, carry: string): string {
  const lines = (carry + chunk.toString()).split('\n');
  const rest = lines.pop() ?? '';
  for (const line of lines) {
    process.stdout.write(`\x1b[${color}m${name.padEnd(WIDTH)} │\x1b[0m ${line}\n`);
  }
  return rest;
}

async function main(): Promise<void> {
  await assertPortsFree();
  process.stdout.write('▸ Migrations\n');
  await step(['run', 'db:up', '--silent', '-w', '@foodflow/db']);
  process.stdout.write('▸ Dados de desenvolvimento\n');
  await step(['run', 'dev:seed', '--silent']);

  const children: ChildProcess[] = [];
  let stopping = false;
  const stopAll = (code: number) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    for (const child of children) killTree(child);
    // Se algum servidor não sair a tempo, não deixa o terminal preso.
    setTimeout(() => {
      for (const child of children) killTree(child, 'SIGKILL');
      process.exit();
    }, 5000).unref();
  };

  for (const { name, color, workspace } of SERVERS) {
    const child = spawn('npm', ['run', 'dev', '--silent', '-w', workspace], {
      // Grupo de processos próprio, para o killTree alcançar os netos.
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: '1' },
    });
    let out = '';
    let err = '';
    child.stdout?.on('data', (chunk: Buffer) => (out = prefixed(name, color, chunk, out)));
    child.stderr?.on('data', (chunk: Buffer) => (err = prefixed(name, color, chunk, err)));
    child.on('exit', (code) => {
      if (!stopping) process.stdout.write(`\n${name} parou (código ${code ?? '?'}).\n`);
      stopAll(code ?? 1);
    });
    children.push(child);
  }

  process.on('SIGINT', () => stopAll(0));
  process.on('SIGTERM', () => stopAll(0));

  process.stdout.write(
    [
      '',
      '▸ Endereços (a API leva alguns segundos para subir)',
      '  API          http://localhost:3000/api/health',
      '  Admin        http://localhost:9000',
      '  Plataforma   http://127.0.0.1:9100 (operador@foodflow.test; localhost:9100 não entra)',
      '  Forno Alto   http://forno-alto.loja.localhost:9002',
      '  Nonna Verde  http://nonna-verde.loja.localhost:9002',
      '  Senha das contas de desenvolvimento: foodflow-dev-123',
      '',
    ].join('\n'),
  );
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
