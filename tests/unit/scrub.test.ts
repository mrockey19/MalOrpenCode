import { describe, expect, it } from 'vitest';
import { CREDENTIAL_EXPIRES_AT, scrub } from '../../scripts/scrub';
import type { ScenarioStep } from '../../src/engine/claude/scripted/scenario';

/** A made-up person, on a made-up Mac. The details are put together here, never written whole. */
const TEMP_ID = ['8zq1', 'kd_w05x2', 'v7n3m9p4r6t', '0000gn'].join('');
const TEMP = `/var/folders/q2/${TEMP_ID}/T`;
const DASHED_TEMP = `-private${TEMP}`.replace(/[^A-Za-z0-9]/g, '-');
const PERSON = {
  user: 'caseyquill',
  home: '/Users/caseyquill',
  nameParts: ['Casey', 'Quill'],
};
const EXPIRES_AT = ['2031-05-06', '07:08:09.123Z'].join('T');
const EMAIL = ['casey', 'quill.dev'].join('@');
const PROJECT = `/private${TEMP}/malorpencode-a1B2c3/live-fixture-edit-file-x9Y8z7`;

const delta = (partial_json: string, index = 0, parent: string | null = null) =>
  ({
    sdk: {
      type: 'stream_event',
      parent_tool_use_id: parent,
      event: {
        type: 'content_block_delta',
        index,
        delta: { type: 'input_json_delta', partial_json },
      },
    },
  }) as ScenarioStep;

const say = (text: string) =>
  ({
    sdk: {
      type: 'stream_event',
      parent_tool_use_id: null,
      event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    },
  }) as ScenarioStep;

const start = (index = 0, parent: string | null = null) =>
  ({
    sdk: {
      type: 'stream_event',
      parent_tool_use_id: parent,
      event: { type: 'content_block_start', index, content_block: { type: 'text', text: '' } },
    },
  }) as ScenarioStep;

/** What a stream's pieces say, one after the other. */
const pieces = (steps: ScenarioStep[], parent: string | null = null) =>
  steps.flatMap((step) => {
    if (!('sdk' in step) || step.sdk.type !== 'stream_event') return [];
    if (step.sdk.parent_tool_use_id !== parent) return [];
    const { event } = step.sdk;
    if (event?.type !== 'content_block_delta') return [];
    const d = event.delta as { text?: string; partial_json?: string };
    return [d.text ?? d.partial_json ?? ''];
  });

describe('scrubbing a recording', () => {
  it('leaves no name, user, home or email of the person who made it', () => {
    const steps = [
      { userTurn: `Casey here, of ${PERSON.home}/bar. Write to ${EMAIL} or caseyquill.` },
    ];
    expect(scrub(steps, PERSON)).toEqual([
      { userTurn: 'friend here, of /Users/someone/bar. Write to someone@example.com or someone.' },
    ]);
  });

  it("puts the fixture's folder in place of the project's, in paths and in the names made of them", () => {
    const dashed = PROJECT.replace(/[^A-Za-z0-9]/g, '-');
    expect(DASHED_TEMP).not.toContain('_');
    const [step] = scrub(
      [{ userTurn: `${PROJECT}/tab.txt and /Users/caseyquill/.claude/projects/${dashed}/memory/` }],
      PERSON,
    );
    expect(step).toEqual({
      userTurn:
        '/tmp/openlort-fixture/tab.txt and /Users/someone/.claude/projects/-tmp-openlort-fixture/memory/',
    });
  });

  it("takes any Mac's temp folder out, not only this one's", () => {
    const [step] = scrub(
      [{ userTurn: `${TEMP}/a.txt /private${TEMP}/b.txt ${DASHED_TEMP}-c` }],
      PERSON,
    );
    expect(step).toEqual({ userTurn: '/tmp/a.txt /tmp/b.txt -tmp-c' });
  });

  it('cleans a path that runs across streamed pieces, and gives each piece its own part back', () => {
    const whole = `{"file_path": "${PROJECT}/tab.txt", "old_string": "one"}`;
    const cut = [0, 17, 30, 41, 55, 70, 90, 120, whole.length];
    const sent = cut.slice(1).map((end, i) => whole.slice(cut[i], end));
    expect(sent.join('')).toBe(whole);
    expect(sent.some((piece) => piece.includes(TEMP_ID))).toBe(false);

    const cleaned = pieces(scrub([start(), ...sent.map((piece) => delta(piece))], PERSON));
    expect(cleaned).toHaveLength(sent.length);
    expect(cleaned.join('')).toBe(
      '{"file_path": "/tmp/openlort-fixture/tab.txt", "old_string": "one"}',
    );
    // What had nothing to hide stays in the piece it came in.
    expect(cleaned[0]).toBe(sent[0]?.slice(0, 15) + '/tmp/openlort-fixture');
    expect(cleaned.at(-1)).toBe(sent.at(-1)?.slice(-cleaned.at(-1)!.length));
  });

  it("cleans a name that runs across a reply's pieces", () => {
    const steps = [start(), say('Evening, Ca'), say('s'), say('ey. The usual?')];
    expect(pieces(scrub(steps, PERSON))).toEqual(['Evening, friend', '', '. The usual?']);
  });

  it("keeps a subagent's stream, and each block of a stream, apart from the rest", () => {
    const steps = [
      start(0),
      start(0, 'toolu_1'),
      delta('Ca', 0),
      delta('Qu', 0, 'toolu_1'),
      delta('sey', 0),
      delta('ill', 0, 'toolu_1'),
      start(0),
      delta('Ca', 0),
      start(0),
      delta('sey', 0),
    ];
    const cleaned = scrub(steps, PERSON);
    expect(pieces(cleaned)).toEqual(['friend', '', 'Ca', 'sey']);
    expect(pieces(cleaned, 'toolu_1')).toEqual(['friend', '']);
  });

  it('gives every sign-in the same expiry date', () => {
    const [step] = scrub([{ undeclared: { credential_expires_at: EXPIRES_AT } }], PERSON);
    expect(step).toEqual({ undeclared: { credential_expires_at: CREDENTIAL_EXPIRES_AT } });
  });

  it('changes nothing in a recording it has cleaned already', () => {
    const steps = [
      start(),
      delta(`{"path": "${PROJECT.slice(0, 40)}`),
      delta(`${PROJECT.slice(40)}/tab.txt"}`),
      { userTurn: `Casey <${EMAIL}>` },
    ];
    const once = scrub(steps, PERSON);
    expect(scrub(once, PERSON)).toEqual(once);
  });
});
