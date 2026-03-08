import type { ElectrobunConfig } from 'electrobun';

export default {
  app: {
    name: 'Pixel Agents',
    identifier: 'com.pixelagents.app',
    version: '1.0.0',
  },
  runtime: {
    exitOnLastWindowClosed: true,
  },
  build: {
    bun: {
      entrypoint: 'src/index.ts',
    },
    views: {
      mainview: {
        entrypoint: 'src/views/mainview/index.ts',
      },
    },
    copy: {
      // Our custom HTML loads the Electrobun view script before the React app
      'src/views/mainview/index.html': 'views/mainview/index.html',
      // Vite-built JS/CSS/font assets
      '../dist/webview/assets': 'views/mainview/assets',
      // Game assets (PNGs, default-layout.json, etc.)
      '../webview-ui/public/assets': 'views/assets',
    },
    mac: {
      bundleCEF: false,
    },
  },
} satisfies ElectrobunConfig;
