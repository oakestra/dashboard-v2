import { oakestraAddon } from '@oakestra/dashboard-sdk/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // `name` is the addon name in /ui-addons, the marketplace definition and the container name
    // (addonui-<name>); `prefix` must equal the one in prefix(...) in src/addon.css. Without a
    // `port` the dev server gets one derived from the name. Vitest reads this file too: the plugin
    // sets jsdom and the SDK's test setup, so there is no vitest.config.ts.
    // An addon with its own backend adds `backend: 'http://localhost:8000'`, where it runs locally.
    oakestraAddon({ name: '__NAME__', prefix: '__PREFIX__'__PORT_OPTION__ }),
  ],
});
