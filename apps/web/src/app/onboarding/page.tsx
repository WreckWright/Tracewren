"use client";

import { Suspense } from "react";
import { Box, Card, Container, Divider, Group, Loader, Stack, Text } from "@mantine/core";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import Link from "next/link";
import { CheckIcon, TIMELINE_STEPS } from "@/components/onboarding/onboarding-shared";
import { useOnboardingFlow } from "@/components/onboarding/use-onboarding-flow";
import { OnboardingStep1 } from "@/components/onboarding/steps/OnboardingStep1";
import { OnboardingStep2 } from "@/components/onboarding/steps/OnboardingStep2";
import { OnboardingStep3 } from "@/components/onboarding/steps/OnboardingStep3";
import { OnboardingStep4 } from "@/components/onboarding/steps/OnboardingStep4";
import { OnboardingStep5 } from "@/components/onboarding/steps/OnboardingStep5";
import { OnboardingStep6 } from "@/components/onboarding/steps/OnboardingStep6";
import { OnboardingStep7 } from "@/components/onboarding/steps/OnboardingStep7";

function OnboardingContent() {
  const flow = useOnboardingFlow();
  const { loading, activeOrg, activeStep, setActiveStep, maxUnlockedStep, orgName, isStepCompleted } = flow;

  if (loading) {
    return (
      <Box
        style={{
          minHeight: "100vh",
          backgroundColor: "var(--canvas-bg)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Stack align="center" gap="md">
          <Loader color="var(--color-primary)" size="md" />
          <Text size="sm" style={{ color: "var(--text-secondary)", fontFamily: "var(--font-sans)" }}>
            Loading organization onboarding perimeter...
          </Text>
        </Stack>
      </Box>
    );
  }

  return (
    <Box style={{ minHeight: "100vh", backgroundColor: "var(--canvas-bg)" }}>
      {/* ==================================================================== */}
      {/* EMBEDDED CSS FOR SEGMENTED BAR TIMELINE                              */}
      {/* ==================================================================== */}
      <style>{`
        .segmented-timeline-ct {
          width: 100%;
          max-width: 860px;
          margin: 0 auto 24px auto;
        }

        .segmented-timeline-ct .head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          margin-bottom: 12px;
        }

        .segmented-timeline-ct .head-left {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          flex: 1;
        }

        .segmented-timeline-ct .head b {
          font-family: var(--font-heading, sans-serif);
          font-size: clamp(0.96rem, 2.8vw, 1.18rem);
          font-weight: 800;
          color: var(--text-primary);
          letter-spacing: -0.02em;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .segmented-timeline-ct .head .step-chip {
          font-family: var(--font-mono, monospace);
          font-size: clamp(0.72rem, 1.8vw, 0.82rem);
          font-weight: 700;
          color: var(--heading-accent);
          background: var(--surface-subtle);
          padding: 3px 9px;
          border-radius: 6px;
          border: 1px solid var(--border-contrast);
          flex-shrink: 0;
          white-space: nowrap;
        }

        .segmented-timeline-ct ol.mini {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          gap: 8px;
          list-style: none;
          padding: 0;
          margin: 0;
        }

        .segmented-timeline-ct ol.mini li {
          display: flex;
          flex-direction: column;
          cursor: pointer;
          user-select: none;
          transition: opacity 150ms ease;
          position: relative;
          min-width: 0;
        }

        .segmented-timeline-ct ol.mini li:not(.on):not(.cur) {
          cursor: not-allowed;
          opacity: 0.5;
        }

        .segmented-timeline-ct ol.mini li .seg {
          height: 5px;
          border-radius: 999px;
          background-color: var(--border-contrast, #E0E4E2);
          transition: all 250ms ease;
          margin-bottom: 6px;
        }

        .segmented-timeline-ct ol.mini li.on .seg {
          background-color: var(--heading-accent, #0B2E22);
        }

        .segmented-timeline-ct ol.mini li.cur .seg {
          background-color: var(--color-primary, #0B2E22);
          box-shadow: 0 0 0 2px rgba(11, 46, 34, 0.22);
        }

        .segmented-timeline-ct ol.mini li .lb {
          display: flex;
          align-items: center;
          gap: 3px;
          font-size: 0.74rem;
          font-weight: 500;
          color: var(--text-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          transition: color 150ms ease;
        }

        .segmented-timeline-ct ol.mini li.cur .lb {
          font-weight: 700;
          color: var(--text-primary);
        }

        .segmented-timeline-ct ol.mini li.on .lb {
          font-weight: 600;
          color: var(--heading-accent);
        }

        .segmented-timeline-ct ol.mini li .sr {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
          border: 0;
        }

        .step-num-indicator {
          display: none;
        }
        .lb-text {
          display: flex;
          align-items: center;
          gap: 3px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .lb-short {
          display: none;
        }
        .lb-full {
          display: inline;
        }

        /* Tablet View (521px - 768px): Show short labels (Org, Auth, Domain, Key, Backup, Team, Vault) */
        @media (max-width: 768px) and (min-width: 521px) {
          .segmented-timeline-ct ol.mini {
            gap: 6px;
          }
          .segmented-timeline-ct ol.mini li .lb {
            font-size: 0.70rem;
          }
          .lb-short {
            display: inline;
          }
          .lb-full {
            display: none;
          }
        }

        /* Mobile XS View (< 520px): Switch to centered numbers/checkmarks, hiding text to prevent collision */
        @media (max-width: 520px) {
          .segmented-timeline-ct ol.mini {
            gap: 4px;
          }
          .segmented-timeline-ct ol.mini li {
            align-items: center;
          }
          .segmented-timeline-ct ol.mini li .seg {
            width: 100%;
            height: 4px;
            margin-bottom: 4px;
          }
          .lb-text {
            display: none !important;
          }
          .step-num-indicator {
            display: inline-flex !important;
            align-items: center;
            justify-content: center;
            font-size: 0.72rem;
            font-family: var(--font-mono, monospace);
            font-weight: 700;
            line-height: 1;
            color: var(--text-muted);
            min-height: 14px;
          }
          .segmented-timeline-ct ol.mini li.cur .step-num-indicator {
            color: var(--text-primary);
            font-weight: 800;
          }
          .segmented-timeline-ct ol.mini li.on .step-num-indicator {
            color: var(--heading-accent);
          }
        }

        /* Step action footers and button wrapping on mobile */
        .step-actions-group {
          width: 100%;
        }
        .btn-text-full {
          display: inline;
        }
        .btn-text-short {
          display: none;
        }

        @media (max-width: 520px) {
          .step-actions-group {
            flex-direction: column-reverse !important;
            align-items: stretch !important;
            gap: 10px !important;
          }
          .step-actions-group > button,
          .step-actions-group > a {
            width: 100% !important;
            min-height: 42px !important;
            height: auto !important;
            white-space: normal !important;
            padding: 9px 14px !important;
            text-align: center !important;
          }
          .btn-text-full {
            display: none !important;
          }
          .btn-text-short {
            display: inline !important;
          }
        }
      `}</style>

      {/* ==================================================================== */}
      {/* TOP HEADER (RESPONSIVE NAVBAR)                                       */}
      {/* ==================================================================== */}
      <Box
        component="header"
        style={{
          height: 60,
          borderBottom: "1px solid var(--border-subtle)",
          backgroundColor: "var(--canvas-bg)",
          position: "sticky",
          top: 0,
          zIndex: 50,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 clamp(14px, 3vw, 24px)",
        }}
      >
        <Group gap="sm" wrap="nowrap" align="center" style={{ minWidth: 0, flex: 1 }}>
          <Link
            href="/"
            aria-label="caulvyn home"
            style={{
              textDecoration: "none",
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              flexShrink: 0,
            }}
          >
            <Box
              style={{
                width: 28,
                height: 28,
                borderRadius: 7,
                backgroundColor: "var(--color-primary, #0B2E22)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFFFFF",
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </Box>
            <Text
              component="span"
              style={{
                fontFamily: "var(--font-display, sans-serif)",
                fontWeight: 800,
                fontSize: "1.2rem",
                letterSpacing: "-0.03em",
                color: "var(--text-primary)",
                lineHeight: 1,
              }}
            >
              caulvyn
            </Text>
          </Link>

          <Divider orientation="vertical" style={{ height: 16 }} visibleFrom="sm" />

          <Text
            size="sm"
            style={{
              color: "var(--text-muted)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              minWidth: 0,
            }}
            visibleFrom="sm"
          >
            <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
              {activeOrg?.organizationName || orgName || "Workspace"}
            </span>{" "}
            <span style={{ opacity: 0.7 }}>/ Security Setup</span>
          </Text>
        </Group>

        <Group gap="xs" wrap="nowrap" align="center" style={{ flexShrink: 0 }}>
          <ThemeToggle />
        </Group>
      </Box>

      {/* ==================================================================== */}
      {/* MAIN CONTAINER: HORIZONTAL TIMELINE + ACTIVE SECTION BELOW           */}
      {/* ==================================================================== */}
      <Container size="md" py={32} px={{ base: 14, sm: 24 }}>
        {/* ================================================================== */}
        {/* HORIZONTAL SEGMENTED BAR TIMELINE                                  */}
        {/* ================================================================== */}
        <div className="segmented-timeline-ct">
          <div className="head">
            <div className="head-left">
              <b>Organization Security Setup</b>
            </div>
            <span className="step-chip">Step {activeStep} of 7</span>
          </div>
          <ol className="mini">
            {TIMELINE_STEPS.map((step) => {
              const isDone = isStepCompleted(step.id);
              const isCur = activeStep === step.id;
              const isUnlocked = step.id <= maxUnlockedStep;
              const liClass = isCur ? "cur" : isDone ? "on" : "";

              return (
                <li
                  key={step.id}
                  className={liClass}
                  aria-current={isCur ? "step" : undefined}
                  onClick={() => {
                    if (isUnlocked) {
                      setActiveStep(step.id);
                    }
                  }}
                  title={`Step ${step.id}: ${step.label}${isDone ? " (done)" : isCur ? " (current step)" : " (to do)"}`}
                >
                  <span className="seg" />
                  <span className="lb">
                    <span className="step-num-indicator">
                      {isDone ? (
                        <CheckIcon size={11} color="var(--heading-accent)" />
                      ) : (
                        step.id
                      )}
                    </span>
                    <span className="lb-text">
                      {isDone && <CheckIcon size={12} color="var(--heading-accent)" />}
                      <span className="lb-full">{step.label}</span>
                      <span className="lb-short">{step.shortLabel}</span>
                    </span>
                    <span className="sr">{isDone ? " (done)" : isCur ? " (current step)" : " (to do)"}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* ================================================================== */}
        {/* ACTIVE SECTION CARD DIRECTLY BELOW                                 */}
        {/* ================================================================== */}
        <Card
          p={{ base: "lg", sm: "xl" }}
          radius="lg"
          style={{
            backgroundColor: "var(--surface-card)",
            border: "1px solid var(--border-contrast)",
            boxShadow: "0 4px 24px rgba(0, 0, 0, 0.04)",
          }}
        >
          {/* ================================================================ */}
          {/* STEP 1: WORKSPACE IDENTITY                                       */}
          {/* ================================================================ */}
          {activeStep === 1 && (
            <OnboardingStep1 flow={flow} />
          )}

          {/* ================================================================ */}
          {/* STEP 2: AUTHENTICATOR SETUP (TOTP MFA)                           */}
          {/* ================================================================ */}
          {activeStep === 2 && (
            <OnboardingStep2 flow={flow} />
          )}

          {/* ================================================================ */}
          {/* STEP 3: DOMAIN OWNERSHIP PROOF                                   */}
          {/* ================================================================ */}
          {activeStep === 3 && (
            <OnboardingStep3 flow={flow} />
          )}

          {/* ================================================================ */}
          {/* STEP 4: PERSONAL LOCAL KEY                                       */}
          {/* ================================================================ */}
          {activeStep === 4 && (
            <OnboardingStep4 flow={flow} />
          )}

          {/* ================================================================ */}
          {/* STEP 5: MASTER RECOVERY KEY & CHALLENGE                          */}
          {/* ================================================================ */}
          {activeStep === 5 && (
            <OnboardingStep5 flow={flow} />
          )}

          {/* ================================================================ */}
          {/* STEP 6: PROGRAM DEFENDERS                                        */}
          {/* ================================================================ */}
          {activeStep === 6 && (
            <OnboardingStep6 flow={flow} />
          )}

          {/* ================================================================ */}
          {/* STEP 7: SIGN & ACTIVATE VAULT                                    */}
          {/* ================================================================ */}
          {activeStep === 7 && (
            <OnboardingStep7 flow={flow} />
          )}
        </Card>
      </Container>
    </Box>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <Box
          style={{
            minHeight: "100vh",
            backgroundColor: "var(--canvas-bg)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Loader color="var(--color-primary)" size="md" />
        </Box>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
