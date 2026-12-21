"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Alert, Box, Button, Checkbox, Group, PasswordInput, Stack, Text, TextInput } from "@mantine/core";
import QRCode from "qrcode";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { AuthSteps } from "@/components/auth/AuthSteps";
import { BuildingIcon, CodeIcon, GlobeIcon, LinkIcon, LockIcon, MailIcon, UserIcon } from "@/components/auth/AuthFieldIcons";
import styles from "./workspace-new.module.css";
import { verifyTotpClient } from "@/lib/totp-verify";
import { generateTotpSecret } from "@/lib/totp-secret";

const STEPS = ["Organization", "Owner account", "Authenticator"];

const COPY = {
  1: { title: ["Set up your", "organization"] as [string, string], subtitle: "Where researchers send you encrypted reports." },
  2: { title: ["Create the", "owner account"] as [string, string], subtitle: "You will manage members, keys and programs." },
  3: { title: ["Pair your", "authenticator"] as [string, string], subtitle: "Owner accounts need a code before the workspace is created." },
};

export default function CreateWorkspacePage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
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

  const handleOrganizationStep = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    if (!orgName.trim() || !slug.trim()) {
      setErrorMessage("Enter the organization name and its workspace URL slug.");
      return;
    }
    setErrorMessage(null);
    setStep(2);
  };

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

    setStep(3);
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


  const onSubmit = step === 1 ? handleOrganizationStep : step === 2 ? handleProceedToStep2 : handleSubmit;
  const back = (to: 1 | 2) => () => {
    setErrorMessage(null);
    setStep(to);
  };

  return (
    <AuthFrame
      audience="team"
      title={COPY[step].title}
      subtitle={COPY[step].subtitle}
      footer={
        <span>
          Already registered? <Link href="/auth/login">Sign in to workspace</Link>
        </span>
      }
    >
      <AuthSteps steps={STEPS} current={step} />
      <form onSubmit={onSubmit} noValidate>
        <Stack gap="lg">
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
              <TextInput
                label="Organization name"
                required
                placeholder="Acme Cyber Systems"
                leftSection={<BuildingIcon />}
                value={orgName}
                onChange={(e) => setOrgName(e.currentTarget.value)}
              />
              <Box>
                <TextInput
                  label="Workspace URL"
                  required
                  placeholder="acme-cyber"
                  leftSection={<LinkIcon />}
                  value={slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setSlug(e.currentTarget.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                  }}
                  classNames={{ input: styles.mono }}
                />
                <Text size="xs" mt="var(--space-2)" className={styles.slugPreview}>
                  Researchers report at /programs/{slug || "your-slug"}
                </Text>
              </Box>
              <TextInput
                label="Security domain (optional)"
                placeholder="acme.com"
                leftSection={<GlobeIcon />}
                value={domain}
                onChange={(e) => setDomain(e.currentTarget.value)}
                classNames={{ input: styles.mono }}
              />
              <Button type="submit" fullWidth mt="var(--space-1)">
                Continue
              </Button>
            </>
          )}

          {step === 2 && (
            <>
              <TextInput
                label="Full name (optional)"
                placeholder="Sarah Chen"
                leftSection={<UserIcon />}
                value={fullName}
                onChange={(e) => setFullName(e.currentTarget.value)}
                autoComplete="name"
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
              />
              <PasswordInput
                label="Master passphrase"
                required
                placeholder="At least 8 characters"
                leftSection={<LockIcon />}
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                autoComplete="new-password"
              />
              <PasswordInput
                label="Confirm passphrase"
                required
                placeholder="Repeat it"
                leftSection={<LockIcon />}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.currentTarget.value)}
                autoComplete="new-password"
              />
              <Checkbox
                required
                checked={agreedToTerms}
                onChange={(e) => setAgreedToTerms(e.currentTarget.checked)}
                label={
                  <Text size="xs" c="var(--text-secondary)" lh={1.55}>
                    I agree to the <Link href="/terms">Terms of Service</Link> and{" "}
                    <Link href="/guidelines#safe-harbor">Safe Harbor Policy</Link>, and I may publish disclosure guidelines
                    for this domain.
                  </Text>
                }
              />
              <Group gap="sm" grow mt="var(--space-1)">
                <Button variant="default" onClick={back(1)}>
                  Back
                </Button>
                <Button type="submit">Continue</Button>
              </Group>
            </>
          )}

          {step === 3 && (
            <>
              <div className={styles.pairing}>
                <div className={styles.qr}>
                  {qrCodeDataUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element -- data URL generated in the browser */
                    <img src={qrCodeDataUrl} alt="QR code for your authenticator app" width={152} height={152} />
                  ) : (
                    <Text size="xs" c="dimmed">
                      Generating QR code...
                    </Text>
                  )}
                </div>
                <Stack gap="var(--space-2)" className={styles.pairingText}>
                  <Text size="sm" fw={600}>
                    Scan with your authenticator
                  </Text>
                  <Text size="xs" c="dimmed">
                    Or enter this key by hand:
                  </Text>
                  <Group gap="xs" className={styles.secretRow}>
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

              <Group gap="sm" grow mt="var(--space-1)">
                <Button variant="default" onClick={back(2)} disabled={loading}>
                  Back
                </Button>
                <Button type="submit" loading={loading}>
                  {loading ? "Creating workspace..." : "Create workspace"}
                </Button>
              </Group>
            </>
          )}
        </Stack>
      </form>
    </AuthFrame>
  );
}
