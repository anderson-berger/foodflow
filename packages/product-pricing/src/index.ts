// Cálculo do preço do produto (spec 004, seção 7; decisão 87). A API e a loja usam este código.
export { fromPriceCents, isOrderable } from './menu.js';
export {
  findProduct,
  groupsOf,
  quoteProduct,
  type CatalogGroup,
  type CatalogProduct,
  type ProductQuoteResult,
} from './quote.js';
