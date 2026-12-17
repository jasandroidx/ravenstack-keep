import { decodeBamAsync, frameRgba, type Bam } from "../vendor/bam";
import { cardinalCycles, cycleFromFrames, guessType, labelFromId, nameBamCycles, slugId, splitDefaultCycles } from "./cycles";
import { demoByFile } from "./demos";
import { guessGrid } from "./grid";
import { packSheet, sliceGrid } from "./pack";
import { decodePng } from "./png";
import type { ConvertedSprite, Cycle, InputFile, SourceFrame, SourceKind, SpriteType } from "./types";
import { readZip } from "./zip-read";

export type ConvertOptions = {
  id?: string;
  type?: SpriteType;
  /** Cycle names to prefer, in cycle order. Demo cards pass theirs. */
  cycleLabels?: string[] | null;
};

function pvrzName(page: number): string {
  return `MOS${String(page).padStart(4, "0")}.PVRZ`;
}

function companionMap(files: InputFile[]): Map<string, Uint8Array> {
  const map = new Map<string, Uint8Array>();
  for (const file of files) {
    const base = file.name.split(/[\\/]/).pop() ?? file.name;
    map.set(base.toLowerCase(), file.bytes);
  }
  return map;
}

async function decodeBamFile(bytes: Uint8Array, companions: Map<string, Uint8Array>): Promise<Bam> {
  return decodeBamAsync(bytes, {
    pvrzPage: async (page) => {
      const name = pvrzName(page);
      const hit = companions.get(name.toLowerCase());
      if (!hit) {
        throw new Error(
          `This BAM v2 needs ${name} beside it. Drop that PVRZ page in the same import, or load the Cinder Gate demo which includes it.`,
        );
      }
      return hit;
    },
  });
}

function framesFromBam(bam: Bam): SourceFrame[] {
  return bam.frames.map((frame, index) => ({
    width: frame.width,
    height: frame.height,
    centerX: frame.centerX,
    centerY: frame.centerY,
    rgba: frameRgba(bam, index),
  }));
}

