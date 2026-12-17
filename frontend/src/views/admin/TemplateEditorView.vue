<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch, type Component } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Crosshair,
  Eye,
  EyeOff,
  Hash,
  ImageUp,
  MapPin,
  Phone,
  QrCode,
  Save,
  TextCursorInput,
  Trash2,
  TriangleAlert,
  Type,
  User,
  UserRound,
  Banknote,
  Ticket,
} from "lucide-vue-next";
import { ApiError } from "../../api/client";
import { getEvent } from "../../api/events";
import { getTemplate, getTemplateBackground, saveTemplate, type TemplateData } from "../../api/templates";
import { listCategories } from "../../api/categories";
import { useToast } from "../../composables/useToast";
import { useThemeStore } from "../../stores/theme";
import { contrastRatio } from "../../lib/color";
import { allowedFonts, loadTemplateFonts } from "../../ticket-render/fonts";
import {
  layoutFieldSchema,
  layoutSchema,
  type LayoutField,
  type QrLayoutField,
  type TextLayoutField,
  type TicketLayout,
} from "../../ticket-render/layout.schema";
import { drawTicketUnchecked, type RenderableTemplate, type TicketRenderData } from "../../ticket-render/renderTicket";
import { analyzeImage, type ImageTheme } from "../../theme/palette";
import FieldBox from "../../components/templates/FieldBox.vue";
import ThemePreview from "../../components/templates/ThemePreview.vue";
import BaseButton from "../../components/ui/BaseButton.vue";
import BaseInput from "../../components/ui/BaseInput.vue";
import BaseModal from "../../components/ui/BaseModal.vue";
import BaseSpinner from "../../components/ui/BaseSpinner.vue";

type FieldKey = LayoutField["key"];
type Panel = "zone" | "couleurs";
interface Rect { x: number; y: number; width: number; height: number }

/** Éléments que l'admin peut placer sur le billet, dans l'ordre où on les propose. */
/**
 * `legacy` : champs séparés Nom / Prénom, proposés seulement s'ils sont déjà sur le billet.
 * `couple` : proposé seulement pour une classe à 2 places (ou s'il est déjà sur le billet).
 */
const ELEMENTS: { key: FieldKey; label: string; icon: Component; single: boolean; legacy?: boolean; couple?: boolean }[] = [
  { key: "eventName", label: "Nom de l'événement", icon: Type, single: true },
  { key: "fullName", label: "Nom et prénoms", icon: UserRound, single: true },
  { key: "secondFullName", label: "2e personne", icon: UserRound, single: true, couple: true },
  { key: "category", label: "Classe", icon: Ticket, single: true },
  { key: "price", label: "Prix", icon: Banknote, single: true },
  { key: "lastName", label: "Nom", icon: User, single: true, legacy: true },
  { key: "firstName", label: "Prénom", icon: User, single: true, legacy: true },
  { key: "phone", label: "Téléphone", icon: Phone, single: true },
  { key: "reference", label: "Code du billet", icon: Hash, single: true },
  { key: "qr", label: "QR code", icon: QrCode, single: true },
  { key: "eventDate", label: "Date", icon: CalendarDays, single: true },
  { key: "eventTime", label: "Heure", icon: Clock, single: true },
  { key: "eventLocation", label: "Lieu", icon: MapPin, single: true },
  { key: "customText", label: "Texte libre", icon: TextCursorInput, single: false },
];
/** Libellé proposé quand l'admin active « Libellé au-dessus » (jamais ajouté automatiquement). */
const DEFAULT_FIELD_LABELS: Partial<Record<FieldKey, string>> = {
  lastName: "Nom",
  firstName: "Prénom",
  fullName: "Nom et prénoms",
  phone: "Téléphone",
  reference: "Code du billet",
  eventDate: "Date",
  eventTime: "Heure",
  eventLocation: "Lieu",
};
const LABELS = Object.fromEntries(ELEMENTS.map((element) => [element.key, element.label])) as Record<FieldKey, string>;

const route = useRoute();
const router = useRouter();
const toast = useToast();
const theme = useThemeStore();
const eventId = String(route.params.eventId);
const categoryId = String(route.params.categoryId);
const categoryName = ref("Standard");
const categoryPrice = ref(0);
const categorySeats = ref<1 | 2>(1);
const eventName = ref("Votre événement");
const eventStartsAt = ref(new Date().toISOString());
const eventLocation = ref<string | null>(null);

const canvas = ref<HTMLCanvasElement | null>(null);
const stageElement = ref<HTMLElement | null>(null);
const canvasDisplayWidth = ref(0);
const fileInput = ref<HTMLInputElement | null>(null);
const width = ref(1080);
const height = ref(1600);
const layout = ref<TicketLayout>({ schemaVersion: 1, fields: [] });
const bitmap = ref<ImageBitmap | undefined>();
const backgroundFile = ref<File | Blob>();
const templateExists = ref(false);
const loading = ref(true);
const saving = ref(false);
const showFrames = ref(true);
const panel = ref<Panel>("zone");
const selectedIndex = ref(-1);
const tool = ref<FieldKey | null>(null);
const draft = ref<Rect | null>(null);
const drawStart = ref<{ x: number; y: number } | null>(null);
const imageTheme = ref<ImageTheme>({ palette: [], accent: null });
const sampleLastName = ref("MBARGA");
const compressionOpen = ref(false);
const pendingBitmap = ref<ImageBitmap | null>(null);
const pendingFile = ref<File | null>(null);
const leaveOpen = ref(false);
const leaveResolver = ref<((allow: boolean) => void) | null>(null);
const baseline = ref("");
const dropActive = ref(false);
const dragState = ref<{ index: number; pointerX: number; pointerY: number; initial: LayoutField; mode: "move" | "resize" } | null>(null);
let resizeObserver: ResizeObserver | null = null;
let renderQueued = false;
let renderAgain = false;

