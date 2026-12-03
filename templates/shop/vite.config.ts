import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
    },
  },
  // The builder's live preview runs this dev server inside an E2B sandbox and frames it over
  // HTTPS; hot reload must then connect back through port 443, not the dev server's own port.
  server: {
    host: true,
    allowedHosts: true,
    hmr: process.env.XDOS_SANDBOX === "1" ? { clientPort: 443, protocol: "wss" } : undefined,
  },
});
