"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "@/lib/services/tracker";

export function ActivityTracker() {
  const pathname = usePathname();
  const lastTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || lastTrackedRef.current === pathname) return;
    lastTrackedRef.current = pathname;
    trackEvent("page_view", {
      category: "navigation",
      path: pathname,
    });
  }, [pathname]);

  return null;
}
