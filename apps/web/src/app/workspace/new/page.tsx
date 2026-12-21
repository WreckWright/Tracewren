"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Alert, Box, Button, Checkbox, Grid, Group, PasswordInput, Stack, Text, TextInput } from "@mantine/core";
import QRCode from "qrcode";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { BuildingIcon, CodeIcon, GlobeIcon, LinkIcon, LockIcon, MailIcon, UserIcon } from "@/components/auth/AuthFieldIcons";
import styles from "./workspace-new.module.css";
import { verifyTotpClient } from "@/lib/totp-verify";
import { generateTotpSecret } from "@/lib/totp-secret";

export default function CreateWorkspacePage() {
  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [slug, setSlug] = useState("");
  const [domain, setDomain] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  // Mandatory TOTP MFA state (SRS §2.4.1)
  const [totpSecret, setTotpSecret] = useState<string>("");
  const [totpCode, setTotpCode] = useState<string>("");
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>("");
  const [copiedKey, setCopiedKey] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Auto-generate clean slug from organization name
  useEffect(() => {
    if (!slugManuallyEdited && orgName) {
      const generated = orgName
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-+/g, "-");
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) setSlug(generated);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [orgName, slugManuallyEdited]);

  const handleProceedToStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!orgName.trim() || !slug.trim() || !email.trim() || !password) {
      setErrorMessage("Please complete all required workspace and owner credentials.");
      return;
    }

    if (password.length < 8) {
      setErrorMessage("Master passphrase must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Master passphrase and confirmation do not match.");
      return;
    }

    if (!agreedToTerms) {
      setErrorMessage("Please accept the Terms of Service and certify domain authorization to proceed.");
      return;
    }

    const secret = generateTotpSecret();
    setTotpSecret(secret);

    const otpauthUrl = `otpauth://totp/BugBountyTrack:${encodeURIComponent(email.trim())}?secret=${secret}&issuer=BugBountyTrack`;
    try {
      const url = await QRCode.toDataURL(otpauthUrl, {
        width: 170,
        margin: 1,
        color: { dark: "#0B2E22", light: "#FFFFFF" },
      });
      setQrCodeDataUrl(url);
    } catch {
      // Fallback
    }

    setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (totpCode.trim().length !== 6) {
      setErrorMessage("Please enter the 6-digit TOTP verification code from your authenticator app to complete mandatory MFA setup.");
      return;
    }

    const isTotpValid = await verifyTotpClient(totpSecret, totpCode.trim());
    if (!isTotpValid) {
      setErrorMessage("Invalid authenticator code. Please enter the current 6-digit code from your authenticator app.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/register-organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          orgName: orgName.trim(),
          slug: slug.trim(),
          domain: domain.trim() || undefined,
          fullName: fullName.trim() || undefined,
          email: email.trim(),
          password,
          totpSecret,
          totpCode: totpCode.trim(),
          agreedToTerms: true,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData.message || "Unable to register organization. Slug or email may already be taken."
        );
      }

      setSuccessMessage("Authenticator paired and workspace created! Redirecting to onboarding wizard...");
      setTimeout(() => {
        window.location.href = `/onboarding?slug=${encodeURIComponent(slug.trim())}`;
      }, 1000);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Registration failed. Please check network connectivity.";
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame
      width="wide"
      title={step === 1 ? ["Set up your", "organization"] : ["Pair your", "authenticator"]}
      subtitle={
        step === 1
          ? "Create the workspace your team uses to receive encrypted vulnerability reports and prove every fix."
          : "Owner accounts need an authenticator code before the workspace is created."
      }
      footer={
        <span>
          Already registered your organization? <Link href="/auth/login">Sign in to workspace</Link>
        </span>
      }
    >
      <form onSubmit={step === 1 ? handleProceedToStep2 : handleSubmit} noValidate>
        <Stack gap="lg">
          <div className={styles.progress} aria-label={`Step ${step} of 2`} role="img">
            <span className={styles.progressBar} data-done="true" />
            <span className={styles.progressBar} data-done={step === 2 ? "true" : "false"} />
          </div>
          <Text size="xs" c="dimmed" mt={-12}>
            Step {step} of 2: {step === 1 ? "Organization and owner" : "Authenticator (TOTP)"}
          </Text>

          {errorMessage && (
            <Alert color="red" variant="light" title="Could not continue" role="alert">
              {errorMessage}
            </Alert>
          )}

          {successMessage && (
            <Alert color="teal" variant="light" title="Workspace created" role="status">
              {successMessage}
            </Alert>
          )}

          {step === 1 && (
            <>
              <Stack gap="sm">
                <h2 className={styles.section}>Organization</h2>
                <TextInput
                  label="Organization name"
                  required
                  placeholder="Acme Cyber Systems"
                  leftSection={<BuildingIcon />}
                  value={orgName}
                  onChange={(e) => setOrgName(e.currentTarget.value)}
                  disabled={loading}
                />
                <Box>
                  <TextInput
                    label="Workspace URL slug"
                    required
                    description="Researchers find your program at this address."
                    placeholder="acme-cyber"
                    leftSection={<LinkIcon />}
                    value={slug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setSlug(e.currentTarget.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                    }}
                    disabled={loading}
                    classNames={{ input: styles.mono }}
                  />
                  {slug && (
                    <Text size="xs" mt={6} className={styles.slugPreview}>
                      Public intake URL: /programs/{slug}
                    </Text>
                  )}
                </Box>
                <TextInput
                  label="Primary security domain"
                  description="Optional. Where your RFC 9116 security.txt will be published."
                  placeholder="acme.com"
                  leftSection={<GlobeIcon />}
                  value={domain}
                  onChange={(e) => setDomain(e.currentTarget.value)}
                  disabled={loading}
                  classNames={{ input: styles.mono }}
                />
              </Stack>

              <Stack gap="sm">
                <h2 className={styles.section}>Owner account</h2>
                <TextInput
                  label="Your full name"
                  placeholder="Sarah Chen"
                  leftSection={<UserIcon />}
                  value={fullName}
                  onChange={(e) => setFullName(e.currentTarget.value)}
                  autoComplete="name"
                  disabled={loading}
                />
                <TextInput
                  label="Work email"
                  required
                  type="email"
                  placeholder="sarah@acme.com"
                  leftSection={<MailIcon />}
                  value={email}
                  onChange={(e) => setEmail(e.currentTarget.value)}
                  autoComplete="email"
                  disabled={loading}
                />
                <Grid gap="sm">
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <PasswordInput
                      label="Master passphrase"
                      required
                      placeholder="At least 8 characters"
                      leftSection={<LockIcon />}
                      value={password}
                      onChange={(e) => setPassword(e.currentTarget.value)}
                      autoComplete="new-password"
                      disabled={loading}
                    />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, sm: 6 }}>
                    <PasswordInput
                      label="Confirm passphrase"
                      required
                      placeholder="Repeat it"
                      leftSection={<LockIcon />}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.currentTarget.value)}
                      autoComplete="new-password"
                      disabled={loading}
                    />
                  </Grid.Col>
                </Grid>
                <Text size="xs" className={styles.note}>
                  After sign-up your browser generates the organization&apos;s offline recovery key. Your master passphrase
                  encrypts your personal keys (OpenPGP, Argon2id).
                </Text>
              </Stack>

              <Checkbox
                required
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.currentTarget.checked)}
                disabled={loading}
                label={
                  <Text size="xs" c="var(--text-secondary)" lh={1.5}>
                    I agree to the <strong>Terms of Service</strong> and <strong>Safe Harbor Policy</strong>, and I am authorized
                    to publish vulnerability disclosure guidelines for this domain.
                  </Text>
                }
              />

              <Button type="submit" fullWidth loading={loading}>
                Continue to authenticator setup
              </Button>
            </>
          )}

          {step === 2 && (
            <Stack gap="md">
              <div className={styles.pairing}>
                <div className={styles.qr}>
                  {qrCodeDataUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element -- data URL generated in the browser */
                    <img src={qrCodeDataUrl} alt="QR code for your authenticator app" width={152} height={152} />
                  ) : (
                    <Text size="xs" c="dimmed">Generating QR code...</Text>
                  )}
                </div>
                <Stack gap={8} className={styles.pairingText}>
                  <Text size="sm" fw={600}>Scan with your authenticator</Text>
                  <Text size="xs" c="dimmed">
                    Google Authenticator, 1Password, Bitwarden or a hardware key. Or enter this key by hand:
                  </Text>
                  <Group gap="xs" wrap="nowrap">
                    <code className={styles.secret}>{totpSecret.match(/.{1,4}/g)?.join(" ") || totpSecret}</code>
                    <Button
                      size="xs"
                      variant="default"
                      onClick={() => {
                        if (typeof navigator !== "undefined") {
                          navigator.clipboard.writeText(totpSecret);
                          setCopiedKey(true);
                          setTimeout(() => setCopiedKey(false), 2000);
                        }
                      }}
                    >
                      {copiedKey ? "Copied" : "Copy"}
                    </Button>
                  </Group>
                </Stack>
              </div>

              <TextInput
                label="6-digit code"
                description="The code your authenticator app shows now."
                required
                placeholder="000000"
                leftSection={<CodeIcon />}
                value={totpCode}
                onChange={(e) => setTotpCode(e.currentTarget.value.replace(/\D/g, "").slice(0, 6))}
                maxLength={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                disabled={loading}
                classNames={{ input: styles.code }}
              />

              <Group gap="sm" grow>
                <Button variant="default" onClick={() => setStep(1)} disabled={loading}>
                  Back
                </Button>
                <Button type="submit" loading={loading}>
                  {loading ? "Creating workspace..." : "Verify and create workspace"}
                </Button>
              </Group>
            </Stack>
          )}
        </Stack>
      </form>
    </AuthFrame>
  );
}
