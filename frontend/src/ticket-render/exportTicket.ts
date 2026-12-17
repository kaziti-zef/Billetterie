import { jsPDF } from "jspdf";
import { safeFilename } from "../lib/format";
import type { TicketRenderData } from "./renderTicket";

function fileBase(data: TicketRenderData): string {
  return `billet-${safeFilename(data.lastName)}-${safeFilename(data.reference)}`;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Impossible de préparer l'image du billet."));
    }, "image/png");
  });
}

export async function downloadPng(
  canvas: HTMLCanvasElement,
  data: TicketRenderData,
): Promise<void> {
  const blob = await canvasToBlob(canvas);
  downloadBlob(blob, `${fileBase(data)}.png`);
}

export async function downloadPdf(
  canvas: HTMLCanvasElement,
  data: TicketRenderData,
): Promise<void> {
  const blob = await canvasToBlob(canvas);
  const image = await blobToDataUrl(blob);
  const width = 100;
  const height = width * (canvas.height / canvas.width);
  const pdf = new jsPDF({
    orientation: canvas.width > canvas.height ? "landscape" : "portrait",
    unit: "mm",
    format: [width, height],
  });
  pdf.addImage(image, "PNG", 0, 0, width, height);
  pdf.save(`${fileBase(data)}.pdf`);
}

export async function shareTicketFile(
  canvas: HTMLCanvasElement,
  data: TicketRenderData,
  message: string,
): Promise<boolean> {
  const blob = await canvasToBlob(canvas);
  const file = new File([blob], `${fileBase(data)}.png`, { type: "image/png" });
  if (!navigator.canShare?.({ files: [file] }) || !navigator.share) return false;
  await navigator.share({ files: [file], title: "Votre billet", text: message });
  return true;
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Impossible de préparer le PDF."));
    };
    reader.onerror = () => reject(new Error("Impossible de préparer le PDF."));
    reader.readAsDataURL(blob);
  });
}
