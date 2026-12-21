import styles from "./AuthFrame.module.css";

interface AuthStepsProps {
  /** Short names of each step, in order. */
  steps: string[];
  /** 1-based index of the current step. */
  current: number;
}

/** Thin segmented progress with one text line ("Step 2 of 3: Owner account"). */
export function AuthSteps({ steps, current }: AuthStepsProps) {
  return (
    <div className={styles.steps}>
      <div className={styles.stepBars} aria-hidden="true">
        {steps.map((name, i) => (
          <span key={name} className={styles.stepBar} data-done={i < current ? "true" : "false"} />
        ))}
      </div>
      <p className={styles.stepLabel}>
        Step {current} of {steps.length}: {steps[current - 1]}
      </p>
    </div>
  );
}
