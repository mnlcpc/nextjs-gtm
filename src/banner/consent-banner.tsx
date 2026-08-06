"use client";

import { useState } from "react";
import type { ConsentGrants } from "../core/types";
import { useConsent } from "../client/use-consent";
import type { BannerConfig, ThemeColors, Translations } from "./types";

const defaultTranslations: Translations = {
  title: "Cookie Settings",
  description:
    'We use cookies to enhance your browsing experience and analyze our traffic. By clicking "Accept All", you consent to our use of cookies.',
  acceptAll: "Accept All",
  rejectAll: "Reject All",
  customize: "Customize",
  privacyPolicy: "Privacy Policy",
  preferencesTitle: "Cookie Preferences",
  savePreferences: "Save Preferences",
  back: "Back",
  necessaryLabel: "Necessary",
  necessaryDescription:
    "Essential cookies required for the website to function. These cannot be disabled.",
  analyticsLabel: "Analytics",
  analyticsDescription:
    "Help us understand how visitors interact with our website by collecting and reporting information anonymously.",
  marketingLabel: "Marketing",
  marketingDescription:
    "Used to track visitors across websites to display relevant advertisements.",
  preferencesLabel: "Preferences",
  preferencesDescription:
    "Enable the website to remember choices you make and provide enhanced features.",
};

const defaultColors: Record<"light" | "dark", Required<ThemeColors>> = {
  light: {
    background: "#ffffff",
    text: "#1a1a1a",
    border: "#e5e7eb",
    accent: "#2563eb",
    secondaryButton: "#f3f4f6",
    secondaryButtonText: "#374151",
    toggleBoxBackground: "#f9fafb",
    toggleSwitchBackground: "#d1d5db",
  },
  dark: {
    background: "#1a1a1a",
    text: "#f3f4f6",
    border: "#404040",
    accent: "#2563eb",
    secondaryButton: "#2a2a2a",
    secondaryButtonText: "#d1d5db",
    toggleBoxBackground: "#262626",
    toggleSwitchBackground: "#525252",
  },
};

export interface ConsentBannerProps {
  config?: BannerConfig;
}

/**
 * The banner.
 *
 * Shown when `promptRequired` is true, which the server already worked out — so
 * it is correct on the first paint. It never appears and then vanishes for a
 * visitor who has already decided, and it never appears at all for a visitor
 * whose region does not require asking.
 *
 * Reject is as prominent as Accept, and one click away in both views. That is
 * not decoration: an unequal pair is what regulators in the EEA and, since
 * October 2025, Switzerland have been ruling against.
 */
