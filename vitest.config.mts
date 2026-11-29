import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Same "@/..." alias as tsconfig.json.
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    // Node's fetch needs an absolute URL (the browser resolves "/api" against the page).
    env: { NEXT_PUBLIC_API_BASE_URL: "http://localhost/api" },
  },
});
