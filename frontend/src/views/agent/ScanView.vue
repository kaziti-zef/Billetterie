<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ArrowLeftRight, CalendarDays, CameraOff, ChevronRight, DoorOpen, Flashlight, Keyboard, Volume2, VolumeX } from "lucide-vue-next";
import { QrcodeStream, setZXingModuleOverrides } from "vue-qrcode-reader";
import zxingWasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import { listEvents } from "../../api/events";
import { ApiError } from "../../api/client";
import { decideScan, scanReference, scanToken } from "../../api/scans";
import type { Event, ScanDecision, ScanResponse, TicketCategory } from "../../api/types";
import { listCategories } from "../../api/categories";
import { loadRenderableTemplate } from "../../ticket-render/loadTemplate";
import { defaultTemplate } from "../../ticket-render/defaultTemplate";
import { loadTemplateFonts } from "../../ticket-render/fonts";
import type { RenderableTemplate } from "../../ticket-render/renderTicket";
import { formatDateTime } from "../../lib/format";
import { useScannerStore } from "../../stores/scanner";
import { useWakeLock } from "../../composables/useWakeLock";
import { useFeedback } from "../../composables/useFeedback";
import { useToast } from "../../composables/useToast";
import ScanResultPanel from "../../components/scanner/ScanResultPanel.vue";
import BaseButton from "../../components/ui/BaseButton.vue";
import BaseInput from "../../components/ui/BaseInput.vue";
import BaseModal from "../../components/ui/BaseModal.vue";
import BaseSpinner from "../../components/ui/BaseSpinner.vue";

interface DetectedCode {
  rawValue: string;
}

type ScanAttempt =
  | { kind: "token"; rawToken: string }
  | { kind: "reference"; reference: string };

// Le moteur de lecture QR (WebAssembly, utilisé quand le navigateur n'a pas BarcodeDetector, ex. iPhone)
// est servi par l'application elle-même plutôt que téléchargé depuis un CDN tiers au moment du scan.
setZXingModuleOverrides({
  locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? zxingWasmUrl : prefix + path),
});

const scanner = useScannerStore();
const toast = useToast();
const feedback = useFeedback();
useWakeLock();

const events = ref<Event[]>([]);
const event = ref<Event | null>(null);
/** Template de chaque classe de l'événement (préchargés pour un affichage immédiat au scan). */
const templates = ref<Record<string, RenderableTemplate>>({});
const categories = ref<TicketCategory[]>([]);
const resultTemplate = computed(() => {
  const categoryId = result.value?.ticket?.category.id;
  return (categoryId && templates.value[categoryId]) || defaultTemplate;
});
const resultPrice = computed(() => {
  const categoryId = result.value?.ticket?.category.id;
  return categories.value.find((category) => category.id === categoryId)?.price ?? null;
});
const loading = ref(true);
const loadingTemplate = ref(false);
const loadingError = ref(false);
const processing = ref(false);
const result = ref<ScanResponse | null>(null);
const rawToken = ref<string | null>(null);
const networkError = ref(false);
const lastAttempt = ref<ScanAttempt | null>(null);
const manualOpen = ref(false);
const manualReference = ref("");
const pickerOpen = ref(false);
const gateOpen = ref(false);
const gateDraft = ref("");
const cameraError = ref("");
const cameraKey = ref(0);
const torchSupported = ref(false);
const torchEnabled = ref(false);
const confirmation = ref<"" | "ACCEPTE" | "REFUSE">("");
const lastRawValue = ref("");
const lastDetectedAt = ref(0);
const eventOptions = computed(() => events.value.filter((item) => item.status === "OUVERT"));
const busy = computed(() => processing.value || Boolean(result.value) || networkError.value);
const cameraPaused = computed(() => Boolean(busy.value || !event.value || cameraError.value || confirmation.value));

