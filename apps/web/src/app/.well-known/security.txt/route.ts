import { NextResponse } from "next/server";

const SAFE_EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export async function GET() {
  const configured = process.env.SECURITY_CONTACT_EMAIL?.trim() || "";
  const contact = SAFE_EMAIL_REGEX.test(configured) ? configured : "security@caulvyn.com";
  const securityTxt = `# RFC 9116 Security Policy for Caulvyn
Contact: mailto:${contact}
Contact: https://caulvyn.com/workspace
Expires: 2027-12-31T23:59:59.000Z
Encryption: https://caulvyn.com/pgp-key.asc
Acknowledgments: https://caulvyn.com/hall-of-fame
Policy: https://caulvyn.com/disclosure-policy
Preferred-Languages: en
Canonical: https://caulvyn.com/.well-known/security.txt
Hiring: https://caulvyn.com/careers
`;

  return new NextResponse(securityTxt, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
