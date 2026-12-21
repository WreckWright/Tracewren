"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { HomeIcon } from "./AuthFieldIcons";
import styles from "./AuthFrame.module.css";

interface AuthFrameProps {
  /** One or two lines; each array item starts a new line. */
  title: string | [string, string];
  subtitle?: ReactNode;
  children: ReactNode;
  /** Small line under the card content, e.g. the sign-in link. */
  footer?: ReactNode;
  /** narrow: a short form. wide: a sectioned form. */
  width?: "narrow" | "wide";
}

/**
 * Sign-in, sign-up and registration frame: brand and controls on top, one centred card, and two monoline
 * object scenes (an encrypted report, a key and a commit trail) standing on a shared baseline. The scenes are
 * decorative and hidden below 1080px.
 */
export function AuthFrame({ title, subtitle, children, footer, width = "narrow" }: AuthFrameProps) {
  const lines = Array.isArray(title) ? title : [title];
  const stageStyle = { "--card-w": width === "wide" ? "540px" : "420px" } as CSSProperties;

  return (
    <div className={styles.page}>
      <div className={styles.frame}>
        <header className={styles.topbar}>
          <BrandLogo size="md" />
          <div className={styles.actions}>
            <ThemeToggle />
            <Link href="/" className={styles.iconLink} aria-label="Back to home" title="Back to home">
              <HomeIcon />
            </Link>
          </div>
        </header>

        <main className={styles.stage} style={stageStyle}>
          <div className={`${styles.side} ${styles.sideStart}`} aria-hidden="true">
            <ReportScene />
          </div>

          <section className={styles.card} aria-labelledby="auth-frame-title">
            <h1 id="auth-frame-title" className={styles.title}>
              {lines.map((line, i) => (
                <span key={line}>
                  {i > 0 && <br />}
                  {line}
                </span>
              ))}
            </h1>
            {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
            {children}
            {footer && <div className={styles.footer}>{footer}</div>}
          </section>

          <div className={`${styles.side} ${styles.sideEnd}`} aria-hidden="true">
            <FixScene />
          </div>
        </main>
      </div>
    </div>
  );
}

const STROKE = { stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** A sealed report on a low block, a padlock on the taller (accent) block. */
function ReportScene() {
  return (
    <svg className={styles.scene} viewBox="0 0 260 220" fill="none" role="presentation" focusable="false">
      <rect x="40" y="148" width="72" height="72" fill="var(--auth-frame)" {...STROKE} />
      <rect x="112" y="104" width="68" height="116" fill="var(--auth-accent)" {...STROKE} />
      <path d="M56 148V96h28l12 12v40" fill="var(--surface-card)" {...STROKE} />
      <path d="M84 96v12h12" {...STROKE} />
      <path d="M64 118h22M64 127h22M64 136h14" {...STROKE} />
      <rect x="124" y="66" width="44" height="38" rx="6" fill="var(--surface-card)" {...STROKE} />
      <path d="M133 66V55a13 13 0 0 1 26 0v11" {...STROKE} />
      <circle cx="146" cy="82" r="4" {...STROKE} />
      <path d="M146 86v7" {...STROKE} />
      <path d="M116 44l-7-7M146 30v-9M176 44l7-7" {...STROKE} />
    </svg>
  );
}

/** A key resting on a block, and a three-commit trail (report, fix, verified retest) rising from the accent block. */
function FixScene() {
  return (
    <svg className={styles.scene} viewBox="0 0 260 220" fill="none" role="presentation" focusable="false">
      <rect x="60" y="132" width="76" height="88" fill="var(--auth-frame)" {...STROKE} />
      <rect x="136" y="92" width="70" height="128" fill="var(--auth-accent)" {...STROKE} />
      <circle cx="80" cy="119" r="12" fill="var(--surface-card)" {...STROKE} />
      <circle cx="80" cy="119" r="4" {...STROKE} />
      <path d="M92 119h36M114 119v7M122 119v5" {...STROKE} />
      <path d="M171 92V30" {...STROKE} />
      <circle cx="171" cy="74" r="6" fill="var(--surface-card)" {...STROKE} />
      <circle cx="171" cy="52" r="6" fill="var(--surface-card)" {...STROKE} />
      <circle cx="171" cy="30" r="7.5" fill="var(--surface-card)" {...STROKE} />
      <path d="M167.5 30l2.5 2.5 4.5-5" {...STROKE} />
    </svg>
  );
}
