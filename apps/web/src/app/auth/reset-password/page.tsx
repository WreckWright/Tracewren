"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Alert, Button, PasswordInput, Stack, Text, TextInput } from "@mantine/core";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { LockIcon, MailIcon } from "@/components/auth/AuthFieldIcons";
import { confirmPasswordReset, requestPasswordReset } from "@/lib/account-api";

function RequestForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter the email address you sign in with.");
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The reset request could not be sent.");
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Alert color="teal" variant="light" role="status">
        If an account uses {email.trim()}, a reset link is on its way. It works once and expires in 30 minutes.
      </Alert>
    );
  }
  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="md">
        {error && <Alert color="red" variant="light" role="alert">{error}</Alert>}
        <TextInput
          label="Email"
          type="email"
          placeholder="you@example.com"
          leftSection={<MailIcon />}
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.currentTarget.value)}
          required
        />
        <Button type="submit" loading={busy} fullWidth>
          Send reset link
        </Button>
      </Stack>
    </form>
  );
}

function ConfirmForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 12) return setError("Use at least 12 characters.");
    if (password !== confirm) return setError("The two passwords do not match.");
    setBusy(true);
    setError(null);
    try {
      await confirmPasswordReset(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The password could not be reset.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Stack gap="md">
        <Alert color="teal" variant="light" role="status">
          Password changed. Every device that was signed in has been signed out.
        </Alert>
        <Button component={Link} href="/auth/login" fullWidth>
          Sign in
        </Button>
      </Stack>
    );
  }
  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="md">
        {error && <Alert color="red" variant="light" role="alert">{error}</Alert>}
        <PasswordInput
          label="New password"
          description="At least 12 characters."
          placeholder="Your new password"
          leftSection={<LockIcon />}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.currentTarget.value)}
          required
        />
        <PasswordInput
          label="Confirm new password"
          placeholder="Repeat your new password"
          leftSection={<LockIcon />}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.currentTarget.value)}
          required
        />
        <Text size="xs" c="dimmed">
          Your encryption keys and their passphrases do not change.
        </Text>
        <Button type="submit" loading={busy} fullWidth>
          Set new password
        </Button>
      </Stack>
    </form>
  );
}

function ResetPasswordContent() {
  const token = useSearchParams().get("token");
  const validToken = token && /^[0-9a-f]{64}$/.test(token) ? token : null;
  return (
    <AuthFrame
      title={validToken ? ["Choose a", "new password"] : ["Reset your", "password"]}
      subtitle={
        validToken
          ? "Setting a new password signs out every device."
          : "We will email you a link to choose a new password."
      }
      footer={<Link href="/auth/login">Back to sign in</Link>}
    >
      <Stack gap="md">
        {token && !validToken && (
          <Alert color="red" variant="light" role="alert">
            This reset link is not valid. Ask for a new one below.
          </Alert>
        )}
        {validToken ? <ConfirmForm token={validToken} /> : <RequestForm />}
      </Stack>
    </AuthFrame>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordContent />
    </Suspense>
  );
}
