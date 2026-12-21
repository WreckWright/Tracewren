"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Alert,
  Anchor,
  Badge,
  Box,
  Button,
  Card,
  Container,
  Grid,
  Group,
  Loader,
  PasswordInput,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { ShieldIcon, CheckIcon, LockIcon } from "@/components/workspace/icons";
import { TurnstileWidget } from "@/components/intake/TurnstileWidget";
import { ProgramScopeTables } from "@/components/programs/ProgramScopeTables";
import { SecurityTxtVerificationCard } from "@/components/programs/SecurityTxtVerificationCard";
import { ProgramAcknowledgments } from "@/components/programs/ProgramAcknowledgments";
import { useSignedInResearcher } from "@/lib/signed-in-researcher";
import {
  createGuestRecoveryPackage,
  decryptGuestCredentialsArmored,
  encryptForRecipients,
  generateOpenPgpV6Keypair,
  parseProgramKeyringArmor,
} from "@/lib/openpgp-v6";

interface PublicProgramDetail {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  visibility: string;
  policyMarkdown?: string;
  inScope?: string[];
  outOfScope?: string[];
  organization?: {
    id: string;
    name: string;
    slug: string;
    domain?: string | null;
  };
}

const OPERATIONAL_LABELS = [
  { value: "AUTHENTICATION_BYPASS", label: "Authentication Bypass" },
  { value: "INJECTION_VULNERABILITY", label: "Injection Vulnerability" },
  { value: "REMOTE_CODE_EXECUTION", label: "Remote Code Execution" },
  { value: "PRIVILEGE_ESCALATION", label: "Privilege Escalation" },
  { value: "DATA_EXFILTRATION", label: "Data Exfiltration" },
  { value: "DENIAL_OF_SERVICE", label: "Denial of Service" },
  { value: "CONFIGURATION_INTEGRITY", label: "Configuration Integrity" },
  { value: "OTHER", label: "Other" },
];

const SEVERITY_DEFAULT_VECTORS: Record<
  "Critical" | "High" | "Medium" | "Low",
  string
> = {
  Critical: "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H",
  High: "CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N",
  Medium: "CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N",
  Low: "CVSS:3.1/AV:L/AC:H/PR:L/UI:R/S:U/C:L/I:N/A:N",
};

