<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Clipboard, Download, MessageCircle, Share2 } from "lucide-vue-next";
import type { Ticket } from "../../api/types";
import { formatDate } from "../../lib/format";
import { downloadPng, shareTicketFile } from "../../ticket-render/exportTicket";
import type { TicketRenderData } from "../../ticket-render/renderTicket";
import { useToast } from "../../composables/useToast";
import BaseButton from "../ui/BaseButton.vue";
import BaseModal from "../ui/BaseModal.vue";

const props = defineProps<{
  modelValue: boolean;
  ticket: Ticket;
  canvas: HTMLCanvasElement | null;
}>();
const emit = defineEmits<{ "update:modelValue": [value: boolean] }>();
const toast = useToast();
const busy = ref(false);
const message = ref("");
const canShareFiles = computed(() => {
  if (!props.canvas) return false;
  return "share" in navigator && "canShare" in navigator;
});
const whatsappUrl = computed(() => {
  const phone = props.ticket.phone.replace(/\D/g, "");
  return `https://wa.me/${phone}?text=${encodeURIComponent(message.value)}`;
});
const renderData = computed<TicketRenderData>(() => ({
  firstName: props.ticket.firstName,
  lastName: props.ticket.lastName,
  phone: props.ticket.phone,
  reference: props.ticket.reference,
  qrPayload: props.ticket.qrPayload ?? null,
  eventName: props.ticket.event.name,
  eventStartsAt: props.ticket.event.startsAt,
  eventLocation: props.ticket.event.location,
  cancelled: props.ticket.status === "ANNULE",
}));

watch(
  () => props.modelValue,
  (open) => {
    if (open) {
      const names = props.ticket.secondFirstName ? `${props.ticket.firstName} et ${props.ticket.secondFirstName}` : props.ticket.firstName;
      const what = props.ticket.secondFirstName ? "votre billet couple" : "votre billet";
      message.value = `Bonjour ${names}, voici ${what} pour ${props.ticket.event.name} le ${formatDate(props.ticket.event.startsAt)}. Présentez ce QR code et ${props.ticket.secondFirstName ? "vos pièces" : "votre pièce"} d'identité à l'entrée.`;
    }
  },
  { immediate: true },
);

async function share(): Promise<void> {
  if (!props.canvas) return;
  busy.value = true;
  try {
    const shared = await shareTicketFile(props.canvas, renderData.value, message.value);
    if (shared) emit("update:modelValue", false);
    else {
      await downloadPng(props.canvas, renderData.value);
      toast.info("Billet téléchargé. Vous pouvez le joindre à votre message.");
    }
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") return;
    toast.error(error instanceof Error ? error.message : "Partage impossible.");
  } finally {
    busy.value = false;
  }
}

async function copyMessage(): Promise<void> {
  try {
    await navigator.clipboard.writeText(message.value);
    toast.success("Message copié.");
  } catch {
    toast.error("Impossible de copier le message.");
  }
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Envoyer le billet"
    :description="`À ${ticket.firstName} ${ticket.lastName.toUpperCase()}`"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4">
      <label class="block space-y-1.5">
        <span class="field-label">Message</span>
        <textarea
          v-model="message"
          rows="4"
          class="field py-3 text-[0.9375rem] leading-relaxed"
        />
      </label>
      <BaseButton
        block
        size="lg"
        :loading="busy"
        @click="share"
      >
        <Share2 :size="18" />Partager l'image du billet
      </BaseButton>
      <p class="text-center text-xs text-fg-muted">
        Ouvre le menu de partage du téléphone (WhatsApp, SMS, email…).
      </p>
      <div
        v-if="!canShareFiles"
        class="grid gap-2 border-t border-line pt-4 sm:grid-cols-2"
      >
        <BaseButton
          variant="secondary"
          @click="copyMessage"
        >
          <Clipboard :size="17" />Copier le message
        </BaseButton>
        <a
          :href="whatsappUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex min-h-touch items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface px-4 text-[0.9375rem] font-medium text-fg transition-colors hover:bg-surface-2"
        >
          <MessageCircle :size="17" />Ouvrir WhatsApp
        </a>
        <BaseButton
          class="sm:col-span-2"
          variant="secondary"
          @click="props.canvas && downloadPng(props.canvas, renderData)"
        >
          <Download :size="17" />Télécharger l'image
        </BaseButton>
      </div>
    </div>
  </BaseModal>
</template>
