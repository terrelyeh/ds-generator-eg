"use client";

/**
 * Client wrapper that renders the Navbar + Footer chrome around `(main)/*`
 * pages, plus the EnGenie floating Ask widget for roles with ask.use. The
 * user object is fetched server-side in (main)/layout.tsx and passed down
 * so the navbar can show the right items without needing a client-side
 * /api/me call (which would flash the wrong UI).
 */

import Link from "next/link";
import { Toaster } from "@/components/ui/sonner";
import { Navbar } from "@/components/layout/navbar";
import { EngenieWidget } from "@/components/layout/engenie-widget";
import { UpdateNotice } from "@/components/layout/update-notice";
import { APP_BUILT_AT, describeBuild } from "@/lib/app-version";
import { can, type Role } from "@eg/auth/permissions";

interface MainShellProps {
  children: React.ReactNode;
  user: {
    email: string;
    name: string | null;
    avatarUrl: string | null;
    role: Role;
  } | null;
  /** Open places on /health, for the navbar badge. */
  healthCount?: number;
}

export function MainShell({ children, user, healthCount = 0 }: MainShellProps) {
  const showAsk = can(user?.role, "ask.use");
  const build = describeBuild(APP_BUILT_AT);

  return (
    <div className="flex min-h-full flex-col">
      <Navbar user={user} healthCount={healthCount} />
      <main className="flex-1">{children}</main>
      <footer className="border-t">
        <div className="mx-auto max-w-[1400px] px-6 py-4 text-center text-xs text-muted-foreground">
          Product SpecHub
          &nbsp;&middot;&nbsp;
          <Link href="/docs/sync" className="text-engenius-blue hover:underline">
            Sync &amp; Notification Guide
          </Link>
          &nbsp;&middot;&nbsp;
          <a
            href="/docs/drive-folder-and-naming-rules.html"
            className="text-engenius-blue hover:underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            Drive Folder &amp; Naming Rules
          </a>
          &nbsp;&middot;&nbsp;
          {/* Linked for everyone with an account, not just the admins and
              editors who can open the tool — the people who ask for a tender
              datasheet are the ones who most need to know how it works. */}
          <a
            href="/docs/tender-datasheets.html"
            className="text-engenius-blue hover:underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            Tender Datasheets 指南
          </a>
          {build && (
            <div className="mt-1.5 tabular-nums">
              版本 {build.version}&nbsp;&middot;&nbsp;最後更新 {build.updatedAt}
            </div>
          )}
        </div>
      </footer>
      <Toaster />
      <UpdateNotice />
      {showAsk && <EngenieWidget />}
    </div>
  );
}
