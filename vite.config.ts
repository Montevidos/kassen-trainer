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
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Kassen-Trainer',
        short_name: 'Kasse',
        description: 'Тренажёр кассира: сдача и немецкий на кассе',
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
})
