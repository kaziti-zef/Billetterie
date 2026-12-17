<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { History } from "lucide-vue-next";
import { listEvents } from "../../api/events";
import { myScans } from "../../api/scans";
import type { Event, MyScanRecord } from "../../api/types";
import { scanDecisionLabel, scanResultLabel, formatTime } from "../../lib/format";
import { useScannerStore } from "../../stores/scanner";
import BaseButton from "../../components/ui/BaseButton.vue";
import BaseCard from "../../components/ui/BaseCard.vue";
import BaseEmpty from "../../components/ui/BaseEmpty.vue";
import BaseSelect from "../../components/ui/BaseSelect.vue";
import BaseSpinner from "../../components/ui/BaseSpinner.vue";

const scanner = useScannerStore();
const events = ref<Event[]>([]);
const eventId = ref(scanner.eventId);
const scans = ref<MyScanRecord[]>([]);
const today = ref({ accepted: 0, refused: 0 });
const loading = ref(true);
const error = ref(false);
const options = computed(() => events.value.map((event) => ({ value: event.id, label: event.name })));

function dotClass(scan: MyScanRecord): string {
  if (scan.decision === "ACCEPTE") return scan.result === "REENTREE" ? "bg-warn" : "bg-ok";
  if (scan.decision === "REFUSE") return "bg-danger";
  return scan.result === "DOUBLON_SUSPECT" ? "bg-danger" : "bg-fg-subtle";
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = false;
  try {
    const data = await myScans(eventId.value);
    scans.value = data.scans;
    today.value = data.today;
  } catch {
    error.value = true;
  } finally {
    loading.value = false;
  }
}

async function changeEvent(value: string): Promise<void> {
  eventId.value = value;
  scanner.selectEvent(value);
  if (value) await load();
}

onMounted(async () => {
  try {
    events.value = await listEvents();
    if (!events.value.some((event) => event.id === eventId.value)) {
      eventId.value = events.value.length === 1 ? events.value[0].id : "";
    }
    if (eventId.value) await load();
    else loading.value = false;
  } catch {
    error.value = true;
    loading.value = false;
  }
});
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <header>
      <h1 class="page-title">
        Historique
      </h1>
      <p class="mt-1 text-[0.9375rem] text-fg-muted">
        Vos 50 derniers scans sur cet événement.
      </p>
    </header>
    <BaseSelect
      v-if="events.length > 1"
      class="mt-5"
      :model-value="eventId"
      label="Événement"
      :options="options"
      @update:model-value="changeEvent"
    />
    <BaseSpinner v-if="loading" />
    <BaseCard
      v-else-if="error"
      class="mt-6 text-center"
    >
      <p class="mb-3 text-fg-muted">
        Impossible de charger l'historique.
      </p>
      <BaseButton
        variant="secondary"
        @click="load"
      >
        Réessayer
      </BaseButton>
    </BaseCard>
    <BaseEmpty
      v-else-if="!eventId"
      class="mt-6"
      title="Aucun événement affecté"
    />
    <template v-else>
      <div class="mt-6 grid grid-cols-2 gap-3">
        <BaseCard>
          <p class="text-3xl font-semibold tabular text-ok-ink">
            {{ today.accepted }}
          </p>
          <p class="mt-1 text-sm text-fg-muted">
            Entrées acceptées aujourd'hui
          </p>
        </BaseCard>
        <BaseCard>
          <p class="text-3xl font-semibold tabular text-danger-ink">
            {{ today.refused }}
          </p>
          <p class="mt-1 text-sm text-fg-muted">
            Refus aujourd'hui
          </p>
        </BaseCard>
      </div>
      <BaseEmpty
        v-if="scans.length === 0"
        :icon="History"
        class="mt-4"
        title="Aucun scan"
        description="Vos scans apparaîtront ici."
      />
      <ul
        v-else
        class="mt-4 divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card"
      >
        <li
          v-for="scan in scans"
          :key="scan.id"
          class="flex items-center gap-3 px-4 py-3"
        >
          <span class="w-11 shrink-0 text-sm font-medium tabular text-fg-muted">{{ formatTime(scan.scannedAt) }}</span>
          <span
            class="h-2.5 w-2.5 shrink-0 rounded-full"
            :class="dotClass(scan)"
            aria-hidden="true"
          />
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium">
              <template v-if="scan.ticket">
                <span class="uppercase">{{ scan.ticket.lastName }}</span> {{ scan.ticket.firstName }}
              </template>
              <template v-else>
                Billet inconnu
              </template>
            </p>
            <p class="truncate text-xs text-fg-muted">
              {{ scanResultLabel(scan.result) }}<span v-if="scan.gate"> · porte {{ scan.gate }}</span>
            </p>
          </div>
          <span
            class="shrink-0 text-sm font-medium"
            :class="scan.decision === 'ACCEPTE' ? 'text-ok-ink' : scan.decision === 'REFUSE' ? 'text-danger-ink' : 'text-fg-muted'"
          >
            {{ scanDecisionLabel(scan.decision) }}
          </span>
        </li>
      </ul>
    </template>
  </div>
</template>
