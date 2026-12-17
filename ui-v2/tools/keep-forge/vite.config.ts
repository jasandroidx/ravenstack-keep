import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { keepForgeApi } from "./server/plugin";

export default defineConfig({
  plugins: [react(), tailwindcss(), keepForgeApi()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  server: {
    host: "127.0.0.1",
    port: 4318,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 4318,
    strictPort: true,
  },
});
