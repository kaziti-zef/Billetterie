import { onMounted, onUnmounted } from "vue";

export function useWakeLock(): void {
  let sentinel: WakeLockSentinel | null = null;
  let active = true;

  async function acquire(): Promise<void> {
    if (!active || document.visibilityState !== "visible" || !("wakeLock" in navigator)) {
      return;
    }
    try {
      sentinel = await navigator.wakeLock.request("screen");
    } catch {
      sentinel = null;
    }
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === "visible") void acquire();
    else if (sentinel) {
      void sentinel.release();
      sentinel = null;
    }
  }

  onMounted(() => {
    void acquire();
    document.addEventListener("visibilitychange", onVisibilityChange);
  });
  onUnmounted(() => {
    active = false;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    if (sentinel) void sentinel.release();
  });
}
