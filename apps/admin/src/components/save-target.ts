// Alvo do "Salvar" do cabeçalho: quem tem cabeçalho dá o id, o FfSaveBar leva o botão até lá (decisão 208).
import { inject, provide, useId, type InjectionKey } from 'vue';

export const saveTargetKey: InjectionKey<string> = Symbol('ff-save-target');

/** Chame no setup de quem desenha o cabeçalho (PageShell, modal). Devolve o id do alvo. */
export function provideSaveTarget(): string {
  // O prefixo garante um id que o seletor CSS aceita (o useId pode começar por símbolo).
  const id = `ff-save-${useId()}`.replace(/[^\w-]/g, '-');
  provide(saveTargetKey, id);
  return id;
}

/** O id do alvo, ou `undefined` fora de uma tela com cabeçalho. */
export function useSaveTarget(): string | undefined {
  return inject(saveTargetKey, undefined);
}
