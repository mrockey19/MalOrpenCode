import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/**
 * The Claude Code binary that ships with the SDK, the one every session runs. In the packaged app
 * it is unpacked beside the archive, since a program can't run from inside it.
 */
export function bundledClaudePath(): string {
  const sdkEntry = fileURLToPath(import.meta.resolve('@anthropic-ai/claude-agent-sdk'));
  const fromSdk = createRequire(sdkEntry);
  const platformPackage = `@anthropic-ai/claude-agent-sdk-${process.platform}-${process.arch}`;
  return outsideArchive(
    join(dirname(fromSdk.resolve(`${platformPackage}/package.json`)), 'claude'),
  );
}

/** A path inside the app's archive, moved to the folder beside it that holds its unpacked files. */
export function outsideArchive(path: string): string {
  return path.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2');
}
