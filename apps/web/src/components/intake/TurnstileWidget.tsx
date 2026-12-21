"use client";

import { useEffect, useRef } from "react";
import { Box, Group, Text } from "@mantine/core";
import { ShieldIcon } from "@/components/workspace/icons";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
          theme?: "light" | "dark" | "auto";
        },
      ) => string;
      reset?: (widgetId: string) => void;
      remove?: (widgetId: string) => void;
    };
  }
}

const TURNSTILE_SCRIPT_ID = "cf-turnstile-explicit-script";
const TURNSTILE_SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileWidgetProps {
  siteKey?: string;
  resetCounter?: number;
  onToken: (token: string) => void;
}

/**
 * Renders the official Cloudflare Turnstile explicit widget in production (when `siteKey` is set)
 * and delivers verified tokens via callback. In local dev/test without a site key, emits the
 * official Cloudflare non-production test token `XXXX.DUMMY.TOKEN.XXXX`.
 */
export function TurnstileWidget({ siteKey, resetCounter = 0, onToken }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);

  // Keep the latest callback without reading/writing refs during render (react-hooks/refs).
  // Declared before the mount effect so it runs first on every commit.
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey) {
      onTokenRef.current("XXXX.DUMMY.TOKEN.XXXX");
      return;
    }

    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !containerRef.current || !window.turnstile) return;
      if (widgetIdRef.current && window.turnstile.remove) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: "auto",
        callback: (token: string) => onTokenRef.current(token),
        "expired-callback": () => onTokenRef.current(""),
        "error-callback": () => onTokenRef.current(""),
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      let script = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = TURNSTILE_SCRIPT_ID;
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", mountWidget);
      return () => {
        cancelled = true;
        script?.removeEventListener("load", mountWidget);
        if (widgetIdRef.current && window.turnstile?.remove) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
      };
    }

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile?.remove) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetCounter > 0 && siteKey && widgetIdRef.current && window.turnstile?.reset) {
      onTokenRef.current("");
      window.turnstile.reset(widgetIdRef.current);
    }
  }, [resetCounter, siteKey]);

  if (!siteKey) {
    return (
      <Box
        p="sm"
        style={{
          backgroundColor: "var(--surface-subtle)",
          border: "1px solid var(--border-subtle)",
          borderRadius: 8,
        }}
      >
        <Group gap="xs">
          <ShieldIcon size={16} color="var(--heading-accent)" />
          <Text size="xs" c="dimmed">
            Cloudflare Turnstile local development mode active (production requires NEXT_PUBLIC_TURNSTILE_SITE_KEY).
          </Text>
        </Group>
      </Box>
    );
  }

  return (
    <Box>
      <Text size="xs" fw={600} mb={6} style={{ color: "var(--text-primary)" }}>
        Human Verification (Cloudflare Turnstile)
      </Text>
      <div ref={containerRef} data-testid="turnstile-widget-container" />
    </Box>
  );
}
