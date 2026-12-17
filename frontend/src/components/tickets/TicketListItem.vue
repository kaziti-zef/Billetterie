<script setup lang="ts">
import { RouterLink } from "vue-router";
import { ChevronRight } from "lucide-vue-next";
import type { Ticket } from "../../api/types";
import { formatDateTime, ticketStatusLabel, ticketStatusTone } from "../../lib/format";
import { formatPhone } from "../../lib/phone";
import BaseBadge from "../ui/BaseBadge.vue";

defineProps<{ ticket: Ticket; showCreator?: boolean }>();
</script>

<template>
  <RouterLink
    :to="`/billets/${ticket.id}`"
    class="group flex min-h-[68px] items-center gap-3 border-b border-line px-4 py-3 transition-colors last:border-b-0 hover:bg-surface-2/60"
  >
    <div class="min-w-0 flex-1">
      <p class="truncate">
        <span class="font-semibold uppercase tracking-[0.01em]">{{ ticket.lastName }}</span>
        <span class="ml-1.5 text-fg-muted">{{ ticket.firstName }}</span>
        <template v-if="ticket.secondLastName">
          <span class="mx-1 text-fg-subtle">&</span>
          <span class="font-semibold uppercase tracking-[0.01em]">{{ ticket.secondLastName }}</span>
          <span class="ml-1.5 text-fg-muted">{{ ticket.secondFirstName }}</span>
        </template>
      </p>
      <p class="mt-0.5 flex flex-wrap gap-x-2 truncate text-sm text-fg-muted">
        <span class="rounded bg-surface-2 px-1.5 text-xs font-medium leading-5 text-fg">{{ ticket.category.name }}</span>
        <span class="tabular">{{ formatPhone(ticket.phone) }}</span>
        <span class="font-mono text-xs leading-5 text-fg-subtle">{{ ticket.reference }}</span>
      </p>
      <p
        v-if="ticket.lastScan || showCreator"
        class="mt-0.5 truncate text-xs text-fg-subtle"
      >
        <span v-if="ticket.lastScan">Dernier scan {{ formatDateTime(ticket.lastScan.at) }}</span>
        <span v-if="ticket.lastScan && showCreator"> · </span>
        <span v-if="showCreator">par {{ ticket.createdBy.name }}</span>
      </p>
    </div>
    <BaseBadge
      :label="ticketStatusLabel(ticket)"
      :tone="ticketStatusTone(ticket)"
    />
    <ChevronRight
      class="shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5"
      :size="17"
    />
  </RouterLink>
</template>
