<script setup lang="ts">
import { LoaderCircle } from "lucide-vue-next";
defineProps<{ label?: string }>();
</script>

<template>
  <div
    class="flex min-h-40 flex-col items-center justify-center gap-3 text-sm text-fg-muted"
    role="status"
  >
    <LoaderCircle
      class="animate-spin text-fg-subtle"
      :size="24"
      aria-hidden="true"
    />
    <span>{{ label ?? "Chargement…" }}</span>
  </div>
</template>
