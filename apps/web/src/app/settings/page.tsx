"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Alert, Anchor, Box, Button, Container, Group, Select, Stack, Text, Title } from "@mantine/core";
import type { Membership } from "@/components/workspace/types";
import { resolveInitialOrgId } from "@/app/workspace/workspace-helpers";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { MembersSettings } from "@/components/settings/MembersSettings";
import { KeysSettings } from "@/components/settings/KeysSettings";
import { GithubSettings } from "@/components/settings/GithubSettings";
import { SlackSettings } from "@/components/settings/SlackSettings";
import { RecoveryKeySettings } from "@/components/settings/RecoveryKeySettings";
import { RewrapSettings } from "@/components/settings/RewrapSettings";

interface SessionUser {
  id: string;
  email: string;
  fullName?: string | null;
}

const SECTIONS = [
  { id: "members", label: "Members" },
  { id: "keys", label: "My keys" },
  { id: "reencrypt", label: "Re-encryption" },
  { id: "recovery", label: "Recovery key" },
  { id: "github", label: "GitHub" },
  { id: "notifications", label: "Notifications" },
];

/** SCR-10 / SCR-11: organization and personal security settings. */
export default function SettingsPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rewrapQueue, setRewrapQueue] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "include" })
      .then(async (res) => {
        if (res.status === 401) {
          window.location.replace("/auth/login");
          return;
        }
        if (!res.ok) throw new Error(`Your session could not be loaded (HTTP ${res.status}).`);
        const data = (await res.json()) as { user: SessionUser; memberships?: Membership[] };
        if (cancelled) return;
        const list = Array.isArray(data.memberships) ? data.memberships : [];
        setUser(data.user);
        setMemberships(list);
        setOrgId(resolveInitialOrgId(list, data.user?.id, window.location.search));
      })
      .catch((err) => !cancelled && setLoadError(err instanceof Error ? err.message : "Your session could not be loaded."));
    return () => {
      cancelled = true;
    };
  }, []);

  const org = memberships.find((m) => m.organizationId === orgId);
  const isOwner = org?.role === "ORG_OWNER";
  const canManage = isOwner || org?.role === "ORG_ADMIN";
  const queueRewrap = (ids: string[]) => setRewrapQueue((prev) => [...new Set([...prev, ...ids])]);

  const switchOrg = (id: string | null) => {
    if (!id) return;
    setOrgId(id);
    setRewrapQueue([]);
    if (user?.id) localStorage.setItem(`bbt_active_org_${user.id}`, id);
  };

  return (
    <Box component="main" style={{ minHeight: "100vh", backgroundColor: "var(--canvas-bg)" }} py={{ base: "md", sm: "xl" }}>
      <Container size={880} px={{ base: "sm", sm: "md" }}>
        <Stack gap="lg">
          <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
            <Box>
              <Anchor component={Link} href="/workspace" size="sm" c="dimmed">
                Back to workspace
              </Anchor>
              <Title order={1} mt="var(--space-1)" style={{ fontSize: "var(--type-h2)", color: "var(--text-primary)" }}>
                Settings
              </Title>
            </Box>
            {memberships.length > 1 && (
              <Select
                aria-label="Organization"
                data={memberships.map((m) => ({ value: m.organizationId, label: m.organizationName }))}
                value={orgId}
                onChange={switchOrg}
                allowDeselect={false}
                w={{ base: "100%", sm: 260 }}
              />
            )}
          </Group>

          {loadError && <Alert color="red" variant="light">{loadError}</Alert>}
          {!loadError && !user && <Text size="sm" c="dimmed">Loading your settings.</Text>}
          {user && !org && <Alert color="gray" variant="light">You are not a member of an organization yet.</Alert>}

          {user && org && (
            <>
              <Group component="nav" aria-label="Settings sections" gap="xs" wrap="wrap">
                {SECTIONS.map((s) => (
                  <Button key={s.id} component="a" href={`#${s.id}`} size="xs" variant="default" styles={{ root: { minHeight: "var(--target-min-height)" } }}>
                    {s.label}
                  </Button>
                ))}
              </Group>
              <SettingsSection id="members" title="Members" description={`People who can read ${org.organizationName}'s reports, by program.`}>
                <MembersSettings key={org.organizationId} organizationId={org.organizationId} canManage={canManage} onRewrapNeeded={queueRewrap} />
              </SettingsSection>
              <SettingsSection id="keys" title="My keys" description="Your personal encryption keys. They work in every organization you belong to.">
                <KeysSettings userName={user.fullName || user.email} userEmail={user.email} onRewrapNeeded={queueRewrap} />
              </SettingsSection>
              <SettingsSection id="reencrypt" title="Re-encryption" description="After someone is removed, a key is revoked or the recovery key changes, existing reports are re-encrypted for the people who should still read them.">
                <RewrapSettings key={org.organizationId} organizationId={org.organizationId} queuedReportIds={rewrapQueue} canManage={canManage} />
              </SettingsSection>
              <SettingsSection id="recovery" title="Recovery key" description="The offline key that can open every report if all defenders lose access.">
                <RecoveryKeySettings key={org.organizationId} organizationId={org.organizationId} organizationName={org.organizationName} isOwner={isOwner} />
              </SettingsSection>
              <SettingsSection id="github" title="GitHub" description="Lets defenders check that a fix commit really exists before asking for a retest.">
                <GithubSettings key={org.organizationId} organizationId={org.organizationId} isOwner={isOwner} />
              </SettingsSection>
              <SettingsSection id="notifications" title="Notifications" description="Tell your team's chat channel when reports arrive, change status or miss a deadline.">
                <SlackSettings key={org.organizationId} organizationId={org.organizationId} isOwner={isOwner} canView={canManage} />
              </SettingsSection>
            </>
          )}
        </Stack>
      </Container>
    </Box>
  );
}
