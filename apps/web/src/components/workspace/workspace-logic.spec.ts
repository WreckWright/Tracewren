import { describe, it, expect, vi, afterEach } from 'vitest';
import { formatRole } from './types';
import { INITIAL_PROGRAMS, INITIAL_REPORTS, INITIAL_TRIAGE_MEMBERS, INITIAL_DISCUSSIONS } from './mock-data';
import {
  getTenantStorageKey,
  loadSavedPrograms,
  savePrograms,
  loadSavedReports,
  saveReports,
  loadSavedMembers,
  saveMembers,
  loadSavedDiscussions,
  saveDiscussions,
  loadGithubConnection,
  saveGithubConnection,
  fetchServerPrograms,
  fetchServerDefenders,
  fetchServerReports,
  createReportOnServer,
  syncServerTenantState,
  fetchServerDiscussions,
  postServerDiscussion,
  fetchServerRemediation,
  postServerRemediation,
  offboardServerDefender,
  patchServerCvss,
  fetchServerGithubConfig,
  saveServerGithubConfig,
} from './storage';
import {
  createWorkspaceApi,
  createProgramApi,
  sendMemberInviteApi,
  verifyGitHubCommitApi,
  executeGitHubCommitVerification,
  assignReportDefenderApi,
} from './workspace-actions';

