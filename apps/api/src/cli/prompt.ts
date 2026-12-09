// Pergunta sem eco no terminal, para senha. Nunca vem de argumento de linha.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

/** Sem terminal interativo, falha citando a variável de ambiente que substitui o prompt. */
export function promptHidden(question: string, envName: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error(`Sem terminal interativo: defina ${envName}.`);
  }
  process.stdout.write(question);
  // O que o readline ecoaria vai para uma saída que descarta tudo.
  const muted = new Writable({ write: (_chunk, _encoding, done) => done() });
  const readline = createInterface({ input: process.stdin, output: muted, terminal: true });
  return new Promise((resolve, reject) => {
    let answered = false;
    readline.question('', (answer) => {
      answered = true;
      readline.close();
      resolve(answer);
    });
    readline.on('close', () => {
      process.stdout.write('\n');
      if (!answered) reject(new Error('Cancelado.'));
    });
  });
}