const needsVisual = computed(() => !bitmap.value && !templateExists.value);
const selectedField = computed(() => layout.value.fields[selectedIndex.value] ?? null);
const selectedText = computed(() => (selectedField.value && selectedField.value.key !== "qr" ? (selectedField.value as TextLayoutField) : null));
const selectedQr = computed(() => (selectedField.value?.key === "qr" ? (selectedField.value as QrLayoutField) : null));
const paletteElements = computed(() =>
  ELEMENTS.filter((element) => {
    if (placedKeys.value.has(element.key)) return true;
    if (element.legacy) return false;
    return !element.couple || categorySeats.value === 2;
  }),
);
const placedKeys = computed(() => new Set(layout.value.fields.map((field) => field.key)));
const scale = computed(() => (canvasDisplayWidth.value > 0 ? canvasDisplayWidth.value / width.value : 1));
const minQrSize = computed(() => Math.max(200, Math.ceil(0.2 * Math.min(width.value, height.value))));
const previewData = computed<TicketRenderData>(() => ({
  firstName: "Jean-Paul",
  lastName: sampleLastName.value,
  phone: "+237690000000",
  secondFirstName: "Brenda",
  secondLastName: "FOTSO",
  categoryName: categoryName.value,
  price: categoryPrice.value,
  reference: "BLT-7K3Q-9XPA",
  qrPayload: "BLT1:billet-test-qr",
  eventName: eventName.value,
  eventStartsAt: eventStartsAt.value,
  eventLocation: eventLocation.value ?? "Lieu de l'événement",
  cancelled: false,
}));
const issues = computed(() => {
  const list: string[] = [];
  if (!placedKeys.value.has("qr")) list.push("Placez la zone du QR code : sans elle, le billet ne peut pas être scanné.");
  if (layout.value.fields.length > 0) {
    const parsed = layoutSchema.safeParse(layout.value);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (!issue.message.includes("QR")) list.push(issue.message);
      }
    }
  }
  for (const field of layout.value.fields) {
    const fieldWidth = "size" in field ? field.size : field.width;
    const fieldHeight = "size" in field ? field.size : field.height;
    if (field.x + fieldWidth > width.value || field.y + fieldHeight > height.value) {
      list.push(`${LABELS[field.key]} : la zone dépasse de l'image.`);
    }
  }
  return [...new Set(list)];
});
const dirty = computed(() => JSON.stringify({ width: width.value, height: height.value, layout: layout.value }) !== baseline.value || Boolean(backgroundFile.value));
const qrContrastWarning = computed(() => {
  const qr = layout.value.fields.find((field): field is QrLayoutField => field.key === "qr");
  return qr ? contrastRatio(qr.darkColor, qr.lightColor) < 4.5 : false;
});
const renderTemplate = computed<RenderableTemplate>(() => ({ width: width.value, height: height.value, layout: layout.value, background: bitmap.value }));
const chosenColor = computed(() => layout.value.theme?.primary ?? null);
const effectiveColor = computed(() => chosenColor.value ?? imageTheme.value.accent);
/** Aperçu de l'application gestionnaire : chaque utilisateur choisit clair ou sombre, on montre les deux. */
const previewMode = ref<"light" | "dark">("light");
const steps = computed(() => [
  { label: "Image de fond", done: Boolean(bitmap.value) || templateExists.value },
  { label: "Zone du QR code", done: placedKeys.value.has("qr") },
  { label: "Nom du client", done: placedKeys.value.has("lastName") || placedKeys.value.has("fullName") },
]);

/** Vignette du fond (pixels) pour choisir une couleur de texte lisible sous chaque zone. */
let backgroundSample: { data: Uint8ClampedArray; width: number; height: number } | null = null;

function sampleBackground(image: ImageBitmap | undefined): void {
  backgroundSample = null;
  if (!image) return;
  const sampleWidth = 120;
  const sampleHeight = Math.max(1, Math.round((image.height / image.width) * sampleWidth));
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = sampleWidth;
  sampleCanvas.height = sampleHeight;
  const context = sampleCanvas.getContext("2d", { willReadFrequently: true });
  if (!context) return;
  context.drawImage(image, 0, 0, sampleWidth, sampleHeight);
  backgroundSample = { data: context.getImageData(0, 0, sampleWidth, sampleHeight).data, width: sampleWidth, height: sampleHeight };
}

/** Blanc si le fond sous la zone est sombre, quasi-noir sinon. */
function readableTextColor(rect: Rect): string {
  const sample = backgroundSample;
  if (!sample) return "#111111";
  const ratio = sample.width / width.value;
  const x0 = clamp(Math.floor(rect.x * ratio), 0, sample.width - 1);
  const y0 = clamp(Math.floor(rect.y * ratio), 0, sample.height - 1);
  const x1 = clamp(Math.ceil((rect.x + rect.width) * ratio), x0 + 1, sample.width);
  const y1 = clamp(Math.ceil((rect.y + rect.height) * ratio), y0 + 1, sample.height);
  let total = 0;
  let count = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const index = (y * sample.width + x) * 4;
      total += 0.2126 * sample.data[index] + 0.7152 * sample.data[index + 1] + 0.0722 * sample.data[index + 2];
      count += 1;
    }
  }
  return count && total / count < 140 ? "#FFFFFF" : "#111111";
}

