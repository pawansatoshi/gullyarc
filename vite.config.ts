import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  server: { host: "0.0.0.0", port: 5173, allowedHosts: true },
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
  test: { environment: "node", include: ["src/**/*.test.{ts,tsx}"] },
});
