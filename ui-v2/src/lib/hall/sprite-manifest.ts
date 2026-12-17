/**
 * Hall sprite manifest. Frame sizes and animation cycles live here so
 * `scene.ts` does not assume every sheet is a 32×40 cell.
 *
 * The historical 32×40 cell remains only as a fallback for a sheet that is
 * missing from the manifest (the size the hall used before Keep Forge).
 */

export type SpriteType = "creature" | "spell" | "item" | "prop";

export type SpriteCycle = {
  name: string;
  start: number;
  end: number;
  frameRate: number;
  repeat?: number;
  frames?: number[];
};

export type ManifestSprite = {
  id: string;
  type?: SpriteType;
  src: string;
  frameWidth: number;
  frameHeight: number;
  frameCount?: number;
  columns?: number;
  anchor?: { x: number; y: number };
  scale?: number;
  tags?: string[];
  cycles: SpriteCycle[];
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

export type SpriteManifest = {
  version: 1;
  sprites: ManifestSprite[];
  placements: ManifestPlacement[];
};

/** Cell the hall used for every actor sheet before the manifest existed. */
export const HISTORICAL_CELL = { frameWidth: 32, frameHeight: 40 } as const;

export const MANIFEST_URL = "/hall/sprites/manifest.json";
export const MANIFEST_CACHE_KEY = "keep-sprite-manifest";

export function emptyManifest(): SpriteManifest {
  return { version: 1, sprites: [], placements: [] };
}

function isCycle(value: unknown): value is SpriteCycle {
  if (!value || typeof value !== "object") return false;
  const cycle = value as SpriteCycle;
  return typeof cycle.name === "string" && Number.isFinite(cycle.start) && Number.isFinite(cycle.end);
}

function isSprite(value: unknown): value is ManifestSprite {
  if (!value || typeof value !== "object") return false;
  const sprite = value as ManifestSprite;
  return typeof sprite.src === "string" && Number.isFinite(sprite.frameWidth) && Number.isFinite(sprite.frameHeight) && Array.isArray(sprite.cycles);
}

export function parseManifest(value: unknown): SpriteManifest {
  if (!value || typeof value !== "object") return emptyManifest();
  const record = value as Partial<SpriteManifest>;
  return {
    version: 1,
    sprites: Array.isArray(record.sprites) ? record.sprites.filter(isSprite).map((sprite) => ({
      ...sprite,
      cycles: sprite.cycles.filter(isCycle),
    })) : [],
    placements: Array.isArray(record.placements)
      ? record.placements.filter((place): place is ManifestPlacement => {
          if (!place || typeof place !== "object") return false;
          const entry = place as ManifestPlacement;
          return typeof entry.id === "string" && typeof entry.spriteId === "string" && Number.isFinite(entry.x) && Number.isFinite(entry.y);
        })
      : [],
  };
}

export function spriteBySrc(manifest: SpriteManifest | null | undefined, src: string): ManifestSprite | undefined {
  return manifest?.sprites.find((sprite) => sprite.src === src);
}

export function spriteById(manifest: SpriteManifest | null | undefined, id: string): ManifestSprite | undefined {
  return manifest?.sprites.find((sprite) => sprite.id === id);
}

export function frameSizeFor(manifest: SpriteManifest | null | undefined, src: string): { frameWidth: number; frameHeight: number } {
  const sprite = spriteBySrc(manifest, src);
  if (!sprite) return { ...HISTORICAL_CELL };
  return { frameWidth: sprite.frameWidth, frameHeight: sprite.frameHeight };
}

function framesOf(start: number, end: number): number[] {
  const frames: number[] = [];
  for (let value = start; value <= end; value += 1) frames.push(value);
  return frames;
}

/** Direction rows of a 4×4 walk sheet: down, left, right, up. */
export function historicalCardinalCycles(walkRate = 8): SpriteCycle[] {
  const rows = [
    ["down", 0],
    ["left", 4],
    ["right", 8],
    ["up", 12],
  ] as const;
  const cycles: SpriteCycle[] = [];
  for (const [dir, start] of rows) {
    cycles.push({
      name: `walk-${dir}`,
      start,
      end: start + 3,
      frameRate: walkRate,
      repeat: -1,
      frames: framesOf(start, start + 3),
    });
    cycles.push({
      name: `idle-${dir}`,
      start,
      end: start,
      frameRate: 1,
      repeat: 0,
      frames: [start],
    });
  }
  return cycles;
}

/** NPC sheets: a looping down-row idle, plus the four facing walks. */
export function historicalNpcCycles(): SpriteCycle[] {
  return [
    { name: "idle", start: 0, end: 3, frameRate: 3, repeat: -1, frames: framesOf(0, 3) },
    ...historicalCardinalCycles(6),
  ];
}

/** Oracle, when the manifest is missing: the old idle slice, no facing walks. */
export function historicalOracleCycles(): SpriteCycle[] {
  return [{ name: "idle", start: 0, end: 3, frameRate: 3, repeat: -1, frames: framesOf(0, 3) }];
}

export function npcAnimKey(npcId: string, cycleName: string): string | null {
  if (cycleName === "idle") return `npc-idle-${npcId}`;
  const walk = /^walk-(down|left|right|up)$/.exec(cycleName);
  if (walk?.[1]) return `npc-walk-${npcId}-${walk[1]}`;
  const idle = /^idle-(down|left|right|up)$/.exec(cycleName);
  if (idle?.[1]) return `npc-idle-${npcId}-${idle[1]}`;
  return null;
}

export function cycleFrameList(cycle: SpriteCycle): number[] {
  if (cycle.frames && cycle.frames.length > 0) return cycle.frames;
  return framesOf(cycle.start, cycle.end);
}
