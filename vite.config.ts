import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue()],
  // The browser calls `/api` on the page's own origin; Vite passes it to the API.
  server: { proxy: { '/api': 'http://localhost:3001' } },
})
