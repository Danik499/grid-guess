import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

// https://vite.dev/config/
export default defineConfig({
  // Runs worker/index.ts beside the app in dev, and builds both
  plugins: [react(), tailwindcss(), cloudflare()],
});
