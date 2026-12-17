<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { AsYouType, parsePhoneNumberFromString } from "libphonenumber-js";
import { z } from "zod";
import { IdCard, Users } from "lucide-vue-next";
import type { Ticket, TicketCategory } from "../../api/types";
import { formatPrice } from "../../lib/format";
import BaseButton from "../ui/BaseButton.vue";
import BaseInput from "../ui/BaseInput.vue";

export interface TicketFormValue {
  firstName: string;
  lastName: string;
  phone: string;
  categoryId?: string;
  secondFirstName?: string;
  secondLastName?: string;
  force: boolean;
}

const props = defineProps<{
  ticket?: Ticket;
  /** Classes de l'événement (création) ; en modification, la classe du billet ne change pas. */
  categories?: TicketCategory[];
  loading?: boolean;
  submitLabel?: string;
}>();
const emit = defineEmits<{
  submit: [value: TicketFormValue];
  cancel: [];
}>();

const firstName = ref(props.ticket?.firstName ?? "");
const lastName = ref(props.ticket?.lastName ?? "");
const phone = ref(props.ticket?.phone ?? "");
const secondFirstName = ref(props.ticket?.secondFirstName ?? "");
const secondLastName = ref(props.ticket?.secondLastName ?? "");
const categoryId = ref(props.ticket?.category.id ?? props.categories?.[0]?.id ?? "");
const error = ref("");
const selectedCategory = computed(() => props.categories?.find((category) => category.id === categoryId.value) ?? null);
/** Billet couple : une deuxième personne sur le même billet. */
const isCouple = computed(() => (props.ticket ? props.ticket.category.seats : selectedCategory.value?.seats) === 2);
const phonePreview = computed(() => {
  if (!phone.value) return "";
  const formatted = new AsYouType("CM").input(phone.value);
  const parsed = parsePhoneNumberFromString(phone.value, "CM");
  return parsed?.isValid() ? parsed.formatInternational() : formatted;
});
const phoneValid = computed(() => Boolean(parsePhoneNumberFromString(phone.value, "CM")?.isValid()));

watch(
  () => props.ticket,
  (ticket) => {
    firstName.value = ticket?.firstName ?? "";
    lastName.value = ticket?.lastName ?? "";
    phone.value = ticket?.phone ?? "";
    secondFirstName.value = ticket?.secondFirstName ?? "";
    secondLastName.value = ticket?.secondLastName ?? "";
  },
);
watch(
  () => props.categories,
  (categories) => {
    if (!props.ticket && !categories?.some((category) => category.id === categoryId.value)) {
      categoryId.value = categories?.[0]?.id ?? "";
    }
  },
);

function submit(force = false): void {
  error.value = "";
  const parsed = z.object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    phone: z.string().trim().min(1),
  }).safeParse({
    firstName: firstName.value,
    lastName: lastName.value,
    phone: phone.value,
  });
  if (!parsed.success) {
    error.value = "Renseignez le nom, le prénom et le téléphone.";
    return;
  }
  const phoneNumber = parsePhoneNumberFromString(parsed.data.phone, "CM");
  if (!phoneNumber?.isValid()) {
    error.value = "Numéro de téléphone invalide.";
    return;
  }
  if (isCouple.value && (!secondFirstName.value.trim() || !secondLastName.value.trim())) {
    error.value = "Billet couple : renseignez aussi le nom et le prénom de la deuxième personne.";
    return;
  }
  emit("submit", {
    ...parsed.data,
    phone: phoneNumber.number,
    ...(props.ticket ? {} : { categoryId: categoryId.value || undefined }),
    ...(isCouple.value ? { secondFirstName: secondFirstName.value.trim(), secondLastName: secondLastName.value.trim() } : {}),
    force,
  });
}

defineExpose({ submit });
</script>

