// API pública do módulo: outros módulos só importam daqui.
export { registerGeoRoutes } from './geo.routes.js';
export { findCity, GEO_LIMITS, listCities, locateAddress } from './geo.service.js';
export { ensureCityLoaded, loadCityNeighborhoods, type LoadedCity } from './ibge-load.js';
export type { Fetch } from './geo.providers.js';
export { convertIbgeNeighborhoods } from './ibge-neighborhoods.js';
