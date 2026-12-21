import styles from "./AuthShowcase.module.css";

export type ShowcaseAudience = "researcher" | "team";

const COPY: Record<ShowcaseAudience, { heading: string; lede: string; last: { label: string; meta: string } }> = {
  researcher: {
    heading: "Report once. Follow it all the way to a verified fix.",
    lede: "Every report you send stays encrypted, readable by you and the team you sent it to.",
    last: { label: "Your retest", meta: "Waiting for you to confirm the fix" },
  },
  team: {
    heading: "Receive reports you can trust, and prove every fix.",
    lede: "Triage, remediation and retest stay in one encrypted record your whole team can stand behind.",
    last: { label: "Researcher retest", meta: "Waiting for the researcher to confirm" },
  },
};

const STEPS = [
  { label: "Report received", meta: "Encrypted to the program's key" },
  { label: "Triaged", meta: "CVSS 3.1 agreed at 8.1 High" },
  { label: "Fix deployed", meta: "v0.8.4 to production" },
];

/** Decorative-but-truthful product preview for the auth layout. Sample data is labelled as such. */
export function AuthShowcase({ audience }: { audience: ShowcaseAudience }) {
  const copy = COPY[audience];
  return (
    <aside className={styles.panel} aria-label="How Caulvyn works">
      <div className={styles.inner}>
        <h2 className={styles.heading}>{copy.heading}</h2>
        <p className={styles.lede}>{copy.lede}</p>

        <figure className={styles.preview}>
          <div className={styles.report}>
            <div className={styles.reportHead}>
              <span className={styles.reportId}>BBT-0241</span>
              <span className={styles.severity}>High 8.1</span>
            </div>
            <p className={styles.reportTitle}>Workspace export crosses the authorization boundary</p>

            <ol className={styles.timeline}>
              {STEPS.map((step, i) => (
                <li key={step.label} className={styles.step} data-state="done" style={{ "--i": i } as React.CSSProperties}>
                  <span className={styles.dot} aria-hidden="true">
                    <svg viewBox="0 0 16 16" width="12" height="12" fill="none">
                      <path d="M3.5 8.5l3 3 6-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span className={styles.stepText}>
                    <span className={styles.stepLabel}>{step.label}</span>
                    <span className={styles.stepMeta}>{step.meta}</span>
                  </span>
                </li>
              ))}
              <li className={styles.step} data-state="current" style={{ "--i": STEPS.length } as React.CSSProperties}>
                <span className={styles.dot} aria-hidden="true" />
                <span className={styles.stepText}>
                  <span className={styles.stepLabel}>{copy.last.label}</span>
                  <span className={styles.stepMeta}>{copy.last.meta}</span>
                </span>
              </li>
            </ol>

            <div className={styles.reportFoot}>
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
                <rect x="4" y="9" width="12" height="8" rx="2" stroke="currentColor" strokeWidth="1.6" />
                <path d="M7 9V6.5a3 3 0 0 1 6 0V9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
              End-to-end encrypted with OpenPGP
            </div>
          </div>
          <figcaption className={styles.caption}>Sample report</figcaption>
        </figure>

        <ul className={styles.trust}>
          <li>
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
              <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.6" />
              <path d="M10 6v4l2.5 2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Every status change is kept in the report&apos;s history
          </li>
          <li>
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
              <circle cx="7" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.6" />
              <path d="M10.5 10H17M14 10v3M16.5 10v2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
            Encryption keys are generated in your browser
          </li>
        </ul>
      </div>
    </aside>
  );
}
