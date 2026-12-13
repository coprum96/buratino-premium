import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { yookassaApiPlugin } from './vite-plugin-yookassa-api'
import { certificateApiPlugin } from './vite-plugin-certificate-api'

export default defineConfig(({ mode }) => {
  // Expose server env to Vite Node process (dev API middleware).
  const env = loadEnv(mode, process.cwd(), '')
  process.env.YOOKASSA_SHOP_ID ||= env.YOOKASSA_SHOP_ID
  process.env.YOOKASSA_SECRET_KEY ||= env.YOOKASSA_SECRET_KEY
  process.env.RESEND_API_KEY ||= env.RESEND_API_KEY
  process.env.RESEND_FROM_EMAIL ||= env.RESEND_FROM_EMAIL || env.RESEND_FROM
  process.env.VITE_SUPABASE_URL ||= env.VITE_SUPABASE_URL
  process.env.VITE_SUPABASE_ANON_KEY ||= env.VITE_SUPABASE_ANON_KEY

  return {
    plugins: [react(), yookassaApiPlugin(), certificateApiPlugin()],
  }
})
