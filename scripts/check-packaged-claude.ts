/**
 * Ends `pnpm dist`: fails unless the Claude Code in the packaged app is, byte for byte, the one
 * npm delivered. Anthropic lets people run Claude Code as it publishes it, not a changed copy,
 * and signing it again changes it.
 */
import { readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { bundledClaudePath } from '../src/engine/claude/claude-binary';
import { APP_FILE_NAME } from '../src/shared/brand';

const ROOT = resolve(import.meta.dirname, '..');
const published = bundledClaudePath();
const packaged = join(
  ROOT,
  `dist/mac-arm64/${APP_FILE_NAME}.app/Contents/Resources/app.asar.unpacked/node_modules`,
  '@anthropic-ai/claude-agent-sdk-darwin-arm64/claude',
);

if (!readFileSync(packaged).equals(readFileSync(published))) {
  console.error(
    `The packaged Claude Code isn't the one npm delivered.\n` +
      `  packaged:  ${relative(ROOT, packaged)}\n  published: ${relative(ROOT, published)}\n` +
      `See signIgnore in electron-builder.yml.`,
  );
  process.exit(1);
}
console.log('The packaged Claude Code is byte for byte the one npm delivered.');
