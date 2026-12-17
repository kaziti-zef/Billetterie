<script setup lang="ts">
import { computed } from "vue";
import { Plus, Ticket } from "lucide-vue-next";
import { buildThemeVariables } from "../../theme/eventTheme";

/**
 * Maquette miniature de l'écran gestionnaire, aux couleurs choisies.
 * Les variables CSS sont posées localement : seule la maquette change de thème.
 */
const props = withDefaults(defineProps<{ color: string | null; eventName: string; mode?: "light" | "dark" }>(), { mode: "light" });

const LIGHT_BASE = {
  "--canvas": "247 246 243",
  "--surface": "255 255 255",
  "--surface-2": "241 239 235",
  "--line": "230 227 221",
  "--fg": "26 25 23",
  "--fg-muted": "107 103 95",
  "--primary": "26 25 23",
  "--primary-fg": "255 255 255",
  "--primary-soft": "237 235 230",
  "--primary-ink": "26 25 23",
};
const DARK_BASE = {
  "--canvas": "18 17 16",
  "--surface": "27 26 24",
  "--surface-2": "37 35 33",
  "--line": "47 45 42",
  "--fg": "243 241 236",
  "--fg-muted": "169 164 153",
  "--primary": "243 241 236",
  "--primary-fg": "26 25 23",
  "--primary-soft": "42 40 37",
  "--primary-ink": "243 241 236",
};
const vars = computed(() => {
  const base = props.mode === "dark" ? DARK_BASE : LIGHT_BASE;
  if (!props.color) return base;
  const theme = buildThemeVariables(props.color);
  return { ...base, ...(props.mode === "dark" ? theme.dark : theme.light) };
});
</script>

<template>
  <div class="mx-auto w-full max-w-[230px] rounded-[26px] border-[5px] border-[#1A1917] bg-[#1A1917] shadow-pop">
    <div
      class="overflow-hidden rounded-[21px] bg-canvas"
      :style="vars"
    >
      <div class="flex items-center justify-between border-b border-line bg-surface px-3 py-2">
        <span class="flex items-center gap-1.5">
          <span class="grid h-4 w-4 place-items-center rounded bg-primary text-primary-fg"><Ticket :size="9" /></span>
          <span class="text-[9px] font-semibold text-fg">Billetterie</span>
        </span>
        <span class="max-w-[90px] truncate rounded-full bg-primary-soft px-1.5 py-0.5 text-[7px] font-semibold text-primary-ink">{{ eventName }}</span>
      </div>
      <div class="space-y-2 p-2.5">
        <div class="rounded-lg bg-primary p-2.5 text-primary-fg">
          <p class="text-[6px] font-semibold uppercase tracking-wider opacity-75">
            Ouvert
          </p>
          <p class="mt-0.5 truncate text-[11px] font-semibold leading-tight">
            {{ eventName }}
          </p>
          <p class="mt-2 text-[13px] font-semibold leading-none">
            42 <span class="text-[8px] font-normal opacity-80">billets</span>
          </p>
        </div>
        <div class="flex gap-1">
          <span class="rounded-full bg-primary px-1.5 py-0.5 text-[7px] font-medium text-primary-fg">Tous</span>
          <span class="rounded-full border border-line bg-surface px-1.5 py-0.5 text-[7px] text-fg-muted">Valides</span>
          <span class="rounded-full border border-line bg-surface px-1.5 py-0.5 text-[7px] text-fg-muted">Entrés</span>
        </div>
        <div class="divide-y divide-line rounded-lg border border-line bg-surface">
          <div
            v-for="name in ['MBARGA Jean-Paul', 'FOTSO Brenda', 'ETO\'O Christelle']"
            :key="name"
            class="flex items-center justify-between px-2 py-1.5"
          >
            <span class="text-[8px] font-semibold text-fg">{{ name }}</span>
            <span class="rounded-full bg-primary-soft px-1 text-[6px] font-medium text-primary-ink">Valide</span>
          </div>
        </div>
        <div class="flex justify-end pt-1">
          <span class="inline-flex items-center gap-0.5 rounded-full bg-primary px-2 py-1 text-[8px] font-semibold text-primary-fg shadow"><Plus :size="8" />Nouveau billet</span>
        </div>
      </div>
    </div>
  </div>
</template>
