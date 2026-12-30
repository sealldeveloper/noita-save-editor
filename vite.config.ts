import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative base so the static bundle works both on GitHub Pages (/noita-save-editor/) and locally
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
