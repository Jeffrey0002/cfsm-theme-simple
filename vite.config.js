import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// Relative base so the build output is only index.html + assets/
// and can be served from any sub-path.
export default defineConfig({
  plugins: [vue()],
  base: './',
  build: {
    assetsDir: 'assets',
    sourcemap: false,
  },
})
