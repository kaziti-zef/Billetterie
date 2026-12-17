<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ImageUp,
  MapPin,
  Palette,
  Pencil,
  Plus,
  ScanLine,
  Trash2,
  UserRound,
  Users,
} from "lucide-vue-next";
import { ApiError } from "../../api/client";
import {
  addAssignments,
  getEvent,
  getStats,
  listAssignments,
  listEventScans,
  removeAssignment,
  setEventStatus,
  updateEvent,
  type Assignment,
  type EventStats,
} from "../../api/events";
import { listTickets } from "../../api/tickets";
import { listUsers, type UserRecord } from "../../api/users";
import { deleteTemplate, getTemplate, type TemplateData } from "../../api/templates";
import type { Event, ScanResult, ScanLog, Ticket } from "../../api/types";
import { useToast } from "../../composables/useToast";
import { formatDateTime, eventStatusLabel, eventStatusTone, scanDecisionLabel, scanResultLabel } from "../../lib/format";
import { loadRenderableTemplate } from "../../ticket-render/loadTemplate";
import { defaultTemplate } from "../../ticket-render/defaultTemplate";
import type { RenderableTemplate, TicketRenderData } from "../../ticket-render/renderTicket";
import { analyzeImage } from "../../theme/palette";
import ThemePreview from "../../components/templates/ThemePreview.vue";
import TicketPreview from "../../components/tickets/TicketPreview.vue";
import TicketListItem from "../../components/tickets/TicketListItem.vue";
import BaseBadge from "../../components/ui/BaseBadge.vue";
import BaseButton from "../../components/ui/BaseButton.vue";
import BaseCard from "../../components/ui/BaseCard.vue";
import BaseEmpty from "../../components/ui/BaseEmpty.vue";
import BaseInput from "../../components/ui/BaseInput.vue";
import BaseSelect from "../../components/ui/BaseSelect.vue";
import BaseSpinner from "../../components/ui/BaseSpinner.vue";
import BaseModal from "../../components/ui/BaseModal.vue";
import ConfirmDialog from "../../components/ui/ConfirmDialog.vue";

type Tab = "resume" | "template" | "equipe" | "billets" | "scans";
const tabs: { key: Tab; label: string }[] = [
  { key: "resume", label: "Résumé" },
  { key: "template", label: "Template du billet" },
  { key: "equipe", label: "Équipe" },
  { key: "billets", label: "Billets" },
  { key: "scans", label: "Scans" },
];
const route = useRoute();
const router = useRouter();
const toast = useToast();
const eventId = computed(() => String(route.params.eventId));
const event = ref<Event | null>(null);
const stats = ref<EventStats | null>(null);
const assignments = ref<Assignment[]>([]);
const users = ref<UserRecord[]>([]);
const templateInfo = ref<TemplateData | null>(null);
const templatePreview = ref<RenderableTemplate>(defaultTemplate);
const ticketRows = ref<Ticket[]>([]);
const ticketsTotal = ref(0);
const scanRows = ref<ScanLog[]>([]);
const scansTotal = ref(0);
const initialTab = tabs.find((tab) => tab.key === route.query.onglet)?.key ?? "resume";
const activeTab = ref<Tab>(initialTab);
const loading = ref(true);
const saving = ref(false);
const error = ref(false);
const statusToSet = ref<Event["status"] | null>(null);
const assignmentOpen = ref(false);
const selectedUserIds = ref<string[]>([]);
const removeUser = ref<Assignment | null>(null);
const deleteTemplateOpen = ref(false);
const editOpen = ref(false);
const editName = ref("");
const editLocation = ref("");
const editStartsAt = ref("");
const editEndsAt = ref("");
const editDuplicate = ref(3);
const editMaxEntries = ref("");
const ticketPage = ref(1);
const scanPage = ref(1);
const scanResult = ref("");
const scanDecision = ref("");
const scanAgentId = ref("");
const loadingMoreTickets = ref(false);

