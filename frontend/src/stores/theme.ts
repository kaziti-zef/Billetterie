import { ref } from "vue";
import { defineStore } from "pinia";
import { getEvent } from "../api/events";
import { listCategories } from "../api/categories";
import { getTemplate, getTemplateBackground } from "../api/templates";
import { applyEventColor } from "../theme/eventTheme";
import { analyzeImage } from "../theme/palette";

const STORAGE_KEY = "billetterie.theme";

interface EventTheme {
  eventId: string;
  eventName: string | null;
  color: string | null;
}

function readStored(): EventTheme | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof value === "object" && value !== null && "eventId" in value && typeof value.eventId === "string") {
      return {
        eventId: value.eventId,
        eventName: "eventName" in value && typeof value.eventName === "string" ? value.eventName : null,
        color: "color" in value && typeof value.color === "string" ? value.color : null,
      };
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
  return null;
}

/**
 * Couleur d'un événement : celle du template de sa première classe qui en a un
 * (`layout.theme.primary` choisie par l'admin, sinon la couleur vive dominante du fond).
 * Aucune classe avec template : pas de couleur (accent neutre).
 */
export async function resolveEventColor(eventId: string): Promise<string | null> {
  const categories = await listCategories(eventId);
  const withTemplate = categories.find((category) => category.hasTemplate);
  if (!withTemplate) return null;
  const template = await getTemplate(eventId, withTemplate.id);
  if (!template) return null;
  if (template.layout.theme?.primary) return template.layout.theme.primary;
  const background = await getTemplateBackground(eventId, withTemplate.id, template);
  return analyzeImage(background).accent;
}

/**
 * Thème des gestionnaires et des agents : l'interface prend la couleur du template
 * de l'événement en cours. L'administration n'est jamais thémée.
 */
export const useThemeStore = defineStore("theme", () => {
  const stored = readStored();
  const eventId = ref<string | null>(stored?.eventId ?? null);
  const eventName = ref<string | null>(stored?.eventName ?? null);
  const color = ref<string | null>(stored?.color ?? null);
  // Cache de session seulement : la valeur mémorisée sert à l'affichage immédiat, puis elle est recalculée.
  const cache = new Map<string, EventTheme>();
  let request = 0;

  function commit(theme: EventTheme | null): void {
    eventId.value = theme?.eventId ?? null;
    eventName.value = theme?.eventName ?? null;
    color.value = theme?.color ?? null;
    applyEventColor(color.value);
    if (theme) localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
    else localStorage.removeItem(STORAGE_KEY);
  }

  /** Affiche immédiatement la dernière couleur connue (évite un flash au rechargement). */
  function restore(): void {
    if (eventId.value) applyEventColor(color.value);
  }

  async function setEvent(id: string | null): Promise<void> {
    const current = ++request;
    if (!id) {
      commit(null);
      return;
    }
    const cached = cache.get(id);
    if (cached) {
      commit(cached);
      return;
    }
    try {
      const [event, color] = await Promise.all([getEvent(id), resolveEventColor(id).catch(() => null)]);
      const theme = { eventId: id, eventName: event.name, color };
      cache.set(id, theme);
      if (current === request) commit(theme);
    } catch {
      if (current === request) commit(null);
    }
  }

  /** À appeler après la modification d'un template pour recalculer la couleur. */
  function invalidate(id?: string): void {
    if (id) cache.delete(id);
    else cache.clear();
  }

  function reset(): void {
    request += 1;
    cache.clear();
    commit(null);
  }

  return { eventId, eventName, color, restore, setEvent, invalidate, reset };
});
