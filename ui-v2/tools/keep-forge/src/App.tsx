import { Flame, LayoutGrid, Library, Settings, Upload } from "lucide-react";
import { ConverterScreen } from "@/screens/ConverterScreen";
import { ImportScreen } from "@/screens/ImportScreen";
import { LayoutScreen } from "@/screens/LayoutScreen";
import { LibraryScreen } from "@/screens/LibraryScreen";
import { SettingsScreen } from "@/screens/SettingsScreen";
import { ForgeProvider, useForge, type ScreenId } from "@/state";

const NAV: { id: ScreenId; label: string; icon: typeof Upload }[] = [
  { id: "import", label: "Import", icon: Upload },
  { id: "converter", label: "Converter", icon: Flame },
  { id: "library", label: "Library", icon: Library },
  { id: "layout", label: "Keep layout", icon: LayoutGrid },
  { id: "settings", label: "Settings", icon: Settings },
];

function Shell() {
  const { screen, setScreen, status, settings } = useForge();
  return (
    <div className="flex h-full min-h-0 bg-ink text-bone">
      <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-char">
        <div className="border-b border-line px-4 py-5">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-md bg-ember text-ink">
              <Flame size={16} />
            </span>
            <div>
              <p className="font-display text-lg leading-none">Keep Forge</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-muted">Sprite studio</p>
            </div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 p-3">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = screen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setScreen(item.id)}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition ${
                  active ? "bg-ember/15 text-ember-2" : "text-muted hover:bg-panel hover:text-bone"
                }`}
              >
                <Icon size={16} />
                {item.label}
              </button>
            );
          })}
        </nav>
        <p className="border-t border-line px-4 py-3 text-[10px] leading-relaxed text-muted">
          Bound to 127.0.0.1. AI assist is {settings.aiEnabled ? "on" : "off"}.
        </p>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="h-1 bg-gradient-to-r from-ember via-ember-2 to-fire" />
        <main className="forge-scroll min-h-0 flex-1 overflow-auto p-6">{screen === "import" ? <ImportScreen /> : screen === "converter" ? <ConverterScreen /> : screen === "library" ? <LibraryScreen /> : screen === "layout" ? <LayoutScreen /> : <SettingsScreen />}</main>
        {status && <footer className="border-t border-line bg-char px-6 py-2 text-xs text-muted">{status}</footer>}
      </div>
    </div>
  );
}

export function App() {
  return (
    <ForgeProvider>
      <Shell />
    </ForgeProvider>
  );
}
