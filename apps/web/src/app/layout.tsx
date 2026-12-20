import "@mantine/core/styles.css";
import "./globals.css";
import "./globals-workspace.css";

import type { ReactNode } from "react";
import { headers } from "next/headers";
import {
  ColorSchemeScript,
  MantineProvider,
  createTheme,
  mantineHtmlProps,
} from "@mantine/core";
import project from "../../../../project.json";

const forestPalette = [
  "#EDF5F3",
  "#D4E8E3",
  "#A1CEC5",
  "#90AB86",
  "#6CB5AC",
  "#4A9D93",
  "#2D7A76",
  "#18605D",
  "#124947",
  "#0B3230",
] as const;

const theme = createTheme({
  primaryColor: "forest",
  colors: {
    forest: forestPalette,
    teal: forestPalette,
  },
  fontSizes: {
    xs: "0.84375rem", // 13.5px
    sm: "0.9375rem",  // 15px
    md: "1rem",       // 16px
    lg: "1.125rem",   // 18px
    xl: "1.3125rem",  // 21px
  },
  lineHeights: {
    xs: "1.45",
    sm: "1.5",
    md: "1.55",
    lg: "1.45",
    xl: "1.35",
  },
});

export const metadata = {
  title: `${project.displayName} — ${project.tagline}`,
  description: project.portalTitle,
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  // Reading the request headers renders every route per request, which nonce-based CSP requires (NFR-05).
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" {...mantineHtmlProps}>
      <head>
        <ColorSchemeScript defaultColorScheme="auto" nonce={nonce} />
      </head>

      <body suppressHydrationWarning>
        <MantineProvider theme={theme} defaultColorScheme="auto">
          {children}
        </MantineProvider>
      </body>
    </html>
  );
}
