import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { fetchManifest } from "@/lib/api";
import { loadSettings, saveSettings, type ForgeSettings } from "@/lib/settings";
import type { ConvertedSprite } from "@/core/types";
import type { HallManifest } from "../server/library";

export type ScreenId = "import" | "converter" | "library" | "layout" | "settings";

type ForgeState = {
  screen: ScreenId;
  setScreen: (screen: ScreenId) => void;
  draft: ConvertedSprite | null;
  setDraft: (sprite: ConvertedSprite | null) => void;
  patchDraft: (patch: Partial<ConvertedSprite>) => void;
  manifest: HallManifest | null;
  manifestError: string | null;
  refreshManifest: () => Promise<void>;
  settings: ForgeSettings;
  setSettings: (settings: ForgeSettings) => void;
  status: string | null;
  setStatus: (status: string | null) => void;
};

const Ctx = createContext<ForgeState | null>(null);

export function ForgeProvider({ children }: { children: React.ReactNode }) {
  const [screen, setScreen] = useState<ScreenId>("import");
  const [draft, setDraft] = useState<ConvertedSprite | null>(null);
  const [manifest, setManifest] = useState<HallManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [settings, setSettingsState] = useState<ForgeSettings>(() => loadSettings());
  const [status, setStatus] = useState<string | null>(null);

  const refreshManifest = useCallback(async () => {
    try {
      setManifest(await fetchManifest());
      setManifestError(null);
    } catch (error) {
      setManifestError(error instanceof Error ? error.message : "could not read the manifest");
    }
  }, []);

  useEffect(() => {
    void refreshManifest();
  }, [refreshManifest]);

  const setSettings = useCallback((next: ForgeSettings) => {
    setSettingsState(next);
    saveSettings(next);
  }, []);

  const patchDraft = useCallback((patch: Partial<ConvertedSprite>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  }, []);

  const value = useMemo(
    () => ({
      screen,
      setScreen,
      draft,
      setDraft,
      patchDraft,
      manifest,
      manifestError,
      refreshManifest,
      settings,
      setSettings,
      status,
      setStatus,
    }),
    [screen, draft, patchDraft, manifest, manifestError, refreshManifest, settings, setSettings, status],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useForge(): ForgeState {
  const value = useContext(Ctx);
  if (!value) throw new Error("useForge must be used inside ForgeProvider");
  return value;
}
