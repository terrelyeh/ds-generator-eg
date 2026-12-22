"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_VERSION_ID, isNewVersion } from "@/lib/app-version";

const CHECK_EVERY_MS = 5 * 60_000;
/** Coming back to the tab checks right away, but not on every flick between tabs. */
const MIN_GAP_MS = 60_000;
const SNOOZE_MS = 30 * 60_000;

/**
 * "A new version is out, reload" — bottom right, above the EnGenie button.
 *
 * Its own card rather than a toast: toasts land in the corner the EnGenie
 * button occupies, and this one has to stay until answered. It never reloads
 * by itself — someone may be halfway through an edit. Editors with unsaved
 * work get the browser's own "leave site?" prompt on reload.
 */
export function UpdateNotice() {
  const [show, setShow] = useState(false);
  const snoozedUntil = useRef(0);

  useEffect(() => {
    let lastCheck = Date.now();

    async function check() {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastCheck < MIN_GAP_MS || now < snoozedUntil.current) return;
      lastCheck = now;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        // Signed out → the proxy answers with the sign-in page, not JSON.
        const body = (await res.json()) as { id?: unknown };
        if (res.ok) setShow(isNewVersion(APP_VERSION_ID, body.id));
      } catch {
        // Offline or signed out. Nothing to announce; the next check retries.
      }
    }

    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);

  if (!show) return null;

  return (
    <div
      role="status"
      className="fixed right-5 bottom-[88px] z-40 w-80 max-w-[calc(100vw-2.5rem)] rounded-lg border bg-popover p-4 text-popover-foreground shadow-lg"
    >
      <div className="flex gap-3">
        <RefreshCwIcon className="mt-0.5 size-4 shrink-0 text-engenius-blue" aria-hidden />
        <div>
          <p className="text-sm font-semibold">SpecHub 有新版本</p>
          <p className="mt-1 text-sm text-muted-foreground">請先儲存編輯中的內容，再重新整理。</p>
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            snoozedUntil.current = Date.now() + SNOOZE_MS;
            setShow(false);
          }}
        >
          稍後提醒
        </Button>
        <Button size="sm" onClick={() => window.location.reload()}>
          重新整理
        </Button>
      </div>
    </div>
  );
}
