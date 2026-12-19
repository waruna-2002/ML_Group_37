import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite config building into app/frontend/dist and proxying API calls during dev
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/reports": "http://127.0.0.1:8000",
    },
  },
});
