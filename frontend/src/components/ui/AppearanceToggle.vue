<script setup lang="ts">
import { Moon, Sun } from "lucide-vue-next";
import { useAppearanceStore } from "../../stores/appearance";

withDefaults(defineProps<{ variant?: "icon" | "segmented" }>(), { variant: "icon" });
const appearance = useAppearanceStore();
</script>

<template>
  <button
    v-if="variant === 'icon'"
    type="button"
    class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
    :aria-label="appearance.mode === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre'"
    :title="appearance.mode === 'dark' ? 'Thème clair' : 'Thème sombre'"
    @click="appearance.toggle()"
  >
    <Sun
      v-if="appearance.mode === 'dark'"
      :size="17"
    />
    <Moon
      v-else
      :size="17"
    />
  </button>
  <div
    v-else
    class="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1"
    role="radiogroup"
    aria-label="Thème de l'application"
  >
    <button
      v-for="option in [{ value: 'light', label: 'Clair', icon: Sun }, { value: 'dark', label: 'Sombre', icon: Moon }] as const"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="appearance.mode === option.value"
      class="flex min-h-10 items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors"
      :class="appearance.mode === option.value ? 'bg-surface text-fg shadow-card' : 'text-fg-muted hover:text-fg'"
      @click="appearance.setMode(option.value)"
    >
      <component
        :is="option.icon"
        :size="16"
      />{{ option.label }}
    </button>
  </div>
</template>