const assignedIds = computed(() => new Set(assignments.value.map((assignment) => assignment.user.id)));
const availableUsers = computed(() => users.value.filter((user) =>
  user.isActive &&
  user.role !== "SUPER_ADMIN" &&
  !assignedIds.value.has(user.id),
));
const agents = computed(() => assignments.value.filter((assignment) => assignment.user.role === "AGENT"));
const managerAssignments = computed(() => assignments.value.filter((assignment) => assignment.user.role === "GESTIONNAIRE"));
const scanFilters = computed(() => ({
  page: scanPage.value,
  pageSize: 20,
  result: scanResult.value || undefined,
  decision: scanDecision.value || undefined,
  scannedById: scanAgentId.value || undefined,
}));
const sampleData = computed<TicketRenderData>(() => ({
  firstName: "Jean-Paul",
  lastName: "MBARGA",
  phone: "+237690000000",
  reference: "BLT-7K3Q-9XPA",
  qrPayload: "BLT1:billet-test-qr",
  eventName: event.value?.name ?? "Soirée X",
  eventStartsAt: event.value?.startsAt ?? new Date().toISOString(),
  eventLocation: event.value?.location ?? null,
  cancelled: false,
}));
const statusAction = computed(() => {
  if (!event.value) return null;
  const action: Partial<Record<Event["status"], { status: Event["status"]; label: string }>> = {
    BROUILLON: { status: "OUVERT", label: "Ouvrir l'événement" },
    OUVERT: { status: "CLOTURE", label: "Clôturer" },
    CLOTURE: { status: "OUVERT", label: "Rouvrir" },
  };
  return action[event.value.status] ?? null;
});
const interfaceColor = computed(() => {
  if (!templateInfo.value) return null;
  if (templateInfo.value.layout.theme?.primary) return templateInfo.value.layout.theme.primary;
  return templatePreview.value.background ? analyzeImage(templatePreview.value.background).accent : null;
});
const preparation = computed(() => [
  {
    key: "template",
    title: "Billet aux couleurs de l'événement",
    detail: templateInfo.value ? "Visuel personnalisé en place." : "Importez le visuel du billet : il donne aussi ses couleurs à l'application.",
    done: Boolean(templateInfo.value),
    action: templateInfo.value ? null : { label: "Créer le template", run: () => void router.push(`/admin/evenements/${eventId.value}/template`) },
    icon: Palette,
  },
  {
    key: "managers",
    title: "Gestionnaires affectés",
    detail: managerAssignments.value.length ? `${managerAssignments.value.length} gestionnaire${managerAssignments.value.length > 1 ? "s" : ""}` : "Personne ne peut encore créer de billets.",
    done: managerAssignments.value.length > 0,
    action: managerAssignments.value.length ? null : { label: "Affecter", run: () => { assignmentOpen.value = true; } },
    icon: Users,
  },
  {
    key: "agents",
    title: "Agents d'accueil affectés",
    detail: agents.value.length ? `${agents.value.length} agent${agents.value.length > 1 ? "s" : ""}` : "Personne ne peut encore scanner à l'entrée.",
    done: agents.value.length > 0,
    action: agents.value.length ? null : { label: "Affecter", run: () => { assignmentOpen.value = true; } },
    icon: ScanLine,
  },
  {
    key: "open",
    title: "Événement ouvert",
    detail: event.value?.status === "OUVERT" ? "Billets et scans autorisés." : "Ouvrez-le pour créer des billets et scanner.",
    done: event.value?.status === "OUVERT",
    action: event.value?.status === "BROUILLON" ? { label: "Ouvrir", run: () => { statusToSet.value = "OUVERT"; } } : null,
    icon: CalendarDays,
  },
]);
const preparationDone = computed(() => preparation.value.filter((item) => item.done).length);

function localDateTime(value: string): string {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = false;
  try {
    const [eventData, statData, teamData, usersData, ticketData, scanData, templateData] = await Promise.all([
      getEvent(eventId.value),
      getStats(eventId.value),
      listAssignments(eventId.value),
      listUsers({ page: 1, pageSize: 100 }),
      listTickets(eventId.value, { page: 1, pageSize: 20 }),
      listEventScans(eventId.value, { page: 1, pageSize: 20 }),
      getTemplate(eventId.value),
    ]);
    event.value = eventData;
    stats.value = statData;
    assignments.value = teamData;
    users.value = usersData.data;
    ticketRows.value = ticketData.data;
    ticketsTotal.value = ticketData.pagination.total;
    scanRows.value = scanData.data;
    scansTotal.value = scanData.pagination.total;
    templateInfo.value = templateData;
    templatePreview.value = templateData
      ? await loadRenderableTemplate(eventId.value)
      : defaultTemplate;
  } catch (cause) {
    error.value = true;
    toast.error(cause instanceof ApiError ? cause.message : "Impossible de charger l'événement.");
  } finally {
    loading.value = false;
  }
}

