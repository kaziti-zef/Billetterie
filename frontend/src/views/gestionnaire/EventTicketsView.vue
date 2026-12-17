<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { CalendarDays, Lock, MapPin, Plus, Search, Ticket as TicketIcon } from "lucide-vue-next";
import { getEvent } from "../../api/events";
import { listTickets } from "../../api/tickets";
import type { Event, Ticket, TicketCategory } from "../../api/types";
import { listCategories } from "../../api/categories";
import { eventStatusLabel, formatDateTime } from "../../lib/format";
import { useToast } from "../../composables/useToast";
import TicketListItem from "../../components/tickets/TicketListItem.vue";
import BaseButton from "../../components/ui/BaseButton.vue";
import BaseEmpty from "../../components/ui/BaseEmpty.vue";
import BaseSpinner from "../../components/ui/BaseSpinner.vue";

type Filter = "all" | "valid" | "entered" | "not-entered" | "cancelled";
const route = useRoute();
const router = useRouter();
const toast = useToast();
const event = ref<Event | null>(null);
const loadMoreTarget = ref<HTMLElement | null>(null);
const tickets = ref<Ticket[]>([]);
const search = ref("");
const activeFilter = ref<Filter>("all");
const categories = ref<TicketCategory[]>([]);
const activeCategory = ref("");
const loading = ref(true);
const loadingMore = ref(false);
const error = ref(false);
const page = ref(1);
const total = ref(0);
const eventId = computed(() => String(route.params.eventId));
const hasMore = computed(() => tickets.value.length < total.value);
const isOpen = computed(() => event.value?.status === "OUVERT");
let searchTimer: number | undefined;
let observer: IntersectionObserver | null = null;

const filters: { key: Filter; label: string }[] = [
  { key: "all", label: "Tous" },
  { key: "valid", label: "Valides" },
  { key: "entered", label: "Entrés" },
  { key: "not-entered", label: "Pas encore entrés" },
  { key: "cancelled", label: "Annulés" },
];

function filterParams() {
  switch (activeFilter.value) {
    case "valid": return { status: "VALIDE" as const };
    case "entered": return { entered: true };
    case "not-entered": return { entered: false };
    case "cancelled": return { status: "ANNULE" as const };
    default: return {};
  }
}

async function load(reset = true): Promise<void> {
  if (reset) {
    loading.value = true;
    page.value = 1;
    error.value = false;
  } else {
    loadingMore.value = true;
  }
  try {
    const result = await listTickets(eventId.value, {
      page: page.value,
      pageSize: 20,
      search: search.value.trim() || undefined,
      ...filterParams(),
      categoryId: activeCategory.value || undefined,
    });
    tickets.value = reset ? result.data : [...tickets.value, ...result.data];
    total.value = result.pagination.total;
  } catch {
    error.value = true;
    toast.error("Impossible de charger les billets.");
  } finally {
    loading.value = false;
    loadingMore.value = false;
  }
}

async function loadMore(): Promise<void> {
  if (!hasMore.value || loadingMore.value) return;
  page.value += 1;
  await load(false);
}

function newTicket(): void {
  void router.push(`/evenements/${eventId.value}/billets/nouveau`);
}

watch([activeFilter, activeCategory], () => void load());
watch(search, () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => void load(), 300);
});

onMounted(async () => {
  observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) void loadMore();
  });
  if (loadMoreTarget.value) observer.observe(loadMoreTarget.value);
  try {
    const [eventData, categoryData] = await Promise.all([getEvent(eventId.value), listCategories(eventId.value)]);
    event.value = eventData;
    categories.value = categoryData;
    await load();
  } catch {
    error.value = true;
    loading.value = false;
  }
});

watch(loadMoreTarget, (target) => {
  observer?.disconnect();
  if (target) observer?.observe(target);
});

onUnmounted(() => {
  observer?.disconnect();
  window.clearTimeout(searchTimer);
});
</script>

