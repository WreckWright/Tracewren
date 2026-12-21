"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Alert,
  Anchor,
  Box,
  Button,
  Checkbox,
  Group,
  PasswordInput,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { CodeIcon, LockIcon, MailIcon } from "@/components/auth/AuthFieldIcons";
import { setCachedAuthUser } from "@/lib/auth-session-cache";
import { isMfaRequiredResponse } from "@/lib/auth-login";

export default function LoginPage() {
  const [accountType, setAccountType] = useState<"defender" | "hunter">("defender");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [showMfa, setShowMfa] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!email) {
      setErrorMessage("Please enter your work email.");
      return;
    }

    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    if (showMfa && totpCode.trim().length !== 6) {
      setErrorMessage("Please enter a valid 6-digit authenticator TOTP code.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email,
          password,
          totpCode: showMfa ? totpCode.trim() : undefined,
          accountType,
          rememberMe,
        }),
      });

      const loginData = await response.json().catch(() => null);
      if (isMfaRequiredResponse(loginData)) {
        setShowMfa(true);
        setErrorMessage(
          loginData.message || "Step-up TOTP MFA required for this account. Please enter your 6-digit code.",
        );
        return;
      }

      if (!response.ok) {
        throw new Error(loginData?.message || "Invalid email or password.");
      }
      if (!loginData?.success || !loginData.user) {
        throw new Error("Authentication response did not include a valid session.");
      }

      if (loginData?.user) {
        setCachedAuthUser(loginData.user);
      }

      const destination =
        Array.isArray(loginData.memberships) && loginData.memberships.length === 0 ? "/programs" : "/workspace";
      setSuccessMessage("Signed in. Redirecting...");
      setTimeout(() => {
        window.location.href = destination;
      }, 800);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Authentication service is currently unavailable.";
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFrame
      audience="team"
      title="Welcome back"
      subtitle="Sign in to access encrypted vulnerability reports, fixes, and verified retests."
      footer={
        <Stack gap="var(--space-1-5)" align="center">
          <span>
            New organization? <Link href="/workspace/new">Create workspace</Link>
          </span>
          <span>
            Reporting vulnerabilities? <Link href="/auth/register">Create a researcher account</Link>
          </span>
        </Stack>
      }
    >
      <form onSubmit={handleSubmit} noValidate>
        <Stack gap="md">
          <SegmentedControl
            value={accountType}
            onChange={(val) => setAccountType(val as "defender" | "hunter")}
            fullWidth
            size="sm"
            aria-label="Account type"
            data={[
              {
                label: (
                  <span>
                    <span className="auth-segmented-full">Defender / Owner</span>
                    <span className="auth-segmented-short">Defender</span>
                  </span>
                ),
                value: "defender",
              },
              {
                label: (
                  <span>
                    <span className="auth-segmented-full">Researcher</span>
                    <span className="auth-segmented-short">Researcher</span>
                  </span>
                ),
                value: "hunter",
              },
            ]}
          />

          {errorMessage && (
            <Alert color="red" variant="light" title="Authentication Notice" role="alert">
              {errorMessage}
            </Alert>
          )}

          {successMessage && (
            <Alert color="teal" variant="light" title="Clearance Granted" role="status">
              {successMessage}
            </Alert>
          )}

          <TextInput
            label="Work email"
            type="email"
            required
            placeholder={accountType === "defender" ? "sarah@startup.io" : "alex@analytical.org"}
            leftSection={<MailIcon />}
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
            disabled={loading}
            autoComplete="email"
          />

          <Box>
            <Group justify="space-between" align="center" mb="var(--space-1)">
              <Text component="label" htmlFor="login-password" size="xs" fw={600}>
                Password
              </Text>
              <Anchor component={Link} href="/auth/reset-password" size="xs" fw={600}>
                Forgot password?
              </Anchor>
            </Group>
            <PasswordInput
              id="login-password"
              required
              placeholder="Your password"
              leftSection={<LockIcon />}
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              disabled={loading}
              autoComplete="current-password"
            />
          </Box>

          {showMfa ? (
            <TextInput
              required
              label="6-Digit Authenticator TOTP Code"
              description="Required for Workspace Administrator and privileged roles."
              placeholder="123456"
              inputMode="numeric"
              maxLength={6}
              leftSection={<CodeIcon />}
              value={totpCode}
              onChange={(e) => setTotpCode(e.currentTarget.value.replace(/\D/g, ""))}
              disabled={loading}
              autoComplete="one-time-code"
              autoFocus
            />
          ) : (
            <Group justify="space-between" align="center" wrap="wrap" gap="xs">
              <Checkbox
                label="Remember for 30 days"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.currentTarget.checked)}
                disabled={loading}
                size="xs"
              />
              <Anchor
                component="button"
                type="button"
                size="xs"
                fw={600}
                onClick={() => setShowMfa(true)}
              >
                Use 6-digit TOTP code
              </Anchor>
            </Group>
          )}

          {showMfa && (
            <Checkbox
              label="Remember this session for 30 days"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.currentTarget.checked)}
              disabled={loading}
              size="xs"
            />
          )}

          <Button type="submit" fullWidth loading={loading} mt="var(--space-1)">
            {loading ? "Authenticating..." : "Sign in"}
          </Button>

          <Button component={Link} href="/programs" variant="default" fullWidth>
            Report without an account
          </Button>
        </Stack>
      </form>
    </AuthFrame>
  );
}