<template>
  <form
    class="space-y-4"
    @submit.prevent="submit()"
  >
    <fieldset
      v-if="!ticket && categories && categories.length > 1"
      class="space-y-1.5"
    >
      <legend class="field-label mb-1.5">
        Classe du billet
      </legend>
      <div class="grid gap-2 sm:grid-cols-2">
        <label
          v-for="category in categories"
          :key="category.id"
          class="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition-colors"
          :class="categoryId === category.id ? 'border-primary bg-primary-soft' : 'border-line-strong hover:border-fg-subtle'"
        >
          <input
            v-model="categoryId"
            type="radio"
            name="ticket-category"
            :value="category.id"
            class="sr-only"
          >
          <span class="min-w-0 flex-1">
            <span
              class="block truncate font-semibold"
              :class="categoryId === category.id ? 'text-primary-ink' : 'text-fg'"
            >{{ category.name }}</span>
            <span class="flex items-center gap-1 text-xs text-fg-muted">
              <Users
                v-if="category.seats === 2"
                :size="12"
              />{{ category.seats === 2 ? "2 personnes · " : "" }}{{ formatPrice(category.price) }}
            </span>
          </span>
          <span
            class="grid h-5 w-5 shrink-0 place-items-center rounded-full border-2"
            :class="categoryId === category.id ? 'border-primary' : 'border-line-strong'"
            aria-hidden="true"
          ><span
            v-if="categoryId === category.id"
            class="h-2.5 w-2.5 rounded-full bg-primary"
          /></span>
        </label>
      </div>
    </fieldset>
    <p
      v-else-if="ticket"
      class="text-sm text-fg-muted"
    >
      Classe : <span class="font-medium text-fg">{{ ticket.category.name }}</span> · {{ formatPrice(ticket.price) }} (non modifiable)
    </p>
    <p
      v-if="!ticket"
      class="flex gap-3 rounded-lg bg-primary-soft p-3 text-sm text-primary-ink"
    >
      <IdCard
        :size="18"
        class="mt-0.5 shrink-0"
      />
      <span>Écrivez le nom et le prénom <strong class="font-semibold">exactement comme sur la pièce d'identité</strong> : l'agent les comparera à l'entrée.</span>
    </p>
    <BaseInput
      v-model="lastName"
      label="Nom"
      autocomplete="off"
      autocapitalize="characters"
      placeholder="MBARGA"
      required
      enterkeyhint="next"
    />
    <BaseInput
      v-model="firstName"
      label="Prénom"
      autocomplete="off"
      autocapitalize="words"
      placeholder="Jean-Paul"
      required
      enterkeyhint="next"
    />
    <div
      v-if="isCouple"
      class="space-y-4 rounded-lg border border-line p-3"
    >
      <p class="flex items-center gap-2 text-sm font-medium">
        <Users :size="16" />Deuxième personne (billet couple)
      </p>
      <BaseInput
        v-model="secondLastName"
        label="Nom"
        autocomplete="off"
        autocapitalize="characters"
        placeholder="FOTSO"
        required
        enterkeyhint="next"
      />
      <BaseInput
        v-model="secondFirstName"
        label="Prénom"
        autocomplete="off"
        autocapitalize="words"
        placeholder="Brenda"
        required
        enterkeyhint="next"
      />
    </div>
    <div>
      <BaseInput
        v-model="phone"
        label="Téléphone"
        type="tel"
        inputmode="tel"
        autocomplete="tel"
        placeholder="6 90 00 00 00"
        required
        enterkeyhint="done"
      />
      <p
        v-if="phonePreview"
        class="mt-1.5 text-sm tabular"
        :class="phoneValid ? 'text-ok-ink' : 'text-fg-muted'"
      >
        {{ phonePreview }}<span v-if="phoneValid"> ✓</span>
      </p>
    </div>
    <p
      v-if="error"
      class="rounded-lg bg-danger-soft px-3 py-2.5 text-sm text-danger-ink"
      role="alert"
    >
      {{ error }}
    </p>
    <div class="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
      <BaseButton
        v-if="ticket"
        variant="secondary"
        @click="emit('cancel')"
      >
        Annuler
      </BaseButton>
      <BaseButton
        type="submit"
        :size="ticket ? 'md' : 'lg'"
        :block="!ticket"
        :loading="loading"
      >
        {{ submitLabel ?? (ticket ? "Enregistrer" : "Créer le billet") }}
      </BaseButton>
    </div>
  </form>
</template>