function chooseEvent(id: string): void {
  const selected = eventOptions.value.find((item) => item.id === id);
  event.value = selected ?? null;
  pickerOpen.value = false;
  resetResult();
  if (!selected) {
    scanner.selectEvent("");
    templates.value = {};
    categories.value = [];
    return;
  }
  scanner.selectEvent(id);
  void prepareTemplate(selected);
}

async function prepareTemplate(selected: Event): Promise<void> {
  loadingTemplate.value = true;
  try {
    categories.value = await listCategories(selected.id);
    const entries = await Promise.all(
      categories.value.map(async (category) => {
        try {
          return [category.id, category.hasTemplate ? await loadRenderableTemplate(selected.id, category.id) : defaultTemplate] as const;
        } catch {
          return [category.id, defaultTemplate] as const;
        }
      }),
    );
    templates.value = Object.fromEntries(entries);
    await loadTemplateFonts();
  } catch (error) {
    templates.value = {};
    toast.error(error instanceof ApiError ? error.message : "Les billets de l'événement n'ont pas pu être chargés ; le modèle par défaut sera utilisé.");
  } finally {
    loadingTemplate.value = false;
  }
}

async function load(): Promise<void> {
  loading.value = true;
  loadingError.value = false;
  try {
    events.value = await listEvents();
    const open = eventOptions.value;
    const stored = open.find((item) => item.id === scanner.eventId);
    if (stored) {
      event.value = stored;
      await prepareTemplate(stored);
    } else if (open.length === 1) {
      chooseEvent(open[0].id);
    } else if (scanner.eventId) {
      scanner.selectEvent("");
    }
  } catch {
    loadingError.value = true;
  } finally {
    loading.value = false;
  }
}

function onDetect(codes: DetectedCode[]): void {
  const rawValue = codes[0]?.rawValue?.trim();
  if (!rawValue) return;
  const now = Date.now();
  if (rawValue === lastRawValue.value && now - lastDetectedAt.value < 3000) return;
  lastRawValue.value = rawValue;
  lastDetectedAt.value = now;
  feedback.unlockAudio();
  void runScan({ kind: "token", rawToken: rawValue });
}

async function runScan(attempt: ScanAttempt, retry = false): Promise<void> {
  if (!event.value || processing.value || result.value || (networkError.value && !retry)) return;
  lastAttempt.value = attempt;
  rawToken.value = attempt.kind === "token" ? attempt.rawToken : null;
  networkError.value = false;
  processing.value = true;
  try {
    result.value = attempt.kind === "token"
      ? await scanToken({
          eventId: event.value.id,
          rawToken: attempt.rawToken,
          gate: scanner.gate.trim() || undefined,
        })
      : await scanReference({
          eventId: event.value.id,
          reference: attempt.reference,
          gate: scanner.gate.trim() || undefined,
        });
    feedback.feedback(result.value.verdict);
  } catch (error) {
    if (error instanceof ApiError && error.status === 0) {
      networkError.value = true;
    } else {
      toast.error(error instanceof ApiError ? error.message : "Le billet n'a pas pu être vérifié.");
    }
  } finally {
    processing.value = false;
  }
}

async function decide(decision: ScanDecision, note?: string): Promise<void> {
  if (!result.value) return;
  processing.value = true;
  try {
    await decideScan(result.value.scanId, decision, note);
    confirmation.value = decision;
    result.value = null;
    window.setTimeout(() => {
      confirmation.value = "";
      resetResult();
    }, 1000);
  } catch (error) {
    if (error instanceof ApiError && error.code === "SCAN_EXPIRED") {
      toast.error("Trop de temps écoulé, rescannez le billet.");
      resetResult();
    } else if (error instanceof ApiError && error.status === 0) {
      toast.error("Pas de connexion : la décision n'a pas été enregistrée. Réessayez.");
    } else {
      toast.error(error instanceof ApiError ? error.message : "Décision impossible.");
    }
  } finally {
    processing.value = false;
  }
}

function resetResult(): void {
  result.value = null;
  rawToken.value = null;
  networkError.value = false;
  lastAttempt.value = null;
}

