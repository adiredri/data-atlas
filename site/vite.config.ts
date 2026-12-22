import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// `vite preview` serves the same security headers as production (vercel.json), so the
// Playwright run catches any Content-Security-Policy violation before Vercel does.
// upgrade-insecure-requests and HSTS only make sense over https, so they are left out locally.
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as {
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};
const previewHeaders = Object.fromEntries(
  (vercel.headers.find((h) => h.source === '/(.*)')?.headers ?? [])
    .filter((h) => h.key !== 'Strict-Transport-Security')
    .map((h) => [h.key, h.key === 'Content-Security-Policy' ? h.value.replace('; upgrade-insecure-requests', '') : h.value]),
);

// The site is served from the root of its own Vercel domain and uses path routes (/lesson/m05-l3),
// so assets must be absolute from "/" or a deep link would look for them under /lesson/.
// PROTO=1 builds a self-contained copy for the design review board (relative assets, hash routes, no server).
const proto = process.env.PROTO === '1';

// Writes the build's file names into dist/sw.js (ADR 0039): the worker changes with every build and knows what to keep.
function serviceWorker(): Plugin {
  return {
    name: 'atlas-service-worker',
    apply: 'build',
    closeBundle() {
      const dist = fileURLToPath(new URL('./dist/', import.meta.url));
      const html = readFileSync(`${dist}index.html`, 'utf8');
      const assets = readdirSync(`${dist}assets`)
        .filter((f) => /\.(js|css|woff2)$/.test(f))
        .sort()
        .map((f) => `/assets/${f}`);
      const shell = ['/index.html', '/theme-init.js', ...assets.filter((a) => html.includes(a))];
      const source = readFileSync(`${dist}sw.js`, 'utf8');
      const build = createHash('sha256').update(html).update(assets.join()).update(source).digest('hex').slice(0, 12);
      writeFileSync(
        `${dist}sw.js`,
        source
          .replace("'__BUILD__'", JSON.stringify(build))
          .replace('self.__SHELL__ || []', JSON.stringify(shell))
          .replace('self.__ASSETS__ || []', JSON.stringify(assets)),
      );
    },
  };
}

export default defineConfig({
  base: proto ? './' : '/',
  define: { 'import.meta.env.VITE_PROTO': JSON.stringify(proto ? '1' : '') },
  plugins: [react(), tailwindcss(), ...(proto ? [] : [serviceWorker()])],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // course/guide/areas.yaml (the site guide) lives next to the rest of the course content, one level above site/
  server: { fs: { allow: ['..'] } },
  preview: { headers: previewHeaders },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
    cssCodeSplit: true,
    // Small font subsets would be inlined as data: URIs, which the CSP (font-src 'self') blocks; fonts stay real files.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Vendor code changes rarely: its own files stay cached across deploys and download in parallel with the app chunk.
        // supabase-js is not listed: it is a dynamic import (platform/client.ts) and becomes its own chunk.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'vendor-react';
          if (/node_modules\/react-router/.test(id)) return 'vendor-router';
          if (/node_modules\/(@radix-ui|radix-ui|@floating-ui|react-remove-scroll|aria-hidden)/.test(id)) return 'vendor-radix';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // runs real Pyodide in Node: part of the engines workflow (npm test in src/engines), not of this jsdom run
    exclude: ['**/node_modules/**', 'src/engines/spark/**', 'src/engines/tooling/pack.test.ts'],
    css: false,
  },
});
