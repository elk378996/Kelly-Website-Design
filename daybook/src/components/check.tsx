"use client";

import { useEffect, useState, useTransition } from "react";

export function CheckButton({ done, label, action }: { done: boolean; label: string; action: () => Promise<void> }) {
  const [on, setOn] = useState(done);
  const [pending, start] = useTransition();
  useEffect(() => setOn(done), [done]);
  return (
    <button
      type="button"
      className={on ? "check on" : "check"}
      aria-pressed={on}
      aria-label={label}
      disabled={pending}
      onClick={() => {
        setOn((value) => !value);
        start(() => action());
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5 9.2 17 19 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
