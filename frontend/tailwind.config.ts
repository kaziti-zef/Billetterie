import type { Config } from "tailwindcss";

/**
 * Toutes les couleurs passent par des variables CSS (canaux RGB) définies dans style.css.
 * - Les tokens neutres (canvas, surface, line, fg…) basculent en mode sombre.
 * - Les tokens `primary*` sont remplacés à la volée par le thème de l'événement
 *   (couleurs du template) pour les gestionnaires et les agents. L'admin garde le thème de base.
 * - `ok`, `warn`, `danger` ne changent jamais : ce sont les couleurs de verdict.
 */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: "media",
  content: ["./index.html", "./src/**/*.{vue,ts}"],
  theme: {
    extend: {
      colors: {
        canvas: token("canvas"),
        surface: token("surface"),
        "surface-2": token("surface-2"),
        line: token("line"),
        "line-strong": token("line-strong"),
        fg: token("fg"),
        "fg-muted": token("fg-muted"),
        "fg-subtle": token("fg-subtle"),
        primary: {
          DEFAULT: token("primary"),
          hover: token("primary-hover"),
          fg: token("primary-fg"),
          soft: token("primary-soft"),
          ink: token("primary-ink"),
        },
        ok: { DEFAULT: token("ok"), soft: token("ok-soft"), ink: token("ok-ink") },
        warn: { DEFAULT: token("warn"), soft: token("warn-soft"), ink: token("warn-ink") },
        danger: { DEFAULT: token("danger"), soft: token("danger-soft"), ink: token("danger-ink") },
        // Alias conservés pour la lisibilité dans les vues existantes.
        text: token("fg"),
        "text-muted": token("fg-muted"),
        background: token("canvas"),
      },
      minHeight: { touch: "48px" },
      minWidth: { touch: "48px" },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["Inter", "system-ui", "sans-serif"],
        serif: ["Playfair Display", "serif"],
        mono: ["Roboto Mono", "ui-monospace", "monospace"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
      boxShadow: {
        card: "0 1px 2px rgb(0 0 0 / 0.04)",
        pop: "0 12px 32px -8px rgb(0 0 0 / 0.18), 0 2px 6px rgb(0 0 0 / 0.06)",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
} satisfies Config;
