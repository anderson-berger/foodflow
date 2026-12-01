// setupFile do Vitest, antes de qualquer outro: o teste só enxerga o foodflow_test.
import { databaseUrls } from './databases.js';

const urls = databaseUrls('foodflow_test');
process.env.DATABASE_URL = urls.app;
process.env.DATABASE_URL_DIRECT = urls.owner;
