import { readonly, ref } from "vue";

export interface ToastMessage {
  id: number;
  message: string;
  kind: "success" | "error" | "info";
}

const messages = ref<ToastMessage[]>([]);
let nextId = 0;

function push(message: string, kind: ToastMessage["kind"]): void {
  const id = ++nextId;
  messages.value.push({ id, message, kind });
  window.setTimeout(() => {
    messages.value = messages.value.filter((toast) => toast.id !== id);
  }, 3000);
}

export function useToast() {
  return {
    messages: readonly(messages),
    success: (message: string) => push(message, "success"),
    error: (message: string) => push(message, "error"),
    info: (message: string) => push(message, "info"),
    dismiss: (id: number) => {
      messages.value = messages.value.filter((toast) => toast.id !== id);
    },
  };
}
