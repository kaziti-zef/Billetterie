<script setup lang="ts">
import { computed, onUnmounted, watch, watchEffect } from "vue";
import { RouterView, useRoute } from "vue-router";
import TopBar from "./TopBar.vue";
import BottomNav from "./BottomNav.vue";
import SideNav from "./SideNav.vue";
import { useAuthStore } from "../../stores/auth";
import { useScannerStore } from "../../stores/scanner";
import { useThemeStore } from "../../stores/theme";

const auth = useAuthStore();
const scanner = useScannerStore();
const theme = useThemeStore();
const route = useRoute();

const role = computed(() => auth.user?.role ?? null);
/** L'administration garde son thème neutre ; gestionnaires et agents prennent les couleurs de l'événement. */
const themed = computed(() => role.value === "GESTIONNAIRE" || role.value === "AGENT");
const eventName = computed(() => (themed.value ? theme.eventName : null));
/** L'écran de scan est toujours sombre (lisible de nuit, en extérieur). */
const stage = computed(() => route.name === "scan");
// Sur <body> pour que les fenêtres (téléportées dans body) soient sombres elles aussi.
watchEffect(() => document.body.classList.toggle("theme-dark", stage.value));
onUnmounted(() => document.body.classList.remove("theme-dark"));

if (themed.value) theme.restore();

watch(
  [role, () => route.name, () => route.params.eventId, () => scanner.eventId],
  () => {
    if (!themed.value) {
      if (theme.eventId || theme.color) void theme.setEvent(null);
      return;
    }
    if (role.value === "AGENT") {
      void theme.setEvent(scanner.eventId || null);
      return;
    }
    // Gestionnaire : la couleur suit le dernier événement ouvert (la page d'un billet fixe elle-même
    // son événement). On la garde sur la liste et le compte pour éviter des changements de thème brusques.
    if (typeof route.params.eventId === "string") void theme.setEvent(route.params.eventId);
  },
  { immediate: true },
);
</script>

<template>
  <div class="min-h-screen bg-canvas text-fg lg:flex">
    <SideNav
      class="hidden lg:flex"
      :event-name="eventName"
    />
    <div class="min-w-0 flex-1">
      <div
        v-if="themed && theme.color"
        class="h-[3px] bg-primary transition-colors"
        aria-hidden="true"
      />
      <TopBar
        v-if="!stage"
        class="lg:hidden"
        :event-name="eventName"
      />
      <main
        class="mx-auto w-full"
        :class="stage ? 'max-w-6xl px-3 pb-28 pt-3 sm:px-6 lg:px-8 lg:pb-10 lg:pt-6' : 'max-w-5xl px-4 pb-28 pt-5 sm:px-6 sm:pt-8 lg:px-10 lg:pb-12 lg:pt-10'"
      >
        <RouterView />
      </main>
      <BottomNav class="lg:hidden" />
    </div>
  </div>
</template>
