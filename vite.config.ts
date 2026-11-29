import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './', // относительные пути — сайт работает в любой папке (GitHub Pages, Netlify и т.д.)
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,webmanifest}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Kassen-Trainer',
        short_name: 'Kasse',
        description: 'Тренажёр кассира: сдача из кассового ящика',
        lang: 'ru',
        theme_color: '#d7141a',
        background_color: '#fff8e6',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
  build: { chunkSizeWarningLimit: 2000 },
})
