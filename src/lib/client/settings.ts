export type ViewMode = "paged" | "scroll";
export type ThemeMode = "light" | "dark" | "sepia";
export type ProgressMode = "percent" | "page" | "both";
export type LanguageMode = "ko" | "en";
export type PagerPosition = "corner" | "center" | "sides";

export type ReaderSettings = {
  viewMode: ViewMode;
  fontSize: number;
  theme: ThemeMode;
  progressMode: ProgressMode;
  language: LanguageMode;
  pagerPosition: PagerPosition;
};

export const MIN_FONT_SIZE = 12;
export const MAX_FONT_SIZE = 24;

export const defaultSettings: ReaderSettings = {
  viewMode: "paged",
  fontSize: 16,
  theme: "light",
  progressMode: "both",
  language: "ko",
  pagerPosition: "center"
};

const SETTINGS_KEY = "markpage:settings";

export function loadSettings(): ReaderSettings {
  if (typeof window === "undefined") {
    return defaultSettings;
  }

  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    return raw ? normalizeSettings({ ...defaultSettings, ...JSON.parse(raw) }) : defaultSettings;
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: ReaderSettings) {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalizeSettings(settings)));
}

export function clampFontSize(value: number) {
  return Math.min(Math.max(Math.round(value), MIN_FONT_SIZE), MAX_FONT_SIZE);
}

function normalizeSettings(settings: ReaderSettings): ReaderSettings {
  const viewMode: ViewMode = settings.viewMode === "scroll" ? "scroll" : "paged";
  const theme: ThemeMode = settings.theme === "dark" || settings.theme === "sepia" ? settings.theme : "light";
  const progressMode: ProgressMode =
    settings.progressMode === "percent" || settings.progressMode === "page" ? settings.progressMode : "both";
  const language: LanguageMode = settings.language === "en" ? "en" : "ko";
  const pagerPosition: PagerPosition =
    settings.pagerPosition === "corner" || settings.pagerPosition === "sides" ? settings.pagerPosition : "center";

  return {
    viewMode,
    fontSize: clampFontSize(Number(settings.fontSize) || defaultSettings.fontSize),
    theme,
    progressMode,
    language,
    pagerPosition
  };
}
