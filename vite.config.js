import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Never inline assets as data: URIs: the CSP in netlify.toml only allows fonts/images from 'self'.
  build: {
    sourcemap: false,
    target: 'es2020',
    assetsInlineLimit: 0,
    // Two separate pages: the public leaderboard (index.html) and the evaluator (evaluator.html).
    rollupOptions: { input: { main: 'index.html', evaluator: 'evaluator.html' } },
  },
})
