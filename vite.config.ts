import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

// Hintergrund für Startbildschirm/Manifest: Paper (wie die hellen Startbilder).
// Die tatsächliche Statusleisten-Farbe setzt theme.ts zur Laufzeit je nach Schema und Modus.
const BG = '#EFEDE3'

export default defineConfig({
  // GitHub Pages liefert die App unter https://<name>.github.io/<repo>/ aus.
  // Der Workflow setzt BASE_PATH=/<repo>/; lokal bleibt es '/'.
  base: process.env.BASE_PATH ?? '/',
  build: {
    // Recharts macht das Paket größer; für eine Offline-App, die alles einmal lädt, ist das okay.
    chunkSizeWarningLimit: 1000,
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-180.png'],
      manifest: {
        name: 'Plateau',
        short_name: 'Plateau',
        description: 'Persönliches Gym-Journal',
        lang: 'de',
        start_url: '.',
        scope: '.',
        id: 'plateau',
        display: 'standalone',
        orientation: 'portrait',
        background_color: BG,
        theme_color: BG,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon-1024.png', sizes: '1024x1024', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Splash-Bilder lädt iOS selbst beim Installieren – nicht zusätzlich offline speichern.
        globIgnores: ['splash/**'],
      },
    }),
  ],
})
