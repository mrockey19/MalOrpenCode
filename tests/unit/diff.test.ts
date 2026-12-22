import { describe, expect, it } from 'vitest';
import { diffRows, editHunks, toolEditHunks } from '../../src/renderer/src/panes/diff';

describe('the rows a diff shows', () => {
  it('numbers each line on the side it belongs to, under a header per hunk', () => {
    const rows = diffRows([
      {
        oldStart: 4,
        oldLines: 3,
        newStart: 4,
        newLines: 3,
        lines: [' keep', '-old', '+new', ' last', '\\ No newline at end of file'],
      },
    ]);
    expect(rows).toEqual([
      { kind: 'hunk', text: '@@ -4,3 +4,3 @@' },
      { kind: 'context', oldLine: 4, newLine: 4, text: 'keep' },
      { kind: 'removed', oldLine: 5, newLine: null, text: 'old' },
      { kind: 'added', oldLine: null, newLine: 5, text: 'new' },
      { kind: 'context', oldLine: 6, newLine: 6, text: 'last' },
      { kind: 'note', oldLine: null, newLine: null, text: 'No newline at end of file' },
    ]);
  });
});

describe("an Edit card's diff", () => {
  it('shows the replaced lines with the unchanged ones around them', () => {
    const hunks = editHunks('a\nb\nc', 'a\nB\nc');
    expect(diffRows(hunks).map((r) => [r.kind, r.text])).toEqual([
      ['hunk', '@@ -1,3 +1,3 @@'],
      ['context', 'a'],
      ['removed', 'b'],
      ['added', 'B'],
      ['context', 'c'],
    ]);
  });

  it('shows an insertion into nothing as all added', () => {
    expect(diffRows(editHunks('', 'x\ny')).map((r) => [r.kind, r.text])).toEqual([
      ['hunk', '@@ -1,0 +1,2 @@'],
      ['added', 'x'],
      ['added', 'y'],
    ]);
  });
});

describe('the change a tool card shows', () => {
  it("takes an Edit's replacement, and each of a MultiEdit's", () => {
    const text = (input: Record<string, unknown>) =>
      diffRows(toolEditHunks(input))
        .filter((r) => r.kind !== 'hunk')
        .map((r) => r.text);
    expect(text({ file_path: '/a.ts', old_string: 'one', new_string: 'two' })).toEqual([
      'one',
      'two',
    ]);
    expect(
      text({
        file_path: '/a.ts',
        edits: [
          { old_string: 'a', new_string: 'b' },
          { old_string: 'c', new_string: 'd' },
        ],
      }),
    ).toEqual(['a', 'b', 'c', 'd']);
    expect(text({ file_path: '/a.ts', edits: 'not a list' })).toEqual([]);
  });
});
