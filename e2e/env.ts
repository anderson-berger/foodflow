// O E2E usa um banco só dele, recriado a cada execução: o de desenvolvimento e o do
// npm test ficam como estão.
import { databaseUrls } from '../packages/db/testing/databases.ts';

export const e2eDatabaseUrls = () => databaseUrls('foodflow_e2e');