function PublicProgramSubmissionContent() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug || "";

  const [program, setProgram] = useState<PublicProgramDetail | null>(null);
  const [loading, setLoading] = useState(true);

  // UC-01: signed-in researchers submit with their registered key; everyone else uses the guest branch.
  const researcher = useSignedInResearcher();
  const signedIn =
    researcher.status === "ready" || researcher.status === "no-key";

  // Encrypted guest report form state (UC-01 / FR-1.6 / BYP-003)
  const [reporterName, setReporterName] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [targetAsset, setTargetAsset] = useState("");
  const [operationalLabel, setOperationalLabel] = useState(
    "AUTHENTICATION_BYPASS",
  );
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState<
    "Critical" | "High" | "Medium" | "Low"
  >("High");
  const [cvssVector, setCvssVector] = useState(SEVERITY_DEFAULT_VECTORS.High);
  const [summary, setSummary] = useState("");
  const [recoveryPassphrase, setRecoveryPassphrase] = useState("");
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";
  const [turnstileToken, setTurnstileToken] = useState(
    turnstileSiteKey ? "" : "XXXX.DUMMY.TOKEN.XXXX",
  );
  const [turnstileResetCounter, setTurnstileResetCounter] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [recoveryDownloaded, setRecoveryDownloaded] = useState(false);
  const [hasPendingRetry, setHasPendingRetry] = useState(false);

  // Retain exact in-flight submission request + ephemeral private key for idempotent retries (FR-3.5a / FR-1.6b)
  const pendingSubmissionRef = useRef<{
    formFingerprint: string;
    requestBodyJson: string;
    guestPrivateKeyArmored: string;
    guestFingerprint: string;
    passphrase: string;
  } | null>(null);

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/v1/public/programs/${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.id) {
          setProgram(data);
          setTargetAsset(
            `https://${data.organization?.domain || `${data.slug}.bugbountytracker.local`}/api`,
          );
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [slug]);

  const handleSeverityChange = (val: string | null) => {
    const sev = (val || "Medium") as "Critical" | "High" | "Medium" | "Low";
    setSeverity(sev);
    setCvssVector(SEVERITY_DEFAULT_VECTORS[sev]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!program) return;
    setErrorMsg(null);
    setRecoveryDownloaded(false);

    if (!title.trim() || !summary.trim()) {
      setErrorMsg("Vulnerability title and reproduction steps are required.");
      return;
    }
    if (researcher.status === "loading") return;
    if (researcher.status === "no-key") {
      setErrorMsg(
        "Your account has no active encryption key. Add one in Settings, then submit again.",
      );
      return;
    }
    if (!signedIn && (!recoveryPassphrase || recoveryPassphrase.length < 8)) {
      setErrorMsg(
        "Guest recovery passphrase must be at least 8 characters to protect your local recovery package.",
      );
      return;
    }
    const formFingerprint = JSON.stringify({
      programId: program.id,
      title: title.trim(),
      summary: summary.trim(),
      assetScope:
        targetAsset.trim() ||
        `https://${program.slug}.bugbountytracker.local/api`,
      operationalLabel,
      cvssVector: cvssVector.trim(),
      reporterName: reporterName.trim(),
      reporterEmail: reporterEmail.trim(),
      recoveryPassphrase,
    });

    const reusablePending =
      pendingSubmissionRef.current &&
      pendingSubmissionRef.current.formFingerprint === formFingerprint
        ? pendingSubmissionRef.current
        : null;

    if (!reusablePending && !turnstileToken.trim()) {
      setErrorMsg(
        "Complete the Cloudflare Turnstile verification challenge before submitting.",
      );
      return;
    }

    setSubmitting(true);
    try {
      let activeAttempt = reusablePending;

      if (!activeAttempt) {
        // 1. Fetch authoritative program OpenPGP v6 public keyring (Recovery Key + Active Defenders)
        const keyringRes = await fetch(
          `/api/v1/programs/${encodeURIComponent(program.slug)}/pgp-key.asc`,
        );
        if (!keyringRes.ok) {
          const errData = await keyringRes.json().catch(() => ({}));
          throw new Error(
            errData.message || "Program OpenPGP v6 keyring is unavailable.",
          );
        }
        const { publicKeys: programKeys, recipientSetVersion: keyringVersion } =
          parseProgramKeyringArmor(await keyringRes.text());
        if (programKeys.length === 0) {
          throw new Error(
            "Program public keyring does not contain any active OpenPGP v6 recipient keys.",
          );
        }

        // 2. Mint single-use Turnstile-backed SubmissionSession (FR-3.5a / BYP-003)
        const sessionRes = await fetch("/api/v1/submission-sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            organizationId: program.organizationId,
            programId: program.id,
            turnstileToken: turnstileToken.trim(),
          }),
        });
        if (!sessionRes.ok) {
          const errData = await sessionRes.json().catch(() => ({}));
          setTurnstileResetCounter((c) => c + 1);
          throw new Error(
            errData.message ||
              "Turnstile verification or submission session creation failed.",
          );
        }
        const sessionData = await sessionRes.json();
        const recipientSetVersion =
          sessionData.recipientSetVersion ?? keyringVersion ?? 1;

        // 3. Generate ephemeral RFC 9580 v6 guest keypair & encrypt Class B title + body in browser
        // The guest public key is sent to the server in clear, so its user ID must not carry the
        // reporter's name or email (those travel only inside the encrypted payload below).
        // A signed-in researcher encrypts to their registered key instead and needs no recovery file.
        const guestKp =
          researcher.status === "ready"
            ? null
            : await generateOpenPgpV6Keypair({
                name: "BugBountyTracker guest",
                email: "guest@anon.invalid",
                passphrase: recoveryPassphrase,
              });
        const researcherKey =
          researcher.status === "ready"
            ? researcher.publicKeyArmor
            : guestKp!.publicKeyArmored;
        const allRecipients = [...programKeys, researcherKey];
        const encryptedTitle = await encryptForRecipients({
          plaintext: title.trim(),
          recipientPublicKeysArmored: allRecipients,
        });
        const encryptedBody = await encryptForRecipients({
          plaintext: JSON.stringify({
            summary: summary.trim(),
            reporterHandle: reporterName.trim() || "Anonymous Researcher",
            reporterContact: reporterEmail.trim() || null,
          }),
          recipientPublicKeysArmored: allRecipients,
        });

        activeAttempt = {
          formFingerprint,
          requestBodyJson: JSON.stringify({
            organizationId: program.organizationId,
            programId: program.id,
            submissionSessionToken: sessionData.sessionToken,
            recipientSetVersion,
            assetScope:
              targetAsset.trim() ||
              `https://${program.slug}.bugbountytracker.local/api`,
            operationalLabel,
            titleCiphertext: encryptedTitle.armored,
            encryptedPayload: encryptedBody.armored,
            payloadBodySha256: encryptedBody.seipdv2BodySha256,
            cvssVector: cvssVector.trim() || undefined,
            guestPublicKey: guestKp?.publicKeyArmored,
          }),
          guestPrivateKeyArmored: guestKp?.privateKeyArmored ?? "",
          guestFingerprint: guestKp?.fingerprint ?? "",
          passphrase: recoveryPassphrase,
        };
        pendingSubmissionRef.current = activeAttempt;
      }

      // 4. Submit (or idempotently retry exact) ciphertext payload to POST /api/reports/submit
      const res = await fetch("/api/reports/submit", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: activeAttempt.requestBodyJson,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        // Only clear pending request on definitive client-side rejections (not 429/5xx ambiguous failures)
        if (res.status >= 400 && res.status < 500 && res.status !== 429) {
          pendingSubmissionRef.current = null;
          setHasPendingRetry(false);
          setTurnstileResetCounter((c) => c + 1);
        } else {
          setHasPendingRetry(true);
        }
        throw new Error(
          errData.message ||
            "Failed to submit encrypted guest vulnerability report.",
        );
      }

      const data = await res.json();
      const reportId = data?.report?.id || "SUBMITTED";
      setSubmittedId(reportId);

      // 5. Decrypt encryptedGuestCredentialsArmored in memory using retained ephemeral key & download .bbt-recovery.json
      if (
        data?.encryptedGuestCredentialsArmored &&
        activeAttempt.guestPrivateKeyArmored
      ) {
        const creds = await decryptGuestCredentialsArmored({
          armoredCredentials: data.encryptedGuestCredentialsArmored,
          privateKeyArmored: activeAttempt.guestPrivateKeyArmored,
          passphrase: activeAttempt.passphrase,
        });
        const recoveryPkg = await createGuestRecoveryPackage({
          reportId: creds.report_id,
          guestActorId: creds.guest_actor_id,
          keyFingerprint: activeAttempt.guestFingerprint,
          accessToken: creds.access_token,
          privateKeyArmored: activeAttempt.guestPrivateKeyArmored,
          passphrase: activeAttempt.passphrase,
        });
        const blob = new Blob([JSON.stringify(recoveryPkg, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `.bbt-recovery-${reportId.slice(0, 8)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setRecoveryDownloaded(true);
      }

      // Clear retained in-flight attempt & private key reference after confirmed completion
      pendingSubmissionRef.current = null;
      setHasPendingRetry(false);
      setTitle("");
      setSummary("");
      setRecoveryPassphrase("");
      setTurnstileResetCounter((c) => c + 1);
    } catch (err: unknown) {
      if (pendingSubmissionRef.current) {
        setHasPendingRetry(true);
      }
      setErrorMsg(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "var(--canvas-bg)",
      }}
    >
      <Navbar />

      <Box
        component="main"
        style={{ flex: 1, padding: "var(--page-pad-y) 0" }}
      >
        <Container
          size="var(--container-max-width)"
          px={{ base: "md", md: "xl" }}
          style={{ maxWidth: "var(--container-max-width)" }}
        >
          {loading ? (
            <Box py="xl" style={{ display: "flex", justifyContent: "center" }}>
              <Loader color="teal" size="md" />
            </Box>
          ) : !program ? (
            <Card
              p="xl"
              radius="md"
              style={{
                backgroundColor: "var(--surface-card)",
                border: "1px solid var(--border-contrast)",
              }}
            >
              <Title order={2} size="h3" mb="xs">
                Public Program Not Found
              </Title>
              <Text size="sm" c="dimmed" mb="md">
                This disclosure program is either private (invite-only) or does
                not exist.
              </Text>
              <Button
                component={Link}
                href="/programs"
                color="teal"
                variant="light"
              >
                Return to Public Programs
              </Button>
            </Card>
          ) : (
            <Grid gap="xl" align="flex-start">
              {/* Left Column: Program Policy & Safe Harbor */}
              <Grid.Col span={{ base: 12, lg: 5 }}>
                <Card
                  p="lg"
                  radius="md"
                  style={{
                    backgroundColor: "var(--surface-card)",
                    border: "1px solid var(--border-contrast)",
                  }}
                >
                  <Stack gap="md">
                    <Group justify="space-between" align="center">
                      <Group gap="xs">
                        <ShieldIcon size={20} color="var(--heading-accent)" />
                        <Badge
                          variant="light"
                          styles={{
                            root: {
                              backgroundColor: "var(--surface-banner)",
                              color: "var(--surface-banner-text)",
                              fontSize: "12px",
                              padding: "8px 12px",
                              height: "auto",
                              lineHeight: 1.2,
                              borderRadius: "6px",
                              fontWeight: 700,
                            },
                          }}
                        >
                          PUBLIC SCOPE
                        </Badge>
                      </Group>
                      <Text size="xs" ff="monospace" c="dimmed">
                        /{program.slug}
                      </Text>
                    </Group>

                    <Title
                      order={1}
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: "var(--type-h2)",
                        fontWeight: 800,
                        color: "var(--text-primary)",
                        lineHeight: 1.15,
                      }}
                    >
                      {program.name}
                    </Title>

                    <Text size="sm" c="dimmed">
                      Organization:{" "}
                      <strong>
                        {program.organization?.name || program.slug}
                      </strong>
                    </Text>

                    <Box
                      p="md"
                      style={{
                        backgroundColor: "var(--surface-subtle)",
                        border: "1px solid var(--border-subtle)",
                        borderRadius: 8,
                        whiteSpace: "pre-wrap",
                        fontSize: "0.875rem",
                        lineHeight: 1.6,
                        color: "var(--text-secondary)",
                      }}
                    >
                      {program.policyMarkdown ||
                        "Standard Safe Harbor policy applies."}
                    </Box>

                    <ProgramScopeTables
                      inScope={program.inScope ?? []}
                      outOfScope={program.outOfScope ?? []}
                    />

                    <Group gap="xs">
                      <Button
                        component={Link}
                        href="/programs"
                        variant="subtle"
                        color="gray"
                        size="xs"
                      >
                        Back to Public Programs
                      </Button>
                      <Button
                        component={Link}
                        href="/cvss"
                        variant="outline"
                        size="xs"
                        style={{
                          borderColor: "var(--border-contrast)",
                          color: "var(--text-primary)",
                        }}
                      >
                        Calculate CVSS 3.1 Score
                      </Button>
                    </Group>
                  </Stack>
                </Card>
                <SecurityTxtVerificationCard slug={program.slug} />
                <ProgramAcknowledgments
                  organizationName={program.organization?.name || program.slug}
                />
              </Grid.Col>

              {/* Right Column: Encrypted Guest Vulnerability Intake Form */}
              <Grid.Col span={{ base: 12, lg: 7 }}>
                <Card
                  p="xl"
                  radius="md"
                  style={{
                    backgroundColor: "var(--surface-card)",
                    border: "1px solid var(--border-contrast)",
                  }}
                >
                  <Stack gap="md">
                    <Group justify="space-between" align="center">
                      <Box>
                        <Title
                          order={2}
                          style={{
                            fontSize: "var(--type-h3)",
                            fontWeight: 700,
                            color: "var(--text-primary)",
                          }}
                        >
                          {signedIn
                            ? "Encrypted Vulnerability Submission"
                            : "Encrypted Guest Vulnerability Submission"}
                        </Title>
                        <Text size="sm" c="dimmed">
                          Encrypted end-to-end in your browser with OpenPGP v6
                          (Curve25519 + SEIPDv2 AEAD) before upload.
                        </Text>
                      </Box>
                      <Group gap={6} style={{ color: "var(--heading-accent)" }}>
                        <LockIcon size={14} />
                        <Text
                          size="xs"
                          fw={600}
                          style={{ color: "var(--heading-accent)" }}
                        >
                          Zero-Knowledge Intake
                        </Text>
                      </Group>
                    </Group>

                    {submittedId && (
                      <Alert
                        variant="light"
                        title="Encrypted Vulnerability Report Submitted"
                        icon={<CheckIcon size={16} />}
                        styles={{
                          root: {
                            backgroundColor: "var(--surface-banner)",
                            color: "var(--surface-banner-text)",
                            border: "1px solid var(--border-contrast)",
                          },
                        }}
                      >
                        Your encrypted report was accepted with Report ID{" "}
                        <strong>{submittedId}</strong>.
                        {recoveryDownloaded &&
                          " Your password-encrypted .bbt-recovery.json package has been downloaded."}
                      </Alert>
                    )}

                    {researcher.status === "ready" && (
                      <Alert
                        variant="light"
                        color="teal"
                        title={`Submitting as ${researcher.email}`}
                      >
                        The report is encrypted to your registered key, so you
                        can follow it from your account. No recovery file is
                        needed.
                      </Alert>
                    )}
                    {researcher.status === "no-key" && (
                      <Alert
                        variant="light"
                        color="orange"
                        title="Add an encryption key first"
                      >
                        You are signed in as {researcher.email}, but your
                        account has no active key. Generate one in{" "}
                        <Anchor component={Link} href="/settings">
                          Settings
                        </Anchor>
                        , or sign out to submit as a guest.
                      </Alert>
                    )}

                    {errorMsg && (
                      <Alert
                        color="red"
                        variant="light"
                        title="Submission Error"
                      >
                        {errorMsg}
                      </Alert>
                    )}

                    <form onSubmit={handleSubmit}>
                      <Stack gap="md">
                        <Grid gap="md">
                          <Grid.Col span={{ base: 12, sm: 6 }}>
                            <TextInput
                              label="Researcher Handle / Name (Optional, Encrypted)"
                              placeholder="e.g. Alex Rivera"
                              value={reporterName}
                              onChange={(e) =>
                                setReporterName(e.currentTarget.value)
                              }
                            />
                          </Grid.Col>
                          <Grid.Col span={{ base: 12, sm: 6 }}>
                            <TextInput
                              label="Contact Email (Optional, Encrypted)"
                              placeholder="researcher@example.com"
                              value={reporterEmail}
                              onChange={(e) =>
                                setReporterEmail(e.currentTarget.value)
                              }
                            />
                          </Grid.Col>
                        </Grid>

                        <TextInput
                          label="Vulnerability Title (Encrypted Client-Side)"
                          required
                          placeholder="e.g. Broken Object Level Authorization on /api/v1/export"
                          value={title}
                          onChange={(e) => setTitle(e.currentTarget.value)}
                        />

                        <Grid gap="md">
                          <Grid.Col span={{ base: 12, sm: 6 }}>
                            <TextInput
                              label="Affected Target Asset / Endpoint"
                              required
                              placeholder="https://api.example.com/v1/users"
                              value={targetAsset}
                              onChange={(e) =>
                                setTargetAsset(e.currentTarget.value)
                              }
                            />
                          </Grid.Col>
                          <Grid.Col span={{ base: 12, sm: 6 }}>
                            <Select
                              label="Operational Classification (Class A)"
                              value={operationalLabel}
                              onChange={(v) =>
                                setOperationalLabel(v || "OTHER")
                              }
                              data={OPERATIONAL_LABELS}
                            />
                          </Grid.Col>
                        </Grid>

                        <Grid gap="md">
                          <Grid.Col span={{ base: 12, sm: 4 }}>
                            <Select
                              label="Severity Preset"
                              value={severity}
                              onChange={handleSeverityChange}
                              data={["Critical", "High", "Medium", "Low"]}
                            />
                          </Grid.Col>
                          <Grid.Col span={{ base: 12, sm: 8 }}>
                            <TextInput
                              label="CVSS 3.1 Vector"
                              value={cvssVector}
                              onChange={(e) =>
                                setCvssVector(e.currentTarget.value)
                              }
                            />
                          </Grid.Col>
                        </Grid>

                        <Textarea
                          label="Proof of Concept & Reproduction Steps (Encrypted Client-Side)"
                          required
                          minRows={6}
                          placeholder="1. Send authenticated GET request to...&#10;2. Observe cross-tenant response..."
                          value={summary}
                          onChange={(e) => setSummary(e.currentTarget.value)}
                        />

                        <Grid gap="md" align="flex-end">
                          {!signedIn && (
                            <Grid.Col span={{ base: 12, sm: 6 }}>
                              <PasswordInput
                                label="Guest Recovery Passphrase (min 8 chars)"
                                description={
                                  hasPendingRetry
                                    ? "Locked while retrying the in-flight encrypted submission so your recovery package matches."
                                    : undefined
                                }
                                disabled={hasPendingRetry}
                                required
                                placeholder="Passphrase for .bbt-recovery.json"
                                value={recoveryPassphrase}
                                onChange={(e) =>
                                  setRecoveryPassphrase(e.currentTarget.value)
                                }
                              />
                            </Grid.Col>
                          )}
                          <Grid.Col span={{ base: 12, sm: 6 }}>
                            <TurnstileWidget
                              siteKey={turnstileSiteKey || undefined}
                              resetCounter={turnstileResetCounter}
                              onToken={setTurnstileToken}
                            />
                          </Grid.Col>
                        </Grid>

                        <Button
                          type="submit"
                          loading={submitting}
                          size="md"
                          style={{
                            backgroundColor: "var(--color-primary)",
                            color: "var(--color-primary-contrast)",
                          }}
                        >
                          {signedIn
                            ? "Encrypt & Submit Finding"
                            : "Encrypt & Submit Finding as Guest"}
                        </Button>
                      </Stack>
                    </form>
                  </Stack>
                </Card>
              </Grid.Col>
            </Grid>
          )}
        </Container>
      </Box>

      <Footer />
    </Box>
  );
}

export default function PublicProgramSubmissionPage() {
  return (
    <Suspense
      fallback={
        <Box
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "var(--canvas-bg)",
          }}
        >
          <Loader color="teal" size="md" />
        </Box>
      }
    >
      <PublicProgramSubmissionContent />
    </Suspense>
  );
}
