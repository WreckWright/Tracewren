"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Group, PasswordInput, Stack, Text } from "@mantine/core";
import { StepUpCodeInput } from "@/components/workspace/StepUpCodeInput";
import { TOTP_CODE_RE, orgRequest, verifyStepUp } from "@/lib/api-client";

const SLACK_RE = /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9]{6,32}\/[A-Za-z0-9]{6,32}\/[A-Za-z0-9]{16,64}$/;
const TOUCH = { root: { minHeight: "var(--target-min-height)" } };

/**
 * BR-5.3: team notifications to a Slack incoming webhook. Messages carry only the report number, category and
 * status. The URL is a secret: the server stores it encrypted and never sends it back.
 */
export function SlackSettings({ organizationId, isOwner, canView }: { organizationId: string; isOwner: boolean; canView: boolean }) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [url, setUrl] = useState("");
  const [totp, setTotp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    () => orgRequest<{ configured: boolean }>(organizationId, "/api/v1/notifications/slack", { method: "GET" }, "Notification settings could not be loaded"),
    [organizationId],
  );
  useEffect(() => {
    if (!canView) return;
    let live = true;
    void load()
      .then((r) => live && setConfigured(r.configured))
      .catch((err: unknown) => live && setError(err instanceof Error ? err.message : "Notification settings could not be loaded."));
    return () => {
      live = false;
    };
  }, [load, canView]);

  const save = async (remove: boolean) => {
    if (busy) return;
    if (!remove && !SLACK_RE.test(url.trim())) return setError("Paste a Slack incoming webhook URL (it starts with https://hooks.slack.com/services/).");
    if (!TOTP_CODE_RE.test(totp)) return setError("Enter the 6-digit code from your authenticator app.");
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await verifyStepUp(totp);
      const out = await orgRequest<{ configured: boolean }>(
        organizationId,
        "/api/v1/notifications/slack",
        { method: "PUT", body: { webhookUrl: remove ? null : url.trim() } },
        "The webhook could not be saved",
      );
      setConfigured(out.configured);
      setUrl("");
      setTotp("");
      setNotice(out.configured ? "Saved. New reports, status changes and missed deadlines will be posted to the channel." : "Removed. Nothing more will be posted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The webhook could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  if (!canView) return <Text size="sm" c="dimmed">Only organization owners and admins can see notification settings.</Text>;
  return (
    <Stack gap="sm">
      {error && <Alert color="red" variant="light" role="alert">{error}</Alert>}
      {notice && <Alert color="teal" variant="light" role="status">{notice}</Alert>}
      <Group gap="xs">
        <Text size="sm">Slack channel</Text>
        {configured === null ? null : (
          <Badge variant="light" radius="sm" color={configured ? "teal" : "gray"}>{configured ? "Connected" : "Not connected"}</Badge>
        )}
      </Group>
      <Text size="xs" c="dimmed">
        Posts show only the report number, its category and its status, with a link back here. Report contents never leave the encrypted workspace.
      </Text>
      {isOwner ? (
        <>
          <PasswordInput
            label={configured ? "Replace webhook URL" : "Webhook URL"}
            description="From Slack: Apps, Incoming Webhooks, Add to channel."
            value={url}
            onChange={(e) => setUrl(e.currentTarget.value)}
            autoComplete="off"
          />
          <StepUpCodeInput value={totp} onChange={setTotp} />
          <Group gap="xs">
            <Button size="sm" styles={TOUCH} loading={busy} onClick={() => void save(false)}>
              {configured ? "Replace webhook" : "Connect Slack"}
            </Button>
            {configured && (
              <Button size="sm" variant="subtle" color="red" styles={TOUCH} disabled={busy} onClick={() => void save(true)}>
                Disconnect
              </Button>
            )}
          </Group>
        </>
      ) : (
        <Text size="sm" c="dimmed">Only the organization owner can change the Slack connection.</Text>
      )}
    </Stack>
  );
}
