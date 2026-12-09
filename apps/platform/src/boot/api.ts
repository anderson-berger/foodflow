// O único api-client da plataforma (spec 000, seção 12). As telas e os stores chamam por aqui.
import { createApiClient, type ApiError } from '@foodflow/api-client';
import { defineBoot } from '#q-app';
import { useSessionStore } from '../stores/session';
import { createSessionErrorHandler, observeApiErrors } from './session-errors';

// Definido no boot, quando o router e o Pinia existem.
let onApiError: (error: ApiError) => void = () => undefined;

export const api = observeApiErrors(createApiClient(), (error) => onApiError(error));

export default defineBoot(({ router, store }) => {
  onApiError = createSessionErrorHandler(useSessionStore(store), router);
});
