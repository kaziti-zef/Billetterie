<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth";
import { isActivePath, navigationForRole } from "./navigation";

const auth = useAuthStore();
const route = useRoute();
const items = computed(() => (auth.user ? navigationForRole(auth.user.role) : []));
</script>

<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    :style="{ gridTemplateColumns: `repeat(${items.length || 1}, minmax(0, 1fr))` }"
    aria-label="Navigation principale"
  >
    <RouterLink
      v-for="item in items"
      :key="item.to"
      :to="item.to"
      class="relative flex min-h-[60px] flex-col items-center justify-center gap-1 text-2xs font-medium transition-colors"
      :class="isActivePath(route.path, item.to) ? 'text-primary-ink' : 'text-fg-subtle'"
    >
      <span
        v-if="isActivePath(route.path, item.to)"
        class="absolute top-0 h-0.5 w-8 rounded-full bg-primary"
        aria-hidden="true"
      />
      <component
        :is="item.icon"
        :size="21"
        :stroke-width="isActivePath(route.path, item.to) ? 2.25 : 1.75"
      />
      {{ item.label }}
    </RouterLink>
  </nav>
</template>
