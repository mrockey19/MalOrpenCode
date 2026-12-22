import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

/**
 * The renderer shows model output, so built pages get a strict content-security policy: only
 * the app's own scripts and styles, no network, no frames, no forms. The dev server needs inline
 * scripts for hot reload, so it is added to built pages only.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'malorpencode-content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  };
}

/**
 * xterm.js styles its scrollbars and its DOM renderer with inline <style> elements, which the
 * content-security policy blocks. Its style elements become <malorpencode-xterm-style> elements
 * (src/renderer/src/terminal/xterm-styles.ts), which apply the same CSS through constructed
 * stylesheets, which the policy allows. A newer xterm.js that makes its styles differently
 * fails the build here rather than drawing a broken terminal.
 */
function xtermStylesThroughStylesheets(): Plugin {
  const STYLE = 'createElement("style")';
  const EXPECTED = 3;
  return {
    name: 'malorpencode-xterm-styles',
    transform(code, id) {
      if (!/[\\/]@xterm[\\/]xterm[\\/]lib[\\/]xterm\.mjs(\?.*)?$/.test(id)) return null;
      const found = code.split(STYLE).length - 1;
      if (found !== EXPECTED) {
        throw new Error(
          `xterm.js makes ${String(found)} style elements where ${String(EXPECTED)} were expected: check the terminal's style shim.`,
        );
      }
      return {
        code: code.replaceAll(STYLE, 'createElement("malorpencode-xterm-style")'),
        map: null,
      };
    },
  };
}

/** A field of a package.json, for the versions Settings shows. */
function packageField(path: string, field: string): string {
  const value = (JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>)[field];
  if (typeof value !== 'string') throw new Error(`${path} has no ${field}.`);
  return value;
}

export default defineConfig(({ mode }) => {
  const testBuild = mode === 'test';
  const outRoot = testBuild ? 'out-test' : 'out';
  const define = { __TEST_BUILD__: JSON.stringify(testBuild) };
  const versions = {
    app: packageField('package.json', 'version'),
    claudeCode: packageField(
      'node_modules/@anthropic-ai/claude-agent-sdk/package.json',
      'claudeCodeVersion',
    ),
  };
  return {
    main: {
      define,
      build: {
        outDir: `${outRoot}/main`,
        rollupOptions: {
          input: {
            index: resolve('src/main/index.ts'),
            engine: resolve('src/engine/index.ts'),
            pty: resolve('src/pty/index.ts'),
            ...(testBuild
              ? {
                  'live-check': resolve('scripts/live/live-check.ts'),
                  'live-browser': resolve('scripts/live/browser-main.ts'),
                }
              : {}),
          },
        },
      },
    },
    preload: {
      define,
      build: {
        outDir: `${outRoot}/preload`,
        rollupOptions: {
          input: { index: resolve('src/preload/index.ts') },
          output: { format: 'cjs', entryFileNames: '[name].cjs' },
        },
      },
    },
    renderer: {
      define: { ...define, __VERSIONS__: JSON.stringify(versions) },
      root: 'src/renderer',
      plugins: [react(), contentSecurityPolicy(), xtermStylesThroughStylesheets()],
      build: {
        outDir: `${outRoot}/renderer`,
        rollupOptions: { input: { index: resolve('src/renderer/index.html') } },
      },
    },
  };
});