function submitManual(): void {
  const reference = manualReference.value.trim().toUpperCase();
  if (!reference) return;
  manualOpen.value = false;
  manualReference.value = "";
  void runScan({ kind: "reference", reference });
}

function openGate(): void {
  gateDraft.value = scanner.gate;
  gateOpen.value = true;
}

function saveGate(): void {
  scanner.setGate(gateDraft.value.trim());
  gateOpen.value = false;
}

function cameraMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  const messages: Record<string, string> = {
    NotAllowedError: "L'accès à la caméra est refusé. Autorisez-le dans les réglages du navigateur, puis rechargez la page.",
    NotFoundError: "Aucune caméra trouvée sur cet appareil.",
    NotReadableError: "La caméra est utilisée par une autre application. Fermez-la et réessayez.",
    InsecureContextError: "La caméra nécessite une connexion sécurisée (https).",
  };
  return messages[name] ?? "Impossible d'ouvrir la caméra.";
}

function handleCameraError(error: unknown): void {
  cameraError.value = cameraMessage(error);
}

function retryCamera(): void {
  cameraError.value = "";
  cameraKey.value += 1;
}

function handleCameraOn(capabilities: Partial<MediaTrackCapabilities>): void {
  torchSupported.value = "torch" in capabilities && Boolean(capabilities.torch);
  cameraError.value = "";
}

onMounted(load);
</script>

