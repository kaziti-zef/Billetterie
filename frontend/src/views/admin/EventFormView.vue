<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { z } from "zod";
import { ArrowLeft } from "lucide-vue-next";
import { ApiError } from "../../api/client";
import { createEvent } from "../../api/events";
import { useToast } from "../../composables/useToast";
import BaseButton from "../../components/ui/BaseButton.vue";
import BaseCard from "../../components/ui/BaseCard.vue";
import BaseInput from "../../components/ui/BaseInput.vue";

const router = useRouter();
const toast = useToast();
const name = ref("");
const location = ref("");
const startsAt = ref("");
const endsAt = ref("");
const duplicateWindowMinutes = ref(3);
const maxEntries = ref("");
const loading = ref(false);
const error = ref("");

const formSchema = z.object({
  name: z.string().trim().min(1),
  startsAt: z.string().min(1),
  duplicateWindowMinutes: z.number().int().min(0).max(60),
  maxEntries: z.string(),
});

async function submit(): Promise<void> {
  error.value = "";
  const parsed = formSchema.safeParse({
    name: name.value,
    startsAt: startsAt.value,
    duplicateWindowMinutes: duplicateWindowMinutes.value,
    maxEntries: maxEntries.value,
  });
  if (!parsed.success) {
    error.value = "Vérifiez les champs obligatoires et la fenêtre anti-doublon (0 à 60 minutes).";
    return;
  }
  const start = new Date(startsAt.value);
  const end = endsAt.value ? new Date(endsAt.value) : null;
  if (Number.isNaN(start.getTime()) || (end && (Number.isNaN(end.getTime()) || end <= start))) {
    error.value = "La date de fin doit être postérieure à la date de début.";
    return;
  }
  const entries = maxEntries.value.trim() ? Number(maxEntries.value) : null;
  if (entries !== null && (!Number.isInteger(entries) || entries < 1)) {
    error.value = "Le nombre maximal d'entrées doit être un entier positif.";
    return;
  }
  loading.value = true;
  try {
    const event = await createEvent({
      name: name.value.trim(),
      location: location.value.trim() || null,
      startsAt: start.toISOString(),
      endsAt: end?.toISOString() ?? null,
      duplicateWindowMinutes: duplicateWindowMinutes.value,
      maxEntriesPerTicket: entries,
    });
    toast.success("Événement créé.");
    await router.replace(`/admin/evenements/${event.id}`);
  } catch (cause) {
    error.value = cause instanceof ApiError ? cause.message : "Impossible de créer l'événement.";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-xl">
    <button
      class="back-link"
      @click="router.push('/evenements')"
    >
      <ArrowLeft :size="16" />Événements
    </button>
    <h1 class="page-title mt-2">
      Nouvel événement
    </h1>
    <p class="mt-1 text-[0.9375rem] text-fg-muted">
      Il est créé en brouillon. Vous ajouterez ensuite le template du billet et l'équipe, puis vous l'ouvrirez.
    </p>
    <form
      class="mt-6 space-y-4"
      @submit.prevent="submit"
    >
      <BaseCard class="space-y-4">
        <BaseInput
          v-model="name"
          label="Nom de l'événement"
          placeholder="Soirée de gala"
          required
          autocomplete="off"
        />
        <BaseInput
          v-model="location"
          label="Lieu"
          placeholder="Douala, Akwa"
          autocomplete="off"
        />
        <div class="grid gap-4 sm:grid-cols-2">
          <BaseInput
            v-model="startsAt"
            label="Début"
            type="datetime-local"
            required
          />
          <BaseInput
            v-model="endsAt"
            label="Fin (optionnelle)"
            type="datetime-local"
          />
        </div>
      </BaseCard>
      <BaseCard class="space-y-4">
        <div>
          <h2 class="section-title">
            Contrôle à l'entrée
          </h2>
          <p class="mt-0.5 text-sm text-fg-muted">
            Ces règles s'appliquent à chaque scan.
          </p>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <BaseInput
            v-model.number="duplicateWindowMinutes"
            label="Anti-doublon (minutes)"
            type="number"
            inputmode="numeric"
            min="0"
            max="60"
            hint="Deux scans rapprochés = alerte rouge. 0 désactive."
          />
          <BaseInput
            v-model="maxEntries"
            label="Entrées max. par billet"
            type="number"
            inputmode="numeric"
            placeholder="Illimité"
            hint="Vide = ré-entrées illimitées."
          />
        </div>
      </BaseCard>
      <p
        v-if="error"
        class="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger-ink"
        role="alert"
      >
        {{ error }}
      </p>
      <BaseButton
        type="submit"
        size="lg"
        block
        :loading="loading"
      >
        Créer l'événement
      </BaseButton>
    </form>
  </div>
</template>
