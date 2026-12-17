<script setup lang="ts">
import { onMounted, onUnmounted } from "vue";
import { X } from "lucide-vue-next";

withDefaults(defineProps<{ modelValue: boolean; title: string; description?: string; wide?: boolean }>(), {
  description: undefined,
  wide: false,
});
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();

function onKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") emit("update:modelValue", false);
}
onMounted(() => window.addEventListener("keydown", onKeydown));
onUnmounted(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="opacity-0"
    >
      <div
        v-if="modelValue"
        class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] sm:items-center sm:p-6"
        @click.self="emit('update:modelValue', false)"
      >
        <section
          class="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-fg shadow-pop sm:rounded-2xl sm:p-6"
          :class="wide ? 'sm:max-w-3xl' : 'sm:max-w-md'"
          role="dialog"
          aria-modal="true"
          :aria-label="title"
        >
          <div
            class="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong sm:hidden"
            aria-hidden="true"
          />
          <header class="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2 class="text-lg font-semibold tracking-[-0.01em]">
                {{ title }}
              </h2>
              <p
                v-if="description"
                class="mt-1 text-sm text-fg-muted"
              >
                {{ description }}
              </p>
            </div>
            <button
              class="-mr-2 -mt-2 grid min-h-touch min-w-touch place-items-center rounded-lg text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
              aria-label="Fermer"
              @click="emit('update:modelValue', false)"
            >
              <X :size="19" />
            </button>
          </header>
          <slot />
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
