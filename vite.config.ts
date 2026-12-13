import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { yookassaApiPlugin } from './vite-plugin-yookassa-api'

export default defineConfig(({ mode }) => {
  // Expose YOOKASSA_* to the Vite Node process (dev API middleware).
  const env = loadEnv(mode, process.cwd(), '')
  process.env.YOOKASSA_SHOP_ID ||= env.YOOKASSA_SHOP_ID
  process.env.YOOKASSA_SECRET_KEY ||= env.YOOKASSA_SECRET_KEY

  return {
    plugins: [react(), yookassaApiPlugin()],
  }
})
