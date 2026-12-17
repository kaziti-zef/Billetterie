<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ArrowLeft, Download, FileDown, Pencil, Plus, RefreshCw, Share2, Trash2 } from "lucide-vue-next";
import { ApiError } from "../../api/client";
import { getEvent } from "../../api/events";
import { cancelTicket, getTicket, regenerateQr, ticketScans, updateTicket } from "../../api/tickets";
import type { Event, Ticket, TicketScanRecord } from "../../api/types";
import { useAuthStore } from "../../stores/auth";
import { useThemeStore } from "../../stores/theme";
import { useToast } from "../../composables/useToast";
import { formatDateTime, formatPrice, scanDecisionLabel, scanResultLabel, ticketStatusLabel, ticketStatusTone } from "../../lib/format";
import { formatPhone } from "../../lib/phone";
import { loadRenderableTemplate } from "../../ticket-render/loadTemplate";
import { defaultTemplate } from "../../ticket-render/defaultTemplate";
import { downloadPdf, downloadPng } from "../../ticket-render/exportTicket";
import type { RenderableTemplate, TicketRenderData } from "../../ticket-render/renderTicket";
import TicketPreview from "../../components/tickets/TicketPreview.vue";
import TicketForm from "../../components/tickets/TicketForm.vue";
import ShareSheet from "../../components/tickets/ShareSheet.vue";
import BaseBadge from "../../components/ui/BaseBadge.vue";
import BaseButton from "../../components/ui/BaseButton.vue";
import BaseCard from "../../components/ui/BaseCard.vue";
import BaseInput from "../../components/ui/BaseInput.vue";
import BaseSpinner from "../../components/ui/BaseSpinner.vue";
import BaseModal from "../../components/ui/BaseModal.vue";
import ConfirmDialog from "../../components/ui/ConfirmDialog.vue";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const theme = useThemeStore();
const toast = useToast();
const ticketId = String(route.params.ticketId);
const ticket = ref<Ticket | null>(null);
const event = ref<Event | null>(null);
const template = ref<RenderableTemplate>(defaultTemplate);
const scans = ref<TicketScanRecord[]>([]);
const loading = ref(true);
const loadError = ref(false);
const saving = ref(false);
const editing = ref(false);
const changedSinceSend = ref(false);
const sharing = ref(route.query.nouveau === "1");
const cancelOpen = ref(false);
const cancelReason = ref("");
const regenerateOpen = ref(false);
const ticketPreview = ref<InstanceType<typeof TicketPreview> | null>(null);
const isNew = computed(() => route.query.nouveau === "1");
const canEdit = computed(() => {
  if (!ticket.value || !event.value || ticket.value.status === "ANNULE" || event.value.status === "CLOTURE") return false;
  return auth.user?.role === "SUPER_ADMIN" || ticket.value.createdBy.id === auth.user?.id;
});
const canRegenerate = computed(() => auth.user?.role === "SUPER_ADMIN" && ticket.value?.status === "VALIDE");
const backTarget = computed(() => {
  if (!ticket.value) return "/evenements";
  return auth.user?.role === "SUPER_ADMIN" ? `/admin/evenements/${ticket.value.event.id}` : `/evenements/${ticket.value.event.id}/billets`;
});
const renderData = computed<TicketRenderData | null>(() => {
  if (!ticket.value) return null;
  return {
    firstName: ticket.value.firstName,
    lastName: ticket.value.lastName,
    phone: ticket.value.phone,
    secondFirstName: ticket.value.secondFirstName,
    secondLastName: ticket.value.secondLastName,
    categoryName: ticket.value.category.name,
    price: ticket.value.price,
    reference: ticket.value.reference,
    qrPayload: ticket.value.qrPayload ?? null,
    eventName: ticket.value.event.name,
    eventStartsAt: ticket.value.event.startsAt,
    eventLocation: ticket.value.event.location,
    cancelled: ticket.value.status === "ANNULE",
  };
});

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = false;
  try {
    const result = await getTicket(ticketId);
    ticket.value = result;
    if (auth.user?.role === "GESTIONNAIRE") void theme.setEvent(result.event.id);
    const [eventData, templateData, scanData] = await Promise.all([
      getEvent(result.event.id),
      loadRenderableTemplate(result.event.id, result.category.id),
      ticketScans(ticketId),
    ]);
    event.value = eventData;
    template.value = templateData;
    scans.value = scanData;
  } catch (error) {
    loadError.value = true;
    toast.error(error instanceof ApiError ? error.message : "Impossible de charger le billet.");
  } finally {
    loading.value = false;
  }
}

