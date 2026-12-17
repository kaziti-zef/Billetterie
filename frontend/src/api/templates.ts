import { api } from "./client";
import type { TicketLayout } from "../ticket-render/layout.schema";

export interface TemplateData {
  width: number;
  height: number;
  layout: TicketLayout;
  version: number;
  updatedAt: string;
  backgroundUrl: string;
}

const backgroundCache = new Map<string, ImageBitmap>();

/** Le template appartient à une classe de billet. */
function templatePath(eventId: string, categoryId: string): string {
  return `/events/${eventId}/categories/${categoryId}/template`;
}

export async function getTemplate(eventId: string, categoryId: string): Promise<TemplateData | null> {
  try {
    const { data } = await api.get<{ data: TemplateData }>(templatePath(eventId, categoryId));
    return data.data;
  } catch (error) {
    if (typeof error === "object" && error !== null && "status" in error && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function getTemplateBackground(
  eventId: string,
  categoryId: string,
  template: TemplateData,
): Promise<ImageBitmap> {
  const stamp = `${template.version}-${Date.parse(template.updatedAt)}`;
  const key = `${eventId}:${categoryId}:${stamp}`;
  const cached = backgroundCache.get(key);
  if (cached) return cached;

  // La version dans l'URL garantit qu'un nouveau visuel n'est jamais masqué par le cache HTTP.
  const { data } = await api.get<Blob>(
    `${templatePath(eventId, categoryId)}/background`,
    { responseType: "blob", params: { v: stamp } },
  );
  const bitmap = await createImageBitmap(data);
  backgroundCache.set(key, bitmap);
  return bitmap;
}

export async function saveTemplate(
  eventId: string,
  categoryId: string,
  layout: TicketLayout,
  background?: File | Blob,
): Promise<TemplateData> {
  const body = new FormData();
  body.append("layout", JSON.stringify(layout));
  if (background) body.append("background", background);
  const { data } = await api.put<{ data: TemplateData }>(templatePath(eventId, categoryId), body);
  clearTemplateCache(eventId);
  return data.data;
}

export async function deleteTemplate(eventId: string, categoryId: string): Promise<void> {
  await api.delete(templatePath(eventId, categoryId));
  clearTemplateCache(eventId);
}

export function clearTemplateCache(eventId?: string): void {
  if (!eventId) {
    backgroundCache.forEach((bitmap) => bitmap.close());
    backgroundCache.clear();
    return;
  }
  for (const [key, bitmap] of backgroundCache) {
    if (key.startsWith(`${eventId}:`)) {
      bitmap.close();
      backgroundCache.delete(key);
    }
  }
}
