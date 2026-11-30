"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { closeDialog } from "@/components/ui/close-dialog";
import styles from "./settings.module.css";
export function SettingsConfirm({ title, children, busy, onCancel, onConfirm, label = "Confirm", danger = false, confirmDisabled = false, sheet = false }: {
  title: string; children: ReactNode; busy?: boolean; onCancel(): void; onConfirm(): void; label?: string; danger?: boolean; confirmDisabled?: boolean; sheet?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { const trigger = document.activeElement as HTMLElement | null; const dialog = ref.current!; dialog.showModal(); return () => { dialog.close(); trigger?.focus(); }; }, []);
  const dismiss = () => { if (!busy) closeDialog(ref.current, onCancel); };
  return <dialog className={`rs-dialog ${styles.confirm} ${sheet ? styles.formSheet : ""}`} ref={ref} aria-labelledby={id} onCancel={e => { e.preventDefault(); dismiss(); }}>
    <h2 id={id}>{title}</h2>{children}<div className={styles.footer}><button type="button" disabled={busy} onClick={dismiss}>Cancel</button><button type="button" className={danger ? styles.danger : styles.primary} disabled={busy || confirmDisabled} onClick={onConfirm}>{busy ? "Saving…" : label}</button></div>
  </dialog>;
}