async function updateStatus(): Promise<void> {
  if (!statusToSet.value || !event.value) return;
  saving.value = true;
  try {
    event.value = await setEventStatus(event.value.id, statusToSet.value);
    toast.success(`Événement ${eventStatusLabel(event.value.status).toLowerCase()}.`);
    statusToSet.value = null;
  } catch (cause) {
    toast.error(cause instanceof ApiError ? cause.message : "Impossible de modifier le statut.");
  } finally {
    saving.value = false;
  }
}

function openEdit(): void {
  if (!event.value) return;
  editName.value = event.value.name;
  editLocation.value = event.value.location ?? "";
  editStartsAt.value = localDateTime(event.value.startsAt);
  editEndsAt.value = event.value.endsAt ? localDateTime(event.value.endsAt) : "";
  editDuplicate.value = event.value.duplicateWindowMinutes;
  editMaxEntries.value = event.value.maxEntriesPerTicket?.toString() ?? "";
  editOpen.value = true;
}

async function saveEvent(): Promise<void> {
  if (!event.value) return;
  const startsAt = new Date(editStartsAt.value);
  const endsAt = editEndsAt.value ? new Date(editEndsAt.value) : null;
  const maxEntries = editMaxEntries.value.trim() ? Number(editMaxEntries.value) : null;
  if (!editName.value.trim() || Number.isNaN(startsAt.getTime()) || (endsAt && endsAt <= startsAt)) {
    toast.error("Vérifiez le nom et les dates de l'événement.");
    return;
  }
  if (!Number.isInteger(editDuplicate.value) || editDuplicate.value < 0 || editDuplicate.value > 60) {
    toast.error("La fenêtre anti-doublon doit être comprise entre 0 et 60 minutes.");
    return;
  }
  if (maxEntries !== null && (!Number.isInteger(maxEntries) || maxEntries < 1)) {
    toast.error("Le nombre maximal d'entrées doit être un entier positif.");
    return;
  }
  saving.value = true;
  try {
    event.value = await updateEvent(event.value.id, {
      name: editName.value.trim(),
      location: editLocation.value.trim() || null,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt?.toISOString() ?? null,
      duplicateWindowMinutes: editDuplicate.value,
      maxEntriesPerTicket: maxEntries,
    });
    editOpen.value = false;
    toast.success("Événement modifié.");
  } catch (cause) {
    toast.error(cause instanceof ApiError ? cause.message : "Modification impossible.");
  } finally {
    saving.value = false;
  }
}

async function assignSelected(): Promise<void> {
  if (!selectedUserIds.value.length) return;
  saving.value = true;
  try {
    await addAssignments(eventId.value, selectedUserIds.value);
    assignments.value = await listAssignments(eventId.value);
    selectedUserIds.value = [];
    assignmentOpen.value = false;
    toast.success("Équipe mise à jour.");
  } catch (cause) {
    toast.error(cause instanceof ApiError ? cause.message : "Affectation impossible.");
  } finally {
    saving.value = false;
  }
}

async function removeSelected(): Promise<void> {
  if (!removeUser.value) return;
  saving.value = true;
  try {
    await removeAssignment(eventId.value, removeUser.value.user.id);
    assignments.value = await listAssignments(eventId.value);
    removeUser.value = null;
    toast.success("Affectation retirée.");
  } catch (cause) {
    toast.error(cause instanceof ApiError ? cause.message : "Impossible de retirer l'affectation.");
  } finally {
    saving.value = false;
  }
}

async function deleteCurrentTemplate(): Promise<void> {
  saving.value = true;
  try {
    await deleteTemplate(eventId.value);
    templateInfo.value = null;
    templatePreview.value = defaultTemplate;
    deleteTemplateOpen.value = false;
    toast.success("Template supprimé. Le modèle par défaut sera utilisé.");
  } catch (cause) {
    toast.error(cause instanceof ApiError ? cause.message : "Suppression impossible.");
  } finally {
    saving.value = false;
  }
}

async function loadMoreTickets(): Promise<void> {
  loadingMoreTickets.value = true;
  ticketPage.value += 1;
  try {
    const result = await listTickets(eventId.value, { page: ticketPage.value, pageSize: 20 });
    ticketRows.value = [...ticketRows.value, ...result.data];
  } catch (cause) {
    ticketPage.value -= 1;
    toast.error(cause instanceof ApiError ? cause.message : "Impossible de charger les billets.");
  } finally {
    loadingMoreTickets.value = false;
  }
}

