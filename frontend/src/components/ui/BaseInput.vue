<script setup lang="ts">
withDefaults(
  defineProps<{
    modelValue: string | number;
    label: string;
    type?: string;
    error?: string;
    hint?: string;
    inputmode?: "text" | "email" | "tel" | "numeric" | "decimal" | "search";
    autocomplete?: string;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    autocapitalize?: string;
    enterkeyhint?: "done" | "go" | "next" | "search" | "send";
    min?: number | string;
    max?: number | string;
  }>(),
  {
    type: "text",
    error: undefined,
    hint: undefined,
    inputmode: undefined,
    autocomplete: undefined,
    placeholder: undefined,
    autocapitalize: undefined,
    enterkeyhint: undefined,
    min: undefined,
    max: undefined,
  },
);
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
</script>

<template>
  <label class="block space-y-1.5">
    <span class="field-label">
      {{ label }}<span
        v-if="required"
        class="text-fg-subtle"
        aria-hidden="true"
      > *</span>
    </span>
    <input
      :value="modelValue"
      :type="type"
      :inputmode="inputmode"
      :autocomplete="autocomplete"
      :placeholder="placeholder"
      :disabled="disabled"
      :required="required"
      :autocapitalize="autocapitalize"
      :enterkeyhint="enterkeyhint"
      :min="min"
      :max="max"
      :aria-invalid="Boolean(error)"
      class="field"
      :class="error ? '!border-danger focus:!ring-danger/20' : ''"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    >
    <span
      v-if="error"
      class="block text-sm text-danger-ink"
      role="alert"
    >{{ error }}</span>
    <span
      v-else-if="hint"
      class="block text-xs text-fg-muted"
    >{{ hint }}</span>
  </label>
</template>