async function saveChanges(value: { firstName: string; lastName: string; phone: string; secondFirstName?: string; secondLastName?: string }): Promise<void> {
  saving.value = true;
  try {
    ticket.value = await updateTicket(ticketId, value);
    editing.value = false;
    changedSinceSend.value = true;
    toast.success("Billet modifié.");
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Modification impossible.");
  } finally {
    saving.value = false;
  }
}

async function cancel(): Promise<void> {
  if (cancelReason.value.trim().length < 3) {
    toast.error("Le motif doit contenir au moins 3 caractères.");
    return;
  }
  saving.value = true;
  try {
    ticket.value = await cancelTicket(ticketId, cancelReason.value.trim());
    cancelOpen.value = false;
    toast.success("Billet annulé.");
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Annulation impossible.");
  } finally {
    saving.value = false;
  }
}

async function doRegenerate(): Promise<void> {
  saving.value = true;
  try {
    ticket.value = await regenerateQr(ticketId);
    regenerateOpen.value = false;
    changedSinceSend.value = true;
    toast.success("QR régénéré. Renvoyez le nouveau billet.");
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Régénération impossible.");
  } finally {
    saving.value = false;
  }
}

async function downloadImage(): Promise<void> {
  if (!ticketPreview.value?.canvas || !renderData.value) return;
  try {
    await downloadPng(ticketPreview.value.canvas, renderData.value);
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Téléchargement impossible.");
  }
}

async function downloadDocument(): Promise<void> {
  if (!ticketPreview.value?.canvas || !renderData.value) return;
  try {
    await downloadPdf(ticketPreview.value.canvas, renderData.value);
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Création du PDF impossible.");
  }
}

function openShare(): void {
  sharing.value = true;
  changedSinceSend.value = false;
}

onMounted(load);
</script>

