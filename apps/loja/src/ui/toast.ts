// Estado do toast, num módulo (spec 003, 6.4). Um toast por vez.
import { shallowRef } from 'vue';

export interface ToastOptions {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Em milissegundos. Padrão: 5000. */
  timeout?: number;
}

export interface ToastState extends ToastOptions {
  id: number;
}

export const toastState = shallowRef<ToastState | null>(null);

let nextId = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function dismiss() {
  clearTimeout(timer);
  toastState.value = null;
}

function show(options: ToastOptions) {
  clearTimeout(timer);
  const id = ++nextId;
  toastState.value = { ...options, id };
  timer = setTimeout(() => {
    if (toastState.value?.id === id) toastState.value = null;
  }, options.timeout ?? 5000);
}

export function useToast() {
  return { show, dismiss };
}
