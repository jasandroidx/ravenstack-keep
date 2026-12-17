import { useRef, useState } from "react";
import { Flame, Upload } from "lucide-react";
import { DEMOS } from "@/core/demos";
import { convertFiles } from "@/core/convert";
import type { InputFile } from "@/core/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useForge } from "@/state";

async function readFile(file: File): Promise<InputFile> {
  return { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) };
}

export function ImportScreen() {
  const { setDraft, setScreen, setStatus } = useForge();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  async function run(files: InputFile[], label: string) {
    setBusy(label);
    setError(null);
    try {
      const sprite = await convertFiles(files);
      setDraft(sprite);
      setStatus(`${sprite.label}: ${sprite.sourceFrames.length} frames, cell ${sprite.frameWidth}×${sprite.frameHeight}, sheet ${sprite.sheetWidth}×${sprite.sheetHeight}.`);
      setScreen("converter");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "decode failed");
    } finally {
      setBusy(null);
    }
  }

  async function onFiles(list: FileList | File[]) {
    const files = await Promise.all(Array.from(list).map(readFile));
    if (files.length === 0) return;
    await run(files, files.map((file) => file.name).join(", "));
  }

  async function loadDemo(id: string) {
    const demo = DEMOS.find((entry) => entry.id === id);
    if (!demo) return;
    setBusy(demo.label);
    setError(null);
    try {
      const names = [demo.file, ...demo.pages];
      const files = await Promise.all(
        names.map(async (name) => {
          const res = await fetch(`/demos/${name}`);
          if (!res.ok) throw new Error(`demo file ${name} is missing (${res.status})`);
          return { name, bytes: new Uint8Array(await res.arrayBuffer()) };
        }),
      );
      await run(files, demo.label);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "demo failed");
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8">
      <header>
        <p className="text-xs uppercase tracking-[0.22em] text-ember">Import</p>
        <h1 className="mt-2 font-display text-4xl text-bone">Bring a sprite to the forge</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">
          Drop a BAM, a Workbench sheet-and-JSON zip, or a raw grid PNG. Decoding happens in this tab.
          Nothing is uploaded. A BAM v2 needs its <span className="font-mono text-bone/90">MOS####.PVRZ</span> page in the same drop.
        </p>
      </header>

      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          if (event.dataTransfer.files.length) void onFiles(event.dataTransfer.files);
        }}
        className={`flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed px-6 text-center transition ${
          dragOver ? "border-ember bg-ember/10" : "border-line bg-panel/60 hover:border-line-strong"
        }`}
      >
        <Upload className="mb-3 text-ember" />
        <span className="text-base text-bone">{busy ? `Decoding ${busy}…` : "Drop files here, or click to choose"}</span>
        <span className="mt-2 text-xs text-muted">.bam · .zip · .png · .pvrz</span>
        <input
          ref={input}
          type="file"
          accept=".bam,.zip,.png,.pvrz,.BAM,.ZIP,.PNG,.PVRZ"
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.target.files) void onFiles(event.target.files);
            event.target.value = "";
          }}
        />
      </button>

      {error && (
        <p className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      <section>
        <div className="mb-3 flex items-center gap-2">
          <Flame size={16} className="text-fire" />
          <h2 className="text-sm font-medium text-bone">Built-in demo</h2>
        </div>
        <p className="mb-4 max-w-2xl text-xs leading-relaxed text-muted">
          Procedural sprites from raven-workbench, not extracted game files. One click decodes them with the vendored BAM decoder.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {DEMOS.map((demo) => (
            <button
              key={demo.id}
              type="button"
              disabled={busy !== null}
              onClick={() => void loadDemo(demo.id)}
              className="rounded-xl border border-line bg-panel p-4 text-left transition hover:border-ember/70 disabled:opacity-50"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium text-bone">{demo.label}</span>
                <Badge tone={demo.type === "creature" ? "ember" : demo.type === "spell" ? "fire" : "bone"}>{demo.type}</Badge>
              </div>
              <p className="mt-2 font-mono text-[11px] text-muted">{demo.file}</p>
              <p className="mt-2 text-xs leading-relaxed text-muted">{demo.note}</p>
            </button>
          ))}
        </div>
        <div className="mt-4">
          <Button variant="quiet" size="sm" disabled={busy !== null} onClick={() => void loadDemo("ember-wisp")}>
            Open Ember Wisp
          </Button>
        </div>
      </section>
    </div>
  );
}
