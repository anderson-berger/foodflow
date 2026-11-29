// Varredura: o que o agendamento (e todo disparo) executa (spec 000, seção 11).
import { throttle } from '../auth/throttle.js';
import { runWorker, type WorkerDeps } from './worker-loop.js';

export async function runSweep(deps: WorkerDeps): Promise<void> {
  await runWorker(deps);
  await throttle.cleanupExpired(deps.clock.now());
}