export function ConsentBanner({ config = {} }: ConsentBannerProps) {
  const consent = useConsent();
  const [showPreferences, setShowPreferences] = useState<boolean>(
    config.showPreferencesDefault ?? false,
  );
  const [draft, setDraft] = useState<ConsentGrants>(consent.grants);

  const position = config.position ?? "bottom";
  const theme = config.theme ?? "light";
  const t = { ...defaultTranslations, ...config.translations };
  const colors = { ...defaultColors[theme], ...config.colors?.[theme] };

  if (!consent.promptRequired) return null;

  const buttonPrimary: React.CSSProperties = {
    padding: "8px 16px",
    fontSize: "14px",
    fontWeight: 500,
    borderRadius: "6px",
    transition: "all 0.2s",
    backgroundColor: colors.accent,
    color: "#ffffff",
    border: "none",
    cursor: "pointer",
  };

  const buttonSecondary: React.CSSProperties = {
    ...buttonPrimary,
    backgroundColor: colors.secondaryButton,
    color: colors.secondaryButtonText,
  };

  const toggle = (category: keyof ConsentGrants) =>
    setDraft((previous) => ({ ...previous, [category]: !previous[category] }));

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Cookie consent"
      style={{
        position: "fixed",
        zIndex: 9999,
        [position === "top" ? "top" : "bottom"]: "16px",
        left: "16px",
        width: "360px",
        maxHeight: "90vh",
        overflowY: "auto",
        backgroundColor: colors.background,
        color: colors.text,
        border: `1px solid ${colors.border}`,
        borderRadius: "8px",
        boxShadow:
          "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
        fontFamily:
          'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
      }}
    >
      <div style={{ padding: "16px" }}>
        {!showPreferences ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ flex: 1 }}>
              <h2 style={{ fontSize: "18px", fontWeight: 600, marginBottom: "8px" }}>
                {t.title}
              </h2>
              <p style={{ fontSize: "14px", opacity: 0.9, marginBottom: "4px" }}>
                {t.description}
              </p>
              {config.privacyPolicyUrl && (
                <a
                  href={config.privacyPolicyUrl}
                  style={{
                    fontSize: "14px",
                    color: colors.accent,
                    textDecoration: "underline",
                    display: "inline-block",
                  }}
                >
                  {t.privacyPolicy}
                </a>
              )}
            </div>
            <div
              style={{
                display: "flex",
                gap: "8px",
                flexWrap: "wrap",
                justifyContent: "flex-end",
              }}
            >
              <button onClick={consent.rejectAll} style={buttonSecondary} aria-label="Reject all cookies">
                {t.rejectAll}
              </button>
              <button
                onClick={() => setShowPreferences(true)}
                style={buttonSecondary}
                aria-label="Customize cookie preferences"
              >
                {t.customize}
              </button>
              <button onClick={consent.acceptAll} style={buttonPrimary} aria-label="Accept all cookies">
                {t.acceptAll}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ marginBottom: "16px" }}>
              <h2 style={{ fontSize: "18px", fontWeight: 600 }}>{t.preferencesTitle}</h2>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                marginBottom: "12px",
              }}
            >
              <PreferenceToggle
                label={t.necessaryLabel}
                description={t.necessaryDescription}
                checked
                disabled
                onChange={() => {}}
                colors={colors}
              />
              <PreferenceToggle
                label={t.analyticsLabel}
                description={t.analyticsDescription}
                checked={draft.analytics}
                onChange={() => toggle("analytics")}
                colors={colors}
              />
              <PreferenceToggle
                label={t.marketingLabel}
                description={t.marketingDescription}
                checked={draft.marketing}
                onChange={() => toggle("marketing")}
                colors={colors}
              />
              <PreferenceToggle
                label={t.preferencesLabel}
                description={t.preferencesDescription}
                checked={draft.preferences}
                onChange={() => toggle("preferences")}
                colors={colors}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
              <button
                onClick={() => setShowPreferences(false)}
                style={buttonSecondary}
                aria-label="Go back to simple view"
              >
                {t.back}
              </button>
              <button
                onClick={() => consent.update(draft)}
                style={buttonPrimary}
                aria-label="Save cookie preferences"
              >
                {t.savePreferences}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface PreferenceToggleProps {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  colors: Required<ThemeColors>;
}

function PreferenceToggle({
  label,
  description,
  checked,
  disabled = false,
  onChange,
  colors,
}: PreferenceToggleProps) {
  const toggleId = `oc-consent-${label.toLowerCase().replace(/\s+/g, "-")}`;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        padding: "8px 12px",
        borderRadius: "6px",
        backgroundColor: colors.toggleBoxBackground,
      }}
    >
      <div style={{ flex: 1, paddingRight: "12px" }}>
        <label
          htmlFor={toggleId}
          style={{ display: "block", fontSize: "13px", fontWeight: 500, marginBottom: "1px" }}
        >
          {label}
        </label>
        <p style={{ fontSize: "11px", opacity: 0.75, lineHeight: 1.3, margin: 0 }}>
          {description}
        </p>
      </div>
      <div style={{ flexShrink: 0 }}>
        <label
          style={{
            position: "relative",
            display: "inline-flex",
            alignItems: "center",
            cursor: disabled ? "not-allowed" : "pointer",
          }}
        >
          <input
            id={toggleId}
            type="checkbox"
            style={{
              position: "absolute",
              width: "1px",
              height: "1px",
              padding: 0,
              margin: "-1px",
              overflow: "hidden",
              clip: "rect(0, 0, 0, 0)",
              whiteSpace: "nowrap",
              borderWidth: 0,
            }}
            checked={checked}
            disabled={disabled}
            onChange={onChange}
            aria-label={`Toggle ${label} cookies`}
          />
          <div
            style={{
              width: "44px",
              height: "24px",
              borderRadius: "9999px",
              transition: "background-color 0.2s",
              backgroundColor:
                !disabled && checked ? colors.accent : colors.toggleSwitchBackground,
              position: "relative",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: "2px",
                left: "2px",
                backgroundColor: "#ffffff",
                borderRadius: "9999px",
                height: "20px",
                width: "20px",
                transition: "transform 0.2s",
                transform: checked ? "translateX(20px)" : "translateX(0)",
              }}
            />
          </div>
        </label>
      </div>
    </div>
  );
}
