import { defineConfig, type Plugin } from 'vite';

const portalTarget = process.env.VITE_PORTAL ?? 'none';

function portalSdkScriptPlugin(): Plugin {
  return {
    name: 'portal-sdk-script',
    transformIndexHtml(html) {
      if (portalTarget === 'crazygames') {
        return html.replace(
          '</head>',
          '    <script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>\n  </head>',
        );
      }
      return html;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [portalSdkScriptPlugin()],
  build: {
    outDir: portalTarget === 'crazygames' ? 'dist-crazygames' : 'dist',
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
