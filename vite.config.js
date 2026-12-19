import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import { cwd } from 'node:process'
import { configuracionCuenta } from './src/cuenta/configuracion.js'
import react from '@vitejs/plugin-react'

function integrity(content) {
  return `sha256-${createHash('sha256').update(content).digest('base64')}`
}

function offlineApp() {
  return {
    name: 'offline-app',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const worker = readFileSync(new URL('./src/service-worker.js', import.meta.url), 'utf8')
        // Vite copies the favicon and navbar logo from public/ without bundling them.
        const publicFiles = ['002-negocio-1.svg', '002-negocio-1.png']
        const buildFiles = Object.keys(bundle).sort().map(file => {
          const output = bundle[file]
          return [file, integrity(output.type === 'chunk' ? output.code : output.source)]
        })
        for (const file of publicFiles) {
          const content = readFileSync(new URL(`./public/${file}`, import.meta.url))
          buildFiles.push([file, integrity(content)])
        }
        const manifest = JSON.stringify(buildFiles)
        const version = createHash('sha256').update(worker).update(manifest).digest('hex')

        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: [
            `const BUILD_VERSION = ${JSON.stringify(version)};`,
            `const BUILD_FILES = ${manifest};`,
            worker,
          ].join('\n'),
        })
      },
    },
  }
}

export default defineConfig(({ mode, isPreview }) => {
  if (!['development', 'validation', 'production'].includes(mode)) {
    throw new Error('Usá development, validation o production para compilar miPlantel.')
  }
  if (!isPreview && mode !== 'production') {
    const env = loadEnv(mode, cwd())
    const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: clave } = env
    if ((mode === 'validation' || url || clave) && !configuracionCuenta(url, clave)) {
      throw new Error('El acceso por cuenta requiere una URL segura y una clave publicable de Supabase.')
    }
  }
  return {
    plugins: [react(), offlineApp()],
    build: { outDir: mode === 'validation' ? 'dist-validation' : 'dist' },
    server: { host: '127.0.0.1', port: 43310, strictPort: true },
  }
})
