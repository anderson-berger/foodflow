// Grava as variáveis do tema no elemento (por padrão, o :root).
export function applyTheme(
  vars: Record<string, string>,
  el: HTMLElement = document.documentElement,
): void {
  for (const [name, value] of Object.entries(vars)) el.style.setProperty(name, value);
}
