// API pública do módulo: outros módulos só importam daqui.
export { registerGeoRoutes } from './geo.routes.js';
export { GEO_LIMITS, locateAddress } from './geo.service.js';
export { convertIbgeNeighborhoods } from './ibge-neighborhoods.js';
