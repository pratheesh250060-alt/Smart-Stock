import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The customer website runs independently on port 5001 and talks to the same
// SmartStock backend on port 5000. `host: true` exposes it on the local Wi-Fi
// network so a phone can open http://<computer-lan-ip>:5001.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5001,
    strictPort: true,
    host: true,
    proxy: {
      '/api': {
        target: process.env.SMARTSTOCK_API_TARGET || 'http://localhost:5000',
        changeOrigin: true
      }
    }
  },
  preview: {
    port: 5001,
    host: true
  }
});
