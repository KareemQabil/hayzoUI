import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// Workbench app (docs, labs, legacy reference). The packages under packages/*
// are consumed from source through workspace links.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: parseInt(process.env.PORT || '5179'),
    strictPort: true,
  },
  test: {
    // Invariant tests render every experience composition in jsdom; on a small
    // CI runner one of them takes longer than Vitest's 5 s default.
    testTimeout: 20_000,
  },
  preview: {
    host: '0.0.0.0',
    port: parseInt(process.env.PORT || '5179'),
  },
})
