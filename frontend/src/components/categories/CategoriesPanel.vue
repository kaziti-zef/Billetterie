<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { ImageUp, Pencil, Plus, Trash2, Users } from "lucide-vue-next";
import { ApiError } from "../../api/client";
import { createCategory, deleteCategory, updateCategory } from "../../api/categories";
import { deleteTemplate } from "../../api/templates";
import type { Event, TicketCategory } from "../../api/types";
import { useToast } from "../../composables/useToast";
import { formatPrice } from "../../lib/format";
import { defaultTemplate } from "../../ticket-render/defaultTemplate";
import { loadRenderableTemplate } from "../../ticket-render/loadTemplate";
import type { RenderableTemplate, TicketRenderData } from "../../ticket-render/renderTicket";
import { analyzeImage } from "../../theme/palette";
import ThemePreview from "../templates/ThemePreview.vue";
import TicketPreview from "../tickets/TicketPreview.vue";
import BaseButton from "../ui/BaseButton.vue";
import BaseInput from "../ui/BaseInput.vue";
import BaseModal from "../ui/BaseModal.vue";
import ConfirmDialog from "../ui/ConfirmDialog.vue";

/**
 * Onglet « Classes de billets » de la fiche admin : une classe = un nom, un prix,
 * 1 ou 2 personnes, et son propre template.
 */
const props = defineProps<{ event: Event; categories: TicketCategory[] }>();
const emit = defineEmits<{ changed: [] }>();
const router = useRouter();
const toast = useToast();

const previews = ref<Record<string, RenderableTemplate>>({});
const formOpen = ref(false);
const editing = ref<TicketCategory | null>(null);
const name = ref("");
const price = ref("0");
const seats = ref<1 | 2>(1);
const saving = ref(false);
const toDelete = ref<TicketCategory | null>(null);
const templateToDelete = ref<TicketCategory | null>(null);

const firstWithTemplate = computed(() => props.categories.find((category) => category.hasTemplate) ?? null);
const interfaceColor = computed(() => {
  const category = firstWithTemplate.value;
  const template = category ? previews.value[category.id] : undefined;
  if (!template || template.isDefault) return null;
  return template.layout.theme?.primary ?? (template.background ? analyzeImage(template.background).accent : null);
});

function sampleData(category: TicketCategory): TicketRenderData {
  return {
    firstName: "Jean-Paul",
    lastName: "MBARGA",
    phone: "+237690000000",
    secondFirstName: category.seats === 2 ? "Brenda" : null,
    secondLastName: category.seats === 2 ? "FOTSO" : null,
    categoryName: category.name,
    price: category.price,
    reference: "BLT-7K3Q-9XPA",
    qrPayload: "BLT1:billet-test-qr",
    eventName: props.event.name,
    eventStartsAt: props.event.startsAt,
    eventLocation: props.event.location,
    cancelled: false,
  };
}

async function loadPreviews(): Promise<void> {
  const entries = await Promise.all(
    props.categories.map(async (category) => {
      try {
        const template = category.hasTemplate ? await loadRenderableTemplate(props.event.id, category.id) : defaultTemplate;
        return [category.id, template] as const;
      } catch {
        return [category.id, defaultTemplate] as const;
      }
    }),
  );
  previews.value = Object.fromEntries(entries);
}

function openCreate(): void {
  editing.value = null;
  name.value = props.categories.length === 1 ? "VIP" : "";
  price.value = "0";
  seats.value = 1;
  formOpen.value = true;
}

function openEdit(category: TicketCategory): void {
  editing.value = category;
  name.value = category.name;
  price.value = String(category.price);
  seats.value = category.seats;
  formOpen.value = true;
}

async function save(): Promise<void> {
  const parsedPrice = Number(price.value.replace(/\s/g, ""));
  if (!name.value.trim()) {
    toast.error("Donnez un nom à la classe.");
    return;
  }
  if (!Number.isInteger(parsedPrice) || parsedPrice < 0) {
    toast.error("Le prix doit être un nombre entier de francs CFA (0 = gratuit).");
    return;
  }
  saving.value = true;
  try {
    const input = { name: name.value.trim(), price: parsedPrice, seats: seats.value };
    if (editing.value) await updateCategory(props.event.id, editing.value.id, input);
    else await createCategory(props.event.id, input);
    formOpen.value = false;
    toast.success(editing.value ? "Classe modifiée." : "Classe ajoutée.");
    emit("changed");
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Enregistrement impossible.");
  } finally {
    saving.value = false;
  }
}

