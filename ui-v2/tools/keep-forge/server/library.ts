import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type ManifestCycle = {
  name: string;
  start: number;
  end: number;
  frameRate: number;
  repeat?: number;
  frames?: number[];
};

export type ManifestSprite = {
  id: string;
  type: "creature" | "spell" | "item" | "prop";
  src: string;
  meta?: string;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  columns: number;
  anchor: { x: number; y: number };
  scale: number;
  tags: string[];
  cycles: ManifestCycle[];
  layout?: "cardinal-4x4" | "strip" | "image";
  lore?: string;
};

export type ManifestPlacement = {
  id: string;
  spriteId: string;
  x: number;
  y: number;
  layer: number;
  animation: string;
};

export type HallManifest = {
  version: 1;
  sprites: ManifestSprite[];
  placements: ManifestPlacement[];
};

const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function spritesRoot(): string {
  const fromEnv = process.env.KEEP_FORGE_SPRITES_DIR;
  if (fromEnv) return path.resolve(fromEnv);
  const besideModule = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../public/hall/sprites");
  const fromTool = path.resolve(process.cwd(), "../../public/hall/sprites");
  const fromUi = path.resolve(process.cwd(), "public/hall/sprites");
  const found = [besideModule, fromTool, fromUi].find((dir) => existsSync(path.join(dir, "manifest.json")));
  return found ?? besideModule;
}

export function assertId(id: string): string {
  if (!ID_RE.test(id)) {
    throw new Error("id must be lowercase letters, numbers, and hyphens, and must start with a letter or number");
  }
  return id;
}

function insideRoot(root: string, target: string): void {
  const rel = path.relative(root, target);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error("refusing to write outside the sprites directory");
  }
}

export function emptyManifest(): HallManifest {
  return { version: 1, sprites: [], placements: [] };
}

export async function readManifest(root = spritesRoot()): Promise<HallManifest> {
  const file = path.join(root, "manifest.json");
  try {
    const raw = await readFile(file, "utf8");
    return normalizeManifest(JSON.parse(raw));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return emptyManifest();
    throw error;
  }
}

export function normalizeManifest(value: unknown): HallManifest {
  if (!value || typeof value !== "object") return emptyManifest();
  const record = value as Partial<HallManifest>;
  return {
    version: 1,
    sprites: Array.isArray(record.sprites) ? record.sprites.filter(isSprite) : [],
    placements: Array.isArray(record.placements) ? record.placements.filter(isPlacement) : [],
  };
}

function isSprite(value: unknown): value is ManifestSprite {
  if (!value || typeof value !== "object") return false;
  const sprite = value as ManifestSprite;
  return typeof sprite.id === "string" && typeof sprite.src === "string" && Number.isFinite(sprite.frameWidth);
}

function isPlacement(value: unknown): value is ManifestPlacement {
  if (!value || typeof value !== "object") return false;
  const place = value as ManifestPlacement;
  return typeof place.id === "string" && typeof place.spriteId === "string" && Number.isFinite(place.x);
}

async function writeManifest(manifest: HallManifest, root: string): Promise<void> {
  const file = path.join(root, "manifest.json");
  insideRoot(root, file);
  const tmp = `${file}.tmp`;
  await writeFile(tmp, `${JSON.stringify(manifest, null, 2)}\n`);
  await rename(tmp, file);
}

export type SaveSpriteInput = {
  id: string;
  type: ManifestSprite["type"];
  label?: string;
  sourceName?: string;
  sourceKind?: string;
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows?: number;
  sheetWidth?: number;
  sheetHeight?: number;
  anchor: { x: number; y: number };
  scale: number;
  tags: string[];
  lore?: string;
  cycles: ManifestCycle[];
  frames?: unknown[];
  warnings?: string[];
  png: Uint8Array;
  layout?: ManifestSprite["layout"];
  frameCount?: number;
};

