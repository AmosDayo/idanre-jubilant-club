"use client";

import type { ReactNode } from "react";

export default function PublicNavigationDisclosure({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <details
      className="public-nav-group"
      onKeyDown={(event) => {
        const disclosure = event.currentTarget;
        if (event.key !== "Escape" || !disclosure.open) return;

        event.preventDefault();
        disclosure.open = false;
        disclosure.querySelector("summary")?.focus();
      }}
    >
      <summary>{label}</summary>
      {children}
    </details>
  );
}
