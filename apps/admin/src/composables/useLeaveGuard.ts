// "Sair sem salvar?": barra a saída da rota enquanto há mudança não salva.
// A tela mostra o diálogo com `leaveOpen` e responde com `answer`.
import { ref, type Ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';

export function useLeaveGuard(dirty: Ref<boolean>) {
  const leaveOpen = ref(false);
  let resolveLeave: ((leave: boolean) => void) | null = null;

  onBeforeRouteLeave(() => {
    if (!dirty.value) return true;
    leaveOpen.value = true;
    return new Promise<boolean>((resolve) => {
      resolveLeave = resolve;
    });
  });

  /** true: sair e perder a mudança; false: continuar editando. */
  function answer(leave: boolean) {
    leaveOpen.value = false;
    resolveLeave?.(leave);
    resolveLeave = null;
  }

  return { leaveOpen, answer };
}
