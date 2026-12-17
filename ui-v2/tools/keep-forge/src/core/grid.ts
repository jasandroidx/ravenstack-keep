export type GridGuess = {
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows: number;
  reason: string;
};

const KNOWN: readonly (readonly [number, number])[] = [
  [64, 64],
  [96, 64],
  [64, 96],
  [32, 40],
  [32, 32],
  [48, 48],
  [24, 32],
  [16, 16],
  [96, 96],
  [48, 64],
];

/**
 * Pick a uniform cell for a raw sheet PNG.
 * A horizontal strip whose height divides its width (the ember-wisp export is
 * 1856×64) becomes square cells of that height. Otherwise the largest known
 * cell that tiles the image wins. A single image that tiles nothing stays one frame.
 */
export function guessGrid(width: number, height: number): GridGuess {
  const candidates: { fw: number; fh: number; reason: string }[] = [];
  if (height >= 8 && height <= 512 && width >= height && width % height === 0) {
    candidates.push({ fw: height, fh: height, reason: `horizontal strip of ${height}×${height} cells` });
  }
  if (width >= 8 && width <= 512 && height > width && height % width === 0) {
    candidates.push({ fw: width, fh: width, reason: `vertical strip of ${width}×${width} cells` });
  }
  for (const [fw, fh] of KNOWN) {
    candidates.push({ fw, fh, reason: `known cell ${fw}×${fh}` });
  }
  let best: GridGuess | null = null;
  for (const candidate of candidates) {
    if (candidate.fw < 8 || candidate.fh < 8) continue;
    if (width % candidate.fw !== 0 || height % candidate.fh !== 0) continue;
    const columns = width / candidate.fw;
    const rows = height / candidate.fh;
    const count = columns * rows;
    if (count < 1 || count > 4096) continue;
    const area = candidate.fw * candidate.fh;
    const bestArea = best ? best.frameWidth * best.frameHeight : -1;
    if (!best || area > bestArea) {
      best = {
        frameWidth: candidate.fw,
        frameHeight: candidate.fh,
        columns,
        rows,
        reason: candidate.reason,
      };
    }
  }
  return (
    best ?? {
      frameWidth: width,
      frameHeight: height,
      columns: 1,
      rows: 1,
      reason: "single frame",
    }
  );
}
