// Faz localmente o papel do CloudFront (spec 000, seções 13 e 14): serve o build de cada
// front na porta dele e encaminha /api/* para a API e /img/* para as
// imagens dela.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';

const API = { host: 'localhost', port: 3000 };

const SITES = [
  { port: 9000, app: 'admin' },
  // Qualquer host *.loja.localhost: quem decide a loja é a página, pelo endereço.
  { port: 9002, app: 'loja' },
  // A plataforma é aberta por 127.0.0.1, host diferente do admin: o cookie não se mistura.
  { port: 9100, app: 'platform' },
];

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

function reply(response: ServerResponse, status: number, message: string) {
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
  response.end(message);
}

/** Método, corpo e headers vão como chegaram; a resposta volta igual, com os Set-Cookie. */
function proxy(incoming: IncomingMessage, response: ServerResponse, path = incoming.url) {
  const headers = { ...incoming.headers };
  // Como no CloudFront, o Host que chega à API é o dela.
  delete headers.host;
  delete headers.connection;

  const upstream = request({ ...API, method: incoming.method, path, headers }, (answer) => {
    // O navegador desistiu antes da resposta (ex.: recarregou a página). Um pipeline para
    // uma resposta já fechada lança erro e derrubaria o servidor inteiro.
    if (response.destroyed) {
      answer.resume();
      return;
    }
    response.writeHead(answer.statusCode ?? 502, answer.headers);
    pipeline(answer, response, () => undefined);
  });
  // Sem quem espere a resposta, não há por que esperar a API.
  response.on('close', () => {
    if (!response.writableFinished) upstream.destroy();
  });
  pipeline(incoming, upstream, (error) => {
    if (error && !response.headersSent && !response.destroyed) {
      reply(response, 502, 'API indisponível');
    }
  });
}

/** Arquivo pedido, ou o index.html nas rotas sem extensão. */
function serveFile(root: string, pathname: string, response: ServerResponse) {
  const file = extname(pathname) === '' ? join(root, 'index.html') : resolve(root, `.${pathname}`);
  // Um caminho com ".." não pode sair da pasta do build.
  if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
    reply(response, 404, 'Não encontrado');
    return;
  }
  response.writeHead(200, {
    'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
  });
  pipeline(createReadStream(file), response, () => undefined);
}

function decodedPath(url: string): string | undefined {
  try {
    return decodeURIComponent(new URL(url, 'http://localhost').pathname);
  } catch {
    return undefined;
  }
}

for (const { port, app } of SITES) {
  const root = fileURLToPath(new URL(`../apps/${app}/dist/spa`, import.meta.url));
  if (!existsSync(join(root, 'index.html'))) {
    throw new Error(`Sem o build de ${app}: rode "npm run build" antes`);
  }
  createServer((incoming, response) => {
    const pathname = decodedPath(incoming.url ?? '/');
    if (pathname === undefined) reply(response, 400, 'Endereço inválido');
    else if (pathname.startsWith('/api/')) proxy(incoming, response);
    // Como no CloudFront, as imagens saem em /img/<chave>; aqui, quem serve é a API.
    else if (pathname.startsWith('/img/')) proxy(incoming, response, `/api/dev${incoming.url}`);
    else serveFile(root, pathname, response);
  }).listen(port, () => {
    process.stdout.write(`${app} em http://localhost:${port}\n`);
  });
}
