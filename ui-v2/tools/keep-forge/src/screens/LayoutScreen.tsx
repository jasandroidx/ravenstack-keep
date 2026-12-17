import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { deletePlacement, savePlacement } from "@/lib/api";
import { useForge } from "@/state";

export function LayoutScreen() {
  const { manifest, refreshManifest, setStatus, setScreen } = useForge();
  const sprites = manifest?.sprites ?? [];
  const [spriteId, setSpriteId] = useState(sprites.find((sprite) => !sprite.tags.includes("legacy"))?.id ?? sprites[0]?.id ?? "");
  const sprite = sprites.find((entry) => entry.id === spriteId) ?? sprites[0];
  const [x, setX] = useState(900);
  const [y, setY] = useState(460);
  const [layer, setLayer] = useState(6);
  const [animation, setAnimation] = useState(sprite?.cycles[0]?.name ?? "Idle");
  const [placeId, setPlaceId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedId = placeId.trim() || (sprite ? `${sprite.id}-hall` : "");
  const cycles = sprite?.cycles ?? [];
  const chosen = cycles.some((cycle) => cycle.name === animation) ? animation : cycles[0]?.name ?? "";

  const placements = useMemo(() => manifest?.placements ?? [], [manifest]);

  async function save() {
    if (!sprite) return;
    setBusy(true);
    setError(null);
    try {
      await savePlacement({
        id: resolvedId,
        spriteId: sprite.id,
        x: Number(x),
        y: Number(y),
        layer: Number(layer),
        animation: chosen,
      });
      await refreshManifest();
      setStatus(`Placed ${sprite.id} at ${x}, ${y} on layer ${layer}, playing ${chosen}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "could not save the placement");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      await deletePlacement(id);
      await refreshManifest();
      setStatus(`Removed placement ${id}.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "could not remove the placement");
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <p className="text-xs uppercase tracking-[0.22em] text-ember">Keep layout</p>
        <h1 className="mt-2 font-display text-4xl">Place a sprite in the hall</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          x and y are pixels on the painted hall map (1792×1008). The sprite's anchor sits on that point.
          900, 460 is inside the great-hall floor rectangle in <span className="font-mono text-bone/80">world.ts</span>.
          Layer 6 draws just above the walking NPCs.
        </p>
        <p className="mt-3 rounded-lg border border-line bg-panel px-4 py-3 text-xs leading-relaxed text-muted">
          v2 TODO: a drag editor on the painted hall. This version saves position, layer, and the default animation through the form. The hall scene reads those placements from <span className="font-mono">manifest.json</span> the next time it loads.
        </p>

        {sprites.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-line px-6 py-12 text-center">
            <p className="font-display text-2xl">No sprites to place</p>
            <Button className="mt-4" variant="quiet" onClick={() => setScreen("import")}>
              Import one
            </Button>
          </div>
        ) : (
          <form
            className="mt-6 space-y-4 rounded-xl border border-line bg-panel p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <Field label="Sprite">
              <select
                className="h-10 w-full rounded-md border border-line bg-ink px-3 text-sm"
                value={sprite?.id ?? ""}
                onChange={(event) => {
                  setSpriteId(event.target.value);
                  const next = sprites.find((entry) => entry.id === event.target.value);
                  setAnimation(next?.cycles[0]?.name ?? "");
                }}
              >
                {sprites.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.id} · {entry.frameWidth}×{entry.frameHeight}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="X">
                <Input type="number" value={x} onChange={(event) => setX(Number(event.target.value))} />
              </Field>
              <Field label="Y">
                <Input type="number" value={y} onChange={(event) => setY(Number(event.target.value))} />
              </Field>
              <Field label="Layer">
                <Input type="number" min={0} max={100} value={layer} onChange={(event) => setLayer(Number(event.target.value))} />
              </Field>
              <Field label="Animation">
                <select className="h-10 w-full rounded-md border border-line bg-ink px-3 text-sm" value={chosen} onChange={(event) => setAnimation(event.target.value)}>
                  {cycles.map((cycle) => (
                    <option key={cycle.name} value={cycle.name}>
                      {cycle.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Placement id">
              <Input value={placeId} placeholder={resolvedId} onChange={(event) => setPlaceId(event.target.value)} />
            </Field>
            {error && (
              <p className="text-sm text-danger" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy || !sprite}>
              {busy ? "Saving…" : "Save placement"}
            </Button>
          </form>
        )}
      </div>

      <aside className="space-y-3">
        <h2 className="text-sm font-medium">Placed now</h2>
        {placements.length === 0 && <p className="text-sm text-muted">No placements in the manifest.</p>}
        {placements.map((place) => (
          <article key={place.id} className="rounded-xl border border-line bg-panel p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">{place.id}</span>
              <Badge>{place.animation}</Badge>
            </div>
            <p className="mt-2 font-mono text-[11px] text-muted">
              {place.spriteId} · {place.x}, {place.y} · layer {place.layer}
            </p>
            <Button className="mt-3" size="sm" variant="danger" onClick={() => void remove(place.id)}>
              Remove
            </Button>
          </article>
        ))}
      </aside>
    </div>
  );
}