function anchorFor(frame: SourceFrame | undefined, cellW: number, cellH: number, type: SpriteType): { x: number; y: number } {
  if (!frame || (frame.centerX === 0 && frame.centerY === 0)) {
    return type === "item" || type === "spell" ? { x: 0.5, y: 0.5 } : { x: 0.5, y: 1 };
  }
  const padX = Math.floor((cellW - frame.width) / 2);
  const padY = Math.floor((cellH - frame.height) / 2);
  const x = Math.min(1, Math.max(0, (padX + frame.centerX) / cellW));
  const y = Math.min(1, Math.max(0, (padY + frame.centerY) / cellH));
  return { x: round3(x), y: round3(y) };
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function assemble(
  partial: {
    id: string;
    label: string;
    sourceName: string;
    sourceKind: SourceKind;
    type: SpriteType;
    warnings: string[];
    cycles: Cycle[];
    sourceFrames: SourceFrame[];
    tags?: string[];
    lore?: string;
    scale?: number;
    anchor?: { x: number; y: number };
    cellWidth?: number;
    cellHeight?: number;
  },
): ConvertedSprite {
  const packed = packSheet(partial.sourceFrames, {
    cellWidth: partial.cellWidth,
    cellHeight: partial.cellHeight,
    maxWidth: 4096,
  });
  const anchor = partial.anchor ?? anchorFor(partial.sourceFrames[0], packed.cellWidth, packed.cellHeight, partial.type);
  return {
    id: partial.id,
    label: partial.label,
    sourceName: partial.sourceName,
    sourceKind: partial.sourceKind,
    type: partial.type,
    frameWidth: packed.cellWidth,
    frameHeight: packed.cellHeight,
    columns: packed.columns,
    rows: packed.rows,
    sheetWidth: packed.width,
    sheetHeight: packed.height,
    anchor,
    scale: partial.scale ?? 1,
    tags: partial.tags ?? [],
    lore: partial.lore ?? "",
    warnings: partial.warnings,
    cycles: partial.cycles,
    frames: packed.frames,
    sheetRgba: packed.rgba,
    sourceFrames: partial.sourceFrames,
  };
}

export function repack(sprite: ConvertedSprite, frameWidth: number, frameHeight: number): ConvertedSprite {
  return assemble({
    ...sprite,
    cellWidth: frameWidth,
    cellHeight: frameHeight,
    anchor: sprite.anchor,
    warnings: sprite.warnings,
  });
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function isBam(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  const sig = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
  return sig === "BAM " || sig === "BAMC";
}

export function detectKind(bytes: Uint8Array): SourceKind | "pvrz" | "unknown" {
  if (isBam(bytes)) return "bam";
  if (isZip(bytes)) return "zip";
  if (isPng(bytes)) return "png";
  if (bytes.length >= 4 && String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!) === "PVR\u0003") return "pvrz";
  return "unknown";
}

async function fromBam(file: InputFile, companions: InputFile[], options: ConvertOptions): Promise<ConvertedSprite> {
  const demo = demoByFile(file.name);
  const bam = await decodeBamFile(file.bytes, companionMap(companions));
  const named = nameBamCycles(
    bam.cycles.map((cycle) => cycle.frames),
    options.cycleLabels ?? demo?.cycleLabels ?? null,
  );
  const warnings = [...bam.warnings, ...named.warnings];
  if (bam.cycles.length === 0) {
    warnings.push("This BAM has frames and no cycles. Keep Forge assigned one Idle cycle across every frame.");
  }
  const id = options.id ?? demo?.id ?? slugId(file.name);
  const type = options.type ?? demo?.type ?? guessType(file.name);
  const cycles = named.cycles.length > 0 ? named.cycles : splitDefaultCycles(bam.frames.length);
  return assemble({
    id,
    label: demo?.label ?? labelFromId(id),
    sourceName: file.name.split(/[\\/]/).pop() ?? file.name,
    sourceKind: "bam",
    type,
    warnings,
    cycles,
    sourceFrames: framesFromBam(bam),
    tags: demo ? ["demo"] : [],
  });
}

type SheetJson = {
  schema?: number;
  id?: string;
  label?: string;
  type?: SpriteType;
  source?: string;
  sourceKind?: SourceKind;
  sequence?: string;
  lore?: string;
  tags?: string[];
  scale?: number;
  anchor?: { x: number; y: number };
  sheet?: { cellWidth?: number; cellHeight?: number; columns?: number; rows?: number };
  frames?: { frameX?: number; frameY?: number; frameW?: number; frameH?: number; x?: number; y?: number; w?: number; h?: number }[];
  cycles?: Cycle[];
  animation?: { fps?: number };
};

function asSheetJson(value: unknown): SheetJson | null {
  if (!value || typeof value !== "object") return null;
  const record = value as SheetJson;
  if (record.sheet?.cellWidth && record.sheet.cellHeight) return record;
  return null;
}

async function fromZip(file: InputFile, options: ConvertOptions): Promise<ConvertedSprite> {
  const entries = await readZip(file.bytes);
  const jsonEntry = entries.find((entry) => entry.name.toLowerCase().endsWith(".json"));
  const pngEntry = entries.find((entry) => entry.name.toLowerCase().endsWith(".png"));
  const bamEntry = entries.find((entry) => entry.name.toLowerCase().endsWith(".bam"));
  if (jsonEntry && pngEntry) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(jsonEntry.bytes));
    } catch {
      throw new Error(`${jsonEntry.name} is not JSON`);
    }
    const sheet = asSheetJson(parsed);
    if (!sheet || !sheet.sheet?.cellWidth || !sheet.sheet.cellHeight) {
      throw new Error("The zip's JSON is not a Workbench sheet manifest (expected schema with sheet.cellWidth).");
    }
    const image = await decodePng(pngEntry.bytes);
    const cellW = sheet.sheet.cellWidth;
    const cellH = sheet.sheet.cellHeight;
    let sourceFrames: SourceFrame[];
    if (sheet.frames && sheet.frames.length > 0) {
      sourceFrames = sheet.frames.map((frame, index) => {
        const fw = frame.frameW ?? cellW;
        const fh = frame.frameH ?? cellH;
        const sx = frame.frameX ?? frame.x ?? 0;
        const sy = frame.frameY ?? frame.y ?? 0;
        const rgba = new Uint8ClampedArray(fw * fh * 4);
        for (let y = 0; y < fh; y += 1) {
          if (sy + y < 0 || sy + y >= image.height) continue;
          const rowW = Math.min(fw, image.width - sx);
          if (rowW <= 0) continue;
          const src = ((sy + y) * image.width + Math.max(0, sx)) * 4;
          rgba.set(image.rgba.subarray(src, src + rowW * 4), y * fw * 4);
        }
        return { width: fw, height: fh, centerX: Math.floor(fw / 2), centerY: Math.floor(fh / 2), rgba };
      });
    } else {
      sourceFrames = sliceGrid(image.rgba, image.width, image.height, cellW, cellH);
    }
    const id = options.id ?? (typeof sheet.id === "string" ? sheet.id : slugId(file.name));
    const type = options.type ?? (isType(sheet.type) ? sheet.type : guessType(file.name));
    const fps = sheet.animation?.fps ?? 8;
    const cycles =
      sheet.cycles && sheet.cycles.length > 0
        ? sheet.cycles.map((cycle) => ({
            name: cycle.name,
            start: cycle.start,
            end: cycle.end,
            frameRate: cycle.frameRate || fps,
            repeat: cycle.repeat ?? -1,
            frames: cycle.frames?.length ? cycle.frames : range(cycle.start, cycle.end),
          }))
        : [cycleFromFrames(sheet.sequence || "Idle", sourceFrames.map((_, index) => index), fps)];
    return assemble({
      id,
      label: sheet.label || labelFromId(id),
      sourceName: file.name.split(/[\\/]/).pop() ?? file.name,
      sourceKind: "zip",
      type,
      warnings: [`Read ${pngEntry.name} with ${jsonEntry.name} (${sourceFrames.length} frames, cell ${cellW}×${cellH}).`],
      cycles,
      sourceFrames,
      tags: sheet.tags ?? [],
      lore: sheet.lore ?? "",
      scale: typeof sheet.scale === "number" ? sheet.scale : 1,
      anchor: sheet.anchor,
      cellWidth: cellW,
      cellHeight: cellH,
    });
  }
  if (bamEntry) {
    const pages = entries.filter((entry) => entry.name.toLowerCase().endsWith(".pvrz"));
    return fromBam({ name: bamEntry.name, bytes: bamEntry.bytes }, pages.map((entry) => ({ name: entry.name, bytes: entry.bytes })), options);
  }
  throw new Error("This zip has neither a sheet PNG+JSON pair nor a BAM. Export a Workbench sheet zip, or drop the BAM itself.");
}

