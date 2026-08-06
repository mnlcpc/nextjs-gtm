/** Colour overrides, per theme. */
export interface ThemeColors {
  background?: string;
  text?: string;
  border?: string;
  accent?: string;
  secondaryButton?: string;
  secondaryButtonText?: string;
  toggleBoxBackground?: string;
  toggleSwitchBackground?: string;
}

/** Every string the banner renders. */
export interface Translations {
  title: string;
  description: string;
  acceptAll: string;
  rejectAll: string;
  customize: string;
  privacyPolicy: string;
  preferencesTitle: string;
  savePreferences: string;
  back: string;
  necessaryLabel: string;
  necessaryDescription: string;
  analyticsLabel: string;
  analyticsDescription: string;
  marketingLabel: string;
  marketingDescription: string;
  preferencesLabel: string;
  preferencesDescription: string;
}

export interface BannerConfig {
  privacyPolicyUrl?: string;
  /** Open straight into the per-category view. */
  showPreferencesDefault?: boolean;
  position?: "top" | "bottom";
  theme?: "light" | "dark";
  translations?: Partial<Translations>;
  colors?: { light?: ThemeColors; dark?: ThemeColors };
}
