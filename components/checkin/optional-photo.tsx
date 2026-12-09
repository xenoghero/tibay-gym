"use client";
import styles from "./entry.module.css";
import { useEffect, useId, useMemo, useRef, useState } from "react";
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export function OptionalPhoto({ phone }: { phone: string }) {
  const [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const operation = useRef<string | null>(null);
  const inputId = useId();
  const preview = useMemo(() => file ? URL.createObjectURL(file) : "", [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  function choose(next: File | null) {
    if (next && (next.size > 5 * 1024 * 1024 || !PHOTO_TYPES.includes(next.type))) { setMessage("Choose a JPG, PNG or WebP image up to 5 MB."); return; }
    setMessage(""); setFile(next); setSaved(false); operation.current = null;
  }
  async function upload() {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024 || !PHOTO_TYPES.includes(file.type)) { setMessage("Choose a JPG, PNG or WebP image up to 5 MB."); return; }
    setBusy(true); setMessage(""); operation.current ??= crypto.randomUUID();
    try {
      const login = await fetch("/api/customer/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
      if (!login.ok) throw new Error("Could not access the photo upload. Your registration is saved; try later.");
      const response = await fetch("/api/customer/photo", { method: "POST", headers: { "Content-Type": file.type, "x-operation-id": operation.current }, body: file });
      if (!response.ok) throw new Error("Could not save the photo. Your registration is saved; you can retry this upload.");
      setMessage("Profile photo saved privately."); setSaved(true); operation.current = null;
    } catch (e) { setMessage(e instanceof Error ? e.message : "Could not upload the photo."); }
    finally { setBusy(false); }
  }
  return <section className={styles.photoCard} aria-labelledby={`${inputId}-title`}>
    <div className={styles.photoIntro}>
      <label htmlFor={inputId} className={styles.photoSlot}>
        {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
        {preview ? <img src={preview} alt="Selected profile photo preview" /> :
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M4 8.5h3l1.6-2.5h4.8L15 8.5h3a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 18 19H5.5A1.5 1.5 0 0 1 4 17.5V10" /><circle cx="11.75" cy="13" r="3" /><path d="M3 3.5v4M1 5.5h4" />
          </svg>}
      </label>
      <div>
        <h2 id={`${inputId}-title`}>Add your photo</h2>
        <p>Optional and private. Your registration is already saved.</p>
      </div>
    </div>
    <input id={inputId} className={styles.photoInput} type="file" accept={PHOTO_TYPES.join(",")} disabled={busy}
      aria-describedby={`${inputId}-hint`} onChange={e => { choose(e.target.files?.[0] ?? null); e.target.value = ""; }} />
    {file ? <div className={styles.photoActions}>
      {!saved && <button type="button" className={styles.photoPrimary} disabled={busy} onClick={() => void upload()}>{busy ? "Uploading…" : "Save photo"}</button>}
      <label htmlFor={inputId} className={styles.photoSecondary}>{saved ? "Change photo" : "Change"}</label>
    </div> : <label htmlFor={inputId} className={styles.photoPrimary}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M12 16V4m-5 5 5-5 5 5M4 20h16" /></svg>
      Choose photo
    </label>}
    <p id={`${inputId}-hint`} className={styles.photoHint}>JPG, PNG or WebP · Up to 5 MB</p>
    {message && <p role="status" className={styles.photoHint}>{message}</p>}
    <details className={styles.disclosure}><summary>Photo privacy & retention</summary><p>Your current photo is kept while your profile exists. Replaced photos and photos from deleted profiles are removed during cleanup; unfinished uploads expire after 24 hours.</p></details>
  </section>;
}
