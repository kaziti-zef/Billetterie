<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";

defineProps<{
  modelValue: string;
  label: string;
  options: { value: string; label: string }[];
  error?: string;
  disabled?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
</script>

<template>
  <label class="block space-y-1.5">
    <span class="field-label">{{ label }}</span>
    <span class="relative block">
      <select
        :value="modelValue"
        :disabled="disabled"
        :aria-invalid="Boolean(error)"
        class="field appearance-none pr-10"
        :class="error ? '!border-danger' : ''"
        @change="emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
      >
        <option
          v-for="option in options"
          :key="option.value"
          :value="option.value"
        >
          {{ option.label }}
        </option>
      </select>
      <ChevronDown
        class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted"
        :size="17"
        aria-hidden="true"
      />
    </span>
    <span
      v-if="error"
      class="block text-sm text-danger-ink"
      role="alert"
    >{{ error }}</span>
  </label>
</template>