async function confirmDelete(): Promise<void> {
  if (!toDelete.value) return;
  saving.value = true;
  try {
    await deleteCategory(props.event.id, toDelete.value.id);
    toDelete.value = null;
    toast.success("Classe supprimée.");
    emit("changed");
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Suppression impossible.");
  } finally {
    saving.value = false;
  }
}

async function confirmDeleteTemplate(): Promise<void> {
  if (!templateToDelete.value) return;
  saving.value = true;
  try {
    await deleteTemplate(props.event.id, templateToDelete.value.id);
    templateToDelete.value = null;
    toast.success("Template supprimé : cette classe utilise le modèle par défaut.");
    emit("changed");
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Suppression impossible.");
  } finally {
    saving.value = false;
  }
}

function openEditor(category: TicketCategory): void {
  void router.push(`/admin/evenements/${props.event.id}/classes/${category.id}/template`);
}

watch(() => props.categories, () => void loadPreviews(), { immediate: true, deep: true });
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <p class="max-w-xl text-sm text-fg-muted">
        Chaque classe a son prix et son propre visuel de billet. Le prix est fixé ici ; chaque billet garde le prix de sa classe au moment de sa création.
      </p>
      <BaseButton @click="openCreate">
        <Plus :size="17" />Ajouter une classe
      </BaseButton>
    </div>

    <ul class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <li
        v-for="category in categories"
        :key="category.id"
        class="flex flex-col rounded-xl border border-line bg-surface p-4 shadow-card"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="truncate text-lg font-semibold tracking-[-0.01em]">
              {{ category.name }}
            </p>
            <p class="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-fg-muted">
              <span class="font-medium text-fg tabular">{{ formatPrice(category.price) }}</span>
              <span class="inline-flex items-center gap-1"><Users :size="13" />{{ category.seats === 2 ? "2 personnes (couple)" : "1 personne" }}</span>
            </p>
            <p class="mt-0.5 text-xs text-fg-subtle tabular">
              {{ category.ticketCount ?? 0 }} billet{{ (category.ticketCount ?? 0) > 1 ? "s" : "" }}
            </p>
          </div>
          <div class="flex shrink-0">
            <BaseButton
              size="sm"
              variant="ghost"
              :aria-label="`Modifier la classe ${category.name}`"
              @click="openEdit(category)"
            >
              <Pencil :size="15" />
            </BaseButton>
            <BaseButton
              size="sm"
              variant="ghost"
              class="hover:!bg-danger-soft hover:!text-danger-ink"
              :aria-label="`Supprimer la classe ${category.name}`"
              :disabled="categories.length <= 1 || (category.ticketCount ?? 0) > 0"
              :title="(category.ticketCount ?? 0) > 0 ? 'Des billets existent dans cette classe' : categories.length <= 1 ? 'Il faut au moins une classe' : ''"
              @click="toDelete = category"
            >
              <Trash2 :size="15" />
            </BaseButton>
          </div>
        </div>

        <div class="mx-auto mt-4 w-full max-w-[220px]">
          <TicketPreview
            v-if="previews[category.id]"
            :template="previews[category.id]"
            :data="sampleData(category)"
          />
          <div
            v-else
            class="aspect-[2/3] animate-pulse rounded-xl bg-surface-2"
          />
        </div>
        <p
          class="mt-2 text-center text-xs"
          :class="category.hasTemplate ? 'text-fg-subtle' : 'text-warn-ink'"
        >
          {{ category.hasTemplate ? "Visuel personnalisé" : "Modèle par défaut — ajoutez votre visuel" }}
        </p>

        <div class="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
          <BaseButton
            class="flex-1"
            size="sm"
            :variant="category.hasTemplate ? 'secondary' : 'primary'"
            @click="openEditor(category)"
          >
            <Pencil
              v-if="category.hasTemplate"
              :size="15"
            />
            <ImageUp
              v-else
              :size="15"
            />
            {{ category.hasTemplate ? "Modifier le template" : "Créer le template" }}
          </BaseButton>
          <BaseButton
            v-if="category.hasTemplate"
            size="sm"
            variant="ghost"
            class="!text-danger-ink hover:!bg-danger-soft"
            @click="templateToDelete = category"
          >
            Retirer
          </BaseButton>
        </div>
      </li>
    </ul>

    <div class="grid items-center gap-6 rounded-xl border border-line bg-surface p-5 sm:grid-cols-[minmax(0,1fr)_230px]">
      <div>
        <h3 class="section-title">
          Couleur de l'application
        </h3>
        <p class="mt-1 text-sm leading-relaxed text-fg-muted">
          Les gestionnaires et les agents voient l'application à la couleur du template de la première classe
          <template v-if="firstWithTemplate">
            (« {{ firstWithTemplate.name }} »)
          </template>, en clair ou en sombre selon leur choix.
        </p>
        <p class="mt-4 inline-flex items-center gap-2.5 rounded-full border border-line py-1 pl-1 pr-3 text-sm">
          <span
            class="h-6 w-6 rounded-full ring-1 ring-black/10"
            :style="{ background: interfaceColor ?? '#1A1917' }"
          />
          <span class="font-mono">{{ interfaceColor ?? "Neutre" }}</span>
        </p>
      </div>
      <ThemePreview
        :color="interfaceColor"
        :event-name="event.name"
      />
    </div>

    <BaseModal
      v-model="formOpen"
      :title="editing ? `Modifier « ${editing.name} »` : 'Nouvelle classe de billet'"
      description="Ex. Standard, VIP, Couple. Le visuel se crée ensuite avec « Créer le template »."
    >
      <form
        class="space-y-4"
        @submit.prevent="save"
      >
        <BaseInput
          v-model="name"
          label="Nom de la classe"
          placeholder="VIP"
          required
        />
        <BaseInput
          v-model="price"
          label="Prix (FCFA)"
          type="number"
          inputmode="numeric"
          min="0"
          hint="0 = gratuit. Un changement de prix ne touche pas les billets déjà créés."
          required
        />
        <fieldset>
          <legend class="field-label mb-1.5">
            Personnes par billet
          </legend>
          <div class="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1">
            <button
              v-for="option in [{ value: 1, label: '1 personne' }, { value: 2, label: '2 personnes (couple)' }] as const"
              :key="option.value"
              type="button"
              class="min-h-10 rounded-md text-sm font-medium transition-colors disabled:opacity-50"
              :class="seats === option.value ? 'bg-surface text-fg shadow-card' : 'text-fg-muted hover:text-fg'"
              :disabled="Boolean(editing && (editing.ticketCount ?? 0) > 0 && editing.seats !== option.value)"
              :aria-pressed="seats === option.value"
              @click="seats = option.value"
            >
              {{ option.label }}
            </button>
          </div>
          <p class="mt-1.5 text-xs text-fg-muted">
            {{ seats === 2 ? "Un seul QR et les deux noms sur le billet ; « Laisser entrer » fait entrer les deux." : "Un billet nominatif par personne." }}
          </p>
        </fieldset>
        <BaseButton
          type="submit"
          block
          :loading="saving"
        >
          {{ editing ? "Enregistrer" : "Ajouter la classe" }}
        </BaseButton>
      </form>
    </BaseModal>

    <ConfirmDialog
      :model-value="Boolean(toDelete)"
      title="Supprimer cette classe ?"
      :message="toDelete ? `La classe « ${toDelete.name} » et son template seront supprimés.` : ''"
      confirm-label="Supprimer"
      danger
      :loading="saving"
      @update:model-value="toDelete = null"
      @confirm="confirmDelete"
    />
    <ConfirmDialog
      :model-value="Boolean(templateToDelete)"
      title="Retirer le template ?"
      :message="templateToDelete ? `La classe « ${templateToDelete.name} » utilisera de nouveau le billet par défaut.` : ''"
      confirm-label="Retirer"
      danger
      :loading="saving"
      @update:model-value="templateToDelete = null"
      @confirm="confirmDeleteTemplate"
    />
  </div>
</template>
