import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Field, Input } from "@/components/ui/input";
import { fetchHealth } from "@/lib/api";
import { useForge } from "@/state";

export function SettingsScreen() {
  const { settings, setSettings } = useForge();
  const [spritesDir, setSpritesDir] = useState<string | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    void fetchHealth()
      .then((health) => {
        setSpritesDir(health.spritesDir);
        setHealthError(null);
      })
      .catch((error: unknown) => {
        setHealthError(error instanceof Error ? error.message : "health check failed");
      });
  }, []);

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header>
        <p className="text-xs uppercase tracking-[0.22em] text-ember">Settings</p>
        <h1 className="mt-2 font-display text-4xl">This machine only</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          The forge API writes sheets into the hall's public sprite folder. It listens on 127.0.0.1 and rejects any other address.
        </p>
      </header>

      <section className="space-y-2 rounded-xl border border-line bg-panel p-4">
        <h2 className="text-sm font-medium">Sprite directory</h2>
        {spritesDir ? (
          <p className="break-all font-mono text-xs text-fire">{spritesDir}</p>
        ) : healthError ? (
          <p className="text-sm text-danger">{healthError}</p>
        ) : (
          <p className="text-sm text-muted">Asking the local API…</p>
        )}
        <p className="text-xs text-muted">Override with the KEEP_FORGE_SPRITES_DIR environment variable before starting the app or the CLI.</p>
      </section>

      <section className="space-y-4 rounded-xl border border-line bg-panel p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-medium">AI assist</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Off by default. When on, name-cycles, classify-type, and lore buttons appear on the converter. The app converts, previews, and saves with this left off.
            </p>
          </div>
          <Switch
            checked={settings.aiEnabled}
            onCheckedChange={(checked) => setSettings({ ...settings, aiEnabled: checked })}
            aria-label="AI assist"
          />
        </div>
        {settings.aiEnabled && (
          <p className="rounded-lg border border-ember/40 bg-ember/10 px-3 py-2 text-xs leading-relaxed text-ember-2" role="status">
            Prompts are sent to the endpoint below and may be readable by that free provider, its logs, and anyone who operates it. Do not put secrets in a sprite name or lore request. The API key stays in this browser and is not written into the repo.
          </p>
        )}
        <Field label="Base URL">
          <Input
            placeholder="https://provider.example/v1"
            value={settings.baseUrl}
            onChange={(event) => setSettings({ ...settings, baseUrl: event.target.value })}
            autoComplete="off"
          />
        </Field>
        <Field label="Model">
          <Input
            placeholder="model id from that provider"
            value={settings.model}
            onChange={(event) => setSettings({ ...settings, model: event.target.value })}
            autoComplete="off"
          />
        </Field>
        <Field label="API key">
          <Input
            type="password"
            placeholder="stored in localStorage only"
            value={settings.apiKey}
            onChange={(event) => setSettings({ ...settings, apiKey: event.target.value })}
            autoComplete="off"
          />
        </Field>
        <p className="text-[11px] leading-relaxed text-muted">
          The local server forwards a chat-completions request to <span className="font-mono">base URL + /chat/completions</span>. It does not log the key or the prompt.
        </p>
      </section>
    </div>
  );
}
