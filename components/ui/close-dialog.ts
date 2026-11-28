/**
 * Closes a modal <dialog> after its exit animation: sets data-closing (which the
 * `.rs-dialog` class and the drawer styles animate), waits for the dialog's own
 * animations to finish, then calls close() and `onClosed`. Closes at once when
 * nothing is animating (reduced motion, jsdom).
 */
export function closeDialog(dialog: HTMLDialogElement | null | undefined, onClosed?: () => void) {
  if (!dialog?.open || dialog.dataset.closing) return;
  dialog.dataset.closing = "true";
  const finish = () => { delete dialog.dataset.closing; dialog.close(); onClosed?.(); };
  // Own animations only: a looping skeleton inside the dialog would never finish.
  const motion = dialog.getAnimations?.() ?? [];
  if (motion.length) void Promise.allSettled(motion.map(animation => animation.finished)).then(finish);
  else finish();
}

/** For a Cancel button inside a dialog: dismisses it the way Escape does, through the dialog's own cancel handler. */
export function cancelDialog(event: { currentTarget: Element }) {
  event.currentTarget.closest("dialog")?.dispatchEvent(new Event("cancel", { cancelable: true }));
}
