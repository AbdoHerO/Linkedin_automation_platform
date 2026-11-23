"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { PILL_TABS_LIST, PILL_TABS_TRIGGER } from "./bento";

/**
 * Tabs whose selection is mirrored in the URL (`?tab=`) without a navigation, so a refresh or a
 * shared link reopens the same tab. Content is passed as server-rendered `TabsContent` children.
 * Styled as the design system's white pill bar.
 */
export function UrlTabs({
  defaultValue,
  items,
  children,
  param = "tab",
  label,
}: {
  defaultValue: string;
  items: Array<{ value: string; label: string; icon?: React.ReactNode }>;
  children: React.ReactNode;
  param?: string;
  label?: string;
}) {
  return (
    <Tabs
      defaultValue={defaultValue}
      onValueChange={(value) => {
        try {
          const url = new URL(window.location.href);
          url.searchParams.set(param, value);
          window.history.replaceState(null, "", `${url.pathname}?${url.searchParams.toString()}`);
        } catch {
          // URL sync is a convenience only
        }
      }}
      className="gap-5"
    >
      <TabsList aria-label={label} className={PILL_TABS_LIST}>
        {items.map((item) => (
          <TabsTrigger key={item.value} value={item.value} className={PILL_TABS_TRIGGER}>
            {item.icon}
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {children}
    </Tabs>
  );
}
