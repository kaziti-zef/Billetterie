<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { LogOut } from "lucide-vue-next";
import AppLogo from "./AppLogo.vue";
import AppearanceToggle from "../ui/AppearanceToggle.vue";
import { useAuthStore } from "../../stores/auth";
import { isActivePath, navigationForRole, roleLabels } from "./navigation";

defineProps<{ eventName?: string | null }>();

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const items = computed(() => (auth.user ? navigationForRole(auth.user.role) : []));
const initials = computed(() => `${auth.user?.firstName?.[0] ?? ""}${auth.user?.lastName?.[0] ?? ""}`.toUpperCase());

function logout(): void {
  auth.logout();
  void router.replace("/login");
}
</script>

<template>
  <aside class="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-line bg-surface px-3 py-5">
    <RouterLink
      to="/"
      class="mb-6 rounded-lg px-2 py-1"
      aria-label="Accueil"
    ><AppLogo /></RouterLink>

    <div
      v-if="eventName"
      class="mb-5 rounded-lg bg-primary-soft px-3 py-2.5"
    >
      <p class="eyebrow !text-primary-ink/80">
        Événement
      </p>
      <p class="mt-0.5 truncate text-sm font-semibold text-primary-ink">
        {{ eventName }}
      </p>
    </div>

    <nav
      class="space-y-0.5"
      aria-label="Navigation principale"
    >
      <RouterLink
        v-for="item in items"
        :key="item.to"
        :to="item.to"
        class="group flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors"
        :class="isActivePath(route.path, item.to) ? 'bg-surface-2 text-fg' : 'text-fg-muted hover:bg-surface-2/70 hover:text-fg'"
      >
        <component
          :is="item.icon"
          :size="18"
          :class="isActivePath(route.path, item.to) ? 'text-primary-ink' : 'text-fg-subtle group-hover:text-fg-muted'"
        />
        {{ item.label }}
      </RouterLink>
    </nav>

    <div
      v-if="auth.user"
      class="mt-auto flex items-center gap-3 border-t border-line px-1 pt-4"
    >
      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-fg-muted">{{ initials }}</span>
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-medium text-fg">
          {{ auth.user.firstName }} {{ auth.user.lastName }}
        </p>
        <p class="truncate text-xs text-fg-muted">
          {{ roleLabels[auth.user.role] }}
        </p>
      </div>
      <AppearanceToggle />
      <button
        class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-surface-2 hover:text-fg"
        aria-label="Se déconnecter"
        title="Se déconnecter"
        @click="logout"
      >
        <LogOut :size="17" />
      </button>
    </div>
  </aside>
</template>
