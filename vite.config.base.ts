import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { ManifestV3Export } from '@crxjs/vite-plugin';
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, BuildOptions } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths'
import { stripDevIcons, crxI18n } from './custom-vite-plugins';
import manifest from './manifest.json';
import devManifest from './manifest.dev.json';
import pkg from './package.json';


const isDev = process.env.__DEV__ === 'true';
// set this flag to true, if you want localization support
const localize = false;

export const baseManifest = {
    ...manifest,
    version: pkg.version,
    ...(isDev ? devManifest : {} as ManifestV3Export),
    ...(localize ? {
      name: '__MSG_extName__',
      description: '__MSG_extDescription__',
      default_locale : 'en'
    } : {})
} as ManifestV3Export

export const baseBuildOptions: BuildOptions = {
  sourcemap: isDev,
  emptyOutDir: !isDev
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    tsconfigPaths(),
    react(),
    stripDevIcons(isDev),
    crxI18n({ localize, src: './src/locales' }),
  ],
  publicDir: resolve(__dirname, 'public'),
    build: {
    rollupOptions: {
      input: {
        loader: resolve(__dirname, "src/pages/content/loader.ts"),
        "loader-claude": resolve(__dirname, "src/pages/content/components/claude/loader.ts"),
        "loader-gemini": resolve(__dirname, "src/pages/content/components/gemini/loader.ts"),
        "loader-zai": resolve(__dirname, "src/pages/content/components/zai/loader.ts"),
        "loader-deepseek": resolve(__dirname, "src/pages/content/components/deepseek/loader.ts"),
        settingsHtml: resolve(__dirname, "src/pages/settings/index.html"),
      },
      output: {
        entryFileNames: "[name].js",
      },
    },
    outDir: "dist_chrome",
    emptyOutDir: true,
  },

});
