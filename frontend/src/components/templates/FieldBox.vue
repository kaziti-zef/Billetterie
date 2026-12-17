<script setup lang="ts">
import { computed } from "vue";
import type { LayoutField } from "../../ticket-render/layout.schema";

const props = defineProps<{
  field: LayoutField;
  scale: number;
  selected: boolean;
  label: string;
  /** Petit affichage : seule l'étiquette de la zone sélectionnée est visible. */
  compact?: boolean;
}>();
const emit = defineEmits<{
  select: [];
  dragStart: [event: PointerEvent, mode: "move" | "resize"];
}>();

const style = computed(() => ({
  left: `${props.field.x * props.scale}px`,
  top: `${props.field.y * props.scale}px`,
  width: `${("size" in props.field ? props.field.size : props.field.width) * props.scale}px`,
  height: `${("size" in props.field ? props.field.size : props.field.height) * props.scale}px`,
}));
</script>

<template>
  <!-- Couleurs fixes (blanc/noir/orange) pour rester visibles sur n'importe quel visuel. -->
  <div
    class="absolute cursor-move touch-none select-none transition-[background-color] duration-100"
    :class="selected
      ? 'z-10 bg-[#FF5A1F]/15 outline outline-2 outline-[#FF5A1F]'
      : 'bg-white/10 outline-dashed outline-[1.5px] outline-white [box-shadow:0_0_0_1px_rgba(0,0,0,0.55)] hover:bg-white/20'"
    :style="style"
    role="button"
    tabindex="0"
    :aria-label="`${label}, champ du billet`"
    :aria-pressed="selected"
    @click.stop="emit('select')"
    @keydown.enter.stop="emit('select')"
    @pointerdown.stop.prevent="(event) => { emit('select'); emit('dragStart', event, 'move'); }"
  >
    <span
      v-if="selected || !compact"
      class="pointer-events-none absolute -top-6 left-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold leading-4"
      :class="selected ? 'bg-[#FF5A1F] text-white' : 'bg-black/75 text-white'"
    >{{ label }}</span>
    <button
      v-if="selected"
      class="absolute -bottom-3 -right-3 grid h-6 w-6 cursor-nwse-resize touch-none place-items-center"
      type="button"
      :aria-label="`Redimensionner ${label}`"
      @pointerdown.stop.prevent="emit('dragStart', $event, 'resize')"
    >
      <span class="h-3.5 w-3.5 rounded-sm border-2 border-white bg-[#FF5A1F] shadow" />
    </button>
  </div>
</template>
