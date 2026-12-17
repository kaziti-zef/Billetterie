<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { CalendarDays, ChevronRight, ImagePlus, MapPin, Palette, Plus } from "lucide-vue-next";
import { listEvents } from "../api/events";
import type { Event } from "../api/types";
import { useAuthStore } from "../stores/auth";
import { useScannerStore } from "../stores/scanner";
import { eventStatusLabel, eventStatusTone, formatDate, formatTime } from "../lib/format";
import { useToast } from "../composables/useToast";
import BaseBadge from "../components/ui/BaseBadge.vue";
import BaseButton from "../components/ui/BaseButton.vue";
import BaseCard from "../components/ui/BaseCard.vue";
import BaseEmpty from "../components/ui/BaseEmpty.vue";
import BaseSpinner from "../components/ui/BaseSpinner.vue";

const auth = useAuthStore();
const router = useRouter();
const scanner = useScannerStore();
const toast = useToast();
const events = ref<Event[]>([]);
const loading = ref(true);
const error = ref(false);
const isAdmin = computed(() => auth.user?.role === "SUPER_ADMIN");
const subtitle = computed(() => {
  if (isAdmin.value) return "Préparez vos événements : template du billet, équipe, ouverture.";
  if (auth.user?.role === "GESTIONNAIRE") return "Choisissez un événement pour créer et envoyer des billets.";
  return "Choisissez l'événement que vous contrôlez.";
});

async function load(): Promise<void> {
  loading.value = true;
  error.value = false;
  try {
    events.value = await listEvents();
    events.value.sort((a, b) => {
      if (a.status === "OUVERT" && b.status !== "OUVERT") return -1;
      if (a.status !== "OUVERT" && b.status === "OUVERT") return 1;
      return new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
    });
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}

function openEvent(event: Event): void {
  if (auth.user?.role === "GESTIONNAIRE") {
    void router.push(`/evenements/${event.id}/billets`);
  } else if (isAdmin.value) {
    void router.push(`/admin/evenements/${event.id}`);
  } else if (event.status === "OUVERT") {
    scanner.selectEvent(event.id);
    void router.push("/scan");
  } else {
    toast.info("Seuls les événements ouverts peuvent être scannés.");
  }
}

onMounted(load);
</script>

<template>
  <div>
    <header class="flex items-end justify-between gap-4">
      <div>
        <h1 class="page-title">
          Événements
        </h1>
        <p class="mt-1 text-[0.9375rem] text-fg-muted">
          {{ subtitle }}
        </p>
      </div>
      <BaseButton
        v-if="isAdmin"
        class="shrink-0"
        @click="router.push('/admin/evenements/nouveau')"
      >
        <Plus :size="18" /><span class="hidden sm:inline">Nouvel événement</span>
      </BaseButton>
    </header>

    <div class="mt-6">
      <BaseSpinner v-if="loading" />
      <BaseCard
        v-else-if="error"
        class="text-center"
      >
        <p class="mb-4 text-fg-muted">
          Impossible de charger les événements.
        </p>
        <BaseButton
          variant="secondary"
          @click="load"
        >
          Réessayer
        </BaseButton>
      </BaseCard>
      <BaseEmpty
        v-else-if="events.length === 0"
        :icon="CalendarDays"
        title="Aucun événement"
        :description="isAdmin ? 'Créez votre premier événement, puis donnez-lui un billet à son image.' : 'Vous n’êtes affecté à aucun événement. Contactez l’administrateur.'"
      >
        <BaseButton
          v-if="isAdmin"
          class="mt-3"
          @click="router.push('/admin/evenements/nouveau')"
        >
          <Plus :size="18" />Créer un événement
        </BaseButton>
      </BaseEmpty>

      <ul
        v-else
        class="space-y-2.5"
      >
        <li
          v-for="event in events"
          :key="event.id"
        >
          <button
            class="group flex w-full items-center gap-4 rounded-xl border border-line bg-surface p-3 text-left shadow-card transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-pop sm:p-4"
            @click="openEvent(event)"
          >
            <span class="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-surface-2 leading-none">
              <span class="text-2xs font-semibold uppercase tracking-wider text-fg-muted">{{ formatDate(event.startsAt, "MMM") }}</span>
              <span class="mt-1 text-xl font-semibold tabular">{{ formatDate(event.startsAt, "d") }}</span>
            </span>
            <span class="min-w-0 flex-1">
              <span class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span class="truncate font-semibold text-fg">{{ event.name }}</span>
                <BaseBadge
                  :label="eventStatusLabel(event.status)"
                  :tone="eventStatusTone(event.status)"
                />
              </span>
              <span class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-fg-muted">
                <span>{{ formatDate(event.startsAt, "EEEE") }} · {{ formatTime(event.startsAt) }}</span>
                <span
                  v-if="event.location"
                  class="inline-flex items-center gap-1"
                ><MapPin :size="13" />{{ event.location }}</span>
                <span
                  v-if="auth.user?.role === 'GESTIONNAIRE'"
                  class="tabular"
                >{{ event.myTicketCount ?? 0 }} billet{{ (event.myTicketCount ?? 0) > 1 ? "s" : "" }} créé{{ (event.myTicketCount ?? 0) > 1 ? "s" : "" }}</span>
              </span>
              <span
                v-if="isAdmin"
                class="mt-2 inline-flex items-center gap-1.5 text-xs font-medium"
                :class="event.hasTemplate ? 'text-fg-muted' : 'text-warn-ink'"
              >
                <Palette
                  v-if="event.hasTemplate"
                  :size="13"
                />
                <ImagePlus
                  v-else
                  :size="13"
                />
                {{ event.hasTemplate ? "Billet personnalisé" : "Billet par défaut — ajoutez votre visuel" }}
              </span>
            </span>
            <ChevronRight
              :size="18"
              class="shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5"
            />
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
