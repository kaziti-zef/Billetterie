export const allowedFonts = [
  "Montserrat",
  "Inter",
  "Playfair Display",
  "Roboto Mono",
] as const;

export async function loadTemplateFonts(): Promise<void> {
  await Promise.all(
    allowedFonts.map((family) => document.fonts.load(`400 16px "${family}"`)),
  );
}
