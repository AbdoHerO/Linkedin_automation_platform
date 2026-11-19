"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * Tabs whose selection is mirrored in the URL (`?tab=`) without a navigation, so a refresh or a
 * shared link reopens the same tab. Content is passed as server-rendered `TabsContent` children.
 */
export function UrlTabs({
  defaultValue,
  items,
  children,
  param = "tab",
}: {
  defaultValue: string;
  items: Array<{ value: string; label: string; icon?: React.ReactNode }>;
  children: React.ReactNode;
  param?: string;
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
      className="gap-4"
    >
      <TabsList>
        {items.map((item) => (
          <TabsTrigger key={item.value} value={item.value} className="px-3">
            {item.icon}
            {item.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {children}
    </Tabs>
  );
}
