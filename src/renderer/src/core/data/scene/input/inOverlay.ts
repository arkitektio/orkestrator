/** Whether a key is aimed at a dialog or menu above the scene: then it is theirs. */
export const inOverlay = (target: EventTarget | null): boolean =>
  typeof Element !== "undefined" &&
  target instanceof Element &&
  target.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]') !== null;
