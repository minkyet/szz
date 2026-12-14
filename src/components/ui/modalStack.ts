const modalStack: string[] = [];

export function pushModal(id: string): void {
  const existingIndex = modalStack.indexOf(id);
  if (existingIndex !== -1) {
    modalStack.splice(existingIndex, 1);
  }
  modalStack.push(id);
}

export function removeModal(id: string): void {
  for (let i = modalStack.length - 1; i >= 0; i -= 1) {
    if (modalStack[i] === id) {
      modalStack.splice(i, 1);
    }
  }
}

export function getTopModalId(): string | null {
  return modalStack.length > 0 ? modalStack[modalStack.length - 1] : null;
}

export function isTopModal(id: string): boolean {
  return getTopModalId() === id;
}
