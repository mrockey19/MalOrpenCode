import { describe, expect, it } from 'vitest';
import { highlight, languageOf } from '../../src/renderer/src/panes/highlight';

describe('syntax highlighting', () => {
  it('knows a language by the file name', () => {
    expect(languageOf('src/app.tsx')).toBe('tsx');
    expect(languageOf('scripts/check.sh')).toBe('shellscript');
    expect(languageOf('Dockerfile')).toBe('docker');
    expect(languageOf('notes.unknown')).toBeNull();
  });

  it('colours code with the theme variables, one list of tokens per line', async () => {
    const lines = await highlight('const shot = 1;\n// last call', 'bar.ts');
    expect(lines?.map((line) => line.map((t) => t.text).join(''))).toEqual([
      'const shot = 1;',
      '// last call',
    ]);
    expect(lines?.[0]?.find((t) => t.text === 'const')?.color).toBe('var(--shiki-token-keyword)');
    expect(lines?.[1]?.[0]?.color).toBe('var(--shiki-token-comment)');
  });

  it('leaves alone a file it has no grammar for, or one too big to colour quickly', async () => {
    expect(await highlight('plain', 'notes.unknown')).toBeNull();
    expect(await highlight('x\n'.repeat(6_000), 'big.ts')).toBeNull();
  });
});