<template>
  <div>
    <BaseSpinner
      v-if="loading"
      label="Préparation du scanner…"
    />
    <div
      v-else-if="loadingError"
      class="mx-auto mt-10 max-w-sm rounded-xl border border-line bg-surface p-6 text-center"
    >
      <p class="mb-4 text-fg-muted">
        Impossible de charger les événements.
      </p>
      <BaseButton
        variant="secondary"
        @click="load"
      >
        Réessayer
      </BaseButton>
    </div>

    <!-- Choix de l'événement -->
    <section
      v-else-if="!event"
      class="mx-auto max-w-md pt-6"
    >
      <p class="eyebrow">
        Scanner
      </p>
      <h1 class="page-title mt-1">
        Quel événement contrôlez-vous ?
      </h1>
      <ul
        v-if="eventOptions.length"
        class="mt-6 space-y-2"
      >
        <li
          v-for="item in eventOptions"
          :key="item.id"
        >
          <button
            class="flex w-full items-center gap-3 rounded-xl border border-line bg-surface p-4 text-left transition-colors hover:border-line-strong"
            @click="chooseEvent(item.id)"
          >
            <CalendarDays
              :size="19"
              class="shrink-0 text-fg-muted"
            />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">{{ item.name }}</span>
              <span class="block text-sm text-fg-muted">{{ formatDateTime(item.startsAt) }}</span>
            </span>
            <ChevronRight
              :size="18"
              class="text-fg-subtle"
            />
          </button>
        </li>
      </ul>
      <p
        v-else
        class="mt-6 rounded-xl border border-dashed border-line-strong p-6 text-center text-fg-muted"
      >
        Aucun événement ouvert ne vous est affecté pour le moment.
      </p>
    </section>

    <template v-else>
      <!-- En-tête compact -->
      <header class="flex items-center gap-2">
        <button
          class="flex min-h-touch min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 text-left transition-colors hover:bg-surface"
          :disabled="busy"
          aria-label="Changer d'événement"
          @click="pickerOpen = true"
        >
          <span
            class="h-2.5 w-2.5 shrink-0 rounded-full bg-primary shadow-[0_0_0_4px_rgb(var(--primary)/0.2)]"
            aria-hidden="true"
          />
          <span class="min-w-0">
            <span class="block truncate text-[0.9375rem] font-semibold leading-tight">{{ event.name }}</span>
            <span class="block text-xs text-fg-muted">{{ scanner.gate ? `Porte ${scanner.gate}` : "Aucune porte" }}</span>
          </span>
          <ArrowLeftRight
            v-if="eventOptions.length > 1"
            :size="15"
            class="ml-1 shrink-0 text-fg-subtle"
          />
        </button>
        <button
          class="grid h-11 w-11 place-items-center rounded-xl bg-surface text-fg-muted transition-colors hover:text-fg"
          aria-label="Choisir la porte"
          @click="openGate"
        >
          <DoorOpen :size="19" />
        </button>
        <button
          class="grid h-11 w-11 place-items-center rounded-xl bg-surface text-fg-muted transition-colors hover:text-fg"
          :aria-label="scanner.soundEnabled ? 'Couper le son' : 'Activer le son'"
          @click="scanner.toggleSound"
        >
          <Volume2
            v-if="scanner.soundEnabled"
            :size="19"
          />
          <VolumeX
            v-else
            :size="19"
          />
        </button>
      </header>

      <div class="mt-3 grid items-start gap-4 md:grid-cols-[minmax(280px,380px)_minmax(0,1fr)] md:gap-6">
        <!-- Caméra -->
        <section class="space-y-3">
          <div
            class="relative mx-auto aspect-square overflow-hidden rounded-3xl bg-black ring-1 ring-white/10 transition-[width] duration-300 ease-out"
            :class="busy || confirmation ? 'w-[34vw] min-w-[120px] max-w-[360px] md:w-[72vw] md:min-w-[240px]' : 'w-[72vw] min-w-[240px] max-w-[360px]'"
            @pointerdown="feedback.unlockAudio"
          >
            <QrcodeStream
              v-if="!cameraError"
              :key="cameraKey"
              class="h-full w-full object-cover"
              :constraints="{ facingMode: 'environment' }"
              :formats="['qr_code']"
              :paused="cameraPaused"
              :torch="torchEnabled"
              @detect="onDetect"
              @error="handleCameraError"
              @camera-on="handleCameraOn"
            />
            <!-- Viseur : quatre coins à la couleur de l'événement -->
            <div
              v-if="!cameraError"
              class="pointer-events-none absolute inset-[16%] transition-opacity"
              :class="cameraPaused ? 'opacity-30' : 'opacity-100'"
              aria-hidden="true"
            >
              <span class="absolute left-0 top-0 h-8 w-8 rounded-tl-2xl border-l-4 border-t-4 border-primary" />
              <span class="absolute right-0 top-0 h-8 w-8 rounded-tr-2xl border-r-4 border-t-4 border-primary" />
              <span class="absolute bottom-0 left-0 h-8 w-8 rounded-bl-2xl border-b-4 border-l-4 border-primary" />
              <span class="absolute bottom-0 right-0 h-8 w-8 rounded-br-2xl border-b-4 border-r-4 border-primary" />
            </div>
            <div
              v-if="cameraPaused && !cameraError"
              class="absolute inset-0 bg-black/45 backdrop-grayscale"
              aria-hidden="true"
            />
            <div
              v-if="cameraError"
              class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"
            >
              <CameraOff
                :size="30"
                class="text-warn"
              />
              <template v-if="!busy && !confirmation">
                <p class="text-sm">
                  {{ cameraError }}
                </p>
                <BaseButton
                  size="sm"
                  variant="secondary"
                  @click="retryCamera"
                >
                  Réessayer
                </BaseButton>
              </template>
            </div>
          </div>
          <div
            v-show="!busy"
            class="mx-auto flex max-w-[360px] gap-2"
          >
            <BaseButton
              v-if="torchSupported"
              class="flex-1"
              variant="secondary"
              :aria-pressed="torchEnabled"
              @click="torchEnabled = !torchEnabled"
            >
              <Flashlight :size="17" />{{ torchEnabled ? "Lampe allumée" : "Lampe" }}
            </BaseButton>
            <BaseButton
              class="flex-1"
              variant="secondary"
              :disabled="busy"
              @click="manualOpen = true"
            >
              <Keyboard :size="17" />Saisir la référence
            </BaseButton>
          </div>
        </section>

        <!-- Zone résultat -->
        <section class="min-h-64">
          <div
            v-if="loadingTemplate"
            class="grid min-h-64 place-items-center rounded-2xl bg-surface"
          >
            <BaseSpinner label="Chargement du billet de l'événement…" />
          </div>
          <div
            v-else-if="processing && !result"
            class="grid min-h-64 place-items-center rounded-2xl bg-surface"
          >
            <BaseSpinner label="Vérification du billet…" />
          </div>
          <div
            v-else-if="confirmation"
            class="grid min-h-64 place-items-center rounded-2xl text-center"
            :class="confirmation === 'ACCEPTE' ? 'bg-ok text-white' : 'bg-surface-2'"
          >
            <p class="text-2xl font-bold">
              {{ confirmation === "ACCEPTE" ? "Entrée validée ✓" : "Entrée refusée" }}
            </p>
          </div>
          <div
            v-else-if="networkError"
            class="rounded-2xl border border-line-strong bg-surface-2 p-6 text-center"
          >
            <p class="text-lg font-semibold">
              Pas de connexion
            </p>
            <p class="mt-1 text-fg-muted">
              Le billet n'a pas été vérifié. Ne laissez pas entrer sans réponse.
            </p>
            <div class="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
              <BaseButton
                :loading="processing"
                @click="lastAttempt && runScan(lastAttempt, true)"
              >
                Réessayer
              </BaseButton>
              <BaseButton
                variant="secondary"
                @click="resetResult"
              >
                Annuler
              </BaseButton>
            </div>
          </div>
          <ScanResultPanel
            v-else-if="result"
            :result="result"
            :raw-token="rawToken"
            :event="event"
            :template="resultTemplate"
            :price="resultPrice"
            :deciding="processing"
            @decide="decide"
            @next="resetResult"
          />
          <div
            v-else
            class="grid min-h-64 place-items-center rounded-2xl border border-dashed border-line-strong text-center"
          >
            <div class="px-6">
              <p class="text-lg font-semibold">
                Présentez un QR code
              </p>
              <p class="mt-1 text-sm text-fg-muted">
                Le billet et son historique s'afficheront ici.
              </p>
            </div>
          </div>
        </section>
      </div>
    </template>

    <BaseModal
      v-model="pickerOpen"
      title="Changer d'événement"
    >
      <ul class="space-y-2">
        <li
          v-for="item in eventOptions"
          :key="item.id"
        >
          <button
            class="flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors"
            :class="item.id === event?.id ? 'border-primary bg-primary-soft' : 'border-line hover:border-line-strong'"
            @click="chooseEvent(item.id)"
          >
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">{{ item.name }}</span>
              <span class="block text-sm text-fg-muted">{{ formatDateTime(item.startsAt) }}</span>
            </span>
          </button>
        </li>
      </ul>
    </BaseModal>

    <BaseModal
      v-model="gateOpen"
      title="Porte"
      description="Indiquez la porte où vous scannez. Elle apparaît dans l'historique des billets."
    >
      <form
        class="space-y-4"
        @submit.prevent="saveGate"
      >
        <BaseInput
          v-model="gateDraft"
          label="Nom de la porte"
          placeholder="A, Entrée VIP…"
          autocomplete="off"
          enterkeyhint="done"
        />
        <BaseButton
          type="submit"
          block
        >
          Enregistrer
        </BaseButton>
      </form>
    </BaseModal>

    <BaseModal
      v-model="manualOpen"
      title="Saisir la référence"
      description="Quand le QR est illisible, tapez la référence imprimée sous le QR."
    >
      <form
        class="space-y-4"
        @submit.prevent="submitManual"
      >
        <BaseInput
          v-model="manualReference"
          label="Référence du billet"
          placeholder="BLT-XXXX-XXXX"
          autocomplete="off"
          autocapitalize="characters"
          enterkeyhint="search"
          required
          @update:model-value="manualReference = $event.toUpperCase()"
        />
        <BaseButton
          type="submit"
          size="lg"
          block
        >
          Vérifier le billet
        </BaseButton>
      </form>
    </BaseModal>
  </div>
</template>
