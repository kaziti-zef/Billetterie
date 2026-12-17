import { ref } from "vue";
import { defineStore } from "pinia";

export type AppearanceMode = "light" | "dark";

const STORAGE_KEY = "billetterie.appearance";

function readStored(): AppearanceMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function apply(mode: AppearanceMode): void {
  const root = document.documentElement;
  root.classList.toggle("theme-light", mode === "light");
  root.classList.toggle("theme-dark", mode === "dark");
}

/**
 * Apparence choisie par l'utilisateur, mémorisée sur l'appareil.
 * Par défaut : clair (noir et blanc). L'admin ne choisit que la couleur de l'événement ;
 * chaque gestionnaire ou agent passe en sombre ou en clair comme il veut.
 */
export const useAppearanceStore = defineStore("appearance", () => {
  const mode = ref<AppearanceMode>(readStored());
  apply(mode.value);

  function setMode(value: AppearanceMode): void {
    mode.value = value;
    apply(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // Stockage indisponible (navigation privée) : le choix vaut pour la session.
    }
  }

  function toggle(): void {
    setMode(mode.value === "dark" ? "light" : "dark");
  }

  return { mode, setMode, toggle };
});