<template>
  <div>
    <button
      class="back-link"
      @click="router.push(backTarget)"
    >
      <ArrowLeft :size="16" />Billets
    </button>
    <BaseSpinner v-if="loading" />
    <BaseCard
      v-else-if="loadError || !ticket"
      class="mt-4 text-center"
    >
      <p class="mb-4 text-fg-muted">
        Le billet ne peut pas être affiché.
      </p>
      <BaseButton
        variant="secondary"
        @click="load"
      >
        Réessayer
      </BaseButton>
    </BaseCard>
    <template v-else>
      <header class="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="eyebrow !text-primary-ink">
            {{ ticket.event.name }}
          </p>
          <h1 class="page-title mt-1">
            <span class="uppercase">{{ ticket.lastName }}</span> <span class="font-normal text-fg-muted">{{ ticket.firstName }}</span>
          </h1>
        </div>
        <BaseBadge
          :label="ticketStatusLabel(ticket)"
          :tone="ticketStatusTone(ticket)"
          class="mt-1"
        />
      </header>

      <div
        v-if="ticket.status === 'ANNULE'"
        class="mt-4 rounded-xl bg-danger-soft p-4 text-sm text-danger-ink"
      >
        <p class="font-semibold">
          Billet annulé<span v-if="ticket.cancelledAt"> le {{ formatDateTime(ticket.cancelledAt) }}</span>
        </p>
        <p
          v-if="ticket.cancelReason"
          class="mt-0.5"
        >
          Motif : {{ ticket.cancelReason }}
        </p>
      </div>
      <div
        v-else-if="changedSinceSend"
        class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-warn-soft p-4 text-sm text-warn-ink"
      >
        <p>Le billet a changé : renvoyez-le à la personne.</p>
        <BaseButton
          size="sm"
          @click="openShare"
        >
          <Share2 :size="15" />Partager
        </BaseButton>
      </div>

      <div class="mt-6 grid items-start gap-6 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] md:gap-8">
        <div class="md:sticky md:top-8">
          <div class="mx-auto max-w-[340px]">
            <TicketPreview
              v-if="renderData"
              ref="ticketPreview"
              :template="template"
              :data="renderData"
            />
            <p class="mt-2 text-center text-xs text-fg-subtle">
              Touchez le billet pour l'agrandir
            </p>
          </div>
        </div>

        <div class="space-y-4">
          <template v-if="ticket.status === 'VALIDE' && !editing">
            <BaseButton
              size="lg"
              block
              @click="openShare"
            >
              <Share2 :size="19" />Partager le billet
            </BaseButton>
            <div class="grid grid-cols-2 gap-2">
              <BaseButton
                variant="secondary"
                @click="downloadImage"
              >
                <Download :size="17" />Image
              </BaseButton>
              <BaseButton
                variant="secondary"
                @click="downloadDocument"
              >
                <FileDown :size="17" />PDF
              </BaseButton>
            </div>
            <BaseButton
              v-if="isNew && !sharing"
              block
              variant="secondary"
              @click="router.push(`/evenements/${ticket.event.id}/billets/nouveau`)"
            >
              <Plus :size="17" />Billet suivant
            </BaseButton>
          </template>

          <BaseCard v-if="editing">
            <h2 class="section-title mb-4">
              Modifier les informations
            </h2>
            <TicketForm
              :ticket="ticket"
              :loading="saving"
              @submit="saveChanges"
              @cancel="editing = false"
            />
          </BaseCard>

          <BaseCard
            v-else
            padding="none"
          >
            <div class="flex items-center justify-between px-4 pb-1 pt-4">
              <h2 class="section-title">
                Titulaire
              </h2>
              <BaseButton
                v-if="canEdit"
                size="sm"
                variant="ghost"
                @click="editing = true"
              >
                <Pencil :size="15" />Modifier
              </BaseButton>
            </div>
            <dl class="divide-y divide-line text-[0.9375rem]">
              <div class="flex justify-between gap-4 px-4 py-2.5">
                <dt class="text-fg-muted">
                  Nom
                </dt><dd class="font-medium uppercase">
                  {{ ticket.lastName }}
                </dd>
              </div>
              <div class="flex justify-between gap-4 px-4 py-2.5">
                <dt class="text-fg-muted">
                  Prénom
                </dt><dd class="font-medium">
                  {{ ticket.firstName }}
                </dd>
              </div>
              <div
                v-if="ticket.secondLastName"
                class="flex justify-between gap-4 px-4 py-2.5"
              >
                <dt class="text-fg-muted">
                  2e personne
                </dt><dd class="text-right font-medium">
                  <span class="uppercase">{{ ticket.secondLastName }}</span> {{ ticket.secondFirstName }}
                </dd>
              </div>
              <div class="flex justify-between gap-4 px-4 py-2.5">
                <dt class="text-fg-muted">
                  Classe
                </dt><dd class="text-right font-medium">
                  {{ ticket.category.name }} <span class="font-normal text-fg-muted">· {{ formatPrice(ticket.price) }}</span>
                </dd>
              </div>
              <div class="flex justify-between gap-4 px-4 py-2.5">
                <dt class="text-fg-muted">
                  Téléphone
                </dt><dd class="font-medium tabular">
                  {{ formatPhone(ticket.phone) }}
                </dd>
              </div>
              <div class="flex justify-between gap-4 px-4 py-2.5">
                <dt class="text-fg-muted">
                  Référence
                </dt><dd class="font-mono text-sm font-medium">
                  {{ ticket.reference }}
                </dd>
              </div>
              <div class="flex justify-between gap-4 px-4 py-2.5">
                <dt class="text-fg-muted">
                  Créé
                </dt><dd class="text-right text-sm">
                  {{ formatDateTime(ticket.createdAt) }}<br><span class="text-fg-muted">par {{ ticket.createdBy.name }}</span>
                </dd>
              </div>
            </dl>
          </BaseCard>

          <BaseCard padding="none">
            <div class="px-4 pt-4">
              <h2 class="section-title">
                Passages à l'entrée
              </h2>
              <div class="mt-3 grid grid-cols-2 gap-2">
                <div class="rounded-lg bg-surface-2 px-3 py-2.5">
                  <p class="text-xl font-semibold tabular">
                    {{ ticket.entryCount }}
                  </p><p class="text-xs text-fg-muted">
                    entrée{{ ticket.entryCount > 1 ? "s" : "" }}
                  </p>
                </div>
                <div class="rounded-lg bg-surface-2 px-3 py-2.5">
                  <p class="text-xl font-semibold tabular">
                    {{ ticket.scanCount }}
                  </p><p class="text-xs text-fg-muted">
                    scan{{ ticket.scanCount > 1 ? "s" : "" }}
                  </p>
                </div>
              </div>
            </div>
            <ul
              v-if="scans.length"
              class="mt-3 divide-y divide-line border-t border-line text-sm"
            >
              <li
                v-for="scan in scans"
                :key="scan.id"
                class="flex items-start justify-between gap-3 px-4 py-2.5"
              >
                <div class="min-w-0">
                  <p class="font-medium">
                    {{ formatDateTime(scan.at) }}<span
                      v-if="scan.gate"
                      class="font-normal text-fg-muted"
                    > · porte {{ scan.gate }}</span>
                  </p>
                  <p class="truncate text-fg-muted">
                    {{ scanResultLabel(scan.result) }} · {{ scan.agentName }}
                  </p>
                  <p
                    v-if="scan.note"
                    class="mt-0.5 text-xs text-fg-subtle"
                  >
                    « {{ scan.note }} »
                  </p>
                </div>
                <BaseBadge
                  :label="scanDecisionLabel(scan.decision)"
                  :tone="scan.decision === 'ACCEPTE' ? 'ok' : scan.decision === 'REFUSE' ? 'danger' : 'neutral'"
                />
              </li>
            </ul>
            <p
              v-else
              class="px-4 pb-4 pt-3 text-sm text-fg-muted"
            >
              Jamais scanné.
            </p>
          </BaseCard>

          <div
            v-if="canRegenerate || (canEdit && ticket.status === 'VALIDE')"
            class="flex flex-wrap gap-2 border-t border-line pt-4"
          >
            <BaseButton
              v-if="canRegenerate"
              size="sm"
              variant="secondary"
              @click="regenerateOpen = true"
            >
              <RefreshCw :size="15" />Régénérer le QR
            </BaseButton>
            <BaseButton
              v-if="canEdit && ticket.status === 'VALIDE'"
              size="sm"
              variant="ghost"
              class="!text-danger-ink hover:!bg-danger-soft"
              @click="cancelOpen = true"
            >
              <Trash2 :size="15" />Annuler le billet
            </BaseButton>
          </div>
        </div>
      </div>
    </template>

    <ShareSheet
      v-if="ticket"
      v-model="sharing"
      :ticket="ticket"
      :canvas="ticketPreview?.canvas ?? null"
    />
    <BaseModal
      v-model="cancelOpen"
      title="Annuler le billet"
      description="Le QR ne permettra plus d'entrer. Cette action est irréversible."
    >
      <form
        class="space-y-4"
        @submit.prevent="cancel"
      >
        <BaseInput
          v-model="cancelReason"
          label="Motif"
          placeholder="Ex. : remboursé, doublon…"
          required
        />
        <BaseButton
          type="submit"
          variant="danger"
          block
          :loading="saving"
        >
          Confirmer l'annulation
        </BaseButton>
      </form>
    </BaseModal>
    <ConfirmDialog
      v-model="regenerateOpen"
      title="Régénérer le QR ?"
      message="L'ancien billet ne sera plus valable. Il faudra renvoyer le nouveau."
      confirm-label="Régénérer le QR"
      :loading="saving"
      @confirm="doRegenerate"
    />
  </div>
</template>
