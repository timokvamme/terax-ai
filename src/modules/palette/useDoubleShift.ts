// Detect a quick Shift-Shift press anywhere in the app. Mirrors the
// behavior of the "obsidian-doubleshift" community plugin.

import { useEffect } from "react";

const DOUBLE_TAP_MS = 320;

export function useDoubleShift(onTrigger: () => void) {
  useEffect(() => {
    let lastShiftAt = 0;
    let armed = false;

    const onKeyDown = (e: KeyboardEvent) => {
      // Only react to the Shift key itself, not to any combo it modifies.
      if (e.key !== "Shift") {
        armed = false;
        return;
      }
      // Ignore auto-repeats so holding Shift doesn't fire.
      if (e.repeat) return;
      // Ignore Shift while modifier is also held (e.g. Ctrl+Shift).
      if (e.ctrlKey || e.altKey || e.metaKey) {
        armed = false;
        return;
      }
      const now = Date.now();
      if (armed && now - lastShiftAt <= DOUBLE_TAP_MS) {
        armed = false;
        lastShiftAt = 0;
        onTrigger();
        return;
      }
      armed = true;
      lastShiftAt = now;
    };

    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  }, [onTrigger]);
}
