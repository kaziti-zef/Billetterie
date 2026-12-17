<script setup lang="ts">
import { computed, ref } from "vue";
import { Check, CircleAlert, IdCard, X } from "lucide-vue-next";
import type { Event, ScanDecision, ScanResponse } from "../../api/types";
import { formatDateTime } from "../../lib/format";
import type { RenderableTemplate, TicketRenderData } from "../../ticket-render/renderTicket";
import TicketPreview from "../tickets/TicketPreview.vue";
import BaseButton from "../ui/BaseButton.vue";
import BaseInput from "../ui/BaseInput.vue";
import BaseModal from "../ui/BaseModal.vue";

const props = defineProps<{
  result: ScanResponse;
  rawToken: string | null;
  event: Event;
  template: RenderableTemplate;
  deciding?: boolean;
  /** Prix de la classe du billet (affiché sur le billet rendu). */
  price?: number | null;
}>();
const emit = defineEmits<{
  decide: [decision: ScanDecision, note?: string];
  next: [];
}>();
const acceptNoteOpen = ref(false);
const acceptNote = ref("");
const refusalNote = ref("");
const quickReasons = ["Identité différente", "Pas de pièce d'identité", "Autre"];

const verdict = computed(() => ({
  GREEN: { border: "border-ok", header: "bg-ok", icon: Check },
  ORANGE: { border: "border-warn", header: "bg-warn", icon: CircleAlert },
  RED: { border: "border-danger", header: "bg-danger", icon: X },
})[props.result.verdict]);
const title = computed(() => {
  switch (props.result.result) {
    case "PREMIERE_ENTREE": return "Première entrée";
    case "REENTREE": return "Ré-entrée";
    case "DOUBLON_SUSPECT": return "Fraude probable";
    default: return "Refusé";
  }
});
const canAccept = computed(() => props.result.allowedDecisions.includes("ACCEPTE"));
const ticketData = computed<TicketRenderData | null>(() => {
  const ticket = props.result.ticket;
  if (!ticket) return null;
  return {
    firstName: ticket.firstName,
    lastName: ticket.lastName,
    reference: ticket.reference,
    qrPayload: props.rawToken,
    eventName: props.event.name,
    eventStartsAt: props.event.startsAt,
    eventLocation: props.event.location,
    secondFirstName: ticket.secondFirstName,
    secondLastName: ticket.secondLastName,
    categoryName: ticket.category.name,
    price: props.price ?? null,
    cancelled: ticket.status === "ANNULE",
  };
});
const lastScanDecision = computed(() => {
  const decision = props.result.history?.lastScan?.decision;
  return decision === "ACCEPTE" ? "accepté" : decision === "REFUSE" ? "refusé" : "sans décision";
});

function toggleReason(reason: string): void {
  refusalNote.value = refusalNote.value === reason ? "" : reason;
}

function decideAccept(): void {
  if (props.result.noteRequiredForAccept) {
    acceptNoteOpen.value = true;
    return;
  }
  emit("decide", "ACCEPTE");
}

function confirmAccept(): void {
  if (acceptNote.value.trim().length < 5) return;
  acceptNoteOpen.value = false;
  emit("decide", "ACCEPTE", acceptNote.value.trim());
}

function decideRefuse(): void {
  emit("decide", "REFUSE", refusalNote.value || undefined);
}
</script>

