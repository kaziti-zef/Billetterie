<script setup lang="ts">
import { CircleAlert, CircleCheck, Info, X } from "lucide-vue-next";
import { useToast } from "../../composables/useToast";

const toast = useToast();
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-4"
    aria-live="polite"
  >
    <TransitionGroup
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="-translate-y-2 opacity-0"
      leave-active-class="transition duration-150 ease-in"
      leave-to-class="opacity-0"
    >
      <div
        v-for="item in toast.messages.value"
        :key="item.id"
        class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-xl border border-white/10 bg-[#1A1917] py-1.5 pl-4 pr-1.5 text-sm text-white shadow-pop"
        role="status"
      >
        <CircleCheck
          v-if="item.kind === 'success'"
          class="shrink-0 text-[#4ADE80]"
          :size="18"
          aria-hidden="true"
        />
        <CircleAlert
          v-else-if="item.kind === 'error'"
          class="shrink-0 text-[#F87171]"
          :size="18"
          aria-hidden="true"
        />
        <Info
          v-else
          class="shrink-0 text-white/60"
          :size="18"
          aria-hidden="true"
        />
        <span class="flex-1">{{ item.message }}</span>
        <button
          class="grid min-h-10 min-w-10 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          aria-label="Fermer le message"
          @click="toast.dismiss(item.id)"
        >
          <X :size="16" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
