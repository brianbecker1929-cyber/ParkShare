import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {routePagesPlugin} from "./scripts/route-pages.mjs";
import { fileURLToPath } from 'node:url';
import {legalBuildDefines} from './shared/legalPolicyPreview.js';

export default defineConfig({
  define: legalBuildDefines(process.env),
  plugins: [react(), routePagesPlugin()],
  build: {
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        ...(process.env.VERCEL_ENV === 'production' ? {} : {
          pricingPreview: fileURLToPath(new URL('./pricing-preview.html', import.meta.url)),
        }),
      },
    },
  },
});
