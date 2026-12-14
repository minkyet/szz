import { useEffect, RefObject } from "react";
import { getTopModalId } from "../components/ui/modalStack";
import { isTauri } from "../platform";
import { detectClientOS } from "./useOsDetector";

export interface LinearScrollOptions {
  speed?: number;
  enabled?: boolean;
  keyboard?: boolean;
}

interface MinimalEventTarget {
  addEventListener(type: string, listener: (event: any) => void, options?: any): void;
  removeEventListener(type: string, listener: (event: any) => void): void;
}

function resolveTopmostDialog(): HTMLElement | null {
  if (typeof document === "undefined") {
    return null;
  }

  const topModalId = getTopModalId();
  if (topModalId) {
    const escapedId = topModalId.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const stackTarget = document.querySelector<HTMLElement>(
      `[data-modal-id="${escapedId}"]`
    );
    if (stackTarget) {
      return stackTarget;
    }
  }

  if (typeof document.querySelectorAll !== "function") {
    return null;
  }

  const dialogs = Array.from(
    document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]')
  );
  if (dialogs.length === 0) {
    return null;
  }

  let topmost: HTMLElement | null = null;
  let highestZ = -Infinity;

  for (const dialog of dialogs) {
    let z = 0;
    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      let el: HTMLElement | null = dialog;
      while (el) {
        const parsed = Number.parseInt(window.getComputedStyle(el).zIndex || "", 10);
        if (Number.isFinite(parsed)) {
          z = parsed;
          break;
        }
        el = el.parentElement;
      }
    }
    if (z >= highestZ) {
      highestZ = z;
      topmost = dialog;
    }
  }

  return topmost;
}

export function attachLinearScrollListeners(
  container: HTMLElement & MinimalEventTarget,
  options?: Pick<LinearScrollOptions, "speed" | "keyboard">,
  win: MinimalEventTarget | undefined = typeof window !== "undefined" ? window : undefined
): () => void {
  const speed = options?.speed ?? 1.0;
  const keyboard = options?.keyboard ?? true;

  const handleWheel = (e: WheelEvent) => {
    const delta = (e.deltaMode === 1 ? e.deltaY * 32 : e.deltaY) * speed;
    let target = e.target as HTMLElement | null;
    let handled = false;

    while (target && target !== container) {
      const overflowY = window.getComputedStyle(target).overflowY;
      if (
        (overflowY === "auto" || overflowY === "scroll") &&
        target.scrollHeight > target.clientHeight
      ) {
        const canDown =
          target.scrollTop + target.clientHeight < target.scrollHeight - 1;
        const canUp = target.scrollTop > 1;

        if ((delta > 0 && canDown) || (delta < 0 && canUp)) {
          e.preventDefault();
          target.scrollTop += delta;
          handled = true;
          break;
        }
      }
      target = target.parentElement;
    }

    if (!handled) {
      const canDown =
        container.scrollTop + container.clientHeight <
        container.scrollHeight - 1;
      const canUp = container.scrollTop > 1;

      if ((delta > 0 && canDown) || (delta < 0 && canUp)) {
        e.preventDefault();
        container.scrollTop += delta;
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (
      e.key !== "ArrowDown" &&
      e.key !== "ArrowUp" &&
      e.key !== "PageDown" &&
      e.key !== "PageUp" &&
      e.key !== " "
    ) {
      return;
    }

    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable)
    ) {
      return;
    }

    const activeModal = resolveTopmostDialog();
    if (activeModal && !activeModal.contains(container)) {
      return;
    }

    const step = 48 * speed;

    if (e.key === "ArrowDown") {
      if (
        container.scrollTop + container.clientHeight <
        container.scrollHeight
      ) {
        e.preventDefault();
        container.scrollTop += step;
      }
    } else if (e.key === "ArrowUp") {
      if (container.scrollTop > 0) {
        e.preventDefault();
        container.scrollTop -= step;
      }
    } else if (e.key === "PageDown" || (e.key === " " && !e.shiftKey)) {
      e.preventDefault();
      container.scrollTop += container.clientHeight * 0.8;
    } else if (e.key === "PageUp" || (e.key === " " && e.shiftKey)) {
      e.preventDefault();
      container.scrollTop -= container.clientHeight * 0.8;
    }
  };

  container.addEventListener("wheel", handleWheel, { passive: false });
  if (keyboard && win) {
    win.addEventListener("keydown", handleKeyDown);
  }

  return () => {
    container.removeEventListener("wheel", handleWheel);
    if (keyboard && win) {
      win.removeEventListener("keydown", handleKeyDown);
    }
  };
}

/**
 * Normalizes mouse wheel and keyboard scrolling on Linux WebKitGTK.
 */
export function useLinearScroll(
  containerRefOrElement: RefObject<HTMLElement | null> | HTMLElement | null,
  options?: LinearScrollOptions
) {
  const enabled = options?.enabled ?? true;
  const speed = options?.speed ?? 1.0;
  const keyboard = options?.keyboard ?? true;

  useEffect(() => {
    if (!enabled) return;

    const container =
      containerRefOrElement && "current" in containerRefOrElement
        ? containerRefOrElement.current
        : containerRefOrElement;

    const isLinux =
      typeof navigator !== "undefined" &&
      detectClientOS(navigator.userAgent, navigator.platform) === "linux";
    if (!isLinux || !isTauri()) return;

    if (!container) return;

    return attachLinearScrollListeners(container, { speed, keyboard });
  }, [containerRefOrElement, speed, enabled, keyboard]);
}
