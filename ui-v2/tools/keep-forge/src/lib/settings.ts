export type ForgeSettings = {
  aiEnabled: boolean;
  baseUrl: string;
  model: string;
  apiKey: string;
};

const KEY = "keep-forge.settings";

export const DEFAULT_SETTINGS: ForgeSettings = {
  aiEnabled: false,
  baseUrl: "",
  model: "",
  apiKey: "",
};

export function loadSettings(): ForgeSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ForgeSettings>;
    return {
      aiEnabled: parsed.aiEnabled === true,
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : "",
      model: typeof parsed.model === "string" ? parsed.model : "",
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: ForgeSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
}
