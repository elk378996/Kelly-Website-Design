"use client";

import { useEffect } from "react";

export function OpenReminders({ delays }: { delays: { ms: number; body: string }[] }) {
  useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const timers = delays
      .filter((item) => item.ms > 0 && item.ms < 12 * 60 * 60 * 1000)
      .map((item) => window.setTimeout(() => {
        new Notification("Daybook", { body: item.body });
      }, item.ms));
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [delays]);
  return null;
}
