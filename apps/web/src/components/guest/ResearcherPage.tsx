"use client";

import type { ReactNode } from "react";
import { SitePage } from "@/components/site/SitePage";
import { ConsentGate } from "@/components/workspace/ConsentGate";
import { KeySessionProvider } from "@/components/workspace/key-session";
import { signOut } from "@/components/workspace/use-workspace";

/** The frame of a researcher's own pages. Somebody who never opens a workspace is asked for new terms here. */
export function ResearcherPage({ children }: { children: ReactNode }) {
  return <SitePage footer={false}><ConsentGate inPage onSignOut={() => void signOut()}><KeySessionProvider>{children}</KeySessionProvider></ConsentGate></SitePage>;
}
