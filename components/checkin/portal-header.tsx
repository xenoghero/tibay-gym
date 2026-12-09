import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import styles from "./customer-access.module.css";

export function PortalHeader({ label, href, brandLabel, onWelcome, children }: {
  label: string; href?: string; brandLabel: string; onWelcome?: () => void; children: ReactNode;
}) {
  const brand = <><Image src="/tibay-gym-mark-transparent.svg" alt="" width={60} height={42} className={styles.brandMark} />
    <span>TIBAY <span className={styles.brandAccent}>GYM</span><small>{label}</small></span></>;
  return <header className={styles.header}>
    {href ? <Link href={href} className={styles.brand} aria-label={brandLabel}
      onClick={onWelcome ? event => { event.preventDefault(); onWelcome(); } : undefined}>
      {brand}
    </Link> : <span className={styles.brand}>{brand}</span>}
    {children}
  </header>;
}

export function MemberPortalButton() {
  return <Link href="/customer" className={styles.portalButton}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9.5" /><circle cx="12" cy="10" r="3.2" /><path d="M6.2 18.6a6.6 6.6 0 0 1 11.6 0" />
    </svg>
    <span><small>Already a member?</small>Member portal</span>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="m9 6 6 6-6 6" /></svg>
  </Link>;
}
