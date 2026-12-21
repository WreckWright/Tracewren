"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { HomeIcon } from "./AuthFieldIcons";
import { DefenderScene, ResearcherScene } from "./AuthScenes";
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
 * Sign-in, sign-up and registration frame: brand and controls on top, one centred card, and two line-art
 * scenes (a researcher at a laptop, a defender checking a fix) standing on a shared baseline. The scenes are
 * decorative and hidden below 1080px.
 */
export function AuthFrame({ title, subtitle, children, footer, width = "narrow" }: AuthFrameProps) {
  const lines = Array.isArray(title) ? title : [title];
  const stageStyle = { "--card-w": width === "wide" ? "500px" : "440px" } as CSSProperties;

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
            <ResearcherScene className={styles.scene} />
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
            <DefenderScene className={styles.scene} />
          </div>
        </main>
      </div>
    </div>
  );
}
