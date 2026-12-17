import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin, PreviewServer, ViteDevServer } from "vite";
import { handleForgeRequest } from "./api";

function refusePublicBind(host: string | boolean | undefined): void {
  if (host === true || host === "0.0.0.0" || host === "::" || host === "::0") {
    throw new Error("Keep Forge refuses to bind 0.0.0.0. Use 127.0.0.1.");
  }
}

function mount(middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void) => void }): void {
  middlewares.use((req, res, next) => {
    const url = req.url ?? "";
    if (!url.startsWith("/api/")) {
      next();
      return;
    }
    void handleForgeRequest(req, res).then((handled) => {
      if (!handled) next();
    }).catch((error: unknown) => {
      next(error);
    });
  });
}

/** Vite middleware for the local write API. Dev and preview only; never a public bind. */
export function keepForgeApi(): Plugin {
  return {
    name: "keep-forge-api",
    configureServer(server: ViteDevServer) {
      refusePublicBind(server.config.server.host);
      mount(server.middlewares);
    },
    configurePreviewServer(server: PreviewServer) {
      refusePublicBind(server.config.preview.host);
      mount(server.middlewares);
    },
  };
}
