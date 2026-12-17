<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { AsYouType, parsePhoneNumberFromString } from "libphonenumber-js";
import { z } from "zod";
import { IdCard } from "lucide-vue-next";
import type { Ticket } from "../../api/types";
import BaseButton from "../ui/BaseButton.vue";
import BaseInput from "../ui/BaseInput.vue";

const props = defineProps<{
  ticket?: Ticket;
  loading?: boolean;
  submitLabel?: string;
}>();
const emit = defineEmits<{
  submit: [value: { firstName: string; lastName: string; phone: string; force: boolean }];
  cancel: [];
}>();

const firstName = ref(props.ticket?.firstName ?? "");
const lastName = ref(props.ticket?.lastName ?? "");
const phone = ref(props.ticket?.phone ?? "");
const error = ref("");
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
  emit("submit", {
    ...parsed.data,
    phone: phoneNumber.number,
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
