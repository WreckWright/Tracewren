import { describe, it, expect, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy, config } from './proxy';
import { GET as getSecurityTxt } from './app/.well-known/security.txt/route';

describe('Next.js proxy.ts & .well-known/security.txt route coverage (P0 hardened)', () => {
  const validHexSession = 'a'.repeat(64);
  const originalContact = process.env.SECURITY_CONTACT_EMAIL;

  afterEach(() => {
    process.env.SECURITY_CONTACT_EMAIL = originalContact;
  });

  it('covers proxy.ts public registration bypass, forged cookie rejection, query preservation, /api/github 401, and valid 64-hex passthrough', () => {
    expect(config.matcher).toContain('/workspace');
    expect(config.matcher).toContain('/api/github/:path*');

    const regReq = new NextRequest('http://localhost:3000/workspace/new');
    expect(proxy(regReq).status).toBe(200);

    const regSubReq = new NextRequest('http://localhost:3000/workspace/new/step2');
    expect(proxy(regSubReq).status).toBe(200);

    const unauthReq = new NextRequest('http://localhost:3000/workspace?view=reports');
    const unauthRes = proxy(unauthReq);
    expect(unauthRes.status).toBe(307);
    expect(unauthRes.headers.get('location')).toBe(
      'http://localhost:3000/auth/login?next=%2Fworkspace%3Fview%3Dreports',
    );

    // Trivially forged non-64-hex cookie must be rejected
    const forgedCookieReq = new NextRequest('http://localhost:3000/onboarding', {
      headers: { cookie: 'caulvyn_session=forged-token' },
    });
    expect(proxy(forgedCookieReq).status).toBe(307);

    // Unauthenticated /api/github/* returns 401 JSON (not 307)
    const apiReq = new NextRequest('http://localhost:3000/api/github/repos');
    expect(proxy(apiReq).status).toBe(401);

    // Valid 64-hex CSPRNG session token passes through
    const authReq = new NextRequest('http://localhost:3000/workspace', {
      headers: { cookie: `caulvyn_session=${validHexSession}` },
    });
    expect(proxy(authReq).status).toBe(200);
  });

  it('covers .well-known/security.txt GET handler (default & configured email, never trusts query param)', async () => {
    delete process.env.SECURITY_CONTACT_EMAIL;
    const defaultRes = await getSecurityTxt();
    expect(defaultRes.status).toBe(200);
    expect(defaultRes.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(await defaultRes.text()).toContain('Contact: mailto:security@caulvyn.com');

    process.env.SECURITY_CONTACT_EMAIL = 'sec@acme.example';
    const configuredRes = await getSecurityTxt();
    expect(await configuredRes.text()).toContain('Contact: mailto:sec@acme.example');

    process.env.SECURITY_CONTACT_EMAIL = 'bad\nPolicy: https://evil.example';
    const sanitizedRes = await getSecurityTxt();
    const txt = await sanitizedRes.text();
    expect(txt).toContain('Contact: mailto:security@caulvyn.com');
    expect(txt).not.toContain('evil.example');
  });
});