describe('Workspace storage, actions, types & mock-data complete line coverage', () => {
  const originalWindow = (globalThis as any).window;
  const originalLocalStorage = (globalThis as any).localStorage;

  afterEach(() => {
    if (originalWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = originalWindow;

    if (originalLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = originalLocalStorage;

    vi.restoreAllMocks();
  });

  function installMockStorage() {
    const map = new Map<string, string>();
    const ls = {
      getItem: vi.fn((k: string) => map.get(k) ?? null),
      setItem: vi.fn((k: string, v: string) => {
        map.set(k, v);
      }),
      removeItem: vi.fn((k: string) => {
        map.delete(k);
      }),
    };
    (globalThis as any).window = { localStorage: ls };
    (globalThis as any).localStorage = ls;
    return { map, ls };
  }

  it('covers formatRole for all defined roles, undefined, and custom fallback', () => {
    expect(formatRole(undefined)).toBe('Member');
    expect(formatRole('ORG_OWNER')).toBe('Organization Owner');
    expect(formatRole('ORG_ADMIN')).toBe('Organization Admin');
    expect(formatRole('ORG_DEFENDER')).toBe('Program Defender');
    expect(formatRole('ORG_READONLY')).toBe('Security Auditor');
    expect(formatRole('LEAD_TRIAGER')).toBe('Lead Triager');
    expect(formatRole('TRIAGER')).toBe('Program Triager');
    expect(formatRole('REVIEWER')).toBe('Code Reviewer');
    expect(formatRole('REMEDIATOR')).toBe('Remediation Engineer');
    expect(formatRole('custom_analyst')).toBe('Custom Analyst');
  });

  it('covers storage.ts SSR and browser localStorage load/save/dedup/error paths', () => {
    expect(getTenantStorageKey('bbt_test', 'org/1 2!')).toBe('bbt_test_org_1_2_');
    expect(getTenantStorageKey('bbt_test', null)).toBe('bbt_test_org-acme-cyber');

    // SSR paths (never return mock demo data)
    delete (globalThis as any).window;
    expect(loadSavedPrograms()).toEqual([]);
    expect(loadSavedPrograms('org-custom')).toEqual([]);
    expect(loadSavedReports()).toEqual([]);
    expect(loadSavedReports('org-custom')).toEqual([]);
    expect(loadSavedMembers()).toEqual([]);
    expect(loadSavedMembers('org-custom')).toEqual([]);
    expect(loadSavedDiscussions()).toEqual([]);
    expect(loadSavedDiscussions('org-custom')).toEqual([]);
    expect(loadGithubConnection('org-custom')).toBeNull();
    savePrograms([], 'org-1');
    saveReports([], 'org-1');
    saveMembers([], 'org-1');
    saveDiscussions([], 'org-1');
    saveGithubConnection(null, 'org-1');

    // Browser paths
    const { map, ls } = installMockStorage();
    map.set('bbt_programs_list', 'legacy');
    expect(loadSavedPrograms('org-1')).toEqual([]);
    expect(ls.removeItem).toHaveBeenCalledWith('bbt_programs_list');

    savePrograms(INITIAL_PROGRAMS, 'org-1');
    expect(loadSavedPrograms('org-1')).toHaveLength(INITIAL_PROGRAMS.length);
    saveReports(INITIAL_REPORTS, 'org-1');
    expect(loadSavedReports('org-1')).toHaveLength(INITIAL_REPORTS.length);
    saveMembers(INITIAL_TRIAGE_MEMBERS, 'org-1');
    expect(loadSavedMembers('org-1')).toHaveLength(INITIAL_TRIAGE_MEMBERS.length);

    // Deduplication in discussions
    const dup = [...INITIAL_DISCUSSIONS, INITIAL_DISCUSSIONS[0]];
    saveDiscussions(dup, 'org-1');
    expect(loadSavedDiscussions('org-1')).toHaveLength(INITIAL_DISCUSSIONS.length);
    map.set('bbt_discussions_org-2', JSON.stringify(dup));
    expect(loadSavedDiscussions('org-2')).toHaveLength(INITIAL_DISCUSSIONS.length);

    // GitHub connection save / load / remove
    saveGithubConnection({ connected: true, selectedRepo: 'a/b' } as any, 'org-1');
    expect(loadGithubConnection('org-1')?.selectedRepo).toBe('a/b');
    saveGithubConnection(null, 'org-1');
    expect(loadGithubConnection('org-1')).toBeNull();

    // Malformed JSON catches
    map.set('bbt_programs_org-bad', '{bad');
    map.set('bbt_reports_org-bad', '{bad');
    map.set('bbt_triage_members_org-bad', '{bad');
    map.set('bbt_discussions_org-bad', '{bad');
    map.set('bbt_github_connection_org-bad', '{bad');
    expect(loadSavedPrograms('org-bad')).toEqual([]);
    expect(loadSavedReports('org-bad')).toEqual([]);
    expect(loadSavedMembers('org-bad')).toEqual([]);
    expect(loadSavedDiscussions('org-bad')).toEqual([]);
    expect(loadGithubConnection('org-bad')).toBeNull();

    // No mock-data fallback on browser (even for legacy demo orgId)
    expect(loadSavedPrograms('org-acme-cyber')).toEqual([]);
    expect(loadSavedReports('org-acme-cyber')).toEqual([]);
    expect(loadSavedMembers('org-acme-cyber')).toEqual([]);
    expect(loadSavedDiscussions('org-acme-cyber')).toEqual([]);

    // Quota throws on save
    ls.setItem.mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => savePrograms([], 'org-1')).not.toThrow();
    expect(() => saveReports([], 'org-1')).not.toThrow();
    expect(() => saveMembers([], 'org-1')).not.toThrow();
    expect(() => saveDiscussions([], 'org-1')).not.toThrow();
    expect(() => saveGithubConnection({ connected: true } as any, 'org-1')).not.toThrow();
  });

  it('covers storage.ts async fetch/sync API helpers (ok, empty, !ok, and network throws)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    // fetchServerPrograms
    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            id: 'p1',
            name: 'Core',
            slug: 'core',
            visibility: 'INVITE_ONLY',
            inScope: ['a.com'],
            policyMarkdown: 'P',
            activeReportsCount: 2,
            defendersCount: 3,
            createdAt: '2026-12-01T00:00:00Z',
          },
          { slug: 'minimal', visibility: 'PUBLIC' },
        ]),
        { status: 200 },
      ),
    );
    const progs = (await fetchServerPrograms('org-1', 'acme'))!;
    expect(progs).toHaveLength(2);
    expect(progs[0].inScope).toEqual(['a.com']);
    // FR-2.4: scope comes from the server only; nothing is invented for a program without scope.
    expect(progs[1].inScope).toEqual([]);
    expect(progs[1].outOfScope).toEqual([]);
    expect(progs[1].createdAt).toBe('');

    // Failure (null) is distinct from an empty server list ([]), which is authoritative.
    fetchSpy.mockRejectedValueOnce(new Error('offline'));
    expect(await fetchServerPrograms(null, null)).toBeNull();
    fetchSpy.mockResolvedValueOnce(new Response('[]', { status: 200 }));
    expect(await fetchServerPrograms('org-1')).toEqual([]);
    fetchSpy.mockResolvedValueOnce(new Response('{}', { status: 403 }));
    expect(await fetchServerPrograms('org-1')).toBeNull();

    // fetchServerDefenders & fetchServerReports
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'd1' }]), { status: 200 }));
    expect(await fetchServerDefenders('org-1', 'acme')).toHaveLength(1);
    fetchSpy.mockRejectedValueOnce(new Error('offline'));
    expect(await fetchServerDefenders()).toBeNull();

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'r1' }]), { status: 200 }));
    expect(await fetchServerReports('org-1', 'acme')).toHaveLength(1);
    fetchSpy.mockRejectedValueOnce(new Error('offline'));
    expect(await fetchServerReports()).toBeNull();

    // createReportOnServer
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, report: { id: 'r-new' } }), { status: 201 }));
    expect((await createReportOnServer({ organizationId: 'org-1', title: 'T', summary: 'S', severity: 'High', cvss: 7.5 }))?.id).toBe('r-new');
    fetchSpy.mockRejectedValueOnce(new Error('offline'));
    expect(await createReportOnServer({ title: 'T', summary: 'S', severity: 'Low', cvss: 2 })).toBeNull();

    // Discussions, remediation, retest, revoke, patchCvss, githubConfig
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'm1' }]), { status: 200 }));
    expect(await fetchServerDiscussions('REP-1')).toHaveLength(1);
    fetchSpy.mockRejectedValueOnce(new Error('err'));
    expect(await fetchServerDiscussions('REP-1')).toEqual([]);

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ success: true, message: { id: 'm2' } }), { status: 200 }));
    expect((await postServerDiscussion('REP-1', { content: 'hi' }))?.id).toBe('m2');
    fetchSpy.mockRejectedValueOnce(new Error('err'));
    await expect(postServerDiscussion('REP-1', { content: 'hi' })).rejects.toThrow('err');

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ status: 'DEPLOYED' }), { status: 200 }));
    expect((await fetchServerRemediation('REP-1')).status).toBe('DEPLOYED');
    fetchSpy.mockRejectedValueOnce(new Error('err'));
    expect(await fetchServerRemediation('REP-1')).toBeNull();

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ remediation: { id: 'rem-1' } }), { status: 200 }));
    expect((await postServerRemediation('REP-1', {})).id).toBe('rem-1');
    fetchSpy.mockRejectedValueOnce(new Error('err'));
    await expect(postServerRemediation('REP-1', {})).rejects.toThrow('err');
    // The server's FR-6.1 reason reaches the user instead of a generic failure.
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Propose the fix first.' }), { status: 409 }));
    await expect(postServerRemediation('REP-1', { status: 'DEPLOYED' })).rejects.toThrow('Propose the fix first.');
    fetchSpy.mockResolvedValueOnce(new Response('not json', { status: 500 }));
    await expect(postServerRemediation('REP-1', {})).rejects.toThrow('HTTP 500');

    // FR-3.8a offboarding: step-up first, then the audited key-lifecycle route in the org scope.
    await expect(offboardServerDefender({ orgId: 'org-1', programId: 'p1', defenderId: 'd1', totpCode: '12' })).rejects.toThrow('6-digit');
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ verified: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, rewrapRequired: true, affectedReportIds: ['r1'] }), { status: 200 }));
    expect((await offboardServerDefender({ orgId: 'org-1', programId: 'p1', defenderId: 'd1', totpCode: '123456' })).rewrapRequired).toBe(true);
    expect(String(fetchSpy.mock.calls.at(-1)?.[0])).toBe('/api/v1/programs/p1/defenders/d1/offboard');
    expect((fetchSpy.mock.calls.at(-1)?.[1]?.headers as Record<string, string>)['x-organization-id']).toBe('org-1');
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Invalid code' }), { status: 401 }));
    await expect(offboardServerDefender({ orgId: 'org-1', programId: 'p1', defenderId: 'd1', totpCode: '000000' })).rejects.toThrow('Invalid code');

    fetchSpy.mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await patchServerCvss('REP-1', 8.0, 'CVSS:3.1/...')).toBe(true);
    fetchSpy.mockRejectedValueOnce(new Error('err'));
    expect(await patchServerCvss('REP-1', 8.0, 'CVSS:3.1/...')).toBe(false);

    expect(await fetchServerGithubConfig(null)).toBeNull();
    expect(await fetchServerGithubConfig('org-acme-cyber')).toBeNull();
    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ connected: true }), { status: 200 }));
    expect((await fetchServerGithubConfig('org-1'))?.connected).toBe(true);
    fetchSpy.mockRejectedValueOnce(new Error('err'));
    expect(await fetchServerGithubConfig('org-1')).toBeNull();

    // FR-6.4: saving the PAT needs step-up; a server refusal reaches the caller.
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ verified: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 201 }));
    await expect(saveServerGithubConfig('org-1', { connected: true } as any, '123456')).resolves.toBeUndefined();
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ verified: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Active organization membership with the required role is required.' }), { status: 403 }));
    await expect(saveServerGithubConfig('org-1', null, '123456')).rejects.toThrow('required role');

    // syncServerTenantState invokes all 4 callbacks
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify([{ slug: 'p1' }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'd1' }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: 'r1' }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ connected: true }), { status: 200 }));
    const onPrograms = vi.fn();
    const onDefenders = vi.fn();
    const onReports = vi.fn();
    const onGithubConfig = vi.fn();
    syncServerTenantState('org-1', 'acme', { onPrograms, onDefenders, onReports, onGithubConfig });
    await new Promise((r) => setTimeout(r, 20));
    expect(onPrograms).toHaveBeenCalledOnce();
    expect(onDefenders).toHaveBeenCalledOnce();
    expect(onReports).toHaveBeenCalledOnce();
    expect(onGithubConfig).toHaveBeenCalledOnce();
  });

  it('covers workspace-actions.ts all 9 exported functions and error/edge branches', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 201 }));
    expect(await createWorkspaceApi({ orgName: 'Acme', slug: 'acme' })).toEqual({ success: true });

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ message: ['Err 1', 'Err 2'] }), { status: 400 }));
    await expect(createWorkspaceApi({ orgName: 'A', slug: 'a' })).rejects.toThrow('Err 1. Err 2');

    fetchSpy.mockResolvedValueOnce(new Response('not-json', { status: 500 }));
    await expect(createWorkspaceApi({ orgName: 'A', slug: 'a' })).rejects.toThrow('Failed to provision workspace');

    const progParams = {
      name: 'Core', slug: 'core', visibility: 'PUBLIC' as const, inScope: ['api.acme.com'], outOfScope: ['Third-party'],
      safeHarborPolicy: 'Policy', organizationId: 'org-1', totpCode: '123456',
    };
    // The UI shows the program the server stored, never a locally invented one.
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ verified: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, program: { id: 'p-db', slug: 'core', name: 'Core', inScope: ['api.acme.com'] } }), { status: 201 }));
    const prog = await createProgramApi(progParams);
    expect(prog).toMatchObject({ id: 'p-db', slug: 'core', inScope: ['api.acme.com'] });
    const sentBody = JSON.parse(String(fetchSpy.mock.calls.at(-1)?.[1]?.body));
    expect(sentBody).not.toHaveProperty('totpCode');
    expect(sentBody.outOfScope).toEqual(['Third-party']);
    // A failure is reported, not hidden.
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ verified: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 'MFA_STEP_UP_REQUIRED', message: 'Recent TOTP step-up verification (within 10 minutes) is required' }), { status: 403 }));
    await expect(createProgramApi(progParams)).rejects.toThrow('step-up');
    fetchSpy.mockRejectedValueOnce(new Error('offline'));
    await expect(createProgramApi(progParams)).rejects.toThrow('offline');

    const inviteParams = { email: 'jane@acme.com', role: 'REVIEWER', programName: 'Core', programSlug: 'core', organizationId: 'org-1', totpCode: '123456' };
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ verified: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ success: true, directAccepted: true }), { status: 200 }));
    expect((await sendMemberInviteApi(inviteParams)).directAccepted).toBe(true);
    fetchSpy
      .mockResolvedValueOnce(new Response(JSON.stringify({ verified: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Program is outside the active organization or does not exist.' }), { status: 403 }));
    await expect(sendMemberInviteApi(inviteParams)).rejects.toThrow('does not exist');
    fetchSpy.mockRejectedValueOnce(new Error('offline'));
    await expect(sendMemberInviteApi(inviteParams)).rejects.toThrow('offline');

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ verified: true, data: { shortSha: 'abc1234', authorName: 'Alice', targetBranch: 'main', comparisonStatus: 'ahead' } }), { status: 200 }));
    const v1 = await executeGitHubCommitVerification({ repoName: 'a/b', commitSha: 'abc1234', targetBranch: 'main' });
    expect(v1.verified).toBe(true);

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ verified: false }), { status: 404 }));
    const v2 = await executeGitHubCommitVerification({ repoName: 'a/b', commitSha: 'abc1234', targetBranch: 'main' });
    expect(v2.verified).toBe(false);

    fetchSpy.mockRejectedValueOnce(new Error('net err'));
    const v3 = await executeGitHubCommitVerification({ repoName: 'a/b', commitSha: 'abc1234', targetBranch: 'main' });
    expect(v3.error).toBe('net err');

    fetchSpy.mockRejectedValueOnce('plain err');
    const v4 = await executeGitHubCommitVerification({ repoName: 'a/b', commitSha: 'abc1234', targetBranch: 'main' });
    expect(v4.error).toContain('Network error');

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ verified: true }), { status: 200 }));
    expect(await verifyGitHubCommitApi({ repoName: 'a/b', commitSha: 'abcdef1', targetBranch: 'main' })).toEqual({ verified: true });

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ success: true }), { status: 200 }));
    expect(await assignReportDefenderApi('REP-1', { defenderId: 'u1' })).toEqual({ success: true });


  });
});
