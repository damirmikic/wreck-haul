import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    // Portal audience includes older iPads and school Chromebooks
    target: ['es2020', 'safari14', 'chrome87', 'firefox78'],
    minify: 'esbuild',
    sourcemap: false,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000,
    chunkSizeWarningLimit: 250,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        entryFileNames: 'assets/game.js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
