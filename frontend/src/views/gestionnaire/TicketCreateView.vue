<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ArrowLeft } from "lucide-vue-next";
import { ApiError } from "../../api/client";
import { createTicket } from "../../api/tickets";
import { getEvent } from "../../api/events";
import type { Event } from "../../api/types";
import { useToast } from "../../composables/useToast";
import TicketForm, { type TicketFormValue } from "../../components/tickets/TicketForm.vue";
import { listCategories } from "../../api/categories";
import type { TicketCategory } from "../../api/types";
import BaseCard from "../../components/ui/BaseCard.vue";
import BaseSpinner from "../../components/ui/BaseSpinner.vue";
import ConfirmDialog from "../../components/ui/ConfirmDialog.vue";

const route = useRoute();
const router = useRouter();
const toast = useToast();
const eventId = String(route.params.eventId);
const event = ref<Event | null>(null);
const loading = ref(true);
const saving = ref(false);
const duplicateOpen = ref(false);
const duplicateMessage = ref("");
const categories = ref<TicketCategory[]>([]);
const pending = ref<Omit<TicketFormValue, "force"> | null>(null);

async function submit(input: TicketFormValue): Promise<void> {
  const { force, ...values } = input;
  if (!force) pending.value = values;
  saving.value = true;
  try {
    const ticket = await createTicket(eventId, input);
    await router.replace(`/billets/${ticket.id}?nouveau=1`);
  } catch (error) {
    if (error instanceof ApiError && error.code === "DUPLICATE_TICKET" && !force) {
      const details = error.details as unknown as { existingReference?: string | null; otherCreator?: boolean } | undefined;
      const reference = details && !Array.isArray(details) ? details.existingReference : null;
      duplicateMessage.value = reference
        ? `Un billet existe déjà pour cette personne (réf. ${reference}). Créer quand même ?`
        : "Un billet existe déjà pour cette personne (créé par un autre gestionnaire). Créer quand même ?";
      duplicateOpen.value = true;
    } else {
      toast.error(error instanceof ApiError ? error.message : "Impossible de créer le billet.");
    }
  } finally {
    saving.value = false;
  }
}

async function forceCreate(): Promise<void> {
  if (!pending.value) return;
  duplicateOpen.value = false;
  await submit({ ...pending.value, force: true });
}

onMounted(async () => {
  try {
    const [eventData, categoryData] = await Promise.all([getEvent(eventId), listCategories(eventId)]);
    event.value = eventData;
    categories.value = categoryData;
    if (event.value.status !== "OUVERT") {
      toast.info("La création de billets est réservée aux événements ouverts.");
      await router.replace(`/evenements/${eventId}/billets`);
    }
  } catch {
    toast.error("Événement introuvable.");
    await router.replace("/evenements");
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="mx-auto max-w-lg">
    <button
      class="back-link"
      @click="router.push(`/evenements/${eventId}/billets`)"
    >
      <ArrowLeft :size="16" />Billets
    </button>
    <header class="mt-2">
      <p class="eyebrow !text-primary-ink">
        {{ event?.name ?? "Événement" }}
      </p>
      <h1 class="page-title mt-1">
        Nouveau billet
      </h1>
    </header>
    <BaseSpinner v-if="loading" />
    <BaseCard
      v-else
      class="mt-6"
    >
      <TicketForm
        :categories="categories"
        :loading="saving"
        @submit="submit"
      />
    </BaseCard>
    <ConfirmDialog
      v-model="duplicateOpen"
      title="Billet similaire trouvé"
      :message="duplicateMessage"
      confirm-label="Créer quand même"
      @confirm="forceCreate"
    />
  </div>
</template>
