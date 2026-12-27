import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

function readBody(req: { on: (event: string, listener: (chunk?: Buffer) => void) => void }) {
  return new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk) => {
      if (chunk) chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function familyAuthPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'family-auth',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'POST' || (req.url !== '/api/unlock-edit' && req.url !== '/api/admin-login')) {
          next()
          return
        }

        try {
          const body = JSON.parse((await readBody(req)) || '{}') as {
            pin?: string
            email?: string
            password?: string
          }
          const ok =
            req.url === '/api/unlock-edit'
              ? Boolean(env.FAMILY_PIN) && String(body.pin || '').trim() === env.FAMILY_PIN
              : Boolean(env.ADMIN_EMAIL) &&
                Boolean(env.ADMIN_PASSWORD) &&
                String(body.email || '').trim().toLowerCase() === env.ADMIN_EMAIL.trim().toLowerCase() &&
                String(body.password || '') === env.ADMIN_PASSWORD

          res.statusCode = ok ? 200 : 401
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok }))
        } catch {
          res.statusCode = 400
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ ok: false }))
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [
      familyAuthPlugin(env),
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
        },
        devOptions: { enabled: true },
        includeAssets: ['favicon.svg', 'favicon.ico', 'favicon-32.png', 'apple-touch-icon.png', 'logo.png'],
        manifest: {
          name: 'Los Muñozes',
          short_name: 'Muñozes',
          description: 'Árbol genealógico de la familia Los Muñozes',
          theme_color: '#1f6f78',
          background_color: '#f4f6f8',
          display: 'standalone',
          start_url: '/',
          lang: 'es',
          icons: [
            {
              src: '/pwa-192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/pwa-512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: '/pwa-512-maskable.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
      }),
    ],
  }
})
