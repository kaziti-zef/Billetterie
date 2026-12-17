import { ref } from "vue";
import { defineStore } from "pinia";

const EVENT_KEY = "billetterie.scanner.event";
const GATE_KEY = "billetterie.scanner.gate";
const SOUND_KEY = "billetterie.scanner.sound";

export const useScannerStore = defineStore("scanner", () => {
  const eventId = ref(localStorage.getItem(EVENT_KEY) ?? "");
  const gate = ref(localStorage.getItem(GATE_KEY) ?? "");
  const soundEnabled = ref(localStorage.getItem(SOUND_KEY) !== "false");

  function selectEvent(id: string): void {
    eventId.value = id;
    localStorage.setItem(EVENT_KEY, id);
  }
  function setGate(value: string): void {
    gate.value = value.slice(0, 100);
    localStorage.setItem(GATE_KEY, gate.value);
  }
  function toggleSound(): void {
    soundEnabled.value = !soundEnabled.value;
    localStorage.setItem(SOUND_KEY, String(soundEnabled.value));
  }

  return { eventId, gate, soundEnabled, selectEvent, setGate, toggleSound };
});
