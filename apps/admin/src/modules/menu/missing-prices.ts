// A mensagem do prices_incomplete. Molde: missingPricesMessage do usePizzaCatalog.
import { ERRORS, type ErrorDetail, type StaffMenu } from '@foodflow/contracts';

/**
 * Troca os ids de details por nomes do cardápio, na ordem recebida. Id desconhecido fica de fora.
 * sizeId: gravando uma faixa ou opção. tierId, productId e itemId: ativando um tamanho.
 */
export function missingPricesMessage(details: readonly ErrorDetail[], menu: StaffMenu): string {
  const lists: Record<string, readonly { id: string; name: string | null }[]> = {
    sizeId: menu.grids.flatMap((grid) => grid.sizes),
    tierId: menu.tiers,
    productId: menu.products,
    itemId: menu.optionGroups.flatMap((group) => group.items),
  };
  const found = details.flatMap(({ path, issue }) => {
    const name = lists[path]?.find((entry) => entry.id === issue)?.name;
    return name ? [{ path, name }] : [];
  });
  if (found.length === 0) return `${ERRORS.prices_incomplete.message}.`;

  const names = found.map((entry) => entry.name).join(', ');
  return found.some((entry) => entry.path === 'sizeId')
    ? `Preencha o preço de todos os tamanhos ativos. Falta: ${names}.`
    : `Antes de ativar, preencha o preço deste tamanho em: ${names}.`;
}
