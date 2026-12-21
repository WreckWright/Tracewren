"use client";

import { useState } from "react";
import Link from "next/link";
import { Alert, Button, Group, PasswordInput, Stack, Text, TextInput } from "@mantine/core";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { AuthSteps } from "@/components/auth/AuthSteps";
import { KeyIcon, LockIcon, MailIcon, UserIcon } from "@/components/auth/AuthFieldIcons";
import { registerResearcher } from "@/lib/account-api";
import { downloadTextFile } from "@/lib/settings-api";
import { setCachedAuthUser } from "@/lib/auth-session-cache";

const STEPS = ["Your account", "Encryption key"];

/** SCR-09 /auth/register: researcher accounts, in two steps. Organizations are created at /workspace/new. */
export default function RegisterPage() {
  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keyPassphrase, setKeyPassphrase] = useState("");
  const [keyConfirm, setKeyConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ fingerprint: string } | null>(null);

  const continueToKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (password.length < 12) return setError("Use at least 12 characters for the password.");
    setError(null);
    setStep(2);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (keyPassphrase.length < 12) return setError("Use at least 12 characters for the key passphrase.");
    if (keyPassphrase === password) return setError("Use a key passphrase that differs from your password.");
    if (keyPassphrase !== keyConfirm) return setError("The two key passphrases do not match.");
    setBusy(true);
    setError(null);
    try {
      const out = await registerResearcher({ email, password, fullName, keyPassphrase });
      downloadTextFile(`bugbountytracker-key-${out.fingerprint.slice(0, 16)}.asc`, out.privateKeyArmored);
      setCachedAuthUser(out.user);
      setCreated({ fingerprint: out.fingerprint });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The account could not be created.");
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <AuthFrame
        title="Account created"
        subtitle="Your private key was downloaded to this device."
        footer={<Link href="/auth/login">Go to sign in</Link>}
      >
        <Stack gap="lg">
          <Alert color="teal" variant="light" role="status">
            Keep the key file and its passphrase together somewhere safe. Replies to your reports are encrypted to it, and
            the server cannot recover it for you.
          </Alert>
          <Text size="xs" c="dimmed" ff="monospace" style={{ wordBreak: "break-all" }}>
            Key fingerprint {created.fingerprint}
          </Text>
          <Button component={Link} href="/programs" fullWidth>
            Browse programs
          </Button>
        </Stack>
      </AuthFrame>
    );
  }

  const footer = (
    <span>
      Already have an account? <Link href="/auth/login">Log in</Link>
    </span>
  );

  if (step === 1) {
    return (
      <AuthFrame
        title={["Report under", "your own name"]}
        subtitle="Create a researcher account to send reports and track each one."
        footer={footer}
      >
        <AuthSteps steps={STEPS} current={1} />
        <form onSubmit={continueToKey} noValidate>
          <Stack gap="lg">
            {error && (
              <Alert color="red" variant="light" role="alert">
                {error}
              </Alert>
            )}
            <TextInput
              label="Name or handle (optional)"
              placeholder="alex-rivera"
              leftSection={<UserIcon />}
              value={fullName}
              onChange={(e) => setFullName(e.currentTarget.value)}
              autoComplete="nickname"
              maxLength={80}
            />
            <TextInput
              label="Email"
              type="email"
              placeholder="you@example.com"
              leftSection={<MailIcon />}
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
              autoComplete="email"
              required
            />
            <PasswordInput
              label="Password"
              placeholder="At least 12 characters"
              leftSection={<LockIcon />}
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              autoComplete="new-password"
              required
            />
            <Stack gap="sm" mt="var(--space-1)">
              <Button type="submit" fullWidth>
                Continue
              </Button>
              <Button component={Link} href="/programs" variant="default" fullWidth>
                Report without an account
              </Button>
            </Stack>
          </Stack>
        </form>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title={["Protect your", "encryption key"]}
      subtitle="Your browser makes a key only you hold. This passphrase locks the key file you download; a password reset never changes it."
      footer={footer}
    >
      <AuthSteps steps={STEPS} current={2} />
      <form onSubmit={submit} noValidate>
        <Stack gap="lg">
          {error && (
            <Alert color="red" variant="light" role="alert">
              {error}
            </Alert>
          )}
          <PasswordInput
            label="Key passphrase"
            placeholder="Different from your password"
            leftSection={<KeyIcon />}
            value={keyPassphrase}
            onChange={(e) => setKeyPassphrase(e.currentTarget.value)}
            autoComplete="new-password"
            required
          />
          <PasswordInput
            label="Confirm key passphrase"
            placeholder="Repeat the key passphrase"
            leftSection={<KeyIcon />}
            value={keyConfirm}
            onChange={(e) => setKeyConfirm(e.currentTarget.value)}
            autoComplete="new-password"
            required
          />
          <Group gap="sm" grow mt="var(--space-1)">
            <Button
              variant="default"
              onClick={() => {
                setError(null);
                setStep(1);
              }}
              disabled={busy}
            >
              Back
            </Button>
            <Button type="submit" loading={busy}>
              Create account
            </Button>
          </Group>
          <Text size="xs" c="dimmed" ta="center">
            Creating the account downloads your key file.
          </Text>
        </Stack>
      </form>
    </AuthFrame>
  );
}
