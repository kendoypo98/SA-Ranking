import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [react(), vue()],
  define: { __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: false },
  build: { sourcemap: false, target: 'es2020' },
})
