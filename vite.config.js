import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {routePagesPlugin} from "./scripts/route-pages.mjs";
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react(), routePagesPlugin()],
  build: {
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        ...(process.env.VERCEL_ENV === 'production' ? {} : {
          pricingPreview: fileURLToPath(new URL('./pricing-preview.html', import.meta.url)),
          drivewayPlanner: fileURLToPath(new URL('./driveway-planner.html', import.meta.url)),
        }),
      },
    },
  },
});
