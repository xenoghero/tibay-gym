"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { closeDialog } from "@/components/ui/close-dialog";

/** Native modal supplies focus containment, Escape dismissal and focus return. */
export function ReportDateSheet({ open, onClose, children }: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Keeps the fields mounted while the sheet slides out after `open` turns false.
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  useEffect(() => {
    const element = dialog.current;
    if (open && !element?.open) element?.showModal();
    if (!open) closeDialog(element);
  }, [open]);
  return <dialog ref={dialog} className="rs-dialog rs-report-sheet" aria-label="Date range" onClose={() => { setShown(false); onClose(); }}
    onCancel={event => { event.preventDefault(); closeDialog(event.currentTarget); }}
    onClick={event => { if (event.target === event.currentTarget) closeDialog(event.currentTarget); }}>
    <div className="rs-report-sheet-body">
      <div className="rs-report-sheet-grabber" aria-hidden="true" />
      <h2>Date range</h2>
      {shown && children}
      <button type="button" className="rs-report-sheet-done" onClick={() => closeDialog(dialog.current)}>Done</button>
    </div>
  </dialog>;
}