/** Mêmes règles que le serveur : petit côté ≥ 300 px, grand côté ≥ 600 px (et ≤ 4000 si `ignoreMax` est faux). */
function sizeAccepted(imageWidth: number, imageHeight: number, ignoreMax = false): boolean {
  const shortSide = Math.min(imageWidth, imageHeight);
  const longSide = Math.max(imageWidth, imageHeight);
  return shortSide >= 300 && longSide >= 600 && (ignoreMax || longSide <= 4000);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function autoMinFont(fontSize: number): number {
  return clamp(Math.round(fontSize * 0.5), 8, fontSize);
}

// ---------- Rendu en direct ----------

async function renderCanvas(): Promise<void> {
  if (renderQueued) {
    renderAgain = true;
    return;
  }
  renderQueued = true;
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  try {
    if (canvas.value) await drawTicketUnchecked(canvas.value, renderTemplate.value, previewData.value);
  } catch {
    // Un champ en cours d'édition peut être momentanément invalide : on attend la prochaine modification.
  } finally {
    renderQueued = false;
    if (renderAgain) {
      renderAgain = false;
      void renderCanvas();
    }
  }
}

function attachResizeObserver(): void {
  if (!canvas.value) return;
  resizeObserver ??= new ResizeObserver(([entry]) => {
    canvasDisplayWidth.value = entry?.contentRect.width ?? 0;
  });
  resizeObserver.disconnect();
  resizeObserver.observe(canvas.value);
}

// ---------- Création des zones à la souris ----------

function toImagePoint(event: PointerEvent): { x: number; y: number } {
  const rect = stageElement.value?.getBoundingClientRect();
  if (!rect) return { x: 0, y: 0 };
  return {
    x: clamp(Math.round((event.clientX - rect.left) / scale.value), 0, width.value),
    y: clamp(Math.round((event.clientY - rect.top) / scale.value), 0, height.value),
  };
}

function chooseElement(key: FieldKey): void {
  const element = ELEMENTS.find((item) => item.key === key);
  const existing = layout.value.fields.findIndex((field) => field.key === key);
  if (element?.single && existing >= 0) {
    // Déjà placé : on le sélectionne pour le modifier.
    tool.value = null;
    selectedIndex.value = existing;
    panel.value = "zone";
    return;
  }
  tool.value = tool.value === key ? null : key;
  selectedIndex.value = -1;
}

function startDrawing(event: PointerEvent): void {
  if (!tool.value) return;
  const point = toImagePoint(event);
  drawStart.value = point;
  draft.value = { ...point, width: 0, height: 0 };
  (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
}

function moveDrawing(event: PointerEvent): void {
  if (!drawStart.value || !tool.value) return;
  const point = toImagePoint(event);
  const x = Math.min(drawStart.value.x, point.x);
  const y = Math.min(drawStart.value.y, point.y);
  let w = Math.abs(point.x - drawStart.value.x);
  let h = Math.abs(point.y - drawStart.value.y);
  if (tool.value === "qr") {
    w = Math.max(w, h);
    h = w;
  }
  draft.value = { x, y, width: w, height: h };
}

function finishDrawing(): void {
  const key = tool.value;
  const start = drawStart.value;
  const rect = draft.value;
  drawStart.value = null;
  draft.value = null;
  if (!key || !start || !rect) return;
  const minSide = Math.min(width.value, height.value);
  const clicked = rect.width * scale.value < 12 && rect.height * scale.value < 12;

  let field: unknown;
  if (key === "qr") {
    let size = clicked ? Math.round(minSide * 0.32) : Math.max(rect.width, rect.height);
    size = clamp(size, minQrSize.value, minSide);
    const x = clamp(clicked ? start.x - Math.round(size / 2) : rect.x, 0, width.value - size);
    const y = clamp(clicked ? start.y - Math.round(size / 2) : rect.y, 0, height.value - size);
    field = { key, x, y, size, margin: Math.round(size * 0.04), darkColor: "#000000", lightColor: "#FFFFFF" };
  } else {
    const boxWidth = clicked ? Math.round(width.value * 0.6) : Math.max(rect.width, 40);
    const boxHeight = clicked ? Math.round(minSide * 0.07) : Math.max(rect.height, 16);
    const w = clamp(boxWidth, 10, width.value);
    const h = clamp(boxHeight, 10, height.value);
    const x = clamp(clicked ? start.x - Math.round(w / 2) : rect.x, 0, width.value - w);
    const y = clamp(clicked ? start.y - Math.round(h / 2) : rect.y, 0, height.value - h);
    const fontSize = clamp(Math.round(h * 0.62), 8, 300);
    field = {
      key,
      x,
      y,
      width: w,
      height: h,
      fontFamily: key === "reference" ? "Roboto Mono" : "Montserrat",
      fontWeight: key === "eventName" || key === "lastName" || key === "fullName" || key === "reference" ? 700 : 400,
      fontSize,
      minFontSize: autoMinFont(fontSize),
      color: readableTextColor({ x, y, width: w, height: h }),
      align: "center",
      uppercase: key === "lastName",
      ...(key === "customText" ? { text: "Pièce d'identité obligatoire" } : {}),
    };
  }
  const parsed = layoutFieldSchema.safeParse(field);
  if (!parsed.success) {
    toast.error(parsed.error.issues[0]?.message ?? "Zone invalide.");
    return;
  }
  layout.value = { ...layout.value, fields: [...layout.value.fields, parsed.data] };
  selectedIndex.value = layout.value.fields.length - 1;
  panel.value = "zone";
  tool.value = null;
}

// ---------- Déplacement / redimensionnement ----------

function patchIndex(index: number, patch: Record<string, unknown>): void {
  const field = layout.value.fields[index];
  if (!field) return;
  const parsed = layoutFieldSchema.safeParse({ ...field, ...patch });
  if (!parsed.success) return;
  const fields = [...layout.value.fields];
  fields[index] = parsed.data;
  layout.value = { ...layout.value, fields };
}

function patchSelected(patch: Record<string, unknown>): void {
  patchIndex(selectedIndex.value, patch);
}

function setFontSize(value: number): void {
  if (!Number.isFinite(value)) return;
  const fontSize = clamp(Math.round(value), 8, 300);
  patchSelected({ fontSize, minFontSize: autoMinFont(fontSize) });
}

function beginDrag(index: number, event: PointerEvent, mode: "move" | "resize"): void {
  if (tool.value) return;
  const field = layout.value.fields[index];
  if (!field) return;
  selectedIndex.value = index;
  panel.value = "zone";
  dragState.value = { index, pointerX: event.clientX, pointerY: event.clientY, initial: structuredClone(field), mode };
}

function onPointerMove(event: PointerEvent): void {
  const drag = dragState.value;
  if (!drag) return;
  const dx = Math.round((event.clientX - drag.pointerX) / scale.value);
  const dy = Math.round((event.clientY - drag.pointerY) / scale.value);
  const field = drag.initial;
  const fieldWidth = "size" in field ? field.size : field.width;
  const fieldHeight = "size" in field ? field.size : field.height;
  if (drag.mode === "move") {
    patchIndex(drag.index, {
      x: clamp(field.x + dx, 0, width.value - fieldWidth),
      y: clamp(field.y + dy, 0, height.value - fieldHeight),
    });
  } else if (field.key === "qr") {
    const size = clamp(field.size + Math.max(dx, dy), minQrSize.value, Math.min(width.value - field.x, height.value - field.y));
    patchIndex(drag.index, { size, margin: Math.min(64, field.margin) });
  } else {
    patchIndex(drag.index, {
      width: clamp(field.width + dx, 10, width.value - field.x),
      height: clamp(field.height + dy, 10, height.value - field.y),
    });
  }
}

function onPointerUp(): void {
  dragState.value = null;
}

function removeField(index: number): void {
  const fields = layout.value.fields.filter((_, position) => position !== index);
  layout.value = { ...layout.value, fields };
  selectedIndex.value = -1;
}

function onKeydown(event: KeyboardEvent): void {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement) return;
  if (event.key === "Escape") {
    tool.value = null;
    draft.value = null;
    drawStart.value = null;
    selectedIndex.value = -1;
    return;
  }
  const field = selectedField.value;
  if (!field) return;
  if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    removeField(selectedIndex.value);
    return;
  }
  const offsets: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const offset = offsets[event.key];
  if (!offset) return;
  event.preventDefault();
  const step = event.shiftKey ? 10 : 1;
  const fieldWidth = "size" in field ? field.size : field.width;
  const fieldHeight = "size" in field ? field.size : field.height;
  patchSelected({
    x: clamp(field.x + offset[0] * step, 0, width.value - fieldWidth),
    y: clamp(field.y + offset[1] * step, 0, height.value - fieldHeight),
  });
}

