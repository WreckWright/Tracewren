"use client";

import { useState } from "react";
import Link from "next/link";
import { Alert, Button, PasswordInput, Stack, Text, TextInput } from "@mantine/core";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { KeyIcon, LockIcon, MailIcon, UserIcon } from "@/components/auth/AuthFieldIcons";
import { registerResearcher } from "@/lib/account-api";
import { downloadTextFile } from "@/lib/settings-api";
import { setCachedAuthUser } from "@/lib/auth-session-cache";

/** SCR-09 /auth/register: researcher accounts. Organizations are created at /workspace/new. */
export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [keyPassphrase, setKeyPassphrase] = useState("");
  const [keyConfirm, setKeyConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ fingerprint: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (password.length < 12) return setError("Use at least 12 characters for the password.");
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
        <Stack gap="md">
          <Alert color="teal" variant="light" role="status">
            Keep the downloaded key file and its passphrase together somewhere safe. Replies to your reports are encrypted to it,
            and the server cannot recover it for you.
          </Alert>
          <Text size="xs" c="dimmed" ff="monospace" style={{ wordBreak: "break-all" }}>Key fingerprint {created.fingerprint}</Text>
          <Button component={Link} href="/programs" fullWidth>Browse programs</Button>
        </Stack>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title={["Report under", "your own name"]}
      subtitle="Create a researcher account to follow every report you send through to a verified fix."
      footer={
        <Stack gap={6} align="center">
          <span>
            Already have an account? <Link href="/auth/login">Log in</Link>
          </span>
          <span>
            Setting up a team? <Link href="/workspace/new">Create an organization</Link>
          </span>
        </Stack>
      }
    >
      <form onSubmit={submit} noValidate>
        <Stack gap="md">
          {error && <Alert color="red" variant="light" role="alert">{error}</Alert>}
          <TextInput
            label="Name or handle"
            description="Optional. Shown to programs you report to."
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
            description="At least 12 characters."
            placeholder="Your password"
            leftSection={<LockIcon />}
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            autoComplete="new-password"
            required
          />
          <Stack gap={4} mt={6}>
            <Text size="sm" fw={600}>Encryption key</Text>
            <Text size="xs" c="dimmed">
              Your browser makes a key that only you hold. Its passphrase protects the key file you will download; a password reset does not change it.
            </Text>
          </Stack>
          <PasswordInput
            label="Key passphrase"
            description="At least 12 characters, different from your password."
            placeholder="Key passphrase"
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
          <Button type="submit" loading={busy} fullWidth mt={4}>Create account and download key</Button>
          <Button component={Link} href="/programs" variant="default" fullWidth>
            Report without an account
          </Button>
        </Stack>
      </form>
    </AuthFrame>
  );
}
