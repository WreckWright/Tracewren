"use client";

import type { CSSProperties, ReactNode } from "react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { AuthShowcase, type ShowcaseAudience } from "./AuthShowcase";
import styles from "./AuthFrame.module.css";

interface AuthFrameProps {
  /** One or two lines; each array item starts a new line. */
  title: string | [string, string];
  subtitle?: ReactNode;
  children: ReactNode;
  /** Line under the form, e.g. the sign-in link. */
  footer?: ReactNode;
  /** narrow: short forms. wide: forms with a QR code or longer labels. */
  width?: "narrow" | "wide";
  /** Whose journey the showcase panel tells. */
  audience?: ShowcaseAudience;
}

/**
 * Sign-in, sign-up and registration layout. The form owns an open column (no card); on wide screens a deep teal
 * panel, in the landing page's palette, shows a sample report moving to a verified fix. Below 1024px only the
 * form remains.
 */
export function AuthFrame({ title, subtitle, children, footer, width = "narrow", audience = "researcher" }: AuthFrameProps) {
  const lines = Array.isArray(title) ? title : [title];
  const formStyle = { "--form-w": width === "wide" ? "var(--auth-form-wide)" : "var(--auth-form-narrow)" } as CSSProperties;

  return (
    <div className={styles.page}>
      <div className={styles.formSide}>
        <header className={styles.topbar}>
          <BrandLogo size="md" />
          <ThemeToggle />
        </header>

        <main className={styles.formMain}>
          <section className={styles.form} style={formStyle} aria-labelledby="auth-frame-title">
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
        </main>
      </div>

      <AuthShowcase audience={audience} />
    </div>
  );
}