function range(start: number, end: number): number[] {
  const frames: number[] = [];
  for (let value = start; value <= end; value += 1) frames.push(value);
  return frames;
}

function isType(value: unknown): value is SpriteType {
  return value === "creature" || value === "spell" || value === "item" || value === "prop";
}

async function fromPng(file: InputFile, options: ConvertOptions): Promise<ConvertedSprite> {
  const image = await decodePng(file.bytes);
  const grid = guessGrid(image.width, image.height);
  const sourceFrames = sliceGrid(image.rgba, image.width, image.height, grid.frameWidth, grid.frameHeight);
  const cardinal = grid.columns === 4 && grid.rows === 4 && grid.frameWidth === 32 && grid.frameHeight === 40;
  const cycles = cardinal ? cardinalCycles() : splitDefaultCycles(sourceFrames.length);
  const id = options.id ?? slugId(file.name);
  const type = options.type ?? guessType(file.name);
  return assemble({
    id,
    label: labelFromId(id),
    sourceName: file.name.split(/[\\/]/).pop() ?? file.name,
    sourceKind: "png",
    type,
    warnings: [
      `Treated ${image.width}×${image.height} as ${grid.columns}×${grid.rows} cells of ${grid.frameWidth}×${grid.frameHeight} (${grid.reason}). Change the frame size in the inspector if that guess is wrong.`,
    ],
    cycles,
    sourceFrames,
    cellWidth: grid.frameWidth,
    cellHeight: grid.frameHeight,
  });
}

/** Auto-detect one primary file plus any PVRZ pages dropped with it. */
export async function convertFiles(files: InputFile[], options: ConvertOptions = {}): Promise<ConvertedSprite> {
  if (files.length === 0) throw new Error("no file to convert");
  const primary =
    files.find((file) => isBam(file.bytes) || file.name.toLowerCase().endsWith(".bam")) ??
    files.find((file) => isZip(file.bytes) || file.name.toLowerCase().endsWith(".zip")) ??
    files.find((file) => isPng(file.bytes) || file.name.toLowerCase().endsWith(".png"));
  if (!primary) {
    throw new Error("Drop a BAM, a Workbench sheet zip, or a PNG spritesheet. PVRZ pages belong next to a BAM v2, not on their own.");
  }
  const kind = detectKind(primary.bytes);
  if (kind === "bam") return fromBam(primary, files.filter((file) => file !== primary), options);
  if (kind === "zip") return fromZip(primary, options);
  if (kind === "png") return fromPng(primary, options);
  throw new Error(`${primary.name} is not a BAM, a zip, or a PNG.`);
}

/** JSON sidecar written next to the sheet. Superset of the Workbench sheet manifest. */
export function sheetDocument(sprite: ConvertedSprite): string {
  return `${JSON.stringify(
    {
      schema: 1,
      id: sprite.id,
      label: sprite.label,
      type: sprite.type,
      source: sprite.sourceName,
      sourceKind: sprite.sourceKind,
      lore: sprite.lore,
      tags: sprite.tags,
      anchor: sprite.anchor,
      scale: sprite.scale,
      animation: { fps: sprite.cycles[0]?.frameRate ?? 8, loop: true },
      sheet: {
        width: sprite.sheetWidth,
        height: sprite.sheetHeight,
        columns: sprite.columns,
        rows: sprite.rows,
        cellWidth: sprite.frameWidth,
        cellHeight: sprite.frameHeight,
      },
      frames: sprite.frames,
      cycles: sprite.cycles,
      warnings: sprite.warnings,
    },
    null,
    2,
  )}\n`;
}
