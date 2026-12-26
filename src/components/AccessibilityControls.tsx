"use client";

import { useEffect, useId, useState } from "react";
import { Accessibility, Eye, Gauge, Layers2, Move, Type } from "lucide-react";
import SiteLanguageSelect, { SiteText, useSiteLanguage } from "@/components/SiteLanguage";
import { createClient } from "@/lib/supabase/client";
import {
  applyPreferences, defaults, normalizePreferences, preferenceEvent, preferenceKey,
  readPreferences, savePreferences, type AccessibilityPreferences,
} from "@/lib/accessibility";

export function AccessibilityRuntime() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => applyPreferences(readPreferences());
    const connectivity = () => setOffline(!navigator.onLine);
    const storage = (event: StorageEvent) => {
      if (event.key === preferenceKey || event.key === null) sync();
    };

    sync();
    connectivity();
    if ("serviceWorker" in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register("/ijc-offline-worker.js",{scope:"/",updateViaCache:"none"}).catch(() => {});
    }
    window.addEventListener("storage", storage);
    window.addEventListener("online", connectivity);
    window.addEventListener("offline", connectivity);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener("online", connectivity);
      window.removeEventListener("offline", connectivity);
    };
  }, []);

  return offline ? (
    <div className="ijc-offline" role="status">
      <SiteText>You are offline. Reconnect before sending payments, votes or changes. Saved records are on the server.</SiteText>
    </div>
  ) : null;
}

const options = [
  { key: "contrast", label: "High contrast", description: "Makes text and controls easier to distinguish.", Icon: Eye },
  { key: "motion", label: "Reduce motion", description: "Limits animations and transitions.", Icon: Move },
  { key: "simple", label: "Simplified member dashboard", description: "Shows fewer sections on the member dashboard.", Icon: Layers2 },
  { key: "lowData", label: "Low-data mode", description: "Reduces background refreshes while keeping essential controls active.", Icon: Gauge },
] as const;
const sizes = [
  { value: "standard", label: "Standard" },
  { value: "large", label: "Large" },
  { value: "extra", label: "Extra large" },
] as const;

export default function AccessibilityControls({ memberId }: { memberId?: string }) {
  const [prefs, setPrefs] = useState(defaults);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const language = useSiteLanguage();
  const id = useId();

  useEffect(() => {
    const sync = () => setPrefs(readPreferences());
    sync();
    window.addEventListener(preferenceEvent, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(preferenceEvent, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  function update<K extends keyof AccessibilityPreferences>(key: K, value: AccessibilityPreferences[K]) {
    const saved = savePreferences({ ...readPreferences(), [key]: value });
    setNotice(saved ? "Preference saved on this device." : "Applied for this page; device storage is unavailable.");
  }

  async function syncAccount(action: "save" | "restore") {
    if (!memberId || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const preferences = createClient().from("member_accessibility_preferences");
      if (action === "save") {
        const { error } = await preferences.upsert({
          member: memberId,
          preferences: readPreferences(),
          updated_at: new Date().toISOString(),
        }, { onConflict: "member" });
        if (error) throw error;
        setNotice("Preferences saved to your account. Open Accessibility on another device to restore them.");
      } else {
        const { data, error } = await preferences.select("preferences").eq("member", memberId).maybeSingle();
        if (error) throw error;
        if (!data) {
          setNotice("No preferences have been saved to your account yet.");
          return;
        }
        const saved = savePreferences(normalizePreferences(data.preferences));
        setNotice(saved ? "Account preferences restored on this device." : "Applied for this page; device storage is unavailable.");
      }
    } catch {
      setNotice("Account sync unavailable. Your device preferences remain active.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel ijc-access-options ijc-access-panel" aria-labelledby={id} lang={language}>
      <header className="ijc-access-header">
        <span className="ijc-access-icon" aria-hidden="true"><Accessibility size={25} /></span>
        <div>
          <h2 id={id} className="serif text-2xl"><SiteText>Accessibility preferences</SiteText></h2>
          <p><SiteText>{memberId
            ? "Changes apply on this device. Save them to your account to restore them on another device."
            : "Changes apply on this device."}</SiteText></p>
        </div>
      </header>
      <div className="ijc-access-reading">
        <fieldset disabled={busy}>
          <legend><Type size={17} aria-hidden="true" /> <SiteText>Text size</SiteText></legend>
          <div className="ijc-size-options">
            {sizes.map(({ value, label }) => (
              <label key={value}>
                <input type="radio" name={id + "-size"} checked={prefs.size === value} onChange={() => update("size", value)} />
                <span><SiteText>{label}</SiteText></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="ijc-access-language"><SiteLanguageSelect showLabel disabled={busy} /></div>
      </div>
      <div className="ijc-access-switches">
        {options.map(({ key, label, description, Icon }) => (
          <label className="ijc-access-choice" key={key}>
            <input type="checkbox" checked={prefs[key]} disabled={busy} onChange={event => update(key, event.target.checked)} />
            <Icon size={18} aria-hidden="true" />
            <span><SiteText>{label}</SiteText><small><SiteText>{description}</SiteText></small></span>
          </label>
        ))}
      </div>
      <div className="ijc-access-actions">
        {memberId && (
          <>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void syncAccount("save")}>
              <SiteText>Save preferences to my account</SiteText>
            </button>
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => void syncAccount("restore")}>
              <SiteText>Restore account preferences</SiteText>
            </button>
          </>
        )}
        <button type="button" className="btn btn-outline" disabled={busy} onClick={() => {
          setNotice(savePreferences(defaults) ? "Default preferences restored." : "Defaults applied for this page.");
        }}>
          <SiteText>Restore defaults</SiteText>
        </button>
      </div>
      <p role="status" className="ijc-access-notice"><SiteText>{notice}</SiteText></p>
    </section>
  );
}
