import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        storageQuota: 10000000,
      },
    },
    setupFiles: ['./src/test-setup.ts'],
    css: true,
  },
})
