// Trava da foto (spec 007, seção "A trava da foto").
// A foto soma 1 no version: só muda com o formulário sem alteração pendente.

export function photoLock(input: {
  creating: boolean;
  dirty: boolean;
  /** 'produto' ou 'sabor'. */
  noun: string;
}): string | null {
  if (input.creating) return `Salve o ${input.noun} para enviar a foto.`;
  if (input.dirty) return 'Salve as alterações antes de trocar a foto.';
  return null;
}
