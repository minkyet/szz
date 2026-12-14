import test from "node:test";
import assert from "node:assert/strict";
import { attachLinearScrollListeners } from "./useLinearScroll";
import { pushModal, removeModal } from "../components/ui/modalStack";

function createFakeEventTarget() {
  const listeners = new Map<string, Set<Function>>();
  return {
    listeners,
    addEventListener(type: string, handler: Function) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(handler);
    },
    removeEventListener(type: string, handler: Function) {
      listeners.get(type)?.delete(handler);
    },
  };
}

test("attachLinearScrollListeners skips window keydown binding when keyboard option is false", () => {
  const fakeContainer = {
    ...createFakeEventTarget(),
    scrollTop: 0,
    clientHeight: 400,
    scrollHeight: 1200,
  };
  const fakeWindow = createFakeEventTarget();

  const cleanupNoKeyboard = attachLinearScrollListeners(
    fakeContainer as unknown as HTMLElement,
    { keyboard: false },
    fakeWindow as unknown as Window
  );

  assert.equal(fakeContainer.listeners.get("wheel")?.size ?? 0, 1);
  assert.equal(fakeWindow.listeners.get("keydown")?.size ?? 0, 0);
  cleanupNoKeyboard();
  assert.equal(fakeContainer.listeners.get("wheel")?.size ?? 0, 0);

  const cleanupWithKeyboard = attachLinearScrollListeners(
    fakeContainer as unknown as HTMLElement,
    { keyboard: true },
    fakeWindow as unknown as Window
  );

  assert.equal(fakeContainer.listeners.get("wheel")?.size ?? 0, 1);
  assert.equal(fakeWindow.listeners.get("keydown")?.size ?? 0, 1);
  cleanupWithKeyboard();
  assert.equal(fakeWindow.listeners.get("keydown")?.size ?? 0, 0);
});

test("attachLinearScrollListeners resolves topmost stacked z-60 dialog instead of underlying z-50 modal", () => {
  const prevDocument = (globalThis as { document?: Document }).document;
  const prevWindow = (globalThis as { window?: Window }).window;

  const settingsContainer = {
    ...createFakeEventTarget(),
    scrollTop: 0,
    clientHeight: 400,
    scrollHeight: 1200,
  };
  const confirmContainer = {
    ...createFakeEventTarget(),
    scrollTop: 0,
    clientHeight: 200,
    scrollHeight: 800,
  };

  const settingsDialog = {
    dataset: { modalId: "settings-z50" },
    contains: (node: unknown) => node === settingsContainer,
  };
  const confirmDialog = {
    dataset: { modalId: "confirm-z60" },
    contains: (node: unknown) => node === confirmContainer,
  };

  const fakeWindow = {
    ...createFakeEventTarget(),
    getComputedStyle: (el: unknown) => ({ zIndex: el === confirmDialog ? "60" : "50" }),
  };

  (globalThis as { document?: unknown }).document = {
    querySelector: (selector: string) => {
      if (selector.includes("confirm-z60")) return confirmDialog;
      if (selector.includes("settings-z50")) return settingsDialog;
      if (selector === ".z-50") return settingsDialog;
      return null;
    },
    querySelectorAll: (selector: string) =>
      selector.includes('role="dialog"') ? [settingsDialog, confirmDialog] : [],
  };
  (globalThis as { window?: unknown }).window = fakeWindow;

  pushModal("settings-z50");
  pushModal("confirm-z60");

  try {
    const cleanupSettings = attachLinearScrollListeners(
      settingsContainer as unknown as HTMLElement,
      { keyboard: true },
      fakeWindow as unknown as Window
    );
    const cleanupConfirm = attachLinearScrollListeners(
      confirmContainer as unknown as HTMLElement,
      { keyboard: true },
      fakeWindow as unknown as Window
    );

    const keyListeners = Array.from(fakeWindow.listeners.get("keydown") ?? []);
    let prevented = false;
    const event = {
      key: "ArrowDown",
      target: null,
      shiftKey: false,
      preventDefault: () => {
        prevented = true;
      },
    };
    for (const handler of keyListeners) {
      handler(event);
    }

    assert.equal(settingsContainer.scrollTop, 0, "underlying z-50 modal must remain scroll-locked");
    assert.equal(confirmContainer.scrollTop, 48, "topmost z-60 confirm dialog should scroll");
    assert.equal(prevented, true);

    cleanupSettings();
    cleanupConfirm();
  } finally {
    removeModal("confirm-z60");
    removeModal("settings-z50");
    (globalThis as { document?: Document }).document = prevDocument;
    (globalThis as { window?: Window }).window = prevWindow;
  }
});

test("attachLinearScrollListeners falls back to backdrop z-index when modalStack is empty and skips non-scroll keys", () => {
  const prevDocument = (globalThis as { document?: Document }).document;
  const prevWindow = (globalThis as { window?: Window }).window;

  const settingsContainer = {
    ...createFakeEventTarget(),
    scrollTop: 0,
    clientHeight: 400,
    scrollHeight: 1200,
  };
  const confirmContainer = {
    ...createFakeEventTarget(),
    scrollTop: 0,
    clientHeight: 200,
    scrollHeight: 800,
  };

  const settingsBackdrop = { id: "settings-backdrop" };
  const confirmBackdrop = { id: "confirm-backdrop" };
  const settingsDialog = {
    parentElement: settingsBackdrop,
    contains: (node: unknown) => node === settingsContainer,
  };
  const confirmDialog = {
    parentElement: confirmBackdrop,
    contains: (node: unknown) => node === confirmContainer,
  };

  const fakeWindow = {
    ...createFakeEventTarget(),
    getComputedStyle: (el: unknown) => {
      if (el === confirmBackdrop) return { zIndex: "60" };
      if (el === settingsBackdrop) return { zIndex: "50" };
      return { zIndex: "auto" };
    },
  };

  (globalThis as { document?: unknown }).document = {
    querySelector: () => null,
    querySelectorAll: (selector: string) =>
      selector.includes('role="dialog"') ? [settingsDialog, confirmDialog] : [],
  };
  (globalThis as { window?: unknown }).window = fakeWindow;

  try {
    const cleanupSettings = attachLinearScrollListeners(
      settingsContainer as unknown as HTMLElement,
      { keyboard: true },
      fakeWindow as unknown as Window
    );
    const cleanupConfirm = attachLinearScrollListeners(
      confirmContainer as unknown as HTMLElement,
      { keyboard: true },
      fakeWindow as unknown as Window
    );

    const keyListeners = Array.from(fakeWindow.listeners.get("keydown") ?? []);
    let escapePrevented = false;
    for (const handler of keyListeners) {
      handler({
        key: "Escape",
        target: null,
        shiftKey: false,
        preventDefault: () => {
          escapePrevented = true;
        },
      });
    }
    assert.equal(escapePrevented, false);
    assert.equal(settingsContainer.scrollTop, 0);
    assert.equal(confirmContainer.scrollTop, 0);

    let downPrevented = false;
    for (const handler of keyListeners) {
      handler({
        key: "ArrowDown",
        target: null,
        shiftKey: false,
        preventDefault: () => {
          downPrevented = true;
        },
      });
    }
    assert.equal(downPrevented, true);
    assert.equal(settingsContainer.scrollTop, 0);
    assert.equal(confirmContainer.scrollTop, 48);

    cleanupSettings();
    cleanupConfirm();
  } finally {
    (globalThis as { document?: Document }).document = prevDocument;
    (globalThis as { window?: Window }).window = prevWindow;
  }
});
