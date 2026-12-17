import { getTemplate, getTemplateBackground } from "../api/templates";
import { defaultTemplate } from "./defaultTemplate";
import type { RenderableTemplate } from "./renderTicket";

export async function loadRenderableTemplate(
  eventId: string,
): Promise<RenderableTemplate> {
  const template = await getTemplate(eventId);
  if (!template) return defaultTemplate;
  const background = await getTemplateBackground(eventId, template);
  return { ...template, background, isDefault: false as const };
}
