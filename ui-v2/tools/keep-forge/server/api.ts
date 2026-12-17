import type { IncomingMessage, ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { metaFile, readManifest, removePlacement, removeSprite, savePlacement, saveSprite, spritesRoot, type ManifestCycle, type ManifestPlacement } from "./library";

const MAX_BODY = 24 * 1024 * 1024;

function loopback(req: IncomingMessage): boolean {
  const address = req.socket.remoteAddress ?? "";
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("request body is above 24MB"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(payload);
}

function sendError(res: ServerResponse, status: number, message: string): void {
  sendJson(res, status, { error: message });
}

type SaveBody = {
  id?: string;
  type?: "creature" | "spell" | "item" | "prop";
  label?: string;
  sourceName?: string;
  sourceKind?: string;
  frameWidth?: number;
  frameHeight?: number;
  columns?: number;
  rows?: number;
  sheetWidth?: number;
  sheetHeight?: number;
  anchor?: { x: number; y: number };
  scale?: number;
  tags?: string[];
  lore?: string;
  cycles?: ManifestCycle[];
  frames?: unknown[];
  warnings?: string[];
  pngBase64?: string;
};

/** Local forge API. Returns true when the request was handled. */
export async function handleForgeRequest(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (!url.pathname.startsWith("/api/")) return false;
  if (!loopback(req)) {
    sendError(res, 403, "Keep Forge only accepts connections from this machine.");
    return true;
  }
  try {
    if (req.method === "GET" && url.pathname === "/api/health") {
      sendJson(res, 200, {
        ok: true,
        bind: "127.0.0.1",
        spritesDir: spritesRoot(),
        ai: "off-unless-enabled-in-the-browser",
      });
      return true;
    }
    if (req.method === "GET" && url.pathname === "/api/manifest") {
      sendJson(res, 200, await readManifest());
      return true;
    }
    const sheet = /^\/api\/sprites\/([a-z0-9][a-z0-9-]{0,63})\/sheet$/.exec(url.pathname);
    if (req.method === "GET" && sheet) {
      const manifest = await readManifest();
      const sprite = manifest.sprites.find((entry) => entry.id === sheet[1]);
      if (!sprite) {
        sendError(res, 404, `no sprite named ${sheet[1]}`);
        return true;
      }
      const base = path.basename(sprite.src);
      if (base !== sprite.src.split("/").pop() || base.includes("..")) {
        sendError(res, 400, "sprite src is not a file in the sprites directory");
        return true;
      }
      const bytes = await readFile(path.join(spritesRoot(), base));
      res.statusCode = 200;
      res.setHeader("content-type", "image/png");
      res.setHeader("cache-control", "no-store");
      res.end(bytes);
      return true;
    }
    const meta = /^\/api\/sprites\/([a-z0-9][a-z0-9-]{0,63})\/meta$/.exec(url.pathname);
    if (req.method === "GET" && meta) {
      const text = await readFile(metaFile(meta[1]!), "utf8");
      res.statusCode = 200;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.end(text);
      return true;
    }
    const remove = /^\/api\/sprites\/([a-z0-9][a-z0-9-]{0,63})$/.exec(url.pathname);
    if (req.method === "DELETE" && remove) {
      sendJson(res, 200, await removeSprite(remove[1]!));
      return true;
    }
    if (req.method === "POST" && url.pathname === "/api/sprites") {
      const body = JSON.parse((await readBody(req)).toString("utf8")) as SaveBody;
      if (!body.id || !body.type || !body.pngBase64 || !body.cycles || !body.anchor) {
        sendError(res, 400, "sprite save needs id, type, anchor, cycles, and pngBase64");
        return true;
      }
      const png = Buffer.from(body.pngBase64, "base64");
      if (png.length < 8) {
        sendError(res, 400, "pngBase64 did not decode to a file");
        return true;
      }
      const manifest = await saveSprite({
        id: body.id,
        type: body.type,
        label: body.label,
        sourceName: body.sourceName,
        sourceKind: body.sourceKind,
        frameWidth: body.frameWidth ?? 0,
        frameHeight: body.frameHeight ?? 0,
        columns: body.columns ?? 1,
        rows: body.rows,
        sheetWidth: body.sheetWidth,
        sheetHeight: body.sheetHeight,
        anchor: body.anchor,
        scale: body.scale ?? 1,
        tags: body.tags ?? [],
        lore: body.lore,
        cycles: body.cycles,
        frames: body.frames,
        warnings: body.warnings,
        png,
        layout: "strip",
      });
      sendJson(res, 200, manifest);
      return true;
    }
    if (req.method === "PUT" && url.pathname === "/api/placements") {
      const body = JSON.parse((await readBody(req)).toString("utf8")) as ManifestPlacement;
      sendJson(res, 200, await savePlacement(body));
      return true;
    }
    const dropPlace = /^\/api\/placements\/([a-z0-9][a-z0-9-]{0,63})$/.exec(url.pathname);
    if (req.method === "DELETE" && dropPlace) {
      sendJson(res, 200, await removePlacement(dropPlace[1]!));
      return true;
    }
    if (req.method === "POST" && url.pathname === "/api/ai") {
      await proxyAi(req, res);
      return true;
    }
    sendError(res, 404, `no forge route for ${req.method} ${url.pathname}`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "forge request failed";
    sendError(res, 400, message);
    return true;
  }
}

async function proxyAi(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const body = JSON.parse((await readBody(req)).toString("utf8")) as {
    baseUrl?: string;
    model?: string;
    apiKey?: string;
    messages?: { role: string; content: string }[];
  };
  const base = (body.baseUrl ?? "").trim().replace(/\/$/, "");
  if (!/^https?:\/\/[^\s]+$/i.test(base)) {
    sendError(res, 400, "AI base URL must be an http(s) origin, set in Settings. Nothing was sent.");
    return;
  }
  if (!body.model || !body.messages?.length) {
    sendError(res, 400, "AI assist needs a model and a prompt.");
    return;
  }
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (body.apiKey) headers.authorization = `Bearer ${body.apiKey}`;
  const upstream = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({ model: body.model, messages: body.messages, temperature: 0.2 }),
    signal: AbortSignal.timeout(20_000),
  });
  const text = await upstream.text();
  res.statusCode = upstream.status;
  res.setHeader("content-type", upstream.headers.get("content-type") ?? "application/json");
  res.setHeader("cache-control", "no-store");
  res.end(text.slice(0, 200_000));
}
