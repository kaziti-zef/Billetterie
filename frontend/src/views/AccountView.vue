<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { ChevronRight, KeyRound, LogOut } from "lucide-vue-next";
import { useAuthStore } from "../stores/auth";
import { roleLabels } from "../components/layout/navigation";
import BaseCard from "../components/ui/BaseCard.vue";
import AppearanceToggle from "../components/ui/AppearanceToggle.vue";

const auth = useAuthStore();
const router = useRouter();
const initials = computed(() => `${auth.user?.firstName?.[0] ?? ""}${auth.user?.lastName?.[0] ?? ""}`.toUpperCase());

function logout(): void {
  auth.logout();
  void router.replace("/login");
}
</script>

<template>
  <div class="mx-auto max-w-lg">
    <h1 class="page-title">
      Mon compte
    </h1>
    <BaseCard
      v-if="auth.user"
      class="mt-6 flex items-center gap-4"
    >
      <span class="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-fg">{{ initials }}</span>
      <div class="min-w-0">
        <p class="truncate font-semibold">
          {{ auth.user.firstName }} {{ auth.user.lastName }}
        </p>
        <p class="truncate text-sm text-fg-muted">
          {{ auth.user.email }}
        </p>
        <p class="mt-1 text-xs font-medium text-primary-ink">
          {{ roleLabels[auth.user.role] }}
        </p>
      </div>
    </BaseCard>

    <BaseCard class="mt-4 space-y-3">
      <div>
        <h2 class="section-title">
          Thème de l'application
        </h2>
        <p class="mt-0.5 text-sm text-fg-muted">
          Clair ou sombre, comme vous préférez. Le choix est gardé sur cet appareil.
        </p>
      </div>
      <AppearanceToggle variant="segmented" />
    </BaseCard>

    <BaseCard
      padding="none"
      class="mt-4 divide-y divide-line overflow-hidden"
    >
      <button
        class="flex min-h-14 w-full items-center gap-3 px-4 text-left transition-colors hover:bg-surface-2"
        @click="router.push('/mot-de-passe')"
      >
        <KeyRound
          :size="18"
          class="text-fg-muted"
        />
        <span class="flex-1 font-medium">Changer le mot de passe</span>
        <ChevronRight
          :size="17"
          class="text-fg-subtle"
        />
      </button>
      <button
        class="flex min-h-14 w-full items-center gap-3 px-4 text-left text-danger-ink transition-colors hover:bg-danger-soft"
        @click="logout"
      >
        <LogOut :size="18" />
        <span class="flex-1 font-medium">Se déconnecter</span>
      </button>
    </BaseCard>
  </div>
</template>
