<script setup lang="ts">
withDefaults(defineProps<{ padding?: "none" | "sm" | "md" }>(), { padding: "md" });
</script>

<template>
  <section
    class="rounded-xl border border-line bg-surface shadow-card"
    :class="{ 'p-4 sm:p-5': padding === 'md', 'p-3': padding === 'sm' }"
  >
    <slot />
  </section>
</template>
