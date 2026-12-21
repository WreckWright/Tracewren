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

// Mantine's default gray with index 6 darkened from #868e96 (3.32:1) to #5f666d (5.82:1 on white),
// because gray[6] drives dimmed text and gray outline/subtle controls in light mode (WCAG 1.4.3).
const grayPalette = [
  "#f8f9fa",
  "#f1f3f5",
  "#e9ecef",
  "#dee2e6",
  "#ced4da",
  "#adb5bd",
  "#5f666d",
  "#495057",
  "#343a40",
  "#212529",
] as const;

// Mantine defaults with index 6 darkened for the same reason: orange #fd7e14 -> #c2410c (5.18:1),
// blue #228be6 -> #1971c2 (5.02:1).
const orangePalette = ["#fff4e6", "#ffe8cc", "#ffd8a8", "#ffc078", "#ffa94d", "#ff922b", "#c2410c", "#f76707", "#e8590c", "#d9480f"] as const;
const bluePalette = ["#e7f5ff", "#d0ebff", "#a5d8ff", "#74c0fc", "#4dabf7", "#339af0", "#1971c2", "#1c7ed6", "#1971c2", "#1864ab"] as const;

const theme = createTheme({
  primaryColor: "forest",
  colors: {
    forest: forestPalette,
    teal: forestPalette,
    gray: grayPalette,
    orange: orangePalette,
    blue: bluePalette,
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
