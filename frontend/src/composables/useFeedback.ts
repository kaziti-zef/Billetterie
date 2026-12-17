import { useScannerStore } from "../stores/scanner";
import type { ScanVerdict } from "../api/types";

let audioContext: AudioContext | null = null;

export function useFeedback() {
  const scanner = useScannerStore();

  function ensureAudio(): AudioContext | null {
    try {
      audioContext ??= new AudioContext();
      if (audioContext.state === "suspended") void audioContext.resume();
      return audioContext;
    } catch {
      return null;
    }
  }

  function playTone(verdict: ScanVerdict): void {
    if (!scanner.soundEnabled) return;
    const context = ensureAudio();
    if (!context) return;
    const frequency = verdict === "GREEN" ? 880 : verdict === "ORANGE" ? 560 : 260;
    const duration = verdict === "RED" ? 0.4 : 0.12;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, context.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
    if (verdict === "ORANGE") {
      window.setTimeout(() => playTone("ORANGE"), 220);
    }
  }

  function feedback(verdict: ScanVerdict): void {
    if (verdict === "GREEN") navigator.vibrate?.(80);
    else if (verdict === "ORANGE") navigator.vibrate?.([80, 80, 80]);
    else navigator.vibrate?.(400);
    playTone(verdict);
  }

  return { feedback, unlockAudio: ensureAudio };
}
