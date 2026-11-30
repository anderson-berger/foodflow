// Todo caminho entre crases nestes documentos existe no repositório (spec 000, T17).
// Uso: node tools/lint/doc-paths.ts <arquivo.md>...
// Blocos de código ficam de fora: é neles que o guia mostra os arquivos que ainda não existem.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Começa numa pasta da raiz, ou é um nome de arquivo (que então precisa estar na raiz).
const FOLDERS = /^(apps|packages|tools|e2e|docs|\.github|\.devcontainer)(\/|$)/;
const FILE = /\.(ts|vue|js|cjs|mjs|json|md|sql|css|yml|yaml|sh|txt)$/;
// Rota de URL, comando, chamada, glob ou modelo de nome: não é um caminho do repositório.
const NOT_A_PATH = /^\/|[\s*<>(){}[\]…:=|]/;

export interface MissingPath {
  line: number;
  path: string;
}

const looksLikePath = (text: string) =>
  !NOT_A_PATH.test(text) && (FOLDERS.test(text) || FILE.test(text));

export function findPaths(markdown: string): MissingPath[] {
  let fenced = false;
  return markdown.split('\n').flatMap((text, index) => {
    if (text.trimStart().startsWith('```')) {
      fenced = !fenced;
      return [];
    }
    if (fenced) return [];
    return [...text.matchAll(/`([^`]+)`/g)]
      .map((match) => match[1]!)
      .filter(looksLikePath)
      .map((path) => ({ line: index + 1, path }));
  });
}

export const missingPaths = (markdown: string, root: string): MissingPath[] =>
  findPaths(markdown).filter(({ path }) => !existsSync(join(root, path)));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2);
  if (files.length === 0) throw new Error('Informe os arquivos');
  for (const file of files) {
    for (const { line, path } of missingPaths(readFileSync(file, 'utf8'), process.cwd())) {
      process.stderr.write(`${file}:${line}  o caminho "${path}" não existe no repositório\n`);
      process.exitCode = 1;
    }
  }
}
