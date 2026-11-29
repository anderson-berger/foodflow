import { pino, type DestinationStream, type Logger } from 'pino';

export type { Logger };

const SENSITIVE_KEYS = ['password', 'token', 'cookie', 'authorization'];

// O curinga do pino cobre um nível só: aqui vão a raiz e até dois níveis (ex.: req.headers.cookie).
const redactPaths = SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`, `*.*.${key}`]);

export function createLogger(destination?: DestinationStream): Logger {
  return pino({ redact: redactPaths }, destination);
}
