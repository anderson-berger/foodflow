// Rolagem das abas que não cabem: qual borda esmaece e onde parar para a ativa ficar à vista.

/** Folga de 1 px: o navegador arredonda o scroll. */
export function edgeFade(scrollLeft: number, clientWidth: number, scrollWidth: number) {
  return {
    start: scrollLeft > 1,
    end: scrollLeft + clientWidth < scrollWidth - 1,
  };
}

/** O scroll que centraliza a aba, sem passar das pontas. */
export function scrollToCenter(
  itemLeft: number,
  itemWidth: number,
  clientWidth: number,
  scrollWidth: number,
): number {
  const target = itemLeft - (clientWidth - itemWidth) / 2;
  return Math.min(Math.max(0, target), Math.max(0, scrollWidth - clientWidth));
}
