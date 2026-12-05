import test from "node:test";
import assert from "node:assert/strict";
import { attachLinearScrollListeners } from "./useLinearScroll";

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