// ---------- Couleurs de l'application ----------

/** Couleur de l'événement. Le mode clair/sombre n'est plus fixé par le template (l'ancienne clé `mode` est retirée). */
function setThemeColor(primary: string | null): void {
  const updated: TicketLayout = { ...layout.value };
  if (primary) updated.theme = { primary: primary.toUpperCase() };
  else delete updated.theme;
  layout.value = updated;
}

// ---------- Image de fond ----------

async function acceptFile(file: File | undefined): Promise<void> {
  if (!file) return;
  if (!["image/png", "image/jpeg"].includes(file.type)) {
    toast.error("Choisissez une image PNG ou JPEG.");
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    toast.error("L'image ne doit pas dépasser 5 Mo.");
    return;
  }
  try {
    const image = await createImageBitmap(file);
    if (!sizeAccepted(image.width, image.height, true)) {
      image.close();
      toast.error(`L'image mesure ${image.width} × ${image.height} px : il faut au moins 300 px sur le petit côté et 600 px sur le grand.`);
      return;
    }
    if (image.width > 4000 || image.height > 4000) {
      pendingBitmap.value?.close();
      pendingBitmap.value = image;
      pendingFile.value = file;
      compressionOpen.value = true;
      return;
    }
    applyBackground(image, file);
  } catch {
    toast.error("Impossible de lire cette image.");
  }
}

function onFileSelected(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  void acceptFile(file);
}

function onDrop(event: DragEvent): void {
  dropActive.value = false;
  void acceptFile(event.dataTransfer?.files?.[0]);
}

function applyBackground(image: ImageBitmap, file: File | Blob): void {
  // Nouvelle image : les zones déjà placées sont conservées et mises à l'échelle.
  if (bitmap.value || templateExists.value) {
    const scaleX = image.width / width.value;
    const scaleY = image.height / height.value;
    const ratio = Math.min(scaleX, scaleY);
    layout.value = {
      ...layout.value,
      fields: layout.value.fields.map((field) => {
        const base = { ...field, x: Math.round(field.x * scaleX), y: Math.round(field.y * scaleY) };
        const candidate = "size" in field
          ? { ...base, size: Math.round(field.size * ratio) }
          : {
              ...base,
              width: Math.round(field.width * scaleX),
              height: Math.round(field.height * scaleY),
              fontSize: clamp(Math.round(field.fontSize * ratio), 8, 300),
              minFontSize: clamp(Math.round(field.minFontSize * ratio), 8, 300),
            };
        const parsed = layoutFieldSchema.safeParse(candidate);
        return parsed.success ? parsed.data : field;
      }),
    };
  }
  bitmap.value?.close();
  bitmap.value = image;
  backgroundFile.value = file;
  width.value = image.width;
  height.value = image.height;
  if (!layout.value.fields.length) tool.value = "eventName";
  void nextTick(() => {
    attachResizeObserver();
    void renderCanvas();
  });
}

async function compressBackground(): Promise<void> {
  const image = pendingBitmap.value;
  const sourceFile = pendingFile.value;
  if (!image || !sourceFile) return;
  const factor = Math.min(2000 / image.width, 4000 / image.height);
  const resized = document.createElement("canvas");
  resized.width = Math.round(image.width * factor);
  resized.height = Math.round(image.height * factor);
  if (!sizeAccepted(resized.width, resized.height)) {
    toast.error("Cette image ne peut pas être réduite sans devenir trop petite.");
    return;
  }
  resized.getContext("2d")?.drawImage(image, 0, 0, resized.width, resized.height);
  const blob = await new Promise<Blob | null>((resolve) => resized.toBlob(resolve, "image/png"));
  if (!blob) {
    toast.error("Impossible de réduire l'image.");
    return;
  }
  const file = new File([blob], sourceFile.name.replace(/\.[^.]+$/, ".png"), { type: "image/png" });
  const reduced = await createImageBitmap(file);
  image.close();
  pendingBitmap.value = null;
  pendingFile.value = null;
  compressionOpen.value = false;
  applyBackground(reduced, file);
}

function cancelCompression(): void {
  pendingBitmap.value?.close();
  pendingBitmap.value = null;
  pendingFile.value = null;
  compressionOpen.value = false;
}

