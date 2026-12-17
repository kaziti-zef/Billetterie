<script setup lang="ts">
import { Ticket } from "lucide-vue-next";

withDefaults(defineProps<{ size?: "sm" | "md" | "lg" }>(), { size: "md" });
const appName = import.meta.env.VITE_APP_NAME || "Billetterie";
</script>

<template>
  <span class="inline-flex items-center gap-2.5">
    <span
      class="grid place-items-center rounded-lg bg-primary text-primary-fg transition-colors"
      :class="{ 'h-7 w-7': size === 'sm', 'h-8 w-8': size === 'md', 'h-11 w-11 rounded-xl': size === 'lg' }"
      aria-hidden="true"
    >
      <Ticket
        :size="size === 'lg' ? 22 : 16"
        :stroke-width="2.25"
        class="-rotate-12"
      />
    </span>
    <span
      class="font-semibold tracking-[-0.02em] text-fg"
      :class="{ 'text-[0.9375rem]': size === 'sm', 'text-base': size === 'md', 'text-xl': size === 'lg' }"
    >{{ appName }}</span>
  </span>
</template>
