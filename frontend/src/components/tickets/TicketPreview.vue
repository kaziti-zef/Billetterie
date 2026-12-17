<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { renderTicket, type RenderableTemplate, type TicketRenderData } from "../../ticket-render/renderTicket";
import BaseModal from "../ui/BaseModal.vue";

const props = withDefaults(
  defineProps<{
    template: RenderableTemplate;
    data: TicketRenderData;
    enlargeable?: boolean;
  }>(),
  { enlargeable: true },
);
const canvas = ref<HTMLCanvasElement | null>(null);
const enlarged = ref(false);
const renderError = ref("");

function drawEnlarged(element: unknown): void {
  if (element instanceof HTMLCanvasElement) {
    void renderTicket(element, props.template, props.data);
    return;
  }
  if (
    typeof element === "object" &&
    element !== null &&
    "$el" in element &&
    element.$el instanceof HTMLCanvasElement
  ) {
    void renderTicket(element.$el, props.template, props.data);
  }
}

async function draw(): Promise<void> {
  if (!canvas.value) return;
  renderError.value = "";
  try {
    await renderTicket(canvas.value, props.template, props.data);
  } catch (error) {
    renderError.value = error instanceof Error ? error.message : "Aperçu indisponible.";
  }
}

onMounted(draw);
watch(() => [props.template, props.data], draw, { deep: true });

defineExpose({ canvas, redraw: draw });
</script>

<template>
  <div>
    <component
      :is="enlargeable ? 'button' : 'div'"
      class="block w-full overflow-hidden rounded-xl bg-surface shadow-pop ring-1 ring-black/5 transition-transform"
      :class="enlargeable ? 'hover:scale-[1.01] active:scale-[0.99]' : ''"
      :aria-label="enlargeable ? 'Agrandir l\'aperçu du billet' : undefined"
      @click="enlargeable && (enlarged = true)"
    >
      <canvas
        ref="canvas"
        class="block h-auto w-full"
      />
    </component>
    <p
      v-if="renderError"
      class="mt-2 text-sm text-danger-ink"
      role="status"
    >
      {{ renderError }}
    </p>
    <BaseModal
      v-if="enlargeable"
      v-model="enlarged"
      title="Aperçu du billet"
      wide
    >
      <canvas
        v-if="enlarged"
        :ref="drawEnlarged"
        class="mx-auto h-auto max-h-[75vh] w-auto max-w-full rounded-lg"
      />
    </BaseModal>
  </div>
</template>
