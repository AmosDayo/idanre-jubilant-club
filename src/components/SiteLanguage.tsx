"use client";

import { useSyncExternalStore } from "react";
import { siteLabel } from "@/lib/site-language";
import { defaultLanguage, preferenceEvent, preferenceKey, readPreferences, savePreferences, type SiteLanguage } from "@/lib/accessibility";

function subscribe(callback: () => void) {
  function handleStorage(event: StorageEvent) {
    if (event.key === preferenceKey || event.key === null) callback();
  }
  window.addEventListener(preferenceEvent, callback);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(preferenceEvent, callback);
    window.removeEventListener("storage", handleStorage);
  };
}

export function useSiteLanguage() {
  return useSyncExternalStore<SiteLanguage>(
    subscribe,
    () => readPreferences().language ?? defaultLanguage,
    () => defaultLanguage,
  );
}

export function SiteText({ children }: { children: string }) {
  const language = useSiteLanguage();
  const label = siteLabel(children, language);
  return label === children ? children : <span lang="yo">{label}</span>;
}

export default function SiteLanguageSelect({ showLabel = false, disabled = false }: { showLabel?: boolean; disabled?: boolean }) {
  const language = useSiteLanguage();
  const label = siteLabel("Site language", language);
  return (
    <label className={showLabel ? "ijc-language-select ijc-language-select-labelled" : "ijc-language-select"} lang={language}>
      {showLabel && <span>{label}</span>}
      <select
        aria-label={label}
        value={language}
        disabled={disabled}
        onChange={event => savePreferences({ ...readPreferences(), language: event.target.value === "yo" ? "yo" : "en" })}
      >
        <option value="en" lang="en">English</option>
        <option value="yo" lang="yo">Yorùbá</option>
      </select>
    </label>
  );
}
