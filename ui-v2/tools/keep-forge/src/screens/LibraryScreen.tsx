import { useEffect, useMemo, useState } from "react";
import { Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteSprite } from "@/lib/api";
import { useForge } from "@/state";
import type { ManifestSprite } from "../../server/library";

export function LibraryScreen() {
  const { manifest, manifestError, refreshManifest, setStatus, setScreen } = useForge();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sprites = useMemo(() => {
    const list = manifest?.sprites ?? [];
    const needle = query.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((sprite) =>
      [sprite.id, sprite.type, ...(sprite.tags ?? []), sprite.lore ?? ""].join(" ").toLowerCase().includes(needle),
    );
  }, [manifest, query]);

  async function remove(sprite: ManifestSprite) {
    setBusy(sprite.id);
    setError(null);
    try {
      await deleteSprite(sprite.id);
      await refreshManifest();
      setStatus(`Removed ${sprite.id} from the manifest.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "remove failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-ember">Library</p>
          <h1 className="mt-2 font-display text-4xl">Sprites in the hall</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            {manifest ? `${manifest.sprites.length} entries in manifest.json.` : "Reading the manifest…"} Legacy sheets stay. Forge sprites can be removed.
          </p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search size={14} className="absolute left-3 top-3 text-muted" />
          <Input className="pl-8" placeholder="Search id, type, tag" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
      </header>

      {manifestError && (
        <p className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {manifestError}
        </p>
      )}
      {error && (
        <p className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      {!manifest && !manifestError && <p className="text-sm text-muted">Loading the library…</p>}

      {manifest && sprites.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line px-6 py-16 text-center">
          <p className="font-display text-2xl">No matching sprites</p>
          <p className="mt-2 text-sm text-muted">
            {query ? "Nothing in the manifest matches that search." : "The manifest has no sprites yet."}
          </p>
          <Button className="mt-6" variant="quiet" onClick={() => setScreen("import")}>
            Import one
          </Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sprites.map((sprite) => (
          <SpriteCard key={sprite.id} sprite={sprite} busy={busy === sprite.id} onRemove={() => void remove(sprite)} />
        ))}
      </div>
    </div>
  );
}

function SpriteCard({ sprite, busy, onRemove }: { sprite: ManifestSprite; busy: boolean; onRemove: () => void }) {
  const legacy = sprite.tags.includes("legacy");
  const sheet = `/api/sprites/${sprite.id}/sheet`;
  return (
    <article className="overflow-hidden rounded-xl border border-line bg-panel">
      <HoverSheet src={sheet} frameWidth={sprite.frameWidth} frameHeight={sprite.frameHeight} frameCount={sprite.frameCount} columns={sprite.columns} />
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-medium text-bone">{sprite.id}</h2>
            <p className="font-mono text-[11px] text-muted">
              {sprite.frameWidth}×{sprite.frameHeight} · {sprite.frameCount} frames
            </p>
          </div>
          <Badge tone={sprite.type === "creature" ? "ember" : sprite.type === "spell" ? "fire" : "bone"}>{sprite.type}</Badge>
        </div>
        {sprite.lore ? <p className="text-xs leading-relaxed text-muted">{sprite.lore}</p> : null}
        <div className="flex flex-wrap gap-1">
          {sprite.tags.map((tag) => (
            <Badge key={tag}>{tag}</Badge>
          ))}
          {sprite.cycles.slice(0, 4).map((cycle) => (
            <Badge key={cycle.name} tone="fire">
              {cycle.name}
            </Badge>
          ))}
        </div>
        <Button size="sm" variant="danger" disabled={legacy || busy} onClick={onRemove}>
          <Trash2 size={14} />
          {legacy ? "Hall sheet" : busy ? "Removing…" : "Remove"}
        </Button>
      </div>
    </article>
  );
}

function HoverSheet({
  src,
  frameWidth,
  frameHeight,
  frameCount,
  columns,
}: {
  src: string;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  columns: number;
}) {
  const [frame, setFrame] = useState(0);
  const [hover, setHover] = useState(false);
  const cols = Math.max(1, columns);
  const scale = 112 / Math.max(frameWidth, frameHeight);
  const displayW = Math.round(frameWidth * scale);
  const displayH = Math.round(frameHeight * scale);
  useEffect(() => {
    if (!hover || frameCount < 2) return;
    const timer = window.setInterval(() => {
      setFrame((current) => (current + 1) % frameCount);
    }, 120);
    return () => window.clearInterval(timer);
  }, [hover, frameCount]);
  return (
    <div
      className="checker flex h-40 items-center justify-center"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => {
        setHover(false);
        setFrame(0);
      }}
    >
      <div className="overflow-hidden" style={{ width: displayW, height: displayH }}>
        <img
          src={src}
          alt=""
          draggable={false}
          style={{
            width: displayW * cols,
            height: "auto",
            imageRendering: "pixelated",
            transform: hover ? `translateX(-${(frame % cols) * displayW}px) translateY(-${Math.floor(frame / cols) * displayH}px)` : undefined,
            maxWidth: "none",
          }}
        />
      </div>
    </div>
  );
}
