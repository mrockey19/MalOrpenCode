import { execFileSync } from 'node:child_process';
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir } from '../../scripts/temp-run';
import { listProjectFiles, readProjectFile } from '../../src/engine/workspace/project-files';

function folder(files: Record<string, string>): string {
  const dir = tempDir('files');
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

describe('the files a prompt can mention', () => {
  it("lists a git project's tracked and untracked files, leaving out ignored ones", async () => {
    const dir = folder({
      '.gitignore': 'build/\n',
      'src/app.ts': '',
      'README.md': '',
      'build/out.js': '',
      'notes.txt': '',
    });
    execFileSync('git', ['init', '-q'], { cwd: dir });
    execFileSync('git', ['add', 'src/app.ts', 'README.md', '.gitignore'], { cwd: dir });

    expect((await listProjectFiles(dir)).sort()).toEqual([
      '.gitignore',
      'README.md',
      'notes.txt',
      'src/app.ts',
    ]);
  });

  it('walks a folder that is not a git repository, skipping dependencies and hidden folders', async () => {
    const dir = folder({
      'index.html': '',
      'css/site.css': '',
      'node_modules/lib/index.js': '',
      '.cache/x': '',
    });
    expect((await listProjectFiles(dir)).sort()).toEqual(['css/site.css', 'index.html']);
  });
});

describe('a project file opened in the viewer', () => {
  it('reads a text file', async () => {
    const dir = folder({ 'src/app.ts': 'const shot = 1;\n' });
    expect(await readProjectFile(dir, 'src/app.ts')).toEqual({
      kind: 'text',
      text: 'const shot = 1;\n',
    });
  });

  it('says when a file is binary, too large or gone, instead of showing it', async () => {
    const dir = folder({ 'logo.png': '\0PNG', 'big.log': 'x'.repeat(1024 * 1024 + 1) });
    expect(await readProjectFile(dir, 'logo.png')).toEqual({ kind: 'binary' });
    expect(await readProjectFile(dir, 'big.log')).toEqual({
      kind: 'too-large',
      bytes: 1024 * 1024 + 1,
    });
    expect(await readProjectFile(dir, 'gone.txt')).toEqual({ kind: 'missing' });
  });

  it("won't read outside the project, by path or through a link", async () => {
    const outside = realpathSync(tempDir('outside'));
    writeFileSync(join(outside, 'secret.txt'), 'no peeking');
    const dir = folder({ 'tab.txt': 'one' });
    symlinkSync(join(outside, 'secret.txt'), join(dir, 'peek.txt'));
    symlinkSync(join(dir, 'tab.txt'), join(dir, 'tab-link.txt'));

    await expect(readProjectFile(dir, '../secret.txt')).rejects.toThrow(/outside the project/);
    await expect(readProjectFile(dir, join(outside, 'secret.txt'))).rejects.toThrow(
      /outside the project/,
    );
    await expect(readProjectFile(dir, 'peek.txt')).rejects.toThrow(/outside the project/);
    expect(await readProjectFile(dir, 'tab-link.txt')).toEqual({ kind: 'text', text: 'one' });
  });
});
