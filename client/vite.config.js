import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // In development, the browser calls /api/... on the Vite server,
    // and Vite forwards it to Express. Same origin = no CORS setup needed in dev.
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
});
