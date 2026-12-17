<script setup lang="ts">
import BaseButton from "./BaseButton.vue";
import BaseModal from "./BaseModal.vue";

defineProps<{
  modelValue: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  confirm: [];
}>();
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :title="title"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <p class="mb-6 text-[0.9375rem] leading-relaxed text-fg-muted">
      {{ message }}
    </p>
    <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <BaseButton
        variant="secondary"
        @click="emit('update:modelValue', false)"
      >
        Annuler
      </BaseButton>
      <BaseButton
        :variant="danger ? 'danger' : 'primary'"
        :loading="loading"
        @click="emit('confirm')"
      >
        {{ confirmLabel ?? "Confirmer" }}
      </BaseButton>
    </div>
  </BaseModal>
</template>
