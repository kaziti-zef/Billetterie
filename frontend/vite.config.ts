import { defineConfig } from "vitest/config";
import basicSsl from "@vitejs/plugin-basic-ssl";
import vue from "@vitejs/plugin-vue";

export default defineConfig(({ mode }) => ({
  plugins: [vue(), ...(mode === "https" ? [basicSsl()] : [])],
  server: { host: "0.0.0.0", port: 5173 },
  test: { environment: "jsdom", clearMocks: true },
}));