async function loadScans(): Promise<void> {
  scanPage.value = 1;
  try {
    const result = await listEventScans(eventId.value, scanFilters.value);
    scanRows.value = result.data;
    scansTotal.value = result.pagination.total;
  } catch (cause) {
    toast.error(cause instanceof ApiError ? cause.message : "Impossible de charger le journal.");
  }
}

function selectTab(tab: Tab): void {
  activeTab.value = tab;
  void router.replace({ query: tab === "resume" ? {} : { onglet: tab } });
}

function scanTone(scan: ScanLog): string {
  if (scan.result === "DOUBLON_SUSPECT" || scan.result === "INCONNU") return "bg-danger";
  if (scan.decision === "ACCEPTE") return scan.result === "REENTREE" ? "bg-warn" : "bg-ok";
  if (scan.decision === "REFUSE") return "bg-danger";
  return "bg-fg-subtle";
}

watch([scanResult, scanDecision, scanAgentId], () => void loadScans());
// L'onglet suit l'URL (?onglet=…) : liens directs et bouton « retour » du navigateur.
watch(
  () => route.query.onglet,
  (value) => {
    activeTab.value = tabs.find((tab) => tab.key === value)?.key ?? "resume";
  },
);

onMounted(load);
</script>

<template>
  <div>
    <button
      class="back-link"
      @click="router.push('/evenements')"
    >
      <ArrowLeft :size="16" />Événements
    </button>
    <BaseSpinner v-if="loading" />
    <BaseEmpty
      v-else-if="error || !event"
      class="mt-4"
      title="Événement indisponible"
    >
      <BaseButton
        class="mt-3"
        variant="secondary"
        @click="load"
      >
        Réessayer
      </BaseButton>
    </BaseEmpty>
    <template v-else>
      <header class="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2.5">
            <h1 class="page-title">
              {{ event.name }}
            </h1>
            <BaseBadge
              :label="eventStatusLabel(event.status)"
              :tone="eventStatusTone(event.status)"
            />
          </div>
          <p class="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-muted">
            <span class="inline-flex items-center gap-1.5"><CalendarDays :size="15" />{{ formatDateTime(event.startsAt) }}</span>
            <span
              v-if="event.location"
              class="inline-flex items-center gap-1.5"
            ><MapPin :size="15" />{{ event.location }}</span>
          </p>
        </div>
        <div class="flex gap-2">
          <BaseButton
            variant="secondary"
            @click="openEdit"
          >
            <Pencil :size="16" />Modifier
          </BaseButton>
          <BaseButton
            v-if="statusAction"
            :variant="statusAction.status === 'CLOTURE' ? 'secondary' : 'primary'"
            @click="statusToSet = statusAction.status"
          >
            {{ statusAction.label }}
          </BaseButton>
        </div>
      </header>

      <!-- Préparation de l'événement -->
      <BaseCard
        v-if="preparationDone < preparation.length"
        padding="none"
        class="mt-6 overflow-hidden"
      >
        <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
          <h2 class="section-title">
            Préparer l'événement
          </h2>
          <span class="text-sm text-fg-muted tabular">{{ preparationDone }}/{{ preparation.length }}</span>
        </div>
        <ul class="divide-y divide-line">
          <li
            v-for="item in preparation"
            :key="item.key"
            class="flex items-center gap-3 px-4 py-3 sm:px-5"
          >
            <span
              class="grid h-8 w-8 shrink-0 place-items-center rounded-full"
              :class="item.done ? 'bg-ok-soft text-ok-ink' : 'bg-surface-2 text-fg-muted'"
            >
              <Check
                v-if="item.done"
                :size="16"
                :stroke-width="2.5"
              />
              <component
                :is="item.icon"
                v-else
                :size="16"
              />
            </span>
            <div class="min-w-0 flex-1">
              <p
                class="text-[0.9375rem] font-medium"
                :class="item.done ? 'text-fg-muted line-through decoration-line-strong' : 'text-fg'"
              >
                {{ item.title }}
              </p>
              <p class="text-sm text-fg-muted">
                {{ item.detail }}
              </p>
            </div>
            <BaseButton
              v-if="item.action"
              size="sm"
              :variant="item.key === 'template' ? 'primary' : 'secondary'"
              @click="item.action.run"
            >
              {{ item.action.label }}
            </BaseButton>
          </li>
        </ul>
      </BaseCard>

      <nav
        class="-mx-4 mt-8 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
        aria-label="Sections de l'événement"
      >
        <div class="flex gap-6">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            class="relative -mb-px min-h-11 shrink-0 border-b-2 text-sm font-medium transition-colors"
            :class="activeTab === tab.key ? 'border-fg text-fg' : 'border-transparent text-fg-muted hover:text-fg'"
            @click="selectTab(tab.key)"
          >
            {{ tab.label }}
            <span
              v-if="tab.key === 'template' && !templateInfo"
              class="absolute -right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-warn"
              aria-label="à faire"
            />
          </button>
        </div>
      </nav>

      <!-- Résumé -->
      <section
        v-if="activeTab === 'resume'"
        class="mt-6 space-y-6"
      >
        <div
          class="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3 [&>*]:bg-surface"
          style="gap: 1px"
        >
          <div class="p-4">
            <p class="text-2xl font-semibold tabular">
              {{ stats?.ticketsValid ?? 0 }}
            </p><p class="mt-0.5 text-sm text-fg-muted">
              Billets valides
            </p>
          </div>
          <div class="p-4">
            <p class="text-2xl font-semibold tabular">
              {{ stats?.attendees ?? 0 }}
            </p><p class="mt-0.5 text-sm text-fg-muted">
              Personnes venues
            </p>
          </div>
          <div class="p-4">
            <p class="text-2xl font-semibold tabular">
              {{ stats?.acceptedEntries ?? 0 }}
            </p><p class="mt-0.5 text-sm text-fg-muted">
              Entrées acceptées
            </p>
          </div>
          <div class="p-4">
            <p class="text-2xl font-semibold tabular text-fg-muted">
              {{ stats?.ticketsCancelled ?? 0 }}
            </p><p class="mt-0.5 text-sm text-fg-muted">
              Billets annulés
            </p>
          </div>
          <div class="p-4">
            <p
              class="text-2xl font-semibold tabular"
              :class="(stats?.suspiciousScans ?? 0) > 0 ? 'text-warn-ink' : ''"
            >
              {{ stats?.suspiciousScans ?? 0 }}
            </p><p class="mt-0.5 text-sm text-fg-muted">
              Scans suspects
            </p>
          </div>
          <div class="p-4">
            <p
              class="text-2xl font-semibold tabular"
              :class="(stats?.unknownScans ?? 0) > 0 ? 'text-danger-ink' : ''"
            >
              {{ stats?.unknownScans ?? 0 }}
            </p><p class="mt-0.5 text-sm text-fg-muted">
              QR inconnus
            </p>
          </div>
        </div>
        <div class="grid gap-4 md:grid-cols-2">
          <BaseCard padding="none">
            <h2 class="section-title px-4 pb-2 pt-4">
              Billets par gestionnaire
            </h2>
            <ul class="divide-y divide-line text-[0.9375rem]">
              <li
                v-for="item in stats?.ticketsByCreator ?? []"
                :key="item.userId"
                class="flex justify-between px-4 py-2.5"
              >
                <span>{{ item.name }}</span><span class="font-semibold tabular">{{ item.count }}</span>
              </li>
            </ul>
            <p
              v-if="!stats?.ticketsByCreator.length"
              class="px-4 pb-4 text-sm text-fg-muted"
            >
              Aucun billet.
            </p>
          </BaseCard>
          <BaseCard padding="none">
            <h2 class="section-title px-4 pb-2 pt-4">
              Scans par agent
            </h2>
            <ul class="divide-y divide-line text-[0.9375rem]">
              <li
                v-for="item in stats?.scansByAgent ?? []"
                :key="item.userId"
                class="flex justify-between px-4 py-2.5"
              >
                <span>{{ item.name }}</span><span class="font-semibold tabular">{{ item.count }}</span>
              </li>
            </ul>
            <p
              v-if="!stats?.scansByAgent.length"
              class="px-4 pb-4 text-sm text-fg-muted"
            >
              Aucun scan.
            </p>
          </BaseCard>
        </div>
      </section>

      <!-- Template du billet -->
      <section
        v-else-if="activeTab === 'template'"
        class="mt-6"
      >
        <div class="grid items-start gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div class="mx-auto w-full max-w-[260px] lg:max-w-none">
            <TicketPreview
              :template="templatePreview"
              :data="sampleData"
            />
            <p class="mt-2 text-center text-xs text-fg-subtle">
              {{ templateInfo ? `Visuel ${templateInfo.width} × ${templateInfo.height} px` : "Modèle par défaut" }} · données d'exemple
            </p>
          </div>

          <div
            v-if="templateInfo"
            class="space-y-6"
          >
            <div>
              <p class="eyebrow">
                Template personnalisé
              </p>
              <h2 class="mt-1 text-xl font-semibold tracking-[-0.01em]">
                Les billets utilisent votre visuel
              </h2>
              <p class="mt-1 text-sm text-fg-muted">
                Mis à jour {{ formatDateTime(templateInfo.updatedAt) }} · version {{ templateInfo.version }}
              </p>
              <div class="mt-4 flex flex-wrap gap-2">
                <BaseButton @click="router.push(`/admin/evenements/${event.id}/template`)">
                  <Pencil :size="16" />Modifier le template
                </BaseButton>
                <BaseButton
                  variant="ghost"
                  class="!text-danger-ink hover:!bg-danger-soft"
                  @click="deleteTemplateOpen = true"
                >
                  <Trash2 :size="16" />Supprimer
                </BaseButton>
              </div>
            </div>
            <div class="grid items-center gap-6 rounded-xl border border-line bg-surface p-5 sm:grid-cols-[minmax(0,1fr)_230px]">
              <div>
                <h3 class="section-title">
                  Couleur de l'application
                </h3>
                <p class="mt-1 text-sm leading-relaxed text-fg-muted">
                  Les gestionnaires et les agents de cet événement voient l'application à cette couleur, en clair ou en sombre selon leur choix. Vous restez sur l'interface neutre.
                </p>
                <p class="mt-4 inline-flex items-center gap-2.5 rounded-full border border-line py-1 pl-1 pr-3 text-sm">
                  <span
                    class="h-6 w-6 rounded-full ring-1 ring-black/10"
                    :style="{ background: interfaceColor ?? '#1A1917' }"
                  />
                  <span class="font-mono">{{ interfaceColor ?? "Neutre" }}</span>
                  <span class="text-fg-muted">· {{ templateInfo.layout.theme?.primary ? "choisie" : "automatique" }}</span>
                </p>
              </div>
              <ThemePreview
                :color="interfaceColor"
                :event-name="event.name"
              />
            </div>
          </div>

          <div
            v-else
            class="space-y-6"
          >
            <div class="rounded-xl border border-warn/30 bg-warn-soft p-5">
              <p class="eyebrow !text-warn-ink">
                Modèle par défaut
              </p>
              <h2 class="mt-1 text-xl font-semibold tracking-[-0.01em] text-fg">
                Donnez aux billets l'identité de l'événement
              </h2>
              <p class="mt-1.5 text-sm leading-relaxed text-fg-muted">
                Le billet par défaut fonctionne, mais votre propre visuel rassure les invités et donne ses couleurs à l'application des gestionnaires et des agents.
              </p>
              <BaseButton
                class="mt-4"
                @click="router.push(`/admin/evenements/${event.id}/template`)"
              >
                <ImageUp :size="17" />Créer le template
              </BaseButton>
            </div>
            <ol class="space-y-3 rounded-xl border border-line bg-surface p-5 text-sm">
              <li
                v-for="(step, index) in ['Importez une image de fond décorée, sans texte.', 'Choisissez un élément (nom, QR code, date…) et dessinez sa zone sur l\'image.', 'Réglez la taille et la couleur du texte, puis enregistrez.']"
                :key="step"
                class="flex gap-3"
              >
                <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold tabular">{{ index + 1 }}</span>
                <span class="pt-0.5 text-fg-muted">{{ step }}</span>
              </li>
            </ol>
          </div>
        </div>
      </section>

      <!-- Équipe -->
      <section
        v-else-if="activeTab === 'equipe'"
        class="mt-6 space-y-4"
      >
        <div class="flex items-center justify-between gap-3">
          <p class="text-sm text-fg-muted">
            Seuls les comptes affectés accèdent à cet événement.
          </p>
          <BaseButton @click="assignmentOpen = true">
            <Plus :size="17" />Affecter
          </BaseButton>
        </div>
        <BaseCard
          v-for="group in [{ title: 'Gestionnaires', hint: 'Créent et envoient les billets', items: managerAssignments }, { title: 'Agents d\'accueil', hint: 'Scannent à l\'entrée', items: agents }]"
          :key="group.title"
          padding="none"
        >
          <div class="px-4 pb-2 pt-4">
            <h2 class="section-title">
              {{ group.title }} <span class="font-normal text-fg-subtle tabular">{{ group.items.length }}</span>
            </h2>
            <p class="text-sm text-fg-muted">
              {{ group.hint }}
            </p>
          </div>
          <ul class="divide-y divide-line">
            <li
              v-for="assignment in group.items"
              :key="assignment.user.id"
              class="flex items-center gap-3 px-4 py-2.5"
            >
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-fg-muted">{{ assignment.user.firstName[0] }}{{ assignment.user.lastName[0] }}</span>
              <div class="min-w-0 flex-1">
                <p class="truncate font-medium">
                  {{ assignment.user.firstName }} {{ assignment.user.lastName }}
                </p><p class="truncate text-sm text-fg-muted">
                  {{ assignment.user.email }}
                </p>
              </div>
              <BaseButton
                variant="ghost"
                size="sm"
                :aria-label="`Retirer ${assignment.user.firstName} ${assignment.user.lastName}`"
                @click="removeUser = assignment"
              >
                <Trash2 :size="16" />
              </BaseButton>
            </li>
          </ul>
          <p
            v-if="!group.items.length"
            class="px-4 pb-4 text-sm text-fg-subtle"
          >
            Personne pour l'instant.
          </p>
        </BaseCard>
      </section>

      <!-- Billets -->
      <section
        v-else-if="activeTab === 'billets'"
        class="mt-6"
      >
        <p class="mb-3 text-sm text-fg-muted">
          <span class="font-semibold text-fg tabular">{{ ticketsTotal }}</span> billet{{ ticketsTotal > 1 ? "s" : "" }}, tous gestionnaires confondus
        </p>
        <BaseEmpty
          v-if="!ticketRows.length"
          title="Aucun billet"
        />
        <div
          v-else
          class="overflow-hidden rounded-xl border border-line bg-surface shadow-card"
        >
          <TicketListItem
            v-for="ticket in ticketRows"
            :key="ticket.id"
            :ticket="ticket"
            show-creator
          />
        </div>
        <BaseButton
          v-if="ticketRows.length < ticketsTotal"
          class="mt-3"
          block
          variant="secondary"
          :loading="loadingMoreTickets"
          @click="loadMoreTickets"
        >
          Charger plus
        </BaseButton>
      </section>

      <!-- Scans -->
      <section
        v-else
        class="mt-6 space-y-4"
      >
        <div class="grid gap-3 sm:grid-cols-3">
          <BaseSelect
            v-model="scanResult"
            label="Résultat"
            :options="[{ value: '', label: 'Tous' }, ...(['INCONNU','ANNULE','EVENEMENT_FERME','AUTRE_EVENEMENT','PREMIERE_ENTREE','REENTREE','DOUBLON_SUSPECT'] as ScanResult[]).map((value) => ({ value, label: scanResultLabel(value) }))]"
          />
          <BaseSelect
            v-model="scanDecision"
            label="Décision"
            :options="[{ value: '', label: 'Toutes' }, { value: 'ACCEPTE', label: 'Accepté' }, { value: 'REFUSE', label: 'Refusé' }]"
          />
          <BaseSelect
            v-model="scanAgentId"
            label="Agent"
            :options="[{ value: '', label: 'Tous les agents' }, ...agents.map((assignment) => ({ value: assignment.user.id, label: `${assignment.user.firstName} ${assignment.user.lastName}` }))]"
          />
        </div>
        <p class="text-sm text-fg-muted">
          <span class="font-semibold text-fg tabular">{{ scansTotal }}</span> scan{{ scansTotal > 1 ? "s" : "" }}
        </p>
        <ul
          v-if="scanRows.length"
          class="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface shadow-card"
        >
          <li
            v-for="scan in scanRows"
            :key="scan.id"
            class="flex items-start gap-3 px-4 py-3"
            :class="{ 'bg-danger-soft/50': scan.result === 'DOUBLON_SUSPECT' || scan.result === 'INCONNU' }"
          >
            <span
              class="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
              :class="scanTone(scan)"
              aria-hidden="true"
            />
            <div class="min-w-0 flex-1">
              <p class="truncate font-medium">
                <template v-if="scan.ticket">
                  <span class="uppercase">{{ scan.ticket.lastName }}</span> {{ scan.ticket.firstName }}
                </template>
                <template v-else>
                  Billet inconnu
                </template>
              </p>
              <p class="text-sm text-fg-muted">
                {{ formatDateTime(scan.scannedAt) }} · {{ scan.scannedBy.name }}<span v-if="scan.gate"> · porte {{ scan.gate }}</span>
              </p>
              <p
                v-if="scan.decisionNote"
                class="mt-0.5 text-sm text-fg-muted"
              >
                « {{ scan.decisionNote }} »
              </p>
            </div>
            <div class="shrink-0 text-right text-sm">
              <p class="font-medium">
                {{ scanResultLabel(scan.result) }}
              </p>
              <p class="text-fg-muted">
                {{ scanDecisionLabel(scan.decision) }}
              </p>
            </div>
          </li>
        </ul>
        <BaseEmpty
          v-else
          title="Aucun scan trouvé"
        />
      </section>
    </template>

    <BaseModal
      v-model="assignmentOpen"
      title="Affecter des comptes"
      description="Les comptes affectés voient l'événement dans leur application."
    >
      <div
        v-if="availableUsers.length"
        class="max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line"
      >
        <label
          v-for="user in availableUsers"
          :key="user.id"
          class="flex min-h-touch cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface-2"
        >
          <input
            v-model="selectedUserIds"
            type="checkbox"
            :value="user.id"
            class="h-[18px] w-[18px] rounded accent-[rgb(var(--primary))]"
          >
          <UserRound
            :size="16"
            class="text-fg-subtle"
          />
          <span class="min-w-0 flex-1 truncate">{{ user.firstName }} {{ user.lastName }}</span>
          <span class="text-xs text-fg-muted">{{ user.role === "AGENT" ? "Agent" : "Gestionnaire" }}</span>
        </label>
      </div>
      <p
        v-else
        class="text-sm text-fg-muted"
      >
        Aucun compte actif à affecter. Créez d'abord des comptes dans « Comptes ».
      </p>
      <BaseButton
        class="mt-4"
        block
        :disabled="!selectedUserIds.length"
        :loading="saving"
        @click="assignSelected"
      >
        Affecter{{ selectedUserIds.length ? ` (${selectedUserIds.length})` : "" }}
      </BaseButton>
    </BaseModal>
    <ConfirmDialog
      :model-value="Boolean(statusToSet)"
      title="Modifier le statut ?"
      :message="statusToSet === 'CLOTURE' ? 'La clôture empêche les créations et modifications de billets, et le scan.' : `L'événement passera au statut « ${statusToSet ? eventStatusLabel(statusToSet) : ''} ».`"
      :confirm-label="statusToSet === 'OUVERT' ? 'Ouvrir' : statusAction?.label"
      :danger="statusToSet === 'CLOTURE'"
      :loading="saving"
      @update:model-value="statusToSet = null"
      @confirm="updateStatus"
    />
    <ConfirmDialog
      :model-value="Boolean(removeUser)"
      title="Retirer cette affectation ?"
      :message="removeUser ? `${removeUser.user.firstName} ${removeUser.user.lastName} n'aura plus accès à cet événement.` : ''"
      confirm-label="Retirer"
      danger
      :loading="saving"
      @update:model-value="removeUser = null"
      @confirm="removeSelected"
    />
    <ConfirmDialog
      v-model="deleteTemplateOpen"
      title="Supprimer le template ?"
      message="L'événement utilisera de nouveau le billet par défaut, et l'application reprendra des couleurs neutres."
      confirm-label="Supprimer"
      danger
      :loading="saving"
      @confirm="deleteCurrentTemplate"
    />
    <BaseModal
      v-model="editOpen"
      title="Modifier l'événement"
    >
      <form
        class="space-y-4"
        @submit.prevent="saveEvent"
      >
        <BaseInput
          v-model="editName"
          label="Nom de l'événement"
          required
        />
        <BaseInput
          v-model="editLocation"
          label="Lieu"
        />
        <div class="grid gap-4 sm:grid-cols-2">
          <BaseInput
            v-model="editStartsAt"
            label="Début"
            type="datetime-local"
            required
          />
          <BaseInput
            v-model="editEndsAt"
            label="Fin (optionnelle)"
            type="datetime-local"
          />
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <BaseInput
            v-model.number="editDuplicate"
            label="Anti-doublon (min)"
            type="number"
            hint="0 à 60 minutes"
          />
          <BaseInput
            v-model="editMaxEntries"
            label="Entrées max. par billet"
            type="number"
            hint="Vide = illimité"
          />
        </div>
        <BaseButton
          type="submit"
          block
          :loading="saving"
        >
          Enregistrer
        </BaseButton>
      </form>
    </BaseModal>
  </div>
</template>
