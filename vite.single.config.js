import { resolve } from 'node:path';

// Build « page autonome » : un seul bundle JS par page, polices en base64, noms de fichiers fixes.
// Utilisé par tools/make_standalone.mjs (npm run standalone). Ne touche pas à vite.config.js.
//   STANDALONE_OUT  : dossier de sortie temporaire (hors C:\IA, où la suppression est interdite)
//   STANDALONE_PAGE : page à construire (index, gourgue, caton ou ports)
export default {
  base: './',
  publicDir: false, // les données sont intégrées par make_standalone.mjs, pas copiées
  resolve: {
    alias: [
      {
        find: 'ez-tree-core',
        replacement: resolve(import.meta.dirname, 'node_modules/@dgreenheck/ez-tree/src/lib/tree.js'),
      },
      {
        find: /^\.\/textures$/,
        replacement: resolve(import.meta.dirname, 'src/ezTreeTextures.js'),
      },
    ],
  },
  optimizeDeps: { noDiscovery: true, include: [] },
  build: {
    outDir: process.env.STANDALONE_OUT || 'dist_single',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      input: { page: resolve(import.meta.dirname, `${process.env.STANDALONE_PAGE || 'index'}.html`) },
      output: {
        codeSplitting: false,
        entryFileNames: 'app.js',
        assetFileNames: '[name][extname]',
      },
    },
  },
};