// ---------- Chargement / enregistrement ----------

function setBaseline(): void {
  baseline.value = JSON.stringify({ width: width.value, height: height.value, layout: layout.value });
  backgroundFile.value = undefined;
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [event, template, categories] = await Promise.all([
      getEvent(eventId),
      getTemplate(eventId, categoryId) as Promise<TemplateData | null>,
      listCategories(eventId),
    ]);
    const category = categories.find((item) => item.id === categoryId);
    if (!category) throw new Error("Classe de billet introuvable.");
    categoryName.value = category.name;
    categoryPrice.value = category.price;
    categorySeats.value = category.seats;
    eventName.value = event.name;
    eventStartsAt.value = event.startsAt;
    eventLocation.value = event.location;
    if (template) {
      templateExists.value = true;
      width.value = template.width;
      height.value = template.height;
      layout.value = structuredClone(template.layout);
      bitmap.value = await createImageBitmap(await getTemplateBackground(eventId, categoryId, template));
    }
    setBaseline();
    await loadTemplateFonts();
  } catch (error) {
    toast.error(error instanceof ApiError || error instanceof Error ? error.message : "Impossible de charger le template.");
    await router.replace(`/admin/evenements/${eventId}`);
  } finally {
    loading.value = false;
  }
}

async function save(): Promise<void> {
  if (issues.value.length) {
    toast.error(issues.value[0]);
    return;
  }
  saving.value = true;
  try {
    await saveTemplate(eventId, categoryId, layout.value, backgroundFile.value);
    templateExists.value = true;
    theme.invalidate(eventId);
    setBaseline();
    toast.success("Billet enregistré : les nouveaux billets utilisent ce modèle.");
    await router.replace(`/admin/evenements/${eventId}?onglet=classes`);
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : "Enregistrement impossible.");
  } finally {
    saving.value = false;
  }
}

function resolveLeave(allow: boolean): void {
  leaveOpen.value = false;
  leaveResolver.value?.(allow);
  leaveResolver.value = null;
}

onBeforeRouteLeave(() => {
  if (!dirty.value) return true;
  leaveOpen.value = true;
  return new Promise<boolean>((resolve) => {
    leaveResolver.value = resolve;
  });
});

watch(bitmap, (image) => {
  sampleBackground(image);
  imageTheme.value = image ? analyzeImage(image, 8) : { palette: [], accent: null };
});
watch([renderTemplate, previewData], () => void renderCanvas(), { deep: true });
watch(loading, async (isLoading) => {
  if (isLoading) return;
  await nextTick();
  attachResizeObserver();
  void renderCanvas();
});
onMounted(() => {
  void load();
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("keydown", onKeydown);
});
onUnmounted(() => {
  window.removeEventListener("pointermove", onPointerMove);
  window.removeEventListener("pointerup", onPointerUp);
  window.removeEventListener("keydown", onKeydown);
  resizeObserver?.disconnect();
  bitmap.value?.close();
  pendingBitmap.value?.close();
});
</script>

