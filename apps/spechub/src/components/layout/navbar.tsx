"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import type { Role } from "@eg/auth/permissions";
import { can } from "@eg/auth/permissions";
import { UserMenu } from "./user-menu";

// Ask + Knowledge live on the EnGenie app and are reached via the floating
// EnGenie widget (bottom-right, rendered in main-shell) — not the navbar.
// Cross-site nav links were removed to avoid confusing users by sending them
// off to another origin.

interface NavbarProps {
  user: {
    email: string;
    name: string | null;
    avatarUrl: string | null;
    role: Role;
  } | null;
  /** Open places to fix on /health; the badge hides at 0. */
  healthCount?: number;
}

export function Navbar({ user, healthCount = 0 }: NavbarProps) {
  const role = user?.role;
  const pathname = usePathname();
  // Everyone signed in: the PMs who fix the sheets need it most.
  const showHealth = can(role, "health.view");
  const showSettings = can(role, "settings.view");
  // Tender Datasheets is admin/editor only — sales and PM shouldn't be
  // one click from a half-finished quote that looks like a real datasheet.
  const showProjects = can(role, "project_datasheet.view");
  // Regional website datasheet check — admin/editor, the people who upload.
  const showWebsite = can(role, "website_check.view");

  return (
    <header className="sticky top-0 z-50 bg-engenius-blue text-white shadow-md">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-4 px-6">
        {/* The logo and the product name are one lockup. The PNG's wordmark
            sits on its bottom edge, so a baseline row lines it up with the
            text, and 22px makes its cap height match the 20px wordmark's —
            centred and at 28px the two sat 8px apart and looked unbalanced. */}
        <div className="flex items-baseline gap-3">
          <Link href="/dashboard" className="flex">
            <Image
              src="/logo/EnGenius-Logo-white.png"
              alt="EnGenius"
              width={120}
              height={28}
              className="h-[22px] w-auto"
            />
          </Link>
          <span className="font-heading text-xl font-extrabold leading-none tracking-tight">
            Product SpecHub
          </span>
        </div>
        <div className="ml-auto flex items-center gap-1">
          {showHealth && (
            <Link
              href="/health"
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors hover:text-white hover:bg-white/10 ${pathname === "/health" ? "bg-white/15 text-white" : "text-white/70"}`}
            >
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <path d="M2.5 10h3l2-4.5 3.5 9 2-4.5h4.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              規格表健康檢查
              {healthCount > 0 && (
                <span
                  className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-xs font-bold text-amber-700 tabular-nums"
                  aria-label={`${healthCount} 處要檢查`}
                >
                  {healthCount}
                </span>
              )}
            </Link>
          )}
          {showWebsite && (
            <Link
              href="/website"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                <circle cx="10" cy="10" r="7.2" />
                <path d="M2.8 10h14.4M10 2.8c2 2 3 4.4 3 7.2s-1 5.2-3 7.2c-2-2-3-4.4-3-7.2s1-5.2 3-7.2z" />
              </svg>
              官網查詢
            </Link>
          )}
          {showProjects && (
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                <path d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-6l-1.5-2H4z" />
              </svg>
              Tender Datasheets
            </Link>
          )}
          {showSettings && (
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z"
                  clipRule="evenodd"
                />
              </svg>
              Settings
            </Link>
          )}
          {user && (
            <div className="ml-2">
              <UserMenu
                email={user.email}
                name={user.name}
                avatarUrl={user.avatarUrl}
                role={user.role}
              />
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
