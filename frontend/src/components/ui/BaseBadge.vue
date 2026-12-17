<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string;
    tone?: "neutral" | "dark" | "ok" | "primary" | "danger" | "warn";
    dot?: boolean;
  }>(),
  { tone: "neutral", dot: true },
);
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium"
    :class="{
      'bg-surface-2 text-fg-muted': tone === 'neutral',
      'bg-fg text-canvas': tone === 'dark',
      'bg-ok-soft text-ok-ink': tone === 'ok',
      'bg-primary-soft text-primary-ink': tone === 'primary',
      'bg-danger-soft text-danger-ink': tone === 'danger',
      'bg-warn-soft text-warn-ink': tone === 'warn',
    }"
  >
    <span
      v-if="dot"
      class="h-1.5 w-1.5 rounded-full"
      :class="{
        'bg-fg-subtle': tone === 'neutral',
        'bg-canvas': tone === 'dark',
        'bg-ok': tone === 'ok',
        'bg-primary': tone === 'primary',
        'bg-danger': tone === 'danger',
        'bg-warn': tone === 'warn',
      }"
      aria-hidden="true"
    />
    {{ label }}
  </span>
</template>
