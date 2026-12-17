import type { HallManifest } from "../../server/library";

async function parse(res: Response): Promise<HallManifest> {
  const body = (await res.json()) as HallManifest & { error?: string };
  if (!res.ok) throw new Error(body.error || `request failed (${res.status})`);
  return body;
}

export async function fetchManifest(): Promise<HallManifest> {
  const res = await fetch("/api/manifest");
  return parse(res);
}

export async function fetchHealth(): Promise<{ ok: boolean; spritesDir: string; bind: string }> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error("the local forge API is not answering");
  return res.json() as Promise<{ ok: boolean; spritesDir: string; bind: string }>;
}

export type SavePayload = {
  id: string;
  type: string;
  label: string;
  sourceName: string;
  sourceKind: string;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  columns: number;
  rows: number;
  sheetWidth: number;
  sheetHeight: number;
  anchor: { x: number; y: number };
  scale: number;
  tags: string[];
  lore: string;
  cycles: unknown;
  frames: unknown;
  warnings: string[];
  pngBase64: string;
};

export async function saveSprite(payload: SavePayload): Promise<HallManifest> {
  const res = await fetch("/api/sprites", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parse(res);
}

export async function deleteSprite(id: string): Promise<HallManifest> {
  const res = await fetch(`/api/sprites/${id}`, { method: "DELETE" });
  return parse(res);
}

export async function savePlacement(place: {
  id: string;
  spriteId: string;
  x: number;
  y: number;
  layer: number;
  animation: string;
}): Promise<HallManifest> {
  const res = await fetch("/api/placements", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(place),
  });
  return parse(res);
}

export async function deletePlacement(id: string): Promise<HallManifest> {
  const res = await fetch(`/api/placements/${id}`, { method: "DELETE" });
  return parse(res);
}
