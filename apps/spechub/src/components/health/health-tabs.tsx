"use client";

import { useState } from "react";
import type React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface HealthTab {
  value: string;
  label: string;
  /** Must-fix count (amber), suggestion count (blue); both optional. */
  count?: number;
  suggestions?: number;
  content: React.ReactNode;
}

/**
 * The health page's tabs. The open tab is kept in ?tab= so a link can point
 * someone straight at, say, the layout problems — replaceState, not a
 * navigation: the server already rendered every panel.
 */
export function HealthTabs({ tabs, initial }: { tabs: HealthTab[]; initial: string }) {
  const [tab, setTab] = useState(tabs.some((t) => t.value === initial) ? initial : tabs[0].value);

  function change(value: string) {
    setTab(value);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", value);
    window.history.replaceState(null, "", url);
  }

  return (
    <Tabs value={tab} onValueChange={(v) => change(v as string)} className="mt-8">
      <TabsList variant="line" className="w-full justify-start gap-5 overflow-x-auto border-b">
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value} className="flex-none">
            {t.label}
            {!!t.count && (
              <span className="rounded-full bg-amber-100 px-1.5 text-[11px] font-bold text-amber-800 tabular-nums">{t.count}</span>
            )}
            {!!t.suggestions && (
              <span className="rounded-full bg-sky-100 px-1.5 text-[11px] font-bold text-sky-800 tabular-nums">{t.suggestions}</span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((t) => (
        <TabsContent key={t.value} value={t.value} className="pt-4">
          {t.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
