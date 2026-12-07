// Qual seção do cardápio está à vista: a aba dela fica ativa (loja/cardapio).
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';

/** A faixa da tela que conta como "à vista": abaixo das abas e na parte de cima. */
const ROOT_MARGIN = '-64px 0px -60% 0px';

/** A página chegou ao fim: a última seção é curta e não chega à faixa, mas é a que se lê. */
function atPageEnd(): boolean {
  const root = document.documentElement;
  // Página sem rolagem (ou jsdom, sem layout): não é "o fim", é a página toda à vista.
  if (root.scrollHeight <= window.innerHeight) return false;
  return window.scrollY + window.innerHeight >= root.scrollHeight - 2;
}

/**
 * Devolve o id da seção ativa: a primeira, na ordem de `ids`, que cruza a faixa.
 * No fim da página, é a última, antes de qualquer outra regra.
 * Sem IntersectionObserver (jsdom), fica na primeira seção.
 */
export function useSectionSpy(ids: Ref<string[]>): Ref<string | null> {
  const active = ref<string | null>(ids.value[0] ?? null);
  let observer: IntersectionObserver | undefined;

  function stop() {
    observer?.disconnect();
    observer = undefined;
    window.removeEventListener('scroll', onScroll);
  }

  function onScroll() {
    const last = ids.value[ids.value.length - 1];
    if (last !== undefined && atPageEnd()) active.value = last;
  }

  function start() {
    stop();
    if (!ids.value.includes(active.value ?? '')) active.value = ids.value[0] ?? null;
    window.addEventListener('scroll', onScroll, { passive: true });
    if (typeof IntersectionObserver === 'undefined') return;

    const idByTarget = new Map<Element, string>();
    const visible = new Set<string>();
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = idByTarget.get(entry.target);
          if (id === undefined) continue;
          if (entry.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        if (atPageEnd()) return;
        const first = ids.value.find((id) => visible.has(id));
        if (first !== undefined) active.value = first;
      },
      { rootMargin: ROOT_MARGIN },
    );
    for (const id of ids.value) {
      const heading = document.getElementById(id);
      // Observa a seção inteira: o título sozinho é um ponto na tela.
      const target = heading?.closest('section') ?? heading;
      if (!target) continue;
      idByTarget.set(target, id);
      observer.observe(target);
    }
  }

  onMounted(start);
  watch(ids, start, { flush: 'post' });
  onBeforeUnmount(stop);
  return active;
}