<template>
  <section
    class="rounded-2xl border-[6px] bg-surface"
    :class="verdict.border"
    aria-live="assertive"
  >
    <!-- 1. Bandeau de verdict -->
    <header
      class="flex items-center gap-3 rounded-t-[10px] px-4 py-3.5 text-white"
      :class="verdict.header"
    >
      <component
        :is="verdict.icon"
        :size="30"
        :stroke-width="3"
        aria-hidden="true"
      />
      <p class="text-xl font-extrabold uppercase tracking-wide">
        {{ title }}
      </p>
    </header>

    <div class="space-y-4 p-4">
      <!-- 2–3. Billet + nom en grand -->
      <div
        v-if="ticketData"
        class="grid grid-cols-[minmax(0,1fr)_96px] items-start gap-4 sm:grid-cols-[minmax(0,1fr)_140px]"
      >
        <div class="min-w-0">
          <p class="break-words text-[2rem] font-extrabold uppercase leading-[1.05] tracking-tight">
            {{ result.ticket?.lastName }}
          </p>
          <p class="mt-1 text-xl">
            {{ result.ticket?.firstName }}
          </p>
          <template v-if="result.ticket?.secondLastName">
            <p class="mt-3 text-sm font-semibold uppercase tracking-wider text-fg-muted">
              et
            </p>
            <p class="break-words text-[2rem] font-extrabold uppercase leading-[1.05] tracking-tight">
              {{ result.ticket.secondLastName }}
            </p>
            <p class="mt-1 text-xl">
              {{ result.ticket.secondFirstName }}
            </p>
          </template>
          <p class="mt-2 flex flex-wrap items-center gap-2">
            <span
              v-if="result.ticket"
              class="rounded-md bg-primary px-2 py-0.5 text-sm font-semibold text-primary-fg"
            >{{ result.ticket.category.name }}<template v-if="result.ticket.category.seats === 2"> · 2 personnes</template></span>
            <span class="font-mono text-sm text-fg-muted">{{ result.ticket?.reference }}</span>
          </p>
        </div>
        <TicketPreview
          :template="template"
          :data="ticketData"
        />
      </div>

      <!-- 4. Historique -->
      <div
        v-if="result.history"
        class="rounded-xl bg-surface-2 p-3 text-sm"
      >
        <p>Scanné <strong class="tabular">{{ result.history.scanCount }}</strong> fois · Entré <strong class="tabular">{{ result.history.entryCount }}</strong> fois</p>
        <p
          v-if="result.history.lastScan"
          class="mt-1 text-fg-muted"
        >
          Dernier scan : <strong class="font-semibold text-fg">{{ formatDateTime(result.history.lastScan.at) }}</strong>
          · porte {{ result.history.lastScan.gate || "—" }} · {{ result.history.lastScan.agentName }} · {{ lastScanDecision }}
        </p>
        <p
          v-else
          class="mt-1 text-fg-muted"
        >
          Jamais scanné
        </p>
      </div>

      <!-- 5. Message du serveur -->
      <p class="text-[0.9375rem] font-medium">
        {{ result.message }}
      </p>

      <!-- 6. Rappel pièce d'identité -->
      <p
        v-if="result.verdict !== 'RED' && result.ticket"
        class="flex items-center gap-2.5 rounded-xl bg-warn-soft p-3 text-sm font-semibold text-warn-ink"
      >
        <IdCard
          :size="19"
          class="shrink-0"
        />{{ result.ticket.category.seats === 2 ? "Vérifiez les deux pièces d'identité : noms et visages." : "Vérifiez la pièce d'identité : nom et visage." }}
      </p>

      <div
        v-if="canAccept"
        class="flex flex-wrap gap-2"
        role="group"
        aria-label="Motif du refus (facultatif)"
      >
        <span class="w-full text-xs text-fg-muted">Motif en cas de refus (facultatif)</span>
        <button
          v-for="reason in quickReasons"
          :key="reason"
          type="button"
          class="chip !min-h-9"
          :class="{ '!border-danger !bg-danger-soft !text-danger-ink': refusalNote === reason }"
          :aria-pressed="refusalNote === reason"
          @click="toggleReason(reason)"
        >
          {{ reason }}
        </button>
      </div>
    </div>

    <!-- 7. Boutons collés en bas, atteignables au pouce -->
    <div class="sticky bottom-[calc(60px+env(safe-area-inset-bottom))] z-10 rounded-b-[10px] border-t border-line bg-surface p-3 shadow-[0_-8px_16px_-8px_rgb(0_0_0/0.4)] lg:static lg:shadow-none">
      <div
        v-if="canAccept"
        class="grid grid-cols-2 gap-2"
      >
        <BaseButton
          class="!min-h-16 !text-lg"
          variant="danger"
          :loading="deciding"
          @click="decideRefuse"
        >
          <X
            :size="22"
            :stroke-width="2.5"
          />Refuser
        </BaseButton>
        <BaseButton
          class="!min-h-16 !text-lg"
          variant="success"
          :loading="deciding"
          @click="decideAccept"
        >
          <Check
            :size="22"
            :stroke-width="2.5"
          />Laisser entrer
        </BaseButton>
      </div>
      <BaseButton
        v-else
        class="!min-h-16 !text-lg"
        block
        :loading="deciding"
        @click="emit('next')"
      >
        Scanner le suivant
      </BaseButton>
    </div>

    <BaseModal
      v-model="acceptNoteOpen"
      title="Pourquoi laisser entrer ?"
      description="Ce billet est signalé. Votre motif sera enregistré dans le journal."
    >
      <form
        class="space-y-4"
        @submit.prevent="confirmAccept"
      >
        <BaseInput
          v-model="acceptNote"
          label="Motif (5 caractères minimum)"
          required
        />
        <BaseButton
          type="submit"
          block
          size="lg"
          variant="success"
          :disabled="acceptNote.trim().length < 5"
        >
          Confirmer l'entrée
        </BaseButton>
      </form>
    </BaseModal>
  </section>
</template>
