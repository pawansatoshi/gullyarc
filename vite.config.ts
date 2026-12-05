import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  server: { host: "0.0.0.0", port: 5173, allowedHosts: true, proxy: { "/api": { target: `http://127.0.0.1:${process.env.API_PORT ?? 3001}`, changeOrigin: false } } },
  build: {
    target: "es2020",
    rollupOptions: {
      output: {
        manualChunks: {
          viem: ["viem"],
          react: ["react", "react-dom"],
        },
      },
    },
  },
  test: { environment: "node", include: ["src/**/*.test.{ts,tsx}", "server/**/*.test.ts"], testTimeout: 30000 },
});