export async function saveSprite(input: SaveSpriteInput, root = spritesRoot()): Promise<HallManifest> {
  const id = assertId(input.id);
  if (!Number.isInteger(input.frameWidth) || !Number.isInteger(input.frameHeight) || input.frameWidth < 1 || input.frameHeight < 1) {
    throw new Error("frame width and height must be positive integers");
  }
  await mkdir(root, { recursive: true });
  const manifest = await readManifest(root);
  const existing = manifest.sprites.find((sprite) => sprite.id === id);
  if (existing?.tags.includes("legacy")) {
    throw new Error(`${id} is a legacy hall sheet. Keep Forge will not overwrite it.`);
  }
  const pngPath = path.join(root, `${id}.png`);
  const metaPath = path.join(root, `${id}.json`);
  insideRoot(root, pngPath);
  insideRoot(root, metaPath);
  const meta = {
    schema: 1,
    id,
    label: input.label ?? id,
    type: input.type,
    source: input.sourceName ?? "",
    sourceKind: input.sourceKind ?? "",
    lore: input.lore ?? "",
    tags: input.tags,
    anchor: input.anchor,
    scale: input.scale,
    sheet: {
      width: input.sheetWidth ?? input.frameWidth * input.columns,
      height: input.sheetHeight ?? input.frameHeight,
      columns: input.columns,
      rows: input.rows ?? 1,
      cellWidth: input.frameWidth,
      cellHeight: input.frameHeight,
    },
    frames: input.frames ?? [],
    cycles: input.cycles,
    warnings: input.warnings ?? [],
  };
  await writeFile(pngPath, input.png);
  await writeFile(metaPath, `${JSON.stringify(meta, null, 2)}\n`);
  const entry: ManifestSprite = {
    id,
    type: input.type,
    src: `/hall/sprites/${id}.png`,
    meta: `/hall/sprites/${id}.json`,
    frameWidth: input.frameWidth,
    frameHeight: input.frameHeight,
    frameCount: input.frameCount ?? input.cycles.reduce((max, cycle) => Math.max(max, cycle.end + 1), 0),
    columns: input.columns,
    anchor: input.anchor,
    scale: input.scale,
    tags: input.tags.filter((tag) => tag !== "legacy"),
    cycles: input.cycles,
    layout: input.layout ?? "strip",
    lore: input.lore ?? "",
  };
  const without = manifest.sprites.filter((sprite) => sprite.id !== id);
  manifest.sprites = [...without, entry];
  await writeManifest(manifest, root);
  return manifest;
}

export async function removeSprite(id: string, root = spritesRoot()): Promise<HallManifest> {
  assertId(id);
  const manifest = await readManifest(root);
  const existing = manifest.sprites.find((sprite) => sprite.id === id);
  if (!existing) throw new Error(`no sprite named ${id}`);
  if (existing.tags.includes("legacy")) throw new Error(`${id} is a legacy hall sheet. Keep Forge will not remove it.`);
  manifest.sprites = manifest.sprites.filter((sprite) => sprite.id !== id);
  manifest.placements = manifest.placements.filter((place) => place.spriteId !== id);
  await writeManifest(manifest, root);
  await rm(path.join(root, `${id}.png`), { force: true });
  await rm(path.join(root, `${id}.json`), { force: true });
  return manifest;
}

export async function savePlacement(place: ManifestPlacement, root = spritesRoot()): Promise<HallManifest> {
  assertId(place.id);
  assertId(place.spriteId);
  if (!Number.isFinite(place.x) || !Number.isFinite(place.y)) throw new Error("placement needs numeric x and y");
  if (!Number.isInteger(place.layer) || place.layer < 0 || place.layer > 100) throw new Error("layer must be an integer from 0 to 100");
  const manifest = await readManifest(root);
  const sprite = manifest.sprites.find((entry) => entry.id === place.spriteId);
  if (!sprite) throw new Error(`no sprite named ${place.spriteId} in the manifest`);
  const known = sprite.cycles.some((cycle) => cycle.name === place.animation);
  if (!known) throw new Error(`${place.spriteId} has no cycle named ${place.animation}`);
  const next: ManifestPlacement = {
    id: place.id,
    spriteId: place.spriteId,
    x: place.x,
    y: place.y,
    layer: place.layer,
    animation: place.animation,
  };
  manifest.placements = [...manifest.placements.filter((entry) => entry.id !== place.id), next];
  await writeManifest(manifest, root);
  return manifest;
}

export async function removePlacement(id: string, root = spritesRoot()): Promise<HallManifest> {
  assertId(id);
  const manifest = await readManifest(root);
  const before = manifest.placements.length;
  manifest.placements = manifest.placements.filter((place) => place.id !== id);
  if (manifest.placements.length === before) throw new Error(`no placement named ${id}`);
  await writeManifest(manifest, root);
  return manifest;
}

export function sheetFile(id: string, root = spritesRoot()): string {
  assertId(id);
  const file = path.join(root, `${id}.png`);
  insideRoot(root, file);
  return file;
}

export function metaFile(id: string, root = spritesRoot()): string {
  assertId(id);
  const file = path.join(root, `${id}.json`);
  insideRoot(root, file);
  return file;
}
