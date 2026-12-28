import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "charts",
              test: /node_modules\/(recharts|victory-vendor|d3-[^/]+|@reduxjs|immer|redux|react-redux|reselect|es-toolkit)\//,
            },
            {
              name: "calendar",
              test: /node_modules\/(date-fns|react-day-picker|@date-fns)\//,
            },
            {
              name: "controls",
              test: /node_modules\/(@radix-ui|@floating-ui|@tanstack)\//,
            },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:5000",
      "/health": "http://127.0.0.1:5000",
    },
  },
});
