import { randomBytes } from "node:crypto";

const REFERENCE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

export function generateQrToken(): string {
  return randomBytes(32).toString("base64url");
}

export function generateTicketReference(): string {
  const bytes = randomBytes(8);
  const characters = Array.from(
    bytes,
    (byte) => REFERENCE_ALPHABET[byte % 32],
  ).join("");
  return `BLT-${characters.slice(0, 4)}-${characters.slice(4)}`;
}

export function normalizeTicketReference(reference: string): string {
  return reference.replace(/-/g, "").toUpperCase();
}

export function qrPayload(qrToken: string): string {
  return `BLT1:${qrToken}`;
}
