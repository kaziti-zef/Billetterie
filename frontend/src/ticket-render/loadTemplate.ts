import { getTemplate, getTemplateBackground } from "../api/templates";
import { defaultTemplate } from "./defaultTemplate";
import type { RenderableTemplate } from "./renderTicket";

/** Template d'une classe de billet, ou le modèle par défaut si la classe n'en a pas. */
export async function loadRenderableTemplate(
  eventId: string,
  categoryId: string,
): Promise<RenderableTemplate> {
  const template = await getTemplate(eventId, categoryId);
  if (!template) return defaultTemplate;
  const background = await getTemplateBackground(eventId, categoryId, template);
  return { ...template, background, isDefault: false as const };
}
