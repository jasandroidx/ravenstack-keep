/** Sprite kinds Keep Forge can file into the hall manifest. */
export type SpriteType = "creature" | "spell" | "item" | "prop";

export const SPRITE_TYPES: readonly SpriteType[] = ["creature", "spell", "item", "prop"];

export type Anchor = { x: number; y: number };

/**
 * One animation cycle. `frames` is the source of truth (BAM cycles can skip).
 * `start`/`end` repeat that range when the cycle is contiguous, which is what
 * the hall manifest and a quick inspector both show.
 */
export type Cycle = {
  name: string;
  start: number;
  end: number;
  frameRate: number;
  repeat: number;
  frames: number[];
};

export type SourceFrame = {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  rgba: Uint8ClampedArray;
};

export type SheetFrame = {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  frameX: number;
  frameY: number;
  frameW: number;
  frameH: number;
  centerX: number | null;
  centerY: number | null;
};

export type SourceKind = "bam" | "zip" | "png";

/** A decoded sprite sitting in the converter, before it is written to the hall. */
export type ConvertedSprite = {
  id: string;
  label: string;
  sourceName: string;
  sourceKind: SourceKind;
  type: SpriteType;
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows: number;
  sheetWidth: number;
  sheetHeight: number;
  anchor: Anchor;
  scale: number;
  tags: string[];
  lore: string;
  warnings: string[];
  cycles: Cycle[];
  frames: SheetFrame[];
  sheetRgba: Uint8ClampedArray;
  sourceFrames: SourceFrame[];
};

export type InputFile = { name: string; bytes: Uint8Array };

export const DEFAULT_CYCLE_NAMES = ["Idle", "Walk", "Attack", "Cast", "Hit"] as const;
