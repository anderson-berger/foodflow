// Handler HTTP do Lambda.
import { handle } from 'hono/aws-lambda';
import { createApp } from './app.js';
import { systemClock } from './platform/clock.js';
import { loadConfig } from './platform/config.js';
import { initDb } from './platform/db/kysely.js';

const config = loadConfig();
initDb(config.db);

export const handler = handle(createApp({ clock: systemClock, config }));
