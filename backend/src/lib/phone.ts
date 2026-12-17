import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import { env } from "../config/env";
import { AppError } from "./errors";

export function normalizePhone(phone: string): string {
  const parsed = parsePhoneNumberFromString(
    phone,
    env.DEFAULT_PHONE_COUNTRY as CountryCode,
  );

  if (!parsed || !parsed.isValid()) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Numéro de téléphone invalide.",
      [{ field: "phone", message: "Utilisez un numéro de téléphone valide." }],
    );
  }

  return parsed.number;
}
