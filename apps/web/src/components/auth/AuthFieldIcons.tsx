/** Leading field icons for the auth frame: one 18px monoline set, 1.6 stroke, drawn from the text colour. */
import type { ReactNode } from "react";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export const MailIcon = () => (
  <Icon>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 7 8 6 8-6" />
  </Icon>
);

export const LockIcon = () => (
  <Icon>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
    <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    <path d="M12 14.5v2" />
  </Icon>
);

export const UserIcon = () => (
  <Icon>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
  </Icon>
);

export const KeyIcon = () => (
  <Icon>
    <circle cx="8" cy="15" r="4" />
    <path d="m11 12 8-8" />
    <path d="m16 7 2.5 2.5" />
    <path d="m14 9 2 2" />
  </Icon>
);

export const BuildingIcon = () => (
  <Icon>
    <rect x="4" y="3.5" width="11" height="17" rx="1.5" />
    <path d="M15 9.5h3.5A1.5 1.5 0 0 1 20 11v9.5H15" />
    <path d="M7.5 7.5h4M7.5 11h4M7.5 14.5h4" />
  </Icon>
);

export const LinkIcon = () => (
  <Icon>
    <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
  </Icon>
);

export const GlobeIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17" />
    <path d="M12 3.5c2.4 2.4 3.5 5.2 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.2-3.5-8.5s1.1-6.1 3.5-8.5Z" />
  </Icon>
);

export const CodeIcon = () => (
  <Icon>
    <rect x="3" y="6" width="18" height="12" rx="3" />
    <path d="M7 12h.01M10.5 12h.01M14 12h.01M17.5 12h.01" />
  </Icon>
);

export const HomeIcon = () => (
  <Icon>
    <path d="M4 11 12 4.5 20 11" />
    <path d="M6 9.5V19.5h12V9.5" />
    <path d="M10 19.5v-5h4v5" />
  </Icon>
);
