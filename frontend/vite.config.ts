import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// `npm run dev` proxies to the Docker stack, so cookies stay same-origin.
const target = process.env.API_TARGET ?? "http://localhost:8090";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: { "/api": target, "/media": target } },
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    restoreMocks: true,
  },
});
