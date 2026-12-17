import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Affiche un numéro E.164 au format international lisible (+237 6 90 00 00 00). */
export function formatPhone(phone: string): string {
  return parsePhoneNumberFromString(phone)?.formatInternational() ?? phone;
}
