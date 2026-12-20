"use client";

import { SiteText } from "@/components/SiteLanguage";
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
      <summary><SiteText>{label}</SiteText></summary>
      {children}
    </details>
  );
}