<template>
  <div>
    <!-- Bandeau aux couleurs de l'événement (thème issu du template). -->
    <header class="relative overflow-hidden rounded-2xl bg-primary px-5 py-6 text-primary-fg sm:px-7 sm:py-7">
      <div
        class="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-primary-fg/10"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-20 right-16 h-40 w-40 rounded-full bg-primary-fg/[0.06]"
        aria-hidden="true"
      />
      <div class="relative">
        <p class="text-2xs font-semibold uppercase tracking-[0.1em] opacity-75">
          {{ event ? eventStatusLabel(event.status) : "Événement" }}
        </p>
        <h1 class="mt-1.5 text-2xl font-semibold leading-tight tracking-[-0.02em] sm:text-[1.75rem]">
          {{ event?.name ?? "Billets" }}
        </h1>
        <div
          v-if="event"
          class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm opacity-85"
        >
          <span class="inline-flex items-center gap-1.5"><CalendarDays :size="15" />{{ formatDateTime(event.startsAt) }}</span>
          <span
            v-if="event.location"
            class="inline-flex items-center gap-1.5"
          ><MapPin :size="15" />{{ event.location }}</span>
        </div>
        <div class="mt-5 flex items-end justify-between gap-4">
          <p class="leading-none">
            <span class="text-3xl font-semibold tabular">{{ total }}</span>
            <span class="ml-1.5 text-sm opacity-80">billet{{ total > 1 ? "s" : "" }}</span>
          </p>
          <button
            v-if="isOpen"
            class="hidden min-h-touch items-center gap-2 rounded-lg bg-primary-fg px-4 text-[0.9375rem] font-semibold text-primary transition-transform active:scale-[0.98] sm:inline-flex"
            @click="newTicket"
          >
            <Plus :size="18" />Nouveau billet
          </button>
        </div>
      </div>
    </header>

    <div
      v-if="event && !isOpen"
      class="mt-4 flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-sm text-fg-muted"
    >
      <Lock
        :size="17"
        class="mt-0.5 shrink-0"
      />
      La création de billets est fermée : l'événement est {{ eventStatusLabel(event.status).toLowerCase() }}.
    </div>

    <div class="sticky top-14 z-20 -mx-4 mt-5 space-y-3 bg-canvas/95 px-4 pb-3 pt-1 backdrop-blur-md sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none">
      <label class="relative block">
        <Search
          class="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-subtle"
          :size="18"
        />
        <input
          v-model="search"
          type="search"
          class="field pl-10"
          placeholder="Nom, téléphone ou référence"
          aria-label="Rechercher des billets"
        >
      </label>
      <div class="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]">
        <button
          v-for="filter in filters"
          :key="filter.key"
          class="chip"
          :class="{ 'chip-active': activeFilter === filter.key }"
          @click="activeFilter = filter.key"
        >
          {{ filter.label }}
        </button>
      </div>
      <div
        v-if="categories.length > 1"
        class="-mx-1 flex gap-2 overflow-x-auto px-1 [scrollbar-width:none]"
        aria-label="Filtrer par classe"
      >
        <button
          v-for="option in [{ id: '', name: 'Toutes les classes' }, ...categories]"
          :key="option.id"
          class="chip !min-h-9"
          :class="{ 'chip-active': activeCategory === option.id }"
          @click="activeCategory = option.id"
        >
          {{ option.name }}
        </button>
      </div>
    </div>

    <div class="mt-2">
      <BaseSpinner v-if="loading" />
      <div
        v-else-if="error && tickets.length === 0"
        class="rounded-xl border border-line bg-surface p-6 text-center"
      >
        <p class="mb-3 text-fg-muted">
          Impossible de charger les billets.
        </p>
        <BaseButton
          variant="secondary"
          @click="load()"
        >
          Réessayer
        </BaseButton>
      </div>
      <BaseEmpty
        v-else-if="tickets.length === 0"
        :icon="TicketIcon"
        :title="search || activeFilter !== 'all' ? 'Aucun billet trouvé' : 'Aucun billet pour l’instant'"
        :description="search || activeFilter !== 'all' ? 'Modifiez la recherche ou le filtre.' : 'Créez le premier billet : nom, prénom, téléphone, et c’est prêt à envoyer.'"
      >
        <BaseButton
          v-if="isOpen && !search && activeFilter === 'all'"
          class="mt-3"
          @click="newTicket"
        >
          <Plus :size="18" />Créer un billet
        </BaseButton>
      </BaseEmpty>
      <div
        v-else
        class="overflow-hidden rounded-xl border border-line bg-surface shadow-card"
      >
        <TicketListItem
          v-for="ticket in tickets"
          :key="ticket.id"
          :ticket="ticket"
        />
      </div>
      <div
        v-if="hasMore"
        ref="loadMoreTarget"
        class="py-3"
      >
        <BaseButton
          block
          variant="secondary"
          :loading="loadingMore"
          @click="loadMore"
        >
          Charger plus
        </BaseButton>
      </div>
    </div>

    <!-- Bouton principal flottant (mobile). -->
    <button
      v-if="isOpen"
      class="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-4 z-30 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-primary pl-4 pr-5 font-semibold text-primary-fg shadow-pop transition-transform active:scale-95 sm:hidden"
      @click="newTicket"
    >
      <Plus :size="20" />Nouveau billet
    </button>
  </div>
</template>
