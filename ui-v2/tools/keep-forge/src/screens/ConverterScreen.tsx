import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Sparkles } from "lucide-react";
import { repack } from "@/core/convert";
import { encodePng } from "@/core/png";
import { SPRITE_TYPES, type Cycle, type SpriteType } from "@/core/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { saveSprite } from "@/lib/api";
import { suggestCycleNames, suggestLore, suggestType } from "@/lib/ai";
import { bytesToBase64 } from "@/lib/utils";
import { SpriteStage } from "@/preview/SpriteStage";
import { useForge } from "@/state";

export function ConverterScreen() {
  const { draft, setDraft, patchDraft, settings, refreshManifest, setStatus, setScreen } = useForge();
  const [cycleName, setCycleName] = useState<string>("");
  const [playing, setPlaying] = useState(true);
  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState<string | null>(null);

  const cycle = useMemo(() => {
    if (!draft) return null;
    return draft.cycles.find((entry) => entry.name === cycleName) ?? draft.cycles[0] ?? null;
  }, [draft, cycleName]);

  useEffect(() => {
    if (!draft) return;
    if (!draft.cycles.some((entry) => entry.name === cycleName)) setCycleName(draft.cycles[0]?.name ?? "");
  }, [draft, cycleName]);

  useEffect(() => {
    if (!draft) {
      setPngUrl(null);
      return;
    }
    let url = "";
    let cancelled = false;
    void encodePng(draft.sheetRgba, draft.sheetWidth, draft.sheetHeight).then((png) => {
      if (cancelled) return;
      const copy = new Uint8Array(png.byteLength);
      copy.set(png);
      url = URL.createObjectURL(new Blob([copy], { type: "image/png" }));
      setPngUrl(url);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [draft]);

  if (!draft) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <p className="text-xs uppercase tracking-[0.22em] text-ember">Converter</p>
        <h1 className="mt-2 font-display text-4xl">Nothing on the anvil</h1>
        <p className="mt-3 text-sm text-muted">Import a BAM, a sheet zip, or a PNG. The three panes show up once a file decodes.</p>
        <Button className="mt-6" onClick={() => setScreen("import")}>
          Go to Import
        </Button>
      </div>
    );
  }

  function updateCycle(index: number, patch: Partial<Cycle>) {
    if (!draft) return;
    const cycles = draft.cycles.map((entry, entryIndex) => (entryIndex === index ? { ...entry, ...patch } : entry));
    patchDraft({ cycles });
  }

  async function addToKeep() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const png = await encodePng(draft.sheetRgba, draft.sheetWidth, draft.sheetHeight);
      await saveSprite({
        id: draft.id,
        type: draft.type,
        label: draft.label,
        sourceName: draft.sourceName,
        sourceKind: draft.sourceKind,
        frameWidth: draft.frameWidth,
        frameHeight: draft.frameHeight,
        frameCount: draft.sourceFrames.length,
        columns: draft.columns,
        rows: draft.rows,
        sheetWidth: draft.sheetWidth,
        sheetHeight: draft.sheetHeight,
        anchor: draft.anchor,
        scale: draft.scale,
        tags: draft.tags,
        lore: draft.lore,
        cycles: draft.cycles,
        frames: draft.frames,
        warnings: draft.warnings,
        pngBase64: bytesToBase64(png),
      });
      await refreshManifest();
      setStatus(`Added ${draft.id} to the hall manifest at /hall/sprites/${draft.id}.png.`);
      setScreen("library");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "save failed");
    } finally {
      setSaving(false);
    }
  }

  async function runAi(kind: "cycles" | "type" | "lore") {
    if (!draft) return;
    setAiBusy(kind);
    setError(null);
    try {
      if (kind === "cycles") {
        const names = await suggestCycleNames(settings, draft);
        patchDraft({
          cycles: draft.cycles.map((entry, index) => ({ ...entry, name: names[index] ?? entry.name })),
        });
        setStatus("Cycle names replaced with the model's suggestions. They are not verified against the pixels.");
      } else if (kind === "type") {
        patchDraft({ type: await suggestType(settings, draft) });
        setStatus("Type set from the model. Change it if the guess is wrong.");
      } else {
        patchDraft({ lore: await suggestLore(settings, draft) });
        setStatus("Lore is flavor text from the model, not a fact about the file.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "AI request failed");
    } finally {
      setAiBusy(null);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-ember">Converter</p>
          <h1 className="mt-1 font-display text-3xl">{draft.label}</h1>
          <p className="mt-1 font-mono text-xs text-muted">
            {draft.sourceKind} · {draft.sourceName} · {draft.sourceFrames.length} frames · sheet {draft.sheetWidth}×{draft.sheetHeight}
          </p>
        </div>
        <Button onClick={() => void addToKeep()} disabled={saving}>
          {saving ? "Writing…" : "Add to Keep"}
        </Button>
      </header>

      {error && (
        <p className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      {draft.warnings.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-line bg-panel px-4 py-3 text-xs text-muted">
          {draft.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}

      <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[240px_minmax(0,1fr)_320px]">
        <section className="flex min-h-0 flex-col rounded-xl border border-line bg-panel">
          <header className="border-b border-line px-3 py-2 text-xs uppercase tracking-wider text-muted">Source frames</header>
          <div className="forge-scroll grid flex-1 grid-cols-3 content-start gap-2 overflow-auto p-3">
            {draft.sourceFrames.map((frame, index) => {
              const active = cycle?.frames.includes(index);
              return (
                <FrameThumb key={index} rgba={frame.rgba} width={frame.width} height={frame.height} index={index} active={!!active} />
              );
            })}
          </div>
        </section>

        <section className="flex min-h-[360px] flex-col overflow-hidden rounded-xl border border-line bg-char">
          <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
            <span className="text-xs uppercase tracking-wider text-muted">Animated preview</span>
            <div className="flex items-center gap-2">
              <select
                className="h-8 rounded-md border border-line bg-ink px-2 text-xs text-bone"
                value={cycle?.name ?? ""}
                onChange={(event) => setCycleName(event.target.value)}
              >
                {draft.cycles.map((entry) => (
                  <option key={entry.name} value={entry.name}>
                    {entry.name}
                  </option>
                ))}
              </select>
              <Button size="sm" variant="quiet" onClick={() => setPlaying((value) => !value)} aria-label={playing ? "Pause" : "Play"}>
                {playing ? <Pause size={14} /> : <Play size={14} />}
                {playing ? "Pause" : "Play"}
              </Button>
            </div>
          </header>
          <div className="min-h-0 flex-1">
            {pngUrl && cycle ? (
              <SpriteStage pngUrl={pngUrl} frameWidth={draft.frameWidth} frameHeight={draft.frameHeight} cycle={cycle} playing={playing} />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted">Encoding the sheet…</div>
            )}
          </div>
        </section>

        <section className="forge-scroll min-h-0 space-y-4 overflow-auto rounded-xl border border-line bg-panel p-4">
          <header className="text-xs uppercase tracking-wider text-muted">Inspector</header>
          <Field label="Id">
            <Input value={draft.id} onChange={(event) => patchDraft({ id: event.target.value.trim().toLowerCase() })} />
          </Field>
          <Field label="Label">
            <Input value={draft.label} onChange={(event) => patchDraft({ label: event.target.value })} />
          </Field>
          <Field label="Type">
            <select
              className="h-10 w-full rounded-md border border-line bg-ink px-3 text-sm"
              value={draft.type}
              onChange={(event) => patchDraft({ type: event.target.value as SpriteType })}
            >
              {SPRITE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Frame width">
              <Input
                type="number"
                min={1}
                value={draft.frameWidth}
                onChange={(event) => {
                  const frameWidth = Number(event.target.value);
                  if (frameWidth > 0) setDraft(repack({ ...draft, frameWidth }, frameWidth, draft.frameHeight));
                }}
              />
            </Field>
            <Field label="Frame height">
              <Input
                type="number"
                min={1}
                value={draft.frameHeight}
                onChange={(event) => {
                  const frameHeight = Number(event.target.value);
                  if (frameHeight > 0) setDraft(repack({ ...draft, frameHeight }, draft.frameWidth, frameHeight));
                }}
              />
            </Field>
            <Field label="Anchor X">
              <Input
                type="number"
                step="0.01"
                min={0}
                max={1}
                value={draft.anchor.x}
                onChange={(event) => patchDraft({ anchor: { ...draft.anchor, x: Number(event.target.value) } })}
              />
            </Field>
            <Field label="Anchor Y">
              <Input
                type="number"
                step="0.01"
                min={0}
                max={1}
                value={draft.anchor.y}
                onChange={(event) => patchDraft({ anchor: { ...draft.anchor, y: Number(event.target.value) } })}
              />
            </Field>
          </div>
          <Field label="Scale">
            <Input type="number" step="0.05" min={0.05} value={draft.scale} onChange={(event) => patchDraft({ scale: Number(event.target.value) })} />
          </Field>
          <Field label="Tags">
            <Input
              value={draft.tags.join(", ")}
              onChange={(event) =>
                patchDraft({
                  tags: event.target.value
                    .split(",")
                    .map((tag) => tag.trim())
                    .filter(Boolean),
                })
              }
            />
          </Field>
          <Field label="Lore">
            <textarea
              className="min-h-20 w-full rounded-md border border-line bg-ink px-3 py-2 text-sm outline-none focus:border-ember"
              value={draft.lore}
              onChange={(event) => patchDraft({ lore: event.target.value })}
              placeholder="Optional flavor. Leave blank if you have nothing to say."
            />
          </Field>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-bone/80">Cycles</span>
              <Badge>{draft.cycles.length}</Badge>
            </div>
            {draft.cycles.map((entry, index) => (
              <div key={`${entry.start}-${index}`} className="space-y-2 rounded-lg border border-line bg-ink/50 p-2">
                <Input value={entry.name} onChange={(event) => updateCycle(index, { name: event.target.value })} aria-label={`Cycle ${index + 1} name`} />
                <p className="font-mono text-[10px] text-muted">
                  frames {entry.start}–{entry.end} · {entry.frames.length} frames · {entry.frameRate} fps
                </p>
              </div>
            ))}
          </div>

          {settings.aiEnabled ? (
            <div className="space-y-2 rounded-lg border border-ember/30 bg-ember/5 p-3">
              <p className="flex items-center gap-2 text-xs text-ember-2">
                <Sparkles size={14} /> AI assist is on
              </p>
              <p className="text-[11px] leading-relaxed text-muted">
                Prompts go to the endpoint in Settings and may be visible to that free provider. Suggestions are labels, not measurements.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="quiet" disabled={aiBusy !== null} onClick={() => void runAi("cycles")}>
                  {aiBusy === "cycles" ? "Asking…" : "Name cycles"}
                </Button>
                <Button size="sm" variant="quiet" disabled={aiBusy !== null} onClick={() => void runAi("type")}>
                  {aiBusy === "type" ? "Asking…" : "Classify type"}
                </Button>
                <Button size="sm" variant="quiet" disabled={aiBusy !== null} onClick={() => void runAi("lore")}>
                  {aiBusy === "lore" ? "Asking…" : "Write lore"}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] leading-relaxed text-muted">AI assist is off. The converter does not call a model.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function FrameThumb({
  rgba,
  width,
  height,
  index,
  active,
}: {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  index: number;
  active: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  }, [rgba, width, height]);
  return (
    <figure className={`checker overflow-hidden rounded-md ring-1 ${active ? "ring-ember" : "ring-line"}`}>
      <canvas ref={canvasRef} className="mx-auto h-16 w-16" style={{ imageRendering: "pixelated" }} />
      <figcaption className="bg-ink/80 text-center font-mono text-[10px] text-muted">{index}</figcaption>
    </figure>
  );
}
