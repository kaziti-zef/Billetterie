<script setup lang="ts">
import { RouterLink } from "vue-router";
import AppLogo from "./AppLogo.vue";
import AppearanceToggle from "../ui/AppearanceToggle.vue";

defineProps<{ eventName?: string | null }>();
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
    <div class="flex min-h-14 items-center justify-between gap-3 px-4">
      <RouterLink
        to="/"
        aria-label="Accueil"
        class="shrink-0"
      ><AppLogo size="sm" /></RouterLink>
      <div class="flex min-w-0 items-center gap-1">
        <p
          v-if="eventName"
          class="min-w-0 truncate rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary-ink"
        >
          {{ eventName }}
        </p>
        <AppearanceToggle />
      </div>
    </div>
  </header>
</template>
