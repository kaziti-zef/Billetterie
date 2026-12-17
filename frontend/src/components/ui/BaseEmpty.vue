<script setup lang="ts">
import type { Component } from "vue";
import { Inbox } from "lucide-vue-next";
defineProps<{ title: string; description?: string; icon?: Component }>();
</script>

<template>
  <div class="flex min-h-48 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong px-6 py-10 text-center">
    <div class="mb-1 grid h-11 w-11 place-items-center rounded-full bg-surface-2 text-fg-muted">
      <component
        :is="icon ?? Inbox"
        :size="20"
        aria-hidden="true"
      />
    </div>
    <h2 class="section-title">
      {{ title }}
    </h2>
    <p
      v-if="description"
      class="max-w-sm text-sm text-fg-muted"
    >
      {{ description }}
    </p>
    <slot />
  </div>
</template>
