import QRCode from "qrcode";
import { formatDate, formatPrice, formatTime } from "../lib/format";
import { formatPhone } from "../lib/phone";
import { defaultTemplate } from "./defaultTemplate";
import { layoutSchema, type TicketLayout } from "./layout.schema";

export interface TicketRenderData {
  firstName: string;
  lastName: string;
  /** Absent au scan : l'API ne renvoie jamais le téléphone à l'agent. */
  phone?: string | null;
  /** Deuxième personne d'un billet couple. */
  secondFirstName?: string | null;
  secondLastName?: string | null;
  /** Classe et prix du billet (« VIP », 15000). */
  categoryName?: string | null;
  price?: number | null;
  reference: string;
  qrPayload: string | null;
  eventName: string;
  eventStartsAt: string;
  eventLocation: string | null;
  cancelled: boolean;
}

export interface RenderableTemplate {
  width: number;
  height: number;
  layout: TicketLayout;
  background?: ImageBitmap;
  isDefault?: boolean;
}

function fieldValue(
  key: string,
  data: TicketRenderData,
  text?: string,
): string {
  switch (key) {
    case "lastName": return data.lastName;
    case "firstName": return data.firstName;
    case "phone": return data.phone ? formatPhone(data.phone) : "";
    // Nom puis prénoms, tels que saisis (l'option « MAJ » de la zone met tout en capitales).
    case "fullName": return `${data.lastName} ${data.firstName}`;
    // « & » distingue la deuxième personne d'un billet couple sur n'importe quel visuel.
    case "secondFullName": return data.secondLastName ? `& ${data.secondLastName} ${data.secondFirstName ?? ""}`.trim() : "";
    case "category": return data.categoryName ?? "";
    case "price": return data.price === undefined || data.price === null ? "" : formatPrice(data.price);
    case "eventName": return data.eventName;
    case "eventDate": return formatDate(data.eventStartsAt);
    case "eventTime": return formatTime(data.eventStartsAt);
    case "eventLocation": return data.eventLocation ?? "";
    case "reference": return data.reference;
    case "customText": return text ?? "";
    default: return "";
  }
}

function fitText(
  context: CanvasRenderingContext2D,
  value: string,
  width: number,
  fontFamily: string,
  fontWeight: number,
  fontSize: number,
  minFontSize: number,
): { value: string; size: number } {
  let size = fontSize;
  context.font = `${fontWeight} ${size}px "${fontFamily}"`;
  while (context.measureText(value).width > width && size > minFontSize) {
    size -= 1;
    context.font = `${fontWeight} ${size}px "${fontFamily}"`;
  }
  if (context.measureText(value).width <= width) return { value, size };

  let shortened = value;
  while (shortened.length > 1 && context.measureText(`${shortened}…`).width > width) {
    shortened = shortened.slice(0, -1);
  }
  return { value: `${shortened}…`, size };
}

function drawDefaultBackground(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, width, height);
  // En-tête encre + filet d'accent.
  context.fillStyle = "#1A1917";
  context.fillRect(0, 0, width, 330);
  context.fillStyle = "#E2541B";
  context.fillRect(0, 330, width, 6);
  // Ligne de découpe (pointillés + encoches) au-dessus de la mention du bas.
  const tearY = 1400;
  context.fillStyle = "#EDEBE7";
  context.beginPath();
  context.arc(0, tearY, 30, 0, Math.PI * 2);
  context.arc(width, tearY, 30, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#D6D3CC";
  context.lineWidth = 3;
  context.setLineDash([14, 12]);
  context.beginPath();
  context.moveTo(54, tearY);
  context.lineTo(width - 54, tearY);
  context.stroke();
  context.setLineDash([]);
}

/**
 * Dessine sans valider le layout : utilisé par l'éditeur pendant la création des zones
 * (layout encore incomplet, par exemple sans QR).
 */
