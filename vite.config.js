import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import {routePagesPlugin} from "./scripts/route-pages.mjs";
import { fileURLToPath } from 'node:url';
import {legalPreviewBuildEnabled,legalAcceptanceBuildEnabled} from './shared/legalPolicyPreview.js';

export default defineConfig({
  define: {
    __PARKSHARE_LEGAL_QA__: JSON.stringify(legalPreviewBuildEnabled(process.env)),
    __PARKSHARE_LEGAL_ACCEPTANCE_QA__: JSON.stringify(legalAcceptanceBuildEnabled(process.env)),
  },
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
