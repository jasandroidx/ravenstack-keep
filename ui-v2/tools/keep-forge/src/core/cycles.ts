import { DEFAULT_CYCLE_NAMES, type Cycle, type SpriteType } from "./types";

export function contiguous(frames: number[]): boolean {
  return frames.every((value, index) => index === 0 || value === frames[index - 1]! + 1);
}

export function cycleFromFrames(name: string, frames: number[], frameRate = 8): Cycle {
  const start = frames[0] ?? 0;
  const end = frames[frames.length - 1] ?? start;
  return { name, start, end, frameRate, repeat: frames.length > 1 ? -1 : 0, frames: [...frames] };
}

/** Even split across Idle / Walk / Attack / Cast / Hit. Fewer than five frames stay one Idle. */
export function splitDefaultCycles(frameCount: number, frameRate = 8): Cycle[] {
  if (frameCount <= 0) return [];
  if (frameCount < DEFAULT_CYCLE_NAMES.length) {
    const frames = Array.from({ length: frameCount }, (_, index) => index);
    return [cycleFromFrames("Idle", frames, frameRate)];
  }
  const base = Math.floor(frameCount / DEFAULT_CYCLE_NAMES.length);
  let extra = frameCount % DEFAULT_CYCLE_NAMES.length;
  let at = 0;
  return DEFAULT_CYCLE_NAMES.map((name) => {
    const len = base + (extra > 0 ? 1 : 0);
    if (extra > 0) extra -= 1;
    const frames = Array.from({ length: len }, (_, index) => at + index);
    at += len;
    return cycleFromFrames(name, frames, frameRate);
  });
}

/**
 * The hall's historical 4×4 walk sheet: down 0–3, left 4–7, right 8–11, up 12–15.
 * Used when a raw PNG is exactly that grid, so the converter does not pretend it
 * is five unrelated action cycles.
 */
export function cardinalCycles(walkRate = 8): Cycle[] {
  const rows: { dir: string; start: number }[] = [
    { dir: "down", start: 0 },
    { dir: "left", start: 4 },
    { dir: "right", start: 8 },
    { dir: "up", start: 12 },
  ];
  const cycles: Cycle[] = [
    cycleFromFrames("Idle", [0, 1, 2, 3], 3),
  ];
  cycles[0]!.repeat = -1;
  for (const row of rows) {
    const frames = [row.start, row.start + 1, row.start + 2, row.start + 3];
    const walk = cycleFromFrames(`Walk-${row.dir}`, frames, walkRate);
    walk.repeat = -1;
    cycles.push(walk);
    cycles.push(cycleFromFrames(`Idle-${row.dir}`, [row.start], 1));
  }
  return cycles;
}

export function nameBamCycles(frameLists: number[][], labels: string[] | null): { cycles: Cycle[]; warnings: string[] } {
  const warnings: string[] = [];
  if (labels && labels.length !== frameLists.length) {
    warnings.push(
      `The sample card lists ${labels.length} cycle name(s) (${labels.join(", ")}); this file has ${frameLists.length} cycle(s). Names are applied only where a cycle exists.`,
    );
  }
  const cycles = frameLists.map((frames, index) => {
    if (!contiguous(frames) && frames.length > 1) {
      warnings.push(`Cycle ${index + 1} is not a contiguous range. Playback uses its real frame list.`);
    }
    const fallback = DEFAULT_CYCLE_NAMES[index] ?? `Cycle ${index + 1}`;
    return cycleFromFrames(labels?.[index] ?? fallback, frames, 8);
  });
  return { cycles, warnings };
}

export function guessType(fileName: string): SpriteType {
  const name = fileName.toLowerCase();
  if (name.includes("icon")) return "item";
  if (name.includes("lance") || name.includes("spell") || name.includes("bolt")) return "spell";
  if (name.includes("gate") || name.includes("door") || name.includes("prop") || name.includes("chest")) return "prop";
  return "creature";
}

export function slugId(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const stem = base.replace(/\.[^.]+$/, "");
  const slug = stem.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return (slug || "sprite").slice(0, 64);
}

export function labelFromId(id: string): string {
  return id
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
