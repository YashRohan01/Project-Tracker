import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Sign-in redirects come back to this exact address, so never drift to another port.
    port: 5173,
    strictPort: true,
    // In production the API and this site share one address; the proxy gives
    // development the same arrangement, which the session cookie relies on.
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})
