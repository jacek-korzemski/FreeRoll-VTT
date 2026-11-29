import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dev: Vite (5173) + `php -S localhost:8080` uruchomiony w tables/mode_2.
// /api.php jest proxowane, wiec ciasteczka i naglowki dzialaja bez CORS.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'production' ? './' : '/',
  server: {
    port: 5173,
    fs: { allow: ['..'] },
    proxy: { '/api.php': 'http://localhost:8080' },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'app',
    rollupOptions: {
      output: {
        entryFileNames: 'app/index.js',
        chunkFileNames: 'app/[name]-[hash].js',
        assetFileNames: 'app/[name].[ext]',
      },
    },
  },
}))
