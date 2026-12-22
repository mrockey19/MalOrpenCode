import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DECKS } from '../../src/engine/bar/decks';
import { HOUSE_RULES } from '../../src/engine/bar/house-rules';
import * as brand from '../../src/shared/brand';
import { THEME_LABELS } from '../../src/shared/settings';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

/** Every text file under the folders and files given, with its path from the repository's root. */
function textFiles(...paths: string[]): { path: string; text: string }[] {
  const walk = (path: string): string[] =>
    statSync(path).isDirectory()
      ? readdirSync(path).flatMap((name) => walk(join(path, name)))
      : [path];
  return paths
    .flatMap((path) => walk(join(ROOT, path)))
    .filter((path) => /\.(ts|tsx|mjs|js|json|html|css|txt|svg|md|yml|sh|strings)$/.test(path))
    .map((path) => ({ path: relative(ROOT, path), text: readFileSync(path, 'utf8') }));
}

const withoutComments = (code: string) =>
  code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\w])\/\/.*$/gm, '$1');

describe("the app's name", () => {
  it('is spelled with its Ö where people read it and in plain letters where files need them', () => {
    expect(brand.APP_NAME).toBe('Mal\u00d6rpenCode');
    expect(brand.APP_FILE_NAME).toBe('MalOrpenCode');
    expect(brand.PACKAGE_NAME).toBe('malorpencode');
  });

  it("keeps the ids the user's sessions, badges and settings are under", () => {
    expect({
      bundle: brand.BUNDLE_ID,
      folder: brand.DATA_FOLDER,
      database: brand.DATABASE_FILE,
      tag: brand.SESSION_TAG,
      browser: brand.BROWSER_SERVER,
      startPage: brand.LORTLE_SCHEME,
    }).toEqual({
      bundle: 'dev.rockey.openlort',
      folder: 'OpenLort',
      database: 'openlort.db',
      tag: 'openlort',
      browser: 'openlort_browser',
      startPage: 'lortle',
    });
  });

  it('shows the old name nowhere: only the kept ids still hold it', () => {
    const kept = [
      brand.BUNDLE_ID,
      `Application Support/${brand.DATA_FOLDER}`,
      brand.DATABASE_FILE,
      brand.BROWSER_SERVER,
      // The folder the recorded conversations took place in.
      '/tmp/openlort-fixture',
    ];
    const found = textFiles(
      'src',
      'assets',
      'scripts',
      '.github',
      'README.md',
      'CLAUDE.md',
      'GLOSSARY.md',
      'package.json',
      'electron-builder.yml',
      'electron.vite.config.ts',
    )
      .filter(({ path }) => path !== 'src/shared/brand.ts')
      .flatMap(({ path, text }) => {
        const rest = kept.reduce((left, id) => left.replaceAll(id, ''), text);
        // A wordmark may put its Ö in an element of its own.
        const joined = rest.replace(/<\/?[a-z][^<>]*>/gi, '');
        return [rest, joined].some((t) => /open[ls][oö]rt/i.test(t)) ? [path] : [];
      });
    expect(found).toEqual([]);
  });

  it('is written out in one place: the code, the house rules and the decks read it there', () => {
    const spelled = textFiles('src')
      .filter(({ path }) => /\.(ts|tsx|json)$/.test(path) && path !== 'src/shared/brand.ts')
      .filter(({ text }) => /Mal[ÖO]rpenCode/.test(withoutComments(text)))
      .map(({ path }) => path);
    expect(spelled).toEqual([]);
  });

  it('reaches the lines Claude and the user read', () => {
    const line = (deck: keyof typeof DECKS, id: string) =>
      DECKS[deck].lines.find((l) => l.id === id)?.text;
    expect(HOUSE_RULES.startsWith('# MalÖrpenCode house rules\n')).toBe(true);
    expect(line('receipt', 'header')).toBe('THE MALÖRPENCODE TAVERN');
    expect(line('flavor', 'delete-session')).toBe(
      'Delete this session from MalÖrpenCode? Claude Code keeps its own copy. So will your conscience.',
    );
    expect(THEME_LABELS.enterprise).toBe('MalÖrpenCode Enterprise');
    expect(JSON.stringify(DECKS)).not.toMatch(/\{app\}/i);
  });
});

describe('the packaging', () => {
  it('uses the names and the bundle id the code does', () => {
    const builder = read('electron-builder.yml');
    const setting = (key: string) => new RegExp(`^\\s*${key}: (.+)$`, 'm').exec(builder)?.[1];
    expect(setting('appId')).toBe(brand.BUNDLE_ID);
    expect(setting('productName')).toBe(brand.APP_FILE_NAME);
    const pkg = JSON.parse(read('package.json')) as Record<string, unknown>;
    expect(pkg).toMatchObject({ name: brand.PACKAGE_NAME, productName: brand.APP_NAME });
    expect(read('src/renderer/index.html')).toContain(`<title>${brand.APP_NAME}</title>`);
  });

  it('gives macOS the name with its Ö', () => {
    // macOS shows the localized name only when the plain one matches the app's file.
    const builder = read('electron-builder.yml');
    expect(builder).toMatch(new RegExp(`^ +CFBundleDisplayName: ${brand.APP_FILE_NAME}$`, 'm'));
    expect(builder).toMatch(/^ +LSHasLocalizedDisplayName: true$/m);
    expect(builder).toMatch(/from: assets\/mac\/en\.lproj\n +to: en\.lproj$/m);
    const strings = read('assets/mac/en.lproj/InfoPlist.strings');
    expect(strings).toContain(`CFBundleDisplayName = "${brand.APP_NAME}";`);
    expect(strings).toContain(`CFBundleName = "${brand.APP_NAME}";`);
  });

  it('checks the release build for test-only code that is really in the source', () => {
    const patterns = /grep -rlE '([^']+)' out\//.exec(read('scripts/check.sh'))?.[1]?.split('|');
    expect(patterns?.length).toBeGreaterThan(3);
    const source = textFiles('src')
      .map(({ text }) => text)
      .join('\n');
    const recordings = textFiles('tests/fixtures/engine')
      .map(({ text }) => text)
      .join('\n');
    expect(patterns?.filter((p) => !source.includes(p) && !recordings.includes(p))).toEqual([]);
  });
});
