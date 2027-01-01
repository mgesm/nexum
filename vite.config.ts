import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react()],
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-data': ['dexie', 'dexie-react-hooks', '@supabase/supabase-js'],
          'vendor-markdown': [
            'katex',
            'react-markdown',
            'remark-gfm',
            'remark-math',
            'rehype-katex',
          ],
          'vendor-pdf': ['pdfjs-dist'],
          'vendor-charts': ['recharts'],
        },
      },
    },
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'es2022',
    },
  },
});