<template>
  <div>
    <input
      ref="fileInput"
      type="file"
      accept="image/png,image/jpeg"
      class="sr-only"
      @change="onFileSelected"
    >
    <button
      class="back-link"
      @click="router.push(`/admin/evenements/${eventId}?onglet=classes`)"
    >
      <ArrowLeft :size="16" />{{ eventName }}
    </button>

    <BaseSpinner v-if="loading" />

    <!-- Étape 1 : importer un fond vierge -->
    <section
      v-else-if="needsVisual"
      class="mx-auto mt-2 max-w-2xl"
    >
      <h1 class="page-title">
        Billet « {{ categoryName }} » <span class="font-normal text-fg-muted">· {{ eventName }}</span>
      </h1>
      <p class="mt-2 text-[0.9375rem] leading-relaxed text-fg-muted">
        Importez une image de fond décorée, <strong class="font-medium text-fg">sans texte</strong>. Vous dessinerez ensuite vous-même,
        à la souris, les zones du nom, du QR code, de la date…
      </p>
      <div
        class="mt-6 flex min-h-[300px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors"
        :class="dropActive ? 'border-primary bg-primary-soft' : 'border-line-strong bg-surface hover:border-fg-subtle'"
        role="button"
        tabindex="0"
        @click="fileInput?.click()"
        @keydown.enter="fileInput?.click()"
        @dragover.prevent="dropActive = true"
        @dragleave.prevent="dropActive = false"
        @drop.prevent="onDrop"
      >
        <span class="grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-fg"><ImageUp :size="26" /></span>
        <p class="mt-5 text-lg font-semibold">
          Importer l'image de fond
        </p>
        <p class="mt-1 text-sm text-fg-muted">
          Glissez l'image ici ou cliquez pour la choisir
        </p>
        <p class="mt-5 text-xs text-fg-subtle">
          PNG ou JPEG · 5 Mo maximum · au moins 300 × 600 px, portrait, paysage ou bandeau (1080 px conseillé sur le grand côté)
        </p>
      </div>
      <p class="mt-4 text-sm text-fg-muted">
        En attendant, les billets utilisent le modèle par défaut : l'événement fonctionne déjà.
      </p>
    </section>

    <!-- Étape 2 : dessiner les zones -->
    <template v-else>
      <header class="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div class="min-w-0">
          <h1 class="page-title">
            Billet « {{ categoryName }} » <span class="font-normal text-fg-muted">· {{ eventName }}</span>
          </h1>
          <ol class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <li
              v-for="step in steps"
              :key="step.label"
              class="flex items-center gap-1.5"
              :class="step.done ? 'text-fg' : 'text-fg-muted'"
            >
              <span
                class="grid h-4 w-4 place-items-center rounded-full"
                :class="step.done ? 'bg-ok text-white' : 'border border-line-strong'"
              >
                <Check
                  v-if="step.done"
                  :size="10"
                  :stroke-width="3"
                />
              </span>
              {{ step.label }}
            </li>
          </ol>
        </div>
        <div class="flex w-full gap-2 sm:w-auto">
          <BaseButton
            class="flex-1 sm:flex-none"
            variant="secondary"
            @click="fileInput?.click()"
          >
            <ImageUp :size="17" />Changer le fond
          </BaseButton>
          <BaseButton
            class="flex-1 sm:flex-none"
            :disabled="issues.length > 0"
            :loading="saving"
            @click="save"
          >
            <Save :size="17" />Enregistrer
          </BaseButton>
        </div>
      </header>

      <!-- Palette des éléments à placer -->
      <div class="mt-5 rounded-xl border border-line bg-surface p-3">
        <p class="mb-2 px-1 text-sm text-fg-muted">
          <template v-if="tool">
            <Crosshair
              :size="15"
              class="mr-1 inline text-primary-ink"
            />Tracez la zone « <strong class="font-medium text-fg">{{ LABELS[tool] }}</strong> » sur l'image (ou cliquez pour une taille par défaut). Échap pour annuler.
          </template>
          <template v-else>
            Choisissez un élément, puis dessinez sa zone sur l'image avec la souris.
          </template>
        </p>
        <div class="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
          <button
            v-for="element in paletteElements"
            :key="element.key"
            type="button"
            class="chip"
            :class="{
              'chip-active': tool === element.key,
              '!border-ok/40 !text-fg': tool !== element.key && placedKeys.has(element.key),
            }"
            :aria-pressed="tool === element.key"
            @click="chooseElement(element.key)"
          >
            <Check
              v-if="placedKeys.has(element.key) && element.single"
              :size="14"
              class="text-ok-ink"
            />
            <component
              :is="element.icon"
              v-else
              :size="14"
            />
            {{ element.label }}
          </button>
        </div>
      </div>

      <div class="mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <!-- Zone de dessin -->
        <div
          class="min-w-0 rounded-2xl border border-line bg-[repeating-conic-gradient(rgb(var(--surface-2))_0%_25%,rgb(var(--surface))_0%_50%)] bg-[length:20px_20px] p-3 pt-7 sm:p-6 sm:pt-8"
          @dragover.prevent="dropActive = true"
          @dragleave.prevent="dropActive = false"
          @drop.prevent="onDrop"
        >
          <div
            ref="stageElement"
            class="relative mx-auto w-full select-none shadow-pop"
            :style="{ maxWidth: `min(100%, calc((100vh - 19rem) * ${width / height}))` }"
          >
            <canvas
              ref="canvas"
              class="block h-auto w-full"
              aria-label="Billet en cours de création"
            />
            <template v-if="showFrames">
              <FieldBox
                v-for="(field, index) in layout.fields"
                :key="`${field.key}-${index}`"
                :field="field"
                :scale="scale"
                :selected="selectedIndex === index"
                :label="LABELS[field.key] ?? field.key"
                :compact="canvasDisplayWidth < 420"
                @select="selectedIndex = index; panel = 'zone'"
                @drag-start="(event, mode) => beginDrag(index, event, mode)"
              />
            </template>
            <!-- Calque de dessin, actif quand un élément est choisi -->
            <div
              v-if="tool"
              class="absolute inset-0 z-20 cursor-crosshair touch-none"
              @pointerdown.prevent="startDrawing"
              @pointermove="moveDrawing"
              @pointerup="finishDrawing"
              @pointercancel="finishDrawing"
            >
              <div
                v-if="draft"
                class="pointer-events-none absolute border-2 border-dashed border-[#FF5A1F] bg-[#FF5A1F]/15"
                :style="{ left: `${draft.x * scale}px`, top: `${draft.y * scale}px`, width: `${draft.width * scale}px`, height: `${draft.height * scale}px` }"
              />
            </div>
          </div>
          <div class="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-fg-muted">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium hover:bg-surface-2 hover:text-fg"
              @click="showFrames = !showFrames"
            >
              <EyeOff
                v-if="showFrames"
                :size="14"
              /><Eye
                v-else
                :size="14"
              />
              {{ showFrames ? "Masquer les cadres" : "Afficher les cadres" }}
            </button>
            <span class="hidden sm:inline">Glisser pour déplacer · poignée orange pour redimensionner · Suppr pour effacer</span>
          </div>
        </div>

        <!-- Panneau -->
        <aside class="space-y-4 lg:sticky lg:top-8">
          <div
            class="grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1"
            role="tablist"
          >
            <button
              v-for="item in [{ key: 'zone', label: 'Zone' }, { key: 'couleurs', label: 'Couleurs de l\'app' }]"
              :key="item.key"
              role="tab"
              :aria-selected="panel === item.key"
              class="min-h-9 rounded-md text-sm font-medium transition-colors"
              :class="panel === item.key ? 'bg-surface text-fg shadow-card' : 'text-fg-muted hover:text-fg'"
              @click="panel = item.key as Panel"
            >
              {{ item.label }}
            </button>
          </div>

          <!-- Réglages de la zone sélectionnée -->
          <template v-if="panel === 'zone'">
            <div
              v-if="!selectedField"
              class="rounded-xl border border-dashed border-line-strong p-5 text-center text-sm text-fg-muted"
            >
              Cliquez sur une zone de l'image pour régler sa taille, sa police et sa couleur.
            </div>

            <div
              v-else
              class="space-y-4 rounded-xl border border-line bg-surface p-4"
            >
              <div class="flex items-center justify-between gap-2">
                <h2 class="section-title">
                  {{ LABELS[selectedField.key] }}
                </h2>
                <BaseButton
                  size="sm"
                  variant="ghost"
                  class="!text-danger-ink hover:!bg-danger-soft"
                  @click="removeField(selectedIndex)"
                >
                  <Trash2 :size="15" />Supprimer
                </BaseButton>
              </div>

              <template v-if="selectedText">
                <div class="space-y-2">
                  <label class="flex items-center justify-between gap-3">
                    <span class="field-label">Libellé au-dessus</span>
                    <input
                      type="checkbox"
                      class="h-[18px] w-[18px] accent-[rgb(var(--primary))]"
                      :checked="Boolean(selectedText.label)"
                      @change="patchSelected({ label: ($event.target as HTMLInputElement).checked ? (DEFAULT_FIELD_LABELS[selectedText.key] ?? LABELS[selectedText.key]) : undefined })"
                    >
                  </label>
                  <input
                    v-if="selectedText.label"
                    type="text"
                    maxlength="40"
                    class="field"
                    :value="selectedText.label"
                    aria-label="Texte du libellé"
                    @input="($event.target as HTMLInputElement).value.trim() && patchSelected({ label: ($event.target as HTMLInputElement).value })"
                    @change="!($event.target as HTMLInputElement).value.trim() && patchSelected({ label: undefined })"
                  >
                </div>

                <label class="block space-y-2">
                  <span class="flex items-center justify-between">
                    <span class="field-label">Taille du texte</span>
                    <span class="flex items-center gap-1">
                      <input
                        type="number"
                        min="8"
                        max="300"
                        class="h-8 w-16 rounded-md border border-line-strong bg-surface px-2 text-right text-sm tabular"
                        :value="selectedText.fontSize"
                        @change="setFontSize(Number(($event.target as HTMLInputElement).value))"
                      >
                      <span class="text-xs text-fg-muted">px</span>
                    </span>
                  </span>
                  <input
                    type="range"
                    min="8"
                    :max="Math.max(40, Math.min(300, Math.round(selectedText.height * 1.2)))"
                    class="w-full accent-[rgb(var(--primary))]"
                    :value="selectedText.fontSize"
                    @input="setFontSize(Number(($event.target as HTMLInputElement).value))"
                  >
                  <span class="block text-xs text-fg-muted">Si le texte est trop long, il rétrécit automatiquement pour tenir dans sa zone.</span>
                </label>

                <label class="block space-y-1.5">
                  <span class="field-label">Police</span>
                  <select
                    :value="selectedText.fontFamily"
                    class="field"
                    :style="{ fontFamily: selectedText.fontFamily }"
                    @change="patchSelected({ fontFamily: ($event.target as HTMLSelectElement).value })"
                  >
                    <option
                      v-for="font in allowedFonts"
                      :key="font"
                      :style="{ fontFamily: font }"
                    >
                      {{ font }}
                    </option>
                  </select>
                </label>

                <div class="flex flex-wrap items-center gap-2">
                  <div
                    class="flex rounded-lg border border-line-strong p-0.5"
                    role="group"
                    aria-label="Alignement"
                  >
                    <button
                      v-for="option in [{ value: 'left', icon: AlignLeft, label: 'Gauche' }, { value: 'center', icon: AlignCenter, label: 'Centré' }, { value: 'right', icon: AlignRight, label: 'Droite' }]"
                      :key="option.value"
                      class="grid h-9 w-9 place-items-center rounded-md transition-colors"
                      :class="selectedText.align === option.value ? 'bg-fg text-canvas' : 'text-fg-muted hover:bg-surface-2'"
                      :aria-label="option.label"
                      :aria-pressed="selectedText.align === option.value"
                      @click="patchSelected({ align: option.value })"
                    >
                      <component
                        :is="option.icon"
                        :size="16"
                      />
                    </button>
                  </div>
                  <button
                    class="h-10 rounded-lg border px-3 text-sm font-bold transition-colors"
                    :class="selectedText.fontWeight === 700 ? 'border-fg bg-fg text-canvas' : 'border-line-strong text-fg-muted hover:bg-surface-2'"
                    :aria-pressed="selectedText.fontWeight === 700"
                    @click="patchSelected({ fontWeight: selectedText.fontWeight === 700 ? 400 : 700 })"
                  >
                    Gras
                  </button>
                  <button
                    class="h-10 rounded-lg border px-3 text-sm font-medium transition-colors"
                    :class="selectedText.uppercase ? 'border-fg bg-fg text-canvas' : 'border-line-strong text-fg-muted hover:bg-surface-2'"
                    :aria-pressed="selectedText.uppercase"
                    @click="patchSelected({ uppercase: !selectedText.uppercase })"
                  >
                    MAJ
                  </button>
                </div>

                <div class="space-y-1.5">
                  <span class="field-label">Couleur du texte</span>
                  <div class="flex flex-wrap items-center gap-2">
                    <label class="relative h-9 w-9 cursor-pointer overflow-hidden rounded-full ring-1 ring-black/15">
                      <span
                        class="absolute inset-0"
                        :style="{ background: selectedText.color }"
                      />
                      <input
                        type="color"
                        class="absolute inset-0 cursor-pointer opacity-0"
                        :value="selectedText.color"
                        aria-label="Choisir une couleur"
                        @input="patchSelected({ color: ($event.target as HTMLInputElement).value.toUpperCase() })"
                      >
                    </label>
                    <button
                      v-for="swatch in ['#111111', '#FFFFFF', ...imageTheme.palette.slice(0, 5).map((item) => item.hex)]"
                      :key="swatch"
                      class="h-7 w-7 rounded-full ring-1 ring-black/15 transition-transform hover:scale-110"
                      :class="selectedText.color === swatch ? 'outline outline-2 outline-offset-2 outline-fg' : ''"
                      :style="{ background: swatch }"
                      :aria-label="`Couleur ${swatch}`"
                      @click="patchSelected({ color: swatch })"
                    />
                  </div>
                </div>

                <BaseInput
                  v-if="selectedText.key === 'customText'"
                  :model-value="selectedText.text ?? ''"
                  label="Texte affiché"
                  @update:model-value="patchSelected({ text: $event || ' ' })"
                />
              </template>

              <template v-else-if="selectedQr">
                <p class="text-sm text-fg-muted">
                  Taille : <span class="font-medium text-fg tabular">{{ selectedQr.size }} px</span> (minimum {{ minQrSize }} px pour un scan fiable).
                </p>
                <div class="grid grid-cols-2 gap-3">
                  <label class="space-y-1.5">
                    <span class="field-label">Couleur du QR</span>
                    <span class="field flex items-center gap-2"><input
                      type="color"
                      class="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      :value="selectedQr.darkColor"
                      @input="patchSelected({ darkColor: ($event.target as HTMLInputElement).value.toUpperCase() })"
                    ><span class="font-mono text-xs">{{ selectedQr.darkColor }}</span></span>
                  </label>
                  <label class="space-y-1.5">
                    <span class="field-label">Fond du QR</span>
                    <span class="field flex items-center gap-2"><input
                      type="color"
                      class="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                      :value="selectedQr.lightColor"
                      @input="patchSelected({ lightColor: ($event.target as HTMLInputElement).value.toUpperCase() })"
                    ><span class="font-mono text-xs">{{ selectedQr.lightColor }}</span></span>
                  </label>
                </div>
                <p class="text-xs text-fg-muted">
                  Gardez un QR foncé sur fond clair : c'est ce qui garantit un scan rapide à la porte.
                </p>
              </template>
            </div>

            <div class="rounded-xl border border-line bg-surface p-4">
              <BaseInput
                v-model="sampleLastName"
                label="Nom d'exemple"
                hint="Tapez un nom long pour vérifier qu'il tient dans sa zone."
              />
            </div>
          </template>

          <!-- Couleurs de l'application gestionnaire / agent -->
          <div
            v-else
            class="space-y-5 rounded-xl border border-line bg-surface p-4"
          >
            <p class="text-sm leading-relaxed text-fg-muted">
              Choisissez la couleur qui marque l'événement. Les gestionnaires et les agents l'ont dans leur application, en thème clair ou sombre selon leur préférence. L'administration ne change pas.
            </p>

            <div>
              <p class="field-label mb-2">
                Couleur de l'événement
              </p>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  class="flex h-9 items-center gap-2 rounded-full border pl-1 pr-3 text-sm transition-colors"
                  :class="!chosenColor ? 'border-fg' : 'border-line hover:border-line-strong'"
                  @click="setThemeColor(null)"
                >
                  <span
                    class="h-7 w-7 rounded-full ring-1 ring-black/10"
                    :style="{ background: imageTheme.accent ?? '#1A1917' }"
                  />Auto
                </button>
                <button
                  v-for="swatch in imageTheme.palette.filter((item) => item.vivid)"
                  :key="swatch.hex"
                  class="h-9 w-9 rounded-full ring-1 ring-black/10 transition-transform hover:scale-110"
                  :class="chosenColor === swatch.hex ? 'outline outline-2 outline-offset-2 outline-fg' : ''"
                  :style="{ background: swatch.hex }"
                  :aria-label="`Choisir ${swatch.hex}`"
                  @click="setThemeColor(swatch.hex)"
                />
                <label class="relative h-9 w-9 cursor-pointer overflow-hidden rounded-full border border-dashed border-line-strong">
                  <span class="absolute inset-0 grid place-items-center text-lg text-fg-muted">+</span>
                  <input
                    type="color"
                    class="absolute inset-0 cursor-pointer opacity-0"
                    :value="effectiveColor ?? '#1A1917'"
                    aria-label="Autre couleur"
                    @input="setThemeColor(($event.target as HTMLInputElement).value)"
                  >
                </label>
              </div>
              <p
                v-if="!chosenColor"
                class="mt-1.5 text-xs text-fg-muted"
              >
                Auto : {{ imageTheme.accent ? `la couleur dominante du fond (${imageTheme.accent})` : "aucune couleur vive détectée, accent neutre" }}.
              </p>
            </div>

            <div class="border-t border-line pt-4">
              <div class="mb-3 flex items-center justify-between gap-2">
                <p class="eyebrow">
                  Aperçu côté gestionnaire
                </p>
                <div class="flex rounded-md bg-surface-2 p-0.5 text-xs">
                  <button
                    v-for="option in [{ value: 'light', label: 'Clair' }, { value: 'dark', label: 'Sombre' }] as const"
                    :key="option.value"
                    class="rounded px-2 py-1 font-medium transition-colors"
                    :class="previewMode === option.value ? 'bg-surface text-fg shadow-card' : 'text-fg-muted'"
                    @click="previewMode = option.value"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </div>
              <ThemePreview
                :color="effectiveColor"
                :mode="previewMode"
                :event-name="eventName"
              />
            </div>
          </div>

          <p
            v-if="qrContrastWarning"
            class="flex gap-2 rounded-xl bg-warn-soft p-3 text-sm text-warn-ink"
          >
            <TriangleAlert
              :size="17"
              class="mt-0.5 shrink-0"
            />Le contraste du QR est faible : choisissez un QR foncé sur fond clair.
          </p>
          <ul
            v-if="issues.length"
            class="space-y-1 rounded-xl bg-danger-soft p-4 text-sm text-danger-ink"
          >
            <li
              v-for="issue in issues"
              :key="issue"
            >
              {{ issue }}
            </li>
          </ul>
        </aside>
      </div>
    </template>

    <BaseModal
      v-model="compressionOpen"
      title="Image trop grande"
    >
      <p class="mb-6 text-[0.9375rem] leading-relaxed text-fg-muted">
        L'image dépasse 4000 px. La réduire automatiquement à 2000 px de large ? La qualité reste largement suffisante pour un billet sur téléphone.
      </p>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <BaseButton
          variant="secondary"
          @click="cancelCompression"
        >
          Annuler
        </BaseButton>
        <BaseButton @click="compressBackground">
          Réduire l'image
        </BaseButton>
      </div>
    </BaseModal>
    <BaseModal
      :model-value="leaveOpen"
      title="Modifications non enregistrées"
      @update:model-value="(open) => { if (!open) resolveLeave(false); }"
    >
      <p class="mb-6 text-[0.9375rem] text-fg-muted">
        Quitter sans enregistrer vos modifications ?
      </p>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <BaseButton
          variant="secondary"
          @click="resolveLeave(false)"
        >
          Continuer l'édition
        </BaseButton>
        <BaseButton
          variant="danger"
          @click="resolveLeave(true)"
        >
          Quitter sans enregistrer
        </BaseButton>
      </div>
    </BaseModal>
  </div>
</template>