export async function drawTicketUnchecked(
  canvas: HTMLCanvasElement,
  template: RenderableTemplate,
  data: TicketRenderData,
): Promise<void> {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Impossible de préparer l'aperçu du billet.");
  canvas.width = template.width;
  canvas.height = template.height;
  await Promise.all(
    template.layout.fields.flatMap((field) =>
      field.key === "qr"
        ? []
        : [
            document.fonts.load(
              `${field.fontWeight} ${field.fontSize}px "${field.fontFamily}"`,
            ),
          ],
    ),
  );

  if (template.background) {
    context.drawImage(template.background, 0, 0, template.width, template.height);
  } else {
    drawDefaultBackground(context, template.width, template.height);
  }

  for (const field of template.layout.fields) {
    if (field.key === "qr") {
      context.fillStyle = field.lightColor;
      context.fillRect(field.x, field.y, field.size, field.size);
      if (data.qrPayload) {
        const innerSize = field.size - field.margin * 2;
        const qrCanvas = document.createElement("canvas");
        await QRCode.toCanvas(qrCanvas, data.qrPayload, {
          errorCorrectionLevel: "M",
          margin: 0,
          width: innerSize,
          color: { dark: field.darkColor, light: field.lightColor },
        });
        context.imageSmoothingEnabled = false;
        context.drawImage(qrCanvas, field.x + field.margin, field.y + field.margin, innerSize, innerSize);
        context.imageSmoothingEnabled = true;
      } else {
        context.fillStyle = field.darkColor;
        context.font = '700 24px "Inter"';
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("Saisie manuelle", field.x + field.size / 2, field.y + field.size / 2);
      }
      continue;
    }

    let value = fieldValue(field.key, data, field.text);
    if (field.uppercase) value = value.toLocaleUpperCase("fr-FR");
    const fitted = fitText(
      context,
      value,
      field.width,
      field.fontFamily,
      field.fontWeight,
      field.fontSize,
      field.minFontSize,
    );
    const x =
      field.align === "left"
        ? field.x
        : field.align === "center"
          ? field.x + field.width / 2
          : field.x + field.width;
    context.fillStyle = field.color;
    context.textAlign = field.align;
    context.textBaseline = "middle";

    // Libellé : en petites capitales au-dessus de la valeur, dans la même zone.
    let valueTop = field.y;
    if (field.label) {
      const labelSize = Math.max(8, Math.min(Math.round(fitted.size * 0.42), Math.round(field.height * 0.35)));
      const band = Math.round(labelSize * 1.4);
      context.save();
      context.globalAlpha = 0.72;
      context.font = `700 ${labelSize}px "${field.fontFamily}"`;
      if ("letterSpacing" in context) context.letterSpacing = `${Math.round(labelSize * 0.08)}px`;
      const label = fitText(context, field.label.toLocaleUpperCase("fr-FR"), field.width, field.fontFamily, 700, labelSize, labelSize);
      context.fillText(label.value, x, field.y + band / 2, field.width);
      context.restore();
      valueTop = field.y + band;
    }

    context.font = `${field.fontWeight} ${fitted.size}px "${field.fontFamily}"`;
    context.fillText(fitted.value, x, valueTop + (field.y + field.height - valueTop) / 2, field.width);
  }

  if (data.cancelled) {
    context.save();
    context.fillStyle = "rgba(255,255,255,0.6)";
    context.fillRect(0, 0, template.width, template.height);
    context.translate(template.width / 2, template.height / 2);
    context.rotate(-Math.PI / 8);
    context.fillStyle = "#DC2626";
    context.font = `700 ${Math.round(template.width / 10)}px "Montserrat"`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("ANNULÉ", 0, 0);
    context.restore();
  }
}

export async function renderTicket(
  canvas: HTMLCanvasElement,
  template: RenderableTemplate,
  data: TicketRenderData,
): Promise<void> {
  const parsed = layoutSchema.safeParse(template.layout);
  if (!parsed.success) {
    await drawTicketUnchecked(canvas, defaultTemplate, data);
    throw new Error("Template invalide. L'aperçu par défaut est affiché.");
  }
  await drawTicketUnchecked(canvas, { ...template, layout: parsed.data }, data);
}
