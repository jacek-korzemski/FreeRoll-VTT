import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const COLOR_SCHEMES = ['crimson', 'ember', 'forest', 'ocean', 'violet']

function colorFromScheme(env) {
  const n = parseInt(env.VTT_COLOR_SCHEME, 10)
  return n >= 1 && n <= COLOR_SCHEMES.length ? COLOR_SCHEMES[n - 1] : 'crimson'
}

// Dev: Vite (5173) + `php -S localhost:8080` uruchomiony w tables/mode_2.
// /api.php jest proxowane, wiec ciasteczka i naglowki dzialaja bez CORS.
// Schemat kolorow i flaga L5R w dev pochodza z /.env w korzeniu repo.
export default defineConfig(({ mode }) => {
  const dev = mode === 'development'
  const env = loadEnv(mode, dev ? repoRoot : process.cwd(), '')
  const l5r = env.VTT_ENABLE_L5R === 'true' || env.VTT_ENABLE_L5R === '1'
  return {
  envDir: dev ? repoRoot : process.cwd(),
  define: dev ? {
    'import.meta.env.VITE_COLOR_TEMPLATE': JSON.stringify(colorFromScheme(env)),
    'import.meta.env.VITE_ENABLE_L5R': JSON.stringify(l5r ? 'true' : 'false'),
  } : {},
  plugins: [react()],
  base: mode === 'production' ? './' : '/',
  server: {
    port: 5173,
    fs: { allow: ['..'] },
    proxy: {
      '/api.php': 'http://localhost:8080',
      '/widgets': 'http://localhost:8080',
    },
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
  }
})
