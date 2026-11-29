import type { Clock } from '../clock.js';
import type { AuthContext } from './context.js';

/** Primeiro argumento de todo service: quem está pedindo, em qual empresa, e o relógio. */
export interface ServiceContext extends AuthContext {
  readonly clock: Clock;
}
